// Checks the running app through the gateway, the way a browser uses it. Start it first with "npm start".
// Wait a minute before running it again, because it uses up the login limit.
import assert from 'node:assert/strict';

const url = process.argv[2] ?? 'http://localhost:8000';
let token = '';

async function call(method, path, body, headers = {}) {
    const res = await fetch(url + path, {
        method,
        headers: { 'Content-Type': 'application/json', ...(token && { authorization: `Bearer ${token}` }), ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, headers: res.headers, body: await res.json().catch(() => null) };
}

async function check(name, run) {
    try {
        await run();
        console.log(`ok    ${name}`);
    } catch (err) {
        process.exitCode = 1;
        console.log(`FAIL  ${name}: ${err.message.split('\n').slice(0, 5).join(' ')}`);
    }
}

let cookie = '';
await check('quizzes need a login', async () => {
    assert.equal((await call('GET', '/api/quizzes')).status, 401);
    assert.equal((await call('GET', '/api/quizzes', undefined, { authorization: 'Bearer made.up.token' })).status, 401);
});
await check('a guest gets in, and the refresh cookie works through the gateway', async () => {
    const guest = await call('POST', '/api/auth/guest');
    assert.equal(guest.status, 201);
    cookie = guest.headers.get('set-cookie').split(';')[0];
    const again = await call('POST', '/api/auth/refresh', undefined, { cookie });
    assert.equal(again.body.user.id, guest.body.user.id);
    token = again.body.accessToken;
});
await check('a changed token is refused', async () => {
    const [head, payload, signature] = token.split('.');
    const changed = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(payload, 'base64url')), sub: 'someone-else' })).toString('base64url');
    assert.equal((await call('GET', '/api/quizzes', undefined, { authorization: `Bearer ${head}.${changed}.${signature}` })).status, 401);
});
await check('a guest can take a ready-made quiz and see the result', async () => {
    const { body } = await call('GET', '/api/quizzes');
    assert.equal(body.quizzes.length, 4);
    const started = await call('POST', `/api/quizzes/${body.quizzes[0].id}/attempts`);
    assert.equal(started.status, 201);
    assert.ok(!JSON.stringify(started.body).includes('correctIndex'));
    const attempt = `/api/attempts/${started.body.id}`;
    assert.equal((await call('PUT', `${attempt}/answers`, { answers: { [started.body.questions[0].id]: 0 } })).status, 204);
    const result = await call('POST', `${attempt}/finish`);
    assert.deepEqual([result.status, result.body.total], [200, 5]);
    assert.equal((await call('GET', '/api/attempts')).body.length, 1);
});
await check('progress and shared links are open to users, and only to them', async () => {
    assert.equal((await call('GET', '/api/progress')).body.quizzesTaken, 1);
    assert.match((await call('GET', '/api/shared/unknown')).body.message, /link/);
    for (const path of ['/api/progress', '/api/shared/unknown']) assert.equal((await call('GET', path, undefined, { authorization: '' })).status, 401);
});
await check('the AI service can not be reached from outside', async () => {
    for (const path of ['/from-topic', '/from-notes', '/api/ai', '/ai/from-topic']) assert.ok([404, 405].includes((await call('POST', path, {})).status), path);
});
await check('answers do not reveal which software runs here', async () => {
    const { headers } = await call('GET', '/api/quizzes');
    for (const name of ['server', 'via', 'x-powered-by']) assert.doesNotMatch(headers.get(name) ?? '', /kong|express/i);
});
// Tries are counted per clock minute, so up to 20 can pass if a new minute starts in between.
await check('password guessing is stopped after 10 tries a minute', async () => {
    const tries = await Promise.all(Array.from({ length: 40 }, () => call('POST', '/api/auth/login', { username: 'nobody', password: 'wrong-horse' })));
    assert.ok(tries.filter((t) => t.status === 401).length <= 20, tries.map((t) => t.status).join());
    assert.equal((await call('GET', '/api/quizzes')).status, 200, 'the rest must keep working');
});
