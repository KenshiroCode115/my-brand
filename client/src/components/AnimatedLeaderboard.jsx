import React, { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

function useCountUp(target, duration = 800) {
  const [value, setValue] = useState(target)

  useEffect(() => {
    const prev = value
    if (prev === target) return
    const start = Date.now()
    const step = () => {
      const elapsed = Date.now() - start
      const progress = Math.min(elapsed / duration, 1)
      const eased = 1 - Math.pow(1 - progress, 3)
      setValue(Math.round(prev + (target - prev) * eased))
      if (progress < 1) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }, [target])

  return value
}

function RankChange({ rank, prevRank }) {
  if (!prevRank || prevRank === rank) return null
  const up = rank < prevRank
  return (
    <motion.span
      initial={{ opacity: 0, y: up ? 4 : -4 }}
      animate={{ opacity: 1, y: 0 }}
      className={`text-xs font-bold ${up ? 'text-green-400' : 'text-red-400'}`}
    >
      {up ? '↑' : '↓'}{Math.abs(prevRank - rank)}
    </motion.span>
  )
}

function LeaderboardRow({ player, myId, index }) {
  const score = useCountUp(player.score ?? 0)
  const isMe = player.id === myId
  const rank = player.rank ?? index + 1

  const rankColor =
    rank === 1 ? 'text-yellow-400' :
    rank === 2 ? 'text-slate-300' :
    rank === 3 ? 'text-amber-600' :
    'text-white/40'

  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20 }}
      transition={{ type: 'spring', stiffness: 300, damping: 30 }}
      className={`flex items-center gap-4 px-4 py-3 rounded-xl border transition-all ${
        isMe
          ? 'bg-neon-violet/10 border-neon-violet/30 shadow-[0_0_12px_rgba(139,92,246,0.15)]'
          : 'bg-surface border-white/5'
      }`}
    >
      {/* Rank */}
      <div className={`w-7 text-center font-black text-sm ${rankColor}`}>
        {rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `${rank}`}
      </div>

      {/* Avatar */}
      <div className="w-9 h-9 rounded-full bg-gradient-to-br from-neon-violet/50 to-neon-cyan/50 flex items-center justify-center text-sm font-black shrink-0">
        {(player.displayName || player.username || '?')[0].toUpperCase()}
      </div>

      {/* Name */}
      <div className="flex-1 min-w-0">
        <div className="font-semibold text-sm text-white truncate">
          {player.displayName || player.username}
          {isMe && <span className="ml-1.5 text-neon-violet text-xs">(you)</span>}
        </div>
        {player.streak >= 2 && (
          <div className="text-xs text-orange-400 font-semibold">
            🔥 {player.streak}x streak
          </div>
        )}
      </div>

      {/* Points earned badge */}
      {player.pointsEarned > 0 && (
        <motion.span
          initial={{ opacity: 0, scale: 0.7 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.3 }}
          className="text-xs font-bold text-neon-cyan bg-neon-cyan/10 px-2 py-0.5 rounded-full"
        >
          +{player.pointsEarned}
        </motion.span>
      )}

      {/* Rank change */}
      <RankChange rank={player.rank} prevRank={player.prevRank} />

      {/* Score */}
      <div className="font-black text-sm text-white tabular-nums w-16 text-right">
        {score.toLocaleString()}
      </div>
    </motion.div>
  )
}

export default function AnimatedLeaderboard({ players }) {
  const myId = null // Could wire up from store if needed

  const sorted = [...players].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99))

  return (
    <div className="space-y-2">
      <AnimatePresence>
        {sorted.map((player, i) => (
          <LeaderboardRow
            key={player.id}
            player={player}
            myId={myId}
            index={i}
          />
        ))}
      </AnimatePresence>
    </div>
  )
}
