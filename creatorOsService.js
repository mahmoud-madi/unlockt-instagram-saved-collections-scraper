/**
 * Unlockt Creator OS Backend Service (v8.0)
 *
 * Powers:
 *  1. Infinite Creative Moodboard & Shotboard CRUD + Standalone HTML/PDF Export
 *  2. Content Production Pipeline & Calendar + .ICS Export
 *  3. 2D CLIP Taste Galaxy (Fast Power-Iteration PCA + Cluster Island Labeling)
 *  4. 12-Bit SimHash CLIP Visual Duplicate & Repost Cleaner
 *  5. Creator Intelligence Spy Leaderboard
 *  6. VOXO 1-Click Client Pitch Studio
 */

const fs = require('fs');
const path = require('path');

const localNeuralSearch = require('./localNeuralSearch');
const localVisualColorEngine = require('./localVisualColorEngine');
const aiSearchEngine = require('./aiSearchEngine');
const viralIntelligenceEngine = require('./viralIntelligenceEngine');
const embeddingEngine = require('./embeddingEngine');
const toolsHub = require('./toolsHubService');
const vaultPro = require('./vaultProService');

const DATA_DIR = path.join(__dirname, 'data');
const MOODBOARDS_FILE = path.join(DATA_DIR, 'moodboards.json');
const PIPELINE_FILE = path.join(DATA_DIR, 'content-pipeline.json');
const GALAXY_CACHE_FILE = path.join(DATA_DIR, 'clip_galaxy_2d.json');

const PIPELINE_STAGES = ['idea', 'blueprint', 'scripted', 'filmed', 'edited', 'trial_ab', 'published'];

