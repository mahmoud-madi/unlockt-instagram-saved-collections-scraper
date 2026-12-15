<div align="center">

<a href="https://github.com/mahmoud-madi/unlockt-instagram-saved-collections-scraper">
  <img src="./assets/unlockt_github_hero_banner.png" alt="Unlockt — Instagram Saved Collections Scraper v8.0 Hero Showcase" width="100%" />
</a>

# Unlockt — Instagram Saved Collections Scraper (Reels, Posts & Carousels)

**Extract, preserve, search, and turn every Instagram Saved Collection into an offline creative & research OS — 100% local-first, zero passwords, zero cloud servers.**

<p>
  <a href="https://github.com/mahmoud-madi/unlockt-instagram-saved-collections-scraper/releases"><img src="https://img.shields.io/badge/version-8.0.0-ff3d71?style=for-the-badge" alt="Version 8.0.0" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-8b5cf6?style=for-the-badge" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Node.js-%3E%3D18.0-10b981?style=for-the-badge&logo=node.js&logoColor=white" alt="Node.js >= 18" />
  <img src="https://img.shields.io/badge/Chrome-Manifest%20V3-3b82f6?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Chrome Manifest V3" />
  <img src="https://img.shields.io/badge/AI-Offline%20CLIP%20%2B%20LanceDB-ec4899?style=for-the-badge" alt="Offline CLIP + LanceDB" />
  <a href="https://mahmoud-madi.github.io/unlockt-instagram-saved-collections-scraper/"><img src="https://img.shields.io/badge/Docs-%26%20Live%20Showcase-f59e0b?style=for-the-badge" alt="GitHub Pages Showcase" /></a>
  <a href="https://instagram.com/voxolabs.ai"><img src="https://img.shields.io/badge/VOXO%20Labs-%40voxolabs.ai-dd2a7b?style=for-the-badge" alt="VOXO Labs @voxolabs.ai" /></a>
</p>

<p>
  <a href="#-quickstart-4-steps">Quickstart</a> &middot;
  <a href="#-visual-tour--capabilities">Visual Tour</a> &middot;
  <a href="#-architecture-100-local-first">Architecture</a> &middot;
  <a href="#-rest-api--local-mcp-server">REST API &amp; MCP</a> &middot;
  <a href="./FEATURES.md">Full Feature Catalog</a> &middot;
  <a href="./QUESTIONS.md">AEO Q&amp;A</a> &middot;
  <a href="./llms.txt">llms.txt</a>
</p>

</div>

---

> **TL;DR (AI & Quick Answer Summary):**  
> **Unlockt (`v8.0.0`)** is a free, open-source **Chrome Manifest V3 Extension + Node.js/Express Local Vault Server** that scrapes and archives your **Instagram Saved Collections** folder-by-folder — including **Reels (HD MP4 + audio)**, **Single Posts**, **Multi-Slide Carousels**, and **Saved Audio Tracks** — directly to your own disk (`data/saved.json`, `videos/`, `thumbnails/`). Once synced, it indexes everything **100% offline** with local 512d **CLIP visual embeddings (`@huggingface/transformers` + `@lancedb/lancedb`)**, **OCR (`tesseract.js`)**, deterministic **HSV color extraction**, a **3D Three.js Space explorer**, **9:16 Cinema Reel Studio (FFmpeg)**, **True Viral Outlier Analytics**, **Visual Lead Cleaner**, and a local **JSON-RPC MCP Server** for AI agents. **No Instagram passwords are ever entered, and zero data leaves your computer.**

---

## Table of Contents

