import { Request, Response, NextFunction } from 'express'
import { verifyTokenUtil } from '../lib/jwt'
import { prisma } from '../lib/prisma'

export interface AuthRequest extends Request {
  user?: { id: string; role: 'ADMIN' }
}

export async function verifyToken(req: AuthRequest, res: Response, next: NextFunction) {
  const token = req.cookies?.token || req.headers.authorization?.split(' ')[1]
  if (!token) return res.status(401).json({ error: 'Unauthorized' })

  let payload
  try {
    payload = verifyTokenUtil(token)
  } catch {
    return res.status(401).json({ error: 'Invalid token' })
  }

  try {
    // Reject tokens of deleted users and tokens issued before the last
    // password change (tokenVersion is bumped on every password change).
    const user = await prisma.user.findUnique({
      where: { id: payload.id },
      select: { id: true, tokenVersion: true },
    })
    if (!user || user.tokenVersion !== payload.ver) {
      return res.status(401).json({ error: 'Session expired, please log in again' })
    }
    req.user = { id: user.id, role: 'ADMIN' }
    next()
  } catch (err) {
    next(err)
  }
}
