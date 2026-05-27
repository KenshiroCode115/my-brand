import React, { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useGameStore } from '../store/gameStore'
import { useAuth } from '../hooks/useAuth'
import { api } from '../lib/api'
import { socket } from '../socket'
import FriendsList from '../components/FriendsList'

const MODES = [
  {
    id: 'casual',
    label: 'Casual',
    icon: '🎲',
    description: 'No pressure — just trivia fun with friends',
    color: 'from-neon-cyan/20 to-neon-cyan/5',
    border: 'border-neon-cyan/30',
    hoverBorder: 'hover:border-neon-cyan/70',
    glow: 'hover:shadow-[0_0_24px_rgba(6,182,212,0.3)]',
    badge: null,
  },
  {
    id: 'ranked',
    label: 'Ranked',
    icon: '🏆',
    description: 'Compete for leaderboard glory and ranked points',
    color: 'from-neon-violet/20 to-neon-violet/5',
    border: 'border-neon-violet/30',
    hoverBorder: 'hover:border-neon-violet/70',
    glow: 'hover:shadow-[0_0_24px_rgba(139,92,246,0.3)]',
    badge: 'HOT',
  },
  {
    id: 'custom',
    label: 'Custom',
    icon: '⚙️',
    description: 'Set your own categories, timer and question count',
    color: 'from-amber-500/20 to-amber-500/5',
    border: 'border-amber-500/30',
    hoverBorder: 'hover:border-amber-500/70',
    glow: 'hover:shadow-[0_0_24px_rgba(245,158,11,0.3)]',
    badge: null,
  },
  {
    id: 'lives',
    label: 'Lives Mode',
    icon: '❤️',
    description: '3 wrong answers and you\'re out — survive the longest',
    color: 'from-rose-500/20 to-rose-500/5',
    border: 'border-rose-500/30',
    hoverBorder: 'hover:border-rose-500/70',
    glow: 'hover:shadow-[0_0_24px_rgba(244,63,94,0.3)]',
    badge: 'NEW',
  },
]

