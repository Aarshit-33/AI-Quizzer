import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { closeLateAttempts, findAttempt, finishAttempt, saveAnswers } from '../attempts.ts';
import { HttpError } from '../errors.ts';
import { AttemptModel } from '../models.ts';
import { getProgress } from '../progress.ts';
import { attemptCard, attemptView } from '../views.ts';

/** Question id to chosen option. An object has each question once, so an answer can't be counted twice. */
const answersBody = z.object({ answers: z.record(z.string(), z.int().min(0).max(3)).refine((a) => Object.keys(a).length <= 20) });
const pageQuery = z.object({ limit: z.coerce.number().int().min(1).max(50).default(20), before: z.iso.datetime().optional() });

export const attemptRoutes = Router();

attemptRoutes.param('id', (_req, _res, next, id: string) => next(isValidObjectId(id) ? undefined : new HttpError(404, 'This quiz attempt does not exist')));

/** Finished ones, newest first. */
attemptRoutes.get('/attempts', async (req, res) => {
    const { limit, before } = pageQuery.parse(req.query);
    const { user } = res.locals;
    await closeLateAttempts({ userId: user.id });
    const attempts = await AttemptModel.find({ userId: user.id, status: 'DONE', ...(before && { finishedAt: { $lt: new Date(before) } }) }).sort({ finishedAt: -1 }).limit(limit);
    res.json(attempts.map(attemptCard));
});

attemptRoutes.get('/attempts/:id', async (req, res) => {
    res.json(attemptView(await findAttempt(res.locals.user, req.params.id)));
});

attemptRoutes.put('/attempts/:id/answers', async (req, res) => {
    await saveAnswers(res.locals.user, req.params.id, answersBody.parse(req.body).answers);
    res.sendStatus(204);
});

attemptRoutes.get('/attempts/:id/questions/:questionId/hint', async (req, res) => {
    const attempt = await findAttempt(res.locals.user, req.params.id);
    const question = attempt.questions.find((q) => String(q._id) === req.params.questionId);
    if (!question) throw new HttpError(404, 'This question does not exist');
    res.json({ hint: question.hint });
});

attemptRoutes.post('/attempts/:id/finish', async (req, res) => {
    res.json(attemptView(await finishAttempt(res.locals.user, req.params.id)));
});

attemptRoutes.get('/progress', async (_req, res) => {
    res.json(await getProgress(res.locals.user));
});
