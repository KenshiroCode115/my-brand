import React, { useEffect } from 'react'
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom'
import { AnimatePresence } from 'framer-motion'

import { useSocket } from './hooks/useSocket'
import { useAuth } from './hooks/useAuth'
import { useGameStore } from './store/gameStore'

import HomeScreen from './screens/HomeScreen'
import AuthScreen from './screens/AuthScreen'
import WaitingRoomScreen from './screens/WaitingRoomScreen'
import CountdownScreen from './screens/CountdownScreen'
import QuestionScreen from './screens/QuestionScreen'
import RevealScreen from './screens/RevealScreen'
import LeaderboardScreen from './screens/LeaderboardScreen'
import PodiumScreen from './screens/PodiumScreen'

// Game overlay renders the active in-game phase on top of any route
function GameOverlay() {
  const gamePhase = useGameStore((s) => s.gamePhase)
  const error = useGameStore((s) => s.error)
  const clearError = useGameStore((s) => s.clearError)

  return (
    <>
      {/* Error toast */}
      <AnimatePresence>
        {error && (
          <div
            className="fixed top-4 left-1/2 -translate-x-1/2 z-[9999] bg-red-900/90 border border-red-500 text-white px-6 py-3 rounded-xl shadow-lg flex items-center gap-3 max-w-md"
            onClick={clearError}
          >
            <span className="text-red-400">⚠</span>
            <span className="text-sm">{error}</span>
            <button className="ml-auto text-red-400 hover:text-white text-lg leading-none">&times;</button>
          </div>
        )}
      </AnimatePresence>

      {/* Game phase overlays */}
      <AnimatePresence mode="wait">
        {gamePhase === 'countdown' && <CountdownScreen key="countdown" />}
        {gamePhase === 'question' && <QuestionScreen key="question" />}
        {gamePhase === 'reveal' && <RevealScreen key="reveal" />}
        {gamePhase === 'leaderboard' && <LeaderboardScreen key="leaderboard" />}
        {gamePhase === 'finished' && <PodiumScreen key="finished" />}
      </AnimatePresence>
    </>
  )
}

export default function App() {
  const { loading } = useAuth()
  useSocket()

  const gamePhase = useGameStore((s) => s.gamePhase)
  const navigate = useNavigate()
  const location = useLocation()

  // Redirect home phase to /
  useEffect(() => {
    if (gamePhase === 'home' && location.pathname !== '/') {
      navigate('/')
    }
  }, [gamePhase])

  if (loading) {
    return (
      <div className="min-h-screen bg-bg-dark flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-neon-violet border-t-transparent rounded-full animate-spin" />
          <span className="text-white/50 text-sm">Loading QuizRush…</span>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-bg-dark">
      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname}>
          <Route path="/" element={<HomeScreen />} />
          <Route path="/auth" element={<AuthScreen />} />
          <Route path="/room/:code" element={<WaitingRoomScreen />} />
          <Route path="*" element={<HomeScreen />} />
        </Routes>
      </AnimatePresence>

      <GameOverlay />
    </div>
  )
}
