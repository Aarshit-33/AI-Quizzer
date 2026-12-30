import { Schema, model } from 'mongoose';
import type { HydratedDocument, InferSchemaType } from 'mongoose';

export const DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'] as const;

/** Only on things that belong to a guest. MongoDB deletes them together with the guest account. */
const expiresAt = { type: Date, expires: 0 };

const questionSchema = new Schema({
    text: { type: String, required: true },
    options: { type: [String], required: true },
    // These four are never sent before the quiz is handed in, except the hint when someone asks for it.
    correctIndex: { type: Number, required: true },
    hint: { type: String, required: true },
    explanation: { type: String, required: true },
    /** The part of the user's notes that the question comes from. */
    excerpt: String,
});

const quizSchema = new Schema({
    /** Empty for the ready-made quizzes, which everyone can take. */
    ownerId: { type: String, index: true },
    title: { type: String, required: true },
    difficulty: { type: String, enum: DIFFICULTIES, required: true },
    source: { type: String, enum: ['LIBRARY', 'TOPIC', 'NOTES'], required: true },
    questions: { type: [questionSchema], required: true },
    expiresAt,
}, { timestamps: true });

const attemptSchema = new Schema({
    userId: { type: String, required: true },
    quizId: { type: Schema.Types.ObjectId, required: true },
    // A copy, so the result stays readable after the quiz is deleted.
    quizTitle: { type: String, required: true },
    results: {
        type: [new Schema({
            questionId: Schema.Types.ObjectId,
            text: String,
            options: [String],
            correctIndex: Number,
            chosenIndex: Number,
            explanation: String,
            excerpt: String,
        }, { _id: false })],
        required: true,
    },
    score: { type: Number, required: true },
    total: { type: Number, required: true },
    expiresAt,
}, { timestamps: true });
attemptSchema.index({ userId: 1, createdAt: -1 });

/** How many AI quizzes were made on one day, by one user or by everyone. */
const usageSchema = new Schema({ _id: String, count: { type: Number, default: 0 }, expiresAt });

export type Quiz = HydratedDocument<InferSchemaType<typeof quizSchema>>;
export type Attempt = HydratedDocument<InferSchemaType<typeof attemptSchema>>;
export const QuizModel = model('Quiz', quizSchema);
export const AttemptModel = model('Attempt', attemptSchema);
export const UsageModel = model('Usage', usageSchema);
