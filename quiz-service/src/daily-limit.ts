import { config } from './config.ts';
import type { CurrentUser } from './current-user.ts';
import { HttpError } from './errors.ts';
import { UsageModel } from './models.ts';

const today = () => new Date().toISOString().slice(0, 10);
const limitFor = (user: CurrentUser) => (user.guestUntil ? config.dailyLimits.guest : config.dailyLimits.user);

/** Counts one use, unless the limit is reached. Checking and counting is one step, so quick double clicks can't slip through. */
async function take(id: string, limit: number): Promise<boolean> {
    try {
        await UsageModel.findOneAndUpdate(
            { _id: id, count: { $lt: limit } },
            { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000) } },
            { upsert: true },
        );
        return true;
    } catch (err) {
        // At the limit nothing matches, so MongoDB tries to add a second row with the same id, and that fails.
        // Two first uses at the same moment can cause it too, so look once more.
        if ((err as { code?: number }).code !== 11000) throw err;
        return !!(await UsageModel.findOneAndUpdate({ _id: id, count: { $lt: limit } }, { $inc: { count: 1 } }));
    }
}

const giveBack = (id: string) => UsageModel.updateOne({ _id: id }, { $inc: { count: -1 } });

/** Runs the AI work within today's limits. If it fails, it doesn't count for the user. */
export async function withinDailyLimit<T>(user: CurrentUser, work: () => Promise<T>): Promise<T> {
    const mine = `${today()}:${user.id}`;
    if (!(await take(mine, limitFor(user)))) {
        throw new HttpError(429, user.guestUntil
            ? 'You used your free AI quizzes for today. Create an account to make more, or take a ready-made quiz.'
            : 'You reached the limit of AI quizzes for today. You can make more tomorrow.');
    }
    try {
        if (!(await take(`${today()}:total`, config.dailyLimits.total))) {
            throw new HttpError(429, 'The AI has reached its limit for today. Ready-made quizzes still work.');
        }
        return await work();
    } catch (err) {
        await giveBack(mine);
        throw err;
    }
}

export async function usesLeft(user: CurrentUser): Promise<number> {
    const [mine, total] = await Promise.all([UsageModel.findById(`${today()}:${user.id}`), UsageModel.findById(`${today()}:total`)]);
    return Math.max(0, Math.min(limitFor(user) - (mine?.count ?? 0), config.dailyLimits.total - (total?.count ?? 0)));
}
