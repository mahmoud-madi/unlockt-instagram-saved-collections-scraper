/**
 * Local Visual Color Grounding Engine (100% Offline, Zero API Cost)
 *
 * Uses local Sharp pixel analysis across 48x48 grids and center-foreground crops
 * with YCbCr + HSV skin-tone exclusion so human skin never triggers red/orange/pink.
 */

const fs = require('fs');
const path = require('path');

let sharpLib = null;
try { sharpLib = require('sharp'); } catch (_) {}

const COLOR_INDEX_FILE = path.join(__dirname, 'data', 'color_index.json');

const COLOR_DEFINITIONS = [
    { id: 'red', name: 'Red', hex: '#ef4444', neutral: false, aliases: ['red', 'crimson', 'scarlet', 'burgundy', 'maroon', 'ruby', 'أحمر', 'احمر', 'حمراء', 'قرمزي'] },
    { id: 'pink', name: 'Pink', hex: '#ec4899', neutral: false, aliases: ['pink', 'rose', 'magenta', 'fuchsia', 'blush', 'وردي', 'بينك', 'زهري'] },
    { id: 'orange', name: 'Orange', hex: '#f97316', neutral: false, aliases: ['orange', 'coral', 'peach', 'amber', 'برتقالي', 'اورنج'] },
    { id: 'yellow', name: 'Yellow', hex: '#eab308', neutral: false, aliases: ['yellow', 'lemon', 'mustard', 'أصفر', 'اصفر'] },
    { id: 'gold', name: 'Gold', hex: '#f59e0b', neutral: false, aliases: ['gold', 'golden', 'brass', 'ذهبي', 'دهبي'] },
    { id: 'green', name: 'Green', hex: '#22c55e', neutral: false, aliases: ['green', 'emerald', 'olive', 'lime', 'mint', 'sage', 'أخضر', 'اخضر', 'زيتي'] },
    { id: 'cyan', name: 'Cyan / Teal', hex: '#06b6d4', neutral: false, aliases: ['cyan', 'teal', 'turquoise', 'aqua', 'سماوي', 'تركواز'] },
    { id: 'blue', name: 'Blue', hex: '#3b82f6', neutral: false, aliases: ['blue', 'navy', 'cobalt', 'indigo', 'denim', 'royal', 'أزرق', 'ازرق', 'كحلي'] },
    { id: 'purple', name: 'Purple', hex: '#a855f7', neutral: false, aliases: ['purple', 'violet', 'lavender', 'lilac', 'plum', 'بنفسجي', 'موف'] },
    { id: 'brown', name: 'Brown / Beige', hex: '#a16207', neutral: false, aliases: ['brown', 'beige', 'tan', 'camel', 'chocolate', 'khaki', 'بني', 'بيج'] },
    { id: 'black', name: 'Black', hex: '#1e293b', neutral: true, aliases: ['black', 'noir', 'charcoal', 'ebony', 'jet', 'أسود', 'اسود', 'سوداء'] },
    { id: 'white', name: 'White', hex: '#f8fafc', neutral: true, aliases: ['white', 'ivory', 'cream', 'snow', 'أبيض', 'ابيض', 'بيضاء'] },
    { id: 'gray', name: 'Gray / Silver', hex: '#94a3b8', neutral: true, aliases: ['gray', 'grey', 'silver', 'slate', 'رصاصي', 'رمادي', 'فضي'] }
];

const NEUTRAL_COLOR_IDS = new Set(COLOR_DEFINITIONS.filter(c => c.neutral).map(c => c.id));
const ALL_COLOR_IDS = COLOR_DEFINITIONS.map(c => c.id);

function _normAlias(s) {
    return String(s || '')
        .toLowerCase()
        .replace(/[\u064B-\u065F\u0670]/g, '')
        .replace(/[أإآ]/g, 'ا')
        .replace(/ة/g, 'ه')
        .replace(/ى/g, 'ي')
        .trim();
}

const COLOR_ALIAS_MAP = new Map();
for (const def of COLOR_DEFINITIONS) {
    for (const a of def.aliases) {
        COLOR_ALIAS_MAP.set(a.toLowerCase(), def.id);
        COLOR_ALIAS_MAP.set(_normAlias(a), def.id);
    }
}

class LocalVisualColorEngine {
    constructor() {
        this.colorIndex = new Map();
        this._thumbMapCache = { dir: '', at: 0, map: new Map() };
        this._saveTimer = null;
        this.batchStatus = {
            isRunning: false,
            stopRequested: false,
            total: 0,
            processed: 0,
            failed: 0,
            startedAt: null,
            lastError: ''
        };
        this.loadColorIndex();
    }

