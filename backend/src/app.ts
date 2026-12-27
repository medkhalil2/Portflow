import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { createServer } from 'http';
import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { sanitizeRequest } from './middleware/sanitize.js';
import authRoutes from './routes/auth.routes.js';
import shippingLinesRoutes from './routes/shipping-lines.routes.js';
import vesselsRoutes from './routes/vessels.routes.js';
import berthsRoutes from './routes/berths.routes.js';
import vesselCallsRoutes from './routes/vessel-calls.routes.js';
import reportsRoutes from './routes/reports.routes.js';
import { initializeSocketIO } from './websocket/server.js';
import { statusAutomationService } from './services/status-automation.service.js';

const app = express();
const httpServer = createServer(app);

// Initialize Socket.io
const io = initializeSocketIO(httpServer);
app.set('io', io);

// Trust proxy for rate limiting behind reverse proxy
app.set('trust proxy', 1);

// Security middleware
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

// CORS
app.use(cors({
  origin: env.FRONTEND_URL,
  credentials: true,
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: env.NODE_ENV === 'production' ? 200 : 2000, // avoid false 429s during polling & dev
  message: { error: 'Too many requests, please try again later' },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/', limiter);

// Stricter rate limit for auth. Only counts failed attempts so a user who signs
// in successfully many times (or refreshes a token) is not locked out, while
// password guessing is still throttled.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: 'Too many authentication attempts, please try again later' },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
});
// Scoped to the credential-checking endpoints. `/auth/me` and `/auth/refresh`
// are polled during normal use and must not consume the login budget.
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

// Body parsing
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

// Strip Mongo operator injection from query/body/params before any route reads them
app.use(sanitizeRequest);

// Logging
app.use(morgan('dev'));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/shipping-lines', shippingLinesRoutes);
app.use('/api/vessels', vesselsRoutes);
app.use('/api/berths', berthsRoutes);
app.use('/api/vessel-calls', vesselCallsRoutes);
app.use('/api/reports', reportsRoutes);

// 404 handler
app.use(notFoundHandler);

// Error handler
app.use(errorHandler);

// Graceful shutdown
let shuttingDown = false;
const shutdown = async (signal: string) => {
  if (shuttingDown) return;
  shuttingDown = true;

  console.log(`${signal} received, shutting down gracefully...`);
  statusAutomationService.stop();

  // Force close if the graceful path stalls. `unref()` keeps this timer from
  // holding the event loop open for 10s on an otherwise clean shutdown.
  const forceExit = setTimeout(() => {
    console.error('Forced shutdown after timeout');
    process.exit(1);
  }, 10000);
  forceExit.unref();

  httpServer.close(async () => {
    try {
      await disconnectDB();
      console.log('Server closed');
      clearTimeout(forceExit);
      process.exit(0);
    } catch (error) {
      console.error('Error during shutdown:', error);
      process.exit(1);
    }
  });
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// Start server
async function start(): Promise<void> {
  try {
    await connectDB();

    // Start status automation
    statusAutomationService.start();

    const port = env.PORT;
    httpServer.listen(port, () => {
      console.log(`Server running on port ${port} in ${env.NODE_ENV} mode`);
      console.log(`WebSocket server ready`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

start();

export { app, httpServer, io };