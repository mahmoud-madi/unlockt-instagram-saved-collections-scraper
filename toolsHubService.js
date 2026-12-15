/**
 * Unlockt Tools Hub Service
 * Integrates 20+ specialized open-source engines for media extraction, OCR,
 * vector indexing, audio inspection, and NLP analytics.
 * Fully optimized for Windows 11 (Intel Core i7-10510U, 16GB RAM).
 */

const path = require('path');
const fs = require('fs');
const os = require('os');
const dns = require('dns').promises;
const net = require('net');
const { spawn, spawnSync } = require('child_process');

const STUDIO_OUTPUT_DIR = path.join(__dirname, 'downloads', 'studio');
const STUDIO_MANIFEST_FILE = path.join(STUDIO_OUTPUT_DIR, '.studio_manifest.json');

function ensureStudioDir() {
    if (!fs.existsSync(STUDIO_OUTPUT_DIR)) {
        fs.mkdirSync(STUDIO_OUTPUT_DIR, { recursive: true });
    }
    return STUDIO_OUTPUT_DIR;
}

function readStudioManifest() {
    try {
        ensureStudioDir();
        if (!fs.existsSync(STUDIO_MANIFEST_FILE)) return {};
        const parsed = JSON.parse(fs.readFileSync(STUDIO_MANIFEST_FILE, 'utf8'));
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (_) {
        return {};
    }
}

function writeStudioManifest(manifest) {
    try {
        ensureStudioDir();
        fs.writeFileSync(STUDIO_MANIFEST_FILE, JSON.stringify(manifest || {}, null, 2), 'utf8');
    } catch (_) {}
}

function recordStudioOutputMeta(filename, meta = {}) {
    if (!filename || !/^[a-zA-Z0-9._-]+$/.test(filename)) return null;
    const manifest = readStudioManifest();
    const prev = manifest[filename] && typeof manifest[filename] === 'object' ? manifest[filename] : {};
    const entry = {
        ...prev,
        filename,
        section: String(meta.section || prev.section || 'reelstudio').slice(0, 60),
        formatId: String(meta.formatId || prev.formatId || '').slice(0, 80),
        formatName: String(meta.formatName || prev.formatName || '').slice(0, 80),
        hookStyle: String(meta.hookStyle || prev.hookStyle || '').slice(0, 60),
        title: String(meta.title || prev.title || '').slice(0, 80),
        collectionName: String(meta.collectionName || prev.collectionName || '').slice(0, 80),
        fps: Number(meta.fps || prev.fps || 60),
        width: Number(meta.width || prev.width || 0),
        height: Number(meta.height || prev.height || 0),
        durationSec: Number(meta.durationSec || prev.durationSec || 0),
        hasAudio: Boolean(meta.hasAudio !== undefined ? meta.hasAudio : prev.hasAudio),
        sizeBytes: Number(meta.sizeBytes || prev.sizeBytes || 0),
        createdAt: String(meta.createdAt || prev.createdAt || new Date().toISOString())
    };
    manifest[filename] = entry;
    writeStudioManifest(manifest);
    return entry;
}

function deleteStudioOutputFile(filename) {
    const cleanName = String(filename || '');
    if (!/^[a-zA-Z0-9._-]+$/.test(cleanName)) {
        throw new Error('Invalid filename');
    }
    const studioDir = path.resolve(ensureStudioDir());
    const filePath = path.resolve(studioDir, cleanName);
    if (!filePath.startsWith(studioDir + path.sep)) {
        throw new Error('Invalid file path');
    }
    let deleted = false;
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        fs.unlinkSync(filePath);
        deleted = true;
    }
    const manifest = readStudioManifest();
    if (Object.prototype.hasOwnProperty.call(manifest, cleanName)) {
        delete manifest[cleanName];
        writeStudioManifest(manifest);
    }
    return { deleted, filename: cleanName };
}

let sharp = null;
try {
    sharp = require('sharp');
} catch (e) {
    console.warn('[ToolsHub] Sharp not available:', e.message);
}

// 1. Vector Database - LanceDB
let lancedb = null;
let lanceDbInstance = null;
let lanceTable = null;
try {
    lancedb = require('@lancedb/lancedb');
} catch (e) {
    console.warn('[ToolsHub] LanceDB not available:', e.message);
}

// 2. OCR - Tesseract.js
let tesseract = null;
try {
    tesseract = require('tesseract.js');
} catch (e) {
    console.warn('[ToolsHub] Tesseract.js not available:', e.message);
}

// 3. Fuzzy Search - Fuse.js
const Fuse = require('fuse.js');

// 4. Color Palette - ColorThief
let ColorThief = null;
try {
    ColorThief = require('colorthief');
} catch (e) {
    console.warn('[ToolsHub] ColorThief not available:', e.message);
}

// 5. Audio Inspection - Music-Metadata
let mm = null;
try {
    mm = require('music-metadata');
} catch (e) {
    console.warn('[ToolsHub] music-metadata not available:', e.message);
}

// 6. Sentiment Analysis
let Sentiment = null;
let sentimentAnalyzer = null;
try {
    Sentiment = require('sentiment');
    sentimentAnalyzer = new Sentiment();
} catch (e) {
    console.warn('[ToolsHub] Sentiment not available:', e.message);
}

// In-memory quick cache
const NodeCache = require('node-cache');
const toolsCache = new NodeCache({ stdTTL: 3600, checkperiod: 600 });

/**
 * Initialize LanceDB Vector Table
 */
async function initLanceDb(tableData = []) {
    if (!lancedb) return null;
    try {
        const dbPath = path.join(__dirname, 'data', 'lancedb');
        if (!fs.existsSync(dbPath)) fs.mkdirSync(dbPath, { recursive: true });

        lanceDbInstance = await lancedb.connect(dbPath);
        const tableNames = await lanceDbInstance.tableNames();

        if (tableNames.includes('reels_vectors')) {
            lanceTable = await lanceDbInstance.openTable('reels_vectors');
        } else if (tableData.length > 0) {
            lanceTable = await lanceDbInstance.createTable('reels_vectors', tableData, { mode: 'overwrite' });
        }
        return lanceTable;
    } catch (err) {
        console.error('[ToolsHub] LanceDB init error:', err.message);
        return null;
    }
}

/**
 * Preprocess an image with Sharp for sharper OCR legibility.
 */
async function preprocessImageForOcr(imagePath) {
    if (!sharp) return imagePath;
    try {
        return await sharp(imagePath)
            .resize({ width: 1200, withoutEnlargement: true })
            .grayscale()
            .normalize()
            .sharpen()
            .toBuffer();
    } catch (_) {
        return imagePath;
    }
}

