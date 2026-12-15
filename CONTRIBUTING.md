# Contributing to Unlockt

Contributions, bug reports, and feature pull requests are welcome!

## Local Development Setup

```bash
git clone https://github.com/mahmoud-madi/unlockt-instagram-saved-collections-scraper.git
cd unlockt-instagram-saved-collections-scraper
npm install
cp .env.example .env
npm start
```

## Verification Before Opening a PR

1. Run syntax & unit/integrity checks:
   ```bash
   npm run test:unit
   ```
2. With `npm start` running locally on port `3000`, run the full suite:
   ```bash
   npm test
   ```
3. Never commit personal `data/*.json`, `.env`, cookies, API keys, or downloaded `thumbnails/` / `videos/`.

