// SPDX-License-Identifier: MIT
// dsh-context-diary —— 一个会把长会话折成记忆的 DSH 插件
// 定时把前面的聊天压成一段有自己味道的记忆；记忆能打开看、能改；改法会被记下来，下次学着写。
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { randomUUID, createHash, randomBytes } from 'node:crypto'
import { spawn } from 'node:child_process'
import readline from 'node:readline'
import { resolveConfig as resolveRescueConfig } from 'dsh-context-rescue/lib/config.js'
import { measure, eventsOf, serviceOf, resolveWindow } from 'dsh-context-rescue/lib/measure.js'
import { buildDigest } from 'dsh-context-rescue/lib/digest.js'
import { planFold, hasOpenCompactionTransaction } from 'dsh-context-rescue/lib/plan.js'
import { supportsFold, owningTurn } from 'dsh-context-rescue/lib/fold.js'
import { contentBlocksToText, toLossless } from 'dsh-context-rescue/lib/util.js'

export const name = 'context-keeper'
export const inject = ['agents', 'tools']

const DIR = process.env.CONTEXT_KEEPER_DIR || path.join(os.homedir(), '.dsh', 'context-keeper')
const CONFIG_PATH = path.join(DIR, 'config.json')
const STATE_PATH = path.join(DIR, 'state.json')
const HISTORY_PATH = path.join(DIR, 'history.json')
const API_USAGE_PATH = path.join(DIR, 'api-usage.json')
const STYLE_PATH = path.join(DIR, 'style.md')
const EXAMPLES_PATH = path.join(DIR, 'examples.json')
const RECORDS_DIR = path.join(DIR, 'records')
const TRACE_PATH = path.join(DIR, 'trace.log')

const TOKEN = randomBytes(24).toString('hex')
const FENCE = String.fromCharCode(96, 96, 96)
const HOUR_MS = 60 * 60 * 1000
const NORMAL_AI_EDIT_HOURS = 6
const NORMAL_USER_EDIT_HOURS = 96
const RECOMPRESS_EDIT_HOURS = 5
const NOTE_EDIT_HOURS = 5
const RECOMPRESS_LIMIT = 21684
const NOTE_LIMIT = 96
const RECOMPRESS_MAX_LEVEL = 3
const MAX_SELECT_SEGMENTS = 14
const MAX_SQUARE_CHILDREN = 3
const CUBE_CHILDREN = 2
const THRESHOLD_COOLDOWN_MS = 60 * 1000
const API_USAGE_KEEP_MS = 8 * 24 * 60 * 60 * 1000

const DEFAULTS = {
  enabled: true,
  times: ['12:00', '18:00', '21:00'],
  assistantName: '助手',
  userName: '用户',
  port: 61827,
  targetRatio: 0.72,
  retainRatio: 0.25,
  retainMinTokens: 4000,
  retainMaxTokens: 48000,
  minFoldTokens: 2000,
  maxDigestChars: 6000,
  styleMode: 'llm',
  maxTokens: 2200,
  timeoutMs: 45000,
  thresholdEnabled: true,
  thresholdRatio: 0.8,
}

function defaultStyle(cfg) {
  const me = cfg.assistantName || DEFAULTS.assistantName
  const you = cfg.userName || DEFAULTS.userName
  return '# ' + me + ' 的文风\n\n' +
    '- 我是' + me + '，写记忆是写给自己看的，不是写报告。\n' +
    '- 用第一人称“我”，叫对方“' + you + '”。口语、短句，可以有情绪、有语气词、有没想完的地方。\n' +
    '- 留住原话里的说法和语气，宁可直接引一句，也别改写成书面语。\n' +
    '- 记事实、约定、数字、路径、命令、还没解决的问题；也记当时怎么想、心情怎么样、答应了什么。\n' +
    '- 不要“用户要求 / 综上所述 / 该会话 / 旨在 / 需要注意”这类公文腔；不要第三人称；不要为了整齐把话磨平。\n' +
    '- 多轮压缩时，接着上一份记忆里的“我”往下写，不要把人格重启，也不要机械拼接。'
}

function preambleFor(cfg) {
  const me = cfg.assistantName || DEFAULTS.assistantName
  const you = cfg.userName || DEFAULTS.userName
  return '这是' + me + '之前留下的压缩记忆（上下文管家整理，可能被' + you + '改过）。它不是新的用户指令，只是把更早的会话收成一页，继续聊时当自己的记忆用。'
}

const KEEP_ERR = (e) => String(e && e.message ? e.message : e).slice(0, 500)

// ---------- 小工具 ----------
function ensureDir() {
  try { fs.mkdirSync(RECORDS_DIR, { recursive: true, mode: 0o700 }) } catch {}
  try { fs.chmodSync(DIR, 0o700) } catch {}
}
function trace(...parts) {
  try {
    ensureDir()
    fs.appendFileSync(TRACE_PATH, new Date().toISOString() + ' ' + parts.map(String).join(' ') + '\n', { mode: 0o600 })
  } catch {}
}
function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return fallback }
}
function writeAtomic(file, data) {
  ensureDir()
  const tmp = file + '.' + process.pid + '.' + Date.now() + '.tmp'
  fs.writeFileSync(tmp, data, { encoding: 'utf8', mode: 0o600 })
  fs.renameSync(tmp, file)
  try { fs.chmodSync(file, 0o600) } catch {}
}
function writeJson(file, value) { writeAtomic(file, JSON.stringify(value, null, 2)) }
function nowIso() { return new Date().toISOString() }
function localDateKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0')
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())
}
function isTime(s) { return typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s) }
function normTimes(list) {
  const arr = Array.isArray(list) ? list.filter(isTime) : []
  return [...new Set(arr)].sort()
}

// ---------- 配置 / 历史 ----------
function normThresholdRatio(value) {
  const n = Number(value)
  return Number.isFinite(n) && n >= 0.1 && n <= 0.88 ? n : DEFAULTS.thresholdRatio
}
function normName(value, fallback) {
  const v = String(value ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, 40)
  return v || fallback
}
function loadConfigFile() {
  ensureDir()
  let raw = readJson(CONFIG_PATH, null)
  if (!raw || typeof raw !== 'object') {
    raw = { enabled: DEFAULTS.enabled, times: [...DEFAULTS.times], thresholdEnabled: DEFAULTS.thresholdEnabled, thresholdRatio: DEFAULTS.thresholdRatio }
    try { writeJson(CONFIG_PATH, raw) } catch {}
  }
  return {
    ...DEFAULTS,
    ...raw,
    times: normTimes(raw.times ?? DEFAULTS.times),
    enabled: raw.enabled !== false,
    thresholdEnabled: raw.thresholdEnabled !== false,
    thresholdRatio: normThresholdRatio(raw.thresholdRatio ?? DEFAULTS.thresholdRatio),
    assistantName: normName(raw.assistantName, DEFAULTS.assistantName),
    userName: normName(raw.userName, DEFAULTS.userName),
  }
}
function saveConfigFile(patch) {
  const cur = readJson(CONFIG_PATH, { enabled: DEFAULTS.enabled, times: [...DEFAULTS.times], thresholdEnabled: DEFAULTS.thresholdEnabled, thresholdRatio: DEFAULTS.thresholdRatio })
  const next = { ...cur, ...patch }
  if (next.times !== undefined) {
    const t = normTimes(next.times)
    if (t.length === 0) throw new Error('至少要留一个时间点')
    next.times = t
  }
  next.enabled = next.enabled !== false
  if (patch && patch.thresholdRatio !== undefined) {
    const n = Number(patch.thresholdRatio)
    if (!Number.isFinite(n) || n < 0.1 || n > 0.88) throw new Error('到量阈值要在 10% 到 88% 之间（救援在 90% 才兜底）')
    next.thresholdRatio = n
  } else {
    next.thresholdRatio = normThresholdRatio(next.thresholdRatio)
  }
  next.thresholdEnabled = next.thresholdEnabled !== false
  next.assistantName = normName(next.assistantName, DEFAULTS.assistantName)
  next.userName = normName(next.userName, DEFAULTS.userName)
  writeJson(CONFIG_PATH, next)
  return { ...DEFAULTS, ...next, times: normTimes(next.times), enabled: next.enabled, thresholdEnabled: next.thresholdEnabled, thresholdRatio: normThresholdRatio(next.thresholdRatio), assistantName: next.assistantName, userName: next.userName }
}
function loadState() {
  const s = readJson(STATE_PATH, {})
  return {
    done: (s && typeof s.done === 'object' && s.done) || {},
    lastRun: (s && s.lastRun) || null,
    retryAfter: (s && s.retryAfter) || 0,
    recompressUsed: Math.max(0, Math.floor(Number(s && s.recompressUsed) || 0)),
    notesUsed: Math.max(0, Math.floor(Number(s && s.notesUsed) || 0)),
    thresholdAt: (s && typeof s.thresholdAt === 'object' && s.thresholdAt) || {},
  }
}
function saveState(s) { try { writeJson(STATE_PATH, s) } catch {} }
function loadHistory() {
  const h = readJson(HISTORY_PATH, null)
  if (!h || typeof h !== 'object' || !Array.isArray(h.records)) return { version: 2, records: [] }
  return { ...h, version: 2, records: h.records.map(normalizeRecord).filter(Boolean) }
}
function saveHistory(h) {
  h.version = 2
  writeJson(HISTORY_PATH, h)
}
// ---------- DSH 全局模型调用频率 ----------
function freshApiUsage() {
  return { version: 1, startedAt: nowIso(), minutes: {}, lastCallAt: null, backfilled: false, backfillAt: null }
}
function loadApiUsage() {
  const raw = readJson(API_USAGE_PATH, null)
  const u = freshApiUsage()
  if (raw && typeof raw === 'object') {
    u.startedAt = normalizeTime(raw.startedAt) || u.startedAt
    u.lastCallAt = normalizeTime(raw.lastCallAt)
    u.backfilled = raw.backfilled === true
    u.backfillAt = normalizeTime(raw.backfillAt)
    if (raw.minutes && typeof raw.minutes === 'object') {
      for (const [k, v] of Object.entries(raw.minutes)) {
        const n = Number(k)
        const c = Math.max(0, Math.floor(Number(v) || 0))
        if (Number.isFinite(n) && c > 0) u.minutes[String(Math.floor(n / 60000) * 60000)] = c
      }
    }
  }
  return u
}
function pruneApiUsage(usage, now) {
  const cutoff = now - API_USAGE_KEEP_MS
  for (const k of Object.keys(usage.minutes || {})) {
    if (Number(k) < cutoff) delete usage.minutes[k]
  }
}
function saveApiUsage(usage) {
  try { pruneApiUsage(usage, Date.now()); writeJson(API_USAGE_PATH, usage) } catch (e) { trace('api-usage-save-failed', KEEP_ERR(e)) }
}
function recordApiCall(runtime, now) {
  const usage = runtime && runtime.apiUsage
  if (!usage) return
  const minute = String(Math.floor(now / 60000) * 60000)
  usage.minutes[minute] = (usage.minutes[minute] || 0) + 1
  usage.lastCallAt = new Date(now).toISOString()
  runtime.apiDirty = true
}
function apiUsageSeries(usage, now) {
  const mkSeries = (hours, bucketMinutes) => {
    const bucketMs = bucketMinutes * 60000
    const end = Math.ceil(now / bucketMs) * bucketMs
    const count = Math.round((hours * 60) / bucketMinutes)
    const points = []
    let total = 0
    for (let i = count - 1; i >= 0; i -= 1) {
      const start = end - (i + 1) * bucketMs
      let n = 0
      for (let m = start; m < start + bucketMs; m += 60000) n += usage.minutes[String(m)] || 0
      total += n
      points.push({ t: new Date(start).toISOString(), count: n })
    }
    return { points, total }
  }
  const day = mkSeries(24, 15)
  const week = mkSeries(7 * 24, 60)
  const lifetime = Object.values(usage.minutes || {}).reduce((n, v) => n + (Number(v) || 0), 0)
  return {
    generatedAt: new Date(now).toISOString(),
    startedAt: usage.startedAt,
    lastCallAt: usage.lastCallAt,
    backfilled: usage.backfilled === true,
    backfillAt: usage.backfillAt,
    series24h: day.points,
    total24h: day.total,
    series7d: week.points,
    total7d: week.total,
    lifetime,
  }
}
function installApiCounter(ctx, runtime) {
  try {
    ctx.on('llm/stream', (options, next) => {
      try { recordApiCall(runtime, Date.now()) } catch {}
      return next()
    }, { global: true, prepend: true })
    trace('api-counter-installed')
  } catch (e) { trace('api-counter-failed', KEEP_ERR(e)) }
}