    loadColorIndex() {
        try {
            if (fs.existsSync(COLOR_INDEX_FILE)) {
                const raw = JSON.parse(fs.readFileSync(COLOR_INDEX_FILE, 'utf8'));
                const entries = raw?.items && typeof raw.items === 'object' ? raw.items : raw;
                if (entries && typeof entries === 'object') {
                    for (const [id, rec] of Object.entries(entries)) {
                        if (rec && typeof rec === 'object' && rec.fg && rec.full) {
                            this.colorIndex.set(String(id), rec);
                        }
                    }
                }
            }
        } catch (e) {
            console.warn('⚠️ Could not load color_index.json:', e.message);
        }
    }

    saveColorIndex() {
        try {
            const dir = path.dirname(COLOR_INDEX_FILE);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            const items = {};
            for (const [id, rec] of this.colorIndex.entries()) items[id] = rec;
            fs.writeFileSync(COLOR_INDEX_FILE, JSON.stringify({ version: 1, items }), 'utf8');
        } catch (e) {
            console.error('❌ Failed saving color_index.json:', e.message);
        }
    }

    scheduleSave(delayMs = 1500) {
        if (this._saveTimer) return;
        this._saveTimer = setTimeout(() => {
            this._saveTimer = null;
            this.saveColorIndex();
        }, delayMs);
        if (this._saveTimer.unref) this._saveTimer.unref();
    }

    getThumbMap(thumbDir) {
        if (!thumbDir) return new Map();
        const now = Date.now();
        if (this._thumbMapCache.dir === thumbDir && (now - this._thumbMapCache.at) < 60000) {
            return this._thumbMapCache.map;
        }
        const map = new Map();
        try {
            if (fs.existsSync(thumbDir)) {
                const files = fs.readdirSync(thumbDir);
                for (let i = 0; i < files.length; i++) {
                    const f = files[i];
                    const m = /^(.+?)\.(jpg|jpeg|webp|png)$/i.exec(f);
                    if (!m) continue;
                    const base = m[1];
                    const ext = m[2].toLowerCase();
                    if (!map.has(base) || ext === 'jpg' || ext === 'jpeg') {
                        map.set(base, path.join(thumbDir, f));
                    }
                }
            }
        } catch (_) {}
        this._thumbMapCache = { dir: thumbDir, at: now, map };
        return map;
    }

    resolveThumbPath(item, thumbDir) {
        if (!item || !thumbDir) return '';
        const map = this.getThumbMap(thumbDir);
        const sid = String(item.id || '');
        const clean = sid.split('_')[0];
        return map.get(sid) || (clean ? map.get(clean) : '') || map.get(`${sid}_c0`) || (clean ? map.get(`${clean}_c0`) : '') || '';
    }

    _classifyPixel(R, G, B) {
        const r = R / 255;
        const g = G / 255;
        const b = B / 255;
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const d = maxC - minC;
        const V = maxC;
        const S = maxC > 1e-4 ? d / maxC : 0;

        let H = 0;
        if (d > 1e-4) {
            if (maxC === r) H = ((g - b) / d) % 6;
            else if (maxC === g) H = (b - r) / d + 2;
            else H = (r - g) / d + 4;
            H *= 60;
            if (H < 0) H += 360;
        }

        // YCbCr skin-tone guard (essential so skin never inflates red/orange/pink)
        const Cb = 128 - 0.168736 * R - 0.331264 * G + 0.5 * B;
        const Cr = 128 + 0.5 * R - 0.418688 * G - 0.081312 * B;
        if (Cb >= 77 && Cb <= 127 && Cr >= 133 && Cr <= 173 && S < 0.56 && H >= 6 && H <= 40 && V >= 0.28) {
            return 'skin';
        }

        // True vivid red or dark burgundy red
        const isVividRed = (H <= 12 || H >= 342) && S >= 0.48 && V >= 0.20 && (r - g) >= 0.16 && (r - b) >= 0.14;
        const isDarkRed = (H <= 10 || H >= 340) && S >= 0.42 && V >= 0.13 && V < 0.35 && (r - g) >= 0.11;
        if (isVividRed || isDarkRed) {
            return 'red';
        }

        // Neutrals
        if (V < 0.16) return 'black';
        if (V >= 0.85 && S <= 0.14) return 'white';
        if (S <= 0.14) return 'gray';

        // Pink / rose / magenta
        if ((H >= 295 && H < 342 && S >= 0.22 && V >= 0.30) || ((H >= 332 || H <= 15) && S >= 0.18 && S < 0.48 && V >= 0.65)) {
            return 'pink';
        }

        // Orange vs Brown vs Gold vs Yellow
        if (H > 12 && H <= 36 && S >= 0.45 && V >= 0.38) {
            return 'orange';
        }
        if (H >= 8 && H <= 45 && S >= 0.16 && V >= 0.16 && V < 0.58) {
            return 'brown';
        }
        if (H >= 36 && H <= 54 && S >= 0.36 && V >= 0.35 && V <= 0.84) {
            return 'gold';
        }
        if (H > 36 && H <= 68 && S >= 0.36 && V >= 0.42) {
            return 'yellow';
        }
        if (H > 68 && H <= 165 && S >= 0.20 && V >= 0.16) {
            return 'green';
        }
        if (H > 165 && H <= 198 && S >= 0.22 && V >= 0.18) {
            return 'cyan';
        }
        if (H > 198 && H <= 258 && S >= 0.22 && V >= 0.16) {
            return 'blue';
        }
        if (H > 258 && H < 295 && S >= 0.20 && V >= 0.18) {
            return 'purple';
        }

        // Fallback dark/desaturated chroma into neutrals or brown
        if (V < 0.28) return 'black';
        if (S < 0.26 && V > 0.72) return 'white';
        return S < 0.26 ? 'gray' : 'brown';
    }

