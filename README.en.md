# Context Keeper · dsh-context-diary

Folds long sessions into a page of first-person memory instead of wiping them.

[中文](README.md) · [Changelog](CHANGELOG.md) · [MIT License](LICENSE)

> This is the public release of the DSH plugin “Context Keeper”. The package is called `dsh-context-diary` because `dsh-context-keeper` is already taken on npm. The internal plugin id, the `context_keeper` tool and the `~/.dsh/context-keeper` data directory keep the original working name.

## What it does

- **Scheduled compression**: by default at 12:00, 18:00 and 21:00, it looks for idle main sessions and replaces an earlier stretch of conversation with a compact memory. Sessions that are mid-turn wait for the turn to end; subagent sessions are skipped.
- **Threshold compression**: compresses when context occupancy reaches a configurable ratio (default 80%, range 10–88%), and checks again before each long tool-chain request so a turn does not run into the window.
- **First-person memory**: in LLM mode the current model rewrites a mechanical excerpt using your style file; in `mechanical` mode the verbatim digest is kept. A normal compression is written back into the session as a checkpoint.
- **Review and edit**: the “记忆压缩” (memory compression) panel shows a timeline. Click a card for details, double-click to edit while the edit window is open. Edits to normal compressions are written back and also stored as style examples.
- **Hierarchical recompression**: 1–14 contiguous normal compressions can become a recompression; 2–3 recompressions become a recompression²; exactly 2 recompression² nodes become a recompression³. Levels cannot be mixed, consumed nodes cannot be selected again, and the global budget is 21684 recompressions. Normal compressions do not consume it.
- **Notes**: up to 96 notes fill in a missing stretch of time. Notes are archive-only and are not written into the session.
- **Style and growth**: `style.md` is the model-facing writing style; your edits feed an example bank. The file can be edited in the panel.
- **API call rate**: counts global DSH model calls and charts 24-hour and 7-day series; at startup it backfills some history from open sessions.
- **Agent tool**: registers `context_keeper`, which can report status, fold, list/read/edit memories, recompress, add notes, change config and set the style.

## Requirements

