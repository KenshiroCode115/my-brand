import Redis from 'ioredis';
import config from '../config.js';

const ROOM_TTL = 2 * 60 * 60; // 2 hours in seconds
const USER_ONLINE_TTL = 30 * 60; // 30 minutes in seconds

export const redis = new Redis(config.redisUrl, {
  lazyConnect: true,
  maxRetriesPerRequest: 3,
  retryStrategy(times) {
    if (times > 5) {
      console.error('[redis] Too many reconnect attempts, giving up.');
      return null;
    }
    return Math.min(times * 200, 2000);
  },
});

redis.on('connect', () => console.log('[redis] Connected.'));
redis.on('error', (err) => console.error('[redis] Error:', err.message));

// ─── Room State ────────────────────────────────────────────────────────────────

/**
 * Persist room state to Redis as JSON with a 2-hour TTL.
 * @param {string} code  Room code
 * @param {object} state Room state object
 */
export async function setRoomState(code, state) {
  try {
    const serialised = JSON.stringify(state);
    await redis.set(`room:${code}`, serialised, 'EX', ROOM_TTL);
  } catch (err) {
    console.warn(`[redis] setRoomState failed for ${code}:`, err.message);
  }
}

/**
 * Retrieve and parse room state from Redis.
 * @param {string} code Room code
 * @returns {object|null}
 */
export async function getRoomState(code) {
  try {
    const raw = await redis.get(`room:${code}`);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (err) {
    console.warn(`[redis] getRoomState failed for ${code}:`, err.message);
    return null;
  }
}

/**
 * Delete room state from Redis.
 * @param {string} code Room code
 */
export async function deleteRoomState(code) {
  try {
    await redis.del(`room:${code}`);
  } catch (err) {
    console.warn(`[redis] deleteRoomState failed for ${code}:`, err.message);
  }
}

// ─── User Online Presence ──────────────────────────────────────────────────────

/**
 * Mark a user as online. TTL auto-expires after 30 minutes of inactivity.
 * @param {string} userId
 */
export async function setUserOnline(userId) {
  try {
    await redis.set(`online:${userId}`, '1', 'EX', USER_ONLINE_TTL);
  } catch (err) {
    console.warn(`[redis] setUserOnline failed for ${userId}:`, err.message);
  }
}

/**
 * Mark a user as offline by deleting their presence key.
 * @param {string} userId
 */
export async function setUserOffline(userId) {
  try {
    await redis.del(`online:${userId}`);
  } catch (err) {
    console.warn(`[redis] setUserOffline failed for ${userId}:`, err.message);
  }
}

/**
 * Check whether a user is currently online.
 * @param {string} userId
 * @returns {Promise<boolean>}
 */
export async function isUserOnline(userId) {
  try {
    const val = await redis.exists(`online:${userId}`);
    return val === 1;
  } catch (err) {
    console.warn(`[redis] isUserOnline failed for ${userId}:`, err.message);
    return false;
  }
}

export default redis;
