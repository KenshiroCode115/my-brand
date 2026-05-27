import { Router } from 'express';
import { requireAuth } from '../auth/middleware.js';
import redis, { getRoomState } from '../db/redis.js';

const router = Router();

// GET /api/rooms/public  — list waiting rooms
router.get('/public', async (req, res) => {
  try {
    // Scan for all room:* keys
    const keys = await scanRoomKeys();
    if (!keys.length) return res.json([]);

    const pipeline = redis.pipeline();
    keys.forEach((k) => pipeline.get(k));
    const results = await pipeline.exec();

    const publicRooms = [];
    for (const [err, raw] of results) {
      if (err || !raw) continue;
      try {
        const room = JSON.parse(raw);
        if (room.status === 'waiting') {
          publicRooms.push({
            code: room.code,
            name: room.name || `${room.hostUsername}'s Room`,
            playerCount: room.players ? room.players.length : 0,
            maxPlayers: room.settings?.maxPlayers || 8,
            mode: room.mode,
            status: room.status,
          });
        }
      } catch (_) {
        // skip malformed
      }
    }

    return res.json(publicRooms);
  } catch (err) {
    console.error('[rooms/public]', err.message);
    return res.status(500).json({ error: 'Failed to list public rooms.' });
  }
});

// POST /api/rooms  (auth required) — create a room
router.post('/', requireAuth, async (req, res) => {
  const { mode = 'classic', settings = {} } = req.body;

  const validModes = ['classic', 'speed', 'survival', 'ranked'];
  if (!validModes.includes(mode)) {
    return res.status(400).json({ error: `Invalid mode. Must be one of: ${validModes.join(', ')}` });
  }

  try {
    // Generate a unique 6-char uppercase code
    const code = await generateUniqueCode();

    const room = {
      code,
      mode,
      settings: {
        timeLimit: settings.timeLimit || 20000,
        questionCount: settings.questionCount || 7,
        difficulty: settings.difficulty || 'mixed',
        maxPlayers: settings.maxPlayers || 8,
        typeWeights: settings.typeWeights || {
          multiple_choice: 0.4,
          image_id: 0.3,
          typed: 0.3,
        },
        isPublic: settings.isPublic !== false,
      },
      hostId: req.userId,
      hostUsername: req.user.username,
      status: 'waiting',
      players: [],
      createdAt: new Date().toISOString(),
    };

    const { setRoomState } = await import('../db/redis.js');
    await setRoomState(code, room);

    return res.status(201).json({ code });
  } catch (err) {
    console.error('[rooms POST]', err.message);
    return res.status(500).json({ error: 'Failed to create room.' });
  }
});

// GET /api/rooms/:code  — get room info
router.get('/:code', async (req, res) => {
  const code = req.params.code.toUpperCase();

  try {
    const room = await getRoomState(code);
    if (!room) {
      return res.status(404).json({ error: 'Room not found.' });
    }

    return res.json({
      code: room.code,
      mode: room.mode,
      settings: room.settings,
      status: room.status,
      playerCount: room.players ? room.players.length : 0,
      maxPlayers: room.settings?.maxPlayers || 8,
      createdAt: room.createdAt,
    });
  } catch (err) {
    console.error('[rooms/:code]', err.message);
    return res.status(500).json({ error: 'Failed to get room.' });
  }
});

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function scanRoomKeys() {
  const keys = [];
  let cursor = '0';
  do {
    const [nextCursor, batch] = await redis.scan(cursor, 'MATCH', 'room:*', 'COUNT', 100);
    cursor = nextCursor;
    keys.push(...batch);
  } while (cursor !== '0');
  return keys;
}

async function generateUniqueCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    const existing = await getRoomState(code);
    if (!existing) return code;
  }
  throw new Error('Could not generate unique room code after 20 attempts.');
}

export default router;
