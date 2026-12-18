import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'context-diary-smoke-'))
process.env.CONTEXT_KEEPER_DIR = tmp
const port = 61998
const base = 'http://127.0.0.1:' + port
fs.writeFileSync(path.join(tmp, 'config.json'), JSON.stringify({
  enabled: false, times: ['12:00'], port, styleMode: 'mechanical', thresholdEnabled: false, thresholdRatio: 0.8,
}, null, 2))

const registered = []
const ctx = {
  agents: { list: () => [], get: () => undefined },
  get: (name) => name === 'tools' ? { register: (t) => registered.push(t) } : undefined,
  effect: () => {},
  on: () => {},
}
const mod = await import(new URL('../lib/index.js', import.meta.url).href + '?t=' + Date.now())
mod.apply(ctx, {})
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const results = []
const check = (name, ok, extra) => {
  results.push({ name, ok: !!ok })
  if (!ok) console.log('FAIL', name, extra === undefined ? '' : extra)
}
let hs = null
for (let i = 0; i < 40; i += 1) {
  try {
    const r = await fetch(base + '/api/handshake', { headers: { origin: 'http://127.0.0.1:3080' } })
    if (r.status === 200) { hs = r; break }
  } catch {}
  await sleep(100)
}
check('server and handshake', hs && hs.status === 200)
const hsData = hs ? await hs.json() : null
check('per-run token issued', hsData && typeof hsData.token === 'string' && hsData.token.length >= 32)
check('allowed origin gets CORS', hs && hs.headers.get('access-control-allow-origin') === 'http://127.0.0.1:3080')
const token = hsData ? hsData.token : ''
const noToken = await fetch(base + '/api/state')
check('state requires token', noToken.status === 403)
const evil = await fetch(base + '/api/state', { headers: { origin: 'https://evil.example', 'x-keeper-token': token } })
check('remote origin blocked', evil.status === 403)
const stateRes = await fetch(base + '/api/state', { headers: { 'x-keeper-token': token } })
const state = await stateRes.json()
check('state loads', stateRes.status === 200 && state.ok === true && state.enabled === false)
check('tool registered', registered[0] && registered[0].name === 'context_keeper')
const badConfig = await fetch(base + '/api/config', { method: 'POST', headers: { 'content-type': 'application/json', 'x-keeper-token': token }, body: JSON.stringify({ thresholdRatio: 0.95 }) })
check('bad threshold rejected', badConfig.status === 400)
const goodConfig = await fetch(base + '/api/config', { method: 'POST', headers: { 'content-type': 'application/json', 'x-keeper-token': token }, body: JSON.stringify({ times: ['09:30', '21:00'], assistantName: '小助手', userName: '主人' }) })
const saved = await goodConfig.json()
check('config saves times and names', goodConfig.status === 200 && saved.ok === true && saved.times.join(',') === '09:30,21:00' && saved.assistantName === '小助手' && saved.userName === '主人')
const failed = results.filter((r) => !r.ok)
console.log(JSON.stringify({ total: results.length, failed: failed.length, failures: failed }, null, 2))
fs.rmSync(tmp, { recursive: true, force: true })
process.exit(failed.length ? 1 : 0)
