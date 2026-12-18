import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'keeper-test-'))
process.env.CONTEXT_KEEPER_DIR = tmp
const port = 61999
let TOKEN = ''
const base = 'http://127.0.0.1:' + port
const now = Date.now()
const isoAgo = (h) => new Date(now - h * 3600 * 1000).toISOString()
const long = (tag) => ('[' + tag + '] ') + ('这是测试用的压缩记忆内容，用来检查重压、改文和查看段落的逻辑是否正常。'.repeat(12)) + ' 结束' + tag + '。'
const rec = (id, contentH, atH, digest) => ({
  id, at: isoAgo(atH), createdAt: isoAgo(atH), kind: 'compression', level: 0, children: [],
  sessionId: 'sess-test', sessionTitle: '测试会话', trigger: 'manual',
  contentFrom: isoAgo(contentH), contentTo: isoAgo(contentH), contentTimeEstimated: false,
  provider: 'p', model: 'm', digest, originalDigest: digest, edited: false, editCount: 0,
  editedAt: null, feedback: '', llmUsed: false, llmError: null, pendingEdit: false,
})
const seed = {
  version: 2,
  records: [
    rec('s1', 100, 100, long('段一')),
    rec('s4', 10, 0.1, long('段四')),
    rec('s2', 2, 2, long('段二')),
    rec('s3', 1, 1, long('段三')),
    rec('s5', 0.9, 0.9, long('段五')),
    rec('s6', 0.8, 0.8, long('段六')),
  ],
}
fs.mkdirSync(tmp, { recursive: true })
fs.writeFileSync(path.join(tmp, 'config.json'), JSON.stringify({ enabled: false, times: ['12:00'], port, styleMode: 'mechanical', thresholdEnabled: false, thresholdRatio: 0.8 }, null, 2))
fs.writeFileSync(path.join(tmp, 'history.json'), JSON.stringify(seed, null, 2))