async function recognizeImageText(imageInput) {
    const result = await tesseract.recognize(imageInput, 'eng+ara', {
        logger: () => {} // Silent
    });
    const words = (result?.data?.words || []).filter(
        w => (w.confidence || 0) >= 52 && /[\p{L}\p{N}]{2,}/u.test(w.text || '')
    );
    return words.length >= 2 ? words.map(w => w.text).join(' ').trim() : '';
}

/**
 * 1. OCR: Extract on-screen text from cover image, with Sharp preprocessing
 *    and FFmpeg multi-frame fallback if the cover frame has no overlay text.
 */
async function extractOnScreenText(imagePath, videoPath = null) {
    if (!tesseract) return '';
    const hasImg = Boolean(imagePath && fs.existsSync(imagePath));
    const hasVid = Boolean(videoPath && fs.existsSync(videoPath));
    if (!hasImg && !hasVid) return '';

    const imgStamp = hasImg ? fs.statSync(imagePath).mtimeMs : 0;
    const vidStamp = hasVid ? fs.statSync(videoPath).mtimeMs : 0;
    const cacheKey = `ocr_v2_${imagePath || ''}_${imgStamp}_${videoPath || ''}_${vidStamp}`;
    const cached = toolsCache.get(cacheKey);
    if (cached !== undefined) return cached;

    try {
        let text = '';
        if (hasImg) {
            const prepared = await preprocessImageForOcr(imagePath);
            text = await recognizeImageText(prepared);
        }

        if (!text && hasVid) {
            const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'unlockt_ocr_'));
            try {
                const lines = [];
                for (const [idx, sec] of [1.0, 2.5].entries()) {
                    const framePath = path.join(tmpDir, `f_${idx}.jpg`);
                    await spawnAsync('ffmpeg', [
                        '-ss', String(sec), '-i', videoPath,
                        '-vframes', '1', '-q:v', '2', '-y', framePath
                    ], 15000);
                    if (fs.existsSync(framePath)) {
                        const prepared = await preprocessImageForOcr(framePath);
                        const frameText = await recognizeImageText(prepared);
                        if (frameText && !lines.includes(frameText)) {
                            lines.push(frameText);
                        }
                    }
                }
                text = lines.join('\n').trim();
            } finally {
                fs.rmSync(tmpDir, { recursive: true, force: true });
            }
        }

        toolsCache.set(cacheKey, text);
        return text;
    } catch (err) {
        console.warn(`[ToolsHub] OCR error on ${imagePath || videoPath}:`, err.message);
        return '';
    }
}

function toRgbTriple(c) {
    if (Array.isArray(c)) {
        return [
            Math.max(0, Math.min(255, Math.round(Number(c[0]) || 0))),
            Math.max(0, Math.min(255, Math.round(Number(c[1]) || 0))),
            Math.max(0, Math.min(255, Math.round(Number(c[2]) || 0)))
        ];
    }
    if (c && typeof c === 'object') {
        return [
            Math.max(0, Math.min(255, Math.round(Number(c._r ?? c.r ?? 128)))),
            Math.max(0, Math.min(255, Math.round(Number(c._g ?? c.g ?? 128)))),
            Math.max(0, Math.min(255, Math.round(Number(c._b ?? c.b ?? 128))))
        ];
    }
    return [128, 128, 128];
}

