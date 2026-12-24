import { sql } from './index'
import { startInnings } from '@krikbuzz/engine'
try {
  await sql.begin(async (tx) => {
    const ids = []
    for (const team of ['Coastal XI', 'Hill XI']) {
      const [row] =
        await tx`insert into teams(name) values(${team}) on conflict(name) do update set name=excluded.name returning id`
      ids.push(row!.id)
      for (let i = 0; i < 11; i++)
        await tx`insert into players values(${row!.id},${i},${team + ' Player ' + (i + 1)}) on conflict do nothing`
    }
    await tx`insert into matches(id,home,away,state) values('demo',${ids[0]},${ids[1]},${tx.json(startInnings())}) on conflict do nothing`
  })
} finally {
  await sql.end()
}