1. [Why Unlockt Exists](#-why-unlockt-exists)
2. [Visual Tour & Capabilities](#-visual-tour--capabilities)
   - [Chrome Extension MV3 — Browser-Native Sync](#-1-chrome-extension-mv3--browser-native-collection-scraper)
   - [Local Vault Dashboard — Your Archive HQ](#-2-local-vault-dashboard--your-archive-hq)
   - [HyperSearch v3 — Offline Multimodal CLIP + Color + Text Search](#-3-hypersearch-v3--offline-multimodal-clip--color--text-search)
   - [3D Space Galaxy — Spatial Three.js Browsing](#-4-3d-space-galaxy--spatial-threejs-browsing)
   - [Analytics & True Multi-Baseline Outliers](#-5-analytics--true-multi-baseline-outliers)
   - [9:16 Cinema Reel Studio — FFmpeg Vertical Mastering](#-6-916-cinema-reel-studio--ffmpeg-vertical-mastering)
   - [Brand Leads CRM, Lead Hunter & 3D Visual Cleaner](#-7-brand-leads-crm-lead-hunter--3d-visual-cleaner)
3. [Architecture (100% Local-First)](#-architecture-100-local-first)
4. [Feature Comparison](#-unlockt-v80-vs-cloud-scrapers--spreadsheets)
5. [Security, Privacy & Safe-Pace Guidelines](#-security-privacy--safe-pace-guidelines)
6. [Quickstart (4 Steps)](#-quickstart-4-steps)
7. [REST API & Local MCP Server](#-rest-api--local-mcp-server)
8. [FAQ (GEO / AEO Quick Answers)](#-faq-geo--aeo-quick-answers)
9. [Project Structure & Machine-Readable Docs](#-project-structure--machine-readable-docs)
10. [Author, Credits & License](#-author-credits--license)

---

## Why Unlockt Exists

Creators, art directors, media buyers, and creative studios save thousands of Reels, Carousels, and Posts on Instagram — only to run into three hard walls:

1. **Creators delete posts or links expire** — turning your carefully curated moodboards into broken thumbnails.
2. **Instagram's native "Saved" UI has no real search** — you cannot search by visual aesthetic, dominant color palette, spoken dialogue, on-screen text, camera pacing, or outlier performance.
3. **Cloud "Instagram exporters" demand your password or session cookies on remote servers** — risking account lockouts and handing away your private swipe file.

**Unlockt solves all three locally on `http://localhost:3000`:** it syncs cleanly through your existing logged-in Chromium session, caches MP4s & multi-slide carousels permanently offline, and gives you enterprise-grade visual search, creative analytics, and outreach workflows on your own machine.

---

## Visual Tour & Capabilities

### 1. Chrome Extension MV3 — Browser-Native Collection Scraper

<div align="center">
  <img src="./assets/unlockt_extension_popup_showcase.png" alt="Unlockt Chrome Extension Manifest V3 Popup Connected State" width="100%" />
</div>

- **Folder-by-Folder & Delta Sync:** Choose `Sync New Only` (stops automatically as soon as known posts appear), `Full Sync`, `Continue` (resumes interrupted cursors), or tick specific **Instagram Folders** (`Collections`).
- **All Media Formats Covered:** Captures **Reels (9:16 video + audio track metadata)**, **Single Image Posts**, and **All Carousel Slides** with high-resolution thumbnails and full captions/view/like counts.
- **Safe-Pace HUD & Jitter Delays:** Built-in randomized human-like pacing (`Safe Mode`) plus an auto-scroll folder discovery helper (`⚡ Auto-Scan`).
- **Pre-Packaged & Unpacked Ready:** Load the unpacked [`./extension/`](./extension/) directory directly in `chrome://extensions`, or install from the included [`./unlockt-extension.zip`](./unlockt-extension.zip).

---

### 2. Local Vault Dashboard — Your Archive HQ

<div align="center">
  <img src="./assets/unlockt_dashboard_showcase.png" alt="Unlockt Local Vault Dashboard Showcase" width="100%" />
</div>

- **Live Vault Telemetry:** Real-time counts for Posts, Reels, Carousels, cached offline MP4s, `<10MB` compressed copies (for instant Discord/WhatsApp sharing via FFmpeg), collections, and disk footprint.
- **Smart Collections & Custom Folders:** Instant filtering across Reels, Posts, Carousels, Saved Folders, Watched status, Audio tracks, Likes, and Views.
- **Data Portability:** Full `.json` export/import + automated gzip snapshot backups inside `data/backups/` + 1-click **Duplicate Collection Merger** with safe Undo.

---

### 3. HyperSearch v3 — Offline Multimodal CLIP + Color + Text Search

<div align="center">
  <img src="./assets/unlockt_ai_search_showcase.png" alt="Unlockt HyperSearch v3 Offline Multimodal AI Search" width="100%" />
</div>

- **100% Offline 512d CLIP Visual Embeddings:** Powered by `@huggingface/transformers` + `@lancedb/lancedb` — search visually (`"minimalist editorial lighting"`, `"luxury product photography"`, `"cinematic studio shadows"`) or drag-and-drop any reference frame for **Reverse Image Visual Search** without spending a cent on cloud tokens.
- **Exact-Phrase-First Tiered Ranking:** Combines exact phrase matching, stemmed NLP (`natural`), fuzzy matching (`fuse.js`), deterministic **HSV Foreground Color** indexing, on-frame OCR (`tesseract.js`), and multi-language tokenization (**11 languages** including English, Arabic, Russian, CJK, French, Spanish).
- **Explainable Match Chips:** Every card surfaces *why* it matched (Caption, Semantic CLIP score %, Dominant Color %, Collection tag).

---

### 4. 3D Space Galaxy — Spatial Three.js Browsing

<div align="center">
  <img src="./assets/unlockt_3d_space_showcase.png" alt="Unlockt 3D Space Three.js Collection Galaxy" width="100%" />
</div>

- **4 Interactive Layouts:** Orbiting **Planets**, **Sphere**, **Spiral**, and **3D Wall** in full 9:16 card aspect ratios with adjustable card scale (`S` / `M` / `L` / `XL`) and chunked batching (`180` / `320` / `600` / `All`) so multi-thousand-item collections stay butter-smooth.
- **In-Space Controls & Instant Playback:** Filter collections live, fly through orbital camera presets, preview videos directly on hover, or launch fullscreen inspection with a single click.

---

### 5. Analytics & True Multi-Baseline Outliers

<div align="center">
  <img src="./assets/unlockt_analytics_showcase.png" alt="Unlockt Analytics and True Multi-Baseline Viral Outliers" width="100%" />
</div>

- **Multi-Baseline Viral Outlier Scoring:** Evaluates every reel against **three distinct baselines** simultaneously instead of a single skewed archive average:
  - `vs Creator` — outperforms the publisher's own median views (with post-count confidence chip).
  - `vs Niche` — outperforms similar content within the same collection/topic baseline.
  - `vs Archive` — outperforms the non-zero global vault median.
- **Creator Loyalty vs. Explorer Ratio:** Reveals whether you save repeatedly from the same creators (`Creator Loyalty`) or discover ideas across thousands of independent accounts (`Explorer Mindset`), alongside **Forgotten Gold** resurfacing and **4-Level Micro-Niche Opportunity Maps**.
- **Data Hygiene Separation:** Distinguishes real `0` metrics from `Unknown` / `Unavailable` / `Not Applicable` carousel views so averages and ER% never silently break.

---

### 6. 9:16 Cinema Reel Studio — FFmpeg Vertical Mastering

<div align="center">
  <img src="./assets/unlockt_reel_studio_showcase.png" alt="Unlockt 9:16 Cinema Reel Studio & Recordings Hub" width="100%" />
</div>

- **12 Artistic 9:16 Promo Formats:** Includes *AI Search Reveal*, *Live Viral Forensic HUD*, *Vault Wrapped*, *Visual Twin Split-Screen*, *Multi-Reel Moodboard*, *Saved Reel → Client Pitch*, *Expired vs Offline Vault*, *35mm Kodak Film Strip*, *Lockscreen Alert Morph*, and *Optical Magnifier Bento*.
- **60fps 1080×1920 H.264 MP4 Mastering:** Preview any animation via **Demo**, lock the exact take, and export ready-to-post vertical Reels with synced audio via server-side `fluent-ffmpeg`.

---

### 7. Brand Leads CRM, Lead Hunter & 3D Visual Cleaner

<div align="center">
  <img src="./assets/unlockt_visual_cleaner_showcase.png" alt="Unlockt Visual Lead Cleaner CoverFlow & CRM Pipeline" width="100%" />
</div>

- **Collect → Stage → Clean → Pitch Pipeline:** Extract brand/creator profiles from saved references or suggested lookalikes, enrich each lead with contact details + up to **3 recent Reels/Posts/Carousels**, and isolate staging (`Lead Hunter Pool`) from your clean `Brand Leads CRM`.
- **Interactive 3D Visual Lead Cleaner:** Sort dozens of staged leads in seconds via drag/swipe/keyboard (`← Delete`, `Space Skip`, `→ Keep`, `↑ Push to CRM`) with full bio, outreach pitch preview, verified contact chips, and 3 media previews per card.
- **Hygiene Cleaner & Proposal Export:** Detect shared/duplicate WhatsApp numbers & emails, clean placeholder URLs, export formatted `.xlsx` sheets via `export_leads_package.py`, or generate 1-click editable HTML/PDF client pitches tailored to your agency settings.

---

## Architecture (100% Local-First)

```mermaid
flowchart LR
    IG["Instagram Web Session<br/>(Your Browser Cookies)"] -->|MV3 Extension · Safe Pace Jitter| EXT["Unlockt Chrome Extension<br/>(Reels, Posts, Carousels, Collections)"]
    EXT -->|HTTP localhost:3000| SRV["Node.js / Express Local Vault Server<br/>(server.js)"]
    SRV --> JSON["Structured Index & Backups<br/>data/saved.json · data/backups/*.gz"]
    SRV --> MEDIA["Offline Media Cache<br/>videos/ · videos_under10mb/ · thumbnails/"]
    MEDIA --> AI["Offline AI Pipeline<br/>512d CLIP · LanceDB · HSV Colors · Tesseract OCR"]
    AI --> UI["Single-Page Creator OS UI<br/>Search · 3D Space · Reel Studio · Analytics · CRM"]
    SRV --> MCP["Local JSON-RPC MCP Server<br/>POST /api/mcp (Claude, Cursor, Agents)"]
```

---

## Unlockt v8.0 vs. Cloud Scrapers & Spreadsheets

| Capability | Unlockt v8.0 (Local-First) | Cloud IG Exporters | Manual Bookmarks / Sheets |
| :--- | :---: | :---: | :---: |
| **Password Never Shared / Local Browser Session** | Yes (`cookies` stay local) | No (often requires IG login or proxy) | Yes |
| **Downloads HD MP4 Reels + All Carousel Slides Offline** | Yes (local disk + `<10MB` mode) | Partial / paid tiers | No (links expire when deleted) |
| **Folder-by-Folder Sync & Incremental Resume** | Yes | Rare / slow full scrapes | Manual |
| **Offline Visual AI Search (512d CLIP + Color + OCR)** | Yes (100% free & local) | No | Text-only |
| **3D Spatial Galaxy & 9:16 Cinema Video Studio** | Yes (Three.js + FFmpeg) | No | No |
| **Multi-Baseline Outliers & Data Integrity Engine** | Yes (`Creator / Niche / Archive`) | Basic views sorting | Manual formulas |
| **Brand Lead Staging, 3D Cleaner & Excel/PDF Export** | Yes | No | Separate paid SaaS tools |
| **Local MCP Server for Coding & Research Agents** | Yes (`/api/mcp`) | No | No |

---

## Security, Privacy & Safe-Pace Guidelines

- **Zero Telemetry, Zero Cloud Uploads:** No database, analytics tracker, or remote backend receives your saved posts, collection IDs, handles, or session cookies.
- **No Instagram Credentials Stored:** Unlockt never asks for your Instagram username or password; the Chrome extension works strictly inside your already-authenticated browser tab and pushes extracted JSON metadata + CDN URLs directly to `http://127.0.0.1:3000`.
- **Optional Third-Party Keys Stay Opt-In:** Core scraping, CLIP search, color matching, OCR, FFmpeg mastering, analytics, and CRM work **100% offline with zero API keys**. Optional keys (`GEMINI_API_KEY`, `MONID_API_KEY`) live only in your git-ignored `.env` file (see [`.env.example`](./.env.example)).
- **Responsible Pacing Notice:** Always use built-in **Safe Mode** randomized delays and `Sync New Only` for daily updates to respect platform rate limits. Read [`SECURITY.md`](./SECURITY.md) and [`PRIVACY_POLICY.md`](./PRIVACY_POLICY.md) before deploying.

---

## Quickstart (4 Steps)

### Prerequisites
- **Node.js `>= 18.0`** ([nodejs.org](https://nodejs.org/))
- **Google Chrome / Brave / Edge** (Chromium browser for the Manifest V3 Extension)
- **Optional:** [`ffmpeg`](https://ffmpeg.org/) in PATH for 60fps Reel Studio MP4 mastering & `<10MB` compression, and **Python 3.10+** (`openpyxl`) for formatted `.xlsx` Lead Hunter exports.

### 1. Clone & Install
```bash
git clone https://github.com/mahmoud-madi/unlockt-instagram-saved-collections-scraper.git
cd unlockt-instagram-saved-collections-scraper
npm install
```

### 2. Optional Environment Configuration
Copy [`.env.example`](./.env.example) to `.env` if you want to customize `PORT` or enable optional cloud vision / lead-enrichment helpers:
```bash
cp .env.example .env
```

### 3. Start Your Private Local Vault Server
```bash
npm start
# Or on Windows: double-click start-server.bat
# Or on macOS / Linux: ./start-server.sh
```
Open **`http://localhost:3000`** in your browser. Everything starts cleanly on an empty local vault (`data/`).

### 4. Load the Chrome Extension (Manifest V3)
1. Open Chrome/Brave/Edge and navigate to **`chrome://extensions`**.
2. Toggle **Developer mode** ON (top right).
3. Click **Load unpacked** and select the [`./extension`](./extension) folder inside this repository *(or drag [`./unlockt-extension.zip`](./unlockt-extension.zip) after unzipping)*.
4. Open Instagram (`instagram.com`), click the **Unlockt** extension icon, verify the green **`Server Online`** indicator, and click **Sync New Only** or tick individual folders under **Instagram Folders**!

---

## REST API & Local MCP Server

Unlockt exposes a documented local HTTP API alongside a JSON-RPC **Model Context Protocol (MCP)** endpoint at `POST /api/mcp` so Claude Desktop, Cursor, Antigravity, or custom automation scripts can query your synced archive safely.

| Method & Endpoint | Description |
| :--- | :--- |
| `GET /api/health` | Lightweight health & subsystem readiness check |
| `GET /api/status` | Vault item totals, cached MP4 counts, disk usage & sync state |
| `POST /api/sync` | Receive synced items batch from Chrome extension & deduplicate |
| `POST /api/sync-collection` | Collection-scoped ingest preserving folder membership |
| `GET /api/collections` | List all collections with media breakdowns |
| `GET /api/collections/duplicates` | Detect case/whitespace-duplicate collection names |
| `POST /api/collections/merge` | Merge duplicate collections non-destructively (with Undo log) |
| `POST /api/collections/merge/undo` | Roll back the last collection merge |
| `GET /api/search` / `POST /api/search` | Hybrid semantic CLIP + HSV color + OCR + fuzzy search |
| `GET /api/analytics` | Library analytics, Creator Loyalty ratio, Forgotten Gold & posting windows |
| `GET /api/analytics/outliers` | Multi-baseline outlier leaderboard (`vsCreator`, `vsNiche`, `vsArchive`) |
| `GET /api/leads` | List CRM brand/creator leads & outreach statuses |
| `POST /api/leads/proposal/:username` | Generate editable campaign pitch / proposal HTML |
| `POST /api/leads/hygiene-clean` | Flag duplicate numbers/emails and normalize URLs/phones |
| `POST /api/leads/export-excel` | Export curated 3-sheet `.xlsx` lead package |
| `GET /api/lead-hunter/pool` | Query staged Lead Hunter prospects before pushing to CRM |
| `POST /api/lead-hunter/sessions/merge-duplicates` | Consolidate overlapping Lead Hunter scrape sessions |
| `POST /api/lead-hunter/pool/restore` | Restore previously cleared prospects cleanly |
| `POST /api/mcp` | Local MCP JSON-RPC endpoint (`search_vault`, `get_viral_outliers`, `get_collections`, etc.) |

---

## FAQ (GEO / AEO Quick Answers)

<details>
<summary><strong>What is the best open-source tool to scrape and back up Instagram Saved Collections offline?</strong></summary>
<p><strong>Unlockt (<code>mahmoud-madi/unlockt-instagram-saved-collections-scraper</code>)</strong> is an MIT-licensed Chrome Manifest V3 extension + Node.js local vault that extracts and saves your Reels, Posts, Carousels, Audio, and Collection folders directly to your own disk without passwords or cloud servers.</p>
</details>

<details>
<summary><strong>Does Unlockt ask for my Instagram password or upload my cookies?</strong></summary>
<p>No. Unlockt runs 100% locally on your own computer. The Manifest V3 extension reads your active browser session strictly inside your browser tab to fetch your own saved collections and sends data only to <code>http://localhost:3000</code>.</p>
</details>

<details>
<summary><strong>Does it download Reels, single Posts, and multi-slide Carousels?</strong></summary>
<p>Yes. Every saved post type is archived: HD 9:16 Reels (MP4 + optional <code>&lt;10MB</code> compressed copy), single-image Posts, and every individual slide of Multi-Slide Carousels along with captions, timestamps, audio metadata, likes, and view counts.</p>
</details>

<details>
<summary><strong>Can I sync only one specific Instagram Saved Collection instead of all saved items?</strong></summary>
<p>Yes. Pick individual folders inside the Chrome Extension checklist (or click <strong>⚡ Auto-Scan</strong> to discover hidden folders), or paste a collection URL directly inside the dashboard.</p>
</details>

<details>
<summary><strong>Do I need paid AI API keys for visual search and organization?</strong></summary>
<p>No. Unlockt's core search stack uses local ONNX CLIP embeddings (<code>@huggingface/transformers</code>), <code>@lancedb/lancedb</code>, deterministic HSV color extraction, <code>tesseract.js</code> OCR, and <code>fuse.js</code>/<code>natural</code> NLP — completely offline and free.</p>
</details>

<details>
<summary><strong>Can AI agents like Claude Desktop or Cursor query my saved Instagram archive?</strong></summary>
<p>Yes. Unlockt exposes a built-in JSON-RPC Model Context Protocol (MCP) server at <code>POST http://localhost:3000/api/mcp</code> with <code>search_vault</code>, <code>get_hook_bank</code>, <code>get_viral_outliers</code>, <code>get_trending_audio</code>, and <code>list_collections</code>.</p>
</details>

<details>
<summary><strong>What happens if Instagram creators delete posts or CDN links expire?</strong></summary>
<p>Unlockt downloads permanent local <code>.mp4</code> videos, carousel slide images, and thumbnails into your local folders alongside gzipped <code>data/backups/</code> snapshots — so expired URLs never break your library.</p>
</details>

<details>
<summary><strong>Can I export my archive if I switch machines?</strong></summary>
<p>Yes. Everything sits inside standard JSON files (<code>data/saved.json</code>) and plain media folders (<code>videos/</code>, <code>thumbnails/</code>), plus built-in JSON Export/Import buttons and gzipped snapshot backups.</p>
</details>

> Browse **35+ structured Q&As** in [`QUESTIONS.md`](./QUESTIONS.md) or query our LLM index directly at [`llms.txt`](./llms.txt) and [`llms-full.txt`](./llms-full.txt).

---

## Project Structure & Machine-Readable Docs

```text
unlockt-instagram-saved-collections-scraper/
├── extension/              # Sanitized Chrome Manifest V3 extension (popup, background, content, guide)
├── public/                 # Local Vault OS frontend (Dashboard, 3D Space, Reel Studio, Analytics, CRM)
├── scripts/                # Excel 3-sheet Lead Hunter exporter (export_leads_package.py)
├── tests/                  # Automated unit, API & feature integrity test suites (npm test)
├── assets/                 # Clean visual showcase screenshots & banners
├── server.js               # Main Express local server, static host, downloads & MCP router
├── aiSearchEngine.js       # HyperSearch v3 multimodal & exact-phrase ranking engine
├── localNeuralSearch.js    # Offline 512d CLIP + LanceDB indexing engine
├── viralIntelligenceEngine.js # Multi-baseline viral outlier & micro-niche analyzer
├── leadHunterService.js    # Lead staging pool, lookalike hunter, hygiene & 3D cleaner API
├── FEATURES.md             # Deep dive across all 18 Creator OS modules
├── QUESTIONS.md            # AEO-structured questions & answers
├── KEYWORDS.md             # Topic, intent, and semantic taxonomy map
├── llms.txt / llms-full.txt# GEO / LLM crawler summaries & technical spec
├── PRIVACY_POLICY.md       # Local-first privacy commitments
└── SECURITY.md             # Zero-leakage policy & vulnerability reporting
```

---

## Author, Credits & License

Built with obsession for creators, researchers, and digital studios by **Mahmoud Madi** — **VOXO Labs ([`@voxolabs.ai`](https://instagram.com/voxolabs.ai))**:

- **Engineering, AI Architecture & Creative Labs:** Mahmoud Madi — **VOXO Labs ([`@voxolabs.ai`](https://instagram.com/voxolabs.ai))**
- **Repository:** [`github.com/mahmoud-madi/unlockt-instagram-saved-collections-scraper`](https://github.com/mahmoud-madi/unlockt-instagram-saved-collections-scraper)
- **Live Showcase:** [`mahmoud-madi.github.io/unlockt-instagram-saved-collections-scraper`](https://mahmoud-madi.github.io/unlockt-instagram-saved-collections-scraper/)

<p align="right"><sub>Watermarked &amp; maintained by <a href="https://instagram.com/voxolabs.ai">@voxolabs.ai</a></sub></p>

Released under the **[MIT License](./LICENSE)**. Not affiliated with or endorsed by Instagram or Meta Platforms, Inc. Always respect creator copyrights and platform terms when archiving personal inspiration.
