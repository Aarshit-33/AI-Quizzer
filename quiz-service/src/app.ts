import express from 'express';
import type { ErrorRequestHandler } from 'express';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { generateQuiz } from './ai-client.ts';
import { connect } from './database.ts';
import { currentUser } from './current-user.ts';
import type { CurrentUser } from './current-user.ts';
import { usesLeft, withinDailyLimit } from './daily-limit.ts';
import { HttpError } from './errors.ts';
import { AttemptModel, DIFFICULTIES, QuizModel } from './models.ts';
import { attemptCard, fullAttempt, openQuiz, quizCard } from './views.ts';

const options = { difficulty: z.enum(DIFFICULTIES), count: z.int().min(3).max(10) };
const topicBody = z.object({ topic: z.string().trim().min(2, 'Enter a topic').max(200), ...options });
const notesBody = z.object({
    ...options,
    focus: z.string().trim().max(200).optional(),
    text: z.string().trim().min(200, 'Add at least a few sentences of notes').max(200_000).optional(),
    /** A PDF as base64, up to about 3 MB. */
    pdf: z.base64().max(4_200_000, 'This PDF is too large. The limit is 3 MB.').optional(),
}).refine((b) => !!b.text !== !!b.pdf, 'Add your notes as text or as a PDF');
const attemptBody = z.object({
    /** Question id to chosen option. An object has each question once, so an answer can't be counted twice. */
    answers: z.record(z.string(), z.int().min(0).max(3)),
});
const pageQuery = z.object({ limit: z.coerce.number().int().min(1).max(50).default(20), before: z.iso.datetime().optional() });

/** Ready-made quizzes and the user's own. For anything else the answer is the same as for a quiz that doesn't exist. */
async function findQuiz(user: CurrentUser, id: string) {
    const quiz = isValidObjectId(id) ? await QuizModel.findById(id) : null;
    if (!quiz || (quiz.ownerId && quiz.ownerId !== user.id)) throw new HttpError(404, 'This quiz does not exist');
    return quiz;
}

export const app = express();
app.disable('x-powered-by');
app.get('/health', (_req, res) => void res.json({ status: 'ok' }));
app.use(currentUser);
app.use(express.json({ limit: '4.4mb' }));
app.use(async (_req, _res, next) => {
    await connect();
    next();
});

app.get('/api/quizzes', async (_req, res) => {
    const { user } = res.locals;
    const [quizzes, best, aiUsesLeft] = await Promise.all([
        QuizModel.find({ $or: [{ ownerId: user.id }, { source: 'LIBRARY' }] }).sort({ createdAt: -1, _id: -1 }).limit(200),
        AttemptModel.aggregate<{ _id: unknown; score: number }>([{ $match: { userId: user.id } }, { $group: { _id: '$quizId', score: { $max: '$score' } } }]),
        usesLeft(user),
    ]);
    const bestScores = new Map(best.map((b) => [String(b._id), b.score]));
    res.json({ quizzes: quizzes.map((q) => quizCard(q, bestScores.get(q.id))), aiUsesLeft });
});

async function create(user: CurrentUser, source: 'TOPIC' | 'NOTES', difficulty: (typeof DIFFICULTIES)[number], input: object) {
    const { title, questions } = await withinDailyLimit(user, () => generateQuiz(source === 'TOPIC' ? '/from-topic' : '/from-notes', input));
    return openQuiz(await QuizModel.create({ ownerId: user.id, expiresAt: user.guestUntil, title, difficulty, source, questions }));
}

app.post('/api/quizzes/from-topic', async (req, res) => {
    const body = topicBody.parse(req.body);
    res.status(201).json(await create(res.locals.user, 'TOPIC', body.difficulty, body));
});

app.post('/api/quizzes/from-notes', async (req, res) => {
    const body = notesBody.parse(req.body);
    res.status(201).json(await create(res.locals.user, 'NOTES', body.difficulty, body));
});

app.get('/api/quizzes/:id', async (req, res) => {
    res.json(openQuiz(await findQuiz(res.locals.user, req.params.id)));
});

app.delete('/api/quizzes/:id', async (req, res) => {
    const quiz = await findQuiz(res.locals.user, req.params.id);
    if (!quiz.ownerId) throw new HttpError(403, 'Ready-made quizzes can not be deleted');
    await quiz.deleteOne();
    res.sendStatus(204);
});

app.get('/api/quizzes/:id/questions/:questionId/hint', async (req, res) => {
    const quiz = await findQuiz(res.locals.user, req.params.id);
    const question = quiz.questions.find((q) => String(q._id) === req.params.questionId);
    if (!question) throw new HttpError(404, 'This question does not exist');
    res.json({ hint: question.hint });
});

app.post('/api/quizzes/:id/attempts', async (req, res) => {
    const { user } = res.locals;
    const { answers } = attemptBody.parse(req.body);
    const quiz = await findQuiz(user, req.params.id);
    const results = quiz.questions.map((q) => ({
        questionId: q._id, text: q.text, options: q.options, correctIndex: q.correctIndex, chosenIndex: answers[String(q._id)], explanation: q.explanation, excerpt: q.excerpt,
    }));
    const attempt = await AttemptModel.create({
        userId: user.id,
        quizId: quiz._id,
        quizTitle: quiz.title,
        results,
        score: results.filter((r) => r.chosenIndex === r.correctIndex).length,
        total: results.length,
        expiresAt: user.guestUntil,
    });
    res.status(201).json(fullAttempt(attempt));
});

app.get('/api/attempts', async (req, res) => {
    const { limit, before } = pageQuery.parse(req.query);
    const attempts = await AttemptModel.find({ userId: res.locals.user.id, ...(before && { createdAt: { $lt: new Date(before) } }) }).sort({ createdAt: -1 }).limit(limit);
    res.json(attempts.map(attemptCard));
});

app.get('/api/attempts/:id', async (req, res) => {
    const attempt = isValidObjectId(req.params.id) ? await AttemptModel.findOne({ _id: req.params.id, userId: res.locals.user.id }) : null;
    if (!attempt) throw new HttpError(404, 'This result does not exist');
    res.json(fullAttempt(attempt));
});

app.use((_req, res) => void res.status(404).json({ message: 'Not found' }));

const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof HttpError) return void res.status(err.status).json({ message: err.message });
    if (err instanceof z.ZodError) return void res.status(400).json({ message: err.issues[0]?.message ?? 'Check your input', field: err.issues[0]?.path.join('.') });
    if (err?.status === 413) return void res.status(413).json({ message: 'This is too large. The limit is 3 MB.' });
    if (err?.status >= 400 && err.status < 500) return void res.status(err.status).json({ message: 'The request could not be read' });
    console.error(err);
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
};
app.use(onError);