export default function HomeScreen() {
  const navigate = useNavigate()
  const { user, token, logout } = useAuth()
  const { setPhase, setError } = useGameStore()

  const [joinCode, setJoinCode] = useState('')
  const [publicRooms, setPublicRooms] = useState([])
  const [roomsLoading, setRoomsLoading] = useState(false)
  const [creatingRoom, setCreatingRoom] = useState(null)

  useEffect(() => {
    setPhase('home')
    fetchPublicRooms()
    const interval = setInterval(fetchPublicRooms, 10000)
    return () => clearInterval(interval)
  }, [])

  async function fetchPublicRooms() {
    setRoomsLoading(true)
    try {
      const rooms = await api.getPublicRooms(token)
      setPublicRooms(Array.isArray(rooms) ? rooms : [])
    } catch {
      // Silently fail for public rooms
    } finally {
      setRoomsLoading(false)
    }
  }

  function handleModeClick(mode) {
    if (!user) {
      navigate('/auth')
      return
    }
    setCreatingRoom(mode.id)
    socket.emit('room:create', { mode: mode.id, settings: {}, token })
    socket.once('room:joined', ({ room }) => {
      setCreatingRoom(null)
      navigate(`/room/${room.code}`)
    })
    socket.once('room:error', ({ message }) => {
      setCreatingRoom(null)
      setError(message)
    })
  }

  function handleJoinRoom(e) {
    e.preventDefault()
    const code = joinCode.trim().toUpperCase()
    if (!code) return
    if (!user) {
      navigate('/auth')
      return
    }
    socket.emit('room:join', { roomCode: code, token })
  }

  function handleJoinPublicRoom(code) {
    if (!user) {
      navigate('/auth')
      return
    }
    socket.emit('room:join', { roomCode: code, token })
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="min-h-screen bg-bg-dark"
    >
      {/* Top bar */}
      <header className="sticky top-0 z-50 bg-bg-dark/80 backdrop-blur-md border-b border-white/5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <motion.div
            initial={{ x: -20, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            className="flex items-center gap-2"
          >
            <span className="text-2xl font-black text-gradient-violet tracking-tight">
              QuizRush
            </span>
            <span className="text-white/30 text-xs uppercase tracking-widest font-medium hidden sm:block">
              multiplayer trivia
            </span>
          </motion.div>

          <motion.div
            initial={{ x: 20, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            className="flex items-center gap-3"
          >
            {user ? (
              <div className="flex items-center gap-3">
                <div className="text-right hidden sm:block">
                  <p className="text-sm font-semibold">{user.displayName || user.username}</p>
                  <p className="text-xs text-white/40">
                    {user.stats?.totalScore?.toLocaleString() ?? '0'} pts
                  </p>
                </div>
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-neon-violet to-neon-cyan flex items-center justify-center text-sm font-bold">
                  {(user.displayName || user.username || '?')[0].toUpperCase()}
                </div>
                <button
                  onClick={logout}
                  className="text-white/40 hover:text-white text-xs px-2 py-1 rounded border border-white/10 hover:border-white/30 transition-colors"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <button
                onClick={() => navigate('/auth')}
                className="px-4 py-2 rounded-lg bg-neon-violet hover:bg-neon-violet/80 text-white text-sm font-semibold transition-all hover:shadow-[0_0_16px_rgba(139,92,246,0.5)]"
              >
                Sign in
              </button>
            )}
          </motion.div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex gap-8">
          {/* Main content */}
          <div className="flex-1 min-w-0">
            {/* Hero */}
            <motion.div
              initial={{ y: 30, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.1 }}
              className="mb-12 text-center"
            >
              <h1 className="text-5xl sm:text-6xl lg:text-7xl font-black leading-tight mb-4">
                <span className="text-gradient-violet">Play Trivia.</span>
                <br />
                <span className="text-white">Beat Everyone.</span>
              </h1>
              <p className="text-white/50 text-lg max-w-xl mx-auto">
                Real-time multiplayer trivia. Jump in instantly, compete live, win glory.
              </p>
            </motion.div>

            {/* Join with code */}
            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.2 }}
              className="mb-10"
            >
              <form onSubmit={handleJoinRoom} className="flex gap-3 max-w-md mx-auto">
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="Enter room code"
                  maxLength={8}
                  className="flex-1 bg-surface border border-white/10 focus:border-neon-cyan/60 rounded-xl px-4 py-3 text-white placeholder-white/30 outline-none text-lg font-mono tracking-widest transition-colors"
                />
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  type="submit"
                  disabled={!joinCode.trim()}
                  className="px-6 py-3 bg-neon-cyan hover:bg-neon-cyan/80 disabled:opacity-40 disabled:cursor-not-allowed text-black font-bold rounded-xl transition-all hover:shadow-[0_0_16px_rgba(6,182,212,0.5)]"
                >
                  Join
                </motion.button>
              </form>
            </motion.div>

            {/* Mode cards */}
            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.3 }}
              className="mb-12"
            >
              <h2 className="text-sm font-semibold text-white/40 uppercase tracking-widest mb-4 text-center">
                Choose Mode
              </h2>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {MODES.map((mode, i) => (
                  <motion.button
                    key={mode.id}
                    initial={{ y: 20, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: 0.3 + i * 0.06 }}
                    whileHover={{ scale: 1.02, y: -2 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => handleModeClick(mode)}
                    disabled={creatingRoom !== null}
                    className={`relative bg-gradient-to-b ${mode.color} border ${mode.border} ${mode.hoverBorder} ${mode.glow} rounded-2xl p-5 text-left transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed`}
                  >
                    {mode.badge && (
                      <span className="absolute top-3 right-3 text-[10px] font-bold bg-neon-violet text-white px-2 py-0.5 rounded-full">
                        {mode.badge}
                      </span>
                    )}
                    <div className="text-3xl mb-3">{mode.icon}</div>
                    <div className="font-bold text-white mb-1">{mode.label}</div>
                    <div className="text-xs text-white/50 leading-relaxed">{mode.description}</div>
                    {creatingRoom === mode.id && (
                      <div className="absolute inset-0 flex items-center justify-center bg-bg-dark/60 rounded-2xl">
                        <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      </div>
                    )}
                  </motion.button>
                ))}
              </div>
            </motion.div>

            {/* Public rooms */}
            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.5 }}
            >
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-white/40 uppercase tracking-widest">
                  Live Rooms
                </h2>
                <button
                  onClick={fetchPublicRooms}
                  className="text-xs text-neon-cyan hover:text-neon-cyan/70 transition-colors"
                >
                  Refresh
                </button>
              </div>

              {roomsLoading && publicRooms.length === 0 ? (
                <div className="flex gap-3">
                  {[...Array(3)].map((_, i) => (
                    <div key={i} className="flex-1 h-20 bg-surface rounded-xl animate-pulse" />
                  ))}
                </div>
              ) : publicRooms.length === 0 ? (
                <div className="text-center py-12 text-white/20">
                  <div className="text-4xl mb-3">🏜️</div>
                  <div className="text-sm">No public rooms right now</div>
                  <div className="text-xs mt-1">Create one above!</div>
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {publicRooms.map((room) => (
                    <motion.div
                      key={room.code}
                      whileHover={{ scale: 1.01 }}
                      className="bg-surface border border-white/5 hover:border-neon-violet/30 rounded-xl p-4 flex items-center justify-between transition-all"
                    >
                      <div>
                        <div className="font-mono font-bold text-neon-cyan tracking-widest">{room.code}</div>
                        <div className="text-xs text-white/40 mt-0.5 capitalize">
                          {room.mode} · {room.playerCount}/{room.maxPlayers} players
                        </div>
                        <div className="text-xs mt-1">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              room.status === 'waiting'
                                ? 'bg-green-500/20 text-green-400'
                                : 'bg-yellow-500/20 text-yellow-400'
                            }`}
                          >
                            {room.status === 'waiting' ? 'Open' : 'In Progress'}
                          </span>
                        </div>
                      </div>
                      <button
                        onClick={() => handleJoinPublicRoom(room.code)}
                        disabled={room.status !== 'waiting'}
                        className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-neon-violet/20 hover:bg-neon-violet/40 text-neon-violet border border-neon-violet/30 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        Join
                      </button>
                    </motion.div>
                  ))}
                </div>
              )}
            </motion.div>
          </div>

          {/* Friends sidebar */}
          {user && (
            <motion.div
              initial={{ x: 30, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: 0.4 }}
              className="w-72 hidden lg:block shrink-0"
            >
              <FriendsList />
            </motion.div>
          )}
        </div>
      </div>
    </motion.div>
  )
}
