import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useGameStore } from '../store/gameStore'
import { socket } from '../socket'

const RANK_COLORS = {
  1: { bg: 'bg-yellow-500/20', border: 'border-yellow-500', text: 'text-yellow-400', glow: 'shadow-[0_0_24px_rgba(234,179,8,0.4)]', icon: '🥇' },
  2: { bg: 'bg-slate-400/20', border: 'border-slate-400', text: 'text-slate-300', glow: 'shadow-[0_0_16px_rgba(148,163,184,0.3)]', icon: '🥈' },
  3: { bg: 'bg-amber-700/20', border: 'border-amber-700', text: 'text-amber-600', glow: 'shadow-[0_0_16px_rgba(180,83,9,0.3)]', icon: '🥉' },
}

const PODIUM_HEIGHTS = { 1: 'h-40', 2: 'h-28', 3: 'h-20' }
const PODIUM_ORDER = [2, 1, 3] // left, center, right

function useCountUp(target, delay = 0) {
  const [value, setValue] = React.useState(0)
  React.useEffect(() => {
    const timer = setTimeout(() => {
      if (!target) return
      const start = Date.now()
      const step = () => {
        const elapsed = Date.now() - start
        const progress = Math.min(elapsed / 1500, 1)
        const eased = 1 - Math.pow(1 - progress, 3)
        setValue(Math.round(target * eased))
        if (progress < 1) requestAnimationFrame(step)
      }
      requestAnimationFrame(step)
    }, delay)
    return () => clearTimeout(timer)
  }, [target, delay])
  return value
}

function PodiumPillar({ player, position }) {
  const colors = RANK_COLORS[position] ?? {}
  const height = PODIUM_HEIGHTS[position] ?? 'h-16'
  const delay = position === 1 ? 0.2 : position === 2 ? 0.4 : 0.5

  return (
    <motion.div
      initial={{ opacity: 0, y: 40 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, type: 'spring', stiffness: 200, damping: 20 }}
      className="flex flex-col items-center"
    >
      {/* Avatar + name */}
      <div className="mb-3 text-center">
        <div className={`w-14 h-14 rounded-full border-2 ${colors.border} ${colors.glow} flex items-center justify-center text-xl font-black mx-auto mb-2 ${colors.bg}`}>
          {player?.displayName?.[0]?.toUpperCase() ?? '?'}
        </div>
        <div className="text-xs font-semibold text-white truncate max-w-[80px]">
          {player?.displayName || player?.username}
        </div>
        <div className={`text-sm font-black ${colors.text}`}>
          {player?.score?.toLocaleString() ?? 0}
        </div>
      </div>

      {/* Pillar */}
      <div
        className={`w-24 ${height} ${colors.bg} border-t-2 ${colors.border} rounded-t-xl flex items-start justify-center pt-2`}
      >
        <span className="text-2xl">{colors.icon}</span>
      </div>
    </motion.div>
  )
}

