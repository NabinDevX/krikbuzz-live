import { postgresConfig } from './packages/env/src/stores'
import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  dialect: 'postgresql',
  schema: './packages/database/migrations/schema.ts',
  out: './packages/database/migrations',
  dbCredentials: postgresConfig(),
})