function ensureDir(filePath) {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function readJsonArray(filePath) {
    try {
        if (fs.existsSync(filePath)) {
            const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
            return Array.isArray(parsed) ? parsed : [];
        }
    } catch (_) {}
    return [];
}

function writeJsonAtomic(filePath, data) {
    ensureDir(filePath);
    const tmp = `${filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, filePath);
}

function escHtml(s) {
    return String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function slugify(str) {
    return String(str || 'unlockt')
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 36) || 'unlockt';
}

// ----------------------------------------------------------------------------
// 1. Infinite Creative Moodboard & Shotboard CRUD + HTML Export
// ----------------------------------------------------------------------------
function listMoodboards() {
    const list = readJsonArray(MOODBOARDS_FILE);
    return list.sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
}

function getMoodboard(id) {
    const clean = String(id || '').trim();
    return listMoodboards().find(b => String(b.id) === clean) || null;
}

function saveMoodboard(board = {}) {
    const list = listMoodboards();
    const id = String(board.id || '').trim() || `mb_${Date.now()}`;
    const existingIdx = list.findIndex(b => String(b.id) === id);
    const prev = existingIdx >= 0 ? list[existingIdx] : {};

    const cleanNodes = Array.isArray(board.nodes)
        ? board.nodes.slice(0, 300).map((n, idx) => ({
            id: String(n.id || `node_${Date.now()}_${idx}`),
            kind: ['reel', 'note', 'header', 'prompt', 'palette'].includes(n.kind) ? n.kind : 'note',
            x: Number.isFinite(Number(n.x)) ? Number(n.x) : 80 + (idx % 4) * 250,
            y: Number.isFinite(Number(n.y)) ? Number(n.y) : 80 + Math.floor(idx / 4) * 280,
            w: Math.max(140, Math.min(520, Number(n.w) || (n.kind === 'header' ? 320 : 210))),
            itemId: n.itemId ? String(n.itemId) : '',
            username: n.username ? String(n.username).slice(0, 80) : '',
            thumbnailUrl: n.thumbnailUrl ? String(n.thumbnailUrl).slice(0, 260) : '',
            views: Number(n.views || 0),
            text: String(n.text || '').slice(0, 2000),
            color: String(n.color || '#ec4899').slice(0, 32),
            hexList: Array.isArray(n.hexList) ? n.hexList.slice(0, 8).map(String) : []
        }))
        : (prev.nodes || []);

    const cleanEdges = Array.isArray(board.edges)
        ? board.edges.slice(0, 500).map((e, idx) => ({
            id: String(e.id || `edge_${Date.now()}_${idx}`),
            from: String(e.from || ''),
            to: String(e.to || ''),
            label: String(e.label || '').slice(0, 80),
            color: String(e.color || '#38bdf8').slice(0, 32)
        })).filter(e => e.from && e.to && e.from !== e.to)
        : (prev.edges || []);

    const record = {
        id,
        title: String(board.title || prev.title || 'Creative Moodboard').trim().slice(0, 120) || 'Creative Moodboard',
        updatedAt: new Date().toISOString(),
        viewport: {
            x: Number(board.viewport?.x ?? prev.viewport?.x ?? 0),
            y: Number(board.viewport?.y ?? prev.viewport?.y ?? 0),
            zoom: Math.max(0.25, Math.min(2.5, Number(board.viewport?.zoom ?? prev.viewport?.zoom ?? 1)))
        },
        nodes: cleanNodes,
        edges: cleanEdges
    };

    if (existingIdx >= 0) list[existingIdx] = record;
    else list.unshift(record);

    writeJsonAtomic(MOODBOARDS_FILE, list.slice(0, 50));
    return record;
}

function deleteMoodboard(id) {
    const clean = String(id || '').trim();
    const list = listMoodboards();
    const next = list.filter(b => String(b.id) !== clean);
    if (next.length !== list.length) {
        writeJsonAtomic(MOODBOARDS_FILE, next);
    }
    return { deleted: next.length !== list.length, count: next.length };
}

function addItemsToMoodboard(boardId, rawNodes = [], boardTitle = '') {
    let target = boardId ? getMoodboard(boardId) : (listMoodboards()[0] || null);
    if (!target) {
        target = saveMoodboard({ id: boardId || `mb_${Date.now()}`, title: boardTitle || 'Main Creative Moodboard', nodes: [], edges: [] });
    }
    const existingCount = target.nodes.length;
    const added = [];
    rawNodes.forEach((item, idx) => {
        const i = existingCount + idx;
        const sid = item.itemId || item.id || '';
        if (sid && target.nodes.some(n => n.kind === 'reel' && n.itemId === String(sid))) return;
        const node = {
            id: `n_${Date.now()}_${idx}`,
            kind: item.kind || (sid ? 'reel' : 'note'),
            x: 80 + (i % 4) * 240,
            y: 80 + Math.floor(i / 4) * 310,
            w: 210,
            itemId: sid ? String(sid) : '',
            username: String(item.username || 'creator'),
            thumbnailUrl: item.thumbnailUrl || (sid ? `/api/thumbnails/${sid}` : ''),
            views: Number(item.views || 0),
            text: String(item.text || item.caption || '').slice(0, 240),
            color: item.color || '#ec4899',
            hexList: Array.isArray(item.hexList) ? item.hexList : []
        };
        target.nodes.push(node);
        added.push(node);
    });
    const saved = saveMoodboard(target);
    return { board: saved, addedCount: added.length };
}

function exportMoodboardHtml(board, agencyProfile = {}, opts = {}) {
    if (!board) throw new Error('Moodboard not found');
    const brandName = agencyProfile.agencyName || 'VOXO Labs (@voxolabs.ai)';
    const reelNodes = (board.nodes || []).filter(n => n.kind === 'reel');
    const noteNodes = (board.nodes || []).filter(n => n.kind !== 'reel');

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${escHtml(board.title || 'Creative Moodboard')} — ${escHtml(brandName)}</title>
<style>
  body { margin:0; padding:32px; background:#0b0f1c; color:#f1f5f9; font-family:Inter,system-ui,-apple-system,sans-serif; }
  .head { display:flex; justify-content:space-between; align-items:flex-end; border-bottom:1px solid rgba(255,255,255,0.12); padding-bottom:16px; margin-bottom:24px; flex-wrap:wrap; gap:12px; }
  .brand { font-size:12px; color:#f472b6; font-weight:800; letter-spacing:0.08em; text-transform:uppercase; }
  h1 { margin:4px 0 0; font-size:28px; color:#fff; }
  .meta { font-size:12.5px; color:#94a3b8; }
  .section-title { font-size:14px; font-weight:800; text-transform:uppercase; letter-spacing:0.06em; color:#c4b5fd; margin:24px 0 12px; }
  .notes-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(260px,1fr)); gap:14px; }
  .note-card { background:rgba(15,23,42,0.85); border:1px solid rgba(255,255,255,0.12); border-left:4px solid #ec4899; border-radius:12px; padding:14px 16px; }
  .note-kind { font-size:10px; font-weight:800; text-transform:uppercase; color:#94a3b8; margin-bottom:6px; }
  .swatches { display:flex; gap:8px; margin-top:8px; flex-wrap:wrap; }
  .swatch { display:inline-flex; align-items:center; gap:5px; font-size:11px; background:rgba(255,255,255,0.06); padding:3px 8px; border-radius:999px; }
  .dot { width:12px; height:12px; border-radius:50%; border:1px solid rgba(255,255,255,0.4); }
  .grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(220px,1fr)); gap:16px; }
  .card { background:rgba(15,23,42,0.9); border:1px solid rgba(255,255,255,0.1); border-radius:14px; overflow:hidden; page-break-inside:avoid; }
  .card img { width:100%; aspect-ratio:9/14; object-fit:cover; display:block; background:#000; }
  .card-body { padding:12px; }
  .card-user { font-weight:800; color:#fff; font-size:13px; }
  .card-cap { font-size:11.5px; color:#94a3b8; margin-top:5px; line-height:1.45; }
  @media print { body { background:#0b0f1c; -webkit-print-color-adjust:exact; print-color-adjust:exact; } }
</style>
</head>
<body>
  <div class="head">
    <div>
      <div class="brand">${escHtml(brandName)} · Creative Moodboard Deck</div>
      <h1>${escHtml(board.title || 'Creative Moodboard')}</h1>
    </div>
    <div class="meta">${reelNodes.length} Visual References · ${noteNodes.length} Direction Notes · Updated ${new Date(board.updatedAt || Date.now()).toLocaleDateString()}</div>
  </div>
  ${noteNodes.length ? `
    <div class="section-title">Creative Direction, Hooks &amp; Color Palettes</div>
    <div class="notes-grid">
      ${noteNodes.map(n => `
        <div class="note-card" style="border-left-color:${escHtml(n.color || '#ec4899')};">
          <div class="note-kind">${escHtml(n.kind)}</div>
          <div style="font-size:13.5px;line-height:1.5;color:#f8fafc;white-space:pre-wrap;">${escHtml(n.text || '')}</div>
          ${n.hexList?.length ? `<div class="swatches">${n.hexList.map(hx => `<span class="swatch"><span class="dot" style="background:${escHtml(hx)};"></span>${escHtml(hx)}</span>`).join('')}</div>` : ''}
        </div>
      `).join('')}
    </div>
  ` : ''}
  <div class="section-title">Visual Reference Shotboard (${reelNodes.length})</div>
  <div class="grid">
    ${reelNodes.map(n => `
      <div class="card">
        <img src="${escHtml(n.thumbnailUrl || `/api/thumbnails/${n.itemId}`)}" alt="@${escHtml(n.username)}">
        <div class="card-body">
          <div class="card-user">@${escHtml(n.username || 'creator')} ${n.views ? `· ${Number(n.views).toLocaleString()} views` : ''}</div>
          <div class="card-cap">${escHtml(n.text || '')}</div>
        </div>
      </div>
    `).join('')}
  </div>
</body>
</html>`;

    const dir = toolsHub.STUDIO_OUTPUT_DIR;
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const filename = `moodboard_${slugify(board.title)}_${Date.now()}.html`;
    const filePath = path.join(dir, filename);

    if (opts.persist !== false) {
        fs.writeFileSync(filePath, html, 'utf8');
        toolsHub.recordStudioOutputMeta(filename, {
            section: 'moodboard',
            formatId: 'moodboard_html',
            formatName: 'Moodboard Deck HTML',
            title: board.title || 'Creative Moodboard'
        });
    }

    const enc = encodeURIComponent(filename);
    return {
        filename,
        filePath,
        fileUrl: `/api/tools/studio-file/${enc}`,
        downloadUrl: `/api/tools/studio-file/${enc}?download=1`,
        html
    };
}

// ----------------------------------------------------------------------------
// 2. Content Production Pipeline & Calendar + .ICS Export
// ----------------------------------------------------------------------------
function listPipelineCards() {
    const list = readJsonArray(PIPELINE_FILE);
    return list.sort((a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0));
}

function upsertPipelineCard(card = {}) {
    const list = listPipelineCards();
    const id = String(card.id || '').trim() || `pipe_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const idx = list.findIndex(c => String(c.id) === id);
    const prev = idx >= 0 ? list[idx] : {};

    const stage = PIPELINE_STAGES.includes(String(card.stage || prev.stage || 'idea'))
        ? String(card.stage || prev.stage || 'idea')
        : 'idea';

    const scheduledDateRaw = card.scheduledDate !== undefined ? String(card.scheduledDate || '').trim() : String(prev.scheduledDate || '');
    const scheduledDate = /^\d{4}-\d{2}-\d{2}$/.test(scheduledDateRaw) ? scheduledDateRaw : '';

    const prevMetrics = prev.trialMetrics || {};
    const nextMetrics = card.trialMetrics && typeof card.trialMetrics === 'object' ? card.trialMetrics : prevMetrics;

    const record = {
        id,
        createdAt: prev.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        title: String(card.title || prev.title || 'Untitled Reel Concept').trim().slice(0, 140),
        stage,
        scheduledDate,
        macroNiche: String(card.macroNiche ?? prev.macroNiche ?? '').slice(0, 100),
        microNiche: String(card.microNiche ?? prev.microNiche ?? '').slice(0, 120),
        hookA: String(card.hookA ?? prev.hookA ?? '').slice(0, 300),
        hookB: String(card.hookB ?? prev.hookB ?? '').slice(0, 300),
        script: String(card.script ?? prev.script ?? '').slice(0, 4000),
        caption: String(card.caption ?? prev.caption ?? '').slice(0, 2200),
        sourceType: String(card.sourceType ?? prev.sourceType ?? 'manual').slice(0, 40),
        sourceId: String(card.sourceId ?? prev.sourceId ?? '').slice(0, 80),
        thumbnailUrl: String(card.thumbnailUrl ?? prev.thumbnailUrl ?? '').slice(0, 260),
        notes: String(card.notes ?? prev.notes ?? '').slice(0, 1500),
        trialMetrics: {
            hold3sPct: Number(nextMetrics.hold3sPct || 0),
            completionPct: Number(nextMetrics.completionPct || 0),
            dmSendsPerReach: Number(nextMetrics.dmSendsPerReach || 0),
            winnerVariant: String(nextMetrics.winnerVariant || '').slice(0, 16),
            views: Number(nextMetrics.views || 0)
        }
    };

    if (idx >= 0) list[idx] = record;
    else list.unshift(record);

    writeJsonAtomic(PIPELINE_FILE, list.slice(0, 300));
    return record;
}

function deletePipelineCard(id) {
    const clean = String(id || '').trim();
    const list = listPipelineCards();
    const next = list.filter(c => String(c.id) !== clean);
    if (next.length !== list.length) {
        writeJsonAtomic(PIPELINE_FILE, next);
    }
    return { deleted: next.length !== list.length, count: next.length };
}

function escapeIcsText(s) {
    return String(s || '')
        .replace(/\\/g, '\\\\')
        .replace(/;/g, '\\;')
        .replace(/,/g, '\\,')
        .replace(/\r?\n/g, '\\n');
}

function exportPipelineIcs(cards = null) {
    const list = Array.isArray(cards) ? cards : listPipelineCards();
    const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Unlockt Creator OS//Content Calendar v8//EN',
        'CALSCALE:GREGORIAN'
    ];
    for (const c of list) {
        if (!c.scheduledDate || !/^\d{4}-\d{2}-\d{2}$/.test(c.scheduledDate)) continue;
        const dtStart = c.scheduledDate.replace(/-/g, '');
        const desc = [
            `Stage: ${c.stage}`,
            c.microNiche ? `Niche: ${c.microNiche}` : '',
            c.hookA ? `Hook A: ${c.hookA}` : '',
            c.hookB ? `Hook B: ${c.hookB}` : '',
            c.notes ? `Notes: ${c.notes}` : ''
        ].filter(Boolean).join('\n');

        lines.push(
            'BEGIN:VEVENT',
            `UID:${String(c.id).replace(/[^a-zA-Z0-9_-]/g, '')}@unlockt.local`,
            `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')}`,
            `DTSTART;VALUE=DATE:${dtStart}`,
            `SUMMARY:${escapeIcsText(`[${String(c.stage || 'idea').toUpperCase()}] ${c.title || 'Reel'}`)}`,
            `DESCRIPTION:${escapeIcsText(desc)}`,
            'END:VEVENT'
        );
    }
    lines.push('END:VCALENDAR');
    return lines.join('\r\n');
}

