/**
 * Unlockt HyperSearch v3 (Multimodal, Exact-Phrase-First, Field-Isolated & Explainable Search)
 *
 * Combines:
 *  - Field-Isolated BM25F Scoring + Word-Boundary / Compound / Proximity Matching (zero substring leakage)
 *  - Exact-Phrase-First 6-Tier Ranking + Reciprocal Rank Fusion (RRF) + Bounded Accuracy %
 *  - Local Skin-Safe HSV Visual Color Grounding (Sharp 48x48 + YCbCr skin exclusion, zero API cost)
 *  - Local Offline Neural Multimodal Search (@huggingface/transformers CLIP ViT-B/32 & SigLIP 2 ONNX)
 *  - Free 12-tile JPEG Contact-Sheet Gemini Vision Object/Person/Style Indexing (data/vision_index.json)
 *  - Per-Reel Multi-Frame FFmpeg Timestamp Indexing (0:00, 25%, 55%, 85%)
 *  - 11-Language & Script Detection + 11-Category Editing-Style Lexicon + NL Count Parser
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');
const localVisualColorEngine = require('./localVisualColorEngine');
const localNeuralSearch = require('./localNeuralSearch');
const localMediaAiService = require('./localMediaAiService');

let sharpLib = null;
try { sharpLib = require('sharp'); } catch (_) {}

const VISION_INDEX_FILE = path.join(__dirname, 'data', 'vision_index.json');

const LANGUAGE_DEFINITIONS = [
    { id: 'russian', name: 'Russian (Cyrillic)', flag: '🇷🇺', aliases: ['russian', 'russia', 'cyrillic', 'русский', 'россия', 'روسي', 'روسيا', 'الروسي', 'الروسية'] },
    { id: 'arabic', name: 'Arabic', flag: '🇪🇬', aliases: ['arabic', 'arab', 'egyptian', 'عربي', 'عربى', 'العربي', 'العربية', 'مصري'] },
    { id: 'english', name: 'English', flag: '🇺🇸', aliases: ['english', 'eng', 'انجليزي', 'إنجليزي', 'انكليزي'] },
    { id: 'japanese', name: 'Japanese', flag: '🇯🇵', aliases: ['japanese', 'japan', 'nihongo', 'ياباني', 'الياباني'] },
    { id: 'korean', name: 'Korean', flag: '🇰🇷', aliases: ['korean', 'korea', 'kpop', 'كوري', 'الكوري'] },
    { id: 'chinese', name: 'Chinese', flag: '🇨🇳', aliases: ['chinese', 'mandarin', 'china', 'صيني', 'الصيني'] },
    { id: 'french', name: 'French', flag: '🇫🇷', aliases: ['french', 'france', 'francais', 'فرنسي', 'الفرنسي'] },
    { id: 'spanish', name: 'Spanish', flag: '🇪🇸', aliases: ['spanish', 'spain', 'espanol', 'اسباني', 'إسباني'] },
    { id: 'turkish', name: 'Turkish', flag: '🇹🇷', aliases: ['turkish', 'turkey', 'turkce', 'تركي', 'التركي'] },
    { id: 'german', name: 'German', flag: '🇩🇪', aliases: ['german', 'deutsch', 'germany', 'الماني', 'ألماني'] },
    { id: 'italian', name: 'Italian', flag: '🇮🇹', aliases: ['italian', 'italy', 'italiano', 'ايطالي', 'إيطالي'] }
];

const LANG_ALIAS_MAP = new Map();
for (const lang of LANGUAGE_DEFINITIONS) {
    for (const a of lang.aliases) LANG_ALIAS_MAP.set(a.toLowerCase(), lang.id);
}

const EDITING_STYLE_LEXICON = [
    {
        id: 'fast_cuts',
        name: 'Fast Cuts / Whip Pan',
        icon: '⚡',
        keywords: ['fast cut', 'fast cuts', 'quick cut', 'whip pan', 'match cut', 'transition', 'transitions', 'montage', 'beat sync', 'capcut', 'premiere', 'after effects', 'مونتاج', 'انتقالات', 'ترانزيشن']
    },
    {
        id: 'speed_ramp',
        name: 'Speed Ramp / Slow-Mo',
        icon: '🏎️',
        keywords: ['speed ramp', 'speedramp', 'slow motion', 'slow mo', 'slowmo', 'timelapse', 'hyperlapse', 'velocity', 'twixtor']
    },
    {
        id: 'dark_moody',
        name: 'Dark Moody & Cinematic',
        icon: '🌑',
        keywords: ['dark', 'moody', 'noir', 'night', 'low key', 'cinematic', 'shadows', 'batman', 'black', 'teal orange', 'anamorphic', 'غامق', 'مظلم', 'سينمائي']
    },
    {
        id: 'bright_clean',
        name: 'Bright Clean & Minimal',
        icon: '☀️',
        keywords: ['minimal', 'minimalist', 'clean', 'bright', 'aesthetic', 'pastel', 'soft light', 'white studio', 'studio lighting', 'daylight']
    },
    {
        id: 'kinetic_typography',
        name: 'Kinetic Text / Captions',
        icon: '🔤',
        keywords: ['typography', 'kinetic text', 'captions', 'subtitles', 'text overlay', 'bold text', 'hormozi', 'headline', 'font']
    },
    {
        id: 'split_screen',
        name: 'Split Screen / Before-After',
        icon: '🪞',
        keywords: ['split screen', 'before after', 'before and after', 'comparison', 'side by side', 'duet', 'remix', 'قبل وبعد']
    },
    {
        id: 'vintage_film',
        name: '35mm / Vintage VHS Film',
        icon: '🎞️',
        keywords: ['35mm', 'film grain', 'kodak', 'vintage', 'retro', 'vhs', '8mm', 'super8', 'analog', 'camcorder', 'old money']
    },
    {
        id: 'ugc_talking_head',
        name: 'UGC / Talking Head POV',
        icon: '🎙️',
        keywords: ['ugc', 'talking head', 'pov', 'selfie', 'day in the life', 'vlog', 'facecam', 'storytime', 'grwm']
    },
    {
        id: '3d_vfx_motion',
        name: '3D / CGI / VFX Motion',
        icon: '🪄',
        keywords: ['3d', 'cgi', 'vfx', 'blender', 'unreal', 'motion graphics', 'faux', 'mixed reality', 'ar effect', 'ai video', 'runway', 'kling', 'veo']
    },
    {
        id: 'product_commercial',
        name: 'Product Commercial / Macro',
        icon: '📦',
        keywords: ['commercial', 'product shoot', 'macro', 'broll', 'b-roll', 'unboxing', 'packshot', 'tabletop', 'perfume', 'watch']
    },
    {
        id: 'luxury_editorial',
        name: 'Luxury Fashion Editorial',
        icon: '💎',
        keywords: ['luxury', 'editorial', 'fashion', 'runway', 'high fashion', 'lookbook', 'photoshoot', 'campaign', 'model', 'supercar']
    }
];

const ENTITY_ALIASES = {
    messi: ['ميسي', 'ليو', 'lionel', 'lm10'],
    'ميسي': ['messi', 'lionel', 'lm10'],
    ronaldo: ['رونالدو', 'cr7', 'cristiano'],
    'رونالدو': ['ronaldo', 'cr7', 'cristiano'],
    ferrari: ['فيراري'],
    porsche: ['بورش', 'porche', 'gt3'],
    lamborghini: ['لامبورجيني', 'lambo'],
    car: ['cars', 'supercar', 'auto', 'vehicle', 'سيارة', 'عربية', 'سيارات'],
    cars: ['car', 'supercar', 'hypercar', 'سيارات', 'عربيات'],
    bikini: ['bikinis', 'swimwear', 'swimsuit', 'مايوه', 'بيكيني'],
    dress: ['dresses', 'gown', 'فستان'],
    sneakers: ['shoes', 'kicks', 'كوتشي'],
    suit: ['blazer', 'tuxedo', 'بدلة'],
    watch: ['watches', 'rolex', 'omega', 'timepiece', 'ساعة', 'ساعات'],
    perfume: ['fragrance', 'scent', 'cologne', 'عطر', 'برفان'],
    sunglasses: ['glasses', 'eyewear', 'shades', 'نظارة', 'نضارة'],
    cat: ['cats', 'kitten', 'kitty', 'قطة', 'قطط'],
    dog: ['dogs', 'puppy', 'كلب'],
    gym: ['workout', 'fitness', 'bodybuilding', 'تمرين', 'جيم'],
    coffee: ['espresso', 'latte', 'matcha', 'cafe', 'قهوة', 'كافيه'],
    fashion: ['outfit', 'style', 'lookbook', 'apparel', 'clothing', 'موضة', 'فاشون', 'ملابس'],
    camera: ['lens', 'dslr', 'sony', 'cinema', 'filming', 'كاميرا', 'تصوير'],
    phone: ['iphone', 'smartphone', 'mobile', 'موبايل', 'ايفون']
};

const COUNT_QUERY_REGEX = /^(?:how\s+many|how\s+much|count(?:\s+of)?|total(?:\s+number\s+of)?|number\s+of)\b|(?:^|\s)(?:كم|كام|عدد|قد\s+ايه)(?:\s|$)/i;

const FILLER_TOKENS = new Set([
    'how', 'many', 'much', 'saved', 'save', 'saves', 'did', 'do', 'does', 'have', 'has',
    'are', 'is', 'there', 'here', 'my', 'our', 'the', 'a', 'an', 'in', 'on', 'of', 'for',
    'with', 'about', 'showing', 'featuring', 'containing', 'show', 'me', 'find', 'list',
    'all', 'count', 'total', 'number', 'reels', 'reel', 'posts', 'post', 'videos', 'video',
    'carousels', 'carousel', 'items', 'item', 'clips', 'clip', 'content', 'things', 'stuff',
    'vault', 'collection', 'collections', 'language', 'speaking', 'style', 'styles', 'edit',
    'km', 'كم', 'كام', 'عدد', 'قد', 'ايه', 'محفوظ', 'محفوظة', 'حفظت', 'حفظتها', 'عندي',
    'في', 'من', 'على', 'عن', 'وريني', 'هات', 'هاتلي', 'ابحث', 'دور', 'عايز', 'عاوز'
]);

const TIER_DEFINITIONS = {
    1: { id: 'exact_phrase', label: 'Exact Phrase Match', icon: '🎯', bandMin: 92, bandMax: 99 },
    2: { id: 'all_terms_visual', label: 'Visual + All Concepts', icon: '✨', bandMin: 78, bandMax: 91 },
    3: { id: 'visual_neural', label: 'Visual AI Match', icon: '👁️', bandMin: 66, bandMax: 82 },
    4: { id: 'primary_subject', label: 'Main Subject Only', icon: '🔍', bandMin: 46, bandMax: 64 },
    5: { id: 'partial_modifier', label: 'Partial / Modifier Only', icon: '🎨', bandMin: 24, bandMax: 44 },
    6: { id: 'semantic_related', label: 'Semantically Related', icon: '🧠', bandMin: 15, bandMax: 34 }
};

class AISuperSearchEngine {
    constructor() {
        this.visionIndex = new Map();
        this.itemProfileCache = new Map();
        this.geminiQueryExpandCache = new Map();
        this.summaryCache = { key: '', at: 0, value: null };
        this._corpusStats = { key: '', N: 0, avgDocLen: 18, dfMap: new Map() };
        this._flatVecCache = { key: '', dim: 256, count: 0, flat: null, sids: [], sidSet: new Map() };
        this.visionBatchStatus = {
            isRunning: false,
            total: 0,
            processed: 0,
            failed: 0,
            startedAt: null,
            lastError: ''
        };
        this.loadVisionIndex();
    }

    // ------------------------------------------------------------------------
    // 1. Persistence for Multimodal Vision Index (data/vision_index.json)
    // ------------------------------------------------------------------------
    loadVisionIndex() {
        try {
            if (fs.existsSync(VISION_INDEX_FILE)) {
                const raw = JSON.parse(fs.readFileSync(VISION_INDEX_FILE, 'utf8'));
                const entries = raw?.items && typeof raw.items === 'object' ? raw.items : raw;
                if (entries && typeof entries === 'object') {
                    for (const [id, rec] of Object.entries(entries)) {
                        if (rec && typeof rec === 'object') {
                            this.visionIndex.set(String(id), rec);
                        }
                    }
                    console.log(`👁️ AISuperSearch loaded ${this.visionIndex.size} Vision object/style records.`);
                }
            }
        } catch (e) {
            console.warn('⚠️ Could not load vision_index.json:', e.message);
        }
    }

    saveVisionIndex() {
        try {
            const dir = path.dirname(VISION_INDEX_FILE);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            const items = {};
            for (const [id, rec] of this.visionIndex.entries()) items[id] = rec;
            fs.writeFileSync(VISION_INDEX_FILE, JSON.stringify({ version: 1, items }), 'utf8');
        } catch (e) {
            console.error('❌ Failed saving vision_index.json:', e.message);
        }
    }

    setVisionRecord(itemId, rec) {
        if (!itemId || !rec || typeof rec !== 'object') return null;
        const clean = {
            objects: Array.isArray(rec.objects) ? rec.objects.map(s => String(s).trim()).filter(Boolean).slice(0, 12) : [],
            people: Array.isArray(rec.people) ? rec.people.map(s => String(s).trim()).filter(Boolean).slice(0, 8) : [],
            editingStyles: Array.isArray(rec.editingStyles) ? rec.editingStyles.map(s => String(s).trim().toLowerCase()).filter(Boolean).slice(0, 8) : [],
            scene: String(rec.scene || '').trim().slice(0, 160),
            mood: String(rec.mood || '').trim().slice(0, 80),
            colors: Array.isArray(rec.colors) ? rec.colors.map(s => String(s).trim()).filter(Boolean).slice(0, 6) : [],
            visibleText: String(rec.visibleText || '').trim().slice(0, 220),
            language: String(rec.language || '').trim().slice(0, 40),
            keyframeMoments: Array.isArray(rec.keyframeMoments) ? rec.keyframeMoments.slice(0, 6) : [],
            indexedAt: rec.indexedAt || new Date().toISOString()
        };
        const sid = String(itemId);
        this.visionIndex.set(sid, clean);
        const base = sid.split('_')[0];
        if (base && base !== sid && !this.visionIndex.has(base)) this.visionIndex.set(base, clean);
        this.itemProfileCache.delete(sid);
        this.summaryCache = { key: '', at: 0, value: null };
        this._corpusStats.key = '';
        return clean;
    }

    getVisionRecord(item) {
        if (!item) return null;
        const sid = String(item.id || '');
        const clean = sid.split('_')[0];
        return this.visionIndex.get(sid) || (clean ? this.visionIndex.get(clean) : null) || null;
    }

    // ------------------------------------------------------------------------
    // 2. Free 12-Tile Contact-Sheet Vision Indexer & Per-Item Multi-Frame Scan
    // ------------------------------------------------------------------------
    async _buildLabeledGridSheet(tilePaths, cols = 3, tileSize = 320) {
        if (!sharpLib || !tilePaths.length) return null;
        const rows = Math.ceil(tilePaths.length / cols);
        const width = cols * tileSize;
        const height = rows * tileSize;
        const composites = [];

        for (let i = 0; i < tilePaths.length; i++) {
            const tp = tilePaths[i].path;
            const label = tilePaths[i].label || `#${i + 1}`;
            try {
                const resized = await sharpLib(tp)
                    .rotate()
                    .resize(tileSize, tileSize, { fit: 'cover' })
                    .jpeg({ quality: 78 })
                    .toBuffer();
                const left = (i % cols) * tileSize;
                const top = Math.floor(i / cols) * tileSize;
                composites.push({ input: resized, left, top });

                const badgeSvg = Buffer.from(
                    `<svg xmlns="http://www.w3.org/2000/svg" width="84" height="30">
                        <rect width="84" height="30" rx="6" fill="rgba(0,0,0,0.82)"/>
                        <text x="10" y="20" fill="#ffffff" font-family="Arial,sans-serif" font-size="16" font-weight="bold">${label}</text>
                    </svg>`
                );
                composites.push({ input: badgeSvg, left: left + 8, top: top + 8 });
            } catch (_) {}
        }

        if (!composites.length) return null;
        return sharpLib({
            create: {
                width,
                height,
                channels: 3,
                background: { r: 8, g: 12, b: 22 }
            }
        })
            .composite(composites)
            .jpeg({ quality: 80 })
            .toBuffer();
    }

    async _callGeminiVisionJson(ai, sheetBuf, prompt) {
        const b64 = sheetBuf.toString('base64');
        const models = ['gemini-3.1-flash-lite', 'gemini-3-flash-preview'];
        let lastErr = '';
        for (const model of models) {
            try {
                const resp = await ai.models.generateContent({
                    model,
                    contents: [
                        { text: prompt },
                        { inlineData: { mimeType: 'image/jpeg', data: b64 } }
                    ],
                    config: { responseMimeType: 'application/json' }
                });
                const txt = resp?.text;
                if (txt && txt.trim()) return JSON.parse(txt.trim());
            } catch (err) {
                lastErr = err.message;
            }
        }
        throw new Error(lastErr || 'No Gemini vision model succeeded');
    }

    async startVisionBatchIndexing(contentItems = [], thumbDir, embeddingEngine, opts = {}) {
        if (this.visionBatchStatus.isRunning) return this.visionBatchStatus;
        const ai = embeddingEngine?.getGenAI ? embeddingEngine.getGenAI() : null;
        if (!ai) throw new Error('GEMINI_API_KEY is not configured');
        if (!sharpLib) throw new Error('Sharp image library is unavailable');

        const limit = Math.min(600, Math.max(12, Number(opts.limit || 120)));
        const colFilter = String(opts.collectionId || 'all').trim();

        let diskThumbs = new Set();
        try {
            if (thumbDir && fs.existsSync(thumbDir)) diskThumbs = new Set(fs.readdirSync(thumbDir));
        } catch (_) {}

        const resolveThumb = (it) => {
            const sid = String(it.id || '');
            const clean = sid.split('_')[0];
            for (const ext of ['jpg', 'webp', 'png']) {
                if (diskThumbs.has(`${sid}.${ext}`)) return path.join(thumbDir, `${sid}.${ext}`);
                if (clean && diskThumbs.has(`${clean}.${ext}`)) return path.join(thumbDir, `${clean}.${ext}`);
            }
            return '';
        };

        const scoped = colFilter !== 'all'
            ? contentItems.filter(it => (it.collectionIds || []).map(String).includes(colFilter))
            : contentItems;

        const queue = [];
        for (const it of scoped) {
            const sid = String(it.id || '');
            if (!sid || this.visionIndex.has(sid)) continue;
            const fp = resolveThumb(it);
            if (fp) {
                queue.push({ item: it, sid, path: fp });
                if (queue.length >= limit) break;
            }
        }

        if (queue.length === 0) {
            return {
                isRunning: false,
                total: 0,
                processed: 0,
                failed: 0,
                totalVisionIndexed: this.visionIndex.size,
                message: 'All cached thumbnails in this scope are already Vision-indexed'
            };
        }

        this.visionBatchStatus = {
            isRunning: true,
            total: queue.length,
            processed: 0,
            failed: 0,
            startedAt: new Date().toISOString(),
            lastError: ''
        };

        const validStyleIds = EDITING_STYLE_LEXICON.map(s => s.id).join(', ');
        (async () => {
            const batchSize = 12;
            for (let i = 0; i < queue.length; i += batchSize) {
                const batch = queue.slice(i, i + batchSize);
                try {
                    const sheetBuf = await this._buildLabeledGridSheet(
                        batch.map((b, idx) => ({ path: b.path, label: `#${idx + 1}` })),
                        3,
                        320
                    );
                    if (!sheetBuf) {
                        this.visionBatchStatus.failed += batch.length;
                        continue;
                    }
                    const prompt = `You are a visual computer-vision indexer. This image is a contact sheet of ${batch.length} numbered tiles (#1 to #${batch.length} at top-left corners).
Analyze EACH numbered tile accurately. Return a JSON array with exactly ${batch.length} objects:
[{"tile":1,"objects":["visible objects/items/clothing/cars/food"],"people":["celebrities/roles if recognizable else empty or man/woman/model"],"editingStyles":["choose relevant from: ${validStyleIds}"],"scene":"concise 4-8 word scene description","mood":"bright/dark/moody/luxury/energetic","colors":["main colors"],"visibleText":"exact on-screen text if clearly legible","language":"Russian/Arabic/English/Mixed/etc if text is visible"}]`;

                    const parsed = await this._callGeminiVisionJson(ai, sheetBuf, prompt);
                    const arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.tiles) ? parsed.tiles : []);
                    for (let k = 0; k < batch.length; k++) {
                        const row = arr.find(x => Number(x.tile) === k + 1) || arr[k];
                        if (row && typeof row === 'object') {
                            this.setVisionRecord(batch[k].sid, row);
                            this.visionBatchStatus.processed++;
                        } else {
                            this.visionBatchStatus.failed++;
                        }
                    }
                    this.saveVisionIndex();
                } catch (err) {
                    this.visionBatchStatus.failed += batch.length;
                    this.visionBatchStatus.lastError = err.message;
                }
                await new Promise(r => setTimeout(r, 400));
            }
            this.visionBatchStatus.isRunning = false;
            console.log(`👁️ Free 12-tile Vision batch finished: ${this.visionBatchStatus.processed} indexed (total ${this.visionIndex.size}).`);
        })().catch(err => {
            this.visionBatchStatus.isRunning = false;
            this.visionBatchStatus.lastError = err.message;
        });

        return this.visionBatchStatus;
    }

    async indexSingleItemMultiframe(item, videoPath, thumbPath, embeddingEngine) {
        const ai = embeddingEngine?.getGenAI ? embeddingEngine.getGenAI() : null;
        if (!ai) throw new Error('GEMINI_API_KEY is not configured');
        if (!sharpLib) throw new Error('Sharp image library is unavailable');

        const sid = String(item?.id || '');
        const validStyleIds = EDITING_STYLE_LEXICON.map(s => s.id).join(', ');
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'unlockt_vf_'));

        try {
            const tileEntries = [];
            if (videoPath && fs.existsSync(videoPath)) {
                let dur = 12;
                try {
                    const out = await new Promise((resolve) => {
                        execFile('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', videoPath], { timeout: 8000 }, (err, stdout) => {
                            resolve(err ? '' : stdout);
                        });
                    });
                    const parsedDur = Number(String(out || '').trim());
                    if (Number.isFinite(parsedDur) && parsedDur >= 1.5) dur = parsedDur;
                } catch (_) {}

                const marks = [0.2, dur * 0.28, dur * 0.58, Math.max(0.5, dur - 0.8)];
                for (let idx = 0; idx < marks.length; idx++) {
                    const sec = Number(marks[idx].toFixed(1));
                    const fp = path.join(tmpDir, `kf_${idx}.jpg`);
                    await new Promise((resolve) => {
                        execFile('ffmpeg', ['-y', '-ss', String(sec), '-i', videoPath, '-vframes', '1', '-q:v', '3', fp], { timeout: 12000 }, () => resolve());
                    });
                    if (fs.existsSync(fp)) {
                        const mm = String(Math.floor(sec / 60)).padStart(2, '0');
                        const ss = String(Math.floor(sec % 60)).padStart(2, '0');
                        tileEntries.push({ path: fp, label: `${mm}:${ss}`, sec });
                    }
                }
            }

            if (tileEntries.length === 0 && thumbPath && fs.existsSync(thumbPath)) {
                tileEntries.push({ path: thumbPath, label: '00:00', sec: 0 });
            }
            if (tileEntries.length === 0) {
                throw new Error('No cached video or thumbnail available on disk for this item');
            }

            const cols = tileEntries.length >= 2 ? 2 : 1;
            const sheetBuf = await this._buildLabeledGridSheet(tileEntries, cols, 360);
            if (!sheetBuf) throw new Error('Could not build visual keyframe grid');

            const prompt = `Inspect these timestamped frames (${tileEntries.map(t => t.label).join(', ')}) from an Instagram post by @${item?.username || 'creator'}.
Return strict JSON:
{
  "objects": ["all visible objects, clothes, props, vehicles, products"],
  "people": ["any recognizable celebrities/public figures or person roles"],
  "editingStyles": ["select all matching from: ${validStyleIds}"],
  "scene": "1-sentence visual description",
  "mood": "overall lighting & mood",
  "colors": ["dominant visual colors"],
  "visibleText": "all clearly legible text across frames",
  "language": "Russian/Arabic/English/Mixed/etc",
  "keyframeMoments": [{"sec": 0, "label": "what happens or appears at that timestamp"}]
}`;

            const parsed = await this._callGeminiVisionJson(ai, sheetBuf, prompt);
            const normalizedMoments = Array.isArray(parsed?.keyframeMoments)
                ? parsed.keyframeMoments.map((m, idx) => ({
                    sec: Number.isFinite(Number(m?.sec)) ? Math.max(0, Math.round(Number(m.sec))) : Math.round(tileEntries[idx]?.sec || 0),
                    label: String(m?.label || '').trim().slice(0, 100),
                    source: 'vision'
                })).filter(m => m.label)
                : tileEntries.map(t => ({ sec: Math.round(t.sec), label: 'Keyframe Preview', source: 'vision' }));

            const saved = this.setVisionRecord(sid, { ...parsed, keyframeMoments: normalizedMoments });
            this.saveVisionIndex();
            return saved;
        } finally {
            try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
        }
    }

    // ------------------------------------------------------------------------
    // 3. Language Detection, Field-Isolated Profiles & Corpus BM25F IDF Stats
    // ------------------------------------------------------------------------
    detectLanguages(text, visionLang = '') {
        const s = String(text || '');
        const langs = new Set();

        if (/[\u0400-\u04FF]/.test(s)) langs.add('russian');
        if (/[\u0600-\u06FF]/.test(s)) langs.add('arabic');
        if (/[\u3040-\u30FF]/.test(s)) langs.add('japanese');
        if (/[\uAC00-\uD7AF]/.test(s)) langs.add('korean');
        if (/[\u4E00-\u9FFF]/.test(s)) langs.add('chinese');

        const latinClean = s.toLowerCase();
        if (/[áéíóúñü¿¡]|\b(el|la|los|las|para|con|como|por|que)\b/i.test(latinClean) && /\b(el|la|para|con|por|muy|más)\b/i.test(latinClean)) {
            langs.add('spanish');
        }
        if (/[àâçéèêëîïôùûüÿœ]|\b(le|la|les|des|avec|pour|dans|vous|est)\b/i.test(latinClean) && /\b(avec|pour|dans|les|des|une)\b/i.test(latinClean)) {
            langs.add('french');
        }
        if (/[äöüß]|\b(und|der|die|das|mit|für|ist)\b/i.test(latinClean) && /\b(und|der|das|mit|für)\b/i.test(latinClean)) {
            langs.add('german');
        }
        if (/[ğüşöçıİ]|\b(ve|bir|bu|için|çok|ile)\b/i.test(latinClean) && /\b(bir|için|çok|veya)\b/i.test(latinClean)) {
            langs.add('turkish');
        }
        if (/\b(ciao|bella|roma|milano|che|per|con|sono)\b/i.test(latinClean) && /[àèéìòóù]/.test(latinClean)) {
            langs.add('italian');
        }
        if (/[a-zA-Z]{3,}/.test(s)) {
            langs.add('english');
        }

        if (visionLang) {
            const vl = visionLang.toLowerCase();
            for (const lang of LANGUAGE_DEFINITIONS) {
                if (vl.includes(lang.id)) langs.add(lang.id);
            }
        }
        return [...langs];
    }

    _norm(text) {
        if (!text || typeof text !== 'string') return '';
        return text
            .toLowerCase()
            .replace(/[\u064B-\u065F\u0670]/g, '')
            .replace(/[أإآ]/g, 'ا')
            .replace(/ة/g, 'ه')
            .replace(/ى/g, 'ي')
            .replace(/[^\p{L}\p{N}\s#@:]/gu, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    _tokenizeWords(normText) {
        if (!normText) return [];
        const raw = normText.split(/\s+/);
        const out = [];
        for (let i = 0; i < raw.length; i++) {
            const c = raw[i].replace(/^[#@]+/, '');
            if (c.length >= 2) out.push(c);
        }
        return out;
    }

    getItemSearchProfile(item, analysesMap = {}, embeddingEngine = null) {
        if (!item || !item.id) return null;
        const sid = typeof item.id === 'string' ? item.id : String(item.id);
        const uIdx = sid.indexOf('_');
        const cleanId = uIdx > 0 ? sid.slice(0, uIdx) : sid;
        const an = analysesMap[sid] || analysesMap[cleanId] || analysesMap[item.instagramId] || analysesMap[item.code] || null;
        const vis = this.getVisionRecord(item);
        const localTr = localMediaAiService.getTranscript(sid);

        const capLen = item.caption ? String(item.caption).length : 0;
        const anFlag = an ? 1 : 0;
        const visStamp = vis?.indexedAt || '';
        const trStamp = localTr?.createdAt || '';
        const notesLen = item.userNotes ? String(item.userNotes).length : 0;

        const cached = this.itemProfileCache.get(sid);
        if (cached && cached.profileVer === 3 && cached.capLen === capLen && cached.anFlag === anFlag && cached.visStamp === visStamp && cached.trStamp === trStamp && cached.notesLen === notesLen) {
            return cached;
        }

        const captionNorm = this._norm(item.caption || '');
        const userNorm = this._norm(`${item.username || ''} ${item.fullName || ''}`);
        const ocrNorm = this._norm(item.ocrText || '');
        const notesNorm = this._norm(item.userNotes || '');
        const tagsArr = (Array.isArray(item.hashtags) ? item.hashtags : [])
            .map(h => this._norm(String(h).replace(/^#/, '')))
            .filter(Boolean);
        const tagsJoined = tagsArr.join(' ');
        const colsNorm = this._norm(
            Array.isArray(item.collectionNames) ? item.collectionNames.join(' ') :
                (Array.isArray(item.collections) ? item.collections.map(c => c.name || c).join(' ') : '')
        );

        const audioNorm = this._norm(
            `${item.audioInfo?.title || item.audioTitle || ''} ${item.audioInfo?.artist || item.audioArtist || ''} ${item.audioTranscript || ''} ${localTr?.text || ''} ${an?.transcript?.full_text || ''} ${an?.audio_analysis?.music || ''}`
        );

        const forensicTextRaw = an
            ? `${an.genre || ''} ${an.hook_type || ''} ${an.visual_hook || ''} ${an.verbal_or_text_hook || ''} ${an.retention_technique || ''} ${an.executive_diagnosis?.creative_premise || ''} ${an.executive_diagnosis?.one_sentence_summary || ''} ${an.recreation_blueprint?.first_frame_prompt || ''}`
            : '';
        const forensicNorm = this._norm(forensicTextRaw);

        const visionTextRaw = vis
            ? `${(vis.objects || []).join(' ')} ${(vis.people || []).join(' ')} ${(vis.editingStyles || []).join(' ')} ${vis.scene || ''} ${vis.mood || ''} ${(vis.colors || []).join(' ')} ${vis.visibleText || ''}`
            : `${item.imageDescription || ''} ${(item.detectedObjects || []).join(' ')} ${item.palette?.mood || ''}`;
        const visionNorm = this._norm(visionTextRaw);

        // Field-isolated token arrays & word sets (ZERO cross-field leakage)
        const captionWords = this._tokenizeWords(captionNorm);
        const userWords = this._tokenizeWords(userNorm);
        const ocrWords = this._tokenizeWords(ocrNorm);
        const notesWords = this._tokenizeWords(notesNorm);
        const tagsWords = this._tokenizeWords(tagsJoined);
        const colsWords = this._tokenizeWords(colsNorm);
        const audioWords = this._tokenizeWords(audioNorm);
        const forensicWords = this._tokenizeWords(forensicNorm);
        const visionWords = this._tokenizeWords(visionNorm);

        const captionWordSet = new Set(captionWords);
        const userWordSet = new Set(userWords);
        const ocrWordSet = new Set(ocrWords);
        const notesWordSet = new Set(notesWords);
        const tagsSet = new Set(tagsWords);
        const colsWordSet = new Set(colsWords);
        const audioWordSet = new Set(audioWords);
        const forensicWordSet = new Set(forensicWords);
        const visionWordSet = new Set(visionWords);

        // wordSet ONLY used for corpus document-frequency calculation
        const wordSet = new Set();
        const addAll = (arr) => { for (let i = 0; i < arr.length; i++) wordSet.add(arr[i]); };
        addAll(captionWords);
        addAll(userWords);
        addAll(ocrWords);
        addAll(notesWords);
        addAll(tagsWords);
        addAll(colsWords);
        addAll(audioWords);
        addAll(forensicWords);
        addAll(visionWords);

        const allTextNorm = `${captionNorm} ${userNorm} ${ocrNorm} ${notesNorm} ${tagsJoined} ${colsNorm} ${audioNorm} ${forensicNorm} ${visionNorm}`;
        const docLen = captionWords.length + tagsWords.length + ocrWords.length + visionWords.length + colsWords.length + notesWords.length + forensicWords.length;

        const styles = new Set(vis?.editingStyles || []);
        const styleHay = ` ${captionNorm} ${tagsJoined} ${colsNorm} ${forensicNorm} ${visionNorm} `;
        for (const st of EDITING_STYLE_LEXICON) {
            if (styles.has(st.id)) continue;
            for (let k = 0; k < st.keywords.length; k++) {
                const kwNorm = this._norm(st.keywords[k]);
                if (!kwNorm) continue;
                if (kwNorm.includes(' ') ? styleHay.includes(` ${kwNorm} `) : (captionWordSet.has(kwNorm) || tagsSet.has(kwNorm) || colsWordSet.has(kwNorm) || forensicWordSet.has(kwNorm) || visionWordSet.has(kwNorm))) {
                    styles.add(st.id);
                    break;
                }
            }
        }
        const visVec64 = embeddingEngine?.visualEmbeddings?.get(sid) || embeddingEngine?.visualEmbeddings?.get(cleanId);
        if (visVec64 && visVec64.length >= 64) {
            const darkBin = visVec64[56] || 0;
            const brightBin = visVec64[59] || 0;
            const contrast = visVec64[63] || 0;
            if (darkBin > 0.14 && brightBin < 0.05) styles.add('dark_moody');
            if (brightBin > 0.14 && contrast < 0.12) styles.add('bright_clean');
        }

        const langSample = `${item.caption || ''} ${item.ocrText || ''} ${vis?.visibleText || ''} ${an?.verbal_or_text_hook || ''} ${(item.collectionNames || []).join(' ')}`;
        const detectedLanguages = this.detectLanguages(langSample, vis?.language || '');

        const colIds = new Set();
        if (Array.isArray(item.collectionIds)) item.collectionIds.forEach(c => c && colIds.add(String(c)));
        if (Array.isArray(item.collections)) item.collections.forEach(c => colIds.add(String(c?.id || c)));

        const prof = {
            profileVer: 3,
            capLen,
            anFlag,
            visStamp,
            trStamp,
            notesLen,
            docLen,
            captionNorm,
            userNorm,
            ocrNorm,
            notesNorm,
            tagsNorm: tagsArr,
            tagsJoined,
            colsNorm,
            audioNorm,
            forensicNorm,
            visionNorm,
            captionWords,
            userWords,
            ocrWords,
            notesWords,
            tagsWords,
            colsWords,
            audioWords,
            forensicWords,
            visionWords,
            captionWordSet,
            userWordSet,
            ocrWordSet,
            notesWordSet,
            tagsSet,
            colsWordSet,
            audioWordSet,
            forensicWordSet,
            visionWordSet,
            wordSet,
            allTextNorm,
            detectedLanguages,
            matchedStyles: [...styles],
            colIds,
            hasVis: Boolean(vis),
            vis,
            an
        };

        if (this.itemProfileCache.size > 40000) this.itemProfileCache.clear();
        this.itemProfileCache.set(sid, prof);
        return prof;
    }

    _ensureCorpusStats(items = [], analysesMap = {}, embeddingEngine = null) {
        const key = `${items.length}|${this.visionIndex.size}`;
        if (this._corpusStats.key === key && this._corpusStats.N === items.length) {
            return this._corpusStats;
        }
        const dfMap = new Map();
        let lenSum = 0;
        let N = 0;
        for (let i = 0; i < items.length; i++) {
            const it = items[i];
            if (!it || !it.id) continue;
            const prof = this.getItemSearchProfile(it, analysesMap, embeddingEngine);
            if (!prof) continue;
            N++;
            lenSum += prof.docLen || 0;
            for (const w of prof.wordSet) {
                dfMap.set(w, (dfMap.get(w) || 0) + 1);
            }
        }
        this._corpusStats = {
            key,
            N: Math.max(1, N),
            avgDocLen: N > 0 ? Math.max(8, lenSum / N) : 18,
            dfMap
        };
        return this._corpusStats;
    }

    _idf(term) {
        const N = Math.max(1, this._corpusStats.N || 100);
        const df = this._corpusStats.dfMap.get(term) || 0;
        const raw = Math.log(1 + (N - df + 0.5) / (df + 0.5));
        return Math.max(0.65, Math.min(2.2, raw / 3.5));
    }

    getVaultLanguageAndVisionSummary(items = [], embeddingEngine = null) {
        const colorStatus = localVisualColorEngine.getStatus();
        const neuralStatus = localNeuralSearch.getStatus();
        const anyRunning = Boolean(this.visionBatchStatus.isRunning || colorStatus.colorBatchStatus?.isRunning || neuralStatus.neuralBatchStatus?.isRunning);

        const key = `${items.length}|${this.visionIndex.size}|${embeddingEngine?.visualEmbeddings?.size || 0}|${colorStatus.colorIndexedCount}|${neuralStatus.neuralIndexedCount}`;
        if (!anyRunning && this.summaryCache.key === key && (Date.now() - this.summaryCache.at) < 30000 && this.summaryCache.value) {
            return this.summaryCache.value;
        }

        const counts = {};
        for (const l of LANGUAGE_DEFINITIONS) counts[l.id] = 0;

        for (const it of items) {
            if (!it) continue;
            const s = `${it.caption || ''} ${it.ocrText || ''} ${(it.collectionNames || []).join(' ')}`;
            if (/[\u0400-\u04FF]/.test(s)) counts.russian++;
            if (/[\u0600-\u06FF]/.test(s)) counts.arabic++;
            if (/[\u3040-\u30FF]/.test(s)) counts.japanese++;
            if (/[\uAC00-\uD7AF]/.test(s)) counts.korean++;
            if (/[\u4E00-\u9FFF]/.test(s)) counts.chinese++;
            if (/[a-zA-Z]{3,}/.test(s)) counts.english++;
            if (/[àâçéèêëîïôùûüÿœ]|\b(avec|pour|dans)\b/i.test(s)) counts.french++;
            if (/[áéíóúñü¿¡]|\b(para|como|más)\b/i.test(s)) counts.spanish++;
            if (/[ğüşöçıİ]|\b(bir|için|çok)\b/i.test(s)) counts.turkish++;
        }

        const out = {
            totalItems: items.length,
            languages: counts,
            languageDefinitions: LANGUAGE_DEFINITIONS.map(l => ({ id: l.id, name: l.name, flag: l.flag, count: counts[l.id] || 0 })),
            editingStyles: EDITING_STYLE_LEXICON.map(s => ({ id: s.id, name: s.name, icon: s.icon })),
            visionIndexedCount: this.visionIndex.size,
            visual64dCount: embeddingEngine?.visualEmbeddings?.size || 0,
            visionBatchStatus: this.visionBatchStatus,
            ...colorStatus,
            ...neuralStatus
        };
        if (!anyRunning) {
            this.summaryCache = { key, at: Date.now(), value: out };
        }
        return out;
    }

    // ------------------------------------------------------------------------
    // 4. Smart Query Parser (Quoted Phrases, Exclusions, Colors, Languages, Styles)
    // ------------------------------------------------------------------------
    parseSmartQuery(rawQuery = '') {
        const raw = String(rawQuery || '').trim();
        const isCountQuery = COUNT_QUERY_REGEX.test(raw);

        // Extract explicit "quoted phrases"
        const quotedPhrases = [];
        let working = raw.replace(/"([^"]+)"/g, (_, inner) => {
            const np = this._norm(inner);
            if (np) quotedPhrases.push(np);
            return ` ${inner} `;
        });

        // Extract -excluded terms
        const excludedTerms = [];
        working = working.replace(/(?:^|\s)-([^\s"]+)/g, (_, term) => {
            const nt = this._norm(term).replace(/^[#@]+/, '');
            if (nt) excludedTerms.push(nt);
            return ' ';
        });

        const norm = this._norm(working);
        const tokens = norm.split(/\s+/).filter(Boolean);

        const detectedLanguages = [];
        const detectedStyles = [];
        const detectedColors = [];
        const coreTerms = [];
        const detectedMediaTypes = [];

        for (const st of EDITING_STYLE_LEXICON) {
            if (st.keywords.some(kw => kw.includes(' ') && norm.includes(this._norm(kw)))) {
                if (!detectedStyles.includes(st.id)) detectedStyles.push(st.id);
            }
        }

        for (const tok of tokens) {
            const clean = tok.replace(/^[#@]+/, '');
            if (!clean) continue;

            if (LANG_ALIAS_MAP.has(clean)) {
                const lid = LANG_ALIAS_MAP.get(clean);
                if (!detectedLanguages.includes(lid)) detectedLanguages.push(lid);
                continue;
            }
            if (/^(reel|reels|video|videos|فيديو|ريل|ريلز)$/.test(clean)) {
                if (!detectedMediaTypes.includes('reel')) detectedMediaTypes.push('reel');
            } else if (/^(post|posts|photo|photos|بوست|صورة|صور)$/.test(clean)) {
                if (!detectedMediaTypes.includes('post')) detectedMediaTypes.push('post');
            } else if (/^(carousel|carousels|slides)$/.test(clean)) {
                if (!detectedMediaTypes.includes('carousel')) detectedMediaTypes.push('carousel');
            }

            // Detect color intent while ALSO keeping the token inside coreTerms
            const mappedColor = localVisualColorEngine.COLOR_ALIAS_MAP.get(clean);
            if (mappedColor && !detectedColors.includes(mappedColor)) {
                detectedColors.push(mappedColor);
            }

            for (const st of EDITING_STYLE_LEXICON) {
                if (st.keywords.some(kw => !kw.includes(' ') && this._norm(kw) === clean)) {
                    if (!detectedStyles.includes(st.id)) detectedStyles.push(st.id);
                }
            }

            if (FILLER_TOKENS.has(clean)) continue;
            if (clean.length >= 2 && !coreTerms.includes(clean)) coreTerms.push(clean);
        }

        if (coreTerms.length === 0 && detectedLanguages.length === 0 && detectedStyles.length === 0 && tokens.length > 0) {
            for (const t of tokens) {
                const c = t.replace(/^[#@]+/, '');
                if (c && !coreTerms.includes(c)) coreTerms.push(c);
            }
        }

        const subjectTerms = coreTerms.filter(t => !localVisualColorEngine.COLOR_ALIAS_MAP.has(t));
        const exactPhrase = coreTerms.length >= 2 ? coreTerms.join(' ') : '';
        const gluedPhrase = coreTerms.length >= 2 ? coreTerms.join('') : '';

        const aliasSource = new Map();
        const expandedSet = new Set(coreTerms);
        for (const term of coreTerms) {
            const al = ENTITY_ALIASES[term];
            if (al) {
                for (const x of al) {
                    const nx = this._norm(x);
                    if (nx && !expandedSet.has(nx)) {
                        expandedSet.add(nx);
                        aliasSource.set(nx, term);
                    }
                }
            }
        }

        return {
            rawQuery: raw,
            normQuery: norm,
            isCountQuery,
            quotedPhrases,
            excludedTerms,
            detectedLanguages,
            detectedStyles,
            detectedColors,
            detectedMediaTypes,
            coreTerms,
            subjectTerms,
            exactPhrase,
            gluedPhrase,
            expandedTerms: [...expandedSet],
            aliasSource
        };
    }

    async expandQueryWithGemini(rawQuery, embeddingEngine) {
        const key = String(rawQuery || '').trim().toLowerCase();
        if (!key) return [];
        if (this.geminiQueryExpandCache.has(key)) return this.geminiQueryExpandCache.get(key);
        const ai = embeddingEngine?.getGenAI ? embeddingEngine.getGenAI() : null;
        if (!ai) return [];
        try {
            const resp = await ai.models.generateContent({
                model: 'gemini-3.1-flash-lite',
                contents: `Expand this Instagram search query into visual objects, editing styles, and multilingual keywords (EN + AR). Query: "${rawQuery}". Return JSON: {"keywords":["k1","k2"],"styles":["s1"],"objects":["o1"]}`,
                config: { responseMimeType: 'application/json' }
            });
            const parsed = JSON.parse(resp?.text || '{}');
            const merged = [
                ...(parsed.keywords || []),
                ...(parsed.styles || []),
                ...(parsed.objects || [])
            ].map(x => this._norm(String(x))).filter(x => x.length >= 2).slice(0, 10);
            this.geminiQueryExpandCache.set(key, merged);
            return merged;
        } catch (_) {
            return [];
        }
    }

    // ------------------------------------------------------------------------
    // 5. Field-Isolated Word-Boundary & Phrase Matchers (Zero Substring Leakage)
    // ------------------------------------------------------------------------
    _wordMatchesTerm(w, term) {
        if (w === term) return 1.0;
        if (term.length >= 4) {
            if (w === term + 's' || w === term + 'es' || (term.endsWith('s') && w === term.slice(0, -1)) || w === term + 'ing' || w === term + 'ed') {
                return 0.90;
            }
        }
        if (term.length >= 5 && w.startsWith(term) && w.length <= term.length + 4) {
            return 0.82;
        }
        return 0;
    }

    _matchTermInField(fieldWordSet, fieldNorm, term) {
        if (!fieldNorm || !term) return 0;
        if (term.length === 1) return fieldNorm.includes(term) ? 1.0 : 0;
        if (!fieldWordSet || fieldWordSet.size === 0) return 0;
        if (fieldWordSet.has(term)) return 1.0;
        if (term.length >= 4) {
            if (fieldWordSet.has(term + 's') || fieldWordSet.has(term + 'es') || (term.endsWith('s') && fieldWordSet.has(term.slice(0, -1))) || fieldWordSet.has(term + 'ing') || fieldWordSet.has(term + 'ed')) {
                return 0.90;
            }
        }
        if (term.length >= 5 && fieldNorm.includes(term)) {
            for (const w of fieldWordSet) {
                if (w.startsWith(term) && w.length <= term.length + 4) return 0.82;
            }
        }
        return 0;
    }

    _matchPhraseInField(fieldNorm, fieldWords, fieldWordSet, phrase, gluedPhrase, terms) {
        if (!fieldNorm) return null;
        if (phrase && fieldNorm.includes(phrase) && (` ${fieldNorm} `).includes(` ${phrase} `)) {
            return { kind: 'exact', strength: 1.0 };
        }
        if (gluedPhrase && gluedPhrase.length >= 5 && fieldWordSet && fieldWordSet.has(gluedPhrase)) {
            return { kind: 'exact_compound', strength: 0.96 };
        }
        if (Array.isArray(terms) && terms.length >= 2 && terms.length <= 4 && Array.isArray(fieldWords) && fieldWords.length >= terms.length) {
            for (let t = 0; t < terms.length; t++) {
                if (!this._matchTermInField(fieldWordSet, fieldNorm, terms[t])) return null;
            }
            const posLists = [];
            for (let t = 0; t < terms.length; t++) {
                const term = terms[t];
                const list = [];
                for (let i = 0; i < fieldWords.length; i++) {
                    if (this._wordMatchesTerm(fieldWords[i], term) > 0) list.push(i);
                }
                if (list.length === 0) return null;
                posLists.push(list);
            }
            const maxSpan = terms.length + 2;
            const idxs = new Array(posLists.length).fill(0);
            while (true) {
                let minPos = Infinity;
                let maxPos = -1;
                let minList = 0;
                for (let k = 0; k < posLists.length; k++) {
                    const p = posLists[k][idxs[k]];
                    if (p < minPos) {
                        minPos = p;
                        minList = k;
                    }
                    if (p > maxPos) maxPos = p;
                }
                if ((maxPos - minPos + 1) <= maxSpan) {
                    return { kind: 'proximity', strength: 0.88 };
                }
                idxs[minList]++;
                if (idxs[minList] >= posLists[minList].length) break;
            }
        }
        return null;
    }

    // ------------------------------------------------------------------------
    // 6. Video Timestamp Extractor (FFmpeg / Forensic / Vision / Captions)
    // ------------------------------------------------------------------------
    _extractItemTimestamps(item, prof, searchTerms = []) {
        const moments = [];
        const seenSec = new Set();
        const addMoment = (sec, label, source) => {
            const cleanSec = Math.max(0, Math.round(Number(sec) || 0));
            const cleanLabel = String(label || '').trim().slice(0, 72);
            if (!cleanLabel || seenSec.has(`${cleanSec}:${source}`)) return;
            seenSec.add(`${cleanSec}:${source}`);
            moments.push({ sec: cleanSec, timeLabel: this._fmtSec(cleanSec), label: cleanLabel, source });
        };

        if (prof.vis?.keyframeMoments && prof.vis.keyframeMoments.length > 0) {
            for (const m of prof.vis.keyframeMoments) {
                addMoment(m.sec, m.label, 'vision');
            }
        }

        const an = prof.an;
        if (an) {
            if (an.visual_hook) addMoment(0, `Visual Hook: ${an.visual_hook}`, 'forensic');
            if (an.verbal_or_text_hook) addMoment(1, `Opening Line: ${an.verbal_or_text_hook}`, 'forensic');
            const segs = an.transcript?.segments;
            if (Array.isArray(segs)) {
                for (const seg of segs) {
                    const txt = String(seg.text || '');
                    const hit = searchTerms.some(t => t.length >= 3 && txt.toLowerCase().includes(t));
                    if (hit) addMoment(seg.startSec || 0, `Speech: "${txt.slice(0, 55)}"`, 'transcript');
                }
            }
        }
        const localTr = localMediaAiService.getTranscript(item.id);
        if (Array.isArray(localTr?.segments)) {
            for (const seg of localTr.segments) {
                const txt = String(seg.text || '');
                const hit = searchTerms.some(t => t.length >= 3 && txt.toLowerCase().includes(t));
                if (hit) addMoment(seg.startSec || 0, `Whisper: "${txt.slice(0, 55)}"`, 'transcript');
            }
        }

        const rawText = `${item.caption || ''}\n${item.userNotes || ''}`;
        for (const m of rawText.matchAll(/\b(\d{1,2}):([0-5]\d)\b(?:\s*[-–—:]?\s*([^\n]{3,42}))?/g)) {
            const sec = Number(m[1]) * 60 + Number(m[2]);
            if (sec <= 600) {
                addMoment(sec, m[3] ? m[3].trim() : `Timestamp ${m[1]}:${m[2]}`, 'caption');
            }
        }

        moments.sort((a, b) => a.sec - b.sec);
        return moments.slice(0, 5);
    }

    _fmtSec(sec) {
        const s = Math.max(0, Math.round(Number(sec) || 0));
        return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    }

    _computeFastSemScoreMap(queryText, items, scopedItems, embeddingEngine) {
        if (!embeddingEngine?.vectorizeTextLocal || !embeddingEngine?.embeddings) return null;
        const embMap = embeddingEngine.embeddings;
        const firstVec = embMap.values().next().value;
        const dim = firstVec?.length || 256;

        // Build/reuse flat Float32Array cache for full vault scans (cuts 273ms -> ~15ms)
        const cacheKey = `${items.length}|${embMap.size}|${dim}`;
        if (this._flatVecCache.key !== cacheKey) {
            const N = items.length;
            const flat = new Float32Array(N * dim);
            const sids = new Array(N);
            const sidSet = new Map();
            for (let i = 0; i < N; i++) {
                const it = items[i];
                if (!it || !it.id) continue;
                const sid = typeof it.id === 'string' ? it.id : String(it.id);
                sids[i] = sid;
                sidSet.set(sid, i);
                let v = embMap.get(sid);
                if (!v && embeddingEngine.embedItem) v = embeddingEngine.embedItem(it);
                if (v && v.length === dim) flat.set(v, i * dim);
            }
            this._flatVecCache = { key: cacheKey, dim, count: N, flat, sids, sidSet };
        }

        const qVec = embeddingEngine.vectorizeTextLocal(queryText);
        if (!qVec || qVec.length !== dim) return null;
        const flat = this._flatVecCache.flat;
        const sids = this._flatVecCache.sids;
        const topVec = [];

        if (scopedItems.length === items.length && dim === 256) {
            const count = this._flatVecCache.count;
            for (let i = 0; i < count; i++) {
                if (!sids[i]) continue;
                const off = i * 256;
                let s0 = 0, s1 = 0, s2 = 0, s3 = 0;
                for (let d = 0; d < 256; d += 4) {
                    const idx = off + d;
                    s0 += qVec[d] * flat[idx];
                    s1 += qVec[d + 1] * flat[idx + 1];
                    s2 += qVec[d + 2] * flat[idx + 2];
                    s3 += qVec[d + 3] * flat[idx + 3];
                }
                const dot = s0 + s1 + s2 + s3;
                if (dot >= 0.34) {
                    topVec.push({ sid: sids[i], sScore: Math.min(96, Math.round(dot * 100)) });
                }
            }
        } else {
            const sidSet = this._flatVecCache.sidSet;
            for (let i = 0; i < scopedItems.length; i++) {
                const it = scopedItems[i];
                if (!it || !it.id) continue;
                const sid = typeof it.id === 'string' ? it.id : String(it.id);
                const slot = sidSet.get(sid);
                if (slot !== undefined) {
                    const off = slot * dim;
                    let dot = 0;
                    for (let d = 0; d < dim; d++) dot += qVec[d] * flat[off + d];
                    if (dot >= 0.34) topVec.push({ sid, sScore: Math.min(96, Math.round(dot * 100)) });
                } else {
                    let v = embMap.get(sid);
                    if (!v && embeddingEngine.embedItem) v = embeddingEngine.embedItem(it);
                    if (v && v.length === dim) {
                        let dot = 0;
                        for (let d = 0; d < dim; d++) dot += qVec[d] * v[d];
                        if (dot >= 0.34) topVec.push({ sid, sScore: Math.min(96, Math.round(dot * 100)) });
                    }
                }
            }
        }

        if (topVec.length === 0) return null;
        topVec.sort((a, b) => b.sScore - a.sScore);
        const semScoreMap = new Map();
        const semCap = Math.min(400, topVec.length);
        for (let i = 0; i < semCap; i++) semScoreMap.set(topVec[i].sid, topVec[i].sScore);
        return semScoreMap;
    }

    // ------------------------------------------------------------------------
    // 7. HyperSearch v3 Multi-Stage Executor (Exact-Phrase-First + RRF + Color + Neural)
    // ------------------------------------------------------------------------
    async executeSuperSearch(params = {}) {
        const startTime = Date.now();
        const {
            query = '',
            searchType = 'semantic',
            filters = [],
            collectionId = null,
            sortBy = 'relevance',
            limit = 500,
            minAccuracy = 0,
            languageFilter = 'all',
            styleFilter = 'all',
            matchMode = 'smart',
            thumbDir = null,
            useLocalColor = true,
            useLocalNeural = true,
            layers = {},
            aiQueryExpand = false,
            items = [],
            collections = [],
            analysesMap = {},
            embeddingEngine = null,
            findCachedVideoFile = null,
            findCachedThumbFile = null
        } = params;

        const VALID_TYPES = new Set(['semantic', 'text', 'image', 'audio', 'style', 'language']);
        const normalizedSearchType = VALID_TYPES.has(String(searchType || '').toLowerCase())
            ? String(searchType).toLowerCase()
            : 'semantic';

        const activeLayers = {
            text: layers.text !== false,
            vision: layers.vision !== false,
            style: layers.style !== false,
            audio: layers.audio !== false,
            metadata: layers.metadata !== false,
            semantic: layers.semantic !== false,
            color: layers.color !== false && useLocalColor !== false,
            neural: layers.neural !== false && useLocalNeural !== false
        };

        const rawQuery = String(query || '').trim();
        const parsedIntent = this.parseSmartQuery(rawQuery);
        if (aiQueryExpand && rawQuery && parsedIntent.coreTerms.length > 0) {
            const aiTerms = await this.expandQueryWithGemini(rawQuery, embeddingEngine);
            const set = new Set([...parsedIntent.expandedTerms, ...aiTerms]);
            parsedIntent.expandedTerms = [...set];
        }

        let scopedItems = items;
        if (collectionId && collectionId !== 'all') {
            const colIds = String(collectionId).split(',').map(s => s.trim()).filter(Boolean);
            scopedItems = items.filter(it => {
                const cids = (it.collectionIds || []).map(String);
                const cols = (it.collections || []).map(c => String(c?.id || c));
                return colIds.some(cid => cids.includes(cid) || cols.includes(cid));
            });
        }

        this._ensureCorpusStats(items, analysesMap, embeddingEngine);
        const avgDocLen = this._corpusStats.avgDocLen || 18;

        const langTargets = new Set(parsedIntent.detectedLanguages);
        if (languageFilter && languageFilter !== 'all') langTargets.add(String(languageFilter).toLowerCase());

        const styleTargets = new Set(parsedIntent.detectedStyles);
        if (styleFilter && styleFilter !== 'all') styleTargets.add(String(styleFilter).toLowerCase());

        const isPureFilterQuery = parsedIntent.coreTerms.length === 0 && (langTargets.size > 0 || styleTargets.size > 0);
        const searchLimit = Math.min(Math.max(1, Number(limit) || 500), 1000);
        const effectiveMatchMode = ['smart', 'all_terms', 'exact_only'].includes(String(matchMode)) ? String(matchMode) : 'smart';

        // Pure local vector cosine scan using cached flat Float32Array (~15ms across 15,793 items)
        let semScoreMap = null;
        if (
            activeLayers.semantic &&
            embeddingEngine?.vectorizeTextLocal &&
            embeddingEngine?.embeddings &&
            (normalizedSearchType === 'semantic' || normalizedSearchType === 'style') &&
            parsedIntent.expandedTerms.length > 0
        ) {
            semScoreMap = this._computeFastSemScoreMap(
                parsedIntent.coreTerms.join(' ') || rawQuery,
                items,
                scopedItems,
                embeddingEngine
            );
        }

        const searchTermsForScoring = parsedIntent.expandedTerms;
        const coreTerms = parsedIntent.coreTerms;
        const coreTermSet = new Set(coreTerms);
        const subjectTermSet = new Set(parsedIntent.subjectTerms);
        const idfByTerm = new Map();
        for (const t of searchTermsForScoring) idfByTerm.set(t, this._idf(t));

        const phraseStr = parsedIntent.exactPhrase;
        const gluedStr = parsedIntent.gluedPhrase;
        const hasMultiTerms = coreTerms.length >= 2;
        const hasQuotedPhrases = parsedIntent.quotedPhrases.length > 0;

        // Pre-pass: Stage 1 (Isolated BM25F + Exact Phrase / Glued / Proximity + Metadata + Semantic)
        const candidatesById = new Map();
        const subjectMatchedItems = [];

        const isExcluded = (prof) => {
            if (!parsedIntent.excludedTerms.length) return false;
            for (const ex of parsedIntent.excludedTerms) {
                if (
                    this._matchTermInField(prof.captionWordSet, prof.captionNorm, ex) > 0 ||
                    this._matchTermInField(prof.tagsSet, prof.tagsJoined, ex) > 0 ||
                    this._matchTermInField(prof.visionWordSet, prof.visionNorm, ex) > 0 ||
                    this._matchTermInField(prof.colsWordSet, prof.colsNorm, ex) > 0 ||
                    this._matchTermInField(prof.userWordSet, prof.userNorm, ex) > 0
                ) {
                    return true;
                }
            }
            return false;
        };

        for (let i = 0; i < scopedItems.length; i++) {
            const item = scopedItems[i];
            if (!item || !item.id) continue;
            const sid = String(item.id);
            const prof = this.getItemSearchProfile(item, analysesMap, embeddingEngine);
            if (!prof) continue;

            if (languageFilter && languageFilter !== 'all') {
                if (!prof.detectedLanguages.includes(String(languageFilter).toLowerCase())) continue;
            }
            if (styleFilter && styleFilter !== 'all') {
                if (!prof.matchedStyles.includes(String(styleFilter).toLowerCase())) continue;
            }
            if (isExcluded(prof)) continue;

            let reasons = null;
            let termMatches = null;
            let bm25Score = 0;
            let visionMetaScore = 0;
            let langStyleScore = 0;
            let bestPhraseHit = null;
            let quotedAllMatched = true;
            let hasNonVectorHit = false;

            const recordReason = (signal, icon, label, snippet, weight) => {
                if (signal !== 'vector') hasNonVectorHit = true;
                if (!reasons) reasons = [];
                reasons.push({ signal, icon, label, snippet, weight: Math.round(weight) });
            };

            const recordTermHit = (term, via, weight, detail, isAlias = false) => {
                const canonical = parsedIntent.aliasSource.get(term) || term;
                if (isAlias || parsedIntent.aliasSource.has(term)) isAlias = true;
                if (!termMatches) termMatches = new Map();
                const prev = termMatches.get(canonical);
                if (!prev || weight > prev.weight || (prev.isAlias && !isAlias)) {
                    termMatches.set(canonical, { term: canonical, via, weight, detail, isAlias });
                }
            };

            // Language Signal
            if (langTargets.size > 0) {
                const matchedLangs = [...langTargets].filter(lt => prof.detectedLanguages.includes(lt));
                if (matchedLangs.length > 0) {
                    const langDef = LANGUAGE_DEFINITIONS.find(l => l.id === matchedLangs[0]);
                    langStyleScore += 58;
                    recordReason('language', langDef?.flag || '🌍', `Detected ${langDef?.name || matchedLangs[0]}`, () => `${item.caption || ''} ${item.ocrText || ''} ${prof.vis?.visibleText || ''}`.trim() || `@${item.username}`, 58);
                } else if (isPureFilterQuery && styleTargets.size === 0) {
                    continue;
                }
            }

            // Editing Style Signal
            if (activeLayers.style && styleTargets.size > 0) {
                const styleHits = [...styleTargets].filter(st => prof.matchedStyles.includes(st));
                if (styleHits.length > 0) {
                    const stObj = EDITING_STYLE_LEXICON.find(s => s.id === styleHits[0]);
                    langStyleScore += 52;
                    recordReason('style', stObj?.icon || '🎬', `Editing Style: ${stObj?.name || styleHits[0]}`, prof.forensicNorm || prof.captionNorm, 52);
                } else if (isPureFilterQuery && langTargets.size === 0) {
                    continue;
                }
            }

            // Quoted Phrase verification (exact or glued)
            if (hasQuotedPhrases) {
                for (const qp of parsedIntent.quotedPhrases) {
                    const qpGlued = qp.replace(/\s+/g, '');
                    const hit =
                        this._matchPhraseInField(prof.captionNorm, prof.captionWords, prof.captionWordSet, qp, qpGlued, null) ||
                        this._matchPhraseInField(prof.tagsJoined, prof.tagsWords, prof.tagsSet, qp, qpGlued, null) ||
                        this._matchPhraseInField(prof.visionNorm, prof.visionWords, prof.visionWordSet, qp, qpGlued, null) ||
                        this._matchPhraseInField(prof.ocrNorm, prof.ocrWords, prof.ocrWordSet, qp, qpGlued, null) ||
                        this._matchPhraseInField(prof.notesNorm, prof.notesWords, prof.notesWordSet, qp, qpGlued, null) ||
                        this._matchPhraseInField(prof.forensicNorm, prof.forensicWords, prof.forensicWordSet, qp, qpGlued, null) ||
                        this._matchPhraseInField(prof.colsNorm, prof.colsWords, prof.colsWordSet, qp, qpGlued, null);
                    if (!hit) {
                        quotedAllMatched = false;
                        break;
                    }
                }
            }

            // Per-term Field-Isolated BM25F scoring (normalized by doc length)
            const lenNorm = 1 / (0.65 + 0.35 * Math.min(3, (prof.docLen || 10) / avgDocLen));

            for (let tIdx = 0; tIdx < searchTermsForScoring.length; tIdx++) {
                const term = searchTermsForScoring[tIdx];
                // O(1) fast-path skip: if term (or plural stem) cannot exist in any field of this item, skip all 9 fields
                if (term.length >= 2 && !prof.wordSet.has(term)) {
                    const hasStemOrSub =
                        (term.length >= 4 && (
                            prof.wordSet.has(term + 's') ||
                            prof.wordSet.has(term + 'es') ||
                            (term.endsWith('s') && prof.wordSet.has(term.slice(0, -1))) ||
                            prof.wordSet.has(term + 'ing') ||
                            prof.wordSet.has(term + 'ed')
                        )) ||
                        (term.length >= 5 && prof.allTextNorm.includes(term));
                    if (!hasStemOrSub) continue;
                }

                const isCore = coreTermSet.has(term);
                const mult = isCore ? 1.0 : 0.65;
                const idf = idfByTerm.get(term) || 1.0;

                if (activeLayers.vision && (normalizedSearchType === 'semantic' || normalizedSearchType === 'image' || normalizedSearchType === 'style')) {
                    const vHit = this._matchTermInField(prof.visionWordSet, prof.visionNorm, term);
                    if (vHit > 0) {
                        const w = 32 * vHit * mult * idf;
                        visionMetaScore += w;
                        bm25Score += w * 0.7;
                        recordTermHit(term, 'vision', w, `Vision: ${term}`, !isCore);
                        recordReason('vision', '👁️', 'Vision Object & Scene', () => prof.vis ? `Objects/Scene: ${(prof.vis.objects || []).slice(0, 4).join(', ') || prof.vis.scene}` : 'Visual Match', w);
                    }
                    const fHit = this._matchTermInField(prof.forensicWordSet, prof.forensicNorm, term);
                    if (fHit > 0) {
                        const w = 28 * fHit * mult * idf;
                        visionMetaScore += w * 0.8;
                        bm25Score += w * 0.7;
                        recordTermHit(term, 'forensic', w, `Forensic: ${term}`, !isCore);
                        recordReason('forensic', '⚡', 'AI Video Forensics', prof.an?.visual_hook || prof.an?.genre || prof.forensicNorm, w);
                    }
                    const oHit = this._matchTermInField(prof.ocrWordSet, prof.ocrNorm, term);
                    if (oHit > 0) {
                        const w = 26 * oHit * mult * idf;
                        bm25Score += w;
                        recordTermHit(term, 'ocr', w, `OCR: ${term}`, !isCore);
                        recordReason('ocr', '📝', 'On-Screen Frame Text (OCR)', item.ocrText, w);
                    }
                }

                if (activeLayers.text && (normalizedSearchType === 'semantic' || normalizedSearchType === 'text' || normalizedSearchType === 'language' || normalizedSearchType === 'style')) {
                    const uHit = this._matchTermInField(prof.userWordSet, prof.userNorm, term);
                    if (uHit > 0) {
                        const w = 28 * uHit * mult * idf;
                        bm25Score += w;
                        recordTermHit(term, 'creator', w, `@${item.username}`, !isCore);
                        recordReason('creator', '👤', 'Creator Profile Match', `@${item.username} (${item.fullName || ''})`, w);
                    }
                    const tHit = this._matchTermInField(prof.tagsSet, prof.tagsJoined, term);
                    if (tHit > 0) {
                        const w = 24 * tHit * mult * idf * lenNorm;
                        bm25Score += w;
                        recordTermHit(term, 'hashtag', w, `#${term}`, !isCore);
                        recordReason('hashtag', '#️⃣', 'Hashtag Match', `#${term}`, w);
                    }
                    const cHit = this._matchTermInField(prof.captionWordSet, prof.captionNorm, term);
                    if (cHit > 0) {
                        const w = 22 * cHit * mult * idf * lenNorm;
                        bm25Score += w;
                        recordTermHit(term, 'caption', w, `Caption: ${term}`, !isCore);
                        recordReason('caption', '💬', 'Caption Match', item.caption, w);
                    }
                    const nHit = this._matchTermInField(prof.notesWordSet, prof.notesNorm, term);
                    if (nHit > 0) {
                        const w = 22 * nHit * mult * idf;
                        bm25Score += w;
                        recordTermHit(term, 'notes', w, `Note: ${term}`, !isCore);
                        recordReason('notes', '📓', 'Personal Director Notes', item.userNotes, w);
                    }
                }

                if (activeLayers.metadata) {
                    const colHit = this._matchTermInField(prof.colsWordSet, prof.colsNorm, term);
                    if (colHit > 0) {
                        const w = 20 * colHit * mult * idf;
                        bm25Score += w;
                        recordTermHit(term, 'collection', w, `Folder: ${(item.collectionNames || []).slice(0, 2).join(', ')}`, !isCore);
                        recordReason('collection', '📁', 'Collection Folder', () => (item.collectionNames || []).join(', '), w);
                    }
                }

                if (activeLayers.audio && (normalizedSearchType === 'semantic' || normalizedSearchType === 'audio')) {
                    const aHit = this._matchTermInField(prof.audioWordSet, prof.audioNorm, term);
                    if (aHit > 0) {
                        const w = 26 * aHit * mult * idf;
                        bm25Score += w;
                        recordTermHit(term, 'audio', w, `Audio: ${term}`, !isCore);
                        recordReason('audio', '🎵', 'Audio / Transcript Match', item.audioInfo?.title || item.audioTranscript || prof.audioNorm, w);
                    }
                }

                // Image mode caption/folder context ONLY if exact word in that field
                if (normalizedSearchType === 'image') {
                    const capImg = this._matchTermInField(prof.captionWordSet, prof.captionNorm, term);
                    const colImg = this._matchTermInField(prof.colsWordSet, prof.colsNorm, term);
                    if ((capImg > 0 || colImg > 0) && !(termMatches && termMatches.has(parsedIntent.aliasSource.get(term) || term))) {
                        const w = 16 * Math.max(capImg, colImg) * mult;
                        bm25Score += w;
                        recordTermHit(term, 'caption', w, `Caption: ${term}`, !isCore);
                        recordReason('caption', '🖼️', 'Visual Context Caption', item.caption || '', w);
                    }
                }
            }

            // Multi-word Exact Phrase / Glued Hashtag / Proximity Match (only when >=2 terms or glued hashtag hits)
            if (hasMultiTerms && ((termMatches && termMatches.size >= 2) || (gluedStr && prof.wordSet.has(gluedStr)))) {
                const tryFieldPhrase = (fieldNorm, fieldWords, fieldWordSet, fieldLabel, bonusWeight) => {
                    const h = this._matchPhraseInField(fieldNorm, fieldWords, fieldWordSet, phraseStr, gluedStr, coreTerms);
                    if (h && (!bestPhraseHit || h.strength > bestPhraseHit.strength)) {
                        bestPhraseHit = { ...h, field: fieldLabel, bonus: bonusWeight * h.strength };
                    }
                };
                if (activeLayers.vision && (normalizedSearchType === 'semantic' || normalizedSearchType === 'image' || normalizedSearchType === 'style')) {
                    tryFieldPhrase(prof.visionNorm, prof.visionWords, prof.visionWordSet, 'Vision Scene', 58);
                    tryFieldPhrase(prof.ocrNorm, prof.ocrWords, prof.ocrWordSet, 'On-Screen OCR', 54);
                    tryFieldPhrase(prof.forensicNorm, prof.forensicWords, prof.forensicWordSet, 'AI Forensics', 54);
                }
                if (activeLayers.text && normalizedSearchType !== 'audio') {
                    tryFieldPhrase(prof.tagsJoined, prof.tagsWords, prof.tagsSet, 'Hashtag', 56);
                    tryFieldPhrase(prof.captionNorm, prof.captionWords, prof.captionWordSet, 'Caption', 56);
                    tryFieldPhrase(prof.notesNorm, prof.notesWords, prof.notesWordSet, 'Personal Notes', 52);
                }
                if (activeLayers.metadata) {
                    tryFieldPhrase(prof.colsNorm, prof.colsWords, prof.colsWordSet, 'Collection', 48);
                }
                if (bestPhraseHit) {
                    bm25Score += bestPhraseHit.bonus;
                    const phLabel = bestPhraseHit.kind === 'exact'
                        ? `Exact Phrase "${phraseStr}"`
                        : (bestPhraseHit.kind === 'exact_compound' ? `Exact Hashtag #${gluedStr}` : `Phrase Proximity (${bestPhraseHit.field})`);
                    recordReason('phrase', '🎯', phLabel, `${bestPhraseHit.field} exact match`, bestPhraseHit.bonus);
                }
            }

            // Semantic vector score (isolated as vector-only unless backed by concrete hits)
            let semScore = 0;
            if (semScoreMap && semScoreMap.has(sid)) {
                const sScore = semScoreMap.get(sid);
                if (hasNonVectorHit || sScore >= 46) {
                    semScore = sScore;
                    const vecWeight = Math.round(sScore * 0.35);
                    if (vecWeight >= 14) {
                        recordReason('vector', '🧠', 'Semantic Concept Vector', `EmbeddingGemma 2 match (${sScore}% raw similarity)`, vecWeight);
                    }
                }
            }

            if (hasNonVectorHit || semScore > 0) {
                if (!reasons) reasons = [];
                if (!termMatches) termMatches = new Map();
                const cand = {
                    item,
                    prof,
                    sid,
                    reasons,
                    termMatches,
                    bm25Score,
                    visionMetaScore,
                    langStyleScore,
                    semScore,
                    colorScore: 0,
                    visualColorMatch: null,
                    neuralScore: 0,
                    neuralClipPct: 0,
                    bestPhraseHit,
                    quotedAllMatched,
                    hasNonVectorHit
                };
                candidatesById.set(sid, cand);

                // Track subject-matched items for on-the-fly visual color grounding
                if (subjectTermSet.size > 0) {
                    for (const st of subjectTermSet) {
                        if (termMatches.has(st)) {
                            subjectMatchedItems.push(cand);
                            break;
                        }
                    }
                }
            }
        }

        // Stage 2: On-the-Fly Local Visual Color Grounding (Skin-Safe HSV)
        if (parsedIntent.detectedColors.length > 0 && activeLayers.color && activeLayers.vision) {
            if (thumbDir) {
                if (subjectMatchedItems.length > 0) {
                    subjectMatchedItems.sort((a, b) => b.bm25Score - a.bm25Score);
                    await localVisualColorEngine.analyzeCandidatesOnDemand(
                        subjectMatchedItems.slice(0, 36).map(c => c.item),
                        thumbDir,
                        36
                    );
                } else {
                    const fallbackToAnalyze = [];
                    for (const c of candidatesById.values()) fallbackToAnalyze.push(c.item);
                    if (fallbackToAnalyze.length === 0) {
                        for (let i = 0; i < scopedItems.length && fallbackToAnalyze.length < 36; i++) {
                            fallbackToAnalyze.push(scopedItems[i]);
                        }
                    }
                    await localVisualColorEngine.analyzeCandidatesOnDemand(fallbackToAnalyze.slice(0, 36), thumbDir, 36);
                }
            }

            // Evaluate existing candidates for color grounding
            for (const cand of candidatesById.values()) {
                for (const cid of parsedIntent.detectedColors) {
                    const colorRes = localVisualColorEngine.getColorMatchScore(cand.sid, cid);
                    const visColorHit = cand.prof.vis?.colors?.some(vc => {
                        const canon = localVisualColorEngine.COLOR_ALIAS_MAP.get(this._norm(String(vc)));
                        return canon === cid;
                    });
                    if (colorRes.matched || visColorHit) {
                        const effScore = Math.max(colorRes.score || 0, visColorHit ? 0.85 : 0);
                        cand.colorScore = Math.max(cand.colorScore, effScore);
                        cand.visualColorMatch = {
                            colorId: cid,
                            fgPct: colorRes.fgPct || (visColorHit ? 25 : 0),
                            fullPct: colorRes.fullPct || (visColorHit ? 20 : 0),
                            weighted: colorRes.weighted || (visColorHit ? 23 : 0),
                            source: visColorHit ? 'gemini_vision' : 'local_hsv'
                        };
                        cand.hasNonVectorHit = true;

                        // Find original color query token (e.g., 'red') to satisfy term coverage
                        for (const ct of coreTerms) {
                            if (localVisualColorEngine.COLOR_ALIAS_MAP.get(ct) === cid) {
                                const prev = cand.termMatches.get(ct);
                                const detail = colorRes.matched ? `${colorRes.fgPct}% FG ${cid}` : `Vision ${cid}`;
                                const weight = 32 * effScore;
                                if (!prev || prev.via === 'collection' || weight > prev.weight) {
                                    cand.termMatches.set(ct, {
                                        term: ct,
                                        via: 'visual_color',
                                        weight: Math.max(weight, prev?.weight || 0),
                                        detail,
                                        isAlias: false
                                    });
                                }
                            }
                        }
                        cand.reasons.push({
                            signal: 'color',
                            icon: '🎨',
                            label: 'Visual Color Grounding',
                            snippet: colorRes.matched
                                ? `${colorRes.fgPct}% foreground ${cid} pixels (skin-filtered)`
                                : `Gemini Vision color: ${cid}`,
                            weight: Math.round(32 * effScore)
                        });
                    }
                }
            }

            // Include pre-indexed visual color items that had no Stage 1 text hit
            const preIndexedHits = [];
            for (let i = 0; i < scopedItems.length; i++) {
                const it = scopedItems[i];
                if (!it || !it.id) continue;
                const sid = String(it.id);
                if (candidatesById.has(sid)) continue;
                const rec = localVisualColorEngine.getColorRecord(sid);
                if (!rec) continue;
                for (const cid of parsedIntent.detectedColors) {
                    const cr = localVisualColorEngine.getColorMatchScore(sid, cid);
                    if (cr.matched && (subjectTermSet.size === 0 || cr.score >= 0.45)) {
                        preIndexedHits.push({ item: it, sid, cid, cr });
                        break;
                    }
                }
            }
            preIndexedHits.sort((a, b) => b.cr.score - a.cr.score);
            const capExtra = subjectTermSet.size > 0 ? 40 : 300;
            for (let i = 0; i < Math.min(capExtra, preIndexedHits.length); i++) {
                const { item, sid, cid, cr } = preIndexedHits[i];
                const prof = this.getItemSearchProfile(item, analysesMap, embeddingEngine);
                if (!prof || isExcluded(prof)) continue;
                if (languageFilter && languageFilter !== 'all' && !prof.detectedLanguages.includes(String(languageFilter).toLowerCase())) continue;
                if (styleFilter && styleFilter !== 'all' && !prof.matchedStyles.includes(String(styleFilter).toLowerCase())) continue;

                const termMatches = new Map();
                for (const ct of coreTerms) {
                    if (localVisualColorEngine.COLOR_ALIAS_MAP.get(ct) === cid) {
                        termMatches.set(ct, {
                            term: ct,
                            via: 'visual_color',
                            weight: 30 * cr.score,
                            detail: `${cr.fgPct}% FG ${cid}`,
                            isAlias: false
                        });
                    }
                }
                candidatesById.set(sid, {
                    item,
                    prof,
                    sid,
                    reasons: [{
                        signal: 'color',
                        icon: '🎨',
                        label: 'Visual Color Grounding',
                        snippet: `${cr.fgPct}% foreground ${cid} pixels`,
                        weight: Math.round(30 * cr.score)
                    }],
                    termMatches,
                    bm25Score: 0,
                    visionMetaScore: 0,
                    langStyleScore: 0,
                    semScore: 0,
                    colorScore: cr.score,
                    visualColorMatch: { colorId: cid, fgPct: cr.fgPct, fullPct: cr.fullPct, weighted: cr.weighted, source: 'local_hsv' },
                    neuralScore: 0,
                    neuralClipPct: 0,
                    bestPhraseHit: null,
                    quotedAllMatched: !hasQuotedPhrases,
                    hasNonVectorHit: true
                });
            }
        }

        // Stage 3: Local Offline Neural CLIP / SigLIP 2 Fusion (runs in 0ms if unindexed)
        if (!isPureFilterQuery && activeLayers.neural && activeLayers.vision && localNeuralSearch.hasIndexedVectors()) {
            let allowedSet = null;
            if (scopedItems.length < items.length) {
                allowedSet = new Set(scopedItems.map(it => String(it?.id || '')));
            }
            const neuralMap = await localNeuralSearch.searchByText(phraseStr || rawQuery, allowedSet, 300);
            if (neuralMap && neuralMap.size > 0) {
                const itemLookup = new Map();
                for (const it of scopedItems) {
                    if (it && it.id) itemLookup.set(String(it.id), it);
                }
                for (const [nsid, nval] of neuralMap.entries()) {
                    let cand = candidatesById.get(nsid);
                    if (!cand) {
                        const it = itemLookup.get(nsid);
                        if (!it) continue;
                        const prof = this.getItemSearchProfile(it, analysesMap, embeddingEngine);
                        if (!prof || isExcluded(prof)) continue;
                        if (languageFilter && languageFilter !== 'all' && !prof.detectedLanguages.includes(String(languageFilter).toLowerCase())) continue;
                        if (styleFilter && styleFilter !== 'all' && !prof.matchedStyles.includes(String(styleFilter).toLowerCase())) continue;

                        cand = {
                            item: it,
                            prof,
                            sid: nsid,
                            reasons: [],
                            termMatches: new Map(),
                            bm25Score: 0,
                            visionMetaScore: 0,
                            langStyleScore: 0,
                            semScore: 0,
                            colorScore: 0,
                            visualColorMatch: null,
                            neuralScore: 0,
                            neuralClipPct: 0,
                            bestPhraseHit: null,
                            quotedAllMatched: !hasQuotedPhrases,
                            hasNonVectorHit: true
                        };
                        candidatesById.set(nsid, cand);
                    }
                    cand.neuralScore = nval.rawCos;
                    cand.neuralClipPct = nval.calibratedPct;
                    cand.hasNonVectorHit = true;
                    cand.reasons.push({
                        signal: 'neural',
                        icon: '🧠',
                        label: `Local Neural Vision (${localNeuralSearch.modelProfile === 'siglip2-b16' ? 'SigLIP 2' : 'CLIP'})`,
                        snippet: `Zero-shot visual-text similarity ${nval.calibratedPct}%`,
                        weight: Math.round(nval.calibratedPct * 0.45)
                    });
                }
            }
        }

        // Stage 4: Strict 6-Tier Classification & Match Mode Filtering
        const candidateList = [];
        for (const cand of candidatesById.values()) {
            const matchedCoreCount = cand.termMatches.size;
            const allCoreMatched = coreTerms.length > 0 && coreTerms.every(t => cand.termMatches.has(t));
            const exactCoreCount = [...cand.termMatches.values()].filter(v => !v.isAlias).length;
            const hasSubjectMatch = parsedIntent.subjectTerms.some(st => cand.termMatches.has(st));
            const hasVisionObjMatch = [...cand.termMatches.values()].some(v => v.via === 'vision' || v.via === 'forensic');
            const highNeural = cand.neuralClipPct >= 58 && (
                parsedIntent.detectedColors.length === 0 ||
                cand.colorScore > 0 ||
                cand.neuralClipPct >= 74
            );

            let tierRank = 6;
            if (isPureFilterQuery || coreTerms.length <= 1) {
                const onlyExactCore = coreTerms.length === 1 && cand.termMatches.has(coreTerms[0]) && !cand.termMatches.get(coreTerms[0]).isAlias && cand.termMatches.get(coreTerms[0]).via !== 'visual_color';
                if ((isPureFilterQuery && cand.langStyleScore > 0) || onlyExactCore || hasVisionObjMatch) {
                    tierRank = 1;
                } else if (matchedCoreCount >= 1 || cand.colorScore > 0) {
                    tierRank = 2;
                } else if (cand.neuralClipPct >= 45) {
                    tierRank = 3;
                } else if (cand.langStyleScore > 0) {
                    tierRank = 4;
                } else {
                    tierRank = 6;
                }
            } else {
                // Multi-term query: Exact Phrase -> All Terms + Visual -> Visual AI -> Primary Subject -> Partial/Modifier -> Semantic
                if (cand.bestPhraseHit && (!hasQuotedPhrases || cand.quotedAllMatched)) {
                    tierRank = 1;
                } else if (allCoreMatched && (!hasQuotedPhrases || cand.quotedAllMatched)) {
                    tierRank = 2;
                } else if (highNeural || (cand.visionMetaScore >= 32 && matchedCoreCount >= 2) || (coreTerms.length >= 3 && exactCoreCount >= 2)) {
                    tierRank = 3;
                } else if (hasSubjectMatch || (parsedIntent.subjectTerms.length === 0 && matchedCoreCount >= 1)) {
                    tierRank = 4;
                } else if (matchedCoreCount >= 1 || cand.colorScore > 0) {
                    tierRank = 5;
                } else {
                    tierRank = 6;
                }
            }

            if (effectiveMatchMode === 'exact_only') {
                if (tierRank !== 1 || (hasQuotedPhrases && !cand.quotedAllMatched)) continue;
            } else if (effectiveMatchMode === 'all_terms') {
                if (tierRank > 3) continue;
            }

            cand.tierRank = tierRank;
            candidateList.push(cand);
        }

        // Stage 5: Reciprocal Rank Fusion (RRF) & Strictly Bounded Tier Accuracy %
        const computeRrfRankMap = (getter) => {
            const ranked = [];
            for (let i = 0; i < candidateList.length; i++) {
                const v = getter(candidateList[i]);
                if (v > 0) ranked.push({ idx: i, v });
            }
            ranked.sort((a, b) => b.v - a.v);
            const pos = new Float32Array(candidateList.length);
            for (let r = 0; r < ranked.length; r++) {
                pos[ranked[r].idx] = 1 / (60 + r + 1);
            }
            return pos;
        };

        const rrfBm25 = computeRrfRankMap(c => c.bm25Score + c.langStyleScore);
        const rrfColor = computeRrfRankMap(c => c.colorScore);
        const rrfNeural = computeRrfRankMap(c => c.neuralScore);
        const rrfVision = computeRrfRankMap(c => c.visionMetaScore);
        const rrfSem = computeRrfRankMap(c => c.semScore);

        const maxPossibleRrf = (1.35 + 1.0 + 1.15 + 1.1 + 0.55) / 61;
        const filtered = [];

        for (let i = 0; i < candidateList.length; i++) {
            const cand = candidateList[i];
            const rrfScore =
                1.35 * rrfBm25[i] +
                1.00 * rrfColor[i] +
                1.15 * rrfNeural[i] +
                1.10 * rrfVision[i] +
                0.55 * rrfSem[i];
            const rrfNorm = Math.min(1, rrfScore / maxPossibleRrf);

            const tierDef = TIER_DEFINITIONS[cand.tierRank] || TIER_DEFINITIONS[6];
            let accuracyPct;

            if (coreTerms.length <= 1 || isPureFilterQuery) {
                // Single-term & NL count queries: scale across [74..99] for Tier 1 so high-signal matches reach 95-99%
                if (cand.tierRank === 1) {
                    const strength = Math.min(1, (cand.bm25Score + cand.visionMetaScore + cand.langStyleScore) / 48);
                    const eng = Math.min(0.15, Math.log10((Number(cand.item.views || cand.item.likes || 0)) + 1) * 0.025);
                    accuracyPct = Math.round(74 + 25 * Math.min(1, 0.55 * strength + 0.40 * rrfNorm + eng));
                } else {
                    const span = tierDef.bandMax - tierDef.bandMin;
                    accuracyPct = Math.round(tierDef.bandMin + span * Math.min(1, 0.7 * rrfNorm + 0.3 * Math.min(1, cand.colorScore)));
                }
            } else {
                const span = tierDef.bandMax - tierDef.bandMin;
                const signalBonus =
                    cand.tierRank === 1 ? (cand.bestPhraseHit?.strength === 1.0 ? 0.55 : (cand.bestPhraseHit?.strength === 0.96 ? 0.42 : 0.25)) :
                    cand.tierRank === 2 ? Math.min(0.65, 0.35 + 0.35 * cand.colorScore + (cand.visionMetaScore > 0 ? 0.2 : 0)) :
                    cand.tierRank === 3 ? Math.min(0.85, (cand.neuralClipPct || 60) / 100) :
                    Math.min(0.75, (cand.bm25Score + cand.colorScore * 30) / 45);
                const engBoost = Math.min(0.12, Math.log10((Number(cand.item.views || cand.item.likes || 0)) + 1) * 0.018);
                const mix = Math.min(1, 0.50 * rrfNorm + 0.42 * signalBonus + engBoost);
                accuracyPct = Math.round(tierDef.bandMin + span * mix);
            }

            accuracyPct = Math.max(tierDef.bandMin, Math.min(99, accuracyPct));
            if (minAccuracy > 0 && accuracyPct < Number(minAccuracy)) continue;

            cand.accuracyPct = accuracyPct;
            cand.rrfScore = Number(rrfScore.toFixed(5));
            cand.tierDef = tierDef;
            filtered.push(cand);
        }

        // Standard chip / object filters cleanly on lightweight refs
        let postFiltered = filtered;
        let filterArray = [];
        if (Array.isArray(filters)) {
            filterArray = filters;
        } else if (filters && typeof filters === 'object') {
            if (filters.type && filters.type !== 'all') filterArray.push(`type:${filters.type}`);
            if (filters.dateFrom) filterArray.push(`dateFrom:${filters.dateFrom}`);
            if (filters.dateTo) filterArray.push(`dateTo:${filters.dateTo}`);
        }

        for (const filter of filterArray) {
            if (filter === 'type:reel') {
                postFiltered = postFiltered.filter(e => e.item.type === 'reel' || e.item.isVideo);
            } else if (filter === 'type:post') {
                postFiltered = postFiltered.filter(e => e.item.type === 'post' || e.item.type === 'carousel');
            } else if (filter === 'type:carousel') {
                postFiltered = postFiltered.filter(e => e.item.type === 'carousel' || (Array.isArray(e.item.carouselMedia) && e.item.carouselMedia.length > 1));
            } else if (filter === 'has:audio') {
                postFiltered = postFiltered.filter(e => e.item.hasAudio || e.item.audioInfo || e.item.type === 'audio' || e.item.type === 'reel');
            } else if (filter === 'has:cached' && findCachedVideoFile && findCachedThumbFile) {
                postFiltered = postFiltered.filter(e => Boolean(findCachedVideoFile(String(e.item.id || '')) || findCachedThumbFile(String(e.item.id || ''))));
            } else if (filter === 'has:analyzed') {
                postFiltered = postFiltered.filter(e => Boolean(e.prof.an));
            } else if (filter === 'high:likes') {
                const avgL = postFiltered.reduce((s, x) => s + Number(x.item.likes || 0), 0) / (postFiltered.length || 1);
                postFiltered = postFiltered.filter(e => Number(e.item.likes || 0) >= avgL);
            } else if (filter === 'high:views') {
                const avgV = postFiltered.reduce((s, x) => s + Number(x.item.views || 0), 0) / (postFiltered.length || 1);
                postFiltered = postFiltered.filter(e => Number(e.item.views || 0) >= avgV);
            } else if (filter.startsWith('dateFrom:')) {
                const df = new Date(filter.split(':')[1]);
                postFiltered = postFiltered.filter(e => new Date(e.item.savedAt || e.item.postedAt) >= df);
            } else if (filter.startsWith('dateTo:')) {
                const dt = new Date(filter.split(':')[1]);
                postFiltered = postFiltered.filter(e => new Date(e.item.savedAt || e.item.postedAt) <= dt);
            }
        }

        // Strict Exact-Phrase-First Sorting
        if (sortBy === 'views') {
            postFiltered.sort((a, b) => (Number(b.item.views || 0) - Number(a.item.views || 0)) || (a.tierRank - b.tierRank) || (b.accuracyPct - a.accuracyPct));
        } else if (sortBy === 'likes') {
            postFiltered.sort((a, b) => (Number(b.item.likes || 0) - Number(a.item.likes || 0)) || (a.tierRank - b.tierRank) || (b.accuracyPct - a.accuracyPct));
        } else if (sortBy === 'newest') {
            postFiltered.sort((a, b) => new Date(b.item.savedAt || b.item.postedAt || 0).getTime() - new Date(a.item.savedAt || a.item.postedAt || 0).getTime());
        } else if (sortBy === 'oldest') {
            postFiltered.sort((a, b) => new Date(a.item.savedAt || a.item.postedAt || 0).getTime() - new Date(b.item.savedAt || b.item.postedAt || 0).getTime());
        } else {
            postFiltered.sort((a, b) =>
                (a.tierRank - b.tierRank) ||
                (b.accuracyPct - a.accuracyPct) ||
                (b.rrfScore - a.rrfScore) ||
                (Number(b.item.views || 0) - Number(a.item.views || 0))
            );
        }

        // Breakdown & Exact Tier Counts across ALL matched items before slicing
        const breakdown = { reels: 0, posts: 0, carousels: 0, analyzed: 0, visionIndexed: 0 };
        const tierCounts = {
            exact_phrase: 0,
            all_terms_visual: 0,
            visual_neural: 0,
            primary_subject: 0,
            partial_modifier: 0,
            semantic_related: 0
        };
        const colDist = new Map();
        const creatorDist = new Map();
        const langDist = new Map();
        let totalViews = 0;
        let totalLikes = 0;
        let accSum = 0;

        for (let i = 0; i < postFiltered.length; i++) {
            const e = postFiltered[i];
            const it = e.item;
            const prof = e.prof;
            if (it.type === 'reel') breakdown.reels++;
            else if (it.type === 'carousel' || (Array.isArray(it.carouselMedia) && it.carouselMedia.length > 1)) breakdown.carousels++;
            else breakdown.posts++;
            if (prof.an) breakdown.analyzed++;
            if (prof.hasVis) breakdown.visionIndexed++;
            if (e.tierDef?.id) tierCounts[e.tierDef.id] = (tierCounts[e.tierDef.id] || 0) + 1;
            totalViews += Number(it.views || 0);
            totalLikes += Number(it.likes || 0);
            accSum += e.accuracyPct;

            if (it.username) creatorDist.set(it.username, (creatorDist.get(it.username) || 0) + 1);
            if (Array.isArray(it.collectionNames)) {
                for (let c = 0; c < it.collectionNames.length; c++) {
                    const cn = it.collectionNames[c];
                    if (cn) colDist.set(cn, (colDist.get(cn) || 0) + 1);
                }
            }
            for (let l = 0; l < prof.detectedLanguages.length; l++) {
                const lid = prof.detectedLanguages[l];
                langDist.set(lid, (langDist.get(lid) || 0) + 1);
            }
        }

        // Materialize explainability reasons, matched/missing term coverage, and timestamps ONLY on sliced items
        const topSlice = postFiltered.slice(0, searchLimit);
        const materializedResults = topSlice.map((e) => {
            const { item, prof, accuracyPct, reasons, termMatches, tierRank, tierDef, visualColorMatch, neuralClipPct, rrfScore } = e;
            const bestBySignal = new Map();
            for (const r of reasons) {
                const prev = bestBySignal.get(r.signal);
                if (!prev || r.weight > prev.weight) bestBySignal.set(r.signal, r);
            }
            const topReasons = [...bestBySignal.values()]
                .sort((a, b) => b.weight - a.weight)
                .slice(0, 4)
                .map(r => ({
                    signal: r.signal,
                    icon: r.icon,
                    label: r.label,
                    snippet: String((typeof r.snippet === 'function' ? r.snippet() : r.snippet) || '').slice(0, 95),
                    weight: r.weight
                }));

            const matchedTerms = [];
            const missingTerms = [];
            for (const t of coreTerms) {
                const m = termMatches.get(t);
                if (m) {
                    matchedTerms.push({ term: t, via: m.via, detail: m.detail });
                } else {
                    missingTerms.push(t);
                }
            }

            return {
                ...item,
                accuracyPct,
                relevanceScore: accuracyPct,
                tierRank,
                matchTier: tierDef.id,
                matchTierLabel: tierDef.label,
                matchTierIcon: tierDef.icon,
                matchedTerms,
                missingTerms,
                visualColorMatch,
                neuralClipPct,
                rrfScore,
                isAnalyzed: Boolean(prof.an),
                matchReasons: topReasons,
                matchedTimestamps: this._extractItemTimestamps(item, prof, searchTermsForScoring),
                detectedLanguages: prof.detectedLanguages,
                matchedStyles: prof.matchedStyles,
                visionMeta: prof.vis,
                dateInfo: {
                    savedAt: item.savedAt || '',
                    postedAt: item.postedAt || '',
                    durationSec: Number(item.videoDuration || item.duration || 0)
                }
            };
        });

        const totalMatches = postFiltered.length;
        const avgAccuracyPct = totalMatches > 0 ? Math.round(accSum / totalMatches) : 0;
        const subjectLabel = parsedIntent.detectedLanguages.length > 0
            ? LANGUAGE_DEFINITIONS.find(l => l.id === parsedIntent.detectedLanguages[0])?.name || parsedIntent.detectedLanguages[0]
            : (parsedIntent.coreTerms.join(' ') || rawQuery || 'Matching Saves');

        const queryAnswer = {
            isCountQuery: parsedIntent.isCountQuery,
            headline: parsedIntent.isCountQuery
                ? `You have ${totalMatches.toLocaleString()} saved "${subjectLabel}" item${totalMatches === 1 ? '' : 's'} in your vault`
                : `Found ${totalMatches.toLocaleString()} match${totalMatches === 1 ? '' : 'es'} for "${rawQuery || subjectLabel}"`,
            totalMatches,
            avgAccuracyPct,
            totalViews,
            totalLikes,
            breakdown,
            tierCounts,
            topCollections: [...colDist.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, count]) => ({ name, count })),
            topCreators: [...creatorDist.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([username, count]) => ({ username, count })),
            languageDistribution: Object.fromEntries(langDist.entries())
        };

        const matchedCollections = rawQuery && embeddingEngine?.searchCollections
            ? embeddingEngine.searchCollections(rawQuery, collections || [], 6)
            : [];

        return {
            query: rawQuery,
            searchType: normalizedSearchType,
            matchMode: effectiveMatchMode,
            collectionId: collectionId || 'all',
            sortBy,
            matchedCollections,
            results: materializedResults,
            totalResults: postFiltered.length,
            tierCounts,
            queryAnswer,
            parsedIntent: {
                ...parsedIntent,
                aliasSource: Object.fromEntries(parsedIntent.aliasSource.entries())
            },
            visionStats: {
                visionIndexedCount: this.visionIndex.size,
                visual64dCount: embeddingEngine?.visualEmbeddings?.size || 0,
                colorIndexedCount: localVisualColorEngine.colorIndex.size,
                neuralIndexedCount: localNeuralSearch.ids.length
            },
            searchTime: (Date.now() - startTime) / 1000
        };
    }
}

module.exports = new AISuperSearchEngine();
module.exports.AISuperSearchEngine = AISuperSearchEngine;
module.exports.LANGUAGE_DEFINITIONS = LANGUAGE_DEFINITIONS;
module.exports.EDITING_STYLE_LEXICON = EDITING_STYLE_LEXICON;
module.exports.TIER_DEFINITIONS = TIER_DEFINITIONS;
