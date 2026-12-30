import mongoose from 'mongoose';
import { config } from './config.ts';
import { LIBRARY } from './library.ts';
import { AttemptModel, QuizModel } from './models.ts';

let ready: Promise<void> | undefined;

/** Connects on the first request and reuses the connection afterwards. A failed try is not kept, so the next request tries again. */
export function connect(): Promise<void> {
    if (mongoose.connection.readyState === 0) ready = undefined;
    return (ready ??= open().catch((err: unknown) => {
        ready = undefined;
        throw err;
    }));
}

async function open() {
    await mongoose.connect(config.mongoUrl, { serverSelectionTimeoutMS: 5000, maxPoolSize: 5 });
    // The unique indexes must exist before the first quiz starts, because they are what stops double starts.
    await Promise.all([QuizModel.init(), AttemptModel.init()]);
    // Adds the ready-made quizzes, or updates them. The fixed ids stop two servers from adding them twice.
    await QuizModel.bulkWrite(LIBRARY.map((quiz) => ({ updateOne: { filter: { _id: quiz._id }, update: { $set: quiz }, upsert: true } })));
}
