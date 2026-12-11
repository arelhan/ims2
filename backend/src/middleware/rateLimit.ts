import { Request, Response, NextFunction } from 'express'

// Lightweight in-memory rate limiter (no external dependency).
// Suitable for a single-process LAN deployment. For multi-instance
// deployments, swap the backing store for Redis.

interface Bucket {
  count: number
  resetAt: number
}

interface RateLimitOptions {
  windowMs: number
  max: number
  message?: string
  // When true, successful (2xx/3xx) responses do not count toward the limit.
  skipSuccessful?: boolean
  // Builds the bucket key. Defaults to the client IP.
  key?: (req: Request) => string
}

function clientKey(req: Request): string {
  // Use req.ip only. It honours the app's 'trust proxy' setting, so it takes
  // the address added by our own proxy (the Next.js front-end) and ignores
  // whatever a client writes into X-Forwarded-For itself. Reading the header
  // directly would let anyone pick a fresh key per request and skip the limit.
  return req.ip || req.socket.remoteAddress || 'unknown'
}

export function rateLimit(options: RateLimitOptions) {
  const { windowMs, max, message = 'Too many requests, please try again later.', skipSuccessful = false, key: keyFn = clientKey } = options
  const store = new Map<string, Bucket>()

  // Periodically evict expired buckets so the map does not grow unbounded.
  const sweep = setInterval(() => {
    const now = Date.now()
    for (const [key, bucket] of store) {
      if (bucket.resetAt <= now) store.delete(key)
    }
  }, windowMs)
  // Do not keep the event loop alive just for the sweeper.
  if (typeof sweep.unref === 'function') sweep.unref()

  return function rateLimitMiddleware(req: Request, res: Response, next: NextFunction) {
    const key = keyFn(req)
    const now = Date.now()
    let bucket = store.get(key)

    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs }
      store.set(key, bucket)
    }

    if (bucket.count >= max) {
      const retryAfter = Math.ceil((bucket.resetAt - now) / 1000)
      res.setHeader('Retry-After', String(retryAfter))
      return res.status(429).json({ error: message })
    }

    if (skipSuccessful) {
      // Only count the request if it failed (used for login/reset to avoid
      // locking out legitimate users while still throttling guessing).
      res.on('finish', () => {
        if (res.statusCode >= 400) bucket!.count += 1
      })
    } else {
      bucket.count += 1
    }

    next()
  }
}

// Strict limiter for authentication-sensitive endpoints (login, password reset).
// Keyed by the target username, not the IP: behind the Next.js proxy every
// request arrives from the same container, and the proxy passes on a client's
// X-Forwarded-For header unchanged, so an IP key is either shared by everyone
// or forgeable. A username key caps guesses per account however they arrive.
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  skipSuccessful: true,
  message: 'Too many attempts. Please wait a few minutes and try again.',
  key: req => {
    const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : ''
    return `user:${username}`
  },
})

// General API limiter to blunt scraping / abuse. Deliberately generous because
// front-ends proxy many browser requests through a single host (shared bucket).
export const apiLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 600,
})