// ----------------------------------------------------------------------------
// 3. 2D CLIP Taste Galaxy (Power-Iteration PCA over 15.7K Int8 CLIP Vectors)
// ----------------------------------------------------------------------------
function computePca2DCoordsOnVectors(ids, scales, vectors, dim, sampleLimit = 3500) {
    const n = ids.length;
    if (n === 0 || dim === 0 || vectors.length < n * dim) return new Map();

    const step = Math.max(1, Math.floor(n / Math.min(n, sampleLimit)));
    const sampleIndices = [];
    for (let i = 0; i < n; i += step) {
        if ((scales[i] || 0) > 0) sampleIndices.push(i);
    }
    if (sampleIndices.length === 0) return new Map();

    // Compute mean over sample
    const mean = new Float32Array(dim);
    for (const idx of sampleIndices) {
        const sc = scales[idx];
        const off = idx * dim;
        for (let j = 0; j < dim; j++) {
            mean[j] += vectors[off + j] * sc;
        }
    }
    for (let j = 0; j < dim; j++) mean[j] /= sampleIndices.length;

    const powerIter = (ortho = null, seedOffset = 1) => {
        const v = new Float32Array(dim);
        for (let j = 0; j < dim; j++) {
            v[j] = Math.sin((j + 1) * (0.37 * seedOffset)) + 0.25;
        }
        const normVec = (arr) => {
            if (ortho) {
                let d = 0;
                for (let j = 0; j < dim; j++) d += arr[j] * ortho[j];
                for (let j = 0; j < dim; j++) arr[j] -= d * ortho[j];
            }
            let len = 0;
            for (let j = 0; j < dim; j++) len += arr[j] * arr[j];
            len = Math.sqrt(len) || 1;
            for (let j = 0; j < dim; j++) arr[j] /= len;
        };
        normVec(v);

        const next = new Float32Array(dim);
        for (let iter = 0; iter < 10; iter++) {
            next.fill(0);
            for (const idx of sampleIndices) {
                const sc = scales[idx];
                const off = idx * dim;
                let dot = 0;
                for (let j = 0; j < dim; j++) {
                    dot += ((vectors[off + j] * sc) - mean[j]) * v[j];
                }
                for (let j = 0; j < dim; j++) {
                    next[j] += dot * ((vectors[off + j] * sc) - mean[j]);
                }
            }
            normVec(next);
            v.set(next);
        }
        return v;
    };

    const pc1 = powerIter(null, 1);
    const pc2 = powerIter(pc1, 2);

    const rawX = new Float32Array(n);
    const rawY = new Float32Array(n);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const dim4 = dim - (dim % 4);

    for (let i = 0; i < n; i++) {
        const sc = scales[i] || 0;
        const off = i * dim;
        let xDot = 0, yDot = 0;
        let m1 = 0, m2 = 0;
        // Centering term: dot(mean, pc) is constant across i, compute directly with xDot
        let j = 0;
        for (; j < dim4; j += 4) {
            const v0 = vectors[off + j] * sc - mean[j];
            const v1 = vectors[off + j + 1] * sc - mean[j + 1];
            const v2 = vectors[off + j + 2] * sc - mean[j + 2];
            const v3 = vectors[off + j + 3] * sc - mean[j + 3];
            xDot += v0 * pc1[j] + v1 * pc1[j + 1] + v2 * pc1[j + 2] + v3 * pc1[j + 3];
            yDot += v0 * pc2[j] + v1 * pc2[j + 1] + v2 * pc2[j + 2] + v3 * pc2[j + 3];
        }
        for (; j < dim; j++) {
            const val = vectors[off + j] * sc - mean[j];
            xDot += val * pc1[j];
            yDot += val * pc2[j];
        }
        rawX[i] = xDot + m1;
        rawY[i] = yDot + m2;
        if (xDot < minX) minX = xDot;
        if (xDot > maxX) maxX = xDot;
        if (yDot < minY) minY = yDot;
        if (yDot > maxY) maxY = yDot;
    }

    const spanX = Math.max(1e-5, maxX - minX);
    const spanY = Math.max(1e-5, maxY - minY);
    const coords = new Map();
    for (let i = 0; i < n; i++) {
        const nx = Number((((rawX[i] - minX) / spanX) * 2 - 1).toFixed(4));
        const ny = Number((((rawY[i] - minY) / spanY) * 2 - 1).toFixed(4));
        coords.set(String(ids[i]), [nx, ny]);
    }
    return coords;
}

