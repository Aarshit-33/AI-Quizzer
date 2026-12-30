import type { RequestHandler } from 'express';
import { importSPKI, jwtVerify } from 'jose';
import { config } from './config.ts';
import { HttpError } from './errors.ts';

export interface CurrentUser {
    id: string;
    name: string;
    /** Only for guests: when their account is deleted. */
    guestUntil?: Date;
}

declare global {
    namespace Express {
        interface Locals { user: CurrentUser }
    }
}

const key = await importSPKI(config.publicKey, 'RS256');

/** Kong has already checked the token. Checking again costs nothing and still protects us if the gateway is set up wrong. */
export const currentUser: RequestHandler = async (req, res, next) => {
    const token = req.headers.authorization?.replace(/^Bearer /, '') ?? '';
    const checked = await jwtVerify(token, key, { algorithms: ['RS256'], issuer: 'ai-quizzer' }).catch(() => null);
    if (!checked?.payload.sub) throw new HttpError(401, 'Please log in again');
    const { sub, username, guestUntil } = checked.payload;
    res.locals.user = { id: sub, name: String(username ?? 'Someone'), guestUntil: typeof guestUntil === 'number' ? new Date(guestUntil) : undefined };
    next();
};
