import { Schema, model } from 'mongoose';
import type { HydratedDocument, InferSchemaType } from 'mongoose';

export const DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

/** Only on things that belong to a guest. MongoDB deletes them together with the guest account. */
const expiresAt = { type: Date, expires: 0 };

const question = {
    text: { type: String, required: true },
    options: { type: [String], required: true },
    /** What the question is about, such as "Deadlocks". Progress is counted for each topic. */
    topic: { type: String, required: true },
    // These four are never sent before the quiz is finished, except the hint when someone asks for it.
    correctIndex: { type: Number, required: true },
    hint: { type: String, required: true },
    explanation: { type: String, required: true },
    /** The part of the user's notes that the question comes from. */
    excerpt: String,
};

const quizSchema = new Schema({
    /** Empty for the ready-made quizzes, which everyone can take. */
    ownerId: { type: String, index: true },
    ownerName: String,
    title: { type: String, required: true },
    difficulty: { type: String, enum: DIFFICULTIES, required: true },
    source: { type: String, enum: ['LIBRARY', 'TOPIC', 'NOTES', 'PRACTICE'], required: true },
    /** Empty means no limit. */
    minutes: Number,
    /** Anyone who has this code can take the quiz. */
    shareCode: { type: String, unique: true, sparse: true },
    questions: { type: [new Schema(question)], required: true },
    expiresAt,
}, { timestamps: true });

/** One try at a quiz, from the start to the result. */
const attemptSchema = new Schema({
    userId: { type: String, required: true },
    userName: { type: String, required: true },
    quizId: { type: Schema.Types.ObjectId, required: true, index: true },
    quizTitle: { type: String, required: true },
    /** Set when the quiz was opened with someone's link. */
    shareCode: String,
    status: { type: String, enum: ['OPEN', 'DONE'], default: 'OPEN' },
    // A copy, so a result stays readable after the quiz is deleted.
    questions: { type: [new Schema({ ...question, chosenIndex: Number })], required: true },
    startedAt: { type: Date, required: true },
    /** Answers after this moment don't count. Empty means no limit. */
    deadline: Date,
    finishedAt: Date,
    score: Number,
    expiresAt,
});
attemptSchema.index({ userId: 1, finishedAt: -1 });
// Nobody can have two open tries at the same quiz, not even by clicking twice. Otherwise a second try would restart the clock.
attemptSchema.index({ userId: 1, quizId: 1 }, { unique: true, partialFilterExpression: { status: 'OPEN' } });

/** How many AI quizzes were made on one day, by one user or by everyone. */
const usageSchema = new Schema({ _id: String, count: { type: Number, default: 0 }, expiresAt });

export type Quiz = HydratedDocument<InferSchemaType<typeof quizSchema>>;
export type Attempt = HydratedDocument<InferSchemaType<typeof attemptSchema>>;
export const QuizModel = model('Quiz', quizSchema);
export const AttemptModel = model('Attempt', attemptSchema);
export const UsageModel = model('Usage', usageSchema);
