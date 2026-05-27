import React, { useMemo } from 'react'
import { motion, useMotionValue, useTransform, animate } from 'framer-motion'

const RADIUS = 40
const STROKE = 6
const CIRCUMFERENCE = 2 * Math.PI * RADIUS
const SIZE = (RADIUS + STROKE) * 2

function getColor(fraction) {
  if (fraction > 0.5) return '#22c55e'       // green
  if (fraction > 0.25) return '#eab308'      // yellow
  if (fraction > 0.1) return '#f97316'       // orange
  return '#ef4444'                           // red
}

export default function CountdownRing({ timeLeft, totalTime }) {
  const fraction = totalTime > 0 ? Math.max(0, Math.min(1, timeLeft / totalTime)) : 0
  const secondsLeft = Math.ceil(timeLeft / 1000)
  const dashOffset = CIRCUMFERENCE * (1 - fraction)
  const color = getColor(fraction)

  return (
    <div
      className="relative flex items-center justify-center"
      style={{ width: SIZE, height: SIZE }}
    >
      <svg
        width={SIZE}
        height={SIZE}
        className="-rotate-90"
        viewBox={`0 0 ${SIZE} ${SIZE}`}
      >
        {/* Track */}
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          stroke="#1e1e2e"
          strokeWidth={STROKE}
        />
        {/* Progress */}
        <motion.circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          stroke={color}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={dashOffset}
          style={{
            filter: `drop-shadow(0 0 6px ${color})`,
            transition: 'stroke 0.3s ease, stroke-dashoffset 0.1s linear',
          }}
        />
      </svg>

      {/* Center number */}
      <motion.div
        key={secondsLeft}
        initial={{ scale: secondsLeft <= 5 ? 1.3 : 1, opacity: 0.7 }}
        animate={{ scale: 1, opacity: 1 }}
        className="absolute inset-0 flex items-center justify-center"
      >
        <span
          className="font-black tabular-nums leading-none"
          style={{
            fontSize: secondsLeft >= 10 ? '22px' : '26px',
            color,
            textShadow: `0 0 12px ${color}80`,
          }}
        >
          {secondsLeft}
        </span>
      </motion.div>
    </div>
  )
}
