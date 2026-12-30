import { Schema, model } from 'mongoose';
import type { InferSchemaType, HydratedDocument } from 'mongoose';

const userSchema = new Schema({
    username: { type: String, required: true, unique: true },
    /** Guests have none, so nobody can log in to a guest account. */
    passwordHash: String,
    isGuest: { type: Boolean, default: false },
    /** Only on guests. MongoDB deletes them after this time. */
    expiresAt: { type: Date, expires: 0 },
}, { timestamps: true });

/** One row for each logged-in browser. Deleting it logs that browser out. */
const sessionSchema = new Schema({
    /** Only a hash is stored, so a leaked database can't be used to log in. */
    tokenHash: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, required: true, index: true },
    expiresAt: { type: Date, required: true, expires: 0 },
});

/** How often one visitor tried to log in or sign up within one minute. */
const triesSchema = new Schema({
    _id: String,
    count: { type: Number, required: true },
    expiresAt: { type: Date, required: true, expires: 0 },
});

export type User = HydratedDocument<InferSchemaType<typeof userSchema>>;
export const UserModel = model('User', userSchema);
export const SessionModel = model('Session', sessionSchema);
export const TriesModel = model('Tries', triesSchema);
