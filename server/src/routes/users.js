import { Router } from 'express';
import { requireAuth } from '../auth/middleware.js';
import { query } from '../db/postgres.js';

const router = Router();

function sanitisePublicUser(row) {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name || row.username,
    avatarUrl: row.avatar_url || null,
    createdAt: row.created_at,
  };
}

function sanitiseStats(row) {
  if (!row) return null;
  return {
    gamesPlayed: row.games_played,
    wins: row.wins,
    totalScore: row.total_score,
    bestStreak: row.best_streak,
    currentStreak: row.current_streak,
    rankedRating: row.ranked_rating,
  };
}

// GET /api/users/me  (auth required)
router.get('/me', requireAuth, async (req, res) => {
  try {
    const { rows: userRows } = await query(
      `SELECT id, username, email, display_name, avatar_url, created_at, updated_at
       FROM users WHERE id = $1`,
      [req.userId]
    );
    if (!userRows.length) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const { rows: statsRows } = await query(
      'SELECT * FROM user_stats WHERE user_id = $1',
      [req.userId]
    );

    const u = userRows[0];
    return res.json({
      id: u.id,
      username: u.username,
      email: u.email,
      displayName: u.display_name || u.username,
      avatarUrl: u.avatar_url || null,
      createdAt: u.created_at,
      updatedAt: u.updated_at,
      stats: sanitiseStats(statsRows[0] || null),
    });
  } catch (err) {
    console.error('[users/me GET]', err.message);
    return res.status(500).json({ error: 'Failed to retrieve profile.' });
  }
});

// PUT /api/users/me  (auth required)
router.put('/me', requireAuth, async (req, res) => {
  const { displayName, avatar } = req.body;

  if (displayName !== undefined && (typeof displayName !== 'string' || displayName.length > 64)) {
    return res.status(400).json({ error: 'displayName must be a string of max 64 characters.' });
  }

  const updates = [];
  const values = [];
  let idx = 1;

  if (displayName !== undefined) {
    updates.push(`display_name = $${idx++}`);
    values.push(displayName.trim() || null);
  }
  if (avatar !== undefined) {
    updates.push(`avatar_url = $${idx++}`);
    values.push(avatar || null);
  }

  if (!updates.length) {
    return res.status(400).json({ error: 'No fields to update.' });
  }

  values.push(req.userId);

  try {
    const { rows } = await query(
      `UPDATE users SET ${updates.join(', ')} WHERE id = $${idx}
       RETURNING id, username, email, display_name, avatar_url, updated_at`,
      values
    );

    if (!rows.length) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const u = rows[0];
    return res.json({
      id: u.id,
      username: u.username,
      email: u.email,
      displayName: u.display_name || u.username,
      avatarUrl: u.avatar_url || null,
      updatedAt: u.updated_at,
    });
  } catch (err) {
    console.error('[users/me PUT]', err.message);
    return res.status(500).json({ error: 'Failed to update profile.' });
  }
});

// GET /api/users/:id  (public profile)
router.get('/:id', async (req, res) => {
  const { id } = req.params;

  // Basic UUID validation to avoid DB errors
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return res.status(400).json({ error: 'Invalid user ID format.' });
  }

  try {
    const { rows: userRows } = await query(
      'SELECT id, username, display_name, avatar_url, created_at FROM users WHERE id = $1',
      [id]
    );

    if (!userRows.length) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const { rows: statsRows } = await query(
      'SELECT games_played, wins, total_score, best_streak, ranked_rating FROM user_stats WHERE user_id = $1',
      [id]
    );

    const u = userRows[0];
    return res.json({
      ...sanitisePublicUser(u),
      stats: sanitiseStats(statsRows[0] || null),
    });
  } catch (err) {
    console.error('[users/:id]', err.message);
    return res.status(500).json({ error: 'Failed to retrieve profile.' });
  }
});

export default router;