- DSH `0.3.0-rc.4` or a compatible 0.3.x release (`engines.dsh` is `^0.3.0-rc.4`). Only `0.3.0-rc.4` has been exercised.
- Node 20+ according to this package; DSH itself requires Node `^24.22.3 || >=26.13.1`.
- [`dsh-context-rescue`](https://github.com/Lequait/dsh-context-rescue) `0.2.8` (MIT). The plugin uses its session measurement, fold and digest helpers.
- A **local** DSH Web GUI: the panel calls `http://127.0.0.1:61827` and only accepts loopback browser origins.

## Install

There is no build step. Clone and install dependencies first:

```bash
git clone https://github.com/f2r5r5m8gw-sys/dsh-context-diary.git
cd dsh-context-diary
npm install --omit=dev        # or: pnpm install --prod
```

Then, in DSH, open **Plugins → Add plugin** and select this folder. Reload the page or start a new session after it loads; the “记忆压缩” item appears in the sidebar and a “压缩记忆” button appears at the left of the composer.

Notes:

- A local-directory install links this checkout. Dependencies must already be present in its `node_modules`; otherwise `dsh-context-rescue` will not resolve at startup.
- If an older copy installed under the working name `dsh-context-keeper` is running on the same machine, do not enable both in one profile: they fight over port 61827 and use the same data directory.
- “连不上压缩管家” (cannot reach the keeper) usually means the plugin has not started, the port is taken, or the page is not served from `http://127.0.0.1` / `http://localhost`.

## Usage

1. Open “记忆压缩” in the sidebar. It shows status, compression times and threshold, then the recompression panel, timeline and details.
2. Click a timeline card to read a memory; double-click to try editing it. Edits to normal compressions are written back to the session.
3. Use “＋ 补上下文” to add a note in a gap of time. Notes stay in the archive.
4. In the recompression panel, check nodes to compress them into recompression / recompression² / recompression³.
5. Expand “文风档案” to change the writing style; the next compression uses it.
6. The “压缩记忆” button left of the composer folds the current session on demand. Agents can call the `context_keeper` tool for the same actions.

### Edit windows

| Record | Who | How long | Starts from |
| --- | --- | --- | --- |
| Normal compression (including segments consumed by recompressions) | AI | 6 hours | latest content time |
| Normal compression | User | 96 hours | latest content time |
| Recompression (all levels) | AI and user | 5 hours | the moment it was created |
| Note | AI and user | 5 hours | the moment it was added |

Editing does not extend a window; after it expires the record is read-only. Editing a normal compression affects what is written back to the session and feeds the example bank. A recompressed leaf may still be editable, but the recompression summary above it will not update automatically.

### What is written back

- **Normal compressions** and their edits replace the older messages in the session; later model reads see your edited version.
- **Recompressions** and **notes** live only in the local timeline archive. They help you review, distill and fill gaps, but they do not change the compression memory currently used in the session.

## Configuration

The file lives at `~/.dsh/context-keeper/config.json` (set `CONTEXT_KEEPER_DIR` to relocate the whole data directory). Common fields:

| Field | Default | Meaning |
| --- | --- | --- |
| `enabled` | `true` | enable scheduled compression |
| `times` | `["12:00", "18:00", "21:00"]` | daily times, `HH:MM`, at least one |
| `thresholdEnabled` | `true` | enable threshold compression |
| `thresholdRatio` | `0.8` | occupancy threshold, 10%–88% |
| `styleMode` | `"llm"` | `llm` (rewrite with the style file) or `mechanical` (verbatim digest) |
| `assistantName` | `"助手"` | how the memory refers to the assistant, 1–40 characters |
| `userName` | `"用户"` | how the memory refers to the user, 1–40 characters |

The panel can change times, the threshold switch/ratio and the digest mode. The name fields can be changed through the `context_keeper` tool’s `config` action or by editing `config.json` and reloading the plugin. `style.md` is generated on first start using the names at that moment; changing names later does not rewrite an existing `style.md`, so edit the style file if you want the names there to change too.

Other tuning knobs in the same file: `targetRatio`, `retainRatio`, `retainMinTokens`, `retainMaxTokens`, `minFoldTokens`, `maxDigestChars`, `maxTokens` and `timeoutMs`; defaults are in `DEFAULTS` in `lib/index.js`. `port` defaults to 61827, but the client URL is currently hardcoded to that port; changing the port additionally requires editing `client.js`.

## Data and privacy

Data defaults to `~/.dsh/context-keeper/`:

| File | Contents |
| --- | --- |
| `config.json` | settings |
| `style.md` | writing style |
| `examples.json` | recent edit examples |
| `history.json` | record metadata and digests |
| `records/*.md` | full record for each compression |
| `records/*.source.md` | raw excerpts that were folded |
| `state.json` | schedule and quota state |
| `api-usage.json` | model call counts |
| `trace.log` | debug log |

- No telemetry and no separate external service. In `styleMode: "llm"`, the selected conversation excerpt goes to the model configured in DSH; `mechanical` does a local digest only.
- Records and raw excerpts stay on this machine. The plugin attempts to create the directory with mode `0700` and files with `0600` (best effort; not enforced on Windows); protect the directory like your chat history.
- The panel’s local HTTP server binds only to `127.0.0.1`. A token is generated on each start and handed to the local page via `/api/handshake`; CORS is limited to `localhost` / `127.0.0.1` / `[::1]` origins. This keeps other websites out, not other programs on the same machine. Do not expose the port to another network.

## Known limitations

- Version `0.1.0`, written against DSH `0.3.0-rc.4`. DSH or `dsh-context-rescue` upgrades may require changes.
- The model-facing prompts and the UI are currently in Chinese; only the plugin-manager title/description are localized.
- Scheduled compression needs DSH to be running and only handles visible idle main sessions.
- Recompressions and notes are not written back to the session; they are a local archive layer.
- The panel expects a local DSH Web page; access through a LAN or another client may not connect.
- Scheduled compression is best-effort: a busy session, no idle session, or an open compaction transaction will skip a run until the next one.

## Development and tests

```bash
npm install
npm test        # features: 39 checks; smoke: 9 checks
npm run check   # syntax checks for the two entry files
```

The tests boot isolated plugin instances in temporary directories on ports 61998/61999, never touch `~/.dsh/context-keeper`, and remove their temporary directory afterwards. They use a mocked DSH context and cover compression, editing, recompression levels, quotas, edit windows, the per-run token, CORS and configuration; browser visuals are not covered.

Issues and pull requests are welcome. Run `npm test` before sending a change.

## License and credits

MIT; see [LICENSE](LICENSE).

- [dsh-context-rescue](https://github.com/Lequait/dsh-context-rescue) by Lequait (MIT): session measurement, folding and digest helpers.
- DeepSeek Harness, for giving this kind of folding, remembering, editing plugin a place to grow.
