export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';

export interface User {
    id: string;
    username: string;
    isGuest: boolean;
}

export interface QuizCard {
    id: string;
    title: string;
    difficulty: Difficulty;
    source: 'LIBRARY' | 'TOPIC' | 'NOTES' | 'PRACTICE';
    questionCount: number;
    /** Empty means no limit. */
    minutes: number | null;
    topics: string[];
}

export interface QuizListItem extends QuizCard {
    /** Empty if the user has not finished it yet. */
    bestScore: number | null;
    isShared: boolean;
}

export interface LeaderboardRow {
    name: string;
    score: number;
    seconds: number;
    isYou: boolean;
}

export interface QuestionStat {
    text: string;
    people: number;
    correct: number;
}

export interface QuizDetails extends QuizCard {
    isOwner: boolean;
    ownerName: string | null;
    shareCode: string | null;
    /** The user is in the middle of it, and the clock is running. */
    isStarted: boolean;
    leaderboard: LeaderboardRow[];
    questionStats: QuestionStat[];
}

export interface Question {
    id: string;
    text: string;
    options: string[];
    chosenIndex: number | null;
}

/** Question id to the number of the chosen option. */
export type Answers = Record<string, number>;

export interface OpenAttempt {
    id: string;
    status: 'OPEN';
    quizTitle: string;
    /** When the time is up, on the clock of this device. Empty means no limit. */
    endsAt: number | null;
    questions: Question[];
}

export interface AttemptCard {
    id: string;
    quizTitle: string;
    score: number;
    total: number;
    finishedAt: string;
}

export interface QuestionResult {
    questionId: string;
    text: string;
    topic: string;
    options: string[];
    correctIndex: number;
    chosenIndex: number | null;
    explanation: string;
    excerpt?: string;
}

export interface FinishedAttempt extends AttemptCard {
    status: 'DONE';
    quizId: string;
    /** Set when the quiz was opened with someone's link. */
    shareCode: string | null;
    seconds: number;
    results: QuestionResult[];
}

export type Attempt = OpenAttempt | FinishedAttempt;

export type TopicStatus = 'MASTERED' | 'LEARNING' | 'WEAK';

export interface Topic {
    name: string;
    /** All questions ever answered. The next two only look at the latest ones. */
    total: number;
    answered: number;
    correct: number;
    status: TopicStatus;
}

export interface Progress {
    quizzesTaken: number;
    /** From 0 to 1. Empty before the first quiz. */
    averageScore: number | null;
    history: { id: string; quizTitle: string; finishedAt: string; share: number }[];
    topics: Topic[];
}
