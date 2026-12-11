import { execSync } from 'child_process'
import fs from 'fs'
import type { TestProject } from 'vitest/node'

export default function setup(project: TestProject) {
  const url = project.config.env.DATABASE_URL as string
  execSync('npx prisma migrate deploy', {
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'ignore',
  })
  return () => {
    const file = url.replace(/^file:/, '')
    for (const suffix of ['', '-journal', '-wal', '-shm']) fs.rmSync(file + suffix, { force: true })
  }
}