    async analyzeImageColors(imagePath) {
        if (!sharpLib || !imagePath || !fs.existsSync(imagePath)) return null;
        try {
            const raw = await sharpLib(imagePath)
                .rotate()
                .resize(48, 48, { fit: 'cover' })
                .removeAlpha()
                .raw()
                .toBuffer();
            if (!raw || raw.length < 48 * 48 * 3) return null;

            const fullCounts = Object.create(null);
            const fgCounts = Object.create(null);
            for (const c of ALL_COLOR_IDS) {
                fullCounts[c] = 0;
                fgCounts[c] = 0;
            }

            let fgTotal = 0;
            const fullTotal = 48 * 48;
            let lumaSum = 0;
            let satSum = 0;
            let darkCount = 0;
            let brightCount = 0;

            for (let y = 0; y < 48; y++) {
                const inFgY = y >= 9 && y < 41;
                for (let x = 0; x < 48; x++) {
                    const idx = (y * 48 + x) * 3;
                    const R = raw[idx];
                    const G = raw[idx + 1];
                    const B = raw[idx + 2];

                    const lum = (0.299 * R + 0.587 * G + 0.114 * B) / 255;
                    const maxC = Math.max(R, G, B);
                    const minC = Math.min(R, G, B);
                    const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
                    lumaSum += lum;
                    satSum += sat;
                    if (lum < 0.22) darkCount++;
                    if (lum > 0.78) brightCount++;

                    const bucket = this._classifyPixel(R, G, B);
                    const inFg = inFgY && x >= 10 && x < 38;
                    if (inFg) fgTotal++;

                    if (bucket && bucket !== 'skin') {
                        fullCounts[bucket] = (fullCounts[bucket] || 0) + 1;
                        if (inFg) fgCounts[bucket] = (fgCounts[bucket] || 0) + 1;
                    }
                }
            }

            const fg = {};
            const full = {};
            for (const c of ALL_COLOR_IDS) {
                fg[c] = fgTotal > 0 ? Math.round((fgCounts[c] / fgTotal) * 100) : 0;
                full[c] = Math.round((fullCounts[c] / fullTotal) * 100);
            }

            return {
                fg,
                full,
                luma: Number((lumaSum / fullTotal).toFixed(3)),
                sat: Number((satSum / fullTotal).toFixed(3)),
                dark: Math.round((darkCount / fullTotal) * 100),
                bright: Math.round((brightCount / fullTotal) * 100)
            };
        } catch (_) {
            return null;
        }
    }

    getColorRecord(itemId) {
        const sid = String(itemId || '');
        if (!sid) return null;
        const clean = sid.split('_')[0];
        return this.colorIndex.get(sid) || (clean ? this.colorIndex.get(clean) : null) || null;
    }

    getColorMatchScore(itemId, colorId) {
        const cid = COLOR_ALIAS_MAP.get(_normAlias(colorId)) || String(colorId || '').toLowerCase();
        const rec = this.getColorRecord(itemId);
        if (!rec || !rec.fg || !rec.full) {
            return { indexed: false, matched: false, score: 0, fgPct: 0, fullPct: 0, weighted: 0 };
        }
        const fgPct = Number(rec.fg[cid] || 0);
        const fullPct = Number(rec.full[cid] || 0);
        const weighted = Number((0.68 * fgPct + 0.32 * fullPct).toFixed(2));

        let matched = false;
        let score = 0;
        if (NEUTRAL_COLOR_IDS.has(cid)) {
            matched = weighted >= 22;
            score = matched ? Math.min(1, Math.max(0, (weighted - 15) / 45)) : 0;
        } else {
            matched = fgPct >= 4 || weighted >= 4.5;
            score = matched ? Math.min(1, weighted / 26) : 0;
        }

        return {
            indexed: true,
            colorId: cid,
            matched,
            score: Number(score.toFixed(4)),
            fgPct,
            fullPct,
            weighted
        };
    }

