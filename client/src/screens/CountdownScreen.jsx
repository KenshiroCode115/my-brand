import React, { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useGameStore } from '../store/gameStore'

const COUNT_COLORS = {
  3: 'from-neon-violet/30 to-bg-dark',
  2: 'from-neon-cyan/30 to-bg-dark',
  1: 'from-yellow-500/30 to-bg-dark',
  0: 'from-green-500/30 to-bg-dark',
}

const COUNT_LABELS = {
  3: '3',
  2: '2',
  1: '1',
  0: 'GO!',
}

export default function CountdownScreen() {
  const countdown = useGameStore((s) => s.countdown)
  const [displayed, setDisplayed] = useState(countdown ?? 3)

  useEffect(() => {
    if (countdown !== null) {
      setDisplayed(countdown)
    }
  }, [countdown])

  const label = COUNT_LABELS[displayed] ?? String(displayed)
  const bgGradient = COUNT_COLORS[displayed] ?? COUNT_COLORS[3]

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className={`fixed inset-0 z-50 bg-gradient-to-b ${bgGradient} bg-bg-dark flex items-center justify-center`}
    >
      {/* Radial glow background */}
      <div className="absolute inset-0">
        <motion.div
          key={displayed}
          initial={{ scale: 0.5, opacity: 0.8 }}
          animate={{ scale: 2, opacity: 0 }}
          transition={{ duration: 1, ease: 'easeOut' }}
          className="absolute inset-0 m-auto w-64 h-64 rounded-full bg-neon-violet/20"
        />
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={displayed}
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 1.6, opacity: 0 }}
          transition={{
            type: 'spring',
            stiffness: 400,
            damping: 20,
          }}
          className="relative text-center"
        >
          <div
            className={`font-black leading-none select-none ${
              displayed === 0
                ? 'text-8xl sm:text-9xl text-gradient-violet'
                : 'text-[160px] sm:text-[220px] text-white'
            }`}
          >
            {label}
          </div>

          {displayed !== 0 && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-white/40 text-xl font-semibold mt-4 tracking-widest uppercase"
            >
              Get Ready
            </motion.div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Corner decorations */}
      <div className="absolute top-8 left-8 w-16 h-16 border-t-2 border-l-2 border-neon-violet/30 rounded-tl-xl" />
      <div className="absolute top-8 right-8 w-16 h-16 border-t-2 border-r-2 border-neon-violet/30 rounded-tr-xl" />
      <div className="absolute bottom-8 left-8 w-16 h-16 border-b-2 border-l-2 border-neon-violet/30 rounded-bl-xl" />
      <div className="absolute bottom-8 right-8 w-16 h-16 border-b-2 border-r-2 border-neon-violet/30 rounded-br-xl" />
    </motion.div>
  )
}
