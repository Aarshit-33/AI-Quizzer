import { z } from 'zod';
import { config } from './config.ts';
import { HttpError } from './errors.ts';

const text = z.string().trim().min(1);
const generated = z.object({
    title: text.max(120),
    questions: z.array(z.object({
        text,
        topic: text.max(60),
        options: z.array(text).length(4),
        correctIndex: z.int().min(0).max(3),
        hint: text,
        explanation: text,
        excerpt: z.string().optional(),
    })).min(1),
});

/** Asks the AI service for questions. Its answer is checked before anything is saved. */
export async function generateQuiz(path: '/from-topic' | '/from-notes', input: object) {
    let res: Response;
    try {
        res = await fetch(new URL(path, config.aiUrl), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(input),
            signal: AbortSignal.timeout(90_000),
        });
    } catch (err) {
        console.error('AI service not reachable:', err);
        throw new HttpError(503, 'The AI is not available right now. Please try again in a minute.');
    }
    const body: unknown = await res.json().catch(() => null);
    // These messages are written for users, for example "This PDF has no text in it".
    if ([400, 422, 429, 503].includes(res.status)) throw new HttpError(res.status, (body as { message?: string } | null)?.message ?? 'The AI could not use this input');
    const quiz = generated.safeParse(body);
    if (!res.ok || !quiz.success) {
        console.error('Bad answer from the AI service:', res.status, quiz.error?.message);
        throw new HttpError(502, 'The AI gave an answer we could not use. Please try again.');
    }
    return quiz.data;
}
