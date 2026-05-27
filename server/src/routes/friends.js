import { Router } from 'express';
import { requireAuth } from '../auth/middleware.js';
import { query } from '../db/postgres.js';
import { isUserOnline } from '../db/redis.js';

const router = Router();

// GET /api/friends  (auth required)
router.get('/', requireAuth, async (req, res) => {
  try {
    // Fetch all accepted friendships where the current user is either side
    const { rows } = await query(
      `SELECT
         u.id, u.username, u.display_name, u.avatar_url,
         f.status, f.created_at
       FROM friends f
       JOIN users u ON (
         CASE WHEN f.requester_id = $1 THEN f.addressee_id ELSE f.requester_id END = u.id
       )
       WHERE (f.requester_id = $1 OR f.addressee_id = $1)
         AND f.status = 'accepted'`,
      [req.userId]
    );

    // Enrich each friend with online presence
    const friends = await Promise.all(
      rows.map(async (r) => ({
        id: r.id,
        username: r.username,
        displayName: r.display_name || r.username,
        avatarUrl: r.avatar_url || null,
        online: await isUserOnline(r.id),
        status: r.status,
        friendsSince: r.created_at,
      }))
    );

    return res.json(friends);
  } catch (err) {
    console.error('[friends GET]', err.message);
    return res.status(500).json({ error: 'Failed to retrieve friends list.' });
  }
});

// POST /api/friends/request/:userId  (auth required)
router.post('/request/:userId', requireAuth, async (req, res) => {
  const { userId } = req.params;
  const requesterId = req.userId;

  if (userId === requesterId) {
    return res.status(400).json({ error: 'You cannot send a friend request to yourself.' });
  }

  // Basic UUID validation
  if (!/^[0-9a-f-]{36}$/i.test(userId)) {
    return res.status(400).json({ error: 'Invalid user ID format.' });
  }

  try {
    // Check target user exists
    const { rows: targetRows } = await query('SELECT id FROM users WHERE id = $1', [userId]);
    if (!targetRows.length) {
      return res.status(404).json({ error: 'User not found.' });
    }

    // Check for existing friendship (in either direction)
    const { rows: existing } = await query(
      `SELECT id, status FROM friends
       WHERE (requester_id = $1 AND addressee_id = $2)
          OR (requester_id = $2 AND addressee_id = $1)`,
      [requesterId, userId]
    );

    if (existing.length) {
      const current = existing[0];
      if (current.status === 'accepted') {
        return res.status(409).json({ error: 'You are already friends.' });
      }
      if (current.status === 'pending') {
        return res.status(409).json({ error: 'A friend request already exists.' });
      }
      if (current.status === 'blocked') {
        return res.status(403).json({ error: 'Unable to send request.' });
      }
    }

    await query(
      'INSERT INTO friends (requester_id, addressee_id, status) VALUES ($1, $2, $3)',
      [requesterId, userId, 'pending']
    );

    return res.status(201).json({ message: 'Friend request sent.' });
  } catch (err) {
    console.error('[friends/request POST]', err.message);
    return res.status(500).json({ error: 'Failed to send friend request.' });
  }
});

// PUT /api/friends/accept/:userId  (auth required)
// :userId is the requester whose request the current user is accepting
router.put('/accept/:userId', requireAuth, async (req, res) => {
  const { userId } = req.params;
  const addresseeId = req.userId;

  if (!/^[0-9a-f-]{36}$/i.test(userId)) {
    return res.status(400).json({ error: 'Invalid user ID format.' });
  }

  try {
    const { rowCount } = await query(
      `UPDATE friends SET status = 'accepted'
       WHERE requester_id = $1 AND addressee_id = $2 AND status = 'pending'`,
      [userId, addresseeId]
    );

    if (!rowCount) {
      return res.status(404).json({ error: 'Pending friend request not found.' });
    }

    return res.json({ message: 'Friend request accepted.' });
  } catch (err) {
    console.error('[friends/accept PUT]', err.message);
    return res.status(500).json({ error: 'Failed to accept friend request.' });
  }
});

// DELETE /api/friends/:userId  (auth required)
router.delete('/:userId', requireAuth, async (req, res) => {
  const { userId } = req.params;
  const currentUserId = req.userId;

  if (!/^[0-9a-f-]{36}$/i.test(userId)) {
    return res.status(400).json({ error: 'Invalid user ID format.' });
  }

  try {
    const { rowCount } = await query(
      `DELETE FROM friends
       WHERE (requester_id = $1 AND addressee_id = $2)
          OR (requester_id = $2 AND addressee_id = $1)`,
      [currentUserId, userId]
    );

    if (!rowCount) {
      return res.status(404).json({ error: 'Friendship not found.' });
    }

    return res.json({ message: 'Friendship removed.' });
  } catch (err) {
    console.error('[friends DELETE]', err.message);
    return res.status(500).json({ error: 'Failed to remove friendship.' });
  }
});

export default router;