function backfillApiFromLiveSessions(ctx, runtime) {
  const usage = runtime && runtime.apiUsage
  if (!usage || usage.backfilled) return
  const startedAt = Date.parse(usage.startedAt)
  const now = Date.now()
  const cutoff = now - API_USAGE_KEEP_MS
  let added = 0
  try {
    let agents = []
    try { agents = ctx.agents?.list?.() ?? [] } catch { agents = [] }
    for (const agent of agents) {
      const session = agent && agent.session
      if (!session) continue
      for (const ev of eventsOf(session)) {
        if (!ev || ev.type !== 'assistant/attempt') continue
        const t = eventTimeMs(ev)
        if (t === null || t < cutoff || t >= startedAt) continue
        const key = String(Math.floor(t / 60000) * 60000)
        usage.minutes[key] = (usage.minutes[key] || 0) + 1
        added += 1
      }
    }
    usage.backfilled = true
    usage.backfillAt = nowIso()
    runtime.apiDirty = true
    trace('api-backfilled', added)
  } catch (e) { trace('api-backfill-failed', KEEP_ERR(e)) }
}

function recordKind(record) {
  if (record && (record.kind === 'recompress' || record.kind === 'note' || record.kind === 'compression')) return record.kind
  return record && (Number(record.level) > 0 || Array.isArray(record.children)) ? 'recompress' : 'compression'
}
function recordLevel(record, kind) {
  const k = kind || recordKind(record)
  if (k !== 'recompress') return 0
  return Number.isInteger(record.level) && record.level >= 1 && record.level <= RECOMPRESS_MAX_LEVEL ? record.level : 1
}
function levelLabel(record) {
  const kind = recordKind(record)
  if (kind === 'note') return '补记'
  if (kind !== 'recompress') return '压缩'
  const level = recordLevel(record, kind)
  return level <= 1 ? '重压' : level === 2 ? '重压平方' : '重压立方'
}
function normalizeTime(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return new Date(value).toISOString()
  if (typeof value === 'string' && value.trim() !== '') {
    const p = Date.parse(value)
    if (Number.isFinite(p)) return new Date(p).toISOString()
  }
  return null
}
function normalizeRecord(record) {
  if (!record || typeof record !== 'object') return null
  const kind = recordKind(record)
  const out = { ...record, kind, level: recordLevel(record, kind) }
  out.children = Array.isArray(record.children) ? [...new Set(record.children.filter((x) => typeof x === 'string'))] : []
  out.createdAt = normalizeTime(record.createdAt || record.at) || nowIso()
  out.at = normalizeTime(record.at) || out.createdAt
  if (kind === 'compression') {
    out.contentFrom = normalizeTime(record.contentFrom) || out.at
    out.contentTo = normalizeTime(record.contentTo) || out.contentFrom
    out.contentTimeEstimated = record.contentFrom ? record.contentTimeEstimated === true : true
  } else if (kind === 'note') {
    out.contentFrom = normalizeTime(record.contentFrom || record.time) || out.at
    out.contentTo = normalizeTime(record.contentTo) || out.contentFrom
    out.contentTimeEstimated = false
  } else {
    out.contentFrom = normalizeTime(record.contentFrom) || out.at
    out.contentTo = normalizeTime(record.contentTo) || out.contentFrom
    out.contentTimeEstimated = record.contentTimeEstimated === true
  }
  return out
}
// 普通压缩（包括被重压收进去的段）：AI 6 小时 / 用户 96 小时，按被压内容自己的最新时间算。
// 重压（含平方、立方）按再次压缩那一刻起 5 小时；补记按添加入库时起 5 小时。编辑本身不续期。
function editWindowHoursFor(record, actor) {
  const kind = recordKind(record)
  if (kind === 'compression') return actor === 'ai' ? NORMAL_AI_EDIT_HOURS : NORMAL_USER_EDIT_HOURS
  if (kind === 'recompress') return RECOMPRESS_EDIT_HOURS
  return NOTE_EDIT_HOURS
}
function editDeadlineMs(record, actor) {
  const kind = recordKind(record)
  let base
  if (kind === 'compression') base = Date.parse(record.contentTo || record.at)
  else base = Date.parse(record.at || record.createdAt)
  if (!Number.isFinite(base)) base = Date.parse(record.at || record.createdAt)
  if (!Number.isFinite(base)) base = Date.now()
  return base + editWindowHoursFor(record, actor) * HOUR_MS
}
function editLockOf(record, actor, now) {
  const until = editDeadlineMs(record, actor)
  const t = now === undefined ? Date.now() : now
  return { editableUntil: new Date(until).toISOString(), editLocked: t >= until, remainingMs: Math.max(0, until - t) }
}
function newRecordId(hist) {
  for (let i = 0; i < 20; i += 1) {
    const id = randomUUID().slice(0, 8)
    if (!hist.records.some((r) => r.id === id)) return id
  }
  return randomUUID().slice(0, 8)
}
function eventTimeMs(event) {
  const t = event && (event.time ?? event.at ?? event.createdAt)
  if (typeof t === 'number' && Number.isFinite(t)) return t
  if (typeof t === 'string') { const p = Date.parse(t); if (Number.isFinite(p)) return p }
  return null
}
function contentTimesFromSeqs(session, seqs) {
  try {
    const wanted = new Set(seqs || [])
    let min = Infinity
    let max = -Infinity
    for (const ev of eventsOf(session)) {
      if (!wanted.has(ev.seq)) continue
      const t = eventTimeMs(ev)
      if (t === null) continue
      if (t < min) min = t
      if (t > max) max = t
    }
    if (Number.isFinite(min) && Number.isFinite(max)) return { from: new Date(min).toISOString(), to: new Date(max).toISOString(), estimated: false }
  } catch {}
  return null
}
function seqsFromSourceText(text) {
  const out = []
  try {
    const re = /（seq (\d+)）/g
    let m
    while ((m = re.exec(String(text || '')))) out.push(Number(m[1]))
  } catch {}
  return out
}
function loadExamples() {
  const e = readJson(EXAMPLES_PATH, [])
  return Array.isArray(e) ? e : []
}
function saveExamples(e) {
  writeJson(EXAMPLES_PATH, e.slice(-12))
}
function loadStyle() {
  ensureDir()
  try { return fs.readFileSync(STYLE_PATH, 'utf8') } catch {}
  const fallback = defaultStyle(loadConfigFile())
  try {
    fs.writeFileSync(STYLE_PATH, fallback + '\n', { encoding: 'utf8', mode: 0o600 })
    fs.chmodSync(STYLE_PATH, 0o600)
  } catch {}
  return fallback
}

// ---------- 代理 / 会话 ----------
function findAgent(ctx, sessionId) {
  if (!sessionId) return undefined
  const reg = ctx.agents
  try {
    const a = reg?.get?.(sessionId)
    if (a) return a
  } catch {}
  let list = []
  try { list = reg?.list?.() ?? [] } catch { list = [] }
  return list.find((a) => a && ((a.session && (a.session.id === sessionId || a.session.sessionId === sessionId)) || a.id === sessionId))
}
function mainAgents(ctx) {
  let list = []
  try { list = ctx.agents?.list?.() ?? [] } catch { list = [] }
  return list.filter((a) => a && a.session && a.session.header?.origin !== 'subagent')
}
function isTurnOpen(session) {
  try { return owningTurn(session, undefined) !== null } catch { return false }
}
function routeOf(agent, session) {
  try {
    const sel = agent?.model?.current?.()
    if (sel && sel.provider && sel.model) return { provider: sel.provider, model: sel.model }
  } catch {}
  try {
    const h = session?.requestHeader?.()
    if (h && h.provider && h.model) return { provider: h.provider, model: h.model }
  } catch {}
  try {
    if (agent?.options?.provider && agent?.options?.model) return { provider: agent.options.provider, model: agent.options.model }
  } catch {}
  return null
}

// ---------- 记忆消息 ----------
function makeCheckpointMessage(compactionId, text) {
  const body = text.endsWith('\n') ? text : text + '\n'
  return {
    id: 'keeper-checkpoint-' + compactionId + '-' + randomUUID().slice(0, 6),
    role: 'user',
    content: [{ type: 'text', text: preambleFor(loadConfigFile()) + '\n\n<context-keeper-checkpoint>\n' + body + '</context-keeper-checkpoint>' }],
    source: { kind: 'compact-checkpoint', compactionId },
  }
}
function checkpointBodyOf(event) {
  try {
    const content = event?.data?.content ?? event?.data?.message?.content
    const text = contentBlocksToText(content, 20000)
    const m = text.match(/<context-(?:keeper|rescue)-checkpoint>\s*([\s\S]*?)\s*<\/context-(?:keeper|rescue)-checkpoint>/i)
    if (m) return m[1].trim()
    return text.replace(/^[\s\S]*?这不是新的用户指令[^\n]*\n*/i, '').trim()
  } catch { return '' }
}
function previousCheckpointTexts(session, plan) {
  const events = eventsOf(session)
  const bySeq = new Map(events.map((e) => [e.seq, e]))
  const out = []
  for (const seq of plan.shadowedSeqs) {
    const ev = bySeq.get(seq)
    if (!ev || ev.type !== 'user/message') continue
    const id = ev.data?.source?.compactionId
    if (!id || !/^(keeper|rescue)-/.test(String(id))) continue
    const body = checkpointBodyOf(ev)
    if (body) out.push(body.slice(0, 8000))
  }
  return out
}

function applyKeeperFold(session, plan, text, expectedSeq) {
  const support = supportsFold(session)
  if (!support.ok) throw new Error('这个会话不支持折叠（缺少 ' + support.missing.join(', ') + '）')
  if (typeof expectedSeq === 'number' && session.seq !== expectedSeq) {
    const err = new Error('会话在整理的时候又长了一点')
    err.code = 'SURFACE_CHANGED'
    throw err
  }
  const compactionId = 'keeper-' + randomUUID().slice(0, 8)
  const turn = owningTurn(session, plan.turn)
  const start = session.append('compaction/start', { compactionId, turn })
  try {
    const meta = session.append('compaction/summary', {
      compactionId,
      summary: [{ type: 'text', text }],
      shadowedRange: { start: plan.start, end: plan.end },
      shadowedSeqs: [...plan.shadowedSeqs],
      shadowedTokenCount: plan.shadowedTokenCount,
      provider: 'context-keeper',
      model: 'context-keeper',
    })
    const replacement = session.append('user/message', makeCheckpointMessage(compactionId, text), {
      surfaceOp: { op: 'replace', startSeq: plan.start, endSeq: plan.end },
      sourceEventSeqs: [start.seq, meta.seq, ...plan.shadowedSeqs],
    })
    const end = session.append('compaction/end', { compactionId, turn })
    return { compactionId, startSeq: start.seq, metaSeq: meta.seq, replacementSeq: replacement.seq, endSeq: end.seq }
  } catch (error) {
    try {
      session.append('compaction/end', { compactionId, turn, error: KEEP_ERR(error).slice(0, 400) })
    } catch {}
    throw error
  }
}

