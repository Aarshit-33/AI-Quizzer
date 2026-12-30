import type { RequestHandler } from 'express';
import { TriesModel } from './models.ts';

const TRIES_PER_MINUTE = 10;

/**
 * Slows down password guessing. It counts in the database and not in Kong, because online many copies of Kong
 * can run at the same time, and each one would only count its own requests.
 */
export const limitTries: RequestHandler = async (req, res, next) => {
    const now = Date.now();
    // Kong sets this header and replaces whatever the visitor sent.
    const visitor = req.get('x-visitor') ?? 'unknown';
    const { count } = await TriesModel.findOneAndUpdate(
        { _id: `${Math.floor(now / 60_000)}:${visitor}` },
        { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(now + 60_000) } },
        { upsert: true, returnDocument: 'after' },
    );
    if (count > TRIES_PER_MINUTE) return void res.status(429).json({ message: 'Too many tries. Please wait a minute and try again.' });
    next();
};
