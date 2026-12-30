function required(name: string): string {
    const value = process.env[name];
    if (!value) throw new Error(`Set ${name}. See .env.example.`);
    return value;
}

export const config = {
    mongoUrl: required('MONGO_URL'),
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
