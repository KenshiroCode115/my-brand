import { useEffect, useState } from 'react'
import { socket, connectSocket, disconnectSocket } from '../socket'
import { useGameStore } from '../store/gameStore'

export function useSocket() {
  const [connected, setConnected] = useState(false)
  const token = useGameStore((s) => s.token)
  const {
    setRoom,
    setPlayers,
    setPhase,
    setCurrentQuestion,
    setCountdown,
    setAnsweredCount,
    setRevealData,
    setLeaderboardData,
    setFinalResults,
    setError,
    resetGame,
    setAuth,
  } = useGameStore.getState()

  useEffect(() => {
    if (token) {
      connectSocket(token)
    }

    function onConnect() {
      setConnected(true)
    }

    function onDisconnect() {
      setConnected(false)
    }

    function onRoomJoined({ room, player, players }) {
      setRoom(room)
      setPlayers(players)
      // Update isHost based on player info
      const store = useGameStore.getState()
      if (player && store.user?.id === player.id) {
        useGameStore.setState({ isHost: player.isHost ?? false })
      }
      setPhase('waiting_room')
    }

    function onRoomUpdated({ players }) {
      setPlayers(players)
    }

    function onRoomError({ message }) {
      setError(message)
    }

    function onGameCountdown({ seconds }) {
      setPhase('countdown')
      setCountdown(seconds)
    }

    function onGameStarted() {
      setPhase('question')
    }

    function onQuestionNew(q) {
      setCurrentQuestion(q)
      setPhase('question')
    }

    function onQuestionAnswered({ answeredCount }) {
      setAnsweredCount(answeredCount)
    }

    function onQuestionReveal(data) {
      setRevealData(data)
      setPhase('reveal')
    }

    function onLeaderboardShow(data) {
      setLeaderboardData(data)
      setPhase('leaderboard')
    }

    function onGameFinished(data) {
      setFinalResults(data)
      setPhase('finished')
    }

    function onPlayerDisconnected({ playerId }) {
      const { players } = useGameStore.getState()
      const updated = players.map((p) =>
        p.id === playerId ? { ...p, connected: false } : p
      )
      setPlayers(updated)
    }

    function onGameCancelled({ reason }) {
      setError(reason || 'Game was cancelled')
      resetGame()
      setPhase('home')
    }

    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    socket.on('room:joined', onRoomJoined)
    socket.on('room:updated', onRoomUpdated)
    socket.on('room:error', onRoomError)
    socket.on('game:countdown', onGameCountdown)
    socket.on('game:started', onGameStarted)
    socket.on('question:new', onQuestionNew)
    socket.on('question:answered', onQuestionAnswered)
    socket.on('question:reveal', onQuestionReveal)
    socket.on('leaderboard:show', onLeaderboardShow)
    socket.on('game:finished', onGameFinished)
    socket.on('player:disconnected', onPlayerDisconnected)
    socket.on('game:cancelled', onGameCancelled)

    return () => {
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      socket.off('room:joined', onRoomJoined)
      socket.off('room:updated', onRoomUpdated)
      socket.off('room:error', onRoomError)
      socket.off('game:countdown', onGameCountdown)
      socket.off('game:started', onGameStarted)
      socket.off('question:new', onQuestionNew)
      socket.off('question:answered', onQuestionAnswered)
      socket.off('question:reveal', onQuestionReveal)
      socket.off('leaderboard:show', onLeaderboardShow)
      socket.off('game:finished', onGameFinished)
      socket.off('player:disconnected', onPlayerDisconnected)
      socket.off('game:cancelled', onGameCancelled)
    }
  }, [token])

  return { socket, connected }
}
