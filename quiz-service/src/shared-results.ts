import type { PipelineStage, Types } from 'mongoose';
import { closeLateAttempts } from './attempts.ts';
import { AttemptModel } from './models.ts';

/** Each person's first try. Later ones don't count, because by then they have seen the answers. */
const firstTries = (quizId: Types.ObjectId): PipelineStage[] => [
    { $match: { quizId, status: 'DONE' } },
    { $sort: { startedAt: 1 } },
    { $group: { _id: '$userId', first: { $first: '$$ROOT' } } },
    { $replaceWith: '$first' },
];

export async function getLeaderboard(quizId: Types.ObjectId, userId: string) {
    await closeLateAttempts({ quizId });
    const rows = await AttemptModel.aggregate<{ userId: string; userName: string; score: number; ms: number }>([
        ...firstTries(quizId),
        { $project: { userId: 1, userName: 1, score: 1, ms: { $subtract: ['$finishedAt', '$startedAt'] } } },
        { $sort: { score: -1, ms: 1 } },
        { $limit: 20 },
    ]);
    // The ids of other people stay here.
    return rows.map((row) => ({ name: row.userName, score: row.score, seconds: Math.round(row.ms / 1000), isYou: row.userId === userId }));
}

/** How hard each question was for everyone who took the quiz. Only for its owner. */
export async function getQuestionStats(quizId: Types.ObjectId) {
    const rows = await AttemptModel.aggregate<{ text: string; people: number; correct: number }>([
        ...firstTries(quizId),
        { $unwind: { path: '$questions', includeArrayIndex: 'position' } },
        {
            $group: {
                _id: '$questions._id',
                text: { $first: '$questions.text' },
                position: { $first: '$position' },
                people: { $sum: 1 },
                correct: { $sum: { $cond: [{ $eq: ['$questions.chosenIndex', '$questions.correctIndex'] }, 1, 0] } },
            },
        },
        { $sort: { position: 1 } },
    ]);
    return rows.map(({ text, people, correct }) => ({ text, people, correct }));
}