function rgbToHex(r, g, b) {
    const toHex = (n) => Math.max(0, Math.min(255, Math.round(Number(n) || 0))).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * 2. Visual Palette: Extract dominant colors, HEX codes & brightness
 */
async function extractDominantColors(imagePath) {
    if (!ColorThief || !fs.existsSync(imagePath)) return null;
    try {
        const dominant = await ColorThief.getColor(imagePath);
        const rawPalette = await ColorThief.getPalette(imagePath, 5);
        const dominantRgb = toRgbTriple(dominant);
        const [r, g, b] = dominantRgb;
        const normPalette = Array.isArray(rawPalette) ? rawPalette.map(toRgbTriple) : [];
        const brightness = Math.round((r * 299 + g * 587 + b * 114) / 1000);
        const paletteHex = normPalette.map(([pr, pg, pb]) => rgbToHex(pr, pg, pb));
        return {
            dominantRgb,
            dominantHex: rgbToHex(r, g, b),
            palette: normPalette,
            paletteHex,
            brightness: brightness,
            mood: brightness > 150 ? 'bright_vibrant' : brightness < 80 ? 'moody_cinematic' : 'balanced'
        };
    } catch (err) {
        return null;
    }
}

const AR_POSITIVE_CUES = ['أفضل', 'افضل', 'مجاني', 'مجاناً', 'مذهل', 'سحر', 'نجاح', 'ربح', 'مبيعات', 'أقوى', 'اقوى', 'سهل', 'سريع', 'حصري', 'فرصة', 'ترند', 'مميز', 'احترافي', 'ذكي', 'فوري', 'مضمون', 'هدية'];
const AR_URGENCY_CUES = ['تحذير', 'احذر', 'خطير', 'غلط', 'توقف', 'لا تفوت', 'أخطاء', 'اخطاء', 'فشل', 'مشكلة', 'خسارة', 'نهاية', 'مستحيل', 'ممنوع'];
const HOOK_CURIOSITY_CUES = ['secret', 'secrets', 'mistake', 'mistakes', 'stop', 'never', 'why', 'how to', 'free', 'before', 'actually', 'truth', 'nobody', 'سر', 'لماذا', 'إزاي', 'ازاي', 'كيف', 'لو', 'تخيل', 'بدون', 'مجان'];
const SOCIAL_HYPE_POSITIVE_CUES = ['insane', 'crazy', 'sick', 'fire', 'goat', 'unreal', 'obsessed', 'mindblowing', 'masterpiece', 'clean', 'aesthetic', 'cinematic', 'luxury', 'viral'];
const SOCIAL_HYPE_SET = new Set(SOCIAL_HYPE_POSITIVE_CUES);

function normalizeArabicSimple(s) {
    return String(s || '').toLowerCase().replace(/[\u064B-\u065F\u0670]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
}

/**
 * 3. Sentiment, Bilingual Tone & Viral Hook Power Analyzer (EN + AR)
 */
function analyzeSentiment(text) {
    const raw = String(text || '').trim();
    if (!raw) {
        return {
            score: 0,
            comparative: 0,
            tone: 'neutral',
            positiveWords: [],
            negativeWords: [],
            hookPowerScore: 0,
            detectedLanguage: 'Unknown',
            wordCount: 0,
            hashtagsFound: [],
            hasCta: false
        };
    }

    const enRes = sentimentAnalyzer ? sentimentAnalyzer.analyze(raw) : { score: 0, comparative: 0, positive: [], negative: [], calculation: [] };
    const normAr = normalizeArabicSimple(raw);
    const arPosMatched = AR_POSITIVE_CUES.filter(w => normAr.includes(normalizeArabicSimple(w)));
    const arUrgMatched = AR_URGENCY_CUES.filter(w => normAr.includes(normalizeArabicSimple(w)));
    const hookCuesMatched = HOOK_CURIOSITY_CUES.filter(w => normAr.includes(normalizeArabicSimple(w)));

    const enPosList = [...(enRes.positive || [])];
    const enNegList = [];
    let hypeAdjustment = 0;

    // Neutralize AFINN negative scores on Reels hype slang ("insane", "crazy", "sick")
    const calcEntries = Array.isArray(enRes.calculation) ? enRes.calculation : [];
    const afinnNegWeights = new Map();
    for (const entry of calcEntries) {
        if (!entry || typeof entry !== 'object') continue;
        for (const [k, v] of Object.entries(entry)) {
            if (Number(v) < 0) afinnNegWeights.set(k.toLowerCase(), Math.abs(Number(v)));
        }
    }
    for (const nw of (enRes.negative || [])) {
        const lower = String(nw).toLowerCase();
        if (SOCIAL_HYPE_SET.has(lower)) {
            hypeAdjustment += (afinnNegWeights.get(lower) || 2) + 2;
            enPosList.push(lower);
        } else {
            enNegList.push(nw);
        }
    }

    const rawTokensLower = raw.toLowerCase().match(/[a-z]{3,}/g) || [];
    const extraHypeMatched = [];
    for (const tok of rawTokensLower) {
        if (SOCIAL_HYPE_SET.has(tok) && !enPosList.some(p => String(p).toLowerCase() === tok)) {
            enPosList.push(tok);
            extraHypeMatched.push(tok);
        }
    }
    hypeAdjustment += Math.min(6, extraHypeMatched.length * 2);
    if (/[\u{1F525}\u{1F92F}\u{1F4AF}\u{1F680}\u{1F451}\u26A1\u2728]/u.test(raw)) {
        hypeAdjustment += 1;
    }

    const totalScore = Number(enRes.score || 0) + hypeAdjustment + (arPosMatched.length * 2) - (arUrgMatched.length * 2);
    const words = raw.split(/\s+/).filter(Boolean);
    const wordCount = words.length;
    const comparative = wordCount > 0 ? totalScore / wordCount : 0;

    const arChars = (raw.match(/[\u0600-\u06FF]/g) || []).length;
    const enChars = (raw.match(/[a-zA-Z]/g) || []).length;
    const detectedLanguage = (arChars > 3 && enChars > 3) ? 'Mixed (AR + EN)' : (arChars >= enChars ? 'Arabic' : 'English');

    let tone = 'neutral';
    if (totalScore >= 2) tone = 'positive_inspirational';
    else if (totalScore <= -2) tone = 'urgent_provocative';
    else if (hookCuesMatched.length >= 2 || /\?|؟/.test(raw)) tone = 'curiosity_hook';

    const hashtagsFound = raw.match(/#[\p{L}\p{N}_]+/gu) || [];
    const hasCta = /\b(dm|comment|follow|save|share|link|whatsapp|bio)\b|ابعت|كومنت|تعليق|تابع|احفظ|شارك|البايو|واتساب/i.test(raw);
    const hasNumbers = /\d/.test(raw);
    const hasPunctuation = /[!?؟🔥⚡🚨💥✨]/u.test(raw);

    let hookPowerScore = 30;
    hookPowerScore += Math.min(25, hookCuesMatched.length * 9);
    hookPowerScore += Math.min(18, (arPosMatched.length + arUrgMatched.length + enPosList.length + enNegList.length) * 5);
    if (hasNumbers) hookPowerScore += 10;
    if (hasPunctuation) hookPowerScore += 8;
    if (hasCta) hookPowerScore += 9;
    hookPowerScore = Math.max(5, Math.min(99, hookPowerScore));

    return {
        score: totalScore,
        comparative,
        tone,
        positiveWords: [...new Set([...enPosList, ...arPosMatched])],
        negativeWords: [...new Set([...enNegList, ...arUrgMatched])],
        hookPowerScore,
        detectedLanguage,
        wordCount,
        hashtagsFound,
        hasCta,
        hookTriggers: hookCuesMatched
    };
}

/**
 * 4. Audio Quality & Duration: Inspect audio track
 */
async function inspectAudioStream(audioOrVideoPath) {
    if (!mm || !fs.existsSync(audioOrVideoPath)) return null;
    try {
        const metadata = await mm.parseFile(audioOrVideoPath, { duration: true });
        return {
            durationSeconds: Math.round(metadata.format.duration || 0),
            bitrate: metadata.format.bitrate,
            sampleRate: metadata.format.sampleRate,
            codec: metadata.format.codec,
            channels: metadata.format.numberOfChannels
        };
    } catch (err) {
        return null;
    }
}

/**
 * 5. Video Keyframes: Extract frames at 0.5s, 1.5s, 3.0s using FFmpeg
 */
function extractHookFrames(videoPath, outputDir, baseName = 'hook') {
    return new Promise((resolve) => {
        if (!fs.existsSync(videoPath)) return resolve([]);
        if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

        const frameTimes = [0.5, 1.5, 3.0];
        const extracted = [];
        let completed = 0;

        frameTimes.forEach((sec, idx) => {
            const outPath = path.join(outputDir, `${baseName}_frame_${idx + 1}.jpg`);
            const args = ['-ss', String(sec), '-i', videoPath, '-vframes', '1', '-q:v', '2', '-y', outPath];
            const proc = spawn('ffmpeg', args);

            proc.on('close', (code) => {
                if (code === 0 && fs.existsSync(outPath)) {
                    extracted.push(outPath);
                }
                completed++;
                if (completed === frameTimes.length) {
                    resolve(extracted);
                }
            });

            proc.on('error', () => {
                completed++;
                if (completed === frameTimes.length) resolve(extracted);
            });
        });
    });
}

let _cachedFuse = null;
let _cachedFuseCount = -1;
let _cachedFuseSourceRef = null;

/**
 * 6. Cached Fuzzy Search across 14,100+ items with typo tolerance
 */
function fuzzySearch(items, query, limit = 20, collectionId = null) {
    if (!Array.isArray(items) || items.length === 0) return [];
    let pool = items;
    const isScoped = Boolean(collectionId && collectionId !== 'all');
    if (isScoped) {
        const cid = String(collectionId);
        pool = items.filter(i =>
            (Array.isArray(i.collectionIds) && i.collectionIds.map(String).includes(cid)) ||
            (Array.isArray(i.collections) && i.collections.some(c => String(c.id) === cid))
        );
    }
    if (!query || !String(query).trim()) return pool.slice(0, limit);

    const fuseOpts = {
        keys: [
            { name: 'username', weight: 0.35 },
            { name: 'caption', weight: 0.35 },
            { name: 'hashtags', weight: 0.15 },
            { name: 'collectionNames', weight: 0.10 },
            { name: 'ocrText', weight: 0.05 }
        ],
        threshold: 0.38,
        ignoreLocation: true,
        includeScore: true
    };

    let fuseInstance;
    if (!isScoped) {
        if (!_cachedFuse || _cachedFuseCount !== items.length || _cachedFuseSourceRef !== items) {
            _cachedFuse = new Fuse(items, fuseOpts);
            _cachedFuseCount = items.length;
            _cachedFuseSourceRef = items;
        }
        fuseInstance = _cachedFuse;
    } else {
        fuseInstance = new Fuse(pool, fuseOpts);
    }

    return fuseInstance.search(String(query).trim()).slice(0, limit).map(res => ({
        ...res.item,
        fuzzyScore: Math.max(1, Math.min(100, Math.round((1 - (res.score || 0)) * 100)))
    }));
}

let _ffmpegAvailable = null;
function checkFfmpegSync() {
    if (_ffmpegAvailable !== null) return _ffmpegAvailable;
    try {
        const r = spawnSync('ffmpeg', ['-version'], { windowsHide: true, timeout: 3000 });
        _ffmpegAvailable = r.status === 0;
    } catch (_) {
        _ffmpegAvailable = false;
    }
    return _ffmpegAvailable;
}

const _pyModCache = {};
function checkPythonModuleSync(modName) {
    if (modName in _pyModCache) return _pyModCache[modName];
    try {
        const r = spawnSync('python', ['-c', `import ${modName}`], { windowsHide: true, timeout: 4000 });
        _pyModCache[modName] = r.status === 0;
    } catch (_) {
        _pyModCache[modName] = false;
    }
    return _pyModCache[modName];
}

function getEnginesStatus() {
    return {
        lancedb: Boolean(lancedb),
        tesseract: Boolean(tesseract),
        fuse: Boolean(Fuse),
        colorthief: Boolean(ColorThief),
        musicMetadata: Boolean(mm),
        sentiment: Boolean(sentimentAnalyzer),
        ffmpeg: checkFfmpegSync(),
        geminiApi: Boolean(process.env.GEMINI_API_KEY),
        sharp: Boolean(sharp),
        edgeTts: checkPythonModuleSync('edge_tts'),
        ytDlp: checkPythonModuleSync('yt_dlp'),
        galleryDl: checkPythonModuleSync('gallery_dl')
    };
}

/**
 * Helper to execute child commands safely without shell injection.
 */
function spawnAsync(cmd, args, timeoutMs = 120000) {
    return new Promise((resolve, reject) => {
        const proc = spawn(cmd, args, { windowsHide: true });
        let stdout = '';
        let stderr = '';
        const timer = setTimeout(() => {
            try { proc.kill('SIGKILL'); } catch (_) {}
            reject(new Error(`${cmd} timed out after ${Math.round(timeoutMs / 1000)}s`));
        }, timeoutMs);

        proc.stdout?.on('data', d => { stdout += d.toString(); });
        proc.stderr?.on('data', d => { stderr += d.toString(); });
        proc.on('close', code => {
            clearTimeout(timer);
            resolve({ code, stdout, stderr });
        });
        proc.on('error', err => {
            clearTimeout(timer);
            reject(err);
        });
    });
}

function sanitizeStudioStem(itemId) {
    const clean = String(itemId || 'media').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || 'media';
    return `${clean}_${Date.now()}`;
}

async function probeVideoDuration(videoPath) {
    try {
        const r = await spawnAsync('ffprobe', [
            '-v', 'quiet',
            '-show_entries', 'format=duration:stream=width,height',
            '-of', 'json',
            videoPath
        ], 15000);
        if (r.code === 0) {
            const parsed = JSON.parse(r.stdout || '{}');
            const durationSec = Math.max(0.5, parseFloat(parsed?.format?.duration) || 10);
            const vStream = (parsed?.streams || []).find(s => s.width && s.height) || {};
            return { durationSec, width: vStream.width || 720, height: vStream.height || 1280 };
        }
    } catch (_) {}
    return { durationSec: 10, width: 720, height: 1280 };
}

/**
 * Studio 1: Extract high-quality MP3 or WAV audio from cached MP4.
 */
async function extractAudioTrack(videoPath, itemId, format = 'mp3') {
    if (!videoPath || !fs.existsSync(videoPath)) {
        throw new Error('Video is not cached locally yet');
    }
    const fmt = String(format || 'mp3').toLowerCase() === 'wav' ? 'wav' : 'mp3';
    const dir = ensureStudioDir();
    const filename = `${sanitizeStudioStem(itemId)}_audio.${fmt}`;
    const outPath = path.join(dir, filename);

    const args = fmt === 'wav'
        ? ['-i', videoPath, '-vn', '-acodec', 'pcm_s16le', '-ar', '44100', '-ac', '2', '-y', outPath]
        : ['-i', videoPath, '-vn', '-acodec', 'libmp3lame', '-b:a', '192k', '-y', outPath];

    const res = await spawnAsync('ffmpeg', args, 90000);
    if (res.code !== 0 || !fs.existsSync(outPath)) {
        throw new Error('FFmpeg could not extract audio track (video may be silent)');
    }
    return { filename, format: fmt, sizeBytes: fs.statSync(outPath).size };
}

/**
 * Studio 2: Trim, re-time, mute, or WhatsApp-compress cached MP4.
 */
async function trimAndOptimizeVideo(videoPath, itemId, opts = {}) {
    if (!videoPath || !fs.existsSync(videoPath)) {
        throw new Error('Video is not cached locally yet');
    }
    const probe = await probeVideoDuration(videoPath);
    const startSec = Math.max(0, Number(opts.startSec) || 0);
    const rawEnd = opts.endSec !== undefined && opts.endSec !== '' && opts.endSec !== null ? Number(opts.endSec) : null;
    if (rawEnd !== null && (!Number.isFinite(rawEnd) || rawEnd <= startSec)) {
        throw new Error('End time must be greater than start time');
    }
    const endSec = rawEnd !== null ? Math.min(probe.durationSec + 1, rawEnd) : null;
    const muteAudio = Boolean(opts.muteAudio);
    const compressUnder10Mb = Boolean(opts.compressUnder10Mb);
    const speed = Math.min(2.0, Math.max(0.5, Number(opts.speed) || 1));

    const dir = ensureStudioDir();
    const filename = `${sanitizeStudioStem(itemId)}_edit.mp4`;
    const outPath = path.join(dir, filename);

    const args = [];
    if (startSec > 0) args.push('-ss', startSec.toFixed(2));
    args.push('-i', videoPath);
    if (endSec !== null) args.push('-t', (endSec - startSec).toFixed(2));

    const vFilters = [];
    if (Math.abs(speed - 1) > 0.01) {
        vFilters.push(`setpts=${(1 / speed).toFixed(4)}*PTS`);
    }
    if (compressUnder10Mb) {
        vFilters.push("scale='min(720,iw)':-2");
    }
    if (vFilters.length > 0) {
        args.push('-vf', vFilters.join(','));
    }

    if (muteAudio) {
        args.push('-an');
    } else if (Math.abs(speed - 1) > 0.01) {
        args.push('-af', `atempo=${speed.toFixed(2)}`);
    }

    args.push(
        '-c:v', 'libx264',
        '-crf', compressUnder10Mb ? '27' : '22',
        '-preset', 'fast',
        '-movflags', '+faststart'
    );
    if (!muteAudio) args.push('-c:a', 'aac', '-b:a', '128k');
    args.push('-y', outPath);

    const res = await spawnAsync('ffmpeg', args, 180000);
    if (res.code !== 0 || !fs.existsSync(outPath)) {
        throw new Error(`FFmpeg render failed: ${res.stderr.slice(-220)}`);
    }
    const effectiveDur = (endSec !== null ? endSec - startSec : Math.max(0.5, probe.durationSec - startSec)) / speed;
    return {
        filename,
        sizeBytes: fs.statSync(outPath).size,
        durationEstimate: Math.round(effectiveDur * 10) / 10
    };
}

/**
 * Studio 3: Extract HD frames + composite a 3-column Contact Sheet PNG via Sharp.
 */
async function generateStoryboardSheet(videoPath, itemId, opts = {}) {
    if (!videoPath || !fs.existsSync(videoPath)) {
        throw new Error('Video is not cached locally yet');
    }
    if (!sharp) {
        throw new Error('Sharp image compositor is unavailable');
    }
    const count = Math.min(12, Math.max(4, parseInt(opts.frameCount, 10) || 9));
    const probe = await probeVideoDuration(videoPath);
    const dur = Math.max(1, probe.durationSec);
    const dir = ensureStudioDir();
    const stem = sanitizeStudioStem(itemId);

    const frames = [];
    for (let i = 0; i < count; i++) {
        const ts = Math.min(Math.max(0.15, (dur * (i + 0.5)) / count), Math.max(0.2, dur - 0.1));
        const frameFile = `${stem}_frame_${i + 1}.jpg`;
        const framePath = path.join(dir, frameFile);
        await spawnAsync('ffmpeg', [
            '-ss', ts.toFixed(2),
            '-i', videoPath,
            '-vframes', '1',
            '-q:v', '2',
            '-y', framePath
        ], 20000);
        if (fs.existsSync(framePath)) {
            frames.push({ filename: frameFile, path: framePath, timestampSec: Math.round(ts * 10) / 10 });
        }
    }

    if (frames.length === 0) {
        throw new Error('Could not extract frames from video');
    }

    const cols = 3;
    const rows = Math.ceil(frames.length / cols);
    const tileW = 360;
    const isPortrait = probe.height >= probe.width;
    const tileH = isPortrait ? 560 : 270;
    const gap = 14;
    const canvasW = cols * tileW + (cols + 1) * gap;
    const canvasH = rows * tileH + (rows + 1) * gap;

    const composites = await Promise.all(frames.map(async (fr, idx) => {
        const buf = await sharp(fr.path)
            .resize(tileW, tileH, { fit: 'cover' })
            .toBuffer();
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        return {
            input: buf,
            left: gap + col * (tileW + gap),
            top: gap + row * (tileH + gap)
        };
    }));

    const contactSheetFile = `${stem}_storyboard.png`;
    const sheetPath = path.join(dir, contactSheetFile);
    await sharp({
        create: { width: canvasW, height: canvasH, channels: 4, background: { r: 10, g: 14, b: 26, alpha: 1 } }
    }).composite(composites).png({ compressionLevel: 7 }).toFile(sheetPath);

    return {
        contactSheetFile,
        frameCount: frames.length,
        frames: frames.map(f => ({ filename: f.filename, timestampSec: f.timestampSec }))
    };
}

const GEMINI_TTS_VOICES = ['Kore', 'Puck', 'Charon', 'Aoede', 'Fenrir', 'Leda', 'Orus', 'Zephyr'];
const GEMINI_TTS_STYLES = {
    natural: '',
    egyptian_ugc: 'Speak naturally in warm, authentic Egyptian Arabic creator tone: ',
    luxury_ad: 'Speak in a polished, confident, upscale luxury brand commercial tone: ',
    energetic_hook: 'Speak with punchy, upbeat viral social-media hook energy: ',
    calm_narration: 'Speak clearly in a calm, steady documentary narration tone: '
};

/**
 * Studio 4: Neural AI Voiceover & Auto-SRT via Gemini Native Multilingual TTS + FFmpeg.
 */
async function generateNeuralVoiceover({ text, voice = 'Kore', style = 'natural', rate = '1.0' } = {}) {
    const cleanText = String(text || '').trim();
    if (!cleanText) throw new Error('Script text is required');
    if (cleanText.length > 3000) throw new Error('Script text exceeds 3000 characters');

    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new Error('GEMINI_API_KEY is not configured');

    const safeVoice = GEMINI_TTS_VOICES.includes(String(voice || '')) ? String(voice) : 'Kore';
    const stylePrefix = GEMINI_TTS_STYLES[String(style || 'natural')] || '';
    const speedNum = Math.min(1.5, Math.max(0.75, Number(rate) || 1.0));
    const spokenPrompt = stylePrefix ? `${stylePrefix}\n${cleanText}` : cleanText;

    const models = ['gemini-2.5-flash-preview-tts', 'gemini-3.1-flash-tts-preview', 'gemini-2.5-pro-preview-tts'];
    let audioPart = null;
    let modelUsed = null;
    let lastErr = '';

    for (const model of models) {
        try {
            const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: AbortSignal.timeout(90000),
                body: JSON.stringify({
                    contents: [{ parts: [{ text: spokenPrompt }] }],
                    generationConfig: {
                        responseModalities: ['AUDIO'],
                        speechConfig: {
                            voiceConfig: {
                                prebuiltVoiceConfig: { voiceName: safeVoice }
                            }
                        }
                    }
                })
            });
            const json = await resp.json();
            const part = json?.candidates?.[0]?.content?.parts?.find(p => p?.inlineData?.data);
            if (resp.ok && part?.inlineData?.data) {
                audioPart = part.inlineData;
                modelUsed = model;
                break;
            }
            lastErr = json?.error?.message || `HTTP ${resp.status}`;
        } catch (err) {
            lastErr = err.message;
        }
    }

    if (!audioPart) {
        throw new Error(`Gemini TTS failed: ${lastErr || 'no audio returned'}`);
    }

    const rateMatch = String(audioPart.mimeType || '').match(/rate=(\d+)/i);
    const sampleRate = rateMatch ? Math.max(8000, parseInt(rateMatch[1], 10)) : 24000;
    const pcmBuffer = Buffer.from(audioPart.data, 'base64');
    if (pcmBuffer.length < 256) {
        throw new Error('Gemini TTS returned empty audio buffer');
    }

    const dir = ensureStudioDir();
    const stem = sanitizeStudioStem('voice');
    const mp3File = `${stem}.mp3`;
    const srtFile = `${stem}.srt`;
    const mp3Path = path.join(dir, mp3File);
    const srtPath = path.join(dir, srtFile);
    const tmpPcm = path.join(os.tmpdir(), `${stem}.pcm`);

    fs.writeFileSync(tmpPcm, pcmBuffer);
    try {
        const ffArgs = ['-f', 's16le', '-ar', String(sampleRate), '-ac', '1', '-i', tmpPcm];
        if (Math.abs(speedNum - 1.0) > 0.01) {
            ffArgs.push('-af', `atempo=${speedNum.toFixed(2)}`);
        }
        ffArgs.push('-acodec', 'libmp3lame', '-b:a', '192k', '-y', mp3Path);

        const enc = await spawnAsync('ffmpeg', ffArgs, 60000);
        if (enc.code !== 0 || !fs.existsSync(mp3Path)) {
            throw new Error(`FFmpeg MP3 encode failed: ${enc.stderr.slice(-200)}`);
        }

        const durationSeconds = Math.max(0.5, (pcmBuffer.length / (sampleRate * 2)) / speedNum);
        const chunks = cleanText
            .split(/(?<=[.!?؟\n])\s+/)
            .map(s => s.trim())
            .filter(Boolean);
        const lines = chunks.length > 0 ? chunks : [cleanText];
        const totalChars = Math.max(1, lines.reduce((sum, l) => sum + l.length, 0));

        let cursor = 0;
        const srtText = lines.map((line, idx) => {
            const sliceDur = idx === lines.length - 1
                ? Math.max(0.4, durationSeconds - cursor)
                : Math.max(0.4, (line.length / totalChars) * durationSeconds);
            const start = formatSrtTime(cursor);
            cursor = Math.min(durationSeconds, cursor + sliceDur);
            const end = formatSrtTime(idx === lines.length - 1 ? durationSeconds : cursor);
            return `${idx + 1}\n${start} --> ${end}\n${line}\n`;
        }).join('\n');

        fs.writeFileSync(srtPath, srtText, 'utf8');

        return {
            mp3File,
            srtFile,
            srtText,
            sizeBytes: fs.statSync(mp3Path).size,
            voice: safeVoice,
            modelUsed,
            durationSeconds: Math.round(durationSeconds * 10) / 10
        };
    } finally {
        try { fs.unlinkSync(tmpPcm); } catch (_) {}
    }
}

function formatSrtTime(sec) {
    const totalMs = Math.max(0, Math.round((Number(sec) || 0) * 1000));
    const h = String(Math.floor(totalMs / 3600000)).padStart(2, '0');
    const m = String(Math.floor((totalMs % 3600000) / 60000)).padStart(2, '0');
    const s = String(Math.floor((totalMs % 60000) / 1000)).padStart(2, '0');
    const ms = String(totalMs % 1000).padStart(3, '0');
    return `${h}:${m}:${s},${ms}`;
}

function formatVttTime(sec) {
    return formatSrtTime(sec).replace(',', '.');
}

/**
 * Studio 5: Audio Transcription & Optional Translation to SRT/VTT via FFmpeg + Gemini Audio.
 */
async function transcribeReelToSubtitles(videoPath, itemId, { translateTo = 'none' } = {}) {
    if (!videoPath || !fs.existsSync(videoPath)) {
        throw new Error('Video is not cached locally yet');
    }
    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new Error('GEMINI_API_KEY is not configured');

    const tmpMp3 = path.join(os.tmpdir(), `${sanitizeStudioStem(itemId)}_tx.mp3`);
    try {
        const enc = await spawnAsync('ffmpeg', [
            '-i', videoPath, '-vn', '-ac', '1', '-ar', '16000', '-b:a', '48k', '-y', tmpMp3
        ], 60000);
        if (enc.code !== 0 || !fs.existsSync(tmpMp3)) {
            throw new Error('Could not extract audio stream for transcription (reel may have no audio)');
        }
        const b64 = fs.readFileSync(tmpMp3).toString('base64');
        const translateNote = translateTo === 'ar-EG'
            ? 'Also translate the transcript into natural Egyptian Arabic in "translatedTranscript" and keep translated lines in each segment\'s "translatedText".'
            : translateTo === 'en'
                ? 'Also translate the transcript into natural English in "translatedTranscript" and keep translated lines in each segment\'s "translatedText".'
                : 'Set "translatedTranscript" to "".';

        const prompt = `Listen to this audio carefully and transcribe all spoken dialogue accurately into timestamped subtitle segments. ${translateNote} Return strict JSON: {"language":"English or Arabic or Mixed","transcript":"full verbatim text","translatedTranscript":"","segments":[{"startSec":0,"endSec":2.5,"text":"line","translatedText":""}]}`;

        const models = ['gemini-3-flash-preview', 'gemini-3.1-flash-lite'];
        let parsed = null;
        let modelUsed = null;
        let lastErr = '';
        for (const model of models) {
            try {
                const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    signal: AbortSignal.timeout(90000),
                    body: JSON.stringify({
                        contents: [{
                            parts: [
                                { text: prompt },
                                { inline_data: { mime_type: 'audio/mp3', data: b64 } }
                            ]
                        }],
                        generationConfig: { responseMimeType: 'application/json' }
                    })
                });
                const json = await resp.json();
                const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text;
                if (resp.ok && rawText) {
                    parsed = JSON.parse(rawText);
                    modelUsed = model;
                    break;
                }
                lastErr = json?.error?.message || `HTTP ${resp.status}`;
            } catch (err) {
                lastErr = err.message;
            }
        }
        if (!parsed) throw new Error(`Transcription failed: ${lastErr || 'no model succeeded'}`);

        const segments = Array.isArray(parsed.segments) && parsed.segments.length > 0
            ? parsed.segments
            : [{ startSec: 0, endSec: 5, text: parsed.transcript || '(No clear speech detected)', translatedText: parsed.translatedTranscript || '' }];

        const srtText = segments.map((seg, i) => {
            const start = formatSrtTime(seg.startSec);
            const end = formatSrtTime(Math.max(Number(seg.startSec) + 0.5, Number(seg.endSec) || Number(seg.startSec) + 2));
            const line = translateTo !== 'none' && seg.translatedText ? seg.translatedText : (seg.text || '');
            return `${i + 1}\n${start} --> ${end}\n${line.trim()}\n`;
        }).join('\n');

        const vttText = 'WEBVTT\n\n' + segments.map((seg) => {
            const start = formatVttTime(seg.startSec);
            const end = formatVttTime(Math.max(Number(seg.startSec) + 0.5, Number(seg.endSec) || Number(seg.startSec) + 2));
            const line = translateTo !== 'none' && seg.translatedText ? seg.translatedText : (seg.text || '');
            return `${start} --> ${end}\n${line.trim()}\n`;
        }).join('\n');

        const dir = ensureStudioDir();
        const stem = sanitizeStudioStem(itemId);
        const srtFile = `${stem}_subs.srt`;
        const vttFile = `${stem}_subs.vtt`;
        fs.writeFileSync(path.join(dir, srtFile), srtText, 'utf8');
        fs.writeFileSync(path.join(dir, vttFile), vttText, 'utf8');

        return {
            language: parsed.language || 'Auto',
            transcript: parsed.transcript || '',
            translatedTranscript: parsed.translatedTranscript || '',
            segments,
            srtFile,
            vttFile,
            srtText,
            vttText,
            modelUsed
        };
    } finally {
        try { fs.unlinkSync(tmpMp3); } catch (_) {}
    }
}

