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
    mongoUrl: process.env.MONGO_URL ?? atlasUrl('quiz'),
    /** PEM key as base64. It can check tokens but not create them. */
    publicKey: Buffer.from(required('JWT_PUBLIC_KEY'), 'base64').toString(),
    aiUrl: required('AI_URL'),
    port: Number(process.env.PORT) || 5002,
    /** New AI quizzes per day. The total protects the free AI plan, which all users share. */
    dailyLimits: {
        guest: Number(process.env.AI_DAILY_GUEST) || 2,
        user: Number(process.env.AI_DAILY_USER) || 10,
        total: Number(process.env.AI_DAILY_TOTAL) || 60,
    },
};
