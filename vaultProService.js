/**
 * Unlockt Pro Features Engine (Creative Briefs, CapCut/Premiere Editor Packs,
 * Hook Bank, Viral Outliers, Trending Audio Vault, AI Auto-Organizer,
 * Agency White-Label Profile, Ban-Safe Official IG Export Parser & Local MCP Server).
 */

const fs = require('fs');
const path = require('path');
const archiverPkg = require('archiver');
const toolsHub = require('./toolsHubService');

let sharpLib = null;
try { sharpLib = require('sharp'); } catch (_) {}

const DATA_DIR = path.join(__dirname, 'data');
const AGENCY_PROFILE_FILE = path.join(DATA_DIR, 'agency_profile.json');

const DEFAULT_AGENCY_PROFILE = {
    agencyName: 'Your Creative Studio',
    tagline: 'AI Modeling, Studio Campaigns & UGC Production',
    websiteUrl: 'https://your-studio-website.com',
    offerSummary: 'AI modeling photoshoots, studio-level campaigns & UGC shoots (~90% realistic, 80-90% accuracy)',
    starterPrice: '$9.99 USD',
    defaultCountryCode: '1',
    brandAccent: '#ec4899',
    proposalPackages: [
        {
            name: 'Free Test',
            price: 'Free',
            items: [
                '1–2 AI model test shots from your product photos',
                'Delivered in 48h'
            ]
        },
        {
            name: 'Starter',
            price: '$9.99 USD',
            items: [
                'Studio-level AI model shots',
                '~90% realistic, 80–90% accuracy'
            ]
        },
        {
            name: 'Campaign',
            price: '$149',
            items: [
                '12 studio campaign shots',
                '2 UGC-style shots',
                '2 revisions'
            ]
        },
        {
            name: 'Monthly Content',
            price: '$399/mo',
            items: [
                '40 shots / month',
                '4 short 9:16 reels',
                'Priority delivery'
            ]
        }
    ],
    updatedAt: null
};

function escapeHtml(val) {
    return String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function sanitizeFilenameSlug(str, fallback = 'unlockt_pack') {
    const clean = String(str || '')
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 48);
    return clean || fallback;
}

function fmtCompactNum(n) {
    const v = Number(n || 0);
    if (v >= 1000000) return `${(v / 1000000).toFixed(1)}M`;
    if (v >= 1000) return `${(v / 1000).toFixed(1)}K`;
    return String(Math.round(v));
}

function resolveLocalFile(dir, itemOrId, exts) {
    if (!dir || !fs.existsSync(dir)) return '';
    const sid = typeof itemOrId === 'object' ? String(itemOrId?.id || '') : String(itemOrId || '');
    const cleanId = sid.split('_')[0];
    for (const ext of exts) {
        if (sid) {
            const p1 = path.join(dir, `${sid}.${ext}`);
            if (fs.existsSync(p1)) return p1;
        }
        if (cleanId && cleanId !== sid) {
            const p2 = path.join(dir, `${cleanId}.${ext}`);
            if (fs.existsSync(p2)) return p2;
        }
    }
    return '';
}

function getItemAnalysis(item, analysesMap = {}) {
    if (!item || !analysesMap) return null;
    const sid = String(item.id || '');
    const cleanId = sid.split('_')[0];
    return analysesMap[sid] || analysesMap[cleanId] || analysesMap[item.instagramId] || analysesMap[item.code] || null;
}

// ============================================================================
// 1. Agency / White-Label Profile
// ============================================================================
function loadAgencyProfile() {
    try {
        if (fs.existsSync(AGENCY_PROFILE_FILE)) {
            const raw = JSON.parse(fs.readFileSync(AGENCY_PROFILE_FILE, 'utf8'));
            if (raw && typeof raw === 'object') {
                const merged = { ...DEFAULT_AGENCY_PROFILE, ...raw };
                if (!Array.isArray(merged.proposalPackages) || merged.proposalPackages.length === 0) {
                    merged.proposalPackages = DEFAULT_AGENCY_PROFILE.proposalPackages;
                }
                return merged;
            }
        }
    } catch (_) {}
    return { ...DEFAULT_AGENCY_PROFILE };
}

function saveAgencyProfile(updates = {}) {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const current = loadAgencyProfile();
    const safeColor = /^#[0-9a-fA-F]{6}$/.test(String(updates.brandAccent || '').trim())
        ? String(updates.brandAccent).trim()
        : current.brandAccent;

    let websiteUrl = current.websiteUrl;
    if (typeof updates.websiteUrl === 'string' && updates.websiteUrl.trim()) {
        try {
            const u = new URL(updates.websiteUrl.trim());
            if (u.protocol === 'http:' || u.protocol === 'https:') {
                websiteUrl = u.toString();
            }
        } catch (_) {}
    }

    const next = {
        ...current,
        agencyName: typeof updates.agencyName === 'string' ? updates.agencyName.trim().slice(0, 80) || current.agencyName : current.agencyName,
        tagline: typeof updates.tagline === 'string' ? updates.tagline.trim().slice(0, 140) || current.tagline : current.tagline,
        websiteUrl,
        offerSummary: typeof updates.offerSummary === 'string' ? updates.offerSummary.trim().slice(0, 260) || current.offerSummary : current.offerSummary,
        starterPrice: typeof updates.starterPrice === 'string' ? updates.starterPrice.trim().slice(0, 32) || current.starterPrice : current.starterPrice,
        defaultCountryCode: typeof updates.defaultCountryCode === 'string'
            ? (updates.defaultCountryCode.replace(/\D/g, '').slice(0, 5) || current.defaultCountryCode)
            : current.defaultCountryCode,
        brandAccent: safeColor,
        updatedAt: new Date().toISOString()
    };
    fs.writeFileSync(AGENCY_PROFILE_FILE, JSON.stringify(next, null, 2), 'utf8');
    return next;
}

// ============================================================================
// 2. Creative Brief & CapCut/Premiere Editor Pack Exporters
// ============================================================================
async function encodeThumbDataUri(thumbPath) {
    if (!thumbPath || !fs.existsSync(thumbPath)) return '';
    try {
        if (sharpLib) {
            const buf = await sharpLib(thumbPath)
                .rotate()
                .resize(360, null, { withoutEnlargement: true })
                .jpeg({ quality: 72 })
                .toBuffer();
            return `data:image/jpeg;base64,${buf.toString('base64')}`;
        }
        const raw = fs.readFileSync(thumbPath);
        if (raw.length <= 250000) {
            const ext = path.extname(thumbPath).toLowerCase().replace('.', '') || 'jpeg';
            return `data:image/${ext === 'jpg' ? 'jpeg' : ext};base64,${raw.toString('base64')}`;
        }
    } catch (_) {}
    return '';
}

function generateCreativeBriefMarkdown(items = [], opts = {}) {
    const profile = opts.agencyProfile || loadAgencyProfile();
    const analysesMap = opts.analysesMap || {};
    const title = String(opts.title || 'Creative Reference Brief').trim();
    const list = (items || []).slice(0, 24);
    const created = new Date().toISOString().slice(0, 10);

    const lines = [
        `# ${title}`,
        `> Prepared by **${profile.agencyName}** — ${profile.tagline} | ${created}`,
        `> Total References: ${list.length} | Offer Positioning: ${profile.offerSummary}`,
        '',
        '## Reference Breakdown',
        ''
    ];

    list.forEach((item, idx) => {
        const an = getItemAnalysis(item, analysesMap);
        const cap = String(item.caption || '').replace(/\s+/g, ' ').trim().slice(0, 220);
        const cols = (item.collectionNames || []).join(', ') || 'Vault';
        lines.push(`### ${idx + 1}. @${item.username || 'creator'} (${String(item.type || 'reel').toUpperCase()})`);
        lines.push(`- **Stats:** ${fmtCompactNum(item.views || 0)} views · ${fmtCompactNum(item.likes || 0)} likes · Folders: ${cols}`);
        if (an) {
            if (an.hook_type) lines.push(`- **Hook Type:** ${an.hook_type} (Viral Score: ${an.estimated_virality_score || 'N/A'}/100)`);
            if (an.visual_hook) lines.push(`- **0–3s Visual Hook:** ${an.visual_hook}`);
            if (an.verbal_or_text_hook) lines.push(`- **Spoken / Text Hook:** ${an.verbal_or_text_hook}`);
            if (an.retention_technique) lines.push(`- **Retention Technique:** ${an.retention_technique}`);
        }
        if (cap) lines.push(`- **Caption:** ${cap}`);
        if (item.userNotes) lines.push(`- **Director Notes:** ${String(item.userNotes).trim()}`);
        if (item.instagramUrl) lines.push(`- **Source:** ${item.instagramUrl}`);
        lines.push('');
    });

    return lines.join('\n');
}

