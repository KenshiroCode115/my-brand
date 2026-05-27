import React from 'react'
import { motion } from 'framer-motion'

export default function PlayerCard({ player, isMe, isHost }) {
  const initial = (player.displayName || player.username || '?')[0].toUpperCase()
  const name = player.displayName || player.username
  const isDisconnected = player.connected === false

  return (
    <div
      className={`flex items-center gap-3 px-4 py-3 rounded-xl border transition-all ${
        isMe
          ? 'bg-neon-violet/10 border-neon-violet/30'
          : 'bg-surface border-white/5'
      } ${isDisconnected ? 'opacity-40' : ''}`}
    >
      {/* Avatar */}
      <div className="relative shrink-0">
        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-neon-violet/60 to-neon-cyan/60 flex items-center justify-center font-black text-sm">
          {initial}
        </div>
        {/* Online dot */}
        <div
          className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-bg-dark ${
            isDisconnected ? 'bg-gray-500' : 'bg-green-400'
          }`}
        />
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="font-semibold text-sm text-white truncate">
            {name}
          </span>
          {isMe && (
            <span className="text-[10px] text-neon-violet font-semibold bg-neon-violet/10 px-1.5 py-0.5 rounded">
              you
            </span>
          )}
          {isHost && (
            <span className="text-[10px] text-yellow-400 font-semibold bg-yellow-400/10 px-1.5 py-0.5 rounded">
              host
            </span>
          )}
        </div>
        {player.stats && (
          <div className="text-xs text-white/30">
            {player.stats.totalScore?.toLocaleString() ?? 0} pts
          </div>
        )}
      </div>

      {/* Ready status */}
      <div className="shrink-0">
        {player.ready ? (
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className="w-7 h-7 rounded-full bg-green-500/20 border border-green-500/40 flex items-center justify-center"
          >
            <span className="text-green-400 text-sm font-bold">✓</span>
          </motion.div>
        ) : (
          <div className="w-7 h-7 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">
            <div className="w-1.5 h-1.5 rounded-full bg-white/20" />
          </div>
        )}
      </div>
    </div>
  )
}