function isPrivateIpAddress(ip) {
    if (!ip) return true;
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80:')) {
        return true;
    }
    const v4 = lower.startsWith('::ffff:') ? lower.slice(7) : lower;
    const m = v4.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
    if (!m) return net.isIPv6(lower);
    const [a, b] = [Number(m[1]), Number(m[2])];
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

async function validatePublicMediaUrl(rawUrl) {
    let u;
    try {
        u = new URL(String(rawUrl || '').trim());
    } catch (_) {
        throw new Error('Invalid URL format');
    }
    if (!['http:', 'https:'].includes(u.protocol)) {
        throw new Error('Only http and https URLs are allowed');
    }
    const host = (u.hostname || '').toLowerCase();
    if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
        throw new Error('Local or internal hostnames are blocked');
    }
    if (net.isIP(host)) {
        if (isPrivateIpAddress(host)) throw new Error('Private IP addresses are blocked');
        return u;
    }
    try {
        const records = await dns.lookup(host, { all: true });
        if (records.some(r => isPrivateIpAddress(r.address))) {
            throw new Error('URL resolves to a private network address');
        }
    } catch (err) {
        if (err.message.includes('private') || err.message.includes('blocked')) throw err;
    }
    return u;
}

function writeTempNetscapeCookies(cookieHeader) {
    const tmpCookie = path.join(os.tmpdir(), `unlockt_cookies_${Date.now()}.txt`);
    const exp = Math.floor(Date.now() / 1000) + 86400;
    const lines = ['# Netscape HTTP Cookie File'];
    for (const part of String(cookieHeader || '').split(';')) {
        const eq = part.indexOf('=');
        if (eq <= 0) continue;
        const name = part.slice(0, eq).trim();
        const val = part.slice(eq + 1).trim();
        if (name && val) {
            lines.push(`.instagram.com\tTRUE\t/\tTRUE\t${exp}\t${name}\t${val}`);
        }
    }
    fs.writeFileSync(tmpCookie, lines.join('\n') + '\n', 'utf8');
    return tmpCookie;
}

