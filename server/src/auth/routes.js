import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query } from '../db/postgres.js';
import config from '../config.js';

const router = Router();

const BCRYPT_ROUNDS = 12;
const JWT_EXPIRES = '7d';

function generateToken(userId, username) {
  return jwt.sign({ userId, username }, config.jwtSecret, { expiresIn: JWT_EXPIRES });
}

function sanitiseUser(row) {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    displayName: row.display_name || row.username,
    avatarUrl: row.avatar_url || null,
    createdAt: row.created_at,
  };
}

// POST /api/auth/register
router.post('/register', async (req, res) => {
  const { username, email, password } = req.body;

  if (!username || !email || !password) {
    return res.status(400).json({ error: 'username, email, and password are required.' });
  }
  if (username.length < 3 || username.length > 32) {
    return res.status(400).json({ error: 'Username must be 3–32 characters.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Invalid email address.' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  }

  try {
    // Check uniqueness
    const existing = await query(
      'SELECT id FROM users WHERE email = $1 OR username = $2',
      [email.toLowerCase(), username.toLowerCase()]
    );
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'Email or username already in use.' });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    const insertResult = await query(
      `INSERT INTO users (username, email, password_hash, display_name)
       VALUES ($1, $2, $3, $4)
       RETURNING id, username, email, display_name, avatar_url, created_at`,
      [username.toLowerCase(), email.toLowerCase(), passwordHash, username]
    );
    const user = insertResult.rows[0];

    // Create stats row
    await query(
      'INSERT INTO user_stats (user_id) VALUES ($1) ON CONFLICT DO NOTHING',
      [user.id]
    );

    const token = generateToken(user.id, user.username);
    return res.status(201).json({ token, user: sanitiseUser(user) });
  } catch (err) {
    console.error('[auth/register]', err.message);
    return res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'email and password are required.' });
  }

  try {
    const { rows } = await query(
      'SELECT id, username, email, password_hash, display_name, avatar_url, created_at FROM users WHERE email = $1',
      [email.toLowerCase()]
    );

    if (!rows.length) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const user = rows[0];
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = generateToken(user.id, user.username);
    return res.json({ token, user: sanitiseUser(user) });
  } catch (err) {
    console.error('[auth/login]', err.message);
    return res.status(500).json({ error: 'Login failed. Please try again.' });
  }
});

// POST /api/auth/logout  (JWT is stateless — instruct client to discard token)
router.post('/logout', (_req, res) => {
  return res.json({ message: 'Logged out successfully.' });
});

export default router;