const MACRO_COLOR_MAP = {
    fashion_modeling: '#ec4899',
    visual_production: '#38bdf8',
    ai_tech_prompts: '#a855f7',
    marketing_business: '#10b981',
    ecommerce_products: '#f59e0b',
    automotive_luxury: '#fb7185',
    humor_viral_culture: '#fbbf24',
    landscape_sensory: '#06b6d4',
    fitness_sport: '#22c55e',
    visual_lifestyle_misc: '#818cf8'
};

function buildClipGalaxy2D(items = [], analysesMap = {}, opts = {}) {
    const t0 = Date.now();
    const limit = Math.min(16000, Math.max(50, Number(opts.limit || 2500)));
    const colId = String(opts.collectionId || 'all').trim();
    const neural = opts.neuralEngine || localNeuralSearch;

    if (!neural || !neural.ids || neural.ids.length === 0) {
        return { points: [], islands: [], totalIndexed: 0, elapsedMs: 0 };
    }

    let coordMap = null;
    if (!opts.neuralEngine && fs.existsSync(GALAXY_CACHE_FILE)) {
        try {
            const cached = JSON.parse(fs.readFileSync(GALAXY_CACHE_FILE, 'utf8'));
            if (cached && cached.count === neural.ids.length && cached.modelProfile === neural.modelProfile && cached.coords) {
                coordMap = new Map(Object.entries(cached.coords));
            }
        } catch (_) {}
    }

    if (!coordMap) {
        coordMap = computePca2DCoordsOnVectors(neural.ids, neural.scales, neural.vectors, neural.dim);
        if (!opts.neuralEngine && coordMap.size > 0) {
            try {
                writeJsonAtomic(GALAXY_CACHE_FILE, {
                    modelProfile: neural.modelProfile,
                    dim: neural.dim,
                    count: neural.ids.length,
                    updatedAt: new Date().toISOString(),
                    coords: Object.fromEntries(coordMap)
                });
            } catch (_) {}
        }
    }

    let scoped = Array.isArray(items) ? items : [];
    if (colId && colId !== 'all') {
        scoped = scoped.filter(it => (it.collectionIds || []).map(String).includes(colId));
    }

    const points = [];
    const gridCells = new Map(); // 5x5 coarse cluster bins over [-1, 1] -> island detection

    for (let i = 0; i < scoped.length && points.length < limit; i++) {
        const it = scoped[i];
        if (!it || !it.id) continue;
        const sid = String(it.id);
        const xy = coordMap.get(sid) || coordMap.get(sid.split('_')[0]);
        if (!xy) continue;

        const prof = aiSearchEngine.getItemSearchProfile(it, analysesMap, embeddingEngine);
        const colorRec = localVisualColorEngine.getColorRecord(sid);
        const np = viralIntelligenceEngine._inferNichePathForItem(it, prof, colorRec);
        const colorHex = MACRO_COLOR_MAP[np.macroId] || '#94a3b8';

        const pt = {
            id: sid,
            x: xy[0],
            y: xy[1],
            username: it.username || 'creator',
            views: Number(it.views || 0),
            likes: Number(it.likes || 0),
            type: it.type || 'reel',
            caption: String(it.caption || '').slice(0, 90),
            macroId: np.macroId,
            macroName: np.macro,
            nicheName: np.niche,
            mood: np.visualMood,
            colorHex,
            thumbnailUrl: `/api/thumbnails/${sid}`
        };
        points.push(pt);

        const gx = Math.max(0, Math.min(4, Math.floor(((pt.x + 1) / 2) * 4.99)));
        const gy = Math.max(0, Math.min(4, Math.floor(((pt.y + 1) / 2) * 4.99)));
        const cellKey = `${gx}_${gy}`;
        let cell = gridCells.get(cellKey);
        if (!cell) {
            cell = { sumX: 0, sumY: 0, count: 0, macroCounts: new Map() };
            gridCells.set(cellKey, cell);
        }
        cell.sumX += pt.x;
        cell.sumY += pt.y;
        cell.count++;
        cell.macroCounts.set(pt.macroName, (cell.macroCounts.get(pt.macroName) || 0) + 1);
    }

    const islands = [...gridCells.values()]
        .filter(c => c.count >= Math.max(4, Math.floor(points.length * 0.015)))
        .map(c => {
            const topMacro = [...c.macroCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || 'Visual Cluster';
            return {
                label: topMacro.split('&')[0].split(',')[0].trim(),
                cx: Number((c.sumX / c.count).toFixed(4)),
                cy: Number((c.sumY / c.count).toFixed(4)),
                count: c.count
            };
        })
        .sort((a, b) => b.count - a.count)
        .slice(0, 8);

    return {
        points,
        islands,
        totalIndexed: neural.ids.length,
        elapsedMs: Date.now() - t0
    };
}

// ----------------------------------------------------------------------------
// 4. 12-Bit Deterministic SimHash CLIP Visual Duplicate Cleaner
// ----------------------------------------------------------------------------
function hashBitWeight(plane, dimIdx) {
    const x = Math.sin((plane + 1) * 12.9898 + (dimIdx + 1) * 78.233) * 43758.5453;
    return (x - Math.floor(x)) >= 0.5 ? 1 : -1;
}

function findVisualDuplicates(items = [], opts = {}) {
    const t0 = Date.now();
    const threshold = Math.max(0.85, Math.min(0.995, Number(opts.threshold || 0.955)));
    const maxGroups = Math.max(1, Math.min(150, Number(opts.maxGroups || 60)));
    const colId = String(opts.collectionId || 'all').trim();
    const neural = opts.neuralEngine || localNeuralSearch;

    if (!neural || !neural.ids || neural.ids.length < 2) {
        return { groups: [], totalDuplicates: 0, threshold, scannedCount: 0, elapsedMs: 0 };
    }

    const byId = new Map();
    const allowedSlots = new Set();
    for (const it of (items || [])) {
        if (!it || !it.id) continue;
        const sid = String(it.id);
        byId.set(sid, it);
        if (colId === 'all' || (it.collectionIds || []).map(String).includes(colId)) {
            const slot = neural.idToSlot?.get(sid) ?? neural.idToSlot?.get(sid.split('_')[0]);
            if (slot !== undefined) allowedSlots.add(slot);
        }
    }

    const slots = colId === 'all' ? neural.ids.map((_, i) => i) : [...allowedSlots];
    const dim = neural.dim;
    const dim4 = dim - (dim % 4);
    const vecs = neural.vectors;
    const scales = neural.scales;

    // Precompute 12 hyperplane signs
    const planes = [];
    for (let k = 0; k < 12; k++) {
        const w = new Int8Array(dim);
        for (let j = 0; j < dim; j++) w[j] = hashBitWeight(k, j);
        planes.push(w);
    }

    const buckets = new Map();
    for (const idx of slots) {
        if ((scales[idx] || 0) <= 0) continue;
        const off = idx * dim;
        let hash = 0;
        for (let k = 0; k < 12; k++) {
            const w = planes[k];
            let s = 0;
            for (let j = 0; j < dim4; j += 4) {
                s += vecs[off + j] * w[j]
                    + vecs[off + j + 1] * w[j + 1]
                    + vecs[off + j + 2] * w[j + 2]
                    + vecs[off + j + 3] * w[j + 3];
            }
            for (let j = dim4; j < dim; j++) s += vecs[off + j] * w[j];
            if (s >= 0) hash |= (1 << k);
        }
        let arr = buckets.get(hash);
        if (!arr) {
            arr = [];
            buckets.set(hash, arr);
        }
        arr.push(idx);
    }

    // Union-find among close matches inside each SimHash bucket
    const parent = new Map();
    const find = (x) => {
        if (!parent.has(x)) parent.set(x, x);
        let p = parent.get(x);
        while (p !== parent.get(p)) p = parent.get(p);
        parent.set(x, p);
        return p;
    };
    const union = (a, b) => {
        const ra = find(a);
        const rb = find(b);
        if (ra !== rb) parent.set(rb, ra);
    };

    const maxSimPerPair = new Map();

    for (const bucket of buckets.values()) {
        if (bucket.length < 2) continue;
        const cap = Math.min(bucket.length, 160);
        for (let a = 0; a < cap; a++) {
            const i = bucket[a];
            const sA = scales[i];
            const offA = i * dim;
            for (let b = a + 1; b < cap; b++) {
                const k = bucket[b];
                const sB = scales[k];
                const offB = k * dim;
                let dot = 0;
                let j = 0;
                for (; j < dim4; j += 4) {
                    dot += vecs[offA + j] * vecs[offB + j]
                        + vecs[offA + j + 1] * vecs[offB + j + 1]
                        + vecs[offA + j + 2] * vecs[offB + j + 2]
                        + vecs[offA + j + 3] * vecs[offB + j + 3];
                }
                for (; j < dim; j++) dot += vecs[offA + j] * vecs[offB + j];
                const cos = dot * sA * sB;
                if (cos >= threshold) {
                    union(i, k);
                    const pk = i < k ? `${i}_${k}` : `${k}_${i}`;
                    maxSimPerPair.set(pk, cos);
                }
            }
        }
    }

    const clusters = new Map();
    for (const slotIdx of parent.keys()) {
        const root = find(slotIdx);
        let arr = clusters.get(root);
        if (!arr) {
            arr = [];
            clusters.set(root, arr);
        }
        arr.push(slotIdx);
    }

    const groups = [];
    for (const memberSlots of clusters.values()) {
        if (memberSlots.length < 2) continue;
        let peakCos = threshold;
        for (let a = 0; a < memberSlots.length; a++) {
            for (let b = a + 1; b < memberSlots.length; b++) {
                const pk = memberSlots[a] < memberSlots[b] ? `${memberSlots[a]}_${memberSlots[b]}` : `${memberSlots[b]}_${memberSlots[a]}`;
                const c = maxSimPerPair.get(pk);
                if (c && c > peakCos) peakCos = c;
            }
        }
        const hydrated = memberSlots
            .map(sl => {
                const sid = String(neural.ids[sl]);
                const it = byId.get(sid);
                return {
                    id: sid,
                    username: it?.username || 'creator',
                    views: Number(it?.views || 0),
                    likes: Number(it?.likes || 0),
                    type: it?.type || 'reel',
                    caption: String(it?.caption || '').slice(0, 110),
                    collectionNames: it?.collectionNames || [],
                    thumbnailUrl: `/api/thumbnails/${sid}`
                };
            })
            .sort((a, b) => (b.views - a.views) || (b.likes - a.likes));

        groups.push({
            groupId: `dup_${hydrated[0].id}`,
            similarityPct: Math.min(100, Math.round(peakCos * 1000) / 10),
            primaryItem: hydrated[0],
            duplicates: hydrated.slice(1)
        });
    }

    groups.sort((a, b) => (b.similarityPct - a.similarityPct) || (b.duplicates.length - a.duplicates.length));
    const sliced = groups.slice(0, maxGroups);
    const totalDuplicates = sliced.reduce((sum, g) => sum + g.duplicates.length, 0);

    return {
        groups: sliced,
        totalDuplicates,
        threshold,
        scannedCount: slots.length,
        elapsedMs: Date.now() - t0
    };
}

// ----------------------------------------------------------------------------
// 5. Creator Intelligence Spy Leaderboard
// ----------------------------------------------------------------------------
let _creatorSpyCache = { key: '', at: 0, list: [] };

function buildCreatorSpyLeaderboard(items = [], analysesMap = {}, opts = {}) {
    const list = Array.isArray(items) ? items : [];
    const search = String(opts.search || '').trim().toLowerCase();
    const sortBy = String(opts.sortBy || 'saves').trim().toLowerCase();
    const limit = Math.max(5, Math.min(200, Number(opts.limit || 60)));

    const key = `${list.length}|${Object.keys(analysesMap || {}).length}`;
    let aggregated;
    if (_creatorSpyCache.key === key && (Date.now() - _creatorSpyCache.at) < 45000 && _creatorSpyCache.list.length) {
        aggregated = _creatorSpyCache.list;
    } else {
        const byUser = new Map();
        for (let i = 0; i < list.length; i++) {
            const it = list[i];
            if (!it || !it.id) continue;
            const uname = String(it.username || '').trim().replace(/^@/, '');
            if (!uname) continue;
            const uKey = uname.toLowerCase();
            let rec = byUser.get(uKey);
            if (!rec) {
                rec = {
                    username: uname,
                    saveCount: 0,
                    totalViews: 0,
                    viewsArr: [],
                    maxViews: 0,
                    erSum: 0,
                    erCount: 0,
                    nicheCounts: new Map(),
                    moodCounts: new Map(),
                    hooks: [],
                    items: []
                };
                byUser.set(uKey, rec);
            }
            const views = Number(it.views || 0);
            const likes = Number(it.likes || it.likeCount || 0);
            const comments = Number(it.comments || it.commentCount || 0);
            const er = views > 0 ? ((likes + comments) / views) * 100 : 0;

            rec.saveCount++;
            rec.totalViews += views;
            if (views > 0) rec.viewsArr.push(views);
            if (views > rec.maxViews) rec.maxViews = views;
            if (er > 0 && er < 80) { rec.erSum += er; rec.erCount++; }

            const sid = String(it.id);
            const prof = aiSearchEngine.getItemSearchProfile(it, analysesMap, embeddingEngine);
            const colorRec = localVisualColorEngine.getColorRecord(sid);
            const np = viralIntelligenceEngine._inferNichePathForItem(it, prof, colorRec);
            rec.nicheCounts.set(np.niche, (rec.nicheCounts.get(np.niche) || 0) + 1);
            if (np.visualMood && np.visualMood !== 'Unprofiled') {
                rec.moodCounts.set(np.visualMood, (rec.moodCounts.get(np.visualMood) || 0) + 1);
            }

            const an = analysesMap[sid] || analysesMap[sid.split('_')[0]];
            if (an?.verbal_or_text_hook && rec.hooks.length < 3) {
                rec.hooks.push(String(an.verbal_or_text_hook).slice(0, 120));
            }
            if (rec.items.length < 6) {
                rec.items.push({
                    id: sid,
                    views,
                    likes,
                    type: it.type || 'reel',
                    caption: String(it.caption || '').slice(0, 90),
                    thumbnailUrl: `/api/thumbnails/${sid}`
                });
            }
        }

        const topMapKey = (m) => [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
        aggregated = [...byUser.values()].map(r => {
            const sortedV = [...r.viewsArr].sort((a, b) => a - b);
            const med = sortedV.length ? sortedV[Math.floor(sortedV.length / 2)] : 0;
            const viewsKnownCount = sortedV.length;
            const outlierMult = (viewsKnownCount >= 2 && med > 0) ? Number((r.maxViews / med).toFixed(1)) : 0;
            const avgEr = r.erCount > 0 ? Number((r.erSum / r.erCount).toFixed(2)) : 0;
            r.items.sort((a, b) => b.views - a.views);
            return {
                username: r.username,
                saveCount: r.saveCount,
                totalViews: r.totalViews,
                viewsKnownCount,
                medianViews: med,
                maxViews: r.maxViews,
                outlierMultiplier: outlierMult,
                avgEngagementPct: avgEr,
                dominantNiche: topMapKey(r.nicheCounts) || 'Visual Aesthetics',
                dominantMood: topMapKey(r.moodCounts) || 'Balanced Studio',
                topHooks: r.hooks,
                sampleItems: r.items.slice(0, 4)
            };
        });
        _creatorSpyCache = { key, at: Date.now(), list: aggregated };
    }

    let out = aggregated;
    if (search) {
        out = out.filter(c =>
            c.username.toLowerCase().includes(search) ||
            c.dominantNiche.toLowerCase().includes(search) ||
            c.dominantMood.toLowerCase().includes(search)
        );
    }

    out = [...out].sort((a, b) => {
        if (sortBy === 'views') return b.totalViews - a.totalViews;
        if (sortBy === 'outlier') return (b.outlierMultiplier - a.outlierMultiplier) || (b.maxViews - a.maxViews);
        if (sortBy === 'er') return (b.avgEngagementPct - a.avgEngagementPct) || (b.saveCount - a.saveCount);
        return (b.saveCount - a.saveCount) || (b.totalViews - a.totalViews);
    });

    return { creators: out.slice(0, limit), totalCreators: aggregated.length };
}

// ----------------------------------------------------------------------------
// 6. VOXO 1-Click Client Pitch Studio
// ----------------------------------------------------------------------------
async function generateVoxoClientPitch(params = {}, items = [], analysesMap = {}, opts = {}) {
    const brandName = String(params.brandName || params.fullName || 'Your Brand').trim();
    const brandHandle = String(params.brandHandle || params.username || '').trim().replace(/^@/, '');
    const niche = String(params.niche || 'Fashion & Lifestyle').trim();
    const whatsapp = String(params.whatsapp || '').trim();
    const customAngle = String(params.customAngle || '').trim();
    const queryStr = [niche, customAngle, brandName].filter(Boolean).join(' ');

    const [sOut, routing] = await Promise.all([
        aiSearchEngine.executeSuperSearch({
            query: queryStr,
            searchType: 'semantic',
            limit: 12,
            items,
            analysesMap,
            embeddingEngine,
            thumbDir: path.join(__dirname, 'thumbnails')
        }),
        viralIntelligenceEngine.predictAlgorithmRouting({
            ideaText: `AI modeling studio photoshoot campaign and UGC shoot for ${niche} brand ${brandName}`,
            niche,
            durationSec: 16
        }, items, analysesMap)
    ]);

    let refs = (sOut.results || []).slice(0, 6);
    if (refs.length < 3) {
        refs = [...refs, ...vaultPro.computeViralOutliers(items, { limit: 6 })].slice(0, 6);
    }

    const paletteHex = [];
    const addHex = (hx) => { if (hx && !paletteHex.includes(hx) && paletteHex.length < 4) paletteHex.push(hx); };
    for (const r of refs) {
        const cr = localVisualColorEngine.getColorRecord(String(r.id));
        if (cr?.dark >= 45) addHex('#0f172a');
        if (cr?.fg?.red >= 12) addHex('#ef4444');
        if (cr?.fg?.pink >= 12) addHex('#ec4899');
        if (cr?.fg?.gold >= 12 || cr?.fg?.orange >= 12) addHex('#f59e0b');
        if (cr?.fg?.blue >= 12 || cr?.fg?.cyan >= 12) addHex('#38bdf8');
    }
    ['#0f172a', '#ec4899', '#38bdf8'].forEach(addHex);

    const shortBrand = brandName.split(' ')[0] || brandName;
    const whatsappMessage = `Hey ${shortBrand} team! Checked out your ${niche} aesthetic — we help brands produce studio-level AI modeling photoshoots & UGC campaign shoots using custom AI models (90% realistic look with 80–90% accuracy), saving full physical studio costs. Put together a quick visual moodboard & sample direction for ${brandHandle ? '@' + brandHandle : brandName} — want me to send it over?`;
    const dmMessage = `Hey ${brandHandle ? '@' + brandHandle : shortBrand}! Love your ${niche} pieces. We run VOXO AI and create studio-level AI modeling photoshoots & UGC campaigns at 90% realism (80–90% product accuracy) without booking studios or models. Can I send a quick concept board we built for your next drop?`;

    const refSummaries = refs.map(r => ({
        id: r.id,
        username: r.username || 'creator',
        views: Number(r.views || 0),
        caption: String(r.caption || '').slice(0, 140),
        thumbnailUrl: `/api/thumbnails/${r.id}`
    }));

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>VOXO AI Pitch — ${escHtml(brandName)}</title>
<style>
  body { margin:0; padding:36px; background:#090d16; color:#f8fafc; font-family:Inter,system-ui,sans-serif; }
  .hero { background:linear-gradient(135deg,rgba(236,72,153,0.16),rgba(139,92,246,0.16)); border:1px solid rgba(236,72,153,0.35); border-radius:18px; padding:26px; margin-bottom:24px; }
  .badge { font-size:11px; font-weight:800; color:#f472b6; letter-spacing:0.08em; text-transform:uppercase; }
  h1 { margin:6px 0 8px; font-size:30px; }
  .sub { color:#cbd5e1; font-size:14px; line-height:1.6; max-width:760px; }
  .box { background:rgba(15,23,42,0.85); border:1px solid rgba(255,255,255,0.1); border-radius:14px; padding:18px; margin-bottom:18px; }
  .grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(200px,1fr)); gap:14px; }
  .card { background:rgba(15,23,42,0.95); border:1px solid rgba(255,255,255,0.1); border-radius:12px; overflow:hidden; }
  .card img { width:100%; aspect-ratio:9/14; object-fit:cover; display:block; }
  .card div { padding:10px; font-size:12px; color:#cbd5e1; }
  .swatches { display:flex; gap:8px; margin-top:10px; }
  .sw { width:26px; height:26px; border-radius:50%; border:2px solid rgba(255,255,255,0.45); }
</style>
</head>
<body>
  <div class="hero">
    <div class="badge">VOXO Labs · @voxolabs.ai · Custom Campaign Proposal</div>
    <h1>AI Studio Modeling &amp; UGC Shoot Pitch for ${escHtml(brandName)}</h1>
    <div class="sub">Prepared specifically for <b>${escHtml(brandHandle ? '@' + brandHandle : brandName)}</b> (${escHtml(niche)}): studio-grade AI modeling photoshoots &amp; UGC campaign Reels delivering ~90% photorealism and 80–90% garment/product fidelity without physical studio logistics.</div>
    <div class="swatches">${paletteHex.map(hx => `<span class="sw" style="background:${escHtml(hx)};" title="${escHtml(hx)}"></span>`).join('')}</div>
  </div>
  <div class="box">
    <b>🎯 Instagram 2026 Algorithm &amp; Audience Opportunity</b>
    <p style="color:#cbd5e1;font-size:13.5px;line-height:1.55;">
      <b>Primary Seed Cohort:</b> ${escHtml(routing.primaryArchetype.name)} (${routing.algorithmScore}/100 predicted fit)<br>
      <b>Paradox Reach Bridge:</b> ${escHtml(routing.paradoxAudience.cohortName)} — ${escHtml(routing.paradoxAudience.whyParadoxWorks)}
    </p>
  </div>
  <h3 style="color:#c4b5fd;">Curated Visual References (${refSummaries.length})</h3>
  <div class="grid">
    ${refSummaries.map(r => `
      <div class="card">
        <img src="${escHtml(r.thumbnailUrl)}" alt="@${escHtml(r.username)}">
        <div><b>@${escHtml(r.username)}</b> · ${r.views.toLocaleString()} views<br><small style="color:#94a3b8;">${escHtml(r.caption)}</small></div>
      </div>
    `).join('')}
  </div>
</body>
</html>`;

    const dir = toolsHub.STUDIO_OUTPUT_DIR;
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const filename = `voxo_pitch_${slugify(brandName)}_${Date.now()}.html`;
    const filePath = path.join(dir, filename);

    if (opts.persist !== false) {
        fs.writeFileSync(filePath, html, 'utf8');
        toolsHub.recordStudioOutputMeta(filename, {
            section: 'voxo_pitch',
            formatId: 'voxo_pitch_html',
            formatName: 'VOXO Pitch Deck',
            title: `${brandName} Pitch`
        });
    }

    const enc = encodeURIComponent(filename);
    return {
        success: true,
        pitch: {
            brandName,
            brandHandle,
            niche,
            whatsapp,
            paletteHex,
            routing,
            references: refSummaries,
            whatsappMessage,
            dmMessage,
            filename,
            filePath,
            fileUrl: `/api/tools/studio-file/${enc}`,
            downloadUrl: `/api/tools/studio-file/${enc}?download=1`,
            html
        }
    };
}

module.exports = {
    PIPELINE_STAGES,
    listMoodboards,
    getMoodboard,
    saveMoodboard,
    deleteMoodboard,
    addItemsToMoodboard,
    exportMoodboardHtml,
    listPipelineCards,
    upsertPipelineCard,
    deletePipelineCard,
    exportPipelineIcs,
    computePca2DCoordsOnVectors,
    buildClipGalaxy2D,
    findVisualDuplicates,
    buildCreatorSpyLeaderboard,
    generateVoxoClientPitch
};
