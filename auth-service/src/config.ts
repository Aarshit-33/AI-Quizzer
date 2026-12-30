function required(name: string): string {
    const value = process.env[name];
    if (!value) throw new Error(`Set ${name}. See .env.example.`);
    return value;
}

export const config = {
    mongoUrl: required('MONGO_URL'),
    /** PEM keys, stored as base64 so they fit on one line. Only this service has the private one. */
    privateKey: Buffer.from(required('JWT_PRIVATE_KEY'), 'base64').toString(),
    /** Browsers send a "secure" cookie only over https, so not on a developer's own computer. */
    secureCookies: process.env.NODE_ENV === 'production' && process.env.INSECURE_COOKIES !== 'true',
    port: Number(process.env.PORT) || 5001,
};