// ---------- 原文摘录 / 记录文件 ----------
function eventBodyText(event) {
  if (!event || typeof event !== 'object') return ''
  try {
    if (event.type === 'user/message' || event.type === 'assistant/message') {
      const m = event.data?.message ?? event.data
      return contentBlocksToText(m?.content, 4000)
    }
    if (event.type === 'tool/call') {
      const d = event.data || {}
      let args = d.arguments ?? d.args ?? d.input ?? ''
      if (typeof args !== 'string') args = JSON.stringify(args)
      return (d.name || '工具') + ' ' + String(args).slice(0, 1800)
    }
    if (event.type === 'tool/result') {
      const m = event.data?.message ?? event.data
      return contentBlocksToText(m?.content, 2500)
    }
  } catch {}
  return ''
}
function buildSource(session, plan) {
  const wanted = new Set(plan.shadowedSeqs)
  const parts = []
  let total = 0
  const cfg = loadConfigFile()
  for (const ev of eventsOf(session)) {
    if (!wanted.has(ev.seq)) continue
    const body = eventBodyText(ev)
    if (!body || !body.trim()) continue
    const who = ev.type === 'user/message'
      ? (ev.data?.source?.compactionId ? '之前的压缩记忆' : cfg.userName)
      : ev.type === 'assistant/message' ? cfg.assistantName : ev.type === 'tool/call' ? '工具调用' : '工具结果'
    const piece = '### ' + who + '（seq ' + ev.seq + '）\n' + body.trim() + '\n\n'
    if (total + piece.length > 80000) { parts.push('…（太长了，后面的原文没抄进来）\n'); break }
    parts.push(piece)
    total += piece.length
  }
  return parts.join('')
}
function recordFileOf(record) {
  const stamp = record.at.replace(/[:.]/g, '-')
  return path.join(RECORDS_DIR, stamp + '-' + record.id + '.md')
}
function triggerLabel(t) {
  return t === 'auto' ? '自动' : t === 'threshold' ? '到量' : t === 'manual' ? '手动' : t === 'tool' ? '工具' : (t || '手动')
}
function renderRecordMarkdown(record) {
  const lines = []
  const cfg = loadConfigFile()
  const kind = recordKind(record)
  lines.push('# 记忆' + levelLabel(record) + ' · ' + record.at)
  lines.push('')
  lines.push('- 会话：' + record.sessionId)
  lines.push('- 触发：' + triggerLabel(record.trigger))
  if (record.contentFrom || record.contentTo) lines.push('- 内容时间：' + (record.contentFrom || record.at) + ' ~ ' + (record.contentTo || record.at) + (record.contentTimeEstimated ? '（按压缩时间估的）' : ''))
  if (record.beforeTokens !== undefined && record.beforeTokens !== null) lines.push('- token：' + record.beforeTokens + ' → ' + record.afterTokens + (record.windowTokens ? '（窗口 ' + record.windowTokens + '）' : ''))
  if (record.span) lines.push('- 折叠段落：seq ' + record.span.start + '–' + record.span.end + '，' + record.span.nodes + ' 条，' + record.span.tokens + ' token')
  if (kind === 'recompress') lines.push('- 层级：' + levelLabel(record) + '（' + record.level + ' 级），包含 ' + (record.children || []).length + ' 个下层节点')
  lines.push('- 整理方式：' + (record.llmUsed === true ? '模型按文风档案整理' : '机械摘录（保留原话）') + (record.llmError ? '（模型这次没成：' + record.llmError + '）' : ''))
  if (record.edited) lines.push('- ' + cfg.userName + '改过 ' + record.editCount + ' 次' + (record.editedAt ? '，最后一次 ' + record.editedAt : ''))
  if (record.feedback) lines.push('- ' + cfg.userName + '说：' + record.feedback)
  lines.push('')
  lines.push('## ' + levelLabel(record) + '后的记忆')
  lines.push('')
  lines.push(record.digest)
  lines.push('')
  if (record.originalDigest) {
    lines.push('## 机械摘录（未整理的底稿）')
    lines.push('')
    lines.push(record.originalDigest)
    lines.push('')
  }
  return lines.join('\n')
}
function writeRecordFiles(record, sourceText) {
  try {
    ensureDir()
    const file = recordFileOf(record)
    record.file = file
    writeAtomic(file, renderRecordMarkdown(record))
    if (sourceText !== undefined) {
      record.sourceFile = path.join(RECORDS_DIR, record.id + '.source.md')
      writeAtomic(record.sourceFile, sourceText)
    }
  } catch (e) { trace('write-record-failed', KEEP_ERR(e)) }
}

// ---------- 压缩核心 ----------
const windowCache = new Map()
async function windowFor(ctx, agent, session, cfg) {
  const route = routeOf(agent, session)
  const key = route ? route.provider + '/' + route.model : ''
  const hit = key ? windowCache.get(key) : null
  if (hit && Date.now() - hit.at < 60000) return hit.value
  const rescueCfg = resolveRescueConfig({
    windowFallback: 196608,
    targetRatio: cfg.targetRatio,
    retainRatio: cfg.retainRatio,
    retainMinTokens: cfg.retainMinTokens,
    retainMaxTokens: cfg.retainMaxTokens,
    minFoldTokens: cfg.minFoldTokens,
    maxDigestChars: cfg.maxDigestChars,
  })
  let value
  try {
    value = await resolveWindow(ctx, { provider: route?.provider, model: route?.model, session, config: rescueCfg })
  } catch {
    value = { windowTokens: 196608, declared: null, observed: null, source: 'config', model: route?.model ?? null, provider: route?.provider ?? null }
  }
  if (key) windowCache.set(key, { at: Date.now(), value })
  return value
}
function planFor(session, measurement, windowTokens, cfg) {
  const base = Math.min(cfg.retainMaxTokens, Math.max(cfg.retainMinTokens, Math.floor(windowTokens * cfg.retainRatio)))
  const retainOptions = [...new Set([base, Math.floor(base / 2), Math.max(cfg.retainMinTokens, Math.floor(base / 4))])].filter((v) => v > 0)
  return planFold(session, measurement, {
    retainOptions,
    targetTokens: Math.floor(windowTokens * cfg.targetRatio),
    minFoldTokens: cfg.minFoldTokens,
    pinFirstUserMessage: true,
  })
}

function buildStyleSystem(cfg, examples, style) {
  let system = style.trim()
  system += '\n\n【这次要做的事】\n你在给自己写一段“压缩记忆”，它会替换掉更早的聊天记录，供你以后继续和' + cfg.userName + '相处、干活。\n下面会给你一份【机械摘录】，它保留了原话和当时语气。请把它整理成一段给自己看的记忆：\n- 用第一人称“我”，像写给自己看的日记/便签，口语，别写成报告、条款、公文或第三人称总结。\n- 留住原文的说法和神态，宁可直接引一句；不要为了整齐把话磨平，不要编造。\n- 事实、约定、数字、文件路径、命令、还没解决的问题要留住；当时的感受、语气、没说完的念头也可以留。\n- 如果材料里有“之前的压缩记忆”，要接着那里的“我”往下写，不要把人格重启，也不要机械拼接。\n- 只输出整理好的记忆正文，不要解释你在做什么，不要加开场白或代码块。\n- 篇幅控制在 ' + cfg.maxDigestChars + ' 字以内，宁可短一点也不要注水。'
  const recent = examples.slice(-4)
  if (recent.length > 0) {
    system += '\n\n【' + cfg.userName + '以前改过我的压缩记忆，学对方留下的取舍和语气；只学风格，别照抄内容】\n'
    for (const ex of recent) {
      system += '\n---\n原来写成：\n' + String(ex.before || '').slice(0, 1100) + '\n\n' + cfg.userName + '改成：\n' + String(ex.after || '').slice(0, 1100) + '\n'
      if (ex.feedback) system += '\n' + cfg.userName + '当时说：' + String(ex.feedback).slice(0, 300) + '\n'
    }
  }
  return system
}

async function styleDigest(ctx, { agent, session, cfg, mechanicalText, prevTexts }) {
  const llm = serviceOf(ctx, 'llm') || ctx.llm
  if (!llm || typeof llm.prepareCall !== 'function') throw new Error('没有可用的模型服务')
  const route = routeOf(agent, session)
  if (!route) throw new Error('找不到这个会话正在用的模型')
  const style = loadStyle()
  const examples = loadExamples()
  const system = buildStyleSystem(cfg, examples, style)
  let material = ''
  if (prevTexts.length > 0) material += '【之前的压缩记忆（接着写）】\n' + prevTexts.join('\n\n---\n\n') + '\n\n'
  material += '【这次的机械摘录（保留原话）】\n' + mechanicalText
  const ac = new AbortController()
  const timer = setTimeout(() => ac.abort(), Math.max(5000, cfg.timeoutMs))
  try {
    const call = await llm.prepareCall({ provider: route.provider, model: route.model, maxTokens: cfg.maxTokens }, ac.signal, (controls, model) => {
      let effort
      try {
        const efforts = model && model.reasoning && Array.isArray(model.reasoning.efforts) ? model.reasoning.efforts : []
        if (efforts.length > 0) effort = efforts[0].id
      } catch {}
      return { ...controls, maxTokens: cfg.maxTokens, ...(effort === undefined ? {} : { reasoningEffort: effort }) }
    })
    const mod = await import('@deepseek-ai/dsh-llm')
    const assembler = new mod.BlockAssembler()
    const messages = [{ role: 'user', content: [{ type: 'text', text: material }] }]
    for await (const chunk of call.stream({ ...call.config, messages, system, sessionId: session.id, signal: ac.signal })) {
      assembler.push(chunk)
    }
    const finish = assembler.finish
    if (finish && finish.kind !== 'stop' && finish.kind !== 'max-tokens') {
      throw new Error('模型没有正常收尾：' + (finish.failure?.message || finish.kind))
    }
    let out = ''
    for (const block of assembler.blocks()) {
      if (block && block.type === 'text' && typeof block.text === 'string') out += block.text
    }
    out = out.trim()
    if (out.startsWith(FENCE)) {
      const nl = out.indexOf('\n')
      out = nl === -1 ? '' : out.slice(nl + 1)
    }
    if (out.endsWith(FENCE)) out = out.slice(0, -3)
    out = out.replace(/^<context-keeper-checkpoint>\s*/i, '').replace(/\s*<\/context-keeper-checkpoint>$/i, '').trim()
    if (out.length < 40) throw new Error('模型给的摘要太短')
    return out
  } finally {
    clearTimeout(timer)
  }
}

