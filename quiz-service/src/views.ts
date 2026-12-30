import type { Attempt, Quiz } from './models.ts';

// Everything that leaves the service goes through here. Answers can't slip out by adding a field to the database.

export const quizCard = (quiz: Quiz, bestScore?: number) => ({
    id: quiz.id as string,
    title: quiz.title,
    difficulty: quiz.difficulty,
    source: quiz.source,
    questionCount: quiz.questions.length,
    /** Missing if this user has not taken it yet. */
    bestScore,
});

export const openQuiz = (quiz: Quiz) => ({
    ...quizCard(quiz),
    questions: quiz.questions.map((q) => ({ id: String(q._id), text: q.text, options: q.options })),
});

export const attemptCard = (attempt: Attempt) => ({
    id: attempt.id as string,
    quizId: String(attempt.quizId),
    quizTitle: attempt.quizTitle,
    score: attempt.score,
    total: attempt.total,
    createdAt: attempt.createdAt,
});

export const fullAttempt = (attempt: Attempt) => ({
    ...attemptCard(attempt),
    results: attempt.results.map(({ questionId, text, options, correctIndex, chosenIndex, explanation, excerpt }) => (
        { questionId: String(questionId), text, options, correctIndex, chosenIndex: chosenIndex ?? null, explanation, excerpt }
    )),
});
