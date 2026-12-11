import { describe, it, expect, beforeEach, vi } from 'vitest'
import request from 'supertest'
import app from '../src/app'
import { api, resetDb, setupAdmin } from './helpers'

beforeEach(resetDb)

describe('first-run setup', () => {
  it('creates the first admin once and then refuses', async () => {
    expect((await api().get('/api/setup/status')).body).toEqual({ needsSetup: true })
    await setupAdmin()
    expect((await api().get('/api/setup/status')).body).toEqual({ needsSetup: false })
    const again = await api().post('/api/setup').send({ name: 'X', username: 'x', password: 'whatever1' })
    expect(again.status).toBe(403)
  })
})

describe('authentication', () => {
  it('rejects protected routes without a session', async () => {
    expect((await api().get('/api/devices')).status).toBe(401)
  })

  it('rejects wrong passwords', async () => {
    await setupAdmin()
    const res = await api().post('/api/auth/login').send({ username: 'admin', password: 'nope' })
    expect(res.status).toBe(401)
  })
})

describe('forgot password', () => {
  it('never returns the reset code and does not reveal whether the user exists', async () => {
    await setupAdmin()
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})

    const known = await api().post('/api/auth/forgot-password').send({ username: 'admin' })
    const unknown = await api().post('/api/auth/forgot-password').send({ username: 'ghost' })

    expect(known.status).toBe(200)
    expect(unknown.status).toBe(200)
    expect(known.body).toEqual(unknown.body)
    expect(known.body.resetCode).toBeUndefined()

    // The code goes to the server log only.
    const line = log.mock.calls.map(c => String(c[0])).find(l => l.includes('[password-reset]'))
    expect(line).toMatch(/"admin": [A-Z0-9]{6}/)
    log.mockRestore()
  })

  it('resets the password with the logged code and revokes old sessions', async () => {
    const agent = await setupAdmin()
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    await api().post('/api/auth/forgot-password').send({ username: 'admin' })
    const code = String(log.mock.calls.find(c => String(c[0]).includes('[password-reset]'))![0]).match(/: ([A-Z0-9]{6})/)![1]
    log.mockRestore()

    await api().post('/api/auth/reset-password').send({ username: 'admin', code, newPassword: 'BrandNew123' }).expect(200)

    expect((await agent.get('/api/auth/me')).status).toBe(401)
    await api().post('/api/auth/login').send({ username: 'admin', password: 'BrandNew123' }).expect(200)
  })
})

describe('session revocation', () => {
  it('changing the password logs out other sessions but keeps the current one', async () => {
    const first = await setupAdmin()
    const second = request.agent(app)
    await second.post('/api/auth/login').send({ username: 'admin', password: 'Sup3rSecret!' }).expect(200)

    await first
      .post('/api/auth/change-password')
      .send({ currentPassword: 'Sup3rSecret!', newPassword: 'Another123' })
      .expect(200)

    expect((await first.get('/api/auth/me')).status).toBe(200)
    expect((await second.get('/api/auth/me')).status).toBe(401)
  })

  it('a deleted user can no longer use their token', async () => {
    const admin = await setupAdmin()
    const created = await admin.post('/api/admin/users').send({ name: 'Bob', username: 'bob', password: 'BobPass123' })
    expect(created.status).toBe(201)
    const bob = request.agent(app)
    await bob.post('/api/auth/login').send({ username: 'bob', password: 'BobPass123' }).expect(200)
    expect((await bob.get('/api/auth/me')).status).toBe(200)

    await admin.delete(`/api/admin/users/${created.body.id}`).expect(200)
    expect((await bob.get('/api/auth/me')).status).toBe(401)
  })
})

describe('login rate limit', () => {
  it('limits guesses per account even when X-Forwarded-For is forged', async () => {
    await setupAdmin()
    const statuses: number[] = []
    for (let i = 0; i < 12; i++) {
      const res = await api()
        .post('/api/auth/login')
        .set('X-Forwarded-For', `203.0.113.${i}`)
        .send({ username: 'admin', password: 'wrong' })
      statuses.push(res.status)
    }
    expect(statuses).toContain(429)
  })
})
