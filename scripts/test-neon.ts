import '../src/lib/env'
import { PrismaClient } from '@prisma/client'

const p = new PrismaClient()
try {
  const r = await p.$queryRaw`select 1 as ok`
  console.log('NEON OK', JSON.stringify(r))
} catch (e) {
  console.error('NEON FAIL', (e as Error).message.slice(0, 400))
} finally {
  await p.$disconnect()
}
