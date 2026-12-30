import assert from 'node:assert/strict';
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { after, before, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import { importSPKI, jwtVerify } from 'jose';
import mongoose from 'mongoose';

const keys = generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
process.env.MONGO_URL = process.env.TEST_MONGO_URL ?? 'mongodb://localhost:27018/auth_test';
if (!new URL(process.env.MONGO_URL).pathname.endsWith('_test')) throw new Error('The tests need a database whose name ends in _test');
process.env.JWT_PRIVATE_KEY = Buffer.from(keys.privateKey).toString('base64');
const { app } = await import('../src/app.ts');
const { SessionModel, TriesModel, UserModel } = await import('../src/models.ts');

const server = app.listen(0);
const url = `http://localhost:${(server.address() as AddressInfo).port}/api/auth`;
const newName = () => `u${randomBytes(6).toString('hex')}`;
const password = 'correct-horse';

/** Sends a request and gives back the refresh cookie, the way a browser would keep it. */
async function post(path: string, body?: unknown, cookie = '', visitor = newName()) {
    const res = await fetch(url + path, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie, 'X-Visitor': visitor }, body: body === undefined ? undefined : JSON.stringify(body) });
    const setCookie = res.headers.get('set-cookie') ?? '';
    return { status: res.status, body: await res.json().catch(() => null) as any, setCookie, cookie: setCookie.split(';')[0]! };
}

before(async () => { await post('/refresh'); });
after(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); server.close(); });

test('sign-up logs in and never shows the password hash', async () => {
    const username = newName();
    const res = await post('/signup', { username: ` ${username.toUpperCase()} `, password });
    assert.equal(res.status, 201);
    assert.deepEqual(Object.keys(res.body.user).sort(), ['id', 'isGuest', 'username']);
    assert.equal(res.body.user.username, username);
    const { payload } = await jwtVerify(res.body.accessToken, await importSPKI(keys.publicKey, 'RS256'), { issuer: 'ai-quizzer' });
    assert.equal(payload.sub, res.body.user.id);
    assert.equal(payload.exp! - payload.iat!, 15 * 60);
});

test('the refresh cookie is out of reach for scripts and other sites', async () => {
    const { setCookie } = await post('/guest');
    for (const part of ['HttpOnly', 'SameSite=Strict', 'Path=/api/auth']) assert.match(setCookie, new RegExp(part));
});

test('a username can be taken only once, also at the same moment', async () => {
    const username = newName();
    const all = await Promise.all(Array.from({ length: 5 }, () => post('/signup', { username, password })));
    assert.deepEqual(all.map((r) => r.status).sort(), [201, 409, 409, 409, 409]);
});

test('sign-up refuses bad input', async () => {
    for (const body of [{}, { username: 'ab', password }, { username: 'a b c', password }, { username: newName(), password: 'short' }, { username: { $ne: null }, password }]) {
        assert.equal((await post('/signup', body)).status, 400);
    }
});

test('login accepts only the right password and gives the same answer for unknown names', async () => {
    const username = newName();
    await post('/signup', { username, password });
    assert.equal((await post('/login', { username, password })).status, 200);
    const wrong = await post('/login', { username, password: 'wrong-horse' });
    const unknown = await post('/login', { username: newName(), password });
    assert.deepEqual([wrong.status, wrong.body], [401, { message: 'Wrong username or password' }]);
    assert.deepEqual([unknown.status, unknown.body], [wrong.status, wrong.body]);
});

test('login can not be tricked with a database query', async () => {
    for (const trick of [{ $ne: null }, { $gt: '' }, ['a']]) {
        assert.equal((await post('/login', { username: trick, password })).status, 400);
        assert.equal((await post('/login', { username: newName(), password: trick })).status, 400);
    }
});

test('nobody can log in to a guest account', async () => {
    const guest = await post('/guest');
    assert.equal(guest.body.user.isGuest, true);
    for (const attempt of ['', 'undefined', 'null', password]) assert.equal((await post('/login', { username: guest.body.user.username, password: attempt })).status, 401);
});

test('refresh gives a new access token until logout', async () => {
    const { body, cookie } = await post('/signup', { username: newName(), password });
    const again = await post('/refresh', undefined, cookie);
    assert.equal(again.status, 200);
    assert.deepEqual(again.body.user, body.user);
    assert.equal((await post('/logout', undefined, cookie)).status, 204);
    assert.equal((await post('/refresh', undefined, cookie)).status, 401);
});

test('logging out one browser keeps the other one logged in', async () => {
    const username = newName();
    const first = await post('/signup', { username, password });
    const second = await post('/login', { username, password });
    await post('/logout', undefined, first.cookie);
    assert.equal((await post('/refresh', undefined, second.cookie)).status, 200);
});

test('refresh refuses missing, made-up and expired tokens', async () => {
    assert.equal((await post('/refresh')).status, 401);
    assert.equal((await post('/refresh', undefined, 'refresh_token=made-up')).status, 401);
    const { body, cookie } = await post('/signup', { username: newName(), password });
    await SessionModel.updateMany({ userId: body.user.id }, { expiresAt: new Date(Date.now() - 1000) });
    assert.equal((await post('/refresh', undefined, cookie)).status, 401);
});

test('the database holds no usable passwords or tokens', async () => {
    const { body, cookie } = await post('/signup', { username: newName(), password });
    const stored = JSON.stringify([await UserModel.findById(body.user.id), await SessionModel.find({ userId: body.user.id })]);
    assert.ok(!stored.includes(password) && !stored.includes(cookie.split('=')[1]!));
});

test('the old open addresses are gone', async () => {
    for (const path of ['/getUser', '/verify']) assert.equal((await post(path, { username: { $ne: null } })).status, 404);
});

test('password guessing is stopped after 10 tries a minute, only for that visitor', async () => {
    await TriesModel.init();
    const guess = (visitor: string) => post('/login', { username: 'nobody', password: 'wrong-horse' }, '', visitor);
    // Not across the end of a minute, where counting starts again.
    const left = 60_000 - (Date.now() % 60_000);
    if (left < 5000) await new Promise((resolve) => setTimeout(resolve, left));
    const all = await Promise.all(Array.from({ length: 30 }, () => guess('1.2.3.4')));
    assert.equal(all.filter((r) => r.status === 401).length, 10);
    assert.equal(all.filter((r) => r.status === 429).length, 20);
    assert.equal((await post('/guest', undefined, '', '1.2.3.4')).status, 429);
    assert.equal((await post('/refresh', undefined, '', '1.2.3.4')).status, 401);
    assert.equal((await guess('5.6.7.8')).status, 401);
});
