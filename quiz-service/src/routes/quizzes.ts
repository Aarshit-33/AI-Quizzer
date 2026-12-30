import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { generateQuiz } from '../ai-client.ts';
import { hasOpenAttempt, startAttempt } from '../attempts.ts';
import type { CurrentUser } from '../current-user.ts';
import { usesLeft, withinDailyLimit } from '../daily-limit.ts';
import { HttpError } from '../errors.ts';
import { AttemptModel, DIFFICULTIES, QuizModel } from '../models.ts';
import type { Difficulty, Quiz } from '../models.ts';
import { getTopics, planPractice } from '../progress.ts';
import { getLeaderboard, getQuestionStats } from '../shared-results.ts';
import { attemptView, quizCard } from '../views.ts';

const options = { difficulty: z.enum(DIFFICULTIES), count: z.int().min(3).max(10), minutes: z.int().min(1).max(60).nullish() };
const topicBody = z.object({ topic: z.string().trim().min(2, 'Enter a topic').max(200), ...options });
const notesBody = z.object({
    ...options,
    focus: z.string().trim().max(200).optional(),
    text: z.string().trim().min(200, 'Add at least a few sentences of notes').max(200_000).optional(),
    /** A PDF as base64, up to about 3 MB. */
    pdf: z.base64().max(4_200_000, 'This PDF is too large. The limit is 3 MB.').optional(),
}).refine((b) => !!b.text !== !!b.pdf, 'Add your notes as text or as a PDF');
const practiceBody = z.object({ topic: z.string().trim().min(1).max(60) });

/** Ready-made quizzes and the user's own. For anything else the answer is the same as for a quiz that doesn't exist. */
async function findQuiz(user: CurrentUser, id: string) {
    const quiz = isValidObjectId(id) ? await QuizModel.findById(id) : null;
    if (!quiz || (quiz.ownerId && quiz.ownerId !== user.id)) throw new HttpError(404, 'This quiz does not exist');
    return quiz;
}

async function findOwnQuiz(user: CurrentUser, id: string) {
    const quiz = await findQuiz(user, id);
    if (!quiz.ownerId) throw new HttpError(403, 'This is only possible with your own quizzes');
    return quiz;
}

/** What everyone may know about a quiz before they start it. How others answered is only for the owner. */
async function quizDetails(user: CurrentUser, quiz: Quiz, isOwner: boolean) {
    const [isStarted, leaderboard, questionStats] = await Promise.all([
        hasOpenAttempt(user, quiz),
        quiz.shareCode ? getLeaderboard(quiz._id, user.id) : [],
        quiz.shareCode && isOwner ? getQuestionStats(quiz._id) : [],
    ]);
    return { ...quizCard(quiz), isOwner, ownerName: quiz.ownerName ?? null, shareCode: quiz.shareCode ?? null, isStarted, leaderboard, questionStats };
}

interface NewQuiz {
    source: 'TOPIC' | 'NOTES' | 'PRACTICE';
    difficulty: Difficulty;
    minutes?: number | null;
    input: object;
    /** Files all questions under this topic, instead of the ones the AI chooses. */
    topic?: string;
}

async function createQuiz(user: CurrentUser, { source, difficulty, minutes, input, topic }: NewQuiz) {
    // The AI uses these names again where they fit. Otherwise "Joins" and "SQL joins" would count as two topics.
    const knownTopics = (await getTopics(user.id)).slice(0, 20).map(({ name }) => name);
    const { title, questions } = await withinDailyLimit(user, () => (
        generateQuiz(source === 'NOTES' ? '/from-notes' : '/from-topic', { ...input, difficulty, known_topics: knownTopics })
    ));
    return quizCard(await QuizModel.create({
        ownerId: user.id,
        ownerName: user.name,
        expiresAt: user.guestUntil,
        title,
        difficulty,
        source,
        minutes: minutes ?? undefined,
        questions: topic ? questions.map((q) => ({ ...q, topic })) : questions,
    }));
}

export const quizRoutes = Router();