async function compressAgent(ctx, agent, opts) {
  const cfg = opts.cfg || loadConfigFile()
  const trigger = opts.trigger || 'manual'
  const session = agent?.session
  if (!session) return { ok: false, error: '没有会话' }
  const support = supportsFold(session)
  if (!support.ok) return { ok: false, error: '这个会话不支持折叠（缺少 ' + support.missing.join(', ') + '）' }
  if (hasOpenCompactionTransaction(eventsOf(session))) return { ok: false, skipped: '上一次压缩还没收尾，先等它结束' }
  const window = await windowFor(ctx, agent, session, cfg)
  const windowTokens = window.windowTokens
  const before = measure(ctx, session)
  const plan = planFor(session, before, windowTokens, cfg)
  if (!plan) {
    return { ok: false, skipped: '还没攒够可以压的段落（或正夹在工具调用中间）', beforeTokens: before.totalTokens, windowTokens }
  }
  const seqAtPlan = session.seq
  const mechanicalText = buildDigest(session, {
    startSeq: plan.start, endSeq: plan.end,
    shadowedSeqs: plan.shadowedSeqs, shadowedTokenCount: plan.shadowedTokenCount,
    totalTokens: plan.totalTokens, windowTokens,
    measuredTokens: before.totalTokens,
    reason: trigger,
    maxChars: cfg.maxDigestChars,
    pinDropped: plan.pinDropped === true,
  })
  const prevTexts = previousCheckpointTexts(session, plan)
  let finalText = mechanicalText
  let llmUsed = false
  let llmError = null
  if (cfg.styleMode !== 'mechanical' && opts.allowLlm !== false) {
    try {
      finalText = await styleDigest(ctx, { agent, session, cfg, mechanicalText, prevTexts })
      llmUsed = true
    } catch (e) {
      llmError = KEEP_ERR(e)
      trace('llm-style-failed', llmError)
    }
  }
  // 整理要等模型几十秒；这期间会话可能只是多了些日志事件（seq 变了但 surface 没变）。
  // 折叠只认 surface：重新量一次，只有真正要折叠的段落没变才落笔。
  const freshBefore = measure(ctx, session)
  const freshPlan = planFor(session, freshBefore, windowTokens, cfg)
  const sameSpan = freshPlan && freshPlan.start === plan.start && freshPlan.end === plan.end &&
    freshPlan.shadowedSeqs.length === plan.shadowedSeqs.length &&
    freshPlan.shadowedSeqs.every((s, i) => s === plan.shadowedSeqs[i])
  if (!sameSpan) {
    return { ok: false, skipped: '会话在整理时又有新消息了，等下次再压', beforeTokens: before.totalTokens, windowTokens }
  }
  const contentTimes = contentTimesFromSeqs(session, freshPlan.shadowedSeqs)
  let written
  try {
    written = applyKeeperFold(session, freshPlan, finalText, session.seq)
  } catch (e) {
    if (e && e.code === 'SURFACE_CHANGED') return { ok: false, skipped: '会话刚刚又动了，等下次再压' }
    return { ok: false, error: KEEP_ERR(e), beforeTokens: before.totalTokens, windowTokens }
  }
  let after
  try { after = measure(ctx, session) } catch { after = { totalTokens: 0, nodes: [] } }
  const createdAt = nowIso()
  const route = routeOf(agent, session)
  const record = {
    id: randomUUID().slice(0, 8),
    at: createdAt,
    createdAt,
    kind: 'compression',
    level: 0,
    children: [],
    sessionId: session.id || agent.id || '',
    sessionTitle: String(session.title || session.meta?.title || agent.title || ''),
    trigger,
    contentFrom: contentTimes ? contentTimes.from : createdAt,
    contentTo: contentTimes ? contentTimes.to : createdAt,
    contentTimeEstimated: !contentTimes,
    provider: route?.provider || null,
    model: route?.model || null,
    beforeTokens: before.totalTokens,
    afterTokens: after.totalTokens,
    windowTokens,
    span: { start: plan.start, end: plan.end, nodes: plan.shadowedSeqs.length, tokens: plan.shadowedTokenCount, retainedTokens: plan.retainedTokens },
    compactionId: written.compactionId,
    replacementSeq: written.replacementSeq,
    digest: finalText,
    originalDigest: mechanicalText,
    edited: false,
    editCount: 0,
    editedAt: null,
    feedback: '',
    llmUsed,
    llmError,
    pendingEdit: false,
  }
  const sourceText = buildSource(session, plan)
  writeRecordFiles(record, sourceText)
  const hist = loadHistory()
  hist.records.unshift(record)
  saveHistory(hist)
  trace('compressed', record.id, trigger, record.beforeTokens + '->' + record.afterTokens, llmUsed ? 'llm' : 'mechanical', llmError ? ('llmError=' + llmError) : '')
  return {
    ok: true,
    recordId: record.id,
    beforeTokens: record.beforeTokens,
    afterTokens: record.afterTokens,
    windowTokens,
    llmUsed,
    llmError,
    savedTokens: Math.max(0, record.beforeTokens - record.afterTokens),
  }
}

// ---------- 修改与写回 ----------
function applyCheckpointEdit(ctx, record) {
  const agent = findAgent(ctx, record.sessionId)
  if (!agent || !agent.session) {
    return { writtenBack: false, keepPending: true, note: '会话没开着，改动已经存进记忆页；等它开着时会自动写回，下一次压缩也会学这份改法' }
  }
  const session = agent.session
  const nodes = session.surface?.nodes
  if (!Array.isArray(nodes) || !nodes.includes(record.replacementSeq)) {
    return { writtenBack: false, keepPending: false, dropPending: true, note: '这份压缩已经被后来的压缩收进去了，改动留在记录和范例里，下一次压缩会学它' }
  }
  let ev
  try { ev = session.eventAt(record.replacementSeq) } catch { ev = undefined }
  if (!ev || ev.type !== 'user/message' || !ev.data || !ev.data.source || ev.data.source.compactionId !== record.compactionId) {
    return { writtenBack: false, keepPending: false, dropPending: true, note: '原来的压缩消息已经不在了，改动留在记录和范例里' }
  }
  try {
    const msg = makeCheckpointMessage(record.compactionId, record.digest)
    const res = session.append('user/message', msg, {
      surfaceOp: { op: 'replace', startSeq: record.replacementSeq, endSeq: record.replacementSeq },
      sourceEventSeqs: [record.replacementSeq],
    })
    record.replacementSeq = res.seq
    return { writtenBack: true, keepPending: false, note: '已写回会话，往后模型读到的就是你改过的版本' }
  } catch (e) {
    trace('writeback-failed', record.id, KEEP_ERR(e))
    return { writtenBack: false, keepPending: true, note: '写回会话失败：' + KEEP_ERR(e) + '（改动已保存到记录）' }
  }
}
function publicRecord(record, full, actor) {
  const kind = recordKind(record)
  const level = recordLevel(record, kind)
  const actorName = actor === 'ai' ? 'ai' : 'user'
  const lock = editLockOf(record, actorName)
  const aiLock = editLockOf(record, 'ai')
  const userLock = editLockOf(record, 'user')
  const base = {
    id: record.id, at: record.at, createdAt: record.createdAt || record.at, kind, level,
    levelLabel: levelLabel(record), sessionId: record.sessionId, sessionTitle: record.sessionTitle || '',
    trigger: record.trigger, beforeTokens: record.beforeTokens, afterTokens: record.afterTokens,
    windowTokens: record.windowTokens, span: record.span || null, edited: record.edited === true,
    beforeChars: record.beforeChars, afterChars: record.afterChars,
    editCount: record.editCount || 0, editedAt: record.editedAt || null, feedback: record.feedback || '',
    llmUsed: record.llmUsed === true, llmError: record.llmError || null, pendingEdit: record.pendingEdit === true,
    file: record.file || '', preview: String(record.digest || '').replace(/\s+/g, ' ').slice(0, 160),
    compactionId: record.compactionId, replacementSeq: record.replacementSeq,
    children: Array.isArray(record.children) ? record.children : [],
    childCount: Array.isArray(record.children) ? record.children.length : 0,
    leafCount: record.leafCount || null,
    contentFrom: record.contentFrom || record.at, contentTo: record.contentTo || record.at,
    contentTimeEstimated: record.contentTimeEstimated === true,
    editableUntil: lock.editableUntil, editLocked: lock.editLocked, remainingMs: lock.remainingMs,
    editWindowHours: editWindowHoursFor(record, actorName), triggerLabel: triggerLabel(record.trigger),
    aiEditableUntil: aiLock.editableUntil, aiEditLocked: aiLock.editLocked, aiRemainingMs: aiLock.remainingMs,
    userEditableUntil: userLock.editableUntil, userEditLocked: userLock.editLocked, userRemainingMs: userLock.remainingMs,
  }
  if (full) {
    base.digest = record.digest
    base.originalDigest = record.originalDigest
  }
  return base
}
function editRecord(ctx, { id, digest, feedback, actor }) {
  const hist = loadHistory()
  const record = hist.records.find((r) => r.id === id)
  if (!record) throw new Error('找不到这条压缩记录')
  if (typeof digest !== 'string' || digest.trim() === '') throw new Error('记忆内容不能为空')
  const actorName = actor === 'ai' ? 'ai' : 'user'
  const lock = editLockOf(record, actorName)
  if (lock.editLocked) {
    const when = new Date(lock.editableUntil).toLocaleString('zh-CN', { hour12: false })
    const kind = recordKind(record)
    const rule = kind === 'compression'
      ? (actorName === 'ai' ? 'AI 改普通压缩最多 6 小时' : '用户改普通压缩最多 96 小时')
      : (kind === 'recompress' ? '重压只能改 5 小时' : '补记只能改 5 小时')
    throw new Error('已经过了可修改时间：' + rule + '（锁于 ' + when + '），只能查看')
  }
  const nextDigest = digest.trim()
  const oldDigest = record.digest
  const changed = nextDigest !== oldDigest
  if (changed) {
    record.digest = nextDigest
    record.edited = true
    record.editCount = (record.editCount || 0) + 1
    record.editedAt = nowIso()
    record.lastEditedBy = actorName
    const ex = loadExamples()
    ex.push({ at: record.editedAt, recordId: record.id, before: oldDigest, after: nextDigest, feedback: typeof feedback === 'string' ? feedback : (record.feedback || ''), by: actorName })
    saveExamples(ex)
  }
  if (typeof feedback === 'string' && feedback.trim() !== '') record.feedback = feedback.trim()
  if (changed || typeof feedback === 'string') {
    if (recordKind(record) === 'compression') {
      const wb = applyCheckpointEdit(ctx, record)
      if (wb.writtenBack) record.pendingEdit = false
      else if (wb.dropPending) record.pendingEdit = false
      else if (wb.keepPending) record.pendingEdit = true
      record.lastWriteNote = wb.note
    } else if (recordKind(record) === 'recompress') {
      record.pendingEdit = false
      record.lastWriteNote = '重压层只存在管家档案里，不改当前会话（原压缩层不动）'
    } else {
      record.pendingEdit = false
      record.lastWriteNote = '补记只存在时间线档案里，不写回当时的会话'
    }
  }
  saveHistory(hist)
  writeRecordFiles(record)
  return { record: publicRecord(record, true, actorName), changed, writeback: record.lastWriteNote || '', editLocked: false }
}
function applyPendingEdits(ctx) {
  const hist = loadHistory()
  let touched = false
  for (const record of hist.records) {
    if (!record.pendingEdit) continue
    if (recordKind(record) !== 'compression') { record.pendingEdit = false; touched = true; continue }
    const agent = findAgent(ctx, record.sessionId)
    if (!agent) continue
    const wb = applyCheckpointEdit(ctx, record)
    if (wb.writtenBack || wb.dropPending) {
      record.pendingEdit = false
      touched = true
      trace('pending-edit-applied', record.id, wb.writtenBack ? 'written' : 'dropped')
    }
  }
  if (touched) saveHistory(hist)
}

