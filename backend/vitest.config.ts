import { defineConfig } from 'vitest/config'
import path from 'path'
import os from 'os'

// Every test run gets its own throwaway SQLite database.
const dbFile = path.join(os.tmpdir(), `ims-test-${process.pid}-${Date.now()}.db`)

export default defineConfig({
  test: {
    globalSetup: './test/global-setup.ts',
    // One shared database: run files one after another.
    fileParallelism: false,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: `file:${dbFile}`,
      JWT_SECRET: 'test-secret-that-is-long-enough-1234567890',
      // supertest connects over loopback; trust nothing so forged headers are ignored.
      TRUST_PROXY: 'false',
      PUBLIC_APP_URL: 'http://localhost:3002',
    },
  },
})
