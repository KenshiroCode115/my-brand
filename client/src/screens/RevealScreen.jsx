import React, { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useGameStore } from '../store/gameStore'
import AnswerButton from '../components/AnswerButton'

function useCountUp(target, duration = 1200) {
  const [value, setValue] = useState(0)

  useEffect(() => {
    if (!target) return
    const start = Date.now()
    const startVal = 0

    const step = () => {
      const elapsed = Date.now() - start
      const progress = Math.min(elapsed / duration, 1)
      const eased = 1 - Math.pow(1 - progress, 3)
      setValue(Math.round(startVal + (target - startVal) * eased))
      if (progress < 1) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }, [target])

  return value
}

export default function RevealScreen() {
  const { currentQuestion, revealData, myAnswer } = useGameStore()
  const q = currentQuestion
  const data = revealData

  const pointsDisplayed = useCountUp(data?.pointsEarned ?? 0)
  const scoreDisplayed = useCountUp(data?.yourScore ?? 0)

  if (!q || !data) return null

  const isCorrect = data.correct
  const correctAnswer = data.correctAnswer
  const timeSeconds = data.timeMs ? (data.timeMs / 1000).toFixed(2) : null

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-bg-dark flex flex-col items-center justify-center px-6"
    >
      {/* Background glow */}
      <div className="absolute inset-0 pointer-events-none">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className={`absolute inset-0 ${
            isCorrect
              ? 'bg-gradient-radial from-green-500/10 via-transparent to-transparent'
              : 'bg-gradient-radial from-red-500/10 via-transparent to-transparent'
          }`}
        />
      </div>

      <div className="max-w-2xl w-full relative">
        {/* Result header */}
        <motion.div
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 300, damping: 20 }}
          className="text-center mb-8"
        >
          <div className="text-6xl mb-3">
            {isCorrect ? '✅' : '❌'}
          </div>
          <h2 className={`text-3xl font-black ${isCorrect ? 'text-green-400' : 'text-red-400'}`}>
            {isCorrect ? 'Correct!' : 'Wrong!'}
          </h2>

          {/* Points earned */}
          <AnimatePresence>
            {data.pointsEarned > 0 && (
              <motion.div
                initial={{ y: 20, opacity: 0, scale: 0.8 }}
                animate={{ y: 0, opacity: 1, scale: 1 }}
                transition={{ delay: 0.3, type: 'spring' }}
                className="mt-3"
              >
                <span className="text-4xl font-black text-neon-cyan">
                  +{pointsDisplayed}
                </span>
                <span className="text-white/60 ml-2 text-lg">points</span>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {/* Stats row */}
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="flex justify-center gap-6 mb-8"
        >
          {timeSeconds && (
            <div className="text-center">
              <div className="text-xl font-bold text-white">{timeSeconds}s</div>
              <div className="text-xs text-white/40 uppercase tracking-wider">Time</div>
            </div>
          )}
          <div className="text-center">
            <div className="text-xl font-bold text-neon-cyan">{scoreDisplayed.toLocaleString()}</div>
            <div className="text-xs text-white/40 uppercase tracking-wider">Total Score</div>
          </div>
          {data.streak >= 2 && (
            <div className="text-center">
              <div className="text-xl font-bold text-orange-400">🔥 {data.streak}</div>
              <div className="text-xs text-white/40 uppercase tracking-wider">Streak</div>
            </div>
          )}
        </motion.div>

        {/* Answer options */}
        {q.options && (
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.3 }}
            className="grid gap-3 sm:grid-cols-2"
          >
            {q.options.map((option, i) => (
              <AnswerButton
                key={option}
                label={option}
                index={i}
                locked={true}
                selected={myAnswer === option}
                correct={option === correctAnswer}
                wrong={myAnswer === option && option !== correctAnswer}
                onClick={() => {}}
              />
            ))}
          </motion.div>
        )}

        {/* Typed answer reveal */}
        {!q.options && (
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.3 }}
            className="space-y-3"
          >
            <div className="bg-green-500/10 border border-green-500/30 rounded-xl p-4 text-center">
              <div className="text-xs text-green-400/60 uppercase tracking-wider mb-1">Correct Answer</div>
              <div className="text-xl font-bold text-green-400">{correctAnswer}</div>
            </div>
            {myAnswer && myAnswer !== correctAnswer && (
              <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 text-center">
                <div className="text-xs text-red-400/60 uppercase tracking-wider mb-1">Your Answer</div>
                <div className="text-xl font-bold text-red-400">{myAnswer}</div>
              </div>
            )}
          </motion.div>
        )}

        {/* Streak badge */}
        <AnimatePresence>
          {data.streak >= 2 && (
            <motion.div
              initial={{ scale: 0, rotate: -10 }}
              animate={{ scale: 1, rotate: 0 }}
              exit={{ scale: 0 }}
              transition={{ type: 'spring', delay: 0.5 }}
              className="absolute -top-4 -right-4 bg-orange-500 text-white text-xs font-bold px-3 py-1 rounded-full shadow-[0_0_16px_rgba(249,115,22,0.5)]"
            >
              🔥 {data.streak}x Streak!
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Leaderboard loading indicator */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.8 }}
        className="absolute bottom-8 text-white/30 text-xs flex items-center gap-2"
      >
        <div className="w-3 h-3 border-2 border-white/20 border-t-white/60 rounded-full animate-spin" />
        Leaderboard incoming…
      </motion.div>
    </motion.div>
  )
}
