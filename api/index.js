// Vercel serverless entry point: every /api/* request is routed here (see vercel.json).
// The Express app connects to MySQL lazily on the first request.
import app from '../server/src/index.js';

export default app;
