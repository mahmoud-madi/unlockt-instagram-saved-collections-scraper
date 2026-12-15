/**
 * Unlockt Lead Hunter Studio Service (v9.0)
 *
 * Dedicated Multi-Source Instagram Lead Generation & Prospect Enrichment Engine
 * (Strictly separated from Brand Leads CRM — stages verified prospects in `data/lead_hunter_pool.json`
 *  before pushing selected winners to Brand Leads CRM or exporting to Excel / Interactive PDF.)
 *
 * Engines:
 *  1. Lookalike / Suggested Accounts Snowball (Monid anyapi + IG Chaining + Free Web Search fallback)
 *  2. Collection & @Tag Brand Miner (scans 15,793+ local saved items + caption @mentions)
 *  3. Geo + Niche Finder (Monid tinyfish free web search + optional scrapecreators IG search)
 *  4. CLIP Visual Lookalike Hunter (groups 15,792 local CLIP embeddings by creator & tagged brands)
 *  5. Deep Prospect Enricher & Contact Sanitizer (Monid sft free IG + SSRF-safe website/Shopify/Meta Ads)
 */

const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const { execFile, execFileSync } = require('child_process');
const localNeuralSearch = require('./localNeuralSearch');

const DEFAULT_DATA_DIR = path.join(__dirname, 'data');
const DEFAULT_POOL_FILE = path.join(DEFAULT_DATA_DIR, 'lead_hunter_pool.json');
const DEFAULT_THUMBS_DIR = path.join(__dirname, 'thumbnails');

const IGNORED_IG_HANDLES = new Set([
    'p', 'reel', 'reels', 'tv', 'stories', 'explore', 'accounts', 'about', 'legal',
    'privacy', 'terms', 'directory', 'developer', 'developers', 'instagram', 'meta',
    'facebook', 'whatsapp', 'threads', 'share', 'sharer', 'intent', 'oauth', 'login',
    'signup', 'api', 'graphql', 'static', 'cdn', 'www', 'help', 'support', 'blog',
    'http', 'https', 'com', 'net', 'org', 'co', 'uk', 'ru', 'io', 'shop', 'store',
    'link', 'linktr.ee', 'bit.ly', 'mailto', 'tel'
]);

const JUNK_EMAIL_DOMAINS = new Set([
    'example.com', 'example.org', 'domain.com', 'email.com', 'test.com', 'sentry.io',
    'wixpress.com', 'shopifyemail.com', 'instagram.com', 'facebook.com', 'fb.com',
    'w3.org', 'schema.org', 'openxmlformats.org', 'googletagmanager.com'
]);

const IMAGE_EXTENSIONS_RE = /\.(png|jpe?g|webp|gif|svg|ico|avif|heic|mp4|mov|css|js)$/i;

const MEGA_BRAND_EXCLUSIONS = new Set([
    'fashionnova', 'sheinofficial', 'shein_us', 'shein', 'zara', 'hm', 'nike', 'nikewomen',
    'adidas', 'adidasoriginals', 'gymshark', 'prettylittlething', 'ohpolly', 'boohoo',
    'victoriassecret', 'louisvuitton', 'gucci', 'dior', 'prada', 'chanel', 'balenciaga',
    'sephora', 'lululemon', 'alo', 'aloyoga', 'skims', 'savagexfenty', 'revolve', 'asos',
    'bershka', 'pullandbear', 'stradivarius', 'mango', 'calvinklein', 'versace', 'dolcegabbana',
    'balmain', 'fendi', 'ysl', 'hermes', 'burberry', 'celine', 'aritzia', 'houseofcb',
    'whitefoxboutique', 'meshki', 'princesspolly', 'cider', 'zaful', 'romwe', 'temu',
    'amazon', 'walmart', 'target', 'tiktok', 'capcut', 'canva', 'adobe', 'openai',
    'midjourney', 'chatgpt', 'apple', 'samsung', 'google', 'meta', 'netflix', 'spotify',
    'redbull', 'bmw', 'mercedesbenz', 'porsche', 'ferrari', 'lamborghini'
]);

let _deps = {
    dataDir: DEFAULT_DATA_DIR,
    poolFile: DEFAULT_POOL_FILE,
    thumbnailsDir: DEFAULT_THUMBS_DIR,
    loadData: null,
    loadLeadsData: null,
    saveLeadsData: null,
    invalidateLeadsMemoryCache: null,
    scrapePublicProfileMeta: null,
    scrapeProfileViaServerSession: null,
    findCachedThumbFile: null
};

function configure(deps = {}) {
    _deps = {
        ..._deps,
        ...deps
    };
    if (!_deps.poolFile && _deps.dataDir) {
        _deps.poolFile = path.join(_deps.dataDir, 'lead_hunter_pool.json');
    }
}

function ensureDir(dirPath) {
    if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
    }
}

