import jwt from 'jsonwebtoken';
import config from '../config.js';
import { setUserOnline, setUserOffline } from '../db/redis.js';

/**
 * Register all Socket.IO event handlers.
 *
 * @param {import('socket.io').Server} io
 * @param {import('../game/RoomManager.js').RoomManager} roomManager
 * @param {import('../questions/QuestionPool.js').QuestionPool} questionPool
 */
export function registerSocketHandlers(io, roomManager, questionPool) {
  // ─── Auth middleware ─────────────────────────────────────────────────────────
  io.use((socket, next) => {
    const token =
      socket.handshake.auth?.token ||
      socket.handshake.query?.token;

    if (!token) {
      // Allow unauthenticated connections for spectating/browsing, but mark them
      socket.userId = null;
      socket.username = null;
      socket.displayName = null;
      return next();
    }

    try {
      const payload = jwt.verify(token, config.jwtSecret);
      socket.userId = payload.userId;
      socket.username = payload.username;
      socket.displayName = payload.displayName || payload.username;
      return next();
    } catch (err) {
      // Invalid token — reject
      return next(new Error('Authentication error: invalid token.'));
    }
  });

  // ─── Connection ──────────────────────────────────────────────────────────────
  io.on('connection', async (socket) => {
    console.log(`[socket] Connected: ${socket.id} user=${socket.userId || 'anon'}`);

    if (socket.userId) {
      await setUserOnline(socket.userId);
    }

    // ── room:create ────────────────────────────────────────────────────────────
    socket.on('room:create', async ({ mode, settings, token } = {}) => {
      // Allow inline token override (for clients that send token with the event)
      const userId = socket.userId || _verifyTokenUserId(token);
      if (!userId) {
        return socket.emit('room:error', { message: 'Authentication required to create a room.' });
      }

      try {
        const user = await _getUser(userId);
        if (!user) return socket.emit('room:error', { message: 'User not found.' });

        const room = await roomManager.createRoom(
          userId,
          user.username,
          user.display_name || user.username,
          mode || 'classic',
          settings || {}
        );

        // Add the creator as first player (host)
        const { room: updatedRoom, error } = await roomManager.joinRoom(room.code, {
          id: userId,
          socketId: socket.id,
          username: user.username,
          displayName: user.display_name || user.username,
        });

        if (error) {
          return socket.emit('room:error', { message: error });
        }

        socket.join(room.code);
        socket.currentRoom = room.code;

        socket.emit('room:joined', {
          room: { code: updatedRoom.code, mode: updatedRoom.mode, settings: updatedRoom.settings },
          player: { id: userId, username: user.username, displayName: user.display_name || user.username },
          players: updatedRoom.players,
        });
      } catch (err) {
        console.error('[socket] room:create error:', err.message);
        socket.emit('room:error', { message: 'Failed to create room.' });
      }
    });

    // ── room:join ──────────────────────────────────────────────────────────────
    socket.on('room:join', async ({ roomCode, token: inlineToken } = {}) => {
      const userId = socket.userId || _verifyTokenUserId(inlineToken);
      if (!userId) {
        return socket.emit('room:error', { message: 'Authentication required to join a room.' });
      }

      if (!roomCode || typeof roomCode !== 'string') {
        return socket.emit('room:error', { message: 'Room code is required.' });
      }

      const code = roomCode.toUpperCase().trim();

      try {
        const user = await _getUser(userId);
        if (!user) return socket.emit('room:error', { message: 'User not found.' });

        const { room, error } = await roomManager.joinRoom(code, {
          id: userId,
          socketId: socket.id,
          username: user.username,
          displayName: user.display_name || user.username,
        });

        if (error) {
          return socket.emit('room:error', { message: error });
        }

        socket.join(code);
        socket.currentRoom = code;

        // Notify sender they joined
        socket.emit('room:joined', {
          room: { code: room.code, mode: room.mode, settings: room.settings },
          player: { id: userId, username: user.username, displayName: user.display_name || user.username },
          players: room.players,
        });

        // Notify everyone else of updated player list
        socket.to(code).emit('room:updated', { players: room.players });
      } catch (err) {
        console.error('[socket] room:join error:', err.message);
        socket.emit('room:error', { message: 'Failed to join room.' });
      }
    });

    // ── room:ready ─────────────────────────────────────────────────────────────
    socket.on('room:ready', async () => {
      const userId = socket.userId;
      if (!userId || !socket.currentRoom) return;

      try {
        const room = await roomManager.setReady(socket.currentRoom, userId, true);
        if (!room) return;

        io.to(socket.currentRoom).emit('room:updated', { players: room.players });

        // Auto-start if all players are ready and there are at least 2
        const activePlayers = room.players;
        const allReady = activePlayers.length >= 2 && activePlayers.every((p) => p.ready);

        if (allReady && room.status === 'waiting') {
          setTimeout(async () => {
            const { error } = await roomManager.startGame(socket.currentRoom);
            if (error) {
              io.to(socket.currentRoom).emit('room:error', { message: error });
            }
          }, 1000);
        }
      } catch (err) {
        console.error('[socket] room:ready error:', err.message);
      }
    });

    // ── answer:submit ──────────────────────────────────────────────────────────
    socket.on('answer:submit', ({ questionId, answer } = {}) => {
      const userId = socket.userId;
      if (!userId || !socket.currentRoom) return;

      const room = roomManager.getRoom(socket.currentRoom);
      if (!room || !room.engine) return;

      room.engine.submitAnswer(userId, questionId, answer);
    });

    // ── answer:skip ────────────────────────────────────────────────────────────
    socket.on('answer:skip', ({ questionId } = {}) => {
      const userId = socket.userId;
      if (!userId || !socket.currentRoom) return;

      const room = roomManager.getRoom(socket.currentRoom);
      if (!room || !room.engine) return;

      room.engine.skipQuestion(userId, questionId);
    });

    // ── question:report ────────────────────────────────────────────────────────
    socket.on('question:report', async ({ questionId, reason } = {}) => {
      if (!questionId) return;
      try {
        await questionPool.reportQuestion(questionId);
        socket.emit('question:reported', { questionId, message: 'Thank you for your report.' });
      } catch (err) {
        console.error('[socket] question:report error:', err.message);
      }
    });

    // ── disconnect ─────────────────────────────────────────────────────────────
    socket.on('disconnect', async (reason) => {
      console.log(`[socket] Disconnected: ${socket.id} reason=${reason}`);

      if (socket.userId) {
        await setUserOffline(socket.userId);
      }

      if (socket.currentRoom) {
        const code = socket.currentRoom;
        const updatedRoom = await roomManager.leaveRoom(code, socket.userId);

        if (updatedRoom) {
          // Notify remaining players
          io.to(code).emit('player:disconnected', { playerId: socket.userId });
          io.to(code).emit('room:updated', { players: updatedRoom.players });
        }
      }
    });
  });
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function _verifyTokenUserId(token) {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    return payload.userId || null;
  } catch (_) {
    return null;
  }
}

// Lazy import to avoid circular deps at module load time
let _queryFn = null;
async function _getUser(userId) {
  if (!_queryFn) {
    const mod = await import('../db/postgres.js');
    _queryFn = mod.query;
  }
  try {
    const { rows } = await _queryFn(
      'SELECT id, username, display_name, avatar_url FROM users WHERE id = $1',
      [userId]
    );
    return rows[0] || null;
  } catch (err) {
    console.error('[socket] _getUser error:', err.message);
    return null;
  }
}
