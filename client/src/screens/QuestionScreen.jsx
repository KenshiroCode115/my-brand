import React, { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useGameStore } from '../store/gameStore'
import { socket } from '../socket'
import AnswerButton from '../components/AnswerButton'
import CountdownRing from '../components/CountdownRing'

export default function QuestionScreen() {
  const {
    currentQuestion,
    questionNumber,
    totalQuestions,
    myAnswer,
    answerLocked,
    answeredCount,
    players,
    submitAnswerLocally,
  } = useGameStore()

  const [typedAnswer, setTypedAnswer] = useState('')
  const [timeLeft, setTimeLeft] = useState(currentQuestion?.timeLimit ?? 20000)
  const timerRef = useRef(null)
  const inputRef = useRef(null)

  const q = currentQuestion
  const isTyped = q?.type === 'typed'
  const totalCount = players.length

  // Reset and start timer on new question
  useEffect(() => {
    if (!q) return
    const limit = q.timeLimit ?? 20000
    setTimeLeft(limit)
    setTypedAnswer('')

    clearInterval(timerRef.current)
    const startAt = Date.now()
    timerRef.current = setInterval(() => {
      const elapsed = Date.now() - startAt
      const remaining = Math.max(0, limit - elapsed)
      setTimeLeft(remaining)
      if (remaining <= 0) clearInterval(timerRef.current)
    }, 100)

    return () => clearInterval(timerRef.current)
  }, [q?.id])

  function handleAnswer(answer) {
    if (answerLocked) return
    submitAnswerLocally(answer)
    socket.emit('answer:submit', { questionId: q.id, answer })
  }

  function handleSkip() {
    if (answerLocked) return
    submitAnswerLocally(null)
    socket.emit('answer:skip', { questionId: q.id })
  }

  function handleTypedSubmit(e) {
    e.preventDefault()
    if (!typedAnswer.trim() || answerLocked) return
    handleAnswer(typedAnswer.trim())
  }

  function handleReport() {
    socket.emit('question:report', { questionId: q.id, reason: 'incorrect' })
  }

  if (!q) return null

  const progressPercent = ((questionNumber - 1) / totalQuestions) * 100

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-bg-dark flex flex-col"
    >
      {/* Progress bar */}
      <div className="h-1 bg-surface-2 shrink-0">
        <motion.div
          className="h-full bg-gradient-to-r from-neon-violet to-neon-cyan"
          initial={{ width: `${progressPercent}%` }}
          animate={{ width: `${((questionNumber) / totalQuestions) * 100}%` }}
          transition={{ duration: 0.5 }}
        />
      </div>

      {/* Top bar */}
      <div className="flex items-center justify-between px-6 py-3 border-b border-white/5 shrink-0">
        <div className="text-sm font-semibold text-white/60">
          Question{' '}
          <span className="text-white font-bold">{questionNumber}</span>
          <span className="text-white/40"> / {totalQuestions}</span>
        </div>

        {/* Category + difficulty */}
        <div className="flex items-center gap-2">
          {q.category && (
            <span className="text-xs px-2 py-0.5 rounded-full bg-neon-violet/10 text-neon-violet border border-neon-violet/20">
              {q.category}
            </span>
          )}
          {q.difficulty && (
            <span className={`text-xs px-2 py-0.5 rounded-full ${
              q.difficulty === 'easy' ? 'bg-green-500/10 text-green-400 border border-green-500/20' :
              q.difficulty === 'medium' ? 'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20' :
              'bg-red-500/10 text-red-400 border border-red-500/20'
            }`}>
              {q.difficulty}
            </span>
          )}
        </div>

        {/* Answered badge */}
        <div className="text-xs text-white/40 flex items-center gap-1">
          <span className="text-white/60 font-semibold">{answeredCount}</span>/{totalCount} answered
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-6 py-8">
          {/* Question prompt */}
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.1 }}
            className="mb-8"
          >
            {/* Image for image_id type */}
            {q.imageUrl && (
              <div className="mb-6 rounded-2xl overflow-hidden border border-white/10">
                <img
                  src={q.imageUrl}
                  alt="Question"
                  className="w-full max-h-72 object-cover"
                />
                {q.imageAttribution && (
                  <div className="bg-black/60 px-3 py-1.5 text-xs text-white/40">
                    {q.imageAttribution}
                  </div>
                )}
              </div>
            )}

            <h2 className="text-2xl sm:text-3xl font-bold text-white leading-snug text-center">
              {q.prompt}
            </h2>
          </motion.div>

          {/* Answer options */}
          <AnimatePresence mode="wait">
            {!isTyped ? (
              <motion.div
                key="options"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="grid gap-3 sm:grid-cols-2"
              >
                {(q.options ?? []).map((option, i) => (
                  <motion.div
                    key={option}
                    initial={{ y: 20, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: 0.15 + i * 0.06 }}
                  >
                    <AnswerButton
                      label={option}
                      index={i}
                      locked={answerLocked}
                      selected={myAnswer === option}
                      correct={null}
                      wrong={null}
                      onClick={() => handleAnswer(option)}
                    />
                  </motion.div>
                ))}
              </motion.div>
            ) : (
              <motion.form
                key="typed"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                onSubmit={handleTypedSubmit}
                className="flex flex-col gap-3"
              >
                <input
                  ref={inputRef}
                  type="text"
                  value={typedAnswer}
                  onChange={(e) => setTypedAnswer(e.target.value)}
                  disabled={answerLocked}
                  placeholder="Type your answer…"
                  autoFocus
                  className="w-full bg-surface border border-white/10 focus:border-neon-cyan/60 rounded-xl px-5 py-4 text-white text-lg placeholder-white/20 outline-none disabled:opacity-50 transition-colors"
                />
                <div className="flex gap-3">
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    type="submit"
                    disabled={!typedAnswer.trim() || answerLocked}
                    className="flex-1 py-3 rounded-xl bg-neon-cyan text-black font-bold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-neon-cyan/80 transition-colors"
                  >
                    Submit
                  </motion.button>
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    type="button"
                    onClick={handleSkip}
                    disabled={answerLocked}
                    className="px-6 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white/60 font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    Skip
                  </motion.button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>

          {/* Locked state message */}
          <AnimatePresence>
            {answerLocked && !isTyped && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="text-center mt-6 text-white/40 text-sm"
              >
                Answer locked in — waiting for others…
              </motion.div>
            )}
          </AnimatePresence>

          {/* Report button */}
          <div className="text-center mt-8">
            <button
              onClick={handleReport}
              className="text-white/20 hover:text-white/40 text-xs transition-colors"
            >
              Report this question
            </button>
          </div>
        </div>
      </div>

      {/* Countdown ring fixed in corner */}
      <div className="fixed bottom-8 right-8">
        <CountdownRing
          timeLeft={timeLeft}
          totalTime={q.timeLimit ?? 20000}
        />
      </div>
    </motion.div>
  )
}
