import type { Attempt, Quiz } from './models.ts';

// Everything that leaves the service goes through here. Answers can't slip out by adding a field to the database.

export const quizCard = (quiz: Quiz) => ({
    id: quiz.id as string,
    title: quiz.title,
    difficulty: quiz.difficulty,
    source: quiz.source,
    questionCount: quiz.questions.length,
    minutes: quiz.minutes ?? null,
    topics: [...new Set(quiz.questions.map((q) => q.topic))],
});

export const attemptCard = (attempt: Attempt) => ({
    id: attempt.id as string,
    quizTitle: attempt.quizTitle,
    score: attempt.score,
    total: attempt.questions.length,
    finishedAt: attempt.finishedAt,
});

const openAttempt = (attempt: Attempt) => ({
    id: attempt.id as string,
    status: 'OPEN' as const,
    quizTitle: attempt.quizTitle,
    /** Not the time of day, because the clock on the user's computer may be wrong. */
    msLeft: attempt.deadline ? Math.max(0, attempt.deadline.getTime() - Date.now()) : null,
    questions: attempt.questions.map((q) => ({ id: String(q._id), text: q.text, options: q.options, chosenIndex: q.chosenIndex ?? null })),
});

const finishedAttempt = (attempt: Attempt) => ({
    ...attemptCard(attempt),
    status: 'DONE' as const,
    quizId: String(attempt.quizId),
    shareCode: attempt.shareCode ?? null,
    seconds: Math.round((attempt.finishedAt!.getTime() - attempt.startedAt.getTime()) / 1000),
    results: attempt.questions.map(({ _id, text, topic, options, correctIndex, chosenIndex, explanation, excerpt }) => (
        { questionId: String(_id), text, topic, options, correctIndex, chosenIndex: chosenIndex ?? null, explanation, excerpt }
    )),
});

export const attemptView = (attempt: Attempt) => (attempt.status === 'OPEN' ? openAttempt(attempt) : finishedAttempt(attempt));
