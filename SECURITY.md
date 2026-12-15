# Security Policy

## Supported Versions

| Version | Supported |
|---|---|
| `8.0.x` | ✅ Actively Maintained |
| `< 8.0` | ⚠️ Upgrade to `8.0.x` |

## Built-in Security Hardening

Unlockt v8.0 enforces defense-in-depth protections even on `localhost`:
- **SSRF Protection:** `/api/proxy-image` and `/api/proxy-video` validate destination hosts against private IPv4/IPv6 loopback, link-local, RFC1918 ranges, and non-HTTPS schemes before fetching.
- **Path Traversal Prevention:** Thumbnail, video, backup, and studio file routes sanitize filenames and canonicalize resolved paths within strict directory roots.
- **Same-Origin Mutation Guard:** State-mutating API endpoints reject cross-site (`sec-fetch-site: cross-site`) browser requests while allowing local dashboard and extension bridge communication.
- **XSS Escaping:** All dynamic HTML exporters (Creative Briefs, Brand Proposal Decks, Dashboard cards, and Lead Hunter UI) escape user-supplied captions, handles, bios, and notes.
- **Zero-Secret Git Hygiene:** `.gitignore` excludes `.env*`, `data/*.json`, `thumbnails/*`, `videos/*`, and `backups/*` so personal sessions or exported archives are never committed.

## Reporting a Vulnerability

If you discover a security issue, please open a confidential security advisory on GitHub or contact the maintainer before public disclosure.