async function generateCreativeBriefHtml(items = [], opts = {}) {
    const profile = opts.agencyProfile || loadAgencyProfile();
    const analysesMap = opts.analysesMap || {};
    const thumbDir = opts.thumbDir || path.join(__dirname, 'thumbnails');
    const title = String(opts.title || 'Creative Reference Brief & Moodboard').trim();
    const subtitle = String(opts.subtitle || `Curated Visual Direction, Hooks & Production Notes`).trim();
    const accent = /^#[0-9a-fA-F]{6}$/.test(profile.brandAccent || '') ? profile.brandAccent : '#ec4899';
    const list = (items || []).slice(0, 24);

    const enrichedCards = [];
    const paletteSwatches = new Set();

    for (let i = 0; i < list.length; i++) {
        const item = list[i];
        const an = getItemAnalysis(item, analysesMap);
        const tPath = resolveLocalFile(thumbDir, item, ['jpg', 'webp', 'png']);
        const thumbUri = tPath ? await encodeThumbDataUri(tPath) : '';
        let cardHexes = [];
        if (tPath && i < 12) {
            try {
                const pal = await toolsHub.extractDominantColors(tPath);
                if (pal && Array.isArray(pal.paletteHex)) {
                    cardHexes = pal.paletteHex.slice(0, 5);
                    cardHexes.forEach(h => paletteSwatches.add(h));
                }
            } catch (_) {}
        }
        enrichedCards.push({ item, an, thumbUri, cardHexes });
    }

    const totalViews = list.reduce((s, it) => s + Number(it.views || 0), 0);
    const totalLikes = list.reduce((s, it) => s + Number(it.likes || 0), 0);
    const analyzedCount = enrichedCards.filter(c => Boolean(c.an)).length;
    const swatchList = [...paletteSwatches].slice(0, 12);

    const cardsHtml = enrichedCards.map(({ item, an, thumbUri, cardHexes }, idx) => {
        const hookBlock = an
            ? `<div class="hook-box">
                    <div class="hook-row"><strong>Hook Type:</strong> ${escapeHtml(an.hook_type || 'Pattern Interrupt')} · <strong>Score:</strong> ${Number(an.estimated_virality_score || 0)}/100</div>
                    ${an.visual_hook ? `<div class="hook-row"><strong>Visual:</strong> ${escapeHtml(String(an.visual_hook).slice(0, 180))}</div>` : ''}
                    ${an.verbal_or_text_hook ? `<div class="hook-row"><strong>Opening Line:</strong> "${escapeHtml(String(an.verbal_or_text_hook).slice(0, 180))}"</div>` : ''}
                    ${an.retention_technique ? `<div class="hook-row"><strong>Retention:</strong> ${escapeHtml(String(an.retention_technique).slice(0, 160))}</div>` : ''}
               </div>`
            : '';

        const swatchesHtml = cardHexes.length
            ? `<div class="card-swatches">${cardHexes.map(h => `<span class="swatch-dot" style="background:${escapeHtml(h)}" title="${escapeHtml(h)}"></span>`).join('')}</div>`
            : '';

        return `
            <article class="ref-card">
                <div class="ref-media">
                    ${thumbUri ? `<img src="${thumbUri}" alt="@${escapeHtml(item.username || 'creator')}">` : `<div class="ref-placeholder">🎬</div>`}
                    <span class="ref-num">#${idx + 1}</span>
                    <span class="ref-type">${escapeHtml(String(item.type || 'reel').toUpperCase())}</span>
                </div>
                <div class="ref-body">
                    <div class="ref-head">
                        <strong>@${escapeHtml(item.username || 'creator')}</strong>
                        <span>▶ ${escapeHtml(fmtCompactNum(item.views || 0))} · ♥ ${escapeHtml(fmtCompactNum(item.likes || 0))}</span>
                    </div>
                    ${swatchesHtml}
                    ${hookBlock}
                    ${item.caption ? `<p class="ref-cap">${escapeHtml(String(item.caption).slice(0, 220))}</p>` : ''}
                    ${item.userNotes ? `<div class="ref-note">📝 <strong>Director Note:</strong> ${escapeHtml(item.userNotes)}</div>` : ''}
                </div>
            </article>`;
    }).join('\n');

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)} — ${escapeHtml(profile.agencyName)}</title>
<style>
  :root { --accent: ${escapeHtml(accent)}; --bg: #070b14; --card: #111827; --border: rgba(255,255,255,0.1); --text: #f8fafc; --muted: #94a3b8; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: var(--bg); color: var(--text); padding: 28px; line-height: 1.5; }
  .wrap { max-width: 1180px; margin: 0 auto; }
  .hero { background: linear-gradient(135deg, rgba(17,24,39,0.95), rgba(30,27,75,0.85)); border: 1px solid var(--border); border-radius: 18px; padding: 26px 28px; margin-bottom: 22px; display: flex; justify-content: space-between; align-items: flex-start; gap: 18px; flex-wrap: wrap; }
  .brand-pill { display: inline-block; background: var(--accent); color: #fff; font-size: 11px; font-weight: 800; letter-spacing: 0.6px; padding: 4px 10px; border-radius: 999px; text-transform: uppercase; margin-bottom: 8px; }
  h1 { margin: 0 0 6px; font-size: 26px; font-weight: 900; }
  .sub { margin: 0; color: var(--muted); font-size: 14px; max-width: 720px; }
  .stats { display: flex; gap: 12px; flex-wrap: wrap; align-items: center; }
  .stat { background: rgba(255,255,255,0.05); border: 1px solid var(--border); border-radius: 12px; padding: 10px 14px; text-align: center; min-width: 96px; }
  .stat b { display: block; font-size: 18px; color: #fff; }
  .stat span { font-size: 11px; color: var(--muted); }
  .toolbar { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 18px; }
  .global-palette { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 12px; color: var(--muted); }
  .swatch-chip { display: inline-flex; align-items: center; gap: 6px; background: var(--card); border: 1px solid var(--border); padding: 4px 9px; border-radius: 999px; font-family: monospace; color: #e2e8f0; }
  .swatch-dot { width: 12px; height: 12px; border-radius: 50%; display: inline-block; border: 1px solid rgba(255,255,255,0.3); }
  .print-btn { background: var(--accent); color: #fff; border: none; border-radius: 10px; padding: 9px 16px; font-weight: 700; cursor: pointer; font-size: 13px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(310px, 1fr)); gap: 16px; }
  .ref-card { background: var(--card); border: 1px solid var(--border); border-radius: 14px; overflow: hidden; display: flex; flex-direction: column; break-inside: avoid; }
  .ref-media { position: relative; aspect-ratio: 9 / 12; background: #020617; overflow: hidden; }
  .ref-media img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .ref-placeholder { display: flex; align-items: center; justify-content: center; height: 100%; font-size: 42px; color: var(--muted); }
  .ref-num { position: absolute; top: 10px; left: 10px; background: rgba(2,6,23,0.82); color: #fff; font-weight: 800; font-size: 12px; padding: 4px 9px; border-radius: 8px; }
  .ref-type { position: absolute; top: 10px; right: 10px; background: rgba(236,72,153,0.88); color: #fff; font-weight: 700; font-size: 10px; padding: 3px 8px; border-radius: 6px; }
  .ref-body { padding: 14px; display: flex; flex-direction: column; gap: 9px; flex: 1; }
  .ref-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 13px; }
  .ref-head span { color: var(--muted); font-size: 12px; }
  .card-swatches { display: flex; gap: 5px; }
  .hook-box { background: rgba(168,85,247,0.12); border: 1px solid rgba(168,85,247,0.3); border-radius: 10px; padding: 9px 11px; font-size: 12px; }
  .hook-row { margin-bottom: 4px; color: #e2e8f0; }
  .hook-row:last-child { margin-bottom: 0; }
  .ref-cap { margin: 0; font-size: 12px; color: var(--muted); }
  .ref-note { background: rgba(16,185,129,0.12); border: 1px solid rgba(16,185,129,0.3); border-radius: 8px; padding: 7px 10px; font-size: 12px; color: #d1fae5; }
  footer { margin-top: 28px; text-align: center; font-size: 12px; color: var(--muted); border-top: 1px solid var(--border); padding-top: 16px; }
  @media print { body { background: #fff; color: #111827; padding: 12px; } .hero, .ref-card { background: #f8fafc; border-color: #cbd5e1; color: #0f172a; } .print-btn { display: none; } .sub, .ref-cap, .stat span, .ref-head span { color: #475569; } .stat b { color: #0f172a; } }
</style>
</head>
<body>
<div class="wrap">
  <header class="hero">
    <div>
      <span class="brand-pill">${escapeHtml(profile.agencyName)}</span>
      <h1>${escapeHtml(title)}</h1>
      <p class="sub">${escapeHtml(subtitle)} · ${escapeHtml(profile.offerSummary)}</p>
    </div>
    <div class="stats">
      <div class="stat"><b>${list.length}</b><span>References</span></div>
      <div class="stat"><b>${escapeHtml(fmtCompactNum(totalViews))}</b><span>Total Views</span></div>
      <div class="stat"><b>${escapeHtml(fmtCompactNum(totalLikes))}</b><span>Total Likes</span></div>
      <div class="stat"><b>${analyzedCount}</b><span>AI Forensic</span></div>
    </div>
  </header>
  <div class="toolbar">
    <div class="global-palette">
      <span>Mood Palette:</span>
      ${swatchList.map(h => `<span class="swatch-chip"><span class="swatch-dot" style="background:${escapeHtml(h)}"></span>${escapeHtml(h.toUpperCase())}</span>`).join('')}
    </div>
    <button class="print-btn" onclick="window.print()">🖨️ Print / Save PDF</button>
  </div>
  <main class="grid">
    ${cardsHtml}
  </main>
  <footer>
    Generated offline by Unlockt Vault · ${escapeHtml(profile.agencyName)} · <a href="${escapeHtml(profile.websiteUrl)}" style="color:var(--accent);">${escapeHtml(profile.websiteUrl)}</a>
  </footer>
</div>
</body>
</html>`;
}

async function streamEditorZipPack(items = [], opts = {}, res) {
    const profile = opts.agencyProfile || loadAgencyProfile();
    const analysesMap = opts.analysesMap || {};
    const thumbDir = opts.thumbDir || path.join(__dirname, 'thumbnails');
    const videoDir = opts.videoDir || path.join(__dirname, 'videos');
    const title = String(opts.title || 'Editor Reference Pack').trim();
    const slug = sanitizeFilenameSlug(title, 'unlockt_editor_pack');
    const list = (items || []).slice(0, 25);

    const briefHtml = await generateCreativeBriefHtml(list, { title, agencyProfile: profile, analysesMap, thumbDir });
    const briefMd = generateCreativeBriefMarkdown(list, { title, agencyProfile: profile, analysesMap });

    const hooksText = list.map((item, idx) => {
        const an = getItemAnalysis(item, analysesMap);
        return [
            `=== #${idx + 1} @${item.username || 'creator'} (${item.id}) ===`,
            `Type: ${item.type || 'reel'} | Views: ${item.views || 0} | Likes: ${item.likes || 0}`,
            an ? `Hook Type: ${an.hook_type || ''} | Score: ${an.estimated_virality_score || ''}/100` : '',
            an?.visual_hook ? `Visual Hook: ${an.visual_hook}` : '',
            an?.verbal_or_text_hook ? `Verbal/Text Hook: ${an.verbal_or_text_hook}` : '',
            an?.retention_technique ? `Retention: ${an.retention_technique}` : '',
            item.caption ? `Caption: ${item.caption}` : '',
            item.userNotes ? `Director Notes: ${item.userNotes}` : '',
            ''
        ].filter(Boolean).join('\n');
    }).join('\n');

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${slug}_editor_pack.zip"`);

    const archive = typeof archiverPkg.ZipArchive === 'function'
        ? new archiverPkg.ZipArchive({ zlib: { level: 5 } })
        : archiverPkg('zip', { zlib: { level: 5 } });
    archive.on('error', (err) => {
        if (!res.headersSent) res.status(500).json({ success: false, error: err.message });
    });
    archive.pipe(res);

    archive.append(briefHtml, { name: '00_CREATIVE_BRIEF.html' });
    archive.append(briefMd, { name: '00_CREATIVE_BRIEF.md' });
    archive.append(hooksText || 'No items', { name: '03_HOOKS_AND_SCRIPTS.txt' });

    const palettes = [];
    for (let i = 0; i < list.length; i++) {
        const item = list[i];
        const prefix = String(i + 1).padStart(2, '0');
        const userSlug = sanitizeFilenameSlug(item.username || 'creator', 'item');
        const vidPath = resolveLocalFile(videoDir, item, ['mp4']);
        if (vidPath) {
            archive.file(vidPath, { name: `01_REFERENCE_CLIPS/${prefix}_${userSlug}_${String(item.id).split('_')[0]}.mp4` });
        }
        const thumbPath = resolveLocalFile(thumbDir, item, ['jpg', 'webp', 'png']);
        if (thumbPath) {
            const ext = path.extname(thumbPath) || '.jpg';
            archive.file(thumbPath, { name: `02_MOODBOARD_STILLS/${prefix}_${userSlug}_${String(item.id).split('_')[0]}${ext}` });
            if (i < 12) {
                try {
                    const pal = await toolsHub.extractDominantColors(thumbPath);
                    if (pal) palettes.push({ index: i + 1, id: item.id, username: item.username, hex: pal.paletteHex });
                } catch (_) {}
            }
        }
    }
    archive.append(JSON.stringify(palettes, null, 2), { name: '02_MOODBOARD_STILLS/color_palettes.json' });
    await archive.finalize();
}

// ============================================================================
// 3. Vault Intelligence Aggregators (Hook Bank, Outliers, Audio Vault, Auto-Organize)
// ============================================================================
function buildHookBank(items = [], analysesMap = {}, opts = {}) {
    const q = String(opts.q || '').trim().toLowerCase();
    const hookTypeFilter = String(opts.hookType || 'all').trim().toLowerCase();
    const langFilter = String(opts.language || 'all').trim().toLowerCase();
    const colFilter = String(opts.collectionId || 'all').trim();
    const minScore = Number(opts.minScore || 0);
    const limit = Math.min(200, Math.max(1, Number(opts.limit || 80)));

    const byId = new Map();
    for (const item of items) {
        if (!item || !item.id) continue;
        byId.set(String(item.id), item);
        const clean = String(item.id).split('_')[0];
        if (!byId.has(clean)) byId.set(clean, item);
    }

    const hooks = [];
    const seenIds = new Set();
    const hookTypesSet = new Set();

    // 1. All deep-analyzed items first
    for (const [id, an] of Object.entries(analysesMap || {})) {
        if (!an || typeof an !== 'object') continue;
        const item = byId.get(String(id)) || byId.get(String(id).split('_')[0]);
        if (!item) continue;
        const sid = String(item.id);
        if (seenIds.has(sid)) continue;
        seenIds.add(sid);

        const hookType = String(an.hook_type || 'Visual Hook').trim();
        hookTypesSet.add(hookType);
        const verbal = String(an.verbal_or_text_hook || '').trim();
        const visual = String(an.visual_hook || '').trim();
        const rawSample = `${verbal} ${visual} ${item.caption || ''}`;
        const hasAr = /[\u0600-\u06FF]/.test(rawSample);
        const hasEn = /[a-zA-Z]{3,}/.test(rawSample);
        const language = (hasAr && hasEn) ? 'Mixed' : (hasAr ? 'Arabic' : 'English');

        hooks.push({
            id: sid,
            username: item.username || 'creator',
            type: item.type || 'reel',
            source: 'forensic',
            hookType,
            visualHook: visual,
            verbalHook: verbal || String(item.caption || '').split(/\n/)[0].slice(0, 140),
            retentionTechnique: String(an.retention_technique || '').trim(),
            genre: String(an.genre || '').trim(),
            score: Number(an.estimated_virality_score || 78),
            views: Number(item.views || 0),
            likes: Number(item.likes || 0),
            language,
            collectionIds: (item.collectionIds || []).map(String),
            collectionNames: item.collectionNames || [],
            thumbnailUrl: `/api/thumbnails/${encodeURIComponent(sid)}`
        });
    }

    // 2. High-engagement caption/OCR hooks from unanalyzed reels so Hook Bank is immediately rich
    if (opts.includeCaptionHooks !== false && hooks.length < 160) {
        const candidates = [...items]
            .filter(it => it && !seenIds.has(String(it.id)) && (it.caption || it.ocrText) && Number(it.views || it.likes || 0) > 0)
            .sort((a, b) => (Number(b.views || 0) + Number(b.likes || 0) * 15) - (Number(a.views || 0) + Number(a.likes || 0) * 15))
            .slice(0, 220);

        for (const item of candidates) {
            const openingLine = String(item.ocrText || item.caption || '')
                .split(/\r?\n/)[0]
                .replace(/#\S+/g, '')
                .trim()
                .slice(0, 150);
            if (openingLine.length < 14) continue;
            const sent = toolsHub.analyzeSentiment(openingLine);
            if (sent.hookPowerScore < 42) continue;

            const sid = String(item.id);
            seenIds.add(sid);
            const hookType = sent.tone === 'urgent_provocative'
                ? 'Pattern Interrupt / Urgency'
                : sent.tone === 'curiosity_hook'
                    ? 'Curiosity Loop'
                    : 'Value / Aesthetic Hook';
            hookTypesSet.add(hookType);

            hooks.push({
                id: sid,
                username: item.username || 'creator',
                type: item.type || 'reel',
                source: 'caption_radar',
                hookType,
                visualHook: '',
                verbalHook: openingLine,
                retentionTechnique: '',
                genre: (item.collectionNames && item.collectionNames[0]) || 'Saved Reference',
                score: Math.min(96, sent.hookPowerScore),
                views: Number(item.views || 0),
                likes: Number(item.likes || 0),
                language: sent.detectedLanguage.startsWith('Mixed') ? 'Mixed' : sent.detectedLanguage,
                collectionIds: (item.collectionIds || []).map(String),
                collectionNames: item.collectionNames || [],
                thumbnailUrl: `/api/thumbnails/${encodeURIComponent(sid)}`
            });
            if (hooks.length >= 180) break;
        }
    }

    const filtered = hooks.filter(h => {
        if (colFilter !== 'all' && !h.collectionIds.includes(colFilter)) return false;
        if (hookTypeFilter !== 'all' && h.hookType.toLowerCase() !== hookTypeFilter) return false;
        if (langFilter !== 'all' && !h.language.toLowerCase().includes(langFilter)) return false;
        if (h.score < minScore) return false;
        if (q) {
            const hay = `${h.username} ${h.hookType} ${h.visualHook} ${h.verbalHook} ${h.genre} ${(h.collectionNames || []).join(' ')}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    filtered.sort((a, b) => {
        if (a.source !== b.source) return a.source === 'forensic' ? -1 : 1;
        return (b.score - a.score) || (b.views - a.views);
    });

    return {
        total: filtered.length,
        hookTypes: [...hookTypesSet].sort(),
        hooks: filtered.slice(0, limit)
    };
}

function medianOfSorted(sorted) {
    const n = sorted.length;
    if (n === 0) return 0;
    const mid = Math.floor(n / 2);
    return n % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function medianExcludingValue(sorted, valueToSkip) {
    const m = sorted.length;
    if (m <= 1) return 0;
    let skipIdx = -1;
    let lo = 0;
    let hi = m - 1;
    while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (sorted[mid] === valueToSkip) {
            skipIdx = mid;
            break;
        }
        if (sorted[mid] < valueToSkip) lo = mid + 1;
        else hi = mid - 1;
    }
    if (skipIdx < 0) return medianOfSorted(sorted);
    const n = m - 1;
    const mid = Math.floor(n / 2);
    const at = (k) => (k < skipIdx ? sorted[k] : sorted[k + 1]);
    return n % 2 === 1 ? at(mid) : (at(mid - 1) + at(mid)) / 2;
}

function computeViralOutliers(items = [], opts = {}) {
    const limit = Math.min(50, Math.max(1, Number(opts.limit || 12)));
    const minMultiplier = Number(opts.minMultiplier || 1.6);
    const mode = ['auto', 'creator', 'niche', 'global'].includes(opts.mode) ? opts.mode : 'auto';
    const CONFIDENCE_WEIGHTS = { high: 1.0, medium: 0.85, low: 0.6, very_low: 0.3 };

    const byCreator = new Map();
    const byCollection = new Map();
    const colNameById = new Map();
    const viewValues = [];

    for (const it of items) {
        if (Array.isArray(it.collections)) {
            for (const c of it.collections) {
                if (c && c.id && c.name && !colNameById.has(String(c.id))) {
                    colNameById.set(String(c.id), String(c.name));
                }
            }
        }
        if (Array.isArray(it.collectionIds) && Array.isArray(it.collectionNames)) {
            for (let i = 0; i < it.collectionIds.length; i++) {
                const cid = String(it.collectionIds[i] || '').trim();
                const cname = String(it.collectionNames[i] || '').trim();
                if (cid && cname && !colNameById.has(cid)) colNameById.set(cid, cname);
            }
        }

        const views = Number(it.views || it.viewCount || 0);
        if (!(views > 0)) continue;
        viewValues.push(views);

        const u = String(it.username || '').trim().toLowerCase();
        if (u) {
            if (!byCreator.has(u)) byCreator.set(u, []);
            byCreator.get(u).push(views);
        }

        const cids = new Set([
            ...(Array.isArray(it.collectionIds) ? it.collectionIds.map(String) : []),
            ...(Array.isArray(it.collections) ? it.collections.map(c => String(c?.id || '')) : [])
        ]);
        for (const cid of cids) {
            if (!cid || cid === 'all') continue;
            if (!byCollection.has(cid)) byCollection.set(cid, []);
            byCollection.get(cid).push(views);
        }
    }

    if (viewValues.length === 0) return [];
    const sortedGlobal = [...viewValues].sort((a, b) => a - b);
    const globalMedian = Math.max(5000, medianOfSorted(sortedGlobal) || 10000);

    const creatorSortedMap = new Map();
    for (const [u, arr] of byCreator.entries()) {
        creatorSortedMap.set(u, [...arr].sort((a, b) => a - b));
    }

    const nicheMedianMap = new Map();
    for (const [cid, arr] of byCollection.entries()) {
        if (arr.length >= 20) {
            const sortedCol = [...arr].sort((a, b) => a - b);
            nicheMedianMap.set(cid, Math.max(1000, medianOfSorted(sortedCol)));
        }
    }

    const outliers = [];
    for (const it of items) {
        const views = Number(it.views || it.viewCount || 0);
        if (views < 10000) continue;

        const u = String(it.username || '').trim().toLowerCase();
        const cArr = u ? creatorSortedMap.get(u) : null;
        const otherCount = cArr ? Math.max(0, cArr.length - 1) : 0;
        let creatorBaseline = null;
        let creatorConfidence = null;
        if (cArr && otherCount >= 1) {
            creatorBaseline = Math.max(1000, medianExcludingValue(cArr, views));
            creatorConfidence = otherCount >= 4 ? 'high' : (otherCount >= 2 ? 'medium' : 'low');
        }

        const primaryCid = String(it.collectionIds?.[0] || it.collections?.[0]?.id || '').trim();
        const nicheName = String(
            it.collections?.[0]?.name ||
            it.collectionNames?.[0] ||
            (primaryCid ? colNameById.get(primaryCid) : '') ||
            (primaryCid ? 'Collection' : '')
        ).trim();
        const nicheBaseline = primaryCid ? (nicheMedianMap.get(primaryCid) || null) : null;

        const creatorMultiplier = creatorBaseline ? Number((views / creatorBaseline).toFixed(2)) : null;
        const nicheMultiplier = nicheBaseline ? Number((views / nicheBaseline).toFixed(2)) : null;
        const globalMultiplier = Number((views / globalMedian).toFixed(2));

        let baselineViews;
        let baselineType;
        let confidence;
        let multiplier;

        if (mode === 'creator') {
            if (creatorMultiplier == null) continue;
            baselineViews = creatorBaseline;
            baselineType = 'creator';
            confidence = creatorConfidence;
            multiplier = creatorMultiplier;
        } else if (mode === 'niche') {
            if (nicheMultiplier == null) continue;
            baselineViews = nicheBaseline;
            baselineType = 'niche';
            confidence = 'low';
            multiplier = nicheMultiplier;
        } else if (mode === 'global') {
            baselineViews = globalMedian;
            baselineType = 'global_median';
            confidence = 'very_low';
            multiplier = globalMultiplier;
        } else {
            if (creatorMultiplier != null) {
                baselineViews = creatorBaseline;
                baselineType = 'creator';
                confidence = creatorConfidence;
                multiplier = creatorMultiplier;
            } else if (nicheMultiplier != null) {
                baselineViews = nicheBaseline;
                baselineType = 'niche';
                confidence = 'low';
                multiplier = nicheMultiplier;
            } else {
                baselineViews = globalMedian;
                baselineType = 'global_median';
                confidence = 'very_low';
                multiplier = globalMultiplier;
            }
        }

        if (multiplier < minMultiplier) continue;
        if (mode === 'auto' && baselineType === 'global_median' && views < globalMedian * 2.5) continue;

        const weight = CONFIDENCE_WEIGHTS[confidence] ?? 0.3;
        const outlierScore = Number((Math.log2(Math.max(1, multiplier)) * weight).toFixed(2));

        outliers.push({
            id: String(it.id),
            username: it.username || 'creator',
            type: it.type || 'reel',
            caption: String(it.caption || '').slice(0, 120),
            views,
            likes: Number(it.likes || it.likeCount || 0),
            creatorAvgViews: Math.round(baselineViews),
            baselineViews: Math.round(baselineViews),
            creatorSampleCount: cArr ? cArr.length : 1,
            baselineType,
            confidence,
            outlierScore,
            multiplier,
            creatorMultiplier,
            nicheMultiplier,
            nicheName: nicheName || null,
            globalMultiplier,
            thumbnailUrl: `/api/thumbnails/${encodeURIComponent(String(it.id))}`
        });
    }

    if (mode === 'auto') {
        outliers.sort((a, b) => (b.outlierScore - a.outlierScore) || (b.multiplier - a.multiplier) || (b.views - a.views));
    } else {
        outliers.sort((a, b) => (b.multiplier - a.multiplier) || (b.views - a.views));
    }
    return outliers.slice(0, limit);
}

function buildTrendingAudioVault(items = [], opts = {}) {
    const limit = Math.min(50, Math.max(1, Number(opts.limit || 15)));
    const map = new Map();

    for (const it of items) {
        const rawTitle = String(it.audioInfo?.title || it.audioTitle || '').trim();
        const rawArtist = String(it.audioInfo?.artist || it.audioArtist || '').trim();
        if (!rawTitle) continue;
        const lowerTitle = rawTitle.toLowerCase();
        const isGenericOriginal = lowerTitle === 'original audio' || lowerTitle === 'original sound' || lowerTitle.startsWith('original audio —');
        const key = isGenericOriginal && rawArtist ? `orig:${rawArtist.toLowerCase()}` : `track:${lowerTitle}`;
        const displayTitle = isGenericOriginal && rawArtist ? `Original Audio — ${rawArtist}` : rawTitle;

        let bucket = map.get(key);
        if (!bucket) {
            bucket = {
                key,
                title: displayTitle,
                artist: rawArtist || (it.username ? `@${it.username}` : ''),
                isGenericOriginal,
                count: 0,
                totalViews: 0,
                totalLikes: 0,
                sampleIds: [],
                sampleThumbs: []
            };
            map.set(key, bucket);
        }
        bucket.count++;
        bucket.totalViews += Number(it.views || 0);
        bucket.totalLikes += Number(it.likes || 0);
        if (bucket.sampleIds.length < 4) {
            const sid = String(it.id);
            bucket.sampleIds.push(sid);
            bucket.sampleThumbs.push(`/api/thumbnails/${encodeURIComponent(sid)}`);
        }
    }

    return [...map.values()]
        .map(b => ({
            ...b,
            avgViews: b.count > 0 ? Math.round(b.totalViews / b.count) : 0
        }))
        .sort((a, b) => {
            if (a.count >= 2 && b.count < 2) return -1;
            if (b.count >= 2 && a.count < 2) return 1;
            return (b.count - a.count) || (b.totalViews - a.totalViews);
        })
        .slice(0, limit);
}

function suggestAutoOrganize(items = [], collections = [], embeddingEngine, opts = {}) {
    const limit = Math.min(100, Math.max(1, Number(opts.limit || 40)));
    const minScore = Number(opts.minScore || 0.24);
    const userCols = (collections || []).filter(c => c && c.id && c.type !== 'smart' && c.id !== 'all');
    if (userCols.length === 0 || !embeddingEngine) return [];

    const validColIds = new Set(userCols.map(c => String(c.id)));
    const colLookup = new Map(userCols.map(c => [String(c.id), c]));

    // Precompute centroids + name vectors for all user collections
    const targets = userCols.map(col => {
        const cid = String(col.id);
        const centroid = embeddingEngine.collectionCentroids.get(cid)
            || embeddingEngine.vectorizeTextLocal(`${col.name || ''} ${col.slug || ''}`);
        const nameLower = String(col.name || '').toLowerCase().trim();
        return { cid, name: col.name || cid, centroid, nameLower };
    });

    const suggestions = [];
    for (const item of items) {
        if (!item || !item.id) continue;
        const cids = (item.collectionIds || []).map(String).filter(id => validColIds.has(id));
        const cols = (item.collections || []).map(c => String(c.id || c)).filter(id => validColIds.has(id));
        if (cids.length > 0 || cols.length > 0) continue; // Already organized!

        const sid = String(item.id);
        let vec = embeddingEngine.embeddings.get(sid);
        if (!vec) vec = embeddingEngine.embedItem(item);
        if (!vec) continue;

        const textLower = `${item.caption || ''} ${(item.hashtags || []).join(' ')} ${item.username || ''}`.toLowerCase();
        let best = null;
        for (const t of targets) {
            let sim = Math.max(0, embeddingEngine.cosineSimilarity(vec, t.centroid));
            if (t.nameLower.length >= 3 && textLower.includes(t.nameLower)) {
                sim = Math.min(0.98, sim + 0.18);
            }
            if (!best || sim > best.score) {
                best = { cid: t.cid, name: colLookup.get(t.cid)?.name || t.name, score: sim };
            }
        }

        if (best && best.score >= minScore) {
            suggestions.push({
                itemId: sid,
                username: item.username || 'creator',
                type: item.type || 'post',
                captionPreview: String(item.caption || '').slice(0, 120),
                suggestedCollectionId: best.cid,
                suggestedCollectionName: best.name,
                confidence: Math.min(98, Math.round(best.score * 100))
            });
            if (suggestions.length >= limit * 2) break;
        }
    }

    suggestions.sort((a, b) => b.confidence - a.confidence);
    return suggestions.slice(0, limit);
}

// ============================================================================
// 4. Ban-Safe Official Instagram Data Export Parser
// ============================================================================
function decodeInstagramUnicode(str) {
    if (!str || typeof str !== 'string') return '';
    // Official Instagram JSON exports often store UTF-8 bytes encoded as Latin-1 (\u00d8\u00b4...)
    if (/[\u0080-\u00ff]{2,}/.test(str)) {
        try {
            return Buffer.from(str, 'latin1').toString('utf8');
        } catch (_) {}
    }
    return str;
}

function extractShortcodeFromIgHref(href) {
    if (!href || typeof href !== 'string') return '';
    const m = href.match(/instagram\.com\/(?:p|reel|tv)\/([A-Za-z0-9_-]+)/i);
    return m ? m[1] : '';
}

function parseOfficialInstagramExport(rawInput) {
    let payload = rawInput;
    if (typeof rawInput === 'string') {
        payload = JSON.parse(rawInput);
    }
    if (!payload || typeof payload !== 'object') {
        throw new Error('Invalid JSON payload');
    }

    // Already Unlockt format?
    if (Array.isArray(payload.content)) {
        return {
            content: payload.content,
            collections: Array.isArray(payload.collections) ? payload.collections : []
        };
    }

    const itemsOut = [];
    const collectionsMap = new Map();

    const ensureCollection = (name) => {
        const clean = decodeInstagramUnicode(String(name || '').trim());
        if (!clean || clean.toLowerCase() === 'all posts') return null;
        const slugId = `igexp_${sanitizeFilenameSlug(clean, 'saved')}`;
        if (!collectionsMap.has(slugId)) {
            collectionsMap.set(slugId, { id: slugId, name: clean, type: 'user', count: 0 });
        }
        return collectionsMap.get(slugId);
    };

    const pushIgEntry = (href, title, ts, collectionName) => {
        const shortcode = extractShortcodeFromIgHref(href);
        if (!shortcode) return;
        const colObj = collectionName ? ensureCollection(collectionName) : null;
        const username = decodeInstagramUnicode(String(title || '').replace(/^@/, '').trim()) || 'instagram_creator';
        const savedIso = ts ? new Date(Number(ts) * 1000).toISOString() : new Date().toISOString();
        const isReel = /\/reel\//i.test(href);
        itemsOut.push({
            id: `igexp_${shortcode}`,
            instagramId: shortcode,
            code: shortcode,
            shortcode,
            type: isReel ? 'reel' : 'post',
            username,
            instagramUrl: href,
            caption: '',
            collectionIds: colObj ? [colObj.id] : [],
            collectionNames: colObj ? [colObj.name] : [],
            collections: colObj ? [{ id: colObj.id, name: colObj.name }] : [],
            savedAt: savedIso,
            importedFromOfficialExport: true
        });
        if (colObj) colObj.count++;
    };

    // Format A: saved_posts.json -> { saved_saved_media: [ { title, string_map_data: { "Saved on": { href, timestamp } } } ] }
    if (Array.isArray(payload.saved_saved_media)) {
        for (const entry of payload.saved_saved_media) {
            const sm = entry?.string_map_data || {};
            const savedNode = sm['Saved on'] || Object.values(sm).find(v => v && v.href) || {};
            pushIgEntry(savedNode.href || '', entry.title || '', savedNode.timestamp || 0, '');
        }
    }

    // Format B: saved_collections.json -> { saved_saved_collections: [ { string_map_data: { Name: { value }, "Added Time": ... } } ] }
    if (Array.isArray(payload.saved_saved_collections)) {
        let activeCol = '';
        for (const entry of payload.saved_saved_collections) {
            const sm = entry?.string_map_data || {};
            if (sm.Name?.value) {
                activeCol = sm.Name.value;
                ensureCollection(activeCol);
            }
            const linkNode = sm.Name?.href ? sm.Name : Object.values(sm).find(v => v && v.href && /instagram\.com\//.test(v.href));
            if (linkNode?.href) {
                pushIgEntry(linkNode.href, entry.title || sm.Author?.value || '', linkNode.timestamp || sm['Added Time']?.timestamp || 0, activeCol);
            }
        }
    }

    // Format C: Raw array of { title/href/timestamp }
    if (Array.isArray(payload)) {
        for (const entry of payload) {
            const sm = entry?.string_map_data || {};
            const savedNode = sm['Saved on'] || entry;
            if (savedNode?.href) {
                pushIgEntry(savedNode.href, entry.title || entry.username || '', savedNode.timestamp || 0, entry.collection || '');
            }
        }
    }

    return {
        content: itemsOut,
        collections: [...collectionsMap.values()]
    };
}

// ============================================================================
// 5. Local MCP Server (JSON-RPC 2.0) Handler for Claude Desktop / Cursor / Agents
// ============================================================================
const MCP_TOOLS = [
    {
        name: 'search_vault',
        description: 'Hybrid semantic + bilingual Arabic/English keyword search across all saved Instagram reels, posts, and carousels.',
        inputSchema: {
            type: 'object',
            properties: {
                query: { type: 'string', description: 'Search query (Arabic or English)' },
                collectionId: { type: 'string', description: 'Optional collection ID scope' },
                limit: { type: 'number', description: 'Max results (default 10)' }
            },
            required: ['query']
        }
    },
    {
        name: 'find_similar_reels',
        description: 'Find visually & semantically similar reels in the vault for a given item ID.',
        inputSchema: {
            type: 'object',
            properties: {
                itemId: { type: 'string', description: 'Saved item ID' },
                limit: { type: 'number', description: 'Max similar results (default 8)' }
            },
            required: ['itemId']
        }
    },
    {
        name: 'get_hook_bank',
        description: 'Retrieve analyzed high-performing visual and spoken hooks filtered by keyword, type, or score.',
        inputSchema: {
            type: 'object',
            properties: {
                query: { type: 'string', description: 'Filter keyword' },
                limit: { type: 'number', description: 'Max hooks (default 15)' }
            }
        }
    },
    {
        name: 'get_viral_outliers',
        description: 'Return top viral outlier reels whose views massively outperform the creator baseline.',
        inputSchema: {
            type: 'object',
            properties: {
                limit: { type: 'number', description: 'Max outliers (default 10)' }
            }
        }
    },
    {
        name: 'get_trending_audio',
        description: 'List recurring viral sounds & music tracks across the saved vault.',
        inputSchema: {
            type: 'object',
            properties: {
                limit: { type: 'number', description: 'Max audio tracks (default 10)' }
            }
        }
    },
    {
        name: 'list_collections',
        description: 'List saved Instagram collections with item counts.',
        inputSchema: { type: 'object', properties: {} }
    }
];

function handleMcpJsonRpc(body, deps = {}) {
    const req = body && typeof body === 'object' ? body : {};
    const id = req.id !== undefined ? req.id : null;
    const method = String(req.method || '');

    if (method === 'initialize') {
        return {
            jsonrpc: '2.0',
            id,
            result: {
                protocolVersion: '2024-11-05',
                capabilities: { tools: {} },
                serverInfo: { name: 'unlockt-vault-mcp', version: '7.0.0' }
            }
        };
    }
    if (method === 'notifications/initialized') {
        return { jsonrpc: '2.0', id, result: {} };
    }
    if (method === 'tools/list') {
        return { jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } };
    }
    if (method === 'tools/call') {
        const name = String(req.params?.name || '');
        const args = req.params?.arguments || {};
        const items = deps.items || [];
        const collections = deps.collections || [];
        const analyses = deps.analyses || {};
        const engine = deps.embeddingEngine;
        let payload = null;

        if (name === 'search_vault') {
            if (!args.query) {
                return { jsonrpc: '2.0', id, error: { code: -32602, message: 'query is required' } };
            }
            const res = engine
                ? engine.searchSemantic(String(args.query), items, Math.min(30, Number(args.limit) || 10), args.collectionId || null, { analysesMap: analyses })
                : [];
            payload = res.map(r => ({
                id: r.id,
                username: r.username,
                type: r.type,
                relevanceScore: r.relevanceScore,
                views: r.views || 0,
                likes: r.likes || 0,
                caption: String(r.caption || '').slice(0, 200),
                collections: r.collectionNames || []
            }));
        } else if (name === 'find_similar_reels') {
            if (!args.itemId) {
                return { jsonrpc: '2.0', id, error: { code: -32602, message: 'itemId is required' } };
            }
            const res = engine ? engine.findSimilar(String(args.itemId), items, Math.min(20, Number(args.limit) || 8)) : [];
            payload = res.map(r => ({
                id: r.id,
                username: r.username,
                relevanceScore: r.relevanceScore,
                visualSimilarity: r.visualSimilarity || 0,
                views: r.views || 0,
                caption: String(r.caption || '').slice(0, 180)
            }));
        } else if (name === 'get_hook_bank') {
            payload = buildHookBank(items, analyses, { q: args.query || '', limit: Math.min(30, Number(args.limit) || 15) });
        } else if (name === 'get_viral_outliers') {
            payload = computeViralOutliers(items, { limit: Math.min(25, Number(args.limit) || 10) });
        } else if (name === 'get_trending_audio') {
            payload = buildTrendingAudioVault(items, { limit: Math.min(25, Number(args.limit) || 10) });
        } else if (name === 'list_collections') {
            payload = (collections || []).filter(c => c && c.id && c.type !== 'smart').map(c => ({ id: c.id, name: c.name, count: c.count || 0 }));
        } else {
            return { jsonrpc: '2.0', id, error: { code: -32601, message: `Unknown tool: ${name}` } };
        }

        return {
            jsonrpc: '2.0',
            id,
            result: {
                content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }]
            }
        };
    }

    return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } };
}

function sanitizeSafeHttpUrl(rawUrl, fallback = '') {
    const s = String(rawUrl || '').trim();
    if (!s) return fallback;
    try {
        const parsed = new URL(s.startsWith('http://') || s.startsWith('https://') ? s : `https://${s}`);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return parsed.toString();
    } catch (_) {}
    return fallback;
}

function generateLeadProposalHtml(lead = {}, opts = {}) {
    const agency = {
        ...DEFAULT_AGENCY_PROFILE,
        ...(opts.agency || {})
    };
    const accent = /^#[0-9a-fA-F]{6}$/.test(String(agency.brandAccent || '').trim())
        ? String(agency.brandAccent).trim()
        : '#ec4899';
    const username = String(lead.username || 'brand').trim().replace(/^@/, '');
    const fullName = String(lead.fullName || username).trim();
    const category = String(lead.categoryName || lead.niche || 'Fashion & Lifestyle').trim();
    const bio = String(lead.bio || '').trim();
    const followers = Number(lead.followers || 0);
    const websiteHref = sanitizeSafeHttpUrl(lead.website || '');
    const agencyWebsiteHref = sanitizeSafeHttpUrl(agency.websiteUrl || DEFAULT_AGENCY_PROFILE.websiteUrl);
    const conceptTitle = String(lead.voxoAngle || '').trim() || `AI Editorial Studio Lookbook & UGC Campaign for ${fullName}`;
    const todayStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
    const hasFollowUp = Boolean(lead.nextFollowUpAt);
    const monogram = (fullName[0] || username[0] || 'V').toUpperCase();

    const rawLogo = String(lead.logoUrl || '').trim();
    const rawAvatar = String(lead.avatarUrl || '').trim();
    let avatarSrc = '';
    if (rawLogo && (rawLogo.startsWith('/api/') || rawLogo.startsWith('/thumbnails/'))) {
        avatarSrc = rawLogo;
    } else if (rawLogo && (rawLogo.startsWith('http://') || rawLogo.startsWith('https://'))) {
        avatarSrc = `/api/proxy-image?url=${encodeURIComponent(rawLogo)}`;
    } else if (rawAvatar && (rawAvatar.startsWith('/api/') || rawAvatar.startsWith('/thumbnails/'))) {
        avatarSrc = rawAvatar;
    } else if (rawAvatar && (rawAvatar.startsWith('http://') || rawAvatar.startsWith('https://'))) {
        avatarSrc = `/api/proxy-image?url=${encodeURIComponent(rawAvatar)}`;
    }

    const brandItems = Array.isArray(opts.brandItems) ? opts.brandItems.slice(0, 4) : [];
    const referenceItems = Array.isArray(opts.referenceItems) ? opts.referenceItems.slice(0, 6) : [];
    const packages = (Array.isArray(agency.proposalPackages) && agency.proposalPackages.length > 0
        ? agency.proposalPackages
        : DEFAULT_AGENCY_PROFILE.proposalPackages).map(pkg => {
        if (pkg && pkg.name === 'Starter' && pkg.price === DEFAULT_AGENCY_PROFILE.starterPrice && agency.starterPrice) {
            return { ...pkg, price: agency.starterPrice };
        }
        return pkg;
    });

    const avatarHtml = avatarSrc
        ? `<img src="${escapeHtml(avatarSrc)}" alt="@${escapeHtml(username)}" onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='flex';"><div class="mono-fallback" style="display:none;">${escapeHtml(monogram)}</div>`
        : `<div class="mono-fallback">${escapeHtml(monogram)}</div>`;

    const brandThumbsHtml = brandItems.length > 0
        ? brandItems.map(it => {
            const views = Number(it.views || it.viewCount || 0);
            return `
            <div class="media-card">
                <img src="/api/thumbnails/${encodeURIComponent(String(it.id))}" alt="@${escapeHtml(username)}" onerror="this.style.opacity='0.15'">
                <div class="media-meta">
                    <span>@${escapeHtml(username)}</span>
                    ${views > 0 ? `<strong>▶ ${escapeHtml(fmtCompactNum(views))} views</strong>` : ''}
                </div>
            </div>`;
        }).join('')
        : `<div class="empty-note" contenteditable="true">We saved @${escapeHtml(username)} to our brand inspiration vault because your visual direction stands out for AI lookbook &amp; campaign transformation.</div>`;

    const refMoodHtml = referenceItems.length > 0
        ? referenceItems.map(it => {
            const creator = String(it.username || 'reference').trim().replace(/^@/, '');
            const views = Number(it.views || it.viewCount || 0);
            return `
            <div class="mood-card">
                <img src="/api/thumbnails/${encodeURIComponent(String(it.id))}" alt="@${escapeHtml(creator)}" onerror="this.style.opacity='0.15'">
                <div class="mood-caption">@${escapeHtml(creator)}${views > 0 ? ` · ${escapeHtml(fmtCompactNum(views))}` : ''}</div>
            </div>`;
        }).join('')
        : `<div class="empty-note" contenteditable="true">Custom reference moodboard curated for ${escapeHtml(category)} studio lighting, editorial framing, and high-converting UGC pacing.</div>`;

    const packagesHtml = packages.map((pkg, idx) => `
        <div class="pkg-card ${idx === 2 ? 'featured' : ''}">
            <div class="pkg-name" contenteditable="true">${escapeHtml(pkg.name || 'Package')}</div>
            <div class="pkg-price" contenteditable="true">${escapeHtml(pkg.price || '')}</div>
            <ul class="pkg-list">
                ${(Array.isArray(pkg.items) ? pkg.items : []).map(line => `<li contenteditable="true">${escapeHtml(line)}</li>`).join('')}
            </ul>
        </div>
    `).join('');

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(agency.agencyName)} — Proposal for @${escapeHtml(username)}</title>
<style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    :root { --accent: ${escapeHtml(accent)}; }
    body {
        margin: 0;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Inter, sans-serif;
        background: #0b0b10;
        color: #f3f4f6;
        line-height: 1.5;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
    }
    .toolbar {
        position: fixed;
        top: 14px;
        right: 18px;
        z-index: 9999;
        display: flex;
        gap: 8px;
        align-items: center;
        background: rgba(18, 18, 26, 0.92);
        border: 1px solid rgba(255, 255, 255, 0.14);
        padding: 8px 12px;
        border-radius: 12px;
        backdrop-filter: blur(12px);
        box-shadow: 0 10px 30px rgba(0,0,0,0.45);
    }
    .tb-btn {
        border: 1px solid rgba(255,255,255,0.16);
        background: #1b1b26;
        color: #fff;
        font-size: 12.5px;
        font-weight: 700;
        padding: 7px 13px;
        border-radius: 8px;
        cursor: pointer;
    }
    .tb-btn.primary {
        background: linear-gradient(135deg, #f09433, #e6683c, #dc2743, #cc2366, #bc1888);
        border-color: transparent;
    }
    .tb-btn.success {
        background: rgba(16, 185, 129, 0.2);
        border-color: rgba(16, 185, 129, 0.5);
        color: #6ee7b7;
    }
    .tb-btn:disabled { opacity: 0.7; cursor: default; }
    .deck {
        max-width: 860px;
        margin: 0 auto;
        padding: 68px 20px 56px;
        display: flex;
        flex-direction: column;
        gap: 22px;
    }
    .section-card {
        background: #14141d;
        border: 1px solid rgba(255,255,255,0.1);
        border-radius: 18px;
        padding: 26px;
    }
    .cover {
        background: radial-gradient(circle at top right, rgba(236,72,153,0.28), transparent 55%),
                    linear-gradient(135deg, #161024 0%, #0f0f17 65%, #1d1020 100%);
        border: 1px solid rgba(236,72,153,0.35);
        padding: 36px 30px;
    }
    .agency-pill {
        display: inline-block;
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        padding: 5px 12px;
        border-radius: 999px;
        background: rgba(236,72,153,0.18);
        border: 1px solid var(--accent);
        color: #f9a8d4;
        margin-bottom: 14px;
    }
    .cover h1 {
        margin: 0 0 8px;
        font-size: 28px;
        font-weight: 800;
        color: #fff;
    }
    .cover-sub {
        margin: 0 0 18px;
        font-size: 14px;
        color: #d1d5db;
    }
    .cover-for {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 10px;
        padding-top: 16px;
        border-top: 1px solid rgba(255,255,255,0.1);
        font-size: 13px;
        color: #cbd5e1;
    }
    h2 {
        margin: 0 0 14px;
        font-size: 17px;
        font-weight: 800;
        color: #fff;
    }
    .snapshot-row {
        display: flex;
        gap: 18px;
        align-items: center;
        flex-wrap: wrap;
    }
    .avatar-box {
        width: 72px;
        height: 72px;
        border-radius: 50%;
        overflow: hidden;
        border: 2px solid var(--accent);
        flex-shrink: 0;
        background: #1f1f2b;
        display: flex;
        align-items: center;
        justify-content: center;
    }
    .avatar-box img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .mono-fallback {
        width: 100%; height: 100%;
        display: flex; align-items: center; justify-content: center;
        font-size: 26px; font-weight: 800; color: #fff;
        background: linear-gradient(135deg, #e1306c, #833ab4);
    }
    .snap-meta { flex: 1; min-width: 220px; }
    .snap-pills { display: flex; flex-wrap: wrap; gap: 7px; margin: 6px 0 8px; }
    .pill {
        font-size: 11.5px; font-weight: 700;
        padding: 3px 10px; border-radius: 999px;
        background: rgba(255,255,255,0.06);
        border: 1px solid rgba(255,255,255,0.1);
        color: #e5e7eb;
    }
    .bio { font-size: 13px; color: #cbd5e1; margin: 6px 0 0; }
    .media-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 10px;
    }
    .media-card, .mood-card {
        background: #0d0d14;
        border: 1px solid rgba(255,255,255,0.08);
        border-radius: 10px;
        overflow: hidden;
    }
    .media-card img { width: 100%; height: 165px; object-fit: cover; display: block; }
    .media-meta { padding: 7px 9px; font-size: 11px; color: #cbd5e1; display: flex; flex-direction: column; gap: 2px; }
    .mood-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 10px;
        margin: 14px 0;
    }
    .mood-card img { width: 100%; height: 155px; object-fit: cover; display: block; }
    .mood-caption { padding: 6px 8px; font-size: 11px; color: #9ca3af; }
    .deliverables { margin: 8px 0 0 18px; padding: 0; font-size: 13px; color: #e5e7eb; }
    .deliverables li { margin-bottom: 4px; }
    .pkg-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 12px;
    }
    .pkg-card {
        background: #101018;
        border: 1px solid rgba(255,255,255,0.1);
        border-radius: 14px;
        padding: 16px;
    }
    .pkg-card.featured {
        border-color: var(--accent);
        background: linear-gradient(180deg, rgba(236,72,153,0.12), #101018 70%);
    }
    .pkg-name { font-size: 13px; font-weight: 800; color: #f9a8d4; margin-bottom: 4px; }
    .pkg-price { font-size: 22px; font-weight: 900; color: #fff; margin-bottom: 10px; }
    .pkg-list { margin: 0; padding-left: 16px; font-size: 12px; color: #d1d5db; }
    .pkg-list li { margin-bottom: 5px; }
    .process-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 12px;
    }
    .step-box {
        background: #101018;
        border: 1px solid rgba(255,255,255,0.09);
        border-radius: 12px;
        padding: 14px;
        font-size: 12.5px;
    }
    .step-num { font-size: 11px; font-weight: 800; color: #f472b6; text-transform: uppercase; margin-bottom: 4px; }
    .contact-footer {
        text-align: center;
        border: 1px solid rgba(236,72,153,0.35);
    }
    .contact-link { color: #f472b6; font-weight: 700; text-decoration: none; }
    .empty-note { grid-column: 1 / -1; font-size: 13px; color: #9ca3af; background: #101018; padding: 14px; border-radius: 10px; }
    .page-break { break-before: page; page-break-before: always; }
    [contenteditable="true"]:focus { outline: 1px dashed var(--accent); border-radius: 4px; }
    @media print {
        .no-print { display: none !important; }
        .deck { padding: 0; max-width: 100%; gap: 14px; }
        .section-card { break-inside: avoid; }
    }
    @media (max-width: 720px) {
        .media-grid, .pkg-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .mood-grid, .process-grid { grid-template-columns: 1fr; }
    }
</style>
</head>
<body>
<div class="toolbar no-print">
    <button type="button" class="tb-btn primary" onclick="window.print()">🖨️ Save as PDF</button>
    <button type="button" class="tb-btn success" id="btnMarkProposalSent" onclick="markProposalSent(this)">✅ Mark Proposal Sent</button>
    <button type="button" class="tb-btn" onclick="window.close()">✕ Close</button>
</div>

<main class="deck">
    <section class="section-card cover">
        <span class="agency-pill" contenteditable="true">${escapeHtml(agency.agencyName)}</span>
        <h1 contenteditable="true">Custom AI Campaign &amp; Lookbook Proposal</h1>
        <p class="cover-sub" contenteditable="true">${escapeHtml(agency.tagline)} — ${escapeHtml(agency.offerSummary)}</p>
        <div class="cover-for">
            <span contenteditable="true">Prepared for <strong>@${escapeHtml(username)}</strong> (${escapeHtml(fullName)})</span>
            <span contenteditable="true">${escapeHtml(todayStr)}</span>
        </div>
    </section>

    <section class="section-card">
        <h2>1. Brand Snapshot</h2>
        <div class="snapshot-row">
            <div class="avatar-box">${avatarHtml}</div>
            <div class="snap-meta">
                <div style="font-size:18px;font-weight:800;color:#fff;" contenteditable="true">${escapeHtml(fullName)} <span style="font-size:13px;color:#f472b6;">@${escapeHtml(username)}</span></div>
                <div class="snap-pills">
                    ${followers > 0 ? `<span class="pill" contenteditable="true">👥 ${escapeHtml(fmtCompactNum(followers))} Followers</span>` : ''}
                    <span class="pill" contenteditable="true">🏷️ ${escapeHtml(category)}</span>
                    ${websiteHref ? `<a class="pill contact-link" href="${escapeHtml(websiteHref)}" target="_blank" rel="noopener">🌐 ${escapeHtml(websiteHref.replace(/^https?:\/\/(www\.)?/, '').slice(0, 36))}</a>` : ''}
                </div>
                ${bio ? `<p class="bio" contenteditable="true">${escapeHtml(bio)}</p>` : ''}
            </div>
        </div>
    </section>

    <section class="section-card">
        <h2>2. What we love about your content</h2>
        <div class="media-grid">${brandThumbsHtml}</div>
    </section>

    <section class="section-card page-break">
        <h2>3. Your AI campaign concept</h2>
        <div style="font-size:15px;font-weight:700;color:#f9a8d4;margin-bottom:4px;" contenteditable="true">${escapeHtml(conceptTitle)}</div>
        <div class="mood-grid">${refMoodHtml}</div>
        <ul class="deliverables">
            <li contenteditable="true">Studio-grade AI fashion model casting matching @${escapeHtml(username)}'s brand aesthetic (~90% realistic lighting &amp; skin detail).</li>
            <li contenteditable="true">Exact product fidelity (80–90% garment/texture preservation) directly from your existing catalog photos.</li>
            <li contenteditable="true">Ready-to-publish 9:16 Reels, carousels, and PDP studio stills without travel, studio booking, or casting fees.</li>
        </ul>
    </section>

    <section class="section-card">
        <h2>4. Packages &amp; Pricing</h2>
        <div class="pkg-grid">${packagesHtml}</div>
    </section>

    <section class="section-card">
        <h2>5. How it works (3 simple steps)</h2>
        <div class="process-grid">
            <div class="step-box">
                <div class="step-num">Step 1</div>
                <strong contenteditable="true">Send 3–5 product photos</strong>
                <div style="color:#9ca3af;margin-top:4px;" contenteditable="true">Share flat-lays, hanger shots, or existing website product images.</div>
            </div>
            <div class="step-box">
                <div class="step-num">Step 2</div>
                <strong contenteditable="true">Free test shots in 48h</strong>
                <div style="color:#9ca3af;margin-top:4px;" contenteditable="true">Receive 1–2 custom AI studio or UGC sample frames tailored to your brand.</div>
            </div>
            <div class="step-box">
                <div class="step-num">Step 3</div>
                <strong contenteditable="true">Approve → full campaign</strong>
                <div style="color:#9ca3af;margin-top:4px;" contenteditable="true">Scale the winning aesthetic across your full seasonal drop &amp; paid ads.</div>
            </div>
        </div>
    </section>

    <section class="section-card contact-footer">
        <h2 style="margin-bottom:6px;" contenteditable="true">Let's build your next shoot</h2>
        <p style="margin:0 0 10px;color:#cbd5e1;font-size:13px;" contenteditable="true">${escapeHtml(agency.agencyName)} · ${escapeHtml(agency.tagline)}</p>
        ${agencyWebsiteHref ? `<a class="contact-link" href="${escapeHtml(agencyWebsiteHref)}" target="_blank" rel="noopener">${escapeHtml(agencyWebsiteHref)}</a>` : ''}
    </section>
</main>

<script>
const PROPOSAL_LEAD_USERNAME = ${JSON.stringify(username)};
const PROPOSAL_HAS_FOLLOWUP = ${hasFollowUp ? 'true' : 'false'};
async function markProposalSent(btn) {
    if (!btn) return;
    btn.disabled = true;
    btn.textContent = '⏳ Saving...';
    try {
        const updates = {
            status: 'proposal',
            proposalSentAt: new Date().toISOString()
        };
        if (!PROPOSAL_HAS_FOLLOWUP) {
            updates.nextFollowUpAt = new Date(Date.now() + 3 * 86400000).toISOString();
        }
        const res = await fetch('/api/leads/update', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: PROPOSAL_LEAD_USERNAME, updates })
        }).then(r => r.json());
        if (!res.success) throw new Error(res.error || 'Update failed');
        btn.textContent = 'Saved ✓';
    } catch (err) {
        btn.disabled = false;
        btn.textContent = '✅ Mark Proposal Sent';
        alert('Failed to update lead: ' + err.message);
    }
}
</script>
</body>
</html>`;
}

// ============================================================================
// 5b. Duplicate Collection Merge & Undo + Alias Persistence
// ============================================================================
function normalizeCollectionNameKey(name) {
    return String(name || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function getItemCollectionIdSet(item) {
    const ids = new Set();
    if (!item) return ids;
    if (Array.isArray(item.collectionIds)) {
        for (const cid of item.collectionIds) {
            if (cid !== undefined && cid !== null && String(cid).trim()) ids.add(String(cid).trim());
        }
    }
    if (Array.isArray(item.collections)) {
        for (const c of item.collections) {
            if (c && c.id !== undefined && c.id !== null && String(c.id).trim()) ids.add(String(c.id).trim());
        }
    }
    return ids;
}

function countItemsByCollectionId(content = []) {
    const counts = new Map();
    for (const item of (Array.isArray(content) ? content : [])) {
        const ids = getItemCollectionIdSet(item);
        for (const cid of ids) {
            counts.set(cid, (counts.get(cid) || 0) + 1);
        }
    }
    return counts;
}

function findDuplicateCollectionGroups(data) {
    const collections = Array.isArray(data?.collections) ? data.collections : [];
    const counts = countItemsByCollectionId(data?.content || []);
    const byNorm = new Map();

    for (const c of collections) {
        if (!c || !c.id || c.type === 'smart' || !c.name) continue;
        const key = normalizeCollectionNameKey(c.name);
        if (!key) continue;
        if (!byNorm.has(key)) byNorm.set(key, []);
        byNorm.get(key).push({
            id: String(c.id),
            name: String(c.name).trim(),
            itemCount: counts.has(String(c.id)) ? counts.get(String(c.id)) : Number(c.count || 0)
        });
    }

    const groups = [];
    for (const [key, cols] of byNorm.entries()) {
        if (cols.length < 2) continue;
        cols.sort((a, b) => b.itemCount - a.itemCount || a.id.localeCompare(b.id));
        groups.push({
            key,
            name: cols[0].name,
            collections: cols
        });
    }
    groups.sort((a, b) => b.collections.length - a.collections.length || b.collections[0].itemCount - a.collections[0].itemCount);
    return groups;
}

function remapItemCollections(item, aliasMap, nameMapByTargetId, sourceNameSetByTarget) {
    if (!item || !aliasMap || aliasMap.size === 0) return false;
    let changed = false;

    if (Array.isArray(item.collectionIds)) {
        const nextIds = [];
        const seen = new Set();
        for (const rawId of item.collectionIds) {
            const sid = String(rawId || '').trim();
            if (!sid) continue;
            const mapped = aliasMap.get(sid) || sid;
            if (mapped !== sid) changed = true;
            if (!seen.has(mapped)) {
                seen.add(mapped);
                nextIds.push(mapped);
            } else if (mapped !== sid) {
                changed = true;
            }
        }
        item.collectionIds = nextIds;
    }

    if (Array.isArray(item.collections)) {
        const nextCols = [];
        const seen = new Set();
        for (const col of item.collections) {
            if (!col || !col.id) continue;
            const sid = String(col.id).trim();
            const mapped = aliasMap.get(sid) || sid;
            if (mapped !== sid) changed = true;
            if (!seen.has(mapped)) {
                seen.add(mapped);
                if (mapped !== sid) {
                    nextCols.push({ ...col, id: mapped, name: nameMapByTargetId.get(mapped) || col.name });
                } else {
                    nextCols.push(col);
                }
            }
        }
        item.collections = nextCols;
    }

    if (Array.isArray(item.collectionNames) && sourceNameSetByTarget && sourceNameSetByTarget.size > 0) {
        const nextNames = [];
        const seen = new Set();
        for (const n of item.collectionNames) {
            const sName = String(n || '').trim();
            if (!sName) continue;
            const replacement = sourceNameSetByTarget.get(sName) || sName;
            if (replacement !== sName) changed = true;
            if (!seen.has(replacement)) {
                seen.add(replacement);
                nextNames.push(replacement);
            }
        }
        item.collectionNames = nextNames;
    }

    return changed;
}

function mergeCollectionsInData(data, targetId, sourceIds = []) {
    if (!data || !Array.isArray(data.collections)) throw new Error('Invalid vault data');
    const tId = String(targetId || '').trim();
    if (!tId) throw new Error('Missing targetId');
    if (!Array.isArray(sourceIds) || sourceIds.length === 0) throw new Error('Missing sourceIds');

    const colById = new Map();
    for (const c of data.collections) {
        if (c && c.id) colById.set(String(c.id), c);
    }

    const targetCol = colById.get(tId);
    if (!targetCol || targetCol.type === 'smart') {
        throw new Error(`Target collection "${tId}" not found or cannot be a smart collection`);
    }

    const uniqueSources = [];
    const seenSrc = new Set();
    for (const rawSrc of sourceIds) {
        const sId = String(rawSrc || '').trim();
        if (!sId || seenSrc.has(sId)) continue;
        if (sId === tId) throw new Error('sourceIds cannot include targetId');
        const srcCol = colById.get(sId);
        if (!srcCol || srcCol.type === 'smart') {
            throw new Error(`Source collection "${sId}" not found or cannot be a smart collection`);
        }
        seenSrc.add(sId);
        uniqueSources.push({ id: sId, col: srcCol });
    }
    if (uniqueSources.length === 0) throw new Error('No valid distinct sourceIds provided');

    if (!data.collectionAliases || typeof data.collectionAliases !== 'object') data.collectionAliases = {};
    if (!Array.isArray(data.collectionMerges)) data.collectionMerges = [];

    const targetName = String(targetCol.name || 'Collection').trim();
    const content = Array.isArray(data.content) ? data.content : [];
    const mergeIds = [];
    const movedItemIdSet = new Set();

    for (const { id: sId, col: srcCol } of uniqueSources) {
        const itemIds = [];
        const aliasMap = new Map([[sId, tId]]);
        const nameMap = new Map([[tId, targetName]]);
        const srcNameMap = new Map();
        if (srcCol.name) srcNameMap.set(String(srcCol.name).trim(), targetName);

        for (const item of content) {
            if (!item) continue;
            const cset = getItemCollectionIdSet(item);
            if (cset.has(sId)) {
                if (item.id !== undefined && item.id !== null) {
                    const strItemId = String(item.id);
                    itemIds.push(strItemId);
                    movedItemIdSet.add(strItemId);
                }
                remapItemCollections(item, aliasMap, nameMap, srcNameMap);
            }
        }

        const mergeId = `merge_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        data.collectionAliases[sId] = tId;
        data.collectionMerges.push({
            id: mergeId,
            sourceId: sId,
            sourceSnapshot: { ...srcCol },
            targetId: tId,
            targetName,
            itemIds,
            mergedAt: new Date().toISOString()
        });
        mergeIds.push(mergeId);
    }

    const removedSet = new Set(uniqueSources.map(s => s.id));
    data.collections = data.collections.filter(c => !c || !removedSet.has(String(c.id)));
    if (data.collectionMerges.length > 100) {
        data.collectionMerges = data.collectionMerges.slice(-100);
    }

    const updatedCounts = countItemsByCollectionId(content);
    targetCol.count = updatedCounts.get(tId) || 0;

    return {
        merged: uniqueSources.length,
        movedItems: movedItemIdSet.size,
        mergeIds,
        targetId: tId,
        targetName,
        targetCount: targetCol.count
    };
}

function undoCollectionMerge(data, mergeId) {
    if (!data || !Array.isArray(data.collectionMerges)) throw new Error('No merge history found');
    const idx = data.collectionMerges.findIndex(m => m && m.id === mergeId);
    if (idx < 0) throw new Error(`Merge record "${mergeId}" not found`);

    const rec = data.collectionMerges[idx];
    const sId = String(rec.sourceId);
    const tId = String(rec.targetId);
    const snap = rec.sourceSnapshot ? { ...rec.sourceSnapshot } : { id: sId, name: 'Restored Collection', type: 'MEDIA' };
    const snapName = String(snap.name || 'Restored Collection').trim();

    if (!Array.isArray(data.collections)) data.collections = [];
    if (!data.collections.some(c => c && String(c.id) === sId)) {
        data.collections.push(snap);
    }

    const restoreItemIdSet = new Set((rec.itemIds || []).map(String));
    const content = Array.isArray(data.content) ? data.content : [];
    for (const item of content) {
        if (!item || !restoreItemIdSet.has(String(item.id))) continue;
        if (!Array.isArray(item.collectionIds)) item.collectionIds = [];
        if (!item.collectionIds.map(String).includes(sId)) {
            item.collectionIds.push(sId);
        }
        if (Array.isArray(item.collections)) {
            if (!item.collections.some(c => c && String(c.id) === sId)) {
                item.collections.push({
                    id: sId,
                    name: snapName,
                    slug: snap.slug || snapName.toLowerCase().replace(/\s+/g, '-')
                });
            }
        } else {
            item.collections = [{
                id: sId,
                name: snapName,
                slug: snap.slug || snapName.toLowerCase().replace(/\s+/g, '-')
            }];
        }
        if (Array.isArray(item.collectionNames) && !item.collectionNames.includes(snapName)) {
            item.collectionNames.push(snapName);
        }
    }

    if (data.collectionAliases && typeof data.collectionAliases === 'object') {
        delete data.collectionAliases[sId];
    }
    data.collectionMerges.splice(idx, 1);

    const updatedCounts = countItemsByCollectionId(content);
    for (const c of data.collections) {
        if (!c || !c.id) continue;
        const cid = String(c.id);
        if (cid === sId || cid === tId) {
            c.count = updatedCounts.get(cid) || 0;
        }
    }

    return {
        restoredId: sId,
        restoredName: snapName,
        restoredItems: restoreItemIdSet.size,
        targetId: tId
    };
}

function applyCollectionAliases(data) {
    const rawAliases = data?.collectionAliases;
    if (!rawAliases || typeof rawAliases !== 'object') return false;
    const keys = Object.keys(rawAliases);
    if (keys.length === 0) return false;

    const aliasMap = new Map();
    for (const k of keys) {
        let cur = String(rawAliases[k] || '').trim();
        const seen = new Set([k]);
        while (cur && rawAliases[cur] && !seen.has(cur)) {
            seen.add(cur);
            cur = String(rawAliases[cur]).trim();
        }
        if (cur && cur !== k) aliasMap.set(k, cur);
    }
    if (aliasMap.size === 0) return false;

    const colNameById = new Map();
    if (Array.isArray(data.collections)) {
        for (const c of data.collections) {
            if (c && c.id && c.name) colNameById.set(String(c.id), String(c.name).trim());
        }
    }
    const srcNameToTarget = new Map();
    if (Array.isArray(data.collectionMerges)) {
        for (const m of data.collectionMerges) {
            const finalTarget = aliasMap.get(String(m?.sourceId || '')) || String(m?.targetId || '');
            const tName = colNameById.get(finalTarget) || m?.targetName;
            const sName = m?.sourceSnapshot?.name ? String(m.sourceSnapshot.name).trim() : '';
            if (sName && tName) srcNameToTarget.set(sName, tName);
        }
    }

    let changed = false;
    if (Array.isArray(data.collections)) {
        const beforeLen = data.collections.length;
        data.collections = data.collections.filter(c => !c || !aliasMap.has(String(c.id)));
        if (data.collections.length !== beforeLen) changed = true;
    }

    if (Array.isArray(data.content)) {
        for (const item of data.content) {
            if (remapItemCollections(item, aliasMap, colNameById, srcNameToTarget)) {
                changed = true;
            }
        }
    }

    if (changed && Array.isArray(data.collections)) {
        const updatedCounts = countItemsByCollectionId(data.content || []);
        const targetIds = new Set(aliasMap.values());
        for (const c of data.collections) {
            if (c && targetIds.has(String(c.id))) {
                c.count = updatedCounts.get(String(c.id)) || 0;
            }
        }
    }
    return changed;
}

module.exports = {
    AGENCY_PROFILE_FILE,
    DEFAULT_AGENCY_PROFILE,
    loadAgencyProfile,
    saveAgencyProfile,
    generateCreativeBriefHtml,
    generateCreativeBriefMarkdown,
    generateLeadProposalHtml,
    streamEditorZipPack,
    buildHookBank,
    computeViralOutliers,
    buildTrendingAudioVault,
    suggestAutoOrganize,
    decodeInstagramUnicode,
    parseOfficialInstagramExport,
    MCP_TOOLS,
    handleMcpJsonRpc,
    findDuplicateCollectionGroups,
    mergeCollectionsInData,
    undoCollectionMerge,
    applyCollectionAliases
};
