import 'dotenv/config';
import express from 'express';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import cors from 'cors';

import config from './config.js';
import { initDb, pool } from './db/postgres.js';
import redis from './db/redis.js';
import { QuestionPool } from './questions/QuestionPool.js';
import { RoomManager } from './game/RoomManager.js';
import { registerSocketHandlers } from './socket/handlers.js';

// ─── Route imports ────────────────────────────────────────────────────────────
import authRoutes from './auth/routes.js';
import userRoutes from './routes/users.js';
import friendRoutes from './routes/friends.js';
import roomRoutes from './routes/rooms.js';

// ─── Express app setup ────────────────────────────────────────────────────────
const app = express();

app.use(cors({
  origin: config.clientUrl,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
}));

app.use(express.json({ limit: '1mb' }));

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ─── API routes ───────────────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/friends', friendRoutes);
app.use('/api/rooms', roomRoutes);

// 404 handler for unmatched API routes
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Global error handler
app.use((err, _req, res, _next) => {
  console.error('[express] Unhandled error:', err.message);
  res.status(500).json({ error: 'An unexpected error occurred.' });
});

// ─── HTTP + Socket.IO server ──────────────────────────────────────────────────
const httpServer = createServer(app);

const io = new SocketIOServer(httpServer, {
  cors: {
    origin: config.clientUrl,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  transports: ['websocket', 'polling'],
  pingTimeout: 60000,
  pingInterval: 25000,
});

// ─── Startup ──────────────────────────────────────────────────────────────────
async function main() {
  console.log('[server] Starting QuizRush server...');

  // Connect to Redis
  try {
    await redis.connect();
    console.log('[server] Redis connected.');
  } catch (err) {
    console.error('[server] Redis connection failed:', err.message);
    console.warn('[server] Continuing without Redis — room persistence disabled.');
  }

  // Initialise PostgreSQL schema
  try {
    await initDb();
    console.log('[server] PostgreSQL ready.');
  } catch (err) {
    console.error('[server] PostgreSQL init failed:', err.message);
    process.exit(1);
  }

  // Initialise question pool (loads from DB + AI-generates if needed)
  const questionPool = new QuestionPool();
  try {
    await questionPool.init();
    console.log(`[server] Question pool ready (${questionPool.size()} questions).`);
  } catch (err) {
    console.error('[server] Question pool init failed:', err.message);
    console.warn('[server] Continuing with empty pool — questions will be generated on demand.');
  }

  // Instantiate room manager
  const roomManager = new RoomManager(io, questionPool);

  // Register socket handlers
  registerSocketHandlers(io, roomManager, questionPool);

  // Start listening
  httpServer.listen(config.port, () => {
    console.log(`[server] QuizRush listening on port ${config.port}`);
    console.log(`[server] CORS allowed origin: ${config.clientUrl}`);
  });
}

// ─── Graceful shutdown ────────────────────────────────────────────────────────
async function shutdown(signal) {
  console.log(`\n[server] Received ${signal}. Shutting down gracefully...`);

  httpServer.close(() => {
    console.log('[server] HTTP server closed.');
  });

  try {
    await pool.end();
    console.log('[server] PostgreSQL pool closed.');
  } catch (_) {}

  try {
    await redis.quit();
    console.log('[server] Redis connection closed.');
  } catch (_) {}

  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

process.on('uncaughtException', (err) => {
  console.error('[server] Uncaught exception:', err.message, err.stack);
  // Don't exit — keep server alive for non-fatal errors
});

process.on('unhandledRejection', (reason) => {
  console.error('[server] Unhandled rejection:', reason);
});

main().catch((err) => {
  console.error('[server] Fatal startup error:', err.message);
  process.exit(1);
});

export { app, io, httpServer };
