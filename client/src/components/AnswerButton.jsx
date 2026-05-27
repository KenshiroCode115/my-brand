import React from 'react'
import { motion } from 'framer-motion'

const LETTERS = ['A', 'B', 'C', 'D']

const LETTER_COLORS = [
  'bg-neon-violet/20 text-neon-violet border-neon-violet/40',
  'bg-neon-cyan/20 text-neon-cyan border-neon-cyan/40',
  'bg-amber-500/20 text-amber-400 border-amber-500/40',
  'bg-rose-500/20 text-rose-400 border-rose-500/40',
]

export default function AnswerButton({ label, index, locked, selected, correct, wrong, onClick }) {
  const letter = LETTERS[index] ?? String.fromCharCode(65 + index)
  const letterColor = LETTER_COLORS[index] ?? LETTER_COLORS[0]

  // Determine visual state
  const isReveal = correct !== null || wrong !== null
  const isCorrect = correct === true
  const isWrong = wrong === true
  const isDimmed = isReveal && !isCorrect && !isWrong && !selected

  let containerClass = 'bg-surface-2 border-white/10 hover:border-white/30'
  let glowStyle = {}

  if (selected && !isReveal) {
    containerClass = 'bg-neon-violet/10 border-neon-violet/60'
    glowStyle = { boxShadow: '0 0 16px rgba(139, 92, 246, 0.3)' }
  }

  if (isCorrect) {
    containerClass = 'bg-green-500/15 border-green-500'
    glowStyle = { boxShadow: '0 0 20px rgba(34, 197, 94, 0.4)' }
  } else if (isWrong) {
    containerClass = 'bg-red-500/15 border-red-500'
    glowStyle = { boxShadow: '0 0 16px rgba(239, 68, 68, 0.3)' }
  } else if (isDimmed) {
    containerClass = 'bg-surface-2 border-white/5 opacity-40'
  }

  return (
    <motion.button
      whileHover={!locked ? { scale: 1.01, y: -1 } : {}}
      whileTap={!locked ? { scale: 0.97 } : {}}
      onClick={locked ? undefined : onClick}
      disabled={locked}
      style={glowStyle}
      className={`
        w-full flex items-center gap-4 px-5 py-4 rounded-xl border transition-all duration-200
        text-left cursor-pointer disabled:cursor-default
        ${containerClass}
      `}
    >
      {/* Letter badge */}
      <span
        className={`shrink-0 w-8 h-8 rounded-lg border text-xs font-black flex items-center justify-center ${letterColor}`}
      >
        {letter}
      </span>

      {/* Label */}
      <span className={`flex-1 font-semibold text-sm sm:text-base leading-snug ${
        isCorrect ? 'text-green-300' :
        isWrong ? 'text-red-300' :
        isDimmed ? 'text-white/30' :
        'text-white'
      }`}>
        {label}
      </span>

      {/* Result icon */}
      {isReveal && (
        <span className="shrink-0 text-lg">
          {isCorrect ? '✓' : isWrong ? '✗' : ''}
        </span>
      )}
    </motion.button>
  )
}
