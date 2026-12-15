# Privacy Policy — Unlockt (Local-First Guarantee)

**Effective Date:** December 15, 2026  
**Project:** Unlockt — Instagram Saved Collections Scraper (Reels, Posts & Carousels)

Unlockt is engineered on a strict **100% Local-First Architecture**:

1. **Zero Cloud Servers & Zero Telemetry:** Unlockt operates exclusively between your Chromium browser extension (`extension/`) and the local Express backend running on `http://localhost:3000`. There are no tracking scripts, analytics pixels, or external collection servers.
2. **Zero Credential Collection:** Unlockt never asks for, reads cleanly for export, or transmits your Instagram password. It leverages your already authenticated browser session strictly to fetch your own saved collections.
3. **Your Storage, Your Control:** All synced metadata (`data/saved.json`), thumbnails (`thumbnails/`), full MP4s (`videos/`), compressed files (`videos_under10mb/`), and optional CRM/prospect files remain stored locally on your machine.
4. **Optional AI Features:** Local offline engines (512d CLIP semantic search, HSV color indexing, Tesseract OCR, FFmpeg Reel Studio, Analytics) run 100% offline. Optional cloud AI keys (`GEMINI_API_KEY` / `MONID_API_KEY`) are read only from your local `.env` file (excluded from git via `.gitignore`) and only invoked when you explicitly trigger those optional features.
