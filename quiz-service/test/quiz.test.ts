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
const goodQuiz = () => ({ title: 'Rivers', questions: [0, 1, 2].map((i) => ({ text: `Question ${i}`, topic: i === 2 ? 'Lakes' : 'Rivers', options: ['a', 'b', 'c', 'd'], correctIndex: i, hint: `SECRET hint ${i}`, explanation: `SECRET reason ${i}` })) });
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
type Call = Awaited<ReturnType<typeof newUser>>;

/** Starts a quiz, answers by position (null skips a question) and hands it in. */
async function take(call: Call, quizPath: string, chosen: (number | null)[] = []) {
    const { body: attempt } = await call('POST', `${quizPath}/attempts`);
    const answers = Object.fromEntries(chosen.flatMap((option, i) => (option === null ? [] : [[attempt.questions[i].id, option]])));
    if (Object.keys(answers).length) assert.equal((await call('PUT', `/attempts/${attempt.id}/answers`, { answers })).status, 204);
    return (await call('POST', `/attempts/${attempt.id}/finish`)).body;
}
const makeQuiz = async (call: Call, extra = {}) => (await call('POST', '/quizzes/from-topic', { ...topic, ...extra })).body;
const share = async (call: Call, quiz: { id: string }) => (await call('POST', `/quizzes/${quiz.id}/share`)).body.shareCode as string;
const runOut = (id: string, msAgo = 10_000) => AttemptModel.updateOne({ _id: id }, { $set: { deadline: new Date(Date.now() - msAgo) } });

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
    const [call, friend] = [await newUser(), await newUser()];
    const created = await call('POST', '/quizzes/from-topic', topic);
    assert.equal(created.status, 201);
    const code = await share(call, created.body);
    const started = await call('POST', `/quizzes/${created.body.id}/attempts`);
    const seen = [created, started, await call('GET', `/attempts/${started.body.id}`), await call('GET', '/quizzes'), await call('GET', `/quizzes/${created.body.id}`), await friend('GET', `/shared/${code}`), await friend('POST', `/shared/${code}/attempts`)];
    for (const { body } of seen) assert.doesNotMatch(JSON.stringify(body), /SECRET|correctIndex|explanation|hint/i);
    assert.deepEqual(Object.keys(started.body.questions[0]).sort(), ['chosenIndex', 'id', 'options', 'text']);
});

test('gives the hint for one question when asked, and nothing else', async () => {
    const call = await newUser();
    const { body } = await call('POST', `/quizzes/${(await makeQuiz(call)).id}/attempts`);
    assert.deepEqual((await call('GET', `/attempts/${body.id}/questions/${body.questions[1].id}/hint`)).body, { hint: 'SECRET hint 1' });
    assert.equal((await call('GET', `/attempts/${body.id}/questions/${LIBRARY_ID}/hint`)).status, 404);
});

test('counts the score on the server', async () => {
    const call = await newUser();
    const quiz = await makeQuiz(call);
    const first = await take(call, `/quizzes/${quiz.id}`, [0, 3]);
    assert.deepEqual([first.status, first.score, first.total], ['DONE', 1, 3]);
    assert.deepEqual(first.results.map((r: any) => [r.chosenIndex, r.correctIndex]), [[0, 0], [3, 1], [null, 2]]);
    assert.equal(first.results[1].explanation, 'SECRET reason 1');

    await take(call, `/quizzes/${quiz.id}`, [0, 1, 2]);
    await take(call, `/quizzes/${quiz.id}`);
    assert.deepEqual((await call('GET', '/attempts')).body.map((a: any) => a.score), [0, 3, 1]);
    assert.equal((await call('GET', '/quizzes')).body.quizzes.find((q: any) => q.id === quiz.id).bestScore, 3);
});

test('refuses answers that make no sense and ignores questions of other quizzes', async () => {
    const call = await newUser();
    const { body } = await call('POST', `/quizzes/${LIBRARY_ID}/attempts`);
    for (const answers of [undefined, null, [1], { a: 4 }, { a: -1 }, { a: '1' }, { a: 1.5 }]) {
        assert.equal((await call('PUT', `/attempts/${body.id}/answers`, { answers })).status, 400);
    }
    assert.equal((await call('PUT', `/attempts/${body.id}/answers`, { answers: { [LIBRARY_ID]: 1, '$set': 1 } })).status, 204);
    assert.ok((await call('GET', `/attempts/${body.id}`)).body.questions.every((q: any) => q.chosenIndex === null));
});

