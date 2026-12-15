/**
 * EmbeddingGemma 2 & Google Gemini Multimodal Vector Engine
 * Powered by Google's state-of-the-art models/gemini-embedding-2 (3072-dimensional Dense Vectors)
 * Paired with gemini-3.5-flash-lite for instant RAG ("Ask Your Saved Vault")
 * 
 * Specifically calibrated for Unlockt Instagram Vault (10,000+ items, 105 Collections)
 * Developed for Mahmoud Madi | VOXO Labs (@voxolabs.ai)
 */

require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const fs = require('fs');
const path = require('path');
const { GoogleGenAI } = require('@google/genai');
let sharpLib = null;
try { sharpLib = require('sharp'); } catch (_) {}

const FALLBACK_DIM = 256;
const GEMINI_DIM = 3072;
const VISUAL_DIM = 64;
const EMBEDDINGS_SCHEMA_VERSION = 2;
const GEMINI_EMBEDDINGS_FILE = path.join(__dirname, 'data', 'embeddings_gemini2.json');
const LEGACY_EMBEDDINGS_FILE = path.join(__dirname, 'data', 'embeddings.json');
const VISUAL_EMBEDDINGS_FILE = path.join(__dirname, 'data', 'visual_embeddings.json');

const STOP_WORDS = new Set([
    'the', 'and', 'for', 'with', 'this', 'that', 'from', 'have', 'your', 'you', 'are', 'was',
    'our', 'its', 'not', 'all', 'just', 'like', 'more', 'one', 'out', 'can', 'how', 'what',
    'when', 'why', 'who', 'into', 'will', 'been', 'they', 'their', 'about', 'than', 'then',
    'here', 'there', 'very', 'also', 'make', 'made', 'get', 'got', 'too', 'only', 'over',
    'reel', 'reels', 'video', 'videos', 'post', 'posts', 'fyp', 'foryou', 'foryoupage',
    'explore', 'explorepage', 'viral', 'trending', 'instagram', 'insta', 'reelsinstagram',
    'instagood', 'instalike', 'follow', 'likeforlikes', 'pov', 'shorts', 'clip', 'clips',
    'في', 'من', 'على', 'الي', 'عن', 'مع', 'هذا', 'هذه', 'ان', 'ما', 'لا', 'كان', 'كل', 'هو', 'هي',
    'او', 'تم', 'لك', 'انت', 'انا', 'نحن', 'هم', 'بين', 'حتى', 'منها', 'فيها', 'عليها'
]);

// Initialize Google GenAI Client
let genAI = null;
function getGenAI() {
    if (!genAI && process.env.GEMINI_API_KEY) {
        try {
            genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
        } catch (e) {
            console.warn('⚠️ GoogleGenAI init warning:', e.message);
        }
    }
    return genAI;
}

// High-level AI Meta Topic Clusters mapping overarching themes across the 105 Instagram collections
const META_CLUSTERS = [
    {
        id: 'meta-ai-tech',
        name: 'AI, Prompts & Technology',
        icon: '🤖',
        description: 'Generative AI workflows, prompt design, AI video tools, gadgets, apps and tech.',
        keywords: ['ai', 'prompt', 'prompts', 'propmts', 'tech', 'technology', 'gadgets', 'apps', 'web', 'websites', 'games', 'phone', 'software', 'midjourney', 'chatgpt']
    },
    {
        id: 'meta-marketing-business',
        name: 'Marketing, Business & Growth',
        icon: '📈',
        description: 'Agency strategies, ads marketing, social media tips, branding, SEO and business.',
        keywords: ['marketing', 'business', 'ads', 'social-media', 'tips', 'growth', 'seo', 'brand', 'money', 'mba', 'content-creators', 'ugc', 'communication']
    },
    {
        id: 'meta-visual-production',
        name: 'Video, Filming & Visual Arts',
        icon: '🎬',
        description: 'Filming ideas, videography setups, 3D graphics, graphic design, editing, and BTS.',
        keywords: ['filming', 'videography', 'video', 'graphic-design', 'design', 'editing', 'bts', 'photography', 'photo', 'camera', 'visual', 'cinematic']
    },
    {
        id: 'meta-fashion-beauty',
        name: 'Fashion, Beauty & Modeling',
        icon: '✨',
        description: 'Fashion lookbooks, beauty routines, jewelry, models, and styling collections.',
        keywords: ['fashion', 'beauty', 'models', 'jewelry', 'summer', 'hijab', 'style', 'dress', 'clothing']
    },
    {
        id: 'meta-fitness-health',
        name: 'Fitness, Health & Lifestyle',
        icon: '💪',
        description: 'Gym workouts, wellness, medicine, health advice, sports, and motivation.',
        keywords: ['gym', 'workout', 'fitness', 'sport', 'health', 'medicine', 'doctor', 'motivation', 'study', 'physiology']
    },
    {
        id: 'meta-luxury-architecture',
        name: 'Luxury, Architecture & Cars',
        icon: '🏛️',
        description: 'Luxury lifestyle, modern architecture, dream houses, supercars, and travel.',
        keywords: ['luxury', 'cars', 'house', 'houses', 'real-estate', 'travel', 'landscape', 'architecture', 'nature', 'food']
    }
];

const BILINGUAL_CONCEPT_MAP = {
    'هوك': ['hook', 'hooks', 'attention', 'opening', 'scroll', 'pattern', 'interrupt'],
    'هوكس': ['hook', 'hooks', 'attention', 'opening', 'scroll'],
    'انتباه': ['attention', 'hook', 'retention', 'watch'],
    'ثانيتين': ['seconds', 'first', '3s', 'hook'],
    'ثواني': ['seconds', '3s', 'hook', 'pacing'],
    'تسويق': ['marketing', 'ads', 'campaign', 'growth', 'strategy', 'brand'],
    'ميديا': ['media', 'buying', 'meta', 'ads', 'facebook'],
    'بايينج': ['buying', 'media', 'roas', 'cpa', 'cpc', 'ads'],
    'اعلانات': ['ads', 'ad', 'campaign', 'ugc', 'creative', 'roas'],
    'اعلان': ['ad', 'ads', 'campaign', 'ugc', 'creative'],
    'مونتاج': ['editing', 'edit', 'capcut', 'premiere', 'transition', 'cuts'],
    'ايديت': ['edit', 'editing', 'capcut', 'transition'],
    'براند': ['brand', 'brands', 'branding', 'label', 'store'],
    'براندات': ['brand', 'brands', 'branding', 'fashion', 'store'],
    'موضه': ['fashion', 'style', 'lookbook', 'outfit', 'apparel'],
    'فاشون': ['fashion', 'style', 'lookbook', 'model', 'editorial'],
    'موديلز': ['model', 'models', 'fashion', 'shoot', 'photoshoot'],
    'ذكاء': ['ai', 'artificial', 'intelligence', 'gemini', 'chatgpt', 'midjourney'],
    'اصطناعي': ['ai', 'generative', 'midjourney', 'veo', 'kling', 'runway'],
    'برومبت': ['prompt', 'prompts', 'midjourney', 'ai', 'chatgpt'],
    'برومبتات': ['prompts', 'prompt', 'ai', 'chatgpt'],
    'سكريبت': ['script', 'storytelling', 'hook', 'voiceover', 'reel'],
    'ريلز': ['reel', 'reels', 'viral', 'short', 'video'],
    'ريل': ['reel', 'reels', 'viral', 'video'],
    'وجه': ['faceless', 'voiceover', 'broll', 'ai'],
    'تصوير': ['filming', 'photography', 'camera', 'studio', 'lighting', 'shoot'],
    'مبيعات': ['sales', 'conversion', 'ecommerce', 'store', 'funnel'],
    'بيزنس': ['business', 'agency', 'client', 'clients', 'monetize'],
    'بشره': ['skincare', 'beauty', 'glow', 'routine'],
    'تجميل': ['beauty', 'cosmetics', 'makeup', 'skincare']
};

