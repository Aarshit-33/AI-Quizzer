import assert from 'node:assert/strict';
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { after, beforeEach, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import { SignJWT, importPKCS8 } from 'jose';
import mongoose from 'mongoose';

const newKeys = () => generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
const keys = newKeys();

/** Stands in for the AI service, so the tests are free and always get the same questions. */
const goodQuiz = () => ({ title: 'Rivers', questions: [0, 1, 2].map((i) => ({ text: `Question ${i}`, options: ['a', 'b', 'c', 'd'], correctIndex: i, hint: `SECRET hint ${i}`, explanation: `SECRET reason ${i}` })) });
const ai = { status: 200, body: goodQuiz() as unknown, calls: [] as { path: string; body: any }[] };
const aiServer = createServer((req, res) => {
    let data = '';
    req.on('data', (chunk) => { data += chunk; }).on('end', () => {
        ai.calls.push({ path: req.url!, body: JSON.parse(data) });
        res.writeHead(ai.status, { 'Content-Type': 'application/json' }).end(JSON.stringify(ai.body));
    });
}).listen(0);

process.env.MONGO_URL = process.env.TEST_MONGO_URL ?? 'mongodb://localhost:27018/quiz_test';
if (!new URL(process.env.MONGO_URL).pathname.endsWith('_test')) throw new Error('The tests need a database whose name ends in _test');
process.env.JWT_PUBLIC_KEY = Buffer.from(keys.publicKey).toString('base64');
process.env.AI_URL = `http://localhost:${(aiServer.address() as AddressInfo).port}`;
Object.assign(process.env, { AI_DAILY_GUEST: '2', AI_DAILY_USER: '4', AI_DAILY_TOTAL: '6' });
const { app } = await import('../src/app.ts');
const { AttemptModel, QuizModel, UsageModel } = await import('../src/models.ts');

const server = app.listen(0);
const url = `http://localhost:${(server.address() as AddressInfo).port}/api`;
const LIBRARY_ID = '000000000000000000000001';

async function newUser({ claims = {}, privateKey = keys.privateKey, expires = '15m', issuer = 'ai-quizzer' } = {}) {
    const token = await new SignJWT(claims).setProtectedHeader({ alg: 'RS256' }).setIssuer(issuer).setSubject(randomBytes(12).toString('hex')).setExpirationTime(expires).sign(await importPKCS8(privateKey, 'RS256'));
    return async (method: string, path: string, body?: unknown) => {
        const res = await fetch(url + path, { method, headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` }, body: body === undefined ? undefined : JSON.stringify(body) });
        return { status: res.status, body: await res.json().catch(() => null) as any };
    };
}
const topic = { topic: 'Rivers', difficulty: 'EASY', count: 3 };

beforeEach(async () => {
    Object.assign(ai, { status: 200, body: goodQuiz(), calls: [] });
    if (mongoose.connection.readyState === 1) await UsageModel.deleteMany({});
});
after(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); server.close(); aiServer.close(); });

test('refuses requests without a valid login', async () => {
    assert.equal((await fetch(`${url}/quizzes`)).status, 401);
    const forged = await newUser({ privateKey: newKeys().privateKey });
    const expired = await newUser({ expires: '-1s' });
    const otherApp = await newUser({ issuer: 'someone-else' });
    for (const call of [forged, expired, otherApp]) assert.equal((await call('GET', '/quizzes')).status, 401);
});

test('ready-made quizzes are there once, also when many requests arrive first', async () => {
    const call = await newUser();
    const lists = await Promise.all(Array.from({ length: 5 }, () => call('GET', '/quizzes')));
    for (const { body } of lists) assert.equal(body.quizzes.filter((q: any) => q.source === 'LIBRARY').length, 4);
});

test('never sends answers before the quiz is handed in', async () => {
    const call = await newUser();
    const created = await call('POST', '/quizzes/from-topic', topic);
    assert.equal(created.status, 201);
    const opened = await call('GET', `/quizzes/${created.body.id}`);
    const listed = await call('GET', '/quizzes');
    for (const { body } of [created, opened, listed]) assert.doesNotMatch(JSON.stringify(body), /SECRET|correct|explanation|hint/i);
    assert.deepEqual(Object.keys(opened.body.questions[0]).sort(), ['id', 'options', 'text']);
});

test('gives the hint for one question when asked, and nothing else', async () => {
    const call = await newUser();
    const { body } = await call('POST', '/quizzes/from-topic', topic);
    assert.deepEqual((await call('GET', `/quizzes/${body.id}/questions/${body.questions[1].id}/hint`)).body, { hint: 'SECRET hint 1' });
    assert.equal((await call('GET', `/quizzes/${body.id}/questions/${LIBRARY_ID}/hint`)).status, 404);
});

test('counts the score on the server', async () => {
    const call = await newUser();
    const { body: quiz } = await call('POST', '/quizzes/from-topic', topic);
    const [q0, q1, q2] = quiz.questions.map((q: any) => q.id);
    const first = await call('POST', `/quizzes/${quiz.id}/attempts`, { answers: { [q0]: 0, [q1]: 3, [LIBRARY_ID]: 0 }, score: 99 });
    assert.equal(first.status, 201);
    assert.deepEqual([first.body.score, first.body.total], [1, 3]);
    assert.deepEqual(first.body.results.map((r: any) => [r.chosenIndex, r.correctIndex]), [[0, 0], [3, 1], [null, 2]]);
    assert.equal(first.body.results[1].explanation, 'SECRET reason 1');

    await call('POST', `/quizzes/${quiz.id}/attempts`, { answers: { [q0]: 0, [q1]: 1, [q2]: 2 } });
    await call('POST', `/quizzes/${quiz.id}/attempts`, { answers: {} });
    assert.deepEqual((await call('GET', '/attempts')).body.map((a: any) => a.score), [0, 3, 1]);
    assert.equal((await call('GET', '/quizzes')).body.quizzes.find((q: any) => q.id === quiz.id).bestScore, 3);
});

test('refuses answers that make no sense', async () => {
    const call = await newUser();
    for (const answers of [undefined, null, [1], { a: 4 }, { a: -1 }, { a: '1' }, { a: 1.5 }]) {
        assert.equal((await call('POST', `/quizzes/${LIBRARY_ID}/attempts`, { answers })).status, 400);
    }
});

test("nobody can see or change another user's quizzes and results", async () => {
    const [ann, bob] = [await newUser(), await newUser()];
    const { body: quiz } = await ann('POST', '/quizzes/from-topic', topic);
    const { body: attempt } = await ann('POST', `/quizzes/${quiz.id}/attempts`, { answers: {} });
    for (const [method, path] of [['GET', `/quizzes/${quiz.id}`], ['DELETE', `/quizzes/${quiz.id}`], ['GET', `/quizzes/${quiz.id}/questions/${quiz.questions[0].id}/hint`], ['GET', `/attempts/${attempt.id}`]] as const) {
        assert.equal((await bob(method, path)).status, 404, `${method} ${path}`);
    }
    assert.equal((await bob('POST', `/quizzes/${quiz.id}/attempts`, { answers: {} })).status, 404);
    assert.deepEqual((await bob('GET', '/attempts?user=ann')).body, []);
    assert.ok(!(await bob('GET', '/quizzes')).body.quizzes.some((q: any) => q.id === quiz.id));
});

test('deletes only own quizzes and keeps the results readable', async () => {
    const call = await newUser();
    const { body: quiz } = await call('POST', '/quizzes/from-topic', topic);
    const { body: attempt } = await call('POST', `/quizzes/${quiz.id}/attempts`, { answers: {} });
    assert.equal((await call('DELETE', `/quizzes/${quiz.id}`)).status, 204);
    assert.equal((await call('GET', `/quizzes/${quiz.id}`)).status, 404);
    assert.equal((await call('GET', `/attempts/${attempt.id}`)).body.results.length, 3);
    assert.equal((await call('DELETE', `/quizzes/${LIBRARY_ID}`)).status, 403);
});

test('ids that are not ids are simply not found', async () => {
    const call = await newUser();
    for (const path of ['/quizzes/abc', '/quizzes/undefined', '/attempts/abc', '/nothing']) assert.equal((await call('GET', path)).status, 404);
});

test('passes notes on to the AI and keeps the excerpts for the result', async () => {
    const quizFromNotes = goodQuiz();
    ai.body = { ...quizFromNotes, questions: quizFromNotes.questions.map((q) => ({ ...q, excerpt: 'from page 2' })) };
    const call = await newUser();
    const { status, body } = await call('POST', '/quizzes/from-notes', { text: 'Rivers carry water. '.repeat(20), difficulty: 'HARD', count: 3 });
    assert.equal(status, 201);
    assert.equal(ai.calls[0]!.path, '/from-notes');
    assert.doesNotMatch(JSON.stringify(body), /page 2/);
    assert.equal((await call('POST', `/quizzes/${body.id}/attempts`, { answers: {} })).body.results[0].excerpt, 'from page 2');
});

test('checks the input before it costs an AI request', async () => {
    const call = await newUser();
    const notes = { difficulty: 'EASY', count: 3 };
    for (const [path, body] of [
        ['/quizzes/from-topic', { ...topic, count: 500 }], ['/quizzes/from-topic', { ...topic, topic: ' ' }], ['/quizzes/from-topic', { ...topic, difficulty: 'Easy' }],
        ['/quizzes/from-notes', notes], ['/quizzes/from-notes', { ...notes, text: 'too short' }], ['/quizzes/from-notes', { ...notes, pdf: 'not base64!' }], ['/quizzes/from-notes', { ...notes, text: 'x'.repeat(300), pdf: 'JVBERi0=' }],
    ] as const) assert.equal((await call('POST', path, body)).status, 400);
    assert.equal((await call('POST', '/quizzes/from-notes', { ...notes, pdf: 'A'.repeat(4_800_000) })).status, 413);
    assert.equal(ai.calls.length, 0);
});

test('keeps the daily limit for guests and users, also with quick clicks', async () => {
    const guest = await newUser({ claims: { guestUntil: Date.now() + 60_000 } });
    const results = await Promise.all(Array.from({ length: 6 }, () => guest('POST', '/quizzes/from-topic', topic)));
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 201, 429, 429, 429, 429]);
    assert.equal(ai.calls.length, 2);
    assert.equal((await guest('GET', '/quizzes')).body.aiUsesLeft, 0);
    assert.equal((await guest('POST', `/quizzes/${LIBRARY_ID}/attempts`, { answers: {} })).status, 201);
});

test('keeps the limit that all users share', async () => {
    const [ann, bob] = [await newUser(), await newUser()];
    for (let i = 0; i < 4; i++) assert.equal((await ann('POST', '/quizzes/from-topic', topic)).status, 201);
    for (let i = 0; i < 2; i++) assert.equal((await bob('POST', '/quizzes/from-topic', topic)).status, 201);
    const refused = await bob('POST', '/quizzes/from-topic', topic);
    assert.deepEqual([refused.status, refused.body.message], [429, 'The AI has reached its limit for today. Ready-made quizzes still work.']);
});

test('a failed or broken AI answer saves nothing and costs the user nothing', async () => {
    const call = await newUser();
    const broken = goodQuiz();
    broken.questions[0]!.correctIndex = 7;
    for (const [status, body, expected] of [[500, {}, 502], [200, broken, 502], [200, 'text', 502], [422, { message: 'This PDF has no text in it' }, 422]] as const) {
        Object.assign(ai, { status, body });
        const res = await call('POST', '/quizzes/from-topic', topic);
        assert.equal(res.status, expected);
        if (expected === 422) assert.equal(res.body.message, 'This PDF has no text in it');
    }
    const { body } = await call('GET', '/quizzes');
    assert.equal(body.quizzes.filter((q: any) => q.source !== 'LIBRARY').length, 0);
    assert.equal((await UsageModel.find({ _id: /:(?!total)/, count: { $gt: 0 } })).length, 0);
});

test("a guest's quizzes and results disappear with the account", async () => {
    const guestUntil = Date.now() + 60_000;
    const guest = await newUser({ claims: { guestUntil } });
    const { body: quiz } = await guest('POST', '/quizzes/from-topic', topic);
    const { body: attempt } = await guest('POST', `/quizzes/${quiz.id}/attempts`, { answers: {} });
    assert.equal((await QuizModel.findById(quiz.id))!.expiresAt!.getTime(), guestUntil);
    assert.equal((await AttemptModel.findById(attempt.id))!.expiresAt!.getTime(), guestUntil);
});
