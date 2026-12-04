import '../src/lib/env'
import { PrismaClient } from '@prisma/client'

const p = new PrismaClient()
const r = await p.trackingPing.deleteMany({ where: { eventId: { startsWith: 'curl-' } } })
console.log('deleted test pings:', r.count)
await p.$disconnect()
