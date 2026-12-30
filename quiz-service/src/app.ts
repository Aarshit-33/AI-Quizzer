import express from 'express';
import type { ErrorRequestHandler } from 'express';
import { z } from 'zod';
import { currentUser } from './current-user.ts';
import { connect } from './database.ts';
import { HttpError } from './errors.ts';
import { attemptRoutes } from './routes/attempts.ts';
import { quizRoutes } from './routes/quizzes.ts';

export const app = express();
app.disable('x-powered-by');
app.get('/health', (_req, res) => void res.json({ status: 'ok' }));
app.use(currentUser);
app.use(express.json({ limit: '4.4mb' }));
app.use(async (_req, _res, next) => {
    await connect();
    next();
});
app.use('/api', quizRoutes, attemptRoutes);
app.use((_req, res) => void res.status(404).json({ message: 'Not found' }));

const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof HttpError) return void res.status(err.status).json({ message: err.message });
    if (err instanceof z.ZodError) return void res.status(400).json({ message: err.issues[0]?.message ?? 'Check your input', field: err.issues[0]?.path.join('.') });
    if (err?.status === 413) return void res.status(413).json({ message: 'This is too large. The limit is 3 MB.' });
    if (err?.status >= 400 && err.status < 500) return void res.status(err.status).json({ message: 'The request could not be read' });
    console.error(err);
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
};
app.use(onError);