function normalizeForSearch(text) {
    if (!text || typeof text !== 'string') return '';
    return text
        .toLowerCase()
        .replace(/[\u064B-\u065F\u0670]/g, '')
        .replace(/[أإآ]/g, 'ا')
        .replace(/ة/g, 'ه')
        .replace(/ى/g, 'ي')
        .replace(/[^\p{L}\p{N}\s#@]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function expandQueryTokens(question) {
    const normalized = normalizeForSearch(question);
    const rawTokens = normalized.split(/\s+/).filter(t => t.length > 1);
    const expanded = new Set(rawTokens);
    for (const token of rawTokens) {
        const clean = token.replace(/^[#@]/, '');
        if (clean.length > 1) expanded.add(clean);
        const mapped = BILINGUAL_CONCEPT_MAP[clean];
        if (mapped) {
            mapped.forEach(syn => expanded.add(syn));
        }
        // Reverse English -> Arabic boost
        for (const [arKey, enList] of Object.entries(BILINGUAL_CONCEPT_MAP)) {
            if (enList.includes(clean)) expanded.add(arKey);
        }
    }
    return {
        normalizedQuery: normalized,
        primaryTokens: rawTokens.map(t => t.replace(/^[#@]/, '')).filter(t => t.length > 1),
        expandedTokens: Array.from(expanded)
    };
}

class EmbeddingGemmaEngine {
    constructor() {
        this.geminiEmbeddings = new Map(); // itemId -> Float32Array(3072)
        this.embeddings = new Map();       // itemId -> Float32Array(256) (Fast local fallback)
        this.visualEmbeddings = new Map(); // itemId -> Float32Array(64) (Perceptual Sharp visual layout + palette)
        this.collectionCentroids = new Map(); // collectionId -> Float32Array(256)
        this.metaClusterVectors = new Map();
        this.itemLexCache = new Map();     // itemId -> pre-tokenized lexical profile
        this.isInitialized = false;
        this.batchStatus = {
            isRunning: false,
            total: 0,
            processed: 0,
            failed: 0,
            startedAt: null
        };
        this.visualBatchStatus = {
            isRunning: false,
            total: 0,
            processed: 0,
            failed: 0,
            startedAt: null
        };
        this._buildMetaClusterVectors();
    }

    getGenAI() {
        return getGenAI();
    }

    _buildMetaClusterVectors() {
        for (const meta of META_CLUSTERS) {
            const text = `${meta.name} ${meta.description} ${meta.keywords.join(' ')}`;
            const vec = this.vectorizeTextLocal(text);
            this.metaClusterVectors.set(meta.id, vec);
        }
    }

    /**
     * Local position-invariant mathematical vectorizer (256d) with subword n-grams & bigrams
     * Unicode-safe for Arabic, English, Russian & French tokens
     */
    vectorizeTextLocal(text) {
        const vec = new Float32Array(FALLBACK_DIM);
        if (!text || typeof text !== 'string') return vec;

        const normalized = normalizeForSearch(text);
        const rawTokens = normalized
            .split(/\s+/)
            .map(t => t.replace(/^[#@]+/, ''))
            .filter(t => t.length >= 2);
        if (rawTokens.length === 0) return vec;

        const meaningful = rawTokens.filter(t => !STOP_WORDS.has(t));
        const tokens = meaningful.length > 0 ? meaningful : rawTokens;

        const addFeature = (feat, weight) => {
            let h1 = 0x811c9dc5;
            let h2 = 0x27d4eb2f;
            for (let i = 0; i < feat.length; i++) {
                const c = feat.charCodeAt(i);
                h1 ^= c;
                h1 = Math.imul(h1, 0x01000193);
                h2 = Math.imul(h2 ^ c, 0x85ebca6b);
            }
            for (let k = 0; k < 4; k++) {
                const mix = Math.imul(h1 ^ (k * 0x9e3779b9), 0x45d9f3b) ^ h2;
                const dimIdx = (mix >>> 0) % FALLBACK_DIM;
                const sign = ((mix >>> 31) & 1) === 0 ? 1.0 : -1.0;
                vec[dimIdx] += sign * weight;
            }
        };

        const seenCount = new Map();
        for (let i = 0; i < tokens.length; i++) {
            const tok = tokens[i];
            const c = (seenCount.get(tok) || 0) + 1;
            seenCount.set(tok, c);
            // Sublinear TF dampening prevents one repeated hashtag from dominating
            const tfWeight = 1.0 / (1.0 + Math.log(c));
            addFeature('t:' + tok, tfWeight);

            // Character 3-grams for morphological/stem overlap (cars/supercar, film/filming)
            if (tok.length >= 5) {
                for (let g = 0; g <= tok.length - 3 && g < 12; g++) {
                    addFeature('g:' + tok.slice(g, g + 3), 0.32 * tfWeight);
                }
            }

            // Adjacent semantic bigrams
            if (i > 0) {
                addFeature('b:' + tokens[i - 1] + '_' + tok, 0.45);
            }
        }

        let norm = 0;
        for (let i = 0; i < FALLBACK_DIM; i++) norm += vec[i] * vec[i];
        norm = Math.sqrt(norm);
        if (norm > 1e-6) {
            for (let i = 0; i < FALLBACK_DIM; i++) vec[i] /= norm;
        }

        return vec;
    }

    /**
     * Compute authentic Google Gemini Embedding 2 (3072d) via official SDK
     */
    async embedWithGemini(text) {
        if (!text || typeof text !== 'string' || !text.trim()) return null;
        const ai = getGenAI();
        if (!ai) return null;

        try {
            const res = await ai.models.embedContent({
                model: 'models/gemini-embedding-2',
                contents: text.slice(0, 2500)
            });
            const values = res.embeddings?.[0]?.values;
            if (Array.isArray(values) && values.length === GEMINI_DIM) {
                const vec = new Float32Array(values);
                // L2 Normalize
                let norm = 0;
                for (let i = 0; i < GEMINI_DIM; i++) norm += vec[i] * vec[i];
                norm = Math.sqrt(norm);
                if (norm > 1e-6) {
                    for (let i = 0; i < GEMINI_DIM; i++) vec[i] /= norm;
                }
                return vec;
            }
        } catch (err) {
            console.warn('embedWithGemini error:', err.message);
        }
        return null;
    }

    /**
     * Build weighted semantic representation of an Instagram item
     */
    getItemText(item, analysesMap = null) {
        if (!item) return '';
        const colNames = Array.isArray(item.collectionNames) ? item.collectionNames.join(' ') :
            Array.isArray(item.collections) ? item.collections.map(c => c.name || c).join(' ') : '';
        const hashStr = (item.hashtags || []).map(h => String(h || '').replace(/^#/, '')).join(' ');
        const an = analysesMap ? (analysesMap[String(item.id)] || analysesMap[item.instagramId] || analysesMap[item.code]) : null;
        const anText = an ? `${an.genre || ''} ${an.hook_type || ''} ${an.visual_hook || ''}`.trim() : '';

        const parts = [
            colNames ? `${colNames} ${colNames} ${colNames}` : '',
            hashStr ? `${hashStr} ${hashStr}` : '',
            anText ? `${anText} ${anText}` : '',
            item.username || '',
            item.fullName || '',
            item.caption || '',
            item.audioInfo?.title || item.audioTitle || '',
            item.ocrText || '',
            item.imageDescription || ''
        ];
        return parts.filter(Boolean).join(' ');
    }

    /**
     * Embed single item (local + Gemini if available)
     */
    embedItem(item) {
        if (!item || !item.id) return null;
        const sid = String(item.id);
        this.itemLexCache.delete(sid);
        const text = this.getItemText(item);
        const localVec = this.vectorizeTextLocal(text);
        this.embeddings.set(sid, localVec);
        return localVec;
    }

    /**
     * Embed single item with Google Gemini Embedding 2 asynchronously
     */
    async embedItemWithGeminiAsync(item) {
        if (!item || !item.id) return null;
        const sid = String(item.id);
        if (this.geminiEmbeddings.has(sid)) return this.geminiEmbeddings.get(sid);

        const text = this.getItemText(item);
        const geminiVec = await this.embedWithGemini(text);
        if (geminiVec) {
            this.geminiEmbeddings.set(sid, geminiVec);
            return geminiVec;
        }
        return this.embedItem(item);
    }

    /**
     * Cosine similarity between two float unit vectors of identical length
     */
    cosineSimilarity(vecA, vecB) {
        if (!vecA || !vecB || vecA.length !== vecB.length) return 0;
        let dot = 0;
        for (let i = 0; i < vecA.length; i++) {
            dot += vecA[i] * vecB[i];
        }
        return dot;
    }

    /**
     * Compute 64d perceptual visual embedding (4x4 spatial RGB layout + HSV aesthetic histogram + gradients)
     * Zero API cost using local lovell/sharp.
     */
    async computeVisualVector(imagePath) {
        if (!sharpLib || !imagePath || !fs.existsSync(imagePath)) return null;
        try {
            const raw = await sharpLib(imagePath)
                .rotate()
                .resize(16, 16, { fit: 'cover' })
                .removeAlpha()
                .raw()
                .toBuffer();
            if (!raw || raw.length < 16 * 16 * 3) return null;

            const vec = new Float32Array(VISUAL_DIM);
            const blockSums = new Float32Array(48); // 4x4 grid * 3 channels
            const hueBins = new Float32Array(8);
            const lumBins = new Float32Array(4);
            let satSum = 0;
            let warmSum = 0;
            let topLum = 0;
            let botLum = 0;
            let edgeEnergy = 0;

            for (let y = 0; y < 16; y++) {
                const by = Math.floor(y / 4);
                for (let x = 0; x < 16; x++) {
                    const bx = Math.floor(x / 4);
                    const idx = (y * 16 + x) * 3;
                    const r = raw[idx] / 255;
                    const g = raw[idx + 1] / 255;
                    const b = raw[idx + 2] / 255;

                    const bIdx = (by * 4 + bx) * 3;
                    blockSums[bIdx] += r;
                    blockSums[bIdx + 1] += g;
                    blockSums[bIdx + 2] += b;

                    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
                    lumBins[Math.min(3, Math.floor(lum * 4))]++;
                    if (y < 8) topLum += lum;
                    else botLum += lum;

                    const maxC = Math.max(r, g, b);
                    const minC = Math.min(r, g, b);
                    const d = maxC - minC;
                    const sat = maxC > 1e-4 ? d / maxC : 0;
                    satSum += sat;
                    warmSum += (r - b);

                    if (d > 1e-4) {
                        let h = 0;
                        if (maxC === r) h = ((g - b) / d) % 6;
                        else if (maxC === g) h = (b - r) / d + 2;
                        else h = (r - g) / d + 4;
                        if (h < 0) h += 6;
                        const hBin = Math.min(7, Math.floor((h / 6) * 8));
                        hueBins[hBin] += sat;
                    }

                    if (x > 0) {
                        const prev = (y * 16 + (x - 1)) * 3;
                        const pLum = (0.299 * raw[prev] + 0.587 * raw[prev + 1] + 0.114 * raw[prev + 2]) / 255;
                        edgeEnergy += Math.abs(lum - pLum);
                    }
                }
            }

            // 48 spatial color-layout dims (centered so bright vs moody have clear angular separation)
            for (let i = 0; i < 48; i++) {
                vec[i] = (blockSums[i] / 16) - 0.5;
            }
            // 8 hue histogram dims + 4 luminance bins + 4 global aesthetic cues
            for (let i = 0; i < 8; i++) vec[48 + i] = hueBins[i] / 64;
            for (let i = 0; i < 4; i++) vec[56 + i] = lumBins[i] / 256;
            vec[60] = satSum / 256;
            vec[61] = warmSum / 256;
            vec[62] = (topLum - botLum) / 128;
            vec[63] = edgeEnergy / 240;

            let norm = 0;
            for (let i = 0; i < VISUAL_DIM; i++) norm += vec[i] * vec[i];
            norm = Math.sqrt(norm);
            if (norm > 1e-6) {
                for (let i = 0; i < VISUAL_DIM; i++) vec[i] /= norm;
            }
            return vec;
        } catch (_) {
            return null;
        }
    }

    /**
     * Initialize engine on server boot
     */
    init(contentItems = [], collections = []) {
        console.log(`⚡ Initializing Google Gemini & EmbeddingGemma 2 Engine for ${contentItems.length} items...`);
        const t0 = Date.now();

        this.loadCachedEmbeddings();
        this.loadCachedVisualEmbeddings();

        let newlyEmbedded = 0;
        for (const item of contentItems) {
            const sid = String(item.id);
            if (!this.embeddings.has(sid)) {
                this.embedItem(item);
                newlyEmbedded++;
            }
        }

        if (newlyEmbedded > 0) {
            this.saveCachedEmbeddings();
        }

        this.buildCollectionCentroids(contentItems, collections);
        this.isInitialized = true;
        const elapsed = Date.now() - t0;
        console.log(`✅ EmbeddingGemma 2 Engine active: ${this.embeddings.size} local vectors, ${this.geminiEmbeddings.size} Gemini 3072d vectors, ${this.visualEmbeddings.size} visual 64d vectors, ${this.collectionCentroids.size} centroids in ${elapsed}ms.`);

        return {
            totalIndexed: this.embeddings.size,
            geminiIndexed: this.geminiEmbeddings.size,
            visualIndexed: this.visualEmbeddings.size,
            newlyEmbedded,
            centroidsCount: this.collectionCentroids.size,
            elapsedMs: elapsed
        };
    }

    /**
     * Compute centroids for all Instagram collections
     */
    buildCollectionCentroids(contentItems = [], collections = []) {
        this.collectionCentroids.clear();

        for (const col of collections) {
            if (!col || !col.id) continue;
            const cid = String(col.id);

            const colItems = contentItems.filter(item => {
                if (Array.isArray(item.collectionIds) && item.collectionIds.map(String).includes(cid)) return true;
                if (Array.isArray(item.collections) && item.collections.some(c => String(c.id) === cid)) return true;
                return false;
            });

            const centroid = new Float32Array(FALLBACK_DIM);
            if (colItems.length > 0) {
                for (const item of colItems) {
                    const vec = this.embeddings.get(String(item.id));
                    if (vec) {
                        for (let d = 0; d < FALLBACK_DIM; d++) centroid[d] += vec[d];
                    }
                }
            } else {
                const nameVec = this.vectorizeTextLocal(`${col.name || ''} ${col.slug || ''}`);
                centroid.set(nameVec);
            }

            let norm = 0;
            for (let d = 0; d < FALLBACK_DIM; d++) norm += centroid[d] * centroid[d];
            norm = Math.sqrt(norm);
            if (norm > 1e-6) {
                for (let d = 0; d < FALLBACK_DIM; d++) centroid[d] /= norm;
            }

            this.collectionCentroids.set(cid, centroid);
        }
    }

    /**
     * Cached per-item normalized & tokenized lexical profile to avoid re-running
     * Unicode regex normalization across 15,000+ items on every search or similar lookup.
     */
    _getItemLexicalProfile(item) {
        if (!item) return null;
        const sid = item.id !== undefined && item.id !== null ? String(item.id) : '';
        const colIdsLen = Array.isArray(item.collectionIds) ? item.collectionIds.length : 0;
        const colsLen = Array.isArray(item.collections) ? item.collections.length : 0;
        const colNamesLen = Array.isArray(item.collectionNames) ? item.collectionNames.length : 0;
        const hashLen = Array.isArray(item.hashtags) ? item.hashtags.length : 0;

        if (sid) {
            const cached = this.itemLexCache.get(sid);
            if (
                cached &&
                cached.rawCaption === item.caption &&
                cached.rawUsername === item.username &&
                cached.rawOcr === item.ocrText &&
                cached.colIdsLen === colIdsLen &&
                cached.colsLen === colsLen &&
                cached.colNamesLen === colNamesLen &&
                cached.hashLen === hashLen
            ) {
                return cached;
            }
        }

        const tokenizeWords = (str) => {
            if (!str) return [];
            return normalizeForSearch(str).split(/\s+/).map(w => w.replace(/^[#@]+/, '')).filter(w => w.length >= 2);
        };

        const captionNorm = normalizeForSearch(item.caption || '');
        const captionWords = captionNorm.split(/\s+/).map(w => w.replace(/^[#@]+/, '')).filter(w => w.length >= 2);
        const userWords = tokenizeWords(`${item.username || ''} ${item.fullName || ''}`);
        const ocrWords = tokenizeWords(item.ocrText || '');
        const hashWords = (Array.isArray(item.hashtags) ? item.hashtags : [])
            .map(h => normalizeForSearch(String(h)).replace(/^[#@]+/, ''))
            .filter(h => h.length >= 2);

        const colStr = Array.isArray(item.collectionNames) ? item.collectionNames.join(' ') :
            Array.isArray(item.collections) ? item.collections.map(c => c.name || c).join(' ') : '';
        const colWords = tokenizeWords(colStr);
        const audioWords = tokenizeWords(`${item.audioInfo?.title || item.audioTitle || ''} ${item.audioArtist || ''}`);

        const colKeys = new Set();
        if (Array.isArray(item.collectionIds)) item.collectionIds.forEach(c => c && colKeys.add(String(c)));
        if (Array.isArray(item.collections)) item.collections.forEach(c => {
            const v = typeof c === 'object' ? String(c.id || '') : String(c || '');
            if (v) colKeys.add(v);
        });

        const simTokens = new Set();
        for (const w of captionWords) {
            if (w.length >= 3 && !STOP_WORDS.has(w)) simTokens.add(w);
        }
        for (const h of hashWords) {
            if (h.length >= 3 && !STOP_WORDS.has(h)) simTokens.add(h);
        }
        for (const cn of tokenizeWords(Array.isArray(item.collectionNames) ? item.collectionNames.join(' ') : '')) {
            if (cn.length >= 3 && !STOP_WORDS.has(cn)) simTokens.add(cn);
        }

        const profile = {
            rawCaption: item.caption,
            rawUsername: item.username,
            rawOcr: item.ocrText,
            colIdsLen,
            colsLen,
            colNamesLen,
            hashLen,
            captionNorm,
            captionWords,
            userWords,
            ocrWords,
            hashWords,
            colWords,
            audioWords,
            colKeys,
            simTokens
        };

        if (sid) {
            if (this.itemLexCache.size > 50000) this.itemLexCache.clear();
            this.itemLexCache.set(sid, profile);
        }
        return profile;
    }

    /**
     * Find semantically & visually similar items ("More like this") across the ENTIRE vault.
     * Blends clean v2 vectors, shared collection context, meaningful token/hashtag overlap,
     * and 3072d Gemini similarity whenever both items have Gemini vectors.
     */
    findSimilar(targetItemId, contentItems = [], limit = 8) {
        const sid = String(targetItemId);
        const baseIdOf = (idStr) => (/^\d+/.test(idStr) ? idStr.split('_')[0] : idStr);
        const cleanSid = baseIdOf(sid);
        const targetItem = contentItems.find(it => String(it.id) === sid || baseIdOf(String(it.id)) === cleanSid) || null;
        const resolvedSid = targetItem ? String(targetItem.id) : sid;

        let targetLocalVec = this.embeddings.get(resolvedSid);
        if (!targetLocalVec && targetItem) targetLocalVec = this.embedItem(targetItem);
        const targetGeminiVec = this.geminiEmbeddings.get(resolvedSid) || this.geminiEmbeddings.get(cleanSid) || null;
        const targetVisualVec = this.visualEmbeddings.get(resolvedSid) || this.visualEmbeddings.get(cleanSid) || null;
        if (!targetLocalVec && !targetGeminiVec && !targetVisualVec) return [];

        const targetProfile = targetItem ? this._getItemLexicalProfile(targetItem) : null;
        const targetCols = targetProfile ? targetProfile.colKeys : new Set();
        const targetToks = targetProfile ? targetProfile.simTokens : new Set();

        const scored = [];
        for (const item of contentItems) {
            const curId = String(item.id);
            if (curId === resolvedSid || baseIdOf(curId) === cleanSid) continue;

            let itemLocalVec = this.embeddings.get(curId);
            if (!itemLocalVec) itemLocalVec = this.embedItem(item);

            const localSim = (targetLocalVec && itemLocalVec)
                ? Math.max(0, this.cosineSimilarity(targetLocalVec, itemLocalVec))
                : 0;

            let geminiSim = 0;
            if (targetGeminiVec) {
                const itemG = this.geminiEmbeddings.get(curId) || this.geminiEmbeddings.get(curId.split('_')[0]);
                if (itemG && itemG.length === targetGeminiVec.length) {
                    geminiSim = Math.max(0, this.cosineSimilarity(targetGeminiVec, itemG));
                }
            }

            let visualSim = 0;
            if (targetVisualVec) {
                const itemVis = this.visualEmbeddings.get(curId) || this.visualEmbeddings.get(baseIdOf(curId));
                if (itemVis && itemVis.length === targetVisualVec.length) {
                    visualSim = Math.max(0, this.cosineSimilarity(targetVisualVec, itemVis));
                }
            }

            const candProfile = this._getItemLexicalProfile(item);

            let colOverlap = 0;
            if (targetCols.size > 0 && candProfile && candProfile.colKeys.size > 0) {
                const candCols = candProfile.colKeys;
                let shared = 0;
                candCols.forEach(c => { if (targetCols.has(c)) shared++; });
                if (shared > 0) {
                    colOverlap = shared / Math.sqrt(targetCols.size * candCols.size);
                }
            }

            let tokJaccard = 0;
            if (targetToks.size > 0 && candProfile && candProfile.simTokens.size > 0) {
                const candToks = candProfile.simTokens;
                let inter = 0;
                targetToks.forEach(t => { if (candToks.has(t)) inter++; });
                if (inter > 0) tokJaccard = inter / (targetToks.size + candToks.size - inter);
            }

            let rawCombined;
            if (visualSim > 0) {
                rawCombined = targetToks.size <= 2
                    ? (visualSim * 0.42) + (localSim * 0.32) + (colOverlap * 0.20) + (tokJaccard * 0.16) + (geminiSim * 0.30)
                    : (localSim * 0.42) + (visualSim * 0.22) + (colOverlap * 0.22) + (tokJaccard * 0.20) + (geminiSim * 0.30);
            } else {
                rawCombined = (localSim * 0.50) + (colOverlap * 0.25) + (tokJaccard * 0.25) + (geminiSim * 0.35);
            }

            const combined = Math.min(0.98, rawCombined);

            if (combined > 0.16) {
                scored.push({
                    ...item,
                    similarity: combined,
                    ...(visualSim > 0 ? { visualSimilarity: Math.round(visualSim * 100) } : {}),
                    relevanceScore: Math.min(98, Math.max(35, Math.round(combined * 100)))
                });
            }
        }

        scored.sort((a, b) => b.similarity - a.similarity || (b.views || 0) - (a.views || 0));
        return scored.slice(0, limit);
    }

    /**
     * High-Precision Hybrid Semantic Search (Word-Boundary Exactness + Coverage Weighting + Clean Vector Cosine)
     */
    searchSemantic(query, contentItems = [], limit = 500, collectionId = null, extraOpts = {}) {
        if (!query || typeof query !== 'string' || contentItems.length === 0) return [];

        const { normalizedQuery, primaryTokens, expandedTokens } = expandQueryTokens(query);
        if (expandedTokens.length === 0) return [];

        const cleanMeaningful = primaryTokens.filter(t => !STOP_WORDS.has(t));
        const activePrimary = cleanMeaningful.length > 0 ? cleanMeaningful : primaryTokens;
        const activePrimarySet = new Set(activePrimary);
        const queryTokensToScore = expandedTokens.filter(t => !STOP_WORDS.has(t) || activePrimarySet.has(t));

        const queryVec = this.vectorizeTextLocal(queryTokensToScore.join(' ') || normalizedQuery);
        const analysesMap = extraOpts.analysesMap || {};
        const queryGeminiVec = extraOpts.queryGeminiVec || null;
        const scored = [];

        let candidates = contentItems;
        if (collectionId && collectionId !== 'all') {
            const colIds = String(collectionId).split(',').map(s => s.trim()).filter(Boolean);
            if (!colIds.includes('all')) {
                candidates = contentItems.filter(item => {
                    const cids = (item.collectionIds || []).map(String);
                    const cols = (item.collections || []).map(c => String(c.id));
                    return colIds.some(cid => cids.includes(cid) || cols.includes(cid));
                });
            }
        }

        const tokenizeWords = (str) => {
            if (!str) return [];
            return normalizeForSearch(str).split(/\s+/).map(w => w.replace(/^[#@]+/, '')).filter(w => w.length >= 2);
        };
        const matchesWordList = (words, tok) => {
            for (let i = 0; i < words.length; i++) {
                const w = words[i];
                if (w === tok) return 1.0;
                if (tok.length >= 4 && w.startsWith(tok) && w.length <= tok.length + 5) return 0.85;
            }
            return 0;
        };

        for (const item of candidates) {
            const sid = String(item.id);
            let vec = this.embeddings.get(sid);
            if (!vec) vec = this.embedItem(item);

            const sim = Math.max(0, this.cosineSimilarity(queryVec, vec));
            const profile = this._getItemLexicalProfile(item);
            const captionNorm = profile.captionNorm;
            const captionWords = profile.captionWords;
            const userWords = profile.userWords;
            const ocrWords = profile.ocrWords;
            const hashWords = profile.hashWords;
            const colWords = profile.colWords;
            const audioWords = profile.audioWords;

            const an = analysesMap[sid] || analysesMap[item.instagramId] || analysesMap[item.code];
            const analysisWords = an ? tokenizeWords(`${an.genre || ''} ${an.hook_type || ''} ${an.visual_hook || ''} ${an.verbal_or_text_hook || ''} ${an.executive_diagnosis?.one_sentence_summary || ''}`) : [];

            let lexicalRaw = 0;
            let matchedPrimaryCount = 0;

            for (const cleanToken of queryTokensToScore) {
                if (!cleanToken || cleanToken.length < 2) continue;
                const isPrimary = activePrimarySet.has(cleanToken);
                const weight = isPrimary ? 1.0 : 0.6;
                let tokenHit = false;

                const hHit = matchesWordList(hashWords, cleanToken);
                if (hHit > 0) { lexicalRaw += Math.round(24 * hHit * weight); tokenHit = true; }

                const uHit = matchesWordList(userWords, cleanToken);
                if (uHit > 0) { lexicalRaw += Math.round(22 * uHit * weight); tokenHit = true; }

                const colHit = matchesWordList(colWords, cleanToken);
                if (colHit > 0) { lexicalRaw += Math.round(22 * colHit * weight); tokenHit = true; }

                const capHit = matchesWordList(captionWords, cleanToken);
                if (capHit > 0) { lexicalRaw += Math.round(18 * capHit * weight); tokenHit = true; }

                const ocrHit = matchesWordList(ocrWords, cleanToken);
                if (ocrHit > 0) { lexicalRaw += Math.round(15 * ocrHit * weight); tokenHit = true; }

                const audHit = matchesWordList(audioWords, cleanToken);
                if (audHit > 0) { lexicalRaw += Math.round(12 * audHit * weight); tokenHit = true; }

                const anHit = matchesWordList(analysisWords, cleanToken);
                if (anHit > 0) { lexicalRaw += Math.round(18 * anHit * weight); tokenHit = true; }

                if (tokenHit && isPrimary) matchedPrimaryCount++;
            }

            const phrase = activePrimary.join(' ');
            const phraseBonus = (activePrimary.length >= 2 && captionNorm.includes(phrase)) ? 18 : 0;
            const coverage = activePrimary.length > 0 ? (matchedPrimaryCount / activePrimary.length) : 1;

            let geminiBoost = 0;
            if (queryGeminiVec) {
                const gVec = this.geminiEmbeddings.get(sid);
                if (gVec) {
                    const gSim = this.cosineSimilarity(queryGeminiVec, gVec);
                    if (gSim > 0.25) geminiBoost = Math.round(gSim * 30);
                }
            }

            const cappedLexical = Math.min(54, lexicalRaw) * (0.45 + 0.55 * coverage);
            const semanticScore = sim * 32;
            const engagementBoost = Math.min(5, Math.log10((Number(item.views || item.likes || 0)) + 1) * 0.75);
            const rawScore = cappedLexical + phraseBonus + semanticScore + geminiBoost + ((lexicalRaw > 0 || semanticScore >= 10) ? engagementBoost : 0);

            if (lexicalRaw > 0 || geminiBoost >= 12 || sim >= 0.32) {
                const relevanceScore = Math.min(98, Math.round(rawScore));
                if (relevanceScore >= 22) {
                    scored.push({
                        ...item,
                        relevanceScore,
                        similarity: sim,
                        isAnalyzed: Boolean(an)
                    });
                }
            }
        }

        scored.sort((a, b) => b.relevanceScore - a.relevanceScore || (b.views || 0) - (a.views || 0));
        return scored.slice(0, limit);
    }

    /**
     * Ask Your Vault (Full-Vault Hybrid RAG Assistant with Multi-Turn Chat & Expert Modes)
     */
    async askVault(question, contentItems = [], options = {}) {
        if (!question || typeof question !== 'string') throw new Error('Question is required');
        const ai = getGenAI();
        if (!ai) throw new Error('GEMINI_API_KEY is not configured');

        const {
            collectionId = 'all',
            mode = 'strategist',
            history = [],
            analysesMap = {},
            collections = []
        } = options || {};

        let scopedItems = contentItems;
        let scopeLabel = 'Entire Saved Vault';
        if (collectionId && collectionId !== 'all') {
            const colIds = String(collectionId).split(',').map(s => s.trim()).filter(Boolean);
            scopedItems = contentItems.filter(item => {
                const cids = (item.collectionIds || []).map(String);
                const cols = (item.collections || []).map(c => String(c.id));
                return colIds.some(cid => cids.includes(cid) || cols.includes(cid));
            });
            const matchedCol = collections.find(c => colIds.includes(String(c.id)));
            scopeLabel = matchedCol ? `Collection "${matchedCol.name}"` : `Selected Collection(s)`;
        }

        // Compute optional Gemini 3072d query embedding boost WITHOUT blinding out unembedded items
        let queryGeminiVec = null;
        if (this.geminiEmbeddings.size > 0) {
            try {
                queryGeminiVec = await this.embedWithGemini(question);
            } catch (_) {}
        }

        // Full-vault hybrid retrieval across ALL scopedItems
        let relevantReels = this.searchSemantic(question, scopedItems, 12, 'all', {
            analysesMap,
            queryGeminiVec
        });

        // Graceful fallback to top-engaging items in the scope when query is broad (e.g. "summarize my collection")
        if (relevantReels.length === 0 && scopedItems.length > 0) {
            relevantReels = [...scopedItems]
                .sort((a, b) => (Number(b.views || 0) + Number(b.likes || 0) * 5) - (Number(a.views || 0) + Number(a.likes || 0) * 5))
                .slice(0, 10)
                .map(r => ({
                    ...r,
                    relevanceScore: 65,
                    isAnalyzed: Boolean(analysesMap[String(r.id)] || analysesMap[r.instagramId] || analysesMap[r.code])
                }));
        }

        const citedContext = relevantReels.map((r, idx) => {
            const an = analysesMap[String(r.id)] || analysesMap[r.instagramId] || analysesMap[r.code];
            return {
                index: idx + 1,
                id: r.id,
                username: `@${r.username || 'unknown'}`,
                type: r.type || 'reel',
                caption: (r.caption || '').slice(0, 420),
                views: r.views || 0,
                likes: r.likes || 0,
                collections: r.collectionNames || (r.collections || []).map(c => c.name || c),
                audio: r.audioInfo?.title || 'Original/Unknown',
                ocr: (r.ocrText || '').slice(0, 140),
                ...(an ? {
                    forensicGenre: an.genre || '',
                    forensicHookType: an.hook_type || '',
                    forensicVisualHook: (an.visual_hook || '').slice(0, 140),
                    viralityScore: an.estimated_virality_score || null
                } : {})
            };
        });

        const recentHistory = Array.isArray(history)
            ? history.slice(-6).map(m => `${m.role === 'assistant' ? 'Assistant' : 'User'}: ${String(m.text || '').slice(0, 400)}`).join('\n')
            : '';

        const isEnglishQuery = !/[\u0600-\u06FF]/.test(question);

        const modeDirectiveEn = {
            strategist: 'Deliver sharp creative strategy & actionable patterns extracted directly from these saved posts.',
            scriptwriter: 'Turn the retrieved reels into 1 ready-to-shoot 25–35s Reel Script (0–2s visual/verbal hook, 2–20s body beats, 20–30s loop CTA + on-screen text).',
            hooks: 'Extract & adapt 8 high-retention opening hooks (Visual + Spoken/Text) modeled directly on the retrieved reels.',
            brands_voxo: 'Apply VOXO AI Fashion Studio lens: show how to pitch or produce AI modeling photoshoots, studio-level campaigns & UGC shoots (~90% realistic look, 80–90% accuracy) inspired by these saved references.'
        }[mode] || 'Deliver sharp creative strategy & actionable patterns.';

        const modeDirectiveAr = {
            strategist: 'قدّم تحليل استراتيجي عميق وخطوات عملية واضحة مستخلصة مباشرة من الفيديوهات المحفوظة دي.',
            scriptwriter: 'اكتب اسكريبت ريل كامل جاهز للتصوير (25–35 ثانية: هوك 0-2 ثانية بصري وكلامي + جسم الفيديو + قفلة اللوب والـ CTA) مستوحى من الريلز المسترجعة.',
            hooks: 'استخرج وصمّم 8 هوكس قوية جداً لأول ثانيتين (الهوك البصري + النص المكتوب على الشاشة) مستوحاة من الريلز دي.',
            brands_voxo: 'وجّه الإجابة من زاوية VOXO AI Fashion Studio: إزاي نحوّل أفكار البراندات دي لحملات تصوير بموديلز AI أو سيشنات استوديو وUGC (واقعية ~90% ودقة منتج 80–90%).'
        }[mode] || 'قدّم تحليل استراتيجي عميق وخطوات عملية.';

        const vaultSummaryLine = `Scope: ${scopeLabel} (${scopedItems.length} items searched out of ${contentItems.length} total in vault; ${Object.keys(analysesMap || {}).length} items deep-analyzed).`;

        const systemPrompt = isEnglishQuery
            ? `You are the Elite AI Creative Director & Vault Intelligence Copilot for Mahmoud Madi (VOXO Labs (@voxolabs.ai) Studio).
${vaultSummaryLine}
${recentHistory ? `\nCONVERSATION HISTORY:\n${recentHistory}\n` : ''}
Current User Question: "${question}"

Top Retrieved Saved Posts from Vault (ranked by hybrid relevance + forensic match):
${JSON.stringify(citedContext, null, 2)}

MODE DIRECTIVE (${mode}): ${modeDirectiveEn}

OUTPUT RULES:
1. Write in crisp, high-signal English with standard Markdown headings (###, ####) and bullet/numbered lists (never put trailing '#' on headings).
2. Explicitly cite relevant saved creators by @username and explain what technique/hook/angle made their post work.
3. Never invent creators outside the context above; if a query needs broader inspiration, note what's in the cited posts cleanly.
4. At the VERY END on its own line, append exactly 3 helpful follow-up questions separated by " | " prefixed with "FOLLOW_UPS: " (same language as the user's question).`
            : `أنت المساعد الإبداعي الذكي والمستشار الاستراتيجي الشخصي لخزينة المحتوى المحفوظة (Instagram Vault) لدى المهندس محمود ماضي في VOXO Labs (@voxolabs.ai).
${vaultSummaryLine}
${recentHistory ? `\nسياق المحادثة السابقة:\n${recentHistory}\n` : ''}
سؤال المستخدم الحالي: "${question}"

أهم المنشورات والريلز المسترجعة من الخزينة (مرتبة حسب الصلة والتشابه والتحليل الفيروسي):
${JSON.stringify(citedContext, null, 2)}

توجيه الوضع الحالي (${mode}): ${modeDirectiveAr}

قواعد الرد:
1. جاوب بالعامية المصرية الاحترافية السلسة مع مصطلحات تسويق وإنتاج دقيقة بالإنجليزية، واستخدم عناوين Markdown واضحة (### ، #### بدون # في آخر السطر).
2. استشهد صراحةً بصناع المحتوى المذكورين في السياق بالـ @username (مثلاً: "زي ما عمل @username في الريل بتاعه...") واشرح ليه الفكرة أو الهوك بتاعهم نجح.
3. ما تخترعش حسابات مش موجودة في البيانات فوق.
4. في آخر سطر خالص من الإجابة لوحده، اكتب 3 اقتراحات لأسئلة متابعة ذكية بنفس اللغة مفصولة بـ " | " وتبدأ بـ "FOLLOW_UPS: ".`;

        let answerText = '';
        let modelUsed = '';
        const candidateModels = (mode === 'scriptwriter' || mode === 'brands_voxo')
            ? ['gemini-3-flash-preview', 'gemini-3.1-flash-lite']
            : ['gemini-3.1-flash-lite', 'gemini-3-flash-preview'];

        for (const modelName of candidateModels) {
            try {
                const response = await ai.models.generateContent({
                    model: modelName,
                    contents: systemPrompt
                });
                if (response && response.text && response.text.trim()) {
                    answerText = response.text.trim();
                    modelUsed = modelName;
                    break;
                }
            } catch (err) {
                console.warn(`Model ${modelName} failed for askVault:`, err.message);
            }
        }

        let followUpSuggestions = [];
        if (answerText) {
            const fuMatch = answerText.match(/\n?FOLLOW_UPS:\s*(.+)$/i);
            if (fuMatch && fuMatch[1]) {
                followUpSuggestions = fuMatch[1]
                    .split('|')
                    .map(s => s.trim().replace(/^["'-•]+|["']+$/g, '').trim())
                    .filter(s => s.length > 4)
                    .slice(0, 3);
                answerText = answerText.slice(0, fuMatch.index).trim();
            }
        }

        if (!answerText) {
            answerText = isEnglishQuery
                ? 'Unable to generate an AI answer right now. Check GEMINI_API_KEY and try again.'
                : 'لم يتمكن المحرك من توليد إجابة في الوقت الحالي. يرجى التحقق من مفتاح Gemini API والمحاولة مجدداً.';
        }

        return {
            success: true,
            question,
            answer: answerText,
            modelUsed: modelUsed || 'none',
            mode,
            collectionId,
            scopeLabel,
            totalSearched: scopedItems.length,
            matchCount: relevantReels.length,
            followUpSuggestions,
            citedReels: relevantReels.slice(0, 8).map(r => ({
                id: r.id,
                username: r.username,
                type: r.type,
                captionPreview: (r.caption || '').slice(0, 110),
                views: r.views || 0,
                likes: r.likes || 0,
                collections: r.collectionNames || (r.collections || []).map(c => c.name || c),
                relevanceScore: r.relevanceScore || 75,
                isAnalyzed: Boolean(r.isAnalyzed || analysesMap[String(r.id)]),
                localThumbnail: `/api/thumbnails/${r.id}`,
                instagramUrl: r.instagramUrl || `https://instagram.com/p/${r.code || r.instagramId || r.id}`
            }))
        };
    }

    /**
     * Start Background Batch Vectorization using Google Gemini Embedding 2
     */
    async startBackgroundBatchEmbedding(contentItems = [], batchLimit = 100) {
        if (this.batchStatus.isRunning) return this.batchStatus;
        const ai = getGenAI();
        if (!ai) throw new Error('GEMINI_API_KEY is not configured');

        const toEmbed = contentItems.filter(i => !this.geminiEmbeddings.has(String(i.id))).slice(0, batchLimit);
        if (toEmbed.length === 0) {
            return { message: 'All items already have Gemini 3072d embeddings', total: this.geminiEmbeddings.size };
        }

        this.batchStatus = {
            isRunning: true,
            total: toEmbed.length,
            processed: 0,
            failed: 0,
            startedAt: new Date().toISOString()
        };

        (async () => {
            const chunkSize = 8;
            for (let i = 0; i < toEmbed.length; i += chunkSize) {
                const chunk = toEmbed.slice(i, i + chunkSize);
                await Promise.all(chunk.map(async item => {
                    try {
                        const vec = await this.embedItemWithGeminiAsync(item);
                        if (vec) this.batchStatus.processed++;
                        else this.batchStatus.failed++;
                    } catch (e) {
                        this.batchStatus.failed++;
                    }
                }));
                this.saveCachedEmbeddings();
                await new Promise(r => setTimeout(r, 600));
            }
            this.batchStatus.isRunning = false;
            console.log(`🏁 Gemini Embedding 2 batch completed: ${this.batchStatus.processed} new vectors saved.`);
        })().catch(err => {
            this.batchStatus.isRunning = false;
            console.error('Batch embedding worker error:', err);
        });

        return this.batchStatus;
    }

    /**
     * Persistence logic (Loads both 3072d Gemini vectors and 256d fallback vectors)
     */
    loadCachedEmbeddings() {
        // 1. Load Gemini 3072d embeddings
        try {
            if (fs.existsSync(GEMINI_EMBEDDINGS_FILE)) {
                const raw = JSON.parse(fs.readFileSync(GEMINI_EMBEDDINGS_FILE, 'utf8'));
                if (raw && typeof raw === 'object') {
                    for (const [id, arr] of Object.entries(raw)) {
                        if (Array.isArray(arr) && arr.length === GEMINI_DIM) {
                            this.geminiEmbeddings.set(String(id), new Float32Array(arr));
                        }
                    }
                    console.log(`📦 Loaded ${this.geminiEmbeddings.size} Google Gemini 3072d vectors from ${GEMINI_EMBEDDINGS_FILE}`);
                }
            }
        } catch (e) {
            console.warn('⚠️ Could not load Gemini embeddings:', e.message);
        }

        // 2. Load Fallback 256d embeddings (only if v2 schema matches; otherwise auto-rebuild clean vectors)
        try {
            if (fs.existsSync(LEGACY_EMBEDDINGS_FILE)) {
                const raw = JSON.parse(fs.readFileSync(LEGACY_EMBEDDINGS_FILE, 'utf8'));
                if (raw && typeof raw === 'object' && raw.version === EMBEDDINGS_SCHEMA_VERSION && raw.vectors && typeof raw.vectors === 'object') {
                    for (const [id, arr] of Object.entries(raw.vectors)) {
                        if (Array.isArray(arr) && arr.length === FALLBACK_DIM) {
                            this.embeddings.set(String(id), new Float32Array(arr));
                        }
                    }
                    console.log(`📦 Loaded ${this.embeddings.size} clean v${EMBEDDINGS_SCHEMA_VERSION} local vectors from ${LEGACY_EMBEDDINGS_FILE}`);
                } else {
                    console.log(`♻️ Detected stale v1 embeddings index — rebuilding clean v${EMBEDDINGS_SCHEMA_VERSION} position-invariant vectors...`);
                }
            }
        } catch (e) {
            console.warn('⚠️ Could not load fallback embeddings:', e.message);
        }
    }

    saveCachedEmbeddings() {
        const dataDir = path.dirname(GEMINI_EMBEDDINGS_FILE);
        if (!fs.existsSync(dataDir)) {
            fs.mkdirSync(dataDir, { recursive: true });
        }

        // Save Gemini 3072d embeddings
        if (this.geminiEmbeddings.size > 0) {
            try {
                const outGemini = {};
                for (const [id, vec] of this.geminiEmbeddings.entries()) {
                    outGemini[id] = Array.from(vec);
                }
                fs.writeFileSync(GEMINI_EMBEDDINGS_FILE, JSON.stringify(outGemini), 'utf8');
            } catch (e) {
                console.error('❌ Failed saving Gemini embeddings:', e.message);
            }
        }

        // Save fallback v2 256d embeddings
        if (this.embeddings.size > 0) {
            try {
                const vectors = {};
                for (const [id, vec] of this.embeddings.entries()) {
                    vectors[id] = Array.from(vec);
                }
                fs.writeFileSync(LEGACY_EMBEDDINGS_FILE, JSON.stringify({
                    version: EMBEDDINGS_SCHEMA_VERSION,
                    dim: FALLBACK_DIM,
                    vectors
                }), 'utf8');
            } catch (e) {
                console.error('❌ Failed saving fallback embeddings:', e.message);
            }
        }
    }

    loadCachedVisualEmbeddings() {
        try {
            if (fs.existsSync(VISUAL_EMBEDDINGS_FILE)) {
                const raw = JSON.parse(fs.readFileSync(VISUAL_EMBEDDINGS_FILE, 'utf8'));
                const vecMap = raw?.vectors && typeof raw.vectors === 'object' ? raw.vectors : raw;
                if (vecMap && typeof vecMap === 'object') {
                    for (const [id, arr] of Object.entries(vecMap)) {
                        if (Array.isArray(arr) && arr.length === VISUAL_DIM) {
                            this.visualEmbeddings.set(String(id), new Float32Array(arr));
                        }
                    }
                    console.log(`👁️ Loaded ${this.visualEmbeddings.size} visual 64d perceptual vectors from ${VISUAL_EMBEDDINGS_FILE}`);
                }
            }
        } catch (e) {
            console.warn('⚠️ Could not load visual embeddings:', e.message);
        }
    }

    saveCachedVisualEmbeddings() {
        const dataDir = path.dirname(VISUAL_EMBEDDINGS_FILE);
        if (!fs.existsSync(dataDir)) {
            fs.mkdirSync(dataDir, { recursive: true });
        }
        if (this.visualEmbeddings.size > 0) {
            try {
                const vectors = {};
                for (const [id, vec] of this.visualEmbeddings.entries()) {
                    vectors[id] = Array.from(vec, v => Number(v.toFixed(4)));
                }
                fs.writeFileSync(VISUAL_EMBEDDINGS_FILE, JSON.stringify({ dim: VISUAL_DIM, vectors }), 'utf8');
            } catch (e) {
                console.error('❌ Failed saving visual embeddings:', e.message);
            }
        }
    }

    async startVisualBatchIndexing(contentItems = [], thumbDir, limit = 1500) {
        if (this.visualBatchStatus.isRunning) return this.visualBatchStatus;
        if (!sharpLib || !thumbDir || !fs.existsSync(thumbDir)) {
            return { ...this.visualBatchStatus, message: 'Sharp or thumbnails directory unavailable' };
        }

        let diskFiles = new Set();
        try {
            diskFiles = new Set(fs.readdirSync(thumbDir));
        } catch (_) {}

        const resolveThumbFile = (item) => {
            const sid = String(item.id || '');
            const cleanId = sid.split('_')[0];
            for (const ext of ['jpg', 'webp', 'png']) {
                if (diskFiles.has(`${sid}.${ext}`)) return path.join(thumbDir, `${sid}.${ext}`);
                if (cleanId && diskFiles.has(`${cleanId}.${ext}`)) return path.join(thumbDir, `${cleanId}.${ext}`);
            }
            return '';
        };

        const queue = [];
        for (const item of contentItems) {
            const sid = String(item.id || '');
            if (!sid || this.visualEmbeddings.has(sid)) continue;
            const fp = resolveThumbFile(item);
            if (fp) {
                queue.push({ sid, fp });
                if (queue.length >= limit) break;
            }
        }

        if (queue.length === 0) {
            return { isRunning: false, total: 0, processed: 0, failed: 0, totalVisualIndexed: this.visualEmbeddings.size, message: 'All cached thumbnails already have visual vectors' };
        }

        this.visualBatchStatus = {
            isRunning: true,
            total: queue.length,
            processed: 0,
            failed: 0,
            startedAt: new Date().toISOString()
        };

        (async () => {
            for (let i = 0; i < queue.length; i++) {
                const { sid, fp } = queue[i];
                try {
                    const vec = await this.computeVisualVector(fp);
                    if (vec) {
                        this.visualEmbeddings.set(sid, vec);
                        this.visualBatchStatus.processed++;
                    } else {
                        this.visualBatchStatus.failed++;
                    }
                } catch (_) {
                    this.visualBatchStatus.failed++;
                }
                if ((i + 1) % 25 === 0) {
                    await new Promise(r => setImmediate(r));
                }
                if ((i + 1) % 200 === 0) {
                    this.saveCachedVisualEmbeddings();
                }
            }
            this.saveCachedVisualEmbeddings();
            this.visualBatchStatus.isRunning = false;
            console.log(`👁️ Visual 64d indexing finished: ${this.visualBatchStatus.processed} new vectors (total ${this.visualEmbeddings.size}).`);
        })().catch(() => {
            this.visualBatchStatus.isRunning = false;
        });

        return this.visualBatchStatus;
    }

    /**
     * Search Collections by Query Centroids
     */
    searchCollections(query, collections = [], limit = 12) {
        if (!query || typeof query !== 'string' || collections.length === 0) return [];
        const queryVec = this.vectorizeTextLocal(query);
        const scored = [];

        for (const col of collections) {
            if (!col || !col.id) continue;
            const cid = String(col.id);
            const centroid = this.collectionCentroids.get(cid) || this.vectorizeTextLocal(col.name);
            const sim = this.cosineSimilarity(queryVec, centroid);
            scored.push({
                ...col,
                similarity: sim,
                matchConfidence: Math.round(Math.max(0, sim) * 100)
            });
        }

        scored.sort((a, b) => b.similarity - a.similarity);
        return scored.slice(0, limit);
    }

    /**
     * Generate High-Level AI Meta Clusters
     */
    generateMetaClusters(contentItems = [], collections = []) {
        const result = [];
        for (const meta of META_CLUSTERS) {
            const metaVec = this.metaClusterVectors.get(meta.id);
            const matchedItemIds = new Set();
            const matchedCols = [];

            for (const col of collections) {
                const cid = String(col.id);
                const centroid = this.collectionCentroids.get(cid);
                if (centroid) {
                    const sim = this.cosineSimilarity(metaVec, centroid);
                    if (sim >= 0.18 || meta.keywords.some(k => (col.slug || col.name || '').includes(k))) {
                        matchedCols.push({ id: col.id, name: col.name, count: col.count || 0 });
                    }
                }
            }

            for (const item of contentItems) {
                const vec = this.embeddings.get(String(item.id));
                if (vec && this.cosineSimilarity(metaVec, vec) >= 0.22) {
                    matchedItemIds.add(String(item.id));
                }
            }

            if (matchedItemIds.size >= 5 || matchedCols.length > 0) {
                result.push({
                    id: meta.id,
                    name: meta.name,
                    icon: meta.icon,
                    badge: 'EmbeddingGemma 2 Meta',
                    type: 'meta_cluster',
                    description: meta.description,
                    count: matchedItemIds.size,
                    matchedCollections: matchedCols,
                    items: Array.from(matchedItemIds)
                });
            }
        }
        return result;
    }
}

const engine = new EmbeddingGemmaEngine();
module.exports = engine;