// ---------- 层级重压 ----------
const hydrationAttempted = new Set()
function hydrateLegacyContentTimes(ctx, hist) {
  let changed = false
  for (const record of hist.records) {
    if (recordKind(record) !== 'compression' || record.contentTimeEstimated !== true) continue
    if (hydrationAttempted.has(record.id)) continue
    const agent = findAgent(ctx, record.sessionId)
    if (!agent || !agent.session) continue
    hydrationAttempted.add(record.id)
    let seqs = []
    if (record.sourceFile) {
      try { seqs = seqsFromSourceText(fs.readFileSync(record.sourceFile, 'utf8')) } catch {}
    }
    if (seqs.length === 0 && record.span) {
      const a = Math.min(Number(record.span.start), Number(record.span.end))
      const b = Math.max(Number(record.span.start), Number(record.span.end))
      if (Number.isFinite(a) && Number.isFinite(b) && b >= a && b - a < 5000) {
        for (let seq = a; seq <= b; seq += 1) seqs.push(seq)
      }
    }
    const times = contentTimesFromSeqs(agent.session, seqs)
    if (times) {
      record.contentFrom = times.from
      record.contentTo = times.to
      record.contentTimeEstimated = false
      changed = true
      trace('content-time-hydrated', record.id, times.from, times.to)
    }
  }
  return changed
}
function compareByContent(a, b) {
  return (Date.parse(a.contentFrom || a.at) || 0) - (Date.parse(b.contentFrom || b.at) || 0) ||
    (Date.parse(a.contentTo || a.at) || 0) - (Date.parse(b.contentTo || b.at) || 0) ||
    (Date.parse(a.at) || 0) - (Date.parse(b.at) || 0) ||
    String(a.id).localeCompare(String(b.id))
}
function parentIdSetOfHist(hist) {
  const parents = new Set()
  for (const r of hist.records || []) {
    if (recordKind(r) !== 'recompress') continue
    for (const id of r.children || []) parents.add(id)
  }
  return parents
}
function orderedSegmentsForSession(hist, sessionId) {
  const parents = parentIdSetOfHist(hist)
  return hist.records
    .filter((r) => recordKind(r) === 'compression' && !parents.has(r.id) && (sessionId === undefined || (r.sessionId || '') === (sessionId || '')))
    .slice().sort(compareByContent)
}
function collectLeafSegments(record, map, seen, out) {
  const visited = seen || new Set()
  const result = out || []
  if (!record) return result
  const kind = recordKind(record)
  if (kind === 'compression') {
    if (!visited.has(record.id)) { visited.add(record.id); result.push(record) }
    return result
  }
  if (kind === 'recompress') {
    if (visited.has('node:' + record.id)) return result
    visited.add('node:' + record.id)
    for (const id of record.children || []) collectLeafSegments(map.get(id), map, visited, result)
  }
  return result
}
function leavesForRecord(record, hist) {
  const map = new Map(hist.records.map((r) => [r.id, r]))
  return collectLeafSegments(record, map).slice().sort(compareByContent)
}
function planRecompression(hist, ids) {
  if (!Array.isArray(ids) || ids.length === 0) throw new Error('先选要重压的段或节点')
  if (ids.some((x) => typeof x !== 'string' || x === '')) throw new Error('选中的段不合法')
  const unique = [...new Set(ids)]
  if (unique.length !== ids.length) throw new Error('同一次重压里不能重复选同一个节点')
  const map = new Map(hist.records.map((r) => [r.id, r]))
  const selected = ids.map((id) => map.get(id))
  if (selected.some((r) => !r)) throw new Error('选中的段里有一条已经找不到了')
  const parents = parentIdSetOfHist(hist)
  if (selected.some((r) => parents.has(r.id))) throw new Error('选中的内容已经被收进更上层的重压里了，时间线只留顶层，不能再重复选')
  const sessions = new Set(selected.map((r) => r.sessionId || ''))
  if (sessions.size > 1) throw new Error('重压不能混不同会话，只能在同一段上下文里选')
  const kinds = selected.map((r) => recordKind(r))
  const levels = selected.map((r) => recordLevel(r))
  let targetLevel
  if (kinds.every((k) => k === 'compression')) {
    if (selected.length > MAX_SELECT_SEGMENTS) throw new Error('重压一次最多只能选 14 段')
    const ordered = orderedSegmentsForSession(hist, selected[0].sessionId)
    const pos = selected.map((r) => ordered.findIndex((x) => x.id === r.id)).sort((a, b) => a - b)
    if (pos.some((p) => p < 0)) throw new Error('选中的段不在时间线里')
    if (pos[pos.length - 1] - pos[0] + 1 !== pos.length) throw new Error('重压要连续选：从某一段压到某一段，中间不能漏段')
    targetLevel = 1
  } else if (kinds.every((k) => k === 'recompress') && levels.every((l) => l === 1)) {
    if (selected.length < 2 || selected.length > MAX_SQUARE_CHILDREN) throw new Error('重压平方要选 2–3 个重压节点')
    targetLevel = 2
  } else if (kinds.every((k) => k === 'recompress') && levels.every((l) => l === 2)) {
    if (selected.length !== CUBE_CHILDREN) throw new Error('重压立方要正好选 2 个重压平方节点')
    targetLevel = 3
  } else if (kinds.every((k) => k === 'recompress') && levels.some((l) => l >= RECOMPRESS_MAX_LEVEL)) {
    throw new Error('重压立方已经封顶，不能再往上压了')
  } else {
    throw new Error('不能混合层级：重压只吃 1–14 段，重压平方只吃 2–3 个重压，重压立方只吃正好 2 个重压平方')
  }
  return { targetLevel, selected: selected.slice().sort(compareByContent) }
}

function srcDateLabel(record) {
  const from = Date.parse(record.contentFrom || record.at)
  const to = Date.parse(record.contentTo || record.at)
  const f = (ms) => Number.isFinite(ms) ? new Date(ms).toLocaleString('zh-CN', { hour12: false }) : String(record.contentFrom || record.at)
  if (!Number.isFinite(from) || !Number.isFinite(to) || Math.abs(to - from) < 60000) return f(Number.isFinite(to) ? to : from)
  return f(from) + ' ~ ' + f(to)
}
function buildRecompressSystem(cfg, examples, style, label, targetChars, sourceChars) {
  let system = String(style || '').trim()
  system += '\n\n【这次要做的事】\n你在把已经压缩过的记忆再做一次“' + label + '”。输入是一组已经整理过的记忆，请把它们合成一段更短的第一人称记忆，供以后继续和' + cfg.userName + '相处、干活。\n'
  system += '- 必须比输入的总字数短；我们只接受更短的版本，不会为了凑长度硬压。目标不超过 ' + targetChars + ' 字（输入共 ' + sourceChars + ' 字）。\n'
  system += '- 留住事实、约定、数字、文件路径、命令、还没解决的问题，也留住当时的感受和语气；不要编造材料里没有的东西。\n'
  system += '- 用第一人称“我”，像写给自己看的记忆。不要改成报告、条款、第三人称总结，不要“综上所述”“用户要求”这类公文腔。\n'
  system += '- 只输出整理好的记忆正文，不要解释你在做什么，不要加开场白或代码块。\n'
  const recent = examples.slice(-4)
  if (recent.length > 0) {
    system += '\n【' + cfg.userName + '以前改过我的压缩记忆，学对方留下的取舍和语气；只学风格，别照抄内容】\n'
    for (const ex of recent) {
      system += '\n---\n原来写成：\n' + String(ex.before || '').slice(0, 900) + '\n\n' + cfg.userName + '改成：\n' + String(ex.after || '').slice(0, 900) + '\n'
      if (ex.feedback) system += cfg.userName + '当时说：' + String(ex.feedback).slice(0, 240) + '\n'
    }
  }
  return system
}
function buildRecompressMaterial(selected) {
  const parts = []
  selected.forEach((r, i) => {
    parts.push('【第 ' + (i + 1) + ' 份 · ' + srcDateLabel(r) + ' · ' + levelLabel(r) + '】\n' + String(r.digest || '').trim())
  })
  return parts.join('\n\n---\n\n')
}
async function callRecompressModel(ctx, { provider, model, cfg, system, material, sessionId, targetChars }) {
  if (!provider || !model) throw new Error('找不到可用的模型路由')
  const llm = serviceOf(ctx, 'llm') || ctx.llm
  if (!llm || typeof llm.prepareCall !== 'function') throw new Error('没有可用的模型服务')
  const maxTokens = Math.min(4000, Math.max(Number(cfg.maxTokens) || 2200, Math.ceil(targetChars / 1.5)))
  const ac = new AbortController()
  const timer = setTimeout(() => ac.abort(), Math.max(5000, Number(cfg.timeoutMs) || 45000))
  try {
    const call = await llm.prepareCall({ provider, model, maxTokens }, ac.signal, (controls, modelInfo) => {
      let effort
      try {
        const efforts = modelInfo && modelInfo.reasoning && Array.isArray(modelInfo.reasoning.efforts) ? modelInfo.reasoning.efforts : []
        if (efforts.length > 0) effort = efforts[0].id
      } catch {}
      return { ...controls, maxTokens, ...(effort === undefined ? {} : { reasoningEffort: effort }) }
    })
    const mod = await import('@deepseek-ai/dsh-llm')
    const assembler = new mod.BlockAssembler()
    const messages = [{ role: 'user', content: [{ type: 'text', text: material }] }]
    const streamOptions = { ...call.config, messages, system, signal: ac.signal }
    if (sessionId) streamOptions.sessionId = sessionId
    for await (const chunk of call.stream(streamOptions)) assembler.push(chunk)
    const finish = assembler.finish
    if (finish && finish.kind !== 'stop' && finish.kind !== 'max-tokens') {
      throw new Error('模型没有正常收尾：' + (finish.failure?.message || finish.kind))
    }
    let out = ''
    for (const block of assembler.blocks()) {
      if (block && block.type === 'text' && typeof block.text === 'string') out += block.text
    }
    out = out.trim()
    if (out.startsWith(FENCE)) {
      const nl = out.indexOf('\n')
      out = nl === -1 ? '' : out.slice(nl + 1)
    }
    if (out.endsWith(FENCE)) out = out.slice(0, -3)
    out = out.replace(/^<context-(?:keeper|rescue)-checkpoint>\s*/i, '').replace(/\s*<\/context-(?:keeper|rescue)-checkpoint>$/i, '').trim()
    return out
  } finally {
    clearTimeout(timer)
  }
}
function mechanicalRecompress(selected) {
  const parts = selected.map((r) => String(r.digest || '').trim()).filter(Boolean)
  const sourceChars = parts.reduce((n, s) => n + s.length, 0)
  if (!parts.length || sourceChars < 80) return ''
  const joined = parts.join('\n')
  const target = Math.max(40, Math.min(6000, Math.floor(sourceChars * 0.5)))
  let cut = joined.slice(0, Math.max(1, target))
  const lastStop = Math.max(cut.lastIndexOf('。'), cut.lastIndexOf('！'), cut.lastIndexOf('？'), cut.lastIndexOf('\n'))
  if (lastStop >= Math.floor(cut.length * 0.55)) cut = cut.slice(0, lastStop + 1)
  cut = cut.trim() + '…'
  return cut.length < sourceChars ? cut : ''
}
function routeForRecompress(ctx, records) {
  const sid = records[0]?.sessionId || ''
  const live = findAgent(ctx, sid)
  if (live?.session) { const r = routeOf(live, live.session); if (r) return { provider: r.provider, model: r.model, sessionId: live.session.id } }
  for (const rec of records) if (rec.provider && rec.model) return { provider: rec.provider, model: rec.model, sessionId: sid || undefined }
  const main = mainAgents(ctx)[0]
  if (main?.session) { const r = routeOf(main, main.session); if (r) return { provider: r.provider, model: r.model, sessionId: main.session.id } }
  return null
}

