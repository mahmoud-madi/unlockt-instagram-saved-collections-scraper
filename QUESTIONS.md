# ❓ Frequently Asked Questions (FAQ) — Unlockt v8.0

Structured answers for creators, developers, search engines, and AI assistants (AEO / GEO).

### General & Architecture
1. **What is Unlockt?**  
   Unlockt is an open-source, 100% local-first **Instagram Saved Collections Scraper** (Chrome Manifest V3 extension + local Node.js/Express dashboard) that extracts, archives, searches, and analyzes your saved **Reels, Posts, Carousels, Audio, and Collections**.

2. **How does Unlockt scrape Instagram saved collections safely without a password?**  
   Unlockt runs inside your already logged-in Chromium session (Chrome, Edge, or Brave). The extension reads only your own active browser session, applies randomized human-like jitter delays, and sends extracted posts strictly to `http://localhost:3000`.

3. **Does Unlockt upload my cookies, saved posts, or API keys to the cloud?**  
   No. There is zero external Unlockt backend. All JSON indexes, cached thumbnails, MP4 videos, and ZIP backups live inside folders on your local hard drive (`data/`, `thumbnails/`, `videos/`).

4. **What formats can Unlockt extract and download?**  
   Unlockt archives **Instagram Reels** (9:16 HD MP4 + audio metadata), **Single Posts** (full-resolution images + captions), **Multi-Slide Carousels** (all slide images, batch ZIP archives, and high-res collages), **Audio Tracks**, and **Saved Collection folders**.

5. **Can I sync one specific Instagram Saved Collection instead of my entire archive?**  
   Yes. Choose any collection folder from the extension popup dropdown or paste its URL (`.../saved/<folder>/<id>/`) in the dashboard to sync that collection independently.

6. **What happens if Instagram CDN links expire later?**  
   Unlockt's background caching engine permanently downloads thumbnails (`thumbnails/`) and Reels/videos (`videos/`) locally so your archive continues working offline even if links expire or creators delete posts.

### AI Search, 3D Space & Studio
7. **Does AI Search cost money or require an OpenAI / Gemini API key?**  
   No. Unlockt bundles an offline **512-dimensional CLIP visual + text engine** (`@huggingface/transformers` + LanceDB), deterministic **HSV color grounding**, **OCR** (`tesseract.js`), and fuzzy search (`fuse.js`) that work 100% free and offline. Adding `GEMINI_API_KEY` in `.env` is optional.

8. **Why does Unlockt show exact percentages and timestamps in AI search results?**  
   HyperSearch v3 uses a 6-tier exact-phrase-first scoring pipeline with visual CLIP similarity and explainable match badges (caption, hashtag, collection, object, or foreground color) so you know *why* each item matched.

9. **What is 3D Space?**  
   3D Space renders your saved collections as orbiting 3D planets or 9:16 WebGL video walls where you can zoom, pan, hover-preview videos, filter by media type, and launch reels directly.

10. **What can the 9:16 Cinema Reel Studio export?**  
    It uses local FFmpeg to render 1080×1920 60fps H.264 `.mp4` videos from your saved content, analytics Wrapped summaries, or search reveals.

### Analytics, Data Hygiene & Lead Workflows
11. **How do True Viral Outliers work differently from naive view multipliers?**  
    Instead of comparing every post against a single global average, Unlockt computes three separate baselines: **vs Creator** (median of that creator's *other* saved posts), **vs Niche** (collection median when $\ge 20$ posts have known views), and **vs Archive median**, displaying a confidence chip (`High`, `Medium`, `Low`, `Very low`).

12. **Why does Unlockt separate `Views Unknown` from `Views N/A`?**  
    Instagram does not expose video view counts on photo posts or image carousels. Counting missing metrics as `0` drags down creator averages. Unlockt averages only known metrics (`> 0`) and separates missing Reel views from non-applicable Photo/Carousel items.

13. **Can Unlockt merge duplicate saved collections safely?**  
    Yes. Under **Analytics → Creator & Taste DNA → Data Integrity**, Unlockt detects duplicate collection names and lets you merge them losslessly while keeping alias rules (`applyCollectionAliases`) and 1-click **Undo**.

14. **What does the Visual Lead Cleaner do?**  
    Visual Lead Cleaner is a full-screen 3D-CoverFlow swipe interface for rapidly reviewing and cleaning Brand CRM leads or Lead Hunter prospects. Each spotlight card shows logo, name, bio, niche, KPIs, contacts, and **3 fetched media cards (2 Reels + 1 Post/Carousel)** side-by-side with `← Delete`, `→ Keep`, `↑ Push to CRM / Proposal`, keyboard shortcuts, and 1-click Undo.

15. **Can AI assistants like Claude or Cursor query my saved Instagram vault?**  
    Yes. Unlockt exposes a local **MCP (Model Context Protocol)** server at `POST http://localhost:3000/api/mcp` with `search_vault`, `get_hook_bank`, `get_viral_outliers`, `get_trending_audio`, and `list_collections`.
