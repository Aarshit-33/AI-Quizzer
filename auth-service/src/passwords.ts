import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify<string, Buffer, number, Buffer>(scrypt);

export async function hashPassword(password: string): Promise<string> {
    const salt = randomBytes(16);
    return `${salt.toString('hex')}:${(await derive(password, salt, 64)).toString('hex')}`;
}

/** Without a stored hash it does the same work and says no, so the response time doesn't show which usernames exist. */
export async function checkPassword(password: string, stored?: string | null): Promise<boolean> {
    const [salt, hash] = (stored ?? `${'0'.repeat(32)}:${'0'.repeat(128)}`).split(':');
    const actual = await derive(password, Buffer.from(salt!, 'hex'), 64);
    return timingSafeEqual(actual, Buffer.from(hash!, 'hex')) && !!stored;
}