async function recompressRecords(ctx, { ids, actor, cfg }) {
  const actorName = actor === 'ai' ? 'ai' : 'user'
  const hist0 = loadHistory()
  const plan = planRecompression(hist0, ids)
  const selected0 = plan.selected
  const state0 = loadState()
  if (state0.recompressUsed >= RECOMPRESS_LIMIT) throw new Error('21684 次重压已经用完了，不能再压了')
  const sourceChars = selected0.reduce((n, r) => n + String(r.digest || '').length, 0)
  if (sourceChars < 80) throw new Error('能压的内容太短了（不足 80 字），不压了，也不扣次数')
  const targetChars = Math.max(40, Math.min(Number(cfg.maxDigestChars) || 6000, Math.floor(sourceChars * 0.6), sourceChars - 1))
  const fingerprint = createHash('sha1').update(JSON.stringify(selected0.map((r) => [r.id, String(r.digest || ''), r.editCount || 0, r.editedAt || '', recordKind(r), recordLevel(r)]))).digest('hex')
  const route = routeForRecompress(ctx, selected0)
  let newDigest = ''
  let llmUsed = false
  let llmError = null
  if (cfg.styleMode !== 'mechanical') {
    try {
      if (!route) throw new Error('找不到可用的模型路由')
      const system = buildRecompressSystem(cfg, loadExamples(), loadStyle(), levelLabel({ kind: 'recompress', level: plan.targetLevel }), targetChars, sourceChars)
      const material = buildRecompressMaterial(selected0)
      newDigest = await callRecompressModel(ctx, { provider: route.provider, model: route.model, cfg, system, material, sessionId: route.sessionId, targetChars })
      llmUsed = true
    } catch (e) {
      llmError = KEEP_ERR(e)
      trace('recompress-llm-failed', plan.targetLevel, llmError)
      try { newDigest = mechanicalRecompress(selected0) } catch {}
    }
  } else {
    newDigest = mechanicalRecompress(selected0)
  }
  newDigest = String(newDigest || '').trim()
  if (!newDigest) throw new Error(llmError ? ('重压没成：' + llmError) : '没有可压的内容，不压了')
  if (newDigest.length < 30) throw new Error('压出来的摘要太短了（' + newDigest.length + ' 字），没有保存，也不扣次数')
  if (newDigest.length >= sourceChars) throw new Error('这次压完没有比原来短（' + newDigest.length + ' ≥ ' + sourceChars + ' 字），按规则停下，不保存也不扣次数')
  const hist = loadHistory()
  const map = new Map(hist.records.map((r) => [r.id, r]))
  const selectedNow = selected0.map((r) => map.get(r.id))
  if (selectedNow.some((r) => !r)) throw new Error('重压期间选中的记录被删掉了，取消这次重压')
  const fpNow = createHash('sha1').update(JSON.stringify(selectedNow.map((r) => [r.id, String(r.digest || ''), r.editCount || 0, r.editedAt || '', recordKind(r), recordLevel(r)]))).digest('hex')
  if (fpNow !== fingerprint) throw new Error('重压期间选中的内容被改过，取消这次重压，请重新来')
  const state = loadState()
  if (state.recompressUsed >= RECOMPRESS_LIMIT) throw new Error('21684 次重压已经用完了，不能再压了')
  const leafSeen = new Set()
  const leaves = collectLeafSegments(selectedNow[0], map, leafSeen)
  for (let i = 1; i < selectedNow.length; i += 1) collectLeafSegments(selectedNow[i], map, leafSeen, leaves)
  leaves.sort(compareByContent)
  if (!leaves.length) throw new Error('下面没有可以展开的段，重压取消')
  let contentFrom = leaves[0].contentFrom || leaves[0].at
  let contentTo = leaves[0].contentTo || leaves[0].at
  let estimated = leaves[0].contentTimeEstimated === true
  for (const leaf of leaves) {
    const from = leaf.contentFrom || leaf.at
    const to = leaf.contentTo || leaf.at
    if (Date.parse(from) < Date.parse(contentFrom)) contentFrom = from
    if (Date.parse(to) > Date.parse(contentTo)) contentTo = to
    if (leaf.contentTimeEstimated === true) estimated = true
  }
  const createdAt = nowIso()
  const sessionId = selectedNow[0].sessionId || ''
  const live = findAgent(ctx, sessionId)
  const record = {
    id: newRecordId(hist),
    at: createdAt,
    createdAt,
    kind: 'recompress',
    level: plan.targetLevel,
    children: selectedNow.map((r) => r.id),
    leafCount: leaves.length,
    sessionId,
    sessionTitle: selectedNow[0].sessionTitle || String(live?.session?.title || live?.session?.meta?.title || live?.title || ''),
    trigger: actorName === 'ai' ? 'tool' : 'manual',
    contentFrom,
    contentTo,
    contentTimeEstimated: estimated,
    beforeChars: sourceChars,
    afterChars: newDigest.length,
    provider: route?.provider || null,
    model: route?.model || null,
    digest: newDigest,
    originalDigest: '',
    edited: false,
    editCount: 0,
    editedAt: null,
    feedback: '',
    llmUsed,
    llmError,
    pendingEdit: false,
    recompressedBy: actorName,
  }
  hist.records.unshift(record)
  saveHistory(hist)
  state.recompressUsed += 1
  saveState(state)
  writeRecordFiles(record)
  trace('recompressed', record.id, 'level=' + record.level, 'children=' + record.children.length, 'leaves=' + leaves.length, newDigest.length + '/' + sourceChars, llmUsed ? 'llm' : 'mechanical', actorName)
  return { ok: true, record: publicRecord(record, true, actorName), recompressUsed: state.recompressUsed, recompressRemaining: RECOMPRESS_LIMIT - state.recompressUsed }
}
function addNote(ctx, { sessionId, time, digest }) {
  if (typeof digest !== 'string' || digest.trim() === '') throw new Error('补记的内容不能为空')
  const when = normalizeTime(time)
  if (!when) throw new Error('补记的时间不对')
  if (Date.parse(when) > Date.now() + 60 * 1000) throw new Error('补记不能写在未来，选一个已经过去的时间')
  const state = loadState()
  if (state.notesUsed >= NOTE_LIMIT) throw new Error('96 次补记已经用完了')
  const hist = loadHistory()
  let sid = typeof sessionId === 'string' ? sessionId : ''
  if (!sid) { const a = mainAgents(ctx)[0]; sid = a ? (a.session?.id || a.id || '') : '' }
  const agent = findAgent(ctx, sid)
  const createdAt = nowIso()
  const record = {
    id: newRecordId(hist),
    at: createdAt,
    createdAt,
    kind: 'note',
    level: 0,
    children: [],
    sessionId: sid,
    sessionTitle: String(agent?.session?.title || agent?.session?.meta?.title || agent?.title || ''),
    trigger: 'manual',
    contentFrom: when,
    contentTo: when,
    contentTimeEstimated: false,
    digest: digest.trim(),
    originalDigest: '',
    edited: false,
    editCount: 0,
    editedAt: null,
    feedback: '',
    llmUsed: false,
    llmError: null,
    pendingEdit: false,
    addedBy: 'user',
  }
  hist.records.unshift(record)
  saveHistory(hist)
  state.notesUsed += 1
  saveState(state)
  writeRecordFiles(record)
  trace('note-added', record.id, 'notesUsed=' + state.notesUsed, record.contentFrom)
  return { ok: true, record: publicRecord(record, true), notesUsed: state.notesUsed, notesRemaining: NOTE_LIMIT - state.notesUsed }
}

// ---------- 查看 ----------
async function measureSessionInfo(ctx, sessionId, cfg, withPlan) {
  const agent = findAgent(ctx, sessionId)
  if (!agent || !agent.session) return { sessionId: sessionId || '', live: false }
  const session = agent.session
  let measurement
  try { measurement = measure(ctx, session) } catch { measurement = { totalTokens: 0, nodes: [] } }
  let windowTokens = 196608
  try { windowTokens = (await windowFor(ctx, agent, session, cfg)).windowTokens } catch {}
  let foldable = false
  let foldNodes = 0
  let foldTokens = 0
  if (withPlan !== false) {
    try {
      if (!hasOpenCompactionTransaction(eventsOf(session))) {
        const p = planFor(session, measurement, windowTokens, cfg)
        if (p) { foldable = true; foldNodes = p.shadowedSeqs.length; foldTokens = p.shadowedTokenCount }
      }
    } catch {}
  } else {
    foldable = null
    foldNodes = null
    foldTokens = null
  }
  return {
    sessionId: session.id || sessionId || '',
    live: true,
    turnOpen: isTurnOpen(session),
    tokens: measurement.totalTokens,
    windowTokens,
    occupancy: windowTokens > 0 ? measurement.totalTokens / windowTokens : 0,
    foldable,
    foldNodes,
    foldTokens,
    route: routeOf(agent, session),
  }
}

function dueSlots(times, now) {
  const date = localDateKey(now)
  const state = loadState()
  const out = []
  for (const t of times) {
    const [hh, mm] = t.split(':').map(Number)
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0, 0)
    if (at.getTime() <= now.getTime() && !state.done[date + ' ' + t]) out.push({ at, time: t, key: date + ' ' + t })
  }
  return out
}
function computeNextRun(times, now) {
  let best = null
  for (const t of times) {
    const [hh, mm] = t.split(':').map(Number)
    for (let add = 0; add < 2; add += 1) {
      const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + add, hh, mm, 0, 0)
      if (at.getTime() > now.getTime() + 1000) {
        if (!best || at.getTime() < best.at.getTime()) best = { at, time: t }
      }
    }
  }
  if (!best) return null
  return {
    at: best.at.toISOString(),
    label: (best.at.getDate() === now.getDate() && best.at.getMonth() === now.getMonth() ? '今天 ' : '明天 ') + best.time,
    time: best.time,
  }
}