quizRoutes.get('/quizzes', async (_req, res) => {
    const { user } = res.locals;
    const [quizzes, tries, aiUsesLeft] = await Promise.all([
        QuizModel.find({ $or: [{ ownerId: user.id }, { source: 'LIBRARY' }] }).sort({ createdAt: -1, _id: 1 }).limit(200),
        AttemptModel.aggregate<{ _id: unknown; best: number | null }>([{ $match: { userId: user.id } }, { $group: { _id: '$quizId', best: { $max: '$score' } } }]),
        usesLeft(user),
    ]);
    const best = new Map(tries.map((t) => [String(t._id), t.best]));
    res.json({ quizzes: quizzes.map((quiz) => ({ ...quizCard(quiz), bestScore: best.get(quiz.id) ?? null, isShared: !!quiz.shareCode })), aiUsesLeft });
});

quizRoutes.post('/quizzes/from-topic', async (req, res) => {
    const { minutes, difficulty, ...input } = topicBody.parse(req.body);
    res.status(201).json(await createQuiz(res.locals.user, { source: 'TOPIC', difficulty, minutes, input }));
});

quizRoutes.post('/quizzes/from-notes', async (req, res) => {
    const { minutes, difficulty, ...input } = notesBody.parse(req.body);
    res.status(201).json(await createQuiz(res.locals.user, { source: 'NOTES', difficulty, minutes, input }));
});

/** A progress test on a topic the user was tested on before. It looks at what they got wrong. */
quizRoutes.post('/quizzes/practice', async (req, res) => {
    const { user } = res.locals;
    const plan = await planPractice(user.id, practiceBody.parse(req.body).topic);
    if (!plan) throw new HttpError(404, 'Take a quiz on this topic first');
    const { topic, difficulty, mistakes } = plan;
    res.status(201).json(await createQuiz(user, { source: 'PRACTICE', difficulty, minutes: 5, topic, input: { topic, count: 5, mistakes } }));
});

quizRoutes.get('/quizzes/:id', async (req, res) => {
    const { user } = res.locals;
    const quiz = await findQuiz(user, req.params.id);
    res.json(await quizDetails(user, quiz, !!quiz.ownerId));
});

quizRoutes.delete('/quizzes/:id', async (req, res) => {
    await (await findOwnQuiz(res.locals.user, req.params.id)).deleteOne();
    res.sendStatus(204);
});

quizRoutes.post('/quizzes/:id/attempts', async (req, res) => {
    const { user } = res.locals;
    res.status(201).json(attemptView(await startAttempt(user, await findQuiz(user, req.params.id))));
});

quizRoutes.post('/quizzes/:id/share', async (req, res) => {
    const quiz = await findOwnQuiz(res.locals.user, req.params.id);
    // Only if there is no code yet, so two clicks give the same link.
    await QuizModel.updateOne({ _id: quiz._id, shareCode: null }, { $set: { shareCode: randomBytes(9).toString('base64url') } });
    res.json({ shareCode: (await QuizModel.findById(quiz._id))!.shareCode });
});

/** The old link stops working. Sharing again makes a new one. */
quizRoutes.delete('/quizzes/:id/share', async (req, res) => {
    const quiz = await findOwnQuiz(res.locals.user, req.params.id);
    await QuizModel.updateOne({ _id: quiz._id }, { $unset: { shareCode: 1 } });
    res.sendStatus(204);
});

async function findShared(code: string) {
    const quiz = await QuizModel.findOne({ shareCode: code });
    if (!quiz) throw new HttpError(404, 'This link does not work any more. Ask for a new one.');
    return quiz;
}

quizRoutes.get('/shared/:code', async (req, res) => {
    const { user } = res.locals;
    const quiz = await findShared(req.params.code);
    res.json(await quizDetails(user, quiz, quiz.ownerId === user.id));
});

quizRoutes.post('/shared/:code/attempts', async (req, res) => {
    const quiz = await findShared(req.params.code);
    res.status(201).json(attemptView(await startAttempt(res.locals.user, quiz, req.params.code)));
});