function normalizeHandle(raw) {
    if (!raw) return '';
    let s = String(raw).trim();
    const urlMatch = s.match(/instagram\.com\/([a-zA-Z0-9._]{2,30})/i);
    if (urlMatch) s = urlMatch[1];
    s = s.replace(/^@+/, '').split(/[/?#\s,;:()[\]{}<>"']/)[0].toLowerCase().trim();
    s = s.replace(/\.+$/, '');
    if (!s || s.length < 2 || s.length > 30) return '';
    if (!/^[a-z0-9._]+$/.test(s)) return '';
    if (IGNORED_IG_HANDLES.has(s)) return '';
    return s;
}

/**
 * Strictly sanitize emails extracted from bios/websites.
 * Strips phone numbers glued onto the local part (e.g. `412-6127328info@massgroup.shop` -> `info@massgroup.shop`)
 * and rejects image filenames or placeholder/system domains.
 */
function sanitizeEmail(raw) {
    if (!raw || typeof raw !== 'string') return '';
    let s = raw.trim().replace(/^mailto:/i, '').split(/[?\s,;"'<>()[\]{}]/)[0];
    // Strip glued leading phone numbers (5+ digit/separator prefixes before 2+ letters)
    s = s.replace(/^\+?[\d][\d\s().\-_/]{4,}(?=[a-zA-Z]{2,})/, '');
    s = s.toLowerCase().trim();
    if (!s || s.length > 120) return '';
    if (IMAGE_EXTENSIONS_RE.test(s)) return '';
    const match = s.match(/^([a-z0-9](?:[a-z0-9._%+\-]{0,62}[a-z0-9])?)@([a-z0-9\-]+(?:\.[a-z0-9\-]+)*\.[a-z]{2,18})$/);
    if (!match) return '';
    const [, localPart, domain] = match;
    if (!localPart || !domain) return '';
    if (JUNK_EMAIL_DOMAINS.has(domain)) return '';
    if (/^\d+$/.test(localPart) && localPart.length >= 6) return '';
    return `${localPart}@${domain}`;
}

/**
 * Strictly sanitize phone / WhatsApp numbers.
 * Rejects bogus repeating digits (`12121238`, `11111111`), sequential digits (`12345678`),
 * and normalizes recognized national prefixes (UK 07 -> +447, RU 89 -> +79, EG 01 -> +201) when unambiguous.
 */
function sanitizePhone(raw, defaultCountry = '') {
    if (!raw || typeof raw !== 'string') return '';
    let text = raw.trim();
    // Strip wa.me links cleanly
    const waMatch = text.match(/(?:wa\.me|api\.whatsapp\.com\/send\?phone=)[/+]?([\d]{7,15})/i);
    if (waMatch) text = `+${waMatch[1]}`;

    const hasPlus = text.startsWith('+') || text.startsWith('00');
    let digits = text.replace(/[^\d]/g, '');
    if (text.startsWith('00') && digits.startsWith('00')) {
        digits = digits.slice(2);
    }

    if (digits.length < 8 || digits.length > 15) return '';

    // Reject all identical digits or simple 2-digit repeating patterns like 12121238 / 12121212
    if (/^(\d)\1{6,}$/.test(digits)) return '';
    if (/^(\d\d)\1{2,}\d{0,4}$/.test(digits)) return '';
    // Reject obvious sequential fake numbers
    if (/(?:0123456|1234567|2345678|3456789|9876543|8765432|7654321)/.test(digits)) return '';
    // Reject obvious date/dimension strings like 20242025 or 19201080
    if (/^(?:19|20)\d\d(?:19|20)\d\d$/.test(digits) || digits === '19201080' || digits === '10801920') return '';

    const country = String(defaultCountry || '').toUpperCase();
    if (!hasPlus) {
        if ((country === 'GB' || country === 'UK') && /^07\d{9}$/.test(digits)) {
            return `+44${digits.slice(1)}`;
        }
        if ((country === 'GB' || country === 'UK') && /^44\d{9,10}$/.test(digits)) {
            return `+${digits}`;
        }
        if (country === 'EG' && /^01[0125]\d{8}$/.test(digits)) {
            return `+20${digits.slice(1)}`;
        }
        if (country === 'RU' && /^[78]9\d{9}$/.test(digits)) {
            return `+7${digits.slice(1)}`;
        }
        if (country === 'AE' && /^05\d{8}$/.test(digits)) {
            return `+971${digits.slice(1)}`;
        }
        if (country === 'US' && /^1?\d{10}$/.test(digits)) {
            return digits.length === 10 ? `+1${digits}` : `+${digits}`;
        }
    }

    return `+${digits}`;
}

function normalizeWebsite(raw) {
    if (!raw || typeof raw !== 'string') return '';
    let s = raw.trim();
    if (!s) return '';
    if (!/^https?:\/\//i.test(s)) {
        if (/^[a-z0-9.-]+\.[a-z]{2,15}(?:\/.*)?$/i.test(s)) {
            s = `https://${s}`;
        } else {
            return '';
        }
    }
    try {
        const parsed = new URL(s);
        if (!['http:', 'https:'].includes(parsed.protocol)) return '';
        const host = parsed.hostname.toLowerCase();
        if (host.includes('instagram.com') || host.includes('facebook.com')) return '';
        return parsed.href;
    } catch (_) {
        return '';
    }
}

function extractCleanContactsFromText(text = '', defaultCountry = '') {
    const src = String(text || '');
    const emails = new Set();
    const phones = new Set();
    const whatsapp = new Set();
    const websites = new Set();
    const mentions = new Set();

    const rawEmails = src.match(/(?:mailto:)?[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,18}/g) || [];
    for (const r of rawEmails) {
        const cleaned = sanitizeEmail(r);
        if (cleaned) emails.add(cleaned);
    }

    const waLinks = src.match(/(?:https?:\/\/)?(?:wa\.me|api\.whatsapp\.com\/send\?phone=)\/?\+?\d{7,15}/gi) || [];
    for (const w of waLinks) {
        const cleaned = sanitizePhone(w, defaultCountry);
        if (cleaned) {
            whatsapp.add(cleaned);
            phones.add(cleaned);
        }
    }

    const phoneCandidates = src.match(/(?:\+|00)?\d[\d\s().\-]{6,18}\d/g) || [];
    for (const p of phoneCandidates) {
        // Avoid grabbing IG view counts or years by checking separator / prefix plausibility
        if (!/[+\s()\-]/.test(p) && !p.startsWith('0') && p.replace(/\D/g, '').length < 10) continue;
        const cleaned = sanitizePhone(p, defaultCountry);
        if (cleaned) phones.add(cleaned);
    }

    const rawUrls = src.match(/https?:\/\/[^\s"'<>()]+/gi) || [];
    for (const u of rawUrls) {
        const cleaned = normalizeWebsite(u.replace(/[.,;!?]+$/, ''));
        if (cleaned) websites.add(cleaned);
    }

    const mentionRe = /(?:^|[\s([,;:])@([a-zA-Z0-9._]{2,30})/g;
    let mm;
    while ((mm = mentionRe.exec(src)) !== null) {
        const handle = normalizeHandle(mm[1]);
        if (handle) mentions.add(handle);
    }

    return {
        emails: [...emails],
        phones: [...phones],
        whatsapp: [...whatsapp],
        websites: [...websites],
        mentions: [...mentions]
    };
}

/**
 * Detect geography, language, and brand archetype from bio, captions, collections, and TLD.
 */
function detectGeoAndLanguage(profile = {}) {
    const bio = String(profile.bio || '');
    const fullName = String(profile.fullName || '');
    const website = String(profile.website || profile.externalUrl || '');
    const collections = Array.isArray(profile.collections) ? profile.collections.join(' ') : '';
    const sampleText = Array.isArray(profile.sampleCaptions) ? profile.sampleCaptions.join(' ') : '';
    const combined = `${fullName} ${bio} ${website} ${collections} ${sampleText}`;
    const lower = combined.toLowerCase();

    let language = 'en';
    if (/[\u0400-\u04FF]{3,}/.test(combined)) {
        language = 'ru';
    } else if (/[\u0600-\u06FF]{3,}/.test(combined)) {
        language = 'ar';
    } else if (/\b(?:moda|ropa|envíos|tienda|hola|madrid|barcelona)\b/i.test(lower)) {
        language = 'es';
    } else if (/\b(?:mode|livraison|boutique|paris|femme)\b/i.test(lower)) {
        language = 'fr';
    }

    let countryCode = 'GLOBAL';
    let countryLabel = 'Global';

    if (
        /\.co\.uk\b|\.uk\b|🇬🇧|\+44\b|\bgbp\b|£\s?\d|london|manchester|birmingham|leeds|glasgow|bristol|edinburgh|united kingdom|\buk\b/i.test(combined) ||
        /\buk\b/.test(String(profile.countryHint || '').toLowerCase())
    ) {
        countryCode = 'GB';
        countryLabel = 'United Kingdom';
    } else if (
        language === 'ru' ||
        /\.ru\b|🇷🇺|\+7\b|moscow|москва|спб|санкт-петербург|россия|russia|russian/i.test(combined)
    ) {
        countryCode = 'RU';
        countryLabel = 'Russia / CIS';
    } else if (/\.ae\b|🇦🇪|\+971\b|dubai|abu dhabi|uae|emirates/i.test(combined)) {
        countryCode = 'AE';
        countryLabel = 'UAE';
    } else if (/\.eg\b|🇪🇬|\+20\b|cairo|egypt|alexandria|القاهرة|مصر/i.test(combined)) {
        countryCode = 'EG';
        countryLabel = 'Egypt';
    } else if (/🇺🇸|\+1\b|los angeles|new york|nyc|miami|california|texas|usa|united states/i.test(combined)) {
        countryCode = 'US';
        countryLabel = 'United States';
    } else if (/\.de\b|\.fr\b|\.it\b|\.es\b|\.nl\b|berlin|paris|milan|madrid|amsterdam|europe|eu\b/i.test(combined)) {
        countryCode = 'EU';
        countryLabel = 'Europe';
    }

    // Archetype detection
    let brandType = 'creator';
    const brandSignals = /\b(brand|shop|store|official|boutique|atelier|studio|swim|bikini|lingerie|activewear|apparel|fashion|wear|collection|worldwide shipping|dm to order|order|showroom|бренд|магазин|шоурум|одежда|купальник|бесплатная доставка|متجر|براند)\b/i;
    const modelSignals = /\b(model|creator|ugc|actress|influencer|portfolio|talent|management|модель|блогер|сотрудничество)\b/i;

    if (brandSignals.test(combined) || Boolean(website) || profile.isBusiness) {
        brandType = 'brand';
    } else if (modelSignals.test(combined) || /models|hot|russian|dance/i.test(collections)) {
        brandType = 'model_creator';
    }

    return { countryCode, countryLabel, language, brandType };
}

/**
 * Score how strong this prospect is for VOXO Studio's AI modeling/UGC campaigns and generate a tailored pitch.
 */
function scoreLeadAndBuildPitch(profile = {}, voxoOffer = 'ai_lookbook') {
    const followers = Number(profile.followers || 0);
    const hasEmail = Boolean(profile.email);
    const hasPhone = Boolean(profile.whatsapp || profile.phone);
    const hasWebsite = Boolean(profile.website);
    const hasAds = Number(profile.activeAdsCount || 0) > 0;
    const geo = detectGeoAndLanguage(profile);

    let score = 30;
    // Follower sweet spot for outreach (micro & boutique brands respond best)
    if (followers > 0 && followers <= 2500) score += 26;
    else if (followers > 2500 && followers <= 25000) score += 24;
    else if (followers > 25000 && followers <= 100000) score += 16;
    else if (followers > 100000) score += 10;
    else score += 8; // Unenriched

    if (geo.brandType === 'brand') score += 16;
    else if (geo.brandType === 'model_creator') score += 8;

    if (hasEmail) score += 10;
    if (hasPhone) score += 12;
    if (hasWebsite) score += 8;
    if (hasAds) score += 8;
    if (profile.storePlatform && profile.storePlatform !== 'Custom Website') score += 5;
    if (profile.leadSource === 'caption_mention') score += 6; // Real brand tagged by a model you liked!
    if ((profile.savedHits || 0) >= 2) score += 6;

    const fitScore = Math.max(15, Math.min(100, Math.round(score)));
    const handle = profile.username || 'brand';
    const name = profile.fullName && profile.fullName !== handle ? profile.fullName.split(/\s+/)[0] : `@${handle}`;

    const offerMap = {
        ai_lookbook: 'studio-level AI modeling campaigns & lookbooks with 90% photorealistic quality and 80–90% accuracy',
        ai_ugc: 'scalable AI UGC & lifestyle model photoshoots with 90% realism and 80–90% garment accuracy',
        ecommerce_pack: 'consistent catalog & editorial AI model shoots without booking studios or reshoots'
    };
    const offerText = offerMap[voxoOffer] || offerMap.ai_lookbook;

    let aiPitch = '';
    if (geo.language === 'ru') {
        aiPitch = `Привет! Очень нравится эстетика @${handle}. В VOXO Studio мы делаем для брендов ${offerText === offerMap.ai_ugc ? 'UGC-съёмки с AI-моделями (90% реализма и 80–90% точности посадки)' : 'студийные AI-кампейны и лукбуки с 90% реализмом и 80–90% точностью деталей'}. Могу сделать 2 тестовых кадра под вашу коллекцию бесплатно — интересно посмотреть?`;
    } else if (geo.language === 'ar') {
        aiPitch = `أهلاً فريق @${handle}، شغلكم وذوق البراند ملفت جداً. في VOXO بنقدم جلسات تصوير بالذكاء الاصطناعي بمستوى استوديو وUGC بواقعية 90% ودقة 80-90% للمنتجات بدون تكلفة التصوير التقليدي. حابب أبعتلكم عينة تجريبية من منتج عندكم؟`;
    } else {
        aiPitch = `Hey ${name}, loved the aesthetic on @${handle}. At VOXO Studio we help brands produce ${offerText} — cutting shoot costs while keeping product detail true. Happy to send over 2 free sample frames using one of your pieces if you'd like to see?`;
    }

    return {
        fitScore,
        aiPitch,
        ...geo
    };
}

function isSafeExternalHttpUrl(urlStr) {
    try {
        const u = new URL(urlStr);
        if (!['http:', 'https:'].includes(u.protocol)) return false;
        const h = u.hostname.toLowerCase();
        if (
            h === 'localhost' ||
            h === '0.0.0.0' ||
            h === '::1' ||
            h.endsWith('.local') ||
            h.endsWith('.internal') ||
            /^127\./.test(h) ||
            /^10\./.test(h) ||
            /^192\.168\./.test(h) ||
            /^169\.254\./.test(h) ||
            /^172\.(?:1[6-9]|2\d|3[01])\./.test(h)
        ) {
            return false;
        }
        return true;
    } catch (_) {
        return false;
    }
}

function fetchHttpText(targetUrl, maxBytes = 320 * 1024, timeoutMs = 8500, redirectsLeft = 3) {
    return new Promise((resolve) => {
        if (!isSafeExternalHttpUrl(targetUrl)) {
            return resolve({ ok: false, error: 'Blocked unsafe or local URL' });
        }
        const lib = targetUrl.startsWith('https:') ? https : http;
        let done = false;
        let activeReq = null;
        let hardTimer = null;
        const finish = (resObj) => {
            if (done) return;
            done = true;
            if (hardTimer) {
                clearTimeout(hardTimer);
                hardTimer = null;
            }
            resolve(resObj);
        };
        hardTimer = setTimeout(() => {
            try { activeReq && activeReq.destroy(); } catch (_) {}
            finish({ ok: false, error: 'Hard timeout' });
        }, timeoutMs + 1500);

        try {
            const req = lib.get(targetUrl, {
                timeout: timeoutMs,
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
                    'Accept': 'text/html,application/json;q=0.9,*/*;q=0.8'
                }
            }, (res) => {
                if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirectsLeft > 0) {
                    res.resume();
                    let nextUrl = res.headers.location;
                    try {
                        nextUrl = new URL(nextUrl, targetUrl).href;
                    } catch (_) {
                        return finish({ ok: false, error: 'Bad redirect URL' });
                    }
                    if (hardTimer) {
                        clearTimeout(hardTimer);
                        hardTimer = null;
                    }
                    done = true;
                    return resolve(fetchHttpText(nextUrl, maxBytes, timeoutMs, redirectsLeft - 1));
                }
                const chunks = [];
                let total = 0;
                const buildBodyRes = () => ({
                    ok: res.statusCode >= 200 && res.statusCode < 400,
                    statusCode: res.statusCode,
                    finalUrl: targetUrl,
                    body: Buffer.concat(chunks).toString('utf8')
                });
                res.on('data', (chunk) => {
                    if (done) return;
                    total += chunk.length;
                    if (total <= maxBytes) {
                        chunks.push(chunk);
                    } else {
                        const remain = maxBytes - (total - chunk.length);
                        if (remain > 0) chunks.push(chunk.subarray(0, remain));
                        finish(buildBodyRes());
                        try { res.destroy(); } catch (_) {}
                    }
                });
                res.on('end', () => finish(buildBodyRes()));
                res.on('error', () => finish({ ok: false, error: 'Stream error' }));
                res.on('close', () => {
                    if (!done) finish(buildBodyRes());
                });
            });
            activeReq = req;
            req.on('timeout', () => {
                try { req.destroy(); } catch (_) {}
                finish({ ok: false, error: 'Request timed out' });
            });
            req.on('error', (err) => finish({ ok: false, error: err.message }));
        } catch (err) {
            finish({ ok: false, error: err.message });
        }
    });
}

function parseJsonFromCliOutput(stdout = '') {
    const trimmed = String(stdout || '').trim();
    if (!trimmed) return null;
    try {
        return JSON.parse(trimmed);
    } catch (_) {
        const firstBrace = trimmed.indexOf('{');
        const lastBrace = trimmed.lastIndexOf('}');
        if (firstBrace >= 0 && lastBrace > firstBrace) {
            try {
                return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
            } catch (_) {}
        }
        return null;
    }
}

let _cachedMonidCliEntry = null;
function resolveMonidCliEntry() {
    if (_cachedMonidCliEntry !== null) return _cachedMonidCliEntry;
    const candidates = [
        path.join(path.dirname(process.execPath), 'node_modules', '@monid-ai', 'cli', 'dist', 'index.js'),
        process.env.APPDATA ? path.join(process.env.APPDATA, 'npm', 'node_modules', '@monid-ai', 'cli', 'dist', 'index.js') : ''
    ].filter(Boolean);

    if (process.platform === 'win32') {
        try {
            const whereOut = execFileSync('where.exe', ['monid'], { encoding: 'utf8', windowsHide: true, timeout: 4000 });
            for (const line of String(whereOut || '').split(/\r?\n/)) {
                const trimmed = line.trim();
                if (!trimmed) continue;
                candidates.push(path.join(path.dirname(trimmed), 'node_modules', '@monid-ai', 'cli', 'dist', 'index.js'));
            }
        } catch (_) {}
    }

    for (const c of candidates) {
        try {
            if (c && fs.existsSync(c)) {
                _cachedMonidCliEntry = c;
                return _cachedMonidCliEntry;
            }
        } catch (_) {}
    }
    _cachedMonidCliEntry = '';
    return '';
}

function execMonidArgs(finalArgs, timeoutMs) {
    return new Promise((resolve) => {
        const entry = resolveMonidCliEntry();
        const cmd = entry ? process.execPath : 'monid';
        const argsToRun = entry ? [entry, ...finalArgs] : finalArgs;
        execFile(cmd, argsToRun, {
            shell: false,
            windowsHide: true,
            timeout: timeoutMs,
            maxBuffer: 4 * 1024 * 1024,
            env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' }
        }, (err, stdout, stderr) => {
            resolve({ err, parsed: parseJsonFromCliOutput(stdout) || parseJsonFromCliOutput(stderr), stderr });
        });
    });
}

/**
 * Execute a Monid endpoint cleanly with zero-shell Node invocation on Windows
 * and `--wait` so async providers (e.g. anyapi) return real data rather than RUNNING stubs.
 */
async function runMonidEndpoint(provider, endpoint, params = {}, options = {}) {
    const mode = options.mode === 'query' ? '--query' : '-i';
    const waitSec = Math.min(45, Math.max(5, Number(options.waitSeconds || 22)));
    const timeoutMs = Number(options.timeoutMs || Math.max(30000, (waitSec + 8) * 1000));
    const args = ['run', '-p', provider, '-e', endpoint, mode, JSON.stringify(params), '-w', String(waitSec), '-j'];

    let { err, parsed, stderr } = await execMonidArgs(args, timeoutMs);

    // One follow-up poll if provider is still running asynchronously
    if (parsed && parsed.status === 'RUNNING' && parsed.runId) {
        await new Promise(r => setTimeout(r, 2500));
        const poll = await execMonidArgs(['runs', 'get', '-r', parsed.runId, '-j'], 15000);
        if (poll.parsed) {
            parsed = poll.parsed;
            err = poll.err;
            stderr = poll.stderr;
        }
    }

    if (err && !parsed) {
        return {
            ok: false,
            provider,
            endpoint,
            error: String(stderr || err.message || 'Monid CLI failed').trim().slice(0, 260)
        };
    }
    if (parsed && parsed.error) {
        return {
            ok: false,
            provider,
            endpoint,
            error: typeof parsed.error === 'string' ? parsed.error : JSON.stringify(parsed.error),
            raw: parsed
        };
    }
    return {
        ok: true,
        provider,
        endpoint,
        status: parsed?.status || 'COMPLETED',
        data: parsed && parsed.output !== undefined ? parsed.output : parsed
    };
}

function resolveSavedThumbUrl(itemId) {
    if (!itemId) return '';
    if (typeof _deps.findCachedThumbFile === 'function') {
        const found = _deps.findCachedThumbFile(itemId);
        if (found) return `/thumbnails/${path.basename(found)}`;
    }
    const thumbsDir = _deps.thumbnailsDir || DEFAULT_THUMBS_DIR;
    const clean = String(itemId).split('_')[0];
    for (const candidate of [itemId, clean]) {
        for (const ext of ['.jpg', '.jpeg', '.webp', '.png']) {
            const full = path.join(thumbsDir, `${candidate}${ext}`);
            if (fs.existsSync(full)) return `/thumbnails/${candidate}${ext}`;
        }
    }
    return '';
}

function getAllVaultData() {
    if (typeof _deps.loadData === 'function') {
        const d = _deps.loadData() || {};
        return {
            items: Array.isArray(d.content) ? d.content : (Array.isArray(d.items) ? d.items : []),
            collections: Array.isArray(d.collections) ? d.collections : []
        };
    }
    const savedFile = path.join(_deps.dataDir || DEFAULT_DATA_DIR, 'saved.json');
    if (!fs.existsSync(savedFile)) return { items: [], collections: [] };
    try {
        const d = JSON.parse(fs.readFileSync(savedFile, 'utf8'));
        return {
            items: Array.isArray(d.content) ? d.content : (Array.isArray(d.items) ? d.items : []),
            collections: Array.isArray(d.collections) ? d.collections : []
        };
    } catch (_) {
        return { items: [], collections: [] };
    }
}

function getAllCrmHandlesSet() {
    const set = new Set();
    try {
        let leadsDb = null;
        if (typeof _deps.loadLeadsData === 'function') {
            leadsDb = _deps.loadLeadsData();
        } else {
            const leadsFile = path.join(_deps.dataDir || DEFAULT_DATA_DIR, 'leads.json');
            if (fs.existsSync(leadsFile)) leadsDb = JSON.parse(fs.readFileSync(leadsFile, 'utf8'));
        }
        if (leadsDb && leadsDb.leads && typeof leadsDb.leads === 'object') {
            for (const key of Object.keys(leadsDb.leads)) {
                const h = normalizeHandle(key);
                if (h) set.add(h);
            }
        }
    } catch (_) {}
    return set;
}

function loadPool(poolFilePath = _deps.poolFile || DEFAULT_POOL_FILE) {
    ensureDir(path.dirname(poolFilePath));
    if (!fs.existsSync(poolFilePath)) {
        return { version: 2, updatedAt: new Date().toISOString(), leads: [], sessions: [], runs: [] };
    }
    try {
        const parsed = JSON.parse(fs.readFileSync(poolFilePath, 'utf8'));
        const leads = Array.isArray(parsed.leads) ? parsed.leads : [];
        let sessions = Array.isArray(parsed.sessions) ? parsed.sessions : [];
        if (leads.length > 0 && sessions.length === 0) {
            sessions = [{
                id: 'sess_initial',
                title: 'Previous Saved Leads',
                engine: 'legacy',
                querySummary: 'Migrated saved prospects',
                createdAt: parsed.updatedAt || new Date().toISOString(),
                usernames: leads.map(l => normalizeHandle(l.username)).filter(Boolean)
            }];
        }
        return {
            version: 2,
            updatedAt: parsed.updatedAt || new Date().toISOString(),
            leads,
            sessions,
            runs: Array.isArray(parsed.runs) ? parsed.runs : []
        };
    } catch (_) {
        return { version: 2, updatedAt: new Date().toISOString(), leads: [], sessions: [], runs: [] };
    }
}

function savePool(pool, poolFilePath = _deps.poolFile || DEFAULT_POOL_FILE) {
    ensureDir(path.dirname(poolFilePath));
    const safePool = {
        version: 2,
        updatedAt: new Date().toISOString(),
        leads: Array.isArray(pool.leads) ? pool.leads : [],
        sessions: Array.isArray(pool.sessions) ? pool.sessions.slice(0, 80) : [],
        runs: Array.isArray(pool.runs) ? pool.runs.slice(0, 80) : []
    };
    const tmp = `${poolFilePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(safePool, null, 2), 'utf8');
    fs.renameSync(tmp, poolFilePath);
    return safePool;
}

function mergeSampleItems(existing = [], incoming = []) {
    const map = new Map();
    for (const s of [...existing, ...incoming]) {
        if (!s || (!s.id && !s.thumbUrl)) continue;
        const k = String(s.id || s.thumbUrl);
        if (!map.has(k)) map.set(k, s);
    }
    return [...map.values()].slice(0, 6);
}

function mergeSampleMedia(existing = [], incoming = []) {
    const map = new Map();
    for (const m of [...(Array.isArray(incoming) ? incoming : []), ...(Array.isArray(existing) ? existing : [])]) {
        if (!m || (!m.shortcode && !m.id && !m.url)) continue;
        const k = String(m.shortcode || m.id || m.url);
        if (!map.has(k)) map.set(k, m);
    }
    return [...map.values()].slice(0, 6);
}

function computeSessionKey(runMeta = {}) {
    if (!runMeta || typeof runMeta !== 'object') return '';
    if (runMeta.sessionKey) return String(runMeta.sessionKey).trim().toLowerCase();
    const eng = String(runMeta.engine || '').trim().toLowerCase();

    if (eng === 'suggest_snowball') {
        let seeds = Array.isArray(runMeta.seeds)
            ? runMeta.seeds.map(normalizeHandle).filter(Boolean)
            : [];
        if (seeds.length === 0) {
            const hay = `${runMeta.querySummary || ''} ${runMeta.label || ''} ${runMeta.sessionTitle || ''}`;
            const matches = hay.match(/@([a-zA-Z0-9._]{2,30})/g) || [];
            seeds = matches.map(m => normalizeHandle(m)).filter(Boolean);
        }
        seeds = [...new Set(seeds)].sort();
        return seeds.length > 0 ? `suggest_snowball:${seeds.join(',')}` : '';
    }

    if (eng === 'collection_miner') {
        const parts = Array.isArray(runMeta.sessionKeyParts)
            ? runMeta.sessionKeyParts.map(s => String(s || '').trim().toLowerCase()).filter(Boolean).sort()
            : [];
        const key = parts.length > 0
            ? parts.join(',')
            : String(runMeta.querySummary || runMeta.label || '').trim().toLowerCase().replace(/\s+/g, ' ');
        return key ? `collection_miner:${key}` : '';
    }

    if (eng === 'niche_geo' || eng === 'clip_visual') {
        const parts = Array.isArray(runMeta.sessionKeyParts)
            ? runMeta.sessionKeyParts.map(s => String(s || '').trim().toLowerCase()).filter(Boolean)
            : [];
        const key = parts.length > 0
            ? parts.join(':')
            : String(runMeta.querySummary || runMeta.label || '').trim().toLowerCase().replace(/\s+/g, ' ');
        return key ? `${eng}:${key}` : '';
    }

    return '';
}

function computeSessionKeyFromSession(sess = {}) {
    if (!sess || sess.id === 'sess_initial') return '';
    if (sess.sessionKey) return String(sess.sessionKey).trim().toLowerCase();
    return computeSessionKey({
        engine: sess.engine || '',
        label: sess.title || '',
        querySummary: sess.querySummary || ''
    });
}

function formatSessionTitleWithCount(rawTitle = '', count = 0) {
    const base = String(rawTitle || 'Fetch').trim();
    if (/\(\d+\)\s*$/.test(base)) {
        return base.replace(/\(\d+\)\s*$/, `(${count})`).slice(0, 80);
    }
    return `${base} (${count})`.slice(0, 80);
}

/**
 * Upsert discovered leads into `data/lead_hunter_pool.json` cleanly, deduplicating by handle
 * and merging into any existing matching fetch Session so repeat searches don't spam sessions.
 */
function upsertLeadsToPool(incomingLeads = [], runMeta = null, options = {}) {
    const poolFile = options.poolFile || _deps.poolFile || DEFAULT_POOL_FILE;
    const pool = loadPool(poolFile);
    const crmSet = getAllCrmHandlesSet();
    const map = new Map(pool.leads.map(l => [normalizeHandle(l.username), l]));

    let addedCount = 0;
    let updatedCount = 0;
    const touchedHandles = [];

    for (const rawLead of incomingLeads) {
        const username = normalizeHandle(rawLead.username);
        if (!username) continue;
        const prev = map.get(username) || {};

        const bioText = rawLead.bio !== undefined ? String(rawLead.bio || '') : String(prev.bio || '');
        const contacts = extractCleanContactsFromText(`${bioText} ${rawLead.externalUrl || ''} ${rawLead.website || ''}`, rawLead.countryHint || prev.countryCode || '');

        const cleanEmail = sanitizeEmail(rawLead.email || rawLead.publicEmail || '') || prev.email || contacts.emails[0] || '';
        const cleanWa = sanitizePhone(rawLead.whatsapp || rawLead.whatsappNumber || '', rawLead.countryHint || prev.countryCode || '') || prev.whatsapp || contacts.whatsapp[0] || '';
        const cleanPhone = sanitizePhone(rawLead.phone || rawLead.publicPhone || '', rawLead.countryHint || prev.countryCode || '') || cleanWa || prev.phone || contacts.phones[0] || '';
        const cleanWeb = normalizeWebsite(rawLead.website || rawLead.externalUrl || '') || prev.website || contacts.websites[0] || '';

        const mergedFollowers = Number(rawLead.followers) > 0 ? Number(rawLead.followers) : Number(prev.followers || 0);
        const mergedFollowing = Number(rawLead.following) > 0 ? Number(rawLead.following) : Number(prev.following || 0);
        const mergedPostsCount = Number(rawLead.postsCount) > 0 ? Number(rawLead.postsCount) : Number(prev.postsCount || 0);
        const mergedMedia = mergeSampleMedia(prev.sampleMedia, rawLead.sampleMedia);

        const combined = {
            ...prev,
            ...rawLead,
            username,
            fullName: String(rawLead.fullName || prev.fullName || username).trim(),
            bio: bioText,
            followers: mergedFollowers,
            following: mergedFollowing,
            postsCount: mergedPostsCount,
            followersVerified: mergedFollowers > 0 || Boolean(rawLead.followersVerified || prev.followersVerified),
            categoryName: rawLead.categoryName || prev.categoryName || '',
            isBusiness: Boolean(rawLead.isBusiness || prev.isBusiness),
            city: rawLead.city || prev.city || '',
            email: cleanEmail,
            phone: cleanPhone,
            whatsapp: cleanWa || (cleanPhone && rawLead.hasWhatsapp ? cleanPhone : prev.whatsapp || ''),
            website: cleanWeb,
            bioLinks: Array.isArray(rawLead.bioLinks) && rawLead.bioLinks.length ? rawLead.bioLinks : (prev.bioLinks || []),
            avatarUrl: rawLead.avatarUrl || prev.avatarUrl || '',
            localAvatarUrl: rawLead.localAvatarUrl || prev.localAvatarUrl || '',
            sampleMedia: mergedMedia,
            avgViews: Number(rawLead.avgViews || prev.avgViews || 0),
            avgLikes: Number(rawLead.avgLikes || prev.avgLikes || 0),
            sampleItems: mergeSampleItems(prev.sampleItems, rawLead.sampleItems),
            collections: [...new Set([...(prev.collections || []), ...(rawLead.collections || [])])].slice(0, 10),
            discoveredFrom: rawLead.discoveredFrom || prev.discoveredFrom || (runMeta && runMeta.label) || 'Lead Hunter',
            sourceEngine: rawLead.sourceEngine || prev.sourceEngine || (runMeta && runMeta.engine) || 'manual',
            leadSource: rawLead.leadSource || prev.leadSource || 'hunter',
            suggestedFrom: [...new Set([...(prev.suggestedFrom || []), ...(rawLead.suggestedFrom || (rawLead.seedUsername ? [rawLead.seedUsername] : []))])].slice(0, 8),
            taggedInItems: [...new Set([...(prev.taggedInItems || []), ...(rawLead.taggedInItems || [])])].slice(0, 8),
            savedHits: Math.max(Number(prev.savedHits || 0), Number(rawLead.savedHits || 0)),
            inCrm: crmSet.has(username) || Boolean(prev.inCrm),
            selected: rawLead.selected !== undefined ? Boolean(rawLead.selected) : (prev.selected !== undefined ? prev.selected : false),
            discoveredAt: prev.discoveredAt || new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };

        const scored = scoreLeadAndBuildPitch(combined, options.voxoOffer || 'ai_lookbook');
        combined.fitScore = scored.fitScore;
        combined.aiPitch = combined.customPitch || scored.aiPitch;
        combined.countryCode = rawLead.countryCodeOverride || scored.countryCode;
        combined.countryLabel = rawLead.countryLabelOverride || scored.countryLabel;
        combined.language = scored.language;
        combined.brandType = rawLead.brandTypeOverride || scored.brandType;

        if (!map.has(username)) addedCount++;
        else updatedCount++;
        map.set(username, combined);
        touchedHandles.push(username);
    }

    pool.leads = [...map.values()].sort((a, b) => {
        if (Boolean(b.isStarred) !== Boolean(a.isStarred)) return b.isStarred ? 1 : -1;
        return (b.fitScore || 0) - (a.fitScore || 0);
    });

    let createdSession = null;
    let mergedIntoExistingSession = false;
    const uniqueTouched = [...new Set(touchedHandles)];
    if (runMeta) {
        if (runMeta.createSession !== false && uniqueTouched.length > 0) {
            const sKey = computeSessionKey(runMeta);
            const matchIdx = (sKey && runMeta.forceNewSession !== true)
                ? (pool.sessions || []).findIndex(s => s && s.id !== 'sess_initial' && computeSessionKeyFromSession(s) === sKey)
                : -1;

            if (matchIdx >= 0) {
                const existing = pool.sessions[matchIdx];
                const mergedUsers = [...new Set([
                    ...uniqueTouched,
                    ...(Array.isArray(existing.usernames) ? existing.usernames.map(normalizeHandle).filter(Boolean) : [])
                ])];
                existing.usernames = mergedUsers;
                existing.sessionKey = sKey;
                existing.updatedAt = new Date().toISOString();
                if (runMeta.querySummary) existing.querySummary = String(runMeta.querySummary).slice(0, 120);
                existing.title = formatSessionTitleWithCount(existing.title || runMeta.sessionTitle || runMeta.label, mergedUsers.length);
                pool.sessions.splice(matchIdx, 1);
                pool.sessions.unshift(existing);
                createdSession = existing;
                mergedIntoExistingSession = true;
            } else {
                createdSession = {
                    id: `sess_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                    title: String(runMeta.sessionTitle || runMeta.label || `Fetch (${uniqueTouched.length})`).slice(0, 80),
                    engine: runMeta.engine || 'manual',
                    sessionKey: sKey || '',
                    querySummary: String(runMeta.querySummary || runMeta.label || '').slice(0, 120),
                    createdAt: new Date().toISOString(),
                    usernames: uniqueTouched
                };
                pool.sessions.unshift(createdSession);
            }
        }
        pool.runs.unshift({
            id: `run_${Date.now()}`,
            sessionId: createdSession ? createdSession.id : '',
            mergedIntoExistingSession,
            timestamp: new Date().toISOString(),
            addedCount,
            updatedCount,
            ...runMeta
        });
    }
    savePool(pool, poolFile);
    return {
        addedCount,
        updatedCount,
        totalPool: pool.leads.length,
        touchedHandles: uniqueTouched,
        sessionId: createdSession ? createdSession.id : '',
        session: createdSession,
        mergedIntoExistingSession
    };
}

function mergeDuplicateSessions(options = {}) {
    const poolFile = options.poolFile || _deps.poolFile || DEFAULT_POOL_FILE;
    const pool = loadPool(poolFile);
    const sessions = Array.isArray(pool.sessions) ? pool.sessions : [];

    const byKey = new Map();
    const order = [];
    for (const s of sessions) {
        if (!s || !s.id) continue;
        const k = computeSessionKeyFromSession(s);
        if (!k) {
            order.push({ single: s });
            continue;
        }
        if (!byKey.has(k)) {
            const grp = { key: k, list: [] };
            byKey.set(k, grp);
            order.push(grp);
        }
        byKey.get(k).list.push(s);
    }

    let mergedGroups = 0;
    let removedSessions = 0;
    const nextSessions = [];

    for (const entry of order) {
        if (entry.single) {
            nextSessions.push(entry.single);
            continue;
        }
        const list = entry.list;
        if (list.length <= 1) {
            const s = list[0];
            if (!s.sessionKey) s.sessionKey = entry.key;
            nextSessions.push(s);
            continue;
        }

        // Keep newest session as primary, merge all unique usernames in order
        list.sort((a, b) => new Date(b.updatedAt || b.createdAt || 0).getTime() - new Date(a.updatedAt || a.createdAt || 0).getTime());
        const primary = { ...list[0] };
        const mergedUsers = [];
        const seen = new Set();
        for (const s of list) {
            for (const rawU of (s.usernames || [])) {
                const u = normalizeHandle(rawU);
                if (u && !seen.has(u)) {
                    seen.add(u);
                    mergedUsers.push(u);
                }
            }
        }
        primary.usernames = mergedUsers;
        primary.sessionKey = entry.key;
        primary.updatedAt = new Date().toISOString();
        primary.title = formatSessionTitleWithCount(primary.title || 'Merged Session', mergedUsers.length);
        nextSessions.push(primary);
        mergedGroups++;
        removedSessions += (list.length - 1);
    }

    pool.sessions = nextSessions;
    savePool(pool, poolFile);
    return {
        success: true,
        mergedGroups,
        removedSessions,
        sessions: buildSessionsSummary(pool)
    };
}

function filterPoolLeads(leads = [], filters = {}) {
    const q = String(filters.search || '').trim().toLowerCase();
    const sourceEngine = String(filters.sourceEngine || '').trim();
    const country = String(filters.country || '').trim().toUpperCase();
    const language = String(filters.language || '').trim().toLowerCase();
    const brandType = String(filters.brandType || '').trim().toLowerCase();
    const minFollowers = Number(filters.minFollowers || 0);
    const maxFollowers = Number(filters.maxFollowers || 0);
    const minFitScore = Number(filters.minFitScore || 0);
    const hasContact = Boolean(filters.hasContact);
    const selectedOnly = Boolean(filters.selectedOnly);
    const hideInCrm = Boolean(filters.hideInCrm);
    const mediaFilter = String(filters.mediaFilter || 'all').trim().toLowerCase();

    return leads.filter((l) => {
        if (selectedOnly && !l.selected) return false;
        if (hideInCrm && l.inCrm) return false;
        const mLen = Array.isArray(l.sampleMedia) ? l.sampleMedia.length : 0;
        if (mediaFilter === 'has_media' && mLen === 0) return false;
        if (mediaFilter === 'has_3_media' && mLen < 3) return false;
        if (mediaFilter === 'missing_media' && mLen > 0) return false;
        if (sourceEngine && sourceEngine !== 'all' && l.sourceEngine !== sourceEngine) return false;
        if (country && country !== 'ALL' && String(l.countryCode || '').toUpperCase() !== country) return false;
        if (language && language !== 'all' && String(l.language || '').toLowerCase() !== language) return false;
        if (brandType && brandType !== 'all' && String(l.brandType || '').toLowerCase() !== brandType) return false;
        if (minFitScore > 0 && Number(l.fitScore || 0) < minFitScore) return false;
        if (hasContact && !l.email && !l.phone && !l.whatsapp && !l.website) return false;

        const followers = Number(l.followers || 0);
        if (minFollowers > 0 && followers > 0 && followers < minFollowers) return false;
        if (maxFollowers > 0 && followers > maxFollowers) return false;

        if (q) {
            const hay = `${l.username} ${l.fullName} ${l.bio} ${l.countryLabel} ${l.discoveredFrom} ${(l.collections || []).join(' ')} ${l.website} ${l.email}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });
}

function buildSessionsSummary(pool) {
    const byUser = new Map(pool.leads.map(l => [normalizeHandle(l.username), l]));
    return (pool.sessions || []).map(sess => {
        const members = (sess.usernames || []).map(u => byUser.get(normalizeHandle(u))).filter(Boolean);
        return {
            id: sess.id,
            title: sess.title,
            engine: sess.engine || 'manual',
            querySummary: sess.querySummary || '',
            createdAt: sess.createdAt,
            usernames: members.map(m => m.username),
            count: members.length,
            contactableCount: members.filter(m => m.email || m.phone || m.whatsapp).length
        };
    }).filter(s => s.count > 0 || s.id === 'sess_initial');
}

function listSessions(options = {}) {
    const pool = loadPool(options.poolFile || _deps.poolFile || DEFAULT_POOL_FILE);
    return buildSessionsSummary(pool);
}

function renameSession(sessionId, newTitle, options = {}) {
    const poolFile = options.poolFile || _deps.poolFile || DEFAULT_POOL_FILE;
    const pool = loadPool(poolFile);
    const title = String(newTitle || '').trim().slice(0, 80);
    if (!title) return { success: false, error: 'Session title cannot be empty.' };
    const sess = (pool.sessions || []).find(s => s.id === sessionId);
    if (!sess) return { success: false, error: 'Session not found.' };
    sess.title = title;
    savePool(pool, poolFile);
    return { success: true, session: sess, sessions: buildSessionsSummary(pool) };
}

function deleteSession(sessionId, deleteOrphanLeads = false, options = {}) {
    const poolFile = options.poolFile || _deps.poolFile || DEFAULT_POOL_FILE;
    const pool = loadPool(poolFile);
    const idx = (pool.sessions || []).findIndex(s => s.id === sessionId);
    if (idx === -1) return { success: false, error: 'Session not found.' };
    const [removedSess] = pool.sessions.splice(idx, 1);

    let removedLeads = 0;
    if (deleteOrphanLeads && removedSess) {
        const keptUsers = new Set();
        for (const s of pool.sessions) {
            for (const u of (s.usernames || [])) keptUsers.add(normalizeHandle(u));
        }
        const before = pool.leads.length;
        pool.leads = pool.leads.filter(l => keptUsers.has(normalizeHandle(l.username)));
        removedLeads = before - pool.leads.length;
    }
    savePool(pool, poolFile);
    return { success: true, removedSessionId: sessionId, removedLeads, sessions: buildSessionsSummary(pool) };
}

function getPool(filters = {}, options = {}) {
    const pool = loadPool(options.poolFile || _deps.poolFile || DEFAULT_POOL_FILE);
    const crmSet = getAllCrmHandlesSet();
    let synced = pool.leads
        .map(l => ({ ...l, inCrm: crmSet.has(normalizeHandle(l.username)) }));

    const sessionId = String(filters.sessionId || 'all').trim();
    if (sessionId && sessionId !== 'all') {
        const sess = (pool.sessions || []).find(s => s.id === sessionId);
        if (sess) {
            const allow = new Set((sess.usernames || []).map(normalizeHandle).filter(Boolean));
            synced = synced.filter(l => allow.has(normalizeHandle(l.username)));
        }
    }

    const sortBy = String(filters.sortBy || 'fit').trim().toLowerCase();
    synced.sort((a, b) => {
        if (sortBy === 'followers_asc') {
            const af = Number(a.followers || 0);
            const bf = Number(b.followers || 0);
            if ((af > 0) !== (bf > 0)) return af > 0 ? -1 : 1;
            if (af !== bf) return af - bf;
            return (b.fitScore || 0) - (a.fitScore || 0);
        }
        if (sortBy === 'followers_desc') {
            return (Number(b.followers || 0) - Number(a.followers || 0)) || ((b.fitScore || 0) - (a.fitScore || 0));
        }
        if (sortBy === 'media_desc') {
            const am = Array.isArray(a.sampleMedia) ? a.sampleMedia.length : 0;
            const bm = Array.isArray(b.sampleMedia) ? b.sampleMedia.length : 0;
            return (bm - am) || ((b.fitScore || 0) - (a.fitScore || 0));
        }
        if (sortBy === 'newest') {
            return (new Date(b.discoveredAt || 0).getTime() - new Date(a.discoveredAt || 0).getTime()) || ((b.fitScore || 0) - (a.fitScore || 0));
        }
        if (Boolean(b.isStarred) !== Boolean(a.isStarred)) return b.isStarred ? 1 : -1;
        return (b.fitScore || 0) - (a.fitScore || 0);
    });

    const sessKeyCounts = new Map();
    for (const s of (pool.sessions || [])) {
        const k = computeSessionKeyFromSession(s);
        if (!k) continue;
        sessKeyCounts.set(k, (sessKeyCounts.get(k) || 0) + 1);
    }
    let duplicateSessionsCount = 0;
    for (const c of sessKeyCounts.values()) {
        if (c > 1) duplicateSessionsCount += (c - 1);
    }

    const filtered = filterPoolLeads(synced, filters);
    return {
        leads: filtered,
        totalPool: pool.leads.length,
        sessionLeadsCount: synced.length,
        activeSessionId: sessionId,
        sessions: buildSessionsSummary(pool),
        duplicateSessionsCount,
        selectedCount: synced.filter(l => l.selected).length,
        contactableCount: synced.filter(l => l.email || l.phone || l.whatsapp).length,
        runs: pool.runs || []
    };
}

function updatePoolSelection(usernames = [], selected = true, options = {}) {
    const poolFile = options.poolFile || _deps.poolFile || DEFAULT_POOL_FILE;
    const pool = loadPool(poolFile);
    const targetSet = usernames === 'ALL' ? null : new Set((Array.isArray(usernames) ? usernames : [usernames]).map(normalizeHandle).filter(Boolean));

    let changed = 0;
    pool.leads = pool.leads.map((l) => {
        if (targetSet === null || targetSet.has(normalizeHandle(l.username))) {
            changed++;
            return { ...l, selected: Boolean(selected) };
        }
        return l;
    });
    savePool(pool, poolFile);
    return { changed, selectedCount: pool.leads.filter(l => l.selected).length, totalPool: pool.leads.length };
}

function clearPool(mode = 'unselected', usernames = [], options = {}) {
    const poolFile = options.poolFile || _deps.poolFile || DEFAULT_POOL_FILE;
    const pool = loadPool(poolFile);
    const before = pool.leads.length;

    let keepPred = (l) => Boolean(l.selected);
    if (mode === 'all') {
        keepPred = () => false;
    } else if (mode === 'selected') {
        keepPred = (l) => !l.selected;
    } else if (mode === 'list' && Array.isArray(usernames)) {
        const rmSet = new Set(usernames.map(normalizeHandle).filter(Boolean));
        keepPred = (l) => !rmSet.has(normalizeHandle(l.username));
    } else if (mode === 'empty_or_private') {
        keepPred = (l) => {
            if (l.isPrivate) return false;
            const hasFollowers = Number(l.followers || 0) > 0;
            const hasBio = Boolean(String(l.bio || '').trim());
            const hasContact = Boolean(l.email || l.phone || l.whatsapp || l.website);
            const hasMedia = Array.isArray(l.sampleMedia) && l.sampleMedia.length > 0;
            return hasFollowers || hasBio || hasContact || hasMedia;
        };
    }

    const removedLeads = pool.leads.filter(l => !keepPred(l));
    const removedSet = new Set(removedLeads.map(l => normalizeHandle(l.username)).filter(Boolean));

    const removedSessionLinks = [];
    if (removedSet.size > 0) {
        for (const s of (pool.sessions || [])) {
            const matched = (s.usernames || []).filter(u => removedSet.has(normalizeHandle(u)));
            if (matched.length > 0) {
                removedSessionLinks.push({ sessionId: s.id, title: s.title, usernames: matched });
            }
        }
    }

    if (mode === 'all') {
        pool.leads = [];
        pool.sessions = [];
    } else {
        pool.leads = pool.leads.filter(keepPred);
        const aliveSet = new Set(pool.leads.map(l => normalizeHandle(l.username)));
        pool.sessions = (pool.sessions || []).map(s => ({
            ...s,
            usernames: (s.usernames || []).filter(u => aliveSet.has(normalizeHandle(u)))
        })).filter(s => s.usernames.length > 0 || s.id === 'sess_initial');
    }

    savePool(pool, poolFile);
    return {
        removed: before - pool.leads.length,
        remaining: pool.leads.length,
        removedLeads,
        removedSessionLinks
    };
}

function restoreLeadsToPool(leadsToRestore = [], sessionLinks = [], options = {}) {
    if (!Array.isArray(leadsToRestore) || leadsToRestore.length === 0) {
        return { success: false, error: 'Missing leads array to restore.' };
    }
    const poolFile = options.poolFile || _deps.poolFile || DEFAULT_POOL_FILE;
    const pool = loadPool(poolFile);
    const existingMap = new Map(pool.leads.map(l => [normalizeHandle(l.username), l]));

    let restoredCount = 0;
    const restoredHandles = [];
    for (const raw of leadsToRestore) {
        const u = normalizeHandle(raw && raw.username);
        if (!u) continue;
        if (!existingMap.has(u)) {
            existingMap.set(u, { ...raw, username: u });
            restoredCount++;
        }
        restoredHandles.push(u);
    }

    if (restoredHandles.length === 0) {
        return { success: false, error: 'No valid lead usernames found to restore.' };
    }

    pool.leads = [...existingMap.values()].sort((a, b) => {
        if (Boolean(b.isStarred) !== Boolean(a.isStarred)) return b.isStarred ? 1 : -1;
        return (b.fitScore || 0) - (a.fitScore || 0);
    });

    const sessionsById = new Map((pool.sessions || []).map(s => [s.id, s]));
    const linkedHandles = new Set();
    for (const link of (Array.isArray(sessionLinks) ? sessionLinks : [])) {
        if (!link || !link.sessionId || !Array.isArray(link.usernames)) continue;
        const sess = sessionsById.get(link.sessionId);
        if (sess) {
            const set = new Set([...(sess.usernames || []).map(normalizeHandle).filter(Boolean), ...link.usernames.map(normalizeHandle).filter(Boolean)]);
            sess.usernames = [...set];
            sess.title = formatSessionTitleWithCount(sess.title, sess.usernames.length);
            for (const u of link.usernames) linkedHandles.add(normalizeHandle(u));
        }
    }

    const orphanHandles = restoredHandles.filter(u => !linkedHandles.has(u));
    if (orphanHandles.length > 0 && pool.sessions.length > 0) {
        const targetSess = pool.sessions.find(s => s.id === 'sess_restored') || pool.sessions[0];
        if (targetSess) {
            const set = new Set([...(targetSess.usernames || []).map(normalizeHandle).filter(Boolean), ...orphanHandles]);
            targetSess.usernames = [...set];
            targetSess.title = formatSessionTitleWithCount(targetSess.title, targetSess.usernames.length);
        }
    }

    savePool(pool, poolFile);
    return {
        success: true,
        restoredCount,
        totalPool: pool.leads.length,
        sessions: buildSessionsSummary(pool)
    };
}

/**
 * Download and permanently cache any remote avatar or post thumbnail into `thumbnails/`
 * so Instagram CDN expiry / hotlink 403s never break cards or exports.
 */
function cacheImageToDisk(remoteUrl, fileStem) {
    return new Promise((resolve) => {
        if (!remoteUrl || !isSafeExternalHttpUrl(remoteUrl)) return resolve('');
        const safeStem = String(fileStem || '').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 72);
        if (!safeStem) return resolve('');

        const thumbsDir = _deps.thumbnailsDir || DEFAULT_THUMBS_DIR;
        ensureDir(thumbsDir);
        const destPath = path.join(thumbsDir, `${safeStem}.jpg`);
        try {
            if (fs.existsSync(destPath) && fs.statSync(destPath).size > 400) {
                return resolve(`/thumbnails/${safeStem}.jpg`);
            }
        } catch (_) {}

        let finished = false;
        let activeReq = null;
        let hardTimer = null;
        const done = (val) => {
            if (finished) return;
            finished = true;
            if (hardTimer) {
                clearTimeout(hardTimer);
                hardTimer = null;
            }
            resolve(val);
        };
        hardTimer = setTimeout(() => {
            try { activeReq && activeReq.destroy(); } catch (_) {}
            done('');
        }, 10000);

        const fetchWithRedirects = (urlStr, redirectsLeft = 3) => {
            if (!isSafeExternalHttpUrl(urlStr)) return done('');
            const transport = urlStr.startsWith('https:') ? https : http;
            try {
                const req = transport.get(urlStr, {
                    timeout: 8000,
                    headers: {
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
                        'Referer': 'https://www.instagram.com/',
                        'Accept': 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8'
                    }
                }, (res) => {
                    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirectsLeft > 0) {
                        res.resume();
                        try {
                            return fetchWithRedirects(new URL(res.headers.location, urlStr).href, redirectsLeft - 1);
                        } catch (_) {
                            return done('');
                        }
                    }
                    if (res.statusCode < 200 || res.statusCode >= 300) {
                        res.resume();
                        return done('');
                    }
                    const chunks = [];
                    let bytes = 0;
                    const maxBytes = 2 * 1024 * 1024;
                    res.on('data', (chunk) => {
                        if (finished) return;
                        bytes += chunk.length;
                        if (bytes <= maxBytes) {
                            chunks.push(chunk);
                        } else {
                            done('');
                            try { res.destroy(); } catch (_) {}
                        }
                    });
                    res.on('end', () => {
                        if (finished) return;
                        const buf = Buffer.concat(chunks);
                        if (buf.length < 400) return done('');
                        try {
                            fs.writeFileSync(destPath, buf);
                            done(`/thumbnails/${safeStem}.jpg`);
                        } catch (_) {
                            done('');
                        }
                    });
                    res.on('error', () => done(''));
                    res.on('close', () => {
                        if (!finished) done('');
                    });
                });
                activeReq = req;
                req.on('timeout', () => {
                    try { req.destroy(); } catch (_) {}
                    done('');
                });
                req.on('error', () => done(''));
            } catch (_) {
                done('');
            }
        };

        fetchWithRedirects(remoteUrl, 3);
    });
}

/**
 * Pick 2 Reels + 1 Post/Carousel from Instagram timeline/felix/mobile edges (or already-normalized media),
 * with bidirectional backfill to 3 items when an account lacks either reels or posts/carousels.
 */
function extractTwoReelsAndOnePost(timelineEdges = [], felixEdges = [], username = '') {
    const rawNodes = [];
    const seenSc = new Set();
    const combined = [...(Array.isArray(timelineEdges) ? timelineEdges : []), ...(Array.isArray(felixEdges) ? felixEdges : [])];

    for (const edge of combined) {
        const node = edge && (edge.node || edge);
        if (!node) continue;
        const sc = String(node.shortcode || node.code || node.pk || node.id || '').trim();
        if (!sc || seenSc.has(sc)) continue;
        seenSc.add(sc);

        const preType = String(node.mediaType || '').toLowerCase();
        const isVideo = preType === 'reel' || Boolean(
            node.is_video ||
            node.media_type === 2 ||
            node.product_type === 'clips' ||
            node.product_type === 'igtv' ||
            node.video_url ||
            (Array.isArray(node.video_versions) && node.video_versions.length > 0)
        );
        const sidecarChildren = node.edge_sidecar_to_children?.edges || node.carousel_media || [];
        const isCarousel = !isVideo && (
            preType === 'carousel' ||
            Boolean(node.__typename === 'GraphSidecar' || node.media_type === 8 || sidecarChildren.length > 1)
        );
        const mediaType = isVideo ? 'reel' : (isCarousel ? 'carousel' : 'post');
        const slideCount = isCarousel
            ? Math.max(2, Number(node.slideCount || sidecarChildren.length || 2))
            : 1;

        const firstChild = sidecarChildren[0] && (sidecarChildren[0].node || sidecarChildren[0]);
        const thumbUrl = node.thumbUrl ||
            node.thumbnail_src ||
            node.display_url ||
            node.image_versions2?.candidates?.[0]?.url ||
            firstChild?.thumbnail_src ||
            firstChild?.display_url ||
            firstChild?.image_versions2?.candidates?.[0]?.url ||
            '';
        const videoUrl = node.videoUrl || node.video_url || node.video_versions?.[0]?.url || '';
        const likes = Number(node.likes ?? (node.edge_media_preview_like?.count || node.edge_liked_by?.count || node.like_count || 0));
        const views = Number(node.views ?? (node.video_view_count || node.play_count || node.view_count || 0));
        const comments = Number(node.comments ?? (node.comment_count || node.edge_media_to_comment?.count || 0));
        const captionEdge = node.edge_media_to_caption?.edges?.[0]?.node?.text;
        const captionText = captionEdge || (node.caption && typeof node.caption === 'object' ? node.caption.text : node.caption) || '';
        const tsSec = node.taken_at_timestamp || node.taken_at || 0;
        const permalink = node.url || (node.shortcode || node.code
            ? `https://www.instagram.com/${isVideo ? 'reel' : 'p'}/${node.shortcode || node.code}/`
            : `https://www.instagram.com/${username || ''}/`);

        rawNodes.push({
            id: String(node.id || node.pk || sc),
            shortcode: sc,
            mediaType,
            slideCount,
            url: permalink,
            thumbUrl,
            localThumbUrl: node.localThumbUrl || '',
            videoUrl,
            likes,
            views,
            comments,
            caption: String(captionText || '').slice(0, 260),
            takenAt: node.takenAt || (tsSec ? new Date(Number(tsSec) * 1000).toISOString() : '')
        });
    }

    const reels = rawNodes.filter(n => n.mediaType === 'reel');
    const nonReels = rawNodes
        .filter(n => n.mediaType !== 'reel')
        .sort((a, b) => (Boolean(b.thumbUrl) - Boolean(a.thumbUrl)) || (b.mediaType === 'carousel' ? 1 : 0) - (a.mediaType === 'carousel' ? 1 : 0));

    const picked = [];
    const usedSc = new Set();
    const pushItem = (item) => {
        if (!item || usedSc.has(item.shortcode)) return false;
        picked.push(item);
        usedSc.add(item.shortcode);
        return true;
    };

    // Step A: Prefer 2 Reels
    for (const r of reels.slice(0, 2)) pushItem(r);
    // Step B: Prefer 1 Post or Carousel
    if (nonReels.length > 0) pushItem(nonReels[0]);
    // Step C: Bidirectional backfill to 3 (fill missing reels with posts/carousels, or missing post with 3rd reel)
    for (const p of nonReels) {
        if (picked.length >= 3) break;
        pushItem(p);
    }
    for (const r of reels) {
        if (picked.length >= 3) break;
        pushItem(r);
    }
    for (const item of rawNodes) {
        if (picked.length >= 3) break;
        pushItem(item);
    }

    const avgLikes = rawNodes.length
        ? Math.round(rawNodes.reduce((s, n) => s + (n.likes || 0), 0) / rawNodes.length)
        : 0;
    const videoNodes = rawNodes.filter(n => n.views > 0);
    const avgViews = videoNodes.length
        ? Math.round(videoNodes.reduce((s, n) => s + n.views, 0) / videoNodes.length)
        : 0;

    return { sampleMedia: picked, avgLikes, avgViews };
}

/**
 * Fetch FULL CRM-grade Instagram profile + 2 Reels + 1 Post in ONE fast call
 * (`scrapecreators /instagram/profile` primary -> `scrapePublicProfileMeta` -> free `sft`),
 * caching the avatar & sample thumbnails locally on disk and optionally crawling external website for contacts.
 */
async function fetchFullProfileAndMedia(username, options = {}) {
    const handle = normalizeHandle(username);
    if (!handle) return null;

    let best = null;
    if (options.useMonid !== false && options.useScrapeCreators !== false) {
        const scRes = await runMonidEndpoint('scrapecreators', '/instagram/profile', {
            handle
        }, { mode: 'query', waitSeconds: 18, timeoutMs: 24000 });

        const u = scRes.ok && scRes.data && (scRes.data.data?.user || scRes.data.user || (scRes.data.username ? scRes.data : null));
        if (u && (u.username || u.edge_followed_by || u.full_name)) {
            const timelineEdges = u.edge_owner_to_timeline_media?.edges || u.items || u.posts || u.recent_posts || [];
            const felixEdges = u.edge_felix_video_timeline?.edges || u.clips || [];
            const mediaInfo = extractTwoReelsAndOnePost(timelineEdges, felixEdges, handle);

            const bioLinks = (Array.isArray(u.bio_links) ? u.bio_links : [])
                .map(b => normalizeWebsite(typeof b === 'string' ? b : (b && b.url)))
                .filter(Boolean);
            const extUrl = normalizeWebsite(u.external_url || '') || bioLinks[0] || '';

            let city = '';
            try {
                if (u.business_address_json) {
                    const addr = typeof u.business_address_json === 'string' ? JSON.parse(u.business_address_json) : u.business_address_json;
                    city = [addr.city_name, addr.country_code].filter(Boolean).join(', ');
                }
            } catch (_) {}

            const bioText = String(u.biography || '');
            const bioIntel = extractCleanContactsFromText(`${bioText} ${extUrl}`);

            best = {
                username: normalizeHandle(u.username || handle) || handle,
                userId: String(u.id || ''),
                fullName: u.full_name || handle,
                bio: bioText,
                followers: Number(u.edge_followed_by?.count || 0),
                following: Number(u.edge_follow?.count || 0),
                postsCount: Number(u.edge_owner_to_timeline_media?.count || timelineEdges.length || 0),
                isVerified: Boolean(u.is_verified),
                isPrivate: Boolean(u.is_private),
                isBusiness: Boolean(u.is_business_account || u.is_professional_account),
                categoryName: String(u.category_name || ''),
                email: sanitizeEmail(u.business_email || '') || bioIntel.emails[0] || '',
                phone: sanitizePhone(u.business_phone_number || '') || bioIntel.phones[0] || '',
                whatsapp: bioIntel.whatsapp[0] || '',
                website: extUrl,
                bioLinks,
                city,
                avatarUrl: u.profile_pic_url_hd || u.profile_pic_url || '',
                avatarUrlFallback: (u.profile_pic_url && u.profile_pic_url !== (u.profile_pic_url_hd || '')) ? u.profile_pic_url : '',
                sampleMedia: mediaInfo.sampleMedia,
                avgViews: mediaInfo.avgViews,
                avgLikes: mediaInfo.avgLikes,
                relatedProfiles: (u.edge_related_profiles?.edges || []).map(e => e?.node).filter(n => n && n.username),
                followersVerified: Number(u.edge_followed_by?.count || 0) > 0
            };
        }
    }

    // Fast cookie-free Instagram HTML fallback (~350ms), skipped during Monid bulk discovery to prevent IP stalls
    if (!best && !options.skipDirectIgFallback && typeof _deps.scrapePublicProfileMeta === 'function') {
        try {
            const p = await _deps.scrapePublicProfileMeta(handle);
            if (p) {
                best = {
                    username: handle,
                    userId: p.userId || '',
                    fullName: p.fullName || handle,
                    bio: p.bio || '',
                    followers: Number(p.followers || 0),
                    following: Number(p.following || 0),
                    postsCount: Number(p.postsCount || 0),
                    isVerified: Boolean(p.isVerified),
                    isPrivate: Boolean(p.isPrivate),
                    isBusiness: Boolean(p.isBusiness),
                    categoryName: p.categoryName || '',
                    website: normalizeWebsite(p.externalUrl || ''),
                    email: sanitizeEmail(p.publicEmail || ''),
                    phone: sanitizePhone(p.publicPhone || ''),
                    whatsapp: sanitizePhone(p.whatsappNumber || ''),
                    city: p.city || '',
                    avatarUrl: p.hdProfilePicUrl || p.avatarUrl || '',
                    sampleMedia: [],
                    followersVerified: Number(p.followers || 0) > 0
                };
            }
        } catch (_) {}
    }

    // Free Monid sft profile fallback (skipped in bulk discovery when skipSlowSftFallback is true)
    if (!best && options.useMonid !== false && !options.skipSlowSftFallback) {
        const monidRes = await runMonidEndpoint('sft', '/free/instagram/profile', { handle }, { mode: 'input', waitSeconds: 18, timeoutMs: 22000 });
        if (monidRes.ok && monidRes.data) {
            const d = monidRes.data.profile || monidRes.data.data || monidRes.data;
            if (d && (d.handle || d.username || d.followers !== undefined)) {
                best = {
                    username: normalizeHandle(d.handle || d.username || handle) || handle,
                    fullName: d.displayName || d.fullName || d.full_name || handle,
                    bio: d.bio || d.biography || '',
                    followers: Number(d.followers || d.follower_count || 0),
                    following: Number(d.following || d.following_count || 0),
                    postsCount: Number(d.posts || d.postsCount || d.media_count || 0),
                    isVerified: Boolean(d.verified || d.isVerified),
                    isPrivate: Boolean(d.private || d.isPrivate),
                    website: normalizeWebsite(d.externalUrl || d.external_url || ''),
                    avatarUrl: d.avatarUrl || d.profile_pic_url || '',
                    sampleMedia: [],
                    followersVerified: Number(d.followers || d.follower_count || 0) > 0
                };
            }
        }
    }

    if (!best) return null;

    // Automatic fallback fetch for Reels/Posts if primary profile response returned < 3 media on a public active account
    if (!best.isPrivate && options.useMonid !== false && !options.skipExtraMediaFallback
        && (Number(best.postsCount || 0) > 0 || Number(best.followers || 0) > 0)
        && (!Array.isArray(best.sampleMedia) || best.sampleMedia.length < 3)) {
        const extraNodes = [...(Array.isArray(best.sampleMedia) ? best.sampleMedia : [])];
        try {
            const postsRes = await runMonidEndpoint('scrapecreators', '/instagram/user/posts', {
                handle
            }, { mode: 'query', waitSeconds: 12, timeoutMs: 16000 });
            if (postsRes.ok && postsRes.data) {
                const pItems = postsRes.data.items || postsRes.data.data?.items || postsRes.data.posts || postsRes.data.data || [];
                if (Array.isArray(pItems)) extraNodes.push(...pItems);
            }
        } catch (_) {}

        const intermediate = extractTwoReelsAndOnePost(extraNodes, [], handle);
        const curReels = intermediate.sampleMedia.filter(m => m.mediaType === 'reel').length;
        if (intermediate.sampleMedia.length < 3 || curReels === 0) {
            try {
                const reelsRes = await runMonidEndpoint('scrapecreators', '/instagram/user/reels', {
                    handle
                }, { mode: 'query', waitSeconds: 12, timeoutMs: 16000 });
                if (reelsRes.ok && reelsRes.data) {
                    const rItems = reelsRes.data.items || reelsRes.data.reels || reelsRes.data.data?.items || reelsRes.data.data || [];
                    if (Array.isArray(rItems)) {
                        for (const ri of rItems) {
                            const node = ri && (ri.media || ri.node || ri);
                            if (node) extraNodes.push({ ...node, product_type: node.product_type || 'clips' });
                        }
                    }
                }
            } catch (_) {}
        }

        const mergedMediaInfo = extractTwoReelsAndOnePost(extraNodes, [], handle);
        if (mergedMediaInfo.sampleMedia.length > (best.sampleMedia || []).length) {
            best.sampleMedia = mergedMediaInfo.sampleMedia;
            if (!best.avgLikes && mergedMediaInfo.avgLikes) best.avgLikes = mergedMediaInfo.avgLikes;
            if (!best.avgViews && mergedMediaInfo.avgViews) best.avgViews = mergedMediaInfo.avgViews;
        }
    }

    // Cache avatar (with fallback URL) & 2 Reels + 1 Post/Carousel thumbnails locally + optional fast website contact extraction in parallel
    const mediaList = Array.isArray(best.sampleMedia) ? best.sampleMedia : [];
    const cacheBestAvatar = async () => {
        if (best.avatarUrl) {
            const lp = await cacheImageToDisk(best.avatarUrl, `lh_avatar_${handle}`);
            if (lp) { best.localAvatarUrl = lp; return; }
        }
        if (best.avatarUrlFallback) {
            const lp2 = await cacheImageToDisk(best.avatarUrlFallback, `lh_avatar_${handle}`);
            if (lp2) { best.localAvatarUrl = lp2; best.avatarUrl = best.avatarUrlFallback; }
        }
    };
    const tasks = [
        cacheBestAvatar(),
        ...mediaList.map((m) => (
            m && m.thumbUrl
                ? cacheImageToDisk(m.thumbUrl, `lh_media_${handle}_${m.shortcode}`).then(lp => { if (lp) m.localThumbUrl = lp; })
                : Promise.resolve()
        ))
    ];

    if (options.includeWebsiteCrawl && best.website && isSafeExternalHttpUrl(best.website) && (!best.email || !best.whatsapp || !best.storePlatform)) {
        tasks.push(fetchHttpText(best.website, 200 * 1024, 5500, 2).then((page) => {
            if (!page.ok || !page.body) return;
            const html = page.body;
            if (/cdn\.shopify\.com|Shopify\.theme/i.test(html)) best.storePlatform = 'Shopify';
            else if (/woocommerce|wp-content\/plugins\/woocommerce/i.test(html)) best.storePlatform = 'WooCommerce';
            else if (/tildacdn|tilda\.ws/i.test(html)) best.storePlatform = 'Tilda';
            else if (/wixstatic\.com/i.test(html)) best.storePlatform = 'Wix';
            else if (/squarespace\.com/i.test(html)) best.storePlatform = 'Squarespace';
            else best.storePlatform = best.storePlatform || 'Custom Website';

            const geoGuess = detectGeoAndLanguage(best);
            const webContacts = extractCleanContactsFromText(html, geoGuess.countryCode);
            if (!best.email && webContacts.emails[0]) best.email = webContacts.emails[0];
            if (!best.whatsapp && webContacts.whatsapp[0]) best.whatsapp = webContacts.whatsapp[0];
            if (!best.phone && webContacts.phones[0]) best.phone = webContacts.phones[0];
        }).catch(() => {}));
    }

    await Promise.all(tasks);
    return best;
}

const fetchProfileFast = fetchFullProfileAndMedia;

/**
 * ENGINE 1: Lookalike / Suggested Accounts Snowball Engine.
 * Discovers similar accounts around seed handles (e.g. a small UK brand under 2,000 followers),
 * enriches top candidates, filters by follower bracket & geo, and optionally snowballs to depth 2.
 */
async function snowballSuggestedAccounts(params = {}) {
    const rawSeeds = Array.isArray(params.seedUsernames)
        ? params.seedUsernames
        : String(params.seedUsername || '').split(/[\s,;]+/);
    const seeds = [...new Set(rawSeeds.map(normalizeHandle).filter(Boolean))].slice(0, 6);
    if (seeds.length === 0) {
        return { success: false, error: 'Provide at least one valid Instagram username seed.' };
    }

    const minFollowers = Number(params.minFollowers || 0);
    const maxFollowers = Number(params.maxFollowers || 0);
    const countryFilter = String(params.countryFilter || 'ALL').toUpperCase();
    const depth = Math.min(2, Math.max(1, Number(params.depth || 1)));
    const useMonidSuggestions = params.useMonid !== false;
    const enrichTopN = Math.min(30, Math.max(0, Number(params.enrichTopN !== undefined ? params.enrichTopN : 18)));
    const voxoOffer = params.voxoOffer || 'ai_lookbook';

    const discoveredMap = new Map();
    const visitedSeeds = new Set(seeds);
    const sourcesUsed = new Set();
    const warnings = [];

    const addCandidate = (c, parentSeed, hopLevel, viaSource) => {
        const handle = normalizeHandle(c.username || c.handle);
        if (!handle || visitedSeeds.has(handle) || handle === parentSeed) return;
        const prev = discoveredMap.get(handle) || {};
        discoveredMap.set(handle, {
            username: handle,
            userId: c.userId || c.id || prev.userId || '',
            fullName: c.fullName || c.displayName || c.full_name || prev.fullName || handle,
            avatarUrl: c.avatarUrl || c.profile_pic_url || prev.avatarUrl || '',
            isVerified: Boolean(c.isVerified || c.verified || prev.isVerified),
            isPrivate: Boolean(c.isPrivate || c.private || prev.isPrivate),
            bio: c.bio || prev.bio || '',
            followers: Number(c.followers || c.follower_count || prev.followers || 0),
            following: Number(c.following || prev.following || 0),
            postsCount: Number(c.postsCount || prev.postsCount || 0),
            website: normalizeWebsite(c.externalUrl || c.website || prev.website || ''),
            sourceEngine: 'suggest_snowball',
            discoveredFrom: `Suggest Snowball (@${parentSeed}, D${hopLevel})`,
            suggestedFrom: [...new Set([...(prev.suggestedFrom || []), parentSeed])],
            hopLevel: prev.hopLevel ? Math.min(prev.hopLevel, hopLevel) : hopLevel,
            viaSource: prev.viaSource || viaSource,
            countryHint: countryFilter !== 'ALL' ? countryFilter : ''
        });
    };

    const pullSuggestionsFor = async (handle, hopLevel) => {
        visitedSeeds.add(handle);
        let addedForThisHandle = 0;

        // 1) Monid anyapi /instagram.suggested_profiles (real Instagram Suggested Accounts)
        if (useMonidSuggestions) {
            const monidSug = await runMonidEndpoint('anyapi', '/instagram.suggested_profiles', { handle }, { mode: 'input', waitSeconds: 22, timeoutMs: 32000 });
            const list = monidSug.ok && monidSug.data && (monidSug.data.data?.profiles || monidSug.data.profiles);
            if (Array.isArray(list) && list.length > 0) {
                sourcesUsed.add('monid:anyapi/suggested_profiles');
                for (const p of list) {
                    const before = discoveredMap.size;
                    addCandidate(p, handle, hopLevel, 'monid_anyapi');
                    if (discoveredMap.size > before) addedForThisHandle++;
                }
            } else if (!monidSug.ok && monidSug.error) {
                warnings.push(`anyapi @${handle}: ${monidSug.error}`);
            }
        }

        // 2) Local IG session chaining fallback (if logged-in IG cookies present)
        if (addedForThisHandle === 0 && typeof _deps.scrapeProfileViaServerSession === 'function') {
            try {
                const igRes = await _deps.scrapeProfileViaServerSession(handle);
                if (igRes) {
                    if (Array.isArray(igRes.suggestedAccounts) && igRes.suggestedAccounts.length > 0) {
                        sourcesUsed.add('ig_session_chaining');
                        for (const s of igRes.suggestedAccounts) {
                            const before = discoveredMap.size;
                            addCandidate(s, handle, hopLevel, 'ig_chaining');
                            if (discoveredMap.size > before) addedForThisHandle++;
                        }
                    }
                    const bioContacts = extractCleanContactsFromText(igRes.bio || '');
                    for (const m of bioContacts.mentions) {
                        addCandidate({ username: m, bio: `Mentioned in @${handle} bio` }, handle, hopLevel, 'bio_mention');
                    }
                }
            } catch (_) {}
        }

        // 3) Free web fallback ONLY if BOTH real IG suggestion sources returned 0 results
        if (addedForThisHandle === 0 && useMonidSuggestions) {
            const locationMap = { GB: 'GB', UK: 'GB', US: 'US', RU: 'RU', AE: 'AE', EG: 'EG' };
            const searchRes = await runMonidEndpoint('tinyfish', '/free/search', {
                query: `${handle.replace(/[._]/g, ' ')} instagram brand`,
                include_domains: 'instagram.com',
                ...(locationMap[countryFilter] ? { location: locationMap[countryFilter] } : {})
            }, { mode: 'query', waitSeconds: 18, timeoutMs: 25000 });
            const items = extractWebSearchItems(searchRes.data);
            if (items.length > 0) {
                sourcesUsed.add('monid:tinyfish/free/search');
                for (const item of items) {
                    const h = normalizeHandle(item.url);
                    if (h && !visitedSeeds.has(h)) {
                        addCandidate({
                            username: h,
                            fullName: String(item.title || h).replace(/\(@[^)]+\).*$/i, '').slice(0, 60).trim(),
                            bio: item.snippet || ''
                        }, handle, hopLevel, 'tinyfish_fallback');
                    }
                }
            }
        }
    };

    for (const s of seeds) {
        await pullSuggestionsFor(s, 1);
    }

    if (depth >= 2 && discoveredMap.size > 0) {
        const hop1Top = [...discoveredMap.values()].filter(c => !c.isPrivate).slice(0, 3);
        await Promise.all(hop1Top.map(h1 => pullSuggestionsFor(h1.username, 2)));
    }

    // Fast follower pre-filter + high-concurrency (10x) full profile & 2 Reels + 1 Post fetch
    const excludeMegaBrands = params.excludeMegaBrands !== false;
    const targetCount = Math.min(35, Math.max(4, Number(params.targetCount || params.enrichTopN || 12)));
    let candidates = [...discoveredMap.values()].filter(c => !excludeMegaBrands || !MEGA_BRAND_EXCLUSIONS.has(c.username));

    const passesFilters = (c) => {
        const f = Number(c.followers || 0);
        if (f > 0) {
            if (minFollowers > 0 && f < minFollowers) return false;
            if (maxFollowers > 0 && f > maxFollowers) return false;
        } else if (params.strictFollowerFilter && (minFollowers > 0 || maxFollowers > 0)) {
            return false;
        }
        if (countryFilter !== 'ALL') {
            const geo = detectGeoAndLanguage(c);
            if (geo.countryCode !== countryFilter && geo.countryCode !== 'GLOBAL') return false;
        }
        return true;
    };

    let enrichedCount = 0;
    let scannedCount = 0;
    const matchedList = [];
    const maxScan = Math.min(candidates.length, Math.max(24, targetCount * 2));
    const deadlineMs = Date.now() + 30000;

    for (let i = 0; i < maxScan && matchedList.length < targetCount && Date.now() < deadlineMs; i += 12) {
        const batch = candidates.slice(i, i + 12);
        await Promise.all(batch.map(async (cand) => {
            scannedCount++;
            const prof = await fetchFullProfileAndMedia(cand.username, {
                useMonid: useMonidSuggestions,
                skipSlowSftFallback: true,
                skipDirectIgFallback: useMonidSuggestions,
                includeWebsiteCrawl: false
            });
            if (prof) {
                enrichedCount++;
                sourcesUsed.add(prof.sampleMedia?.length ? 'monid:scrapecreators/profile+media' : 'profile_enrichment');
                Object.assign(cand, {
                    ...prof,
                    avatarUrl: prof.avatarUrl || cand.avatarUrl,
                    suggestedFrom: cand.suggestedFrom,
                    discoveredFrom: cand.discoveredFrom,
                    sourceEngine: cand.sourceEngine,
                    hopLevel: cand.hopLevel,
                    viaSource: cand.viaSource
                });
            }
            if (!cand.localAvatarUrl && cand.avatarUrl) {
                const cachedAv = await cacheImageToDisk(cand.avatarUrl, `lh_avatar_${cand.username}`).catch(() => '');
                if (cachedAv) cand.localAvatarUrl = cachedAv;
            }
            if (passesFilters(cand)) {
                matchedList.push(cand);
            }
        }));
    }

    const strictlyFiltered = matchedList.slice(0, targetCount);

    // Crawl websites ONLY for final matched winners (fast parallel 4.5s wave)
    await Promise.all(strictlyFiltered.map(async (c) => {
        if (!c.website || !isSafeExternalHttpUrl(c.website) || (c.email && c.whatsapp && c.storePlatform)) return;
        try {
            const page = await fetchHttpText(c.website, 180 * 1024, 4500, 2);
            if (!page.ok || !page.body) return;
            const html = page.body;
            if (/cdn\.shopify\.com|Shopify\.theme/i.test(html)) c.storePlatform = 'Shopify';
            else if (/woocommerce|wp-content\/plugins\/woocommerce/i.test(html)) c.storePlatform = 'WooCommerce';
            else if (/tildacdn|tilda\.ws/i.test(html)) c.storePlatform = 'Tilda';
            else if (/wixstatic\.com/i.test(html)) c.storePlatform = 'Wix';
            else if (/squarespace\.com/i.test(html)) c.storePlatform = 'Squarespace';
            else c.storePlatform = c.storePlatform || 'Custom Website';
            const geoGuess = detectGeoAndLanguage(c);
            const webContacts = extractCleanContactsFromText(html, geoGuess.countryCode);
            if (!c.email && webContacts.emails[0]) c.email = webContacts.emails[0];
            if (!c.whatsapp && webContacts.whatsapp[0]) c.whatsapp = webContacts.whatsapp[0];
            if (!c.phone && webContacts.phones[0]) c.phone = webContacts.phones[0];
        } catch (_) {}
    }));

    const crmSet = getAllCrmHandlesSet();
    const enrichedWithMeta = strictlyFiltered.map(c => {
        const scored = scoreLeadAndBuildPitch(c, voxoOffer);
        return {
            ...c,
            ...scored,
            inCrm: crmSet.has(c.username)
        };
    }).sort((a, b) => b.fitScore - a.fitScore);

    let upsertResult = { addedCount: 0, updatedCount: 0, totalPool: 0, sessionId: '', session: null };
    if (params.autoStage !== false && enrichedWithMeta.length > 0) {
        upsertResult = upsertLeadsToPool(enrichedWithMeta, {
            engine: 'suggest_snowball',
            seeds,
            label: `Snowball @${seeds.join(', @')}`,
            sessionTitle: `❄️ @${seeds.slice(0, 2).join(', @')} (${enrichedWithMeta.length})`,
            querySummary: `${seeds.map(s => '@' + s).join(', ')} • ${maxFollowers > 0 ? '<' + maxFollowers : 'any'} • ${countryFilter}`
        }, { voxoOffer });
    }

    return {
        success: true,
        engine: 'suggest_snowball',
        seeds,
        rawDiscoveredCount: candidates.length,
        scannedCount,
        enrichedCount,
        matchedCount: enrichedWithMeta.length,
        sourcesUsed: [...sourcesUsed],
        warnings: warnings.slice(0, 5),
        leads: enrichedWithMeta,
        ...upsertResult
    };
}

/**
 * ENGINE 2: Collection & @Tag Brand Miner.
 * Mines post owners AND @tagged brand mentions from captions inside specific saved collections
 * (e.g., Russian, Models, Brands, Bikini, Products) with 100% local speed + optional Monid enrichment.
 */
async function mineCollectionLeads(params = {}) {
    const data = getAllVaultData();
    const allItems = Array.isArray(data.items) ? data.items : [];
    const allCols = Array.isArray(data.collections) ? data.collections : [];

    const colIds = new Set((Array.isArray(params.collectionIds) ? params.collectionIds : []).map(String).filter(Boolean));
    const colKeywords = (Array.isArray(params.collectionKeywords)
        ? params.collectionKeywords
        : String(params.collectionQuery || '').split(/[,;]+/)
    ).map(s => s.trim().toLowerCase()).filter(Boolean);

    // Resolve keyword-matched collections (e.g., "russian", "models", "bikini")
    if (colKeywords.length > 0) {
        for (const c of allCols) {
            const cName = String(c.name || '').toLowerCase();
            if (colKeywords.some(kw => cName.includes(kw))) {
                colIds.add(String(c.id));
            }
        }
    }

    const extractOwners = params.extractOwners !== false;
    const extractCaptionMentions = params.extractCaptionMentions !== false;
    const brandTypeFilter = String(params.brandTypeFilter || 'all').toLowerCase();
    const countryFilter = String(params.countryFilter || 'ALL').toUpperCase();
    const limit = Math.min(300, Math.max(10, Number(params.limit || 120)));
    const enrichTopN = Math.min(15, Math.max(0, Number(params.enrichTopN || 0)));
    const voxoOffer = params.voxoOffer || 'ai_lookbook';

    const matchedItems = allItems.filter((item) => {
        if (!item) return false;
        const itemColIds = [
            ...(Array.isArray(item.collectionIds) ? item.collectionIds.map(String) : []),
            ...((Array.isArray(item.collections) ? item.collections : []).map(c => (c && typeof c === 'object' ? String(c.id || '') : '')).filter(Boolean))
        ];
        const itemColNames = (Array.isArray(item.collections) ? item.collections : [])
            .map(c => (c && typeof c === 'object' ? String(c.name || '') : String(c || '')).toLowerCase())
            .filter(Boolean);

        if (colIds.size > 0) {
            if (itemColIds.some(id => colIds.has(id))) return true;
        }
        if (colKeywords.length > 0) {
            if (itemColNames.some(cn => colKeywords.some(kw => cn.includes(kw)))) return true;
            const cap = String(item.caption || '').toLowerCase();
            if (colIds.size === 0 && colKeywords.some(kw => cap.includes(kw))) return true;
        }
        return colIds.size === 0 && colKeywords.length === 0;
    });

    const accountsMap = new Map();
    const brandContextRe = /(?:wearing|dress|outfit|swim|bikini|lingerie|brand|shop|from|by|courtesy|tag|нашла|образ|купальник|бренд|одежда)\s*[@:]\s*([a-zA-Z0-9._]{2,30})/gi;

    const addOrBumpAccount = (handle, item, sourceType, contextSnippet = '') => {
        const clean = normalizeHandle(handle);
        if (!clean) return;
        const existing = accountsMap.get(clean) || {
            username: clean,
            fullName: sourceType === 'owner' ? (item.ownerFullName || clean) : clean,
            bio: '',
            sampleCaptions: [],
            collections: new Set(),
            sampleItems: [],
            taggedInItems: [],
            taggedByCreators: new Set(),
            savedHits: 0,
            totalViews: 0,
            totalLikes: 0,
            leadSource: sourceType,
            sourceEngine: 'collection_miner',
            discoveredFrom: `Collection Miner (${sourceType === 'caption_mention' ? '@Tag Brand' : 'Saved Post Owner'})`,
            contactsFound: { emails: [], phones: [], whatsapp: [], websites: [] }
        };

        existing.savedHits += 1;
        existing.totalViews += Number(item.viewCount || item.views || 0);
        existing.totalLikes += Number(item.likeCount || item.likes || 0);
        if (sourceType === 'caption_mention' && item.username) {
            existing.taggedByCreators.add(normalizeHandle(item.username));
            if (existing.leadSource !== 'owner') existing.leadSource = 'caption_mention';
        }
        if (Array.isArray(item.collections)) {
            item.collections.forEach(c => {
                const name = c && typeof c === 'object' ? (c.name || c.id || '') : String(c || '');
                if (name) existing.collections.add(String(name));
            });
        }
        if (existing.sampleCaptions.length < 4 && item.caption) {
            existing.sampleCaptions.push(String(item.caption).slice(0, 280));
        }
        if (existing.sampleItems.length < 4) {
            existing.sampleItems.push({
                id: item.id,
                shortcode: item.shortcode || '',
                thumbUrl: resolveSavedThumbUrl(item.id),
                mediaType: item.mediaType || 'post',
                note: contextSnippet || ''
            });
        }
        if (item.id && existing.taggedInItems.length < 6) {
            existing.taggedInItems.push(String(item.id));
        }

        const c = extractCleanContactsFromText(item.caption || '');
        existing.contactsFound.emails.push(...c.emails);
        existing.contactsFound.phones.push(...c.phones);
        existing.contactsFound.whatsapp.push(...c.whatsapp);
        existing.contactsFound.websites.push(...c.websites);

        accountsMap.set(clean, existing);
    };

    for (const item of matchedItems) {
        const ownerHandle = normalizeHandle(item.username);
        if (extractOwners && ownerHandle) {
            addOrBumpAccount(ownerHandle, item, 'owner');
        }
        if (extractCaptionMentions && item.caption) {
            const cap = String(item.caption);
            let m;
            // First explicit brand-tag context patterns
            const prioritized = new Set();
            brandContextRe.lastIndex = 0;
            while ((m = brandContextRe.exec(cap)) !== null) {
                const tagged = normalizeHandle(m[1]);
                if (tagged && tagged !== ownerHandle) {
                    prioritized.add(tagged);
                    addOrBumpAccount(tagged, item, 'caption_mention', `Tagged by @${ownerHandle || 'creator'}: "${m[0].slice(0, 60)}"`);
                }
            }
            // Also catch standard @mentions (up to 4 per caption)
            const allMentions = cap.match(/@([a-zA-Z0-9._]{2,30})/g) || [];
            for (const rawM of allMentions.slice(0, 4)) {
                const tagged = normalizeHandle(rawM);
                if (tagged && tagged !== ownerHandle && !prioritized.has(tagged)) {
                    addOrBumpAccount(tagged, item, 'caption_mention', `Mentioned in @${ownerHandle || 'creator'} caption`);
                }
            }
        }
    }

    const crmSet = getAllCrmHandlesSet();
    let prospects = [...accountsMap.values()].map((acc) => {
        const obj = {
            username: acc.username,
            fullName: acc.fullName,
            bio: acc.bio || acc.sampleCaptions[0] || '',
            sampleCaptions: acc.sampleCaptions,
            collections: [...acc.collections],
            sampleItems: acc.sampleItems,
            taggedInItems: acc.taggedInItems,
            taggedByCreators: [...acc.taggedByCreators].filter(Boolean),
            savedHits: acc.savedHits,
            email: acc.contactsFound.emails[0] || '',
            phone: acc.contactsFound.phones[0] || '',
            whatsapp: acc.contactsFound.whatsapp[0] || '',
            website: acc.contactsFound.websites[0] || '',
            leadSource: acc.leadSource,
            sourceEngine: 'collection_miner',
            discoveredFrom: acc.taggedByCreators.size > 0
                ? `@Tag in ${[...acc.collections][0] || 'Saved'} (by @${[...acc.taggedByCreators][0]})`
                : `Collection: ${[...acc.collections].slice(0, 2).join(', ') || 'Vault'}`,
            inCrm: crmSet.has(acc.username)
        };
        const scored = scoreLeadAndBuildPitch(obj, voxoOffer);
        return { ...obj, ...scored };
    });

    const excludeMegaBrands = params.excludeMegaBrands !== false;
    if (excludeMegaBrands) {
        prospects = prospects.filter(p => !MEGA_BRAND_EXCLUSIONS.has(p.username));
    }
    if (countryFilter !== 'ALL') {
        prospects = prospects.filter(p => p.countryCode === countryFilter);
    }
    if (brandTypeFilter === 'tagged_brands') {
        prospects = prospects.filter(p => p.leadSource === 'caption_mention');
    } else if (brandTypeFilter === 'brands_only') {
        prospects = prospects.filter(p => p.brandType === 'brand' || p.leadSource === 'caption_mention');
    } else if (brandTypeFilter === 'models_creators') {
        prospects = prospects.filter(p => p.brandType === 'model_creator' || /models|hot|russian|dance/i.test((p.collections || []).join(' ')));
    }

    prospects.sort((a, b) => (b.savedHits - a.savedHits) || (b.fitScore - a.fitScore));
    prospects = prospects.slice(0, limit);

    // Optional live enrichment for top N prospects
    let enrichedCount = 0;
    if (enrichTopN > 0) {
        for (const p of prospects.slice(0, enrichTopN)) {
            const live = await fetchProfileFast(p.username, { useMonid: true });
            if (live) {
                enrichedCount++;
                p.fullName = live.fullName || p.fullName;
                p.bio = live.bio || p.bio;
                p.followers = live.followers || p.followers;
                p.website = live.website || p.website;
                p.avatarUrl = live.avatarUrl || p.avatarUrl;
                Object.assign(p, scoreLeadAndBuildPitch(p, voxoOffer));
            }
        }
    }

    let upsertResult = { addedCount: 0, updatedCount: 0, totalPool: 0 };
    if (params.autoStage !== false && prospects.length > 0) {
        upsertResult = upsertLeadsToPool(prospects, {
            engine: 'collection_miner',
            sessionKeyParts: [...colIds, ...colKeywords],
            label: `Mined ${matchedItems.length} saved items (${colKeywords.join(', ') || 'selected collections'})`
        }, { voxoOffer });
    }

    return {
        success: true,
        engine: 'collection_miner',
        matchedItemsCount: matchedItems.length,
        uniqueAccountsCount: prospects.length,
        enrichedCount,
        leads: prospects,
        ...upsertResult
    };
}

function extractWebSearchItems(data) {
    if (!data) return [];
    const results = [];
    const candidates = data.results || data.items || data.organic || (data.data && (data.data.results || data.data.items)) || (Array.isArray(data) ? data : []);
    if (Array.isArray(candidates)) {
        for (const r of candidates) {
            if (r && (r.url || r.link)) {
                results.push({
                    url: r.url || r.link,
                    title: r.title || '',
                    snippet: r.snippet || r.description || ''
                });
            }
        }
    }
    return results;
}

/**
 * ENGINE 3: Niche + Country Geo Finder.
 * Finds fresh brands in any target country & niche using Monid tinyfish /free/search + optional IG profile lookup.
 */
async function discoverByNicheAndCountry(params = {}) {
    const nicheQuery = String(params.nicheQuery || '').trim();
    if (!nicheQuery) {
        return { success: false, error: 'Enter a niche keyword (e.g., "sustainable swimwear brand", "шоурум одежды").' };
    }
    const country = String(params.country || 'GB').toUpperCase();
    const language = String(params.language || (country === 'RU' ? 'ru' : country === 'AE' || country === 'EG' ? 'en' : 'en')).toLowerCase();
    const minFollowers = Number(params.minFollowers || 0);
    const maxFollowers = Number(params.maxFollowers || 0);
    const usePaidIgSearch = Boolean(params.usePaidSearch);
    const enrichTopN = Math.min(20, Math.max(0, Number(params.enrichTopN !== undefined ? params.enrichTopN : 12)));
    const voxoOffer = params.voxoOffer || 'ai_lookbook';

    const countryKeywords = {
        GB: 'UK London Manchester',
        US: 'USA New York LA',
        RU: 'Москва Россия showroom',
        AE: 'Dubai UAE',
        EG: 'Cairo Egypt',
        EU: 'Europe Paris Berlin Milan'
    };
    const fullQuery = `${nicheQuery} ${countryKeywords[country] || ''} instagram`.trim();
    const candidatesMap = new Map();
    const sourcesUsed = [];
    const warnings = [];

    // 1) Free web search scoped to instagram.com via Monid tinyfish ($0/call)
    const tinyRes = await runMonidEndpoint('tinyfish', '/free/search', {
        query: fullQuery,
        include_domains: 'instagram.com',
        ...(country !== 'ALL' && country !== 'EU' ? { location: country } : {}),
        language
    }, { mode: 'query', timeoutMs: 22000 });

    if (tinyRes.ok) {
        sourcesUsed.push('monid:tinyfish/free/search');
        for (const r of extractWebSearchItems(tinyRes.data)) {
            const h = normalizeHandle(r.url);
            if (!h) continue;
            const contacts = extractCleanContactsFromText(`${r.title} ${r.snippet}`, country);
            candidatesMap.set(h, {
                username: h,
                fullName: String(r.title || h).split(/\(@|•|—|-/)[0].trim().slice(0, 70) || h,
                bio: r.snippet || '',
                email: contacts.emails[0] || '',
                phone: contacts.phones[0] || '',
                whatsapp: contacts.whatsapp[0] || '',
                website: contacts.websites[0] || '',
                countryHint: country,
                sourceEngine: 'niche_geo',
                discoveredFrom: `Niche + Geo (${country}: ${nicheQuery})`
            });
        }
    } else if (tinyRes.error) {
        warnings.push(`tinyfish: ${tinyRes.error}`);
    }

    // 2) Optional ScrapeCreators IG Search
    if (usePaidIgSearch) {
        const scRes = await runMonidEndpoint('scrapecreators', '/instagram/search-profiles', { query: `${nicheQuery} ${country === 'RU' ? 'russia' : country}`.trim() }, { mode: 'query', timeoutMs: 22000 });
        if (scRes.ok && scRes.data) {
            sourcesUsed.push('monid:scrapecreators/instagram/search-profiles');
            const arr = scRes.data.profiles || scRes.data.users || scRes.data.data || (Array.isArray(scRes.data) ? scRes.data : []);
            for (const p of arr) {
                const h = normalizeHandle(p.username || p.handle);
                if (!h) continue;
                candidatesMap.set(h, {
                    ...(candidatesMap.get(h) || {}),
                    username: h,
                    userId: p.id || p.pk || '',
                    fullName: p.full_name || p.fullName || h,
                    bio: p.biography || p.bio || '',
                    followers: Number(p.follower_count || p.followers || 0),
                    website: normalizeWebsite(p.external_url || p.website || ''),
                    avatarUrl: p.profile_pic_url || p.avatarUrl || '',
                    isVerified: Boolean(p.is_verified),
                    countryHint: country,
                    sourceEngine: 'niche_geo',
                    discoveredFrom: `IG Search (${country}: ${nicheQuery})`
                });
            }
        } else if (scRes.error) {
            warnings.push(`scrapecreators: ${scRes.error}`);
        }
    }

    const candidates = [...candidatesMap.values()];
    let enrichedCount = 0;
    for (let i = 0; i < Math.min(enrichTopN, candidates.length); i += 4) {
        const batch = candidates.slice(i, i + 4);
        await Promise.all(batch.map(async (c) => {
            if (c.followers > 0 && c.bio) return;
            const live = await fetchProfileFast(c.username, { useMonid: true });
            if (live) {
                enrichedCount++;
                Object.assign(c, {
                    fullName: live.fullName || c.fullName,
                    bio: live.bio || c.bio,
                    followers: live.followers || c.followers,
                    following: live.following || c.following,
                    postsCount: live.postsCount || c.postsCount,
                    website: live.website || c.website,
                    avatarUrl: live.avatarUrl || c.avatarUrl,
                    followersVerified: Number(live.followers || 0) > 0
                });
            }
        }));
    }

    const excludeMegaBrands = params.excludeMegaBrands !== false;
    const filtered = candidates.filter((c) => {
        if (excludeMegaBrands && MEGA_BRAND_EXCLUSIONS.has(c.username)) return false;
        const f = Number(c.followers || 0);
        if (f > 0) {
            if (minFollowers > 0 && f < minFollowers) return false;
            if (maxFollowers > 0 && f > maxFollowers) return false;
        }
        return true;
    }).map(c => ({ ...c, ...scoreLeadAndBuildPitch(c, voxoOffer) }))
        .sort((a, b) => b.fitScore - a.fitScore);

    let upsertResult = { addedCount: 0, updatedCount: 0, totalPool: 0 };
    if (params.autoStage !== false && filtered.length > 0) {
        upsertResult = upsertLeadsToPool(filtered, {
            engine: 'niche_geo',
            sessionKeyParts: [country, nicheQuery],
            label: `${country}: "${nicheQuery}"`
        }, { voxoOffer });
    }

    return {
        success: true,
        engine: 'niche_geo',
        query: fullQuery,
        enrichedCount,
        matchedCount: filtered.length,
        sourcesUsed,
        warnings,
        leads: filtered,
        ...upsertResult
    };
}

/**
 * ENGINE 4: CLIP Visual Lookalike Lead Hunter.
 * Searches the local 15,792-vector CLIP index for a visual aesthetic or seed item,
 * and groups matching creators + @tagged brands into visual lookalike leads.
 */
async function findClipVisualLookalikeLeads(params = {}) {
    const queryText = String(params.queryText || '').trim();
    const seedItemId = String(params.seedItemId || '').trim();
    const topK = Math.min(200, Math.max(15, Number(params.topK || 90)));
    const voxoOffer = params.voxoOffer || 'ai_lookbook';

    const status = localNeuralSearch.getStatus ? localNeuralSearch.getStatus() : {};
    if (!status.neuralIndexedCount) {
        return { success: false, error: 'Local CLIP index is not loaded yet.' };
    }

    let searchResults = [];
    if (seedItemId && typeof localNeuralSearch.findVisualTwinsByItemId === 'function') {
        const res = localNeuralSearch.findVisualTwinsByItemId(seedItemId, null, topK);
        searchResults = (Array.isArray(res) ? res : []).map(r => ({
            id: r.id,
            score: (Number(r.calibratedPct || 0) / 100) || Number(r.rawCos || 0)
        }));
    } else if (queryText && typeof localNeuralSearch.searchByText === 'function') {
        const resMap = await localNeuralSearch.searchByText(queryText, null, topK);
        if (resMap instanceof Map) {
            for (const [sid, val] of resMap.entries()) {
                searchResults.push({
                    id: sid,
                    score: (Number(val.calibratedPct || 0) / 100) || Number(val.rawCos || 0)
                });
            }
        }
    } else {
        return { success: false, error: 'Provide either a visual text description or a saved item ID.' };
    }

    const data = getAllVaultData();
    const itemById = new Map();
    for (const i of (data.items || [])) {
        if (!i || !i.id) continue;
        itemById.set(String(i.id), i);
        const clean = String(i.id).split('_')[0];
        if (clean && !itemById.has(clean)) itemById.set(clean, i);
    }
    const crmSet = getAllCrmHandlesSet();
    const accountMap = new Map();

    for (const hit of searchResults) {
        const id = String(hit.id || hit.itemId || '');
        const item = itemById.get(id) || itemById.get(id.split('_')[0]);
        if (!item) continue;
        const similarity = Number(hit.score || hit.similarity || 0);
        const handles = new Set();
        const owner = normalizeHandle(item.username);
        if (owner) handles.add(owner);
        if (item.caption) {
            for (const m of (String(item.caption).match(/@([a-zA-Z0-9._]{2,30})/g) || []).slice(0, 3)) {
                const h = normalizeHandle(m);
                if (h) handles.add(h);
            }
        }

        for (const h of handles) {
            const isMention = h !== owner;
            const prev = accountMap.get(h) || {
                username: h,
                fullName: !isMention && item.ownerFullName ? item.ownerFullName : h,
                bio: item.caption ? String(item.caption).slice(0, 220) : '',
                collections: new Set(),
                sampleItems: [],
                savedHits: 0,
                maxVisualScore: 0,
                leadSource: isMention ? 'caption_mention' : 'clip_lookalike',
                sourceEngine: 'clip_visual',
                discoveredFrom: `CLIP Visual: "${queryText || seedItemId}"`,
                inCrm: crmSet.has(h)
            };
            prev.savedHits += 1;
            prev.maxVisualScore = Math.max(prev.maxVisualScore, similarity);
            if (Array.isArray(item.collections)) {
                item.collections.forEach(c => {
                    const name = c && typeof c === 'object' ? (c.name || c.id || '') : String(c || '');
                    if (name) prev.collections.add(String(name));
                });
            }
            if (prev.sampleItems.length < 4) {
                prev.sampleItems.push({
                    id: item.id,
                    thumbUrl: resolveSavedThumbUrl(item.id),
                    similarity: Math.round(similarity * 100)
                });
            }
            accountMap.set(h, prev);
        }
    }

    const excludeMegaBrands = params.excludeMegaBrands !== false;
    const leads = [...accountMap.values()]
        .filter(a => !excludeMegaBrands || !MEGA_BRAND_EXCLUSIONS.has(a.username))
        .map(a => {
            const obj = {
                ...a,
                collections: [...a.collections],
                visualMatchPct: Math.round((a.maxVisualScore || 0) * 100)
            };
            return { ...obj, ...scoreLeadAndBuildPitch(obj, voxoOffer) };
        }).sort((a, b) => (b.visualMatchPct - a.visualMatchPct) || (b.fitScore - a.fitScore));

    let upsertResult = { addedCount: 0, updatedCount: 0, totalPool: 0 };
    if (params.autoStage !== false && leads.length > 0) {
        upsertResult = upsertLeadsToPool(leads, {
            engine: 'clip_visual',
            sessionKeyParts: [queryText || seedItemId],
            label: `CLIP Visual: "${queryText || seedItemId}"`
        }, { voxoOffer });
    }

    return {
        success: true,
        engine: 'clip_visual',
        query: queryText || seedItemId,
        scannedVectorsCount: searchResults.length,
        leads,
        ...upsertResult
    };
}

/**
 * ENGINE 5: Deep Prospect Enricher & Contact Sanitizer.
 * Refreshes IG profile (Monid free sft), SSRF-safely crawls website for clean email/WhatsApp/tech stack,
 * and optionally checks active Meta Ads & Shopify SKU count.
 */
async function enrichProspectsDeep(params = {}) {
    const usernames = [...new Set((Array.isArray(params.usernames) ? params.usernames : []).map(normalizeHandle).filter(Boolean))].slice(0, 25);
    if (usernames.length === 0) {
        return { success: false, error: 'Select at least one prospect to enrich.' };
    }

    const checkWebsite = params.checkWebsite !== false;
    const checkMetaAds = Boolean(params.checkMetaAds);
    const checkShopify = Boolean(params.checkShopify);
    const poolFile = params.poolFile || _deps.poolFile || DEFAULT_POOL_FILE;
    const pool = loadPool(poolFile);
    const poolMap = new Map(pool.leads.map(l => [normalizeHandle(l.username), l]));

    const enrichedLeads = [];
    for (let i = 0; i < usernames.length; i += 5) {
        const batch = usernames.slice(i, i + 5);
        await Promise.all(batch.map(async (handle) => {
            const base = { ...(poolMap.get(handle) || { username: handle, sourceEngine: 'deep_enrich' }) };
            const liveIg = await fetchFullProfileAndMedia(handle, {
                useMonid: true,
                includeWebsiteCrawl: checkWebsite
            });
            if (liveIg) {
                Object.assign(base, {
                    ...liveIg,
                    sourceEngine: base.sourceEngine,
                    discoveredFrom: base.discoveredFrom,
                    suggestedFrom: base.suggestedFrom,
                    collections: base.collections,
                    sampleItems: base.sampleItems,
                    email: liveIg.email || base.email,
                    phone: liveIg.phone || base.phone,
                    whatsapp: liveIg.whatsapp || base.whatsapp,
                    website: liveIg.website || base.website
                });
            }

            if (checkShopify && base.website && base.storePlatform === 'Shopify') {
                try {
                    const storeHost = new URL(base.website).hostname;
                    const shopifyRes = await runMonidEndpoint('litescrape', '/shopify/products', { store: storeHost, limit: 8 }, { mode: 'query', timeoutMs: 16000 });
                    if (shopifyRes.ok && shopifyRes.data) {
                        const prods = shopifyRes.data.products || shopifyRes.data.data || [];
                        if (Array.isArray(prods)) base.shopifySampleSkus = prods.length;
                    }
                } catch (_) {}
            }

            if (checkMetaAds) {
                const brandQuery = (base.fullName && base.fullName !== handle ? base.fullName : handle).replace(/[^\w\s-]/g, '').trim();
                if (brandQuery) {
                    const adsRes = await runMonidEndpoint('scrapecreators', '/facebook-ads/company-ads', { companyName: brandQuery, status: 'ACTIVE' }, { mode: 'query', timeoutMs: 18000 });
                    if (adsRes.ok && adsRes.data) {
                        const adsList = adsRes.data.results || adsRes.data.ads || adsRes.data.data || [];
                        base.activeAdsCount = Array.isArray(adsList) ? adsList.length : Number(adsRes.data.total || 0);
                    }
                }
            }

            base.isDeepEnriched = true;
            base.enrichedAt = new Date().toISOString();
            enrichedLeads.push(base);
        }));
    }

    const upsert = upsertLeadsToPool(enrichedLeads, {
        engine: 'deep_enrich',
        createSession: false,
        label: `Deep Enriched ${enrichedLeads.length} prospects`
    }, { poolFile });

    return {
        success: true,
        enrichedCount: enrichedLeads.length,
        leads: enrichedLeads,
        ...upsert
    };
}

/**
 * Push chosen Lead Hunter prospects into Brand Leads CRM (`data/leads.json`)
 * supporting mode: 'selected' | 'session' | 'all', copying full CRM fields + cached avatar.
 */
function pushPoolLeadsToCrm(usernames = [], options = {}) {
    const poolFile = options.poolFile || _deps.poolFile || DEFAULT_POOL_FILE;
    const pool = loadPool(poolFile);
    const mode = String(options.mode || 'selected').toLowerCase();
    const targetSet = new Set((Array.isArray(usernames) ? usernames : []).map(normalizeHandle).filter(Boolean));

    let chosen = [];
    if (mode === 'all') {
        chosen = pool.leads;
    } else if (mode === 'session' && options.sessionId && options.sessionId !== 'all') {
        const sess = (pool.sessions || []).find(s => s.id === options.sessionId);
        const sessSet = new Set((sess?.usernames || []).map(normalizeHandle).filter(Boolean));
        chosen = pool.leads.filter(l => sessSet.has(normalizeHandle(l.username)));
    } else if (targetSet.size > 0) {
        chosen = pool.leads.filter(l => targetSet.has(normalizeHandle(l.username)));
    } else {
        chosen = pool.leads.filter(l => l.selected);
    }

    if (chosen.length === 0) {
        return { success: false, error: 'No leads matched to push to CRM.' };
    }

    if (typeof _deps.loadLeadsData !== 'function' || typeof _deps.saveLeadsData !== 'function') {
        return { success: false, error: 'CRM persistence hooks are not configured.' };
    }

    const leadsDb = _deps.loadLeadsData();
    if (!leadsDb.leads || typeof leadsDb.leads !== 'object') leadsDb.leads = {};

    const thumbsDir = _deps.thumbnailsDir || DEFAULT_THUMBS_DIR;
    let pushedNew = 0;
    let updatedExisting = 0;
    const nowIso = new Date().toISOString();

    for (const l of chosen) {
        const handle = normalizeHandle(l.username);
        if (!handle) continue;

        // Copy cached Lead Hunter avatar to CRM logo filename so Brand Leads CRM displays it immediately
        if (l.localAvatarUrl && l.localAvatarUrl.startsWith('/thumbnails/')) {
            try {
                const srcLogo = path.join(thumbsDir, path.basename(l.localAvatarUrl));
                const crmLogo = path.join(thumbsDir, `lead_${handle.replace(/[^a-z0-9._-]/g, '_')}.jpg`);
                if (fs.existsSync(srcLogo) && !fs.existsSync(crmLogo)) {
                    fs.copyFileSync(srcLogo, crmLogo);
                }
            } catch (_) {}
        }

        const existing = leadsDb.leads[handle];
        const crmSampleMedia = (l.sampleMedia || []).map(m => ({
            id: m.id || m.shortcode,
            shortcode: m.shortcode,
            mediaType: m.mediaType,
            thumbnail: m.localThumbUrl || m.thumbUrl || '',
            url: m.url || '',
            views: m.views || 0,
            likes: m.likes || 0
        }));

        if (existing) {
            updatedExisting++;
            leadsDb.leads[handle] = {
                ...existing,
                fullName: existing.fullName && existing.fullName !== handle ? existing.fullName : (l.fullName || handle),
                bio: existing.bio || l.bio || '',
                followers: Number(existing.followers || 0) > 0 ? existing.followers : Number(l.followers || 0),
                following: Number(existing.following || 0) > 0 ? existing.following : Number(l.following || 0),
                postsCount: Number(existing.postsCount || 0) > 0 ? existing.postsCount : Number(l.postsCount || 0),
                categoryName: existing.categoryName || l.categoryName || '',
                isBusiness: Boolean(existing.isBusiness || l.isBusiness),
                isVerified: Boolean(existing.isVerified || l.isVerified),
                email: existing.email || l.email || '',
                phone: existing.phone || l.phone || '',
                whatsapp: existing.whatsapp || l.whatsapp || '',
                website: existing.website || l.website || '',
                storePlatform: existing.storePlatform || l.storePlatform || '',
                city: existing.city || l.city || l.countryLabel || '',
                country: existing.country || l.countryLabel || '',
                avatarUrl: existing.avatarUrl || l.localAvatarUrl || l.avatarUrl || '',
                avgViews: Number(existing.avgViews || 0) > 0 ? existing.avgViews : Number(l.avgViews || 0),
                avgLikes: Number(existing.avgLikes || 0) > 0 ? existing.avgLikes : Number(l.avgLikes || 0),
                sampleMedia: (Array.isArray(existing.sampleMedia) && existing.sampleMedia.length) ? existing.sampleMedia : crmSampleMedia,
                aiPitch: existing.aiPitch || l.aiPitch || '',
                hasAiPitch: Boolean(existing.hasAiPitch || l.aiPitch),
                updatedAt: nowIso
            };
        } else {
            pushedNew++;
            leadsDb.leads[handle] = {
                username: handle,
                userId: l.userId || '',
                fullName: l.fullName || handle,
                bio: l.bio || '',
                followers: Number(l.followers || 0),
                following: Number(l.following || 0),
                postsCount: Number(l.postsCount || 0),
                categoryName: l.categoryName || '',
                isBusiness: Boolean(l.isBusiness),
                isVerified: Boolean(l.isVerified),
                email: l.email || '',
                phone: l.phone || '',
                whatsapp: l.whatsapp || '',
                website: l.website || '',
                storePlatform: l.storePlatform || '',
                niche: l.categoryName || (l.collections && l.collections[0]) || l.countryLabel || 'Lead Hunter Prospect',
                country: l.countryLabel || '',
                city: l.city || l.countryLabel || '',
                avatarUrl: l.localAvatarUrl || l.avatarUrl || '',
                avgViews: Number(l.avgViews || 0),
                avgLikes: Number(l.avgLikes || 0),
                sampleMedia: crmSampleMedia,
                isEnriched: Boolean(l.followersVerified || l.bio || l.website),
                status: 'new',
                stage: 'new',
                leadScore: l.fitScore || 65,
                leadSource: l.leadSource || l.sourceEngine || 'lead_hunter',
                discoveredFrom: l.discoveredFrom || 'Lead Hunter Studio',
                aiPitch: l.aiPitch || '',
                hasAiPitch: Boolean(l.aiPitch),
                suggestedFrom: l.suggestedFrom || [],
                notes: l.discoveredFrom ? `Imported from Lead Hunter (${l.discoveredFrom})` : 'Imported from Lead Hunter Studio',
                createdAt: nowIso,
                updatedAt: nowIso
            };
        }
        l.inCrm = true;
        l.pushedToCrmAt = nowIso;
    }

    _deps.saveLeadsData(leadsDb);
    if (typeof _deps.invalidateLeadsMemoryCache === 'function') {
        _deps.invalidateLeadsMemoryCache();
    }
    savePool(pool, poolFile);

    return {
        success: true,
        pushedNew,
        updatedExisting,
        totalProcessed: pushedNew + updatedExisting
    };
}

/**
 * Import bulk handles or Instagram URLs into the Lead Hunter staging pool,
 * with optional live enrichment and mega-brand exclusion.
 */
async function importBulkSeeds(params = {}) {
    const rawText = String(params.rawText || '');
    const tokens = rawText.split(/[\r\n,;\s]+/).map(s => s.trim()).filter(Boolean);
    const excludeMegaBrands = params.excludeMegaBrands !== false;
    const countryHint = String(params.countryHint || 'GLOBAL').toUpperCase();
    const enrichTopN = Math.min(20, Math.max(0, Number(params.enrichTopN !== undefined ? params.enrichTopN : 10)));
    const voxoOffer = params.voxoOffer || 'ai_lookbook';

    const uniqueHandles = [];
    const seen = new Set();
    for (const tok of tokens) {
        const h = normalizeHandle(tok);
        if (!h || seen.has(h)) continue;
        if (excludeMegaBrands && MEGA_BRAND_EXCLUSIONS.has(h)) continue;
        seen.add(h);
        uniqueHandles.push(h);
    }

    if (uniqueHandles.length === 0) {
        return { success: false, error: 'Paste at least one valid Instagram handle or profile URL.' };
    }

    const crmSet = getAllCrmHandlesSet();
    const leads = uniqueHandles.slice(0, 100).map(h => ({
        username: h,
        fullName: h,
        bio: '',
        countryHint: countryHint !== 'ALL' && countryHint !== 'GLOBAL' ? countryHint : '',
        sourceEngine: 'bulk_import',
        leadSource: 'bulk_import',
        discoveredFrom: `Bulk Seed Import (${uniqueHandles.length} handles)`,
        inCrm: crmSet.has(h)
    }));

    let enrichedCount = 0;
    for (let i = 0; i < Math.min(enrichTopN, leads.length); i += 4) {
        const batch = leads.slice(i, i + 4);
        await Promise.all(batch.map(async (lead) => {
            const prof = await fetchProfileFast(lead.username, { useMonid: params.useMonid !== false });
            if (prof) {
                enrichedCount++;
                Object.assign(lead, prof, {
                    followersVerified: Number(prof.followers || 0) > 0
                });
            }
        }));
    }

    const scoredLeads = leads.map(l => ({ ...l, ...scoreLeadAndBuildPitch(l, voxoOffer) }));
    let upsert = { addedCount: 0, updatedCount: 0, totalPool: 0 };
    if (params.autoStage !== false) {
        upsert = upsertLeadsToPool(scoredLeads, {
            engine: 'bulk_import',
            label: `Bulk Imported ${scoredLeads.length} prospects`
        }, { voxoOffer, poolFile: params.poolFile });
    }

    return {
        success: true,
        engine: 'bulk_import',
        importedCount: scoredLeads.length,
        enrichedCount,
        leads: scoredLeads,
        ...upsert
    };
}

/**
 * Edit contacts, custom VOXO pitch, notes, or selection flag on a staged Lead Hunter prospect.
 */
function updatePoolLead(username, patch = {}, options = {}) {
    const handle = normalizeHandle(username);
    if (!handle) return { success: false, error: 'Invalid Instagram handle.' };

    const poolFile = options.poolFile || _deps.poolFile || DEFAULT_POOL_FILE;
    const pool = loadPool(poolFile);
    const idx = pool.leads.findIndex(l => normalizeHandle(l.username) === handle);
    if (idx === -1) return { success: false, error: `Prospect @${handle} not found in staging pool.` };

    const cur = pool.leads[idx];
    const next = { ...cur };

    if (patch.email !== undefined) {
        next.email = patch.email ? sanitizeEmail(String(patch.email)) : '';
    }
    if (patch.phone !== undefined) {
        next.phone = patch.phone ? sanitizePhone(String(patch.phone), cur.countryCode) : '';
    }
    if (patch.whatsapp !== undefined) {
        next.whatsapp = patch.whatsapp ? sanitizePhone(String(patch.whatsapp), cur.countryCode) : '';
    }
    if (patch.website !== undefined) {
        next.website = patch.website ? normalizeWebsite(String(patch.website)) : '';
    }
    if (patch.notes !== undefined) {
        next.notes = String(patch.notes || '').slice(0, 1000);
    }
    if (patch.selected !== undefined) {
        next.selected = Boolean(patch.selected);
    }
    if (patch.isStarred !== undefined) {
        next.isStarred = Boolean(patch.isStarred);
    }
    const editedPitch = patch.aiPitch !== undefined ? patch.aiPitch : patch.customPitch;
    if (editedPitch !== undefined) {
        next.customPitch = String(editedPitch || '').trim();
        next.aiPitch = next.customPitch || scoreLeadAndBuildPitch(next).aiPitch;
    }

    next.updatedAt = new Date().toISOString();
    const rescored = scoreLeadAndBuildPitch(next);
    next.fitScore = rescored.fitScore;
    pool.leads[idx] = next;
    savePool(pool, poolFile);

    return { success: true, lead: next };
}

function getStatus(options = {}) {
    const pool = loadPool(options.poolFile || _deps.poolFile || DEFAULT_POOL_FILE);
    const clipStatus = localNeuralSearch.getStatus ? localNeuralSearch.getStatus() : {};
    const data = getAllVaultData();
    return {
        success: true,
        poolCount: pool.leads.length,
        selectedCount: pool.leads.filter(l => l.selected).length,
        contactableCount: pool.leads.filter(l => l.email || l.phone || l.whatsapp).length,
        runsCount: (pool.runs || []).length,
        vaultItemsCount: Array.isArray(data.items) ? data.items.length : 0,
        collectionsCount: Array.isArray(data.collections) ? data.collections.length : 0,
        clipIndexedCount: Number(clipStatus.neuralIndexedCount || clipStatus.indexedCount || clipStatus.count || 0),
        monidEndpoints: {
            freeProfile: 'sft /free/instagram/profile',
            freeSearch: 'tinyfish /free/search',
            suggestedProfiles: 'anyapi /instagram.suggested_profiles',
            igSearch: 'scrapecreators /instagram/search-profiles',
            metaAds: 'scrapecreators /facebook-ads/company-ads',
            shopifyProducts: 'litescrape /shopify/products'
        }
    };
}

module.exports = {
    configure,
    normalizeHandle,
    sanitizeEmail,
    sanitizePhone,
    normalizeWebsite,
    extractCleanContactsFromText,
    detectGeoAndLanguage,
    scoreLeadAndBuildPitch,
    isSafeExternalHttpUrl,
    resolveMonidCliEntry,
    MEGA_BRAND_EXCLUSIONS,
    runMonidEndpoint,
    loadPool,
    savePool,
    upsertLeadsToPool,
    listSessions,
    renameSession,
    deleteSession,
    computeSessionKey,
    mergeDuplicateSessions,
    restoreLeadsToPool,
    cacheImageToDisk,
    extractTwoReelsAndOnePost,
    fetchFullProfileAndMedia,
    getPool,
    updatePoolSelection,
    clearPool,
    updatePoolLead,
    importBulkSeeds,
    snowballSuggestedAccounts,
    mineCollectionLeads,
    discoverByNicheAndCountry,
    findClipVisualLookalikeLeads,
    enrichProspectsDeep,
    pushPoolLeadsToCrm,
    getStatus
};