/**
 * Studio 6: SSRF-safe Universal Media Downloader via python -m yt_dlp.
 */
async function downloadUniversalMedia(rawUrl, mode = 'mp4', igSession = null) {
    const u = await validatePublicMediaUrl(rawUrl);
    const fmtMode = String(mode || 'mp4').toLowerCase() === 'mp3' ? 'mp3' : 'mp4';
    const dir = ensureStudioDir();
    const stem = sanitizeStudioStem('dl');
    const outTemplate = path.join(dir, `${stem}_%(id)s.%(ext)s`);

    let cookieFile = null;
    try {
        const args = ['-m', 'yt_dlp', '--no-playlist', '--restrict-filenames', '-o', outTemplate];
        if (u.hostname.toLowerCase().includes('instagram.com') && igSession?.cookieHeader) {
            cookieFile = writeTempNetscapeCookies(igSession.cookieHeader);
            args.push('--cookies', cookieFile);
        }
        if (fmtMode === 'mp3') {
            args.push('-x', '--audio-format', 'mp3', '--audio-quality', '0');
        } else {
            args.push(
                '-f', 'bestvideo[height<=1080][ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best',
                '--merge-output-format', 'mp4'
            );
        }
        args.push(u.toString());

        const res = await spawnAsync('python', args, 180000);
        const created = fs.readdirSync(dir).find(f => f.startsWith(`${stem}_`) && !f.endsWith('.part'));
        if (res.code !== 0 || !created) {
            const errLine = (res.stderr || res.stdout || '').split(/\r?\n/).filter(Boolean).slice(-2).join(' ');
            throw new Error(errLine || 'yt-dlp could not download media from this URL');
        }
        const createdPath = path.join(dir, created);
        return {
            filename: created,
            sizeBytes: fs.statSync(createdPath).size,
            mediaType: fmtMode === 'mp3' ? 'audio' : 'video',
            url: u.toString()
        };
    } finally {
        if (cookieFile) {
            try { fs.unlinkSync(cookieFile); } catch (_) {}
        }
    }
}

