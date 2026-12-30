// Creates .env with fresh random keys. An existing file is never changed.
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const file = new URL('../.env', import.meta.url);
if (existsSync(file)) {
    console.log('.env already exists, nothing changed.');
} else {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', {
        modulusLength: 2048,
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
        publicKeyEncoding: { type: 'spki', format: 'pem' },
    });
    const values = {
        MONGO_PASSWORD: randomBytes(18).toString('hex'),
        JWT_PRIVATE_KEY: Buffer.from(privateKey).toString('base64'),
        JWT_PUBLIC_KEY: Buffer.from(publicKey).toString('base64'),
    };
    const example = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
    writeFileSync(file, example.replace(/^(\w+)=$/gm, (line, name) => (values[name] ? `${name}=${values[name]}` : line)), { mode: 0o600 });
    console.log('Created .env with new keys. Add your own GROQ_API_KEY to it to make AI quizzes.');
}
