import crypto from 'crypto'
import bcrypt from 'bcryptjs'
import { prisma } from '../lib/prisma'
import { signToken } from '../lib/jwt'

// Constant-time string comparison to avoid leaking the reset code via timing.
function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

export async function login(username: string, password: string) {
  const user = await prisma.user.findUnique({ where: { username } })
  if (!user) throw { status: 401, message: 'Invalid credentials' }

  const valid = await bcrypt.compare(password, user.passwordHash)
  if (!valid) throw { status: 401, message: 'Invalid credentials' }

  const token = signToken({ id: user.id, role: 'ADMIN', ver: user.tokenVersion })
  return { token, user: { id: user.id, name: user.name, username: user.username, role: 'ADMIN' } }
}

export async function getMe(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, username: true, role: true, createdAt: true },
  })
  if (!user) throw { status: 404, message: 'User not found' }
  return user
}

export async function changePassword(userId: string, currentPassword: string, newPassword: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } })
  if (!user) throw { status: 404, message: 'User not found' }

  const valid = await bcrypt.compare(currentPassword, user.passwordHash)
  if (!valid) throw { status: 400, message: 'Current password is incorrect' }

  if (newPassword.length < 6) throw { status: 400, message: 'Password must be at least 6 characters' }

  const passwordHash = await bcrypt.hash(newPassword, 10)
  // Bumping tokenVersion logs out every other session; the caller gets a fresh token.
  const updated = await prisma.user.update({
    where: { id: userId },
    data: { passwordHash, tokenVersion: { increment: 1 } },
  })
  return { token: signToken({ id: updated.id, role: 'ADMIN', ver: updated.tokenVersion }) }
}

// The reset code is NEVER returned to the caller: anyone could request it for
// any username. It is written to the server log instead, which only the
// operator can read (e.g. `docker compose logs backend`). Another admin can
// also reset the password from Settings → Users.
export async function forgotPassword(username: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { username } })
  // Same response whether or not the user exists (no username enumeration).
  if (!user) return

  // Generate a guaranteed 6-char alphanumeric code
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  const resetCode = Array.from({ length: 6 }, () => chars[crypto.randomInt(chars.length)]).join('')
  const resetCodeExpiry = new Date(Date.now() + 15 * 60 * 1000) // 15 minutes

  await prisma.user.update({
    where: { id: user.id },
    data: { resetCode, resetCodeExpiry },
  })

  console.log(
    `[password-reset] Reset code for user "${user.username}": ${resetCode} (valid until ${resetCodeExpiry.toISOString()})`
  )
}

export async function resetPassword(username: string, code: string, newPassword: string) {
  const user = await prisma.user.findUnique({ where: { username } })
  // Same error for missing code and wrong code — avoids leaking whether a reset was requested
  if (!user || !user.resetCode || !user.resetCodeExpiry || !safeEqual(user.resetCode, code.toUpperCase())) {
    throw { status: 400, message: 'Invalid or expired reset code' }
  }

  if (new Date() > user.resetCodeExpiry) {
    throw { status: 400, message: 'Reset code has expired. Request a new one.' }
  }

  if (newPassword.length < 6) throw { status: 400, message: 'Password must be at least 6 characters' }

  const passwordHash = await bcrypt.hash(newPassword, 10)
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash, resetCode: null, resetCodeExpiry: null, tokenVersion: { increment: 1 } },
  })
}
