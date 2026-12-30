import { closeLateAttempts } from './attempts.ts';
import type { CurrentUser } from './current-user.ts';
import { AttemptModel } from './models.ts';
import type { Difficulty } from './models.ts';

/** Only the latest answers count, so old mistakes are forgiven once you have learned a topic. */
const RECENT = 10;
const ENOUGH = 5;

export type TopicStatus = 'MASTERED' | 'LEARNING' | 'WEAK';

export function statusOf(correct: number, answered: number): TopicStatus {
    const share = correct / answered;
    if (share < 0.5) return 'WEAK';
    return answered >= ENOUGH && share >= 0.8 ? 'MASTERED' : 'LEARNING';
}

/** Every topic the user was tested on, worst first. A skipped question counts as wrong. */
export async function getTopics(userId: string) {
    const rows = await AttemptModel.aggregate<{ name: string; total: number; recent: boolean[]; lastAt: Date }>([
        { $match: { userId, status: 'DONE' } },
        { $unwind: '$questions' },
        { $sort: { finishedAt: -1 } },
        {
            $group: {
                // "SQL joins" and "SQL Joins" are the same topic.
                _id: { $toLower: '$questions.topic' },
                name: { $first: '$questions.topic' },
                total: { $sum: 1 },
                recent: { $firstN: { n: RECENT, input: { $eq: ['$questions.chosenIndex', '$questions.correctIndex'] } } },
                lastAt: { $first: '$finishedAt' },
            },
        },
    ]);
    return rows
        .map(({ name, total, recent, lastAt }) => {
            const correct = recent.filter(Boolean).length;
            return { name, total, correct, answered: recent.length, status: statusOf(correct, recent.length), lastAt };
        })
        .sort((a, b) => a.correct / a.answered - b.correct / b.answered || b.total - a.total);
}

export async function getProgress(user: CurrentUser) {
    await closeLateAttempts({ userId: user.id });
    const [topics, attempts] = await Promise.all([
        getTopics(user.id),
        AttemptModel.aggregate<{ id: string; quizTitle: string; finishedAt: Date; share: number }>([
            { $match: { userId: user.id, status: 'DONE' } },
            { $sort: { finishedAt: 1 } },
            { $project: { _id: 0, id: { $toString: '$_id' }, quizTitle: 1, finishedAt: 1, share: { $divide: ['$score', { $size: '$questions' }] } } },
        ]),
    ]);
    return {
        quizzesTaken: attempts.length,
        /** From 0 to 1. Empty before the first quiz. */
        averageScore: attempts.length ? attempts.reduce((sum, a) => sum + a.share, 0) / attempts.length : null,
        history: attempts.slice(-20),
        topics,
    };
}

/** What a progress test on one topic should look like for this user. */
export async function planPractice(userId: string, topicName: string): Promise<{ topic: string; difficulty: Difficulty; mistakes: string[] } | null> {
    const topic = (await getTopics(userId)).find(({ name }) => name.toLowerCase() === topicName.toLowerCase());
    if (!topic) return null;
    const mistakes = await AttemptModel.aggregate<{ _id: string }>([
        { $match: { userId, status: 'DONE' } },
        { $unwind: '$questions' },
        { $match: { $expr: { $and: [{ $eq: [{ $toLower: '$questions.topic' }, topic.name.toLowerCase()] }, { $ne: ['$questions.chosenIndex', '$questions.correctIndex'] }] } } },
        { $group: { _id: '$questions.text', lastAt: { $max: '$finishedAt' } } },
        { $sort: { lastAt: -1 } },
        { $limit: 5 },
    ]);
    // Easier while a topic is weak, harder once it is mastered.
    const difficulty = ({ WEAK: 'EASY', LEARNING: 'MEDIUM', MASTERED: 'HARD' } as const)[topic.status];
    return { topic: topic.name, difficulty, mistakes: mistakes.map(({ _id }) => _id.slice(0, 500)) };
}