test('the clock keeps running after a reload or a second start', async () => {
    const call = await newUser();
    const quiz = await makeQuiz(call, { minutes: 5 });
    const starts = await Promise.all(Array.from({ length: 4 }, () => call('POST', `/quizzes/${quiz.id}/attempts`)));
    assert.equal(new Set(starts.map((s) => s.body.id)).size, 1);
    const id = starts[0]!.body.id;
    assert.ok(starts[0]!.body.msLeft > 290_000 && starts[0]!.body.msLeft <= 300_000);
    await AttemptModel.updateOne({ _id: id }, { $set: { deadline: new Date(Date.now() + 60_000) } });
    const again = await call('POST', `/quizzes/${quiz.id}/attempts`);
    assert.equal(again.body.id, id);
    assert.equal((await call('GET', `/quizzes/${quiz.id}`)).body.isStarted, true);
    assert.ok(again.body.msLeft <= 60_000);
});

test('answers count until the time is up, and not after', async () => {
    const call = await newUser();
    const quiz = await makeQuiz(call, { minutes: 5 });
    const { body } = await call('POST', `/quizzes/${quiz.id}/attempts`);
    const [q0, q1] = body.questions.map((q: any) => q.id);
    await call('PUT', `/attempts/${body.id}/answers`, { answers: { [q0]: 0 } });
    await runOut(body.id);
    assert.equal((await call('PUT', `/attempts/${body.id}/answers`, { answers: { [q1]: 1 } })).status, 409);
    // Nobody pressed "finish", but the result is there.
    const done = (await call('GET', `/attempts/${body.id}`)).body;
    assert.deepEqual([done.status, done.score], ['DONE', 1]);
    assert.ok(new Date(done.finishedAt).getTime() < Date.now() - 5000, 'it ended when the time was up, not when someone looked');
    assert.equal((await call('PUT', `/attempts/${body.id}/answers`, { answers: { [q1]: 1 } })).status, 409);
    assert.notEqual((await call('POST', `/quizzes/${quiz.id}/attempts`)).body.id, body.id);
});

test('an answer sent in the last moment still counts', async () => {
    const call = await newUser();
    const { body } = await call('POST', `/quizzes/${(await makeQuiz(call, { minutes: 1 })).id}/attempts`);
    await runOut(body.id, 500);
    assert.equal((await call('PUT', `/attempts/${body.id}/answers`, { answers: { [body.questions[0].id]: 0 } })).status, 204);
    assert.equal((await call('POST', `/attempts/${body.id}/finish`)).body.score, 1);
});

test('finishing twice changes nothing', async () => {
    const call = await newUser();
    const done = await take(call, `/quizzes/${LIBRARY_ID}`, [1]);
    const again = await call('POST', `/attempts/${done.id}/finish`);
    assert.deepEqual([again.status, again.body.finishedAt], [200, done.finishedAt]);
});

test("nobody can see or change another user's quizzes and results", async () => {
    const [ann, bob] = [await newUser(), await newUser()];
    const quiz = await makeQuiz(ann);
    const { body: attempt } = await ann('POST', `/quizzes/${quiz.id}/attempts`);
    for (const [method, path, body] of [
        ['GET', `/quizzes/${quiz.id}`], ['DELETE', `/quizzes/${quiz.id}`], ['POST', `/quizzes/${quiz.id}/attempts`], ['POST', `/quizzes/${quiz.id}/share`], ['DELETE', `/quizzes/${quiz.id}/share`],
        ['GET', `/attempts/${attempt.id}`], ['POST', `/attempts/${attempt.id}/finish`], ['PUT', `/attempts/${attempt.id}/answers`, { answers: { [attempt.questions[0].id]: 0 } }], ['GET', `/attempts/${attempt.id}/questions/${attempt.questions[0].id}/hint`],
    ] as const) assert.equal((await bob(method, path, body)).status, 404, `${method} ${path}`);
    assert.equal((await ann('GET', `/attempts/${attempt.id}`)).body.status, 'OPEN');
    assert.deepEqual((await bob('GET', '/attempts?user=ann')).body, []);
    assert.ok(!(await bob('GET', '/quizzes')).body.quizzes.some((q: any) => q.id === quiz.id));
});

