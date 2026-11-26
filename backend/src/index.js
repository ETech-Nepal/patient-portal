import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import pinoHttp from 'pino-http';
import { config } from './config.js';
import { logger } from './lib/logger.js';
import { authRouter } from './routes/auth.js';
import { meRouter } from './routes/me.js';

const app = express();
// Behind a TLS-terminating proxy in production — needed for correct client IPs
// (rate limiting) and secure-cookie handling.
app.set('trust proxy', 1);
app.use(helmet());
app.use(express.json({ limit: '1mb' }));
app.use(pinoHttp({ logger }));

// Global safety net; auth routes get a much tighter limit below.
const globalLimiter = rateLimit({ windowMs: 60_000, limit: 100, standardHeaders: true, legacyHeaders: false });
app.use(globalLimiter);

// CORS — allow the patient frontend origin, with credentials for the bearer flow.
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', config.CORS_ORIGIN);
  res.header('Vary', 'Origin');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.get('/health', (_req, res) => res.json({ status: 'ok' }));

// Tight limiter on the login surface — the main brute-force / enumeration target.
const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 20,                 // per IP per 15 min across all /auth endpoints
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'too many attempts, please try again later' },
});
app.use('/auth', authLimiter, authRouter);
app.use('/me', meRouter);

app.use((err, _req, res, _next) => {
  logger.error({ err: err.message, stack: err.stack }, 'unhandled error');
  res.status(500).json({ error: 'internal error' });
});

app.listen(config.PORT, () => {
  logger.info(`Patient-portal backend listening on :${config.PORT}`);
});
