import { drizzle } from 'drizzle-orm/postgres-js'
import { pgTable, uuid, text, integer } from 'drizzle-orm/pg-core'
import postgres from 'postgres'
import { postgresConfig } from '@krikbuzz/env'
export const users = pgTable('users', {
  id: uuid().primaryKey().defaultRandom(),
  normalizedEmail: text('normalized_email').notNull().unique(),
  name: text().notNull(),
  authVersion: integer('auth_version').notNull().default(0),
  passwordHash: text('password_hash'),
  googleSub: text('google_sub').unique(),
  role: text().notNull().default('fan'),
})
// Drizzle configures its own driver's JSON codecs. Keep the SQL transaction pool independent.
export const ormClient = postgres({
  ...postgresConfig(),
  connect_timeout: 5,
  idle_timeout: 20,
  max: 2,
})
export const orm = drizzle(ormClient)