test('deletes only own quizzes and keeps the results readable', async () => {
    const call = await newUser();
    const quiz = await makeQuiz(call);
    const attempt = await take(call, `/quizzes/${quiz.id}`);
    assert.equal((await call('DELETE', `/quizzes/${quiz.id}`)).status, 204);
    assert.equal((await call('GET', `/quizzes/${quiz.id}`)).status, 404);
    assert.equal((await call('GET', `/attempts/${attempt.id}`)).body.results.length, 3);
    for (const [method, path] of [['DELETE', ''], ['POST', '/share']] as const) assert.equal((await call(method, `/quizzes/${LIBRARY_ID}${path}`)).status, 403);
});

test('ids that are not ids are simply not found', async () => {
    const call = await newUser();
    for (const path of ['/quizzes/abc', '/quizzes/undefined', '/attempts/abc', '/shared/abc', '/nothing']) assert.equal((await call('GET', path)).status, 404);
});

test('a shared link works for users and guests until the owner stops it', async () => {
    const [ann, bob, guest] = [await newUser({ claims: { username: 'ann' } }), await newUser({ claims: { username: 'bob' } }), await newUser({ claims: { username: 'guest-1', guestUntil: Date.now() + 60_000 } })];
    const quiz = await makeQuiz(ann);
    const [code, sameCode] = await Promise.all([share(ann, quiz), share(ann, quiz)]);
    assert.equal(code, sameCode);
    assert.ok(code.length >= 12);
    const seen = (await bob('GET', `/shared/${code}`)).body;
    assert.deepEqual([seen.title, seen.ownerName, seen.isOwner], ['Rivers', 'ann', false]);
    for (const call of [bob, guest]) assert.equal((await take(call, `/shared/${code}`, [0, 1])).score, 2);

    assert.equal((await ann('DELETE', `/quizzes/${quiz.id}/share`)).status, 204);
    assert.equal((await bob('GET', `/shared/${code}`)).status, 404);
    assert.equal((await bob('POST', `/shared/${code}/attempts`)).status, 404);
    assert.notEqual(await share(ann, quiz), code);
});

test('the leaderboard counts first tries, best score first, then the fastest', async () => {
    const [ann, bob, cat] = await Promise.all(['ann', 'bob', 'cat'].map((username) => newUser({ claims: { username } }))) as [Call, Call, Call];
    const quiz = await makeQuiz(ann);
    const path = `/shared/${await share(ann, quiz)}`;
    const slow = await take(ann, path, [0, 1]);
    await AttemptModel.updateOne({ _id: slow.id }, { $set: { startedAt: new Date(Date.now() - 60_000) } });
    await take(bob, path, [0, 1]);
    await take(cat, path, [0]);
    await take(cat, path, [0, 1, 2]);
    const { body } = await bob('GET', path);
    assert.deepEqual(body.leaderboard.map((r: any) => [r.name, r.score, r.isYou]), [['bob', 2, true], ['ann', 2, false], ['cat', 1, false]]);
    assert.ok(!('userId' in body.leaderboard[0]));
});

test('only the owner sees how hard each question was', async () => {
    const [ann, bob] = [await newUser(), await newUser()];
    const quiz = await makeQuiz(ann);
    const path = `/shared/${await share(ann, quiz)}`;
    await take(ann, path, [0, 1]);
    await take(bob, path, [0, 3]);
    assert.deepEqual((await ann('GET', `/quizzes/${quiz.id}`)).body.questionStats, [{ text: 'Question 0', people: 2, correct: 2 }, { text: 'Question 1', people: 2, correct: 1 }, { text: 'Question 2', people: 2, correct: 0 }]);
    assert.deepEqual((await bob('GET', path)).body.questionStats, []);
});

