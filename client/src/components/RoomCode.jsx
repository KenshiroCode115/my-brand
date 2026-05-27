import React, { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

export default function RoomCode({ code }) {
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code)
    } catch {
      // fallback
      const el = document.createElement('textarea')
      el.value = code
      document.body.appendChild(el)
      el.select()
      document.execCommand('copy')
      document.body.removeChild(el)
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="inline-flex items-center gap-4">
      {/* Code display */}
      <motion.div
        animate={copied ? { scale: [1, 1.05, 1] } : {}}
        transition={{ duration: 0.3 }}
        className={`font-mono text-5xl font-black tracking-[0.3em] px-6 py-3 rounded-2xl border-2 transition-all ${
          copied
            ? 'text-neon-cyan border-neon-cyan bg-neon-cyan/10 shadow-[0_0_24px_rgba(6,182,212,0.3)]'
            : 'text-white border-white/20 bg-surface'
        }`}
      >
        {code}
      </motion.div>

      {/* Copy button */}
      <motion.button
        whileTap={{ scale: 0.9 }}
        whileHover={{ scale: 1.05 }}
        onClick={handleCopy}
        className={`w-12 h-12 rounded-xl border transition-all flex items-center justify-center text-xl ${
          copied
            ? 'bg-neon-cyan/20 border-neon-cyan text-neon-cyan'
            : 'bg-surface border-white/10 hover:border-white/30 text-white/60 hover:text-white'
        }`}
        title="Copy room code"
      >
        <AnimatePresence mode="wait">
          {copied ? (
            <motion.span
              key="check"
              initial={{ scale: 0, rotate: -10 }}
              animate={{ scale: 1, rotate: 0 }}
              exit={{ scale: 0 }}
            >
              ✓
            </motion.span>
          ) : (
            <motion.span
              key="copy"
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0 }}
            >
              ⎘
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>

      {/* Copied toast */}
      <AnimatePresence>
        {copied && (
          <motion.span
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
            className="text-sm text-neon-cyan font-semibold"
          >
            Copied!
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  )
}
