import { app } from './app.ts';
import { config } from './config.ts';

// Vercel starts the exported app by itself.
if (!process.env.VERCEL) app.listen(config.port, () => console.log(`auth-service on port ${config.port}`));

export default app;
