import React, { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useGameStore } from '../store/gameStore'
import { api } from '../lib/api'
import { socket } from '../socket'

function FriendRow({ friend, roomCode, onInvite, onAccept, onRemove, isPending }) {
  const [inviting, setInviting] = useState(false)

  async function handleInvite() {
    if (!roomCode) return
    setInviting(true)
    socket.emit('friend:invite', { friendId: friend.id, roomCode })
    setTimeout(() => setInviting(false), 2000)
    if (onInvite) onInvite(friend)
  }

  return (
    <div className="flex items-center gap-3 py-2.5 px-3 rounded-xl hover:bg-white/5 transition-colors group">
      {/* Avatar */}
      <div className="relative shrink-0">
        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-neon-violet/40 to-neon-cyan/40 flex items-center justify-center text-xs font-bold">
          {(friend.displayName || friend.username || '?')[0].toUpperCase()}
        </div>
        <div
          className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-surface ${
            friend.online ? 'bg-green-400' : 'bg-gray-600'
          }`}
        />
      </div>

      {/* Name */}
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold text-white truncate">
          {friend.displayName || friend.username}
        </div>
        <div className="text-xs text-white/30">
          {friend.online ? 'Online' : 'Offline'}
        </div>
      </div>

      {/* Actions */}
      {isPending ? (
        <div className="flex gap-1.5">
          <button
            onClick={() => onAccept(friend)}
            className="w-7 h-7 rounded-lg bg-green-500/20 hover:bg-green-500/40 text-green-400 text-xs font-bold transition-colors"
            title="Accept"
          >
            ✓
          </button>
          <button
            onClick={() => onRemove(friend)}
            className="w-7 h-7 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400/60 text-xs font-bold transition-colors"
            title="Decline"
          >
            ✕
          </button>
        </div>
      ) : roomCode && friend.online ? (
        <motion.button
          whileTap={{ scale: 0.9 }}
          onClick={handleInvite}
          disabled={inviting}
          className="text-xs px-2 py-1 rounded-lg bg-neon-violet/10 hover:bg-neon-violet/20 text-neon-violet border border-neon-violet/20 transition-all disabled:opacity-60 opacity-0 group-hover:opacity-100"
        >
          {inviting ? '✓' : 'Invite'}
        </motion.button>
      ) : null}
    </div>
  )
}

export default function FriendsList() {
  const { friends, setFriends, token, room } = useGameStore()
  const [loading, setLoading] = useState(false)
  const [addInput, setAddInput] = useState('')
  const [addError, setAddError] = useState('')
  const [addLoading, setAddLoading] = useState(false)
  const [requests, setRequests] = useState([])

  useEffect(() => {
    if (!token) return
    loadFriends()
  }, [token])

  async function loadFriends() {
    setLoading(true)
    try {
      const data = await api.getFriends(token)
      const all = Array.isArray(data) ? data : []
      setFriends(all.filter((f) => !f.pending))
      setRequests(all.filter((f) => f.pending))
    } catch {
      // ignore
    } finally {
      setLoading(false)
    }
  }

  async function handleAddFriend(e) {
    e.preventDefault()
    if (!addInput.trim()) return
    setAddLoading(true)
    setAddError('')
    try {
      // Search for user then send request — simplified as sending by userId directly
      await api.requestFriend(token, addInput.trim())
      setAddInput('')
    } catch (err) {
      setAddError(err.message || 'Could not send request')
    } finally {
      setAddLoading(false)
    }
  }

  async function handleAccept(friend) {
    try {
      await api.acceptFriend(token, friend.id)
      await loadFriends()
    } catch {}
  }

  async function handleRemove(friend) {
    try {
      await api.removeFriend(token, friend.id)
      await loadFriends()
    } catch {}
  }

  const onlineFriends = friends.filter((f) => f.online)
  const offlineFriends = friends.filter((f) => !f.online)

  return (
    <div className="bg-surface border border-white/5 rounded-2xl overflow-hidden h-full flex flex-col">
      {/* Header */}
      <div className="px-4 py-4 border-b border-white/5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-white/60 uppercase tracking-wider">
            Friends
          </h3>
          <span className="text-xs text-neon-cyan font-semibold">
            {onlineFriends.length} online
          </span>
        </div>

        {/* Add friend */}
        <form onSubmit={handleAddFriend} className="flex gap-2">
          <input
            type="text"
            value={addInput}
            onChange={(e) => { setAddInput(e.target.value); setAddError('') }}
            placeholder="Add by user ID"
            className="flex-1 bg-surface-2 border border-white/10 focus:border-neon-violet/50 rounded-lg px-3 py-1.5 text-xs text-white placeholder-white/20 outline-none transition-colors"
          />
          <motion.button
            whileTap={{ scale: 0.9 }}
            type="submit"
            disabled={addLoading || !addInput.trim()}
            className="px-3 py-1.5 rounded-lg bg-neon-violet/20 hover:bg-neon-violet/40 text-neon-violet text-xs font-bold disabled:opacity-40 transition-colors"
          >
            +
          </motion.button>
        </form>
        {addError && <p className="text-red-400 text-xs mt-1">{addError}</p>}
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto px-2 py-2">
        {loading ? (
          <div className="space-y-2 px-2">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-10 bg-white/5 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : (
          <>
            {/* Pending requests */}
            {requests.length > 0 && (
              <div className="mb-3">
                <div className="text-[10px] text-neon-cyan/60 uppercase tracking-widest px-3 mb-1 font-semibold">
                  Requests ({requests.length})
                </div>
                {requests.map((f) => (
                  <FriendRow
                    key={f.id}
                    friend={f}
                    roomCode={room?.code}
                    onAccept={handleAccept}
                    onRemove={handleRemove}
                    isPending
                  />
                ))}
              </div>
            )}

            {/* Online */}
            {onlineFriends.length > 0 && (
              <div className="mb-3">
                <div className="text-[10px] text-white/30 uppercase tracking-widest px-3 mb-1 font-semibold">
                  Online
                </div>
                {onlineFriends.map((f) => (
                  <FriendRow
                    key={f.id}
                    friend={f}
                    roomCode={room?.code}
                    onRemove={handleRemove}
                  />
                ))}
              </div>
            )}

            {/* Offline */}
            {offlineFriends.length > 0 && (
              <div>
                <div className="text-[10px] text-white/20 uppercase tracking-widest px-3 mb-1 font-semibold">
                  Offline
                </div>
                {offlineFriends.map((f) => (
                  <FriendRow key={f.id} friend={f} onRemove={handleRemove} />
                ))}
              </div>
            )}

            {friends.length === 0 && requests.length === 0 && (
              <div className="text-center py-8 text-white/20">
                <div className="text-3xl mb-2">👥</div>
                <div className="text-xs">No friends yet</div>
                <div className="text-xs mt-1">Add someone above</div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
