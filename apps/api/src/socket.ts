import { WebSocketServer, WebSocket } from 'ws'
import type { Server } from 'node:http'
import { sql } from '@krikbuzz/database'
import { connect } from '@krikbuzz/redis'
export function attach(server: Server, origin: string) {
  const hub = new WebSocketServer({ noServer: true, maxPayload: 1024 }),
    sub = connect()
  type Peer = {
    ws: WebSocket
    id: string
    cursor: number
    busy: boolean
    dirty: boolean
    alive: boolean
    notifyReady: boolean
  }
  const peers = new Set<Peer>()
  function send(p: Peer, obj: unknown) {
    if (p.ws.readyState !== WebSocket.OPEN) return false
    if (p.ws.bufferedAmount > 512000) {
      p.ws.close(1013, 'Reconnect for replay')
      return false
    }
    p.ws.send(JSON.stringify(obj))
    return true
  }
  async function sync(p: Peer) {
    p.dirty = true
    if (p.busy) return
    p.busy = true
    try {
      while (p.dirty && p.ws.readyState === WebSocket.OPEN) {
        p.dirty = false
        const rows =
          await sql`select seq,event from deliveries where match_id=${p.id} and seq>${p.cursor} order by seq limit 128`
        for (const row of rows) {
          if (row.seq !== p.cursor + 1 || !send(p, row.event)) {
            p.ws.close(1013)
            return
          }
          p.cursor = row.seq
        }
        if (rows.length === 128) p.dirty = true
      }
      if (p.notifyReady) {
        p.notifyReady = false
        send(p, { type: 'caught_up', seq: p.cursor })
      }
    } catch {
      p.ws.close(1013)
    } finally {
      p.busy = false
    }
  }
  sub.on('ready', () => {
    void sub.psubscribe('krikbuzz:match:*').catch(() => {})
    for (const p of peers) void sync(p)
  })
  sub.on('pmessage', (_, channel, raw) => {
    let e
    try {
      e = JSON.parse(raw)
    } catch {
      return
    }
    for (const p of peers)
      if (channel === 'krikbuzz:match:' + p.id) {
        if (e.type !== 'ball') {
          send(p, e)
          continue
        }
        if (!p.busy && p.cursor + 1 === e.seq && send(p, e)) p.cursor = e.seq
        else if (e.seq > p.cursor) void sync(p)
      }
  })
  server.on('upgrade', async (req, socket, head) => {
    try {
      const url = new URL(req.url ?? '', 'http://localhost'),
        id = url.searchParams.get('matchId'),
        from = url.searchParams.get('since') ?? '0'
      if (
        url.pathname !== '/ws' ||
        !id ||
        !/^\d+$/.test(from) ||
        (req.headers.origin && req.headers.origin !== origin)
      )
        return socket.destroy()
      const [m] = await sql`select seq from matches where id=${id}`
      if (!m || Number(from) > m.seq) return socket.destroy()
      hub.handleUpgrade(req, socket, head, (ws) => {
        const p = {
          ws,
          id,
          cursor: Number(from),
          busy: false,
          dirty: false,
          alive: true,
          notifyReady: url.searchParams.get('notifyReady') === '1',
        }
        peers.add(p)
        ws.on('close', () => peers.delete(p))
        ws.on('error', () => ws.terminate())
        ws.on('pong', () => {
          p.alive = true
        })
        ws.on('message', () => ws.close(1008))
        void sync(p)
      })
    } catch {
      socket.destroy()
    }
  })
  const heartbeat = setInterval(() => {
    for (const p of peers) {
      if (!p.alive) p.ws.terminate()
      else {
        p.alive = false
        p.ws.ping()
        void sync(p)
      }
    }
  }, 15000)
  return () => {
    clearInterval(heartbeat)
    sub.disconnect()
    for (const p of peers) p.ws.terminate()
    hub.close()
  }
}
