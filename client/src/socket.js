import { io } from 'socket.io-client'

const SOCKET_URL = 'http://localhost:3001'

export const socket = io(SOCKET_URL, {
  autoConnect: false,
  reconnectionAttempts: 5,
  reconnectionDelay: 1000,
})

export function connectSocket(token) {
  if (token) {
    socket.auth = { token }
  }
  if (!socket.connected) {
    socket.connect()
  }
}

export function disconnectSocket() {
  if (socket.connected) {
    socket.disconnect()
  }
}
