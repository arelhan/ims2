import fs from 'fs'
import os from 'os'
import path from 'path'
import crypto from 'crypto'
import { PrismaClient } from '@prisma/client'
import { prisma } from '../lib/prisma'

// Resolve DB path relative to the prisma schema directory (backend/prisma/)
// DATABASE_URL "file:./dev.db" → backend/prisma/dev.db
const DB_PATH = (function () {
  const url = process.env.DATABASE_URL || 'file:./dev.db'
  const filePath = url.replace(/^file:/, '').split('?')[0]
  if (path.isAbsolute(filePath)) return filePath
  // __dirname = backend/src/services → ../../prisma = backend/prisma
  const schemaDir = path.join(__dirname, '..', '..', 'prisma')
  return path.resolve(schemaDir, filePath)
})()

const MAX_PRE_RESTORE_BACKUPS = 5
const REQUIRED_TABLES = ['User', 'Device', 'Category', 'Personnel', 'Assignment', '_prisma_migrations']

function tempFile(prefix: string): string {
  return path.join(os.tmpdir(), `${prefix}-${crypto.randomBytes(8).toString('hex')}.db`)
}

// Consistent snapshot of the live database. VACUUM INTO is safe while the
// app keeps running and includes anything still sitting in a WAL file,
// unlike copying the .db file byte for byte.
export async function downloadBackup(): Promise<Buffer> {
  const tmp = tempFile('ims-backup')
  try {
    await prisma.$executeRawUnsafe(`VACUUM INTO '${tmp.replace(/'/g, "''")}'`)
    return fs.readFileSync(tmp)
  } catch (err) {
    console.error('[backup] snapshot failed', err)
    throw { status: 500, message: 'Backup is temporarily unavailable' }
  } finally {
    fs.rmSync(tmp, { force: true })
  }
}

// Keep only the most recent N pre-restore snapshots to avoid unbounded growth.
function pruneOldPreRestoreBackups() {
  const dir = path.dirname(DB_PATH)
  const base = path.basename(DB_PATH).replace(/\.db$/, '')
  const prefix = `${base}-pre-restore-`
  try {
    const snapshots = fs
      .readdirSync(dir)
      .filter(f => f.startsWith(prefix) && f.endsWith('.db'))
      .map(f => ({ f, t: fs.statSync(path.join(dir, f)).mtimeMs }))
      .sort((a, b) => b.t - a.t)

    for (const stale of snapshots.slice(MAX_PRE_RESTORE_BACKUPS)) {
      try { fs.unlinkSync(path.join(dir, stale.f)) } catch { /* best effort */ }
    }
  } catch { /* directory unreadable — skip pruning */ }
}

async function appliedMigrations(client: PrismaClient): Promise<string[]> {
  const rows = await client.$queryRawUnsafe<{ migration_name: string }[]>(
    'SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name'
  )
  return rows.map(r => r.migration_name)
}

// Opens the uploaded file as a database and checks that it is an IMS
// database with exactly the same migrations as the running app. A backup
// from an older or newer version would otherwise break every query.
async function assertCompatible(file: string): Promise<void> {
  const candidate = new PrismaClient({ datasources: { db: { url: `file:${file}` } } })
  try {
    const tables = (
      await candidate.$queryRawUnsafe<{ name: string }[]>("SELECT name FROM sqlite_master WHERE type = 'table'")
    ).map(t => t.name)
    const missing = REQUIRED_TABLES.filter(t => !tables.includes(t))
    if (missing.length > 0) {
      throw { status: 400, message: 'This file is not an IMS backup.' }
    }

    const [theirs, ours] = await Promise.all([appliedMigrations(candidate), appliedMigrations(prisma)])
    if (theirs.join('|') !== ours.join('|')) {
      throw {
        status: 400,
        message: 'This backup was made with a different version of the app and cannot be restored here.',
      }
    }
  } catch (err: any) {
    if (err?.status) throw err
    throw { status: 400, message: 'The backup file is damaged or not a valid database.' }
  } finally {
    await candidate.$disconnect()
  }
}

export async function restoreBackup(fileBuffer: Buffer): Promise<void> {
  // SQLite files start with the 16-byte header string "SQLite format 3\0".
  const magic = fileBuffer.subarray(0, 15).toString('ascii')
  if (magic !== 'SQLite format 3') {
    throw { status: 400, message: 'Invalid backup file. Please upload a .db file exported from this app.' }
  }

  const upload = tempFile('ims-restore')
  fs.writeFileSync(upload, fileBuffer)
  try {
    await assertCompatible(upload)

    // Snapshot the current DB before overwriting so a bad restore is recoverable.
    if (fs.existsSync(DB_PATH)) {
      const safePath = DB_PATH.replace(/\.db$/, `-pre-restore-${Date.now()}.db`)
      await prisma.$executeRawUnsafe(`VACUUM INTO '${safePath.replace(/'/g, "''")}'`)
    }

    // Close the app's connection before swapping the file underneath it, and
    // drop stale journal files that belong to the old database.
    await prisma.$disconnect()
    fs.copyFileSync(upload, DB_PATH)
    for (const suffix of ['-wal', '-shm', '-journal']) {
      fs.rmSync(DB_PATH + suffix, { force: true })
    }
  } finally {
    fs.rmSync(upload, { force: true })
    // Prisma reconnects lazily on the next query.
    await prisma.$connect().catch(() => {})
  }
  pruneOldPreRestoreBackups()
}