    async analyzeCandidatesOnDemand(candidateItems = [], thumbDir, maxCount = 36) {
        if (!sharpLib || !thumbDir || !candidateItems.length) return 0;
        const pending = [];
        const seen = new Set();
        for (let i = 0; i < candidateItems.length && pending.length < maxCount; i++) {
            const it = candidateItems[i];
            if (!it || !it.id) continue;
            const sid = String(it.id);
            if (seen.has(sid) || this.getColorRecord(sid)) continue;
            const tp = this.resolveThumbPath(it, thumbDir);
            if (tp) {
                seen.add(sid);
                pending.push({ sid, tp });
            }
        }
        if (pending.length === 0) return 0;

        let analyzed = 0;
        const conc = 8;
        for (let i = 0; i < pending.length; i += conc) {
            const chunk = pending.slice(i, i + conc);
            const results = await Promise.all(chunk.map(async (entry) => ({
                sid: entry.sid,
                rec: await this.analyzeImageColors(entry.tp)
            })));
            for (const r of results) {
                if (r.rec) {
                    this.colorIndex.set(r.sid, r.rec);
                    analyzed++;
                }
            }
        }

        if (analyzed > 0) this.scheduleSave(1200);
        return analyzed;
    }

    stopBatchColorIndexing() {
        if (this.batchStatus.isRunning) {
            this.batchStatus.stopRequested = true;
        }
        return { ...this.batchStatus };
    }

    async startBatchColorIndexing(contentItems = [], thumbDir, opts = {}) {
        if (this.batchStatus.isRunning) return { ...this.batchStatus };
        if (!sharpLib) throw new Error('Sharp image library is unavailable');
        if (!thumbDir || !fs.existsSync(thumbDir)) throw new Error('Thumbnails directory is unavailable');

        const limit = Math.min(20000, Math.max(100, Number(opts.limit || 5000)));
        const colFilter = String(opts.collectionId || 'all').trim();

        const scoped = colFilter !== 'all'
            ? contentItems.filter(it => (it.collectionIds || []).map(String).includes(colFilter))
            : contentItems;

        const queue = [];
        for (const it of scoped) {
            const sid = String(it?.id || '');
            if (!sid || this.getColorRecord(sid)) continue;
            const tp = this.resolveThumbPath(it, thumbDir);
            if (tp) {
                queue.push({ sid, tp });
                if (queue.length >= limit) break;
            }
        }

        if (queue.length === 0) {
            return {
                isRunning: false,
                stopRequested: false,
                total: 0,
                processed: 0,
                failed: 0,
                colorIndexedCount: this.colorIndex.size,
                message: 'All cached thumbnails in scope already have HSV color profiles'
            };
        }

        this.batchStatus = {
            isRunning: true,
            stopRequested: false,
            total: queue.length,
            processed: 0,
            failed: 0,
            startedAt: new Date().toISOString(),
            lastError: ''
        };

        (async () => {
            const conc = 12;
            for (let i = 0; i < queue.length; i += conc) {
                if (this.batchStatus.stopRequested) break;
                const chunk = queue.slice(i, i + conc);
                const resList = await Promise.all(chunk.map(async (q) => ({
                    sid: q.sid,
                    rec: await this.analyzeImageColors(q.tp)
                })));
                for (const r of resList) {
                    if (r.rec) {
                        this.colorIndex.set(r.sid, r.rec);
                        this.batchStatus.processed++;
                    } else {
                        this.batchStatus.failed++;
                    }
                }
                if (this.batchStatus.processed > 0 && this.batchStatus.processed % 400 < conc) {
                    this.saveColorIndex();
                }
                await new Promise(r => setImmediate(r));
            }
            this.saveColorIndex();
            this.batchStatus.isRunning = false;
            this.batchStatus.stopRequested = false;
            console.log(`🎨 Local HSV Color indexing finished: ${this.batchStatus.processed} new (${this.colorIndex.size} total).`);
        })().catch(err => {
            this.batchStatus.isRunning = false;
            this.batchStatus.lastError = err.message;
        });

        return { ...this.batchStatus, colorIndexedCount: this.colorIndex.size };
    }

    getStatus() {
        return {
            colorIndexedCount: this.colorIndex.size,
            colorBatchStatus: { ...this.batchStatus }
        };
    }
}

const instance = new LocalVisualColorEngine();
module.exports = instance;
module.exports.LocalVisualColorEngine = LocalVisualColorEngine;
module.exports.COLOR_DEFINITIONS = COLOR_DEFINITIONS;
module.exports.COLOR_ALIAS_MAP = COLOR_ALIAS_MAP;