function inferStudioDefaults(filename) {
    if (filename.startsWith('space3d_')) {
        return { section: 'space3d', formatName: '3D Space Cinema' };
    }
    if (filename.startsWith('reelstudio_')) {
        return { section: 'reelstudio', formatName: 'Reel Studio 9:16' };
    }
    return { section: 'toolshub', formatName: 'Super Tools Export' };
}

function listStudioOutputs() {
    const dir = ensureStudioDir();
    const manifest = readStudioManifest();
    return fs.readdirSync(dir)
        .filter(f => !f.startsWith('.'))
        .map(f => {
            const full = path.join(dir, f);
            const st = fs.statSync(full);
            if (!st.isFile()) return null;
            const meta = manifest[f] && typeof manifest[f] === 'object' ? manifest[f] : {};
            const inferred = inferStudioDefaults(f);
            const encoded = encodeURIComponent(f);
            return {
                filename: f,
                sizeBytes: st.size,
                mtimeMs: st.mtimeMs,
                ext: path.extname(f).toLowerCase(),
                section: meta.section || inferred.section,
                formatId: meta.formatId || '',
                formatName: meta.formatName || inferred.formatName,
                hookStyle: meta.hookStyle || '',
                title: meta.title || '',
                collectionName: meta.collectionName || '',
                fps: Number(meta.fps || 0),
                width: Number(meta.width || 0),
                height: Number(meta.height || 0),
                durationSec: Number(meta.durationSec || 0),
                hasAudio: Boolean(meta.hasAudio),
                createdAt: meta.createdAt || new Date(st.mtimeMs).toISOString(),
                fileUrl: `/api/tools/studio-file/${encoded}`,
                downloadUrl: `/api/tools/studio-file/${encoded}?download=1`
            };
        })
        .filter(Boolean)
        .sort((a, b) => b.mtimeMs - a.mtimeMs);
}

