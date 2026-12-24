import { sql } from './index'
const ddl = await Bun.file(new URL('./schema.sql', import.meta.url)).text()
try {
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(881233)`
    await tx`create table if not exists migrations(version integer primary key)`
    if (!(await tx`select version from migrations where version=1`).length) {
      await tx.unsafe(ddl)
      await tx`insert into migrations values(1)`
    }
    if (!(await tx`select version from migrations where version=2`).length) {
      await tx.unsafe(
        await Bun.file(new URL('./innings.sql', import.meta.url)).text(),
      )
      await tx`insert into migrations values(2)`
    }
    if (!(await tx`select version from migrations where version=3`).length) {
      await tx.unsafe(
        await Bun.file(new URL('./auth.sql', import.meta.url)).text(),
      )
      await tx`insert into migrations values(3)`
    }
    if (!(await tx`select version from migrations where version=4`).length) {
      await tx.unsafe(
        await Bun.file(new URL('./ai_jobs.sql', import.meta.url)).text(),
      )
      await tx`insert into migrations values(4)`
    }
    if (!(await tx`select version from migrations where version=5`).length) {
      await tx.unsafe(
        await Bun.file(new URL('./identity_push.sql', import.meta.url)).text(),
      )
      await tx`insert into migrations values(5)`
    }
    if (!(await tx`select version from migrations where version=6`).length) {
      await tx.unsafe(
        await Bun.file(
          new URL('./account_version.sql', import.meta.url),
        ).text(),
      )
      await tx`insert into migrations values(6)`
    }
    if (!(await tx`select version from migrations where version=7`).length) {
      await tx.unsafe(
        await Bun.file(new URL('./deferred_jobs.sql', import.meta.url)).text(),
      )
      await tx`insert into migrations values(7)`
    }
    if (!(await tx`select version from migrations where version=8`).length) {
      await tx.unsafe(
        await Bun.file(
          new URL('./boundary_counts.sql', import.meta.url),
        ).text(),
      )
      await tx`insert into migrations values(8)`
    }
  })
} finally {
  await sql.end()
}
