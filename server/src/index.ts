import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { sql } from './db.js';
import { authRouter } from './auth.js';
import { syncRouter } from './sync.js';

const app = express();
const port = Number(process.env.PORT || 4000);

app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/health', async (_req, res) => {
  try {
    await sql`SELECT 1`;
    res.json({ ok: true, db: 'neon-postgresql' });
  } catch (err) {
    console.error('Health check failed:', err);
    res.status(500).json({ ok: false, error: 'Database unreachable' });
  }
});

app.use('/auth', authRouter);
app.use('/sync', syncRouter);

app.listen(port, () => {
  console.log(`MyMoney API server listening on http://localhost:${port}`);
});
