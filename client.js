// SPDX-License-Identifier: MIT
window.__ModuleLoader__.load({
  id: 'dsh-context-diary',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useRef, useCallback } = React

    const API = 'http://127.0.0.1:61827'
    let keeperToken = ''
    const STYLE_ID = 'dsh-context-keeper-style'

    const CSS = [
      '.ck-pill{display:inline-flex;align-items:center;gap:6px;min-width:0}',
      '.ck-pill-note{max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-tertiary,#7a828c);font-size:12px}',
      '.ck-pill-btn{display:inline-flex;align-items:center;gap:5px;height:30px;padding:0 10px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.28));border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary,#5b6470);font:inherit;font-size:12px;line-height:1;cursor:pointer;transition:background .15s}',
      '.ck-pill-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1))}',
      '.ck-pill-btn:disabled{opacity:.55;cursor:default}',
      '.ck-page{height:100%;overflow:auto;box-sizing:border-box;padding:26px 30px 60px;background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-primary,#1f2328);font-family:var(--dsh-font-family-text,system-ui,-apple-system,Segoe UI,sans-serif)}',
      '.ck-wrap{max-width:1120px;margin:0 auto}',
      '.ck-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin-bottom:18px;flex-wrap:wrap}',
      '.ck-titlebox h1{margin:0 0 6px;font-size:22px;line-height:30px;font-weight:600;letter-spacing:.2px}',
      '.ck-sub{margin:0;color:var(--dsw-alias-label-tertiary,#6b7280);font-size:13px;line-height:20px;max-width:640px}',
      '.ck-head-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}',
      '.ck-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:34px;padding:0 14px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.28));border-radius:9px;background:transparent;color:inherit;font:inherit;font-size:13px;cursor:pointer;transition:background .15s}',
      '.ck-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1))}',
      '.ck-btn:disabled{opacity:.5;cursor:default}',
      '.ck-btn-primary{background:var(--dsw-alias-label-primary,#1f2328);color:var(--dsw-alias-bg-base,#fff);border-color:transparent}',
      '.ck-btn-primary:hover:not(:disabled){background:var(--dsw-alias-label-primary,#1f2328);opacity:.88}',
      '.ck-btn-sm{height:28px;padding:0 10px;font-size:12px;border-radius:8px}',
      '.ck-banner{padding:10px 14px;border-radius:10px;font-size:13px;margin-bottom:14px}',
      '.ck-banner-err{background:rgba(209,36,47,.1);color:#c22f3a;border:1px solid rgba(209,36,47,.25)}',
      '.ck-banner-ok{background:rgba(30,140,90,.1);color:#1f7a55;border:1px solid rgba(30,140,90,.22)}',
      '.ck-status{display:flex;gap:18px;align-items:center;flex-wrap:wrap;padding:12px 16px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.2));border-radius:12px;background:var(--dsw-alias-bg-module-platform,rgba(127,127,127,.05));margin-bottom:14px;font-size:13px}',
      '.ck-status-item{display:flex;flex-direction:column;gap:2px;min-width:120px}',
      '.ck-status-label{color:var(--dsw-alias-label-tertiary,#6b7280);font-size:11px;line-height:16px}',
      '.ck-status-value{font-size:13px;line-height:19px;font-weight:500}',
      '.ck-meter{flex:1;min-width:160px;height:6px;border-radius:99px;background:var(--dsw-alias-border-l2,rgba(127,127,127,.2));overflow:hidden}',
      '.ck-meter-fill{height:100%;border-radius:99px;background:var(--dsw-alias-label-primary,#1f2328);transition:width .3s}',
      '.ck-config{display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:12px 16px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.2));border-radius:12px;margin-bottom:16px;font-size:13px}',
      '.ck-config-title{font-weight:600;margin-right:4px}',
      '.ck-chip{display:inline-flex;align-items:center;gap:4px;padding:3px 6px 3px 9px;border-radius:99px;background:var(--dsw-alias-bg-module-platform,rgba(127,127,127,.08));font-size:12px;font-variant-numeric:tabular-nums}',
      '.ck-chip button{border:0;background:transparent;color:var(--dsw-alias-label-tertiary,#6b7280);cursor:pointer;font-size:13px;line-height:1;padding:0 2px}',
      '.ck-chip button:hover{color:#c22f3a}',
      '.ck-input,.ck-select{height:30px;padding:0 9px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.28));border-radius:8px;background:var(--dsw-alias-bg-base,#fff);color:inherit;font:inherit;font-size:12px;box-sizing:border-box}',
      '.ck-switch{display:inline-flex;align-items:center;gap:6px;cursor:pointer;user-select:none}',
      '.ck-grid{display:grid;grid-template-columns:330px minmax(0,1fr);gap:16px;align-items:start}',
      '@media (max-width:920px){.ck-grid{grid-template-columns:1fr}}',
      '.ck-list{display:flex;flex-direction:column;gap:8px;max-height:calc(100vh - 330px);overflow:auto;padding-right:2px}',
      '.ck-card{display:block;width:100%;text-align:left;padding:11px 12px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.2));border-radius:11px;background:transparent;color:inherit;font:inherit;cursor:pointer;transition:border-color .15s,background .15s;box-sizing:border-box}',
      '.ck-card:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.06))}',
      '.ck-card-on{border-color:var(--dsw-alias-label-primary,#1f2328);background:var(--dsw-alias-bg-module-platform,rgba(127,127,127,.06))}',
      '.ck-card-top{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px}',
      '.ck-card-time{color:var(--dsw-alias-label-tertiary,#6b7280);font-size:11px;font-variant-numeric:tabular-nums}',
      '.ck-card-token{font-size:12px;font-weight:500;margin-bottom:3px;font-variant-numeric:tabular-nums}',
      '.ck-card-prev{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary,#5b6470);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}',
      '.ck-badge{display:inline-flex;align-items:center;padding:1px 6px;border-radius:5px;background:var(--dsw-alias-bg-module-platform,rgba(127,127,127,.1));font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary,#5b6470)}',
      '.ck-badge-edit{color:#1f7a55;background:rgba(30,140,90,.12)}',
      '.ck-badge-warn{color:#9a6700;background:rgba(212,138,0,.14)}',
      '.ck-detail{border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.2));border-radius:14px;padding:18px 20px;background:var(--dsw-alias-bg-module-platform,rgba(127,127,127,.03));min-width:0}',
      '.ck-detail-empty{padding:60px 24px;text-align:center;color:var(--dsw-alias-label-tertiary,#6b7280)}',
      '.ck-detail-empty h2{margin:0 0 8px;font-size:16px;color:var(--dsw-alias-label-secondary,#4b5563)}',
      '.ck-detail-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;flex-wrap:wrap;margin-bottom:10px}',
      '.ck-detail-title{font-size:14px;font-weight:600;line-height:22px}',
      '.ck-muted{color:var(--dsw-alias-label-tertiary,#6b7280);font-size:12px;line-height:18px;word-break:break-all}',
      '.ck-meta{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px}',
      '.ck-label{display:block;font-size:12px;color:var(--dsw-alias-label-secondary,#5b6470);margin:14px 0 6px;font-weight:500}',
      '.ck-textarea{width:100%;min-height:340px;box-sizing:border-box;padding:12px 14px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.28));border-radius:10px;background:var(--dsw-alias-bg-base,#fff);color:inherit;font:inherit;font-size:13px;line-height:1.75;resize:vertical;outline:none}',
      '.ck-textarea:focus{border-color:var(--dsw-alias-label-secondary,#8a919b)}',
      '.ck-input-wide{width:100%}',
      '.ck-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:12px}',
      '.ck-note{font-size:12px;color:var(--dsw-alias-label-tertiary,#6b7280);line-height:18px}',
      '.ck-link{border:0;background:transparent;padding:0;color:var(--dsw-alias-label-secondary,#5b6470);font:inherit;font-size:12px;cursor:pointer;text-decoration:underline;text-underline-offset:3px}',
      '.ck-source{margin:10px 0 0;padding:12px 14px;max-height:320px;overflow:auto;border-radius:10px;background:var(--dsw-alias-bg-module-platform,rgba(127,127,127,.06));font-size:12px;line-height:1.65;white-space:pre-wrap;word-break:break-word;font-family:var(--dsh-font-family-code,ui-monospace,monospace)}',
      '.ck-style{margin-top:18px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.2));border-radius:14px;padding:14px 18px;background:var(--dsw-alias-bg-module-platform,rgba(127,127,127,.03))}',
      '.ck-style-head{display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap}',
      '.ck-style-title{font-size:13px;font-weight:600}',
      '.ck-style textarea{min-height:180px}',
      '.ck-hr{height:1px;background:var(--dsw-alias-border-l2,rgba(127,127,127,.18));margin:14px 0;border:0}',
      '.ck-list-empty{padding:26px 12px;text-align:center;color:var(--dsw-alias-label-tertiary,#6b7280);font-size:12px;line-height:19px;border:1px dashed var(--dsw-alias-border-l2,rgba(127,127,127,.28));border-radius:11px}'
    ].join('\n')

    const EXTRA_CSS = [
      '.ck-section-title{font-size:13px;font-weight:600;line-height:20px}',
      '.ck-tl-head{display:flex;justify-content:space-between;gap:10px;align-items:flex-start;flex-wrap:wrap;margin-bottom:8px}',
      '.ck-tl-tools{display:flex;gap:6px;align-items:center;flex-wrap:wrap}',
      '.ck-tl-legend{color:var(--dsw-alias-label-tertiary,#6b7280);font-size:11px;line-height:17px;margin-bottom:6px}',
      '.ck-tl-scroll{overflow-x:auto;overflow-y:hidden;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.2));border-radius:12px;background:var(--dsw-alias-bg-module-platform,rgba(127,127,127,.035));padding:4px 0 0}',
      '.ck-tl-inner{position:relative;min-width:100%}',
      '.ck-tl-card{position:absolute;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.24));border-radius:11px;padding:7px 9px;background:var(--dsw-alias-bg-base,#fff);color:inherit;text-align:left;cursor:pointer;overflow:hidden;font:inherit;transition:border-color .15s,background .15s;border-top:2px solid var(--dsw-alias-border-l2,rgba(127,127,127,.4))}',
      '.ck-tl-card:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.07))}',
      '.ck-tl-card-on{border-color:var(--dsw-alias-label-primary,#1f2328);box-shadow:0 0 0 1px var(--dsw-alias-label-primary,#1f2328)}',
      '.ck-tl-card.ck-lv0{border-top-color:#64748b}',
      '.ck-tl-card.ck-lv1{border-top-color:#2f7d5a}',
      '.ck-tl-card.ck-lv2{border-top-color:#9a6700}',
      '.ck-tl-card.ck-lv3{border-top-color:#6b3fa0}',
      '.ck-tl-card-top{display:flex;gap:4px;flex-wrap:wrap;align-items:center;margin-bottom:2px}',
      '.ck-tl-card-time{font-size:10px;line-height:14px;color:var(--dsw-alias-label-tertiary,#6b7280);font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.ck-tl-card-prev{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary,#5b6470);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin-top:2px}',
      '.ck-tl-ghost{border-style:dashed;background:transparent;color:var(--dsw-alias-label-tertiary,#6b7280);display:flex;align-items:center;justify-content:center;text-align:center;font-size:12px;line-height:18px;padding:6px}',
      '.ck-tl-ghost:hover{color:var(--dsw-alias-label-primary,#1f2328);background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.06))}',
      '.ck-tl-axis{position:absolute;left:0;right:0;height:1px;background:var(--dsw-alias-border-l2,rgba(127,127,127,.35))}',
      '.ck-tl-tick{position:absolute;top:0;width:1px;height:6px;background:var(--dsw-alias-border-l2,rgba(127,127,127,.45))}',
      '.ck-tl-tick-label{position:absolute;top:8px;left:0;transform:translateX(-50%);white-space:nowrap;font-size:10px;line-height:14px;color:var(--dsw-alias-label-tertiary,#6b7280);font-variant-numeric:tabular-nums}',
      '.ck-tl-empty{padding:40px 18px;text-align:center;border:1px dashed var(--dsw-alias-border-l2,rgba(127,127,127,.28));border-radius:12px;color:var(--dsw-alias-label-tertiary,#6b7280);font-size:12px;line-height:20px}',
      '.ck-badge-muted{color:var(--dsw-alias-label-tertiary,#6b7280)}',
      '.ck-recomp{margin-bottom:16px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.2));border-radius:14px;padding:14px 16px;background:var(--dsw-alias-bg-module-platform,rgba(127,127,127,.03))}',
      '.ck-recomp-head{display:flex;justify-content:space-between;gap:10px;align-items:flex-start;flex-wrap:wrap}',
      '.ck-recomp-row{display:flex;gap:8px;align-items:flex-start;flex-wrap:wrap;margin-top:10px;padding-top:10px;border-top:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.16))}',
      '.ck-recomp-label{font-size:12px;font-weight:600;min-width:62px;padding-top:5px;color:var(--dsw-alias-label-secondary,#4b5563)}',
      '.ck-check-list{display:flex;flex-wrap:wrap;gap:6px;max-height:104px;overflow:auto;flex:1;min-width:220px}',
      '.ck-check-item{display:inline-flex;align-items:center;gap:4px;padding:4px 6px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.22));border-radius:8px;font-size:11px;line-height:16px;cursor:pointer;max-width:100%;background:var(--dsw-alias-bg-base,#fff)}',
      '.ck-check-item input{margin:0;cursor:pointer}',
      '.ck-check-text{max-width:230px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary,#5b6470)}',
      '.ck-readonly{white-space:pre-wrap;word-break:break-word;font-size:13px;line-height:1.75;padding:12px 14px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.22));border-radius:10px;background:var(--dsw-alias-bg-base,#fff);max-height:460px;overflow:auto}',
      '.ck-leaves{display:flex;flex-direction:column;gap:6px;margin-top:8px}',
      '.ck-leaf{border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.22));border-radius:9px;padding:6px 10px;background:var(--dsw-alias-bg-module-platform,rgba(127,127,127,.03))}',
      '.ck-leaf summary{cursor:pointer;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary,#4b5563)}',
      '.ck-leaf .ck-source{margin-top:8px;max-height:260px}',
      '.ck-modal-backdrop{position:fixed;inset:0;background:rgba(0,0,0,.35);z-index:1200;display:flex;align-items:center;justify-content:center;padding:20px}',
      '.ck-modal{width:min(580px,100%);max-height:calc(100vh - 40px);overflow:auto;background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-primary,#1f2328);border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.22));border-radius:14px;padding:18px 20px;box-shadow:0 18px 60px rgba(0,0,0,.22);box-sizing:border-box}',
      '.ck-note-textarea{min-height:160px}',
      '.ck-usage{margin-top:18px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.2));border-radius:14px;padding:14px 18px;background:var(--dsw-alias-bg-module-platform,rgba(127,127,127,.03))}',
      '.ck-usage-head{display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap}',
      '.ck-usage-tabs{display:flex;gap:4px}',
      '.ck-usage-tab{border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.25));border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary,#5b6470);font:inherit;font-size:11px;line-height:1.4;padding:4px 9px;cursor:pointer}',
      '.ck-usage-tab-on{background:var(--dsw-alias-label-primary,#1f2328);color:var(--dsw-alias-bg-base,#fff);border-color:transparent}',
      '.ck-usage-svg{width:100%;height:auto;display:block;color:var(--dsw-alias-label-primary,#1f2328);margin-top:8px}',
      '.ck-usage-meta{font-size:11px;line-height:17px;color:var(--dsw-alias-label-tertiary,#6b7280);margin-top:2px}',
      '.ck-tl{margin-bottom:16px}',
      '.ck-detail{margin-bottom:16px}',
      '.ck-config-num{width:64px}',
    ].join('\n')

    function installStyles() {
      const old = document.querySelector('style[data-dsh-plugin="context-keeper"]')
      if (old) old.remove()
      const style = document.createElement('style')
      style.setAttribute('data-dsh-plugin', 'context-keeper')
      style.textContent = CSS + '\n' + EXTRA_CSS
      document.head.append(style)
      return () => style.remove()
    }

    async function refreshToken() {
      const res = await fetch(API + '/api/handshake', { cache: 'no-store' })
      let data = null
      try { data = await res.json() } catch (e) {}
      if (!data || !data.token) throw new Error('拿不到本地口令（HTTP ' + res.status + '）')
      keeperToken = data.token
      return keeperToken
    }
    async function api(path, opts) {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const token = keeperToken || await refreshToken()
        const init = Object.assign({}, opts || {})
        const headers = { 'x-keeper-token': token }
        if (init.body) headers['content-type'] = 'application/json'
        init.headers = headers
        const res = await fetch(API + path, init)
        if (res.status === 403 && attempt === 0) { keeperToken = ''; continue }
        let data = null
        try { data = await res.json() } catch (e) {}
        if (!data) throw new Error('管家没有回话（HTTP ' + res.status + '）')
        return data
      }
      throw new Error('管家拒绝了这次请求')
    }
    function fmtNum(n) {
      const v = Number(n || 0)
      if (v >= 10000) return (v / 1000).toFixed(1).replace(/\.0$/, '') + 'k'
      return String(Math.round(v))
    }
    function fmtTime(iso) {
      try {
        const d = new Date(iso)
        const p = (x) => String(x).padStart(2, '0')
        return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + p(d.getHours()) + ':' + p(d.getMinutes())
      } catch (e) { return String(iso || '') }
    }
    function fmtRange(from, to) {
      try {
        const a = new Date(from)
        const b = new Date(to)
        if (!Number.isFinite(a.getTime()) || !Number.isFinite(b.getTime())) return String(from || '')
        const p = (x) => String(x).padStart(2, '0')
        const full = (d) => (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + p(d.getHours()) + ':' + p(d.getMinutes())
        if (Math.abs(b.getTime() - a.getTime()) < 60000) return full(a)
        if (a.toDateString() === b.toDateString()) return full(a) + ' – ' + p(b.getHours()) + ':' + p(b.getMinutes())
        return full(a) + ' – ' + full(b)
      } catch (e) { return '' }
    }
    function fmtAxis(ms, span) {
      const d = new Date(ms)
      const p = (x) => String(x).padStart(2, '0')
      if (span > 3 * 24 * 3600 * 1000) return (d.getMonth() + 1) + '/' + d.getDate()
      if (span > 24 * 3600 * 1000) return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes())
      return p(d.getHours()) + ':' + p(d.getMinutes())
    }
    function fmtRemain(ms) {
      let v = Math.max(0, Number(ms) || 0)
      const h = Math.floor(v / 3600000); v -= h * 3600000
      const m = Math.floor(v / 60000)
      if (h > 0) return h + ' 小时 ' + m + ' 分'
      return m + ' 分'
    }
    function toLocalInput(iso) {
      const d = iso ? new Date(iso) : new Date()
      const dd = Number.isFinite(d.getTime()) ? d : new Date()
      const p = (x) => String(x).padStart(2, '0')
      return dd.getFullYear() + '-' + p(dd.getMonth() + 1) + '-' + p(dd.getDate()) + 'T' + p(dd.getHours()) + ':' + p(dd.getMinutes())
    }
    function triggerText(t) { return t === 'auto' ? '自动' : t === 'threshold' ? '到量' : t === 'manual' ? '手动' : t === 'tool' ? '工具' : '手动' }
    function recordKindText(r) {
      if (!r) return ''
      if (r.kind === 'note') return '补记'
      if (r.kind === 'recompress') return r.levelLabel || (r.level >= 3 ? '重压立方' : r.level === 2 ? '重压平方' : '重压')
      return '压缩'
    }
    function compareByTime(a, b) {
      return (Date.parse(a.contentFrom || a.at) || 0) - (Date.parse(b.contentFrom || b.at) || 0) ||
        (Date.parse(a.contentTo || a.at) || 0) - (Date.parse(b.contentTo || b.at) || 0) ||
        (Date.parse(a.at) || 0) - (Date.parse(b.at) || 0) ||
        String(a.id).localeCompare(String(b.id))
    }

    function CompressIcon(size) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: 'M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4' }),
        h('path', { d: 'M9 12h6M12 9v6' }))
    }
    function KeeperMark({ size }) {
      const s = size || 18
      return h('svg', { width: s, height: s, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: 'M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z' }),
        h('path', { d: 'M7 9.5h10M7 12.5h6M7 15.5h8' }))
    }
    function KeeperButton(props) {
      const [busy, setBusy] = useState(false)
      const [note, setNote] = useState('')
      const timerRef = useRef(null)
      const show = (text) => {
        setNote(text)
        if (timerRef.current) clearTimeout(timerRef.current)
        timerRef.current = setTimeout(() => setNote(''), 9000)
      }
      useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current) }, [])
      const compress = async () => {
        if (busy) return
        setBusy(true)
        try {
          const r = await api('/api/compress', { method: 'POST', body: JSON.stringify({ sessionId: props.sessionId || '' }) })
          if (r && r.recordId) show('压好了 ' + fmtNum(r.beforeTokens) + '→' + fmtNum(r.afterTokens) + ' token' + (r.llmUsed ? '' : '（底稿原话）'))
          else if (r && r.skipped) show(r.skipped)
          else show((r && r.error) || '没压成')
        } catch (e) { show('管家没醒（重启 DSH 后可用）') } finally { setBusy(false) }
      }
      return h('span', { className: 'ck-pill' },
        note !== '' && h('span', { className: 'ck-pill-note', title: note }, note),
        h('button', { type: 'button', className: 'ck-pill-btn', title: '现在把前面的聊天压成一段记忆', onClick: compress, disabled: busy, 'aria-busy': busy },
          CompressIcon(14), h('span', null, busy ? '压着…' : '压缩记忆')))
    }

    // ---------- 时间线 ----------
    function Timeline({ records, selectedId, onOpen, onGap, zoom }) {
      const CARD_H = 82
      const ROW_GAP = 10
      const MIN_W = 140
      const baseSorted = records.filter((r) => r.kind !== 'recompress').slice().sort(compareByTime)
      const all = records.slice().sort(compareByTime)
      if (all.length === 0) return h('div', { className: 'ck-tl-empty' }, '还没有记录')
      let minT = Infinity
      let maxT = -Infinity
      for (const r of all) {
        const f = Date.parse(r.contentFrom || r.at)
        const t = Date.parse(r.contentTo || r.at)
        if (Number.isFinite(f)) { if (f < minT) minT = f; if (f > maxT) maxT = f }
        if (Number.isFinite(t)) { if (t < minT) minT = t; if (t > maxT) maxT = t }
      }
      if (!Number.isFinite(minT) || !Number.isFinite(maxT)) return h('div', { className: 'ck-tl-empty' }, '这些记录没有可用的时间')
      if (maxT === minT) { minT -= 30 * 60000; maxT += 30 * 60000 } else {
        const pad = Math.max((maxT - minT) * 0.03, 10 * 60000)
        minT -= pad; maxT += pad
      }
      const span = Math.max(1, maxT - minT)
      const z = Number(zoom) || 1
      const innerW = Math.max(980, Math.min(60000, 260 + (span / 3600000) * 72 * z))
      const leftPad = 100
      const rightPad = 120
      const plotW = innerW - leftPad - rightPad
      const xOf = (ms) => leftPad + Math.max(0, Math.min(1, (ms - minT) / span)) * plotW
      const items = all.map((r) => {
        const f = Date.parse(r.contentFrom || r.at)
        const t = Date.parse(r.contentTo || r.at)
        const a = Math.min(f, t)
        const b = Math.max(f, t)
        return { type: 'record', key: 'r-' + r.id, lane: Math.max(0, Math.min(3, Number(r.level) || 0)), from: a, to: b, record: r }
      })
      for (let i = 0; i + 1 < baseSorted.length; i += 1) {
        const a = baseSorted[i]
        const b = baseSorted[i + 1]
        const aTo = Date.parse(a.contentTo || a.at)
        const bFrom = Date.parse(b.contentFrom || b.at)
        if (Number.isFinite(aTo) && Number.isFinite(bFrom) && bFrom - aTo > 30 * 60 * 1000) {
          const mid = (aTo + bFrom) / 2
          items.push({ type: 'gap', key: 'g-' + a.id + '-' + b.id, lane: 0, from: mid, to: mid, gap: { mid: new Date(mid).toISOString(), start: aTo, end: bFrom } })
        }
      }
      const lanes = { 0: [], 1: [], 2: [], 3: [] }
      for (const it of items) lanes[it.lane].push(it)
      const layout = (list) => {
        const sorted = list.slice().sort((a, b) => a.from - b.from)
        const rowsEnd = []
        const placed = []
        for (const it of sorted) {
          const point = Math.abs(it.to - it.from) < 60000
          let left = point ? xOf(it.from) - MIN_W / 2 : xOf(it.from)
          let width = point ? MIN_W : Math.max(MIN_W, xOf(it.to) - xOf(it.from))
          if (left < 16) left = 16
          let row = rowsEnd.findIndex((end) => end + 8 <= left)
          if (row === -1) { row = rowsEnd.length; rowsEnd.push(left + width) } else rowsEnd[row] = left + width
          placed.push(Object.assign({}, it, { left, width, row }))
        }
        return { placed, rowCount: rowsEnd.length }
      }
      let y = 8
      const placedAll = []
      for (const level of [3, 2, 1, 0]) {
        const lay = layout(lanes[level])
        if (lay.rowCount === 0) continue
        for (const it of lay.placed) placedAll.push(Object.assign({}, it, { top: y + it.row * (CARD_H + ROW_GAP) }))
        y += lay.rowCount * (CARD_H + ROW_GAP)
      }
      const axisTop = y + 6
      const totalH = axisTop + 38
      const ticks = []
      for (let i = 0; i <= 5; i += 1) { const t = minT + span * i / 5; ticks.push({ x: xOf(t), label: fmtAxis(t, span) }) }
      return h('div', { className: 'ck-tl-scroll' },
        h('div', { className: 'ck-tl-inner', style: { width: innerW + 'px', height: totalH + 'px' } },
          placedAll.map((it) => {
            if (it.type === 'gap') {
              return h('button', { key: it.key, type: 'button', className: 'ck-tl-card ck-tl-ghost', style: { left: it.left + 'px', top: it.top + 'px', width: it.width + 'px', height: CARD_H + 'px' }, title: '这个时间空档没有压缩记录，点这里补一段上下文', onClick: () => onGap(it.gap.mid) }, '＋ 缺一段 · 补上下文')
            }
            const r = it.record
            const selected = r.id === selectedId
            return h('div', {
              key: it.key, role: 'button', tabIndex: 0,
              className: 'ck-tl-card ck-lv' + it.lane + (selected ? ' ck-tl-card-on' : ''),
              style: { left: it.left + 'px', top: it.top + 'px', width: it.width + 'px', height: CARD_H + 'px' },
              title: fmtRange(r.contentFrom || r.at, r.contentTo || r.at) + '\n' + (r.preview || ''),
              onClick: () => onOpen(r.id, false),
              onDoubleClick: () => onOpen(r.id, true),
              onKeyDown: (e) => { if (e.key === 'Enter') onOpen(r.id, true) },
            },
              h('div', { className: 'ck-tl-card-top' },
                h('span', { className: 'ck-badge' }, recordKindText(r)),
                r.kind === 'recompress' && h('span', { className: 'ck-badge' }, '含 ' + ((r.leafCount || r.childCount || 0)) + ' 段'),
                h('span', { className: 'ck-badge ' + (r.editLocked ? 'ck-badge-muted' : 'ck-badge-edit'), title: '你的修改截止：' + fmtTime(r.userEditableUntil || r.editableUntil) }, r.editLocked ? '锁' : '可改'),
                r.contentTimeEstimated && h('span', { className: 'ck-badge ck-badge-warn' }, '估'),
              ),
              h('div', { className: 'ck-tl-card-time' }, fmtRange(r.contentFrom || r.at, r.contentTo || r.at)),
              h('div', { className: 'ck-tl-card-prev' }, r.preview || '（空）'),
            )
          }),
          h('div', { className: 'ck-tl-axis', style: { top: axisTop + 'px' } },
            ticks.map((t, i) => h('div', { key: i, className: 'ck-tl-tick', style: { left: t.x + 'px' } },
              h('span', { className: 'ck-tl-tick-label' }, t.label)))),
        )
      )
    }

    // ---------- DSH 全局调用频率曲线 ----------
    function ApiCurve({ usage, range, onChangeRange }) {
      const isWeek = range === '7d'
      const series = (isWeek ? usage.series7d : usage.series24h) || []
      const total = Number(isWeek ? usage.total7d : usage.total24h) || 0
      const W = 760, H = 150, PL = 12, PR = 12, PT = 12, PB = 24
      const n = series.length
      const max = Math.max(1, ...series.map((p) => Number(p.count) || 0))
      const xOf = (i) => PL + (n <= 1 ? 0 : (i / (n - 1)) * (W - PL - PR))
      const yOf = (v) => PT + (1 - (Number(v) || 0) / max) * (H - PT - PB)
      const pts = series.map((p, i) => xOf(i).toFixed(1) + ',' + yOf(p.count).toFixed(1)).join(' ')
      const grid = [0, 0.5, 1].map((r) => yOf(max * r))
      const xTicks = n > 0 ? [0, Math.floor((n - 1) / 2), n - 1].map((i) => ({ x: xOf(i), label: fmtTime(series[i].t) })) : []
      return h('section', { className: 'ck-usage' },
        h('div', { className: 'ck-usage-head' },
          h('div', null,
            h('div', { className: 'ck-section-title' }, 'DSH 模型调用频率'),
            h('div', { className: 'ck-note' }, '整个 DSH 的模型流调用（主对话、子代理、插件整理都在内）；' + (usage.backfilled ? '含历史会话回填（近似）' : '从现在开始统计') + '，只记次数不记内容。'),
          ),
          h('div', { className: 'ck-usage-tabs' },
            h('button', { type: 'button', className: 'ck-usage-tab' + (!isWeek ? ' ck-usage-tab-on' : ''), onClick: () => onChangeRange('24h') }, '24 小时'),
            h('button', { type: 'button', className: 'ck-usage-tab' + (isWeek ? ' ck-usage-tab-on' : ''), onClick: () => onChangeRange('7d') }, '7 天'),
          ),
        ),
        h('div', { className: 'ck-usage-meta' }, '最近 ' + (isWeek ? '7 天' : '24 小时') + '共 ' + total + ' 次 · 当前最高一格 ' + max + ' 次' + (usage.lastCallAt ? ' · 最近一次 ' + fmtTime(usage.lastCallAt) : '')),
        h('svg', { viewBox: '0 0 ' + W + ' ' + H, className: 'ck-usage-svg', role: 'img', 'aria-label': 'DSH 模型调用频率曲线' },
          grid.map((yy, i) => h('line', { key: 'g' + i, x1: PL, x2: W - PR, y1: yy, y2: yy, stroke: 'currentColor', strokeOpacity: 0.12, strokeWidth: 1 })),
          h('polyline', { points: pts, fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinejoin: 'round', strokeLinecap: 'round' }),
          series.map((p, i) => h('circle', { key: 'c' + i, cx: xOf(i), cy: yOf(p.count), r: 4, fill: 'transparent', pointerEvents: 'all' },
            h('title', null, fmtTime(p.t) + ' · ' + p.count + ' 次'))),
          h('text', { x: PL, y: PT - 2, fontSize: 10, fill: 'currentColor', fillOpacity: 0.55 }, String(max)),
          xTicks.map((t, i) => h('text', { key: 'x' + i, x: t.x, y: H - 6, fontSize: 10, fill: 'currentColor', fillOpacity: 0.55, textAnchor: i === 0 ? 'start' : i === xTicks.length - 1 ? 'end' : 'middle' }, t.label)),
        ),
      )
    }

    function KeeperPage(props) {
      const onBack = props.onBack
      const sid = typeof props.useSessions === 'function'
        ? props.useSessions((s) => {
            const m = Object.values((s && s.byId) || {}).find((x) => x && x.retainedBy && x.retainedBy.mainView > 0)
            return m ? m.id : ''
          })
        : ''
      const [data, setData] = useState(null)
      const [err, setErr] = useState('')
      const [msg, setMsg] = useState('')
      const [selectedId, setSelectedId] = useState('')
      const [detail, setDetail] = useState(null)
      const [draft, setDraft] = useState('')
      const [feedback, setFeedback] = useState('')
      const [source, setSource] = useState('')
      const [showSource, setShowSource] = useState(false)
      const [leaves, setLeaves] = useState(null)
      const [editing, setEditing] = useState(false)
      const [dirty, setDirty] = useState(false)
      const [busy, setBusy] = useState(false)
      const [timesDraft, setTimesDraft] = useState([])
      const [newTime, setNewTime] = useState('')
      const [configDirty, setConfigDirty] = useState(false)
      const [thresholdDraft, setThresholdDraft] = useState(80)
      const [thresholdDirty, setThresholdDirty] = useState(false)
      const [styleDraft, setStyleDraft] = useState('')
      const [styleOpen, setStyleOpen] = useState(false)
      const [styleDirty, setStyleDirty] = useState(false)
      const [savingStyle, setSavingStyle] = useState(false)
      const [savingConfig, setSavingConfig] = useState(false)
      const [savingThreshold, setSavingThreshold] = useState(false)
      const [zoom, setZoom] = useState(1)
      const [recompOpen, setRecompOpen] = useState(true)
      const [segStart, setSegStart] = useState(null)
      const [segEnd, setSegEnd] = useState(null)
      const [selL1, setSelL1] = useState([])
      const [selL2, setSelL2] = useState([])
      const [recompBusy, setRecompBusy] = useState(false)
      const [noteOpen, setNoteOpen] = useState(false)
      const [noteWhen, setNoteWhen] = useState('')
      const [noteText, setNoteText] = useState('')
      const [noteBusy, setNoteBusy] = useState(false)
      const [apiRange, setApiRange] = useState('24h')
      const msgTimer = useRef(null)
      const dirtyRef = useRef(false)
      const configDirtyRef = useRef(false)
      const thresholdDirtyRef = useRef(false)
      const styleDirtyRef = useRef(false)
      const openSeq = useRef(0)
      const loadBusyRef = useRef(false)
      dirtyRef.current = dirty
      configDirtyRef.current = configDirty
      thresholdDirtyRef.current = thresholdDirty
      styleDirtyRef.current = styleDirty

      const flash = (text) => {
        setMsg(text)
        if (msgTimer.current) clearTimeout(msgTimer.current)
        msgTimer.current = setTimeout(() => setMsg(''), 9000)
      }
      useEffect(() => () => { if (msgTimer.current) clearTimeout(msgTimer.current) }, [])

      const loadState = useCallback(async () => {
        if (loadBusyRef.current) return
        loadBusyRef.current = true
        try {
          const r = await api('/api/state?sessionId=' + encodeURIComponent(sid || ''))
          if (!r || !r.ok) throw new Error((r && r.error) || '状态读取失败')
          setData(r)
          setErr('')
          if (!configDirtyRef.current) setTimesDraft(Array.isArray(r.times) ? r.times : [])
          if (!thresholdDirtyRef.current) setThresholdDraft(Math.round(Number(r.thresholdRatio || 0.8) * 100))
          if (!styleDirtyRef.current) setStyleDraft(r.style || '')
        } catch (e) {
          setErr(String((e && e.message) || e))
        } finally {
          loadBusyRef.current = false
        }
      }, [sid])
      useEffect(() => {
        loadState()
        const t = setInterval(() => { loadState() }, 5000)
        return () => clearInterval(t)
      }, [loadState])

      const openRecord = async (id, opts) => {
        const wantEdit = !!(opts && opts.edit)
        if (dirtyRef.current && !window.confirm('当前修改还没保存，确定换一条吗？')) return
        const seq = ++openSeq.current
        setSelectedId(id)
        try {
          const r = await api('/api/record?id=' + encodeURIComponent(id))
          if (seq !== openSeq.current) return
          if (!r || !r.ok) throw new Error((r && r.error) || '打开失败')
          setDetail(r.record)
          setDraft((r.record && r.record.digest) || '')
          setFeedback((r.record && r.record.feedback) || '')
          setSource(r.source || '')
          setLeaves(r.leaves || null)
          setShowSource(false)
          setDirty(false)
          dirtyRef.current = false
          setEditing(wantEdit)
          setMsg('')
        } catch (e) {
          flash('打开失败：' + String((e && e.message) || e))
        }
      }
      const closeDetail = () => {
        setDetail(null)
        setSelectedId('')
        setEditing(false)
        setLeaves(null)
        setSource('')
        setShowSource(false)
        setDirty(false)
        dirtyRef.current = false
      }

      const compressNow = async () => {
        if (!sid) { flash('先开一个对话，再压'); return }
        if (busy) return
        setBusy(true)
        try {
          const r = await api('/api/compress', { method: 'POST', body: JSON.stringify({ sessionId: sid }) })
          if (r && r.recordId) {
            flash('压好了，省下 ' + fmtNum(r.savedTokens) + ' token；' + (r.llmUsed ? '按文风档案整理的' : '这次用的是原话底稿'))
            await loadState()
            setDirty(false)
            dirtyRef.current = false
            await openRecord(r.recordId, { edit: false })
          } else {
            flash((r && r.skipped) || (r && r.error) || '没压成')
          }
        } catch (e) {
          flash('出错了：' + String((e && e.message) || e))
        } finally {
          setBusy(false)
        }
      }

      const save = async () => {
        if (!detail || busy) return
        setBusy(true)
        try {
          const r = await api('/api/record', { method: 'POST', body: JSON.stringify({ id: detail.id, digest: draft, feedback: feedback }) })
          if (!r || !r.ok) throw new Error((r && r.error) || '保存失败')
          setDetail(r.record)
          setDraft(r.record.digest || '')
          setFeedback(r.record.feedback || '')
          setDirty(false)
          dirtyRef.current = false
          setEditing(false)
          flash((r.writeback || '已保存') + (r.changed ? ' · 这份改法已经收进范例库' : ''))
          await loadState()
        } catch (e) {
          const text = String((e && e.message) || e)
          flash('保存失败：' + text)
          if (text.indexOf('可修改时间') >= 0) setDetail((d) => d ? Object.assign({}, d, { editLocked: true, userEditLocked: true, remainingMs: 0, userRemainingMs: 0 }) : d)
        } finally {
          setBusy(false)
        }
      }
      const cancelEdit = () => {
        if (!detail) return
        setDraft(detail.digest || '')
        setFeedback(detail.feedback || '')
        setDirty(false)
        dirtyRef.current = false
        setEditing(false)
      }

      const toggleEnabled = async () => {
        if (!data) return
        try {
          const r = await api('/api/config', { method: 'POST', body: JSON.stringify({ enabled: !data.enabled }) })
          if (!r || !r.ok) throw new Error((r && r.error) || '改不了')
          flash(r.enabled ? '到点自动压缩打开了' : '到点自动压缩先关着')
          await loadState()
        } catch (e) { flash('改不了：' + String((e && e.message) || e)) }
      }
      const toggleThreshold = async () => {
        if (!data) return
        try {
          const r = await api('/api/config', { method: 'POST', body: JSON.stringify({ thresholdEnabled: !data.thresholdEnabled }) })
          if (!r || !r.ok) throw new Error((r && r.error) || '改不了')
          flash(r.thresholdEnabled ? '到量自动压缩打开了' : '到量自动压缩先关着')
          await loadState()
        } catch (e) { flash('改不了：' + String((e && e.message) || e)) }
      }
      const saveThreshold = async () => {
        if (!data || savingThreshold) return
        const pct = Number(thresholdDraft)
        if (!Number.isFinite(pct) || pct < 10 || pct > 88) { flash('阈值要在 10% 到 88% 之间（救援在 90%）'); return }
        setSavingThreshold(true)
        try {
          const r = await api('/api/config', { method: 'POST', body: JSON.stringify({ thresholdEnabled: !!data.thresholdEnabled, thresholdRatio: pct / 100 }) })
          if (!r || !r.ok) throw new Error((r && r.error) || '保存失败')
          setThresholdDirty(false)
          thresholdDirtyRef.current = false
          flash('到量阈值改好了：' + Math.round(pct) + '%')
          await loadState()
        } catch (e) {
          flash('阈值没存上：' + String((e && e.message) || e))
        } finally { setSavingThreshold(false) }
      }
      const addTime = () => {
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(newTime)) { flash('时间要写成 12:00 这样'); return }
        const next = Array.from(new Set([...(timesDraft || []), newTime])).sort()
        setTimesDraft(next)
        setConfigDirty(true)
        configDirtyRef.current = true
        setNewTime('')
      }
      const removeTime = (t) => {
        setTimesDraft((timesDraft || []).filter((x) => x !== t))
        setConfigDirty(true)
        configDirtyRef.current = true
      }
      const saveTimes = async () => {
        if (savingConfig) return
        if (!timesDraft || timesDraft.length === 0) { flash('至少要留一个时间点'); return }
        setSavingConfig(true)
        try {
          const r = await api('/api/config', { method: 'POST', body: JSON.stringify({ times: timesDraft }) })
          if (!r || !r.ok) throw new Error((r && r.error) || '保存失败')
          setConfigDirty(false)
          configDirtyRef.current = false
          flash('时间改好了：' + (r.times || []).join(' / '))
          await loadState()
        } catch (e) {
          flash('时间没存上：' + String((e && e.message) || e))
        } finally { setSavingConfig(false) }
      }
      const changeStyleMode = async (value) => {
        try {
          const r = await api('/api/config', { method: 'POST', body: JSON.stringify({ styleMode: value }) })
          if (!r || !r.ok) throw new Error((r && r.error) || '改不了')
          flash(value === 'llm' ? '以后让模型按文风档案整理' : '以后直接用原话底稿')
          await loadState()
        } catch (e) { flash('改不了：' + String((e && e.message) || e)) }
      }
      const saveStyle = async () => {
        if (savingStyle) return
        setSavingStyle(true)
        try {
          const r = await api('/api/style', { method: 'POST', body: JSON.stringify({ style: styleDraft }) })
          if (!r || !r.ok) throw new Error((r && r.error) || '保存失败')
          setStyleDirty(false)
          styleDirtyRef.current = false
          flash('文风档案存好了')
          await loadState()
        } catch (e) {
          flash('文风没存上：' + String((e && e.message) || e))
        } finally { setSavingStyle(false) }
      }

      const runRecompress = async (ids) => {
        if (!ids || ids.length === 0 || recompBusy) return
        setRecompBusy(true)
        try {
          const r = await api('/api/recompress', { method: 'POST', body: JSON.stringify({ ids: ids }) })
          if (!r || !r.ok) throw new Error((r && r.error) || '没压成')
          flash('压好了：' + recordKindText(r.record) + '，含 ' + (r.record.leafCount || 0) + ' 段；重压还剩 ' + r.recompressRemaining + ' 次')
          setSelL1([])
          setSelL2([])
          setSegStart(null)
          setSegEnd(null)
          await loadState()
          await openRecord(r.record.id, { edit: false })
        } catch (e) {
          flash('重压失败：' + String((e && e.message) || e))
        } finally {
          setRecompBusy(false)
        }
      }
      const toggleL1 = (id) => setSelL1((prev) => {
        if (prev.includes(id)) return prev.filter((x) => x !== id)
        const cur = prev.filter((x) => l1nodes.some((r) => r.id === x))
        if (cur.length >= 3) return cur
        return [...cur, id]
      })
      const toggleL2 = (id) => setSelL2((prev) => {
        if (prev.includes(id)) return prev.filter((x) => x !== id)
        const cur = prev.filter((x) => l2nodes.some((r) => r.id === x))
        if (cur.length >= 2) return cur
        return [...cur, id]
      })

      const openNoteAt = (iso) => {
        setNoteWhen(toLocalInput(iso || new Date().toISOString()))
        setNoteText('')
        setNoteOpen(true)
      }
      const submitNote = async () => {
        if (noteBusy) return
        const text = String(noteText || '').trim()
        if (!text) { flash('补记的内容不能为空'); return }
        const d = new Date(noteWhen)
        if (!Number.isFinite(d.getTime())) { flash('补记的时间不对'); return }
        setNoteBusy(true)
        try {
          const r = await api('/api/note', { method: 'POST', body: JSON.stringify({ sessionId: sid, time: d.toISOString(), digest: text }) })
          if (!r || !r.ok) throw new Error((r && r.error) || '补不进去')
          setNoteOpen(false)
          flash('补了一段上下文；补记还剩 ' + r.notesRemaining + ' 次')
          await loadState()
          await openRecord(r.record.id, { edit: true })
        } catch (e) {
          flash('补记失败：' + String((e && e.message) || e))
        } finally {
          setNoteBusy(false)
        }
      }

      const cur = (data && data.current) || {}
      const occupancy = Math.min(100, Math.max(0, Math.round((cur.occupancy || 0) * 100)))
      const records = (data && data.records) || []
      const timelineRecords = sid ? records.filter((r) => (r.sessionId || '') === sid) : records
      const otherCount = records.length - timelineRecords.length
      const parentIds = new Set()
      for (const r of timelineRecords) { if (r.kind === 'recompress') for (const cid of (r.children || [])) parentIds.add(cid) }
      const rootRecords = timelineRecords.filter((r) => !parentIds.has(r.id))
      const hiddenCount = timelineRecords.length - rootRecords.length
      const segments = rootRecords.filter((r) => r.kind === 'compression').slice().sort(compareByTime)
      const l1nodes = rootRecords.filter((r) => r.kind === 'recompress' && r.level === 1).slice().sort(compareByTime)
      const l2nodes = rootRecords.filter((r) => r.kind === 'recompress' && r.level === 2).slice().sort(compareByTime)
      const startI = segments.length === 0 ? 0 : Math.max(0, Math.min(segments.length - 1, segStart === null ? segments.length - 1 : segStart))
      const endI = segments.length === 0 ? 0 : Math.max(startI, Math.min(segments.length - 1, segEnd === null ? startI : segEnd))
      const baseCount = segments.length === 0 ? 0 : endI - startI + 1
      const baseIds = baseCount > 0 ? segments.slice(startI, endI + 1).map((r) => r.id) : []
      const chosenL1 = selL1.filter((id) => l1nodes.some((r) => r.id === id))
      const chosenL2 = selL2.filter((id) => l2nodes.some((r) => r.id === id))
      const canRe = !!sid || new Set(timelineRecords.map((r) => r.sessionId || '')).size === 1
      const recompBusyNow = recompBusy || !!(data && data.running)
      const noQuota = !data || (data.recompressRemaining === undefined ? 0 : data.recompressRemaining) <= 0
      const noteRemain = data && data.notesRemaining !== undefined ? data.notesRemaining : 96
      const noteLimit = data && data.notesLimit ? data.notesLimit : 96

      const renderRecompPanel = () => {
        if (!data) return null
        const rem = data.recompressRemaining === undefined ? 21684 : data.recompressRemaining
        const limit = data.recompressLimit || 21684
        const blockCommon = !canRe || noQuota || recompBusyNow
        const baseBad = baseCount < 1 || baseCount > 14
        const squareBad = chosenL1.length < 2 || chosenL1.length > 3
        const cubeBad = chosenL2.length !== 2
        const segOpts = segments.map((r, i) => h('option', { key: r.id, value: i }, '#' + (i + 1) + ' ' + fmtRange(r.contentFrom || r.at, r.contentTo || r.at) + ' · ' + String(r.preview || '').slice(0, 24)))
        const checkRow = (list, selected, toggle, emptyText) => list.length === 0
          ? h('span', { className: 'ck-note' }, emptyText)
          : h('div', { className: 'ck-check-list' }, list.map((r) => h('label', { key: r.id, className: 'ck-check-item', title: fmtRange(r.contentFrom || r.at, r.contentTo || r.at) + ' · ' + (r.preview || '') },
              h('input', { type: 'checkbox', checked: selected.includes(r.id), onChange: () => toggle(r.id) }),
              h('span', { className: 'ck-badge' }, recordKindText(r)),
              h('span', { className: 'ck-check-text' }, fmtRange(r.contentFrom || r.at, r.contentTo || r.at) + ' · ' + String(r.preview || '').slice(0, 30)),
            )))
        return h('section', { className: 'ck-recomp' },
          h('div', { className: 'ck-recomp-head' },
            h('div', null,
              h('div', { className: 'ck-section-title' }, '重压'),
              h('div', { className: 'ck-note' }, '重压只吃段；重压平方只吃 2–3 个重压；重压立方只吃正好 2 个重压平方，不能混层。全局还剩 ' + rem + ' / ' + limit + ' 次，正常压缩不扣。'),
            ),
            h('button', { type: 'button', className: 'ck-btn ck-btn-sm', onClick: () => setRecompOpen(!recompOpen) }, recompOpen ? '收起' : '展开'),
          ),
          recompOpen && h('div', null,
            !canRe && h('div', { className: 'ck-note', style: { marginTop: '8px' } }, '重压只能在同一个对话里选段，先打开一个对话。'),
            noQuota && h('div', { className: 'ck-note', style: { marginTop: '8px' } }, '21684 次重压已经用完了。'),
            h('div', { className: 'ck-recomp-row' },
              h('span', { className: 'ck-recomp-label' }, '重压'),
              segments.length === 0
                ? h('span', { className: 'ck-note' }, '还没有正常压缩产生的段；先去压一次。')
                : h('span', { style: { display: 'contents' } },
                    h('span', { className: 'ck-note' }, '从'),
                    h('select', { className: 'ck-select', value: startI, onChange: (e) => { const v = Number(e.target.value); setSegStart(v); if (v > endI) setSegEnd(v) } }, segOpts),
                    h('span', { className: 'ck-note' }, '到'),
                    h('select', { className: 'ck-select', value: endI, onChange: (e) => { const v = Number(e.target.value); setSegEnd(v); if (v < startI) setSegStart(v) } }, segOpts),
                    h('span', { className: 'ck-badge' + (baseCount > 14 ? ' ck-badge-warn' : '') }, baseCount + ' 段'),
                    h('button', { type: 'button', className: 'ck-btn ck-btn-sm ck-btn-primary', disabled: blockCommon || baseBad, onClick: () => runRecompress(baseIds) }, recompBusyNow ? '压着…' : '压成重压'),
                  ),
            ),
            h('div', { className: 'ck-recomp-row' },
              h('span', { className: 'ck-recomp-label' }, '重压平方'),
              checkRow(l1nodes, selL1, toggleL1, '还没有重压节点，先做一次重压。'),
              h('span', { className: 'ck-badge' + (chosenL1.length > 3 ? ' ck-badge-warn' : '') }, chosenL1.length + '/3'),
              h('button', { type: 'button', className: 'ck-btn ck-btn-sm ck-btn-primary', disabled: blockCommon || squareBad, onClick: () => runRecompress(chosenL1) }, recompBusyNow ? '压着…' : '压成平方'),
            ),
            h('div', { className: 'ck-recomp-row' },
              h('span', { className: 'ck-recomp-label' }, '重压立方'),
              checkRow(l2nodes, selL2, toggleL2, '还没有重压平方节点。'),
              h('span', { className: 'ck-badge' + (chosenL2.length > 2 ? ' ck-badge-warn' : '') }, chosenL2.length + '/2'),
              h('button', { type: 'button', className: 'ck-btn ck-btn-sm ck-btn-primary', disabled: blockCommon || cubeBad, onClick: () => runRecompress(chosenL2) }, recompBusyNow ? '压着…' : '压成立方'),
            ),
          ),
        )
      }

      const renderTimeline = () => {
        if (!data) return null
        return h('section', { className: 'ck-tl' },
          h('div', { className: 'ck-tl-head' },
            h('div', null,
              h('div', { className: 'ck-section-title' }, '时间线'),
              h('div', { className: 'ck-note' }, '底下是时间，上面浮着上下文；单击看详情，双击尝试修改。普通压缩 AI 6 小时 / 你 96 小时可改，重压和补记 5 小时。' + (sid ? '只显示当前对话的顶层' : '显示全部对话的顶层') + (hiddenCount > 0 ? '；被重压收进去的 ' + hiddenCount + ' 条藏在重压详情里' : '') + (otherCount > 0 ? '；其他对话还有 ' + otherCount + ' 条' : '')),
            ),
            h('div', { className: 'ck-tl-tools' },
              h('span', { className: 'ck-badge' }, '重压 ' + (data.recompressRemaining === undefined ? 21684 : data.recompressRemaining) + '/' + (data.recompressLimit || 21684)),
              h('span', { className: 'ck-badge' }, '补记 ' + noteRemain + '/' + noteLimit),
              h('button', { type: 'button', className: 'ck-btn ck-btn-sm', disabled: noteRemain <= 0, title: noteRemain <= 0 ? '96 次补记已经用完了' : '在一段缺失的时间补上下文', onClick: () => openNoteAt(new Date().toISOString()) }, '＋ 补上下文'),
              h('button', { type: 'button', className: 'ck-btn ck-btn-sm', title: '缩小时间线', onClick: () => setZoom((z) => Math.max(0.6, Math.round((z - 0.2) * 10) / 10)) }, '－'),
              h('span', { className: 'ck-note' }, Math.round((zoom || 1) * 100) + '%'),
              h('button', { type: 'button', className: 'ck-btn ck-btn-sm', title: '放大时间线', onClick: () => setZoom((z) => Math.min(3, Math.round((z + 0.2) * 10) / 10)) }, '＋'),
            ),
          ),
          h('div', { className: 'ck-tl-legend' }, '只显示没被收进重压的顶层：上为重压立方 / 重压平方 / 重压，下为普通压缩段与补记；时间轴在最底'),
          rootRecords.length === 0
            ? h('div', { className: 'ck-tl-empty' }, '这里还没有压缩记录。先点右上角「立即压一次」，或者补一段上下文。')
            : h(Timeline, { records: rootRecords, selectedId: selectedId, onOpen: (id, edit) => openRecord(id, { edit: edit }), onGap: (iso) => openNoteAt(iso), zoom: zoom }),
        )
      }

      const renderDetail = () => {
        if (!detail) return h('section', { className: 'ck-detail ck-detail-empty' },
          h('h2', null, '点时间线上的上下文看详情'),
          h('p', null, '单击看，双击尝试修改；普通压缩 AI 6 小时 / 你 96 小时可改，重压和补记 5 小时。重压节点还能往下看被它压进肚里的段。'))
        const locked = detail.editLocked === true
        const userLocked = detail.userEditLocked === undefined ? locked : detail.userEditLocked === true
        const userRemain = detail.userRemainingMs === undefined ? detail.remainingMs : detail.userRemainingMs
        const aiLocked = detail.aiEditLocked === undefined ? locked : detail.aiEditLocked === true
        const aiRemain = detail.aiRemainingMs === undefined ? detail.remainingMs : detail.aiRemainingMs
        const editable = editing && !locked
        return h('section', { className: 'ck-detail' },
          h('div', { className: 'ck-detail-head' },
            h('div', null,
              h('div', { className: 'ck-detail-title' }, recordKindText(detail) + ' · ' + fmtRange(detail.contentFrom, detail.contentTo)),
              h('div', { className: 'ck-muted' }, '会话 ' + String(detail.sessionId || '').slice(0, 14) + '… · 入库 ' + fmtTime(detail.at) + (detail.contentTimeEstimated ? ' · 内容时间按压缩时间估的' : '')),
            ),
            h('div', { className: 'ck-actions', style: { marginTop: 0 } },
              h('button', { type: 'button', className: 'ck-btn ck-btn-sm', onClick: closeDetail }, '收起'),
              !editing && h('button', { type: 'button', className: 'ck-btn ck-btn-sm ck-btn-primary', disabled: locked, title: locked ? '你的修改时间已经过了，只读' : '修改这段记忆', onClick: () => setEditing(true) }, '修改内容'),
              editing && h('button', { type: 'button', className: 'ck-btn ck-btn-sm', onClick: cancelEdit }, '取消'),
              editing && h('button', { type: 'button', className: 'ck-btn ck-btn-primary ck-btn-sm', disabled: busy || locked || (!dirty && feedback === (detail.feedback || '')), onClick: save }, busy ? '保存中…' : '保存修改'),
            ),
          ),
          h('div', { className: 'ck-meta' },
            h('span', { className: 'ck-badge' }, recordKindText(detail)),
            h('span', { className: 'ck-badge ' + (userLocked ? 'ck-badge-warn' : 'ck-badge-edit'), title: '你的修改截止：' + fmtTime(detail.userEditableUntil || detail.editableUntil) }, userLocked ? '你：已锁' : ('你：还能改 ' + fmtRemain(userRemain))),
            h('span', { className: 'ck-badge ' + (aiLocked ? 'ck-badge-warn' : 'ck-badge-edit'), title: 'AI 的修改截止：' + fmtTime(detail.aiEditableUntil || detail.editableUntil) }, aiLocked ? 'AI：已锁' : ('AI：还能改 ' + fmtRemain(aiRemain))),
            detail.beforeTokens !== undefined && detail.beforeTokens !== null && h('span', { className: 'ck-badge' }, fmtNum(detail.beforeTokens) + ' → ' + fmtNum(detail.afterTokens) + ' token'),
            detail.beforeChars !== undefined && detail.beforeChars !== null && h('span', { className: 'ck-badge' }, fmtNum(detail.beforeChars) + ' → ' + fmtNum(detail.afterChars) + ' 字'),
            detail.kind === 'recompress' && h('span', { className: 'ck-badge' }, '含 ' + (detail.leafCount || 0) + ' 段' + (detail.level > 1 ? '（直接展开）' : '')),
            detail.edited && h('span', { className: 'ck-badge ck-badge-edit' }, '改过 ' + detail.editCount + ' 次'),
            detail.pendingEdit && h('span', { className: 'ck-badge ck-badge-warn' }, '改动待写回'),
            detail.contentTimeEstimated && h('span', { className: 'ck-badge ck-badge-warn' }, '时间为估计'),
          ),
          h('label', { className: 'ck-label' }, editable ? '压缩后的记忆（可修改）' : '压缩后的记忆（只读）'),
          editable
            ? h('textarea', { className: 'ck-textarea', value: draft, spellCheck: false, disabled: busy, onChange: (e) => { setDraft(e.target.value); setDirty(true); dirtyRef.current = true } })
            : h('div', { className: 'ck-readonly' }, detail.digest || '（空）'),
          editing && h('label', { className: 'ck-label' }, '这次哪里不像我（可以空着，会记进范例里）'),
          editing && h('input', { className: 'ck-input ck-input-wide', value: feedback, disabled: locked, placeholder: '比如：太像报告了 / 把当时的语气磨掉了 / 漏了答应过的事…', onChange: (e) => { setFeedback(e.target.value); setDirty(true); dirtyRef.current = true } }),
          h('div', { className: 'ck-actions' },
            !editing && h('span', { className: 'ck-note' }, locked ? '你的修改时间已经过了，只能看。' : '双击时间线上的卡片也可以直接打开修改。'),
            editing && !locked && detail.originalDigest && h('button', { type: 'button', className: 'ck-btn ck-btn-sm', onClick: () => { setDraft(detail.originalDigest || ''); setDirty(true); dirtyRef.current = true } }, '换回底稿'),
            editing && locked && h('span', { className: 'ck-note' }, '已锁定：你的修改时间已经过了，只能看。'),
            detail.kind === 'compression' && h('button', { type: 'button', className: 'ck-link', onClick: () => setShowSource(!showSource) }, showSource ? '收起被压掉的原话' : '看看被压掉的原话'),
          ),
          showSource && h('pre', { className: 'ck-source' }, source || '（这条没留下原文摘录）'),
          detail.kind === 'recompress' && h('div', null,
            h('label', { className: 'ck-label' }, '被压缩的段（' + ((leaves && leaves.length) || detail.leafCount || 0) + ' 段）'),
            h('div', { className: 'ck-note' }, (detail.level > 1 ? '重压平方/立方直接展开到底下的段，不展开中间的重压节点。' : '这些是这次重压选中的段。') + '它们不再单独出现在时间线上；点「打开/修改」能看原文或改字（普通压缩按 AI 6 小时 / 你 96 小时算，这份重压总结不会跟着变）。'),
            leaves && leaves.length
              ? h('div', { className: 'ck-leaves' }, leaves.map((leaf) => h('details', { className: 'ck-leaf', key: leaf.id },
                  h('summary', null, h('span', { className: 'ck-badge' }, '段'), ' ' + fmtRange(leaf.contentFrom || leaf.at, leaf.contentTo || leaf.at) + ' · ' + String(leaf.preview || '').slice(0, 70),
                    h('button', { type: 'button', className: 'ck-link', style: { marginLeft: '8px' }, onClick: (e) => { e.preventDefault(); e.stopPropagation(); openRecord(leaf.id, { edit: true }) } }, '打开/修改')),
                  h('pre', { className: 'ck-source' }, leaf.digest || leaf.preview || '（空）'),
                )))
              : h('div', { className: 'ck-note' }, '没有找到底下的段'),
          ),
          editing && locked && h('div', { className: 'ck-note' }, '这段已锁定，无法保存修改。'),
        )
      }

      const renderNoteModal = () => {
        if (!noteOpen || !data) return null
        return h('div', { className: 'ck-modal-backdrop', onClick: (e) => { if (e.target === e.currentTarget && !noteBusy) setNoteOpen(false) } },
          h('div', { className: 'ck-modal', role: 'dialog', 'aria-modal': true },
            h('div', { className: 'ck-detail-title' }, '补一段上下文'),
            h('div', { className: 'ck-note', style: { marginTop: '6px' } }, '补记只留在时间线档案里，不写回当时的会话；每段补记从添加时起 5 小时内可改。还剩 ' + noteRemain + ' / ' + noteLimit + ' 次。'),
            h('label', { className: 'ck-label' }, '放在哪个时间'),
            h('input', { type: 'datetime-local', className: 'ck-input ck-input-wide', value: noteWhen, onChange: (e) => setNoteWhen(e.target.value) }),
            h('label', { className: 'ck-label' }, '上下文内容'),
            h('textarea', { className: 'ck-textarea ck-note-textarea', value: noteText, spellCheck: false, onChange: (e) => setNoteText(e.target.value) }),
            h('div', { className: 'ck-actions' },
              h('button', { type: 'button', className: 'ck-btn ck-btn-primary', disabled: noteBusy || !String(noteText || '').trim() || noteRemain <= 0, onClick: submitNote }, noteBusy ? '存着…' : '补上'),
              h('button', { type: 'button', className: 'ck-btn', disabled: noteBusy, onClick: () => setNoteOpen(false) }, '算了'),
            ),
          ),
        )
      }

      return h('div', { className: 'ck-page' },
        h('div', { className: 'ck-wrap' },
          h('header', { className: 'ck-head' },
            h('div', { className: 'ck-titlebox' },
              h('h1', null, '记忆压缩'),
              h('p', { className: 'ck-sub' }, '到点或到量把前面的聊天收成一页；时间线看记忆，重压可以分层再凝练。普通压缩 AI 6 小时 / 你 96 小时可改，重压和补记 5 小时。'),
            ),
            h('div', { className: 'ck-head-actions' },
              h('button', { type: 'button', className: 'ck-btn', onClick: onBack }, '回到对话'),
              h('button', { type: 'button', className: 'ck-btn ck-btn-primary', disabled: busy || !sid, onClick: compressNow, title: sid ? '把当前对话前面的聊天压成一页' : '还没有打开的对话' },
                CompressIcon(15), busy ? '压着…' : '立即压一次')),
            ),
          err !== '' && h('div', { className: 'ck-banner ck-banner-err' }, '连不上压缩管家：' + err + '。重启 DSH 后这个页面才会通。'),
          !data && err === '' && h('div', { className: 'ck-banner ck-banner-ok' }, '正在量当前对话的上下文…'),
          msg !== '' && h('div', { className: 'ck-banner ck-banner-ok' }, msg),
          data && h('section', { className: 'ck-status' },
            h('div', { className: 'ck-status-item' },
              h('span', { className: 'ck-status-label' }, '当前对话'),
              h('span', { className: 'ck-status-value' }, cur.live ? (fmtNum(cur.tokens) + ' / ' + fmtNum(cur.windowTokens) + ' token（' + occupancy + '%）') : '没连着会话')),
            h('div', { className: 'ck-meter', title: '上下文占用' }, h('div', { className: 'ck-meter-fill', style: { width: occupancy + '%' } })),
            h('div', { className: 'ck-status-item' },
              h('span', { className: 'ck-status-label' }, '下次自动压缩'),
              h('span', { className: 'ck-status-value' }, data.enabled ? (data.due && data.due.length > 0 ? '到点了，等这一轮聊完就压' : (data.nextRun ? data.nextRun.label : '还没设时间')) : '到点自动压缩关着')),
            h('div', { className: 'ck-status-item' },
              h('span', { className: 'ck-status-label' }, '现在'),
              h('span', { className: 'ck-status-value' }, data.running ? '正在整理…' : (data.lastSkip || (cur.live && cur.turnOpen ? '正在聊天' : (cur.live ? (cur.foldable === true ? '可以压 ' + fmtNum(cur.foldTokens) + ' token' : '空闲') : '空闲')))))),
          data && h('section', { className: 'ck-config' },
            h('span', { className: 'ck-config-title' }, '压缩时间'),
            h('label', { className: 'ck-switch' },
              h('input', { type: 'checkbox', checked: !!data.enabled, onChange: toggleEnabled }),
              h('span', null, '到点自动压')),
            (timesDraft || []).map((t) => h('span', { className: 'ck-chip', key: t }, t,
              h('button', { type: 'button', title: '去掉这个时间', onClick: () => removeTime(t) }, '×'))),
            h('input', { type: 'time', className: 'ck-input', value: newTime, onChange: (e) => setNewTime(e.target.value), 'aria-label': '加一个压缩时间' }),
            h('button', { type: 'button', className: 'ck-btn ck-btn-sm', onClick: addTime }, '加'),
            h('button', { type: 'button', className: 'ck-btn ck-btn-sm ck-btn-primary', disabled: !configDirty || savingConfig, onClick: saveTimes }, savingConfig ? '存着…' : '存时间'),
            h('span', { className: 'ck-config-title', style: { marginLeft: '8px' } }, '整理方式'),
            h('select', { className: 'ck-select', value: data.styleMode || 'llm', onChange: (e) => changeStyleMode(e.target.value) },
              h('option', { value: 'llm' }, '模型按文风整理'),
              h('option', { value: 'mechanical' }, '直接用原话底稿'))),
          data && h('section', { className: 'ck-config' },
            h('span', { className: 'ck-config-title' }, '到量压缩'),
            h('label', { className: 'ck-switch' },
              h('input', { type: 'checkbox', checked: !!data.thresholdEnabled, onChange: toggleThreshold }),
              h('span', null, '占用达到')),
            h('input', { type: 'number', className: 'ck-input ck-config-num', min: 10, max: 88, step: 1, value: thresholdDraft, onChange: (e) => { setThresholdDraft(e.target.value); setThresholdDirty(true); thresholdDirtyRef.current = true }, 'aria-label': '到量压缩阈值百分比' }),
            h('span', null, '% 就自动压'),
            h('button', { type: 'button', className: 'ck-btn ck-btn-sm ck-btn-primary', disabled: !thresholdDirty || savingThreshold, onClick: saveThreshold }, savingThreshold ? '存着…' : '存阈值'),
            h('span', { className: 'ck-note' }, '10–88%，要低于救援的 90%；到点后长工具链会在每步请求前兜底'),
          ),
          renderRecompPanel(),
          renderTimeline(),
          renderDetail(),
          data && h('section', { className: 'ck-style' },
            h('div', { className: 'ck-style-head' },
              h('div', null,
                h('div', { className: 'ck-style-title' }, '文风档案与成长'),
                h('div', { className: 'ck-muted' }, '档案会随每次压缩一起交给模型；你改过的记忆会存成范例（现在 ' + (data.examples || 0) + ' 条），下次整理时学着写。')),
              h('button', { type: 'button', className: 'ck-btn ck-btn-sm', onClick: () => setStyleOpen(!styleOpen) }, styleOpen ? '收起' : '打开文风档案')),
            styleOpen && h('div', null,
              h('hr', { className: 'ck-hr' }),
              h('textarea', { className: 'ck-textarea', value: styleDraft, spellCheck: false, onChange: (e) => { setStyleDraft(e.target.value); setStyleDirty(true); styleDirtyRef.current = true } }),
              h('div', { className: 'ck-actions' },
                h('button', { type: 'button', className: 'ck-btn ck-btn-primary', disabled: savingStyle || !styleDirty, onClick: saveStyle }, savingStyle ? '存着…' : '保存文风档案'),
                h('span', { className: 'ck-note' }, '文风档案存在 ~/.dsh/context-keeper/style.md，随时能改。')))),
          data && data.apiUsage && h(ApiCurve, { usage: data.apiUsage, range: apiRange, onChangeRange: setApiRange }),
        ),
        renderNoteModal(),
      )
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.effect(() => installStyles(), 'context-keeper: styles')
        const layout = ctx.get && ctx.get('layout')
        const openPage = () => { try { layout && layout.selectPanel && layout.selectPanel('context-keeper') } catch (e) {} }
        const goBack = () => { try { layout && layout.selectPanel && layout.selectPanel(null) } catch (e) {} }
        ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
          name: 'conversation.input.left', id: 'keeper-compress', order: 25,
        }, (props) => h(KeeperButton, { sessionId: props.sessionId })))
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main', key: 'context-keeper',
        }, (props) => h(KeeperPage, Object.assign({}, props, { onBack: goBack }))))
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: 'context-keeper', order: 55, label: '记忆压缩',
        }, KeeperMark))
        void openPage
      },
    }
  }
})
