import { randomBytes } from 'node:crypto';
import express from 'express';
import type { ErrorRequestHandler, Request } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { config } from './config.ts';
import { limitTries } from './limit.ts';
import { UserModel } from './models.ts';
import { checkPassword, hashPassword } from './passwords.ts';
import { COOKIE, endSession, findSession, sessionBody, startSession } from './tokens.ts';

const GUEST_HOURS = 24;

// Checking the types also stops query tricks such as { "username": { "$ne": null } }.
const username = z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,20}$/, 'Use 3 to 20 letters, numbers or underscores');
const password = z.string().min(8, 'Use at least 8 characters').max(200);
const signupBody = z.object({ username, password });
const loginBody = z.object({ username: z.string().trim().toLowerCase().max(200), password: z.string().max(200) });

const refreshToken = (req: Request) => req.headers.cookie?.split('; ').find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);

export const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '10kb' }));
app.use(async (_req, _res, next) => {
    // Opens the connection on the first request and reuses it afterwards.
    if (mongoose.connection.readyState !== 1) await mongoose.connect(config.mongoUrl, { serverSelectionTimeoutMS: 5000, maxPoolSize: 5 });
    next();
});

app.get('/health', (_req, res) => void res.json({ status: 'ok' }));

app.post('/api/auth/signup', limitTries, async (req, res) => {
    const body = signupBody.parse(req.body);
    await UserModel.init(); // The unique index must exist, or two people could take one name.
    const user = await UserModel.create({ username: body.username, passwordHash: await hashPassword(body.password) });
    res.status(201).json(await startSession(res, user));
});

app.post('/api/auth/login', limitTries, async (req, res) => {
    const body = loginBody.parse(req.body);
    const user = await UserModel.findOne({ username: body.username });
    if (!(await checkPassword(body.password, user?.passwordHash)) || !user) {
        return void res.status(401).json({ message: 'Wrong username or password' });
    }
    res.json(await startSession(res, user));
});

/** A private account for trying the app. It is deleted with everything in it after a day. */
app.post('/api/auth/guest', limitTries, async (_req, res) => {
    const user = await UserModel.create({
        username: `guest-${randomBytes(4).toString('hex')}`,
        isGuest: true,
        expiresAt: new Date(Date.now() + GUEST_HOURS * 60 * 60 * 1000),
    });
    res.status(201).json(await startSession(res, user));
});

app.post('/api/auth/refresh', async (req, res) => {
    const token = refreshToken(req);
    const session = token ? await findSession(token) : null;
    const user = session && (await UserModel.findById(session.userId));
    if (!user) {
        await endSession(res, token);
        return void res.status(401).json({ message: 'Please log in again' });
    }
    res.json(await sessionBody(user));
});

app.post('/api/auth/logout', async (req, res) => {
    await endSession(res, refreshToken(req));
    res.sendStatus(204);
});

app.use((_req, res) => void res.status(404).json({ message: 'Not found' }));

const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof z.ZodError) return void res.status(400).json({ message: err.issues[0]?.message ?? 'Check your input', field: err.issues[0]?.path.join('.') });
    if (err?.code === 11000) return void res.status(409).json({ message: 'This username is taken', field: 'username' });
    if (err?.status >= 400 && err.status < 500) return void res.status(err.status).json({ message: 'The request could not be read' });
    console.error(err);
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
};
app.use(onError);