function cleanStudioOutputs() {
    const dir = ensureStudioDir();
    let removed = 0;
    for (const f of fs.readdirSync(dir)) {
        const p = path.join(dir, f);
        if (fs.statSync(p).isFile()) {
            fs.unlinkSync(p);
            removed++;
        }
    }
    writeStudioManifest({});
    return { removed };
}

/**
 * 7. Fallback Video Downloader via yt-dlp
 */
function downloadWithYtDlp(url, outputPath) {
    return new Promise((resolve, reject) => {
        const args = [
            '-m', 'yt_dlp',
            url,
            '-o', outputPath,
            '--no-playlist',
            '--format', 'bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best'
        ];
        const proc = spawn('python', args);

        proc.on('close', (code) => {
            if (code === 0 && fs.existsSync(outputPath)) {
                resolve({ success: true, path: outputPath });
            } else {
                resolve({ success: false, code });
            }
        });

        proc.on('error', (err) => {
            resolve({ success: false, error: err.message });
        });
    });
}

/**
 * Helper: probe stream info via ffprobe
 */
async function probeMediaStreams(filePath) {
    try {
        const res = await spawnAsync('ffprobe', [
            '-v', 'error',
            '-show_entries', 'stream=codec_type,codec_name,width,height,pix_fmt',
            '-show_entries', 'format=duration',
            '-of', 'json',
            filePath
        ], 15000);
        if (res.code !== 0 || !res.stdout) return { hasAudio: false, videoCodec: '', pixFmt: '', width: 0, height: 0, durationSec: 0 };
        const parsed = JSON.parse(res.stdout);
        const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
        const vStream = streams.find(s => s.codec_type === 'video') || {};
        const hasAudio = streams.some(s => s.codec_type === 'audio');
        const durationSec = Number(parsed.format?.duration || 0);
        return {
            hasAudio,
            videoCodec: vStream.codec_name || '',
            pixFmt: vStream.pix_fmt || '',
            width: Number(vStream.width || 0),
            height: Number(vStream.height || 0),
            durationSec: Number.isFinite(durationSec) ? Number(durationSec.toFixed(2)) : 0
        };
    } catch (_) {
        return { hasAudio: false, videoCodec: '', pixFmt: '', width: 0, height: 0, durationSec: 0 };
    }
}

