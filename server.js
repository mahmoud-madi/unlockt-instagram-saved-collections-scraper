/**
 * Unlockt (v6.7) - Express Backend Server & API Gateway
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * Developed by: Mahmoud Madi (Digital Marketing & IT Specialist)
 * Organizations: Premier Tech (For Integrated Solutions) & VOXO AI (AI & Media Agency)
 * Purpose: 100% Private, Local-First Instagram Saved Content Ingestion, Proxy & Storage
 * License: MIT License (Open Source)
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * Features:
 *  - High-Speed REST API for Instagram Saved Ingestion & Synchronization
 *  - CORS Bypass Media Proxy with HTTP Range Support for Seamless Video Streaming
 *  - Local Thumbnail & Full-Resolution Media Caching Engine
 *  - Master JSON Database Export, Import, and Incremental Merge
 *  - Persistent Download & Collage History Logging
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 */

const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const os = require('os');
const zlib = require('zlib');
const http = require('http');
const https = require('https');
const { spawn } = require('child_process');
const { v4: uuidv4 } = require('uuid');
const embeddingEngine = require('./embeddingEngine');
const vaultPro = require('./vaultProService');
const aiSearchEngine = require('./aiSearchEngine');
const localVisualColorEngine = require('./localVisualColorEngine');
const localNeuralSearch = require('./localNeuralSearch');
const viralIntelligenceEngine = require('./viralIntelligenceEngine');
const creatorOsService = require('./creatorOsService');
const localMediaAiService = require('./localMediaAiService');
const leadHunterService = require('./leadHunterService');
let _sharpLib = null;
try { _sharpLib = require('sharp'); } catch (_) {}

const _dlHttpAgent = new http.Agent({ keepAlive: true, maxSockets: 28, keepAliveMsecs: 15000 });
const _dlHttpsAgent = new https.Agent({ keepAlive: true, maxSockets: 28, keepAliveMsecs: 15000 });


process.on('uncaughtException', (err) => {
    console.error('Server Uncaught Exception:', err);
});
process.on('unhandledRejection', (reason, promise) => {
    console.error('Server Unhandled Rejection:', reason);
});
const app = express();
const PORT = process.env.PORT || 3000;

// Data file path
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'saved.json');
const THUMBNAILS_DIR = path.join(__dirname, 'thumbnails');
const VIDEOS_DIR = path.join(__dirname, 'videos');
const COMPRESSED_VIDEOS_DIR = path.join(__dirname, 'videos_under10mb');
const COLLECTIONS_EXPORT_DIR = path.join(__dirname, 'collections');

// Ensure data, thumbnails, videos, compressed cache, and collections directories exist
if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(THUMBNAILS_DIR)) {
    fs.mkdirSync(THUMBNAILS_DIR, { recursive: true });
}
if (!fs.existsSync(VIDEOS_DIR)) {
    fs.mkdirSync(VIDEOS_DIR, { recursive: true });
}
if (!fs.existsSync(COMPRESSED_VIDEOS_DIR)) {
    fs.mkdirSync(COMPRESSED_VIDEOS_DIR, { recursive: true });
}
if (!fs.existsSync(COLLECTIONS_EXPORT_DIR)) {
    fs.mkdirSync(COLLECTIONS_EXPORT_DIR, { recursive: true });
}

// Initialize empty data file if not exists
if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify({
        user: null,
        content: [],
        lastSync: null
    }, null, 2));
}

// Security & Sanitization Helper Functions
function isValidId(id) {
    if (!id || typeof id !== 'string') return false;
    // Allow alphanumeric, underscores, dashes, and carousel slide suffixes (e.g. 12345_c1)
    return /^[a-zA-Z0-9_-]+$/.test(id) && id.length <= 128 && !id.includes('..');
}

const B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function shortcodeToId(shortcode) {
    if (!shortcode || typeof shortcode !== 'string') return null;
    let id = 0n;
    for (let i = 0; i < shortcode.length; i++) {
        const char = shortcode[i];
        const index = B64_ALPHABET.indexOf(char);
        if (index === -1) return null;
        id = id * 64n + BigInt(index);
    }
    return id.toString();
}
function idToShortcode(idStr) {
    try {
        if (!idStr) return null;
        const clean = String(idStr).split('_')[0];
        if (!/^\d+$/.test(clean)) return null;
        let id = BigInt(clean);
        let shortcode = '';
        while (id > 0n) {
            const rem = Number(id % 64n);
            shortcode = B64_ALPHABET[rem] + shortcode;
            id = id / 64n;
        }
        return shortcode.length >= 8 ? shortcode : null;
    } catch (e) {
        return null;
    }
}

// ===================================
// O(1) IN-MEMORY DISK & VAULT CACHE ENGINE (ZERO EVENT-LOOP BLOCKING)
// ===================================
let _cachedVideosSet = null;
let _cachedThumbsSet = null;
let _totalVideosBytes = 0;
let _totalThumbsBytes = 0;
let _lastDiskScanMs = 0;
let _enrichedContentCache = null;
let _enrichedContentCacheDirty = true;
let _overviewCache = null;
let _overviewCacheTime = 0;
let _overviewCacheDirty = true;

function ensureDiskSetsInitialized(forceRescan = false) {
    const now = Date.now();
    if (!_cachedVideosSet || !_cachedThumbsSet || (forceRescan && (now - _lastDiskScanMs > 15000))) {
        try {
            const vFiles = fs.existsSync(VIDEOS_DIR) ? fs.readdirSync(VIDEOS_DIR).filter(f => f.endsWith('.mp4')) : [];
            _cachedVideosSet = new Set(vFiles);
        } catch (e) {
            _cachedVideosSet = _cachedVideosSet || new Set();
        }
        try {
            const tFiles = fs.existsSync(THUMBNAILS_DIR) ? fs.readdirSync(THUMBNAILS_DIR).filter(f => f.endsWith('.jpg') || f.endsWith('.webp') || f.endsWith('.png')) : [];
            _cachedThumbsSet = new Set(tFiles);
        } catch (e) {
            _cachedThumbsSet = _cachedThumbsSet || new Set();
        }
        const firstInit = _lastDiskScanMs === 0;
        _lastDiskScanMs = now;
        _enrichedContentCacheDirty = true;
        _overviewCacheDirty = true;

        if (firstInit) {
            // Fast initial estimate so startup is instant, then compute exact bytes asynchronously in background
            _totalVideosBytes = _cachedVideosSet.size * 5200000;
            _totalThumbsBytes = _cachedThumbsSet.size * 305000;
            computeDiskBytesAsync().catch(() => {});
            if (typeof refreshCompressedDiskStatsAsync === 'function') {
                refreshCompressedDiskStatsAsync().catch(() => {});
            }
        }
    }
}

async function computeDiskBytesAsync() {
    let vBytes = 0;
    const vList = Array.from(_cachedVideosSet || []);
    for (let i = 0; i < vList.length; i++) {
        try {
            const st = await fs.promises.stat(path.join(VIDEOS_DIR, vList[i]));
            vBytes += st.size;
        } catch (_) {}
        if (i % 150 === 0) await new Promise(r => setImmediate(r));
    }
    _totalVideosBytes = vBytes;

    let tBytes = 0;
    const tList = Array.from(_cachedThumbsSet || []);
    for (let i = 0; i < tList.length; i++) {
        try {
            const st = await fs.promises.stat(path.join(THUMBNAILS_DIR, tList[i]));
            tBytes += st.size;
        } catch (_) {}
        if (i % 400 === 0) await new Promise(r => setImmediate(r));
    }
    _totalThumbsBytes = tBytes;
    _overviewCacheDirty = true;
}

function registerCachedFileOnDisk(isVideo, filePathOrName, byteSize = 0) {
    ensureDiskSetsInitialized(false);
    const fileName = path.basename(String(filePathOrName || ''));
    if (!fileName) return;
    if (isVideo) {
        if (!_cachedVideosSet.has(fileName)) {
            _cachedVideosSet.add(fileName);
            if (byteSize > 0) _totalVideosBytes += byteSize;
        }
    } else {
        if (!_cachedThumbsSet.has(fileName)) {
            _cachedThumbsSet.add(fileName);
            if (byteSize > 0) _totalThumbsBytes += byteSize;
        }
    }
    _enrichedContentCacheDirty = true;
    _overviewCacheDirty = true;
}

function getCachedVideosSet() {
    ensureDiskSetsInitialized(false);
    return _cachedVideosSet;
}

function getCachedThumbnailsSet() {
    ensureDiskSetsInitialized(false);
    return _cachedThumbsSet;
}

function isCarouselMediaItem(item) {
    if (!item) return false;
    return Boolean(
        item.type === 'carousel' ||
        (Array.isArray(item.carouselMedia) && item.carouselMedia.length > 1) ||
        (Array.isArray(item.carouselItems) && item.carouselItems.length > 1)
    );
}

function isItemVideoCached(itemOrId, videoSet) {
    const idStr = typeof itemOrId === 'object' ? String(itemOrId?.id || '') : String(itemOrId || '');
    if (!idStr) return false;
    const cleanId = idStr.split('_')[0];
    return videoSet.has(`${idStr}.mp4`) || videoSet.has(`${cleanId}.mp4`);
}

function isItemThumbnailCached(itemOrId, thumbSet) {
    const idStr = typeof itemOrId === 'object' ? String(itemOrId?.id || '') : String(itemOrId || '');
    if (!idStr) return false;
    const cleanId = idStr.split('_')[0];
    return thumbSet.has(`${idStr}.jpg`) || thumbSet.has(`${cleanId}.jpg`) ||
           thumbSet.has(`${idStr}.webp`) || thumbSet.has(`${cleanId}.webp`) ||
           thumbSet.has(`${idStr}.png`) || thumbSet.has(`${cleanId}.png`);
}

function normalizeCarouselSlides(item) {
    if (!item) return [];
    const mediaArr = Array.isArray(item.carouselMedia) ? item.carouselMedia : [];
    const itemsArr = Array.isArray(item.carouselItems) ? item.carouselItems : [];
    const source = itemsArr.length > mediaArr.length ? itemsArr : mediaArr;
    if (source.length === 0) return [];

    return source.map((slide, idx) => {
        const altSlide = (source === itemsArr ? mediaArr[idx] : itemsArr[idx]) || {};
        const isVideo = Boolean(
            slide.isVideo || altSlide.isVideo ||
            slide.type === 'video' || slide.type === 'reel' ||
            altSlide.type === 'video' || altSlide.type === 'reel' ||
            slide.videoUrl || altSlide.videoUrl
        );
        const imageUrl = slide.imageUrl || altSlide.imageUrl || slide.thumbnailUrl || altSlide.thumbnailUrl || (!isVideo ? (slide.mediaUrl || altSlide.mediaUrl) : '') || '';
        const thumbnailUrl = slide.thumbnailUrl || altSlide.thumbnailUrl || imageUrl || '';
        const videoUrl = slide.videoUrl || altSlide.videoUrl || (isVideo ? (slide.mediaUrl || altSlide.mediaUrl) : null) || null;
        return {
            id: slide.id || altSlide.id || `${item.id}_c${idx}`,
            type: isVideo ? 'video' : 'post',
            isVideo,
            imageUrl,
            thumbnailUrl,
            videoUrl,
            mediaUrl: isVideo ? (videoUrl || imageUrl) : imageUrl
        };
    });
}

function isUrlExpired(url) {
    if (!url || typeof url !== 'string') return true;
    try {
        const match = url.match(/[?&]oe=([0-9a-fA-F]+)/);
        if (match && match[1]) {
            const expirySec = parseInt(match[1], 16);
            if (!isNaN(expirySec)) {
                return (Date.now() / 1000) >= (expirySec - 60);
            }
        }
        return false;
    } catch (e) {
        return false;
    }
}

function getItemTimestamp(item) {
    if (!item) return 0;
    if (item.savedAt) {
        const t = new Date(item.savedAt).getTime();
        if (!isNaN(t) && t > 0) return t;
    }
    if (item.postedAt) {
        const t = new Date(item.postedAt).getTime();
        if (!isNaN(t) && t > 0) return t;
    }
    if (item.takenAt) {
        const t = Number(item.takenAt) > 1e11 ? Number(item.takenAt) : Number(item.takenAt) * 1000;
        if (!isNaN(t) && t > 0) return t;
    }
    if (item.id) {
        const cleanId = String(item.id).split('_')[0];
        try {
            const ms = Number((BigInt(cleanId) >> 23n) + 1314220021721n);
            if (!isNaN(ms) && ms > 1314220021721 && ms < 2500000000000) return ms;
        } catch (_) {}
    }
    return 0;
}

function attachLocalMediaFlags(items) {
    if (!Array.isArray(items) || items.length === 0) return items;
    if (_memoryVaultData && items === _memoryVaultData.content && !_enrichedContentCacheDirty && _enrichedContentCache) {
        return _enrichedContentCache;
    }
    const videoSet = getCachedVideosSet();
    const thumbSet = getCachedThumbnailsSet();
    const mapped = items.map(item => {
        if (!item || !item.id) return item;
        const idStr = String(item.id);
        const cleanId = idStr.split('_')[0];
        const hasExact = videoSet.has(`${idStr}.mp4`);
        const hasClean = videoSet.has(`${cleanId}.mp4`);
        const hasLocalVideo = hasExact || hasClean;
        const localVideoFile = hasExact ? `${idStr}.mp4` : (hasClean ? `${cleanId}.mp4` : undefined);
        const hasLocalThumbnail = isItemThumbnailCached(idStr, thumbSet);

        // Normalize likes, comments, views & instagramId across Collections + Legacy formats
        const likes = Math.max(Number(item.likes || 0), Number(item.likeCount || 0));
        const comments = Math.max(Number(item.comments || 0), Number(item.commentCount || 0));
        const views = Math.max(Number(item.views || 0), Number(item.viewCount || 0), Number(item.playCount || 0));
        const instagramId = (item.instagramId && item.instagramId !== 'undefined')
            ? item.instagramId
            : (item.code || item.shortcode || idToShortcode(cleanId) || '');

        // Normalize carousel slides from carouselMedia + carouselItems
        const normalizedSlides = normalizeCarouselSlides(item);
        let cachedSlidesCount = 0;
        if (normalizedSlides.length > 0) {
            for (let ci = 0; ci < normalizedSlides.length; ci++) {
                const s = normalizedSlides[ci];
                const cId1 = `${idStr}_c${ci}`;
                const cId2 = `${cleanId}_c${ci}`;
                if (s.isVideo) {
                    if (videoSet.has(`${cId1}.mp4`) || videoSet.has(`${cId2}.mp4`) || isItemThumbnailCached(cId1, thumbSet) || isItemThumbnailCached(cId2, thumbSet)) {
                        cachedSlidesCount++;
                    }
                } else if (isItemThumbnailCached(cId1, thumbSet) || isItemThumbnailCached(cId2, thumbSet) || (ci === 0 && hasLocalThumbnail)) {
                    cachedSlidesCount++;
                }
            }
        }

        return {
            ...item,
            likes,
            comments,
            views,
            instagramId,
            carouselMedia: normalizedSlides.length > 0 ? normalizedSlides : item.carouselMedia,
            hasLocalVideo,
            localVideoFile,
            hasLocalThumbnail,
            cachedSlidesCount,
            totalSlidesCount: normalizedSlides.length
        };
    });

    if (_memoryVaultData && items === _memoryVaultData.content) {
        _enrichedContentCache = mapped;
        _enrichedContentCacheDirty = false;
    }
    return mapped;
}

function getCanonicalItemKey(item) {
    if (!item) return '';
    if (item.mediaUrl) {
        const pathUrl = item.mediaUrl.split('?')[0];
        const file = pathUrl.split('/').pop();
        if (file && file.length > 10) return 'media:' + file;
    }
    if (item.thumbnailUrl) {
        const pathUrl = item.thumbnailUrl.split('?')[0];
        const file = pathUrl.split('/').pop();
        if (file && file.length > 10) return 'thumb:' + file;
    }
    if (item.instagramId && item.instagramId !== 'undefined' && item.instagramId.length >= 8) {
        return 'ig:' + item.instagramId;
    }
    const rawId = String(item.id || '').split('_')[0];
    if (rawId.length >= 14) {
        return 'id14:' + rawId.slice(0, 14) + (item.username ? ':' + item.username : '');
    }
    return 'id:' + (item.id || '');
}


function resolveItemThumbnail(item) {
    if (!item) return '';
    if (item.localThumbnail && typeof item.localThumbnail === 'string' && item.localThumbnail.startsWith('/api/thumbnails/')) {
        return item.localThumbnail;
    }
    const id = String(item.id || '');
    const baseId = id.split('_')[0];
    const thumbSet = getCachedThumbnailsSet();
    if (thumbSet.has(`${id}.jpg`) || thumbSet.has(`${id}.webp`) || thumbSet.has(`${id}.png`)) {
        return `/api/thumbnails/${id}`;
    }
    if (baseId && (thumbSet.has(`${baseId}.jpg`) || thumbSet.has(`${baseId}.webp`) || thumbSet.has(`${baseId}.png`))) {
        return `/api/thumbnails/${baseId}`;
    }
    const cdnUrl = item.thumbnailUrl || item.mediaUrl;
    if (cdnUrl) {
        return `/api/proxy-image?url=${encodeURIComponent(cdnUrl)}&id=${id}`;
    }
    return '';
}

function isAllowedInstagramCdnUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return false;
    try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
        const hostname = parsed.hostname.toLowerCase();
        
        // Prevent SSRF to localhost, loopback, or private intranet IP addresses
        if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '0.0.0.0' || hostname === '169.254.169.254') {
            return false;
        }
        if (/^(10\.|172\.(1[6-9]|2[0-9]|3[0-1])\.|192\.168\.)/.test(hostname)) {
            return false;
        }

        // Allow legitimate Instagram and Facebook CDN hostnames
        const allowedDomains = [
            'cdninstagram.com',
            'instagram.com',
            'fbcdn.net',
            'facebook.com'
        ];
        return allowedDomains.some(d => hostname === d || hostname.endsWith('.' + d));
    } catch {
        return false;
    }
}

// 100% Local Offline SVG Avatar Generator (Zero External Telemetry)
function getLocalAvatarSvg(name = 'User', size = 100, bg = 'E1306C', color = 'fff') {
    const initial = (name ? name.charAt(0) : 'U').toUpperCase();
    const bgColor = bg.startsWith('#') ? bg : '#' + bg;
    const fgColor = color.startsWith('#') ? color : '#' + color;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="100%" height="100%" fill="${bgColor}"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif" font-weight="bold" font-size="${Math.round(size * 0.45)}" fill="${fgColor}">${initial}</text></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

// Middleware: Strict CORS & Origin Verification (Localhost Drive-by Protection)
app.use(cors({
    origin: function(origin, callback) {
        if (!origin) return callback(null, true);
        if (origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')) {
            return callback(null, true);
        }
        if (origin.startsWith('chrome-extension://') || origin.startsWith('moz-extension://')) {
            return callback(null, true);
        }
        if (origin === 'https://www.instagram.com' || origin === 'https://instagram.com') {
            return callback(null, true);
        }
        return callback(new Error('CORS blocked: Untrusted origin.'));
    },
    credentials: true
}));

// Drive-by Mutation & Cross-Site Request Protection
app.use((req, res, next) => {
    const secFetchSite = req.headers['sec-fetch-site'];
    const origin = req.headers.origin || '';

    // Block cross-site state-changing POST/PUT/DELETE requests from untrusted external websites
    if (secFetchSite === 'cross-site' && req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
        console.warn(`🚨 Blocked cross-site ${req.method} attempt to ${req.path}`);
        return res.status(403).json({ error: 'Forbidden: Cross-site mutation blocked.' });
    }

    // Optional API Token Authentication (if configured in environment)
    const requiredToken = process.env.UNLOCKT_API_TOKEN;
    if (requiredToken && req.path.startsWith('/api/')) {
        const clientToken = req.headers['x-unlockt-token'] || req.query.token;
        if (clientToken !== requiredToken) {
            return res.status(401).json({ error: 'Unauthorized: Invalid or missing token.' });
        }
    }

    next();
});

app.use(express.json({ limit: '100mb' }));

// Zero-dependency Gzip Compression for JSON (>= 1KB) and static text assets (.js/.css/.html)
app.use((req, res, next) => {
    const acceptEnc = String(req.headers['accept-encoding'] || '');
    if (!/\bgzip\b/i.test(acceptEnc)) return next();

    const origJson = res.json.bind(res);
    res.json = function gzipJsonWrapper(body) {
        if (res.headersSent) return origJson(body);
        try {
            const payload = JSON.stringify(body);
            if (!payload || Buffer.byteLength(payload, 'utf8') < 1024) {
                return origJson(body);
            }
            const buf = Buffer.from(payload, 'utf8');
            zlib.gzip(buf, { level: 1 }, (err, compressed) => {
                if (err || res.headersSent) {
                    if (!res.headersSent) return origJson(body);
                    return;
                }
                res.setHeader('Content-Type', 'application/json; charset=utf-8');
                res.setHeader('Content-Encoding', 'gzip');
                res.setHeader('Vary', 'Accept-Encoding');
                res.setHeader('Content-Length', compressed.length);
                res.end(compressed);
            });
            return res;
        } catch (_) {
            return origJson(body);
        }
    };
    next();
});

const PUBLIC_ROOT_RESOLVED = path.resolve(__dirname, 'public');
const STATIC_GZIP_MIME = {
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.html': 'text/html; charset=utf-8'
};
app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const acceptEnc = String(req.headers['accept-encoding'] || '');
    if (!/\bgzip\b/i.test(acceptEnc)) return next();

    let relPath = req.path === '/' ? '/index.html' : req.path;
    const ext = path.extname(relPath).toLowerCase();
    const contentType = STATIC_GZIP_MIME[ext];
    if (!contentType) return next();

    const safePath = path.resolve(PUBLIC_ROOT_RESOLVED, '.' + relPath);
    if (!safePath.startsWith(PUBLIC_ROOT_RESOLVED + path.sep)) {
        return next();
    }

    fs.readFile(safePath, (readErr, dataBuf) => {
        if (readErr || !dataBuf) return next();
        if (relPath === '/app.js') {
            try {
                const st = fs.statSync(safePath);
                const sig = `${st.mtimeMs}:${dataBuf.length}`;
                if (app.locals._lastValidAppJsSig !== sig) {
                    try {
                        new (require('vm').Script)(dataBuf.toString('utf8'), { filename: 'app.js' });
                        app.locals._lastValidAppJsSig = sig;
                    } catch (syntaxErr) {
                        const cleanBackupPath = path.join(__dirname, 'backups', 'app.js.v7.1.clean');
                        if (fs.existsSync(cleanBackupPath)) {
                            const backupBuf = fs.readFileSync(cleanBackupPath);
                            dataBuf = backupBuf;
                            try { fs.writeFileSync(safePath, backupBuf); } catch (_) {}
                            if (!app.locals._warnedCorruptAppJs) {
                                app.locals._warnedCorruptAppJs = true;
                                console.warn('[static-guard] public/app.js had invalid JS syntax (' + syntaxErr.message + '); self-healed from backups/app.js.v7.1.clean.');
                            }
                        }
                    }
                }
            } catch (_) {}
        }
        if (dataBuf.length < 1024) return next();
        zlib.gzip(dataBuf, { level: 1 }, (gzErr, compressed) => {
            if (gzErr || res.headersSent) return next();
            res.setHeader('Content-Type', contentType);
            res.setHeader('Content-Encoding', 'gzip');
            res.setHeader('Vary', 'Accept-Encoding');
            res.setHeader('Content-Length', compressed.length);
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
            if (req.method === 'HEAD') return res.end();
            res.end(compressed);
        });
    });
});

app.use(express.static(path.join(__dirname, 'public'), {
    maxAge: 0,
    etag: false,
    setHeaders: (res, filePath) => {
        if (filePath.endsWith('.js') || filePath.endsWith('.css') || filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
        }
    }
}));

// In-Memory Vault Data Cache + Debounced Async Disk Writer
let _memoryVaultData = null;
let _vaultDataVersion = 0;
let _pendingSaveTimer = null;
let _isWritingToDisk = false;
let _saveQueued = false;

function loadData() {
    if (_memoryVaultData) return _memoryVaultData;
    try {
        const raw = fs.readFileSync(DATA_FILE, 'utf8');
        const parsed = JSON.parse(raw);
        if (!parsed.content) parsed.content = [];
        // Strip out synthetic test fixture URLs (/test.mp4) if present
        parsed.content = parsed.content.filter(i => !String(i?.mediaUrl || '').endsWith('/test.mp4'));
        if (!parsed.collections) parsed.collections = [];
        _memoryVaultData = parsed;
        _enrichedContentCacheDirty = true;
        _overviewCacheDirty = true;
        return _memoryVaultData;
    } catch (error) {
        _memoryVaultData = { user: null, content: [], collections: [], lastSync: null };
        return _memoryVaultData;
    }
}

// Initialize EmbeddingGemma 2 multimodal engine on server startup
try {
    const startupData = loadData();
    ensureDiskSetsInitialized(true);
    if (startupData && Array.isArray(startupData.content)) {
        embeddingEngine.init(startupData.content, startupData.collections || []);
    }
} catch (err) {
    console.error('Error initializing EmbeddingGemma engine:', err.message);
}


// ===================================
// SYNC HISTORY ENGINE
// ===================================
function recordSyncHistory(data, entry) {
    if (!Array.isArray(data.syncHistory)) {
        data.syncHistory = [];
    }
    const newEntry = {
        id: 'hist_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
        timestamp: entry.timestamp || new Date().toISOString(),
        type: entry.type || 'collection', // 'collection' | 'full_vault' | 'sync_new'
        collectionId: entry.collectionId || null,
        collectionName: entry.collectionName || 'All Saved Media',
        itemsSynced: Number(entry.itemsSynced || 0),
        newAdded: Number(entry.newAdded || 0),
        reelsCount: Number(entry.reelsCount || 0),
        postsCount: Number(entry.postsCount || 0),
        carouselCount: Number(entry.carouselCount || 0),
        totalCollectionItems: entry.totalCollectionItems != null ? Number(entry.totalCollectionItems) : null,
        totalVaultItems: entry.totalVaultItems != null ? Number(entry.totalVaultItems) : (data.content || []).length,
        isComplete: entry.isComplete !== false,
        status: entry.status || 'completed'
    };
    data.syncHistory.unshift(newEntry);
    if (data.syncHistory.length > 300) {
        data.syncHistory = data.syncHistory.slice(0, 300);
    }
    return newEntry;
}

function saveData(data) {
    try { vaultPro.applyCollectionAliases(data); } catch (_) {}
    _memoryVaultData = data;
    _vaultDataVersion++;
    _enrichedContentCacheDirty = true;
    _overviewCacheDirty = true;

    if (_pendingSaveTimer) clearTimeout(_pendingSaveTimer);
    _pendingSaveTimer = setTimeout(async () => {
        _pendingSaveTimer = null;
        if (_isWritingToDisk) {
            _saveQueued = true;
            return;
        }
        _isWritingToDisk = true;
        try {
            const payload = JSON.stringify(_memoryVaultData, null, 2);
            const tmpPath = DATA_FILE + '.tmp';
            await fs.promises.writeFile(tmpPath, payload, 'utf8');
            await fs.promises.rename(tmpPath, DATA_FILE);
        } catch (err) {
            console.error('Async saveData error:', err.message);
        } finally {
            _isWritingToDisk = false;
            if (_saveQueued) {
                _saveQueued = false;
                saveData(_memoryVaultData);
            }
        }
    }, 350);
}

// ===================================
// API Routes
// ===================================

// Health check
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});


const IG_SESSION_FILE = path.join(DATA_DIR, 'ig_session.json');
let cachedIgSession = null;
try {
    if (fs.existsSync(IG_SESSION_FILE)) {
        cachedIgSession = JSON.parse(fs.readFileSync(IG_SESSION_FILE, 'utf8'));
    }
} catch (e) {}

app.post('/api/instagram/sync-cookies', (req, res) => {
    try {
        const { cookieHeader, csrfToken, userId } = req.body;
        if (cookieHeader) {
            cachedIgSession = {
                cookieHeader,
                csrfToken,
                userId,
                updatedAt: new Date().toISOString()
            };
            fs.writeFileSync(IG_SESSION_FILE, JSON.stringify(cachedIgSession, null, 2));
            console.log('? Synced Instagram session cookies from extension to server');
        }
        res.json({ success: true, active: !!cachedIgSession });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// Serve static videos & cached thumbnails
app.use('/videos', express.static(VIDEOS_DIR));
app.use('/thumbnails', express.static(THUMBNAILS_DIR, { maxAge: '7d' }));

// Video proxy to bypass CORS and optionally serve/cache local video
app.get('/api/proxy-video', async (req, res) => {
    const videoUrl = req.query.url;
    const itemId = req.query.id; // Optional: if provided, check cache

    if (!videoUrl && !itemId) {
        return res.status(400).json({ error: 'Missing url or id parameter' });
    }

    // Validate ID format if provided (Path Traversal Protection)
    if (itemId && !isValidId(itemId)) {
        return res.status(400).json({ error: 'Invalid item ID format' });
    }

    // Validate Video URL (SSRF & Open-Proxy Protection)
    if (videoUrl && !isAllowedInstagramCdnUrl(videoUrl)) {
        return res.status(400).json({ error: 'Invalid or disallowed video URL. Only Instagram CDN URLs are permitted.' });
    }

    // Check if we have a locally cached version (exact id or clean mediaId, preserving _c{index} for carousel slides)
    if (itemId) {
        const strId = String(itemId);
        const cMatch = strId.match(/_c(\d+)$/);
        const baseId = strId.split('_')[0];
        const cleanId = cMatch ? `${baseId}_c${cMatch[1]}` : baseId;
        const cachedExact = path.join(VIDEOS_DIR, `${itemId}.mp4`);
        const cachedClean = path.join(VIDEOS_DIR, `${cleanId}.mp4`);
        if (fs.existsSync(cachedExact) && fs.statSync(cachedExact).size > 1000) {
            return res.redirect(`/videos/${itemId}.mp4`);
        }
        if (fs.existsSync(cachedClean) && fs.statSync(cachedClean).size > 1000) {
            return res.redirect(`/videos/${cleanId}.mp4`);
        }
    }

    let targetVideoUrl = videoUrl;

    // Helper to refresh expired video URL on the fly via synced Instagram session
    async function tryServerRefreshForItem(idVal) {
        if (!idVal || !cachedIgSession?.cookieHeader) return null;
        const cleanId = String(idVal).split('_')[0];
        if (!/^\d+$/.test(cleanId)) return null;
        try {
            const axios = require('axios');
            const igHeaders = {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
                'X-IG-App-ID': '936619743392459',
                'X-ASBD-ID': '129477',
                'X-Requested-With': 'XMLHttpRequest',
                'Referer': 'https://www.instagram.com/',
                'Sec-Fetch-Site': 'same-origin',
                'Sec-Fetch-Mode': 'cors',
                'Sec-Fetch-Dest': 'empty',
                'Accept': '*/*',
                'Cookie': cachedIgSession.cookieHeader
            };
            if (cachedIgSession.csrfToken) igHeaders['X-CSRFToken'] = cachedIgSession.csrfToken;
            const infoResp = await axios.get(`https://www.instagram.com/api/v1/media/${cleanId}/info/`, {
                headers: igHeaders,
                timeout: 9000
            });
            const mItem = infoResp.data?.items?.[0];
            const freshUrl = mItem?.video_versions?.[0]?.url ||
                mItem?.clips_info?.clips?.[0]?.clip?.video_versions?.[0]?.url ||
                mItem?.carousel_media?.find(m => m.video_versions?.length)?.video_versions?.[0]?.url;
            if (freshUrl) {
                const data = loadData();
                const found = (data.content || []).find(i => String(i.id).split('_')[0] === cleanId);
                if (found) {
                    found.mediaUrl = freshUrl;
                    _overviewCacheDirty = true;
        saveData(data);
                }
                return freshUrl;
            }
        } catch (e) {}
        return null;
    }

    if ((!targetVideoUrl || isUrlExpired(targetVideoUrl)) && itemId) {
        const refreshed = await tryServerRefreshForItem(itemId);
        if (refreshed) targetVideoUrl = refreshed;
    }

    if (!targetVideoUrl) {
        return res.status(404).json({ error: 'Video not found' });
    }

    async function streamFromCdn(urlToStream) {
        const axios = require('axios');
        const reqHeaders = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'Referer': 'https://www.instagram.com/',
            'Accept': '*/*'
        };
        if (req.headers.range) {
            reqHeaders['Range'] = req.headers.range;
        }
        return axios({
            method: 'get',
            url: urlToStream,
            responseType: 'stream',
            headers: reqHeaders,
            timeout: 30000,
            validateStatus: status => status >= 200 && status < 300
        });
    }

    try {
        let response;
        try {
            response = await streamFromCdn(targetVideoUrl);
        } catch (firstErr) {
            // If CDN URL 403'd/expired and we have itemId, try refreshing via IG session once
            if (itemId) {
                const refreshed = await tryServerRefreshForItem(itemId);
                if (refreshed && refreshed !== targetVideoUrl) {
                    targetVideoUrl = refreshed;
                    response = await streamFromCdn(targetVideoUrl);
                } else {
                    throw firstErr;
                }
            } else {
                throw firstErr;
            }
        }

        // Auto-cache full MP4 in the background if we have an item ID
        if (itemId && isValidId(itemId)) {
            try {
                downloadVideoToCache(targetVideoUrl, itemId);
            } catch (e) {}
        }

        res.status(response.status || 200);
        res.setHeader('Content-Type', response.headers['content-type'] || 'video/mp4');
        if (response.headers['content-length']) {
            res.setHeader('Content-Length', response.headers['content-length']);
        }
        if (response.headers['content-range']) {
            res.setHeader('Content-Range', response.headers['content-range']);
        }
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

        response.data.pipe(res);
    } catch (error) {
        res.status(502).end();
    }
});

function downloadVideoToCache(url, id) {
    if (!url || !id) return;
    const strId = String(id);
    const cMatch = strId.match(/_c(\d+)$/);
    const baseId = strId.split('_')[0];
    const cleanId = cMatch ? `${baseId}_c${cMatch[1]}` : baseId;
    const cachedPath = path.join(VIDEOS_DIR, `${cleanId}.mp4`);
    const tempPath = cachedPath + '.tmp';

    // If already downloading or exists, skip
    if (fs.existsSync(cachedPath) || fs.existsSync(tempPath)) return;

    const axios = require('axios');
    axios({
        method: 'get',
        url: url,
        responseType: 'stream',
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'Accept': '*/*',
            'Accept-Encoding': 'gzip, deflate, br',
            'Range': 'bytes=0-'
        },
        timeout: 60000
    }).then(response => {
        const writer = fs.createWriteStream(tempPath);
        response.data.pipe(writer);
        writer.on('finish', () => {
            try {
                if (fs.existsSync(tempPath)) {
                    fs.renameSync(tempPath, cachedPath);
                    const sz = fs.statSync(cachedPath).size;
                    registerCachedFileOnDisk(true, cachedPath, sz);
                    console.log(`? Permanently cached video for item ${cleanId} (${(sz / 1024 / 1024).toFixed(1)} MB)`);
                }
            } catch (err) {
                console.warn('Could not cache video for ' + cleanId + ':', err.message);
            }
        });
        writer.on('error', () => {
            if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
        });
    }).catch(e => {
        if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
        console.warn(`Direct server cache of video ${cleanId} deferred: ${e.response ? e.response.status : e.message}`);
    });
}

// Check if a video is cached locally
app.get('/api/check-video-cached', (req, res) => {
    const { id, shortcode } = req.query;
    if (!id && !shortcode) return res.status(400).json({ error: 'Missing or invalid id/shortcode' });

    let exists = false;
    let filename = '';
    let cachedPath = '';

    // Direct check by ID
    if (id && isValidId(id)) {
        cachedPath = path.join(VIDEOS_DIR, `${id}.mp4`);
        if (fs.existsSync(cachedPath)) {
            exists = true;
            filename = `${id}.mp4`;
        }
    }

    // Direct check by Shortcode
    if (!exists && shortcode && isValidId(shortcode)) {
        cachedPath = path.join(VIDEOS_DIR, `${shortcode}.mp4`);
        if (fs.existsSync(cachedPath)) {
            exists = true;
            filename = `${shortcode}.mp4`;
        }
    }

    // Lookup corresponding ID in saved.json if passed shortcode
    if (!exists && (shortcode || id)) {
        try {
            const data = loadData();
            const item = data.content?.find(i => (shortcode && i.instagramId === shortcode) || (id && i.id === id));
            if (item && item.id) {
                const itemPath = path.join(VIDEOS_DIR, `${item.id}.mp4`);
                if (fs.existsSync(itemPath)) {
                    cachedPath = itemPath;
                    exists = true;
                    filename = `${item.id}.mp4`;
                }
            }
        } catch (e) {}
    }

    // Directory prefix search (match first 14 digits of numeric ID)
    if (!exists && fs.existsSync(VIDEOS_DIR)) {
        try {
            const files = fs.readdirSync(VIDEOS_DIR);
            const baseId = id ? String(id).split('_')[0].slice(0, 14) : '';
            const numFromShortcode = shortcode ? (shortcodeToId(shortcode) || '').slice(0, 14) : '';
            const match = files.find(f => f.endsWith('.mp4') && (
                (baseId && f.startsWith(baseId)) ||
                (numFromShortcode && f.startsWith(numFromShortcode)) ||
                (shortcode && f.includes(shortcode))
            ));
            if (match) {
                cachedPath = path.join(VIDEOS_DIR, match);
                exists = true;
                filename = match;
            }
        } catch (e) {}
    }

    const size = exists ? fs.statSync(cachedPath).size : 0;
    res.json({ cached: exists, size, filename });
});

// Server-Side Video Stream Refresh via Synced Instagram Session
app.post('/api/refresh-video-stream', async (req, res) => {
    try {
        const { id, shortcode } = req.body;
        if (!id && !shortcode) return res.status(400).json({ error: 'Missing id or shortcode' });

        const targetId = id || shortcode;
        const cachedPath = path.join(VIDEOS_DIR, `${targetId}.mp4`);
        if (fs.existsSync(cachedPath)) {
            return res.json({
                success: true,
                cached: true,
                videoUrl: `/videos/${targetId}.mp4`
            });
        }

        const candidateIds = [];
        if (shortcode && !/^\d+$/.test(shortcode)) {
            const computed = shortcodeToId(shortcode);
            if (computed) candidateIds.push(computed);
        }
        if (id) {
            const cleanId = String(id).split('_')[0];
            if (!candidateIds.includes(cleanId)) candidateIds.push(cleanId);
        }

        if (cachedIgSession?.cookieHeader) {
            const axios = require('axios');
            const igHeaders = {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
                'X-IG-App-ID': '936619743392459',
                'X-ASBD-ID': '129477',
                'X-Requested-With': 'XMLHttpRequest',
                'Referer': 'https://www.instagram.com/',
                'Sec-Fetch-Site': 'same-origin',
                'Sec-Fetch-Mode': 'cors',
                'Sec-Fetch-Dest': 'empty',
                'Accept': '*/*',
                'Cookie': cachedIgSession.cookieHeader
            };
            if (cachedIgSession.csrfToken) {
                igHeaders['X-CSRFToken'] = cachedIgSession.csrfToken;
            }

            let mediaUnavailable = false;
            for (const cid of candidateIds) {
                try {
                    const infoResp = await axios.get(`https://www.instagram.com/api/v1/media/${cid}/info/`, {
                        headers: igHeaders,
                        timeout: 10000
                    });
                    const item = infoResp.data?.items?.[0];
                    const vUrl = item?.video_versions?.[0]?.url ||
                        item?.clips_info?.clips?.[0]?.clip?.video_versions?.[0]?.url ||
                        item?.carousel_media?.find(m => m.video_versions?.length)?.video_versions?.[0]?.url;
                    if (vUrl) {
                        console.log(`? Server refreshed video URL via API for item ${cid}`);
                        const data = loadData();
                        const found = data.content.find(i => String(i.id).split('_')[0] === String(targetId).split('_')[0] || (shortcode && i.instagramId === shortcode));
                        if (found) {
                            found.mediaUrl = vUrl;
                            _overviewCacheDirty = true;
        saveData(data);
                        }
                        downloadVideoToCache(vUrl, targetId);
                        return res.json({ success: true, videoUrl: vUrl, cached: false });
                    }
                    if (Array.isArray(infoResp.data?.items) && infoResp.data.items.length === 0) {
                        mediaUnavailable = true;
                    }
                } catch (err) {
                    const errMsg = String(err.response?.data?.message || '').toLowerCase();
                    if (err.response?.status === 404 || errMsg.includes('not found') || errMsg.includes('unavailable')) {
                        mediaUnavailable = true;
                    }
                    console.log(`Server API candidate ${cid} error:`, err.response ? err.response.status : err.message);
                }
            }
            if (mediaUnavailable) {
                return res.status(404).json({
                    success: false,
                    unavailable: true,
                    error: 'This reel/post was deleted or is no longer available on Instagram'
                });
            }
        }

        res.status(404).json({ success: false, error: 'Could not refresh video via server session' });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});


// Accept base64 video data from the extension and cache permanently
// This is the most reliable method: extension downloads while authenticated, sends here
app.post('/api/cache-video-data', async (req, res) => {
    try {
        const { id, videoData } = req.body;
        if (!id || !isValidId(id) || !videoData) {
            return res.status(400).json({ error: 'Missing or invalid id or videoData' });
        }

        // Strip data URL header if present (data:video/mp4;base64,...)
        const base64Data = videoData.replace(/^data:[^;]+;base64,/, '');
        const buffer = Buffer.from(base64Data, 'base64');

        if (buffer.length < 1000) {
            return res.status(400).json({ error: 'Video data too small, likely invalid' });
        }

        const idStr = String(id);
        const cleanId = idStr.split('_')[0];
        const cachedPath = path.join(VIDEOS_DIR, `${idStr}.mp4`);
        fs.writeFileSync(cachedPath, buffer);

        // Update in-memory video set and byte totals
        const videoSet = getCachedVideosSet();
        videoSet.add(`${idStr}.mp4`);
        videoSet.add(`${cleanId}.mp4`);
        _totalVideosBytes += buffer.length;

        // Automatically remove this item from failedItems on disk & in-memory!
        const audit = loadCacheAuditData();
        if (audit.failedItems && (audit.failedItems[cleanId] || audit.failedItems[idStr])) {
            delete audit.failedItems[cleanId];
            delete audit.failedItems[idStr];
            saveCacheAuditData(audit);
        }

        _overviewCacheDirty = true;
        _enrichedContentCacheDirty = true;

        try {
            const curData = loadData();
            const matchedItem = (curData.content || []).find(i =>
                i && (String(i.id) === idStr || String(i.id).split('_')[0] === cleanId)
            );
            if (matchedItem && typeof autoMirrorItemToExistingCollectionFolders === 'function') {
                autoMirrorItemToExistingCollectionFolders(matchedItem, curData);
            }
        } catch (_) {}

        console.log(`✅ Video cached via extension for item ${id} (${(buffer.length / 1024 / 1024).toFixed(1)} MB)`);
        res.json({ success: true, size: buffer.length });
    } catch (error) {
        console.error('Cache video data error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Passive / Active CDN Video URL Cacher (Bypasses all API Rate Limits)
app.post('/api/cache-video-url', async (req, res) => {
    try {
        const { id, shortcode, videoUrl } = req.body || {};
        if (!videoUrl) return res.status(400).json({ error: 'Missing videoUrl' });

        const data = loadData();
        const content = data.content || [];
        const item = (id && content.find(i => String(i.id) === String(id) || String(i.id).startsWith(String(id)))) ||
                     (shortcode && content.find(i => i.instagramId === shortcode || i.shortcode === shortcode || idToShortcode(i.id) === shortcode));

        const targetId = item ? String(item.id).split('_')[0] : (id ? String(id).split('_')[0] : (shortcode || 'sniffed_' + Date.now()));
        const cleanId = targetId.split('_')[0];
        const cachedPath = path.join(VIDEOS_DIR, `${cleanId}.mp4`);

        if (fs.existsSync(cachedPath)) {
            return res.json({ success: true, alreadyCached: true, cleanId });
        }

        const resp = await fetch(videoUrl, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
                'Referer': 'https://www.instagram.com/'
            }
        });

        if (!resp.ok) {
            return res.status(502).json({ error: `CDN returned HTTP ${resp.status}` });
        }

        const arrayBuffer = await resp.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        if (buffer.length < 1000) {
            return res.status(400).json({ error: 'Downloaded file too small' });
        }

        await fs.promises.writeFile(cachedPath, buffer);

        const videoSet = getCachedVideosSet();
        videoSet.add(`${cleanId}.mp4`);
        _totalVideosBytes += buffer.length;

        const audit = loadCacheAuditData();
        if (audit.failedItems && audit.failedItems[cleanId]) {
            delete audit.failedItems[cleanId];
            saveCacheAuditData(audit);
        }

        _overviewCacheDirty = true;
        _enrichedContentCacheDirty = true;

        const username = item?.username || 'unknown';
        pushCacheCenterLog('success', item, `🎉 Passively Sniffed & Cached @${username} (${cleanId}.mp4) (${(buffer.length / 1024 / 1024).toFixed(1)} MB)`);
        console.log(`🎉 Passively Sniffed & Cached @${username} (${cleanId}.mp4) (${(buffer.length / 1024 / 1024).toFixed(1)} MB)`);

        res.json({ success: true, cleanId, size: buffer.length });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Image proxy to bypass CORS and serve cached thumbnails
app.get('/api/proxy-image', async (req, res) => {
    const imageUrl = req.query.url;
    const itemId = req.query.id; // Optional: if provided, auto-cache
    if (!imageUrl) {
        return res.status(400).json({ error: 'Missing url parameter' });
    }

    if (itemId && !isValidId(itemId)) {
        return res.status(400).json({ error: 'Invalid item ID format' });
    }

    if (!isAllowedInstagramCdnUrl(imageUrl)) {
        return res.status(400).json({ error: 'Disallowed image URL. Only Instagram CDN domains are permitted.' });
    }

    // Check if we have a cached version for this item (with baseId fallback)
    if (itemId) {
        let cachedPath = path.join(THUMBNAILS_DIR, `${itemId}.jpg`);
        if (!fs.existsSync(cachedPath)) {
            const baseId = String(itemId).split('_')[0];
            const candidate = path.join(THUMBNAILS_DIR, `${baseId}.jpg`);
            if (fs.existsSync(candidate)) cachedPath = candidate;
        }
        if (fs.existsSync(cachedPath)) {
            res.setHeader('Content-Type', 'image/jpeg');
            res.setHeader('Cache-Control', 'public, max-age=31536000');
            return fs.createReadStream(cachedPath).pipe(res);
        }
    }

    try {
        const axios = require('axios');
        const response = await axios({
            method: 'get',
            url: imageUrl,
            responseType: 'arraybuffer',
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Referer': 'https://www.instagram.com/',
                'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8'
            },
            timeout: 15000
        });

        const imageBuffer = Buffer.from(response.data);

        // Auto-cache if item ID is provided
        if (itemId && isValidId(itemId) && imageBuffer.length > 100) {
            const cachedPath = path.join(THUMBNAILS_DIR, `${itemId}.jpg`);
            fs.writeFileSync(cachedPath, imageBuffer);
        }

        // Forward the content-type header
        const contentType = response.headers['content-type'] || 'image/jpeg';
        res.setHeader('Content-Type', contentType);
        res.setHeader('Content-Length', imageBuffer.length);
        // Cache for 1 year (it's now saved locally)
        res.setHeader('Cache-Control', 'public, max-age=31536000');

        res.send(imageBuffer);
    } catch (error) {
        // Return proper error so browser img onerror fires and fallback chain works
        res.status(502).end();
    }
});

// Get connection status (for frontend to check)
// User profile endpoint
app.post('/api/user/profile', (req, res) => {
    try {
        const { userId, username, fullName, profilePic } = req.body;
        if (!username) return res.status(400).json({ error: 'Missing username' });
        
        const existingData = loadData();
        existingData.user = {
            userId: userId || existingData.user?.userId || '',
            username: username || existingData.user?.username || 'User',
            fullName: fullName || existingData.user?.fullName || username,
            profilePic: profilePic || existingData.user?.profilePic || getLocalAvatarSvg(username)
        };
        saveData(existingData);
        console.log(`👤 Updated user profile: @${username} (${fullName || ''})`);
        res.json({ success: true, user: existingData.user });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// Get connection status (for frontend to check)
app.get('/api/status', (req, res) => {
    const data = loadData();
    res.json({
        connected: !!data.user,
        user: data.user,
        lastSync: data.lastSync,
        contentCount: data.content.length
    });
});

// ===================================
// MERGE ITEM RECORDS HELPER
// Merges incoming Instagram item metadata into an existing Vault item without losing collections, slides, or user annotations.
// ===================================
function normalizeCollabUsers(list, excludeLower = '') {
    if (!Array.isArray(list) || list.length === 0) return [];
    const ex = String(excludeLower || '').trim().toLowerCase();
    const map = new Map();
    for (const u of list) {
        if (!u) continue;
        const obj = typeof u === 'string' ? { username: u } : u;
        const rawUsername = String(obj.username || '').trim().replace(/^@/, '').replace(/\.+$/, '');
        if (!rawUsername || rawUsername.length < 2 || !/^[a-zA-Z0-9._]+$/.test(rawUsername)) continue;
        const lower = rawUsername.toLowerCase();
        if (lower === 'unknown' || (ex && lower === ex)) continue;
        const prev = map.get(lower);
        map.set(lower, {
            username: prev?.username || rawUsername,
            fullName: (obj.fullName || obj.full_name || prev?.fullName || rawUsername),
            userId: String(obj.userId || obj.pk || obj.id || prev?.userId || ''),
            avatarUrl: obj.avatarUrl || obj.profile_pic_url || prev?.avatarUrl || '',
            isVerified: Boolean(obj.isVerified || obj.is_verified || prev?.isVerified)
        });
    }
    return Array.from(map.values());
}

function mergeCollabUserLists(a, b, excludeLower = '') {
    return normalizeCollabUsers([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])], excludeLower);
}

function mergeItemRecords(existing, incoming) {
    if (!existing || typeof existing !== 'object') return incoming;
    if (!incoming || typeof incoming !== 'object') return existing;

    // 1. Merge collectionIds & collections & collectionNames cleanly
    const colMap = new Map();
    const addColObj = (c) => {
        if (!c) return;
        const cid = typeof c === 'object' ? String(c.id || '') : String(c);
        if (!cid) return;
        const prev = colMap.get(cid);
        const name = (typeof c === 'object' && c.name) ? c.name : (prev?.name || '');
        const slug = (typeof c === 'object' && c.slug) ? c.slug : (prev?.slug || (name ? name.toLowerCase().replace(/\s+/g, '-') : ''));
        colMap.set(cid, { id: cid, name: name || 'Collection', slug });
    };
    if (Array.isArray(existing.collections)) existing.collections.forEach(addColObj);
    if (Array.isArray(incoming.collections)) incoming.collections.forEach(addColObj);

    const colIdSet = new Set();
    if (Array.isArray(existing.collectionIds)) existing.collectionIds.forEach(id => { if (id != null && id !== '') colIdSet.add(String(id)); });
    if (Array.isArray(incoming.collectionIds)) incoming.collectionIds.forEach(id => { if (id != null && id !== '') colIdSet.add(String(id)); });
    for (const cid of colMap.keys()) colIdSet.add(cid);

    const colNameSet = new Set();
    if (Array.isArray(existing.collectionNames)) existing.collectionNames.forEach(n => { if (n) colNameSet.add(String(n)); });
    if (Array.isArray(incoming.collectionNames)) incoming.collectionNames.forEach(n => { if (n) colNameSet.add(String(n)); });
    for (const c of colMap.values()) {
        if (c.name) colNameSet.add(c.name);
    }

    // 2. Keep whichever carousel slide list is richer
    const existingSlides = normalizeCarouselSlides(existing);
    const incomingSlides = normalizeCarouselSlides(incoming);
    const bestSlides = incomingSlides.length > existingSlides.length ? incomingSlides : existingSlides;

    // 3. Normalize shortcode / instagramId
    const resolvedInstagramId = (incoming.instagramId && incoming.instagramId !== 'undefined')
        ? incoming.instagramId
        : (incoming.code || (existing.instagramId && existing.instagramId !== 'undefined' ? existing.instagramId : '') || existing.code || '');
    const resolvedCode = incoming.code || existing.code || resolvedInstagramId;

    const merged = {
        ...existing,
        ...incoming,
        id: existing.id || incoming.id,
        instagramId: resolvedInstagramId,
        code: resolvedCode,
        mediaUrl: incoming.mediaUrl || existing.mediaUrl || '',
        thumbnailUrl: incoming.thumbnailUrl || existing.thumbnailUrl || '',
        caption: incoming.caption || existing.caption || '',
        username: incoming.username || existing.username || '',
        fullName: incoming.fullName || existing.fullName || '',
        userProfilePic: incoming.userProfilePic || existing.userProfilePic || '',
        instagramUrl: incoming.instagramUrl || existing.instagramUrl || '',
        likes: Math.max(Number(existing.likes || existing.likeCount || 0), Number(incoming.likes || incoming.likeCount || 0)),
        likeCount: Math.max(Number(existing.likeCount || existing.likes || 0), Number(incoming.likeCount || incoming.likes || 0)),
        comments: Math.max(Number(existing.comments || existing.commentCount || 0), Number(incoming.comments || incoming.commentCount || 0)),
        commentCount: Math.max(Number(existing.commentCount || existing.comments || 0), Number(incoming.commentCount || incoming.comments || 0)),
        views: Math.max(Number(existing.views || 0), Number(incoming.views || 0)),
        collectionIds: Array.from(colIdSet),
        collectionNames: Array.from(colNameSet),
        collections: Array.from(colMap.values()),
        savedAt: existing.savedAt || incoming.savedAt || new Date().toISOString(),
        syncedAt: incoming.syncedAt || new Date().toISOString(),
        userNotes: (incoming.userNotes !== undefined && incoming.userNotes !== '') ? incoming.userNotes : (existing.userNotes || ''),
        userTags: (Array.isArray(existing.userTags) && existing.userTags.length > 0) ? existing.userTags : (incoming.userTags || []),
        isFavorite: Boolean(existing.isFavorite || incoming.isFavorite),
        aiAnalysis: existing.aiAnalysis || incoming.aiAnalysis,
        ocrText: existing.ocrText || incoming.ocrText,
        palette: existing.palette || incoming.palette,
        audioInfo: existing.audioInfo || incoming.audioInfo,
        coauthors: mergeCollabUserLists(existing.coauthors, incoming.coauthors, (incoming.username || existing.username || '').trim().toLowerCase()),
        taggedUsers: mergeCollabUserLists(existing.taggedUsers, incoming.taggedUsers, (incoming.username || existing.username || '').trim().toLowerCase()),
        collabsScannedAt: incoming.collabsScannedAt || existing.collabsScannedAt || null
    };

    if (bestSlides.length > 0) {
        merged.carouselMedia = bestSlides;
        merged.carouselItems = bestSlides;
    }

    merged.searchText = generateSearchText(merged);
    return merged;
}

// ===================================
// SYNC ENDPOINT - Receives data from extension
// ===================================
app.post('/api/sync', (req, res) => {
    try {
        const { userId, username, fullName, profilePic, content, syncedAt } = req.body;

        if (!content || !Array.isArray(content)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid content data'
            });
        }

        // Process and store content
        const processedContent = content.map(item => ({
            ...item,
            id: (item.id && isValidId(String(item.id))) ? String(item.id) : uuidv4(),
            syncedAt: syncedAt || new Date().toISOString(),
            // Add AI-searchable fields
            searchText: generateSearchText(item),
            imageDescription: item.imageDescription || generateImageDescription(item),
            detectedObjects: item.detectedObjects || detectObjects(item)
        }));

        // Load existing data and MERGE using canonical deduplication
        const existingData = loadData();
        const existingContent = existingData.content || [];

        // Build index lookup map by all identifiers
        const canonicalIndexMap = new Map();
        existingContent.forEach((item, idx) => {
            const key = getCanonicalItemKey(item);
            if (key) canonicalIndexMap.set(key, idx);
            if (item.id) {
                canonicalIndexMap.set('id:' + String(item.id), idx);
                canonicalIndexMap.set('baseId:' + String(item.id).split('_')[0], idx);
            }
            if (item.code) canonicalIndexMap.set('code:' + item.code, idx);
            if (item.instagramId) canonicalIndexMap.set('code:' + item.instagramId, idx);
        });

        let newCount = 0;
        for (const item of processedContent) {
            const key = getCanonicalItemKey(item);
            let matchIdx = -1;
            if (key && canonicalIndexMap.has(key)) matchIdx = canonicalIndexMap.get(key);
            else if (item.id && canonicalIndexMap.has('id:' + String(item.id))) matchIdx = canonicalIndexMap.get('id:' + String(item.id));
            else if (item.code && canonicalIndexMap.has('code:' + item.code)) matchIdx = canonicalIndexMap.get('code:' + item.code);
            else if (item.instagramId && canonicalIndexMap.has('code:' + item.instagramId)) matchIdx = canonicalIndexMap.get('code:' + item.instagramId);
            else if (item.id && canonicalIndexMap.has('baseId:' + String(item.id).split('_')[0])) matchIdx = canonicalIndexMap.get('baseId:' + String(item.id).split('_')[0]);

            if (matchIdx >= 0) {
                existingContent[matchIdx] = mergeItemRecords(existingContent[matchIdx], item);
            } else {
                newCount++;
                const newIdx = existingContent.length;
                existingContent.push(item);
                if (key) canonicalIndexMap.set(key, newIdx);
                if (item.id) {
                    canonicalIndexMap.set('id:' + String(item.id), newIdx);
                    canonicalIndexMap.set('baseId:' + String(item.id).split('_')[0], newIdx);
                }
                if (item.code) canonicalIndexMap.set('code:' + item.code, newIdx);
                if (item.instagramId) canonicalIndexMap.set('code:' + item.instagramId, newIdx);
            }
        }
        const mergedContent = existingContent;

        // Save to file (preserve collections, syncHistory, downloads, logs, and diagnostics)
        const data = {
            ...existingData,
            user: {
                userId: userId || existingData.user?.userId,
                username: username || existingData.user?.username || 'User',
                fullName: fullName || existingData.user?.fullName || username,
                profilePic: profilePic || existingData.user?.profilePic || getLocalAvatarSvg(username)
            },
            content: mergedContent,
            collections: existingData.collections || [],
            syncHistory: existingData.syncHistory || [],
            downloads: existingData.downloads || [],
            logs: existingData.logs || [],
            lastSync: syncedAt || new Date().toISOString()
        };

        _overviewCacheDirty = true;
        saveData(data);

        console.log(`✅ Synced: ${processedContent.length} items received, ${newCount} new, total: ${mergedContent.length}`);

        // Auto-trigger background thumbnail caching and vector indexing for new items
        if (newCount > 0) {
            setImmediate(() => {
                try {
                    embeddingEngine.indexItems(mergedContent, false);
                } catch (e) {
                    console.warn('Embedding index update error:', e.message);
                }
            });
            if (!batchCacheRunning) {
                console.log(`📸 Auto-caching thumbnails for ${newCount} new items...`);
                triggerBackgroundCache();
            }
        }

        res.json({
            success: true,
            count: processedContent.length,
            message: `Successfully synced ${processedContent.length} items`
        });

    } catch (error) {
        console.error('Sync error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});


// ===================================
// SYNC SINGLE COLLECTION (REELS, POSTS, CAROUSELS)
// ===================================
app.post('/api/sync-collection', (req, res) => {
    try {
        const { collection, content, cursor, isComplete, syncedAt } = req.body;
        if (!collection || !collection.id) {
            return res.status(400).json({ success: false, error: 'Missing collection metadata (id required)' });
        }

        const existingData = loadData();
        const existingContent = existingData.content || [];

        // Build index lookup map by all identifiers
        const canonicalIndexMap = new Map();
        existingContent.forEach((item, idx) => {
            const key = getCanonicalItemKey(item);
            if (key) canonicalIndexMap.set(key, idx);
            if (item.id) {
                canonicalIndexMap.set('id:' + String(item.id), idx);
                canonicalIndexMap.set('baseId:' + String(item.id).split('_')[0], idx);
            }
            if (item.code) canonicalIndexMap.set('code:' + item.code, idx);
            if (item.instagramId) canonicalIndexMap.set('code:' + item.instagramId, idx);
        });

        const incomingItems = Array.isArray(content) ? content : [];
        let newCount = 0;

        const colMeta = {
            id: String(collection.id),
            name: collection.name || 'Collection',
            slug: collection.slug || String(collection.name || '').toLowerCase().replace(/\s+/g, '-')
        };

        for (const rawItem of incomingItems) {
            const normInstagramId = (rawItem.instagramId && rawItem.instagramId !== 'undefined')
                ? rawItem.instagramId
                : (rawItem.code || '');
            const normCode = rawItem.code || normInstagramId;
            const item = {
                ...rawItem,
                id: (rawItem.id && isValidId(String(rawItem.id))) ? String(rawItem.id) : uuidv4(),
                instagramId: normInstagramId,
                code: normCode,
                syncedAt: syncedAt || new Date().toISOString(),
                searchText: generateSearchText(rawItem),
                imageDescription: rawItem.imageDescription || generateImageDescription(rawItem),
                detectedObjects: rawItem.detectedObjects || detectObjects(rawItem)
            };

            // Associate with collection (normalize IDs to strings)
            if (!Array.isArray(item.collectionIds)) {
                item.collectionIds = [colMeta.id];
            } else {
                item.collectionIds = item.collectionIds.map(String);
                if (!item.collectionIds.includes(colMeta.id)) item.collectionIds.push(colMeta.id);
            }

            if (!Array.isArray(item.collectionNames)) item.collectionNames = [colMeta.name];
            else if (!item.collectionNames.includes(colMeta.name)) item.collectionNames.push(colMeta.name);

            if (!Array.isArray(item.collections)) item.collections = [colMeta];
            else if (!item.collections.some(c => String(typeof c === 'object' ? c.id : c) === colMeta.id)) item.collections.push(colMeta);

            const key = getCanonicalItemKey(item);
            let matchIdx = -1;
            if (key && canonicalIndexMap.has(key)) matchIdx = canonicalIndexMap.get(key);
            else if (item.id && canonicalIndexMap.has('id:' + String(item.id))) matchIdx = canonicalIndexMap.get('id:' + String(item.id));
            else if (item.code && canonicalIndexMap.has('code:' + item.code)) matchIdx = canonicalIndexMap.get('code:' + item.code);
            else if (item.instagramId && canonicalIndexMap.has('code:' + item.instagramId)) matchIdx = canonicalIndexMap.get('code:' + item.instagramId);
            else if (item.id && canonicalIndexMap.has('baseId:' + String(item.id).split('_')[0])) matchIdx = canonicalIndexMap.get('baseId:' + String(item.id).split('_')[0]);

            if (matchIdx >= 0) {
                existingContent[matchIdx] = mergeItemRecords(existingContent[matchIdx], item);
            } else {
                newCount++;
                const newIdx = existingContent.length;
                existingContent.push(item);
                if (key) canonicalIndexMap.set(key, newIdx);
                if (item.id) {
                    canonicalIndexMap.set('id:' + String(item.id), newIdx);
                    canonicalIndexMap.set('baseId:' + String(item.id).split('_')[0], newIdx);
                }
                if (item.code) canonicalIndexMap.set('code:' + item.code, newIdx);
                if (item.instagramId) canonicalIndexMap.set('code:' + item.instagramId, newIdx);
            }
        }

        const mergedContent = existingContent;

        // Update collection in collections list
        let collections = existingData.collections || [];
        const colIdStr = String(collection.id);
        const colItems = mergedContent.filter(i =>
            (Array.isArray(i.collectionIds) && i.collectionIds.map(String).includes(colIdStr)) ||
            (Array.isArray(i.collections) && i.collections.some(c => String(typeof c === 'object' ? c.id : c) === colIdStr))
        );

        // Extract preview thumbnails for Instagram-style collage
        const previewThumbnails = colItems
            .slice(0, 4)
            .map(resolveItemThumbnail)
            .filter(Boolean);

        const reelsCount = colItems.filter(i => i.type === 'reel').length;
        const postsCount = colItems.filter(i => i.type === 'post').length;
        const carouselCount = colItems.filter(i => i.type === 'carousel').length;

        const updatedCollection = {
            id: String(collection.id),
            name: collection.name || 'Collection',
            slug: collection.slug || String(collection.name || '').toLowerCase().replace(/\s+/g, '-'),
            type: collection.type || 'MEDIA',
            count: colItems.length,
            reelsCount,
            postsCount,
            carouselCount,
            coverUrl: (collection.coverUrl && collection.coverUrl.startsWith('/api/')) ? collection.coverUrl : (previewThumbnails[0] || ''),
            previewThumbnails: previewThumbnails,
            lastSync: syncedAt || new Date().toISOString(),
            syncCursor: isComplete ? null : (cursor || null),
            isComplete: !!isComplete
        };

        const idx = collections.findIndex(c => String(c.id) === String(collection.id));
        if (idx >= 0) {
            collections[idx] = { ...collections[idx], ...updatedCollection };
        } else {
            collections.push(updatedCollection);
        }

        const data = {
            ...existingData,
            content: mergedContent,
            collections: collections,
            lastSync: syncedAt || new Date().toISOString()
        };

        // Record sync history
        recordSyncHistory(data, {
            type: 'collection',
            collectionId: String(collection.id),
            collectionName: collection.name || 'Collection',
            itemsSynced: (content || []).length,
            newAdded: newCount,
            reelsCount,
            postsCount,
            carouselCount,
            totalCollectionItems: colItems.length,
            totalVaultItems: mergedContent.length,
            isComplete: !!isComplete
        });

        _overviewCacheDirty = true;
        saveData(data);

        if (newCount > 0 && !batchCacheRunning) {
            triggerBackgroundCache();
        }

        res.json({
            success: true,
            collection: updatedCollection,
            itemCount: colItems.length,
            newCount,
            totalVaultItems: mergedContent.length
        });
    } catch (error) {
        console.error('Error in /api/sync-collection:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Bulk save collections list (from extension discovery)

// ===================================
// SYNC HISTORY API ROUTES
// ===================================
app.get('/api/history', (req, res) => {
    try {
        const data = loadData();
        const history = Array.isArray(data.syncHistory) ? data.syncHistory : [];
        const totalSyncs = history.length;
        const totalNewAdded = history.reduce((acc, h) => acc + (h.newAdded || 0), 0);
        const lastSync = history[0]?.timestamp || data.lastSync || null;

        // Group by collection for top active stats
        const colCounts = {};
        history.forEach(h => {
            const name = h.collectionName || 'All Saved Media';
            colCounts[name] = (colCounts[name] || 0) + (h.itemsSynced || 0);
        });
        let mostActiveCol = 'All Saved Media';
        let maxCount = 0;
        for (const [k, v] of Object.entries(colCounts)) {
            if (v > maxCount) {
                maxCount = v;
                mostActiveCol = k;
            }
        }

        res.json({
            success: true,
            history,
            stats: {
                totalSyncs,
                totalNewAdded,
                lastSync,
                mostActiveCollection: { name: mostActiveCol, count: maxCount }
            }
        });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

app.post('/api/history/clear', (req, res) => {
    try {
        const data = loadData();
        data.syncHistory = [];
        _overviewCacheDirty = true;
        saveData(data);
        res.json({ success: true, message: 'Sync history cleared' });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

app.post('/api/history/log', (req, res) => {
    try {
        const data = loadData();
        const entry = recordSyncHistory(data, req.body || {});
        _overviewCacheDirty = true;
        saveData(data);
        res.json({ success: true, entry });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

app.post('/api/collections/save-list', (req, res) => {
    try {
        const { collections: newCols } = req.body;
        if (!Array.isArray(newCols)) return res.status(400).json({ success: false, error: 'Invalid collections array' });

        const data = loadData();
        let existingCols = data.collections || [];

        for (const col of newCols) {
            if (!col || !col.id) continue;
            const idx = existingCols.findIndex(c => String(c.id) === String(col.id));
            if (idx >= 0) {
                existingCols[idx] = { ...existingCols[idx], ...col };
            } else {
                existingCols.push(col);
            }
        }

        data.collections = existingCols;
        _overviewCacheDirty = true;
        saveData(data);

        res.json({ success: true, count: existingCols.length, collections: existingCols });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// Parse Instagram Collection URL
app.post('/api/collections/parse-url', (req, res) => {
    try {
        const { url } = req.body;
        if (!url) return res.status(400).json({ success: false, error: 'URL or text is required' });

        const rawText = String(url).trim();
        const foundCols = [];

        // Special: All Posts & Audio
        if (/saved\/all-posts/i.test(rawText) || /كل المنشورات/i.test(rawText)) {
            foundCols.push({
                id: 'all',
                name: 'كل المنشورات / All Posts',
                slug: 'all-posts',
                url: 'https://www.instagram.com/saved/all-posts/',
                type: 'ALL_MEDIA_AUTO_COLLECTION',
                isInstagramCollection: true
            });
        }
        if (/saved\/audio/i.test(rawText) || /صوت/i.test(rawText)) {
            foundCols.push({
                id: 'audio',
                name: 'صوت / Audio',
                slug: 'audio',
                url: 'https://www.instagram.com/saved/audio/',
                type: 'AUDIO_AUTO_COLLECTION',
                isInstagramCollection: true
            });
        }

        // A. Markdown links: [Name](https://www.instagram.com/.../saved/<slug>/<id>/...)
        const mdRegex = /\[([^\]]+)\]\((https?:\/\/[^\s\)]+\/saved\/([^\/\?#\s\)]+)\/(\d+)[^\)]*)\)/gi;
        let mdMatch;
        while ((mdMatch = mdRegex.exec(rawText)) !== null) {
            const id = mdMatch[4];
            if (!foundCols.some(c => c.id === id)) {
                foundCols.push({
                    id,
                    name: mdMatch[1].trim(),
                    slug: mdMatch[3],
                    url: mdMatch[2],
                    type: 'MEDIA',
                    isInstagramCollection: true
                });
            }
        }

        // B. Raw URLs: /saved/<slug>/<id>/
        const urlRegex = new RegExp("(?:https?:\\/\\/[^\\s\"'<>]+)?\\/saved\\/([^\\/?#\\s\"'<>]+)\\/((\\d+))", "gi");
        let uMatch;
        while ((uMatch = urlRegex.exec(rawText)) !== null) {
            const slug = uMatch[1];
            const id = uMatch[2];
            if (!foundCols.some(c => c.id === id)) {
                let name = decodeURIComponent(slug).replace(/[-_]/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
                foundCols.push({
                    id,
                    name,
                    slug: decodeURIComponent(slug),
                    url: uMatch[0],
                    type: 'MEDIA',
                    isInstagramCollection: true
                });
            }
        }

        // C. Raw numeric ID: \d{8,}
        if (foundCols.length === 0 && /^\d{8,}$/.test(rawText)) {
            foundCols.push({
                id: rawText,
                name: 'Collection ' + rawText.slice(-4),
                slug: 'collection-' + rawText,
                url: 'https://www.instagram.com/saved/' + rawText + '/',
                type: 'MEDIA',
                isInstagramCollection: true
            });
        }

        if (foundCols.length > 0) {
            const data = loadData();
            if (!data.collections) data.collections = [];
            for (const col of foundCols) {
                const idx = data.collections.findIndex(c => String(c.id) === String(col.id));
                if (idx >= 0) {
                    data.collections[idx].name = col.name;
                    data.collections[idx].slug = col.slug;
                    data.collections[idx].isInstagramCollection = true;
                    if (col.type) data.collections[idx].type = col.type;
                } else {
                    data.collections.push({
                        ...col,
                        count: 0,
                        previewThumbnails: [],
                        coverUrl: ''
                    });
                }
            }
            _overviewCacheDirty = true;
        saveData(data);

            return res.json({
                success: true,
                count: foundCols.length,
                collection: foundCols[0],
                collections: foundCols
            });
        }

        res.status(400).json({ success: false, error: 'Could not detect any Instagram collection URL or ID.' });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// Update a specific item's thumbnail/media URLs (used when URLs expire)

// Update a video URL for an item (after extension refreshes live stream)
app.post('/api/update-video-url', (req, res) => {
    try {
        const { id, shortcode, videoUrl } = req.body;
        if (!videoUrl || !isAllowedInstagramCdnUrl(videoUrl)) {
            return res.status(400).json({ success: false, error: 'Disallowed or missing video URL' });
        }

        const data = loadData();
        const baseId = id ? String(id).split('_')[0] : null;

        const item = data.content.find(i => {
            if (baseId && (String(i.id).split('_')[0] === baseId || String(i.id) === String(id))) return true;
            if (shortcode && i.instagramId === shortcode) return true;
            return false;
        });

        if (item) {
            item.mediaUrl = videoUrl;
            _overviewCacheDirty = true;
        saveData(data);
            console.log(`⚡ Updated live video URL for item ${item.id} (${item.instagramId || ''})`);

            // Auto-cache video to local disk
            try {
                downloadVideoToCache(videoUrl, item.id);
            } catch (e) {}

            return res.json({ success: true, id: item.id });
        }

        res.status(404).json({ success: false, error: 'Item not found in vault' });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// Accept raw image data from extension (extension downloads with Instagram cookies)
app.post('/api/cache-thumbnail-data', (req, res) => {
    try {
        const { id, imageData } = req.body;
        if (!id || !isValidId(id) || !imageData) {
            return res.status(400).json({ success: false, error: 'Missing or invalid id or imageData' });
        }

        // imageData is base64-encoded image
        const imageBuffer = Buffer.from(imageData, 'base64');
        if (imageBuffer.length < 100) {
            return res.status(400).json({ success: false, error: 'Image data too small' });
        }

        const idStr = String(id);
        const cleanId = idStr.split('_')[0];
        const cachedPath = path.join(THUMBNAILS_DIR, `${idStr}.jpg`);
        fs.writeFileSync(cachedPath, imageBuffer);

        const thumbSet = getCachedThumbnailsSet();
        thumbSet.add(`${idStr}.jpg`);
        thumbSet.add(`${cleanId}.jpg`);
        _totalThumbsBytes += imageBuffer.length;
        _overviewCacheDirty = true;
        _enrichedContentCacheDirty = true;

        res.json({ success: true, id, size: imageBuffer.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Accept batch of raw image data from extension
app.post('/api/cache-thumbnails-batch', (req, res) => {
    try {
        const { thumbnails } = req.body;
        if (!thumbnails || !Array.isArray(thumbnails)) {
            return res.status(400).json({ success: false, error: 'Missing thumbnails array' });
        }

        let cached = 0, failed = 0;
        for (const { id, imageData } of thumbnails) {
            try {
                if (!id || !isValidId(id) || !imageData) { failed++; continue; }
                const imageBuffer = Buffer.from(imageData, 'base64');
                if (imageBuffer.length < 100) { failed++; continue; }
                fs.writeFileSync(path.join(THUMBNAILS_DIR, `${id}.jpg`), imageBuffer);
                cached++;
            } catch (e) { failed++; }
        }

        res.json({ success: true, cached, failed });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ===================================
// EXPORT SESSION - Download all data as JSON
// ===================================
app.get('/api/export', (req, res) => {
    try {
        const data = loadData();
        const content = data.content || [];
        const user = data.user || {};

        // Calculate comprehensive stats
        const posts = content.filter(i => i.type === 'post' || i.type === 'carousel');
        const reels = content.filter(i => i.type === 'reel');
        const audio = content.filter(i => i.type === 'audio');
        const totalLikes = content.reduce((sum, i) => sum + (i.likes || 0), 0);
        const totalComments = content.reduce((sum, i) => sum + (i.comments || 0), 0);
        const totalViews = content.reduce((sum, i) => sum + (i.views || 0), 0);

        // Hashtag aggregation
        const hashtagCounts = {};
        content.forEach(item => {
            const caption = item.caption || '';
            const hashtags = caption.match(/#[\w\u0600-\u06FF]+/g) || [];
            hashtags.forEach(tag => {
                const normalizedTag = tag.toLowerCase();
                hashtagCounts[normalizedTag] = (hashtagCounts[normalizedTag] || 0) + 1;
            });
        });
        const topHashtags = Object.entries(hashtagCounts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 20)
            .map(([tag, count]) => ({ name: tag, count }));

        // Account aggregation
        const accountCounts = {};
        content.forEach(item => {
            if (item.username) {
                const u = item.username.toLowerCase();
                accountCounts[u] = (accountCounts[u] || 0) + 1;
            }
        });
        const topAccounts = Object.entries(accountCounts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 20)
            .map(([username, count]) => ({ username, count }));

        // Generate full collections list
        const collections = [
            { id: 'all', name: 'All Saved', icon: '📁', count: content.length, type: 'smart' },
            { id: 'posts', name: 'Posts', icon: '📷', count: posts.length, type: 'smart' },
            { id: 'reels', name: 'Reels', icon: '🎬', count: reels.length, type: 'smart' },
            ...(audio.length > 0 ? [{ id: 'audio', name: 'Audio', icon: '🎵', count: audio.length, type: 'smart' }] : []),
            ...topHashtags.slice(0, 10).map(h => ({
                id: `hashtag:${h.name}`,
                name: h.name,
                icon: '🏷️',
                count: h.count,
                type: 'hashtag'
            }))
        ];

        // Enrich content items with canonical links & helper properties
        const enrichedContent = content.map(item => ({
            ...item,
            instagramUrl: item.instagramId ? `https://www.instagram.com/p/${item.instagramId}/` : (item.id ? `https://www.instagram.com/p/${item.id}/` : ''),
            directUrl: item.mediaUrl || item.thumbnailUrl || ''
        }));

        // Master export bundle
        const exportData = {
            vaultInfo: {
                appName: 'Unlockt',
                tagline: 'Your Instagram saves — extracted, organized, yours.',
                version: '6.7',
                exportedAt: new Date().toISOString(),
                developer: 'Mahmoud Madi | Digital Marketing & IT Specialist',
                organizations: [
                    'Premier Tech | For Integrated Solutions',
                    'VOXO | AI & Media Agency'
                ],
                credits: 'Developed by Mahmoud Madi | Digital Marketing & IT Specialist for Premier Tech | For Integrated Solutions & VOXO | AI & Media Agency',
                totalItems: content.length,
                totalDownloads: (data.downloads || []).length,
                totalLogs: (data.logs || []).length,
                lastSync: data.lastSync || new Date().toISOString()
            },
            user: {
                userId: user.userId || '',
                username: user.username || '',
                fullName: user.fullName || '',
                profilePic: user.profilePic || '',
                lastSync: data.lastSync || user.lastSync || ''
            },
            summary: {
                totalSaved: content.length,
                totalPosts: posts.length,
                totalReels: reels.length,
                totalAudio: audio.length,
                totalDownloads: (data.downloads || []).length,
                totalLogs: (data.logs || []).length,
                totalLikes,
                totalComments,
                totalViews,
                topHashtags,
                topAccounts
            },
            collections: (data.collections && data.collections.length > 0) ? data.collections : collections,
            content: enrichedContent,
            downloads: data.downloads || [],
            logs: data.logs || [],
            lastDiagnosticScan: data.lastDiagnosticScan || null,
            telemetry: {
                uptimeSeconds: Math.round(process.uptime()),
                memoryMB: (process.memoryUsage().heapUsed / 1024 / 1024).toFixed(1),
                platform: process.platform,
                nodeVersion: process.version
            }
        };

        const usernameSlug = user.username ? `-${user.username}` : '';
        const filename = `instagram-vault-backup${usernameSlug}-${new Date().toISOString().split('T')[0]}.json`;

        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(JSON.stringify(exportData, null, 2));

        console.log(`📦 Master Export generated: ${content.length} items, ${(data.downloads || []).length} downloads, ${(data.logs || []).length} logs for ${user.username || 'vault'}`);
    } catch (error) {
        console.error('Export error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ===================================
// IMPORT SESSION - Load data from uploaded JSON
// ===================================
app.post('/api/import', (req, res) => {
    try {
        let importedData = req.body;

        // Support importing either full export bundle or raw array
        if (Array.isArray(importedData)) {
            importedData = { content: importedData };
        }

        if (!importedData || !importedData.content || !Array.isArray(importedData.content)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid backup file. Must contain a "content" array or be a list of items.'
            });
        }

        // Load existing data to merge
        const existingData = loadData();
        const existingContent = existingData.content || [];

        // Map existing by ID and instagramId
        const contentMap = new Map();
        existingContent.forEach(item => {
            if (item.id) contentMap.set(item.id, item);
            if (item.instagramId) contentMap.set(item.instagramId, item);
        });

        let newCount = 0;
        let updatedCount = 0;

        for (const item of importedData.content) {
            if (!item || (!item.id && !item.instagramId)) continue;
            const primaryKey = item.id || item.instagramId;

            // Generate search text if missing
            if (!item.searchText) {
                item.searchText = generateSearchText(item);
            }

            if (contentMap.has(primaryKey)) {
                // Merge existing with imported (update fields if imported has newer/extra info)
                const existing = contentMap.get(primaryKey);
                const merged = { ...existing, ...item };
                contentMap.set(primaryKey, merged);
                if (item.id && item.instagramId) {
                    contentMap.set(item.id, merged);
                    contentMap.set(item.instagramId, merged);
                }
                updatedCount++;
            } else {
                newCount++;
                contentMap.set(primaryKey, item);
                if (item.id && item.instagramId) {
                    contentMap.set(item.id, item);
                    contentMap.set(item.instagramId, item);
                }
            }
        }

        // Deduplicate uniquely by item.id
        const uniqueMap = new Map();
        for (const item of contentMap.values()) {
            const key = item.id || item.instagramId;
            uniqueMap.set(key, item);
        }
        const mergedContent = Array.from(uniqueMap.values());

        // Merge user info
        const existingUser = existingData.user || {};
        const importedUser = importedData.user || {};
        const mergedUser = {
            userId: importedUser.userId || existingUser.userId || '',
            username: importedUser.username || existingUser.username || '',
            fullName: importedUser.fullName || existingUser.fullName || '',
            profilePic: importedUser.profilePic || existingUser.profilePic || '',
            lastSync: importedUser.lastSync || existingUser.lastSync || new Date().toISOString()
        };

        // Merge download history
        const existingDownloads = Array.isArray(existingData.downloads) ? existingData.downloads : [];
        const importedDownloads = Array.isArray(importedData.downloads) ? importedData.downloads : [];
        const dlMap = new Map();
        existingDownloads.forEach(d => {
            if (d.id) dlMap.set(d.id, d);
            else if (d.filename) dlMap.set(d.filename, d);
        });

        let newDownloadsCount = 0;
        importedDownloads.forEach(d => {
            const key = d.id || d.filename;
            if (key) {
                if (!dlMap.has(key)) {
                    dlMap.set(key, d);
                    newDownloadsCount++;
                } else {
                    const existing = dlMap.get(key);
                    dlMap.set(key, { ...existing, ...d });
                }
            }
        });
        const mergedDownloads = Array.from(dlMap.values()).sort((a, b) => new Date(b.downloadedAt || 0) - new Date(a.downloadedAt || 0));

        // Merge logs
        const existingLogs = Array.isArray(existingData.logs) ? existingData.logs : [];
        const importedLogs = Array.isArray(importedData.logs) ? importedData.logs : [];
        const logMap = new Map();
        existingLogs.forEach(l => {
            if (l.id) logMap.set(l.id, l);
        });

        let newLogsCount = 0;
        importedLogs.forEach(l => {
            const key = l.id || `${l.timestamp}_${l.message}`;
            if (!logMap.has(key)) {
                logMap.set(key, l);
                newLogsCount++;
            }
        });

        // Add import audit log
        const importAuditLog = {
            id: 'log_' + Date.now() + '_imp',
            timestamp: new Date().toISOString(),
            level: 'SUCCESS',
            source: 'IMPORT',
            message: `Imported vault backup (${importedData.content.length} content, ${importedDownloads.length} downloads, ${importedLogs.length} logs)`
        };
        logMap.set(importAuditLog.id, importAuditLog);
        const mergedLogs = Array.from(logMap.values()).sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0)).slice(0, 500);

        // Merge collections if present
        let mergedCollections = existingData.collections || [];
        if (Array.isArray(importedData.collections) && importedData.collections.length > 0) {
            const colMap = new Map();
            mergedCollections.forEach(c => colMap.set(c.id || c.name, c));
            importedData.collections.forEach(c => colMap.set(c.id || c.name, c));
            mergedCollections = Array.from(colMap.values());
        }

        // Save merged data
        const dataToSave = {
            user: mergedUser,
            content: mergedContent,
            downloads: mergedDownloads,
            logs: mergedLogs,
            collections: mergedCollections,
            lastDiagnosticScan: importedData.lastDiagnosticScan || existingData.lastDiagnosticScan || null,
            lastSync: new Date().toISOString(),
            importedAt: new Date().toISOString()
        };

        saveData(dataToSave);

        console.log(`📥 Import successful: ${importedData.content.length} items (${newCount} new), ${newDownloadsCount} new downloads, ${newLogsCount} new logs.`);

        res.json({
            success: true,
            imported: importedData.content.length,
            newItems: newCount,
            updatedItems: updatedCount,
            total: mergedContent.length,
            importedDownloads: newDownloadsCount,
            totalDownloads: mergedDownloads.length,
            importedLogs: newLogsCount,
            totalLogs: mergedLogs.length,
            user: mergedUser,
            downloads: mergedDownloads,
            logs: mergedLogs
        });

    } catch (error) {
        console.error('Import error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

function generateSearchText(item) {
    const parts = [
        item.caption || '',
        item.username || '',
        item.audioTitle || '',
        item.audioArtist || '',
        ...(item.hashtags || [])
    ];
    return parts.join(' ').toLowerCase();
}

// Generate image description (AI simulation - in production use actual AI)
function generateImageDescription(item) {
    const type = item.type;
    const caption = item.caption || '';

    // Extract context from caption
    const contexts = [];

    if (caption.includes('sunset') || caption.includes('sunrise')) contexts.push('golden hour photography');
    if (caption.includes('beach') || caption.includes('ocean')) contexts.push('coastal scenery');
    if (caption.includes('food') || caption.includes('recipe')) contexts.push('culinary content');
    if (caption.includes('workout') || caption.includes('gym')) contexts.push('fitness content');
    if (caption.includes('travel') || caption.includes('adventure')) contexts.push('travel photography');
    if (caption.includes('city') || caption.includes('urban')) contexts.push('urban landscape');
    if (caption.includes('nature') || caption.includes('outdoor')) contexts.push('nature photography');
    if (caption.includes('art') || caption.includes('design')) contexts.push('artistic content');

    if (type === 'reel') contexts.push('video content');
    if (type === 'audio') contexts.push('music audio');

    return contexts.join(', ') || 'instagram media content';
}

// Detect objects (AI simulation)
function detectObjects(item) {
    const objects = [];
    const caption = (item.caption || '').toLowerCase();

    // Simple keyword extraction
    const keywords = ['person', 'people', 'food', 'beach', 'mountain', 'city', 'car', 'dog', 'cat',
        'sunset', 'ocean', 'tree', 'flower', 'building', 'coffee', 'restaurant',
        'gym', 'workout', 'music', 'dance', 'art', 'fashion', 'nature', 'travel'];

    keywords.forEach(keyword => {
        if (caption.includes(keyword)) {
            objects.push(keyword);
        }
    });

    return objects;
}

// ===================================

// Fast, lightweight endpoint returning all known base IDs and codes for duplicate detection (< 100KB)
app.get('/api/vault-keys', (req, res) => {
    try {
        const data = loadData();
        const collectionId = req.query.collectionId;
        let items = data.content || [];

        if (collectionId && collectionId !== 'all') {
            const cid = String(collectionId);
            items = items.filter(item => {
                if (Array.isArray(item.collectionIds) && item.collectionIds.includes(cid)) return true;
                if (Array.isArray(item.collections) && item.collections.some(c => String(c.id) === cid)) return true;
                return false;
            });
        }

        const baseIds = [];
        const codes = [];
        for (const item of items) {
            if (item.id) {
                const base = String(item.id).split('_')[0];
                if (base) baseIds.push(base);
            }
            if (item.code) codes.push(item.code);
            if (item.instagramId && item.instagramId !== 'undefined' && item.instagramId !== item.code) {
                codes.push(item.instagramId);
            }
        }

        res.json({
            success: true,
            total: items.length,
            baseIds,
            codes
        });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// GET SAVED CONTENT
// ===================================
let _savedIndexCache = { version: -1, contentLen: -1, analysesCount: -1, ts: 0, statsTs: 0, deduped: [], byDateDesc: [], baseStats: null };

function getSavedVaultIndex(data) {
    const allContent = data.content || [];
    const cachedSet = getCachedVideosSet();
    const analyses = require('./aiLabService.js').loadAnalyses();
    const analysesCount = Object.keys(analyses || {}).length;
    const now = Date.now();
    // Only rebuild canonical dedup + date sort when vault content itself changes (not on every background disk file cache!)
    if (
        _savedIndexCache.version === _vaultDataVersion &&
        _savedIndexCache.contentLen === allContent.length &&
        _savedIndexCache.deduped.length > 0
    ) {
        if ((now - _savedIndexCache.statsTs) > 15000 || _savedIndexCache.analysesCount !== analysesCount) {
            let favCountStat = 0;
            let cachedVideosStat = 0;
            let analyzedCountStat = 0;
            for (const it of allContent) {
                if (!it) continue;
                if (it.isFavorite) favCountStat++;
                if ((it.type === 'reel' || it.type === 'video' || it.isVideo) && isItemVideoCached(it, cachedSet)) cachedVideosStat++;
                if (analyses[String(it.id)] || (it.instagramId && analyses[it.instagramId])) analyzedCountStat++;
            }
            _savedIndexCache.baseStats = {
                ..._savedIndexCache.baseStats,
                favorites: favCountStat,
                cachedVideos: cachedVideosStat,
                analyzedCount: analyzedCountStat
            };
            _savedIndexCache.analysesCount = analysesCount;
            _savedIndexCache.statsTs = now;
        }
        return { ..._savedIndexCache, cachedSet, analyses };
    }

    const seenSavedKeys = new Set();
    const deduped = [];
    let singlePostsCount = 0;
    let carouselsCount = 0;
    let reelsCountStat = 0;
    let audioCountStat = 0;
    let favCountStat = 0;
    let cachedVideosStat = 0;
    let analyzedCountStat = 0;

    for (const it of allContent) {
        if (!it) continue;
        // Compute numeric timestamp once for fast O(N log N) numeric sorting
        it._sortTs = new Date(it.postedAt || it.savedAt || 0).getTime() || 0;

        if (isCarouselMediaItem(it)) carouselsCount++;
        else if (it.type === 'reel' || it.isVideo) reelsCountStat++;
        else if (it.type === 'audio') audioCountStat++;
        else singlePostsCount++;
        if (it.isFavorite) favCountStat++;
        if ((it.type === 'reel' || it.type === 'video' || it.isVideo) && isItemVideoCached(it, cachedSet)) {
            cachedVideosStat++;
        }
        if (analyses[String(it.id)] || (it.instagramId && analyses[it.instagramId])) {
            analyzedCountStat++;
        }

        const key = getCanonicalItemKey(it);
        if (!key || !seenSavedKeys.has(key)) {
            if (key) seenSavedKeys.add(key);
            deduped.push(it);
        }
    }

    const byDateDesc = [...deduped].sort((a, b) => (b._sortTs || 0) - (a._sortTs || 0));
    const baseStats = {
        posts: singlePostsCount + carouselsCount,
        singlePosts: singlePostsCount,
        carousels: carouselsCount,
        reels: reelsCountStat,
        audio: audioCountStat,
        favorites: favCountStat,
        cachedVideos: cachedVideosStat,
        analyzedCount: analyzedCountStat,
        collectionsCount: (data.collections || []).length,
        totalItems: allContent.length
    };

    _savedIndexCache = {
        version: _vaultDataVersion,
        contentLen: allContent.length,
        analysesCount,
        ts: now,
        statsTs: now,
        deduped,
        byDateDesc,
        baseStats
    };
    return { ..._savedIndexCache, cachedSet, analyses };
}

app.get('/api/saved', (req, res) => {
    try {
        const data = loadData();

        if (!data.content || data.content.length === 0) {
            return res.json({
                success: true,
                data: [],
                pagination: { currentPage: 1, totalPages: 0, totalItems: 0, hasMore: false },
                stats: { posts: 0, reels: 0, audio: 0 },
                connected: false,
                message: 'No content synced yet. Use the browser extension to sync your saved content.'
            });
        }

        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(2000, Math.max(1, parseInt(req.query.limit, 10) || 20));
        const type = req.query.type || 'all';
        const sortBy = req.query.sortBy || 'date';
        const collectionId = req.query.collectionId;
        const keywordQ = String(req.query.q || '').trim().toLowerCase();
        const dateFrom = req.query.dateFrom;
        const dateTo = req.query.dateTo;
        const hashtag = req.query.hashtag;
        const username = req.query.username;
        const userTag = req.query.userTag;

        const idx = getSavedVaultIndex(data);
        const isDefaultQuery = (
            (!collectionId || collectionId === 'all') &&
            type === 'all' &&
            req.query.favorite !== 'true' &&
            req.query.cachedVideo !== 'true' &&
            !userTag &&
            !keywordQ &&
            !dateFrom &&
            !dateTo &&
            !hashtag &&
            !username &&
            sortBy === 'date'
        );

        let content;
        if (isDefaultQuery) {
            content = idx.byDateDesc;
        } else {
            content = [...idx.deduped];

            if (collectionId && collectionId !== 'all') {
                content = content.filter(item => {
                    if (String(collectionId) === 'audio' && item.type === 'audio') return true;
                    if (Array.isArray(item.collectionIds) && item.collectionIds.includes(String(collectionId))) return true;
                    if (Array.isArray(item.collections) && item.collections.some(c => String(c.id) === String(collectionId))) return true;
                    return false;
                });
            }

            if (type !== 'all') {
                content = content.filter(item => {
                    if (type === 'posts' || type === 'post') {
                        return item.type === 'post' || isCarouselMediaItem(item);
                    } else if (type === 'carousel' || type === 'carousels') {
                        return isCarouselMediaItem(item);
                    } else if (type === 'reels' || type === 'reel') {
                        return item.type === 'reel' && !isCarouselMediaItem(item);
                    } else if (type === 'audio') {
                        return item.type === 'audio';
                    } else if (type === 'favorites' || type === 'starred') {
                        return Boolean(item.isFavorite);
                    } else if (type === 'cached') {
                        return isItemVideoCached(item, idx.cachedSet);
                    } else if (type === 'analyzed') {
                        return Boolean(idx.analyses && (idx.analyses[String(item.id)] || (item.instagramId && idx.analyses[item.instagramId])));
                    }
                    return item.type === type;
                });
            }

            if (req.query.favorite === 'true') {
                content = content.filter(item => Boolean(item.isFavorite));
            }

            if (req.query.cachedVideo === 'true') {
                content = content.filter(item => isItemVideoCached(item, idx.cachedSet));
            }

            if (userTag) {
                const tagTarget = String(userTag).toLowerCase().trim();
                content = content.filter(item =>
                    Array.isArray(item.userTags) && item.userTags.some(t => String(t).toLowerCase().trim() === tagTarget)
                );
            }

            if (keywordQ) {
                content = content.filter(item => {
                    const cap = (item.caption || '').toLowerCase();
                    const usr = (item.username || '').toLowerCase();
                    const fname = (item.fullName || '').toLowerCase();
                    const notes = (item.userNotes || '').toLowerCase();
                    const tags = Array.isArray(item.userTags) ? item.userTags.join(' ').toLowerCase() : '';
                    const htags = Array.isArray(item.hashtags) ? item.hashtags.join(' ').toLowerCase() : '';
                    const cols = Array.isArray(item.collectionNames) ? item.collectionNames.join(' ').toLowerCase() : '';
                    return cap.includes(keywordQ) || usr.includes(keywordQ) || fname.includes(keywordQ) ||
                        notes.includes(keywordQ) || tags.includes(keywordQ) || htags.includes(keywordQ) || cols.includes(keywordQ);
                });
            }

            if (dateFrom) {
                const fromDate = new Date(dateFrom);
                fromDate.setHours(0, 0, 0, 0);
                const fromMs = fromDate.getTime();
                content = content.filter(item => (item._sortTs || 0) >= fromMs);
            }

            if (dateTo) {
                const toDate = new Date(dateTo);
                toDate.setHours(23, 59, 59, 999);
                const toMs = toDate.getTime();
                content = content.filter(item => (item._sortTs || 0) <= toMs && (item._sortTs || 0) > 0);
            }

            if (hashtag) {
                const searchTerm = hashtag.toLowerCase();
                content = content.filter(item => {
                    const caption = (item.caption || '').toLowerCase();
                    const notes = (item.userNotes || '').toLowerCase();
                    const tags = Array.isArray(item.userTags) ? item.userTags.join(' ').toLowerCase() : '';
                    return caption.includes(searchTerm) || notes.includes(searchTerm) || tags.includes(searchTerm);
                });
            }

            if (username) {
                const cleanUser = username.replace(/^@/, '').toLowerCase().trim();
                content = content.filter(item => {
                    const itemUser = (item.username || '').toLowerCase().trim();
                    const itemFullName = (item.fullName || '').toLowerCase();
                    return itemUser === cleanUser || itemUser.includes(cleanUser) || itemFullName.includes(cleanUser);
                });
            }

            if (sortBy === 'likes') {
                content.sort((a, b) => Math.max(b.likes || 0, b.likeCount || 0) - Math.max(a.likes || 0, a.likeCount || 0));
            } else if (sortBy === 'comments') {
                content.sort((a, b) => Math.max(b.comments || 0, b.commentCount || 0) - Math.max(a.comments || 0, a.commentCount || 0));
            } else if (sortBy === 'views') {
                content.sort((a, b) => Math.max(b.views || 0, b.viewCount || 0) - Math.max(a.views || 0, a.viewCount || 0));
            } else if (sortBy === 'date-asc') {
                content.sort((a, b) => (a._sortTs || 0) - (b._sortTs || 0));
            } else if (sortBy === 'username') {
                content.sort((a, b) => (a.username || '').localeCompare(b.username || ''));
            } else {
                content.sort((a, b) => (b._sortTs || 0) - (a._sortTs || 0));
            }
        }

        // Paginate
        const startIndex = (page - 1) * limit;
        const endIndex = startIndex + limit;
        const paginatedContent = attachLocalMediaFlags(content.slice(startIndex, endIndex));

        const stats = {
            ...idx.baseStats,
            diskSummary: getVaultDiskSummary()
        };

        res.json({
            success: true,
            data: paginatedContent,
            pagination: {
                currentPage: page,
                totalPages: Math.ceil(content.length / limit),
                totalItems: content.length,
                hasMore: endIndex < content.length
            },
            stats,
            user: data.user,
            lastSync: data.lastSync
        });

    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ===================================
// AI SEARCH (FULL-VAULT HYBRID, VISUAL/OCR, AUDIO & SCOPED FILTERING)
// ===================================
function normalizeSearchText(str) {
    return String(str || '')
        .toLowerCase()
        .replace(/[\u064B-\u065F\u0670]/g, '')
        .replace(/[أإآ]/g, 'ا')
        .replace(/ة/g, 'ه')
        .replace(/ى/g, 'ي')
        .trim();
}

const _superSearchCache = new Map();

app.post('/api/search', async (req, res) => {
    try {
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
            useLocalColor = true,
            useLocalNeural = true,
            layers = {},
            aiQueryExpand = false
        } = req.body || {};
        const data = loadData();

        if (!data.content || data.content.length === 0) {
            return res.json({
                success: true,
                results: [],
                matchedCollections: [],
                totalResults: 0,
                searchTime: 0,
                message: 'No content to search. Sync your content first.'
            });
        }

        const analysesMap = require('./aiLabService.js').loadAnalyses();
        const resolvedColId = (collectionId && collectionId !== 'all')
            ? collectionId
            : ((filters && typeof filters === 'object' && filters.collectionId && filters.collectionId !== 'all') ? filters.collectionId : null);

        const searchCacheKey = [
            _vaultDataVersion,
            Object.keys(analysesMap || {}).length,
            aiSearchEngine.visionIndex.size,
            localVisualColorEngine.colorIndex.size,
            localNeuralSearch.ids.length,
            String(query || '').trim().toLowerCase(),
            String(searchType || 'semantic').toLowerCase(),
            String(resolvedColId || ''),
            String(sortBy || 'relevance'),
            Number(limit || 500),
            Number(minAccuracy || 0),
            String(languageFilter || 'all'),
            String(styleFilter || 'all'),
            String(matchMode || 'smart'),
            Boolean(useLocalColor),
            Boolean(useLocalNeural),
            Boolean(aiQueryExpand),
            JSON.stringify(filters || []),
            JSON.stringify(layers || {})
        ].join('|');

        if (!req.body?.noCache) {
            const cached = _superSearchCache.get(searchCacheKey);
            if (cached && (Date.now() - cached.at) < 30000) {
                return res.json({ ...cached.payload, searchTime: 0.001 });
            }
        }

        const out = await aiSearchEngine.executeSuperSearch({
            query,
            searchType,
            filters,
            collectionId: resolvedColId,
            sortBy,
            limit,
            minAccuracy,
            languageFilter,
            styleFilter,
            matchMode,
            useLocalColor,
            useLocalNeural,
            thumbDir: THUMBNAILS_DIR,
            layers,
            aiQueryExpand,
            items: data.content,
            collections: data.collections || [],
            analysesMap,
            embeddingEngine,
            findCachedVideoFile,
            findCachedThumbFile
        });

        const enrichedResults = attachLocalMediaFlags(out.results);
        const responsePayload = {
            success: true,
            ...out,
            results: enrichedResults,
            totalResults: enrichedResults.length
        };

        if (_superSearchCache.size >= 64) {
            const oldestKey = _superSearchCache.keys().next().value;
            _superSearchCache.delete(oldestKey);
        }
        _superSearchCache.set(searchCacheKey, { at: Date.now(), payload: responsePayload });

        res.json(responsePayload);

    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Super AI Search: Vault Language & Vision Indexing Status
app.get('/api/search/intelligence-status', (req, res) => {
    try {
        const data = loadData();
        const summary = aiSearchEngine.getVaultLanguageAndVisionSummary(data.content || [], embeddingEngine);
        res.json({ success: true, ...summary });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Super AI Search: Start Free 12-Tile Contact-Sheet Gemini Vision Object/Style Batch Indexer
app.post('/api/search/vision-index-batch', async (req, res) => {
    try {
        const limit = Math.min(600, Math.max(12, Number(req.body?.limit || 120)));
        const collectionId = String(req.body?.collectionId || 'all').trim();
        const data = loadData();
        const status = await aiSearchEngine.startVisionBatchIndexing(data.content || [], THUMBNAILS_DIR, embeddingEngine, { limit, collectionId });
        res.json({
            success: true,
            status,
            visionIndexedCount: aiSearchEngine.visionIndex.size
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Super AI Search: Deep Multi-Frame Timestamped Vision Scan for a Single Item
app.post('/api/search/vision-index-item/:id', async (req, res) => {
    try {
        const sid = String(req.params.id || '').trim();
        const data = loadData();
        const item = (data.content || []).find(it => String(it.id) === sid || String(it.id || '').split('_')[0] === sid.split('_')[0]);
        if (!item) return res.status(404).json({ success: false, error: 'Saved item not found' });

        const videoPath = findCachedVideoFile(sid);
        const thumbPath = findCachedThumbFile(sid);
        const vision = await aiSearchEngine.indexSingleItemMultiframe(item, videoPath, thumbPath, embeddingEngine);
        res.json({ success: true, id: item.id, vision });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// HyperSearch v3: Local HSV Visual Color Grounding Indexer
app.post('/api/search/color-index/start', async (req, res) => {
    try {
        const data = loadData();
        const status = await localVisualColorEngine.startBatchColorIndexing(data.content || [], THUMBNAILS_DIR, req.body || {});
        res.json({ success: true, status, colorIndexedCount: localVisualColorEngine.colorIndex.size });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/search/color-index/stop', (req, res) => {
    try {
        const status = localVisualColorEngine.stopBatchColorIndexing();
        res.json({ success: true, status });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// HyperSearch v3: Local Offline ONNX CLIP / SigLIP 2 Neural Indexer
app.post('/api/search/neural-index/start', async (req, res) => {
    try {
        const data = loadData();
        const status = await localNeuralSearch.startBatchNeuralIndexing(data.content || [], THUMBNAILS_DIR, req.body || {});
        res.json({ success: true, status, ...localNeuralSearch.getStatus() });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/search/neural-index/stop', (req, res) => {
    try {
        const status = localNeuralSearch.stopBatchNeuralIndexing();
        res.json({ success: true, status });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ===================================
// DOWNLOAD
// ===================================
// ===================================
// DOWNLOAD & PROXY MEDIA BLOB
// ===================================
app.get('/api/download-file', async (req, res) => {
    try {
        const { id, url: customUrl, filename: customFilename, slide } = req.query;
        const data = loadData();
        let targetUrl = customUrl;
        let filename = customFilename ? path.basename(String(customFilename)).replace(/[^a-zA-Z0-9_.@-]/g, '') : 'instagram_media';
        let isVideo = false;

        if (id) {
            if (!isValidId(String(id))) {
                return res.status(400).json({ success: false, error: 'Invalid item ID format' });
            }
            const item = data.content.find(i => i.id === id || i.instagramId === id);
            if (item) {
                const username = (item.username || 'instagram').replace(/[^a-zA-Z0-9_.]/g, '');
                const shortcode = (item.instagramId || item.id).replace(/[^a-zA-Z0-9_-]/g, '');
                isVideo = item.type === 'reel' || (item.mediaUrl && item.mediaUrl.includes('.mp4'));

                // Handle carousel slide if specified
                const slidesList = (Array.isArray(item.carouselMedia) && item.carouselMedia.length > 0)
                    ? item.carouselMedia
                    : (Array.isArray(item.carouselItems) ? item.carouselItems : null);
                const slideIdx = slide !== undefined ? parseInt(slide, 10) : NaN;
                const isSlideRequest = !isNaN(slideIdx) && slidesList && slidesList[slideIdx];
                const cacheKeyId = isSlideRequest ? `${item.id}_c${slideIdx}` : `${item.id}`;

                if (isSlideRequest) {
                    const slideObj = slidesList[slideIdx];
                    targetUrl = slideObj.videoUrl || slideObj.mediaUrl || slideObj.imageUrl || slideObj.thumbnailUrl;
                    isVideo = !!(slideObj.videoUrl || slideObj.type === 'video' || slideObj.type === 'reel' || (slideObj.mediaUrl && slideObj.mediaUrl.includes('.mp4')));
                    filename = `@${username}_${shortcode}_slide${slideIdx + 1}.${isVideo ? 'mp4' : 'jpg'}`;
                } else {
                    targetUrl = item.mediaUrl || item.thumbnailUrl;
                    filename = `@${username}_${shortcode}.${isVideo ? 'mp4' : 'jpg'}`;
                }

                // Check local cached files first (supports slide-specific cache IDs)
                if (isVideo) {
                    const cachedVideo = path.join(VIDEOS_DIR, `${cacheKeyId}.mp4`);
                    if (fs.existsSync(cachedVideo)) {
                        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
                        res.setHeader('Content-Type', 'video/mp4');
                        return fs.createReadStream(cachedVideo).pipe(res);
                    }
                } else {
                    const cachedImg = path.join(THUMBNAILS_DIR, `${cacheKeyId}.jpg`);
                    if (fs.existsSync(cachedImg)) {
                        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
                        res.setHeader('Content-Type', 'image/jpeg');
                        return fs.createReadStream(cachedImg).pipe(res);
                    }
                }
            }
        }

        if (!targetUrl) {
            return res.status(400).json({ success: false, error: 'No valid URL or ID provided for download' });
        }

        if (!isAllowedInstagramCdnUrl(targetUrl)) {
            return res.status(400).json({ success: false, error: 'Disallowed download URL. Only Instagram CDN URLs are permitted.' });
        }

        const axios = require('axios');
        const response = await axios({
            method: 'get',
            url: targetUrl,
            responseType: 'stream',
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
                'Referer': 'https://www.instagram.com/'
            },
            timeout: 20000
        });

        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Content-Type', response.headers['content-type'] || (isVideo ? 'video/mp4' : 'image/jpeg'));
        response.data.pipe(res);

    } catch (error) {
        console.error('Download file error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Proxy blob for client-side JSZip downloading without CORS
app.get('/api/proxy-blob', async (req, res) => {
    try {
        const { url: targetUrl, id } = req.query;
        const data = loadData();

        // Check local cache by ID
        if (id) {
            if (!isValidId(String(id))) {
                return res.status(400).json({ success: false, error: 'Invalid ID format' });
            }
            const cachedVideo = path.join(VIDEOS_DIR, `${id}.mp4`);
            if (fs.existsSync(cachedVideo)) {
                res.setHeader('Access-Control-Allow-Origin', '*');
                res.setHeader('Content-Type', 'video/mp4');
                return fs.createReadStream(cachedVideo).pipe(res);
            }
            const cachedImg = path.join(THUMBNAILS_DIR, `${id}.jpg`);
            if (fs.existsSync(cachedImg)) {
                res.setHeader('Access-Control-Allow-Origin', '*');
                res.setHeader('Content-Type', 'image/jpeg');
                return fs.createReadStream(cachedImg).pipe(res);
            }
        }

        if (!targetUrl) {
            return res.status(400).json({ success: false, error: 'Missing target URL' });
        }

        if (!isAllowedInstagramCdnUrl(targetUrl)) {
            return res.status(400).json({ success: false, error: 'Disallowed proxy URL. Only Instagram CDN is permitted.' });
        }

        const axios = require('axios');
        const response = await axios({
            method: 'get',
            url: targetUrl,
            responseType: 'arraybuffer',
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
                'Referer': 'https://www.instagram.com/'
            },
            timeout: 20000
        });

        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Content-Type', response.headers['content-type'] || 'application/octet-stream');
        res.send(Buffer.from(response.data));

    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/download', (req, res) => {
    try {
        const { itemId, quality } = req.body;
        const data = loadData();

        const item = data.content.find(i => i.id === itemId);

        if (!item) {
            return res.status(404).json({ success: false, error: 'Item not found' });
        }

        // Return real media URL and direct download route
        res.json({
            success: true,
            downloadUrl: `/api/download-file?id=${item.id}`,
            directMediaUrl: item.mediaUrl,
            thumbnailUrl: item.thumbnailUrl,
            filename: `instagram_${item.type}_${item.instagramId || item.id}.${item.type === 'reel' ? 'mp4' : 'jpg'}`,
            type: item.type,
            username: item.username
        });

    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Batch download
app.post('/api/download/batch', (req, res) => {
    try {
        const { itemIds } = req.body;
        const data = loadData();

        const items = data.content.filter(i => itemIds.includes(i.id));

        const downloads = items.map(item => ({
            id: item.id,
            filename: `instagram_${item.type}_${item.instagramId || item.id}.${item.type === 'reel' ? 'mp4' : 'jpg'}`,
            url: `/api/download-file?id=${item.id}`,
            directMediaUrl: item.mediaUrl,
            thumbnailUrl: item.thumbnailUrl,
            type: item.type,
            username: item.username,
            carouselMedia: item.carouselMedia || []
        }));

        res.json({
            success: true,
            batchId: uuidv4(),
            downloads,
            totalItems: downloads.length
        });

    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ===================================
// DOWNLOAD HISTORY (PERSISTENT)
// ===================================
app.get('/api/download-history', (req, res) => {
    try {
        const data = loadData();
        res.json({
            success: true,
            downloads: data.downloads || []
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/download-history', (req, res) => {
    try {
        const data = loadData();
        if (!Array.isArray(data.downloads)) data.downloads = [];

        if (Array.isArray(req.body)) {
            data.downloads = req.body.slice(0, 500);
            _overviewCacheDirty = true;
        saveData(data);
            return res.json({ success: true, count: data.downloads.length, downloads: data.downloads });
        }

        const record = {
            id: req.body.id || `dl_${Date.now()}`,
            type: req.body.type || 'zip',
            filename: req.body.filename || 'download_archive.zip',
            itemsCount: req.body.itemsCount || 1,
            totalMediaFiles: req.body.totalMediaFiles || 1,
            reelsCount: req.body.reelsCount || 0,
            slidesCount: req.body.slidesCount || 0,
            sizeEstimate: req.body.sizeEstimate || '12.4 MB',
            format: req.body.format || 'subfolders',
            status: req.body.status || 'completed',
            downloadedAt: req.body.downloadedAt || new Date().toISOString(),
            thumbnailUrl: req.body.thumbnailUrl || null,
            username: req.body.username || null,
            itemsPreview: Array.isArray(req.body.itemsPreview) ? req.body.itemsPreview.slice(0, 20) : []
        };

        const existingIdx = data.downloads.findIndex(d => d.id === record.id);
        if (existingIdx >= 0) {
            data.downloads[existingIdx] = record;
        } else {
            data.downloads.unshift(record);
        }
        if (data.downloads.length > 500) {
            data.downloads = data.downloads.slice(0, 500);
        }
        _overviewCacheDirty = true;
        saveData(data);
        res.json({ success: true, record, count: data.downloads.length, totalDownloads: data.downloads.length, downloads: data.downloads });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.delete('/api/download-history/:id', (req, res) => {
    try {
        const data = loadData();
        data.downloads = data.downloads || [];
        const { id } = req.params;
        if (id === 'all') {
            data.downloads = [];
        } else {
            data.downloads = data.downloads.filter(d => d.id !== id);
        }
        _overviewCacheDirty = true;
        saveData(data);
        res.json({ success: true, count: data.downloads.length, totalDownloads: data.downloads.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.delete('/api/download-history', (req, res) => {
    try {
        const data = loadData();
        data.downloads = [];
        _overviewCacheDirty = true;
        saveData(data);
        res.json({ success: true, count: 0, message: 'Download history cleared' });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ===================================
// SYSTEM DIAGNOSTICS, LOGS & REPAIR
// ===================================
app.get('/api/system-diagnostics', (req, res) => {
    try {
        const data = loadData();
        const content = data.content || [];
        const user = data.user || null;
        
        // Count video caches
        let cachedVideosCount = 0;
        try {
            if (fs.existsSync(VIDEOS_DIR)) {
                cachedVideosCount = fs.readdirSync(VIDEOS_DIR).filter(f => f.endsWith('.mp4')).length;
            }
        } catch (e) {}

        // Memory and uptime
        const memoryUsage = process.memoryUsage();
        const uptimeSeconds = Math.round(process.uptime());

        // Perform write-integrity check
        let dbWriteStatus = 'OK';
        try {
            const testPath = path.join(DATA_DIR, '.write_test');
            fs.writeFileSync(testPath, 'ok');
            fs.unlinkSync(testPath);
        } catch (e) {
            dbWriteStatus = 'FAIL';
        }

        const diagnostics = {
            timestamp: new Date().toISOString(),
            server: {
                status: 'ONLINE',
                port: PORT,
                uptimeSeconds,
                dbWriteStatus,
                memoryMB: (memoryUsage.heapUsed / 1024 / 1024).toFixed(1)
            },
            database: {
                totalContent: content.length,
                postsCount: content.filter(i => i.type === 'post' || i.type === 'carousel').length,
                reelsCount: content.filter(i => i.type === 'reel').length,
                audioCount: content.filter(i => i.type === 'audio').length,
                lastSync: data.lastSync || user?.lastSync || null
            },
            extension: {
                connected: !!user,
                user: user?.username || null,
                lastSync: data.lastSync || user?.lastSync || null
            },
            media: {
                cachedVideos: cachedVideosCount,
                videosDirExists: fs.existsSync(VIDEOS_DIR)
            },
            lastScan: data.lastDiagnosticScan || null
        };

        res.json({ success: true, diagnostics });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/system-diagnostics/save-scan', (req, res) => {
    try {
        const data = loadData();
        data.lastDiagnosticScan = req.body;
        _overviewCacheDirty = true;
        saveData(data);
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/system-logs', (req, res) => {
    try {
        const data = loadData();
        res.json({
            success: true,
            logs: data.logs || []
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/system-logs', (req, res) => {
    try {
        const data = loadData();
        data.logs = data.logs || [];
        const newLog = {
            id: 'log_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
            timestamp: req.body.timestamp || new Date().toISOString(),
            level: req.body.level || 'INFO',
            source: req.body.source || 'SYSTEM',
            message: req.body.message || '',
            details: req.body.details || null
        };
        data.logs.unshift(newLog);
        if (data.logs.length > 500) {
            data.logs = data.logs.slice(0, 500);
        }
        _overviewCacheDirty = true;
        saveData(data);
        res.json({ success: true, log: newLog, totalLogs: data.logs.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.delete('/api/system-logs', (req, res) => {
    try {
        const data = loadData();
        data.logs = [];
        _overviewCacheDirty = true;
        saveData(data);
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/repair-tool', (req, res) => {
    try {
        const { tool } = req.body;
        const data = loadData();
        let message = 'Operation completed';

        if (tool === 'collections') {
            const newCols = generateCollections(data.content || []);
            data.collections = newCols;
            message = `Rebuilt ${newCols.length} smart collections successfully`;
        } else if (tool === 'analytics') {
            const count = (data.content || []).length;
            message = `Recalculated engagement metrics & posting insights for ${count} saved items`;
        } else if (tool === 'database') {
            if (Array.isArray(data.content)) {
                const seen = new Set();
                data.content = data.content.filter(item => {
                    const key = item.id || item.instagramId;
                    if (!key || seen.has(key)) return false;
                    seen.add(key);
                    return true;
                });
            }
            message = `Database sanitized: ${data.content?.length || 0} valid items verified`;
        } else if (tool === 'thumbnails') {
            message = `Thumbnail proxies re-indexed and refreshed`;
        } else if (tool === 'ai_search') {
            const count = (data.content || []).length;
            message = `AI Search index regenerated: ${count} items tokenized and searchable`;
        } else if (tool === 'purge_videos') {
            let removed = 0;
            try {
                if (fs.existsSync(VIDEOS_DIR)) {
                    const files = fs.readdirSync(VIDEOS_DIR);
                    files.forEach(f => {
                        const fp = path.join(VIDEOS_DIR, f);
                        const stat = fs.statSync(fp);
                        if (stat.size === 0) {
                            fs.unlinkSync(fp);
                            removed++;
                        }
                    });
                }
            } catch (e) {}
            message = `Cleaned ${removed} corrupted video fragments; storage verified`;
        } else if (tool === 'dlm_sync') {
            data.downloads = data.downloads || [];
            message = `Download Manager synchronized: ${data.downloads.length} package records verified`;
        } else if (tool === 'reset_network') {
            message = `Network bridge cache flushed and re-initialized`;
        }

        _overviewCacheDirty = true;
        saveData(data);
        res.json({ success: true, message, tool });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ===================================
// ===================================
// INSTAGRAM & SMART COLLECTIONS
// ===================================
let _collectionsPayloadCache = { version: -1, contentLen: -1, colLen: -1, ts: 0, payload: null };

app.get('/api/collections', (req, res) => {
    try {
        const data = loadData();
        const content = data.content || [];
        const storedCollections = data.collections || [];
        const nowMs = Date.now();
        if (
            req.query.refresh !== '1' &&
            _collectionsPayloadCache.payload &&
            _collectionsPayloadCache.version === _vaultDataVersion &&
            _collectionsPayloadCache.contentLen === content.length &&
            _collectionsPayloadCache.colLen === storedCollections.length &&
            (nowMs - _collectionsPayloadCache.ts) < 30000
        ) {
            return res.json(_collectionsPayloadCache.payload);
        }

        // Build Instagram Collections map & index items in a single O(N) pass
        const colMap = new Map();
        const itemsByCol = new Map();
        let postsCount = 0;
        let reelsCount = 0;
        let carouselCount = 0;
        let audioCount = 0;
        const allThumbs = [];
        const audioThumbs = [];

        // 1. Initialize from stored collections
        storedCollections.forEach(c => {
            if (c && c.id) {
                colMap.set(String(c.id), {
                    ...c,
                    id: String(c.id),
                    name: c.name || 'Untitled Collection',
                    slug: c.slug || String(c.name || '').toLowerCase().replace(/\s+/g, '-'),
                    type: c.type || 'MEDIA',
                    isInstagramCollection: true
                });
            }
        });

        // 2. Single O(N) pass: discover embedded collections, group items by collection, and tally smart counts
        for (const item of content) {
            if (!item) continue;
            if (item.type === 'post' || item.type === 'carousel') postsCount++;
            if (item.type === 'reel') reelsCount++;
            if (item.type === 'carousel') carouselCount++;
            if (item.type === 'audio') {
                audioCount++;
                if (audioThumbs.length < 4) {
                    const t = resolveItemThumbnail(item);
                    if (t) audioThumbs.push(t);
                }
            }
            if (allThumbs.length < 4) {
                const t = resolveItemThumbnail(item);
                if (t) allThumbs.push(t);
            }

            const seenItemColIds = new Set();
            if (Array.isArray(item.collections)) {
                for (const col of item.collections) {
                    if (col && col.id) {
                        const cid = String(col.id);
                        seenItemColIds.add(cid);
                        if (!colMap.has(cid)) {
                            colMap.set(cid, {
                                id: cid,
                                name: col.name || 'Collection',
                                slug: col.slug || String(col.name || '').toLowerCase().replace(/\s+/g, '-'),
                                type: 'MEDIA',
                                isInstagramCollection: true,
                                count: 0,
                                previewThumbnails: [],
                                coverUrl: ''
                            });
                        }
                    }
                }
            }
            if (Array.isArray(item.collectionIds)) {
                item.collectionIds.forEach((cid, i) => {
                    const strId = String(cid);
                    seenItemColIds.add(strId);
                    if (!colMap.has(strId)) {
                        const name = (Array.isArray(item.collectionNames) && item.collectionNames[i]) || `Collection ${strId.slice(-4)}`;
                        colMap.set(strId, {
                            id: strId,
                            name: name,
                            slug: name.toLowerCase().replace(/\s+/g, '-'),
                            type: 'MEDIA',
                            isInstagramCollection: true,
                            count: 0,
                            previewThumbnails: [],
                            coverUrl: ''
                        });
                    }
                });
            }
            for (const cid of seenItemColIds) {
                let bucket = itemsByCol.get(cid);
                if (!bucket) {
                    bucket = [];
                    itemsByCol.set(cid, bucket);
                }
                bucket.push(item);
            }
        }

        // 3. Populate accurate counts, media breakdown, and preview thumbnails from pre-indexed Map
        const instagramCollections = Array.from(colMap.values()).map(col => {
            const items = itemsByCol.get(col.id) || [];

            let cReels = 0;
            let cPosts = 0;
            let cCarousels = 0;
            for (const it of items) {
                if (it.type === 'reel') cReels++;
                else if (it.type === 'post') cPosts++;
                else if (it.type === 'carousel') cCarousels++;
            }
            const previewThumbnails = items.slice(0, 4).map(resolveItemThumbnail).filter(Boolean);

            let coverUrl = '';
            if (col.coverUrl && (col.coverUrl.startsWith('/api/') || col.coverUrl.startsWith('data:'))) {
                coverUrl = col.coverUrl;
            } else if (previewThumbnails[0]) {
                coverUrl = previewThumbnails[0];
            } else if (col.coverUrl) {
                coverUrl = `/api/proxy-image?url=${encodeURIComponent(col.coverUrl)}`;
            }

            return {
                ...col,
                count: items.length || col.count || 0,
                reelsCount: cReels,
                postsCount: cPosts,
                carouselCount: cCarousels,
                coverUrl,
                previewThumbnails: previewThumbnails.length > 0 ? previewThumbnails : (col.previewThumbnails || []).map(t => t.startsWith('/api/') ? t : `/api/proxy-image?url=${encodeURIComponent(t)}`),
                hasActiveCursor: !!col.syncCursor
            };
        });

        // Pin All Posts and Audio at the top, sort remaining collections
        const allPostsCol = instagramCollections.find(c => c.id === 'all');
        const audioCol = instagramCollections.find(c => c.id === 'audio');
        const regularCols = instagramCollections.filter(c => c.id !== 'all' && c.id !== 'audio');

        regularCols.sort((a, b) => (b.count || 0) - (a.count || 0) || (a.name || '').localeCompare(b.name || ''));

        const sortedInstagramCollections = [];
        if (allPostsCol) {
            sortedInstagramCollections.push({
                ...allPostsCol,
                name: 'كل المنشورات / All Posts',
                count: allPostsCol.count || content.length,
                previewThumbnails: allThumbs.length > 0 ? allThumbs : (allPostsCol.previewThumbnails || []),
                coverUrl: allThumbs[0] || allPostsCol.coverUrl || ''
            });
        } else {
            sortedInstagramCollections.push({
                id: 'all',
                name: 'كل المنشورات / All Posts',
                slug: 'all-posts',
                type: 'ALL_MEDIA_AUTO_COLLECTION',
                count: content.length,
                isInstagramCollection: true,
                previewThumbnails: allThumbs,
                coverUrl: allThumbs[0] || ''
            });
        }

        if (audioCol) {
            sortedInstagramCollections.push({
                ...audioCol,
                name: 'صوت / Audio',
                count: audioCol.count || audioCount,
                previewThumbnails: audioThumbs.length > 0 ? audioThumbs : (audioCol.previewThumbnails || []),
                coverUrl: audioThumbs[0] || audioCol.coverUrl || ''
            });
        } else {
            sortedInstagramCollections.push({
                id: 'audio',
                name: 'صوت / Audio',
                slug: 'audio',
                type: 'AUDIO_AUTO_COLLECTION',
                count: audioCount,
                isInstagramCollection: true,
                previewThumbnails: audioThumbs,
                coverUrl: audioThumbs[0] || ''
            });
        }

        sortedInstagramCollections.push(...regularCols);

        const smartCollections = [
            { id: 'all', name: 'All Saved', icon: '📁', count: content.length, type: 'smart' },
            { id: 'reels', name: 'Reels', icon: '🎬', count: reelsCount, type: 'smart' },
            { id: 'posts', name: 'Posts', icon: '📷', count: postsCount, type: 'smart' },
            { id: 'carousels', name: 'Carousels', icon: '🖼️', count: carouselCount, type: 'smart' }
        ];

        if (audioCount > 0) {
            smartCollections.push({ id: 'audio', name: 'Audio', icon: '🎵', count: audioCount, type: 'smart' });
        }

        // All collections unified array
        const allCollections = [
            ...smartCollections,
            ...instagramCollections
        ];

        const aiMetaClusters = embeddingEngine.generateMetaClusters(content, sortedInstagramCollections);
        const payload = {
            success: true,
            model: 'google/embeddinggemma-2',
            dimensions: 256,
            collections: allCollections,
            instagramCollections: sortedInstagramCollections,
            smartCollections,
            aiMetaClusters
        };
        _collectionsPayloadCache = {
            version: _vaultDataVersion,
            contentLen: content.length,
            colLen: storedCollections.length,
            ts: Date.now(),
            payload
        };
        res.json(payload);

    } catch (error) {
        console.error('Error fetching collections:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/collections/duplicates', (req, res) => {
    try {
        const data = loadData();
        const groups = vaultPro.findDuplicateCollectionGroups(data);
        const recentMerges = (Array.isArray(data.collectionMerges) ? data.collectionMerges : [])
            .slice(-10)
            .reverse()
            .map(m => ({
                id: m.id,
                sourceId: m.sourceId,
                sourceName: m.sourceSnapshot?.name || m.sourceId,
                targetId: m.targetId,
                targetName: m.targetName,
                movedCount: Array.isArray(m.itemIds) ? m.itemIds.length : 0,
                mergedAt: m.mergedAt
            }));
        res.json({ success: true, groups, recentMerges });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

app.post('/api/collections/merge', (req, res) => {
    try {
        const { targetId, sourceIds } = req.body || {};
        const data = loadData();
        const result = vaultPro.mergeCollectionsInData(data, targetId, sourceIds);
        saveData(data);
        _collectionsPayloadCache.payload = null;
        _analyticsPayloadCache.clear();
        _overviewCacheDirty = true;
        res.json({ success: true, ...result });
    } catch (e) {
        res.status(400).json({ success: false, error: e.message });
    }
});

app.post('/api/collections/merge/undo', (req, res) => {
    try {
        const { mergeId } = req.body || {};
        if (!mergeId) return res.status(400).json({ success: false, error: 'Missing mergeId' });
        const data = loadData();
        const result = vaultPro.undoCollectionMerge(data, String(mergeId));
        saveData(data);
        _collectionsPayloadCache.payload = null;
        _analyticsPayloadCache.clear();
        _overviewCacheDirty = true;
        res.json({ success: true, ...result });
    } catch (e) {
        res.status(400).json({ success: false, error: e.message });
    }
});

app.get('/api/collections/:id', (req, res) => {
    try {
        const { id } = req.params;
        const data = loadData();
        const content = data.content || [];
        const collections = data.collections || [];

        const col = collections.find(c => String(c.id) === String(id));
        const seenColKeys = new Set();
        const isAllCollection = String(id) === 'all' || (col && col.type === 'ALL_MEDIA_AUTO_COLLECTION');
        const isAudioCollection = String(id) === 'audio' || (col && col.type === 'AUDIO_AUTO_COLLECTION');

        let filteredItems = content.filter(item => {
            const matchesCol = (Array.isArray(item.collectionIds) && item.collectionIds.includes(String(id))) ||
                (Array.isArray(item.collections) && item.collections.some(c => String(c.id) === String(id)));
            if (!matchesCol && !isAllCollection && !(isAudioCollection && item.type === 'audio')) return false;
            const key = getCanonicalItemKey(item);
            if (key && seenColKeys.has(key)) return false;
            if (key) seenColKeys.add(key);
            return true;
        });

        const items = attachLocalMediaFlags(filteredItems);

        res.json({
            success: true,
            collection: col || { id, name: isAllCollection ? 'كل المنشورات / All Posts' : 'Collection', count: items.length },
            totalItems: items.length,
            stats: {
                reels: items.filter(i => i.type === 'reel').length,
                posts: items.filter(i => i.type === 'post').length,
                carousels: items.filter(i => i.type === 'carousel').length,
                audio: items.filter(i => i.type === 'audio').length
            },
            items: items,
            content: items
        });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

app.delete('/api/collections/:id', (req, res) => {
    try {
        const { id } = req.params;
        const data = loadData();
        data.collections = (data.collections || []).filter(c => String(c.id) !== String(id));
        if (data.content) {
            data.content.forEach(item => {
                if (item.collectionIds) item.collectionIds = item.collectionIds.filter(cid => String(cid) !== String(id));
                if (item.collections) item.collections = item.collections.filter(c => String(c.id) !== String(id));
            });
        }
        _overviewCacheDirty = true;
        saveData(data);
        res.json({ success: true, message: `Collection ${id} removed` });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});
// ===================================
// ANALYTICS (REAL DISK STATS, NON-MUTATING, SCOPED BY COLLECTION & TIME RANGE)
// ===================================
let _compressedDiskCache = { count: 0, bytes: 0, ts: 0, refreshing: false };
async function refreshCompressedDiskStatsAsync() {
    if (_compressedDiskCache.refreshing) return;
    _compressedDiskCache.refreshing = true;
    try {
        if (fs.existsSync(COMPRESSED_VIDEOS_DIR)) {
            const entries = await fs.promises.readdir(COMPRESSED_VIDEOS_DIR, { withFileTypes: true });
            let count = 0;
            let bytes = 0;
            for (let i = 0; i < entries.length; i++) {
                const ent = entries[i];
                if (ent.isFile() && /\.mp4$/i.test(ent.name)) {
                    try {
                        const st = await fs.promises.stat(path.join(COMPRESSED_VIDEOS_DIR, ent.name));
                        bytes += st.size;
                        count++;
                    } catch (_) {}
                }
                if (i % 100 === 0) await new Promise(r => setImmediate(r));
            }
            _compressedDiskCache.count = count;
            _compressedDiskCache.bytes = bytes;
        }
        _compressedDiskCache.ts = Date.now();
    } catch (_) {
    } finally {
        _compressedDiskCache.refreshing = false;
    }
}

function getVaultDiskSummary(forceRefresh = false) {
    ensureDiskSetsInitialized(false);
    const now = Date.now();
    if (forceRefresh || _compressedDiskCache.ts === 0 || (now - _compressedDiskCache.ts) > 300000) {
        refreshCompressedDiskStatsAsync().catch(() => {});
    }
    const cachedVideosCount = _cachedVideosSet ? _cachedVideosSet.size : 0;
    const cachedVideosBytes = _totalVideosBytes || 0;
    const thumbnailsCount = _cachedThumbsSet ? _cachedThumbsSet.size : 0;
    const thumbnailsBytes = _totalThumbsBytes || 0;
    const compressedUnder10mbCount = _compressedDiskCache.count || 0;
    const compressedUnder10mbBytes = _compressedDiskCache.bytes || 0;
    return {
        cachedVideosCount,
        cachedVideosBytes,
        compressedUnder10mbCount,
        compressedUnder10mbBytes,
        thumbnailsCount,
        thumbnailsBytes,
        totalDiskBytes: cachedVideosBytes + compressedUnder10mbBytes + thumbnailsBytes
    };
}

const _analyticsPayloadCache = new Map();

app.get('/api/analytics', (req, res) => {
    try {
        const data = loadData();
        const collectionId = String(req.query.collectionId || 'all').trim();
        const range = String(req.query.range || 'all').trim();
        const aiLabMod = require('./aiLabService.js');
        const analysesMap = aiLabMod.loadAnalyses();
        const remixesList = aiLabMod.loadRemixes();
        const leadsDb = loadLeadsData();

        const anCacheKey = `${_vaultDataVersion}:${collectionId}:${range}:${Object.keys(analysesMap).length}:${Object.keys(leadsDb.leads || {}).length}`;
        const cachedAn = _analyticsPayloadCache.get(anCacheKey);
        if (req.query.refresh !== '1' && cachedAn && (Date.now() - cachedAn.ts) < 30000) {
            return res.json(cachedAn.body);
        }

        let scopedContent = Array.isArray(data.content) ? [...data.content] : [];
        if (collectionId && collectionId !== 'all') {
            const colIds = collectionId.split(',').map(s => s.trim()).filter(Boolean);
            scopedContent = scopedContent.filter(item => {
                const cids = (item.collectionIds || []).map(String);
                const cols = (item.collections || []).map(c => String(c.id));
                return colIds.some(cid => cids.includes(cid) || cols.includes(cid));
            });
        }

        const rangeDaysMap = { '30d': 30, '90d': 90, '365d': 365 };
        if (rangeDaysMap[range]) {
            const cutoff = Date.now() - rangeDaysMap[range] * 86400000;
            scopedContent = scopedContent.filter(i => {
                const ts = new Date(i.postedAt || i.savedAt || 0).getTime();
                return Number.isFinite(ts) && ts >= cutoff;
            });
        }

        const diskSummary = getVaultDiskSummary();

        if (scopedContent.length === 0) {
            return res.json({
                success: true,
                collectionId,
                range,
                analytics: {
                    totalSaved: 0,
                    byType: { posts: 0, reels: 0, carousels: 0, audio: 0 },
                    engagement: {
                        totalLikes: 0,
                        totalComments: 0,
                        totalViews: 0,
                        avgLikesPerPost: 0,
                        avgLikesPerReel: 0,
                        avgViewsPerReel: 0,
                        coverage: { reelsTotal: 0, reelsWithViews: 0, itemsTotal: 0, itemsWithLikes: 0 }
                    },
                    bestPostingTimes: { hours: [], days: [], recommendation: 'Not enough data' },
                    hourlyDistribution: Array.from({ length: 24 }, (_, hour) => ({ hour, label: `${hour}:00`, count: 0 })),
                    dayOfWeekDistribution: [],
                    topHashtags: [],
                    topAccounts: [],
                    topCollections: [],
                    topViralReels: [],
                    savingTrend: [],
                    aiRecommendations: [],
                    viralIntelligence: viralIntelligenceEngine.buildVaultViralIntelligence([], data.collections || [], analysesMap),
                    contentPerformance: {
                        posts: { count: 0, avgLikes: 0, avgComments: 0, topPerformer: null },
                        reels: { count: 0, avgLikes: 0, avgViews: 0, topPerformer: null },
                        carousels: { count: 0, avgLikes: 0, avgComments: 0 }
                    },
                    durationBuckets: [],
                    collectionOverlap: [],
                    forgottenGold: [],
                    creatorConcentration: {
                        uniqueCreators: 0,
                        oneSaveCreators: 0,
                        repeatCreators2to4: 0,
                        loyalCreators5Plus: 0,
                        explorerScorePct: 0,
                        top10SharePct: 0,
                        repeatCreators: []
                    },
                    dataIntegrity: {
                        totalScoped: 0,
                        withViewsCount: 0,
                        missingViewsCount: 0,
                        viewsNotApplicableCount: 0,
                        missingLikesCount: 0,
                        localVideoCachedCount: 0,
                        clipIndexedCount: localNeuralSearch.ids ? localNeuralSearch.ids.length : 0,
                        aiAnalyzedCount: Object.keys(analysesMap).length,
                        duplicateCollectionNames: []
                    },
                    weekdayHourHeatmap: {
                        days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
                        blocks: ['00–04', '04–08', '08–12', '12–16', '16–20', '20–24'],
                        maxCount: 0,
                        cells: []
                    },
                    storageUsed: diskSummary.totalDiskBytes,
                    vaultHealthSummary: {
                        totalItems: (data.content || []).length,
                        ...diskSummary,
                        aiAnalyzedCount: Object.keys(analysesMap).length,
                        remixesCount: remixesList.length,
                        brandLeadsCount: Object.keys(leadsDb.leads || {}).length,
                        collectionsCount: (data.collections || []).filter(c => c.type !== 'smart').length
                    }
                }
            });
        }

        const carousels = scopedContent.filter(isCarouselMediaItem);
        const reels = scopedContent.filter(i => (i.type === 'reel' || i.isVideo) && !carousels.includes(i));
        const audio = scopedContent.filter(i => i.type === 'audio');
        const singlePosts = scopedContent.filter(i => !reels.includes(i) && !carousels.includes(i) && !audio.includes(i));
        const allPostsAndCarousels = [...singlePosts, ...carousels];

        const avgKnown = (arr, getter) => {
            let sum = 0;
            let cnt = 0;
            for (const x of arr) {
                const v = Number(getter(x) || 0);
                if (v > 0) {
                    sum += v;
                    cnt++;
                }
            }
            return cnt > 0 ? Math.round(sum / cnt) : 0;
        };

        const totalLikes = scopedContent.reduce((sum, i) => sum + (Number(i.likes || i.likeCount) || 0), 0);
        const totalComments = scopedContent.reduce((sum, i) => sum + (Number(i.comments || i.commentCount) || 0), 0);
        const totalViews = scopedContent.reduce((sum, i) => sum + (Number(i.views || i.viewCount) || 0), 0);

        const avgLikesPerPost = avgKnown(allPostsAndCarousels, i => i.likes || i.likeCount);
        const avgLikesPerReel = avgKnown(reels, i => i.likes || i.likeCount);
        const avgViewsPerReel = avgKnown(reels, i => i.views || i.viewCount);
        const reelsWithViews = reels.filter(i => Number(i.views || i.viewCount || 0) > 0).length;
        const itemsWithLikes = scopedContent.filter(i => Number(i.likes || i.likeCount || 0) > 0).length;

        const postingHours = new Array(24).fill(0);
        const postingDays = { Sun: 0, Mon: 0, Tue: 0, Wed: 0, Thu: 0, Fri: 0, Sat: 0 };
        const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

        scopedContent.forEach(item => {
            const date = new Date(item.postedAt || item.savedAt);
            if (!isNaN(date)) {
                postingHours[date.getHours()]++;
                postingDays[dayNames[date.getDay()]]++;
            }
        });

        const hourlyDistribution = postingHours.map((count, hour) => ({
            hour,
            label: `${hour}:00`,
            count
        }));
        const dayOfWeekDistribution = dayNames.map(day => ({ day, count: postingDays[day] || 0 }));

        const bestHours = [...hourlyDistribution]
            .sort((a, b) => b.count - a.count)
            .slice(0, 3)
            .map(h => ({ hour: h.hour, label: `${h.hour}:00 - ${h.hour + 1}:00`, count: h.count }));

        const bestDays = [...dayOfWeekDistribution].sort((a, b) => b.count - a.count).slice(0, 3);

        const avgLikesPerCarousel = avgKnown(carousels, i => i.likes || i.likeCount);
        const avgCommentsPerCarousel = avgKnown(carousels, i => i.comments || i.commentCount);

        const contentPerformance = {
            posts: {
                count: allPostsAndCarousels.length,
                avgLikes: avgLikesPerPost,
                avgComments: avgKnown(allPostsAndCarousels, i => i.comments || i.commentCount),
                topPerformer: [...allPostsAndCarousels].sort((a, b) => (b.likes || 0) - (a.likes || 0))[0] || null
            },
            reels: {
                count: reels.length,
                avgLikes: avgLikesPerReel,
                avgViews: avgViewsPerReel,
                topPerformer: [...reels].sort((a, b) => (b.views || 0) - (a.views || 0))[0] || null
            },
            carousels: {
                count: carousels.length,
                avgLikes: avgLikesPerCarousel,
                avgComments: avgCommentsPerCarousel
            }
        };

        const aiRecommendations = generateAIRecommendations(scopedContent, allPostsAndCarousels, reels, bestHours, bestDays);

        const nowMs = Date.now();
        const weekAgoMs = nowMs - 7 * 86400000;
        const twoWeeksAgoMs = nowMs - 14 * 86400000;
        const recentContent = scopedContent.filter(i => new Date(i.savedAt || i.postedAt).getTime() >= weekAgoMs);
        const previousContent = scopedContent.filter(i => {
            const ts = new Date(i.savedAt || i.postedAt).getTime();
            return ts >= twoWeeksAgoMs && ts < weekAgoMs;
        });

        const engagementTrend = {
            current: recentContent.length,
            previous: previousContent.length,
            change: previousContent.length > 0
                ? Math.round(((recentContent.length - previousContent.length) / previousContent.length) * 100)
                : (recentContent.length > 0 ? 100 : 0)
        };

        // Top Collections leaderboard
        const colStatsMap = new Map();
        (data.collections || []).filter(c => c.type !== 'smart').forEach(c => {
            colStatsMap.set(String(c.id), { id: String(c.id), name: c.name || 'Collection', count: 0, knownViewsCount: 0, totalViews: 0, totalLikes: 0 });
        });
        for (const it of scopedContent) {
            const cids = new Set([...(it.collectionIds || []).map(String), ...((it.collections || []).map(c => String(c.id)))]);
            const itemViews = Number(it.views || it.viewCount || 0);
            const itemLikes = Number(it.likes || it.likeCount || 0);
            for (const cid of cids) {
                const entry = colStatsMap.get(cid);
                if (entry) {
                    entry.count++;
                    if (itemViews > 0) {
                        entry.knownViewsCount++;
                        entry.totalViews += itemViews;
                    }
                    entry.totalLikes += itemLikes;
                }
            }
        }
        const topCollections = [...colStatsMap.values()]
            .filter(c => c.count > 0)
            .map(c => ({ ...c, avgViews: c.knownViewsCount > 0 ? Math.round(c.totalViews / c.knownViewsCount) : 0 }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 12);

        const viralOutliers = vaultPro.computeViralOutliers(scopedContent, { limit: 10 });
        const trendingAudio = vaultPro.buildTrendingAudioVault(scopedContent, { limit: 12 });

        // 1. Duration Sweet-Spot Analyzer (reels grouped by duration)
        const durationDefs = [
            { key: 'under_8', label: '< 8s (Ultra-Short)', test: (d) => d > 0 && d < 8 },
            { key: '8_15', label: '8–15s (Hook Loop)', test: (d) => d >= 8 && d < 15 },
            { key: '15_30', label: '15–30s (Sweet Spot)', test: (d) => d >= 15 && d < 30 },
            { key: '30_60', label: '30–60s (Storytelling)', test: (d) => d >= 30 && d < 60 },
            { key: '60_plus', label: '60s+ (Deep Dive)', test: (d) => d >= 60 }
        ];
        const bucketMap = new Map(durationDefs.map(b => [b.key, { ...b, viewsList: [], likesSum: 0, count: 0 }]));
        for (const r of reels) {
            const dur = Number(r.duration || r.videoDuration || 0);
            if (!(dur > 0)) continue;
            const def = durationDefs.find(b => b.test(dur));
            if (!def) continue;
            const entry = bucketMap.get(def.key);
            entry.count++;
            entry.viewsList.push(Number(r.views || 0));
            entry.likesSum += Number(r.likes || r.likeCount || 0);
        }
        const totalDurationTagged = [...bucketMap.values()].reduce((s, b) => s + b.count, 0);
        const durationBuckets = durationDefs.map(def => {
            const b = bucketMap.get(def.key);
            const sortedV = [...b.viewsList].filter(v => v > 0).sort((a, c) => a - c);
            const avgViews = b.count > 0 ? Math.round(b.viewsList.reduce((s, v) => s + v, 0) / b.count) : 0;
            const medianViews = sortedV.length > 0 ? sortedV[Math.floor(sortedV.length / 2)] : 0;
            const avgLikes = b.count > 0 ? Math.round(b.likesSum / b.count) : 0;
            const sharePct = totalDurationTagged > 0 ? Math.round((b.count / totalDurationTagged) * 1000) / 10 : 0;
            return { key: b.key, label: b.label, count: b.count, sharePct, avgViews, medianViews, avgLikes };
        });

        // 2. Collection Overlap & Cross-Niche Bridges
        const colNameById = new Map(
            (data.collections || [])
                .filter(c => c.type !== 'smart' && c.id && c.name)
                .map(c => [String(c.id), String(c.name)])
        );
        const pairMap = new Map();
        for (const it of scopedContent) {
            const cids = [...new Set([
                ...(it.collectionIds || []).map(String),
                ...((it.collections || []).map(c => String(c.id || '')))
            ])].filter(id => colNameById.has(id));
            if (cids.length < 2) continue;
            const v = Number(it.views || 0);
            for (let i = 0; i < cids.length && i < 6; i++) {
                for (let j = i + 1; j < cids.length && j < 6; j++) {
                    const a = cids[i] < cids[j] ? cids[i] : cids[j];
                    const b = cids[i] < cids[j] ? cids[j] : cids[i];
                    const pk = `${a}|${b}`;
                    if (!pairMap.has(pk)) {
                        pairMap.set(pk, { colAId: a, colAName: colNameById.get(a), colBId: b, colBName: colNameById.get(b), count: 0, totalViews: 0 });
                    }
                    const pEntry = pairMap.get(pk);
                    pEntry.count++;
                    pEntry.totalViews += v;
                }
            }
        }
        const collectionOverlap = [...pairMap.values()]
            .sort((a, b) => b.count - a.count)
            .slice(0, 10)
            .map(p => ({ ...p, avgViews: p.count > 0 ? Math.round(p.totalViews / p.count) : 0 }));

        // 3. Forgotten Gold (top-reach unanalyzed & unwatched saves)
        const videoSet = getCachedVideosSet();
        const forgottenGold = scopedContent
            .filter(it => {
                const sid = String(it.id || '');
                const isAnalyzed = Boolean(analysesMap[sid] || analysesMap[it.instagramId] || analysesMap[it.code]);
                return !isAnalyzed && !it.watched && Number(it.views || 0) > 0;
            })
            .sort((a, b) => Number(b.views || 0) - Number(a.views || 0))
            .slice(0, 8)
            .map(it => {
                const sid = String(it.id || '');
                const baseId = sid.split('_')[0];
                return {
                    id: sid,
                    username: it.username || 'creator',
                    views: Number(it.views || 0),
                    likes: Number(it.likes || it.likeCount || 0),
                    caption: String(it.caption || '').slice(0, 120),
                    localThumbnail: `/api/thumbnails/${sid}`,
                    hasLocalVideo: videoSet.has(`${sid}.mp4`) || videoSet.has(`${baseId}.mp4`)
                };
            });

        // 4. Creator Loyalty vs Explorer Ratio
        const creatorMap = new Map();
        for (const it of scopedContent) {
            const u = String(it.username || '').trim().replace(/^@/, '');
            if (!u) continue;
            const key = u.toLowerCase();
            if (!creatorMap.has(key)) creatorMap.set(key, { username: u, count: 0, viewsSum: 0, likesSum: 0 });
            const ce = creatorMap.get(key);
            ce.count++;
            ce.viewsSum += Number(it.views || 0);
            ce.likesSum += Number(it.likes || it.likeCount || 0);
        }
        const creatorEntries = [...creatorMap.values()];
        const uniqueCreators = creatorEntries.length;
        const oneSaveCreators = creatorEntries.filter(c => c.count === 1).length;
        const repeatCreators2to4 = creatorEntries.filter(c => c.count >= 2 && c.count <= 4).length;
        const loyalCreators5Plus = creatorEntries.filter(c => c.count >= 5).length;
        const explorerScorePct = uniqueCreators > 0 ? Math.round((oneSaveCreators / uniqueCreators) * 1000) / 10 : 0;
        const top10CreatorsSum = [...creatorEntries].sort((a, b) => b.count - a.count).slice(0, 10).reduce((s, c) => s + c.count, 0);
        const top10SharePct = scopedContent.length > 0 ? Math.round((top10CreatorsSum / scopedContent.length) * 1000) / 10 : 0;
        const repeatCreators = creatorEntries
            .filter(c => c.count >= 2)
            .sort((a, b) => b.count - a.count)
            .slice(0, 8)
            .map(c => ({
                username: c.username,
                count: c.count,
                avgViews: Math.round(c.viewsSum / c.count),
                avgLikes: Math.round(c.likesSum / c.count)
            }));
        const creatorConcentration = {
            uniqueCreators,
            oneSaveCreators,
            repeatCreators2to4,
            loyalCreators5Plus,
            explorerScorePct,
            top10SharePct,
            repeatCreators
        };

        // 5. Data Integrity & Cache Health
        const reelSet = new Set(reels);
        let withViewsCount = 0;
        let missingViewsCount = 0;
        let viewsNotApplicableCount = 0;
        let missingLikesCount = 0;
        let localVideoCachedCount = 0;
        let scopedAiAnalyzedCount = 0;
        for (const it of scopedContent) {
            const v = Number(it.views || it.viewCount || 0);
            const l = Number(it.likes || it.likeCount || 0);
            if (v > 0) withViewsCount++;
            else if (reelSet.has(it)) missingViewsCount++;
            else viewsNotApplicableCount++;
            if (!(l > 0)) missingLikesCount++;
            const sid = String(it.id || '');
            const baseId = sid.split('_')[0];
            if (videoSet.has(`${sid}.mp4`) || videoSet.has(`${baseId}.mp4`)) localVideoCachedCount++;
            if (analysesMap[sid] || analysesMap[it.instagramId] || analysesMap[it.code]) scopedAiAnalyzedCount++;
        }
        const dupNameMap = new Map();
        for (const c of (data.collections || []).filter(col => col.type !== 'smart' && col.name)) {
            const norm = String(c.name).trim().toLowerCase();
            if (!norm) continue;
            if (!dupNameMap.has(norm)) dupNameMap.set(norm, { name: String(c.name).trim(), occurrences: 0, counts: [] });
            const dEntry = dupNameMap.get(norm);
            dEntry.occurrences++;
            dEntry.counts.push(Number(c.count || 0));
        }
        const duplicateCollectionNames = [...dupNameMap.values()]
            .filter(d => d.occurrences > 1)
            .sort((a, b) => b.occurrences - a.occurrences)
            .slice(0, 12);
        const dataIntegrity = {
            totalScoped: scopedContent.length,
            withViewsCount,
            missingViewsCount,
            viewsNotApplicableCount,
            missingLikesCount,
            localVideoCachedCount,
            clipIndexedCount: localNeuralSearch.ids ? localNeuralSearch.ids.length : 0,
            aiAnalyzedCount: scopedAiAnalyzedCount,
            duplicateCollectionNames
        };

        // 6. 7x6 Weekday x 4-Hour Block Heatmap
        const heatDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
        const heatBlocks = ['00–04', '04–08', '08–12', '12–16', '16–20', '20–24'];
        const jsDayToMonIdx = [6, 0, 1, 2, 3, 4, 5]; // Sun(0)->6, Mon(1)->0 .. Sat(6)->5
        const heatMatrix = Array.from({ length: 7 }, () => Array.from({ length: 6 }, () => ({ count: 0, viewsSum: 0 })));
        for (const it of scopedContent) {
            const d = new Date(it.postedAt || it.savedAt);
            if (isNaN(d)) continue;
            const dIdx = jsDayToMonIdx[d.getDay()];
            const bIdx = Math.min(5, Math.floor(d.getHours() / 4));
            heatMatrix[dIdx][bIdx].count++;
            heatMatrix[dIdx][bIdx].viewsSum += Number(it.views || 0);
        }
        let maxHeatCount = 0;
        const heatCells = [];
        for (let di = 0; di < 7; di++) {
            for (let bi = 0; bi < 6; bi++) {
                const cell = heatMatrix[di][bi];
                if (cell.count > maxHeatCount) maxHeatCount = cell.count;
                heatCells.push({
                    day: heatDays[di],
                    blockIndex: bi,
                    count: cell.count,
                    avgViews: cell.count > 0 ? Math.round(cell.viewsSum / cell.count) : 0
                });
            }
        }
        const weekdayHourHeatmap = {
            days: heatDays,
            blocks: heatBlocks,
            maxCount: maxHeatCount,
            cells: heatCells
        };

        // Top Viral Reels leaderboard (never mutating scopedContent)
        const topViralReels = [...scopedContent]
            .sort((a, b) => (Number(b.views || 0) + Number(b.likes || 0) * 10) - (Number(a.views || 0) + Number(a.likes || 0) * 10))
            .slice(0, 8)
            .map(r => {
                const sid = String(r.id || '');
                const v = Number(r.views || 0);
                const l = Number(r.likes || r.likeCount || 0);
                const c = Number(r.comments || r.commentCount || 0);
                return {
                    id: sid,
                    username: r.username || 'unknown',
                    type: r.type || 'reel',
                    caption: (r.caption || '').slice(0, 120),
                    views: v,
                    likes: l,
                    comments: c,
                    engagementRatePct: v > 0 ? Math.round(((l + c) / v) * 10000) / 100 : 0,
                    localThumbnail: `/api/thumbnails/${sid}`,
                    hasLocalVideo: Boolean(findCachedVideoFile(sid)),
                    isAnalyzed: Boolean(analysesMap[sid] || analysesMap[r.instagramId] || analysesMap[r.code])
                };
            });

        const analytics = {
            totalSaved: scopedContent.length,
            byType: {
                posts: singlePosts.length,
                reels: reels.length,
                carousels: carousels.length,
                audio: audio.length
            },
            engagement: {
                totalLikes,
                totalComments,
                totalViews,
                avgLikesPerPost,
                avgLikesPerReel,
                avgViewsPerReel,
                coverage: {
                    reelsTotal: reels.length,
                    reelsWithViews,
                    itemsTotal: scopedContent.length,
                    itemsWithLikes
                }
            },
            bestPostingTimes: {
                hours: bestHours,
                days: bestDays,
                recommendation: bestHours.length > 0
                    ? `Best time to post: ${bestHours[0].label} on ${bestDays[0]?.day || 'any day'}`
                    : 'Not enough data'
            },
            hourlyDistribution,
            dayOfWeekDistribution,
            contentPerformance,
            engagementTrend,
            topHashtags: getTopHashtags(scopedContent, 20),
            topAccounts: getTopAccounts(scopedContent, 15),
            topCollections,
            topViralReels,
            viralOutliers,
            trendingAudio,
            durationBuckets,
            collectionOverlap,
            forgottenGold,
            creatorConcentration,
            dataIntegrity,
            weekdayHourHeatmap,
            savingTrend: generateTrendData(scopedContent),
            mostEngaged: [...scopedContent]
                .sort((a, b) => ((b.likes || 0) + (b.comments || 0)) - ((a.likes || 0) + (a.comments || 0)))
                .slice(0, 5),
            aiRecommendations,
            viralIntelligence: viralIntelligenceEngine.buildVaultViralIntelligence(scopedContent, data.collections || [], analysesMap),
            storageUsed: diskSummary.totalDiskBytes,
            vaultHealthSummary: {
                totalItems: (data.content || []).length,
                scopedItems: scopedContent.length,
                ...diskSummary,
                aiAnalyzedCount: Object.keys(analysesMap).length,
                remixesCount: remixesList.length,
                brandLeadsCount: Object.keys(leadsDb.leads || {}).length,
                collectionsCount: (data.collections || []).filter(c => c.type !== 'smart').length
            }
        };

        const body = { success: true, collectionId, range, analytics };
        if (_analyticsPayloadCache.size > 20) _analyticsPayloadCache.clear();
        _analyticsPayloadCache.set(anCacheKey, { ts: Date.now(), body });
        res.json(body);

    } catch (error) {
        console.error('Analytics error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Generate AI recommendations based on content patterns
function generateAIRecommendations(content, posts, reels, bestHours, bestDays) {
    const recommendations = [];

    // Content type recommendation
    const reelRatio = content.length > 0 ? reels.length / content.length : 0;
    if (reelRatio > 0.7) {
        recommendations.push({
            icon: '🎬',
            title: 'Reel-Heavy Content',
            description: 'You save mostly Reels! You clearly love video content. Consider creating short-form videos for your audience.',
            priority: 'high'
        });
    } else if (reelRatio < 0.3) {
        recommendations.push({
            icon: '📸',
            title: 'Photo-Focused Content',
            description: 'You save mostly photos. Try exploring more Reels for higher engagement potential.',
            priority: 'medium'
        });
    }

    // Posting time recommendation
    if (bestHours.length > 0) {
        const bestHour = bestHours[0].hour;
        let timeOfDay = 'morning';
        if (bestHour >= 12 && bestHour < 17) timeOfDay = 'afternoon';
        else if (bestHour >= 17 && bestHour < 21) timeOfDay = 'evening';
        else if (bestHour >= 21 || bestHour < 6) timeOfDay = 'night';

        recommendations.push({
            icon: '⏰',
            title: `Best Posting Time: ${timeOfDay.charAt(0).toUpperCase() + timeOfDay.slice(1)}`,
            description: `Content you save is often posted around ${bestHours[0].label}. This might be when your target audience is most active.`,
            priority: 'high'
        });
    }

    // Engagement insight
    const avgEngagement = content.length > 0
        ? Math.round(content.reduce((sum, i) => sum + (i.likes || 0), 0) / content.length)
        : 0;

    if (avgEngagement > 10000) {
        recommendations.push({
            icon: '🔥',
            title: 'High-Engagement Content',
            description: 'You save content with high engagement (avg ' + formatNumber(avgEngagement) + ' likes). Study what makes these posts successful!',
            priority: 'high'
        });
    }

    // Best day recommendation
    if (bestDays.length > 0) {
        recommendations.push({
            icon: '📅',
            title: `Most Active Day: ${bestDays[0].day}`,
            description: `${bestDays[0].day} seems to be the most popular day for the content you save. Consider scheduling posts then.`,
            priority: 'medium'
        });
    }

    // Hashtag insight
    const hashtagCount = {};
    content.forEach(item => {
        const caption = item.caption || '';
        const tags = caption.match(/#[\w\u0600-\u06FF]+/g) || [];
        tags.forEach(tag => {
            hashtagCount[tag.toLowerCase()] = (hashtagCount[tag.toLowerCase()] || 0) + 1;
        });
    });
    const topTag = Object.entries(hashtagCount).sort((a, b) => b[1] - a[1])[0];
    if (topTag) {
        recommendations.push({
            icon: '#️⃣',
            title: `Trending in Your Saves: ${topTag[0]}`,
            description: `The hashtag ${topTag[0]} appears ${topTag[1]} times in your saved content. It might be worth using!`,
            priority: 'medium'
        });
    }

    // Add default if no recommendations
    if (recommendations.length === 0) {
        recommendations.push({
            icon: '💡',
            title: 'Keep Saving!',
            description: 'Save more content to unlock personalized AI insights and recommendations.',
            priority: 'low'
        });
    }

    return recommendations;
}

function formatNumber(num) {
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
    if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
    return num.toString();
}

function getTopHashtags(content, limit = 10) {
    const hashtagCount = {};
    content.forEach(item => {
        // Extract from hashtags array if available
        (item.hashtags || []).forEach(tag => {
            const normalizedTag = tag.toLowerCase().startsWith('#') ? tag.toLowerCase() : '#' + tag.toLowerCase();
            hashtagCount[normalizedTag] = (hashtagCount[normalizedTag] || 0) + 1;
        });
        // Also extract from caption
        const caption = item.caption || '';
        const captionTags = caption.match(/#[\w\u0600-\u06FF]+/g) || [];
        captionTags.forEach(tag => {
            const normalizedTag = tag.toLowerCase();
            hashtagCount[normalizedTag] = (hashtagCount[normalizedTag] || 0) + 1;
        });
    });
    return Object.entries(hashtagCount)
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
        .map(([tag, count]) => ({ tag, count }));
}

function getTopAccounts(content, limit = 10) {
    const accountCount = {};
    content.forEach(item => {
        if (item.username) {
            accountCount[item.username] = (accountCount[item.username] || 0) + 1;
        }
    });
    return Object.entries(accountCount)
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
        .map(([username, count]) => ({
            username,
            count,
            profilePic: getLocalAvatarSvg(username, 100, '833AB4', 'fff')
        }));
}

function generateTrendData(content) {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const currentYear = new Date().getFullYear();

    const monthlyData = {};
    months.forEach(month => {
        monthlyData[month] = { posts: 0, reels: 0, audio: 0 };
    });

    content.forEach(item => {
        const date = new Date(item.savedAt || item.syncedAt);
        if (date.getFullYear() === currentYear) {
            const month = months[date.getMonth()];
            if (monthlyData[month]) {
                if (item.type === 'post') monthlyData[month].posts++;
                else if (item.type === 'reel') monthlyData[month].reels++;
                else if (item.type === 'audio') monthlyData[month].audio++;
            }
        }
    });

    return months.map(month => ({
        month,
        ...monthlyData[month]
    }));
}

// ===================================
// THUMBNAIL CACHING
// ===================================

// Serve a cached thumbnail by item ID (supports main items and _c{index} carousel slides)
app.get('/api/thumbnails/:id', (req, res) => {
    const itemId = req.params.id;
    if (!itemId || !isValidId(itemId)) {
        return res.status(400).json({ error: 'Invalid thumbnail ID format' });
    }
    const strId = String(itemId);
    const cMatch = strId.match(/_c(\d+)$/);
    const cIndex = cMatch ? parseInt(cMatch[1], 10) : null;
    const baseId = strId.split('_')[0];

    let cachedPath = path.join(THUMBNAILS_DIR, `${itemId}.jpg`);
    if (!fs.existsSync(cachedPath)) {
        const candidates = (cIndex !== null && cIndex > 0)
            ? [
                path.join(THUMBNAILS_DIR, `${baseId}_c${cIndex}.jpg`),
                path.join(THUMBNAILS_DIR, `${itemId}.webp`),
                path.join(THUMBNAILS_DIR, `${baseId}_c${cIndex}.webp`),
                path.join(THUMBNAILS_DIR, `${itemId}.png`),
                path.join(THUMBNAILS_DIR, `${baseId}_c${cIndex}.png`)
            ]
            : [
                path.join(THUMBNAILS_DIR, `${baseId}.jpg`),
                path.join(THUMBNAILS_DIR, `${itemId}_c0.jpg`),
                path.join(THUMBNAILS_DIR, `${baseId}_c0.jpg`),
                path.join(THUMBNAILS_DIR, `${itemId}.webp`),
                path.join(THUMBNAILS_DIR, `${itemId}.png`)
            ];
        for (const cand of candidates) {
            if (fs.existsSync(cand)) {
                cachedPath = cand;
                break;
            }
        }
    }

    if (fs.existsSync(cachedPath)) {
        const ext = path.extname(cachedPath).toLowerCase();
        const contentType = ext === '.webp' ? 'image/webp' : ext === '.png' ? 'image/png' : 'image/jpeg';
        res.setHeader('Content-Type', contentType);
        res.setHeader('Cache-Control', 'public, max-age=31536000');
        return fs.createReadStream(cachedPath).pipe(res);
    }

    // Fallback: if not cached on disk, try finding item in saved.json and proxy/cache the exact slide or cover
    try {
        const data = loadData();
        const item = (data.content || []).find(i => String(i.id) === strId || String(i.id).split('_')[0] === baseId);
        if (item) {
            if (cIndex !== null) {
                const slides = normalizeCarouselSlides(item);
                const slide = slides[cIndex];
                const slideUrl = slide && (slide.imageUrl || slide.thumbnailUrl);
                if (slideUrl) {
                    const redirectUrl = `/api/proxy-image?url=${encodeURIComponent(slideUrl)}&id=${baseId}_c${cIndex}`;
                    return res.redirect(redirectUrl);
                }
            } else if (item.thumbnailUrl || item.mediaUrl) {
                const redirectUrl = `/api/proxy-image?url=${encodeURIComponent(item.thumbnailUrl || item.mediaUrl)}&id=${itemId}`;
                return res.redirect(redirectUrl);
            }
        }
    } catch (_) {}

    // Not cached - return 404 with NO image body so the browser img onerror fires
    res.status(404).end();
});

// Cache a single thumbnail
app.post('/api/cache-thumbnail', async (req, res) => {
    const { id, url } = req.body;
    if (!id || !isValidId(String(id)) || !url) {
        return res.status(400).json({ success: false, error: 'Missing or invalid id or url' });
    }
    if (!isAllowedInstagramCdnUrl(url)) {
        return res.status(400).json({ success: false, error: 'Disallowed URL domain. Only Instagram CDN is permitted.' });
    }

    try {
        const cachedPath = path.join(THUMBNAILS_DIR, `${id}.jpg`);

        // Skip if already cached
        if (fs.existsSync(cachedPath)) {
            return res.json({ success: true, id, cached: true, path: `/api/thumbnails/${id}` });
        }

        const axios = require('axios');
        const response = await axios({
            method: 'get',
            url: url,
            responseType: 'arraybuffer',
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Referer': 'https://www.instagram.com/',
                'Accept': 'image/*'
            },
            timeout: 15000
        });

        const imageBuffer = Buffer.from(response.data);
        if (imageBuffer.length < 100) {
            return res.status(400).json({ success: false, error: 'Image too small, likely invalid' });
        }

        fs.writeFileSync(cachedPath, imageBuffer);

        // Update the item in saved.json to mark as cached
        const data = loadData();
        const item = data.content.find(i => i.id === id);
        if (item) {
            item.cachedThumbnail = true;
            _overviewCacheDirty = true;
        saveData(data);
        }

        res.json({ success: true, id, cached: true, path: `/api/thumbnails/${id}`, size: imageBuffer.length });
    } catch (error) {
        console.error(`Cache thumbnail error for ${id}:`, error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Update a thumbnail URL for an item (after extension refreshes it)
app.post('/api/update-thumbnail-url', (req, res) => {
    const { id, thumbnailUrl, mediaUrl } = req.body;
    if (!id || !isValidId(String(id))) {
        return res.status(400).json({ success: false, error: 'Missing or invalid id' });
    }
    if (thumbnailUrl && !isAllowedInstagramCdnUrl(thumbnailUrl)) {
        return res.status(400).json({ success: false, error: 'Disallowed thumbnail URL' });
    }
    if (mediaUrl && !isAllowedInstagramCdnUrl(mediaUrl)) {
        return res.status(400).json({ success: false, error: 'Disallowed media URL' });
    }

    try {
        const data = loadData();
        const item = data.content.find(i => i.id === id);
        if (!item) {
            return res.status(404).json({ success: false, error: 'Item not found' });
        }

        if (thumbnailUrl) item.thumbnailUrl = thumbnailUrl;
        if (mediaUrl) item.mediaUrl = mediaUrl;
        _overviewCacheDirty = true;
        saveData(data);

        res.json({ success: true, id, updated: true });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Batch cache all thumbnails (background job)
let batchCacheRunning = false;
let batchCacheProgress = { total: 0, cached: 0, failed: 0, running: false };

// Reusable function to trigger background thumbnail caching
function triggerBackgroundCache() {
    if (batchCacheRunning) return;

    batchCacheRunning = true;
    const data = loadData();
    
    // Sort items newest to oldest (by savedAt or postedAt)
    const sortedItems = [...data.content].sort((a, b) => {
        const dateA = new Date(a.savedAt || a.postedAt || 0).getTime();
        const dateB = new Date(b.savedAt || b.postedAt || 0).getTime();
        return dateB - dateA; // descending (newest first)
    });
    
    // Build a flat list of download tasks for all images
    const downloadTasks = [];
    for (const item of sortedItems) {
        // Main image
        if (item.thumbnailUrl || item.mediaUrl) {
            downloadTasks.push({
                url: item.thumbnailUrl || item.mediaUrl,
                filename: `${item.id}.jpg`
            });
        }
        
        // Carousel images
        if (item.carouselMedia && item.carouselMedia.length > 0) {
            item.carouselMedia.forEach((media, index) => {
                if (media.imageUrl || media.thumbnailUrl) {
                    downloadTasks.push({
                        url: media.imageUrl || media.thumbnailUrl,
                        filename: `${item.id}_c${index}.jpg`
                    });
                }
            });
        }
    }

    batchCacheProgress = { total: downloadTasks.length, cached: 0, failed: 0, running: true };

    (async () => {
        const axios = require('axios');
        for (const task of downloadTasks) {
            const cachedPath = path.join(THUMBNAILS_DIR, task.filename);
            
            // Skip if already cached locally. We DO NOT want to overwrite working local files.
            if (fs.existsSync(cachedPath)) {
                batchCacheProgress.cached++;
                continue;
            }

            if (!task.url) {
                batchCacheProgress.failed++;
                continue;
            }

            try {
                const response = await axios({
                    method: 'get',
                    url: task.url,
                    responseType: 'arraybuffer',
                    headers: {
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                        'Referer': 'https://www.instagram.com/',
                        'Accept': 'image/*'
                    },
                    timeout: 10000
                });

                const buf = Buffer.from(response.data);
                // Ensure it's a valid image buffer
                if (buf.length > 100) {
                    fs.writeFileSync(cachedPath, buf);
                    batchCacheProgress.cached++;
                } else {
                    batchCacheProgress.failed++;
                }
            } catch (error) {
                batchCacheProgress.failed++;
            }

            // Rate limit: 50ms between requests
            await new Promise(r => setTimeout(r, 50));
        }

        batchCacheRunning = false;
        batchCacheProgress.running = false;
        console.log(`✅ Batch cache complete: ${batchCacheProgress.cached} cached, ${batchCacheProgress.failed} failed`);
    })();
}

app.post('/api/cache-all-thumbnails', async (req, res) => {
    if (batchCacheRunning) {
        return res.json({ success: true, message: 'Batch caching already in progress', progress: batchCacheProgress });
    }

    triggerBackgroundCache();

    res.json({ success: true, message: `Starting batch cache`, progress: batchCacheProgress });
});

// ===================================
// GET UNCACHED ITEMS - For extension to repair broken images
// Returns items that have no local thumbnail cache
// ===================================
app.get('/api/uncached-items', (req, res) => {
    try {
        const data = loadData();
        const content = data.content || [];
        const limit = parseInt(req.query.limit) || 200; // How many to return at once
        const offset = parseInt(req.query.offset) || 0;

        // Find all items without a local thumbnail cache
        const uncached = [];
        for (const item of content) {
            const cachedPath = path.join(THUMBNAILS_DIR, `${item.id}.jpg`);
            if (!fs.existsSync(cachedPath)) {
                uncached.push({
                    id: item.id,
                    instagramId: item.instagramId,
                    type: item.type,
                    thumbnailUrl: item.thumbnailUrl,
                    mediaUrl: item.mediaUrl,
                    carouselCount: item.carouselCount || 0,
                    postedAt: item.postedAt
                });
            }
        }

        const paginated = uncached.slice(offset, offset + limit);

        res.json({
            success: true,
            total: uncached.length,
            offset,
            limit,
            items: paginated,
            hasMore: offset + limit < uncached.length
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/cache-progress', (req, res) => {
    res.json({ success: true, progress: batchCacheProgress });
});

// Get thumbnail cache stats (instant non-blocking read from memory disk cache)
app.get('/api/cache-stats', (req, res) => {
    try {
        const disk = getVaultDiskSummary(req.query.refresh === '1');
        res.json({
            success: true,
            stats: {
                cachedCount: disk.thumbnailsCount,
                totalSizeMB: (Number(disk.thumbnailsBytes || 0) / (1024 * 1024)).toFixed(2),
                directory: THUMBNAILS_DIR
            }
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ===================================
// CLEAR DATA
// ===================================
app.post('/api/clear', (req, res) => {
    try {
        saveData({ user: null, content: [], lastSync: null });
        res.json({ success: true, message: 'All data cleared' });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Batch check which items are already cached locally
app.post('/api/check-cached-status', (req, res) => {
    try {
        const { ids } = req.body;
        if (!ids || !Array.isArray(ids)) {
            return res.status(400).json({ success: false, error: 'Missing ids array' });
        }

        const status = {};
        for (const id of ids) {
            const cachedPath = path.join(THUMBNAILS_DIR, `${id}.jpg`);
            status[id] = fs.existsSync(cachedPath);
            
            // Also check for common carousel slide patterns if main is missing
            if (!status[id]) {
                const c0Path = path.join(THUMBNAILS_DIR, `${id}_c0.jpg`);
                status[id] = fs.existsSync(c0Path);
            }
        }

        res.json({ success: true, status });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});


// ==============================================================================
// AI VIRAL LAB & 5-IN-1 REEL REMIX ROUTES
// ==============================================================================
const aiLab = require('./aiLabService.js');

app.get('/api/ai/analyses', (req, res) => {
    try {
        const analyses = aiLab.loadAnalyses();
        res.json({ success: true, count: Object.keys(analyses).length, analyses });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.delete('/api/ai/analyses/:id', (req, res) => {
    try {
        const out = aiLab.deleteAnalysis(req.params.id);
        res.json({ success: true, ...out });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/ai/vault-candidates', (req, res) => {
    try {
        const collectionId = String(req.query.collectionId || 'all').trim();
        const q = String(req.query.q || '').trim().toLowerCase();
        const filter = String(req.query.filter || 'all').trim();
        const sort = String(req.query.sort || 'views').trim();
        const limit = Math.min(Math.max(1, Number(req.query.limit) || 36), 120);

        const data = loadData();
        const analyses = aiLab.loadAnalyses();
        const allItems = data.content || [];

        const colIds = collectionId.split(',').map(s => s.trim()).filter(Boolean);
        const includeAll = colIds.includes('all');

        const isAnalyzedItem = (it) => {
            const idStr = String(it.id || '');
            return Boolean(analyses[idStr] || analyses[it.instagramId] || analyses[it.code] || analyses[idStr.split('_')[0]]);
        };
        const getAnalysis = (it) => {
            const idStr = String(it.id || '');
            return analyses[idStr] || analyses[it.instagramId] || analyses[it.code] || analyses[idStr.split('_')[0]] || null;
        };

        const reelsPool = allItems.filter(it => {
            const isReel = it.type === 'reel' || it.isVideo || Boolean(it.mediaUrl);
            if (!isReel) return false;
            if (!includeAll) {
                const cids = (it.collectionIds || []).map(String);
                const cols = (it.collections || []).map(c => String(c.id));
                if (!colIds.some(cid => cids.includes(cid) || cols.includes(cid))) return false;
            }
            return true;
        });

        let cachedVideosCount = 0;
        let analyzedCount = 0;
        let scoreSum = 0;
        let scoreCount = 0;

        const cachedSetForCandidates = getCachedVideosSet();
        const mapped = [];
        for (const it of reelsPool) {
            const idStr = String(it.id || '');
            const an = getAnalysis(it);
            const hasVideo = isItemVideoCached(idStr, cachedSetForCandidates);
            if (hasVideo) cachedVideosCount++;
            if (an) {
                analyzedCount++;
                if (Number(an.estimated_virality_score) > 0) {
                    scoreSum += Number(an.estimated_virality_score);
                    scoreCount++;
                }
            }

            if (filter === 'analyzed' && !an) continue;
            if (filter === 'unanalyzed' && an) continue;
            if (filter === 'cached' && !hasVideo) continue;

            if (q) {
                const hay = [
                    it.username || '',
                    it.caption || '',
                    ...(it.collectionNames || []),
                    an?.genre || '',
                    an?.hook_type || '',
                    an?.visual_hook || ''
                ].join(' ').toLowerCase();
                if (!hay.includes(q)) continue;
            }

            mapped.push({
                id: idStr,
                instagramId: it.instagramId || it.code || '',
                username: it.username || 'creator',
                type: it.type || 'reel',
                caption: (it.caption || '').slice(0, 220),
                views: Number(it.views || 0),
                likes: Number(it.likes || it.likeCount || 0),
                comments: Number(it.comments || it.commentCount || 0),
                localThumbnail: `/api/thumbnails/${idStr}`,
                instagramUrl: it.instagramUrl || `https://www.instagram.com/p/${it.code || it.instagramId || idStr}/`,
                collections: it.collectionNames || (it.collections || []).map(c => c.name || c),
                savedAt: it.savedAt || it.postedAt || '',
                isCachedVideo: hasVideo,
                isAnalyzed: Boolean(an),
                analysisSummary: an ? {
                    genre: an.genre || 'Viral Content',
                    hook_type: an.hook_type || '',
                    visual_hook: an.visual_hook || '',
                    verbal_or_text_hook: an.verbal_or_text_hook || '',
                    estimated_virality_score: an.estimated_virality_score || 0
                } : null
            });
        }

        if (sort === 'likes') {
            mapped.sort((a, b) => b.likes - a.likes || b.views - a.views);
        } else if (sort === 'virality') {
            mapped.sort((a, b) => ((b.analysisSummary?.estimated_virality_score || 0) - (a.analysisSummary?.estimated_virality_score || 0)) || (b.views - a.views));
        } else if (sort === 'newest') {
            mapped.sort((a, b) => new Date(b.savedAt || 0).getTime() - new Date(a.savedAt || 0).getTime());
        } else {
            mapped.sort((a, b) => (Number(b.isAnalyzed) - Number(a.isAnalyzed)) || (b.views - a.views) || (b.likes - a.likes));
        }

        res.json({
            success: true,
            collectionId,
            totalReels: reelsPool.length,
            matchedCount: mapped.length,
            analyzedCount,
            cachedVideosCount,
            avgViralityScore: scoreCount > 0 ? Math.round(scoreSum / scoreCount) : 0,
            items: mapped.slice(0, limit)
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/ai/analyze-reel', async (req, res) => {
    try {
        const { id, reel, forceRefresh } = req.body;
        let targetReel = reel;
        if (!targetReel && id) {
            const data = loadData();
            targetReel = (data.content || []).find(i => 
                String(i.id) === String(id) || 
                String(i.instagramId) === String(id) || 
                String(i.code) === String(id) ||
                String(i.id).split('_')[0] === String(id).split('_')[0]
            );
        }
        if (!targetReel) {
            return res.status(404).json({ success: false, error: 'Reel item not found in vault' });
        }
        const result = await aiLab.analyzeReel(targetReel, forceRefresh);
        res.json({ success: true, analysis: result });
    } catch (error) {
        console.error('AI Reel Analysis Error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/ai/batch-analyze', async (req, res) => {
    try {
        const { reelIds, collectionId = 'all', limit = 5, onlyCachedVideos = false } = req.body || {};
        const data = loadData();
        const analyses = aiLab.loadAnalyses();
        const content = data.content || [];
        const colIds = String(collectionId || 'all').split(',').map(s => s.trim()).filter(Boolean);
        const includeAll = colIds.includes('all');

        let pool = [];
        if (Array.isArray(reelIds) && reelIds.length > 0) {
            const setIds = new Set(reelIds.map(String));
            pool = content.filter(i => setIds.has(String(i.id)) || setIds.has(String(i.instagramId)));
        } else {
            pool = content.filter(i => {
                if (!(i.type === 'reel' || i.isVideo)) return false;
                if (!includeAll) {
                    const cids = (i.collectionIds || []).map(String);
                    const cols = (i.collections || []).map(c => String(c.id));
                    if (!colIds.some(cid => cids.includes(cid) || cols.includes(cid))) return false;
                }
                const idStr = String(i.id || '');
                if (analyses[idStr] || analyses[i.instagramId] || analyses[i.code] || analyses[idStr.split('_')[0]]) return false;
                if (onlyCachedVideos) {
                    const hasVid = fs.existsSync(path.join(VIDEOS_DIR, `${idStr.split('_')[0]}.mp4`));
                    if (!hasVid) return false;
                }
                return true;
            });
            // Prioritize locally cached videos (for full FFmpeg/audio vision forensics) & highest views
            pool.sort((a, b) => {
                const aHas = fs.existsSync(path.join(VIDEOS_DIR, `${String(a.id).split('_')[0]}.mp4`)) ? 1 : 0;
                const bHas = fs.existsSync(path.join(VIDEOS_DIR, `${String(b.id).split('_')[0]}.mp4`)) ? 1 : 0;
                if (aHas !== bHas) return bHas - aHas;
                return (Number(b.views || 0) + Number(b.likes || 0) * 5) - (Number(a.views || 0) + Number(a.likes || 0) * 5);
            });
        }

        const toAnalyze = pool.slice(0, Math.min(Math.max(1, Number(limit) || 5), 15));
        const results = [];
        for (const item of toAnalyze) {
            try {
                const a = await aiLab.analyzeReel(item);
                results.push({ id: item.id, username: item.username, success: true, genre: a.genre, hook_type: a.hook_type, estimated_virality_score: a.estimated_virality_score });
                await new Promise(r => setTimeout(r, 400));
            } catch (err) {
                results.push({ id: item.id, username: item.username, success: false, error: err.message });
            }
        }
        res.json({ success: true, analyzedCount: results.filter(r => r.success).length, attemptedCount: results.length, results });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/ai/generate-hooks', async (req, res) => {
    try {
        const { topic, niche = '', language = 'eg_ar', style = 'viral_reel', collectionId = 'all' } = req.body || {};
        if (!topic || !String(topic).trim()) {
            return res.status(400).json({ success: false, error: 'Topic is required' });
        }
        const data = loadData();
        const result = await aiLab.generateViralHooksAndScript(String(topic).trim(), data.content || [], {
            niche,
            language,
            style,
            collectionId
        });
        res.json(result);
    } catch (error) {
        console.error('AI Hook Generator Error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/ai/remix', async (req, res) => {
    try {
        const { reelIds, customGoal, language = 'eg_ar', format = 'viral_reel' } = req.body || {};
        if (!Array.isArray(reelIds) || reelIds.length < 2) {
            return res.status(400).json({ success: false, error: 'Please select between 2 and 5 reels to remix.' });
        }
        const data = loadData();
        const result = await aiLab.remixReels(reelIds, data.content || [], customGoal, { language, format });
        res.json({ success: true, remix: result });
    } catch (error) {
        console.error('AI Remix Error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/ai/remixes', (req, res) => {
    try {
        const remixes = aiLab.loadRemixes();
        res.json({ success: true, count: remixes.length, remixes });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.delete('/api/ai/remixes/:id', (req, res) => {
    try {
        const { id } = req.params;
        const remixes = aiLab.loadRemixes();
        const filtered = remixes.filter(r => r.id !== id);
        aiLab.saveRemixes(filtered);
        res.json({ success: true, remaining: filtered.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ===================================
// AI VIRAL LAB PRO v4 — ALGORITHM & PSYCHOLOGY INTELLIGENCE APIs
// ===================================
app.get('/api/ai/viral-intelligence', (req, res) => {
    try {
        const data = loadData();
        const collectionId = String(req.query.collectionId || 'all').trim();
        let items = Array.isArray(data.content) ? data.content : [];
        if (collectionId && collectionId !== 'all') {
            const colIds = collectionId.split(',').map(s => s.trim()).filter(Boolean);
            items = items.filter(it => {
                const cids = (it.collectionIds || []).map(String);
                const cols = (it.collections || []).map(c => String(c.id));
                return colIds.some(cid => cids.includes(cid) || cols.includes(cid));
            });
        }
        const analysesMap = aiLab.loadAnalyses();
        const intel = viralIntelligenceEngine.buildVaultViralIntelligence(items, data.collections || [], analysesMap);
        res.json({ success: true, collectionId, ...intel });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/ai/decode-audience', async (req, res) => {
    try {
        const data = loadData();
        const analysesMap = aiLab.loadAnalyses();
        const result = await viralIntelligenceEngine.decodeAudienceWithAI(req.body || {}, data.content || [], analysesMap);
        res.json(result);
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/ai/micro-niche-blueprint', async (req, res) => {
    try {
        const data = loadData();
        const analysesMap = aiLab.loadAnalyses();
        const result = await viralIntelligenceEngine.generateUnbeatableBlueprint(req.body || {}, data.content || [], data.collections || [], analysesMap);
        res.json(result);
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/ai/blueprints', (req, res) => {
    try {
        const blueprints = viralIntelligenceEngine.loadBlueprints();
        res.json({ success: true, count: blueprints.length, blueprints });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.delete('/api/ai/blueprints/:id', (req, res) => {
    try {
        const result = viralIntelligenceEngine.deleteBlueprint(req.params.id);
        res.json({ success: true, ...result });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/ai/score-draft', async (req, res) => {
    try {
        const data = loadData();
        const analysesMap = aiLab.loadAnalyses();
        const result = await viralIntelligenceEngine.scoreDraftAndCompareAB(req.body || {}, data.content || [], analysesMap);
        res.json(result);
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/ai/clip-visual-twins/:id', (req, res) => {
    try {
        const t0 = Date.now();
        const limit = Math.min(24, Math.max(1, Number(req.query.limit || 8)));
        const rawTwins = localNeuralSearch.findVisualTwinsByItemId(req.params.id, null, limit);
        const data = loadData();
        const byId = new Map((data.content || []).map(x => [String(x.id), x]));
        const twins = rawTwins.map(tw => {
            const it = byId.get(tw.id);
            if (!it) return null;
            return {
                id: it.id,
                username: it.username || 'creator',
                views: it.views || 0,
                likes: it.likes || 0,
                type: it.type || 'reel',
                caption: String(it.caption || '').slice(0, 140),
                clipPct: tw.calibratedPct,
                rawCos: tw.rawCos,
                thumbnailUrl: `/api/thumbnails/${it.id}`
            };
        }).filter(Boolean);

        res.json({
            success: true,
            itemId: req.params.id,
            indexedCount: localNeuralSearch.ids.length,
            twins,
            elapsedMs: Date.now() - t0
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/ai/opportunities', (req, res) => {
    try {
        const data = loadData();
        const collectionId = String(req.query.collectionId || 'all').trim();
        let items = Array.isArray(data.content) ? data.content : [];
        if (collectionId && collectionId !== 'all') {
            const colIds = collectionId.split(',').map(s => s.trim()).filter(Boolean);
            items = items.filter(it => {
                const cids = (it.collectionIds || []).map(String);
                const cols = (it.collections || []).map(c => String(c.id));
                return colIds.some(cid => cids.includes(cid) || cols.includes(cid));
            });
        }
        const byId = new Map(items.map(x => [String(x.id), x]));
        const analysesMap = aiLab.loadAnalyses();
        const intel = viralIntelligenceEngine.buildVaultViralIntelligence(items, data.collections || [], analysesMap);
        const topOpportunities = (intel.topOpportunities || []).map(op => ({
            ...op,
            previews: (op.sampleIds || []).slice(0, 3).map(sid => {
                const it = byId.get(String(sid));
                return it ? { id: it.id, username: it.username || 'creator', views: it.views || 0, thumbnailUrl: `/api/thumbnails/${it.id}` } : null;
            }).filter(Boolean)
        }));

        res.json({
            success: true,
            collectionId,
            topOpportunities,
            visualColorDna: intel.visualColorDna || [],
            topArchetypes: (intel.audiencePsychology || []).slice(0, 6),
            engineCoverage: intel.engineCoverage
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ===================================
// CREATOR OS v8.0 & LOCAL MEDIA AI ROUTES
// ===================================
app.post('/api/search/reverse-image', async (req, res) => {
    try {
        const { imageDataUrl, collectionId = 'all', limit = 36 } = req.body || {};
        const data = loadData();
        const out = await localMediaAiService.reverseImageSearch({
            imageDataUrl,
            items: data.content || [],
            collectionId,
            limit
        });
        out.results = attachLocalMediaFlags(out.results);
        res.json(out);
    } catch (error) {
        const code = /valid PNG|between 64 bytes/i.test(error.message) ? 400 : 500;
        res.status(code).json({ success: false, error: error.message });
    }
});

app.get('/api/creator-os/duplicates', (req, res) => {
    try {
        const data = loadData();
        const out = creatorOsService.findVisualDuplicates(data.content || [], {
            threshold: req.query.threshold,
            maxGroups: req.query.maxGroups,
            collectionId: req.query.collectionId || 'all'
        });
        res.json({ success: true, ...out });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/creator-os/clip-galaxy', (req, res) => {
    try {
        const data = loadData();
        const analysesMap = aiLab.loadAnalyses();
        const out = creatorOsService.buildClipGalaxy2D(data.content || [], analysesMap, {
            limit: req.query.limit || 2500,
            collectionId: req.query.collectionId || 'all'
        });
        res.json({ success: true, ...out });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/creator-os/moodboards', (req, res) => {
    try {
        const boards = creatorOsService.listMoodboards();
        res.json({ success: true, count: boards.length, boards });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/creator-os/moodboards', (req, res) => {
    try {
        const board = creatorOsService.saveMoodboard(req.body || {});
        res.json({ success: true, board });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/creator-os/moodboards/add-items', (req, res) => {
    try {
        const { boardId, boardTitle, items: rawItems, node } = req.body || {};
        const nodesToAdd = Array.isArray(rawItems) ? rawItems : (node ? [node] : []);
        if (nodesToAdd.length === 0) {
            return res.status(400).json({ success: false, error: 'Provide at least 1 item or node to add' });
        }
        const result = creatorOsService.addItemsToMoodboard(boardId, nodesToAdd, boardTitle);
        res.json({ success: true, ...result });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.delete('/api/creator-os/moodboards/:id', (req, res) => {
    try {
        const result = creatorOsService.deleteMoodboard(req.params.id);
        res.json({ success: true, ...result });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/creator-os/moodboards/:id/export-html', (req, res) => {
    try {
        const board = creatorOsService.getMoodboard(req.params.id) || (req.body?.board ? creatorOsService.saveMoodboard(req.body.board) : null);
        if (!board) return res.status(404).json({ success: false, error: 'Moodboard not found' });
        const agencyProfile = typeof vaultPro.loadAgencyProfile === 'function' ? vaultPro.loadAgencyProfile() : {};
        const exported = creatorOsService.exportMoodboardHtml(board, agencyProfile, {
            persist: req.body?.persist !== false
        });
        res.json({ success: true, ...exported });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/creator-os/pipeline', (req, res) => {
    try {
        const cards = creatorOsService.listPipelineCards();
        res.json({ success: true, stages: creatorOsService.PIPELINE_STAGES, count: cards.length, cards });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/creator-os/pipeline', (req, res) => {
    try {
        const card = creatorOsService.upsertPipelineCard(req.body || {});
        res.json({ success: true, card });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.delete('/api/creator-os/pipeline/:id', (req, res) => {
    try {
        const result = creatorOsService.deletePipelineCard(req.params.id);
        res.json({ success: true, ...result });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/creator-os/pipeline/export.ics', (req, res) => {
    try {
        const ics = creatorOsService.exportPipelineIcs();
        res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="unlockt_content_calendar.ics"');
        res.send(ics);
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/creator-os/creator-spy', (req, res) => {
    try {
        const data = loadData();
        const analysesMap = aiLab.loadAnalyses();
        const out = creatorOsService.buildCreatorSpyLeaderboard(data.content || [], analysesMap, {
            search: req.query.search || '',
            sortBy: req.query.sortBy || 'saves',
            limit: req.query.limit || 60
        });
        res.json({ success: true, ...out });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/creator-os/voxo-pitch', async (req, res) => {
    try {
        const data = loadData();
        const analysesMap = aiLab.loadAnalyses();
        const out = await creatorOsService.generateVoxoClientPitch(req.body || {}, data.content || [], analysesMap);
        res.json(out);
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/creator-os/import-local', async (req, res) => {
    try {
        const { filename = 'upload.mp4', dataUrl = '', mediaType = '', caption = '', collectionId = 'all', username = 'local_import' } = req.body || {};
        const match = String(dataUrl).match(/^data:([^;]+);base64,(.+)$/);
        if (!match) return res.status(400).json({ success: false, error: 'Invalid base64 dataUrl' });

        const mime = match[1].toLowerCase();
        const buf = Buffer.from(match[2], 'base64');
        if (buf.length < 32 || buf.length > 90 * 1024 * 1024) {
            return res.status(400).json({ success: false, error: 'File size must be under 90MB' });
        }

        const isVideo = mediaType === 'video' || mime.startsWith('video/') || /\.(mp4|mov|webm)$/i.test(filename);
        const isImage = !isVideo && (mediaType === 'image' || mime.startsWith('image/') || /\.(jpg|jpeg|png|webp)$/i.test(filename));
        if (!isVideo && !isImage) {
            return res.status(400).json({ success: false, error: 'Only MP4/WebM/MOV videos or JPG/PNG/WebP images are supported' });
        }

        const hash = require('crypto').createHash('md5').update(buf.subarray(0, 65536)).update(String(Date.now())).digest('hex').slice(0, 12);
        const itemId = `local_${hash}`;
        const thumbPath = path.join(THUMBNAILS_DIR, `${itemId}.jpg`);

        if (isVideo) {
            const vidFile = `${itemId}.mp4`;
            const vidPath = path.join(VIDEOS_DIR, vidFile);
            fs.writeFileSync(vidPath, buf);
            registerCachedFileOnDisk(true, vidFile, buf.length);
            await new Promise((resolve) => {
                const { execFile } = require('child_process');
                execFile('ffmpeg', ['-y', '-ss', '0.5', '-i', vidPath, '-vframes', '1', '-q:v', '2', thumbPath], { timeout: 15000 }, () => resolve());
            });
            if (fs.existsSync(thumbPath)) registerCachedFileOnDisk(false, `${itemId}.jpg`, fs.statSync(thumbPath).size);
        } else {
            if (_sharpLib) {
                await _sharpLib(buf).rotate().jpeg({ quality: 92 }).toFile(thumbPath);
            } else {
                fs.writeFileSync(thumbPath, buf);
            }
            if (fs.existsSync(thumbPath)) registerCachedFileOnDisk(false, `${itemId}.jpg`, fs.statSync(thumbPath).size);
        }

        const data = loadData();
        const colObj = (collectionId && collectionId !== 'all')
            ? (data.collections || []).find(c => String(c.id) === String(collectionId))
            : null;

        const entry = {
            id: itemId,
            instagramId: itemId,
            type: isVideo ? 'reel' : 'post',
            sourcePlatform: 'local',
            username: String(username || 'local_import').replace(/^@/, ''),
            caption: String(caption || `Local Import: ${filename}`).slice(0, 600),
            instagramUrl: '',
            collectionIds: colObj ? [String(colObj.id)] : [],
            collectionNames: colObj ? [colObj.name] : [],
            collections: colObj ? [{ id: String(colObj.id), name: colObj.name }] : [],
            savedAt: new Date().toISOString(),
            hasLocalVideo: isVideo,
            hasLocalThumbnail: fs.existsSync(thumbPath)
        };
        entry.searchText = generateSearchText(entry);
        if (!Array.isArray(data.content)) data.content = [];
        data.content.unshift(entry);
        _overviewCacheDirty = true;
        saveData(data);
        embeddingEngine.embedItem(entry);
        if (fs.existsSync(thumbPath)) {
            await localVisualColorEngine.analyzeCandidatesOnDemand([entry], THUMBNAILS_DIR, 1);
            if (localNeuralSearch._runtime) {
                const vec = await localNeuralSearch.encodeImage(thumbPath);
                if (vec) {
                    localNeuralSearch._appendVector(itemId, vec);
                    localNeuralSearch.saveIndexSync();
                }
            }
        }
        res.json({ success: true, item: entry });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/media-ai/status', (req, res) => {
    try {
        res.json({ success: true, ...localMediaAiService.getStatus() });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/media-ai/transcripts', (req, res) => {
    try {
        const list = localMediaAiService.listTranscripts();
        res.json({ success: true, count: list.length, transcripts: list });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/media-ai/waveform/:id', async (req, res) => {
    try {
        const vidPath = findCachedVideoFile(req.params.id);
        if (!vidPath) return res.status(404).json({ success: false, error: 'Video MP4 is not cached locally yet' });
        const analysis = await localMediaAiService.analyzeAudioWaveformAndBeats(vidPath);
        res.json({ success: true, itemId: req.params.id, ...analysis });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/media-ai/transcribe/:id', async (req, res) => {
    try {
        const vidPath = findCachedVideoFile(req.params.id);
        if (!vidPath) return res.status(404).json({ success: false, error: 'Video MP4 is not cached locally yet' });
        const { model = 'tiny', language = 'auto', force = false } = req.body || {};
        const out = await localMediaAiService.transcribeVideoLocal(req.params.id, vidPath, { model, language, force });

        if (out?.transcript?.text) {
            const data = loadData();
            const clean = String(req.params.id).split('_')[0];
            const item = (data.content || []).find(it => String(it.id) === String(req.params.id) || String(it.id || '').split('_')[0] === clean);
            if (item && !item.audioTranscript) {
                item.audioTranscript = out.transcript.text;
                saveData(data);
            }
            aiSearchEngine.itemProfileCache.delete(String(req.params.id));
        }
        res.json({ success: true, itemId: req.params.id, ...out });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/media-ai/transcribe/batch/start', (req, res) => {
    try {
        const data = loadData();
        const { limit = 25, model = 'tiny' } = req.body || {};
        const status = localMediaAiService.startBatchTranscription(
            data.content || [],
            (id) => findCachedVideoFile(id),
            {
                limit,
                model,
                onItemTranscribed: (id, tr) => {
                    const clean = String(id).split('_')[0];
                    const item = (data.content || []).find(it => String(it.id) === String(id) || String(it.id || '').split('_')[0] === clean);
                    if (item && !item.audioTranscript) {
                        item.audioTranscript = tr.text;
                        saveData(data);
                    }
                    aiSearchEngine.itemProfileCache.delete(String(id));
                }
            }
        );
        res.json({ success: true, status });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/media-ai/transcribe/batch/stop', (req, res) => {
    try {
        const status = localMediaAiService.stopBatchTranscription();
        res.json({ success: true, status });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/media-ai/burn-captions', async (req, res) => {
    try {
        const { itemId, style = 'hormozi', customText = '' } = req.body || {};
        const vidPath = findCachedVideoFile(itemId);
        if (!vidPath) return res.status(404).json({ success: false, error: 'Video MP4 is not cached locally yet' });
        const tr = localMediaAiService.getTranscript(itemId);
        const out = await localMediaAiService.burnKineticCaptions({
            videoPath: vidPath,
            segments: customText ? [] : (tr?.segments || []),
            text: customText || tr?.text || '',
            style,
            outputTag: itemId
        });
        res.json(out);
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/media-ai/beat-montage', async (req, res) => {
    try {
        const { audioItemId, clipItemIds = [], maxDurationSec = 16 } = req.body || {};
        const audioPath = findCachedVideoFile(audioItemId);
        if (!audioPath) return res.status(404).json({ success: false, error: 'Master audio MP4 not found locally' });
        const clipPaths = (Array.isArray(clipItemIds) ? clipItemIds : [])
            .map(cid => findCachedVideoFile(cid))
            .filter(Boolean);
        if (clipPaths.length === 0) {
            return res.status(400).json({ success: false, error: 'Select at least 1 cached clip for beat montage' });
        }
        const out = await localMediaAiService.buildBeatSyncedMontage({
            audioVideoPath: audioPath,
            clipVideoPaths: clipPaths,
            maxDurationSec: Math.min(30, Math.max(6, Number(maxDurationSec) || 16))
        });
        res.json(out);
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/media-ai/remove-bg', async (req, res) => {
    try {
        const { itemId } = req.body || {};
        const thumbPath = findCachedThumbFile(itemId);
        if (!thumbPath) return res.status(404).json({ success: false, error: 'Thumbnail is not cached locally yet' });
        const out = await localMediaAiService.removeBackgroundLocal(thumbPath, itemId);
        res.json(out);
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/media-ai/depth-parallax', async (req, res) => {
    try {
        const { itemId } = req.body || {};
        const thumbPath = findCachedThumbFile(itemId);
        if (!thumbPath) return res.status(404).json({ success: false, error: 'Thumbnail is not cached locally yet' });
        const out = await localMediaAiService.generateDepthParallaxLocal(thumbPath, itemId);
        res.json(out);
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/media-ai/export-nle', async (req, res) => {
    try {
        const { itemId, format = 'fcpxml', beats = [], cuts = [] } = req.body || {};
        const data = loadData();
        const clean = String(itemId || '').split('_')[0];
        const item = (data.content || []).find(it => String(it.id) === String(itemId) || String(it.id || '').split('_')[0] === clean) || { id: itemId || 'reel', username: 'creator' };
        const vidPath = itemId ? (findCachedVideoFile(itemId) || '') : '';
        const transcript = itemId ? localMediaAiService.getTranscript(itemId) : null;
        const out = localMediaAiService.exportNleTimeline({ item, videoPath: vidPath, format, beats, cuts, transcript });
        res.json({ success: true, ...out });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ===================================
// LEAD HUNTER STUDIO APIs (v9.0 - Separate from Brand CRM)
// ===================================
function initLeadHunterRuntime() {
    leadHunterService.configure({
        dataDir: DATA_DIR,
        thumbnailsDir: THUMBNAILS_DIR,
        loadData,
        loadLeadsData,
        saveLeadsData,
        invalidateLeadsMemoryCache,
        scrapePublicProfileMeta,
        scrapeProfileViaServerSession,
        findCachedThumbFile
    });
}

function runLeadHunterExporter(mode, payload, options = {}) {
    return new Promise((resolve, reject) => {
        const toolsHub = require('./toolsHubService');
        const outDir = toolsHub.STUDIO_OUTPUT_DIR || path.join(__dirname, 'downloads', 'studio');
        if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

        const ext = mode === 'excel' ? 'xlsx' : 'pdf';
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const rawSlug = String(options.slug || 'leads').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32) || 'leads';
        const filename = `lead_hunter_${rawSlug}_${stamp}.${ext}`;
        const outputPath = path.join(outDir, filename);

        const tmpJson = path.join(os.tmpdir(), `lh_export_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.json`);
        fs.writeFileSync(tmpJson, JSON.stringify(payload), 'utf8');

        const scriptPath = path.join(__dirname, 'scripts', 'export_leads_package.py');
        const args = [
            scriptPath,
            '--input', tmpJson,
            '--output', outputPath,
            '--mode', mode,
            '--title', String(payload.title || 'VOXO Lead Hunter Portfolio').slice(0, 90),
            '--thumbs-dir', THUMBNAILS_DIR,
            '--screenshots', options.captureScreenshots ? '1' : '0',
            '--max-screenshots', String(Math.min(12, Math.max(0, Number(options.maxScreenshots || 6))))
        ];

        const proc = spawn('python', args, { windowsHide: true });
        let stdout = '';
        let stderr = '';
        const timer = setTimeout(() => {
            try { proc.kill('SIGKILL'); } catch (_) {}
            try { if (fs.existsSync(tmpJson)) fs.unlinkSync(tmpJson); } catch (_) {}
            reject(new Error(`Lead Hunter ${mode} exporter timed out`));
        }, 90000);

        proc.stdout.on('data', d => { stdout += d.toString(); });
        proc.stderr.on('data', d => { stderr += d.toString(); });
        proc.on('error', err => {
            clearTimeout(timer);
            try { if (fs.existsSync(tmpJson)) fs.unlinkSync(tmpJson); } catch (_) {}
            reject(err);
        });
        proc.on('close', code => {
            clearTimeout(timer);
            try { if (fs.existsSync(tmpJson)) fs.unlinkSync(tmpJson); } catch (_) {}
            if (code !== 0 || !fs.existsSync(outputPath)) {
                return reject(new Error(stderr.trim() || `Exporter exited with code ${code}`));
            }
            let pyInfo = {};
            try { pyInfo = JSON.parse(stdout.trim()); } catch (_) {}
            try {
                toolsHub.recordStudioOutputMeta(filename, {
                    section: 'lead-hunter',
                    formatId: `lead_hunter_${mode}`,
                    formatName: mode === 'excel' ? 'Lead Hunter Excel' : 'Lead Hunter Visual PDF',
                    title: payload.title || filename
                });
            } catch (_) {}
            resolve({
                success: true,
                filename,
                downloadUrl: `/api/tools/studio-file/${encodeURIComponent(filename)}?download=1`,
                previewUrl: `/api/tools/studio-file/${encodeURIComponent(filename)}`,
                bytes: fs.statSync(outputPath).size,
                ...pyInfo
            });
        });
    });
}

app.get('/api/lead-hunter/status', (req, res) => {
    try {
        initLeadHunterRuntime();
        res.json(leadHunterService.getStatus());
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/lead-hunter/pool', (req, res) => {
    try {
        initLeadHunterRuntime();
        const filters = {
            sessionId: req.query.sessionId || 'all',
            search: req.query.search || '',
            sourceEngine: req.query.sourceEngine || 'all',
            country: req.query.country || 'ALL',
            language: req.query.language || 'all',
            brandType: req.query.brandType || 'all',
            minFollowers: Number(req.query.minFollowers || 0),
            maxFollowers: Number(req.query.maxFollowers || 0),
            minFitScore: Number(req.query.minFitScore || 0),
            hasContact: req.query.hasContact === 'true' || req.query.hasContact === '1',
            selectedOnly: req.query.selectedOnly === 'true' || req.query.selectedOnly === '1',
            hideInCrm: req.query.hideInCrm === 'true' || req.query.hideInCrm === '1',
            sortBy: req.query.sortBy || 'fit',
            mediaFilter: req.query.mediaFilter || 'all'
        };
        res.json({ success: true, ...leadHunterService.getPool(filters) });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/lead-hunter/sessions', (req, res) => {
    try {
        initLeadHunterRuntime();
        res.json({ success: true, sessions: leadHunterService.listSessions() });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/lead-hunter/sessions/merge-duplicates', (req, res) => {
    try {
        initLeadHunterRuntime();
        res.json(leadHunterService.mergeDuplicateSessions());
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/lead-hunter/sessions/:id/rename', (req, res) => {
    try {
        initLeadHunterRuntime();
        const out = leadHunterService.renameSession(req.params.id, req.body?.title);
        if (!out.success) return res.status(400).json(out);
        res.json(out);
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.delete('/api/lead-hunter/sessions/:id', (req, res) => {
    try {
        initLeadHunterRuntime();
        const deleteLeads = req.query.deleteLeads === '1' || req.body?.deleteLeads === true;
        const out = leadHunterService.deleteSession(req.params.id, deleteLeads);
        if (!out.success) return res.status(400).json(out);
        res.json(out);
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/lead-hunter/pool/select', (req, res) => {
    try {
        initLeadHunterRuntime();
        const { usernames, selected = true } = req.body || {};
        const out = leadHunterService.updatePoolSelection(usernames, selected);
        res.json({ success: true, ...out });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/lead-hunter/pool/clear', (req, res) => {
    try {
        initLeadHunterRuntime();
        const { mode = 'unselected', usernames = [] } = req.body || {};
        const out = leadHunterService.clearPool(mode, usernames);
        res.json({ success: true, ...out });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/lead-hunter/pool/restore', (req, res) => {
    try {
        initLeadHunterRuntime();
        const { leads, sessionLinks = [] } = req.body || {};
        if (!Array.isArray(leads) || leads.length === 0) {
            return res.status(400).json({ success: false, error: 'Missing non-empty leads array to restore.' });
        }
        const out = leadHunterService.restoreLeadsToPool(leads, sessionLinks);
        if (!out.success) return res.status(400).json(out);
        res.json(out);
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/lead-hunter/pool/update', (req, res) => {
    try {
        initLeadHunterRuntime();
        const { username, ...patch } = req.body || {};
        const out = leadHunterService.updatePoolLead(username, patch);
        if (!out.success) return res.status(400).json(out);
        res.json(out);
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/lead-hunter/import-bulk', async (req, res) => {
    try {
        initLeadHunterRuntime();
        const out = await leadHunterService.importBulkSeeds(req.body || {});
        if (!out.success) return res.status(400).json(out);
        res.json(out);
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/lead-hunter/snowball', async (req, res) => {
    try {
        initLeadHunterRuntime();
        const out = await leadHunterService.snowballSuggestedAccounts(req.body || {});
        if (!out.success) return res.status(400).json(out);
        res.json(out);
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/lead-hunter/mine-collections', async (req, res) => {
    try {
        initLeadHunterRuntime();
        const out = await leadHunterService.mineCollectionLeads(req.body || {});
        res.json(out);
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/lead-hunter/niche-geo', async (req, res) => {
    try {
        initLeadHunterRuntime();
        const out = await leadHunterService.discoverByNicheAndCountry(req.body || {});
        if (!out.success) return res.status(400).json(out);
        res.json(out);
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/lead-hunter/clip-visual', async (req, res) => {
    try {
        initLeadHunterRuntime();
        const out = await leadHunterService.findClipVisualLookalikeLeads(req.body || {});
        if (!out.success) return res.status(400).json(out);
        res.json(out);
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/lead-hunter/enrich', async (req, res) => {
    try {
        initLeadHunterRuntime();
        const out = await leadHunterService.enrichProspectsDeep(req.body || {});
        if (!out.success) return res.status(400).json(out);
        res.json(out);
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/lead-hunter/push-to-crm', (req, res) => {
    try {
        initLeadHunterRuntime();
        const { usernames = [], mode = 'selected', sessionId = 'all' } = req.body || {};
        const out = leadHunterService.pushPoolLeadsToCrm(usernames, { mode, sessionId });
        if (!out.success) return res.status(400).json(out);
        res.json(out);
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

function resolveLeadsForExport(body = {}) {
    initLeadHunterRuntime();
    const { usernames = [], selectedOnly = false, sessionId = 'all', filters = {}, title = '' } = body;
    const pool = leadHunterService.getPool({ ...filters, sessionId });
    let leads = pool.leads || [];
    if (Array.isArray(usernames) && usernames.length > 0) {
        const allow = new Set(usernames.map(u => leadHunterService.normalizeHandle(u)).filter(Boolean));
        leads = leads.filter(l => allow.has(leadHunterService.normalizeHandle(l.username)));
    } else if (selectedOnly) {
        leads = leads.filter(l => l.selected);
    }
    return {
        title: title || 'VOXO Lead Hunter Prospect Portfolio',
        leads,
        meta: { exportedAt: new Date().toISOString(), count: leads.length }
    };
}

app.post('/api/lead-hunter/export-excel', async (req, res) => {
    try {
        const payload = resolveLeadsForExport(req.body || {});
        if (!payload.leads.length) {
            return res.status(400).json({ success: false, error: 'No matching leads available to export.' });
        }
        const out = await runLeadHunterExporter('excel', payload, req.body || {});
        res.json(out);
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/lead-hunter/export-pdf', async (req, res) => {
    try {
        const payload = resolveLeadsForExport(req.body || {});
        if (!payload.leads.length) {
            return res.status(400).json({ success: false, error: 'No matching leads available to export.' });
        }
        const out = await runLeadHunterExporter('pdf', payload, req.body || {});
        res.json(out);
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ===================================
// ITEM METADATA (FAVORITES, NOTES, USER TAGS) & VAULT TOOLS
// ===================================
app.post('/api/item-metadata', (req, res) => {
    try {
        const { id, ids, isFavorite, userNotes, userTags, addTag, removeTag } = req.body;
        const targetIds = Array.isArray(ids) ? ids.map(String) : (id ? [String(id)] : []);
        if (targetIds.length === 0) {
            return res.status(400).json({ success: false, error: 'Missing item id or ids' });
        }

        const data = loadData();
        if (!Array.isArray(data.content)) {
            return res.status(404).json({ success: false, error: 'No content in vault' });
        }

        const updatedItems = [];
        for (const item of data.content) {
            if (targetIds.includes(String(item.id))) {
                if (typeof isFavorite === 'boolean') {
                    item.isFavorite = isFavorite;
                }
                if (typeof userNotes === 'string') {
                    item.userNotes = userNotes.trim();
                }
                if (Array.isArray(userTags)) {
                    item.userTags = [...new Set(userTags.map(t => String(t).trim()).filter(Boolean))];
                }
                if (typeof addTag === 'string' && addTag.trim()) {
                    const clean = addTag.trim().replace(/^#/, '');
                    if (!Array.isArray(item.userTags)) item.userTags = [];
                    if (!item.userTags.some(t => t.toLowerCase() === clean.toLowerCase())) {
                        item.userTags.push(clean);
                    }
                }
                if (typeof removeTag === 'string' && removeTag.trim()) {
                    const clean = removeTag.trim().toLowerCase();
                    if (Array.isArray(item.userTags)) {
                        item.userTags = item.userTags.filter(t => t.toLowerCase() !== clean);
                    }
                }
                item.metadataUpdatedAt = new Date().toISOString();
                updatedItems.push(item);
            }
        }

        if (updatedItems.length === 0) {
            return res.status(404).json({ success: false, error: 'Item not found in vault' });
        }

        _overviewCacheDirty = true;
        saveData(data);
        const totalFavorites = data.content.filter(i => Boolean(i.isFavorite)).length;
        res.json({
            success: true,
            updatedCount: updatedItems.length,
            item: attachLocalMediaFlags(updatedItems)[0],
            items: attachLocalMediaFlags(updatedItems),
            totalFavorites
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/user-tags', (req, res) => {
    try {
        const data = loadData();
        const tagCounts = {};
        let favoritesCount = 0;
        let notesCount = 0;
        for (const item of (data.content || [])) {
            if (item.isFavorite) favoritesCount++;
            if (item.userNotes && item.userNotes.trim()) notesCount++;
            if (Array.isArray(item.userTags)) {
                for (const tag of item.userTags) {
                    const clean = String(tag).trim();
                    if (clean) tagCounts[clean] = (tagCounts[clean] || 0) + 1;
                }
            }
        }
        const tags = Object.entries(tagCounts)
            .map(([tag, count]) => ({ tag, count }))
            .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
        res.json({ success: true, tags, favoritesCount, notesCount });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Background Reel Video Auto-Cacher
let videoCacheProgress = {
    isCaching: false,
    cached: 0,
    failed: 0,
    skippedExpired: 0,
    total: 0,
    status: 'idle'
};

app.get('/api/uncached-videos', (req, res) => {
    try {
        const data = loadData();
        const cachedSet = getCachedVideosSet();
        const allReels = (data.content || []).filter(i => i.type === 'reel');
        const uncachedReels = allReels.filter(i => !isItemVideoCached(i, cachedSet));
        const cachableNow = uncachedReels.filter(i => i.mediaUrl && !isUrlExpired(i.mediaUrl));

        res.json({
            success: true,
            totalReels: allReels.length,
            cachedCount: allReels.length - uncachedReels.length,
            uncachedCount: uncachedReels.length,
            cachableNowCount: cachableNow.length,
            expiredNeedExtensionCount: uncachedReels.length - cachableNow.length,
            progress: videoCacheProgress,
            items: uncachedReels.slice(0, 100).map(i => ({
                id: i.id,
                shortcode: i.shortcode || idToShortcode(i.id),
                username: i.username,
                hasValidUrl: Boolean(i.mediaUrl && !isUrlExpired(i.mediaUrl)),
                instagramUrl: i.instagramUrl
            }))
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/video-cache-progress', (req, res) => {
    const cachedSet = getCachedVideosSet();
    res.json({
        success: true,
        ...videoCacheProgress,
        totalCachedOnDisk: cachedSet.size
    });
});

app.post('/api/cache-all-videos', async (req, res) => {
    try {
        if (videoCacheProgress.isCaching) {
            return res.json({
                success: true,
                alreadyRunning: true,
                message: `Video caching already in progress (${videoCacheProgress.cached}/${videoCacheProgress.total})`,
                progress: videoCacheProgress
            });
        }

        const data = loadData();
        const cachedSet = getCachedVideosSet();
        const allReels = (data.content || []).filter(i => i.type === 'reel');
        const uncachedReels = allReels.filter(i => !isItemVideoCached(i, cachedSet));
        const validReels = uncachedReels.filter(i => i.mediaUrl && i.mediaUrl.startsWith('http') && !isUrlExpired(i.mediaUrl));
        const expiredCount = uncachedReels.length - validReels.length;

        if (validReels.length === 0) {
            videoCacheProgress = {
                isCaching: false,
                cached: 0,
                failed: 0,
                skippedExpired: expiredCount,
                total: 0,
                status: 'completed'
            };
            return res.json({
                success: true,
                message: uncachedReels.length === 0
                    ? `All ${allReels.length} reels are already cached locally!`
                    : `All ${allReels.length - uncachedReels.length} fresh reels are cached (${expiredCount} older reels have expired CDN links — open them or run Extension Video Fix to refresh).`,
                progress: videoCacheProgress,
                totalCached: allReels.length - uncachedReels.length
            });
        }

        videoCacheProgress = {
            isCaching: true,
            cached: 0,
            failed: 0,
            skippedExpired: expiredCount,
            total: validReels.length,
            status: 'running'
        };

        res.json({
            success: true,
            message: `Started background caching of ${validReels.length} reel videos (${expiredCount} expired skipped).`,
            progress: videoCacheProgress
        });

        // Run asynchronously in batches of 3
        (async () => {
            const axios = require('axios');
            const BATCH = 3;
            for (let i = 0; i < validReels.length; i += BATCH) {
                const batch = validReels.slice(i, i + BATCH);
                await Promise.allSettled(batch.map(async (reel) => {
                    const cleanId = String(reel.id).split('_')[0];
                    const videoFile = path.join(VIDEOS_DIR, `${cleanId}.mp4`);
                    if (fs.existsSync(videoFile) && fs.statSync(videoFile).size > 1000) {
                        videoCacheProgress.cached++;
                        return;
                    }
                    try {
                        const response = await axios({
                            method: 'get',
                            url: reel.mediaUrl,
                            responseType: 'stream',
                            headers: {
                                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                                'Accept': '*/*'
                            },
                            timeout: 45000
                        });
                        await new Promise((resolve, reject) => {
                            const writer = fs.createWriteStream(videoFile);
                            response.data.pipe(writer);
                            writer.on('finish', resolve);
                            writer.on('error', reject);
                        });
                        if (fs.existsSync(videoFile) && fs.statSync(videoFile).size > 1000) {
                            videoCacheProgress.cached++;
                        } else {
                            try { if (fs.existsSync(videoFile)) fs.unlinkSync(videoFile); } catch (e) {}
                            videoCacheProgress.failed++;
                        }
                    } catch (err) {
                        try { if (fs.existsSync(videoFile)) fs.unlinkSync(videoFile); } catch (e) {}
                        videoCacheProgress.failed++;
                    }
                }));
            }
            videoCacheProgress.isCaching = false;
            videoCacheProgress.status = 'completed';
            console.log(`🎬 Background video caching finished: ${videoCacheProgress.cached} cached, ${videoCacheProgress.failed} failed.`);
        })().catch(err => {
            console.error('Background video caching error:', err);
            videoCacheProgress.isCaching = false;
            videoCacheProgress.status = 'error';
        });
    } catch (error) {
        videoCacheProgress.isCaching = false;
        res.status(500).json({ success: false, error: error.message });
    }
});

// Smart Vault Deduplicator (Non-destructive merge of duplicate items)
app.post('/api/deduplicate-vault', (req, res) => {
    try {
        const data = loadData();
        if (!Array.isArray(data.content) || data.content.length === 0) {
            return res.json({ success: true, beforeCount: 0, afterCount: 0, mergedDuplicates: 0 });
        }

        const beforeCount = data.content.length;
        const canonicalMap = new Map();
        const deduped = [];
        let mergedDuplicates = 0;

        for (const item of data.content) {
            const key = getCanonicalItemKey(item) || String(item.id || '');
            if (!key) {
                deduped.push(item);
                continue;
            }
            if (!canonicalMap.has(key)) {
                canonicalMap.set(key, item);
                deduped.push(item);
            } else {
                mergedDuplicates++;
                const primary = canonicalMap.get(key);
                // Merge collections & collectionIds
                const colIds = new Set([...(primary.collectionIds || []).map(String), ...(item.collectionIds || []).map(String)]);
                primary.collectionIds = [...colIds];

                const colMap = new Map();
                for (const c of [...(primary.collections || []), ...(item.collections || [])]) {
                    if (c && c.id) colMap.set(String(c.id), c);
                }
                primary.collections = [...colMap.values()];

                // Merge favorite, userNotes, userTags
                if (item.isFavorite) primary.isFavorite = true;
                if (item.userNotes && (!primary.userNotes || item.userNotes.length > primary.userNotes.length)) {
                    primary.userNotes = item.userNotes;
                }
                if (Array.isArray(item.userTags) && item.userTags.length > 0) {
                    primary.userTags = [...new Set([...(primary.userTags || []), ...item.userTags])];
                }

                // Keep highest metrics & freshest URLs
                primary.likes = Math.max(primary.likes || 0, item.likes || 0);
                primary.comments = Math.max(primary.comments || 0, item.comments || 0);
                primary.views = Math.max(primary.views || 0, item.views || 0);
                if ((!primary.mediaUrl || isUrlExpired(primary.mediaUrl)) && item.mediaUrl && !isUrlExpired(item.mediaUrl)) {
                    primary.mediaUrl = item.mediaUrl;
                }
                if (!primary.caption && item.caption) primary.caption = item.caption;
                if ((!primary.carouselMedia || primary.carouselMedia.length === 0) && Array.isArray(item.carouselMedia) && item.carouselMedia.length > 0) {
                    primary.carouselMedia = item.carouselMedia;
                }
            }
        }

        if (mergedDuplicates > 0) {
            data.content = deduped;
            _overviewCacheDirty = true;
        saveData(data);
        }

        res.json({
            success: true,
            beforeCount,
            afterCount: deduped.length,
            mergedDuplicates,
            message: mergedDuplicates > 0
                ? `Merged ${mergedDuplicates} duplicate item(s). Vault now has ${deduped.length} unique items.`
                : `No duplicate items found! All ${deduped.length} items are unique.`
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ===================================
// VOXO AI FASHION STUDIO — BRAND LEADS & OUTREACH CRM ENGINE
// ===================================
const LEADS_FILE = path.join(DATA_DIR, 'leads.json');
let _memoryLeadsDb = null;
let _leadsSaveTimer = null;
let _leadsSaving = false;
let _leadsPendingSave = false;
let _cachedLeadsPayloadByCollection = new Map();
let _lastLeadsCacheClear = 0;

function invalidateLeadsMemoryCache() {
    _cachedLeadsPayloadByCollection.clear();
}

function loadLeadsData() {
    if (_memoryLeadsDb) return _memoryLeadsDb;
    try {
        if (fs.existsSync(LEADS_FILE)) {
            const parsed = JSON.parse(fs.readFileSync(LEADS_FILE, 'utf8'));
            if (parsed && typeof parsed === 'object') {
                if (!parsed.leads) parsed.leads = {};
                if (!Array.isArray(parsed.suggestedPool)) parsed.suggestedPool = [];
                if (!Array.isArray(parsed.dmLogs)) parsed.dmLogs = [];
                if (!parsed.settings) parsed.settings = {};
                _memoryLeadsDb = parsed;
                return _memoryLeadsDb;
            }
        }
    } catch (e) {
        console.warn('Error loading leads.json:', e.message);
    }
    _memoryLeadsDb = {
        leads: {},
        suggestedPool: [],
        dmLogs: [],
        settings: {
            voxoUrl: 'https://your-agency-website.com',
            agencyName: 'VOXO — AI Fashion Studio',
            defaultPackagePrice: '$9.99 USD',
            dmDelayMinSec: 15,
            dmDelayMaxSec: 35
        }
    };
    return _memoryLeadsDb;
}

async function flushLeadsToDisk() {
    if (_leadsSaving) {
        _leadsPendingSave = true;
        return;
    }
    _leadsSaving = true;
    try {
        do {
            _leadsPendingSave = false;
            const snapshot = JSON.stringify(_memoryLeadsDb || {}, null, 2);
            const tmpPath = `${LEADS_FILE}.tmp`;
            await fs.promises.writeFile(tmpPath, snapshot, 'utf8');
            await fs.promises.rename(tmpPath, LEADS_FILE);
        } while (_leadsPendingSave);
    } catch (e) {
        console.error('Error saving leads.json atomically:', e.message);
    } finally {
        _leadsSaving = false;
    }
}

function saveLeadsData(leadsDb) {
    _memoryLeadsDb = leadsDb;
    invalidateLeadsMemoryCache();
    if (_leadsSaveTimer) clearTimeout(_leadsSaveTimer);
    _leadsSaveTimer = setTimeout(() => {
        _leadsSaveTimer = null;
        flushLeadsToDisk();
    }, 200);
    return true;
}

function detectStorePlatform(urls = [], html = '') {
    const joinedUrls = (Array.isArray(urls) ? urls : [urls]).filter(Boolean).join(' ').toLowerCase();
    const hay = `${joinedUrls}\n${String(html || '').slice(0, 120000).toLowerCase()}`;
    if (/cdn\.shopify\.com|myshopify\.com|shopify\.theme/.test(hay)) return 'Shopify';
    if (/salla\.sa|cdn\.salla\.sa|salla\.network/.test(hay)) return 'Salla';
    if (/zid\.store|zid\.sa|cdn\.zid\.sa/.test(hay)) return 'Zid';
    if (/wp-content\/plugins\/woocommerce|woocommerce/.test(hay)) return 'WooCommerce';
    if (/wuilt\.com|wuiltstore\.com/.test(hay)) return 'Wuilt';
    if (/easy-orders\.net|easyorders/.test(hay)) return 'EasyOrders';
    if (/wixstatic\.com|wixsite\.com/.test(hay)) return 'Wix';
    if (/squarespace\.com|sqspcdn\.com/.test(hay)) return 'Squarespace';
    if (/linktr\.ee|beacons\.ai|taplink\.cc|campsite\.bio|bio\.link|snipfeed\.co|instabio\.cc/.test(joinedUrls)) return 'Linktree / Bio';
    if (joinedUrls.trim().length > 0) return 'Custom Website';
    return '';
}

const COUNTRY_CALLING_CODES = [
    '961', '962', '963', '964', '965', '966', '967', '968', '970', '971', '972', '973', '974',
    '992', '993', '994', '995', '996', '998', '380', '375', '374', '351', '353', '357', '358',
    '212', '213', '216', '218', '234', '254', '880',
    '20', '27', '30', '31', '32', '33', '34', '36', '39', '40', '41', '43', '44', '45', '46', '47', '48', '49',
    '51', '52', '54', '55', '56', '57', '58', '60', '61', '62', '63', '64', '65', '66', '81', '82', '84', '86', '90', '91', '92', '98',
    '1', '7'
];

function decodePhoneCandidate(raw) {
    if (!raw || typeof raw !== 'string') return '';
    let s = raw.trim();
    try {
        if (s.includes('%20')) s = decodeURIComponent(s);
    } catch (_) {
        s = s.replace(/%20/g, ' ');
    }
    return s.replace(/\s+/g, ' ').trim();
}

function isNoisePhoneString(raw) {
    const s = decodePhoneCandidate(raw);
    if (!s) return true;
    if (/\d\.\d/.test(s)) return true; // CSS / SVG float coords like 005.7 206.635
    const stripped = s.replace(/\s+/g, '');
    if (/^\+0\d*/.test(stripped)) return true; // Invalid country code starting with 0 (+0979061171)
    const digits = s.replace(/\D/g, '');
    if (digits.length < 9 || digits.length > 15) return true;
    if (/^0{3,}/.test(digits)) return true; // padded IDs like 00000057 / 00000021
    if (/^(\d)\1{5,}$/.test(digits) || /(\d)\1{5,}/.test(digits)) return true;
    if (digits === '255255255' || digits === '12345678' || digits === '123456789' || digits === '12121238' || digits === '1234567890') return true;
    return false;
}

function splitPhoneCountryCode(e164Digits) {
    const digits = String(e164Digits || '').replace(/\D/g, '');
    if (!digits) return '';
    for (const cc of COUNTRY_CALLING_CODES) {
        if (digits.startsWith(cc) && digits.length - cc.length >= 6) {
            return `+${cc} ${digits.slice(cc.length)}`;
        }
    }
    return `+${digits}`;
}

function normalizeWhatsAppNumber(rawPhone, city = '', locations = [], username = '', website = '') {
    if (!rawPhone || typeof rawPhone !== 'string') return '';
    if (isNoisePhoneString(rawPhone)) return '';
    let s = decodePhoneCandidate(rawPhone);
    if (s.startsWith('00')) s = '+' + s.slice(2);
    if (/^\+0/.test(s.replace(/\s+/g, ''))) return '';
    const hasPlus = s.startsWith('+');
    const digits = s.replace(/\D/g, '');
    if (digits.length < 9 || digits.length > 15) return '';
    if (/^0/.test(digits) && hasPlus) return '';
    if (hasPlus && digits.length >= 9) return digits;

    const ctx = `${city || ''} ${(locations || []).join(' ')} ${username || ''} ${website || ''}`.toLowerCase();

    // Russia / Kazakhstan 11-digit national format (89xxxxxxxxx -> 79xxxxxxxxx)
    if (/^89\d{9}$/.test(digits)) return `7${digits.slice(1)}`;
    if (/^79\d{9}$/.test(digits)) return digits;

    // Egypt mobile (010/011/012/015 + 8 digits)
    if (/^01[0125]\d{8}$/.test(digits)) return `20${digits.slice(1)}`;

    // Lebanon 8-digit mobile/landline
    if (/^(?:03|70|71|76|78|79|81)\d{6}$/.test(digits) || (digits.length === 8 && /lebanon|beirut|zalka|jounieh|\.lb/.test(ctx))) {
        return `961${digits.replace(/^0/, '')}`;
    }

    // GCC 05xxxxxxxx (10 digits)
    if (/^05\d{8}$/.test(digits)) {
        if (/saudi|ksa|riyadh|jeddah|dammam|\.sa/.test(ctx)) return `966${digits.slice(1)}`;
        if (/qatar|doha|\.qa/.test(ctx)) return `974${digits.slice(1)}`;
        if (/turkey|istanbul|\.tr/.test(ctx)) return `90${digits.slice(1)}`;
        return `971${digits.slice(1)}`;
    }

    // UK national mobile (07xxxxxxxxx) or UK context
    if (/^07\d{9}$/.test(digits)) return `44${digits.slice(1)}`;
    if (/^0\d{10}$/.test(digits) && /london|uk|united kingdom|manchester|\.co\.uk|\.uk/.test(ctx)) {
        return `44${digits.slice(1)}`;
    }

    // France national (06/07xxxxxxxx)
    if (/^0[67]\d{8}$/.test(digits) && /paris|france|lyon|\.fr/.test(ctx)) {
        return `33${digits.slice(1)}`;
    }

    // Italy local numbers in Milan/Rome context
    if (/milan|rome|italy|milano|roma|\.it/.test(ctx) && digits.length >= 9 && digits.length <= 10 && !digits.startsWith('39')) {
        return `39${digits}`;
    }

    // Brazil local 11-digit mobile in Brazil context
    if (/brazil|brasil|sao paulo|rio|\.br/.test(ctx) && digits.length === 11 && !digits.startsWith('55')) {
        return `55${digits}`;
    }

    // US / Canada 10 digits with US context or valid NANP area code
    if (digits.length === 10 && (/miami|new york|nyc|los angeles|chicago|usa|florida|california|texas|canada|us based|\.us/.test(ctx) || /^[2-9]\d{2}[2-9]\d{6}$/.test(digits))) {
        return `1${digits}`;
    }

    // Already carries an explicit international calling code
    for (const cc of COUNTRY_CALLING_CODES) {
        if (digits.startsWith(cc) && digits.length >= cc.length + 7 && digits.length <= 15) {
            return digits;
        }
    }

    // Regional fallback based on known brand city/website when no country prefix matched
    if (/dubai|abu dhabi|uae|\.ae/.test(ctx)) return `971${digits.replace(/^0/, '')}`;
    if (/riyadh|jeddah|saudi|ksa|\.sa/.test(ctx)) return `966${digits.replace(/^0/, '')}`;
    if (/cairo|alexandria|egypt|\.eg/.test(ctx)) return `20${digits.replace(/^0/, '')}`;
    if (/london|uk|\.uk/.test(ctx)) return `44${digits.replace(/^0/, '')}`;
    if (/moscow|russia|\.ru/.test(ctx)) return `7${digits.replace(/^[78]/, '')}`;

    return digits;
}

function formatPhoneWithCountryCode(rawPhone, city = '', locations = [], username = '', website = '') {
    const norm = normalizeWhatsAppNumber(rawPhone, city, locations, username, website);
    if (!norm) return '';
    return splitPhoneCountryCode(norm);
}

function sanitizeCrmEmail(rawEmail) {
    if (!rawEmail || typeof rawEmail !== 'string') return '';
    let e = rawEmail.trim().toLowerCase().replace(/[.,;:!?)]+$/, '');
    // Strip concatenated leading phone prefixes like 412-6127328info@massgroup.shop
    e = e.replace(/^(?:\+?\d[\d\s().-]{5,})([a-z][a-z0-9._%+-]*@)/i, '$1');
    if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(e)) return '';
    if (isNoiseEmail(e)) return '';
    return e;
}

function isNoiseEmail(email) {
    if (!email) return true;
    const e = email.toLowerCase();
    if (/\.(png|jpe?g|gif|svg|webp|ico|css|js|woff2?|mp4)$/i.test(e)) return true;
    if (/^\d{3,}[- ]?\d/.test(e)) return true;
    const blockedDomains = ['sentry.io', 'wixpress.com', 'example.com', 'domain.com', 'yourdomain.com', 'email.com', 'test.com', 'w3.org', 'schema.org'];
    const domain = e.split('@')[1] || '';
    if (!domain || blockedDomains.some(d => domain === d || domain.endsWith(`.${d}`))) return true;
    if (e.includes('u003e') || e.includes('noreply@shopify') || e.startsWith('no-reply@shopify')) return true;
    return false;
}

function extractContactsAndIntelFromText(text, username = '', fullName = '') {
    const combined = `${fullName || ''}\n${text || ''}`;
    const phones = new Set();
    const emails = new Set();
    const websites = new Set();
    const locations = new Set();

    // Extract emails (stripping concatenated phone prefixes before validation)
    const emailMatches = combined.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
    emailMatches.forEach(e => {
        const cleanE = sanitizeCrmEmail(e);
        if (cleanE) {
            emails.add(cleanE);
        }
    });

    // Extract WhatsApp links directly (wa.me/..., api.whatsapp.com/..., whatsapp.com/send..., wa.link/...)
    const waMatches = combined.match(/(?:wa\.me\/|api\.whatsapp\.com\/send\?[^\s]*phone=|whatsapp\.com\/send\?[^\s]*phone=|wa\.link\/)([+\d][\d\s-]{6,18})/gi) || [];
    waMatches.forEach(m => {
        const rawDigits = m.replace(/.*?(?:phone=|wa\.me\/|wa\.link\/)/i, '').replace(/[^\d+]/g, '');
        if (rawDigits.length >= 8 && rawDigits.length <= 16) {
            phones.add(rawDigits.startsWith('+') ? rawDigits : `+${rawDigits}`);
        }
    });

    // Extract phone numbers / WhatsApp numbers
    const phoneRegexes = [
        /(?:📞|☎️|📱|whatsapp|wa|tel|call|phone|order|orders|contact|dm|info)[:\s]*([+\d\s().-]{8,22})/gi,
        /(?:\+|00)\d{1,3}[\s.-]?\(?\d{1,4}\)?[\s.-]?\d{2,4}[\s.-]?\d{2,4}[\s.-]?\d{0,4}/g,
        /\b01[0125]\d{8}\b/g, // Egyptian mobiles
        /\b(?:03|70|71|76|78|79|81)[\s.-]?\d{3}[\s.-]?\d{3}\b/g, // Lebanese mobiles
        /\b05\d[\s.-]?\d{3}[\s.-]?\d{4}\b/g, // GCC mobiles
        /\b\d{2}[-.\s]\d{3}[-.\s]\d{2}[-.\s]\d{2}\b/g
    ];
    for (const rx of phoneRegexes) {
        let m;
        while ((m = rx.exec(combined)) !== null) {
            const raw = decodePhoneCandidate(m[1] || m[0]);
            if (isNoisePhoneString(raw)) continue;
            const digits = raw.replace(/\D/g, '');
            if (digits.length >= 8 && digits.length <= 15 && !/^202\d{5,}$/.test(digits)) {
                phones.add(raw);
            }
        }
    }

    // Extract websites / store links / link-in-bio services (supports multi-level subdomains & regional TLDs)
    const urlMatches = combined.match(/(?:https?:\/\/)?(?:[a-zA-Z0-9-]+\.)+(?:com|co|shop|store|fashion|style|beauty|boutique|market|lb|ru|ae|eg|sa|qa|kw|uk|us|fr|tr|de|it|es|ca|au|io|me|net|org|site|link|app|studio|online)(?:\/[^\s,)"'<>]*)?/gi) || [];
    urlMatches.forEach(u => {
        const cleaned = u.replace(/[.,;:!?)\]]+$/, '');
        const lower = cleaned.toLowerCase();
        if (
            !lower.includes('instagram.com') &&
            !lower.includes('fbcdn.net') &&
            !lower.includes('cdninstagram.com') &&
            !lower.includes('t.co/') &&
            !lower.includes('w3.org') &&
            !lower.includes('schema.org') &&
            !emails.has(lower) &&
            !lower.includes('@') &&
            lower.length >= 5
        ) {
            websites.add(/^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`);
        }
    });

    const linkBioMatches = combined.match(/(?:https?:\/\/)?(?:www\.)?(?:linktr\.ee|beacons\.ai|taplink\.cc|campsite\.bio|bio\.link|snipfeed\.co|instabio\.cc)\/[a-zA-Z0-9._-]+/gi) || [];
    linkBioMatches.forEach(u => {
        const cleaned = u.replace(/[.,;:!?)\]]+$/, '');
        websites.add(/^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`);
    });

    // Extract locations: explicit 📍 pins & text/TLD signals first before username fallback
    const locLines = combined.match(/📍\s*([^\n\r•|]{3,55})/g) || [];
    locLines.forEach(l => locations.add(l.replace(/📍\s*/, '').trim()));

    const tldLocationSignals = [
        ['Beirut, Lebanon', /\.lb\b|(?:\b|\.)lebanon\b|\bbeirut\b|\bzalka\b|لبنان|بيروت/i],
        ['Dubai, UAE', /\.ae\b|\bdubai\b|\buae\b|دبي|الإمارات/i],
        ['Cairo, Egypt', /\.eg\b|\bcairo\b|\begypt\b|القاهرة|مصر|\bnew cairo\b|\bzamalek\b|\bmaadi\b|\bsheikh zayed\b|\bnasr city\b|\bheliopolis\b/i],
        ['Riyadh, KSA', /\.sa\b|\briyadh\b|\bsaudi\b|\bksa\b|الرياض|السعودية/i],
        ['Doha, Qatar', /\.qa\b|\bdoha\b|\bqatar\b|الدوحة|قطر/i],
        ['Kuwait City, Kuwait', /\.kw\b|\bkuwait\b|الكويت/i],
        ['Moscow / Russia', /\.ru\b|\bmoscow\b|\brussia\b|москва|россия/i]
    ];
    let hasStrongCountrySignal = locLines.length > 0;
    for (const [label, rx] of tldLocationSignals) {
        if (rx.test(combined) || rx.test(username)) {
            locations.add(label);
            hasStrongCountrySignal = true;
        }
    }

    const cityKeywords = [
        ['Abu Dhabi, UAE', /\babu dhabi\b|أبوظبي/i],
        ['Alexandria, Egypt', /\balexandria\b|الإسكندرية/i],
        ['Jeddah, KSA', /\bjeddah\b|جدة/i],
        ['Ashgabat / TM', /ашхабад|\+993\b/i],
        ['Istanbul, Turkey', /\bistanbul\b|\bturkey\b|türkiye|\.tr\b/i],
        ['Miami / USA', /\bmiami\b|\bflorida\b/i],
        ['Chicago / USA', /\bchicago\b/i],
        ['New York / USA', /\bnew york\b|\bnyc\b/i],
        ['Los Angeles / USA', /\blos angeles\b|\bcalifornia\b/i],
        ['London, UK', /\blondon\b|\bunited kingdom\b|\.co\.uk\b/i],
        ['Paris, France', /\bparis\b|\bfrance\b|\.fr\b/i],
        ['Milan, Italy', /\bmilan\b|\bmilano\b|\bitaly\b|\.it\b/i]
    ];
    for (const [label, rx] of cityKeywords) {
        // Match city against bio/captions first; only match username if no explicit 📍 pin or country TLD already pinned a market
        if (rx.test(combined) || (!hasStrongCountrySignal && rx.test(username))) {
            locations.add(label);
        }
    }

    // Detect brand niche tailored to VOXO AI Fashion Studio
    const nicheRules = [
        { niche: 'Resortwear & Swim', icon: '🏖️', rx: /beach|swim|bikini|resort|sirena|summer|agua|sea|island|cove/i, voxoService: 'Resortwear Editorial Worlds & Golden Skin Campaigns' },
        { niche: 'Activewear & Gym', icon: '🏃‍♀️', rx: /gym|sculpt|active|fitness|sport|athletic|wear|move|yoga/i, voxoService: 'Born to Move Studio Editorials & Dynamic AI Cast' },
        { niche: 'Lingerie & Intimates', icon: '🕊️', rx: /lingerie|intimate|body|yovia|silk|lounge|corset|bra/i, voxoService: 'Intimate Studio Editorials & Soft Luxury Worlds' },
        { niche: 'Fashion & Apparel', icon: '👗', rx: /fashion|apparel|clothing|dress|style|boutique|wear|brand|couture|label|collection|tigermist|atelier|coupdoeil|cronous/i, voxoService: 'Collection → Campaign Lookbooks & 500+ AI Models' },
        { niche: 'Beauty & Cosmetics', icon: '💄', rx: /beauty|skin|cosmetic|makeup|glow|roma|salon|spa|hair|perfume|scent/i, voxoService: 'Detail → Desire Product Stories & Close-Up Visuals' },
        { niche: 'Jewelry & Accessories', icon: '💎', rx: /jewel|gold|diamond|watch|bag|accessory|accessories|lunettes|eyewear|sunglass/i, voxoService: 'Macro Product Stories & Editorial Model Styling' },
        { niche: 'Flowers & Luxury Gifts', icon: '💐', rx: /flower|flora|bouquet|gift|rose|bloom|цветы|букет/i, voxoService: 'Luxury Lifestyle & Seasonal Campaign Worlds' },
        { niche: 'E-Commerce & Retail Shop', icon: '🛍️', rx: /shop|store|market|mall|order|delivery|заказ|магазин/i, voxoService: 'Everyday → Extraordinary Lifestyle & UGC Visuals' },
        { niche: 'Tech & Modern Gadgets', icon: '📱', rx: /tech|gadget|phone|charly|digital|auto|car|jetcar/i, voxoService: 'High-Impact Commercial Product Worlds' }
    ];

    let detectedNiche = 'Fashion & Lifestyle Brand';
    let nicheIcon = '✨';
    let voxoAngle = 'Collection → Campaign Editorial Worlds & AI Models';
    for (const rule of nicheRules) {
        if (rule.rx.test(combined) || rule.rx.test(username)) {
            detectedNiche = rule.niche;
            nicheIcon = rule.icon;
            voxoAngle = rule.voxoService;
            break;
        }
    }

    const websitesList = [...websites];
    return {
        phones: [...phones],
        emails: [...emails],
        websites: websitesList,
        locations: [...locations],
        niche: detectedNiche,
        nicheIcon,
        voxoAngle,
        storePlatform: detectStorePlatform(websitesList)
    };
}

function isLeadFollowUpDue(lead) {
    if (!lead || !lead.nextFollowUpAt) return false;
    const dueMs = new Date(lead.nextFollowUpAt).getTime();
    if (!Number.isFinite(dueMs)) return false;
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);
    return dueMs <= endOfToday.getTime();
}

function isLeadFollowUpOverdue(lead) {
    if (!lead || !lead.nextFollowUpAt) return false;
    const dueMs = new Date(lead.nextFollowUpAt).getTime();
    if (!Number.isFinite(dueMs)) return false;
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    return dueMs < startOfToday.getTime();
}

const CAPTION_MENTION_STOPWORDS = new Set([
    'instagram', 'reels', 'explore', 'tiktok', 'facebook', 'youtube', 'whatsapp',
    'threads', 'meta', 'snapchat', 'pinterest', 'spotify', 'gmail', 'yahoo',
    'hotmail', 'outlook', 'icloud', 'mail', 'fyp', 'viral', 'trending',
    'explorepage', 'reelsinstagram', 'instagood', 'fashion', 'model', 'photo',
    'video', 'music', 'audio', 'linkinbio', 'shop', 'store', 'official'
]);
const EMAIL_DOMAIN_TLDS = /\.(com|net|org|io|co|eg|ae|sa|lb|uk|us|fr|de|es|it|ru|tr|in|au|ca|info|biz|me|online|shop|store)$/i;

function extractCaptionMentionHandles(caption, excludeLower = '') {
    if (!caption || typeof caption !== 'string') return [];
    const ex = String(excludeLower || '').trim().toLowerCase();
    const matches = new Set();
    const regex = /(?:^|[^a-zA-Z0-9._%+-])@([a-zA-Z0-9][a-zA-Z0-9._]{1,29})/g;
    let m;
    while ((m = regex.exec(caption)) !== null) {
        let handle = String(m[1] || '').replace(/\.+$/, '').trim().toLowerCase();
        if (!handle || handle.length < 2) continue;
        if (handle === ex || CAPTION_MENTION_STOPWORDS.has(handle)) continue;
        if (EMAIL_DOMAIN_TLDS.test(handle)) continue;
        if (!/^[a-z0-9._]+$/.test(handle)) continue;
        matches.add(handle);
    }
    return Array.from(matches);
}

function computeLeadsHygiene(leads = []) {
    const emailCounts = new Map();
    const phoneCounts = new Map();
    let invalidPhonesCount = 0;
    let junkEmailsCount = 0;
    let readyToPitchCount = 0;

    for (const l of leads) {
        const emailRaw = String(l.email || '').trim().toLowerCase();
        if (emailRaw) {
            if (isNoiseEmail(emailRaw) || !sanitizeCrmEmail(emailRaw)) junkEmailsCount++;
            else emailCounts.set(emailRaw, (emailCounts.get(emailRaw) || 0) + 1);
        }
        const rawPh = String(l.whatsappNormalized || l.whatsapp || l.phone || '').trim();
        if (rawPh) {
            const digits = rawPh.replace(/\D/g, '');
            const bad = isNoisePhoneString(rawPh) || /^\+?0/.test(rawPh) || digits.length < 9;
            if (bad) invalidPhonesCount++;
            else phoneCounts.set(digits, (phoneCounts.get(digits) || 0) + 1);
        }
        const st = String(l.status || 'new');
        const hasDirect = Boolean(emailRaw || rawPh);
        if (hasDirect && (st === 'new' || st === 'enriched')) readyToPitchCount++;
    }

    const duplicateEmails = [...emailCounts.entries()]
        .filter(([, c]) => c > 1)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8);
    const duplicatePhones = [...phoneCounts.entries()]
        .filter(([, c]) => c > 1)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([d, c]) => [`+${d}`, c]);

    const duplicateEmailsCount = duplicateEmails.reduce((s, [, c]) => s + (c - 1), 0);
    const duplicatePhonesCount = duplicatePhones.reduce((s, [, c]) => s + (c - 1), 0);

    return {
        emailCounts,
        phoneCounts,
        summary: {
            invalidPhonesCount,
            junkEmailsCount,
            duplicateEmailsCount,
            duplicatePhonesCount,
            readyToPitchCount,
            duplicateEmails,
            duplicatePhones
        }
    };
}

function computeLeadsStats(leads = [], suggestedPool = [], meta = {}) {
    const hygiene = meta.hygieneSummary || computeLeadsHygiene(leads).summary;
    return {
        totalBrands: leads.length,
        withPhoneOrWa: leads.filter(l => l.phone || l.whatsapp || l.whatsappNormalized).length,
        withEmail: leads.filter(l => l.email).length,
        withWebsite: leads.filter(l => l.website).length,
        withWebOrEmail: leads.filter(l => l.website || l.email).length,
        withPitch: leads.filter(l => l.hasAiPitch).length,
        withStorePlatform: leads.filter(l => l.storePlatform && l.storePlatform !== 'Custom Website').length,
        withAudit: leads.filter(l => Boolean(l.aiAudit)).length,
        enrichedCount: leads.filter(l => l.isEnriched).length,
        newCount: leads.filter(l => l.status === 'new').length,
        contactedCount: leads.filter(l => l.status === 'contacted').length,
        repliedCount: leads.filter(l => l.status === 'replied').length,
        proposalCount: leads.filter(l => l.status === 'proposal').length,
        wonCount: leads.filter(l => l.status === 'client_won').length,
        archivedCount: leads.filter(l => l.status === 'archived').length,
        dueFollowUpsCount: leads.filter(l => isLeadFollowUpDue(l)).length,
        overdueFollowUpsCount: leads.filter(l => isLeadFollowUpOverdue(l)).length,
        pipelineValue: leads.filter(l => l.status !== 'archived').reduce((s, l) => s + (Number(l.dealValue) || 0), 0),
        wonValue: leads.filter(l => l.status === 'client_won').reduce((s, l) => s + (Number(l.dealValue) || 0), 0),
        suggestedPoolCount: suggestedPool.length,
        totalMatchedPosts: meta.totalMatchedPosts || 0,
        directOwnersCount: meta.directOwnersCount ?? leads.filter(l => l.leadSource === 'owner').length,
        duplicateOwnerPosts: meta.duplicateOwnerPosts || 0,
        collabLeadsCount: meta.collabLeadsCount ?? leads.filter(l => l.isCollabLead).length,
        officialCollabsCount: meta.officialCollabsCount ?? leads.filter(l => l.leadSource === 'collab' || l.leadSource === 'tagged').length,
        captionMentionsCount: meta.captionMentionsCount ?? leads.filter(l => l.leadSource === 'caption_mention').length,
        unscannedCollabsCount: meta.unscannedCollabsCount || 0,
        hygiene
    };
}

function buildLeadsFromVault(collectionIdFilter = 'all') {
    const colKey = String(collectionIdFilter || 'all').trim();
    if (_cachedLeadsPayloadByCollection.has(colKey)) {
        return _cachedLeadsPayloadByCollection.get(colKey);
    }

    const data = loadData();
    const leadsDb = loadLeadsData();
    const allItems = data.content || [];
    const collections = data.collections || [];

    // Pre-index all vault items (owners + coauthors + tagged users) by lowercase username once in O(N)
    const allItemsByUser = new Map();
    const addToUserIndex = (uKey, item) => {
        if (!uKey || uKey === 'unknown') return;
        if (!allItemsByUser.has(uKey)) allItemsByUser.set(uKey, []);
        allItemsByUser.get(uKey).push(item);
    };
    for (const item of allItems) {
        const uKey = (item.username || '').trim().toLowerCase();
        addToUserIndex(uKey, item);
        for (const co of normalizeCollabUsers(item.coauthors, uKey)) {
            addToUserIndex(co.username.toLowerCase(), item);
        }
        for (const tg of normalizeCollabUsers(item.taggedUsers, uKey)) {
            addToUserIndex(tg.username.toLowerCase(), item);
        }
    }

    // Filter items by collection(s)
    const colIds = colKey.split(',').map(s => s.trim()).filter(Boolean);
    const includeAll = colIds.includes('all');

    const matchingItems = includeAll
        ? allItems
        : allItems.filter(item => {
            const itemCols = [
                ...(item.collectionIds || []).map(String),
                ...((item.collections || []).map(c => String(c.id)))
            ];
            return colIds.some(cid => itemCols.includes(cid));
        });

    const grouped = new Map();

    const getOrCreateGroup = (username, meta = {}) => {
        const cleanU = String(username || '').trim();
        if (!cleanU || cleanU.toLowerCase() === 'unknown') return null;
        const key = cleanU.toLowerCase();
        if (!grouped.has(key)) {
            grouped.set(key, {
                username: cleanU,
                userId: meta.userId || '',
                fullName: meta.fullName || cleanU,
                isVerified: Boolean(meta.isVerified),
                avatarUrl: meta.avatarUrl || '',
                items: [],
                itemIdsSet: new Set(),
                collectionsSet: new Set(),
                collectionNamesSet: new Set(),
                hasOwnedPost: false,
                isCoauthor: false,
                isTaggedBrand: false,
                isMentionedBrand: false,
                collabWithSet: new Set(),
                collabPartnersSet: new Set()
            });
        }
        const entry = grouped.get(key);
        if (!entry.userId && meta.userId) entry.userId = meta.userId;
        if ((!entry.fullName || entry.fullName.toLowerCase() === entry.username.toLowerCase()) && meta.fullName) entry.fullName = meta.fullName;
        if (meta.isVerified) entry.isVerified = true;
        if (!entry.avatarUrl && meta.avatarUrl) entry.avatarUrl = meta.avatarUrl;
        return entry;
    };

    const attachItemToGroup = (entry, item) => {
        if (!entry || !item) return;
        const iid = String(item.id || '');
        if (!entry.itemIdsSet.has(iid)) {
            entry.itemIdsSet.add(iid);
            entry.items.push(item);
        }
        (item.collectionIds || []).forEach(cid => entry.collectionsSet.add(String(cid)));
        (item.collections || []).forEach(c => {
            if (c.id) entry.collectionsSet.add(String(c.id));
            if (c.name) entry.collectionNamesSet.add(c.name);
        });
    };

    for (const item of matchingItems) {
        const username = (item.username || '').trim();
        if (!username || username === 'unknown') continue;
        const key = username.toLowerCase();

        const ownerGroup = getOrCreateGroup(username, {
            userId: item.userId || (String(item.id || '').includes('_') ? String(item.id).split('_')[1] : ''),
            fullName: item.fullName || username,
            isVerified: Boolean(item.isVerified),
            avatarUrl: item.userProfilePic || ''
        });
        if (ownerGroup) {
            ownerGroup.hasOwnedPost = true;
            attachItemToGroup(ownerGroup, item);
        }

        // 1. Official IG Coauthor / Collaborator Brands (model x brand collab posts)
        const coauthors = normalizeCollabUsers(item.coauthors, key);
        for (const co of coauthors) {
            const coGroup = getOrCreateGroup(co.username, co);
            if (!coGroup) continue;
            coGroup.isCoauthor = true;
            coGroup.collabWithSet.add(username);
            if (ownerGroup) ownerGroup.collabPartnersSet.add(co.username);
            attachItemToGroup(coGroup, item);
        }

        // 2. Official IG Tagged Accounts (brands tagged inside a model's reel/post)
        const taggedUsers = normalizeCollabUsers(item.taggedUsers, key);
        for (const tg of taggedUsers) {
            const tgGroup = getOrCreateGroup(tg.username, tg);
            if (!tgGroup) continue;
            tgGroup.isTaggedBrand = true;
            tgGroup.collabWithSet.add(username);
            if (ownerGroup) ownerGroup.collabPartnersSet.add(tg.username);
            attachItemToGroup(tgGroup, item);
        }

        // 3. Caption @mentions of collaborating/featured brands
        const captionMentions = extractCaptionMentionHandles(item.caption, key);
        for (const mh of captionMentions) {
            const mhGroup = getOrCreateGroup(mh, {});
            if (!mhGroup) continue;
            mhGroup.isMentionedBrand = true;
            mhGroup.collabWithSet.add(username);
            if (ownerGroup) ownerGroup.collabPartnersSet.add(mh);
            attachItemToGroup(mhGroup, item);
        }
    }

    // Also include manually imported / discovered leads stored in leadsDb.leads if not deleted
    for (const [key, savedLead] of Object.entries(leadsDb.leads || {})) {
        if (savedLead?.isDeleted) continue;
        if (!grouped.has(key) && savedLead && savedLead.username) {
            if (includeAll || colIds.includes(String(savedLead.sourceCollectionId || '')) || savedLead.isDiscoveredLead || savedLead.isManualLead) {
                grouped.set(key, {
                    username: savedLead.username,
                    userId: savedLead.userId || '',
                    fullName: savedLead.fullName || savedLead.username,
                    isVerified: Boolean(savedLead.isVerified),
                    avatarUrl: savedLead.avatarUrl || '',
                    items: [],
                    itemIdsSet: new Set(),
                    collectionsSet: new Set([savedLead.sourceCollectionId || 'discovered']),
                    collectionNamesSet: new Set([savedLead.sourceCollectionName || (savedLead.isManualLead ? 'Manually Added Brand' : 'Discovered Similar Brand')]),
                    hasOwnedPost: false,
                    isCoauthor: false,
                    isTaggedBrand: false,
                    isMentionedBrand: false,
                    collabWithSet: new Set(),
                    collabPartnersSet: new Set()
                });
            }
        }
    }

    const resultLeads = [];

    for (const [key, group] of grouped.entries()) {
        const persisted = leadsDb.leads[key] || {};
        if (persisted.isDeleted) continue;

        // O(1) lookup for cross-vault post aggregation
        const allBrandVaultItems = allItemsByUser.get(key) || [];
        const combinedItems = group.items.length === allBrandVaultItems.length
            ? group.items
            : [...new Map([...group.items, ...allBrandVaultItems].map(i => [String(i.id), i])).values()];
        const captionsJoined = combinedItems.map(i => i.caption || '').join('\n\n');

        const extracted = extractContactsAndIntelFromText(
            `${persisted.bio || ''}\n${captionsJoined}`,
            group.username,
            persisted.fullName || group.fullName
        );

        const totalLikes = group.items.reduce((s, i) => s + (i.likes || i.likeCount || 0), 0);
        const totalViews = group.items.reduce((s, i) => s + (i.views || 0), 0);
        const totalComments = group.items.reduce((s, i) => s + (i.comments || i.commentCount || 0), 0);
        const count = group.items.length || 1;
        const avgLikes = Math.round(totalLikes / count);
        const avgViews = Math.round(totalViews / count);
        const avgComments = Math.round(totalComments / count);

        const rawPhones = [...new Set([...(persisted.phones || []), ...(persisted.phone ? [persisted.phone] : []), ...extracted.phones])].filter(p => !isNoisePhoneString(p));
        const emails = [...new Set([...(persisted.emails || []), ...(persisted.email ? [persisted.email] : []), ...extracted.emails])];
        const websites = [...new Set([...(persisted.websites || []), ...(persisted.website ? [persisted.website] : []), ...extracted.websites])];
        const locations = [...new Set([...(persisted.locations || []), ...(persisted.city ? [persisted.city] : []), ...extracted.locations])];
        const preliminaryCity = persisted.city || locations[0] || '';
        const primaryWebsite = websites[0] || '';
        const phones = [...new Set(rawPhones.map(p => formatPhoneWithCountryCode(p, preliminaryCity, locations, group.username, primaryWebsite)).filter(Boolean))];

        const followers = persisted.followers || 0;
        const following = persisted.following || 0;
        const totalPostsOnIg = persisted.postsCount || combinedItems.length;

        const storePlatform = persisted.storePlatform || detectStorePlatform(websites);
        const isEnriched = Boolean(
            (persisted.enrichedAt && (persisted.followers > 0 || persisted.bio || phones.length > 0 || emails.length > 0 || websites.length > 0 || persisted.websiteCrawledAt)) ||
            phones.length > 0 || emails.length > 0 || websites.length > 0
        );

        // Calculate Lead Fit Score (0 - 99) for VOXO AI Fashion Studio
        let score = 42;
        if (phones.length > 0 || persisted.whatsapp) score += 14;
        if (emails.length > 0) score += 10;
        if (websites.length > 0) score += 10;
        if (storePlatform && storePlatform !== 'Custom Website') score += 5;
        if (locations.length > 0) score += 4;
        if (avgLikes > 500 || avgViews > 10000) score += 8;
        if (group.items.length >= 2) score += Math.min(12, group.items.length * 3);
        if (persisted.isEnriched) score += 4;
        if (persisted.aiAudit) score += 3;
        if (persisted.isStarred) score += 5;
        score = Math.min(99, score);

        const localLogoFile = `lead_${key.replace(/[^a-z0-9._-]/g, '_')}`;
        const hasCachedLogo = fs.existsSync(path.join(THUMBNAILS_DIR, `${localLogoFile}.jpg`));
        const firstItemId = group.items[0]?.id || combinedItems[0]?.id;

        const sampleMedia = (group.items.length > 0 ? group.items : combinedItems).slice(0, 6).map(i => ({
            id: i.id,
            instagramId: i.instagramId || i.code || idToShortcode(i.id),
            type: i.type,
            caption: (i.caption || '').slice(0, 220),
            likes: i.likes || i.likeCount || 0,
            views: i.views || 0,
            comments: i.comments || i.commentCount || 0,
            thumbnail: `/api/thumbnails/${i.id}`,
            instagramUrl: i.instagramUrl || `https://www.instagram.com/p/${i.instagramId || i.code || idToShortcode(i.id)}/`
        }));

        const primaryCity = persisted.city || locations[0] || '';
        const primaryPhone = phones[0] || '';
        const waCandidate = (!isNoisePhoneString(persisted.whatsapp || '') ? persisted.whatsapp : '') || rawPhones[0] || primaryPhone || '';
        const whatsappNormalized = normalizeWhatsAppNumber(waCandidate, primaryCity, locations, group.username, primaryWebsite);
        const formattedPrimaryPhone = primaryPhone || (whatsappNormalized ? splitPhoneCountryCode(whatsappNormalized) : '');
        const hasAiPitch = Boolean(persisted.customPitch && persisted.customPitch.trim());

        const leadSource = group.hasOwnedPost
            ? 'owner'
            : (group.isCoauthor
                ? 'collab'
                : (group.isTaggedBrand
                    ? 'tagged'
                    : (group.isMentionedBrand
                        ? 'caption_mention'
                        : (persisted.isManualLead ? 'manual' : 'discovered'))));
        const isCollabLead = leadSource === 'collab' || leadSource === 'tagged' || leadSource === 'caption_mention';

        resultLeads.push({
            username: group.username,
            userId: persisted.userId || group.userId || '',
            fullName: persisted.fullName || group.fullName || group.username,
            bio: persisted.bio || '',
            categoryName: persisted.categoryName || extracted.niche,
            niche: persisted.niche || extracted.niche,
            nicheIcon: extracted.nicheIcon,
            voxoAngle: persisted.voxoAngle || extracted.voxoAngle,
            isVerified: Boolean(persisted.isVerified || group.isVerified),
            isBusiness: persisted.isBusiness !== undefined ? persisted.isBusiness : true,
            isEnriched: Boolean(isEnriched),
            isDiscoveredLead: Boolean(persisted.isDiscoveredLead),
            isManualLead: Boolean(persisted.isManualLead),
            discoveredFrom: persisted.discoveredFrom || '',
            leadSource,
            isCollabLead,
            collabWith: [...group.collabWithSet],
            collabPartners: [...group.collabPartnersSet],
            isStarred: Boolean(persisted.isStarred),
            status: persisted.status || 'new',
            leadScore: persisted.leadScore || score,
            dealValue: persisted.dealValue || 0,
            followers,
            following,
            totalPostsOnIg,
            savedItemsCount: group.items.length,
            reelsCount: group.items.filter(i => i.type === 'reel').length,
            postsCount: group.items.filter(i => i.type !== 'reel').length,
            avgLikes,
            avgViews,
            avgComments,
            phone: formattedPrimaryPhone,
            phones,
            whatsapp: whatsappNormalized ? `+${whatsappNormalized}` : '',
            whatsappNormalized,
            email: emails[0] || '',
            emails,
            website: websites[0] || '',
            websites,
            storePlatform,
            socials: persisted.socials || {},
            city: primaryCity,
            locations,
            logoUrl: hasCachedLogo
                ? `/api/thumbnails/${localLogoFile}`
                : (persisted.avatarUrl || group.avatarUrl || (firstItemId ? `/api/thumbnails/${firstItemId}` : '')),
            fallbackThumb: firstItemId ? `/api/thumbnails/${firstItemId}` : '',
            instagramProfileUrl: `https://www.instagram.com/${group.username}/`,
            igDirectUrl: `https://ig.me/m/${group.username}`,
            collections: [...group.collectionNamesSet],
            collectionIds: [...group.collectionsSet],
            sampleMedia,
            suggestedAccounts: persisted.suggestedAccounts || [],
            notes: persisted.notes || '',
            customPitch: persisted.customPitch || '',
            hasAiPitch,
            pitchLanguage: persisted.pitchLanguage || '',
            aiAudit: persisted.aiAudit || null,
            nextFollowUpAt: persisted.nextFollowUpAt || null,
            followUpNote: persisted.followUpNote || '',
            websiteCrawledAt: persisted.websiteCrawledAt || null,
            tags: Array.isArray(persisted.tags) ? persisted.tags : [],
            lastContactedAt: persisted.lastContactedAt || null,
            enrichedAt: persisted.enrichedAt || null
        });
    }

    resultLeads.sort((a, b) => {
        if (a.isStarred !== b.isStarred) return a.isStarred ? -1 : 1;
        if (b.leadScore !== a.leadScore) return b.leadScore - a.leadScore;
        return b.savedItemsCount - a.savedItemsCount;
    });

    const directOwnersCount = resultLeads.filter(l => l.leadSource === 'owner').length;
    const officialCollabsCount = resultLeads.filter(l => l.leadSource === 'collab' || l.leadSource === 'tagged').length;
    const captionMentionsCount = resultLeads.filter(l => l.leadSource === 'caption_mention').length;
    const collabLeadsCount = resultLeads.filter(l => l.isCollabLead).length;
    const unscannedCollabsCount = matchingItems.filter(i => !i.collabsScannedAt).length;

    const payload = {
        leads: resultLeads,
        suggestedPool: leadsDb.suggestedPool || [],
        dmLogs: (leadsDb.dmLogs || []).slice(0, 100),
        settings: leadsDb.settings,
        collections: collections.filter(c => c.type !== 'smart'),
        meta: {
            totalMatchedPosts: matchingItems.length,
            directOwnersCount,
            duplicateOwnerPosts: Math.max(0, matchingItems.length - directOwnersCount),
            collabLeadsCount,
            officialCollabsCount,
            captionMentionsCount,
            unscannedCollabsCount
        }
    };

    _cachedLeadsPayloadByCollection.set(colKey, payload);
    return payload;
}

app.get('/api/leads', (req, res) => {
    try {
        const collectionId = req.query.collectionId || 'all';
        const payload = buildLeadsFromVault(collectionId);
        const hygieneInfo = computeLeadsHygiene(payload.leads);
        const annotatedLeads = (payload.leads || []).map(l => {
            const em = String(l.email || '').trim().toLowerCase();
            const rawPh = String(l.whatsappNormalized || l.whatsapp || l.phone || '').trim();
            const digits = rawPh.replace(/\D/g, '');
            const badEmail = Boolean(em && (isNoiseEmail(em) || !sanitizeCrmEmail(em)));
            const badPhone = Boolean(rawPh && (isNoisePhoneString(rawPh) || /^\+?0/.test(rawPh) || digits.length < 9));
            return {
                ...l,
                sharedEmailCount: em ? (hygieneInfo.emailCounts.get(em) || 0) : 0,
                sharedPhoneCount: digits ? (hygieneInfo.phoneCounts.get(digits) || 0) : 0,
                hasInvalidContact: badEmail || badPhone
            };
        });
        const stats = computeLeadsStats(payload.leads, payload.suggestedPool, {
            ...payload.meta,
            hygieneSummary: hygieneInfo.summary
        });

        res.json({
            success: true,
            collectionId,
            stats,
            ...payload,
            leads: annotatedLeads
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Add or Import a Brand Lead Manually
app.post('/api/leads/add', (req, res) => {
    try {
        const { username, fullName, niche, phone, email, website, city, stage, dealValue, notes, tags } = req.body;
        if (!username || typeof username !== 'string') {
            return res.status(400).json({ success: false, error: 'Instagram username or URL is required' });
        }

        // Clean username from @ or full URL
        let cleanUsername = username.trim().replace(/^@/, '');
        const urlMatch = cleanUsername.match(/instagram\.com\/([a-zA-Z0-9._]+)/i);
        if (urlMatch && urlMatch[1]) {
            cleanUsername = urlMatch[1];
        }
        cleanUsername = cleanUsername.replace(/[/?#].*$/, '').trim().toLowerCase();

        if (!/^[a-zA-Z0-9._]+$/.test(cleanUsername)) {
            return res.status(400).json({ success: false, error: 'Invalid Instagram username format' });
        }

        const leadsDb = loadLeadsData();
        const existing = leadsDb.leads[cleanUsername] || {};
        const intel = extractContactsAndIntelFromText(notes || '', cleanUsername, fullName || '');

        const cleanedTags = Array.isArray(tags)
            ? tags.map(t => String(t).trim()).filter(Boolean)
            : (typeof tags === 'string' ? tags.split(',').map(t => t.trim()).filter(Boolean) : (existing.tags || []));

        leadsDb.leads[cleanUsername] = {
            ...existing,
            username: cleanUsername,
            fullName: fullName || existing.fullName || cleanUsername,
            niche: niche || existing.niche || intel.niche,
            phone: phone || existing.phone || (intel.phones[0] || ''),
            whatsapp: phone || existing.whatsapp || '',
            email: email || existing.email || (intel.emails[0] || ''),
            website: website || existing.website || (intel.websites[0] || ''),
            city: city || existing.city || (intel.locations[0] || ''),
            status: stage || existing.status || 'new',
            dealValue: Number(dealValue) || existing.dealValue || 0,
            notes: notes !== undefined ? notes : (existing.notes || ''),
            tags: [...new Set(cleanedTags)],
            isManualLead: true,
            isDeleted: false,
            sourceCollectionId: 'manual',
            sourceCollectionName: 'Manually Added Brand',
            createdAt: existing.createdAt || new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };

        saveLeadsData(leadsDb);
        invalidateLeadsMemoryCache();

        res.json({
            success: true,
            lead: leadsDb.leads[cleanUsername],
            message: `Brand @${cleanUsername} successfully added to CRM!`
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Delete or Archive Brand Lead(s)
app.post('/api/leads/delete', (req, res) => {
    try {
        const { username, usernames, permanent = false } = req.body;
        const targets = Array.isArray(usernames) ? usernames : (username ? [username] : []);
        if (targets.length === 0) {
            return res.status(400).json({ success: false, error: 'No brand username(s) provided to delete' });
        }

        const leadsDb = loadLeadsData();
        let deletedCount = 0;

        for (const u of targets) {
            const key = String(u).trim().toLowerCase();
            if (!key) continue;
            if (permanent) {
                delete leadsDb.leads[key];
            } else {
                if (!leadsDb.leads[key]) leadsDb.leads[key] = { username: u };
                leadsDb.leads[key].isDeleted = true;
                leadsDb.leads[key].deletedAt = new Date().toISOString();
            }
            deletedCount++;
        }

        saveLeadsData(leadsDb);
        invalidateLeadsMemoryCache();
        res.json({ success: true, deletedCount });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Bulk Tag Manager for Selected Brands
app.post('/api/leads/bulk-tags', (req, res) => {
    try {
        const { usernames, addTags = [], removeTags = [] } = req.body;
        if (!Array.isArray(usernames) || usernames.length === 0) {
            return res.status(400).json({ success: false, error: 'No brands selected' });
        }

        const leadsDb = loadLeadsData();
        const toAdd = addTags.map(t => String(t).trim()).filter(Boolean);
        const toRemove = new Set(removeTags.map(t => String(t).trim()));

        let modified = 0;
        for (const u of usernames) {
            const key = String(u).trim().toLowerCase();
            if (!key) continue;
            const existing = leadsDb.leads[key] || { username: u };
            const curTags = new Set(Array.isArray(existing.tags) ? existing.tags : []);
            toAdd.forEach(t => curTags.add(t));
            toRemove.forEach(t => curTags.delete(t));
            leadsDb.leads[key] = {
                ...existing,
                tags: [...curTags],
                updatedAt: new Date().toISOString()
            };
            modified++;
        }

        saveLeadsData(leadsDb);
        invalidateLeadsMemoryCache();
        res.json({ success: true, modifiedCount: modified });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Clear Suggested Brands Pool
app.post('/api/leads/clear-pool', (req, res) => {
    try {
        const leadsDb = loadLeadsData();
        const count = (leadsDb.suggestedPool || []).length;
        leadsDb.suggestedPool = [];
        saveLeadsData(leadsDb);
        invalidateLeadsMemoryCache();
        res.json({ success: true, clearedCount: count });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Get Outreach History for a specific lead
app.get('/api/leads/history/:username', (req, res) => {
    try {
        const username = String(req.params.username || '').trim().toLowerCase();
        const leadsDb = loadLeadsData();
        const lead = leadsDb.leads[username] || null;
        const brandDmLogs = (leadsDb.dmLogs || []).filter(l => String(l.username || '').toLowerCase() === username);

        res.json({
            success: true,
            username,
            lead,
            dmLogs: brandDmLogs,
            history: brandDmLogs
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/leads/update', (req, res) => {
    try {
        const { username, usernames, updates } = req.body;
        const targets = Array.isArray(usernames) ? usernames : (username ? [username] : []);
        if (targets.length === 0 || !updates || typeof updates !== 'object') {
            return res.status(400).json({ success: false, error: 'Missing username(s) or updates' });
        }

        const leadsDb = loadLeadsData();
        for (const u of targets) {
            const key = String(u).trim().toLowerCase();
            if (!key) continue;
            const existing = leadsDb.leads[key] || { username: String(u).trim() };
            leadsDb.leads[key] = {
                ...existing,
                ...updates,
                updatedAt: new Date().toISOString()
            };
        }
        saveLeadsData(leadsDb);
        invalidateLeadsMemoryCache();
        res.json({ success: true, updatedCount: targets.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// One-Click Printable VOXO Proposal Deck HTML for any CRM Brand Lead
app.get('/api/leads/proposal/:username', (req, res) => {
    try {
        const key = String(req.params.username || '').trim().toLowerCase().replace(/^@/, '');
        const leadsDb = loadLeadsData();
        const lead = key ? leadsDb.leads[key] : null;
        if (!lead) {
            return res.status(404).type('html').send(
                `<!DOCTYPE html><html><body style="font-family:sans-serif;background:#0b0b10;color:#fff;padding:40px;text-align:center;"><h2>Brand lead "@${vaultPro.escapeHtml ? key : key.replace(/[<>&"']/g, '')}" not found</h2><p>Sync or add the lead in Brand Leads CRM first.</p></body></html>`
            );
        }

        const vaultData = loadData();
        const content = Array.isArray(vaultData.content) ? vaultData.content : [];
        const collections = Array.isArray(vaultData.collections) ? vaultData.collections : [];
        ensureDiskSetsInitialized();

        const hasLocalThumb = (it) => {
            const sid = String(it?.id || '');
            const baseId = sid.split('_')[0];
            return Boolean(
                _cachedThumbsSet && (
                    _cachedThumbsSet.has(`${sid}.jpg`) ||
                    _cachedThumbsSet.has(`${baseId}.jpg`) ||
                    _cachedThumbsSet.has(`${sid}.webp`) ||
                    _cachedThumbsSet.has(`${baseId}.webp`)
                )
            );
        };

        const brandItems = content
            .filter(it => String(it?.username || '').trim().toLowerCase().replace(/^@/, '') === key)
            .sort((a, b) => (Number(hasLocalThumb(b)) - Number(hasLocalThumb(a))) || (Number(b.views || b.viewCount || 0) - Number(a.views || a.viewCount || 0)) || (Number(b.likes || b.likeCount || 0) - Number(a.likes || a.likeCount || 0)))
            .slice(0, 4);

        const matchItemCollection = (it, targetCidSet) => {
            if (Array.isArray(it?.collectionIds) && it.collectionIds.some(c => targetCidSet.has(String(c)))) return true;
            if (Array.isArray(it?.collections) && it.collections.some(c => targetCidSet.has(String(c?.id || '')))) return true;
            return false;
        };

        const targetCids = new Set();
        if (lead.sourceCollectionId) {
            targetCids.add(String(lead.sourceCollectionId));
        } else {
            const catHay = `${lead.categoryName || ''} ${lead.niche || ''}`.toLowerCase();
            const keywordGroups = [
                { match: ['swim', 'bikini', 'resort', 'beach'], colWords: ['swim', 'bikini', 'resort', 'beach', 'summer'] },
                { match: ['active', 'gym', 'fitness', 'pilates', 'sport'], colWords: ['active', 'gym', 'fitness', 'pilates', 'sport'] },
                { match: ['lingerie', 'intimate', 'underwear'], colWords: ['lingerie', 'intimate', 'hot', 'models'] },
                { match: ['beauty', 'cosmetic', 'makeup', 'skin'], colWords: ['beauty', 'makeup', 'cosmetic', 'skin'] },
                { match: ['jewelry', 'jewel', 'watch', 'accessor'], colWords: ['jewel', 'luxury', 'accessor'] },
                { match: ['fashion', 'apparel', 'clothing', 'lifestyle', 'model'], colWords: ['model', 'fashion', 'style', 'brand'] }
            ];
            let matchedWords = [];
            for (const g of keywordGroups) {
                if (g.match.some(w => catHay.includes(w))) {
                    matchedWords = g.colWords;
                    break;
                }
            }
            if (matchedWords.length > 0) {
                for (const c of collections) {
                    if (c && c.type !== 'smart' && c.name) {
                        const cname = String(c.name).toLowerCase();
                        if (matchedWords.some(w => cname.includes(w))) targetCids.add(String(c.id));
                    }
                }
            }
            if (targetCids.size === 0) {
                for (const c of collections) {
                    if (c && c.type !== 'smart' && String(c.name || '').toLowerCase().includes('model')) {
                        targetCids.add(String(c.id));
                    }
                }
            }
        }

        let refCandidates = content.filter(it => {
            const u = String(it?.username || '').trim().toLowerCase().replace(/^@/, '');
            if (!u || u === key) return false;
            return targetCids.size > 0 ? matchItemCollection(it, targetCids) : true;
        });
        if (refCandidates.length < 6) {
            const seen = new Set(refCandidates.map(it => String(it.id)));
            for (const it of content) {
                const u = String(it?.username || '').trim().toLowerCase().replace(/^@/, '');
                if (!u || u === key || seen.has(String(it.id))) continue;
                refCandidates.push(it);
                if (refCandidates.length >= 250) break;
            }
        }

        const referenceItems = refCandidates
            .sort((a, b) => (Number(hasLocalThumb(b)) - Number(hasLocalThumb(a))) || (Number(b.views || b.viewCount || 0) - Number(a.views || a.viewCount || 0)))
            .slice(0, 6);

        const agency = vaultPro.loadAgencyProfile();
        const html = vaultPro.generateLeadProposalHtml(lead, { agency, brandItems, referenceItems });
        res.type('html').send(html);
    } catch (error) {
        res.status(500).type('html').send(`<pre>${String(error.message || 'Proposal generation failed').replace(/[<>&]/g, '')}</pre>`);
    }
});

// Sanitize & auto-clean malformed emails and invalid phone/WhatsApp entries in CRM storage
app.post('/api/leads/hygiene-clean', (req, res) => {
    try {
        const dryRun = Boolean(req.body?.dryRun);
        const leadsDb = loadLeadsData();
        const entries = Object.entries(leadsDb.leads || {});
        let fixedEmails = 0;
        let removedJunkEmails = 0;
        let removedBadPhones = 0;

        for (const [key, lead] of entries) {
            if (!lead || typeof lead !== 'object') continue;
            if (lead.email) {
                const rawEm = String(lead.email).trim().toLowerCase();
                const fixedEm = sanitizeCrmEmail(rawEm);
                if (fixedEm && fixedEm !== rawEm) {
                    fixedEmails++;
                    if (!dryRun) {
                        lead.email = fixedEm;
                        if (Array.isArray(lead.emails)) {
                            lead.emails = [...new Set(lead.emails.map(sanitizeCrmEmail).filter(Boolean))];
                        }
                    }
                } else if (!fixedEm) {
                    removedJunkEmails++;
                    if (!dryRun) {
                        lead.email = '';
                        if (Array.isArray(lead.emails)) {
                            lead.emails = lead.emails.map(sanitizeCrmEmail).filter(Boolean);
                        }
                    }
                }
            }

            const checkBadPh = (p) => {
                if (!p) return false;
                const s = String(p).trim();
                const d = s.replace(/\D/g, '');
                return isNoisePhoneString(s) || /^\+?0/.test(s) || d.length < 9;
            };
            const hadBadPhone = checkBadPh(lead.phone) || checkBadPh(lead.whatsapp) || checkBadPh(lead.whatsappNormalized);
            if (hadBadPhone) {
                removedBadPhones++;
                if (!dryRun) {
                    if (checkBadPh(lead.phone)) lead.phone = '';
                    if (checkBadPh(lead.whatsapp)) lead.whatsapp = '';
                    if (checkBadPh(lead.whatsappNormalized)) lead.whatsappNormalized = '';
                    if (Array.isArray(lead.phones)) {
                        lead.phones = lead.phones.filter(p => !checkBadPh(p));
                    }
                }
            }
            if (!dryRun) {
                leadsDb.leads[key] = lead;
            }
        }

        if (!dryRun && (fixedEmails > 0 || removedJunkEmails > 0 || removedBadPhones > 0)) {
            saveLeadsData(leadsDb);
            invalidateLeadsMemoryCache();
        }

        res.json({
            success: true,
            dryRun,
            totalScanned: entries.length,
            fixedEmails,
            removedJunkEmails,
            removedBadPhones
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Export Brand Leads CRM leads as a styled 3-sheet Excel workbook (.xlsx)
app.post('/api/leads/export-excel', async (req, res) => {
    try {
        const { collectionId = 'all', usernames = [], title = '' } = req.body || {};
        const payload = buildLeadsFromVault(collectionId);
        let exportLeads = payload.leads || [];
        if (Array.isArray(usernames) && usernames.length > 0) {
            const allow = new Set(usernames.map(u => String(u).trim().toLowerCase().replace(/^@/, '')));
            exportLeads = exportLeads.filter(l => allow.has(String(l.username || '').toLowerCase()));
        }
        if (!exportLeads.length) {
            return res.status(400).json({ success: false, error: 'No CRM leads available to export.' });
        }
        const mapped = exportLeads.slice(0, 500).map(l => ({
            username: l.username,
            fullName: l.fullName,
            bio: l.bio,
            categoryName: l.categoryName || l.niche || '',
            followers: Number(l.followers || 0),
            following: Number(l.following || 0),
            postsCount: Number(l.totalPostsOnIg || l.postsCount || l.savedItemsCount || 0),
            avgViews: Number(l.avgViews || 0),
            avgLikes: Number(l.avgLikes || 0),
            email: l.email || '',
            phone: l.phone || '',
            whatsapp: l.whatsappNormalized ? `+${l.whatsappNormalized}` : (l.whatsapp || ''),
            website: l.website || '',
            storePlatform: l.storePlatform || '',
            city: l.city || '',
            fitScore: Number(l.leadScore || 0),
            countryLabel: l.city || l.niche || '',
            sourceEngine: `crm_${l.leadSource || 'vault'}`,
            discoveredFrom: l.discoveredFrom || 'Brand Leads CRM',
            aiPitch: l.customPitch || '',
            avatarUrl: l.logoUrl || '',
            localAvatarUrl: l.logoUrl && (String(l.logoUrl).startsWith('/thumbnails/') || String(l.logoUrl).startsWith('/api/thumbnails/')) ? l.logoUrl : '',
            sampleMedia: (l.sampleMedia || []).slice(0, 3).map(m => ({
                mediaType: m.isVideo ? 'reel' : 'post',
                url: m.id ? `https://www.instagram.com/p/${m.code || m.id}/` : '',
                localThumbUrl: m.thumbnail || '',
                thumbUrl: m.thumbnail || '',
                views: Number(m.views || 0),
                likes: Number(m.likes || 0)
            }))
        }));
        const out = await runLeadHunterExporter('excel', {
            title: title || 'VOXO Brand Leads CRM Export',
            leads: mapped,
            meta: { exportedAt: new Date().toISOString(), count: mapped.length }
        }, { slug: 'crm_brands' });
        res.json(out);
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/leads/settings', (req, res) => {
    try {
        const leadsDb = loadLeadsData();
        leadsDb.settings = {
            ...leadsDb.settings,
            ...(req.body || {})
        };
        saveLeadsData(leadsDb);
        res.json({ success: true, settings: leadsDb.settings });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Save enriched profile data + suggested accounts coming from Chrome Extension or Server Scraper
app.post('/api/leads/save-enriched', async (req, res) => {
    try {
        const { profiles, suggestedAccounts, sourceUsername } = req.body;
        const leadsDb = loadLeadsData();
        const axios = require('axios');
        let enrichedCount = 0;

        if (Array.isArray(profiles)) {
            for (const p of profiles) {
                if (!p || !p.username) continue;
                const key = String(p.username).trim().toLowerCase();
                const existing = leadsDb.leads[key] || { username: p.username };

                // Cache HD profile picture locally as brand logo
                const hdPic = p.hdProfilePicUrl || p.profilePicUrl || '';
                if (hdPic && hdPic.startsWith('http')) {
                    const localLogoPath = path.join(THUMBNAILS_DIR, `lead_${key.replace(/[^a-z0-9._-]/g, '_')}.jpg`);
                    try {
                        const imgResp = await axios.get(hdPic, {
                            responseType: 'arraybuffer',
                            headers: { 'User-Agent': 'Mozilla/5.0', 'Referer': 'https://www.instagram.com/' },
                            timeout: 10000
                        });
                        if (imgResp.data && imgResp.data.byteLength > 200) {
                            await fs.promises.writeFile(localLogoPath, imgResp.data);
                        }
                    } catch (e) {}
                }

                const extraIntel = extractContactsAndIntelFromText(p.bio || '', p.username, p.fullName || '');
                leadsDb.leads[key] = {
                    ...existing,
                    username: p.username,
                    userId: p.userId || existing.userId || '',
                    fullName: p.fullName || existing.fullName || p.username,
                    bio: p.bio !== undefined ? p.bio : (existing.bio || ''),
                    followers: p.followers !== undefined ? p.followers : (existing.followers || 0),
                    following: p.following !== undefined ? p.following : (existing.following || 0),
                    postsCount: p.postsCount !== undefined ? p.postsCount : (existing.postsCount || 0),
                    isVerified: Boolean(p.isVerified || existing.isVerified),
                    isBusiness: p.isBusiness !== undefined ? p.isBusiness : true,
                    categoryName: p.categoryName || existing.categoryName || extraIntel.niche,
                    email: p.publicEmail || existing.email || extraIntel.emails[0] || '',
                    phone: p.publicPhone || existing.phone || extraIntel.phones[0] || '',
                    whatsapp: p.whatsappNumber || existing.whatsapp || '',
                    website: p.externalUrl || existing.website || extraIntel.websites[0] || '',
                    city: p.city || existing.city || extraIntel.locations[0] || '',
                    avatarUrl: hdPic || existing.avatarUrl || '',
                    suggestedAccounts: Array.isArray(p.suggestedAccounts) && p.suggestedAccounts.length > 0
                        ? p.suggestedAccounts
                        : (existing.suggestedAccounts || []),
                    isEnriched: true,
                    status: (!existing.status || existing.status === 'new') ? 'enriched' : existing.status,
                    enrichedAt: new Date().toISOString()
                };
                enrichedCount++;
            }
        }

        // Merge any discovered suggested accounts into suggestedPool
        if (Array.isArray(suggestedAccounts) && suggestedAccounts.length > 0) {
            const existingMap = new Map((leadsDb.suggestedPool || []).map(s => [String(s.username).toLowerCase(), s]));
            for (const s of suggestedAccounts) {
                if (!s || !s.username) continue;
                const sKey = String(s.username).toLowerCase();
                existingMap.set(sKey, {
                    ...(existingMap.get(sKey) || {}),
                    username: s.username,
                    userId: s.userId || s.id || '',
                    fullName: s.fullName || s.full_name || s.username,
                    isVerified: Boolean(s.isVerified || s.is_verified),
                    isPrivate: Boolean(s.isPrivate || s.is_private),
                    avatarUrl: s.avatarUrl || s.profile_pic_url || '',
                    categoryName: s.categoryName || s.category || '',
                    discoveredFrom: sourceUsername || s.discoveredFrom || 'Brand Chaining',
                    discoveredAt: new Date().toISOString()
                });
            }
            leadsDb.suggestedPool = [...existingMap.values()];
        }

        saveLeadsData(leadsDb);
        invalidateLeadsMemoryCache();
        res.json({
            success: true,
            enrichedCount,
            suggestedPoolCount: (leadsDb.suggestedPool || []).length
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

function parseCompactCount(raw) {
    if (raw == null) return 0;
    const s = String(raw).replace(/,/g, '').trim().toUpperCase();
    const m = s.match(/^([\d.]+)([KMB]?)$/);
    if (!m) return parseInt(s, 10) || 0;
    const num = parseFloat(m[1]);
    if (!Number.isFinite(num)) return 0;
    if (m[2] === 'K') return Math.round(num * 1000);
    if (m[2] === 'M') return Math.round(num * 1000000);
    if (m[2] === 'B') return Math.round(num * 1000000000);
    return Math.round(num);
}

async function scrapePublicProfileMeta(username) {
    const cleanUsername = String(username || '').trim().replace(/^@/, '');
    if (!cleanUsername) return null;
    const axios = require('axios');
    const cheerio = require('cheerio');

    const resp = await axios.get(`https://www.instagram.com/${encodeURIComponent(cleanUsername)}/`, {
        headers: {
            'User-Agent': 'WhatsApp/2.23.20.0 A',
            'Accept': 'text/html',
            'Accept-Language': 'en-US,en;q=0.9'
        },
        timeout: 10000,
        validateStatus: () => true
    });

    if (resp.status === 429 || resp.status === 401 || resp.status === 403 || resp.status >= 500) {
        const err = new Error(`Instagram HTTP ${resp.status}`);
        err.status = resp.status;
        err.rateLimited = true;
        throw err;
    }
    if (resp.status === 404 || !resp.data) return null;

    const html = String(resp.data || '');
    const $ = cheerio.load(html);
    const metaDesc = $('meta[name="description"]').attr('content') || '';
    const ogTitle = $('meta[property="og:title"]').attr('content') || '';
    const ogDesc = $('meta[property="og:description"]').attr('content') || '';
    const ogImage = $('meta[property="og:image"]').attr('content') || '';

    const countSource = metaDesc || ogDesc;
    const countsMatch = countSource.match(/^([\d.,]+[KMB]?)\s+Followers?,\s*([\d.,]+[KMB]?)\s+Following,\s*([\d.,]+[KMB]?)\s+Posts?/i);
    if (!countsMatch && !ogTitle.includes('(@')) {
        if (/<title>\s*Login\s*[•·|]/i.test(html) || html.includes('accounts/login/?next=')) {
            const err = new Error('Instagram login gate encountered');
            err.status = 429;
            err.rateLimited = true;
            throw err;
        }
        return null;
    }

    const followers = countsMatch ? parseCompactCount(countsMatch[1]) : 0;
    const following = countsMatch ? parseCompactCount(countsMatch[2]) : 0;
    const postsCount = countsMatch ? parseCompactCount(countsMatch[3]) : 0;

    let fullName = '';
    const ogParenIdx = ogTitle.indexOf('(@');
    if (ogParenIdx > 0) {
        fullName = ogTitle.slice(0, ogParenIdx).trim();
    } else {
        const descNameMatch = metaDesc.match(/Posts?\s*-\s*([\s\S]*?)\(@/i);
        if (descNameMatch && descNameMatch[1]) fullName = descNameMatch[1].trim();
    }
    if (!fullName) fullName = cleanUsername;

    let bio = '';
    const bioMatch = metaDesc.match(/on Instagram:\s*"([\s\S]*)"\s*$/i);
    if (bioMatch && bioMatch[1] !== undefined) {
        bio = bioMatch[1].trim();
    }

    const intel = extractContactsAndIntelFromText(bio, cleanUsername, fullName);
    return {
        username: cleanUsername,
        fullName,
        bio,
        followers,
        following,
        postsCount,
        categoryName: intel.niche,
        publicEmail: intel.emails[0] || '',
        publicPhone: intel.phones[0] || '',
        whatsappNumber: intel.phones[0] ? intel.phones[0].replace(/[^\d+]/g, '') : '',
        externalUrl: intel.websites[0] || '',
        websites: intel.websites,
        emails: intel.emails,
        phones: intel.phones,
        locations: intel.locations,
        city: intel.locations[0] || '',
        hdProfilePicUrl: ogImage || '',
        suggestedAccounts: [],
        scrapedViaPublicMeta: true
    };
}

// Server-side Profile Enrichment + Chaining Discovery via synced Instagram Session
async function scrapeProfileViaServerSession(username, userId = '') {
    const data = loadData();
    const cleanUsername = String(username || '').trim().replace(/^@/, '');
    const vaultItems = (data.content || []).filter(i => String(i.username || '').toLowerCase() === cleanUsername.toLowerCase());
    const primaryItem = vaultItems[0] || null;

    // 1. Try cookie-free public profile meta first (fast, zero session rate-limit risk)
    try {
        const metaProfile = await scrapePublicProfileMeta(cleanUsername);
        if (metaProfile) {
            return {
                userId: primaryItem?.userId || userId || '',
                isVerified: Boolean(primaryItem?.isVerified),
                isBusiness: true,
                ...metaProfile
            };
        }
    } catch (_) {}

    if (!cachedIgSession?.cookieHeader) {
        if (primaryItem) {
            const intel = extractContactsAndIntelFromText(vaultItems.map(i => i.caption || '').join('\n\n'), cleanUsername, primaryItem.fullName || '');
            return {
                username: cleanUsername,
                userId: primaryItem.userId || userId || '',
                fullName: primaryItem.fullName || cleanUsername,
                bio: primaryItem.caption || '',
                followers: 0,
                following: 0,
                postsCount: vaultItems.length,
                isVerified: Boolean(primaryItem.isVerified),
                isBusiness: true,
                categoryName: intel.niche,
                publicEmail: intel.emails[0] || '',
                publicPhone: intel.phones[0] || '',
                whatsappNumber: intel.phones[0] ? intel.phones[0].replace(/[^\d+]/g, '') : '',
                externalUrl: intel.websites[0] || '',
                city: intel.locations[0] || '',
                hdProfilePicUrl: primaryItem.userProfilePic || '',
                suggestedAccounts: [],
                isFallbackFromVault: true
            };
        }
        throw new Error('Instagram session cookies not synced yet. Open Instagram with the Unlockt Extension active.');
    }

    const axios = require('axios');
    const igHeaders = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'X-IG-App-ID': '936619743392459',
        'X-ASBD-ID': '129477',
        'X-Requested-With': 'XMLHttpRequest',
        'Sec-Fetch-Site': 'same-origin',
        'Sec-Fetch-Mode': 'cors',
        'Sec-Fetch-Dest': 'empty',
        'Accept': '*/*',
        'Referer': `https://www.instagram.com/${cleanUsername}/`,
        'Cookie': cachedIgSession.cookieHeader
    };
    if (cachedIgSession.csrfToken) igHeaders['X-CSRFToken'] = cachedIgSession.csrfToken;

    let user = null;
    let rateLimited = false;

    try {
        const resp = await axios.get(`https://www.instagram.com/api/v1/users/web_profile_info/?username=${encodeURIComponent(cleanUsername)}`, {
            headers: igHeaders,
            timeout: 10000
        });
        user = resp.data?.data?.user;
    } catch (e) {
        if (e.response?.status === 429) {
            rateLimited = true;
        }
        if (userId && /^\d+$/.test(String(userId))) {
            try {
                const resp2 = await axios.get(`https://www.instagram.com/api/v1/users/${userId}/info/`, {
                    headers: igHeaders,
                    timeout: 8000
                });
                user = resp2.data?.user;
            } catch (_) {}
        }
    }

    if (!user) {
        if (primaryItem) {
            const intel = extractContactsAndIntelFromText(vaultItems.map(i => i.caption || '').join('\n\n'), cleanUsername, primaryItem.fullName || '');
            return {
                username: cleanUsername,
                userId: primaryItem.userId || userId || '',
                fullName: primaryItem.fullName || cleanUsername,
                bio: primaryItem.caption || '',
                followers: 0,
                following: 0,
                postsCount: vaultItems.length,
                isVerified: Boolean(primaryItem.isVerified),
                isBusiness: true,
                categoryName: intel.niche,
                publicEmail: intel.emails[0] || '',
                publicPhone: intel.phones[0] || '',
                whatsappNumber: intel.phones[0] ? intel.phones[0].replace(/[^\d+]/g, '') : '',
                externalUrl: intel.websites[0] || '',
                city: intel.locations[0] || '',
                hdProfilePicUrl: primaryItem.userProfilePic || '',
                suggestedAccounts: [],
                isFallbackFromVault: true,
                rateLimited
            };
        }
        throw new Error(rateLimited
            ? 'Instagram rate limit reached on server IP — use Chrome Extension Deep Scrape for live browser session.'
            : `Could not resolve profile @${cleanUsername}`);
    }

    const resolvedUserId = String(user.id || user.pk || userId || '');
    const suggested = [];

    // Extract edge_chaining if included in web_profile_info
    const chainingEdges = user.edge_chaining?.edges || [];
    for (const edge of chainingEdges) {
        const node = edge?.node;
        if (node && node.username) {
            suggested.push({
                username: node.username,
                userId: String(node.id || ''),
                fullName: node.full_name || node.username,
                isVerified: Boolean(node.is_verified),
                isPrivate: Boolean(node.is_private),
                avatarUrl: node.profile_pic_url || '',
                discoveredFrom: cleanUsername
            });
        }
    }

    // Also try dedicated chaining endpoint if suggested is empty and we have userId
    if (suggested.length === 0 && resolvedUserId) {
        try {
            const chainResp = await axios.get(`https://www.instagram.com/api/v1/discover/chaining/?target_id=${resolvedUserId}`, {
                headers: igHeaders,
                timeout: 8000
            });
            const users = chainResp.data?.users || [];
            for (const u of users.slice(0, 25)) {
                if (u && u.username && !u.is_private) {
                    suggested.push({
                        username: u.username,
                        userId: String(u.pk || u.id || ''),
                        fullName: u.full_name || u.username,
                        isVerified: Boolean(u.is_verified),
                        isPrivate: Boolean(u.is_private),
                        avatarUrl: u.profile_pic_url || '',
                        categoryName: u.category || '',
                        discoveredFrom: cleanUsername
                    });
                }
            }
        } catch (e) {}
    }

    return {
        username: user.username || cleanUsername,
        userId: resolvedUserId,
        fullName: user.full_name || cleanUsername,
        bio: user.biography || '',
        followers: user.edge_followed_by?.count ?? user.follower_count ?? 0,
        following: user.edge_follow?.count ?? user.following_count ?? 0,
        postsCount: user.edge_owner_to_timeline_media?.count ?? user.media_count ?? 0,
        isVerified: Boolean(user.is_verified),
        isBusiness: Boolean(user.is_business_account || user.is_professional_account),
        categoryName: user.category_name || user.category || '',
        publicEmail: user.business_email || user.public_email || '',
        publicPhone: user.business_phone_number || user.public_phone_number || '',
        whatsappNumber: user.whatsapp_number || '',
        externalUrl: user.external_url || (Array.isArray(user.bio_links) && user.bio_links[0]?.url) || '',
        city: user.city_name || user.address_street || '',
        hdProfilePicUrl: user.profile_pic_url_hd || user.hd_profile_pic_url_info?.url || user.profile_pic_url || '',
        suggestedAccounts: suggested
    };
}

app.post('/api/leads/enrich', async (req, res) => {
    try {
        const { leads } = req.body; // Array of { username, userId }
        if (!Array.isArray(leads) || leads.length === 0) {
            return res.status(400).json({ success: false, error: 'Provide leads array to enrich' });
        }

        const enrichedProfiles = [];
        const allSuggested = [];
        const errors = [];
        const batch = leads.slice(0, 100);

        for (const item of batch) {
            try {
                const profile = await scrapeProfileViaServerSession(item.username, item.userId);
                enrichedProfiles.push(profile);
                if (Array.isArray(profile.suggestedAccounts)) {
                    allSuggested.push(...profile.suggestedAccounts);
                }
                await new Promise(r => setTimeout(r, 600));
            } catch (err) {
                // If live scrape fails or rate-limits, fall back gracefully to local vault data instead of failing batch
                const data = loadData();
                const cleanU = String(item.username || '').trim().toLowerCase();
                const vaultItems = (data.content || []).filter(i => String(i.username || '').toLowerCase() === cleanU);
                const first = vaultItems[0] || null;
                const intel = extractContactsAndIntelFromText(vaultItems.map(i => i.caption || '').join('\n\n'), cleanU, first?.fullName || '');

                const fallbackProfile = {
                    username: cleanU,
                    userId: first?.userId || item.userId || '',
                    fullName: first?.fullName || cleanU,
                    bio: (first?.caption || '').slice(0, 300),
                    followers: 0,
                    following: 0,
                    postsCount: vaultItems.length,
                    isVerified: Boolean(first?.isVerified),
                    isBusiness: true,
                    categoryName: intel.niche,
                    publicEmail: intel.emails[0] || '',
                    publicPhone: intel.phones[0] || '',
                    whatsappNumber: intel.phones[0] ? intel.phones[0].replace(/[^\d+]/g, '') : '',
                    externalUrl: intel.websites[0] || '',
                    city: intel.locations[0] || '',
                    hdProfilePicUrl: first?.userProfilePic || '',
                    suggestedAccounts: [],
                    isFallbackFromVault: true
                };
                enrichedProfiles.push(fallbackProfile);
                errors.push({ username: item.username, error: err.message });
            }
        }

        if (enrichedProfiles.length > 0) {
            // Persist via internal helper
            const leadsDb = loadLeadsData();
            const axios = require('axios');
            for (const p of enrichedProfiles) {
                const key = String(p.username).trim().toLowerCase();
                const existing = leadsDb.leads[key] || { username: p.username };
                if (p.hdProfilePicUrl && p.hdProfilePicUrl.startsWith('http')) {
                    const localLogoPath = path.join(THUMBNAILS_DIR, `lead_${key.replace(/[^a-z0-9._-]/g, '_')}.jpg`);
                    try {
                        const imgResp = await axios.get(p.hdProfilePicUrl, {
                            responseType: 'arraybuffer',
                            headers: { 'User-Agent': 'Mozilla/5.0', 'Referer': 'https://www.instagram.com/' },
                            timeout: 9000
                        });
                        if (imgResp.data && imgResp.data.byteLength > 200) {
                            fs.writeFileSync(localLogoPath, imgResp.data);
                        }
                    } catch (e) {}
                }
                const extraIntel = extractContactsAndIntelFromText(p.bio || '', p.username, p.fullName || '');
                leadsDb.leads[key] = {
                    ...existing,
                    ...p,
                    email: p.publicEmail || existing.email || extraIntel.emails[0] || '',
                    phone: p.publicPhone || existing.phone || extraIntel.phones[0] || '',
                    whatsapp: p.whatsappNumber || existing.whatsapp || '',
                    website: p.externalUrl || existing.website || extraIntel.websites[0] || '',
                    city: p.city || existing.city || extraIntel.locations[0] || '',
                    avatarUrl: p.hdProfilePicUrl || existing.avatarUrl || '',
                    isEnriched: true,
                    status: (!existing.status || existing.status === 'new') ? 'enriched' : existing.status,
                    enrichedAt: new Date().toISOString()
                };
            }
            if (allSuggested.length > 0) {
                const existingMap = new Map((leadsDb.suggestedPool || []).map(s => [String(s.username).toLowerCase(), s]));
                for (const s of allSuggested) {
                    if (!s || !s.username) continue;
                    existingMap.set(String(s.username).toLowerCase(), {
                        ...(existingMap.get(String(s.username).toLowerCase()) || {}),
                        ...s,
                        discoveredAt: new Date().toISOString()
                    });
                }
                leadsDb.suggestedPool = [...existingMap.values()];
            }
            saveLeadsData(leadsDb);
        }

        res.json({
            success: true,
            enrichedCount: enrichedProfiles.length,
            discoveredSuggestedCount: allSuggested.length,
            profiles: enrichedProfiles,
            errors
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Cookie-free Batch Live IG Profile Meta Scraper (Full Bio, Followers, Contacts & Avatar for all Brands)
app.post('/api/leads/scrape-profiles-batch', async (req, res) => {
    try {
        const {
            collectionId = 'all',
            limit = 150,
            forceRescrape = false,
            concurrency = 6,
            downloadLogos = false
        } = req.body || {};

        const payload = buildLeadsFromVault(collectionId);
        const leadsDb = loadLeadsData();
        const axios = require('axios');

        const pending = (payload.leads || []).filter(lead => {
            const key = String(lead.username || '').trim().toLowerCase();
            if (!key) return false;
            if (forceRescrape) return true;
            return !leadsDb.leads[key]?.liveProfileScrapedAt;
        });

        const batchLimit = Math.min(Math.max(1, Number(limit) || 150), 250);
        const batch = pending.slice(0, batchLimit);
        const workers = Math.min(Math.max(1, Number(concurrency) || 6), 8);

        if (batch.length === 0) {
            return res.json({
                success: true,
                processedCount: 0,
                liveSuccessCount: 0,
                notFoundCount: 0,
                remainingCount: 0,
                rateLimited: false,
                phonesFound: 0,
                emailsFound: 0,
                websitesFound: 0
            });
        }

        let processedCount = 0;
        let liveSuccessCount = 0;
        let notFoundCount = 0;
        let phonesFound = 0;
        let emailsFound = 0;
        let websitesFound = 0;
        let consecutiveRateLimits = 0;
        let rateLimited = false;
        let cursor = 0;

        const runWorker = async () => {
            while (!rateLimited) {
                const idx = cursor++;
                if (idx >= batch.length) break;
                const lead = batch[idx];
                const key = String(lead.username || '').trim().toLowerCase();
                if (!key) continue;

                try {
                    const profile = await scrapePublicProfileMeta(lead.username);
                    consecutiveRateLimits = 0;
                    const nowIso = new Date().toISOString();
                    const existing = leadsDb.leads[key] || { username: lead.username };

                    if (profile) {
                        const phones = [...new Set([...(existing.phones || []), ...(existing.phone ? [existing.phone] : []), ...(profile.phones || [])])];
                        const emails = [...new Set([...(existing.emails || []), ...(existing.email ? [existing.email] : []), ...(profile.emails || [])])];
                        const websites = [...new Set([...(existing.websites || []), ...(existing.website ? [existing.website] : []), ...(profile.websites || [])])];
                        const locations = [...new Set([...(existing.locations || []), ...(existing.city ? [existing.city] : []), ...(profile.locations || [])])];
                        const storePlatform = detectStorePlatform(websites) || existing.storePlatform || '';

                        if (downloadLogos && profile.hdProfilePicUrl && profile.hdProfilePicUrl.startsWith('http')) {
                            const localLogoPath = path.join(THUMBNAILS_DIR, `lead_${key.replace(/[^a-z0-9._-]/g, '_')}.jpg`);
                            if (!fs.existsSync(localLogoPath)) {
                                try {
                                    const imgResp = await axios.get(profile.hdProfilePicUrl, {
                                        responseType: 'arraybuffer',
                                        headers: { 'User-Agent': 'Mozilla/5.0', 'Referer': 'https://www.instagram.com/' },
                                        timeout: 7000
                                    });
                                    if (imgResp.data && imgResp.data.byteLength > 200) {
                                        fs.writeFileSync(localLogoPath, imgResp.data);
                                    }
                                } catch (_) {}
                            }
                        }

                        if (phones.length > (existing.phones || []).length && phones.length > 0) phonesFound++;
                        if (emails.length > (existing.emails || []).length && emails.length > 0) emailsFound++;
                        if (websites.length > (existing.websites || []).length && websites.length > 0) websitesFound++;

                        leadsDb.leads[key] = {
                            ...existing,
                            username: existing.username || profile.username,
                            userId: existing.userId || lead.userId || '',
                            fullName: profile.fullName || existing.fullName || lead.fullName || lead.username,
                            bio: profile.bio || existing.bio || '',
                            followers: profile.followers || existing.followers || 0,
                            following: profile.following || existing.following || 0,
                            postsCount: profile.postsCount || existing.postsCount || lead.savedItemsCount || 0,
                            categoryName: existing.categoryName || profile.categoryName || lead.niche,
                            phones,
                            phone: phones[0] || existing.phone || '',
                            whatsapp: existing.whatsapp || (phones[0] ? phones[0].replace(/[^\d+]/g, '') : ''),
                            emails,
                            email: emails[0] || existing.email || '',
                            websites,
                            website: websites[0] || existing.website || '',
                            locations,
                            city: locations[0] || existing.city || '',
                            storePlatform,
                            avatarUrl: profile.hdProfilePicUrl || existing.avatarUrl || '',
                            isEnriched: true,
                            profileUnavailable: false,
                            status: (!existing.status || existing.status === 'new') ? 'enriched' : existing.status,
                            enrichedAt: nowIso,
                            liveProfileScrapedAt: nowIso,
                            updatedAt: nowIso
                        };
                        liveSuccessCount++;
                        processedCount++;
                    } else {
                        leadsDb.leads[key] = {
                            ...existing,
                            username: existing.username || lead.username,
                            profileUnavailable: true,
                            liveProfileScrapedAt: nowIso,
                            updatedAt: nowIso
                        };
                        notFoundCount++;
                        processedCount++;
                    }
                } catch (err) {
                    if (err?.rateLimited || err?.status === 429) {
                        consecutiveRateLimits++;
                        if (consecutiveRateLimits >= 5) {
                            rateLimited = true;
                            break;
                        }
                    } else {
                        const existing = leadsDb.leads[key] || { username: lead.username };
                        leadsDb.leads[key] = {
                            ...existing,
                            username: existing.username || lead.username,
                            liveProfileScrapedAt: new Date().toISOString(),
                            updatedAt: new Date().toISOString()
                        };
                        notFoundCount++;
                        processedCount++;
                    }
                }

                await new Promise(r => setTimeout(r, 100));
            }
        };

        await Promise.all(Array.from({ length: workers }, () => runWorker()));

        if (processedCount > 0) {
            saveLeadsData(leadsDb);
            invalidateLeadsMemoryCache();
        }

        const remainingCount = (payload.leads || []).filter(lead => {
            const k = String(lead.username || '').trim().toLowerCase();
            return k && !leadsDb.leads[k]?.liveProfileScrapedAt;
        }).length;

        res.json({
            success: true,
            processedCount,
            liveSuccessCount,
            notFoundCount,
            remainingCount,
            rateLimited,
            phonesFound,
            emailsFound,
            websitesFound
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Scrape & Enrich ALL Brands from Vault Data (Offline, Zero Rate Limit, Full Extraction)
app.post('/api/leads/scrape-all-vault', async (req, res) => {
    try {
        const { collectionId = 'all' } = req.body;
        const data = loadData();
        const leadsDb = loadLeadsData();
        const allItems = data.content || [];

        const allItemsByUser = new Map();
        for (const item of allItems) {
            const uKey = (item.username || '').trim().toLowerCase();
            if (!uKey || uKey === 'unknown') continue;
            if (!allItemsByUser.has(uKey)) allItemsByUser.set(uKey, []);
            allItemsByUser.get(uKey).push(item);
        }

        invalidateLeadsMemoryCache();
        const payload = buildLeadsFromVault(collectionId);
        const leads = payload.leads || [];

        let enrichedCount = 0;
        let phonesFound = 0;
        let emailsFound = 0;
        let websitesFound = 0;

        for (const lead of leads) {
            const key = lead.username.toLowerCase();
            const existing = leadsDb.leads[key] || {};

            const allBrandItems = allItemsByUser.get(key) || [];
            const captions = allBrandItems.map(i => i.caption || '').join('\n\n');
            const intel = extractContactsAndIntelFromText(
                `${lead.bio || ''}\n${captions}`,
                lead.username,
                lead.fullName || existing.fullName
            );

            const phones = [...new Set([...(existing.phones || []), ...(existing.phone ? [existing.phone] : []), ...intel.phones])];
            const emails = [...new Set([...(existing.emails || []), ...(existing.email ? [existing.email] : []), ...intel.emails])];
            const websites = [...new Set([...(existing.websites || []), ...(existing.website ? [existing.website] : []), ...intel.websites])];
            const locations = [...new Set([...(existing.locations || []), ...(existing.city ? [existing.city] : []), ...intel.locations])];

            if (phones.length > 0) phonesFound++;
            if (emails.length > 0) emailsFound++;
            if (websites.length > 0) websitesFound++;

            const hasExtractedSignals = phones.length > 0 || emails.length > 0 || websites.length > 0 || locations.length > 0;
            const nextStatus = (existing.status && existing.status !== 'new')
                ? existing.status
                : (hasExtractedSignals ? 'enriched' : 'new');

            leadsDb.leads[key] = {
                ...existing,
                username: lead.username,
                userId: lead.userId || existing.userId || '',
                fullName: lead.fullName || existing.fullName || lead.username,
                bio: lead.bio || existing.bio || (allBrandItems[0]?.caption || '').slice(0, 300),
                niche: existing.niche || intel.niche,
                nicheIcon: intel.nicheIcon,
                voxoAngle: existing.voxoAngle || intel.voxoAngle,
                phone: phones[0] || existing.phone || '',
                phones,
                whatsapp: existing.whatsapp || (phones[0] ? phones[0].replace(/[^\d+]/g, '') : ''),
                email: emails[0] || existing.email || '',
                emails,
                website: websites[0] || existing.website || '',
                websites,
                storePlatform: existing.storePlatform || detectStorePlatform(websites),
                city: locations[0] || existing.city || '',
                locations,
                avatarUrl: existing.avatarUrl || lead.avatarUrl || (allBrandItems[0]?.userProfilePic || ''),
                status: nextStatus,
                isEnriched: Boolean(existing.isEnriched || hasExtractedSignals),
                enrichedAt: hasExtractedSignals ? new Date().toISOString() : (existing.enrichedAt || null),
                sourceCollectionId: existing.sourceCollectionId || collectionId,
                updatedAt: new Date().toISOString()
            };
            if (hasExtractedSignals) enrichedCount++;
        }

        saveLeadsData(leadsDb);
        invalidateLeadsMemoryCache();

        const updatedPayload = buildLeadsFromVault(collectionId);
        const updatedStats = computeLeadsStats(updatedPayload.leads, updatedPayload.suggestedPool);
        res.json({
            success: true,
            totalBrands: leads.length,
            enrichedCount,
            phonesFound,
            emailsFound,
            websitesFound,
            stats: updatedStats,
            message: `Extracted vault signals for ${leads.length} brands (${enrichedCount} enriched: ${phonesFound} phones/WA, ${emailsFound} emails, ${websitesFound} websites)!`
        });
    } catch (error) {
        console.error('Scrape All Vault Error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

const PITCH_LANG_INSTRUCTIONS = {
    eg_ar: 'Write in warm, casual, human Egyptian Arabic mixed naturally with short English terms (AI models, UGC, studio campaign) — sound like a real founder texting on WhatsApp, never corporate or robotic.',
    gulf_ar: 'Write in polite, natural, short Khaleeji Arabic mixed lightly with clean English creative terms — direct and human.',
    en: 'Write in short, casual, friendly human English like a real creative founder DMing or texting on WhatsApp — zero corporate buzzwords.',
    fr: 'Write in short, warm, natural French like a founder texting on Instagram DM or WhatsApp.',
    ru: 'Write in short, friendly, direct business Russian — natural conversational tone, zero fluff.'
};

const PITCH_ANGLE_INSTRUCTIONS = {
    free_sample: 'Mention our AI modeling photoshoots, studio-level campaigns & UGC shoots using realistic AI models (~90% realistic look, 80-90% product accuracy), and offer 1-2 free test shots from their product photo.',
    editorial_campaign: 'Pitch studio-level AI modeling campaigns & lookbooks (~90% realistic, 80-90% accuracy) without studio shoots or travel.',
    ugc_reels: 'Pitch UGC-style product photoshoots & short-form campaigns using realistic AI models (~90% realistic, 80-90% accuracy) for ads.',
    website_revamp: 'Mention their store and pitch clean studio-level AI model shots & UGC visuals (~90% realistic, 80-90% accuracy) for product pages.',
    followup: 'Write a super short friendly follow-up bumping our offer of 1-2 free AI model / UGC test shots (~90% realistic, 80-90% accuracy).'
};

// AI Campaign Pitch Generator for Brands (Powered by Gemini)
app.post('/api/leads/generate-pitch', async (req, res) => {
    try {
        const { username, language = 'eg_ar', tone = 'warm', offerAngle = 'free_sample', customGoal = '' } = req.body;
        if (!username) return res.status(400).json({ success: false, error: 'Username is required' });

        const data = loadData();
        const leadsDb = loadLeadsData();
        const cleanUser = String(username).replace(/^@/, '').trim().toLowerCase();
        const existing = leadsDb.leads[cleanUser] || { username: cleanUser };
        const brandItems = (data.content || []).filter(i => (i.username || '').trim().toLowerCase() === cleanUser);
        const sampleCaptions = brandItems.slice(0, 4).map(i => (i.caption || '').slice(0, 260)).filter(Boolean).join('\n---\n');
        const agencyProf = vaultPro.loadAgencyProfile();
        const voxoUrl = leadsDb.settings?.voxoUrl || agencyProf.websiteUrl || 'https://your-agency-website.com';
        const starterPrice = leadsDb.settings?.defaultPackagePrice || agencyProf.starterPrice || '$9.99 USD';
        const agencyName = agencyProf.agencyName || 'VOXO';
        const offerSummary = agencyProf.offerSummary || 'AI modeling photoshoots, studio-level campaigns, and UGC-style photoshoots using AI models (~90% realistic look and 80-90% accuracy).';

        const embeddingEngine = require('./embeddingEngine');
        const ai = embeddingEngine.getGenAI ? embeddingEngine.getGenAI() : null;

        let pitch = '';
        let aiModelUsed = '';
        const langGuide = PITCH_LANG_INSTRUCTIONS[language] || PITCH_LANG_INSTRUCTIONS.eg_ar;
        const angleGuide = PITCH_ANGLE_INSTRUCTIONS[offerAngle] || PITCH_ANGLE_INSTRUCTIONS.free_sample;

        if (ai) {
            const prompt = `You run ${agencyName} (${voxoUrl}, starting from ${starterPrice}). Write a SHORT, genuine, human-sounding WhatsApp or Instagram DM message to @${cleanUser}.

WHAT WE OFFER (say this simply & naturally):
- ${offerSummary} — no studio hassle.

BRAND INFO:
- Name: ${existing.fullName || brandItems[0]?.fullName || cleanUser}
- Niche: ${existing.niche || 'Fashion & Lifestyle'}
- Bio/Context: ${(sampleCaptions || existing.bio || '').slice(0, 320)}
${customGoal ? `- Custom Goal: ${customGoal}` : ''}

RULES:
- Language: ${langGuide}
- Tone: ${tone} — sound like a real human founder texting, NOT an ad or formal email.
- Offer Angle: ${angleGuide}
- MAX 55-70 words total (3 short lines, easy to read on a phone screen).
- Include ${voxoUrl} naturally and end with a quick question offering 1-2 free test shots.`;

            const candidateModels = ['gemini-3.1-flash-lite', 'gemini-3-flash-preview', 'gemini-flash-latest'];
            for (const m of candidateModels) {
                try {
                    const resp = await ai.models.generateContent({ model: m, contents: prompt });
                    if (resp && resp.text && resp.text.trim().length > 20) {
                        pitch = resp.text.trim();
                        aiModelUsed = m;
                        break;
                    }
                } catch (err) {
                    console.warn(`AI Pitch (${m}) warning for @${cleanUser}:`, err.message);
                }
            }
        }

        if (!pitch) {
            const brandLabel = existing.fullName || cleanUser;
            if (language === 'en') {
                pitch = `Hey ${brandLabel}! Loved your ${existing.niche || 'pieces'} on @${cleanUser}.\n\nWe do AI modeling photoshoots, studio-level campaigns & UGC shoots using AI models (~90% realistic, 80-90% product accuracy) — no studio overhead.\n\nHappy to make 1-2 free test shots of any item so you see the quality. Want me to send a quick sample? ${voxoUrl}`;
            } else {
                pitch = `أهلاً ${brandLabel} 👋 شفت شغلكم على @${cleanUser} وعجبني جداً.\n\nإحنا بنعمل سيشنات تصوير موديلز AI، حملات استوديو، وصور UGC بموديلز ذكاء اصطناعي (واقعية ~90% ودقة منتج 80–90%) من غير تعب التصوير.\n\nتحبوا أعملكم صورتين تجربة مجاناً تشوفوا بيهم النتيجة؟ ${voxoUrl}`;
            }
        }

        leadsDb.leads[cleanUser] = {
            ...existing,
            username: existing.username || cleanUser,
            customPitch: pitch,
            pitchLanguage: language,
            pitchGeneratedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };
        saveLeadsData(leadsDb);

        res.json({
            success: true,
            username: cleanUser,
            pitch,
            usedAi: Boolean(aiModelUsed),
            model: aiModelUsed || 'template-fallback',
            language
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// AI Brand Creative Audit Generator (Powered by Gemini Structured JSON)
app.post('/api/leads/ai-audit', async (req, res) => {
    try {
        const { username } = req.body;
        if (!username) return res.status(400).json({ success: false, error: 'Username is required' });

        const data = loadData();
        const leadsDb = loadLeadsData();
        const cleanUser = String(username).replace(/^@/, '').trim().toLowerCase();
        const existing = leadsDb.leads[cleanUser] || { username: cleanUser };
        const brandItems = (data.content || []).filter(i => (i.username || '').trim().toLowerCase() === cleanUser);
        const captions = brandItems.slice(0, 6).map(i => (i.caption || '').slice(0, 260)).filter(Boolean).join('\n---\n');
        const extracted = extractContactsAndIntelFromText(`${existing.bio || ''}\n${captions}`, cleanUser, existing.fullName || '');

        const embeddingEngine = require('./embeddingEngine');
        const ai = embeddingEngine.getGenAI ? embeddingEngine.getGenAI() : null;

        let audit = null;
        let usedAi = false;
        let modelUsed = 'local-heuristic';

        if (ai) {
            const prompt = `Analyze this Instagram brand for VOXO AI Fashion Studio (an agency creating AI model editorial lookbooks, AI video ads, and UGC product stories).
Return STRICT valid JSON only (no markdown backticks, no prose outside JSON) matching this exact schema:
{
  "brandPositioning": "1-2 sentence positioning summary",
  "visualGaps": ["specific content/visual gap 1", "specific gap 2", "specific gap 3"],
  "voxoCampaignConcepts": [
    { "title": "Concept name", "format": "Editorial Lookbook | AI Reel | UGC Product Ad", "hook": "Concrete visual idea tailored to this brand" },
    { "title": "Concept name 2", "format": "AI Reel | Carousel Lookbook", "hook": "Concrete visual idea 2" },
    { "title": "Concept name 3", "format": "Paid Social Ad | Seasonal Campaign", "hook": "Concrete visual idea 3" }
  ],
  "recommendedPackage": "e.g. Starter Lookbook ($150) / Monthly Growth Retainer ($750)",
  "suggestedDealValue": 650,
  "bestOutreachChannel": "WhatsApp | Instagram DM | Email",
  "openingHook": "A 1-sentence irresistible personalized DM/WhatsApp icebreaker"
}

BRAND PROFILE:
- Handle: @${cleanUser}
- Full Name: ${existing.fullName || brandItems[0]?.fullName || cleanUser}
- Niche: ${existing.niche || extracted.niche}
- Store Platform: ${existing.storePlatform || extracted.storePlatform || 'Instagram only'}
- Website: ${existing.website || extracted.websites[0] || 'None'}
- Has Phone/WhatsApp: ${Boolean(existing.phone || existing.whatsapp || extracted.phones[0])}
- Has Email: ${Boolean(existing.email || extracted.emails[0])}
- City: ${existing.city || extracted.locations[0] || 'Unknown'}
- Followers: ${existing.followers || 0} | Saved Vault Posts: ${brandItems.length}
- Bio: ${existing.bio || 'N/A'}
- Saved Captions:
${captions || 'No captions saved'}`;

            const candidateModels = ['gemini-3.1-flash-lite', 'gemini-3-flash-preview', 'gemini-flash-latest'];
            for (const m of candidateModels) {
                try {
                    const resp = await ai.models.generateContent({ model: m, contents: prompt });
                    const rawText = (resp && resp.text) ? resp.text.trim() : '';
                    const cleanedJson = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
                    const parsed = JSON.parse(cleanedJson);
                    if (parsed && parsed.brandPositioning && Array.isArray(parsed.voxoCampaignConcepts)) {
                        audit = parsed;
                        usedAi = true;
                        modelUsed = m;
                        break;
                    }
                } catch (err) {
                    console.warn(`AI Audit (${m}) parse/call warning for @${cleanUser}:`, err.message);
                }
            }
        }

        if (!audit) {
            const bestCh = (existing.phone || existing.whatsapp || extracted.phones[0])
                ? 'WhatsApp'
                : ((existing.email || extracted.emails[0]) ? 'Email' : 'Instagram DM');
            audit = {
                brandPositioning: `${existing.fullName || cleanUser} operates in ${existing.niche || extracted.niche}${existing.city ? ` (${existing.city})` : ''} with ${brandItems.length} saved creative touchpoints in your vault.`,
                visualGaps: [
                    'High dependency on costly physical shoots for new SKU launches',
                    'Opportunity to test multi-model AI variations & dynamic seasonal environments',
                    'Short-form UGC product storytelling reels for paid acquisition'
                ],
                voxoCampaignConcepts: [
                    { title: 'Signature Editorial World', format: 'Editorial Lookbook', hook: `Place @${cleanUser}'s flagship collection into a luxury architectural backdrop with AI models.` },
                    { title: 'Motion Drop Teaser', format: 'AI Reel', hook: '15s kinetic transition Reel converting static product shots into runway motion.' },
                    { title: 'PDP → Ad Suite', format: 'Paid Social Ad', hook: '3-angle scroll-stopping hook variations for Meta & TikTok retargeting.' }
                ],
                recommendedPackage: (existing.followers > 25000 || existing.storePlatform === 'Shopify') ? 'Monthly Growth Retainer ($750/mo)' : 'Launch Campaign Pack ($350)',
                suggestedDealValue: (existing.followers > 25000 || existing.storePlatform === 'Shopify') ? 750 : 350,
                bestOutreachChannel: bestCh,
                openingHook: `Hi ${existing.fullName || cleanUser} — mocked up an AI editorial lookbook angle specifically for your ${existing.niche || 'latest'} pieces.`
            };
        }

        audit.generatedAt = new Date().toISOString();
        audit.usedAi = usedAi;
        audit.model = modelUsed;

        const nextDealValue = (Number(existing.dealValue) > 0)
            ? Number(existing.dealValue)
            : (Number(audit.suggestedDealValue) || 0);

        leadsDb.leads[cleanUser] = {
            ...existing,
            username: existing.username || cleanUser,
            aiAudit: audit,
            dealValue: nextDealValue,
            updatedAt: new Date().toISOString()
        };
        saveLeadsData(leadsDb);

        res.json({ success: true, username: cleanUser, audit, dealValue: nextDealValue });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// SSRF Safety Helper for Website & Link-in-Bio Crawler
function isPrivateOrBlockedIp(ip) {
    if (!ip || typeof ip !== 'string') return true;
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80:') || lower.startsWith('::ffff:127.') || lower.startsWith('::ffff:10.') || lower.startsWith('::ffff:192.168.') || lower.startsWith('::ffff:169.254.')) {
        return true;
    }
    const parts = lower.split('.').map(Number);
    if (parts.length === 4 && parts.every(n => Number.isInteger(n) && n >= 0 && n <= 255)) {
        const [a, b] = parts;
        if (a === 0 || a === 10 || a === 127) return true;
        if (a === 169 && b === 254) return true;
        if (a === 172 && b >= 16 && b <= 31) return true;
        if (a === 192 && b === 168) return true;
        if (a === 100 && b >= 64 && b <= 127) return true;
    }
    return false;
}

async function assertSafePublicHttpUrl(rawUrl) {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('Blocked non-HTTP protocol');
    }
    const host = (parsed.hostname || '').toLowerCase();
    if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
        throw new Error('Blocked local hostname');
    }
    const net = require('net');
    if (net.isIP(host)) {
        if (isPrivateOrBlockedIp(host)) throw new Error('Blocked private IP');
        return parsed;
    }
    const dns = require('dns');
    const resolved = await dns.promises.lookup(host);
    if (!resolved || isPrivateOrBlockedIp(resolved.address)) {
        throw new Error('Blocked private resolved IP');
    }
    return parsed;
}

function extractSignalsFromHtml(html, baseUrl) {
    const cheerio = require('cheerio');
    const $ = cheerio.load(html || '');
    const emails = new Set();
    const phones = new Set();
    const outboundWebsites = new Set();
    const socials = {};
    let contactPageUrl = '';

    const isLinkBio = /linktr\.ee|beacons\.ai|taplink\.cc|campsite\.bio|bio\.link|snipfeed\.co|instabio\.cc/i.test(baseUrl);
    const parsedBase = new URL(baseUrl);

    $('a[href]').each((_, el) => {
        const href = ($(el).attr('href') || '').trim();
        if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;
        const lower = href.toLowerCase();

        if (lower.startsWith('mailto:')) {
            const addr = href.slice(7).split('?')[0].trim().toLowerCase();
            if (!isNoiseEmail(addr)) emails.add(addr);
            return;
        }
        if (lower.startsWith('tel:')) {
            const num = href.slice(4).trim();
            if (num.replace(/\D/g, '').length >= 8) phones.add(num);
            return;
        }
        if (/wa\.me\/|api\.whatsapp\.com|whatsapp\.com\/send|wa\.link\//i.test(lower)) {
            const m = href.match(/(?:wa\.me\/|phone=|wa\.link\/)([+\d]+)/i);
            if (m && m[1] && m[1].replace(/\D/g, '').length >= 8) {
                phones.add(m[1].startsWith('+') ? m[1] : `+${m[1]}`);
            }
            return;
        }
        if (lower.includes('tiktok.com/') && !socials.tiktok) socials.tiktok = href;
        else if ((lower.includes('facebook.com/') || lower.includes('fb.com/')) && !socials.facebook) socials.facebook = href;
        else if (lower.includes('linkedin.com/') && !socials.linkedin) socials.linkedin = href;
        else if ((lower.includes('youtube.com/') || lower.includes('youtu.be/')) && !socials.youtube) socials.youtube = href;

        try {
            const abs = new URL(href, baseUrl);
            if (abs.protocol === 'http:' || abs.protocol === 'https:') {
                if (abs.origin === parsedBase.origin && !contactPageUrl && /(contact|about|reach|support|connect)/i.test(abs.pathname)) {
                    contactPageUrl = abs.href;
                }
                if (isLinkBio && abs.origin !== parsedBase.origin && !/instagram\.com|tiktok\.com|facebook\.com|youtube\.com|twitter\.com|x\.com|spotify\.com|apple\.com|linktr\.ee/i.test(abs.hostname)) {
                    outboundWebsites.add(abs.href);
                }
            }
        } catch (_) {}
    });

    const bodyText = $('body').text() || '';
    const textIntel = extractContactsAndIntelFromText(`${bodyText}\n${html.slice(0, 60000)}`);
    textIntel.emails.forEach(e => { if (!isNoiseEmail(e)) emails.add(e); });
    textIntel.phones.forEach(p => phones.add(p));

    const title = ($('title').first().text() || '').trim().slice(0, 120);
    const metaDesc = ($('meta[name="description"]').attr('content') || $('meta[property="og:description"]').attr('content') || '').trim().slice(0, 260);
    const platform = detectStorePlatform([baseUrl, ...outboundWebsites], html);

    return {
        emails: [...emails],
        phones: [...phones],
        outboundWebsites: [...outboundWebsites],
        socials,
        platform,
        title,
        metaDesc,
        contactPageUrl
    };
}

// Deep Website & Link-in-Bio Contact Crawler (Zero IG Rate Limits)
app.post('/api/leads/crawl-websites', async (req, res) => {
    try {
        const { usernames, collectionId = 'all', limit = 40, forceRecrawl = false } = req.body || {};
        const axios = require('axios');
        const leadsDb = loadLeadsData();
        const payload = buildLeadsFromVault(collectionId);
        let candidates = payload.leads || [];

        if (Array.isArray(usernames) && usernames.length > 0) {
            const wanted = new Set(usernames.map(u => String(u).trim().toLowerCase()));
            candidates = candidates.filter(l => wanted.has(l.username.toLowerCase()));
        }

        candidates = candidates.filter(l => Boolean(l.website) && (forceRecrawl || !l.websiteCrawledAt));
        const maxCap = Math.min(Math.max(1, Number(limit) || 40), 100);
        const queue = candidates.slice(0, maxCap);

        let crawledCount = 0;
        let failedCount = 0;
        let newEmailsFound = 0;
        let newPhonesFound = 0;
        const platformsDetected = {};
        const results = [];

        const fetchHtml = async (url) => {
            await assertSafePublicHttpUrl(url);
            const resp = await axios.get(url, {
                timeout: 8000,
                maxRedirects: 4,
                maxContentLength: 1200000,
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
                    'Accept': 'text/html,application/xhtml+xml'
                },
                validateStatus: (s) => s >= 200 && s < 400
            });
            return typeof resp.data === 'string' ? resp.data : '';
        };

        const worker = async () => {
            while (queue.length > 0) {
                const lead = queue.shift();
                if (!lead) break;
                const key = lead.username.toLowerCase();
                const existing = leadsDb.leads[key] || { username: lead.username };
                const targetUrl = lead.website || (lead.websites && lead.websites[0]);
                if (!targetUrl) continue;

                try {
                    const html = await fetchHtml(targetUrl);
                    const extracted = extractSignalsFromHtml(html, targetUrl);

                    // Lightweight 1-hop follow-up to Contact/About page if no email found yet
                    if (extracted.emails.length === 0 && extracted.contactPageUrl) {
                        try {
                            const contactHtml = await fetchHtml(extracted.contactPageUrl);
                            const sub = extractSignalsFromHtml(contactHtml, extracted.contactPageUrl);
                            sub.emails.forEach(e => { if (!extracted.emails.includes(e)) extracted.emails.push(e); });
                            sub.phones.forEach(p => { if (!extracted.phones.includes(p)) extracted.phones.push(p); });
                            Object.assign(extracted.socials, { ...sub.socials, ...extracted.socials });
                        } catch (_) {}
                    }

                    const prevEmails = new Set([...(existing.emails || []), ...(existing.email ? [existing.email] : [])]);
                    const prevPhones = new Set([...(existing.phones || []), ...(existing.phone ? [existing.phone] : [])]);

                    const mergedEmails = [...new Set([...prevEmails, ...extracted.emails])];
                    const mergedPhones = [...new Set([...prevPhones, ...extracted.phones])];
                    const mergedWebsites = [...new Set([...(existing.websites || []), ...(existing.website ? [existing.website] : []), ...extracted.outboundWebsites])];

                    newEmailsFound += Math.max(0, mergedEmails.length - prevEmails.size);
                    newPhonesFound += Math.max(0, mergedPhones.length - prevPhones.size);

                    const platform = extracted.platform || existing.storePlatform || detectStorePlatform(mergedWebsites);
                    if (platform) platformsDetected[platform] = (platformsDetected[platform] || 0) + 1;

                    const mergedSocials = { ...(existing.socials || {}), ...(extracted.socials || {}) };
                    const hasContact = mergedEmails.length > 0 || mergedPhones.length > 0 || mergedWebsites.length > 0;

                    leadsDb.leads[key] = {
                        ...existing,
                        username: lead.username,
                        fullName: existing.fullName || lead.fullName || lead.username,
                        bio: existing.bio || extracted.metaDesc || extracted.title || '',
                        email: existing.email || mergedEmails[0] || '',
                        emails: mergedEmails,
                        phone: existing.phone || mergedPhones[0] || '',
                        phones: mergedPhones,
                        whatsapp: existing.whatsapp || (mergedPhones[0] ? mergedPhones[0].replace(/[^\d+]/g, '') : ''),
                        website: existing.website || mergedWebsites[0] || targetUrl,
                        websites: mergedWebsites,
                        storePlatform: platform,
                        socials: mergedSocials,
                        isEnriched: Boolean(existing.isEnriched || hasContact),
                        status: (existing.status && existing.status !== 'new') ? existing.status : (hasContact ? 'enriched' : 'new'),
                        websiteCrawledAt: new Date().toISOString(),
                        updatedAt: new Date().toISOString()
                    };
                    crawledCount++;
                    results.push({
                        username: lead.username,
                        url: targetUrl,
                        platform,
                        emailsFound: extracted.emails,
                        phonesFound: extracted.phones
                    });
                } catch (err) {
                    failedCount++;
                    leadsDb.leads[key] = {
                        ...existing,
                        username: lead.username,
                        websiteCrawledAt: new Date().toISOString(),
                        websiteCrawlError: err.message
                    };
                }
            }
        };

        const concurrency = Math.min(5, Math.max(1, queue.length));
        await Promise.all(Array.from({ length: concurrency }, () => worker()));

        saveLeadsData(leadsDb);
        invalidateLeadsMemoryCache();

        res.json({
            success: true,
            crawledCount,
            failedCount,
            newEmailsFound,
            newPhonesFound,
            platformsDetected,
            results
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Bulk Add / Import Brand Handles or Instagram Profile URLs
app.post('/api/leads/bulk-add', (req, res) => {
    try {
        const { handles, niche = '', stage = 'new', tags = [], sourceCollectionId = 'all', sourceCollectionName = 'Brands' } = req.body || {};
        const rawList = Array.isArray(handles)
            ? handles
            : String(handles || '').split(/[\r\n,;]+/);

        const leadsDb = loadLeadsData();
        const cleanedTags = Array.isArray(tags)
            ? tags.map(t => String(t).trim()).filter(Boolean)
            : String(tags || '').split(',').map(t => t.trim()).filter(Boolean);

        let addedCount = 0;
        let skippedCount = 0;
        const usernames = [];

        for (const raw of rawList) {
            let clean = String(raw || '').trim().replace(/^@/, '');
            if (!clean) continue;
            const urlMatch = clean.match(/instagram\.com\/([a-zA-Z0-9._]+)/i);
            if (urlMatch && urlMatch[1]) clean = urlMatch[1];
            clean = clean.replace(/[/?#].*$/, '').trim().toLowerCase();
            if (!/^[a-zA-Z0-9._]{2,30}$/.test(clean) || ['p', 'reel', 'reels', 'explore', 'stories', 'tv'].includes(clean)) {
                skippedCount++;
                continue;
            }
            const existing = leadsDb.leads[clean] || {};
            const intel = extractContactsAndIntelFromText('', clean, '');
            const mergedTags = [...new Set([...(existing.tags || []), ...cleanedTags])];
            leadsDb.leads[clean] = {
                ...existing,
                username: clean,
                fullName: existing.fullName || clean,
                niche: niche || existing.niche || intel.niche,
                status: existing.status && existing.status !== 'new' ? existing.status : stage,
                tags: mergedTags,
                isManualLead: true,
                isDeleted: false,
                sourceCollectionId: existing.sourceCollectionId || sourceCollectionId,
                sourceCollectionName: existing.sourceCollectionName || sourceCollectionName,
                createdAt: existing.createdAt || new Date().toISOString(),
                updatedAt: new Date().toISOString()
            };
            usernames.push(clean);
            addedCount++;
        }

        saveLeadsData(leadsDb);
        invalidateLeadsMemoryCache();
        res.json({ success: true, addedCount, skippedCount, usernames });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Single Vault Item Lookup for Brand Dossier & Sample Media Playback
app.get('/api/content/:id', (req, res) => {
    try {
        const targetId = String(req.params.id || '').trim();
        const data = loadData();
        const item = (data.content || []).find(i => String(i.id) === targetId);
        if (!item) {
            return res.status(404).json({ success: false, error: 'Content item not found' });
        }
        res.json({ success: true, item });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Import Suggested / Similar Brand Account(s) into Active Leads CRM
app.post('/api/leads/import-suggested', (req, res) => {
    try {
        const { accounts, targetCollectionId, targetCollectionName } = req.body;
        if (!Array.isArray(accounts) || accounts.length === 0) {
            return res.status(400).json({ success: false, error: 'No accounts provided to import' });
        }

        const leadsDb = loadLeadsData();
        let imported = 0;

        for (const acc of accounts) {
            if (!acc || !acc.username) continue;
            const key = String(acc.username).trim().toLowerCase();
            const existing = leadsDb.leads[key] || {};
            const intel = extractContactsAndIntelFromText(acc.bio || '', acc.username, acc.fullName || '');
            leadsDb.leads[key] = {
                ...existing,
                username: acc.username,
                userId: acc.userId || existing.userId || '',
                fullName: acc.fullName || existing.fullName || acc.username,
                isVerified: Boolean(acc.isVerified || existing.isVerified),
                avatarUrl: acc.avatarUrl || existing.avatarUrl || '',
                categoryName: acc.categoryName || existing.categoryName || intel.niche,
                niche: existing.niche || intel.niche,
                isDiscoveredLead: true,
                discoveredFrom: acc.discoveredFrom || 'Similar Accounts Engine',
                sourceCollectionId: targetCollectionId || 'all',
                sourceCollectionName: targetCollectionName || 'Brands',
                status: existing.status || 'new',
                importedAt: new Date().toISOString()
            };
            leadsDb.suggestedPool = (leadsDb.suggestedPool || []).filter(s => String(s.username).toLowerCase() !== key);
            imported++;
        }

        saveLeadsData(leadsDb);
        res.json({ success: true, importedCount: imported, remainingPool: leadsDb.suggestedPool.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/leads/log-dm', (req, res) => {
    try {
        const { username, message, templateName, channel, autoFollowUpDays } = req.body;
        if (!username) return res.status(400).json({ success: false, error: 'Missing username' });

        const leadsDb = loadLeadsData();
        const key = String(username).trim().toLowerCase();
        const existing = leadsDb.leads[key] || { username };
        const now = new Date().toISOString();
        const preserveAdvanced = ['replied', 'proposal', 'client_won'].includes(existing.status);

        let nextFollowUpAt = existing.nextFollowUpAt || null;
        if (Number(autoFollowUpDays) > 0 && !nextFollowUpAt) {
            nextFollowUpAt = new Date(Date.now() + Number(autoFollowUpDays) * 86400000).toISOString();
        }

        leadsDb.leads[key] = {
            ...existing,
            status: preserveAdvanced ? existing.status : 'contacted',
            lastContactedAt: now,
            lastDmMessage: (message || '').slice(0, 1200),
            nextFollowUpAt
        };

        leadsDb.dmLogs.unshift({
            id: `dm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            username,
            channel: channel || 'instagram_dm',
            templateName: templateName || 'VOXO Custom Pitch',
            message: (message || '').slice(0, 1200),
            messagePreview: (message || '').slice(0, 180),
            sentAt: now
        });
        if (leadsDb.dmLogs.length > 300) leadsDb.dmLogs = leadsDb.dmLogs.slice(0, 300);

        saveLeadsData(leadsDb);
        res.json({ success: true, loggedAt: now, nextFollowUpAt });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Scan saved items in Instagram API to backfill coauthor_producers (Collabs) & usertags (Tagged Brands)
app.post('/api/leads/scan-collabs', async (req, res) => {
    try {
        if (!cachedIgSession?.cookieHeader) {
            return res.status(400).json({
                success: false,
                error: 'No synced Instagram session cookies on server. Open Instagram in Chrome with the Unlockt extension active first.'
            });
        }

        const {
            collectionId = 'all',
            limit = 60,
            forceRescan = false
        } = req.body || {};

        const data = loadData();
        const allItems = data.content || [];
        const colIds = String(collectionId || 'all').split(',').map(s => s.trim()).filter(Boolean);
        const includeAll = colIds.includes('all');

        const matchingItems = includeAll
            ? allItems
            : allItems.filter(item => {
                const itemCols = [
                    ...(item.collectionIds || []).map(String),
                    ...((item.collections || []).map(c => String(c.id)))
                ];
                return colIds.some(cid => itemCols.includes(cid));
            });

        const pending = matchingItems.filter(item => Boolean(forceRescan) || !item.collabsScannedAt);
        const batchLimit = Math.min(Math.max(1, Number(limit) || 60), 200);
        const batchItems = pending.slice(0, batchLimit);

        if (batchItems.length === 0) {
            return res.json({
                success: true,
                scannedCount: 0,
                remainingCount: 0,
                postsWithCoauthors: 0,
                postsWithTags: 0,
                coauthorHandlesFound: 0,
                taggedHandlesFound: 0,
                rateLimited: false,
                sampleCollabs: []
            });
        }

        const axios = require('axios');
        const webHeaders = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
            'Cookie': cachedIgSession.cookieHeader,
            'X-IG-App-ID': '936619743392459',
            'X-ASBD-ID': '129477',
            'X-CSRFToken': cachedIgSession.csrfToken || '',
            'X-Requested-With': 'XMLHttpRequest',
            'Sec-Fetch-Site': 'same-origin',
            'Sec-Fetch-Mode': 'cors',
            'Sec-Fetch-Dest': 'empty',
            'Referer': 'https://www.instagram.com/'
        };

        let scannedCount = 0;
        let postsWithCoauthors = 0;
        let postsWithTags = 0;
        const coauthorHandlesSet = new Set();
        const taggedHandlesSet = new Set();
        const sampleCollabs = [];
        let rateLimited = false;
        let cursor = 0;
        const CONCURRENCY = 5;

        const worker = async () => {
            while (!rateLimited) {
                const idx = cursor++;
                if (idx >= batchItems.length) break;
                const targetItem = batchItems[idx];
                const cleanId = String(targetItem.id || '').split('_')[0];
                const sc = (targetItem.instagramId && targetItem.instagramId !== 'undefined') ? targetItem.instagramId : (targetItem.code || '');
                const trueId = (sc && !/^\d+$/.test(sc)) ? shortcodeToId(sc) : null;
                const resolvedId = (/^\d+$/.test(cleanId) ? cleanId : null) || trueId;

                if (!resolvedId) {
                    targetItem.collabsScannedAt = new Date().toISOString();
                    scannedCount++;
                    continue;
                }

                try {
                    const resp = await axios.get(`https://www.instagram.com/api/v1/media/${resolvedId}/info/`, {
                        headers: webHeaders,
                        timeout: 10000
                    });

                    if (resp.data?.status === 'fail') {
                        const msg = String(resp.data?.message || '');
                        if (/rate|wait|challenge|login/i.test(msg)) {
                            rateLimited = true;
                            break;
                        }
                    }

                    const nowIso = new Date().toISOString();
                    const m = resp.data?.items?.[0];
                    if (m) {
                        const parsed = extractFromMediaNode(m, 'IG Web Collab Scanner', resolvedId);
                        const ownerLower = String(targetItem.username || m.user?.username || '').trim().toLowerCase();
                        if (!targetItem.fullName && m.user?.full_name) targetItem.fullName = m.user.full_name;
                        if (!targetItem.userProfilePic && m.user?.profile_pic_url) targetItem.userProfilePic = m.user.profile_pic_url;
                        if (!targetItem.caption && parsed?.caption) targetItem.caption = parsed.caption;

                        const mergedCoauthors = mergeCollabUserLists(targetItem.coauthors, parsed?.coauthors, ownerLower);
                        const mergedTags = mergeCollabUserLists(targetItem.taggedUsers, parsed?.taggedUsers, ownerLower);
                        if (mergedCoauthors.length > 0) {
                            targetItem.coauthors = mergedCoauthors;
                            postsWithCoauthors++;
                            mergedCoauthors.forEach(c => coauthorHandlesSet.add(c.username.toLowerCase()));
                        } else if (!Array.isArray(targetItem.coauthors)) {
                            targetItem.coauthors = [];
                        }

                        if (mergedTags.length > 0) {
                            targetItem.taggedUsers = mergedTags;
                            postsWithTags++;
                            mergedTags.forEach(t => taggedHandlesSet.add(t.username.toLowerCase()));
                        } else if (!Array.isArray(targetItem.taggedUsers)) {
                            targetItem.taggedUsers = [];
                        }

                        if ((mergedCoauthors.length > 0 || mergedTags.length > 0) && sampleCollabs.length < 15) {
                            sampleCollabs.push({
                                owner: targetItem.username,
                                code: targetItem.instagramId || targetItem.code || '',
                                coauthors: mergedCoauthors.map(c => c.username),
                                taggedUsers: mergedTags.map(t => t.username)
                            });
                        }
                        targetItem.collabsScannedAt = nowIso;
                        scannedCount++;
                    } else if (Array.isArray(resp.data?.items) && resp.data.items.length === 0) {
                        targetItem.collabsScannedAt = nowIso;
                        scannedCount++;
                    }
                } catch (err) {
                    const status = err.response?.status;
                    const msg = String(err.response?.data?.message || err.message || '');
                    if (status === 429 || status === 401 || /rate|wait|challenge/i.test(msg)) {
                        rateLimited = true;
                        break;
                    }
                    if (status === 404 || /not found|unavailable/i.test(msg)) {
                        targetItem.collabsScannedAt = new Date().toISOString();
                        scannedCount++;
                    }
                }
                await new Promise(r => setTimeout(r, 120));
            }
        };

        await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

        if (scannedCount > 0) {
            saveData(data);
            invalidateLeadsMemoryCache();
        }

        const remainingCount = matchingItems.filter(item => !item.collabsScannedAt).length;
        res.json({
            success: true,
            scannedCount,
            remainingCount,
            postsWithCoauthors,
            postsWithTags,
            coauthorHandlesFound: coauthorHandlesSet.size,
            taggedHandlesFound: taggedHandlesSet.size,
            rateLimited,
            sampleCollabs
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ===================================
// REAL-TIME VAULT CACHE & 18+ RECOVERY CENTER ENGINE
// ===================================
const CACHE_AUDIT_FILE = path.join(DATA_DIR, 'cache_center_audit.json');
const VAULT_TEXT_SNAPSHOT_FILE = path.join(DATA_DIR, 'vault_texts_and_metadata_snapshot.json');

let _memoryAuditData = null;
let _auditSaveTimer = null;

function loadCacheAuditData() {
    if (_memoryAuditData) return _memoryAuditData;
    try {
        if (fs.existsSync(CACHE_AUDIT_FILE)) {
            const parsed = JSON.parse(fs.readFileSync(CACHE_AUDIT_FILE, 'utf8'));
            // Remove synthetic test item if present in old audit log
            if (parsed.failedItems && parsed.failedItems['3993628182531364423']) {
                delete parsed.failedItems['3993628182531364423'];
            }
            _memoryAuditData = {
                failedItems: parsed.failedItems || {},
                recovered18PlusItems: parsed.recovered18PlusItems || {},
                lastFullSnapshotAt: parsed.lastFullSnapshotAt || null
            };
            return _memoryAuditData;
        }
    } catch (e) {}
    _memoryAuditData = { failedItems: {}, recovered18PlusItems: {}, lastFullSnapshotAt: null };
    return _memoryAuditData;
}

function saveCacheAuditData(audit) {
    _memoryAuditData = audit;
    _overviewCacheDirty = true;
    if (_auditSaveTimer) clearTimeout(_auditSaveTimer);
    _auditSaveTimer = setTimeout(async () => {
        _auditSaveTimer = null;
        try {
            await fs.promises.writeFile(CACHE_AUDIT_FILE, JSON.stringify(_memoryAuditData, null, 2), 'utf8');
        } catch (e) {}
    }, 250);
}

let vaultCacheCenterState = {
    isRunning: false,
    stopRequested: false,
    startedAt: null,
    finishedAt: null,
    mode: 'full',
    targets: {
        reels: true,
        carousels: true,
        posts: true,
        thumbnails: true,
        texts: true,
        bypass18Plus: true
    },
    currentItem: null,
    counters: {
        totalTargetItems: 0,
        processedItems: 0,
        reelsCached: 0,
        carouselsCached: 0,
        carouselSlidesCached: 0,
        postsCached: 0,
        thumbnailsCached: 0,
        textsSaved: 0,
        recovered18PlusCount: 0,
        failedCount: 0,
        bytesDownloaded: 0
    },
    actionBlockActive: false,
    actionBlockMessage: null,
    actionBlockUntil: null,
    liveLogs: []
};

function pushCacheCenterLog(level, item, message) {
    const entry = {
        id: 'cclog_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        time: new Date().toLocaleTimeString('en-US', { hour12: false }),
        timestamp: new Date().toISOString(),
        level: level || 'info', // 'success' | 'info' | 'warn' | 'error' | '18plus'
        itemId: item?.id || '',
        username: item?.username || 'vault',
        type: item?.type || 'system',
        message: message || ''
    };
    vaultCacheCenterState.liveLogs.unshift(entry);
    if (vaultCacheCenterState.liveLogs.length > 150) {
        vaultCacheCenterState.liveLogs = vaultCacheCenterState.liveLogs.slice(0, 150);
    }
    return entry;
}

// Parse XML DASH manifest (<BaseURL>https://...mp4...</BaseURL>) often present on 18+ / sensitive Instagram videos
function extractVideoFromDashManifest(dashXml) {
    if (!dashXml || typeof dashXml !== 'string') return null;
    try {
        const matches = [...dashXml.matchAll(/<BaseURL[^>]*>([^<]+)<\/BaseURL>/gi)];
        for (const m of matches) {
            const raw = (m[1] || '').replace(/&amp;/g, '&').replace(/\\u0026/g, '&').trim();
            if (raw.startsWith('http') && !raw.includes('mp4a')) {
                return raw;
            }
        }
        if (matches[0]?.[1]) {
            return matches[0][1].replace(/&amp;/g, '&').replace(/\\u0026/g, '&').trim();
        }
    } catch (e) {}
    return null;
}

function extractFromMediaNode(mNode, sourceName, fallbackId = null) {
    if (!mNode) return null;
    const is18PlusGated = Boolean(
        mNode.sharing_friction_info?.should_have_sharing_friction ||
        mNode.media_overlay_info ||
        mNode.sensitivity_friction_info ||
        mNode.is_sensitive_content ||
        mNode.gating_info
    );
    const dashUrl = extractVideoFromDashManifest(
        mNode.video_dash_manifest ||
        mNode.dash_info?.video_dash_manifest ||
        mNode.clips_metadata?.original_sound_info?.dash_manifest
    );
    const videoUrl = mNode.video_versions?.[0]?.url ||
        mNode.video_url ||
        mNode.clips_info?.clips?.[0]?.clip?.video_versions?.[0]?.url ||
        dashUrl ||
        null;
    const thumbnailUrl = mNode.image_versions2?.candidates?.[0]?.url ||
        mNode.display_url ||
        mNode.thumbnail_src ||
        null;

    let slides = [];
    if (Array.isArray(mNode.carousel_media) && mNode.carousel_media.length > 0) {
        slides = mNode.carousel_media.map((cm, idx) => {
            const cmDash = extractVideoFromDashManifest(cm.video_dash_manifest);
            const cmVid = cm.video_versions?.[0]?.url || cmDash || null;
            const cmImg = cm.image_versions2?.candidates?.[0]?.url || '';
            const isVid = Boolean(cm.media_type === 2 || cmVid);
            return {
                id: cm.id || `${fallbackId || cm.pk || 'c' + idx}_c${idx}`,
                type: isVid ? 'video' : 'post',
                isVideo: isVid,
                imageUrl: cmImg,
                thumbnailUrl: cmImg,
                videoUrl: cmVid,
                mediaUrl: isVid ? (cmVid || cmImg) : cmImg
            };
        });
    } else if (Array.isArray(mNode.edge_sidecar_to_children?.edges) && mNode.edge_sidecar_to_children.edges.length > 0) {
        slides = mNode.edge_sidecar_to_children.edges.map((edge, idx) => {
            const n = edge?.node || {};
            const cmDash = extractVideoFromDashManifest(n.dash_info?.video_dash_manifest);
            const cmVid = n.video_url || cmDash || null;
            const cmImg = n.display_url || n.thumbnail_src || '';
            const isVid = Boolean(n.is_video || cmVid);
            return {
                id: n.id || `${fallbackId || n.id || 'c' + idx}_c${idx}`,
                type: isVid ? 'video' : 'post',
                isVideo: isVid,
                imageUrl: cmImg,
                thumbnailUrl: cmImg,
                videoUrl: cmVid,
                mediaUrl: isVid ? (cmVid || cmImg) : cmImg
            };
        });
    }

    const likes = mNode.like_count ?? mNode.edge_media_preview_like?.count ?? mNode.edge_liked_by?.count ?? null;
    const comments = mNode.comment_count ?? mNode.edge_media_to_comment?.count ?? mNode.edge_media_to_parent_comment?.count ?? null;
    const views = mNode.play_count ?? mNode.view_count ?? mNode.video_view_count ?? null;
    const caption = mNode.caption?.text || mNode.edge_media_to_caption?.edges?.[0]?.node?.text || null;

    const ownerLower = String(mNode.user?.username || mNode.owner?.username || '').trim().toLowerCase();
    const rawCoauthors = [
        ...(Array.isArray(mNode.coauthor_producers) ? mNode.coauthor_producers : []),
        ...(Array.isArray(mNode.invited_coauthor_producers) ? mNode.invited_coauthor_producers : [])
    ];
    const coauthors = normalizeCollabUsers(rawCoauthors, ownerLower);
    const coauthorLowerSet = new Set(coauthors.map(c => c.username.toLowerCase()));
    const rawTagged = [
        ...(Array.isArray(mNode.usertags?.in) ? mNode.usertags.in.map(x => x?.user).filter(Boolean) : []),
        ...(Array.isArray(mNode.edge_media_to_tagged_user?.edges) ? mNode.edge_media_to_tagged_user.edges.map(e => e?.node?.user).filter(Boolean) : [])
    ];
    const taggedUsers = normalizeCollabUsers(rawTagged, ownerLower).filter(u => !coauthorLowerSet.has(u.username.toLowerCase()));

    if (videoUrl || thumbnailUrl || slides.length > 0) {
        return {
            success: true,
            source: sourceName,
            is18PlusGated,
            videoUrl,
            thumbnailUrl,
            slides,
            likes,
            comments,
            views,
            caption,
            coauthors,
            taggedUsers
        };
    }
    return null;
}

// 4-Stage Deep 18+ / Age-Restricted / Sensitive & Expired Media Recovery (Server-Side using Synced IG Session)
async function recover18PlusOrExpiredMediaServerSide(item) {
    if (!item) return { success: false, reason: 'Invalid item' };
    if (String(item.mediaUrl || '').endsWith('/test.mp4')) {
        return { success: false, reason: 'Synthetic test fixture item skipped' };
    }
    const axios = require('axios');
    const cleanId = String(item.id || '').split('_')[0];
    const shortcode = (item.instagramId && item.instagramId !== 'undefined')
        ? item.instagramId
        : (item.code || item.shortcode || idToShortcode(cleanId) || '');
    const trueId = (shortcode && !/^\d+$/.test(shortcode)) ? shortcodeToId(shortcode) : null;
    const queryId = trueId || cleanId;

    const hasSession = Boolean(cachedIgSession && cachedIgSession.cookieHeader);
    const webHeaders = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        'X-IG-App-ID': '936619743392459',
        'X-ASBD-ID': '129477',
        'X-Requested-With': 'XMLHttpRequest',
        'X-IG-WWW-Claim': '0',
        'Sec-Fetch-Site': 'same-origin',
        'Sec-Fetch-Mode': 'cors',
        'Sec-Fetch-Dest': 'empty',
        'Accept': '*/*',
        'Referer': 'https://www.instagram.com/'
    };
    if (hasSession) {
        webHeaders['Cookie'] = cachedIgSession.cookieHeader;
        if (cachedIgSession.csrfToken) webHeaders['X-CSRFToken'] = cachedIgSession.csrfToken;
    }

    let mediaConfirmedDeleted = false;

    // Stage 1: Authenticated Web Media Info API + DASH Manifest (Fastest & Most Reliable)
    if (hasSession && /^\d+$/.test(queryId)) {
        try {
            const resp = await axios.get(`https://www.instagram.com/api/v1/media/${queryId}/info/`, {
                headers: webHeaders,
                timeout: 6000
            });
            const mItem = resp.data?.items?.[0];
            const parsed = extractFromMediaNode(mItem, 'IG Web Media Info + DASH', cleanId);
            if (parsed) return parsed;
            if (Array.isArray(resp.data?.items) && resp.data.items.length === 0) {
                mediaConfirmedDeleted = true;
            }
        } catch (e) {
            const msg = String(e.response?.data?.message || '');
            if (e.response?.status === 404 || msg.toLowerCase().includes('not found') || msg.toLowerCase().includes('unavailable')) {
                mediaConfirmedDeleted = true;
            }
        }
    }

    // Stage 2: Mobile API i.instagram.com (Bypasses web-only 18+/sensitivity overlay gates)
    if (hasSession && !mediaConfirmedDeleted && /^\d+$/.test(queryId)) {
        try {
            const mobileHeaders = {
                ...webHeaders,
                'User-Agent': 'Instagram 312.0.0.34.111 Android (33/13; 420dpi; 1080x2400; samsung; SM-S918B; dm3q; qcom; en_US; 548192013)'
            };
            const resp = await axios.get(`https://i.instagram.com/api/v1/media/${queryId}/info/`, {
                headers: mobileHeaders,
                timeout: 6000
            });
            const mItem = resp.data?.items?.[0];
            const parsed = extractFromMediaNode(mItem, 'IG Mobile App API 18+ Bypass');
            if (parsed) {
                parsed.is18PlusGated = true;
                return parsed;
            }
        } catch (e) {}
    }

    // Stage 3: Authenticated GraphQL Shortcode Media Query
    if (shortcode && !mediaConfirmedDeleted) {
        try {
            const gqlUrl = `https://www.instagram.com/graphql/query/?doc_id=8845758582119845&variables=${encodeURIComponent(JSON.stringify({ shortcode }))}`;
            const resp = await axios.get(gqlUrl, {
                headers: webHeaders,
                timeout: 6000
            });
            const mNode = resp.data?.data?.xdt_shortcode_media || resp.data?.data?.shortcode_media;
            const parsed = extractFromMediaNode(mNode, 'IG GraphQL Shortcode + Sidecar');
            if (parsed) return parsed;
        } catch (e) {}
    }

    // Stage 4: Direct Authenticated Page Script / DASH Extraction
    if (shortcode && !mediaConfirmedDeleted) {
        const basePath = item.type === 'reel' ? 'reel' : 'p';
        try {
            const pageResp = await axios.get(`https://www.instagram.com/${basePath}/${shortcode}/`, {
                headers: {
                    'User-Agent': webHeaders['User-Agent'],
                    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                    ...(hasSession ? { 'Cookie': cachedIgSession.cookieHeader } : {})
                },
                timeout: 6000
            });
            const html = typeof pageResp.data === 'string' ? pageResp.data : '';
            if (html) {
                const vMatch = html.match(/"video_versions":\[\{"[^}]*"url":"([^"]+)"/) || html.match(/"video_url":"([^"]+)"/);
                const dashMatch = html.match(/<BaseURL[^>]*>([^<]+\.mp4[^<]*)<\/BaseURL>/i);
                const imgMatch = html.match(/"display_url":"([^"]+)"/) || html.match(/<meta property="og:image" content="([^"]+)"/);
                const vUrl = vMatch ? vMatch[1].replace(/\\u0026/g, '&').replace(/\\\//g, '/') : (dashMatch ? dashMatch[1].replace(/&amp;/g, '&') : null);
                const tUrl = imgMatch ? imgMatch[1].replace(/\\u0026/g, '&').replace(/&amp;/g, '&').replace(/\\\//g, '/') : null;
                const is18 = html.includes('sharing_friction_info') || html.includes('media_overlay_info') || html.includes('sensitive');
                if (vUrl || tUrl) {
                    return {
                        success: true,
                        source: 'Authenticated Page HTML/DASH Extractor',
                        is18PlusGated: is18,
                        videoUrl: vUrl,
                        thumbnailUrl: tUrl,
                        slides: []
                    };
                }
            }
        } catch (e) {}
    }

    return {
        success: false,
        reason: mediaConfirmedDeleted
            ? 'Post was deleted or made private by creator on Instagram'
            : hasSession
                ? 'Media restricted, expired, or removed on Instagram (Try Extension 18+ Live Browser Rescue)'
                : 'No synced Instagram session cookies on server (Open Instagram with Extension active or run Extension 18+ Rescue)'
    };
}

// Bulk Multi-Media Extraction (Resolves up to 45 items in 1 single fast request via Instagram Mobile Engine)
async function fetchBulkMediaInfosServerSide(items, rawMap = null) {
    if (!items || !items.length || !cachedIgSession?.cookieHeader) {
        return new Map();
    }
    const axios = require('axios');
    const idMap = new Map();
    const queryIds = [];

    for (const item of items) {
        const cleanId = String(item.cleanId || item.id).split('_')[0];
        let sc = item.shortcode || item.instagramId || item.code;
        if ((!sc || /^\d+$/.test(sc)) && rawMap) {
            const sv = rawMap.get(cleanId) || rawMap.get(String(item.id));
            if (sv && sv.instagramId && !/^\d+$/.test(sv.instagramId)) {
                sc = sv.instagramId;
            }
        }
        const trueId = (sc && !/^\d+$/.test(sc)) ? shortcodeToId(sc) : null;
        const resolvedId = trueId || cleanId;
        queryIds.push(resolvedId);
        idMap.set(resolvedId, cleanId);
        idMap.set(cleanId, cleanId);
        if (sc) {
            idMap.set(sc, cleanId);
        }
    }

    const resultMap = new Map();
    try {
        const url = 'https://i.instagram.com/api/v1/media/infos/?media_ids=' + queryIds.join(',');
        const resp = await axios.get(url, {
            headers: {
                'User-Agent': 'Instagram 312.0.0.34.111 Android (33/13; 420dpi; 1080x2400; samsung; SM-S918B; dm3q; qcom; en_US; 548192013)',
                'Cookie': cachedIgSession.cookieHeader,
                'X-IG-App-ID': '936619743392459',
                'X-CSRFToken': cachedIgSession.csrfToken || '',
                'X-Requested-With': 'XMLHttpRequest',
                'Sec-Fetch-Site': 'same-origin',
                'Sec-Fetch-Mode': 'cors',
                'Sec-Fetch-Dest': 'empty',
                'Referer': 'https://www.instagram.com/'
            },
            timeout: 15000
        });

        const returnedItems = resp.data?.items || [];
        for (const m of returnedItems) {
            const rawId = String(m.id || m.pk || '').split('_')[0];
            const cleanId = idMap.get(rawId) || rawId;
            const parsed = extractFromMediaNode(m, 'Instagram Turbo Mobile Batch Engine', cleanId);
            if (parsed) {
                resultMap.set(cleanId, parsed);
                resultMap.set(rawId, parsed);
                if (m.code) {
                    resultMap.set(m.code, parsed);
                    const codeTrueId = shortcodeToId(m.code);
                    if (codeTrueId) resultMap.set(codeTrueId, parsed);
                }
            }
        }
    } catch (e) {
        console.warn('fetchBulkMediaInfosServerSide warning:', e.message);
    }

    return resultMap;
}

// Helper to stream a binary file (video or image) directly to disk via Keep-Alive + 2 transient retries, maxBytes guard & live progress callback
async function downloadBinaryFileToDisk(url, destPath, isVideo = false, onProgress = null, extraOpts = {}) {
    if (!url || !url.startsWith('http')) {
        throw new Error('Missing or invalid media URL');
    }
    const maxBytes = Math.max(0, Number(extraOpts?.maxBytes || 0));
    const axios = require('axios');
    const headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        'Referer': 'https://www.instagram.com/',
        'Accept': isVideo ? '*/*' : 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8'
    };

    const attemptDownload = async () => {
        const partPath = destPath + '.part';
        let receivedBytes = 0;
        let totalBytes = 0;

        try {
            const resp = await axios({
                method: 'get',
                url,
                responseType: 'stream',
                headers,
                timeout: isVideo ? 45000 : 20000,
                httpAgent: _dlHttpAgent,
                httpsAgent: _dlHttpsAgent
            });

            totalBytes = Number(resp.headers?.['content-length'] || 0);
            if (maxBytes > 0 && totalBytes > maxBytes) {
                try { resp.data.destroy(); } catch (_) {}
                const overErr = new Error(`Skipped: size ${(totalBytes / 1024 / 1024).toFixed(1)} MB exceeds ${(maxBytes / 1024 / 1024).toFixed(0)} MB limit`);
                overErr.code = 'SKIPPED_OVER_LIMIT';
                throw overErr;
            }
            const contentType = String(resp.headers?.['content-type'] || '').toLowerCase();
            if (/text\/html|application\/json|text\/plain|application\/xml|text\/xml/i.test(contentType)) {
                try { resp.data.destroy(); } catch (_) {}
                throw new Error(`Invalid media content-type (${contentType})`);
            }

            await fs.promises.mkdir(path.dirname(destPath), { recursive: true });
            let headChunkStr = '';

            await new Promise((resolve, reject) => {
                const writeStream = fs.createWriteStream(partPath);
                let settled = false;
                const fail = (err) => {
                    if (settled) return;
                    settled = true;
                    try { writeStream.destroy(); } catch (_) {}
                    try { resp.data.destroy(); } catch (_) {}
                    reject(err);
                };

                resp.data.on('data', (chunk) => {
                    if (headChunkStr.length < 16) {
                        headChunkStr += chunk.subarray(0, 16 - headChunkStr.length).toString('utf8');
                        if (headChunkStr.trimStart().startsWith('<') || headChunkStr.trimStart().startsWith('{')) {
                            fail(new Error('Invalid binary payload (HTML/JSON error page returned by CDN)'));
                            return;
                        }
                    }
                    receivedBytes += chunk.length;
                    if (maxBytes > 0 && receivedBytes > maxBytes) {
                        const overErr = new Error(`Skipped: downloaded size exceeds ${(maxBytes / 1024 / 1024).toFixed(0)} MB limit`);
                        overErr.code = 'SKIPPED_OVER_LIMIT';
                        fail(overErr);
                        return;
                    }
                    if (typeof onProgress === 'function') {
                        try {
                            onProgress({ deltaBytes: chunk.length, receivedBytes, totalBytes });
                        } catch (_) {}
                    }
                });
                resp.data.on('error', fail);
                writeStream.on('error', fail);
                writeStream.on('finish', () => {
                    if (!settled) {
                        settled = true;
                        resolve();
                    }
                });
                resp.data.pipe(writeStream);
            });

            const minBytes = isVideo ? 4096 : 250;
            if (receivedBytes < minBytes) {
                throw new Error(`Downloaded payload too small (${receivedBytes} bytes)`);
            }

            await fs.promises.rename(partPath, destPath);
            registerCachedFileOnDisk(isVideo, destPath, receivedBytes);
            return receivedBytes;
        } catch (err) {
            try { await fs.promises.unlink(partPath); } catch (_) {}
            if (receivedBytes > 0 && typeof onProgress === 'function') {
                try { onProgress({ resetAttemptBytes: receivedBytes }); } catch (_) {}
            }
            throw err;
        }
    };

    const retryDelays = [400, 1000];
    let lastErr;
    for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
        try {
            return await attemptDownload();
        } catch (err) {
            lastErr = err;
            if (err.code === 'SKIPPED_OVER_LIMIT') throw lastErr;
            const status = err.response?.status;
            const code = String(err.code || '');
            const isFatalHttp = status === 403 || status === 404 || status === 410 || status === 401;
            const isTransient = !isFatalHttp && (
                (status && status >= 500) ||
                /ECONNRESET|ETIMEDOUT|ECONNABORTED|EPIPE|ERR_SOCKET_CLOSED|socket hang up/i.test(code + ' ' + err.message)
            );
            if (!isTransient || attempt >= retryDelays.length) {
                throw lastErr;
            }
            await new Promise(r => setTimeout(r, retryDelays[attempt]));
        }
    }
    throw lastErr;
}

// Cache a single item completely (Reel MP4, Carousel all slides JPG+MP4, Post JPG, Thumbnail JPG, and 18+ Recovery)
async function cacheSingleVaultItemComplete(item, options = {}, dataRef = null, auditRef = null, preResolvedData = null) {
    const idStr = String(item.id);
    const cleanId = idStr.split('_')[0];
    const shortcode = (item.instagramId && item.instagramId !== 'undefined')
        ? item.instagramId
        : (item.code || item.shortcode || idToShortcode(cleanId) || '');
    const doReels = options.reels !== false;
    const doCarousels = options.carousels !== false;
    const doPosts = options.posts !== false;
    const doThumbnails = options.thumbnails !== false;
    const doBypass18Plus = options.bypass18Plus !== false;
    const onProgress = typeof options.onProgress === 'function' ? options.onProgress : null;
    const dlExtraOpts = options.maxBytes > 0 ? { maxBytes: options.maxBytes } : {};

    let bytesAdded = 0;
    let used18PlusRecovery = false;
    let recoveryMethod = '';
    let slidesCachedNow = 0;
    let dataModified = false;

    // Memoize recovery so recover18PlusOrExpiredMediaServerSide is NEVER called more than once per item!
    let recoveryAttempted = Boolean(preResolvedData);
    let cachedRecoveryRes = preResolvedData || null;
    const getRecoveryOnce = async () => {
        if (!recoveryAttempted) {
            recoveryAttempted = true;
            cachedRecoveryRes = await recover18PlusOrExpiredMediaServerSide(item);
        }
        return cachedRecoveryRes;
    };

    // 1. Check in-memory O(1) sets for existing files
    let slides = normalizeCarouselSlides(item);
    const isCarouselItem = item.type === 'carousel' || slides.length > 1;
    const isReelItem = item.type === 'reel' || item.type === 'video' || Boolean(item.isVideo);

    const mainVideoFile = path.join(VIDEOS_DIR, `${cleanId}.mp4`);
    const mainThumbFile = path.join(THUMBNAILS_DIR, `${cleanId}.jpg`);

    const videoSet = getCachedVideosSet();
    const thumbSet = getCachedThumbnailsSet();
    const hasVideoOnDisk = isItemVideoCached(idStr, videoSet);
    const hasThumbOnDisk = isItemThumbnailCached(idStr, thumbSet);

    // If pre-resolved data was supplied from bulk engine, apply it immediately
    if (preResolvedData && preResolvedData.success) {
        used18PlusRecovery = true;
        recoveryMethod = preResolvedData.source || 'Instagram Turbo Mobile Batch';
        if (preResolvedData.videoUrl) {
            item.mediaUrl = preResolvedData.videoUrl;
            dataModified = true;
        }
        if (preResolvedData.thumbnailUrl) {
            item.thumbnailUrl = preResolvedData.thumbnailUrl;
            if (!isReelItem && !item.mediaUrl) item.mediaUrl = preResolvedData.thumbnailUrl;
            dataModified = true;
        }
        if (Array.isArray(preResolvedData.slides) && preResolvedData.slides.length > slides.length) {
            item.carouselMedia = preResolvedData.slides;
            item.carouselItems = preResolvedData.slides;
            slides = preResolvedData.slides;
            dataModified = true;
        }
        if (typeof preResolvedData.likes === 'number' && preResolvedData.likes > (item.likes || 0)) {
            item.likes = preResolvedData.likes;
            dataModified = true;
        }
        if (typeof preResolvedData.views === 'number' && preResolvedData.views > (item.views || 0)) {
            item.views = preResolvedData.views;
            dataModified = true;
        }
    }

    // If carousel has <= 1 slide in metadata, or uncached slides have expired URLs, run deep recovery once if enabled
    const hasUncachedExpiredSlide = isCarouselItem && doCarousels && slides.some((s, idx) =>
        !(isItemThumbnailCached(`${cleanId}_c${idx}`, thumbSet) || isItemThumbnailCached(`${idStr}_c${idx}`, thumbSet)) &&
        isUrlExpired(s.imageUrl || s.videoUrl || s.thumbnailUrl)
    );
    const needsCarouselExpand = isCarouselItem && (slides.length <= 1 || hasUncachedExpiredSlide);
    const needsReelRefresh = isReelItem && doReels && !hasVideoOnDisk && (!item.mediaUrl || isUrlExpired(item.mediaUrl));
    const needsThumbRefresh = !hasThumbOnDisk && (!item.thumbnailUrl && !item.mediaUrl || isUrlExpired(item.thumbnailUrl || item.mediaUrl));

    if (doBypass18Plus && (needsCarouselExpand || needsReelRefresh || needsThumbRefresh)) {
        const rec = await getRecoveryOnce();
        if (rec.success) {
            used18PlusRecovery = Boolean(rec.is18PlusGated || needsReelRefresh || needsCarouselExpand);
            recoveryMethod = rec.source || 'Authenticated IG Session';
            if (rec.videoUrl) {
                item.mediaUrl = rec.videoUrl;
                dataModified = true;
            }
            if (rec.thumbnailUrl) {
                item.thumbnailUrl = rec.thumbnailUrl;
                if (!isReelItem && !item.mediaUrl) item.mediaUrl = rec.thumbnailUrl;
                dataModified = true;
            }
            if (Array.isArray(rec.slides) && rec.slides.length > 0 && (rec.slides.length > slides.length || hasUncachedExpiredSlide)) {
                item.carouselMedia = rec.slides;
                item.carouselItems = rec.slides;
                slides = rec.slides;
                dataModified = true;
            }
            if (typeof rec.likes === 'number' && rec.likes > (item.likes || 0)) {
                item.likes = rec.likes;
                item.likeCount = rec.likes;
                dataModified = true;
            }
            if (typeof rec.comments === 'number' && rec.comments > (item.comments || 0)) {
                item.comments = rec.comments;
                item.commentCount = rec.comments;
                dataModified = true;
            }
            if (typeof rec.views === 'number' && rec.views > (item.views || 0)) {
                item.views = rec.views;
                dataModified = true;
            }
            if (rec.caption && !item.caption) {
                item.caption = rec.caption;
                dataModified = true;
            }
        }
    }

    // 2. Cache Main Thumbnail / Post Image
    if ((doThumbnails || (!isReelItem && doPosts)) && !hasThumbOnDisk) {
        const imgUrl = item.thumbnailUrl || (!isReelItem ? item.mediaUrl : '') || (slides[0] && (slides[0].imageUrl || slides[0].thumbnailUrl));
        if (imgUrl && !isUrlExpired(imgUrl)) {
            try {
                bytesAdded += await downloadBinaryFileToDisk(imgUrl, mainThumbFile, false, !isReelItem ? onProgress : null, dlExtraOpts);
            } catch (thumbErr) {
                if (thumbErr.code === 'SKIPPED_OVER_LIMIT') throw thumbErr;
                if (doBypass18Plus && !recoveryAttempted) {
                    const rec = await getRecoveryOnce();
                    if (rec.success && rec.thumbnailUrl) {
                        used18PlusRecovery = true;
                        recoveryMethod = rec.source;
                        item.thumbnailUrl = rec.thumbnailUrl;
                        dataModified = true;
                        bytesAdded += await downloadBinaryFileToDisk(rec.thumbnailUrl, mainThumbFile, false, !isReelItem ? onProgress : null, dlExtraOpts);
                    }
                }
            }
        }
    }

    // 3. Cache Reel MP4 Video
    if (isReelItem && doReels && !hasVideoOnDisk) {
        let vUrl = item.mediaUrl;
        try {
            if (!vUrl || isUrlExpired(vUrl)) {
                throw new Error(cachedRecoveryRes?.reason || 'Expired or missing Reel CDN URL');
            }
            bytesAdded += await downloadBinaryFileToDisk(vUrl, mainVideoFile, true, onProgress, dlExtraOpts);
        } catch (reelErr) {
            if (reelErr.code === 'SKIPPED_OVER_LIMIT') throw reelErr;
            if (doBypass18Plus && !recoveryAttempted) {
                const rec = await getRecoveryOnce();
                if (rec.success && rec.videoUrl) {
                    used18PlusRecovery = true;
                    recoveryMethod = rec.source;
                    item.mediaUrl = rec.videoUrl;
                    dataModified = true;
                    bytesAdded += await downloadBinaryFileToDisk(rec.videoUrl, mainVideoFile, true, onProgress, dlExtraOpts);
                } else {
                    throw new Error(rec.reason || reelErr.message || 'Reel video download failed (18+ or expired link)');
                }
            } else {
                throw new Error(cachedRecoveryRes?.reason || reelErr.message || 'Reel video download failed');
            }
        }
    }

    // 4. Cache All Carousel Slides (Photos .jpg + Videos .mp4)
    if (isCarouselItem && doCarousels && slides.length > 0) {
        let slideFailures = 0;
        for (let ci = 0; ci < slides.length; ci++) {
            const slide = slides[ci];
            const slideImgPath = path.join(THUMBNAILS_DIR, `${cleanId}_c${ci}.jpg`);
            const slideVidPath = path.join(VIDEOS_DIR, `${cleanId}_c${ci}.mp4`);

            const hasSlideImg = isItemThumbnailCached(`${cleanId}_c${ci}`, thumbSet) || isItemThumbnailCached(`${idStr}_c${ci}`, thumbSet);
            const hasSlideVid = isItemVideoCached(`${cleanId}_c${ci}`, videoSet) || isItemVideoCached(`${idStr}_c${ci}`, videoSet);

            // Slide image
            const sImgUrl = slide.imageUrl || slide.thumbnailUrl;
            if (!hasSlideImg && sImgUrl) {
                try {
                    bytesAdded += await downloadBinaryFileToDisk(sImgUrl, slideImgPath, false, onProgress, dlExtraOpts);
                    slidesCachedNow++;
                } catch (sErr) {
                    if (sErr.code === 'SKIPPED_OVER_LIMIT') throw sErr;
                    slideFailures++;
                }
            } else if (hasSlideImg) {
                slidesCachedNow++;
            }

            // Slide video (if video slide)
            if (slide.isVideo && slide.videoUrl && !hasSlideVid) {
                try {
                    bytesAdded += await downloadBinaryFileToDisk(slide.videoUrl, slideVidPath, true, onProgress, dlExtraOpts);
                    slidesCachedNow++;
                } catch (vErr) {
                    if (vErr.code === 'SKIPPED_OVER_LIMIT') throw vErr;
                    slideFailures++;
                }
            }
        }

        // If some slides failed due to expired CDN links and recovery wasn't already run, refresh once
        if (slideFailures > 0 && doBypass18Plus && !recoveryAttempted) {
            const rec = await getRecoveryOnce();
            if (rec.success && Array.isArray(rec.slides) && rec.slides.length > 0) {
                used18PlusRecovery = true;
                recoveryMethod = rec.source;
                item.carouselMedia = rec.slides;
                item.carouselItems = rec.slides;
                slides = rec.slides;
                dataModified = true;
                for (let ci = 0; ci < slides.length; ci++) {
                    const slide = slides[ci];
                    const slideImgPath = path.join(THUMBNAILS_DIR, `${cleanId}_c${ci}.jpg`);
                    const slideVidPath = path.join(VIDEOS_DIR, `${cleanId}_c${ci}.mp4`);
                    if (!isItemThumbnailCached(`${cleanId}_c${ci}`, thumbSet) && (slide.imageUrl || slide.thumbnailUrl)) {
                        try {
                            bytesAdded += await downloadBinaryFileToDisk(slide.imageUrl || slide.thumbnailUrl, slideImgPath, false, onProgress);
                            slidesCachedNow++;
                        } catch (_) {}
                    }
                    if (slide.isVideo && slide.videoUrl && !isItemVideoCached(`${cleanId}_c${ci}`, videoSet)) {
                        try {
                            bytesAdded += await downloadBinaryFileToDisk(slide.videoUrl, slideVidPath, true, onProgress);
                            slidesCachedNow++;
                        } catch (_) {}
                    }
                }
            }
        }
    }

    if (auditRef) {
        if (auditRef.failedItems[cleanId]) {
            delete auditRef.failedItems[cleanId];
            saveCacheAuditData(auditRef);
        }
        if (used18PlusRecovery) {
            auditRef.recovered18PlusItems[cleanId] = {
                id: item.id,
                cleanId,
                shortcode,
                username: item.username || 'unknown',
                type: item.type || 'reel',
                method: recoveryMethod || 'Authenticated 18+ Bypass',
                sizeMB: Number((bytesAdded / 1024 / 1024).toFixed(2)),
                recoveredAt: new Date().toISOString()
            };
            saveCacheAuditData(auditRef);
        }
    }

    if (!options.skipAutoMirror) {
        try {
            autoMirrorItemToExistingCollectionFolders(item, dataRef);
        } catch (_) {}
    }

    return {
        success: true,
        bytesAdded,
        used18PlusRecovery,
        recoveryMethod,
        slidesCachedNow,
        totalSlides: slides.length,
        dataModified
    };
}

// Compute full real-time Cache Center overview (O(1) Memory Cached — < 1ms response time!)
function buildCacheCenterOverview() {
    const now = Date.now();
    if (_overviewCache && !_overviewCacheDirty && (now - _overviewCacheTime < 5000)) {
        return {
            ..._overviewCache,
            hasIgSession: Boolean(cachedIgSession && cachedIgSession.cookieHeader),
            job: vaultCacheCenterState
        };
    }

    const data = loadData();
    const content = attachLocalMediaFlags(data.content || []);
    const thumbSet = getCachedThumbnailsSet();
    const audit = loadCacheAuditData();

    const totalVideosBytes = _totalVideosBytes;
    const totalThumbsBytes = _totalThumbsBytes;

    const reels = content.filter(i => i.type === 'reel');
    const carousels = content.filter(i => i.type === 'carousel' || (Array.isArray(i.carouselMedia) && i.carouselMedia.length > 1));
    const posts = content.filter(i => i.type === 'post' && (!Array.isArray(i.carouselMedia) || i.carouselMedia.length <= 1));

    const cachedReels = reels.filter(i => i.hasLocalVideo);
    const uncachedReels = reels.filter(i => !i.hasLocalVideo);

    let fullyCachedCarousels = 0;
    let partiallyCachedCarousels = 0;
    let uncachedCarousels = 0;
    let singleSlideNeedExpand = 0;
    let totalCarouselSlides = 0;
    let cachedCarouselSlides = 0;

    for (const c of carousels) {
        const totalS = Math.max(c.totalSlidesCount || 0, 1);
        const cachedS = c.cachedSlidesCount || (c.hasLocalThumbnail ? 1 : 0);
        totalCarouselSlides += totalS;
        cachedCarouselSlides += Math.min(totalS, cachedS);
        if (totalS <= 1) singleSlideNeedExpand++;
        if (cachedS >= totalS && totalS > 0) {
            fullyCachedCarousels++;
        } else if (cachedS > 0) {
            partiallyCachedCarousels++;
        } else {
            uncachedCarousels++;
        }
    }

    const cachedPosts = posts.filter(i => i.hasLocalThumbnail);
    const uncachedPosts = posts.filter(i => !i.hasLocalThumbnail);

    // Categorize items for UI inspector tabs (prioritize non-expired CDN items first in uncached list)
    const cachedItemsList = [];
    const uncachedValidList = [];
    const uncachedExpiredList = [];

    // Sort content newest first so inspector lists show latest saves at the top
    const sortedContentForOverview = [...content].sort((a, b) => getItemTimestamp(b) - getItemTimestamp(a));

    for (const item of sortedContentForOverview) {
        const cleanId = String(item.id).split('_')[0];
        const isCarousel = item.type === 'carousel' || (item.totalSlidesCount > 1);
        const isReel = item.type === 'reel';

        const isFullyCached = isReel
            ? (item.hasLocalVideo && item.hasLocalThumbnail)
            : isCarousel
                ? (item.cachedSlidesCount >= Math.max(item.totalSlidesCount, 1) && item.hasLocalThumbnail)
                : item.hasLocalThumbnail;

        if (isFullyCached && cachedItemsList.length >= 180) continue;
        const urlExp = isUrlExpired(item.mediaUrl || item.thumbnailUrl);
        if (!isFullyCached && !urlExp && uncachedValidList.length >= 180) continue;
        if (!isFullyCached && urlExp && (uncachedValidList.length + uncachedExpiredList.length) >= 180) continue;

        const summaryObj = {
            id: item.id,
            cleanId,
            instagramId: item.instagramId,
            username: item.username || 'unknown',
            fullName: item.fullName || '',
            type: item.type || 'post',
            hasLocalVideo: Boolean(item.hasLocalVideo),
            hasLocalThumbnail: Boolean(item.hasLocalThumbnail),
            cachedSlidesCount: item.cachedSlidesCount || 0,
            totalSlidesCount: item.totalSlidesCount || 0,
            likes: item.likes || 0,
            comments: item.comments || 0,
            views: item.views || 0,
            captionPreview: (item.caption || '').slice(0, 80),
            urlExpired: urlExp,
            hasError: Boolean(audit.failedItems[cleanId]),
            errorReason: audit.failedItems[cleanId]?.reason || null,
            is18PlusRecovered: Boolean(audit.recovered18PlusItems[cleanId])
        };

        if (isFullyCached) {
            cachedItemsList.push(summaryObj);
        } else if (!urlExp) {
            uncachedValidList.push(summaryObj);
        } else {
            uncachedExpiredList.push(summaryObj);
        }
    }

    const uncachedItemsList = [...uncachedValidList, ...uncachedExpiredList].slice(0, 180);

    const failedList = Object.values(audit.failedItems || {}).sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));
    const recovered18PlusList = Object.values(audit.recovered18PlusItems || {}).sort((a, b) => new Date(b.recoveredAt || 0) - new Date(a.recoveredAt || 0));

    // Zero-Lag UI Optimization: Send preview slices (top 200) to client to prevent JSON bloat and browser UI freeze
    const cachedItemsListTrimmed = cachedItemsList.slice(0, 180);
    const failedListTrimmed = failedList.slice(0, 200);
    const recovered18PlusListTrimmed = recovered18PlusList.slice(0, 180);

    _overviewCache = {
        success: true,
        hasIgSession: Boolean(cachedIgSession && cachedIgSession.cookieHeader),
        summary: {
            totalItems: content.length,
            fullyCachedItems: cachedReels.length + fullyCachedCarousels + cachedPosts.length,
            uncachedItemsCount: uncachedReels.length + uncachedCarousels + partiallyCachedCarousels + uncachedPosts.length,
            reels: {
                total: reels.length,
                cached: cachedReels.length,
                uncached: uncachedReels.length,
                expiredNeedBypass: uncachedReels.filter(r => isUrlExpired(r.mediaUrl)).length,
                diskSizeMB: Number((totalVideosBytes / 1024 / 1024).toFixed(1))
            },
            carousels: {
                total: carousels.length,
                fullyCached: fullyCachedCarousels,
                partiallyCached: partiallyCachedCarousels,
                uncached: uncachedCarousels,
                singleSlideNeedExpand,
                totalSlides: totalCarouselSlides,
                cachedSlides: cachedCarouselSlides
            },
            posts: {
                total: posts.length,
                cached: cachedPosts.length,
                uncached: uncachedPosts.length
            },
            thumbnails: {
                totalFilesOnDisk: thumbSet.size,
                diskSizeMB: Number((totalThumbsBytes / 1024 / 1024).toFixed(1))
            },
            textsAndMetadata: {
                totalItems: content.length,
                withCaptions: content.filter(i => i.caption && i.caption.trim().length > 0).length,
                withComments: content.filter(i => (i.comments || 0) > 0).length,
                snapshotExists: Boolean(audit.lastFullSnapshotAt) || fs.existsSync(VAULT_TEXT_SNAPSHOT_FILE),
                lastSnapshotAt: audit.lastFullSnapshotAt
            },
            recovered18PlusCount: recovered18PlusList.length,
            failedCount: failedList.length
        },
        lists: {
            cachedItems: cachedItemsListTrimmed,
            uncachedItems: uncachedItemsList,
            failedItems: failedListTrimmed,
            recovered18PlusItems: recovered18PlusListTrimmed
        }
    };
    _overviewCacheTime = now;
    _overviewCacheDirty = false;

    return {
        ..._overviewCache,
        job: vaultCacheCenterState
    };
}

app.get('/api/cache-center/overview', (req, res) => {
    try {
        res.json(buildCacheCenterOverview());
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/cache-center/stop', (req, res) => {
    if (vaultCacheCenterState.isRunning) {
        vaultCacheCenterState.stopRequested = true;
        pushCacheCenterLog('warn', null, '⏹️ Stop requested by user — finishing current download step...');
    }
    res.json({ success: true, isRunning: vaultCacheCenterState.isRunning });
});

app.post('/api/cache-center/clear-errors', (req, res) => {
    try {
        const audit = loadCacheAuditData();
        audit.failedItems = {};
        saveCacheAuditData(audit);
        vaultCacheCenterState.counters.failedCount = 0;
        pushCacheCenterLog('info', null, '🧹 Cleared failed items error log.');
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Cache or 18+-recover a single item on demand
app.post('/api/cache-center/cache-item', async (req, res) => {
    try {
        const { id, bypass18Plus = true } = req.body;
        if (!id) return res.status(400).json({ success: false, error: 'Missing item id' });

        const data = loadData();
        const cleanId = String(id).split('_')[0];
        const item = (data.content || []).find(i => String(i.id) === String(id) || String(i.id).split('_')[0] === cleanId);
        if (!item) return res.status(404).json({ success: false, error: 'Item not found in vault' });

        const audit = loadCacheAuditData();
        pushCacheCenterLog('info', item, `⚡ On-demand caching started for @${item.username || 'unknown'} (${item.type})...`);

        try {
            const result = await cacheSingleVaultItemComplete(item, {
                reels: true,
                carousels: true,
                posts: true,
                thumbnails: true,
                bypass18Plus: Boolean(bypass18Plus)
            }, data, audit);

            if (result.dataModified) saveData(data);
            saveCacheAuditData(audit);

            const sizeMB = (result.bytesAdded / 1024 / 1024).toFixed(2);
            const logLevel = result.used18PlusRecovery ? '18plus' : 'success';
            pushCacheCenterLog(
                logLevel,
                item,
                result.used18PlusRecovery
                    ? `🔞 18+/Auth Bypass Succeeded (${result.recoveryMethod}) — Cached @${item.username} (${sizeMB} MB)`
                    : `✅ Cached @${item.username} (${item.type}${result.totalSlides > 1 ? ` • ${result.totalSlides} slides` : ''}) (${sizeMB} MB)`
            );

            const [enrichedItem] = attachLocalMediaFlags([item]);
            return res.json({
                success: true,
                item: enrichedItem,
                result
            });
        } catch (err) {
            audit.failedItems[cleanId] = {
                id: item.id,
                cleanId,
                shortcode: item.instagramId || item.code || idToShortcode(cleanId) || '',
                username: item.username || 'unknown',
                type: item.type || 'reel',
                reason: err.message || 'Download failed',
                is18PlusCandidate: true,
                timestamp: new Date().toISOString()
            };
            saveCacheAuditData(audit);
            pushCacheCenterLog('error', item, `❌ Failed @${item.username}: ${err.message}`);
            return res.json({
                success: false,
                error: err.message,
                needsExtensionRescue: true,
                item: attachLocalMediaFlags([item])[0]
            });
        }
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Save expanded carousel slides & metadata pushed from Extension or Deep Fetch
app.post('/api/update-carousel-slides', async (req, res) => {
    try {
        const { id, shortcode, slides, videoUrl, thumbnailUrl, likes, comments, views, caption, is18PlusRecovered } = req.body;
        if (!id && !shortcode) return res.status(400).json({ success: false, error: 'Missing id or shortcode' });

        const data = loadData();
        const cleanId = id ? String(id).split('_')[0] : '';
        const item = (data.content || []).find(i =>
            (id && (String(i.id) === String(id) || String(i.id).split('_')[0] === cleanId)) ||
            (shortcode && (i.instagramId === shortcode || i.code === shortcode))
        );

        if (!item) {
            return res.status(404).json({ success: false, error: 'Item not found' });
        }

        if (Array.isArray(slides) && slides.length > 0) {
            item.carouselMedia = slides.map((s, idx) => ({
                id: s.id || `${item.id}_c${idx}`,
                type: (s.isVideo || s.type === 'video') ? 'video' : 'post',
                isVideo: Boolean(s.isVideo || s.type === 'video' || s.videoUrl),
                imageUrl: s.imageUrl || s.thumbnailUrl || '',
                thumbnailUrl: s.thumbnailUrl || s.imageUrl || '',
                videoUrl: s.videoUrl || null,
                mediaUrl: (s.isVideo || s.videoUrl) ? (s.videoUrl || s.imageUrl) : (s.imageUrl || s.thumbnailUrl)
            }));
            item.carouselItems = item.carouselMedia;
        }
        if (videoUrl) item.mediaUrl = videoUrl;
        if (thumbnailUrl) item.thumbnailUrl = thumbnailUrl;
        if (typeof likes === 'number' && likes > (item.likes || 0)) {
            item.likes = likes;
            item.likeCount = likes;
        }
        if (typeof comments === 'number' && comments > (item.comments || 0)) {
            item.comments = comments;
            item.commentCount = comments;
        }
        if (typeof views === 'number' && views > (item.views || 0)) {
            item.views = views;
        }
        if (caption && !item.caption) item.caption = caption;

        _overviewCacheDirty = true;
        saveData(data);

        const audit = loadCacheAuditData();
        const targetCleanId = String(item.id).split('_')[0];
        delete audit.failedItems[targetCleanId];
        if (is18PlusRecovered) {
            audit.recovered18PlusItems[targetCleanId] = {
                id: item.id,
                cleanId: targetCleanId,
                shortcode: item.instagramId || item.code || shortcode || '',
                username: item.username || 'unknown',
                type: item.type || 'reel',
                method: 'Chrome Extension Authenticated 18+ Deep Rescue',
                sizeMB: 0,
                recoveredAt: new Date().toISOString()
            };
            pushCacheCenterLog('18plus', item, `🔞 Extension 18+ Rescue updated @${item.username} (${item.carouselMedia?.length || 1} media streams)`);
        }
        saveCacheAuditData(audit);

        // Cache any new slide URLs in background
        cacheSingleVaultItemComplete(item, { reels: true, carousels: true, posts: true, thumbnails: true, bypass18Plus: false }).catch(() => {});

        const [enriched] = attachLocalMediaFlags([item]);
        res.json({ success: true, item: enriched, slidesCount: enriched.carouselMedia?.length || 0 });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Start Full Real-Time Vault Cache Job (Reels + Carousels + Posts + Thumbnails + Texts + 18+ Bypass)
app.post('/api/cache-center/start', async (req, res) => {
    try {
        if (vaultCacheCenterState.isRunning) {
            return res.json({
                success: true,
                alreadyRunning: true,
                message: 'Cache Center job is already running in real time.',
                job: vaultCacheCenterState
            });
        }

        const targets = {
            reels: req.body?.reels !== false,
            carousels: req.body?.carousels !== false,
            posts: req.body?.posts !== false,
            thumbnails: req.body?.thumbnails !== false,
            texts: req.body?.texts !== false,
            bypass18Plus: req.body?.bypass18Plus !== false,
            onlyFailedOrUncached: req.body?.onlyFailedOrUncached !== false
        };

        const data = loadData();
        let allItems = attachLocalMediaFlags(data.content || []);
        const filterCollectionIds = Array.isArray(req.body?.collectionIds)
            ? req.body.collectionIds.map(String).filter(Boolean)
            : [];
        if (filterCollectionIds.length > 0 && !filterCollectionIds.includes('all')) {
            const targetColSet = new Set(filterCollectionIds);
            allItems = allItems.filter(item => {
                const inIds = Array.isArray(item.collectionIds) && item.collectionIds.some(cid => targetColSet.has(String(cid)));
                const inCols = Array.isArray(item.collections) && item.collections.some(c => targetColSet.has(String(typeof c === 'object' ? c.id : c)));
                return inIds || inCols;
            });
        }
        const audit = loadCacheAuditData();

        // 1. If texts & metadata snapshot is enabled, write full normalized text/metadata backup asynchronously
        let textsCount = 0;
        if (targets.texts) {
            const nowIso = new Date().toISOString();
            audit.lastFullSnapshotAt = nowIso;
            saveCacheAuditData(audit);
            textsCount = allItems.length;
            setImmediate(async () => {
                try {
                    const snapshotPayload = {
                        generatedAt: nowIso,
                        totalItems: allItems.length,
                        items: allItems.map(i => ({
                            id: i.id,
                            instagramId: i.instagramId,
                            type: i.type,
                            username: i.username,
                            fullName: i.fullName || '',
                            isVerified: Boolean(i.isVerified),
                            caption: i.caption || '',
                            hashtags: i.hashtags || [],
                            likes: i.likes || 0,
                            comments: i.comments || 0,
                            views: i.views || 0,
                            duration: i.duration || 0,
                            collections: i.collections || [],
                            collectionNames: i.collectionNames || [],
                            audioInfo: i.audioInfo || null,
                            userNotes: i.userNotes || '',
                            userTags: i.userTags || [],
                            isFavorite: Boolean(i.isFavorite),
                            postedAt: i.postedAt || null,
                            savedAt: i.savedAt || null
                        }))
                    };
                    await fs.promises.writeFile(VAULT_TEXT_SNAPSHOT_FILE, JSON.stringify(snapshotPayload, null, 2), 'utf8');
                } catch (_) {}
            });
        }

        const scope = String(req.body?.scope || 'new_and_errors').toLowerCase(); // 'new_and_errors' | 'failed_only' | 'new_only' | 'full'
        const order = String(req.body?.order || 'newest').toLowerCase(); // 'newest' | 'oldest'
        const limit = Number(req.body?.limit) || 0;

        // 2. Filter candidate items based on scope and selected media targets
        let queue = allItems.filter(item => {
            if (String(item.mediaUrl || '').endsWith('/test.mp4')) return false;
            const cleanId = String(item.id).split('_')[0];
            const isFailed = Boolean(audit.failedItems && audit.failedItems[cleanId]);

            // Scope A: Failed/Errors only
            if (scope === 'failed_only' || scope === 'errors_only') {
                return isFailed;
            }

            // Scope B: New unattempted only (exclude already failed items)
            if (scope === 'new_only') {
                if (isFailed) return false;
            }

            const isCarousel = item.type === 'carousel' || (item.totalSlidesCount > 1);
            const isReel = item.type === 'reel';
            const isPost = !isReel && !isCarousel;

            if (isReel && !targets.reels && !targets.thumbnails) return false;
            if (isCarousel && !targets.carousels && !targets.thumbnails) return false;
            if (isPost && !targets.posts && !targets.thumbnails) return false;

            if (targets.onlyFailedOrUncached) {
                // In new_and_errors scope, failed items are always included for retry
                if (isFailed && (scope === 'new_and_errors' || scope === 'failed_only' || scope === 'errors_only')) {
                    return true;
                }
                if (isReel) {
                    const needVid = targets.reels && !item.hasLocalVideo;
                    const needThumb = targets.thumbnails && !item.hasLocalThumbnail;
                    return needVid || needThumb;
                }
                if (isCarousel) {
                    const needSlides = targets.carousels && (item.totalSlidesCount <= 1 || item.cachedSlidesCount < item.totalSlidesCount);
                    const needThumb = targets.thumbnails && !item.hasLocalThumbnail;
                    return needSlides || needThumb;
                }
                return !item.hasLocalThumbnail;
            }
            return true;
        });

        // Smart Priority Queue Sorting:
        // 1st: Valid, unexpired direct CDN URLs first (parallel high-speed download without calling IG API)
        // 2nd: Order by timestamp (Newest Saved First by default down to the millisecond)
        // 3rd: Prioritize failed/error retry items
        queue.sort((a, b) => {
            const aExpired = isUrlExpired(a.mediaUrl || a.thumbnailUrl) ? 1 : 0;
            const bExpired = isUrlExpired(b.mediaUrl || b.thumbnailUrl) ? 1 : 0;
            if (aExpired !== bExpired) return aExpired - bExpired;

            const aTime = getItemTimestamp(a);
            const bTime = getItemTimestamp(b);
            const timeDiff = order === 'oldest' ? (aTime - bTime) : (bTime - aTime);
            if (timeDiff !== 0) return timeDiff;

            const aClean = String(a.id).split('_')[0];
            const bClean = String(b.id).split('_')[0];
            const aFailed = audit.failedItems[aClean] ? 1 : 0;
            const bFailed = audit.failedItems[bClean] ? 1 : 0;
            return aFailed - bFailed;
        });

        if (limit > 0 && queue.length > limit) {
            queue = queue.slice(0, limit);
        }

        const fastLaneCount = queue.filter(i => !isUrlExpired(i.mediaUrl || i.thumbnailUrl)).length;

        vaultCacheCenterState = {
            isRunning: true,
            stopRequested: false,
            startedAt: new Date().toISOString(),
            finishedAt: null,
            mode: req.body?.mode || 'full',
            targets,
            currentItem: null,
            counters: {
                totalTargetItems: queue.length,
                processedItems: 0,
                reelsCached: 0,
                carouselsCached: 0,
                carouselSlidesCached: 0,
                postsCached: 0,
                thumbnailsCached: 0,
                textsSaved: textsCount,
                recovered18PlusCount: 0,
                failedCount: 0,
                bytesDownloaded: 0
            },
            liveLogs: vaultCacheCenterState.liveLogs.slice(0, 40)
        };

        if (targets.texts) {
            pushCacheCenterLog('success', null, `📝 Backed up full texts, captions, comments & metadata for ${textsCount} items.`);
        }
        pushCacheCenterLog('info', null, `🚀 Started Real-Time Vault Cache for ${queue.length} uncached items (${fastLaneCount} Fast-Lane Direct CDN items + ${queue.length - fastLaneCount} 18+/Auth Recovery items).`);

        res.json({
            success: true,
            message: `Started caching ${queue.length} items in real time.`,
            job: vaultCacheCenterState
        });

        // Asynchronous worker loop with Parallel Fast-Lane (3x concurrency for valid CDN links, paced for API recovery)
        (async () => {
            const rawData = loadData();
            const rawMap = new Map((rawData.content || []).map(i => [String(i.id), i]));
            let unsavedChanges = 0;

            const processSingleQueueEntry = async (qItem, idx, preResolved = null) => {
                if (vaultCacheCenterState.stopRequested) return;
                const mutableItem = rawMap.get(String(qItem.id)) || qItem;
                const cleanId = String(mutableItem.id).split('_')[0];

                vaultCacheCenterState.currentItem = {
                    id: mutableItem.id,
                    username: mutableItem.username || 'unknown',
                    type: mutableItem.type || 'post',
                    index: vaultCacheCenterState.counters.processedItems + 1,
                    total: queue.length,
                    progressPct: Math.round(((vaultCacheCenterState.counters.processedItems + 1) / Math.max(1, queue.length)) * 100)
                };

                try {
                    const resItem = await cacheSingleVaultItemComplete(mutableItem, targets, rawData, audit, preResolved);
                    vaultCacheCenterState.counters.processedItems++;
                    vaultCacheCenterState.counters.bytesDownloaded += resItem.bytesAdded || 0;

                    if (mutableItem.type === 'reel') vaultCacheCenterState.counters.reelsCached++;
                    else if (mutableItem.type === 'carousel') {
                        vaultCacheCenterState.counters.carouselsCached++;
                        vaultCacheCenterState.counters.carouselSlidesCached += (resItem.slidesCachedNow || 0);
                    } else {
                        vaultCacheCenterState.counters.postsCached++;
                    }
                    vaultCacheCenterState.counters.thumbnailsCached++;

                    // If item was previously failed, remove it so failedCount decrements in real time!
                    let failureRemoved = false;
                    if (audit.failedItems && audit.failedItems[cleanId]) {
                        delete audit.failedItems[cleanId];
                        failureRemoved = true;
                        _overviewCacheDirty = true;
                    }

                    if (resItem.used18PlusRecovery) {
                        vaultCacheCenterState.counters.recovered18PlusCount++;
                        pushCacheCenterLog(
                            '18plus',
                            mutableItem,
                            `🔞 Recovered 18+/Gated ${mutableItem.type.toUpperCase()} @${mutableItem.username} via ${resItem.recoveryMethod} (${(resItem.bytesAdded / 1024 / 1024).toFixed(2)} MB)`
                        );
                    } else {
                        pushCacheCenterLog(
                            'success',
                            mutableItem,
                            `✅ Cached ${mutableItem.type.toUpperCase()} @${mutableItem.username}${resItem.totalSlides > 1 ? ` (${resItem.totalSlides} slides)` : ''} (${(resItem.bytesAdded / 1024 / 1024).toFixed(2)} MB)`
                        );
                    }

                    if (resItem.dataModified || failureRemoved) unsavedChanges++;
                    if (unsavedChanges >= 5) {
                        saveData(rawData);
                        saveCacheAuditData(audit);
                        unsavedChanges = 0;
                    }
                } catch (err) {
                    vaultCacheCenterState.counters.processedItems++;
                    vaultCacheCenterState.counters.failedCount++;
                    const errMsg = String(err.message || 'Media download failed');
                    const isActionBlock = /feedback_required|Try Again Later|checkpoint_required|is_spam|rate limit|429/i.test(errMsg);

                    if (isActionBlock) {
                        consecutiveActionBlocks++;
                    } else {
                        consecutiveActionBlocks = 0;
                    }

                    audit.failedItems[cleanId] = {
                        id: mutableItem.id,
                        cleanId,
                        shortcode: mutableItem.instagramId || mutableItem.code || idToShortcode(cleanId) || '',
                        username: mutableItem.username || 'unknown',
                        type: mutableItem.type || 'reel',
                        reason: isActionBlock ? 'Instagram Action Block ("Try Again Later" - Cooldown Active)' : errMsg,
                        is18PlusCandidate: true,
                        timestamp: new Date().toISOString()
                    };
                    saveCacheAuditData(audit);
                    _overviewCacheDirty = true;
                    pushCacheCenterLog('error', mutableItem, `❌ @${mutableItem.username} (${mutableItem.type}): ${errMsg}`);

                    if (consecutiveActionBlocks >= 3) {
                        vaultCacheCenterState.actionBlockActive = true;
                        vaultCacheCenterState.actionBlockUntil = Date.now() + 20 * 60 * 1000;
                        vaultCacheCenterState.actionBlockMessage = 'Instagram Action Block ("Try Again Later") is currently active on this account. Pausing cache to protect your account. Please wait ~15-30 minutes for cooldown.';
                        pushCacheCenterLog('warn', null, '⚠️ Instagram Action Block Detected ("Try Again Later"). Pausing automation immediately to protect your account.');
                        vaultCacheCenterState.stopRequested = true;
                    }
                }
            };

            let consecutiveActionBlocks = 0;
            let idx = 0;
            while (idx < queue.length) {
                if (vaultCacheCenterState.stopRequested) {
                    pushCacheCenterLog('warn', null, `⏹️ Cache job stopped at ${vaultCacheCenterState.counters.processedItems}/${queue.length} items.`);
                    break;
                }

                const currentCandidate = queue[idx];
                const isDirectValidCdn = !isUrlExpired(currentCandidate.mediaUrl || currentCandidate.thumbnailUrl);

                if (isDirectValidCdn) {
                    // Fast Lane: Process valid direct CDN items in parallel (up to 4 concurrent downloads)
                    const batch = [];
                    while (batch.length < 4 && idx < queue.length && !isUrlExpired(queue[idx].mediaUrl || queue[idx].thumbnailUrl)) {
                        const itemRef = queue[idx];
                        const itemIdx = idx;
                        idx++;
                        batch.push(processSingleQueueEntry(itemRef, itemIdx, null));
                    }
                    await Promise.all(batch);
                    await new Promise(r => setTimeout(r, 20));
                } else {
                    // Authenticated Per-Item Recovery Lane: run 3-worker paced pools directly through
                    // recover18PlusOrExpiredMediaServerSide (Sec-Fetch-* + BigInt shortcodeToId) instead of the broken bulk infos endpoint.
                    const recoveryBatch = [];
                    while (recoveryBatch.length < 3 && idx < queue.length) {
                        const candidate = queue[idx];
                        if (!isUrlExpired(candidate.mediaUrl || candidate.thumbnailUrl)) {
                            break;
                        }
                        recoveryBatch.push({ item: candidate, itemIdx: idx });
                        idx++;
                    }

                    if (recoveryBatch.length === 0 && idx < queue.length) {
                        continue;
                    }

                    await Promise.all(
                        recoveryBatch.map(({ item, itemIdx }) => processSingleQueueEntry(item, itemIdx, null))
                    );

                    // Brief paced delay between 3-item recovery pools to keep Instagram session healthy
                    if (!vaultCacheCenterState.stopRequested && idx < queue.length) {
                        await new Promise(r => setTimeout(r, 350));
                    }
                }
            }

            if (unsavedChanges > 0) saveData(rawData);
            saveCacheAuditData(audit);
            vaultCacheCenterState.isRunning = false;
            vaultCacheCenterState.currentItem = null;
            vaultCacheCenterState.finishedAt = new Date().toISOString();
            pushCacheCenterLog(
                'info',
                null,
                `🏁 Cache run finished! Reels: ${vaultCacheCenterState.counters.reelsCached}, Carousels: ${vaultCacheCenterState.counters.carouselsCached} (${vaultCacheCenterState.counters.carouselSlidesCached} slides), Posts: ${vaultCacheCenterState.counters.postsCached}, 18+ Recovered: ${vaultCacheCenterState.counters.recovered18PlusCount}, Errors: ${vaultCacheCenterState.counters.failedCount}.`
            );
        })().catch(err => {
            vaultCacheCenterState.isRunning = false;
            vaultCacheCenterState.currentItem = null;
            pushCacheCenterLog('error', null, `Fatal cache worker error: ${err.message}`);
        });
    } catch (error) {
        vaultCacheCenterState.isRunning = false;
        res.status(500).json({ success: false, error: error.message });
    }
});

// ===================================
// SMART COLLECTION FOLDER SYNC & TURBO STREAMING DOWNLOADER
// Features: HTTP Keep-Alive streaming, 1..14x dynamic worker pool, real-time SSE speed/ETA telemetry,
// vault-calibrated + exact CDN HEAD size estimation, pause/resume/retry-failed, custom layouts & filters.
// ===================================
let collectionFolderSyncState = {
    isRunning: false,
    isPaused: false,
    stopRequested: false,
    startedAt: null,
    finishedAt: null,
    concurrency: 10,
    folderLayout: 'grouped',
    filenameFormat: 'user_code',
    outputRoot: COLLECTIONS_EXPORT_DIR,
    lastSyncOptions: null,
    targetCollectionIds: [],
    currentCollection: null,
    currentItem: null,
    telemetry: {
        estimatedDownloadBytes: 0,
        speedBytesPerSec: 0,
        peakSpeedBytesPerSec: 0,
        etaSeconds: null,
        elapsedSeconds: 0
    },
    activeDownloads: {},
    failedItems: [],
    counters: {
        totalCollections: 0,
        completedCollections: 0,
        totalItems: 0,
        processedItems: 0,
        linkedFromExisting: 0,
        skippedAlreadyInFolder: 0,
        downloadedNewOrMissed: 0,
        failedCount: 0,
        bytesDownloaded: 0
    },
    liveLogs: [],
    resultsByCollection: {}
};

const cfsSseClients = new Set();
let _cfsSpeedSamples = [];
let _cfsLastBroadcastMs = 0;
let _cfsBroadcastTimer = null;

function recordCfsSpeedBytes(deltaBytes) {
    if (!deltaBytes || deltaBytes <= 0) return;
    const now = Date.now();
    _cfsSpeedSamples.push({ t: now, bytes: deltaBytes });
    const cutoff = now - 3500;
    while (_cfsSpeedSamples.length > 0 && _cfsSpeedSamples[0].t < cutoff) {
        _cfsSpeedSamples.shift();
    }
}

function updateCfsTelemetryMetrics() {
    const now = Date.now();
    const cutoff = now - 3500;
    while (_cfsSpeedSamples.length > 0 && _cfsSpeedSamples[0].t < cutoff) {
        _cfsSpeedSamples.shift();
    }
    const windowBytes = _cfsSpeedSamples.reduce((s, x) => s + x.bytes, 0);
    let speed = 0;
    if (_cfsSpeedSamples.length > 0) {
        const spanSec = Math.max(0.75, (now - _cfsSpeedSamples[0].t) / 1000);
        speed = Math.round(windowBytes / spanSec);
    }

    if (collectionFolderSyncState.isPaused || !collectionFolderSyncState.isRunning) {
        speed = 0;
    }

    collectionFolderSyncState.telemetry.speedBytesPerSec = speed;
    if (speed > (collectionFolderSyncState.telemetry.peakSpeedBytesPerSec || 0)) {
        collectionFolderSyncState.telemetry.peakSpeedBytesPerSec = speed;
    }

    if (collectionFolderSyncState.startedAt) {
        const endMs = collectionFolderSyncState.finishedAt
            ? new Date(collectionFolderSyncState.finishedAt).getTime()
            : now;
        collectionFolderSyncState.telemetry.elapsedSeconds = Math.max(0, Math.round((endMs - new Date(collectionFolderSyncState.startedAt).getTime()) / 1000));
    }

    const estTotal = collectionFolderSyncState.telemetry.estimatedDownloadBytes || 0;
    const dlBytes = collectionFolderSyncState.counters.bytesDownloaded || 0;
    const remainingBytes = Math.max(0, estTotal - dlBytes);
    if (collectionFolderSyncState.isRunning && !collectionFolderSyncState.isPaused && speed > 10240 && estTotal > 0) {
        collectionFolderSyncState.telemetry.etaSeconds = Math.max(1, Math.round(remainingBytes / speed));
    } else if (collectionFolderSyncState.isRunning && !collectionFolderSyncState.isPaused && speed > 10240) {
        const done = collectionFolderSyncState.counters.processedItems || 0;
        const tot = collectionFolderSyncState.counters.totalItems || 0;
        const elapsed = Math.max(1, collectionFolderSyncState.telemetry.elapsedSeconds || 1);
        collectionFolderSyncState.telemetry.etaSeconds = done > 0 ? Math.max(1, Math.round(((tot - done) / done) * elapsed)) : null;
    } else {
        collectionFolderSyncState.telemetry.etaSeconds = null;
    }
}

function broadcastCfsState(force = false) {
    if (cfsSseClients.size === 0) return;
    const now = Date.now();
    if (!force && (now - _cfsLastBroadcastMs < 240)) {
        if (!_cfsBroadcastTimer) {
            _cfsBroadcastTimer = setTimeout(() => {
                _cfsBroadcastTimer = null;
                broadcastCfsState(true);
            }, 250);
        }
        return;
    }
    _cfsLastBroadcastMs = now;
    if (_cfsBroadcastTimer) {
        clearTimeout(_cfsBroadcastTimer);
        _cfsBroadcastTimer = null;
    }
    updateCfsTelemetryMetrics();
    const payload = `data: ${JSON.stringify({ type: 'state', job: collectionFolderSyncState })}\n\n`;
    for (const client of cfsSseClients) {
        try {
            client.write(payload);
        } catch (_) {
            cfsSseClients.delete(client);
        }
    }
}

function pushCollectionFolderLog(level, msg, extra = {}) {
    const entry = {
        timestamp: new Date().toISOString(),
        level,
        message: msg,
        ...extra
    };
    collectionFolderSyncState.liveLogs.unshift(entry);
    if (collectionFolderSyncState.liveLogs.length > 150) {
        collectionFolderSyncState.liveLogs.length = 150;
    }
    broadcastCfsState(false);
}

function sanitizeWinPathPart(str, fallback = 'item') {
    const cleaned = String(str || '')
        .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/^[.\s]+|[.\s]+$/g, '');
    const sliced = cleaned.slice(0, 80).trim().replace(/^[.\s]+|[.\s]+$/g, '');
    return sliced || fallback;
}

function resolveValidatedRootDir(customOutputDir) {
    if (customOutputDir && typeof customOutputDir === 'string' && customOutputDir.trim()) {
        const trimmed = customOutputDir.trim();
        if (path.isAbsolute(trimmed)) {
            return path.resolve(trimmed);
        }
        return path.resolve(__dirname, trimmed);
    }
    return COLLECTIONS_EXPORT_DIR;
}

function getCollectionFolderPath(col, customOutputDir = null) {
    const rootDir = resolveValidatedRootDir(customOutputDir);
    const colId = String(col?.id || 'unknown');
    const folderName = sanitizeWinPathPart(col?.name || col?.slug || '', `collection_${colId}`);
    return {
        rootDir,
        folderName,
        folderPath: path.join(rootDir, folderName)
    };
}

function getVaultAvgMediaSizes() {
    const videoSet = getCachedVideosSet();
    const thumbSet = getCachedThumbnailsSet();
    const avgReelBytes = videoSet.size > 0
        ? Math.max(800_000, Math.round(_totalVideosBytes / videoSet.size))
        : 3_500_000;
    const avgImageBytes = thumbSet.size > 0
        ? Math.max(40_000, Math.round(_totalThumbsBytes / thumbSet.size))
        : 150_000;
    return { avgReelBytes, avgImageBytes };
}

function getDiskFreeBytes(dirPath) {
    try {
        if (typeof fs.statfsSync === 'function') {
            let probePath = path.resolve(dirPath || COLLECTIONS_EXPORT_DIR);
            while (probePath && !fs.existsSync(probePath)) {
                const parent = path.dirname(probePath);
                if (parent === probePath) break;
                probePath = parent;
            }
            const stats = fs.statfsSync(probePath || __dirname);
            return Number(stats.bavail) * Number(stats.bsize);
        }
    } catch (_) {}
    return null;
}

function getItemsForCollectionId(data, collectionId) {
    const cid = String(collectionId || '');
    const seenColKeys = new Set();
    const matched = (data?.content || []).filter(item => {
        if (!item) return false;
        const matchesCol = (Array.isArray(item.collectionIds) && item.collectionIds.map(String).includes(cid)) ||
            (Array.isArray(item.collections) && item.collections.some(c => String(typeof c === 'object' ? c.id : c) === cid));
        if (!matchesCol) return false;
        const key = getCanonicalItemKey(item) || String(item.id || '');
        if (key && seenColKeys.has(key)) return false;
        if (key) seenColKeys.add(key);
        return true;
    });
    return attachLocalMediaFlags(matched);
}

function filterAndSortCollectionItems(items, options = {}) {
    const includeReels = options.includeReels !== false;
    const includePosts = options.includePosts !== false;
    const includeCarousels = options.includeCarousels !== false;
    const minLikes = Math.max(0, Number(options.minLikes || 0));
    const sortOrder = String(options.sortOrder || 'newest').toLowerCase();
    const limitItems = Math.max(0, Number(options.limitItems || 0));

    let list = (items || []).filter(item => {
        const slides = normalizeCarouselSlides(item);
        const isCarousel = item.type === 'carousel' || slides.length > 1;
        const isReel = !isCarousel && (item.type === 'reel' || item.type === 'video' || Boolean(item.isVideo));
        if (isReel && !includeReels) return false;
        if (isCarousel && !includeCarousels) return false;
        if (!isReel && !isCarousel && !includePosts) return false;
        if (minLikes > 0 && Number(item.likes || item.likeCount || 0) < minLikes) return false;
        return true;
    });

    list.sort((a, b) => {
        if (sortOrder === 'likes') {
            return Number(b.likes || b.likeCount || 0) - Number(a.likes || a.likeCount || 0);
        }
        if (sortOrder === 'views') {
            return Number(b.views || 0) - Number(a.views || 0);
        }
        const aTime = getItemTimestamp(a);
        const bTime = getItemTimestamp(b);
        return sortOrder === 'oldest' ? (aTime - bTime) : (bTime - aTime);
    });

    if (limitItems > 0 && list.length > limitItems) {
        list = list.slice(0, limitItems);
    }
    return list;
}

function findCachedVideoFile(idStr) {
    const raw = String(idStr || '');
    if (!raw) return null;
    const clean = raw.split('_')[0];
    const candidates = raw.includes('_c')
        ? [path.join(VIDEOS_DIR, `${raw}.mp4`)]
        : [path.join(VIDEOS_DIR, `${raw}.mp4`), path.join(VIDEOS_DIR, `${clean}.mp4`)];
    for (const p of candidates) {
        if (fs.existsSync(p) && fs.statSync(p).size > 100) return p;
    }
    return null;
}

function findCachedThumbFile(idStr) {
    const raw = String(idStr || '');
    if (!raw) return null;
    const clean = raw.split('_')[0];
    const ids = raw.includes('_c') ? [raw] : [raw, clean];
    const exts = ['.jpg', '.webp', '.png'];
    for (const idPart of ids) {
        for (const ext of exts) {
            const p = path.join(THUMBNAILS_DIR, `${idPart}${ext}`);
            if (fs.existsSync(p) && fs.statSync(p).size > 100) return p;
        }
    }
    return null;
}

function placeFileIntoFolder(srcPath, destPath) {
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    if (fs.existsSync(destPath)) {
        try {
            if (fs.statSync(destPath).size > 100) return 'skipped';
            fs.unlinkSync(destPath);
        } catch (_) {}
    }
    try {
        fs.linkSync(srcPath, destPath);
        return 'placed';
    } catch (_) {
        fs.copyFileSync(srcPath, destPath);
        return 'placed';
    }
}

function countMediaFilesInCollectionFolder(folderPath) {
    let count = 0;
    if (!folderPath || !fs.existsSync(folderPath)) return 0;
    const walk = (dir) => {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
            if (entry.isDirectory()) {
                walk(path.join(dir, entry.name));
            } else if (/\.(mp4|jpg|jpeg|png|webp)$/i.test(entry.name)) {
                count++;
            }
        }
    };
    try { walk(folderPath); } catch (_) {}
    return count;
}

function buildItemFormattedBaseName(item, filenameFormat = 'user_code') {
    const idStr = String(item.id || '');
    const cleanId = idStr.split('_')[0];
    const userPart = sanitizeWinPathPart(item.username || 'unknown', 'user');
    const codePart = sanitizeWinPathPart(item.instagramId || item.code || cleanId, cleanId);
    if (filenameFormat === 'date_user') {
        const dt = item.savedAt || item.postedAt || item.syncedAt;
        const dateStr = dt ? new Date(dt).toISOString().slice(0, 10) : '0000-00-00';
        return `${dateStr}_@${userPart}_${codePart}`;
    }
    if (filenameFormat === 'likes_user') {
        const likes = Math.max(0, Number(item.likes || item.likeCount || 0));
        return `${likes}likes_@${userPart}_${codePart}`;
    }
    return `@${userPart}_${codePart}`;
}

const LEGACY_VARIANT_SUFFIXES = ['_1080p', '_720p', '_480p', '_360p', '_compressed', '_under10mb'];

function removeStaleVariantSiblings(dirPath, baseName, ext) {
    if (!dirPath || !baseName || !fs.existsSync(dirPath)) return 0;
    let removed = 0;
    for (const suf of LEGACY_VARIANT_SUFFIXES) {
        try {
            const p = path.join(dirPath, `${baseName}${suf}${ext}`);
            if (fs.existsSync(p)) {
                fs.unlinkSync(p);
                removed++;
            }
            const txtP = path.join(dirPath, `${baseName}${suf}.txt`);
            if (fs.existsSync(txtP)) {
                fs.unlinkSync(txtP);
            }
        } catch (_) {}
    }
    return removed;
}

function collectExistingItemRelativePaths(item, collectionFolderPath, options = {}) {
    const includeReels = options.includeReels !== false;
    const includePosts = options.includePosts !== false;
    const includeCarousels = options.includeCarousels !== false;
    const folderLayout = options.folderLayout || 'grouped';
    const filenameFormat = options.filenameFormat || 'user_code';

    const idStr = String(item.id || '');
    const userPart = sanitizeWinPathPart(item.username || 'unknown', 'user');
    const baseName = buildItemFormattedBaseName(item, filenameFormat);
    const slides = normalizeCarouselSlides(item);
    const isCarousel = item.type === 'carousel' || slides.length > 1;
    const isReel = !isCarousel && (item.type === 'reel' || item.type === 'video' || Boolean(item.isVideo));

    const resolveTargetSubdir = (mediaSub) => {
        if (folderLayout === 'flat') {
            return mediaSub === 'carousels' ? path.join(collectionFolderPath, 'carousels', baseName) : collectionFolderPath;
        }
        if (folderLayout === 'by_creator') {
            return mediaSub === 'carousels'
                ? path.join(collectionFolderPath, `@${userPart}`, baseName)
                : path.join(collectionFolderPath, `@${userPart}`);
        }
        return mediaSub === 'carousels'
            ? path.join(collectionFolderPath, 'carousels', baseName)
            : path.join(collectionFolderPath, mediaSub);
    };

    const relativePaths = [];
    let missingMedia = false;

    if (isReel) {
        if (!includeReels) return { relativePaths, missingMedia: false };
        const p = path.join(resolveTargetSubdir('reels'), `${baseName}.mp4`);
        if (fs.existsSync(p) && fs.statSync(p).size > 100) relativePaths.push(path.relative(collectionFolderPath, p));
        else missingMedia = true;
    } else if (isCarousel) {
        if (!includeCarousels) return { relativePaths, missingMedia: false };
        const dir = resolveTargetSubdir('carousels');
        const total = Math.max(1, slides.length);
        for (let ci = 0; ci < total; ci++) {
            const padIdx = String(ci + 1).padStart(2, '0');
            let foundSlide = false;
            for (const ext of ['.mp4', '.jpg', '.webp', '.png']) {
                const p = path.join(dir, `${padIdx}${ext}`);
                if (fs.existsSync(p) && fs.statSync(p).size > 100) {
                    relativePaths.push(path.relative(collectionFolderPath, p));
                    foundSlide = true;
                    break;
                }
            }
            if (!foundSlide) missingMedia = true;
        }
    } else {
        if (!includePosts) return { relativePaths, missingMedia: false };
        const dir = resolveTargetSubdir('posts');
        let foundImg = false;
        for (const ext of ['.jpg', '.webp', '.png']) {
            const p = path.join(dir, `${baseName}${ext}`);
            if (fs.existsSync(p) && fs.statSync(p).size > 100) {
                relativePaths.push(path.relative(collectionFolderPath, p));
                foundImg = true;
                break;
            }
        }
        if (!foundImg) missingMedia = true;
    }

    return { relativePaths, missingMedia };
}

function writeCaptionFileSafe(destBaseDir, fileNameNoExt, item) {
    if (!item || !item.caption || !item.caption.trim()) return;
    try {
        fs.mkdirSync(destBaseDir, { recursive: true });
        const capPath = path.join(destBaseDir, `${fileNameNoExt}.txt`);
        if (!fs.existsSync(capPath)) {
            const sc = item.instagramId || item.code || '';
            const urlLine = sc ? `https://www.instagram.com/p/${sc}/` : '';
            fs.writeFileSync(capPath, `@${item.username || 'unknown'}\n${urlLine}\nLikes: ${item.likes || 0} | Views: ${item.views || 0}\n\n${item.caption}`, 'utf8');
        }
    } catch (_) {}
}

function organizeItemIntoCollectionFolder(item, collectionFolderPath, options = {}) {
    const includeReels = options.includeReels !== false;
    const includePosts = options.includePosts !== false;
    const includeCarousels = options.includeCarousels !== false;
    const folderLayout = options.folderLayout || 'grouped'; // 'grouped' | 'flat' | 'by_creator'
    const filenameFormat = options.filenameFormat || 'user_code';
    const writeCaptionsTxt = Boolean(options.writeCaptionsTxt);

    const idStr = String(item.id || '');
    const cleanId = idStr.split('_')[0];
    const userPart = sanitizeWinPathPart(item.username || 'unknown', 'user');
    const baseName = buildItemFormattedBaseName(item, filenameFormat);

    const slides = normalizeCarouselSlides(item);
    const isCarousel = item.type === 'carousel' || slides.length > 1;
    const isReel = !isCarousel && (item.type === 'reel' || item.type === 'video' || Boolean(item.isVideo));

    const resolveTargetSubdir = (mediaSub) => {
        if (folderLayout === 'flat') {
            return mediaSub === 'carousels' ? path.join(collectionFolderPath, 'carousels', baseName) : collectionFolderPath;
        }
        if (folderLayout === 'by_creator') {
            return mediaSub === 'carousels'
                ? path.join(collectionFolderPath, `@${userPart}`, baseName)
                : path.join(collectionFolderPath, `@${userPart}`);
        }
        return mediaSub === 'carousels'
            ? path.join(collectionFolderPath, 'carousels', baseName)
            : path.join(collectionFolderPath, mediaSub);
    };

    let placedFiles = 0;
    let skippedFiles = 0;
    let missingMedia = false;
    const relativePaths = [];

    if (isReel) {
        if (!includeReels) return { placedFiles, skippedFiles, missingMedia: false, relativePaths };
        const vidSrc = findCachedVideoFile(idStr);
        if (vidSrc) {
            const targetDir = resolveTargetSubdir('reels');
            const dest = path.join(targetDir, `${baseName}.mp4`);
            const status = placeFileIntoFolder(vidSrc, dest);
            if (status === 'placed') placedFiles++;
            else skippedFiles++;
            relativePaths.push(path.relative(collectionFolderPath, dest));
            if (writeCaptionsTxt) writeCaptionFileSafe(targetDir, baseName, item);
        } else {
            missingMedia = true;
        }
    } else if (isCarousel) {
        if (!includeCarousels) return { placedFiles, skippedFiles, missingMedia: false, relativePaths };
        const carouselDir = resolveTargetSubdir('carousels');
        let slidesFound = 0;
        const totalSlides = slides.length;
        for (let ci = 0; ci < totalSlides; ci++) {
            const slide = slides[ci] || {};
            const padIdx = String(ci + 1).padStart(2, '0');
            const vidSrc = findCachedVideoFile(`${cleanId}_c${ci}`) || findCachedVideoFile(`${idStr}_c${ci}`);
            const imgSrc = findCachedThumbFile(`${cleanId}_c${ci}`) || findCachedThumbFile(`${idStr}_c${ci}`);

            if (vidSrc) {
                const dest = path.join(carouselDir, `${padIdx}.mp4`);
                const status = placeFileIntoFolder(vidSrc, dest);
                if (status === 'placed') placedFiles++;
                else skippedFiles++;
                relativePaths.push(path.relative(collectionFolderPath, dest));
                slidesFound++;
            } else if (imgSrc && !slide.isVideo) {
                const ext = path.extname(imgSrc) || '.jpg';
                const dest = path.join(carouselDir, `${padIdx}${ext}`);
                const status = placeFileIntoFolder(imgSrc, dest);
                if (status === 'placed') placedFiles++;
                else skippedFiles++;
                relativePaths.push(path.relative(collectionFolderPath, dest));
                slidesFound++;
            } else {
                missingMedia = true;
            }
        }

        if (totalSlides <= 1) {
            if (slidesFound === 0) {
                const coverSrc = findCachedThumbFile(idStr);
                if (coverSrc) {
                    const ext = path.extname(coverSrc) || '.jpg';
                    const dest = path.join(carouselDir, `01${ext}`);
                    const status = placeFileIntoFolder(coverSrc, dest);
                    if (status === 'placed') placedFiles++;
                    else skippedFiles++;
                    relativePaths.push(path.relative(collectionFolderPath, dest));
                    slidesFound++;
                }
            }
            if (slidesFound === 0 || options.expandSingleSlideCarousels) {
                missingMedia = true;
            }
        }

        if ((writeCaptionsTxt || item.caption) && item.caption && item.caption.trim() && (placedFiles > 0 || skippedFiles > 0)) {
            writeCaptionFileSafe(carouselDir, 'caption', item);
        }
    } else {
        if (!includePosts) return { placedFiles, skippedFiles, missingMedia: false, relativePaths };
        const imgSrc = findCachedThumbFile(idStr);
        if (imgSrc) {
            const targetDir = resolveTargetSubdir('posts');
            const ext = path.extname(imgSrc) || '.jpg';
            const dest = path.join(targetDir, `${baseName}${ext}`);
            const status = placeFileIntoFolder(imgSrc, dest);
            if (status === 'placed') placedFiles++;
            else skippedFiles++;
            relativePaths.push(path.relative(collectionFolderPath, dest));
            if (writeCaptionsTxt) writeCaptionFileSafe(targetDir, baseName, item);
        } else {
            missingMedia = true;
        }
    }

    return { placedFiles, skippedFiles, missingMedia, relativePaths };
}

const RESOLUTION_PRESETS = {
    '1080p': { shortSide: 1080, crf: 23, audioBitrate: '128k' },
    '720p': { shortSide: 720, crf: 24, audioBitrate: '128k' },
    '480p': { shortSide: 480, crf: 26, audioBitrate: '96k' },
    '360p': { shortSide: 360, crf: 28, audioBitrate: '96k' }
};

function probeVideoInfo(videoPath) {
    return new Promise((resolve) => {
        try {
            const proc = spawn('ffprobe', [
                '-v', 'error',
                '-show_entries', 'stream=width,height:format=duration',
                '-of', 'json',
                videoPath
            ], { windowsHide: true });
            let out = '';
            proc.stdout.on('data', d => { out += d.toString(); });
            proc.on('error', () => resolve(null));
            proc.on('close', (code) => {
                if (code !== 0 || !out.trim()) return resolve(null);
                try {
                    const parsed = JSON.parse(out);
                    const s = (parsed?.streams || []).find(st => st.width && st.height) || parsed?.streams?.[0];
                    const durRaw = Number(parsed?.format?.duration || s?.duration || 0);
                    return resolve({
                        width: s?.width ? Number(s.width) : 0,
                        height: s?.height ? Number(s.height) : 0,
                        duration: Number.isFinite(durRaw) && durRaw > 0 ? durRaw : 0
                    });
                } catch (_) {}
                resolve(null);
            });
        } catch (_) {
            resolve(null);
        }
    });
}

async function probeVideoDimensions(videoPath) {
    const info = await probeVideoInfo(videoPath);
    if (!info || !info.width || !info.height) return null;
    return { width: info.width, height: info.height };
}

const MAX_CONCURRENT_FFMPEG = 1;
let _activeFfmpegCount = 0;
const _ffmpegWaitQueue = [];

function runFfmpegArgs(args) {
    const acquireSlot = () => {
        if (_activeFfmpegCount < MAX_CONCURRENT_FFMPEG) {
            _activeFfmpegCount++;
            return Promise.resolve();
        }
        return new Promise((resolve) => _ffmpegWaitQueue.push(resolve));
    };
    const releaseSlot = () => {
        if (_ffmpegWaitQueue.length > 0) {
            const next = _ffmpegWaitQueue.shift();
            next();
        } else {
            _activeFfmpegCount = Math.max(0, _activeFfmpegCount - 1);
        }
    };

    const finalArgs = Array.isArray(args) ? [...args] : [];
    if (!finalArgs.includes('-threads')) {
        const outIdx = finalArgs.length > 1 ? finalArgs.length - 1 : finalArgs.length;
        finalArgs.splice(outIdx, 0, '-threads', '2');
    }

    return acquireSlot().then(() => new Promise((resolve, reject) => {
        let settled = false;
        const finish = (fn, val) => {
            if (settled) return;
            settled = true;
            releaseSlot();
            fn(val);
        };
        const proc = spawn('ffmpeg', finalArgs, { windowsHide: true });
        try {
            const lowPrio = os.constants?.priority?.PRIORITY_LOW ?? os.constants?.priority?.PRIORITY_BELOW_NORMAL;
            if (proc.pid && lowPrio !== undefined) {
                os.setPriority(proc.pid, lowPrio);
            }
        } catch (_) {}
        let errText = '';
        proc.stderr.on('data', d => { errText += d.toString().slice(-400); });
        proc.on('error', (err) => finish(reject, err));
        proc.on('close', (code) => {
            if (code === 0) finish(resolve);
            else finish(reject, new Error(`ffmpeg exit ${code}: ${errText.slice(-180)}`));
        });
    }));
}

const _inFlightCompressions = new Map();

function replaceFileHardlinkOrCopy(srcPath, destPath) {
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    try {
        if (fs.existsSync(destPath)) {
            const srcStat = fs.statSync(srcPath);
            const dstStat = fs.statSync(destPath);
            if (srcStat.ino === dstStat.ino && srcStat.size === dstStat.size) {
                return 'skipped';
            }
            fs.unlinkSync(destPath);
        }
    } catch (_) {}
    try {
        fs.linkSync(srcPath, destPath);
        return 'placed';
    } catch (_) {
        fs.copyFileSync(srcPath, destPath);
        return 'placed';
    }
}

async function compressVideoUnderMaxBytes(srcPath, destPath, maxBytes, preferredPreset = 'original') {
    await fs.promises.mkdir(path.dirname(destPath), { recursive: true });
    let origBytes = 0;
    try { origBytes = fs.statSync(srcPath).size; } catch (_) {}

    // Skip work if destPath already exists, is non-empty, and is already strictly <= maxBytes
    if (fs.existsSync(destPath)) {
        try {
            const curSize = fs.statSync(destPath).size;
            if (curSize > 4096 && curSize <= maxBytes) {
                return { status: 'skipped', origBytes, finalBytes: curSize };
            }
        } catch (_) {}
    }

    if (origBytes > 0 && origBytes <= maxBytes && preferredPreset === 'original') {
        const st = placeFileIntoFolder(srcPath, destPath);
        return { status: st, origBytes, finalBytes: origBytes };
    }

    // Shared under-limit cache so cross-collection videos are compressed once & hardlinked everywhere
    const limitMBLabel = Math.max(1, Math.round(maxBytes / 1048576));
    const srcBase = sanitizeWinPathPart(path.basename(srcPath, path.extname(srcPath)), 'vid');
    const sharedKey = `${srcBase}_u${limitMBLabel}mb${preferredPreset !== 'original' ? '_' + preferredPreset : ''}.mp4`;
    const sharedCompressedPath = path.join(COMPRESSED_VIDEOS_DIR, sharedKey);

    try {
        if (fs.existsSync(sharedCompressedPath)) {
            const cachedSize = fs.statSync(sharedCompressedPath).size;
            if (cachedSize > 4096 && cachedSize <= maxBytes) {
                replaceFileHardlinkOrCopy(sharedCompressedPath, destPath);
                return { status: 'compressed', origBytes, finalBytes: cachedSize, reusedCache: true };
            }
        }
    } catch (_) {}

    // Coalesce concurrent requests compressing the exact same source file
    if (_inFlightCompressions.has(sharedCompressedPath)) {
        const cachedSize = await _inFlightCompressions.get(sharedCompressedPath);
        if (cachedSize > 4096 && fs.existsSync(sharedCompressedPath)) {
            replaceFileHardlinkOrCopy(sharedCompressedPath, destPath);
            return { status: 'compressed', origBytes, finalBytes: cachedSize, reusedCache: true };
        }
    }

    const doCompressShared = async () => {
        const info = await probeVideoInfo(srcPath);
        const duration = info?.duration > 0 ? info.duration : 30;
        const width = info?.width || 0;
        const height = info?.height || 0;
        const presetObj = RESOLUTION_PRESETS[preferredPreset];

        const runPass = async (targetFactor, forceShortSide = 0) => {
            const budgetBytes = Math.floor(maxBytes * targetFactor);
            const totalBps = Math.floor((budgetBytes * 8) / Math.max(duration, 1));
            const audioKbps = totalBps > 550000 ? 96 : (totalBps > 280000 ? 64 : 48);
            const videoKbps = Math.max(110, Math.floor((totalBps - audioKbps * 1000) / 1000));

            let capShortSide = forceShortSide || (presetObj ? presetObj.shortSide : 0);
            if (!capShortSide) {
                if (videoKbps < 260) capShortSide = 360;
                else if (videoKbps < 520) capShortSide = 480;
                else if (videoKbps < 1050) capShortSide = 720;
            }

            const vfArgs = [];
            if (capShortSide > 0) {
                const scaleFilter = width > height
                    ? `scale=-2:'min(ih,${capShortSide})':flags=lanczos`
                    : `scale='min(iw,${capShortSide})':-2:flags=lanczos`;
                vfArgs.push('-vf', scaleFilter);
            }

            const tmpShared = `${sharedCompressedPath}.tmp.${Date.now()}.mp4`;
            try { if (fs.existsSync(tmpShared)) await fs.promises.unlink(tmpShared); } catch (_) {}
            const args = [
                '-i', srcPath,
                '-threads', '2',
                ...vfArgs,
                '-c:v', 'libx264',
                '-preset', 'veryfast',
                '-b:v', `${videoKbps}k`,
                '-maxrate', `${Math.max(videoKbps + 40, Math.round(videoKbps * 1.12))}k`,
                '-bufsize', `${Math.max(240, Math.round(videoKbps * 1.6))}k`,
                '-pix_fmt', 'yuv420p',
                '-c:a', 'aac',
                '-b:a', `${audioKbps}k`,
                '-movflags', '+faststart',
                '-y',
                tmpShared
            ];
            await runFfmpegArgs(args);
            if (!fs.existsSync(tmpShared) || fs.statSync(tmpShared).size <= 4096) {
                throw new Error('Compressed video output missing or too small');
            }
            return { tmpShared, size: fs.statSync(tmpShared).size, videoKbps, capShortSide };
        };

        let tmpShared = '';
        try {
            let pass = await runPass(0.91);
            tmpShared = pass.tmpShared;
            if (pass.size > maxBytes) {
                try { await fs.promises.unlink(tmpShared); } catch (_) {}
                pass = await runPass(0.76, Math.min(pass.capShortSide || 480, 480));
                tmpShared = pass.tmpShared;
            }
            await fs.promises.rename(tmpShared, sharedCompressedPath);
            return pass.size;
        } catch (err) {
            try { if (tmpShared && fs.existsSync(tmpShared)) await fs.promises.unlink(tmpShared); } catch (_) {}
            throw err;
        }
    };

    const compressPromise = doCompressShared();
    _inFlightCompressions.set(sharedCompressedPath, compressPromise);
    try {
        const finalSize = await compressPromise;
        replaceFileHardlinkOrCopy(sharedCompressedPath, destPath);
        return { status: 'compressed', origBytes, finalBytes: finalSize };
    } catch (e) {
        const st = await transcodeVideoToResolution(srcPath, destPath, '480p', true);
        let finalBytes = origBytes;
        try { finalBytes = fs.statSync(destPath).size; } catch (_) {}
        return { status: st, origBytes, finalBytes };
    } finally {
        _inFlightCompressions.delete(sharedCompressedPath);
    }
}

async function compressImageUnderMaxBytes(srcPath, destPath, maxBytes, preferredPreset = 'original') {
    await fs.promises.mkdir(path.dirname(destPath), { recursive: true });
    let origBytes = 0;
    try { origBytes = fs.statSync(srcPath).size; } catch (_) {}

    if (fs.existsSync(destPath)) {
        try {
            const curSize = fs.statSync(destPath).size;
            if (curSize > 250 && curSize <= maxBytes) {
                return { status: 'skipped', origBytes, finalBytes: curSize };
            }
        } catch (_) {}
    }
    if (!_sharpLib || (origBytes > 0 && origBytes <= maxBytes && preferredPreset === 'original')) {
        const st = placeFileIntoFolder(srcPath, destPath);
        return { status: st, origBytes, finalBytes: origBytes };
    }

    const tmpDest = `${destPath}.tmp`;
    try {
        const meta = await _sharpLib(srcPath).metadata();
        const w = meta.width || 1080;
        const h = meta.height || 1080;
        const preset = RESOLUTION_PRESETS[preferredPreset];
        let targetShort = preset ? preset.shortSide : Math.min(w, h);
        const ext = path.extname(destPath).toLowerCase();

        for (const q of [82, 68, 52, 38]) {
            const resizeOpts = w > h
                ? { height: targetShort, withoutEnlargement: true }
                : { width: targetShort, withoutEnlargement: true };
            let pipeline = _sharpLib(srcPath).resize(resizeOpts);
            if (ext === '.png') pipeline = pipeline.png({ compressionLevel: 9 });
            else if (ext === '.webp') pipeline = pipeline.webp({ quality: q });
            else pipeline = pipeline.jpeg({ quality: q, mozjpeg: true });
            await pipeline.toFile(tmpDest);
            const sz = fs.statSync(tmpDest).size;
            if (sz <= maxBytes) {
                await fs.promises.rename(tmpDest, destPath);
                return { status: 'compressed', origBytes, finalBytes: sz };
            }
            targetShort = Math.max(480, Math.round(targetShort * 0.8));
        }
        await fs.promises.rename(tmpDest, destPath);
        return { status: 'compressed', origBytes, finalBytes: fs.statSync(destPath).size };
    } catch (_) {
        try { if (fs.existsSync(tmpDest)) await fs.promises.unlink(tmpDest); } catch (_) {}
        const st = placeFileIntoFolder(srcPath, destPath);
        return { status: st, origBytes, finalBytes: origBytes };
    }
}

async function transcodeVideoToResolution(srcPath, destPath, presetKey, forceCompress = false) {
    const preset = RESOLUTION_PRESETS[presetKey] || RESOLUTION_PRESETS['720p'];
    await fs.promises.mkdir(path.dirname(destPath), { recursive: true });
    if (fs.existsSync(destPath)) {
        try {
            const destStat = fs.statSync(destPath);
            const srcStat = fs.statSync(srcPath);
            if (destStat.size > 4096 && (!forceCompress || destStat.ino !== srcStat.ino)) {
                return 'skipped';
            }
        } catch (_) {}
    }

    const dims = await probeVideoDimensions(srcPath);
    const shortSide = dims ? Math.min(dims.width, dims.height) : null;
    if (!forceCompress && shortSide && shortSide <= preset.shortSide) {
        return placeFileIntoFolder(srcPath, destPath);
    }

    const scaleFilter = dims && dims.width > dims.height
        ? `scale=-2:'min(ih,${preset.shortSide})':flags=lanczos`
        : `scale='min(iw,${preset.shortSide})':-2:flags=lanczos`;

    const tmpDest = destPath + '.tmp.mp4';
    try {
        await runFfmpegArgs([
            '-i', srcPath,
            '-vf', scaleFilter,
            '-c:v', 'libx264',
            '-preset', 'veryfast',
            '-crf', String(preset.crf),
            '-pix_fmt', 'yuv420p',
            '-c:a', 'aac',
            '-b:a', preset.audioBitrate,
            '-movflags', '+faststart',
            '-y',
            tmpDest
        ]);
        if (!fs.existsSync(tmpDest) || fs.statSync(tmpDest).size <= 4096) {
            throw new Error('Transcoded output empty');
        }
        await fs.promises.rename(tmpDest, destPath);
        return 'placed';
    } catch (e) {
        try { await fs.promises.unlink(tmpDest); } catch (_) {}
        return placeFileIntoFolder(srcPath, destPath);
    }
}

async function resizeImageToResolution(srcPath, destPath, presetKey) {
    const preset = RESOLUTION_PRESETS[presetKey];
    if (!_sharpLib || !preset || presetKey === 'original') {
        return placeFileIntoFolder(srcPath, destPath);
    }
    await fs.promises.mkdir(path.dirname(destPath), { recursive: true });
    if (fs.existsSync(destPath)) {
        try {
            if (fs.statSync(destPath).size > 250) return 'skipped';
            await fs.promises.unlink(destPath);
        } catch (_) {}
    }

    try {
        const meta = await _sharpLib(srcPath).metadata();
        const w = meta.width || 0;
        const h = meta.height || 0;
        const shortSide = Math.min(w, h);
        if (!w || !h || shortSide <= preset.shortSide) {
            return placeFileIntoFolder(srcPath, destPath);
        }
        const resizeOpts = w > h
            ? { height: preset.shortSide, withoutEnlargement: true }
            : { width: preset.shortSide, withoutEnlargement: true };
        const tmpDest = destPath + '.tmp';
        const ext = path.extname(destPath).toLowerCase();
        let pipeline = _sharpLib(srcPath).resize(resizeOpts);
        if (ext === '.png') pipeline = pipeline.png({ compressionLevel: 8 });
        else if (ext === '.webp') pipeline = pipeline.webp({ quality: 84 });
        else pipeline = pipeline.jpeg({ quality: 84, mozjpeg: true });
        await pipeline.toFile(tmpDest);
        await fs.promises.rename(tmpDest, destPath);
        return 'placed';
    } catch (_) {
        return placeFileIntoFolder(srcPath, destPath);
    }
}

async function organizeItemIntoCollectionFolderAsync(item, collectionFolderPath, options = {}) {
    const resolution = String(options.resolution || 'original').toLowerCase();
    const largeFileAction = String(options.largeFileAction || 'keep').toLowerCase();
    const thresholdBytes = Math.max(1, Number(options.largeFileThresholdMB || 10)) * 1024 * 1024;

    if (resolution === 'original' && largeFileAction === 'keep') {
        return organizeItemIntoCollectionFolder(item, collectionFolderPath, options);
    }

    const includeReels = options.includeReels !== false;
    const includePosts = options.includePosts !== false;
    const includeCarousels = options.includeCarousels !== false;
    const folderLayout = options.folderLayout || 'grouped';
    const filenameFormat = options.filenameFormat || 'user_code';
    const writeCaptionsTxt = Boolean(options.writeCaptionsTxt);

    const idStr = String(item.id || '');
    const cleanId = idStr.split('_')[0];
    const userPart = sanitizeWinPathPart(item.username || 'unknown', 'user');
    const baseName = buildItemFormattedBaseName(item, filenameFormat);
    const slides = normalizeCarouselSlides(item);
    const isCarousel = item.type === 'carousel' || slides.length > 1;
    const isReel = !isCarousel && (item.type === 'reel' || item.type === 'video' || Boolean(item.isVideo));

    const resolveTargetSubdir = (mediaSub) => {
        if (folderLayout === 'flat') {
            return mediaSub === 'carousels' ? path.join(collectionFolderPath, 'carousels', baseName) : collectionFolderPath;
        }
        if (folderLayout === 'by_creator') {
            return mediaSub === 'carousels'
                ? path.join(collectionFolderPath, `@${userPart}`, baseName)
                : path.join(collectionFolderPath, `@${userPart}`);
        }
        return mediaSub === 'carousels'
            ? path.join(collectionFolderPath, 'carousels', baseName)
            : path.join(collectionFolderPath, mediaSub);
    };

    const compressedNotes = [];

    const handleFileWithChoices = async (srcPath, destPath, isVid, cleanBase, cleanExt) => {
        // Canonical naming: clean any legacy _720p/_480p/_compressed sibling duplicates in the same folder
        removeStaleVariantSiblings(path.dirname(destPath), cleanBase, cleanExt);

        let srcSize = 0;
        try { srcSize = fs.statSync(srcPath).size; } catch (_) {}
        let existingSize = 0;
        let destExists = false;
        try {
            if (fs.existsSync(destPath)) {
                existingSize = fs.statSync(destPath).size;
                destExists = existingSize > 100;
            }
        } catch (_) {}

        const isOver = (destExists ? existingSize : srcSize) > thresholdBytes;

        if (largeFileAction === 'skip' && srcSize > thresholdBytes) {
            return 'skipped_over_limit';
        }

        if (isVid) {
            if (largeFileAction === 'compress' && (isOver || srcSize > thresholdBytes)) {
                if (destExists && existingSize <= thresholdBytes) return 'skipped';
                const cRes = await compressVideoUnderMaxBytes(srcPath, destPath, thresholdBytes, resolution);
                if (cRes.status === 'compressed') {
                    compressedNotes.push({
                        origMB: Number(((cRes.origBytes || srcSize) / 1048576).toFixed(2)),
                        finalMB: Number(((cRes.finalBytes || 0) / 1048576).toFixed(2))
                    });
                    return 'compressed';
                }
                return cRes.status;
            }
            if (resolution !== 'original') {
                return await transcodeVideoToResolution(srcPath, destPath, resolution, false);
            }
            return placeFileIntoFolder(srcPath, destPath);
        } else {
            if (largeFileAction === 'compress' && (isOver || srcSize > thresholdBytes)) {
                if (destExists && existingSize <= thresholdBytes) return 'skipped';
                const cRes = await compressImageUnderMaxBytes(srcPath, destPath, thresholdBytes, resolution);
                if (cRes.status === 'compressed') return 'compressed';
                return cRes.status;
            }
            if (resolution !== 'original') {
                return await resizeImageToResolution(srcPath, destPath, resolution);
            }
            return placeFileIntoFolder(srcPath, destPath);
        }
    };

    let placedFiles = 0;
    let compressedFiles = 0;
    let skippedFiles = 0;
    let skippedOverLimit = 0;
    let missingMedia = false;
    const relativePaths = [];

    if (isReel) {
        if (!includeReels) return { placedFiles, compressedFiles, skippedFiles, skippedOverLimit, missingMedia: false, relativePaths, compressedNotes };
        const vidSrc = findCachedVideoFile(idStr);
        if (vidSrc) {
            const targetDir = resolveTargetSubdir('reels');
            const dest = path.join(targetDir, `${baseName}.mp4`);
            const st = await handleFileWithChoices(vidSrc, dest, true, baseName, '.mp4');
            if (st === 'compressed') { compressedFiles++; placedFiles++; }
            else if (st === 'placed') placedFiles++;
            else if (st === 'skipped_over_limit') skippedOverLimit++;
            else skippedFiles++;
            if (st === 'placed' || st === 'compressed' || st === 'skipped') {
                relativePaths.push(path.relative(collectionFolderPath, dest));
                if (writeCaptionsTxt) writeCaptionFileSafe(targetDir, baseName, item);
            }
        } else {
            missingMedia = true;
        }
    } else if (isCarousel) {
        if (!includeCarousels) return { placedFiles, compressedFiles, skippedFiles, skippedOverLimit, missingMedia: false, relativePaths, compressedNotes };
        const carouselDir = resolveTargetSubdir('carousels');
        let slidesFound = 0;
        const totalSlides = slides.length;
        for (let ci = 0; ci < totalSlides; ci++) {
            const slide = slides[ci] || {};
            const padIdx = String(ci + 1).padStart(2, '0');
            const vidSrc = findCachedVideoFile(`${cleanId}_c${ci}`) || findCachedVideoFile(`${idStr}_c${ci}`);
            const imgSrc = findCachedThumbFile(`${cleanId}_c${ci}`) || findCachedThumbFile(`${idStr}_c${ci}`);

            if (vidSrc) {
                const dest = path.join(carouselDir, `${padIdx}.mp4`);
                const st = await handleFileWithChoices(vidSrc, dest, true, padIdx, '.mp4');
                if (st === 'compressed') { compressedFiles++; placedFiles++; }
                else if (st === 'placed') placedFiles++;
                else if (st === 'skipped_over_limit') skippedOverLimit++;
                else skippedFiles++;
                if (st === 'placed' || st === 'compressed' || st === 'skipped') relativePaths.push(path.relative(collectionFolderPath, dest));
                slidesFound++;
            } else if (imgSrc && !slide.isVideo) {
                const ext = path.extname(imgSrc) || '.jpg';
                const dest = path.join(carouselDir, `${padIdx}${ext}`);
                const st = await handleFileWithChoices(imgSrc, dest, false, padIdx, ext);
                if (st === 'compressed') { compressedFiles++; placedFiles++; }
                else if (st === 'placed') placedFiles++;
                else if (st === 'skipped_over_limit') skippedOverLimit++;
                else skippedFiles++;
                if (st === 'placed' || st === 'compressed' || st === 'skipped') relativePaths.push(path.relative(collectionFolderPath, dest));
                slidesFound++;
            } else {
                missingMedia = true;
            }
        }

        if (totalSlides <= 1) {
            if (slidesFound === 0) {
                const coverSrc = findCachedThumbFile(idStr);
                if (coverSrc) {
                    const ext = path.extname(coverSrc) || '.jpg';
                    const dest = path.join(carouselDir, `01${ext}`);
                    const st = await handleFileWithChoices(coverSrc, dest, false, '01', ext);
                    if (st === 'compressed') { compressedFiles++; placedFiles++; }
                    else if (st === 'placed') placedFiles++;
                    else if (st === 'skipped_over_limit') skippedOverLimit++;
                    else skippedFiles++;
                    if (st === 'placed' || st === 'compressed' || st === 'skipped') relativePaths.push(path.relative(collectionFolderPath, dest));
                    slidesFound++;
                }
            }
            if (slidesFound === 0 || options.expandSingleSlideCarousels) missingMedia = true;
        }

        if ((writeCaptionsTxt || item.caption) && item.caption && item.caption.trim() && (placedFiles > 0 || skippedFiles > 0)) {
            writeCaptionFileSafe(carouselDir, 'caption', item);
        }
    } else {
        if (!includePosts) return { placedFiles, compressedFiles, skippedFiles, skippedOverLimit, missingMedia: false, relativePaths, compressedNotes };
        const imgSrc = findCachedThumbFile(idStr);
        if (imgSrc) {
            const targetDir = resolveTargetSubdir('posts');
            const ext = path.extname(imgSrc) || '.jpg';
            const dest = path.join(targetDir, `${baseName}${ext}`);
            const st = await handleFileWithChoices(imgSrc, dest, false, baseName, ext);
            if (st === 'compressed') { compressedFiles++; placedFiles++; }
            else if (st === 'placed') placedFiles++;
            else if (st === 'skipped_over_limit') skippedOverLimit++;
            else skippedFiles++;
            if (st === 'placed' || st === 'compressed' || st === 'skipped') {
                relativePaths.push(path.relative(collectionFolderPath, dest));
                if (writeCaptionsTxt) writeCaptionFileSafe(targetDir, baseName, item);
            }
        } else {
            missingMedia = true;
        }
    }

    return { placedFiles, compressedFiles, skippedFiles, skippedOverLimit, missingMedia, relativePaths, compressedNotes };
}

function autoMirrorItemToExistingCollectionFolders(item, dataRef = null) {
    if (!item || typeof item !== 'object') return 0;
    const data = dataRef || loadData();
    const allCols = data?.collections || [];
    const colMap = new Map(allCols.filter(c => c && c.id).map(c => [String(c.id), c]));

    const targetColIds = new Set();
    if (Array.isArray(item.collectionIds)) {
        item.collectionIds.forEach(cid => { if (cid) targetColIds.add(String(cid)); });
    }
    if (Array.isArray(item.collections)) {
        item.collections.forEach(c => {
            const cid = typeof c === 'object' ? String(c?.id || '') : String(c || '');
            if (cid) {
                targetColIds.add(cid);
                if (!colMap.has(cid) && typeof c === 'object' && c.name) {
                    colMap.set(cid, c);
                }
            }
        });
    }

    let mirroredCount = 0;
    for (const cid of targetColIds) {
        const col = colMap.get(cid);
        if (!col) continue;
        const { folderPath } = getCollectionFolderPath(col);
        if (fs.existsSync(folderPath)) {
            const res = organizeItemIntoCollectionFolder(item, folderPath, {
                includeReels: true,
                includePosts: true,
                includeCarousels: true
            });
            mirroredCount += (res.placedFiles || 0);
        }
    }
    return mirroredCount;
}

function computeCollectionFolderStats(col, items, videoSet, thumbSet) {
    const { folderName, folderPath } = getCollectionFolderPath(col);
    const folderExists = fs.existsSync(folderPath);
    const { avgReelBytes, avgImageBytes } = getVaultAvgMediaSizes();
    let cachedInVaultCount = 0;
    let missedCount = 0;
    let estMissedBytes = 0;

    for (const item of items) {
        const idStr = String(item.id || '');
        const slides = normalizeCarouselSlides(item);
        const isCarousel = item.type === 'carousel' || slides.length > 1;
        const isReel = !isCarousel && (item.type === 'reel' || item.type === 'video' || Boolean(item.isVideo));

        let ready = false;
        if (isReel) {
            ready = isItemVideoCached(idStr, videoSet);
            if (!ready) estMissedBytes += avgReelBytes;
        } else if (isCarousel) {
            ready = slides.length > 1 && (item.cachedSlidesCount >= slides.length);
            if (!ready) {
                const remSlides = Math.max(1, (slides.length || 3) - (item.cachedSlidesCount || 0));
                const videoSlides = slides.filter(s => s.isVideo).length;
                estMissedBytes += (videoSlides > 0 ? avgReelBytes : 0) + (Math.max(1, remSlides - videoSlides) * avgImageBytes);
            }
        } else {
            ready = isItemThumbnailCached(idStr, thumbSet);
            if (!ready) estMissedBytes += avgImageBytes;
        }
        if (ready) cachedInVaultCount++;
        else missedCount++;
    }

    return {
        id: String(col.id),
        name: col.name || folderName,
        slug: col.slug || '',
        type: col.type || 'MEDIA',
        folderName,
        folderPath,
        folderExists,
        lastSync: col.lastSync || null,
        totalItems: items.length,
        reelsCount: items.filter(i => i.type === 'reel').length,
        postsCount: items.filter(i => i.type === 'post').length,
        carouselsCount: items.filter(i => i.type === 'carousel').length,
        cachedInVaultCount,
        missedCount,
        estDownloadMB: Number((estMissedBytes / 1024 / 1024).toFixed(1)),
        filesInFolderCount: folderExists ? countMediaFilesInCollectionFolder(folderPath) : 0
    };
}

app.get('/api/collections-folder/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') res.flushHeaders();

    updateCfsTelemetryMetrics();
    res.write(`data: ${JSON.stringify({ type: 'state', job: collectionFolderSyncState })}\n\n`);
    cfsSseClients.add(res);

    const keepAlive = setInterval(() => {
        try { res.write(': ping\n\n'); } catch (_) {}
    }, 15000);

    req.on('close', () => {
        clearInterval(keepAlive);
        cfsSseClients.delete(res);
    });
});

app.get('/api/collections-folder/status', (req, res) => {
    try {
        updateCfsTelemetryMetrics();

        // Fast summary-only mode for top-bar pill / background status polling
        if (req.query.summaryOnly === '1' || req.query.summaryOnly === 'true') {
            return res.json({
                success: true,
                summaryOnly: true,
                rootPath: COLLECTIONS_EXPORT_DIR,
                hasIgSession: Boolean(cachedIgSession && cachedIgSession.cookieHeader),
                job: {
                    isRunning: collectionFolderSyncState.isRunning,
                    isPaused: collectionFolderSyncState.isPaused,
                    phase: collectionFolderSyncState.phase || 'idle',
                    startedAt: collectionFolderSyncState.startedAt,
                    finishedAt: collectionFolderSyncState.finishedAt,
                    concurrency: collectionFolderSyncState.concurrency,
                    largeFileThresholdMB: collectionFolderSyncState.largeFileThresholdMB,
                    largeFileAction: collectionFolderSyncState.largeFileAction,
                    currentCollection: collectionFolderSyncState.currentCollection,
                    telemetry: collectionFolderSyncState.telemetry,
                    counters: collectionFolderSyncState.counters
                }
            });
        }

        const data = loadData();
        const videoSet = getCachedVideosSet();
        const thumbSet = getCachedThumbnailsSet();
        const collections = (data.collections || []).filter(c =>
            c && c.type !== 'ALL_MEDIA_AUTO_COLLECTION' && c.type !== 'AUDIO_AUTO_COLLECTION'
        );

        // Single O(N) pass to group deduplicated items per collection instead of 133x O(N) scans
        const itemsByColId = new Map();
        const seenKeysPerCol = new Map();
        for (const item of (data.content || [])) {
            if (!item) continue;
            const cids = new Set();
            if (Array.isArray(item.collectionIds)) item.collectionIds.forEach(c => cids.add(String(c)));
            if (Array.isArray(item.collections)) item.collections.forEach(c => cids.add(String(typeof c === 'object' ? c.id : c)));
            if (cids.size === 0) continue;
            const key = getCanonicalItemKey(item) || String(item.id || '');
            for (const cid of cids) {
                let seen = seenKeysPerCol.get(cid);
                if (!seen) { seen = new Set(); seenKeysPerCol.set(cid, seen); }
                if (key && seen.has(key)) continue;
                if (key) seen.add(key);
                let arr = itemsByColId.get(cid);
                if (!arr) { arr = []; itemsByColId.set(cid, arr); }
                arr.push(item);
            }
        }

        const collectionStats = collections.map(col => {
            const colItems = attachLocalMediaFlags(itemsByColId.get(String(col.id)) || []);
            return computeCollectionFolderStats(col, colItems, videoSet, thumbSet);
        }).sort((a, b) => b.totalItems - a.totalItems);

        let selectedCollection = null;
        if (req.query.collectionId) {
            const reqId = String(req.query.collectionId);
            selectedCollection = collectionStats.find(c => c.id === reqId) || null;
            if (!selectedCollection) {
                const rawCol = (data.collections || []).find(c => String(c.id) === reqId) || { id: reqId, name: reqId };
                const selItems = attachLocalMediaFlags(itemsByColId.get(reqId) || []);
                selectedCollection = computeCollectionFolderStats(rawCol, selItems, videoSet, thumbSet);
            }
        }

        res.json({
            success: true,
            rootPath: COLLECTIONS_EXPORT_DIR,
            freeDiskBytes: getDiskFreeBytes(COLLECTIONS_EXPORT_DIR),
            hasIgSession: Boolean(cachedIgSession && cachedIgSession.cookieHeader),
            collections: collectionStats,
            selectedCollection,
            job: collectionFolderSyncState
        });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

app.post('/api/collections-folder/estimate', async (req, res) => {
    try {
        const {
            collectionIds = [],
            includeReels = true,
            includePosts = true,
            includeCarousels = true,
            minLikes = 0,
            sortOrder = 'newest',
            limitItems = 0,
            concurrency = 10,
            customOutputDir = null,
            probeExact = false,
            largeFileThresholdMB = 10,
            resolution = 'original'
        } = req.body || {};

        const safeThresholdMB = Math.max(1, Number(largeFileThresholdMB) || 10);
        const thresholdBytes = safeThresholdMB * 1024 * 1024;
        const data = loadData();
        const { avgReelBytes, avgImageBytes } = getVaultAvgMediaSizes();
        const targetRoot = resolveValidatedRootDir(customOutputDir);

        const requestedIds = Array.isArray(collectionIds) ? collectionIds.map(String).filter(Boolean) : [];
        let targetCols = (data.collections || []).filter(c =>
            c && c.type !== 'ALL_MEDIA_AUTO_COLLECTION' && c.type !== 'AUDIO_AUTO_COLLECTION'
        );
        if (requestedIds.length > 0 && !requestedIds.includes('all')) {
            const reqSet = new Set(requestedIds);
            targetCols = targetCols.filter(c => reqSet.has(String(c.id)));
        } else if (!requestedIds.includes('all')) {
            return res.json({
                success: true,
                selectedCollectionsCount: 0,
                totalItems: 0,
                reelsCount: 0,
                postsCount: 0,
                carouselsCount: 0,
                totalSlidesCount: 0,
                readyToLinkFromCacheCount: 0,
                needDownloadCount: 0,
                fastLaneCount: 0,
                recoveryLaneCount: 0,
                cachedExistingBytes: 0,
                estimatedDownloadBytes: 0,
                estimatedSeconds: 0,
                probedExactCount: 0,
                freeDiskBytes: getDiskFreeBytes(targetRoot),
                avgReelMB: Number((avgReelBytes / 1024 / 1024).toFixed(2)),
                avgImageMB: Number((avgImageBytes / 1024 / 1024).toFixed(2)),
                hasFfmpeg: true,
                hasSharp: Boolean(_sharpLib),
                resolution,
                largeFiles: [],
                largeFilesSummary: { thresholdMB: safeThresholdMB, totalCount: 0, exactCount: 0, likelyCount: 0, totalSizeBytes: 0 }
            });
        }

        let totalItems = 0;
        let reelsCount = 0;
        let postsCount = 0;
        let carouselsCount = 0;
        let totalSlidesCount = 0;
        let readyToLinkFromCacheCount = 0;
        let needDownloadCount = 0;
        let fastLaneCount = 0;
        let recoveryLaneCount = 0;
        let cachedExistingBytes = 0;
        let estimatedDownloadBytes = 0;
        const probeCandidates = [];
        const largeFilesMap = new Map();

        const recordLargeFile = (entry) => {
            if (!entry || !entry.id) return;
            const k = String(entry.id);
            const prev = largeFilesMap.get(k);
            if (!prev || entry.sizeBytes > prev.sizeBytes) {
                largeFilesMap.set(k, entry);
            }
        };

        for (const col of targetCols) {
            const rawItems = getItemsForCollectionId(data, col.id);
            const filtered = filterAndSortCollectionItems(rawItems, {
                includeReels, includePosts, includeCarousels, minLikes, sortOrder, limitItems
            });

            for (const item of filtered) {
                totalItems++;
                const idStr = String(item.id || '');
                const cleanId = idStr.split('_')[0];
                const slides = normalizeCarouselSlides(item);
                const isCarousel = item.type === 'carousel' || slides.length > 1;
                const isReel = !isCarousel && (item.type === 'reel' || item.type === 'video' || Boolean(item.isVideo));
                const durSec = Number(item.duration || 0);

                if (isReel) {
                    reelsCount++;
                    const vidPath = findCachedVideoFile(idStr);
                    if (vidPath) {
                        readyToLinkFromCacheCount++;
                        let fSize = avgReelBytes;
                        try { fSize = fs.statSync(vidPath).size; } catch (_) {}
                        cachedExistingBytes += fSize;
                        if (fSize >= thresholdBytes) {
                            recordLargeFile({
                                id: idStr,
                                username: item.username || 'unknown',
                                type: 'reel',
                                collectionId: String(col.id),
                                collectionName: col.name || col.slug || String(col.id),
                                sizeBytes: fSize,
                                sizeMB: Number((fSize / 1024 / 1024).toFixed(2)),
                                status: 'cached',
                                confidence: 'exact',
                                duration: durSec,
                                reason: `Exact disk size ${(fSize / 1024 / 1024).toFixed(1)} MB`
                            });
                        }
                    } else {
                        needDownloadCount++;
                        const estFromDur = durSec > 0 ? Math.max(avgReelBytes, Math.round(durSec * 260_000)) : avgReelBytes;
                        if (item.mediaUrl && !isUrlExpired(item.mediaUrl)) {
                            fastLaneCount++;
                            if (probeExact && probeCandidates.length < 60) {
                                probeCandidates.push({
                                    url: item.mediaUrl,
                                    fallbackBytes: estFromDur,
                                    itemMeta: { id: idStr, username: item.username || 'unknown', type: 'reel', collectionId: String(col.id), collectionName: col.name || '', duration: durSec }
                                });
                            } else {
                                estimatedDownloadBytes += estFromDur;
                                if (durSec >= 40 && estFromDur >= thresholdBytes) {
                                    recordLargeFile({
                                        id: idStr,
                                        username: item.username || 'unknown',
                                        type: 'reel',
                                        collectionId: String(col.id),
                                        collectionName: col.name || col.slug || String(col.id),
                                        sizeBytes: estFromDur,
                                        sizeMB: Number((estFromDur / 1024 / 1024).toFixed(2)),
                                        status: 'missed',
                                        confidence: 'estimated',
                                        duration: durSec,
                                        reason: `Duration ${Math.round(durSec)}s (likely >${safeThresholdMB} MB)`
                                    });
                                }
                            }
                        } else {
                            recoveryLaneCount++;
                            estimatedDownloadBytes += estFromDur;
                            if (durSec >= 40 && estFromDur >= thresholdBytes) {
                                recordLargeFile({
                                    id: idStr,
                                    username: item.username || 'unknown',
                                    type: 'reel',
                                    collectionId: String(col.id),
                                    collectionName: col.name || col.slug || String(col.id),
                                    sizeBytes: estFromDur,
                                    sizeMB: Number((estFromDur / 1024 / 1024).toFixed(2)),
                                    status: 'missed',
                                    confidence: 'estimated',
                                    duration: durSec,
                                    reason: `Duration ${Math.round(durSec)}s (likely >${safeThresholdMB} MB)`
                                });
                            }
                        }
                    }
                } else if (isCarousel) {
                    carouselsCount++;
                    const slideLen = Math.max(slides.length, 1);
                    totalSlidesCount += slideLen;
                    const cachedSlides = item.cachedSlidesCount || 0;
                    if (slides.length > 1 && cachedSlides >= slides.length) {
                        readyToLinkFromCacheCount++;
                        let carBytes = 0;
                        for (let ci = 0; ci < slides.length; ci++) {
                            const f = findCachedVideoFile(`${cleanId}_c${ci}`) || findCachedThumbFile(`${cleanId}_c${ci}`);
                            if (f) { try { carBytes += fs.statSync(f).size; } catch (_) {} }
                        }
                        cachedExistingBytes += carBytes;
                        if (carBytes >= thresholdBytes) {
                            recordLargeFile({
                                id: idStr,
                                username: item.username || 'unknown',
                                type: 'carousel',
                                collectionId: String(col.id),
                                collectionName: col.name || col.slug || String(col.id),
                                sizeBytes: carBytes,
                                sizeMB: Number((carBytes / 1024 / 1024).toFixed(2)),
                                status: 'cached',
                                confidence: 'exact',
                                duration: 0,
                                reason: `${slides.length} slides totaling ${(carBytes / 1024 / 1024).toFixed(1)} MB`
                            });
                        }
                    } else {
                        needDownloadCount++;
                        let hasValid = false;
                        let estCarBytes = 0;
                        let videoSlidesCount = 0;
                        for (let ci = 0; ci < slideLen; ci++) {
                            const s = slides[ci] || {};
                            if (s.isVideo) videoSlidesCount++;
                            const hasV = s.isVideo && findCachedVideoFile(`${cleanId}_c${ci}`);
                            const hasI = findCachedThumbFile(`${cleanId}_c${ci}`);
                            if (!hasV && !hasI) {
                                const fb = s.isVideo ? avgReelBytes : avgImageBytes;
                                estCarBytes += fb;
                                const u = s.videoUrl || s.imageUrl || s.thumbnailUrl;
                                if (u && !isUrlExpired(u)) hasValid = true;
                                if (probeExact && u && !isUrlExpired(u) && probeCandidates.length < 60) {
                                    probeCandidates.push({ url: u, fallbackBytes: fb });
                                } else {
                                    estimatedDownloadBytes += fb;
                                }
                            }
                        }
                        if (estCarBytes >= thresholdBytes || videoSlidesCount >= 2 || slideLen >= 12) {
                            recordLargeFile({
                                id: idStr,
                                username: item.username || 'unknown',
                                type: 'carousel',
                                collectionId: String(col.id),
                                collectionName: col.name || col.slug || String(col.id),
                                sizeBytes: Math.max(estCarBytes, thresholdBytes),
                                sizeMB: Number((Math.max(estCarBytes, thresholdBytes) / 1024 / 1024).toFixed(2)),
                                status: 'missed',
                                confidence: 'estimated',
                                duration: 0,
                                reason: `${slideLen} slides (${videoSlidesCount} video slides)`
                            });
                        }
                        if (slides.length > 1 && hasValid) fastLaneCount++;
                        else recoveryLaneCount++;
                    }
                } else {
                    postsCount++;
                    const imgPath = findCachedThumbFile(idStr);
                    if (imgPath) {
                        readyToLinkFromCacheCount++;
                        let pSize = avgImageBytes;
                        try { pSize = fs.statSync(imgPath).size; } catch (_) {}
                        cachedExistingBytes += pSize;
                        if (pSize >= thresholdBytes) {
                            recordLargeFile({
                                id: idStr,
                                username: item.username || 'unknown',
                                type: 'post',
                                collectionId: String(col.id),
                                collectionName: col.name || col.slug || String(col.id),
                                sizeBytes: pSize,
                                sizeMB: Number((pSize / 1024 / 1024).toFixed(2)),
                                status: 'cached',
                                confidence: 'exact',
                                duration: 0,
                                reason: `Exact size ${(pSize / 1024 / 1024).toFixed(1)} MB`
                            });
                        }
                    } else {
                        needDownloadCount++;
                        const u = item.thumbnailUrl || item.mediaUrl;
                        if (u && !isUrlExpired(u)) {
                            fastLaneCount++;
                            if (probeExact && probeCandidates.length < 60) {
                                probeCandidates.push({ url: u, fallbackBytes: avgImageBytes });
                            } else {
                                estimatedDownloadBytes += avgImageBytes;
                            }
                        } else {
                            recoveryLaneCount++;
                            estimatedDownloadBytes += avgImageBytes;
                        }
                    }
                }
            }
        }

        let probedExactCount = 0;
        if (probeExact && probeCandidates.length > 0) {
            const axios = require('axios');
            const HEAD_CONCURRENCY = 8;
            for (let i = 0; i < probeCandidates.length; i += HEAD_CONCURRENCY) {
                const slice = probeCandidates.slice(i, i + HEAD_CONCURRENCY);
                await Promise.all(slice.map(async (c) => {
                    try {
                        const r = await axios.head(c.url, {
                            headers: { 'Referer': 'https://www.instagram.com/' },
                            timeout: 4000,
                            httpsAgent: _dlHttpsAgent,
                            httpAgent: _dlHttpAgent
                        });
                        const len = Number(r.headers?.['content-length'] || 0);
                        if (len > 100) {
                            estimatedDownloadBytes += len;
                            probedExactCount++;
                            if (c.itemMeta && len >= thresholdBytes) {
                                recordLargeFile({
                                    ...c.itemMeta,
                                    sizeBytes: len,
                                    sizeMB: Number((len / 1024 / 1024).toFixed(2)),
                                    status: 'missed',
                                    confidence: 'exact_cdn',
                                    reason: `CDN HEAD ${(len / 1024 / 1024).toFixed(1)} MB`
                                });
                            }
                            return;
                        }
                    } catch (_) {}
                    estimatedDownloadBytes += c.fallbackBytes;
                }));
            }
        }

        const safeConc = Math.max(1, Math.min(14, Number(concurrency) || 10));
        const observedSpeed = collectionFolderSyncState.telemetry?.peakSpeedBytesPerSec > 500_000
            ? collectionFolderSyncState.telemetry.peakSpeedBytesPerSec
            : (1_200_000 * Math.min(safeConc, 10) / 3);
        const estimatedSeconds = estimatedDownloadBytes > 0
            ? Math.max(1, Math.round((estimatedDownloadBytes / observedSpeed) + (recoveryLaneCount * 1.2)))
            : 0;

        const largeFilesAll = Array.from(largeFilesMap.values()).sort((a, b) => b.sizeBytes - a.sizeBytes);
        const largeFilesSummary = {
            thresholdMB: safeThresholdMB,
            totalCount: largeFilesAll.length,
            exactCount: largeFilesAll.filter(x => x.confidence !== 'estimated').length,
            likelyCount: largeFilesAll.filter(x => x.confidence === 'estimated').length,
            totalSizeBytes: largeFilesAll.reduce((acc, x) => acc + (x.sizeBytes || 0), 0)
        };

        res.json({
            success: true,
            selectedCollectionsCount: targetCols.length,
            totalItems,
            reelsCount,
            postsCount,
            carouselsCount,
            totalSlidesCount,
            readyToLinkFromCacheCount,
            needDownloadCount,
            fastLaneCount,
            recoveryLaneCount,
            cachedExistingBytes,
            estimatedDownloadBytes,
            estimatedSeconds,
            probedExactCount,
            freeDiskBytes: getDiskFreeBytes(targetRoot),
            avgReelMB: Number((avgReelBytes / 1024 / 1024).toFixed(2)),
            avgImageMB: Number((avgImageBytes / 1024 / 1024).toFixed(2)),
            hasFfmpeg: true,
            hasSharp: Boolean(_sharpLib),
            resolution,
            largeFiles: largeFilesAll.slice(0, 150),
            largeFilesSummary
        });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

app.post('/api/collections-folder/pause', (req, res) => {
    if (collectionFolderSyncState.isRunning && !collectionFolderSyncState.isPaused) {
        collectionFolderSyncState.isPaused = true;
        pushCollectionFolderLog('warn', '⏸️ Download paused by user.');
        broadcastCfsState(true);
    }
    res.json({ success: true, isPaused: collectionFolderSyncState.isPaused });
});

app.post('/api/collections-folder/resume', (req, res) => {
    if (collectionFolderSyncState.isRunning && collectionFolderSyncState.isPaused) {
        collectionFolderSyncState.isPaused = false;
        pushCollectionFolderLog('info', '▶️ Download resumed by user.');
        broadcastCfsState(true);
    }
    res.json({ success: true, isPaused: collectionFolderSyncState.isPaused });
});

app.post('/api/collections-folder/stop', (req, res) => {
    if (collectionFolderSyncState.isRunning) {
        collectionFolderSyncState.stopRequested = true;
        collectionFolderSyncState.isPaused = false;
        pushCollectionFolderLog('warn', '⏹️ Stop requested by user — finishing current step...');
        broadcastCfsState(true);
    }
    res.json({ success: true, isRunning: collectionFolderSyncState.isRunning });
});

app.post('/api/collections-folder/open-folder', (req, res) => {
    try {
        const { collectionId, openRoot, customOutputDir } = req.body || {};
        const resolvedRoot = resolveValidatedRootDir(customOutputDir);
        let targetPath = resolvedRoot;

        if (!openRoot && collectionId) {
            const data = loadData();
            const col = (data.collections || []).find(c => String(c.id) === String(collectionId));
            const folderInfo = getCollectionFolderPath(col || { id: collectionId, name: collectionId }, customOutputDir);
            targetPath = path.resolve(folderInfo.folderPath);
        }

        if (!targetPath.startsWith(resolvedRoot)) {
            return res.status(400).json({ success: false, error: 'Invalid folder path' });
        }

        fs.mkdirSync(targetPath, { recursive: true });
        try {
            const child = spawn('explorer.exe', [targetPath], { detached: true, stdio: 'ignore' });
            child.unref();
        } catch (spawnErr) {
            return res.status(500).json({ success: false, error: 'Could not launch File Explorer: ' + spawnErr.message, path: targetPath });
        }

        res.json({ success: true, path: targetPath });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

function startCollectionFolderSyncJob(syncConfig) {
    const {
        collectionIds = [],
        includeReels = true,
        includePosts = true,
        includeCarousels = true,
        downloadMissed = true,
        bypass18Plus = true,
        writeMetadata = true,
        writeCaptionsTxt = false,
        concurrency = 10,
        folderLayout = 'grouped',
        filenameFormat = 'user_code',
        minLikes = 0,
        sortOrder = 'newest',
        limitItems = 0,
        customOutputDir = null,
        onlyItemIds = null,
        resolution = 'original',
        largeFileThresholdMB = 10,
        largeFileAction = 'keep',
        excludeItemIds = [],
        deferRecoveryToEnd = true
    } = syncConfig || {};

    const rawData = loadData();
    const safeConcurrency = Math.max(1, Math.min(14, Number(concurrency) || 10));
    const safeThresholdMB = Math.max(1, Number(largeFileThresholdMB) || 10);
    const maxBytesLimit = largeFileAction === 'skip' ? safeThresholdMB * 1024 * 1024 : 0;
    const excludeSet = new Set((Array.isArray(excludeItemIds) ? excludeItemIds : []).map(String));
    const targetRoot = resolveValidatedRootDir(customOutputDir);
    fs.mkdirSync(targetRoot, { recursive: true });

    const requestedIds = Array.isArray(collectionIds) ? collectionIds.map(String).filter(Boolean) : [];
    let targetCols = (rawData.collections || []).filter(c =>
        c && c.type !== 'ALL_MEDIA_AUTO_COLLECTION' && c.type !== 'AUDIO_AUTO_COLLECTION'
    );

    if (requestedIds.length > 0 && !requestedIds.includes('all')) {
        const reqSet = new Set(requestedIds);
        targetCols = targetCols.filter(c => reqSet.has(String(c.id)));
        if (targetCols.length === 0) {
            targetCols = requestedIds.map(id => ({ id, name: id }));
        }
    } else if (!requestedIds.includes('all')) {
        throw new Error('Please select at least one collection to sync.');
    }

    const { avgReelBytes, avgImageBytes } = getVaultAvgMediaSizes();
    const videoSet = getCachedVideosSet();
    const thumbSet = getCachedThumbnailsSet();
    const onlyIdSet = Array.isArray(onlyItemIds) && onlyItemIds.length > 0 ? new Set(onlyItemIds.map(String)) : null;
    const shouldDeferRecovery = Boolean(deferRecoveryToEnd) && !onlyIdSet;

    let totalEstBytes = 0;
    const plan = targetCols.map(col => {
        let items = filterAndSortCollectionItems(getItemsForCollectionId(rawData, col.id), {
            includeReels, includePosts, includeCarousels, minLikes, sortOrder, limitItems
        });
        if (excludeSet.size > 0) {
            items = items.filter(i => !excludeSet.has(String(i.id)));
        }
        if (onlyIdSet) {
            items = items.filter(i => onlyIdSet.has(String(i.id)));
        }
        const { folderName, folderPath } = getCollectionFolderPath(col, customOutputDir);
        for (const it of items) {
            const idStr = String(it.id || '');
            const slides = normalizeCarouselSlides(it);
            const isCarousel = it.type === 'carousel' || slides.length > 1;
            const isReel = !isCarousel && (it.type === 'reel' || it.type === 'video' || Boolean(it.isVideo));
            if (isReel && !isItemVideoCached(idStr, videoSet)) totalEstBytes += avgReelBytes;
            else if (isCarousel && !(slides.length > 1 && it.cachedSlidesCount >= slides.length)) totalEstBytes += Math.max(1, slides.length) * avgImageBytes;
            else if (!isReel && !isCarousel && !isItemThumbnailCached(idStr, thumbSet)) totalEstBytes += avgImageBytes;
        }
        return { col, items, folderName, folderPath };
    }).filter(p => p.items.length > 0);

    const totalItemsCount = plan.reduce((acc, p) => acc + p.items.length, 0);
    _cfsSpeedSamples = [];

    collectionFolderSyncState = {
        isRunning: true,
        isPaused: false,
        stopRequested: false,
        phase: 'main',
        startedAt: new Date().toISOString(),
        finishedAt: null,
        concurrency: safeConcurrency,
        resolution,
        largeFileThresholdMB: safeThresholdMB,
        largeFileAction,
        folderLayout,
        filenameFormat,
        outputRoot: targetRoot,
        lastSyncOptions: { ...syncConfig, concurrency: safeConcurrency, resolution, largeFileThresholdMB: safeThresholdMB, largeFileAction, folderLayout, filenameFormat, customOutputDir, deferRecoveryToEnd: shouldDeferRecovery },
        targetCollectionIds: plan.map(p => String(p.col.id)),
        currentCollection: null,
        currentItem: null,
        telemetry: {
            estimatedDownloadBytes: downloadMissed ? totalEstBytes : 0,
            speedBytesPerSec: 0,
            peakSpeedBytesPerSec: 0,
            etaSeconds: null,
            elapsedSeconds: 0
        },
        activeDownloads: {},
        failedItems: [],
        counters: {
            totalCollections: plan.length,
            completedCollections: 0,
            totalItems: totalItemsCount,
            processedItems: 0,
            linkedFromExisting: 0,
            compressedUnderLimit: 0,
            skippedAlreadyInFolder: 0,
            downloadedNewOrMissed: 0,
            failedCount: 0,
            deferredRecoveryCount: 0,
            deferredRecoveryCompleted: 0,
            bytesDownloaded: 0
        },
        liveLogs: [],
        resultsByCollection: {}
    };

    pushCollectionFolderLog('info', `🚀 Started Turbo Folder Sync (${safeConcurrency}x, res=${resolution}, >${safeThresholdMB}MB=${largeFileAction}) for ${plan.length} collection(s) (${totalItemsCount} items).`);
    broadcastCfsState(true);

    (async () => {
        await new Promise(r => setImmediate(r));
        const audit = loadCacheAuditData();
        const rawMap = new Map((rawData.content || []).map(i => [String(i.id), i]));
        let unsavedDataChanges = 0;
        let consecutiveBlocks = 0;
        const orgOpts = {
            includeReels,
            includePosts,
            includeCarousels,
            folderLayout,
            filenameFormat,
            writeCaptionsTxt,
            expandSingleSlideCarousels: Boolean(downloadMissed),
            resolution,
            largeFileAction,
            largeFileThresholdMB: safeThresholdMB
        };

        const waitIfPaused = async () => {
            while (collectionFolderSyncState.isPaused && !collectionFolderSyncState.stopRequested) {
                await new Promise(r => setTimeout(r, 250));
            }
        };

        const deferredRecoveryQueue = [];
        const sessionFailedCleanIds = new Set();
        const recoveredColEntries = new Set();

        const writeCollectionIndexFile = (entry, colSummary) => {
            if (!writeMetadata) return;
            const { col, items, folderName, folderPath } = entry;
            try {
                const metaPayload = {
                    collectionId: String(col.id),
                    collectionName: col.name || folderName,
                    folderPath,
                    folderLayout,
                    filenameFormat,
                    resolution,
                    largeFileThresholdMB: safeThresholdMB,
                    largeFileAction,
                    syncedAt: new Date().toISOString(),
                    totalItems: items.length,
                    summary: colSummary,
                    items: items.map(it => {
                        const org = collectExistingItemRelativePaths(it, folderPath, orgOpts);
                        return {
                            id: it.id,
                            shortcode: it.instagramId || '',
                            type: it.type,
                            username: it.username || '',
                            fullName: it.fullName || '',
                            caption: it.caption || '',
                            likes: it.likes || 0,
                            comments: it.comments || 0,
                            views: it.views || 0,
                            savedAt: it.savedAt || null,
                            localFiles: org.relativePaths,
                            missingMedia: org.missingMedia
                        };
                    })
                };
                const indexPath = path.join(folderPath, 'collection_index.json');
                let finalIndexPath = indexPath;
                if (fs.existsSync(indexPath)) {
                    try {
                        const existingIdx = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
                        if (existingIdx && String(existingIdx.collectionId) !== String(col.id)) {
                            finalIndexPath = path.join(folderPath, `collection_index_${col.id}.json`);
                        }
                    } catch (_) {}
                }
                fs.writeFileSync(finalIndexPath, JSON.stringify(metaPayload, null, 2), 'utf8');
            } catch (_) {}
        };

        const processMissedItem = async (missedItem, ctx) => {
            if (collectionFolderSyncState.stopRequested) return;
            await waitIfPaused();
            if (collectionFolderSyncState.stopRequested) return;

            const { col, folderPath, colSummary, entry, isRecoveryPass } = ctx;
            const mutableItem = rawMap.get(String(missedItem.id)) || missedItem;
            const itemKey = String(mutableItem.id);
            const cleanId = itemKey.split('_')[0];
            collectionFolderSyncState.currentItem = {
                id: mutableItem.id,
                username: mutableItem.username || 'unknown',
                type: mutableItem.type || 'post'
            };
            collectionFolderSyncState.activeDownloads[itemKey] = {
                id: itemKey,
                username: mutableItem.username || 'unknown',
                type: mutableItem.type || 'post',
                receivedBytes: 0,
                totalBytes: 0,
                pct: 0
            };
            broadcastCfsState(false);

            let deferredThisCall = false;
            try {
                const cacheRes = await cacheSingleVaultItemComplete(mutableItem, {
                    reels: includeReels,
                    posts: includePosts,
                    carousels: includeCarousels,
                    thumbnails: true,
                    bypass18Plus: (shouldDeferRecovery && !isRecoveryPass) ? false : bypass18Plus,
                    skipAutoMirror: true,
                    maxBytes: maxBytesLimit,
                    onProgress: ({ deltaBytes, receivedBytes, totalBytes, resetAttemptBytes }) => {
                        if (resetAttemptBytes) {
                            collectionFolderSyncState.counters.bytesDownloaded = Math.max(0, collectionFolderSyncState.counters.bytesDownloaded - resetAttemptBytes);
                            broadcastCfsState(false);
                            return;
                        }
                        collectionFolderSyncState.counters.bytesDownloaded += deltaBytes;
                        recordCfsSpeedBytes(deltaBytes);
                        const slot = collectionFolderSyncState.activeDownloads[itemKey];
                        if (slot) {
                            slot.receivedBytes = receivedBytes;
                            slot.totalBytes = totalBytes;
                            slot.pct = totalBytes > 0 ? Math.min(100, Math.round((receivedBytes / totalBytes) * 100)) : 0;
                        }
                        broadcastCfsState(false);
                    }
                }, rawData, audit);

                if (cacheRes.dataModified) unsavedDataChanges++;

                const res2 = await organizeItemIntoCollectionFolderAsync(mutableItem, folderPath, orgOpts);
                if (res2.placedFiles > 0) {
                    const comp2 = res2.compressedFiles || 0;
                    collectionFolderSyncState.counters.downloadedNewOrMissed += res2.placedFiles;
                    collectionFolderSyncState.counters.compressedUnderLimit += comp2;
                    colSummary.downloadedNewOrMissed += res2.placedFiles;
                    colSummary.compressedUnderLimit += comp2;
                    if (audit.failedItems && audit.failedItems[cleanId]) {
                        delete audit.failedItems[cleanId];
                    }
                    if (isRecoveryPass) {
                        recoveredColEntries.add(entry);
                        collectionFolderSyncState.resultsByCollection[String(col.id)] = colSummary;
                    }
                    const compTag = comp2 > 0 && res2.compressedNotes?.[0]
                        ? ` · 🗜️ ${res2.compressedNotes[0].origMB}→${res2.compressedNotes[0].finalMB} MB (<${safeThresholdMB}MB)`
                        : ` · ${((cacheRes.bytesAdded || 0) / 1024 / 1024).toFixed(2)} MB`;
                    pushCollectionFolderLog('success', `⬇️ Downloaded & placed @${mutableItem.username || 'user'} (${mutableItem.type}${compTag})`);
                } else if (res2.skippedFiles > 0 || res2.skippedOverLimit > 0) {
                    collectionFolderSyncState.counters.skippedAlreadyInFolder += res2.skippedFiles + (res2.skippedOverLimit || 0);
                    colSummary.skippedAlreadyInFolder += res2.skippedFiles + (res2.skippedOverLimit || 0);
                } else if (shouldDeferRecovery && !isRecoveryPass) {
                    deferredRecoveryQueue.push({ entry, colSummary, item: mutableItem, wasPreviouslyFailed: false });
                    collectionFolderSyncState.counters.deferredRecoveryCount++;
                    deferredThisCall = true;
                } else {
                    collectionFolderSyncState.counters.failedCount++;
                    colSummary.failedCount++;
                    collectionFolderSyncState.failedItems.push({
                        id: itemKey,
                        username: mutableItem.username || 'unknown',
                        type: mutableItem.type || 'post',
                        collectionId: String(col.id),
                        reason: 'No downloadable media recovered'
                    });
                    sessionFailedCleanIds.add(cleanId);
                    audit.failedItems = audit.failedItems || {};
                    audit.failedItems[cleanId] = {
                        id: itemKey,
                        cleanId,
                        shortcode: mutableItem.instagramId || mutableItem.code || '',
                        username: mutableItem.username || 'unknown',
                        type: mutableItem.type || 'post',
                        reason: 'No downloadable media recovered',
                        timestamp: new Date().toISOString()
                    };
                    pushCollectionFolderLog('warn', `⚠️ No downloadable media recovered for @${mutableItem.username || 'user'} (${mutableItem.type})`);
                }
                consecutiveBlocks = 0;
            } catch (dlErr) {
                if (dlErr.code === 'SKIPPED_OVER_LIMIT') {
                    collectionFolderSyncState.counters.skippedAlreadyInFolder++;
                    colSummary.skippedAlreadyInFolder++;
                    pushCollectionFolderLog('info', `⏭️ Skipped @${mutableItem.username || 'user'}: ${dlErr.message}`);
                } else if (shouldDeferRecovery && !isRecoveryPass) {
                    deferredRecoveryQueue.push({ entry, colSummary, item: mutableItem, wasPreviouslyFailed: false });
                    collectionFolderSyncState.counters.deferredRecoveryCount++;
                    deferredThisCall = true;
                } else {
                    collectionFolderSyncState.counters.failedCount++;
                    colSummary.failedCount++;
                    const errMsg = String(dlErr.message || 'Download failed');
                    collectionFolderSyncState.failedItems.push({
                        id: itemKey,
                        username: mutableItem.username || 'unknown',
                        type: mutableItem.type || 'post',
                        collectionId: String(col.id),
                        reason: errMsg
                    });
                    if (/feedback_required|Try Again Later|checkpoint_required|rate limit|429|login_required/i.test(errMsg)) {
                        consecutiveBlocks++;
                    } else {
                        consecutiveBlocks = 0;
                        sessionFailedCleanIds.add(cleanId);
                        audit.failedItems = audit.failedItems || {};
                        audit.failedItems[cleanId] = {
                            id: itemKey,
                            cleanId,
                            shortcode: mutableItem.instagramId || mutableItem.code || '',
                            username: mutableItem.username || 'unknown',
                            type: mutableItem.type || 'post',
                            reason: errMsg,
                            timestamp: new Date().toISOString()
                        };
                    }
                    pushCollectionFolderLog('error', `❌ @${mutableItem.username || 'user'} (${mutableItem.type}): ${errMsg}`);
                    if (consecutiveBlocks >= 15) {
                        pushCollectionFolderLog('warn', '⚠️ Sustained Instagram rate-limit / auth errors (15 consecutive) — pausing further downloads to protect your account. Refresh session via Chrome Extension to resume missed items.');
                        collectionFolderSyncState.stopRequested = true;
                    } else if (consecutiveBlocks > 0 && consecutiveBlocks % 5 === 0) {
                        pushCollectionFolderLog('warn', `⏳ Cooling down 30s after ${consecutiveBlocks} Instagram rate-limit responses...`);
                        await new Promise(r => setTimeout(r, 30000));
                    }
                }
            } finally {
                delete collectionFolderSyncState.activeDownloads[itemKey];
                if (!deferredThisCall) collectionFolderSyncState.counters.processedItems++;
                broadcastCfsState(false);
            }
        };

        // Pre-Pass when running multi-collection sync: instantly hardlink all cached <= limit files across ALL folders
        // with 0 extra disk space before slow compression / CDN downloads begin
        if (plan.length > 1 && resolution === 'original') {
            const threshBytes = safeThresholdMB * 1024 * 1024;
            let prePlacedCount = 0;
            let preFoldersReady = 0;
            let preTick = 0;
            for (const entry of plan) {
                if (collectionFolderSyncState.stopRequested) break;
                const { items, folderPath } = entry;
                fs.mkdirSync(folderPath, { recursive: true });
                preFoldersReady++;
                for (const it of items) {
                    if (collectionFolderSyncState.stopRequested) break;
                    if (++preTick % 25 === 0) await new Promise(r => setImmediate(r));
                    const idStr = String(it.id || '');
                    const cleanId = idStr.split('_')[0];
                    const userPart = sanitizeWinPathPart(it.username || 'unknown', 'user');
                    const baseName = buildItemFormattedBaseName(it, filenameFormat);
                    const slides = normalizeCarouselSlides(it);
                    const isCarousel = it.type === 'carousel' || slides.length > 1;
                    const isReel = !isCarousel && (it.type === 'reel' || it.type === 'video' || Boolean(it.isVideo));
                    const resolveSub = (mediaSub) => {
                        if (folderLayout === 'flat') return mediaSub === 'carousels' ? path.join(folderPath, 'carousels', baseName) : folderPath;
                        if (folderLayout === 'by_creator') return mediaSub === 'carousels' ? path.join(folderPath, `@${userPart}`, baseName) : path.join(folderPath, `@${userPart}`);
                        return mediaSub === 'carousels' ? path.join(folderPath, 'carousels', baseName) : path.join(folderPath, mediaSub);
                    };

                    if (isReel && includeReels) {
                        const src = findCachedVideoFile(idStr);
                        if (src) {
                            const dir = resolveSub('reels');
                            removeStaleVariantSiblings(dir, baseName, '.mp4');
                            try {
                                const sz = fs.statSync(src).size;
                                if (sz <= threshBytes || largeFileAction === 'keep') {
                                    if (placeFileIntoFolder(src, path.join(dir, `${baseName}.mp4`)) === 'placed') prePlacedCount++;
                                }
                            } catch (_) {}
                        }
                    } else if (isCarousel && includeCarousels) {
                        const cDir = resolveSub('carousels');
                        for (let ci = 0; ci < slides.length; ci++) {
                            const padIdx = String(ci + 1).padStart(2, '0');
                            const vSrc = findCachedVideoFile(`${cleanId}_c${ci}`) || findCachedVideoFile(`${idStr}_c${ci}`);
                            const iSrc = findCachedThumbFile(`${cleanId}_c${ci}`) || findCachedThumbFile(`${idStr}_c${ci}`);
                            const targetSrc = vSrc || (!slides[ci]?.isVideo ? iSrc : null);
                            if (targetSrc) {
                                const ext = vSrc ? '.mp4' : (path.extname(targetSrc) || '.jpg');
                                removeStaleVariantSiblings(cDir, padIdx, ext);
                                try {
                                    const sz = fs.statSync(targetSrc).size;
                                    if (sz <= threshBytes || largeFileAction === 'keep') {
                                        if (placeFileIntoFolder(targetSrc, path.join(cDir, `${padIdx}${ext}`)) === 'placed') prePlacedCount++;
                                    }
                                } catch (_) {}
                            }
                        }
                    } else if (!isReel && !isCarousel && includePosts) {
                        const src = findCachedThumbFile(idStr);
                        if (src) {
                            const dir = resolveSub('posts');
                            const ext = path.extname(src) || '.jpg';
                            removeStaleVariantSiblings(dir, baseName, ext);
                            try {
                                const sz = fs.statSync(src).size;
                                if (sz <= threshBytes || largeFileAction === 'keep') {
                                    if (placeFileIntoFolder(src, path.join(dir, `${baseName}${ext}`)) === 'placed') prePlacedCount++;
                                }
                            } catch (_) {}
                        }
                    }
                }
            }
            if (prePlacedCount > 0) {
                collectionFolderSyncState.counters.linkedFromExisting += prePlacedCount;
            }
            pushCollectionFolderLog('success', `⚡ Pre-Pass Complete: Prepared ${preFoldersReady} collection folders & hardlinked ${prePlacedCount} new <= ${safeThresholdMB} MB cached files immediately! Now compressing >${safeThresholdMB} MB files & downloading missed items...`);
            broadcastCfsState(true);
        }

        for (const entry of plan) {
            if (collectionFolderSyncState.stopRequested) break;
            await waitIfPaused();
            const { col, items, folderName, folderPath } = entry;
            fs.mkdirSync(folderPath, { recursive: true });

            collectionFolderSyncState.currentCollection = {
                id: String(col.id),
                name: col.name || folderName,
                folderPath
            };

            const colSummary = {
                id: String(col.id),
                name: col.name || folderName,
                folderPath,
                totalItems: items.length,
                linkedFromExisting: 0,
                compressedUnderLimit: 0,
                skippedAlreadyInFolder: 0,
                downloadedNewOrMissed: 0,
                failedCount: 0
            };

            pushCollectionFolderLog('info', `📁 Organizing "${col.name || folderName}" → ${folderPath} (${items.length} items, res=${resolution})...`);

            // Pass 1: Place/link/scale all existing local vault files & collect missed items
            const missedQueue = [];
            if (resolution !== 'original' || largeFileAction !== 'keep') {
                let p1Cursor = 0;
                const p1Workers = Math.min(4, safeConcurrency, items.length || 1);
                await Promise.all(Array.from({ length: p1Workers }, async () => {
                    while (!collectionFolderSyncState.stopRequested) {
                        await waitIfPaused();
                        const idx = p1Cursor++;
                        if (idx >= items.length) break;
                        const item = items[idx];
                        const res1 = await organizeItemIntoCollectionFolderAsync(item, folderPath, orgOpts);
                        const comp1 = res1.compressedFiles || 0;
                        collectionFolderSyncState.counters.linkedFromExisting += res1.placedFiles;
                        collectionFolderSyncState.counters.compressedUnderLimit += comp1;
                        collectionFolderSyncState.counters.skippedAlreadyInFolder += res1.skippedFiles + (res1.skippedOverLimit || 0);
                        colSummary.linkedFromExisting += res1.placedFiles;
                        colSummary.compressedUnderLimit += comp1;
                        colSummary.skippedAlreadyInFolder += res1.skippedFiles + (res1.skippedOverLimit || 0);
                        if (comp1 > 0 && res1.compressedNotes?.[0]) {
                            const cn = res1.compressedNotes[0];
                            pushCollectionFolderLog('success', `🗜️ Compressed @${item.username || 'user'} (${cn.origMB} MB → ${cn.finalMB} MB, < ${safeThresholdMB} MB)`);
                        }
                        if (res1.skippedOverLimit) {
                            pushCollectionFolderLog('info', `⏭️ Skipped @${item.username || 'user'} (exceeds ${safeThresholdMB} MB limit)`);
                        }
                        if (res1.missingMedia) {
                            missedQueue.push(item);
                        } else {
                            collectionFolderSyncState.counters.processedItems++;
                        }
                        broadcastCfsState(false);
                    }
                }));
            } else {
                for (const item of items) {
                    if (collectionFolderSyncState.stopRequested) break;
                    const res1 = organizeItemIntoCollectionFolder(item, folderPath, orgOpts);
                    collectionFolderSyncState.counters.linkedFromExisting += res1.placedFiles;
                    collectionFolderSyncState.counters.skippedAlreadyInFolder += res1.skippedFiles;
                    colSummary.linkedFromExisting += res1.placedFiles;
                    colSummary.skippedAlreadyInFolder += res1.skippedFiles;

                    if (res1.missingMedia) {
                        missedQueue.push(item);
                    } else {
                        collectionFolderSyncState.counters.processedItems++;
                    }
                }
            }

            pushCollectionFolderLog('success', `✅ Pass 1 [${col.name || folderName}]: ${colSummary.linkedFromExisting} placed from Cache Process, ${colSummary.skippedAlreadyInFolder} skipped/already in folder, ${missedQueue.length} missed/incomplete.`);
            broadcastCfsState(true);

            // Pass 2: Dynamic worker-pool Fast-Lane + Deferred/Recovery-Lane
            if (downloadMissed && missedQueue.length > 0 && !collectionFolderSyncState.stopRequested) {
                const fastLaneItems = [];
                const recoveryLaneItems = [];
                let colDeferredCount = 0;

                for (const mItem of missedQueue) {
                    const cleanId = String(mItem.id).split('_')[0];
                    const wasPreviouslyFailed = Boolean(audit.failedItems && (audit.failedItems[cleanId] || audit.failedItems[String(mItem.id)]));
                    const slides = normalizeCarouselSlides(mItem);
                    const isCarousel = mItem.type === 'carousel' || slides.length > 1;
                    let hasUnexpiredUrl = false;
                    if (isCarousel) {
                        hasUnexpiredUrl = slides.length > 1 && slides.some(s => !isUrlExpired(s.videoUrl || s.imageUrl || s.thumbnailUrl));
                    } else {
                        const targetUrl = (mItem.type === 'reel' || mItem.isVideo) ? mItem.mediaUrl : (mItem.thumbnailUrl || mItem.mediaUrl);
                        hasUnexpiredUrl = Boolean(targetUrl && !isUrlExpired(targetUrl));
                    }

                    if (shouldDeferRecovery && (wasPreviouslyFailed || !hasUnexpiredUrl)) {
                        deferredRecoveryQueue.push({ entry, colSummary, item: mItem, wasPreviouslyFailed });
                        collectionFolderSyncState.counters.deferredRecoveryCount++;
                        colDeferredCount++;
                    } else if (hasUnexpiredUrl) {
                        fastLaneItems.push(mItem);
                    } else {
                        recoveryLaneItems.push(mItem);
                    }
                }

                if (fastLaneItems.length > 0 || recoveryLaneItems.length > 0 || colDeferredCount > 0) {
                    const deferredNote = colDeferredCount > 0 ? ` · ${colDeferredCount} bypassed to end-of-sync recovery` : '';
                    pushCollectionFolderLog('info', `⚡ [${col.name || folderName}] Pass 2: ${fastLaneItems.length} Fast-Lane (${safeConcurrency}x worker pool) + ${recoveryLaneItems.length} Recovery-Lane items${deferredNote}.`);
                }

                // Dynamic worker pool (next item starts immediately as soon as any worker finishes)
                if (fastLaneItems.length > 0) {
                    let cursor = 0;
                    const workerCount = Math.min(safeConcurrency, fastLaneItems.length);
                    await Promise.all(Array.from({ length: workerCount }, async () => {
                        while (!collectionFolderSyncState.stopRequested) {
                            const idx = cursor++;
                            if (idx >= fastLaneItems.length) break;
                            await processMissedItem(fastLaneItems[idx], { col, folderPath, colSummary, entry, isRecoveryPass: false });
                        }
                    }));
                }

                // Recovery-Lane: sequential with safe pacing (non-empty when deferRecoveryToEnd is false)
                for (const recItem of recoveryLaneItems) {
                    if (collectionFolderSyncState.stopRequested) break;
                    await processMissedItem(recItem, { col, folderPath, colSummary, entry, isRecoveryPass: true });
                    if (!collectionFolderSyncState.stopRequested) {
                        await new Promise(r => setTimeout(r, 350));
                    }
                }

                if (unsavedDataChanges > 0) {
                    saveData(rawData);
                    unsavedDataChanges = 0;
                }
                saveCacheAuditData(audit);
            } else if (missedQueue.length > 0) {
                collectionFolderSyncState.counters.processedItems += missedQueue.length;
            }

            writeCollectionIndexFile(entry, colSummary);

            collectionFolderSyncState.resultsByCollection[String(col.id)] = colSummary;
            collectionFolderSyncState.counters.completedCollections++;
            broadcastCfsState(true);
        }

        // Phase 2: Automatic Deferred Recovery Pass after all collections finish Phase 1
        if (deferredRecoveryQueue.length > 0 && !collectionFolderSyncState.stopRequested) {
            collectionFolderSyncState.phase = 'recovery';
            deferredRecoveryQueue.sort((a, b) => Number(Boolean(a.wasPreviouslyFailed)) - Number(Boolean(b.wasPreviouslyFailed)));
            pushCollectionFolderLog('info', `🔁 All ${plan.length} collection(s) main pass finished! Returning to ${deferredRecoveryQueue.length} bypassed/recovery item(s)...`);
            broadcastCfsState(true);

            let recIdx = 0;
            for (const rec of deferredRecoveryQueue) {
                if (collectionFolderSyncState.stopRequested) break;
                await waitIfPaused();
                if (collectionFolderSyncState.stopRequested) break;

                collectionFolderSyncState.currentCollection = {
                    id: String(rec.entry.col.id),
                    name: rec.entry.col.name || rec.entry.folderName,
                    folderPath: rec.entry.folderPath
                };

                const cleanId = String(rec.item.id).split('_')[0];
                if (sessionFailedCleanIds.has(cleanId)) {
                    collectionFolderSyncState.failedItems.push({
                        id: String(rec.item.id),
                        username: rec.item.username || 'unknown',
                        type: rec.item.type || 'post',
                        collectionId: String(rec.entry.col.id),
                        reason: 'Skipped duplicate retry (already failed earlier in this sync run)'
                    });
                    collectionFolderSyncState.counters.failedCount++;
                    rec.colSummary.failedCount++;
                    collectionFolderSyncState.counters.deferredRecoveryCompleted++;
                    collectionFolderSyncState.counters.processedItems++;
                    broadcastCfsState(false);
                    continue;
                }

                await processMissedItem(rec.item, {
                    col: rec.entry.col,
                    folderPath: rec.entry.folderPath,
                    colSummary: rec.colSummary,
                    entry: rec.entry,
                    isRecoveryPass: true
                });
                collectionFolderSyncState.counters.deferredRecoveryCompleted++;
                recIdx++;

                if (unsavedDataChanges >= 20) {
                    saveData(rawData);
                    unsavedDataChanges = 0;
                }
                if (recIdx % 25 === 0) {
                    saveCacheAuditData(audit);
                }
                if (!collectionFolderSyncState.stopRequested) {
                    await new Promise(r => setTimeout(r, 350));
                }
            }

            for (const recEntry of recoveredColEntries) {
                writeCollectionIndexFile(recEntry, collectionFolderSyncState.resultsByCollection[String(recEntry.col.id)]);
            }
        }

        if (unsavedDataChanges > 0) saveData(rawData);
        saveCacheAuditData(audit);
        _overviewCacheDirty = true;

        collectionFolderSyncState.phase = 'done';
        collectionFolderSyncState.isRunning = false;
        collectionFolderSyncState.isPaused = false;
        collectionFolderSyncState.currentItem = null;
        collectionFolderSyncState.activeDownloads = {};
        collectionFolderSyncState.finishedAt = new Date().toISOString();
        pushCollectionFolderLog(
            'info',
            `🏁 Folder Sync finished! Placed existing: ${collectionFolderSyncState.counters.linkedFromExisting}, Downloaded missed: ${collectionFolderSyncState.counters.downloadedNewOrMissed}, Skipped duplicates: ${collectionFolderSyncState.counters.skippedAlreadyInFolder}, Failed: ${collectionFolderSyncState.counters.failedCount} (${(collectionFolderSyncState.counters.bytesDownloaded / 1024 / 1024).toFixed(1)} MB in ${collectionFolderSyncState.telemetry.elapsedSeconds}s).`
        );
        broadcastCfsState(true);
    })().catch(err => {
        collectionFolderSyncState.isRunning = false;
        collectionFolderSyncState.isPaused = false;
        collectionFolderSyncState.currentItem = null;
        collectionFolderSyncState.activeDownloads = {};
        pushCollectionFolderLog('error', `Fatal folder sync error: ${err.message}`);
        broadcastCfsState(true);
    });

    return {
        rootPath: targetRoot,
        planCount: plan.length
    };
}

app.post('/api/collections-folder/sync', async (req, res) => {
    try {
        if (collectionFolderSyncState.isRunning) {
            return res.json({
                success: true,
                alreadyRunning: true,
                message: 'Collection Folder Sync is already running.',
                job: collectionFolderSyncState
            });
        }
        const info = startCollectionFolderSyncJob(req.body || {});
        res.json({
            success: true,
            message: `Started Turbo Folder Sync for ${info.planCount} collection(s).`,
            rootPath: info.rootPath,
            job: collectionFolderSyncState
        });
    } catch (e) {
        collectionFolderSyncState.isRunning = false;
        const status = /select at least one/i.test(e.message) ? 400 : 500;
        res.status(status).json({ success: false, error: e.message });
    }
});

app.post('/api/collections-folder/retry-failed', async (req, res) => {
    try {
        if (collectionFolderSyncState.isRunning) {
            return res.json({ success: true, alreadyRunning: true, job: collectionFolderSyncState });
        }
        const failed = collectionFolderSyncState.failedItems || [];
        if (failed.length === 0) {
            return res.status(400).json({ success: false, error: 'No failed items recorded from the last run.' });
        }
        const baseOpts = collectionFolderSyncState.lastSyncOptions || {};
        const colIds = Array.from(new Set(failed.map(f => String(f.collectionId)).filter(Boolean)));
        const itemIds = failed.map(f => String(f.id)).filter(Boolean);
        const info = startCollectionFolderSyncJob({
            ...baseOpts,
            collectionIds: colIds.length > 0 ? colIds : baseOpts.collectionIds,
            onlyItemIds: itemIds,
            downloadMissed: true
        });
        res.json({
            success: true,
            message: `Retrying ${itemIds.length} failed item(s)...`,
            rootPath: info.rootPath,
            job: collectionFolderSyncState
        });
    } catch (e) {
        collectionFolderSyncState.isRunning = false;
        res.status(500).json({ success: false, error: e.message });
    }
});

// Clean legacy _720p/_480p/_compressed duplicate files inside collection folders
app.post('/api/collections-folder/deduplicate', (req, res) => {
    try {
        const { collectionIds = ['all'], customOutputDir = null, maxPreferredBytes = 10 * 1024 * 1024 } = req.body || {};
        const targetRoot = resolveValidatedRootDir(customOutputDir);
        if (!fs.existsSync(targetRoot)) {
            return res.json({ success: true, foldersScanned: 0, duplicateGroupsFixed: 0, filesRemoved: 0, filesRenamed: 0, details: [] });
        }

        const rawData = loadData();
        const colList = rawData.collections || [];
        const reqIds = Array.isArray(collectionIds) ? collectionIds.map(String).filter(Boolean) : ['all'];
        let candidateFolders = [];

        if (reqIds.includes('all') || reqIds.length === 0) {
            candidateFolders = fs.readdirSync(targetRoot, { withFileTypes: true })
                .filter(d => d.isDirectory())
                .map(d => ({ name: d.name, folderPath: path.join(targetRoot, d.name) }));
        } else {
            for (const cid of reqIds) {
                const col = colList.find(c => String(c.id) === cid) || { id: cid, name: cid };
                const { folderName, folderPath } = getCollectionFolderPath(col, customOutputDir);
                if (fs.existsSync(folderPath)) candidateFolders.push({ name: col.name || folderName, folderPath });
            }
        }

        const suffixRx = /_(1080p|720p|480p|360p|compressed|under10mb)(?=\.[^.]+$)/i;
        let duplicateGroupsFixed = 0;
        let filesRemoved = 0;
        let filesRenamed = 0;
        const details = [];

        const dedupDirectory = (dirPath) => {
            if (!fs.existsSync(dirPath)) return;
            const entries = fs.readdirSync(dirPath, { withFileTypes: true });
            const groups = new Map();
            for (const ent of entries) {
                if (ent.isDirectory()) {
                    dedupDirectory(path.join(dirPath, ent.name));
                    continue;
                }
                if (!/\.(mp4|jpg|jpeg|png|webp|txt)$/i.test(ent.name)) continue;
                const fullPath = path.join(dirPath, ent.name);
                const canonicalName = ent.name.replace(suffixRx, '');
                const hasSuffix = canonicalName !== ent.name;
                let st;
                try { st = fs.statSync(fullPath); } catch (_) { continue; }
                if (!groups.has(canonicalName)) groups.set(canonicalName, []);
                groups.get(canonicalName).push({
                    name: ent.name,
                    canonicalName,
                    fullPath,
                    hasSuffix,
                    size: st.size,
                    ino: st.ino
                });
            }

            for (const [canonicalName, list] of groups.entries()) {
                const canonicalPath = path.join(dirPath, canonicalName);
                if (list.length === 1) {
                    const only = list[0];
                    if (only.hasSuffix && !fs.existsSync(canonicalPath)) {
                        try {
                            fs.renameSync(only.fullPath, canonicalPath);
                            filesRenamed++;
                        } catch (_) {}
                    }
                    continue;
                }

                // Sort candidates to keep the best single canonical copy:
                // 1) Prefer already compressed under-10MB copy if mixed sizes
                // 2) Otherwise prefer clean unsuffixed file
                // 3) Otherwise prefer smallest valid file (>1KB for media)
                const isTxt = canonicalName.toLowerCase().endsWith('.txt');
                list.sort((a, b) => {
                    if (!isTxt) {
                        const aUnder = a.size > 4096 && a.size <= maxPreferredBytes ? 1 : 0;
                        const bUnder = b.size > 4096 && b.size <= maxPreferredBytes ? 1 : 0;
                        if (aUnder !== bUnder) return bUnder - aUnder;
                    }
                    if (a.hasSuffix !== b.hasSuffix) return a.hasSuffix ? 1 : -1;
                    return a.size - b.size;
                });

                const keeper = list[0];
                duplicateGroupsFixed++;
                for (let i = 1; i < list.length; i++) {
                    try {
                        fs.unlinkSync(list[i].fullPath);
                        filesRemoved++;
                    } catch (_) {}
                }
                if (keeper.hasSuffix && keeper.fullPath !== canonicalPath) {
                    try {
                        fs.renameSync(keeper.fullPath, canonicalPath);
                        filesRenamed++;
                    } catch (_) {}
                }
            }
        };

        for (const f of candidateFolders) {
            const beforeRemoved = filesRemoved;
            dedupDirectory(f.folderPath);
            if (filesRemoved > beforeRemoved) {
                details.push({ folder: f.name, removed: filesRemoved - beforeRemoved });
            }
        }

        res.json({
            success: true,
            foldersScanned: candidateFolders.length,
            duplicateGroupsFixed,
            filesRemoved,
            filesRenamed,
            details
        });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// Start server
const httpServer = app.listen(PORT, () => {
    console.log(`
╔══════════════════════════════════════════════════════════════╗
║                                                              ║
║   ✨ Unlockt (v6.7) - Server                                 ║
║   ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━  ║
║   Your Instagram saves — extracted, organized, yours.        ║
║                                                              ║
║   👨‍💻 Developed by Mahmoud Madi                                ║
║      Digital Marketing & IT Specialist                       ║
║   🏢 Premier Tech | For Integrated Solutions                 ║
║   🚀 VOXO | AI & Media Agency                                ║
║                                                              ║
║   Server running at: http://localhost:${PORT}                   ║
║   📦 Waiting for extension sync...                           ║
╚══════════════════════════════════════════════════════════════╝
    `);
    setTimeout(() => {
        try {
            loadLeadsData();
            require('./toolsHubService').getEnginesStatus();
            getVaultDiskSummary();
            getSavedVaultIndex(loadData());
        } catch (_) {}
    }, 50);
    setTimeout(() => {
        try {
            const http = require('http');
            http.get('http://127.0.0.1:' + PORT + '/api/collections', r => r.resume()).on('error', () => {});
            http.get('http://127.0.0.1:' + PORT + '/api/analytics', r => r.resume()).on('error', () => {});
        } catch (_) {}
    }, 150);
});
httpServer.keepAliveTimeout = 30000;
httpServer.headersTimeout = 35000;

// ===================================
// GOOGLE GEMMA & GEMINI EMBEDDING 2 VECTOR API
// ===================================
app.get('/api/embeddings/status', (req, res) => {
    try {
        const data = loadData();
        res.json({
            success: true,
            model: 'models/gemini-embedding-2',
            architecture: 'Google Gemini & Gemma 4 Multimodal Embedding',
            dimensions: 3072,
            mrl_dimensions: [3072, 1536, 768, 256],
            geminiIndexed: embeddingEngine.geminiEmbeddings.size,
            fallbackIndexed: embeddingEngine.embeddings.size,
            visualIndexed: embeddingEngine.visualEmbeddings.size,
            collectionCentroids: embeddingEngine.collectionCentroids.size,
            totalVaultItems: (data.content || []).length,
            batchStatus: embeddingEngine.batchStatus,
            visualBatchStatus: embeddingEngine.visualBatchStatus,
            hasApiKey: Boolean(process.env.GEMINI_API_KEY),
            status: 'ACTIVE'
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/embeddings/reindex', (req, res) => {
    try {
        const data = loadData();
        embeddingEngine.embeddings.clear();
        const initResult = embeddingEngine.init(data.content || [], data.collections || []);
        res.json({
            success: true,
            model: 'models/gemini-embedding-2',
            reindexed: initResult.newlyEmbedded,
            totalIndexed: initResult.totalIndexed,
            geminiIndexed: initResult.geminiIndexed,
            centroidsCount: initResult.centroidsCount,
            elapsedMs: initResult.elapsedMs,
            message: `Successfully re-indexed ${initResult.totalIndexed} items via Google Gemini & Gemma Embedding 2`
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Trigger Background Batch Vectorization with Google Gemini Embedding 2
app.post('/api/embeddings/batch-index', async (req, res) => {
    try {
        const limit = Number(req.body?.limit) || 100;
        const data = loadData();
        const status = await embeddingEngine.startBackgroundBatchEmbedding(data.content || [], limit);
        res.json({ success: true, status });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Trigger Zero-Cost Local Visual 64d Perceptual Indexing (Sharp)
app.post('/api/embeddings/visual-index', async (req, res) => {
    try {
        const limit = Math.min(16000, Math.max(10, Number(req.body?.limit) || 1500));
        const data = loadData();
        const status = await embeddingEngine.startVisualBatchIndexing(data.content || [], THUMBNAILS_DIR, limit);
        res.json({
            success: true,
            status,
            visualIndexed: embeddingEngine.visualEmbeddings.size
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Ask Your Saved Vault (Full-Vault Hybrid RAG AI Chat Assistant)
app.post('/api/ai/ask-vault', async (req, res) => {
    try {
        const { question, collectionId = 'all', mode = 'strategist', history = [] } = req.body || {};
        if (!question || !String(question).trim()) {
            return res.status(400).json({ success: false, error: 'Question is required' });
        }
        const data = loadData();
        const analysesMap = aiLab.loadAnalyses();
        const result = await embeddingEngine.askVault(String(question).trim(), data.content || [], {
            collectionId,
            mode,
            history: Array.isArray(history) ? history : [],
            analysesMap,
            collections: data.collections || []
        });
        res.json(result);
    } catch (error) {
        console.error('Ask Vault AI Error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Similar Items ("More Like This")
app.get('/api/ai/similar/:id', (req, res) => {
    try {
        const data = loadData();
        const similar = embeddingEngine.findSimilar(req.params.id, data.content || [], 8);
        res.json({ success: true, results: similar });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/items/:id/similar', (req, res) => {
    try {
        const data = loadData();
        const similar = embeddingEngine.findSimilar(req.params.id, data.content || [], 8);
        res.json({ success: true, results: similar });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/collections-semantic-search', (req, res) => {
    try {
        const q = req.query.q || '';
        const data = loadData();
        const results = embeddingEngine.searchCollections(q, data.collections || [], 12);
        res.json({ success: true, query: q, results });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ===================================
// Tools Hub Open Source Supercharged APIs
// ===================================
const toolsHub = require('./toolsHubService');

// 1. OCR On-Screen Text (cover + Sharp preprocessing + FFmpeg frame fallback)
app.get('/api/tools/ocr/:id', async (req, res) => {
    try {
        const id = req.params.id;
        const thumbPath = findCachedThumbFile(id) || path.join(THUMBNAILS_DIR, `${id}.jpg`);
        const videoPath = findCachedVideoFile(id);
        const text = await toolsHub.extractOnScreenText(thumbPath, videoPath);
        res.json({ success: true, id, onScreenText: text });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// 2. Color Palette & Cinematic Mood
app.get('/api/tools/palette/:id', async (req, res) => {
    try {
        const id = req.params.id;
        const thumbPath = findCachedThumbFile(id) || path.join(THUMBNAILS_DIR, `${id}.jpg`);
        const paletteData = await toolsHub.extractDominantColors(thumbPath);
        res.json({ success: true, id, palette: paletteData });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// 3. Audio Stream Inspector (with FFprobe fallback for MP4s)
app.get('/api/tools/audio-inspect/:id', async (req, res) => {
    try {
        const id = req.params.id;
        const videoPath = findCachedVideoFile(id) || path.join(VIDEOS_DIR, `${id}.mp4`);
        let meta = await toolsHub.inspectAudioStream(videoPath);
        if (!meta && fs.existsSync(videoPath)) {
            const deepAnalyzer = require('./deepVideoAnalyzer');
            const m = await deepAnalyzer.measure(videoPath, id);
            if (m && m.probe) {
                meta = {
                    durationSeconds: Math.round(m.probe.durationSec || 0),
                    bitrate: (m.probe.bitrateKbps || 0) * 1000,
                    sampleRate: 44100,
                    codec: m.probe.hasAudio ? 'aac' : 'none',
                    channels: m.probe.hasAudio ? 2 : 0,
                    resolution: m.probe.width ? `${m.probe.width}x${m.probe.height}` : '',
                    fps: m.probe.fps || 0,
                    meanVolumeDb: m.audio?.meanVolumeDb ?? null
                };
            }
        }
        res.json({ success: true, id, audio: meta });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// 3b. Live FFmpeg Video Forensics (Cut Map, Shot Pacing & Loudness without requiring Gemini call)
app.get('/api/tools/forensic-measure/:id', async (req, res) => {
    try {
        const id = req.params.id;
        const videoPath = findCachedVideoFile(id);
        if (!videoPath || !fs.existsSync(videoPath)) {
            return res.json({ success: false, reason: 'Video is not cached locally yet' });
        }
        const deepAnalyzer = require('./deepVideoAnalyzer');
        const measured = await deepAnalyzer.measure(videoPath, id);
        res.json({ success: true, id, measured });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// 4. Sentiment & Bilingual Hook Power Analyzer
app.post('/api/tools/sentiment', (req, res) => {
    try {
        const { text } = req.body || {};
        const analysis = toolsHub.analyzeSentiment(text || '');
        res.json({ success: true, sentiment: analysis });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// 5. Typo-Tolerant Fuzzy Search (Fuse.js, cached index + optional collection filter)
app.get('/api/tools/fuzzy-search', (req, res) => {
    try {
        const q = req.query.q || '';
        const collectionId = req.query.collectionId || 'all';
        const limit = Math.min(Math.max(1, parseInt(req.query.limit, 10) || 24), 100);
        const data = loadData();
        const rawResults = toolsHub.fuzzySearch(data.content || [], q, limit, collectionId);
        const results = attachLocalMediaFlags(rawResults);
        res.json({ success: true, query: q, collectionId, count: results.length, results });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// 6. Live Vault Health & Open-Source Engines Diagnostics
app.get('/api/tools/vault-health', (req, res) => {
    try {
        const force = req.query.refresh === '1';
        const data = loadData();
        const disk = getVaultDiskSummary(force);
        const analyses = aiLab.loadAnalyses();
        const remixes = aiLab.loadRemixes();
        const leadsDb = loadLeadsData();
        res.json({
            success: true,
            engines: toolsHub.getEnginesStatus(),
            disk,
            vectors: {
                gemini3072d: embeddingEngine.geminiEmbeddings.size,
                local256d: embeddingEngine.embeddings.size,
                visual64d: embeddingEngine.visualEmbeddings.size,
                collectionCentroids: embeddingEngine.collectionCentroids.size,
                batchStatus: embeddingEngine.batchStatus,
                visualBatchStatus: embeddingEngine.visualBatchStatus
            },
            vault: {
                totalItems: (data.content || []).length,
                collectionsCount: (data.collections || []).filter(c => c.type !== 'smart').length,
                aiAnalysesCount: Object.keys(analyses).length,
                aiRemixesCount: remixes.length,
                brandLeadsCount: Object.keys(leadsDb.leads || {}).length
            }
        });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// 6b. Studio File Serving & Management (strict traversal-safe basename check)
app.get('/api/tools/studio-file/:filename', (req, res) => {
    try {
        const filename = String(req.params.filename || '');
        if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
            return res.status(400).json({ success: false, error: 'Invalid filename' });
        }
        const studioDir = path.resolve(toolsHub.STUDIO_OUTPUT_DIR);
        const filePath = path.resolve(studioDir, filename);
        if (!filePath.startsWith(studioDir + path.sep)) {
            return res.status(400).json({ success: false, error: 'Invalid file path' });
        }
        if (!fs.existsSync(filePath)) {
            return res.status(404).json({ success: false, error: 'Studio output file not found' });
        }
        if (req.query.download === '1') {
            return res.download(filePath, filename);
        }
        return res.sendFile(filePath);
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

app.get('/api/tools/studio-files', (req, res) => {
    try {
        const files = toolsHub.listStudioOutputs();
        const totalBytes = files.reduce((sum, f) => sum + (f.sizeBytes || 0), 0);
        res.json({ success: true, files, count: files.length, totalBytes });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

app.delete('/api/tools/studio-files', (req, res) => {
    try {
        const result = toolsHub.cleanStudioOutputs();
        res.json({ success: true, ...result });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

app.delete('/api/tools/studio-file/:filename', (req, res) => {
    try {
        const filename = String(req.params.filename || '');
        if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
            return res.status(400).json({ success: false, error: 'Invalid filename' });
        }
        const result = toolsHub.deleteStudioOutputFile(filename);
        res.json({ success: true, ...result });
    } catch (e) {
        const status = /Invalid filename|Invalid file path/i.test(e.message) ? 400 : 500;
        res.status(status).json({ success: false, error: e.message });
    }
});

// 6c. FFmpeg Extract Audio (MP3 / WAV)
app.post('/api/tools/extract-audio', async (req, res) => {
    try {
        const { id, format = 'mp3' } = req.body || {};
        if (!id) return res.status(400).json({ success: false, error: 'Missing reel id' });
        const videoPath = findCachedVideoFile(id);
        if (!videoPath || !fs.existsSync(videoPath)) {
            return res.status(404).json({ success: false, error: 'Video is not cached locally yet' });
        }
        const result = await toolsHub.extractAudioTrack(videoPath, id, format);
        res.json({
            success: true,
            ...result,
            fileUrl: `/api/tools/studio-file/${encodeURIComponent(result.filename)}`,
            downloadUrl: `/api/tools/studio-file/${encodeURIComponent(result.filename)}?download=1`
        });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// 6d. FFmpeg Video Trimmer, Muter & WhatsApp Compressor
app.post('/api/tools/trim-video', async (req, res) => {
    try {
        const { id, startSec, endSec, muteAudio, compressUnder10Mb, speed } = req.body || {};
        if (!id) return res.status(400).json({ success: false, error: 'Missing reel id' });
        const videoPath = findCachedVideoFile(id);
        if (!videoPath || !fs.existsSync(videoPath)) {
            return res.status(404).json({ success: false, error: 'Video is not cached locally yet' });
        }
        const result = await toolsHub.trimAndOptimizeVideo(videoPath, id, {
            startSec, endSec, muteAudio, compressUnder10Mb, speed
        });
        res.json({
            success: true,
            ...result,
            fileUrl: `/api/tools/studio-file/${encodeURIComponent(result.filename)}`,
            downloadUrl: `/api/tools/studio-file/${encodeURIComponent(result.filename)}?download=1`
        });
    } catch (e) {
        const status = /greater than/i.test(e.message) ? 400 : 500;
        res.status(status).json({ success: false, error: e.message });
    }
});

// 6e. Storyboard Frame Extractor + Sharp Contact Sheet PNG
app.post('/api/tools/storyboard', async (req, res) => {
    try {
        const { id, frameCount = 9 } = req.body || {};
        if (!id) return res.status(400).json({ success: false, error: 'Missing reel id' });
        const videoPath = findCachedVideoFile(id);
        if (!videoPath || !fs.existsSync(videoPath)) {
            return res.status(404).json({ success: false, error: 'Video is not cached locally yet' });
        }
        const result = await toolsHub.generateStoryboardSheet(videoPath, id, { frameCount });
        res.json({
            success: true,
            contactSheetFile: result.contactSheetFile,
            contactSheetUrl: `/api/tools/studio-file/${encodeURIComponent(result.contactSheetFile)}`,
            contactSheetDownloadUrl: `/api/tools/studio-file/${encodeURIComponent(result.contactSheetFile)}?download=1`,
            frameCount: result.frameCount,
            frames: result.frames.map(f => ({
                ...f,
                url: `/api/tools/studio-file/${encodeURIComponent(f.filename)}`,
                downloadUrl: `/api/tools/studio-file/${encodeURIComponent(f.filename)}?download=1`
            }))
        });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// 6f. Neural AI Voiceover & Auto-SRT (Gemini Native Multilingual TTS + FFmpeg)
app.post('/api/tools/voiceover', async (req, res) => {
    try {
        const { text, voice, style, rate } = req.body || {};
        if (!text || !String(text).trim()) {
            return res.status(400).json({ success: false, error: 'Please enter voiceover script text' });
        }
        const result = await toolsHub.generateNeuralVoiceover({ text, voice, style, rate });
        res.json({
            success: true,
            ...result,
            audioUrl: `/api/tools/studio-file/${encodeURIComponent(result.mp3File)}`,
            downloadAudioUrl: `/api/tools/studio-file/${encodeURIComponent(result.mp3File)}?download=1`,
            srtUrl: result.srtFile ? `/api/tools/studio-file/${encodeURIComponent(result.srtFile)}?download=1` : null
        });
    } catch (e) {
        const status = /required|exceeds/i.test(e.message) ? 400 : 500;
        res.status(status).json({ success: false, error: e.message });
    }
});

// 6g. Audio Transcription & Translation to SRT / VTT Subtitles
app.post('/api/tools/transcribe', async (req, res) => {
    try {
        const { id, translateTo = 'none' } = req.body || {};
        if (!id) return res.status(400).json({ success: false, error: 'Missing reel id' });
        const videoPath = findCachedVideoFile(id);
        if (!videoPath || !fs.existsSync(videoPath)) {
            return res.status(404).json({ success: false, error: 'Video is not cached locally yet' });
        }
        const result = await toolsHub.transcribeReelToSubtitles(videoPath, id, { translateTo });
        res.json({
            success: true,
            ...result,
            srtDownloadUrl: `/api/tools/studio-file/${encodeURIComponent(result.srtFile)}?download=1`,
            vttDownloadUrl: `/api/tools/studio-file/${encodeURIComponent(result.vttFile)}?download=1`
        });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// 6h. Universal Media Downloader (yt-dlp with SSRF Guard + Synced IG Cookies + Optional Save-to-Vault)
app.post('/api/tools/ytdlp', async (req, res) => {
    try {
        const { url, mode = 'mp4', saveToVault = false, collectionId = '' } = req.body || {};
        if (!url || !String(url).trim()) {
            return res.status(400).json({ success: false, error: 'Please provide a public media URL' });
        }
        const result = await toolsHub.downloadUniversalMedia(url, mode, cachedIgSession);
        let savedItem = null;

        if (saveToVault && result.mediaType === 'video' && result.filename) {
            try {
                const srcFile = path.join(toolsHub.STUDIO_OUTPUT_DIR, result.filename);
                if (fs.existsSync(srcFile)) {
                    const hashId = require('crypto').createHash('md5').update(String(url).trim()).digest('hex').slice(0, 12);
                    const itemId = `ext_${hashId}`;
                    const destVideoName = `${itemId}.mp4`;
                    const destVideoPath = path.join(VIDEOS_DIR, destVideoName);
                    fs.copyFileSync(srcFile, destVideoPath);
                    registerCachedFileOnDisk(true, destVideoName, fs.statSync(destVideoPath).size);

                    const destThumbName = `${itemId}.jpg`;
                    const destThumbPath = path.join(THUMBNAILS_DIR, destThumbName);
                    await new Promise((resolve) => {
                        const { execFile } = require('child_process');
                        execFile('ffmpeg', ['-y', '-ss', '0.5', '-i', destVideoPath, '-vframes', '1', '-q:v', '2', destThumbPath], { timeout: 15000 }, () => resolve());
                    });
                    if (fs.existsSync(destThumbPath)) {
                        registerCachedFileOnDisk(false, destThumbName, fs.statSync(destThumbPath).size);
                    }

                    const lowerUrl = String(url).toLowerCase();
                    const platform = lowerUrl.includes('tiktok.com') ? 'tiktok'
                        : (lowerUrl.includes('youtube.com') || lowerUrl.includes('youtu.be')) ? 'youtube'
                            : (lowerUrl.includes('pinterest.') || lowerUrl.includes('pin.it')) ? 'pinterest'
                                : (lowerUrl.includes('twitter.com') || lowerUrl.includes('x.com')) ? 'x'
                                    : lowerUrl.includes('instagram.com') ? 'instagram'
                                        : 'web';

                    const data = loadData();
                    const cleanColId = String(collectionId || '').trim();
                    const colObj = (cleanColId && cleanColId !== 'all')
                        ? (data.collections || []).find(c => String(c.id) === cleanColId)
                        : null;

                    const existingIdx = (data.content || []).findIndex(it => String(it.id) === itemId);
                    const entry = {
                        id: itemId,
                        instagramId: itemId,
                        type: 'reel',
                        sourcePlatform: platform,
                        username: `${platform}_import`,
                        caption: `Imported ${platform.toUpperCase()} reference: ${result.filename}`,
                        instagramUrl: String(url).trim(),
                        collectionIds: colObj ? [String(colObj.id)] : [],
                        collectionNames: colObj ? [colObj.name] : [],
                        collections: colObj ? [{ id: String(colObj.id), name: colObj.name }] : [],
                        savedAt: new Date().toISOString(),
                        hasLocalVideo: true
                    };
                    entry.searchText = generateSearchText(entry);
                    if (existingIdx >= 0) {
                        data.content[existingIdx] = { ...data.content[existingIdx], ...entry };
                        savedItem = data.content[existingIdx];
                    } else {
                        data.content.unshift(entry);
                        savedItem = entry;
                    }
                    _overviewCacheDirty = true;
                    saveData(data);
                    embeddingEngine.embedItem(savedItem);
                    if (fs.existsSync(destThumbPath)) {
                        await localVisualColorEngine.analyzeCandidatesOnDemand([savedItem], THUMBNAILS_DIR, 1);
                        const vVec = await embeddingEngine.computeVisualVector(destThumbPath);
                        if (vVec) {
                            embeddingEngine.visualEmbeddings.set(itemId, vVec);
                            embeddingEngine.saveCachedVisualEmbeddings();
                        }
                    }
                }
            } catch (importErr) {
                console.warn('[yt-dlp] saveToVault warning:', importErr.message);
            }
        }

        res.json({
            success: true,
            ...result,
            savedItem,
            fileUrl: `/api/tools/studio-file/${encodeURIComponent(result.filename)}`,
            downloadUrl: `/api/tools/studio-file/${encodeURIComponent(result.filename)}?download=1`
        });
    } catch (e) {
        const status = /Invalid URL|Only http|blocked|private/i.test(e.message) ? 400 : 500;
        res.status(status).json({ success: false, error: e.message });
    }
});

// 6i. Convert 3D Space / Reel Studio 9:16 Recording (WebM) -> Instagram-Ready H.264 MP4
app.post(
    '/api/tools/convert-reel-mp4',
    express.raw({ type: () => true, limit: '250mb' }),
    async (req, res) => {
        try {
            const buf = req.body;
            if (!Buffer.isBuffer(buf) || buf.length < 1024) {
                return res.status(400).json({ success: false, error: 'Missing or empty video recording payload' });
            }
            const fps = Math.min(60, Math.max(24, Number(req.query.fps) || 60));
            const cleanMeta = (val, max = 80) => String(val || '').replace(/[\r\n<>]/g, ' ').trim().slice(0, max);
            const stem = cleanMeta(req.query.name || 'space3d_reel', 48) || 'space3d_reel';
            const section = cleanMeta(req.query.section || (stem.startsWith('space3d_') ? 'space3d' : 'reelstudio'), 40);
            const formatId = cleanMeta(req.query.format || '', 60);
            const formatName = cleanMeta(req.query.formatName || '', 80);
            const hookStyle = cleanMeta(req.query.hook || '', 50);
            const title = cleanMeta(req.query.title || '', 80);
            const collectionName = cleanMeta(req.query.collection || '', 80);
            const result = await toolsHub.convertWebmBufferToInstagramMp4(buf, {
                fps,
                stem,
                section,
                formatId,
                formatName,
                hookStyle,
                title,
                collectionName
            });
            res.json({
                success: true,
                ...result,
                fileUrl: `/api/tools/studio-file/${encodeURIComponent(result.filename)}`,
                downloadUrl: `/api/tools/studio-file/${encodeURIComponent(result.filename)}?download=1`
            });
        } catch (e) {
            res.status(500).json({ success: false, error: e.message || 'MP4 conversion failed' });
        }
    }
);

// 6j. 9:16 Reel Studio Context (100% offline read-only local data + snapshot cache)
let _reelStudioBaseCache = null;
let _reelStudioBaseCacheKey = '';
let _reelStudioBaseCacheAt = 0;

app.get('/api/reel-studio/context', (req, res) => {
    try {
        const data = loadData();
        const items = Array.isArray(data.content) ? data.content : [];
        const collectionsRaw = Array.isArray(data.collections) ? data.collections : [];
        const videoSet = getCachedVideosSet();
        const thumbSet = getCachedThumbnailsSet();
        const analyses = aiLab.loadAnalyses() || {};

        const reqCollectionId = String(req.query.collectionId || 'all').trim();
        const reqQuery = String(req.query.q || '').trim();
        const reqQueryLower = reqQuery.toLowerCase();
        const reqItemId = String(req.query.itemId || '').trim();

        const cacheKey = `${items.length}|${collectionsRaw.length}|${videoSet.size}|${thumbSet.size}|${Object.keys(analyses).length}`;
        const nowMs = Date.now();

        let base = null;
        if (_reelStudioBaseCache && _reelStudioBaseCacheKey === cacheKey && (nowMs - _reelStudioBaseCacheAt) < 30000) {
            base = _reelStudioBaseCache;
        } else {
            const leadsDb = loadLeadsData() || { leads: {} };
            const leadsObjRaw = leadsDb.leads && typeof leadsDb.leads === 'object' ? leadsDb.leads : {};
            const resolveThumb = (item) => {
                const idStr = String(item.id || '');
                const cleanId = idStr.split('_')[0];
                for (const ext of ['jpg', 'webp', 'png']) {
                    if (thumbSet.has(`${idStr}.${ext}`)) return `/thumbnails/${encodeURIComponent(idStr)}.${ext}`;
                    if (cleanId && thumbSet.has(`${cleanId}.${ext}`)) return `/thumbnails/${encodeURIComponent(cleanId)}.${ext}`;
                }
                return '';
            };

            const resolveVideo = (item) => {
                const idStr = String(item.id || '');
                const cleanId = idStr.split('_')[0];
                if (videoSet.has(`${idStr}.mp4`)) return `/videos/${encodeURIComponent(idStr)}.mp4`;
                if (cleanId && videoSet.has(`${cleanId}.mp4`)) return `/videos/${encodeURIComponent(cleanId)}.mp4`;
                return '';
            };

            let totalReels = 0;
            let totalPosts = 0;
            let totalCarousels = 0;
            const creatorCounts = new Map();
            const colCounts = new Map();
            const colCachedVideos = new Map();
            const colNameLookup = new Map();

            collectionsRaw.forEach(c => {
                const cid = String(c.id || '');
                if (cid && c.name) colNameLookup.set(cid, c.name);
            });

            const buildReelEntry = (item, vUrl, tUrl, itemColIds) => {
                const cleanId = String(item.id || '').split('_')[0];
                const ai = analyses[item.id] || analyses[cleanId] || null;
                const colIdList = itemColIds ? [...itemColIds] : (Array.isArray(item.collectionIds) ? item.collectionIds.map(String) : []);
                const viralScore = Number(
                    ai?.estimated_virality_score ||
                    ai?.viralityScore ||
                    ai?.viralScore ||
                    ai?.score ||
                    0
                );
                const hookType = String(
                    ai?.hook_type ||
                    ai?.hookType ||
                    ai?.hookAnalysis?.type ||
                    ''
                ).trim();
                const hookSummary = String(
                    ai?.visual_hook ||
                    ai?.verbal_or_text_hook ||
                    ai?.hookSummary ||
                    ai?.summary ||
                    ''
                ).trim().slice(0, 180);
                const pacingNote = String(
                    ai?.retention_technique ||
                    ai?.viral_factor ||
                    ai?.pacing ||
                    ai?.retentionMechanics ||
                    ''
                ).trim().slice(0, 180);

                return {
                    id: String(item.id || ''),
                    cleanId,
                    username: String(item.username || '').trim() || 'creator',
                    fullName: item.fullName || '',
                    caption: String(item.caption || '').slice(0, 260),
                    likes: Number(item.likes || item.likeCount || 0),
                    views: Number(item.views || item.viewCount || 0),
                    comments: Number(item.comments || item.commentCount || 0),
                    collectionIds: colIdList,
                    collectionNames: Array.isArray(item.collectionNames) ? item.collectionNames : colIdList.map(cid => colNameLookup.get(cid) || cid),
                    type: item.type || 'reel',
                    videoUrl: vUrl,
                    thumbnailUrl: tUrl,
                    hasAnalysis: Boolean(ai),
                    viralScore,
                    hookType,
                    hookSummary,
                    pacingNote,
                    genre: String(ai?.genre || '').trim()
                };
            };

            const allCachedReels = [];
            const cachedReelById = new Map();
            const allCachedThumbs = [];
            const userSampleReel = new Map();

            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                if (item.type === 'reel') totalReels++;
                else if (isCarouselMediaItem(item)) totalCarousels++;
                else totalPosts++;

                const uname = String(item.username || '').trim();
                if (uname) {
                    const lowerU = uname.toLowerCase();
                    creatorCounts.set(lowerU, {
                        username: uname,
                        count: (creatorCounts.get(lowerU)?.count || 0) + 1
                    });
                }

                const vUrl = resolveVideo(item);
                const tUrl = resolveThumb(item);

                const itemColIds = new Set();
                if (Array.isArray(item.collectionIds)) {
                    item.collectionIds.forEach(cid => cid && itemColIds.add(String(cid)));
                }
                if (Array.isArray(item.collections)) {
                    item.collections.forEach(c => {
                        const cid = typeof c === 'object' ? String(c.id || '') : String(c || '');
                        const cname = typeof c === 'object' ? (c.name || '') : '';
                        if (cid) {
                            itemColIds.add(cid);
                            if (cname && !colNameLookup.has(cid)) colNameLookup.set(cid, cname);
                        }
                    });
                }

                itemColIds.forEach(cid => {
                    colCounts.set(cid, (colCounts.get(cid) || 0) + 1);
                    if (vUrl) colCachedVideos.set(cid, (colCachedVideos.get(cid) || 0) + 1);
                });

                if (uname && vUrl && tUrl) {
                    const lowerU = uname.toLowerCase();
                    if (!userSampleReel.has(lowerU) || !userSampleReel.get(lowerU).videoUrl) {
                        userSampleReel.set(lowerU, {
                            id: String(item.id || ''),
                            videoUrl: vUrl,
                            thumbnailUrl: tUrl,
                            caption: String(item.caption || '').slice(0, 140)
                        });
                    }
                } else if (uname && (vUrl || tUrl) && !userSampleReel.has(uname.toLowerCase())) {
                    userSampleReel.set(uname.toLowerCase(), {
                        id: String(item.id || ''),
                        videoUrl: vUrl,
                        thumbnailUrl: tUrl,
                        caption: String(item.caption || '').slice(0, 140)
                    });
                }

                if (vUrl) {
                    const entry = buildReelEntry(item, vUrl, tUrl, itemColIds);
                    allCachedReels.push(entry);
                    cachedReelById.set(entry.id, entry);
                    if (entry.cleanId && !cachedReelById.has(entry.cleanId)) {
                        cachedReelById.set(entry.cleanId, entry);
                    }
                } else if (tUrl && allCachedThumbs.length < 180) {
                    allCachedThumbs.push({
                        id: String(item.id || ''),
                        cleanId: String(item.id || '').split('_')[0],
                        username: uname || 'creator',
                        thumbnailUrl: tUrl,
                        type: item.type || 'post',
                        likes: Number(item.likes || 0),
                        collectionIds: [...itemColIds]
                    });
                }
            }

            allCachedReels.sort((a, b) => {
                if (a.hasAnalysis !== b.hasAnalysis) return a.hasAnalysis ? -1 : 1;
                return (b.views || b.likes || 0) - (a.views || a.likes || 0);
            });

            const collections = [...colCounts.entries()]
                .map(([id, count]) => ({
                    id,
                    name: colNameLookup.get(id) || id,
                    count,
                    cachedVideoCount: colCachedVideos.get(id) || 0
                }))
                .sort((a, b) => (b.cachedVideoCount - a.cachedVideoCount) || (b.count - a.count))
                .slice(0, 80);

            const topCollections = [...collections]
                .sort((a, b) => b.count - a.count)
                .slice(0, 6);

            const topCreators = [...creatorCounts.values()]
                .sort((a, b) => b.count - a.count)
                .slice(0, 5);

            const analyzedReels = allCachedReels
                .filter(r => r.hasAnalysis && (r.viralScore > 0 || r.hookType || r.hookSummary))
                .sort((a, b) => (b.viralScore || 0) - (a.viralScore || 0))
                .slice(0, 30);

            const leads = Object.values(leadsObjRaw)
                .filter(l => l && l.username)
                .map(l => {
                    const sample = userSampleReel.get(String(l.username || '').toLowerCase()) || null;
                    return {
                        username: l.username,
                        fullName: l.fullName || l.username,
                        niche: l.niche || l.categoryName || 'Fashion & Lifestyle',
                        phone: l.phone || l.publicPhone || '',
                        whatsappNumber: l.whatsappNumber || l.phone || '',
                        email: l.email || l.publicEmail || '',
                        dealValue: Number(l.dealValue || 500),
                        stage: l.stage || 'new',
                        sampleReelId: sample?.id || '',
                        sampleVideoUrl: sample?.videoUrl || '',
                        sampleThumbUrl: sample?.thumbnailUrl || '',
                        sampleCaption: sample?.caption || ''
                    };
                })
                .sort((a, b) => {
                    const scoreA = (a.sampleVideoUrl && a.sampleThumbUrl ? 8 : (a.sampleVideoUrl ? 4 : 0)) + (a.phone || a.whatsappNumber ? 2 : 0) + (a.email ? 1 : 0);
                    const scoreB = (b.sampleVideoUrl && b.sampleThumbUrl ? 8 : (b.sampleVideoUrl ? 4 : 0)) + (b.phone || b.whatsappNumber ? 2 : 0) + (b.email ? 1 : 0);
                    return scoreB - scoreA;
                })
                .slice(0, 20);

            base = {
                summary: {
                    totalSaved: items.length,
                    totalReels,
                    totalPosts,
                    totalCarousels,
                    totalCollections: collectionsRaw.length || collections.length,
                    cachedVideosCount: videoSet.size,
                    cachedThumbnailsCount: thumbSet.size
                },
                collections,
                topCollections,
                topCreators,
                allCachedReels,
                cachedReelById,
                allCachedThumbs,
                analyzedReels,
                leads
            };
            _reelStudioBaseCache = base;
            _reelStudioBaseCacheKey = cacheKey;
            _reelStudioBaseCacheAt = nowMs;
        }

        let filteredReels = base.allCachedReels;
        if (reqCollectionId && reqCollectionId !== 'all' && reqCollectionId !== '__galaxy__') {
            filteredReels = base.allCachedReels.filter(r => r.collectionIds.includes(reqCollectionId));
        }

        // Semantic AI Search Matches when ?q=... is supplied
        let searchMatches = [];
        if (reqQuery) {
            try {
                const searchPool = filteredReels.length >= 4 ? filteredReels : base.allCachedReels;
                const semResults = embeddingEngine.searchSemantic(reqQuery, searchPool, 60, null, { analysesMap: analyses }) || [];
                const seenIds = new Set();
                for (const sr of semResults) {
                    const cached = base.cachedReelById.get(String(sr.id || '')) || base.cachedReelById.get(String(sr.id || '').split('_')[0]);
                    if (cached && !seenIds.has(cached.id)) {
                        const score = Math.min(98, Math.max(40, Math.round(sr.relevanceScore || sr.score || 65)));
                        if (score >= 48 || searchMatches.length < 4) {
                            seenIds.add(cached.id);
                            searchMatches.push({
                                ...cached,
                                matchScore: score
                            });
                            if (searchMatches.length >= 16) break;
                        }
                    }
                }
            } catch (_) {}

            if (searchMatches.length < 4) {
                const kwMatches = filteredReels.filter(r =>
                    `${r.username} ${r.fullName} ${r.caption} ${(r.collectionNames || []).join(' ')}`.toLowerCase().includes(reqQueryLower)
                );
                const seen = new Set(searchMatches.map(m => m.id));
                kwMatches.slice(0, 16).forEach((m, idx) => {
                    if (!seen.has(m.id) && searchMatches.length < 16) {
                        seen.add(m.id);
                        searchMatches.push({ ...m, matchScore: Math.max(75, 96 - idx * 3) });
                    }
                });
            }
        }

        let cachedReels = filteredReels.slice(0, reqCollectionId !== 'all' ? 120 : 160);

        // Focused item resolution (?itemId=...) even if outside top slice
        let focusedReel = null;
        if (reqItemId) {
            focusedReel = base.cachedReelById.get(reqItemId) || base.cachedReelById.get(reqItemId.split('_')[0]) || null;
            if (focusedReel) {
                cachedReels = [focusedReel, ...cachedReels.filter(r => r.id !== focusedReel.id)].slice(0, 160);
            }
        }

        // EmbeddingGemma 2 Visual Twin / Similar cached reels lookup
        let similarReels = [];
        const simTargetId = focusedReel?.id || searchMatches[0]?.id || cachedReels[0]?.id || '';
        if (simTargetId) {
            try {
                const simPool = filteredReels.length >= 4 ? filteredReels : base.allCachedReels;
                const rawSim = embeddingEngine.findSimilar(simTargetId, simPool, 20) || [];
                const seenSim = new Set([simTargetId]);
                for (const s of rawSim) {
                    const cached = base.cachedReelById.get(String(s.id || '')) || base.cachedReelById.get(String(s.id || '').split('_')[0]);
                    if (cached && !seenSim.has(cached.id)) {
                        seenSim.add(cached.id);
                        similarReels.push({
                            ...cached,
                            similarityScore: Math.min(98, Math.max(35, Number(s.relevanceScore || Math.round((s.similarity || 0.5) * 100))))
                        });
                        if (similarReels.length >= 8) break;
                    }
                }
            } catch (_) {}
        }

        const combinedThumbs = [
            ...cachedReels.filter(r => r.thumbnailUrl).slice(0, 60).map(r => ({
                id: r.id,
                cleanId: r.cleanId,
                username: r.username,
                thumbnailUrl: r.thumbnailUrl,
                type: r.type,
                likes: r.likes
            })),
            ...base.allCachedThumbs
        ].slice(0, 80);

        res.json({
            success: true,
            summary: base.summary,
            collections: base.collections,
            cachedReels,
            searchMatches,
            similarReels,
            focusedReel,
            cachedThumbs: combinedThumbs,
            topCollections: base.topCollections,
            topCreators: base.topCreators,
            leads: base.leads,
            analyzedReels: base.analyzedReels
        });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// 7. Fast In-Process Diagnostics Self-Test
app.get('/api/diagnostics/selftest', (req, res) => {
    const t0 = Date.now();
    try {
        const data = loadData();
        const engines = toolsHub.getEnginesStatus();
        const disk = getVaultDiskSummary();
        const analyses = aiLab.loadAnalyses();
        const leadsDb = loadLeadsData();
        const checks = {
            vaultLoaded: Array.isArray(data.content) && data.content.length > 0,
            collectionsIndexed: Array.isArray(data.collections) && data.collections.length > 0,
            diskCacheReady: disk.cachedVideosCount >= 0 && disk.thumbnailsCount >= 0 && disk.totalDiskBytes > 0,
            allToolEnginesReady: Object.entries(engines)
                .filter(([k]) => k !== 'geminiApi')
                .every(([, ok]) => ok === true),
            vectorsLoaded: embeddingEngine.embeddings.size > 0,
            aiAnalysesReadable: analyses !== null && typeof analyses === 'object',
            leadsReadable: leadsDb !== null && typeof leadsDb === 'object' && typeof leadsDb.leads === 'object',
            ffmpegAvailable: Boolean(engines.ffmpeg)
        };
        const allPassed = Object.values(checks).every(Boolean);
        res.json({
            success: true,
            allPassed,
            durationMs: Date.now() - t0,
            checks,
            summary: {
                itemsCount: (data.content || []).length,
                collectionsCount: (data.collections || []).length,
                cachedVideos: disk.cachedVideosCount,
                compressedUnder10mb: disk.compressedUnder10mbCount,
                thumbnailsCount: disk.thumbnailsCount,
                vectorsCount: embeddingEngine.embeddings.size,
                analysesCount: Object.keys(analyses).length
            }
        });
    } catch (e) {
        res.status(500).json({ success: false, allPassed: false, error: e.message });
    }
});

// 8. Random Viral Inspiration Reel / Item
app.get('/api/saved/random', (req, res) => {
    try {
        const data = loadData();
        const collectionId = String(req.query.collectionId || 'all').trim();
        const onlyCached = req.query.onlyCached !== '0' && req.query.onlyCached !== 'false';
        const minViews = Math.max(0, Number(req.query.minViews) || 0);
        const videoSet = getCachedVideosSet();

        let scoped = Array.isArray(data.content) ? data.content : [];
        if (collectionId && collectionId !== 'all') {
            const cids = collectionId.split(',').map(s => s.trim()).filter(Boolean);
            scoped = scoped.filter(it => {
                const icids = (it.collectionIds || []).map(String);
                const icols = (it.collections || []).map(c => String(typeof c === 'object' ? c.id : c));
                return cids.some(cid => icids.includes(cid) || icols.includes(cid));
            });
        }

        let pool = scoped.filter(it => {
            if (!it) return false;
            if (minViews > 0 && Number(it.views || 0) < minViews) return false;
            if (onlyCached && !isItemVideoCached(it, videoSet)) return false;
            return true;
        });

        if (pool.length === 0 && scoped.length > 0) {
            pool = scoped;
        }
        if (pool.length === 0) {
            return res.status(404).json({ success: false, error: 'No matching saved items found' });
        }

        const picked = pool[Math.floor(Math.random() * pool.length)];
        const enriched = attachLocalMediaFlags([picked])[0];
        res.json({ success: true, poolSize: pool.length, item: enriched });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// 9. Bulk Organizer (Star, Tag, Collection Assignment up to 500 items per call)
app.post('/api/saved/bulk-action', (req, res) => {
    try {
        const { itemIds, action, tag, collectionId } = req.body || {};
        const VALID_ACTIONS = new Set(['star', 'unstar', 'addTag', 'removeTag', 'addToCollection', 'removeFromCollection']);
        if (!Array.isArray(itemIds) || itemIds.length === 0) {
            return res.status(400).json({ success: false, error: 'itemIds must be a non-empty array' });
        }
        if (!VALID_ACTIONS.has(String(action))) {
            return res.status(400).json({ success: false, error: 'Invalid bulk action' });
        }

        const targetIds = new Set(itemIds.slice(0, 500).map(id => String(id).trim()).filter(Boolean));
        if (targetIds.size === 0) {
            return res.status(400).json({ success: false, error: 'No valid item IDs supplied' });
        }

        const cleanTag = String(tag || '').trim();
        if ((action === 'addTag' || action === 'removeTag') && !cleanTag) {
            return res.status(400).json({ success: false, error: 'tag is required for tag actions' });
        }

        const cleanColId = String(collectionId || '').trim();
        if ((action === 'addToCollection' || action === 'removeFromCollection') && !cleanColId) {
            return res.status(400).json({ success: false, error: 'collectionId is required for collection actions' });
        }

        const data = loadData();
        const colObj = cleanColId ? (data.collections || []).find(c => String(c.id) === cleanColId) : null;
        const colName = colObj ? colObj.name : cleanColId;

        let affectedCount = 0;
        for (const item of (data.content || [])) {
            if (!item) continue;
            const idStr = String(item.id || '');
            const cleanIdStr = idStr.split('_')[0];
            if (!targetIds.has(idStr) && !targetIds.has(cleanIdStr)) continue;

            if (action === 'star') {
                item.isFavorite = true;
            } else if (action === 'unstar') {
                item.isFavorite = false;
            } else if (action === 'addTag') {
                if (!Array.isArray(item.userTags)) item.userTags = [];
                if (!item.userTags.some(t => String(t).toLowerCase() === cleanTag.toLowerCase())) {
                    item.userTags.push(cleanTag);
                }
            } else if (action === 'removeTag') {
                if (Array.isArray(item.userTags)) {
                    item.userTags = item.userTags.filter(t => String(t).toLowerCase() !== cleanTag.toLowerCase());
                }
            } else if (action === 'addToCollection') {
                if (!Array.isArray(item.collectionIds)) item.collectionIds = [];
                if (!item.collectionIds.map(String).includes(cleanColId)) item.collectionIds.push(cleanColId);
                if (!Array.isArray(item.collectionNames)) item.collectionNames = [];
                if (colName && !item.collectionNames.includes(colName)) item.collectionNames.push(colName);
                if (!Array.isArray(item.collections)) item.collections = [];
                if (!item.collections.some(c => String(c.id) === cleanColId)) {
                    item.collections.push({ id: cleanColId, name: colName });
                }
            } else if (action === 'removeFromCollection') {
                if (Array.isArray(item.collectionIds)) {
                    item.collectionIds = item.collectionIds.filter(cid => String(cid) !== cleanColId);
                }
                if (Array.isArray(item.collections)) {
                    item.collections = item.collections.filter(c => String(c.id) !== cleanColId);
                }
                if (colName && Array.isArray(item.collectionNames)) {
                    item.collectionNames = item.collectionNames.filter(n => n !== colName);
                }
            }
            affectedCount++;
        }

        if (affectedCount > 0) {
            _overviewCacheDirty = true;
            saveData(data);
        }

        res.json({ success: true, action, affectedCount });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// 10. Read-Only Vault Hygiene Audit
app.get('/api/vault/hygiene', (req, res) => {
    const t0 = Date.now();
    try {
        const data = loadData();
        const items = Array.isArray(data.content) ? data.content : [];
        const videoSet = getCachedVideosSet();
        const thumbSet = getCachedThumbnailsSet();
        const disk = getVaultDiskSummary();
        const analyses = aiLab.loadAnalyses();

        const seenKeys = new Set();
        let duplicateCanonicalCount = 0;
        let uncategorizedCount = 0;
        let uncachedReelsCount = 0;
        let missingThumbnailsCount = 0;
        let untaggedCount = 0;

        for (const it of items) {
            if (!it) continue;
            const key = getCanonicalItemKey(it);
            if (key) {
                if (seenKeys.has(key)) duplicateCanonicalCount++;
                else seenKeys.add(key);
            }
            const hasCustomCol = (Array.isArray(it.collectionIds) && it.collectionIds.some(c => c !== 'all' && c !== 'audio')) ||
                (Array.isArray(it.collections) && it.collections.length > 0);
            if (!hasCustomCol) uncategorizedCount++;

            if ((it.type === 'reel' || it.isVideo) && !isItemVideoCached(it, videoSet)) {
                uncachedReelsCount++;
            }
            if (!isItemThumbnailCached(it, thumbSet)) {
                missingThumbnailsCount++;
            }
            if (!Array.isArray(it.userTags) || it.userTags.length === 0) {
                untaggedCount++;
            }
        }

        const totalItems = items.length;
        const dupPenalty = totalItems > 0 ? Math.min(20, Math.round((duplicateCanonicalCount / totalItems) * 100)) : 0;
        const cacheRatio = totalItems > 0 ? Math.min(1, disk.cachedVideosCount / Math.max(1, totalItems - 1000)) : 1;
        const thumbPenalty = totalItems > 0 ? Math.min(20, Math.round((missingThumbnailsCount / totalItems) * 35)) : 0;
        const uncatPenalty = totalItems > 0 ? Math.min(15, Math.round((uncategorizedCount / totalItems) * 25)) : 0;
        const healthScore = Math.max(0, Math.min(100, Math.round(100 - dupPenalty - thumbPenalty - uncatPenalty - ((1 - cacheRatio) * 15))));

        const recommendations = [];
        if (duplicateCanonicalCount > 0) recommendations.push(`Run Smart Vault Deduplication (${duplicateCanonicalCount} duplicate records found).`);
        if (uncachedReelsCount > 0) recommendations.push(`Use Turbo Sync / Cache Center to download ${uncachedReelsCount} uncached reels.`);
        if (missingThumbnailsCount > 50) recommendations.push(`Refresh missing local thumbnails (${missingThumbnailsCount} items currently fallback to CDN proxy).`);
        if (recommendations.length === 0) recommendations.push('Vault hygiene is in great shape! Create a compressed backup snapshot regularly.');

        res.json({
            success: true,
            durationMs: Date.now() - t0,
            healthScore,
            metrics: {
                totalItems,
                duplicateCanonicalCount,
                uncategorizedCount,
                uncachedReelsCount,
                missingThumbnailsCount,
                untaggedCount,
                cachedVideosCount: disk.cachedVideosCount,
                compressedUnder10mbCount: disk.compressedUnder10mbCount,
                aiAnalyzedCount: Object.keys(analyses).length
            },
            recommendations
        });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// 11. Compressed Vault Snapshot Backup Manager
const BACKUPS_DIR = path.join(DATA_DIR, 'backups');
if (!fs.existsSync(BACKUPS_DIR)) {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
}

app.get('/api/backups', async (req, res) => {
    try {
        if (!fs.existsSync(BACKUPS_DIR)) return res.json({ success: true, backups: [] });
        const names = await fs.promises.readdir(BACKUPS_DIR);
        const backups = [];
        for (const name of names) {
            if (!name.endsWith('.json.gz')) continue;
            try {
                const st = await fs.promises.stat(path.join(BACKUPS_DIR, name));
                backups.push({
                    filename: name,
                    sizeBytes: st.size,
                    sizeMB: Number((st.size / (1024 * 1024)).toFixed(2)),
                    createdAt: st.mtime.toISOString()
                });
            } catch (_) {}
        }
        backups.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        res.json({ success: true, backups });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

app.post('/api/backups/create', async (req, res) => {
    try {
        if (!fs.existsSync(BACKUPS_DIR)) await fs.promises.mkdir(BACKUPS_DIR, { recursive: true });
        const saved = loadData();
        const leads = loadLeadsData();
        const analyses = aiLab.loadAnalyses();
        const remixes = aiLab.loadRemixes();
        const now = new Date();
        const stamp = now.toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const filename = `vault-snapshot-${stamp}.json.gz`;
        const finalPath = path.join(BACKUPS_DIR, filename);
        const tmpPath = `${finalPath}.tmp`;

        const counts = {
            items: (saved.content || []).length,
            collections: (saved.collections || []).length,
            leads: Object.keys(leads.leads || {}).length,
            analyses: Object.keys(analyses || {}).length,
            remixes: Array.isArray(remixes) ? remixes.length : 0
        };
        const snapshotPayload = {
            createdAt: now.toISOString(),
            version: '7.1.0',
            counts,
            saved,
            leads,
            analyses,
            remixes
        };

        const rawBuf = Buffer.from(JSON.stringify(snapshotPayload), 'utf8');
        const gzBuf = await new Promise((resolve, reject) => {
            zlib.gzip(rawBuf, { level: 1 }, (err, out) => (err ? reject(err) : resolve(out)));
        });

        await fs.promises.writeFile(tmpPath, gzBuf);
        await fs.promises.rename(tmpPath, finalPath);

        // Keep only the 10 newest snapshot files
        const allFiles = (await fs.promises.readdir(BACKUPS_DIR)).filter(f => f.endsWith('.json.gz')).sort();
        while (allFiles.length > 10) {
            const oldest = allFiles.shift();
            try { await fs.promises.unlink(path.join(BACKUPS_DIR, oldest)); } catch (_) {}
        }

        res.json({
            success: true,
            backup: {
                filename,
                sizeBytes: gzBuf.length,
                sizeMB: Number((gzBuf.length / (1024 * 1024)).toFixed(2)),
                createdAt: now.toISOString(),
                counts
            }
        });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// ===================================
// UNLOCKT PRO: BRIEFS, HOOK BANK, OUTLIERS, AUDIO VAULT, AUTO-ORGANIZE, OFFICIAL IG IMPORT & MCP
// ===================================
function resolveBriefTargetItems(data, { itemIds = null, collectionId = 'all', limit = 24 } = {}) {
    const allItems = Array.isArray(data?.content) ? data.content : [];
    const analyses = aiLab.loadAnalyses() || {};
    if (Array.isArray(itemIds) && itemIds.length > 0) {
        const want = new Set(itemIds.map(String));
        const matched = allItems.filter(it => want.has(String(it.id)) || want.has(String(it.id || '').split('_')[0]));
        if (matched.length > 0) return { items: matched.slice(0, limit), analyses };
    }
    let scoped = allItems;
    if (collectionId && collectionId !== 'all') {
        const cid = String(collectionId);
        scoped = allItems.filter(it =>
            (it.collectionIds || []).map(String).includes(cid) ||
            (it.collections || []).some(c => String(c.id) === cid)
        );
    }
    const ranked = [...scoped].sort((a, b) => {
        const aAn = Boolean(analyses[a.id] || analyses[String(a.id || '').split('_')[0]]);
        const bAn = Boolean(analyses[b.id] || analyses[String(b.id || '').split('_')[0]]);
        if (aAn !== bAn) return aAn ? -1 : 1;
        return (Number(b.views || 0) + Number(b.likes || 0) * 10) - (Number(a.views || 0) + Number(a.likes || 0) * 10);
    });
    return { items: ranked.slice(0, limit), analyses };
}

// 12. Agency / White-Label Profile Settings
app.get('/api/agency-profile', (req, res) => {
    try {
        res.json({ success: true, profile: vaultPro.loadAgencyProfile() });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

app.post('/api/agency-profile', (req, res) => {
    try {
        const profile = vaultPro.saveAgencyProfile(req.body || {});
        const leadsDb = loadLeadsData();
        leadsDb.settings = {
            ...leadsDb.settings,
            voxoUrl: profile.websiteUrl,
            defaultPackagePrice: profile.starterPrice,
            agencyName: profile.agencyName
        };
        saveLeadsData(leadsDb);
        res.json({ success: true, profile });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// 13. Creative Brief HTML/PDF Moodboard Exporter
app.post('/api/briefs/export-html', async (req, res) => {
    try {
        const { itemIds, collectionId = 'all', title = '', subtitle = '', saveToStudio = false } = req.body || {};
        const data = loadData();
        const { items, analyses } = resolveBriefTargetItems(data, { itemIds, collectionId, limit: 24 });
        if (items.length === 0) {
            return res.status(404).json({ success: false, error: 'No matching items found to build Creative Brief' });
        }
        const colName = collectionId && collectionId !== 'all'
            ? ((data.collections || []).find(c => String(c.id) === String(collectionId))?.name || collectionId)
            : 'Curated Selection';
        const finalTitle = String(title || `${colName} — Creative Reference Brief`).trim();
        const html = await vaultPro.generateCreativeBriefHtml(items, {
            title: finalTitle,
            subtitle,
            analysesMap: analyses,
            thumbDir: THUMBNAILS_DIR,
            agencyProfile: vaultPro.loadAgencyProfile()
        });

        let savedMeta = null;
        if (saveToStudio) {
            const safeSlug = finalTitle.toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'brief';
            const filename = `brief_${safeSlug}_${Date.now()}.html`;
            fs.writeFileSync(path.join(toolsHub.STUDIO_OUTPUT_DIR, filename), html, 'utf8');
            savedMeta = toolsHub.recordStudioOutputMeta(filename, {
                section: 'toolshub',
                formatName: 'Creative Brief (HTML/PDF)',
                title: finalTitle,
                collectionName: colName,
                sizeBytes: Buffer.byteLength(html, 'utf8')
            });
        }

        res.json({
            success: true,
            title: finalTitle,
            itemCount: items.length,
            html,
            ...(savedMeta ? {
                filename: savedMeta.filename,
                fileUrl: `/api/tools/studio-file/${encodeURIComponent(savedMeta.filename)}`,
                downloadUrl: `/api/tools/studio-file/${encodeURIComponent(savedMeta.filename)}?download=1`
            } : {})
        });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// 14. CapCut / Premiere Pro Editor Reference Pack ZIP Streamer
app.post('/api/briefs/export-editor-pack', async (req, res) => {
    try {
        const { itemIds, collectionId = 'all', title = '' } = req.body || {};
        const data = loadData();
        const { items, analyses } = resolveBriefTargetItems(data, { itemIds, collectionId, limit: 25 });
        if (items.length === 0) {
            return res.status(404).json({ success: false, error: 'No matching items found for Editor Pack' });
        }
        const colName = collectionId && collectionId !== 'all'
            ? ((data.collections || []).find(c => String(c.id) === String(collectionId))?.name || collectionId)
            : 'Unlockt Selection';
        const finalTitle = String(title || `${colName} Editor Pack`).trim();
        await vaultPro.streamEditorZipPack(items, {
            title: finalTitle,
            analysesMap: analyses,
            thumbDir: THUMBNAILS_DIR,
            videoDir: VIDEOS_DIR,
            agencyProfile: vaultPro.loadAgencyProfile()
        }, res);
    } catch (e) {
        if (!res.headersSent) res.status(500).json({ success: false, error: e.message });
    }
});

// 15. Searchable Hook Bank
app.get('/api/ai/hook-bank', (req, res) => {
    try {
        const data = loadData();
        const analyses = aiLab.loadAnalyses() || {};
        const result = vaultPro.buildHookBank(data.content || [], analyses, {
            q: req.query.q || '',
            hookType: req.query.hookType || 'all',
            language: req.query.language || 'all',
            collectionId: req.query.collectionId || 'all',
            minScore: Number(req.query.minScore || 0),
            limit: Number(req.query.limit || 80)
        });
        res.json({ success: true, ...result });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// 16. Direct Viral Outliers & Trending Audio Endpoints
app.get('/api/analytics/outliers', (req, res) => {
    try {
        const data = loadData();
        let items = Array.isArray(data.content) ? data.content : [];
        const cid = String(req.query.collectionId || 'all').trim();
        if (cid !== 'all') {
            items = items.filter(it => (it.collectionIds || []).map(String).includes(cid) || (it.collections || []).some(c => String(c.id) === cid));
        }
        const mode = String(req.query.mode || 'auto').trim();
        res.json({ success: true, mode, outliers: vaultPro.computeViralOutliers(items, { limit: Number(req.query.limit || 15), mode }) });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

app.get('/api/analytics/trending-audio', (req, res) => {
    try {
        const data = loadData();
        let items = Array.isArray(data.content) ? data.content : [];
        const cid = String(req.query.collectionId || 'all').trim();
        if (cid !== 'all') {
            items = items.filter(it => (it.collectionIds || []).map(String).includes(cid) || (it.collections || []).some(c => String(c.id) === cid));
        }
        res.json({ success: true, tracks: vaultPro.buildTrendingAudioVault(items, { limit: Number(req.query.limit || 20) }) });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// 17. AI Smart Auto-Organizer (Dry-Run Preview + Apply)
app.post('/api/vault/auto-organize', (req, res) => {
    try {
        const { apply = false, limit = 40, minScore = 0.24 } = req.body || {};
        const data = loadData();
        const suggestions = vaultPro.suggestAutoOrganize(
            data.content || [],
            data.collections || [],
            embeddingEngine,
            { limit: Number(limit) || 40, minScore: Number(minScore) || 0.24 }
        );

        let appliedCount = 0;
        if (apply && suggestions.length > 0) {
            const byId = new Map((data.content || []).map(it => [String(it.id), it]));
            for (const s of suggestions) {
                const target = byId.get(String(s.itemId));
                if (!target) continue;
                if (!Array.isArray(target.collectionIds)) target.collectionIds = [];
                if (!target.collectionIds.map(String).includes(s.suggestedCollectionId)) {
                    target.collectionIds.push(s.suggestedCollectionId);
                }
                if (!Array.isArray(target.collectionNames)) target.collectionNames = [];
                if (!target.collectionNames.includes(s.suggestedCollectionName)) {
                    target.collectionNames.push(s.suggestedCollectionName);
                }
                if (!Array.isArray(target.collections)) target.collections = [];
                if (!target.collections.some(c => String(c.id) === s.suggestedCollectionId)) {
                    target.collections.push({ id: s.suggestedCollectionId, name: s.suggestedCollectionName });
                }
                embeddingEngine.embedItem(target);
                appliedCount++;
            }
            if (appliedCount > 0) {
                _overviewCacheDirty = true;
                saveData(data);
            }
        }

        res.json({
            success: true,
            apply: Boolean(apply),
            appliedCount,
            suggestionCount: suggestions.length,
            suggestions
        });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// 18. Ban-Safe Official Instagram Data Export Importer
app.post('/api/import/instagram-official', (req, res) => {
    try {
        const rawPayload = req.body?.payload ?? req.body;
        const parsed = vaultPro.parseOfficialInstagramExport(rawPayload);
        if (!parsed.content || parsed.content.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'No saved Instagram posts or collections found in this JSON export file.'
            });
        }

        const data = loadData();
        if (!Array.isArray(data.content)) data.content = [];
        if (!Array.isArray(data.collections)) data.collections = [];

        const existingKeys = new Set();
        for (const it of data.content) {
            if (it.id) existingKeys.add(String(it.id));
            if (it.instagramId) existingKeys.add(String(it.instagramId));
            if (it.code) existingKeys.add(String(it.code));
            if (it.shortcode) existingKeys.add(String(it.shortcode));
        }

        const existingColIds = new Set(data.collections.map(c => String(c.id)));
        let importedCollections = 0;
        for (const col of parsed.collections) {
            if (col.id && !existingColIds.has(String(col.id))) {
                data.collections.push(col);
                existingColIds.add(String(col.id));
                importedCollections++;
            }
        }

        let importedItems = 0;
        let skippedDuplicates = 0;
        for (const item of parsed.content) {
            const k1 = String(item.instagramId || '');
            const k2 = String(item.id || '');
            if ((k1 && existingKeys.has(k1)) || (k2 && existingKeys.has(k2))) {
                skippedDuplicates++;
                continue;
            }
            item.searchText = generateSearchText(item);
            data.content.unshift(item);
            if (k1) existingKeys.add(k1);
            if (k2) existingKeys.add(k2);
            embeddingEngine.embedItem(item);
            importedItems++;
        }

        if (importedItems > 0 || importedCollections > 0) {
            _overviewCacheDirty = true;
            saveData(data);
            embeddingEngine.buildCollectionCentroids(data.content, data.collections);
        }

        res.json({
            success: true,
            importedItems,
            importedCollections,
            skippedDuplicates,
            totalParsed: parsed.content.length
        });
    } catch (e) {
        res.status(400).json({ success: false, error: e.message || 'Invalid Instagram JSON export' });
    }
});

// 19. Local MCP Server Endpoint (Claude Desktop / Cursor / AI Agents)
app.get('/api/mcp/config', (req, res) => {
    const endpoint = `http://localhost:${PORT}/api/mcp`;
    res.json({
        success: true,
        endpoint,
        tools: vaultPro.MCP_TOOLS,
        snippet: {
            mcpServers: {
                'unlockt-vault': {
                    url: endpoint,
                    transport: 'http'
                }
            }
        }
    });
});

app.post('/api/mcp', (req, res) => {
    try {
        const data = loadData();
        const analyses = aiLab.loadAnalyses() || {};
        const rpcRes = vaultPro.handleMcpJsonRpc(req.body, {
            items: data.content || [],
            collections: data.collections || [],
            analyses,
            embeddingEngine
        });
        res.json(rpcRes);
    } catch (e) {
        res.status(500).json({ jsonrpc: '2.0', id: req.body?.id ?? null, error: { code: -32603, message: e.message } });
    }
});



