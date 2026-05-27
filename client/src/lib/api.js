const BASE_URL = 'http://localhost:3001/api'

async function request(method, path, body, token) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers['Authorization'] = `Bearer ${token}`

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  })

  const data = await res.json().catch(() => ({}))

  if (!res.ok) {
    const err = new Error(data.message || `Request failed: ${res.status}`)
    err.status = res.status
    err.data = data
    throw err
  }

  return data
}

export const api = {
  register(username, email, password) {
    return request('POST', '/auth/register', { username, email, password })
  },

  login(email, password) {
    return request('POST', '/auth/login', { email, password })
  },

  getMe(token) {
    return request('GET', '/users/me', null, token)
  },

  updateMe(token, data) {
    return request('PUT', '/users/me', data, token)
  },

  getFriends(token) {
    return request('GET', '/friends', null, token)
  },

  requestFriend(token, userId) {
    return request('POST', `/friends/request/${userId}`, null, token)
  },

  acceptFriend(token, userId) {
    return request('PUT', `/friends/accept/${userId}`, null, token)
  },

  removeFriend(token, userId) {
    return request('DELETE', `/friends/${userId}`, null, token)
  },

  getPublicRooms(token) {
    return request('GET', '/rooms/public', null, token)
  },

  createRoom(token, mode, settings) {
    return request('POST', '/rooms', { mode, settings }, token)
  },
}
