import { copyFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { PrismaClient } from '@prisma/client'

// Serverless (Vercel): SQLite must live on the writable /tmp — seed it
// from the bundled db file once per cold start
if (process.env.VERCEL && process.env.DATABASE_URL?.startsWith('file:/tmp/')) {
  try {
    const dest = process.env.DATABASE_URL.replace(/^file:/, '')
    if (!existsSync(dest)) {
      const src = join(process.cwd(), 'db', 'custom.db')
      copyFileSync(src, dest)
    }
  } catch {
    /* fall through — Prisma will surface the error */
  }
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: ['warn', 'error'],
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db