export default function PodiumScreen() {
  const navigate = useNavigate()
  const { finalResults, user, room, resetGame } = useGameStore()

  const players = finalResults?.players ?? []
  const top3 = PODIUM_ORDER.map((rank) => ({
    rank,
    player: players.find((p) => p.rank === rank),
  }))

  const me = players.find((p) => p.id === user?.id)
  const myScore = useCountUp(me?.score ?? 0, 800)

  const [creatingNew, setCreatingNew] = useState(false)

  function handlePlayAgain() {
    if (!room) return
    setCreatingNew(true)
    socket.emit('room:create', {
      mode: room.mode,
      settings: room.settings ?? {},
      token: useGameStore.getState().token,
    })
    socket.once('room:joined', ({ room: newRoom }) => {
      setCreatingNew(false)
      resetGame()
      useGameStore.setState({ gamePhase: 'waiting_room' })
      navigate(`/room/${newRoom.code}`)
    })
    socket.once('room:error', () => {
      setCreatingNew(false)
    })
  }

  function handleBackToLobby() {
    resetGame()
    navigate('/')
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-bg-dark flex flex-col overflow-y-auto"
    >
      {/* Confetti-like decorations */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {[...Array(12)].map((_, i) => (
          <motion.div
            key={i}
            initial={{ y: -20, opacity: 0, x: `${(i / 12) * 100}vw` }}
            animate={{
              y: '110vh',
              opacity: [0, 1, 1, 0],
              rotate: [0, 360 * (i % 2 === 0 ? 1 : -1)],
            }}
            transition={{
              duration: 3 + (i % 3),
              delay: i * 0.2,
              ease: 'linear',
            }}
            className={`absolute w-2 h-2 rounded-sm ${
              i % 3 === 0 ? 'bg-neon-violet' : i % 3 === 1 ? 'bg-neon-cyan' : 'bg-yellow-400'
            }`}
          />
        ))}
      </div>

      <div className="max-w-2xl mx-auto w-full px-6 py-10">
        {/* Title */}
        <motion.div
          initial={{ y: -20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="text-center mb-10"
        >
          <div className="text-5xl mb-3">🏆</div>
          <h1 className="text-4xl font-black text-gradient-violet">Game Over!</h1>
        </motion.div>

        {/* Podium */}
        <div className="flex items-end justify-center gap-3 mb-10">
          {top3.map(({ rank, player }) =>
            player ? (
              <PodiumPillar key={rank} player={player} position={rank} />
            ) : (
              <div key={rank} className={`w-24 ${PODIUM_HEIGHTS[rank]} bg-surface rounded-t-xl opacity-30`} />
            )
          )}
        </div>

        {/* Full ranked list */}
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.6 }}
          className="mb-8"
        >
          <h3 className="text-xs text-white/40 uppercase tracking-widest font-semibold mb-4">
            Full Rankings
          </h3>
          <div className="space-y-2">
            {players.map((player, idx) => (
              <motion.div
                key={player.id}
                initial={{ x: -20, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ delay: 0.6 + idx * 0.05 }}
                className={`flex items-center gap-4 bg-surface border rounded-xl px-4 py-3 ${
                  player.id === user?.id
                    ? 'border-neon-violet/40 shadow-[0_0_12px_rgba(139,92,246,0.15)]'
                    : 'border-white/5'
                }`}
              >
                <span className={`text-sm font-bold w-6 text-center ${
                  player.rank === 1 ? 'text-yellow-400' :
                  player.rank === 2 ? 'text-slate-300' :
                  player.rank === 3 ? 'text-amber-600' :
                  'text-white/40'
                }`}>
                  {player.rank === 1 ? '🥇' : player.rank === 2 ? '🥈' : player.rank === 3 ? '🥉' : `#${player.rank}`}
                </span>
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-neon-violet/40 to-neon-cyan/40 flex items-center justify-center text-xs font-bold">
                  {(player.displayName || player.username || '?')[0].toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-sm text-white truncate">
                    {player.displayName || player.username}
                    {player.id === user?.id && (
                      <span className="ml-2 text-xs text-neon-violet">(you)</span>
                    )}
                  </div>
                </div>
                <div className="font-black text-sm text-neon-cyan">
                  {player.score?.toLocaleString() ?? 0}
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>

        {/* My stats */}
        {me && (
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.8 }}
            className="bg-surface border border-neon-violet/20 rounded-2xl p-6 mb-8"
          >
            <h3 className="text-xs text-white/40 uppercase tracking-widest font-semibold mb-4">
              Your Stats
            </h3>
            <div className="grid grid-cols-3 gap-4">
              <div className="text-center">
                <div className="text-2xl font-black text-neon-cyan">{myScore.toLocaleString()}</div>
                <div className="text-xs text-white/40 mt-1">Total Score</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-black text-green-400">{me.correct ?? '–'}</div>
                <div className="text-xs text-white/40 mt-1">Correct</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-black text-neon-violet">#{me.rank}</div>
                <div className="text-xs text-white/40 mt-1">Final Rank</div>
              </div>
            </div>
          </motion.div>
        )}

        {/* Actions */}
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.9 }}
          className="flex gap-3"
        >
          <motion.button
            whileTap={{ scale: 0.97 }}
            whileHover={{ scale: 1.02 }}
            onClick={handlePlayAgain}
            disabled={creatingNew}
            className="flex-1 py-4 rounded-2xl bg-gradient-to-r from-neon-violet to-neon-cyan text-white font-bold text-lg disabled:opacity-60 disabled:cursor-not-allowed hover:shadow-[0_0_24px_rgba(139,92,246,0.4)] transition-shadow"
          >
            {creatingNew ? (
              <span className="flex items-center justify-center gap-2">
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Creating…
              </span>
            ) : (
              '🔁 Play Again'
            )}
          </motion.button>
          <motion.button
            whileTap={{ scale: 0.97 }}
            whileHover={{ scale: 1.02 }}
            onClick={handleBackToLobby}
            className="flex-1 py-4 rounded-2xl bg-surface border border-white/10 hover:border-white/30 text-white font-bold text-lg transition-all"
          >
            🏠 Lobby
          </motion.button>
        </motion.div>
      </div>
    </motion.div>
  )
}
