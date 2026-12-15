# ✨ Complete Feature Matrix — Unlockt v8.0

## 1. Instagram Saved Collections Scraper (Chrome Extension MV3)
- **Zero-Password Browser Bridge:** Authenticates through your active Chrome/Edge/Brave Instagram session (`cookies` + `activeTab`), streaming saved items directly to `localhost:3000`.
- **4 Extraction Modes:**
  - `Sync New` — delta sync stopping at the most recent archived timestamp.
  - `Full Sync` — traverses your entire saved archive with randomized human-like jitter (`1.2s–2.8s`).
  - `Continue` — resumes interrupted syncs via persistent cursor checkpoints.
  - **Per-Collection Folder Sync & Custom URL Parser:** Paste any `instagram.com/<user>/saved/<folder>/<id>/` link to archive specific collections on demand.
- **Format Coverage:** Extracts **Reels** (HD 9:16 video + audio track metadata), **Single Image Posts**, **Multi-Slide Carousels** (all slide URLs + captions + dimensions), and **Audio** bookmarks.

## 2. Offline Vault, Carousel Studio & Media Caching Engine
- **Smart Queue & Skip-Then-Retry Download Engine:** Skips temporarily failing or rate-limited CDN URLs on the first pass and retries them cleanly after active downloads finish, ensuring zero queue stalls.
- **Carousel Studio & High-Res Collage Maker:** Browse multi-slide posts slide-by-slide, download batch `.ZIP` slide packs (`archiver`), or stitch high-resolution multi-slide collages (`sharp`).
- **Disk & Size Management:** Caches permanent local thumbnails (`thumbnails/`), full MP4s (`videos/`), compressed `<10MB` FFmpeg variants (`videos_under10mb/`), folder exports (`collections/`), and gzip snapshots (`data/backups/`).

## 3. HyperSearch v3 — 100% Offline Multimodal AI Search
- **Offline 512d CLIP Vectors + LanceDB:** Conceptual visual & semantic text search without paying for external APIs.
- **Exact-Phrase-First 6-Tier Ranking:** Prioritizes exact multi-word phrase matches before token & visual matches, eliminating partial substring noise.
- **Skin-Safe HSV Color Grounding:** Searches foreground garment/object colors cleanly with calibrated relevance percentages.
- **Natural Language Count & Style Queries:** Supports English, Arabic (with normalization), Russian, and 8 more languages, editing-style detection, OCR (`tesseract.js`), explainable match reasons, and exact timestamps.

## 4. 3D Space Interactive Media Galaxy & 9:16 Cinema Reel Studio
- **3D Space:** Fly through every collection as 3D orbiting planets or switch to `Sphere`, `Spiral`, and `9:16 Wall` modes with hover video previews, slice pagination, and size/spacing/speed controls.
- **9:16 Cinema Reel Studio:** Render 1080×1920 60fps H.264 MP4 promos via FFmpeg across 12 studio formats (AI Search Reveal, Vault Wrapped, Visual Twin Split-Screen, 35mm Kodak Film Strip, Multi-Reel Moodboard, etc.) and 10 kinetic hook templates.

## 5. Creator Analytics, True Viral Outliers & Data Integrity
- **True Multi-Baseline Viral Outliers:** Separates `vs Creator` (median excluding self), `vs Niche` (collection median with >=20 items), and `vs Archive median`, with confidence chips (`High`, `Medium`, `Low`, `Very low`).
- **Unknown ≠ 0 Metric Separation:** Averages likes/views only over items with known metrics (`> 0`), displaying exact data coverage and separating unknown Reel views from Photos/Carousels (`Views N/A`).
- **Duplicate Collection Merger with Undo:** Detects case/whitespace duplicate folders and merges them losslessly while remapping future sync aliases automatically (`POST /api/collections/merge`, `POST /api/collections/merge/undo`).

## 6. Brand Leads CRM, Lead Hunter Studio, 1-Click Proposal Deck & Visual Lead Cleaner
- **Brand Discovery & Lookalike Snowball:** Mine brands from saved collections/@mentions or discover lookalike accounts with **2 Reels + 1 Post/Carousel** mixed media fetching (plus automatic carousel & post/reel fallback).
- **Session Deduplication:** Repeat searches on the same seed/query merge into a single session, with 1-click **Merge Dupes** for existing sessions.
- **Full-Screen 3D-CoverFlow Visual Lead Cleaner:** Drag-to-swipe (`← Delete`, `→ Keep`, `↑ Push to CRM / Proposal`), keyboard shortcuts (`D`/`S`/`K`/`P`/`E`/`Z`), lossless Undo stack, flanking 3D ghost previews, and live bottom filmstrip minimap across both Lead Hunter and CRM leads.
- **1-Click Editable Proposal Deck & Excel/PDF Exports:** Generate A4 printable HTML/PDF campaign decks (`/api/leads/proposal/:username`) and 3-sheet styled `.xlsx` workbooks directly from CRM or Lead Hunter.

## 7. Built-In Local MCP Server (Model Context Protocol)
- JSON-RPC 2.0 endpoint at `POST /api/mcp` exposing `search_vault`, `get_hook_bank`, `get_viral_outliers`, `get_trending_audio`, and `list_collections` for Claude, Cursor, Windsurf, and custom AI agents.

