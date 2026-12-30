function required(name: string): string {
    const value = process.env[name];
    if (!value) throw new Error(`Set ${name}. See .env.example.`);
    return value;
}

/** Online, all services share one address for the database server. Each one only uses its own database on it. */
function atlasUrl(database: string): string {
    const url = new URL(required('ATLAS_URL'));
    url.pathname = database;
    return url.href;
}

export const config = {
    mongoUrl: process.env.MONGO_URL ?? atlasUrl('auth'),
    /** PEM keys, stored as base64 so they fit on one line. Only this service has the private one. */
    privateKey: Buffer.from(required('JWT_PRIVATE_KEY'), 'base64').toString(),
    /** Browsers send a "secure" cookie only over https, so not on a developer's own computer. */
    secureCookies: process.env.NODE_ENV === 'production' && process.env.INSECURE_COOKIES !== 'true',
    port: Number(process.env.PORT) || 5001,
};