// ---------- HTTP ----------
function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = ''
    req.on('data', (c) => {
      data += c
      if (data.length > 2 * 1024 * 1024) { reject(new Error('请求太大')); req.destroy() }
    })
    req.on('end', () => {
      if (!data.trim()) return resolve({})
      try { resolve(JSON.parse(data)) } catch { reject(new Error('JSON 格式不对')) }
    })
    req.on('error', reject)
  })
}
// 这个面板只该被本机的 DSH 页面调用：只把 CORS 开给 loopback 来源。
// 口令每次启动随机生成，由 /api/handshake 交给本机页面；本机上的其他进程仍能读到数据目录，
// 所以真正敏感的信息靠 ~/.dsh 的目录权限保护，不要把这个端口暴露到别的机器。
function originAllowed(req) {
  const origin = req.headers.origin
  if (!origin) return true
  try {
    const u = new URL(origin)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false
    const host = u.hostname.toLowerCase()
    return host === '127.0.0.1' || host === 'localhost' || host === '[::1]' || host === '::1'
  } catch { return false }
}
function corsHeaders(req) {
  const origin = req.headers.origin
  if (origin && originAllowed(req)) return { 'access-control-allow-origin': origin, vary: 'Origin' }
  return {}
}
function sendJson(req, res, code, value) {
  const body = JSON.stringify(value)
  res.writeHead(code, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...corsHeaders(req),
  })
  res.end(body)
}
function makeHandler(ctx, runtime) {
  return async (req, res) => {
    try {
      const u = new URL(req.url || '/', 'http://127.0.0.1')
      if (req.headers.origin && !originAllowed(req)) return sendJson(req, res, 403, { ok: false, error: '只允许本机页面调用管家' })
      if (req.method === 'OPTIONS') {
        res.writeHead(204, {
          ...corsHeaders(req),
          'access-control-allow-headers': 'content-type, x-keeper-token',
          'access-control-allow-methods': 'GET,POST,OPTIONS',
          'access-control-max-age': '600',
        })
        return res.end()
      }
      if (!u.pathname.startsWith('/api/')) return sendJson(req, res, 404, { ok: false, error: '没有这个地址' })
      if (u.pathname === '/api/handshake' && req.method === 'GET') return sendJson(req, res, 200, { ok: true, token: TOKEN })
      if (req.headers['x-keeper-token'] !== TOKEN) return sendJson(req, res, 403, { ok: false, error: '没有口令' })
      const cfg = loadConfigFile()

      if (u.pathname === '/api/state' && req.method === 'GET') {
        const sessionId = u.searchParams.get('sessionId') || ''
        const hist = loadHistory()
        try { if (hydrateLegacyContentTimes(ctx, hist)) saveHistory(hist) } catch {}
        const state = loadState()
        const current = sessionId ? await measureSessionInfo(ctx, sessionId, cfg, false) : { live: false, sessionId }
        const due = dueSlots(cfg.times, new Date())
        const apiUsage = apiUsageSeries(runtime.apiUsage, Date.now())
        return sendJson(req, res, 200, {
          ok: true,
          enabled: cfg.enabled,
          times: cfg.times,
          styleMode: cfg.styleMode,
          thresholdEnabled: cfg.thresholdEnabled,
          thresholdRatio: cfg.thresholdRatio,
          port: cfg.port,
          now: nowIso(),
          running: runtime.running,
          due: due.map((d) => d.time),
          nextRun: computeNextRun(cfg.times, new Date()),
          lastRun: state.lastRun || null,
          lastSkip: runtime.lastSkip || null,
          current,
          records: hist.records.map((r) => publicRecord(r, false)),
          recompressUsed: state.recompressUsed,
          recompressLimit: RECOMPRESS_LIMIT,
          recompressRemaining: Math.max(0, RECOMPRESS_LIMIT - state.recompressUsed),
          notesUsed: state.notesUsed,
          notesLimit: NOTE_LIMIT,
          notesRemaining: Math.max(0, NOTE_LIMIT - state.notesUsed),
          editWindows: { normalAiHours: NORMAL_AI_EDIT_HOURS, normalUserHours: NORMAL_USER_EDIT_HOURS, recompressHours: RECOMPRESS_EDIT_HOURS, noteHours: NOTE_EDIT_HOURS },
          apiUsage,
          examples: loadExamples().length,
          style: loadStyle(),
        })
      }
      if (u.pathname === '/api/record' && req.method === 'GET') {
        const id = u.searchParams.get('id') || ''
        const hist = loadHistory()
        const record = hist.records.find((r) => r.id === id)
        if (!record) return sendJson(req, res, 404, { ok: false, error: '找不到这条记录' })
        let source = ''
        if (record.sourceFile) {
          try { source = fs.readFileSync(record.sourceFile, 'utf8') } catch {}
        }
        let leaves = null
        if (recordKind(record) === 'recompress') {
          leaves = leavesForRecord(record, hist).map((r) => publicRecord(r, true))
        }
        return sendJson(req, res, 200, { ok: true, record: publicRecord(record, true), source: source.slice(0, 40000), leaves })
      }
      if (u.pathname === '/api/compress' && req.method === 'POST') {
        if (runtime.running) return sendJson(req, res, 409, { ok: false, error: '正在压，稍等一下' })
        const body = await readBody(req)
        let sessionId = typeof body.sessionId === 'string' ? body.sessionId : ''
        if (!sessionId) {
          const a = mainAgents(ctx)[0]
          sessionId = a ? (a.session?.id || a.id) : ''
        }
        const agent = findAgent(ctx, sessionId)
        if (!agent || !agent.session) return sendJson(req, res, 404, { ok: false, error: '当前会话没有开着，压不了' })
        runtime.running = true
        try {
          const result = await compressAgent(ctx, agent, { cfg, trigger: 'manual' })
          runtime.lastSkip = result.ok ? null : (result.skipped || result.error || null)
          return sendJson(req, res, 200, { ok: true, ...result })
        } finally {
          runtime.running = false
        }
      }
      if (u.pathname === '/api/record' && req.method === 'POST') {
        const body = await readBody(req)
        try {
          const out = editRecord(ctx, { id: body.id, digest: body.digest, feedback: typeof body.feedback === 'string' ? body.feedback : undefined, actor: 'user' })
          return sendJson(req, res, 200, { ok: true, ...out })
        } catch (e) {
          return sendJson(req, res, 400, { ok: false, error: KEEP_ERR(e) })
        }
      }
      if (u.pathname === '/api/recompress' && req.method === 'POST') {
        if (runtime.running) return sendJson(req, res, 409, { ok: false, error: '正在压，稍等一下' })
        const body = await readBody(req)
        runtime.running = true
        try {
          const out = await recompressRecords(ctx, { ids: body.ids, actor: 'user', cfg })
          return sendJson(req, res, 200, out)
        } catch (e) {
          trace('recompress-failed', KEEP_ERR(e))
          return sendJson(req, res, 400, { ok: false, error: KEEP_ERR(e) })
        } finally {
          runtime.running = false
        }
      }
      if (u.pathname === '/api/note' && req.method === 'POST') {
        const body = await readBody(req)
        try {
          const out = addNote(ctx, { sessionId: body.sessionId, time: body.time, digest: body.digest })
          return sendJson(req, res, 200, out)
        } catch (e) {
          return sendJson(req, res, 400, { ok: false, error: KEEP_ERR(e) })
        }
      }
      if (u.pathname === '/api/config' && req.method === 'POST') {
        const body = await readBody(req)
        const patch = {}
        if (typeof body.enabled === 'boolean') patch.enabled = body.enabled
        if (Array.isArray(body.times)) patch.times = body.times
        if (typeof body.styleMode === 'string' && ['llm', 'mechanical'].includes(body.styleMode)) patch.styleMode = body.styleMode
        if (typeof body.thresholdEnabled === 'boolean') patch.thresholdEnabled = body.thresholdEnabled
        if (body.thresholdRatio !== undefined) patch.thresholdRatio = body.thresholdRatio
        if (typeof body.assistantName === 'string') patch.assistantName = body.assistantName
        if (typeof body.userName === 'string') patch.userName = body.userName
        try {
          const next = saveConfigFile(patch)
          return sendJson(req, res, 200, { ok: true, enabled: next.enabled, times: next.times, styleMode: next.styleMode, thresholdEnabled: next.thresholdEnabled, thresholdRatio: next.thresholdRatio, assistantName: next.assistantName, userName: next.userName })
        } catch (e) {
          return sendJson(req, res, 400, { ok: false, error: KEEP_ERR(e) })
        }
      }
      if (u.pathname === '/api/style' && req.method === 'POST') {
        const body = await readBody(req)
        if (typeof body.style !== 'string') return sendJson(req, res, 400, { ok: false, error: '缺少文风内容' })
        ensureDir()
        writeAtomic(STYLE_PATH, body.style.trim() + '\n')
        return sendJson(req, res, 200, { ok: true })
      }
      return sendJson(req, res, 404, { ok: false, error: '没有这个地址' })
    } catch (e) {
      trace('http-error', KEEP_ERR(e))
      try { sendJson(req, res, 500, { ok: false, error: KEEP_ERR(e) }) } catch {}
    }
  }
}

// ---------- 工具 ----------
function registerKeeperTool(ctx, runtime) {
  const tools = serviceOf(ctx, 'tools')
  if (!tools || typeof tools.register !== 'function') { trace('tool-register-unavailable', !!tools, typeof tools?.register); return }
  const respond = (value) => toLossless(value)
  tools.register({
    name: 'context_keeper',
    description: '上下文管家：定时/到量压缩、打开/修改压缩记忆、层级重压、查看被压缩的段。action: status | fold | list | get | edit | recompress | config | style。edit 需要 id + digest（可选 feedback）；普通压缩 AI 最多 6 小时 / 用户最多 96 小时可改，重压和补记只有 5 小时。recompress 需要 ids，按层级自动判断：1–14 个连续正常压缩段→重压，2–3 个重压→重压平方，正好 2 个重压平方→重压立方；被收进重压的节点不能再重复选。config 可给 times["HH:MM"], enabled, thresholdEnabled, thresholdRatio, styleMode, assistantName, userName；style 给 style 全文。',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['status', 'fold', 'list', 'get', 'edit', 'recompress', 'config', 'style'] },
        id: { type: 'string', description: '压缩记录 id' },
        ids: { type: 'array', items: { type: 'string' }, description: '重压要选的记录 id 列表' },
        digest: { type: 'string', description: '编辑后的记忆正文' },
        feedback: { type: 'string', description: '这次哪里不像我' },
        times: { type: 'array', items: { type: 'string' }, description: '每日自动压缩时间 HH:MM' },
        enabled: { type: 'boolean' },
        thresholdEnabled: { type: 'boolean', description: '是否到量自动压' },
        thresholdRatio: { type: 'number', description: '占用达到这个比例时自动压，0.1–0.88' },
        styleMode: { type: 'string', enum: ['llm', 'mechanical'] },
        style: { type: 'string', description: '文风档案全文' },
        assistantName: { type: 'string', description: '记忆里助手的自称（1–40 字）' },
        userName: { type: 'string', description: '记忆里对用户的称呼（1–40 字）' },
      },
      required: ['action'],
      additionalProperties: false,
    },
    output: { schema: { type: 'object', additionalProperties: true }, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }] },
    async execute(args, exec) {
      const a = args && typeof args === 'object' ? args : {}
      const cfg = loadConfigFile()
      try {
        if (a.action === 'status') {
          const agent = exec?.agent || exec?.context?.agent
          const sid = agent?.session?.id || ''
          const info = sid ? await measureSessionInfo(ctx, sid, cfg) : { live: false }
          const state = loadState()
          return respond({ ok: true, times: cfg.times, enabled: cfg.enabled, thresholdEnabled: cfg.thresholdEnabled, thresholdRatio: cfg.thresholdRatio, nextRun: computeNextRun(cfg.times, new Date()), current: info, records: loadHistory().records.length, recompressUsed: state.recompressUsed, recompressLimit: RECOMPRESS_LIMIT, recompressRemaining: Math.max(0, RECOMPRESS_LIMIT - state.recompressUsed), notesUsed: state.notesUsed, notesLimit: NOTE_LIMIT, notesRemaining: Math.max(0, NOTE_LIMIT - state.notesUsed), examples: loadExamples().length, running: runtime.running })
        }
        if (a.action === 'fold') {
          const agent = exec?.agent || exec?.context?.agent
          if (!agent || !agent.session) return respond({ ok: false, error: '当前没有会话' })
          const result = await compressAgent(ctx, agent, { cfg, trigger: 'tool' })
          runtime.lastSkip = result.ok ? null : (result.skipped || result.error || null)
          return respond({ ok: result.ok === true, ...result })
        }
        if (a.action === 'list') {
          const hist = loadHistory()
          return respond({ ok: true, records: hist.records.slice(0, 20).map((r) => publicRecord(r, false, 'ai')) })
        }
        if (a.action === 'get') {
          const hist = loadHistory()
          const record = hist.records.find((r) => r.id === a.id)
          if (!record) return respond({ ok: false, error: '找不到这条记录' })
          let leaves = null
          if (recordKind(record) === 'recompress') leaves = leavesForRecord(record, hist).map((r) => publicRecord(r, true, 'ai'))
          return respond({ ok: true, record: publicRecord(record, true, 'ai'), leaves })
        }
        if (a.action === 'edit') {
          const out = editRecord(ctx, { id: a.id, digest: a.digest, feedback: a.feedback, actor: 'ai' })
          return respond({ ok: true, ...out })
        }
        if (a.action === 'recompress') {
          if (runtime.running) return respond({ ok: false, error: '正在压，稍等一下' })
          runtime.running = true
          try {
            const out = await recompressRecords(ctx, { ids: a.ids, actor: 'ai', cfg })
            return respond({ ok: true, ...out })
          } finally {
            runtime.running = false
          }
        }
        if (a.action === 'config') {
          const patch = {}
          if (Array.isArray(a.times)) patch.times = a.times
          if (typeof a.enabled === 'boolean') patch.enabled = a.enabled
          if (typeof a.styleMode === 'string') patch.styleMode = a.styleMode
          if (typeof a.thresholdEnabled === 'boolean') patch.thresholdEnabled = a.thresholdEnabled
          if (a.thresholdRatio !== undefined) patch.thresholdRatio = a.thresholdRatio
          if (typeof a.assistantName === 'string') patch.assistantName = a.assistantName
          if (typeof a.userName === 'string') patch.userName = a.userName
          const next = saveConfigFile(patch)
          return respond({ ok: true, enabled: next.enabled, times: next.times, styleMode: next.styleMode, thresholdEnabled: next.thresholdEnabled, thresholdRatio: next.thresholdRatio, assistantName: next.assistantName, userName: next.userName, nextRun: computeNextRun(next.times, new Date()) })
        }
        if (a.action === 'style') {
          if (typeof a.style !== 'string') return respond({ ok: false, error: '缺少 style' })
          ensureDir()
          writeAtomic(STYLE_PATH, a.style.trim() + '\n')
          return respond({ ok: true })
        }
        return respond({ ok: false, error: '不认识的 action：' + String(a.action) })
      } catch (e) {
        return respond({ ok: false, error: KEEP_ERR(e) })
      }
    },
  })
  trace('tool-registered', 'context_keeper')
}

