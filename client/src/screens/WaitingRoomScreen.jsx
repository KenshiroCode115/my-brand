import React, { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useGameStore } from '../store/gameStore'
import { socket } from '../socket'
import PlayerCard from '../components/PlayerCard'
import RoomCode from '../components/RoomCode'

const QUESTION_COUNTS = [5, 7, 10, 15, 20]
const TIMER_OPTIONS = [10, 15, 20, 30, 45]

export default function WaitingRoomScreen() {
  const { code } = useParams()
  const navigate = useNavigate()
  const { room, players, isHost, user, token, gamePhase } = useGameStore()
  const [ready, setReady] = useState(false)
  const [settings, setSettings] = useState({ questionCount: 7, timePerQuestion: 20 })

  // If game is in progress, let GameOverlay handle it
  const inGame = ['countdown', 'question', 'reveal', 'leaderboard', 'finished'].includes(gamePhase)

  // Join room on mount if not already in one
  useEffect(() => {
    if (!room && code && token) {
      socket.emit('room:join', { roomCode: code, token })
    }
  }, [code, token])

  function handleToggleReady() {
    const next = !ready
    setReady(next)
    socket.emit('room:ready', { ready: next })
  }

  function handleLeave() {
    socket.emit('room:leave', {})
    useGameStore.getState().resetGame()
    navigate('/')
  }

  function handleSettingsChange(key, value) {
    const next = { ...settings, [key]: value }
    setSettings(next)
    socket.emit('room:settings', { settings: next })
  }

  if (inGame) return null

  if (!room) {
    return (
      <div className="min-h-screen bg-bg-dark flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-4 border-neon-violet border-t-transparent rounded-full animate-spin" />
          <span className="text-white/50 text-sm">Joining room…</span>
        </div>
      </div>
    )
  }

  const me = players.find((p) => p.id === user?.id)
  const readyCount = players.filter((p) => p.ready).length

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="min-h-screen bg-bg-dark"
    >
      {/* Header */}
      <header className="bg-surface/50 border-b border-white/5 px-6 py-4 flex items-center justify-between">
        <button
          onClick={handleLeave}
          className="text-white/40 hover:text-white text-sm transition-colors flex items-center gap-2"
        >
          ← Leave
        </button>
        <span className="text-sm font-semibold text-white/60 capitalize">{room.mode} Mode</span>
        <div className="text-xs text-white/30">
          {readyCount}/{players.length} ready
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-6 py-10">
        <div className="grid lg:grid-cols-[1fr_320px] gap-8">
          {/* Main panel */}
          <div>
            {/* Room code */}
            <div className="mb-8 text-center">
              <p className="text-xs text-white/40 uppercase tracking-widest mb-3">Room Code</p>
              <RoomCode code={room.code || code} />
              <p className="text-white/30 text-xs mt-3">Share this code with friends</p>
            </div>

            {/* Players */}
            <div className="mb-8">
              <h2 className="text-sm text-white/40 uppercase tracking-widest font-semibold mb-4">
                Players ({players.length})
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <AnimatePresence>
                  {players.map((player) => (
                    <motion.div
                      key={player.id}
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      layout
                    >
                      <PlayerCard
                        player={player}
                        isMe={player.id === user?.id}
                        isHost={player.isHost}
                      />
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </div>

            {/* Ready button */}
            <div className="flex justify-center">
              <motion.button
                whileTap={{ scale: 0.97 }}
                whileHover={{ scale: 1.02 }}
                onClick={handleToggleReady}
                className={`px-10 py-4 rounded-2xl font-bold text-lg transition-all ${
                  ready
                    ? 'bg-green-500/20 border-2 border-green-500 text-green-400 shadow-[0_0_24px_rgba(34,197,94,0.3)]'
                    : 'bg-neon-violet hover:bg-neon-violet/80 text-white shadow-[0_0_16px_rgba(139,92,246,0.4)]'
                }`}
              >
                {ready ? '✓ Ready!' : 'Ready Up'}
              </motion.button>
            </div>

            {/* Waiting message */}
            {readyCount < players.length && (
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="text-center text-white/30 text-sm mt-4"
              >
                Waiting for {players.length - readyCount} more player{players.length - readyCount !== 1 ? 's' : ''} to ready up…
              </motion.p>
            )}
          </div>

          {/* Settings panel (host only in custom mode) */}
          <div className="space-y-6">
            <div className="bg-surface border border-white/5 rounded-2xl p-6">
              <h3 className="text-sm font-semibold text-white/60 uppercase tracking-widest mb-4">
                Game Settings
              </h3>

              {/* Question count */}
              <div className="mb-6">
                <label className="block text-xs text-white/40 mb-3">Questions</label>
                <div className="flex gap-2 flex-wrap">
                  {QUESTION_COUNTS.map((n) => (
                    <button
                      key={n}
                      onClick={() => isHost && handleSettingsChange('questionCount', n)}
                      disabled={!isHost}
                      className={`w-10 h-10 rounded-lg text-sm font-bold transition-all disabled:cursor-default ${
                        settings.questionCount === n
                          ? 'bg-neon-violet text-white shadow-[0_0_8px_rgba(139,92,246,0.5)]'
                          : 'bg-surface-2 text-white/40 hover:text-white disabled:hover:text-white/40'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              {/* Timer */}
              <div>
                <label className="block text-xs text-white/40 mb-3">Time per Question</label>
                <div className="flex gap-2 flex-wrap">
                  {TIMER_OPTIONS.map((t) => (
                    <button
                      key={t}
                      onClick={() => isHost && handleSettingsChange('timePerQuestion', t)}
                      disabled={!isHost}
                      className={`px-3 h-10 rounded-lg text-sm font-bold transition-all disabled:cursor-default ${
                        settings.timePerQuestion === t
                          ? 'bg-neon-cyan text-black shadow-[0_0_8px_rgba(6,182,212,0.5)]'
                          : 'bg-surface-2 text-white/40 hover:text-white disabled:hover:text-white/40'
                      }`}
                    >
                      {t}s
                    </button>
                  ))}
                </div>
              </div>

              {!isHost && (
                <p className="text-white/20 text-xs mt-4">Only the host can change settings</p>
              )}
            </div>

            {/* Host start game button */}
            {isHost && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <button
                  onClick={() => socket.emit('game:start', {})}
                  disabled={readyCount < 2}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-neon-violet to-neon-cyan font-bold text-white disabled:opacity-40 disabled:cursor-not-allowed hover:shadow-[0_0_24px_rgba(139,92,246,0.4)] transition-shadow"
                >
                  {readyCount < 2 ? `Need ${2 - readyCount} more player${2 - readyCount !== 1 ? 's' : ''}` : 'Start Game'}
                </button>
                <p className="text-xs text-white/20 text-center mt-2">
                  Or auto-starts when all players ready
                </p>
              </motion.div>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  )
}
