import { createHash, randomBytes } from 'node:crypto';
import { SignJWT, importPKCS8 } from 'jose';
import type { CookieOptions, Response } from 'express';
import { config } from './config.ts';
import { SessionModel } from './models.ts';
import type { User } from './models.ts';

export const COOKIE = 'refresh_token';
const SESSION_DAYS = 7;
/** Must match the consumer in gateway/start.sh: Kong uses it to find the right key. */
const ISSUER = 'ai-quizzer';

const key = await importPKCS8(config.privateKey, 'RS256');
const hash = (token: string) => createHash('sha256').update(token).digest('hex');

const cookie: CookieOptions = { httpOnly: true, sameSite: 'strict', secure: config.secureCookies, path: '/api/auth' };

/** Short-lived, because it can't be cancelled. Kong and the quiz service check it with the public key. */
function createAccessToken(user: User): Promise<string> {
    const claims = { username: user.username, ...(user.expiresAt && { guestUntil: user.expiresAt.getTime() }) };
    return new SignJWT(claims).setProtectedHeader({ alg: 'RS256' }).setIssuer(ISSUER).setSubject(user.id).setIssuedAt().setExpirationTime('15m').sign(key);
}

export async function sessionBody(user: User) {
    return { accessToken: await createAccessToken(user), user: { id: user.id as string, username: user.username, isGuest: user.isGuest } };
}

/** The refresh token goes into a cookie that scripts on the page can't read. */
export async function startSession(res: Response, user: User) {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = user.expiresAt ?? new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
    await SessionModel.create({ tokenHash: hash(token), userId: user._id, expiresAt });
    res.cookie(COOKIE, token, { ...cookie, expires: expiresAt });
    return sessionBody(user);
}

/** MongoDB removes expired rows about once a minute, so the time is checked here too. */
export function findSession(token: string) {
    return SessionModel.findOne({ tokenHash: hash(token), expiresAt: { $gt: new Date() } });
}

export async function endSession(res: Response, token?: string) {
    if (token) await SessionModel.deleteOne({ tokenHash: hash(token) });
    res.clearCookie(COOKIE, cookie);
}
