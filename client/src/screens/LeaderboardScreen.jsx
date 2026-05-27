import React, { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { useGameStore } from '../store/gameStore'
import AnimatedLeaderboard from '../components/AnimatedLeaderboard'

export default function LeaderboardScreen() {
  const { leaderboardData, questionNumber, totalQuestions } = useGameStore()
  const [nextIn, setNextIn] = useState(4)

  useEffect(() => {
    setNextIn(4)
    const interval = setInterval(() => {
      setNextIn((n) => Math.max(0, n - 1))
    }, 1000)
    return () => clearInterval(interval)
  }, [leaderboardData])

  if (!leaderboardData) return null

  const players = leaderboardData.players ?? []
  const qNum = leaderboardData.questionNumber ?? questionNumber

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-bg-dark flex flex-col"
    >
      {/* Header */}
      <div className="shrink-0 px-6 py-6 text-center border-b border-white/5">
        <h2 className="text-xs text-white/40 uppercase tracking-widest font-semibold mb-1">
          After Question {qNum} of {totalQuestions}
        </h2>
        <h1 className="text-2xl font-black text-gradient-violet">Leaderboard</h1>

        {/* Question progress dots */}
        <div className="flex justify-center gap-2 mt-3">
          {Array.from({ length: totalQuestions }).map((_, i) => (
            <div
              key={i}
              className={`w-2 h-2 rounded-full transition-all ${
                i < qNum
                  ? 'bg-neon-violet'
                  : i === qNum
                  ? 'bg-neon-cyan animate-pulse'
                  : 'bg-white/10'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Leaderboard */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        <div className="max-w-xl mx-auto">
          <AnimatedLeaderboard players={players} />
        </div>
      </div>

      {/* Footer countdown */}
      <div className="shrink-0 py-4 px-6 border-t border-white/5 text-center">
        <motion.div
          key={nextIn}
          initial={{ scale: 1.1, opacity: 0.7 }}
          animate={{ scale: 1, opacity: 1 }}
          className="text-white/40 text-sm"
        >
          {nextIn > 0 ? (
            <>
              Next question in{' '}
              <span className="text-white font-bold">{nextIn}</span>…
            </>
          ) : (
            <span className="text-neon-cyan font-semibold">Get ready!</span>
          )}
        </motion.div>
      </div>
    </motion.div>
  )
}
