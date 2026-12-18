# Changelog

## 0.1.0 — 2026-12-18

First public release.

- Scheduled compression (default 12:00, 18:00 and 21:00) and threshold-triggered compression (default 80%, configurable 10–88%).
- First-person memory checkpoints written back into the session, with LLM and mechanical (verbatim) modes.
- Editable memories with per-record edit windows: normal compressions AI 6 h / user 96 h, recompressions and notes 5 h.
- Hierarchical recompression: recompression, recompression² and recompression³, with a global budget of 21684 operations.
- Timeline panel, details, notes, style file and an edit-learned example bank.
- Global DSH model-call frequency chart.
- Local-only HTTP API with a per-run token and loopback origin checks.
- Installable as a DSH bundle with locale metadata and an icon.
