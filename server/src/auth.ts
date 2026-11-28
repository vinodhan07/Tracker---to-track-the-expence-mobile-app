import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Router, type Request, type Response, type NextFunction } from 'express';
import { sql } from './db.js';
import { sendVerificationEmail } from './mailer.js';

export interface AuthRequest extends Request {
  userId?: string;
}

const JWT_SECRET = process.env.JWT_SECRET || 'dev-fallback-secret-change-me';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '30d';

function hashCode(code: string): string {
  return crypto.createHash('sha256').update(code).digest('hex');
}

function generateSixDigitCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

function signToken(userId: string, email: string): string {
  return jwt.sign({ sub: userId, email }, JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const token = header.slice(7);
  try {
    const payload = jwt.verify(token, JWT_SECRET) as { sub: string };
    req.userId = payload.sub;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session token' });
  }
}

export const authRouter = Router();

authRouter.post('/signup', async (req: Request, res: Response) => {
  try {
    const displayName = String(req.body?.displayName || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!displayName) {
      res.status(400).json({ error: 'Name is required' });
      return;
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Valid email is required' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters' });
      return;
    }

    const existing = await sql`
      SELECT id, email_verified FROM users WHERE email = ${email} LIMIT 1
    `;

    const code = generateSixDigitCode();
    const codeHash = hashCode(code);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    const passwordHash = await bcrypt.hash(password, 10);

    if (existing.length > 0) {
      const user = existing[0];
      if (user.email_verified) {
        res.status(409).json({ error: 'An account with this email already exists' });
        return;
      }
      // Unverified account re-signup: refresh password & code
      await sql`
        UPDATE users
        SET display_name = ${displayName},
            password_hash = ${passwordHash},
            verification_token_hash = ${codeHash},
            verification_expires_at = ${expiresAt}
        WHERE id = ${user.id}
      `;
      await sendVerificationEmail(email, displayName, code);
      res.status(200).json({
        message: 'Verification code sent to your email',
        requiresVerification: true,
        email,
      });
      return;
    }

    await sql`
      INSERT INTO users (
        email, password_hash, display_name, email_verified,
        verification_token_hash, verification_expires_at
      )
      VALUES (
        ${email}, ${passwordHash}, ${displayName}, FALSE,
        ${codeHash}, ${expiresAt}
      )
    `;

    await sendVerificationEmail(email, displayName, code);

    res.status(201).json({
      message: 'Account created. Enter the 6-digit code sent to your email.',
      requiresVerification: true,
      email,
    });
  } catch (err) {
    console.error('Signup error:', err);
    const message = err instanceof Error ? err.message : 'Failed to create account';
    res.status(500).json({ error: message });
  }
});

authRouter.post('/verify-email', async (req: Request, res: Response) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();

    if (!email || !code) {
      res.status(400).json({ error: 'Email and verification code are required' });
      return;
    }

    const rows = await sql`
      SELECT id, email, display_name, email_verified, verification_token_hash, verification_expires_at
      FROM users
      WHERE email = ${email}
      LIMIT 1
    `;

    if (rows.length === 0) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }

    const user = rows[0];
    if (user.email_verified) {
      const token = signToken(user.id, user.email);
      res.json({
        token,
        user: {
          id: user.id,
          email: user.email,
          name: user.display_name,
          emailVerified: true,
        },
      });
      return;
    }

    if (!user.verification_token_hash || !user.verification_expires_at) {
      res.status(400).json({ error: 'No active verification code. Please resend.' });
      return;
    }

    if (new Date(user.verification_expires_at).getTime() < Date.now()) {
      res.status(400).json({ error: 'Verification code expired. Please request a new one.' });
      return;
    }

    if (hashCode(code) !== user.verification_token_hash) {
      res.status(400).json({ error: 'Invalid verification code' });
      return;
    }

    await sql`
      UPDATE users
      SET email_verified = TRUE,
          verification_token_hash = NULL,
          verification_expires_at = NULL
      WHERE id = ${user.id}
    `;

    const token = signToken(user.id, user.email);
    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.display_name,
        emailVerified: true,
      },
    });
  } catch (err) {
    console.error('Verify email error:', err);
    res.status(500).json({ error: 'Verification failed' });
  }
});

authRouter.post('/resend-verification', async (req: Request, res: Response) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email) {
      res.status(400).json({ error: 'Email is required' });
      return;
    }

    const rows = await sql`
      SELECT id, display_name, email_verified FROM users WHERE email = ${email} LIMIT 1
    `;
    if (rows.length === 0) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    if (rows[0].email_verified) {
      res.status(400).json({ error: 'Email is already verified' });
      return;
    }

    const code = generateSixDigitCode();
    const codeHash = hashCode(code);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    await sql`
      UPDATE users
      SET verification_token_hash = ${codeHash},
          verification_expires_at = ${expiresAt}
      WHERE id = ${rows[0].id}
    `;

    await sendVerificationEmail(email, rows[0].display_name, code);
    res.json({ message: 'A new verification code has been sent to your email' });
  } catch (err) {
    console.error('Resend verification error:', err);
    res.status(500).json({ error: 'Failed to resend verification code' });
  }
});

authRouter.post('/login', async (req: Request, res: Response) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required' });
      return;
    }

    const rows = await sql`
      SELECT id, email, display_name, password_hash, email_verified
      FROM users
      WHERE email = ${email}
      LIMIT 1
    `;

    if (rows.length === 0) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const user = rows[0];
    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    if (!user.email_verified) {
      const code = generateSixDigitCode();
      const codeHash = hashCode(code);
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      await sql`
        UPDATE users
        SET verification_token_hash = ${codeHash},
            verification_expires_at = ${expiresAt}
        WHERE id = ${user.id}
      `;
      await sendVerificationEmail(user.email, user.display_name, code);
      res.status(403).json({
        error: 'Please verify your email address. A 6-digit OTP has been sent to your email.',
        requiresVerification: true,
        email: user.email,
      });
      return;
    }

    const token = signToken(user.id, user.email);
    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.display_name,
        emailVerified: true,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed' });
  }
});

authRouter.get('/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rows = await sql`
      SELECT id, email, display_name, email_verified
      FROM users
      WHERE id = ${req.userId}
      LIMIT 1
    `;
    if (rows.length === 0) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const u = rows[0];
    res.json({
      id: u.id,
      email: u.email,
      name: u.display_name,
      emailVerified: u.email_verified,
    });
  } catch (err) {
    console.error('Auth me error:', err);
    res.status(500).json({ error: 'Failed to load profile' });
  }
});
