import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { HttpError } from './lib/httpError.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';
import healthRoutes from './routes/health.routes.js';
import configRoutes from './routes/config.routes.js';
import authRoutes from './routes/auth.routes.js';
import meRoutes from './routes/me.routes.js';
import tenantRoutes from './routes/tenant.routes.js';
import fileRoutes from './routes/file.routes.js';
import shareRoutes from './routes/share.routes.js';
import publicShareRoutes from './routes/publicShare.routes.js';

const app = express();

// Render and other proxies set X-Forwarded-For. Needed for correct rate limits.
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }),
);

// Allow only the frontend origins from env.frontendUrls (FRONTEND_URL plus
// the deployed frontend origin). No wildcard, and no cookies are used: the
// frontend sends the Supabase access token in the Authorization header.
// Registered before body parsing, rate limits and all routes so OPTIONS
// preflight requests get CORS headers without hitting auth checks.
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || env.frontendUrls.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(
        new HttpError(
          403,
          'CORS_NOT_ALLOWED',
          'This origin is not allowed to call the API.',
        ),
      );
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'Accept',
      'Origin',
      'X-Requested-With',
    ],
    // Cross-origin frontends need this header to read download file names.
    exposedHeaders: ['Content-Disposition'],
    optionsSuccessStatus: 204,
    maxAge: 600,
  }),
);

app.use(express.json({ limit: '1mb' }));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler(req, res) {
    res.status(429).json({
      error: 'RATE_LIMITED',
      message: 'Too many attempts. Please wait 15 minutes and try again.',
    });
  },
});

// Public share links get their own limit so they cannot be used to hammer
// storage or the database.
const shareLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler(req, res) {
    res.status(429).json({
      error: 'RATE_LIMITED',
      message: 'Too many requests. Please wait a few minutes and try again.',
    });
  },
});

app.use('/health', healthRoutes);
app.use('/api/config', configRoutes);
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/me', meRoutes);
app.use('/api/tenants', tenantRoutes);
app.use('/api/files', fileRoutes);
app.use('/api/shares', shareRoutes);
app.use('/s', shareLimiter, publicShareRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