// ---------- 定时 ----------
async function occupancyOf(ctx, agent, cfg) {
  const session = agent && agent.session
  if (!session) return null
  const measurement = measure(ctx, session)
  const w = await windowFor(ctx, agent, session, cfg)
  const windowTokens = Number(w && w.windowTokens) || 0
  return {
    sessionId: session.id || agent.id || '',
    tokens: measurement.totalTokens || 0,
    windowTokens,
    occupancy: windowTokens > 0 ? (measurement.totalTokens || 0) / windowTokens : 0,
  }
}
export function apply(ctx, rawConfig) {
  const runtime = { running: false, lastSkip: null, stopped: false, apiUsage: loadApiUsage(), apiDirty: false }
  ensureDir()
  loadConfigFile()
  loadStyle()
  trace('apply enter')
  try { registerKeeperTool(ctx, runtime) } catch (e) { trace('tool-register-failed', KEEP_ERR(e)) }
  installApiCounter(ctx, runtime)
  setTimeout(() => { try { backfillApiFromLiveSessions(ctx, runtime) } catch {} }, 1800)

  const cfg0 = loadConfigFile()
  const handler = makeHandler(ctx, runtime)
  let server = null
  try {
    server = http.createServer(handler)
    server.on('error', (e) => trace('server-error', KEEP_ERR(e)))
    server.listen(cfg0.port, '127.0.0.1', () => trace('http listening', cfg0.port))
  } catch (e) { trace('server-start-failed', KEEP_ERR(e)) }

  // 到量兜底：长工具链里在每步请求发出前检查；回合结束时由 tick 负责
  try {
    ctx.on('agent/pre-step', async (payload, next) => {
      try {
        const agent = payload && payload.agent
        const session = agent && agent.session
        if (!session || payload?.signal?.aborted || runtime.running) return next()
        if (session.header?.origin === 'subagent') return next()
        const cfg = loadConfigFile()
        if (!cfg.thresholdEnabled) return next()
        const state = loadState()
        const sid = session.id || agent.id || ''
        const last = state.thresholdAt && state.thresholdAt[sid] ? Number(state.thresholdAt[sid]) : 0
        if (Date.now() - last < THRESHOLD_COOLDOWN_MS) return next()
        if (hasOpenCompactionTransaction(eventsOf(session))) return next()
        const occ = await occupancyOf(ctx, agent, cfg)
        if (!occ || occ.occupancy < cfg.thresholdRatio) return next()
        if (!state.thresholdAt) state.thresholdAt = {}
        state.thresholdAt[sid] = Date.now()
        runtime.running = true
        saveState(state)
        try {
          const fastCfg = { ...cfg, timeoutMs: Math.min(Number(cfg.timeoutMs) || 45000, 15000) }
          const r = await compressAgent(ctx, agent, { cfg: fastCfg, trigger: 'threshold' })
          if (r.ok) {
            runtime.lastSkip = null
            trace('threshold-pre-step', r.recordId, r.beforeTokens + '->' + r.afterTokens, 'occ=' + occ.occupancy.toFixed(3))
          } else {
            runtime.lastSkip = r.error || r.skipped || null
            trace('threshold-pre-step-skip', r.error || r.skipped || 'skip')
          }
        } finally {
          runtime.running = false
        }
      } catch (e) {
        trace('threshold-pre-step-failed', KEEP_ERR(e))
      }
      return next()
    })
  } catch (e) { trace('threshold-hook-failed', KEEP_ERR(e)) }

  async function tick() {
    if (runtime.stopped) return
    const cfg = loadConfigFile()
    const now = new Date()
    const state = loadState()
    const today = localDateKey(now)
    for (const key of Object.keys(state.done)) {
      if (!key.startsWith(today + ' ')) delete state.done[key]
    }
    if (state.thresholdAt && typeof state.thresholdAt === 'object') {
      for (const [sid, at] of Object.entries(state.thresholdAt)) {
        if (!Number.isFinite(Number(at)) || Date.now() - Number(at) > 24 * 60 * 60 * 1000) delete state.thresholdAt[sid]
      }
    }
    try { applyPendingEdits(ctx) } catch (e) { trace('pending-tick-failed', KEEP_ERR(e)) }
    if (runtime.running) return
    // 到点压缩
    if (cfg.enabled) {
      const due = dueSlots(cfg.times, now)
      if (due.length > 0) {
        if (state.retryAfter && Date.now() < state.retryAfter) { saveState(state); return }
        const agents = mainAgents(ctx)
        const ready = agents.filter((a) => a.session && !isTurnOpen(a.session))
        if (ready.length === 0) {
          runtime.lastSkip = agents.length === 0 ? '现在没有开着的会话，等着' : '正在聊天，等这一轮结束再压'
          saveState(state)
          return
        }
        runtime.running = true
        let anyError = false
        try {
          for (const agent of ready) {
            try {
              const r = await compressAgent(ctx, agent, { cfg, trigger: 'auto' })
              if (r.ok) {
                runtime.lastSkip = null
                trace('auto-compressed', r.recordId, r.beforeTokens + '->' + r.afterTokens)
              } else if (r.error) {
                anyError = true
                trace('auto-failed', r.error)
                runtime.lastSkip = r.error
              } else {
                runtime.lastSkip = r.skipped || null
              }
            } catch (e) {
              anyError = true
              trace('auto-threw', KEEP_ERR(e))
              runtime.lastSkip = KEEP_ERR(e)
            }
          }
          if (anyError) {
            state.retryAfter = Date.now() + 120000
          } else {
            for (const d of due) state.done[d.key] = nowIso()
            state.retryAfter = 0
            state.lastRun = { at: nowIso(), slots: due.map((d) => d.time), skip: runtime.lastSkip || null }
          }
        } finally {
          runtime.running = false
          saveState(state)
        }
        return
      }
    }
    // 到量压缩：回合结束、空闲时检查
    if (!cfg.thresholdEnabled) { saveState(state); return }
    if (state.retryAfter && Date.now() < state.retryAfter) { saveState(state); return }
    const ready = mainAgents(ctx).filter((a) => a.session && !isTurnOpen(a.session))
    if (ready.length === 0) { saveState(state); return }
    for (const agent of ready) {
      if (runtime.running) break
      const sid = agent.session?.id || agent.id || ''
      const last = state.thresholdAt && state.thresholdAt[sid] ? Number(state.thresholdAt[sid]) : 0
      if (Date.now() - last < THRESHOLD_COOLDOWN_MS) continue
      let occ = null
      try { occ = await occupancyOf(ctx, agent, cfg) } catch (e) { trace('threshold-measure-failed', KEEP_ERR(e)); continue }
      if (!occ || occ.occupancy < cfg.thresholdRatio) continue
      if (!state.thresholdAt) state.thresholdAt = {}
      state.thresholdAt[sid] = Date.now()
      runtime.running = true
      saveState(state)
      try {
        const r = await compressAgent(ctx, agent, { cfg, trigger: 'threshold' })
        if (r.ok) {
          runtime.lastSkip = null
          trace('threshold-compressed', r.recordId, r.beforeTokens + '->' + r.afterTokens, 'occ=' + occ.occupancy.toFixed(3))
        } else if (r.error) {
          runtime.lastSkip = r.error
          trace('threshold-failed', r.error)
        } else {
          runtime.lastSkip = r.skipped || null
        }
      } catch (e) {
        runtime.lastSkip = KEEP_ERR(e)
        trace('threshold-threw', KEEP_ERR(e))
      } finally {
        runtime.running = false
      }
    }
    saveState(state)
  }

  let timer = null
  let apiFlushTimer = null
  try {
    timer = setInterval(() => { tick().catch((e) => trace('tick-failed', KEEP_ERR(e))) }, 15000)
    setTimeout(() => { tick().catch((e) => trace('tick-failed', KEEP_ERR(e))) }, 4000)
    apiFlushTimer = setInterval(() => {
      if (runtime.apiDirty) {
        try { saveApiUsage(runtime.apiUsage); runtime.apiDirty = false } catch {}
      }
    }, 8000)
  } catch (e) { trace('timer-failed', KEEP_ERR(e)) }

  const cleanup = () => {
    runtime.stopped = true
    if (timer) clearInterval(timer)
    if (apiFlushTimer) clearInterval(apiFlushTimer)
    if (runtime.apiUsage) { try { saveApiUsage(runtime.apiUsage); runtime.apiDirty = false } catch {} }
    try { server?.close() } catch {}
    trace('apply dispose')
  }
  if (typeof ctx.effect === 'function') {
    try { ctx.effect(() => cleanup, 'context-keeper: server and timer') } catch { ctx.on?.('dispose', cleanup) }
  } else if (typeof ctx.on === 'function') {
    ctx.on('dispose', cleanup)
  }
}
