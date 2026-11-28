import 'dotenv/config';
import os from 'node:os';
import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import { sql } from './db.js';
import { authRouter } from './auth.js';
import { syncRouter } from './sync.js';
import { verifySmtpConnection } from './mailer.js';

const app = express();
const port = Number(process.env.PORT || 4000);

app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Request & Error Detection Logger
app.use((req: Request, res: Response, next: NextFunction) => {
  const start = Date.now();
  res.on('finish', () => {
    const ms = Date.now() - start;
    const tag = res.statusCode >= 500 ? '[ERROR]' : res.statusCode >= 400 ? '[WARN]' : '[API]';
    console.log(`${tag} ${new Date().toISOString()} ${req.method} ${req.originalUrl} -> ${res.statusCode} (${ms}ms)`);
  });
  next();
});

app.get('/', (_req, res) => {
  res.json({
    ok: true,
    service: 'MyMoney API',
    endpoints: [
      'GET /health',
      'POST /auth/signup',
      'POST /auth/verify-email',
      'POST /auth/resend-verification',
      'POST /auth/login',
      'GET /auth/me',
      'GET /sync/pull',
      'POST /sync/push',
    ],
  });
});

app.get('/health', async (_req, res) => {
  try {
    await sql`SELECT 1`;
    res.json({ ok: true, db: 'neon-postgresql' });
  } catch (err) {
    console.error('[DB ERROR] Health check failed:', err);
    res.status(500).json({ ok: false, error: 'Database unreachable' });
  }
});

app.use('/auth', authRouter);
app.use('/sync', syncRouter);

// 404 Handler
app.use((req: Request, res: Response) => {
  console.warn(`[404] Route not found: ${req.method} ${req.originalUrl}`);
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
});

// Global Error Handler
app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
  const message = err instanceof Error ? err.message : 'Unexpected server error';
  console.error(`[SERVER ERROR] ${req.method} ${req.originalUrl}:`, err);
  res.status(500).json({ error: message });
});

process.on('unhandledRejection', (reason) => {
  console.error('[UNHANDLED REJECTION]', reason);
});

process.on('uncaughtException', (err) => {
  console.error('[UNCAUGHT EXCEPTION]', err);
});

function getLanAddresses(): string[] {
  const nets = os.networkInterfaces();
  const ips: string[] = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

app.listen(port, '0.0.0.0', async () => {
  console.log(`MyMoney API server listening on http://localhost:${port}`);
  console.log(`  - Android Emulator: http://10.0.2.2:${port}`);
  for (const ip of getLanAddresses()) {
    console.log(`  - Phone / LAN:      http://${ip}:${port}`);
  }
  try {
    await sql`SELECT 1`;
    console.log('[DB] Connected to Neon PostgreSQL');
  } catch (err) {
    console.error('[DB ERROR] Could not connect to Neon PostgreSQL on startup:', err);
  }
  await verifySmtpConnection();
});
