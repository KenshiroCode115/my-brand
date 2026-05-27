import jwt from 'jsonwebtoken';
import config from '../config.js';
import { query } from '../db/postgres.js';

/**
 * Express middleware that requires a valid Bearer JWT.
 * Attaches `req.userId` and `req.user` on success; responds 401 on failure.
 */
export async function requireAuth(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or malformed Authorization header.' });
  }

  const token = authHeader.slice(7);
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token.' });
  }

  // Optionally reload fresh user row so downstream handlers have current data.
  try {
    const { rows } = await query(
      'SELECT id, username, email, display_name, avatar_url FROM users WHERE id = $1',
      [payload.userId]
    );
    if (!rows.length) {
      return res.status(401).json({ error: 'User not found.' });
    }
    req.userId = payload.userId;
    req.user = rows[0];
    return next();
  } catch (err) {
    console.error('[auth] requireAuth DB error:', err.message);
    return res.status(500).json({ error: 'Internal server error.' });
  }
}
