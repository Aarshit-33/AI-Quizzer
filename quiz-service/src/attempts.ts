import type { CurrentUser } from './current-user.ts';
import { HttpError } from './errors.ts';
import { AttemptModel } from './models.ts';
import type { Attempt, Quiz } from './models.ts';

/** An answer that was sent in time but arrived a moment late still counts. */
const GRACE_MS = 2000;

/** Closes open tries and counts their score. It is one step in the database, so an answer can't slip in between. */
async function close(filter: object) {
    const isCorrect = { $eq: ['$$this.chosenIndex', '$$this.correctIndex'] };
    await AttemptModel.updateMany({ ...filter, status: 'OPEN' }, [{
        $set: {
            status: 'DONE',
            finishedAt: { $min: ['$$NOW', '$deadline'] },
            score: { $size: { $filter: { input: '$questions', cond: isCorrect } } },
        },
    }], { updatePipeline: true });
}

/** Nothing has to run in the background when time runs out: late tries are closed as soon as someone looks. */
export const closeLateAttempts = (filter: object) => close({ ...filter, deadline: { $lt: new Date(Date.now() - GRACE_MS) } });

/** Starts the clock. If the user has already started, they continue where they were. */
export async function startAttempt(user: CurrentUser, quiz: Quiz, shareCode?: string): Promise<Attempt> {
    const mine = { userId: user.id, quizId: quiz._id };
    await closeLateAttempts(mine);
    const startedAt = new Date();
    try {
        return await AttemptModel.create({
            ...mine,
            userName: user.name,
            quizTitle: quiz.title,
            shareCode,
            questions: quiz.toObject().questions,
            startedAt,
            deadline: quiz.minutes ? new Date(startedAt.getTime() + quiz.minutes * 60_000) : undefined,
            expiresAt: user.guestUntil,
        });
    } catch (err) {
        if ((err as { code?: number }).code !== 11000) throw err;
        const open = await AttemptModel.findOne({ ...mine, status: 'OPEN' });
        if (!open) throw new HttpError(409, 'This quiz was just finished in another window. Please try again.');
        return open;
    }
}

/** So the button can say "Continue" instead of "Start". */
export async function hasOpenAttempt(user: CurrentUser, quiz: Quiz): Promise<boolean> {
    const mine = { userId: user.id, quizId: quiz._id };
    await closeLateAttempts(mine);
    return !!(await AttemptModel.exists({ ...mine, status: 'OPEN' }));
}

export async function findAttempt(user: CurrentUser, id: string): Promise<Attempt> {
    await closeLateAttempts({ _id: id, userId: user.id });
    const attempt = await AttemptModel.findOne({ _id: id, userId: user.id });
    if (!attempt) throw new HttpError(404, 'This quiz attempt does not exist');
    return attempt;
}

export async function saveAnswers(user: CurrentUser, id: string, answers: Record<string, number>): Promise<void> {
    const attempt = await findAttempt(user, id);
    const known = Object.entries(answers).filter(([questionId]) => attempt.questions.some((q) => String(q._id) === questionId));
    if (!known.length) return;
    const saved = await AttemptModel.updateOne(
        // Checked again here, because time may run out right now.
        { _id: id, status: 'OPEN', $or: [{ deadline: null }, { deadline: { $gte: new Date(Date.now() - GRACE_MS) } }] },
        { $set: Object.fromEntries(known.map(([, option], i) => [`questions.$[q${i}].chosenIndex`, option])) },
        { arrayFilters: known.map(([questionId], i) => ({ [`q${i}._id`]: questionId })) },
    );
    if (!saved.matchedCount) throw new HttpError(409, 'The time is up, so this answer was not saved');
}

export async function finishAttempt(user: CurrentUser, id: string): Promise<Attempt> {
    await close({ _id: id, userId: user.id });
    return findAttempt(user, id);
}