const registered = []
const handlers = {}
const ctx = {
  agents: { list: () => [], get: () => undefined },
  get: (name) => name === 'tools' ? { register: (t) => registered.push(t) } : undefined,
  effect: () => {},
  on: (name, fn) => { handlers[name] = fn; return () => {} },
}
const mod = await import(new URL('../lib/index.js', import.meta.url).href + '?t=' + Date.now())
mod.apply(ctx, {})
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function call(method, p, body) {
  if (!TOKEN) {
    const hs = await fetch(base + '/api/handshake')
    const hd = await hs.json()
    if (!hd || !hd.token) throw new Error('handshake failed: HTTP ' + hs.status)
    TOKEN = hd.token
  }
  const res = await fetch(base + p, {
    method,
    headers: { 'x-keeper-token': TOKEN, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  let data = null; try { data = await res.json() } catch {}
  return { status: res.status, data }
}
let last = null
for (let i = 0; i < 40; i += 1) {
  try { last = await call('GET', '/api/state?sessionId=sess-test'); if (last.status === 200) break } catch {}
  await sleep(100)
}
if (!last || last.status !== 200) throw new Error('server did not start: ' + JSON.stringify(last))
const results = []
const check = (name, ok, extra) => { results.push({ name, ok: !!ok, extra: extra === undefined ? '' : String(extra) }); if (!ok) console.log('FAIL', name, extra === undefined ? '' : extra) }
const getRec = async (id) => (await call('GET', '/api/record?id=' + id)).data
check('state has new fields', last.data.recompressLimit === 21684 && last.data.notesLimit === 96 && last.data.editWindows && last.data.editWindows.normalAiHours === 6 && last.data.editWindows.normalUserHours === 96 && last.data.editWindows.recompressHours === 5 && last.data.thresholdEnabled === false)
const s4State = last.data.records.find((r) => r.id === 's4')
check('normal record exposes AI/user locks', s4State && s4State.aiEditLocked === true && s4State.userEditLocked === false, JSON.stringify(s4State && { ai: s4State.aiEditLocked, user: s4State.userEditLocked }))
check('tool registered', registered[0] && registered[0].name === 'context_keeper')
check('llm/stream handler installed', typeof handlers['llm/stream'] === 'function')
check('pre-step handler installed', typeof handlers['agent/pre-step'] === 'function')

// API curve hook
if (handlers['llm/stream']) {
  const r = handlers['llm/stream']({}, () => (async function* () {})())
  try { for await (const _ of r) {} } catch {}
}
const stWithApi = await call('GET', '/api/state?sessionId=sess-test')
check('api usage counted', stWithApi.data.apiUsage && stWithApi.data.apiUsage.total24h >= 1, JSON.stringify(stWithApi.data.apiUsage && { t: stWithApi.data.apiUsage.total24h, life: stWithApi.data.apiUsage.lifetime }))

// config threshold
const cBad = await call('POST', '/api/config', { thresholdRatio: 0.95 })
check('reject bad threshold', cBad.status === 400, cBad.data && cBad.data.error)
const cGood = await call('POST', '/api/config', { thresholdEnabled: true, thresholdRatio: 0.77 })
check('save threshold', cGood.status === 200 && cGood.data.thresholdEnabled === true && cGood.data.thresholdRatio === 0.77)
await call('POST', '/api/config', { thresholdEnabled: false })

// edit lock by content time and actor: normal compression = AI 6h / user 96h
const eOld = await call('POST', '/api/record', { id: 's1', digest: '改变的旧内容，应该被拒绝。' })
check('100h old normal edit locked for user', eOld.status === 400 && /可修改时间/.test(eOld.data.error || '') && /96 小时/.test(eOld.data.error || ''), eOld.data && eOld.data.error)
const aiLocked = await registered[0].execute({ action: 'edit', id: 's4', digest: long('AI改段四') }, {})
check('AI 6h window blocks 10h old content', aiLocked && aiLocked.ok === false && /可修改时间/.test(aiLocked.error || '') && /6 小时/.test(aiLocked.error || ''), aiLocked && aiLocked.error)
const eUserOk = await call('POST', '/api/record', { id: 's4', digest: long('用户改段四') })
check('user 96h window allows 10h old content', eUserOk.status === 200, eUserOk.data && eUserOk.data.error)
const aiOk = await registered[0].execute({ action: 'edit', id: 's2', digest: long('AI改段二') }, {})
check('AI 6h window allows recent content', aiOk && aiOk.ok === true, aiOk && aiOk.error)
const eOk = await call('POST', '/api/record', { id: 's3', digest: long('段三改') })
check('recent normal edit allowed', eOk.status === 200 && eOk.data.record.edited === true, eOk.data && eOk.data.error)

// recompression hierarchy
const postR = async (ids) => { const r = await call('POST', '/api/recompress', { ids }); return r }
const badNonContig = await postR(['s1', 's2'])
check('reject non-contiguous range', badNonContig.status === 400 && /连续/.test(badNonContig.data.error || ''), badNonContig.data && badNonContig.data.error)
const rA = await postR(['s2', 's3'])
check('recompress A s2+s3', rA.status === 200 && rA.data.record.level === 1 && rA.data.record.leafCount === 2, rA.data && rA.data.error)
const A = rA.data && rA.data.record && rA.data.record.id
const badReuse = await postR(['s2'])
check('reject already contained segment', badReuse.status === 400 && /已经被收进/.test(badReuse.data.error || ''), badReuse.data && badReuse.data.error)
const badMix = await postR(['s1', A])
check('reject mixed level', badMix.status === 400 && /混合/.test(badMix.data.error || ''), badMix.data && badMix.data.error)
const badDup = await postR(['s1', 's1'])
check('reject duplicate child', badDup.status === 400 && /重复/.test(badDup.data.error || ''), badDup.data && badDup.data.error)
const rB = await postR(['s1'])
check('recompress B s1', rB.status === 200 && rB.data.record.level === 1, rB.data && rB.data.error)
const B = rB.data && rB.data.record && rB.data.record.id
const rC = await postR(['s4'])
check('recompress C s4', rC.status === 200 && rC.data.record.level === 1, rC.data && rC.data.error)
const C = rC.data && rC.data.record && rC.data.record.id
const rD = await postR(['s5', 's6'])
check('recompress D s5+s6', rD.status === 200 && rD.data.record.level === 1 && rD.data.record.leafCount === 2, rD.data && rD.data.error)
const D = rD.data && rD.data.record && rD.data.record.id

const beforeQuota = (await call('GET', '/api/state')).data.recompressUsed
const badSquare4 = await postR([A, B, C, D])
check('reject 4 children square', badSquare4.status === 400 && /2–3/.test(badSquare4.data.error || ''), badSquare4.data && badSquare4.data.error)
const rS1 = await postR([A, B])
check('square S1 from 2 recompressions', rS1.status === 200 && rS1.data.record.level === 2 && rS1.data.record.leafCount === 3, rS1.data && rS1.data.error)
const S1 = rS1.data && rS1.data.record && rS1.data.record.id
const badCubeMix = await postR([S1, C])
check('reject cube mix of square+recompress', badCubeMix.status === 400 && /混合|层级/.test(badCubeMix.data.error || ''), badCubeMix.data && badCubeMix.data.error)
const rS2 = await postR([C, D])
check('square S2', rS2.status === 200 && rS2.data.record.level === 2, rS2.data && rS2.data.error)
const S2 = rS2.data && rS2.data.record && rS2.data.record.id
const badCubeOne = await postR([S1])
check('reject one square cube', badCubeOne.status === 400, badCubeOne.data && badCubeOne.data.error)
const rCube = await postR([S1, S2])
check('cube from exactly 2 squares', rCube.status === 200 && rCube.data.record.level === 3 && rCube.data.record.leafCount === 6, rCube.data && rCube.data.error)
const cube = rCube.data && rCube.data.record && rCube.data.record.id
const afterQuota = (await call('GET', '/api/state')).data.recompressUsed
check('quota counts operations only', beforeQuota === 4 && afterQuota === 7, beforeQuota + '->' + afterQuota)
const cubeDetail = await call('GET', '/api/record?id=' + cube)
const leafIds = (cubeDetail.data && cubeDetail.data.leaves || []).map((r) => r.id).sort()
check('cube flattens to unique leaves', JSON.stringify(leafIds) === JSON.stringify(['s1', 's2', 's3', 's4', 's5', 's6']), JSON.stringify(leafIds))
const badTop = await postR([cube])
check('cube is top and cannot recompress', badTop.status === 400, badTop.data && badTop.data.error)

// recompression edit window is from recompression moment, not old content
const eCube = await call('POST', '/api/record', { id: cube, digest: '立方体改一下。' })
check('new recompression editable', eCube.status === 200, eCube.data && eCube.data.error)
const hNow = JSON.parse(fs.readFileSync(path.join(tmp, 'history.json'), 'utf8'))
const cubeStored = hNow.records.find((r) => r.id === cube)
cubeStored.at = isoAgo(6)
cubeStored.createdAt = isoAgo(6)
fs.writeFileSync(path.join(tmp, 'history.json'), JSON.stringify(hNow, null, 2))
const eCubeOld = await call('POST', '/api/record', { id: cube, digest: '改成超过时限的内容。' })
check('old recompression edit locked', eCubeOld.status === 400 && /可修改时间/.test(eCubeOld.data.error || '') && /重压只能改 5 小时/.test(eCubeOld.data.error || ''), eCubeOld.data && eCubeOld.data.error)

// notes
const nBad = await call('POST', '/api/note', { sessionId: 'sess-test', time: new Date(Date.now() + 3600 * 1000).toISOString(), digest: '未来的补记' })
check('reject future note', nBad.status === 400, nBad.data && nBad.data.error)
const n1 = await call('POST', '/api/note', { sessionId: 'sess-test', time: isoAgo(3), digest: '补记内容：这里是缺失的一段上下文。' })
check('add note', n1.status === 200 && n1.data.record.kind === 'note' && n1.data.notesUsed === 1, n1.data && n1.data.error)
const noteId = n1.data && n1.data.record && n1.data.record.id
const nEdit = await call('POST', '/api/record', { id: noteId, digest: '补记内容：改一下。' })
check('edit new note allowed', nEdit.status === 200, nEdit.data && nEdit.data.error)
const stateNow = JSON.parse(fs.readFileSync(path.join(tmp, 'state.json'), 'utf8'))
stateNow.notesUsed = 95
fs.writeFileSync(path.join(tmp, 'state.json'), JSON.stringify(stateNow, null, 2))
const n96 = await call('POST', '/api/note', { sessionId: 'sess-test', time: isoAgo(4), digest: '第 96 次补记。' })
check('96th note allowed', n96.status === 200 && n96.data.notesRemaining === 0, n96.data && n96.data.error)
const n97 = await call('POST', '/api/note', { sessionId: 'sess-test', time: isoAgo(5), digest: '第 97 次补记。' })
check('97th note rejected', n97.status === 400 && /用完/.test(n97.data.error || ''), n97.data && n97.data.error)

// 15-segment limit
const histExtra = JSON.parse(fs.readFileSync(path.join(tmp, 'history.json'), 'utf8'))
const extraIds = []
for (let i = 0; i < 15; i += 1) {
  const id = 'x' + i
  extraIds.push(id)
  histExtra.records.push(rec(id, 0.01 + i * 0.001, 0.01 + i * 0.001, long(id)))
}
fs.writeFileSync(path.join(tmp, 'history.json'), JSON.stringify(histExtra, null, 2))
const tooMany = await postR(extraIds)
check('reject >14 segments', tooMany.status === 400 && /14 段/.test(tooMany.data.error || ''), tooMany.data && tooMany.data.error)

// names are configurable for other people who use the plugin
const namesSet = await registered[0].execute({ action: 'config', assistantName: '小助手', userName: '主人' }, {})
check('names configurable', namesSet && namesSet.ok === true && namesSet.assistantName === '小助手' && namesSet.userName === '主人', namesSet && namesSet.error)

const failed = results.filter((r) => !r.ok)
console.log(JSON.stringify({ total: results.length, failed: failed.length, failures: failed, sample: results.slice(0, 6) }, null, 2))
fs.rmSync(tmp, { recursive: true, force: true })
process.exit(failed.length ? 1 : 0)