/**
 * 8. Convert recorded 9:16 WebM buffer to Instagram-ready H.264 MP4
 */
async function convertWebmBufferToInstagramMp4(buffer, opts = {}) {
    if (!Buffer.isBuffer(buffer) || buffer.length < 1024) {
        throw new Error('Missing or invalid video recording buffer');
    }
    const dir = ensureStudioDir();
    const stem = sanitizeStudioStem(opts.stem || 'space3d_reel');
    const fps = Math.min(60, Math.max(24, Number(opts.fps) || 60));
    const tmpIn = path.join(os.tmpdir(), `${stem}_in.webm`);
    const outFilename = `${stem}_9x16.mp4`;
    const outPath = path.join(dir, outFilename);

    fs.writeFileSync(tmpIn, buffer);
    try {
        const inProbe = await probeMediaStreams(tmpIn);
        const args = [
            '-y', '-fflags', '+genpts', '-i', tmpIn,
            '-map', '0:v:0',
            '-c:v', 'libx264',
            '-pix_fmt', 'yuv420p',
            '-profile:v', 'high',
            '-level', '4.2',
            '-crf', '16',
            '-preset', 'fast',
            '-maxrate', '18M',
            '-bufsize', '36M',
            '-fps_mode', 'cfr',
            '-r', String(fps),
            '-color_range', 'tv',
            '-colorspace', 'bt709',
            '-color_primaries', 'bt709',
            '-color_trc', 'bt709',
            '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2:in_range=auto:out_range=tv:flags=lanczos,format=yuv420p'
        ];
        if (inProbe.hasAudio) {
            args.push(
                '-map', '0:a:0?',
                '-af', 'aresample=async=1:first_pts=0',
                '-c:a', 'aac',
                '-b:a', '192k',
                '-ar', '48000',
                '-ac', '2'
            );
        } else {
            args.push('-an');
        }
        args.push('-movflags', '+faststart', outPath);

        const res = await spawnAsync('ffmpeg', args, 240000);
        if (res.code !== 0 || !fs.existsSync(outPath)) {
            const errLines = (res.stderr || res.stdout || '').split(/\r?\n/).filter(Boolean).slice(-4).join(' ');
            throw new Error(errLines || `FFmpeg exited with code ${res.code}`);
        }
        const outProbe = await probeMediaStreams(outPath);
        const sizeBytes = fs.statSync(outPath).size;
        const createdAt = new Date().toISOString();
        const meta = recordStudioOutputMeta(outFilename, {
            section: opts.section || 'reelstudio',
            formatId: opts.formatId || '',
            formatName: opts.formatName || '',
            hookStyle: opts.hookStyle || '',
            title: opts.title || '',
            collectionName: opts.collectionName || '',
            fps,
            width: outProbe.width,
            height: outProbe.height,
            durationSec: outProbe.durationSec,
            hasAudio: outProbe.hasAudio,
            sizeBytes,
            createdAt
        }) || {};
        return {
            filename: outFilename,
            sizeBytes,
            fps,
            hasAudio: outProbe.hasAudio,
            videoCodec: outProbe.videoCodec,
            pixFmt: outProbe.pixFmt,
            width: outProbe.width,
            height: outProbe.height,
            durationSec: outProbe.durationSec,
            section: meta.section || opts.section || 'reelstudio',
            formatId: meta.formatId || '',
            formatName: meta.formatName || '',
            hookStyle: meta.hookStyle || '',
            title: meta.title || '',
            collectionName: meta.collectionName || '',
            createdAt
        };
    } finally {
        try { if (fs.existsSync(tmpIn)) fs.unlinkSync(tmpIn); } catch (_) {}
    }
}

module.exports = {
    STUDIO_OUTPUT_DIR,
    initLanceDb,
    extractOnScreenText,
    extractDominantColors,
    analyzeSentiment,
    inspectAudioStream,
    extractHookFrames,
    fuzzySearch,
    getEnginesStatus,
    downloadWithYtDlp,
    extractAudioTrack,
    trimAndOptimizeVideo,
    generateStoryboardSheet,
    generateNeuralVoiceover,
    transcribeReelToSubtitles,
    downloadUniversalMedia,
    listStudioOutputs,
    cleanStudioOutputs,
    deleteStudioOutputFile,
    recordStudioOutputMeta,
    convertWebmBufferToInstagramMp4
};
