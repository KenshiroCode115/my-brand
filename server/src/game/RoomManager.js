import { GameEngine } from './GameEngine.js';
import { setRoomState, getRoomState, deleteRoomState } from '../db/redis.js';

const DEFAULT_SETTINGS = {
  timeLimit: 20000,
  questionCount: 7,
  difficulty: 'mixed',
  maxPlayers: 8,
  isPublic: true,
  typeWeights: { multiple_choice: 0.4, image_id: 0.3, typed: 0.3 },
};

/**
 * RoomManager — central authority for all active rooms.
 *
 * Rooms live in memory (this.rooms Map) and are mirrored to Redis for REST
 * endpoint queries. The GameEngine runs entirely in-memory.
 */
export class RoomManager {
  /**
   * @param {import('socket.io').Server} io
   * @param {import('../questions/QuestionPool.js').QuestionPool} questionPool
   */
  constructor(io, questionPool) {
    this.io = io;
    this.questionPool = questionPool;

    /** @type {Map<string, object>} roomCode → room */
    this.rooms = new Map();

    /** @type {Map<string, string>} socketId → roomCode */
    this.socketToRoom = new Map();
  }

  // ─── Room lifecycle ──────────────────────────────────────────────────────────

  /**
   * Create a new room in memory and persist to Redis.
   * @returns {object} room
   */
  async createRoom(hostId, hostUsername, hostDisplayName, mode = 'classic', settings = {}) {
    const code = await this._generateCode();
    const mergedSettings = { ...DEFAULT_SETTINGS, ...settings };

    const room = {
      code,
      mode,
      settings: mergedSettings,
      name: `${hostDisplayName || hostUsername}'s Room`,
      hostId,
      hostUsername,
      status: 'waiting',
      players: [],
      engine: null,
      createdAt: new Date().toISOString(),
    };

    this.rooms.set(code, room);
    await this._syncToRedis(room);
    return room;
  }

  /**
   * Add a player to an existing room.
   * @returns {{ room: object, error: string|null }}
   */
  async joinRoom(code, player) {
    const room = this.rooms.get(code);
    if (!room) return { room: null, error: 'Room not found.' };
    if (room.status === 'finished') return { room: null, error: 'This game has already ended.' };
    if (room.players.length >= room.settings.maxPlayers && room.status !== 'in_progress') {
      return { room: null, error: 'Room is full.' };
    }

    // Prevent duplicate join
    const existing = room.players.find((p) => p.id === player.id);
    if (existing) {
      // Reconnect — update socketId
      existing.socketId = player.socketId;
      if (room.engine) room.engine.addPlayer(existing);
      this.socketToRoom.set(player.socketId, code);
      await this._syncToRedis(room);
      return { room, error: null };
    }

    const newPlayer = {
      id: player.id,
      socketId: player.socketId,
      username: player.username,
      displayName: player.displayName || player.username,
      ready: false,
      isHost: room.players.length === 0 || player.id === room.hostId,
      score: 0,
      streak: 0,
    };

    room.players.push(newPlayer);
    this.socketToRoom.set(player.socketId, code);

    if (room.engine) room.engine.addPlayer(newPlayer);

    await this._syncToRedis(room);
    return { room, error: null };
  }

  /**
   * Remove a player from a room.
   * @returns {object|null} updated room, or null if room is gone
   */
  async leaveRoom(code, playerId) {
    const room = this.rooms.get(code);
    if (!room) return null;

    const playerIndex = room.players.findIndex((p) => p.id === playerId);
    if (playerIndex === -1) return room;

    const leavingPlayer = room.players[playerIndex];

    // Remove from socket mapping
    this.socketToRoom.delete(leavingPlayer.socketId);

    if (room.engine) {
      room.engine.removePlayer(playerId);
    }

    // Remove from room
    room.players.splice(playerIndex, 1);

    // If room is now empty, delete it
    if (room.players.length === 0) {
      this.rooms.delete(code);
      await deleteRoomState(code);
      return null;
    }

    // Host migration: assign next player as host if host left
    if (leavingPlayer.isHost && room.players.length > 0) {
      room.players[0].isHost = true;
      room.hostId = room.players[0].id;
    }

    await this._syncToRedis(room);
    return room;
  }

  /** Get a room by code. */
  getRoom(code) {
    return this.rooms.get(code) || null;
  }

  /**
   * Mark a player as ready / not ready.
   * @returns {object|null} updated room
   */
  async setReady(code, playerId, ready) {
    const room = this.rooms.get(code);
    if (!room || room.status !== 'waiting') return null;

    const player = room.players.find((p) => p.id === playerId);
    if (!player) return null;

    player.ready = ready;
    await this._syncToRedis(room);
    return room;
  }

  /**
   * Start the game for a room.
   * Generates questions, instantiates GameEngine, calls start().
   */
  async startGame(code) {
    const room = this.rooms.get(code);
    if (!room || room.status !== 'waiting') return { error: 'Room not ready to start.' };

    if (room.players.length < 2) return { error: 'At least 2 players are required.' };

    room.status = 'starting';
    await this._syncToRedis(room);

    try {
      const questions = await this.questionPool.getQuestions(
        room.settings.questionCount,
        room.settings
      );

      if (!questions || questions.length === 0) {
        room.status = 'waiting';
        await this._syncToRedis(room);
        return { error: 'Failed to load questions. Please try again.' };
      }

      const engine = new GameEngine(
        code,
        questions,
        room.players,
        room.settings,
        this.io
      );

      room.engine = engine;
      room.status = 'in_progress';
      await this._syncToRedis(room);

      // Handle game completion
      engine.on('finished', async (results) => {
        room.status = 'finished';
        await this._syncToRedis(room);
        this.emit?.('game:finished', { code, results });
      });

      engine.on('cancelled', async (reason) => {
        room.status = 'finished';
        await this._syncToRedis(room);
      });

      // Non-blocking start
      engine.start().catch((err) => {
        console.error(`[RoomManager] Game engine error in room ${code}:`, err.message);
      });

      return { error: null };
    } catch (err) {
      console.error(`[RoomManager] startGame error for room ${code}:`, err.message);
      room.status = 'waiting';
      await this._syncToRedis(room);
      return { error: 'Failed to start game.' };
    }
  }

  /** Look up which room a socket is in. */
  getRoomForSocket(socketId) {
    const code = this.socketToRoom.get(socketId);
    if (!code) return null;
    return this.rooms.get(code) || null;
  }

  /** List all public rooms in waiting status. */
  listPublicRooms() {
    const result = [];
    for (const room of this.rooms.values()) {
      if (room.settings.isPublic && room.status === 'waiting') {
        result.push({
          code: room.code,
          name: room.name,
          playerCount: room.players.length,
          maxPlayers: room.settings.maxPlayers,
          mode: room.mode,
          status: room.status,
        });
      }
    }
    return result;
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────────

  /** Sync non-engine room data to Redis (for REST endpoints). */
  async _syncToRedis(room) {
    // Exclude the engine (not serialisable)
    const { engine: _e, ...persistable } = room;
    try {
      await setRoomState(room.code, persistable);
    } catch (err) {
      console.warn(`[RoomManager] Redis sync failed for room ${room.code}:`, err.message);
    }
  }

  async _generateCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (let attempt = 0; attempt < 20; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += chars[Math.floor(Math.random() * chars.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    throw new Error('Could not generate unique room code.');
  }
}