test('progress shows what is mastered and what is weak', async () => {
    const call = await newUser();
    assert.deepEqual((await call('GET', '/progress')).body, { quizzesTaken: 0, averageScore: null, history: [], topics: [] });
    const quiz = await makeQuiz(call);
    await take(call, `/quizzes/${quiz.id}`, [3, 3, 3]);
    for (let i = 0; i < 2; i++) await take(call, `/quizzes/${quiz.id}`, [0, 1, 3]);
    const status = async () => Object.fromEntries((await call('GET', '/progress')).body.topics.map((t: any) => [t.name, [t.status, t.correct, t.answered]]));
    assert.deepEqual(await status(), { Lakes: ['WEAK', 0, 3], Rivers: ['LEARNING', 4, 6] });
    // Old mistakes stop counting after enough good answers.
    for (let i = 0; i < 3; i++) await take(call, `/quizzes/${quiz.id}`, [0, 1, 3]);
    assert.deepEqual((await status()).Rivers, ['MASTERED', 10, 10]);
    const { body } = await call('GET', '/progress');
    assert.equal(body.quizzesTaken, 6);
    assert.deepEqual(body.history.map((h: any) => Math.round(h.share * 100)), [0, 67, 67, 67, 67, 67]);
});

test('a few lucky answers do not make a topic mastered', async () => {
    const call = await newUser();
    await take(call, `/quizzes/${(await makeQuiz(call)).id}`, [0, 1, 2]);
    assert.ok((await call('GET', '/progress')).body.topics.every((t: any) => t.status === 'LEARNING'));
});

test('a progress test uses past mistakes and counts for the same topic', async () => {
    const call = await newUser();
    assert.equal((await call('POST', '/quizzes/practice', { topic: 'Lakes' })).status, 404);
    await take(call, `/quizzes/${(await makeQuiz(call)).id}`, [0, 1, 3]);
    const { status, body } = await call('POST', '/quizzes/practice', { topic: 'lakes' });
    assert.deepEqual([status, body.source, body.topics, body.minutes, body.difficulty], [201, 'PRACTICE', ['Lakes'], 5, 'EASY']);
    const { path, body: sent } = ai.calls.at(-1)!;
    assert.deepEqual([path, sent.topic, sent.mistakes, sent.known_topics.toSorted()], ['/from-topic', 'Lakes', ['Question 2'], ['Lakes', 'Rivers']]);
});

test('passes notes on to the AI and keeps the excerpts for the result', async () => {
    const quizFromNotes = goodQuiz();
    ai.body = { ...quizFromNotes, questions: quizFromNotes.questions.map((q) => ({ ...q, excerpt: 'from page 2' })) };
    const call = await newUser();
    const { status, body } = await call('POST', '/quizzes/from-notes', { text: 'Rivers carry water. '.repeat(20), difficulty: 'HARD', count: 3 });
    assert.equal(status, 201);
    assert.equal(ai.calls[0]!.path, '/from-notes');
    assert.doesNotMatch(JSON.stringify((await call('POST', `/quizzes/${body.id}/attempts`)).body), /page 2/);
    assert.equal((await take(call, `/quizzes/${body.id}`)).results[0].excerpt, 'from page 2');
});

test('checks the input before it costs an AI request', async () => {
    const call = await newUser();
    const notes = { difficulty: 'EASY', count: 3 };
    for (const [path, body] of [
        ['/quizzes/from-topic', { ...topic, count: 500 }], ['/quizzes/from-topic', { ...topic, topic: ' ' }], ['/quizzes/from-topic', { ...topic, difficulty: 'Easy' }], ['/quizzes/from-topic', { ...topic, minutes: 0 }], ['/quizzes/practice', {}],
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
    assert.equal((await guest('POST', `/quizzes/${LIBRARY_ID}/attempts`)).status, 201);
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
    const attempt = await take(guest, `/quizzes/${quiz.id}`);
    assert.equal((await QuizModel.findById(quiz.id))!.expiresAt!.getTime(), guestUntil);
    assert.equal((await AttemptModel.findById(attempt.id))!.expiresAt!.getTime(), guestUntil);
});
