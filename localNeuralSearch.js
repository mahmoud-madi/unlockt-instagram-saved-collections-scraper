/**
 * Local Offline Neural Vision-Text Search Engine (@huggingface/transformers ONNX)
 *
 * Supports:
 *  - 'clip-b32'    : Xenova/clip-vit-base-patch32 (512d, Int8 quantized ONNX, fast)
 *  - 'siglip2-b16' : onnx-community/siglip2-base-patch16-224-ONNX (768d, multilingual Pro)
 *
 * Compact Int8 binary storage in data/local_neural_index.json + data/local_neural_vectors.bin.
 * Models load lazily on demand (never during server boot) and cache into data/models/.
 */

const fs = require('fs');
const path = require('path');

let sharpLib = null;
try { sharpLib = require('sharp'); } catch (_) {}

const NEURAL_INDEX_META_FILE = path.join(__dirname, 'data', 'local_neural_index.json');
const NEURAL_INDEX_BIN_FILE = path.join(__dirname, 'data', 'local_neural_vectors.bin');
const MODELS_CACHE_DIR = path.join(__dirname, 'data', 'models');

const MODEL_PROFILES = {
    'clip-b32': {
        id: 'Xenova/clip-vit-base-patch32',
        kind: 'clip',
        dim: 512,
        label: 'CLIP ViT-B/32 (Fast Local)'
    },
    'siglip2-b16': {
        id: 'onnx-community/siglip2-base-patch16-224-ONNX',
        kind: 'siglip',
        dim: 768,
        label: 'SigLIP 2 Base (Multilingual Pro)'
    }
};

function l2Normalize(arr) {
    const out = new Float32Array(arr.length);
    let norm = 0;
    for (let i = 0; i < arr.length; i++) norm += arr[i] * arr[i];
    norm = Math.sqrt(norm);
    if (norm > 1e-8) {
        for (let i = 0; i < arr.length; i++) out[i] = arr[i] / norm;
    }
    return out;
}

class LocalNeuralSearch {
    constructor() {
        this.modelProfile = 'clip-b32';
        this.modelId = MODEL_PROFILES['clip-b32'].id;
        this.dim = MODEL_PROFILES['clip-b32'].dim;
        this.ids = [];
        this.idToSlot = new Map();
        this.scales = [];
        this.vectors = new Int8Array(0);
        this.textQueryCache = new Map();
        this._searchResultCache = new Map();

        this._runtime = null;
        this._loadedProfile = null;
        this._loadPromise = null;
        this._packageAvailable = null;

        this.batchStatus = {
            isRunning: false,
            stopRequested: false,
            modelProfile: this.modelProfile,
            total: 0,
            processed: 0,
            failed: 0,
            startedAt: null,
            lastError: ''
        };

        this.loadIndexSync();
    }

    isPackageInstalled() {
        if (this._packageAvailable !== null) return this._packageAvailable;
        try {
            require.resolve('@huggingface/transformers');
            this._packageAvailable = true;
        } catch (_) {
            this._packageAvailable = false;
        }
        return this._packageAvailable;
    }

    hasIndexedVectors() {
        return this.ids.length > 0 && this.vectors.length >= this.ids.length * this.dim;
    }

    loadIndexSync() {
        try {
            if (!fs.existsSync(NEURAL_INDEX_META_FILE) || !fs.existsSync(NEURAL_INDEX_BIN_FILE)) return;
            const meta = JSON.parse(fs.readFileSync(NEURAL_INDEX_META_FILE, 'utf8'));
            const bin = fs.readFileSync(NEURAL_INDEX_BIN_FILE);
            const dim = Number(meta?.dim || 512);
            const ids = Array.isArray(meta?.ids) ? meta.ids.map(String) : [];
            const scales = Array.isArray(meta?.scales) ? meta.scales.map(Number) : [];
            if (ids.length === 0 || scales.length !== ids.length || bin.byteLength < ids.length * dim) return;

            this.modelProfile = MODEL_PROFILES[meta.modelProfile] ? meta.modelProfile : 'clip-b32';
            this.modelId = meta.modelId || MODEL_PROFILES[this.modelProfile].id;
            this.dim = dim;
            this.ids = ids;
            this.scales = scales;
            this.idToSlot = new Map();
            for (let i = 0; i < ids.length; i++) this.idToSlot.set(ids[i], i);

            const ab = bin.buffer.slice(bin.byteOffset, bin.byteOffset + ids.length * dim);
            this.vectors = new Int8Array(ab);
            this._searchResultCache.clear();
        } catch (e) {
            console.warn('⚠️ Could not load local neural vector index:', e.message);
        }
    }

    saveIndexSync() {
        try {
            const dir = path.dirname(NEURAL_INDEX_META_FILE);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            const meta = {
                version: 1,
                modelProfile: this.modelProfile,
                modelId: this.modelId,
                dim: this.dim,
                ids: this.ids,
                scales: this.scales,
                updatedAt: new Date().toISOString()
            };
            fs.writeFileSync(NEURAL_INDEX_META_FILE, JSON.stringify(meta), 'utf8');
            const usedBytes = this.ids.length * this.dim;
            const buf = Buffer.from(this.vectors.buffer, this.vectors.byteOffset, usedBytes);
            fs.writeFileSync(NEURAL_INDEX_BIN_FILE, buf);
        } catch (e) {
            console.error('❌ Failed saving local neural index:', e.message);
        }
    }

    _appendVector(itemId, floatVec) {
        const sid = String(itemId);
        if (!floatVec || floatVec.length !== this.dim) return;
        let maxAbs = 1e-6;
        for (let i = 0; i < this.dim; i++) {
            const a = Math.abs(floatVec[i]);
            if (a > maxAbs) maxAbs = a;
        }
        const scale = maxAbs / 127;

        let slot = this.idToSlot.get(sid);
        if (slot === undefined) {
            slot = this.ids.length;
            this.ids.push(sid);
            this.scales.push(scale);
            this.idToSlot.set(sid, slot);

            const needed = (slot + 1) * this.dim;
            if (this.vectors.length < needed) {
                const nextCap = Math.max(needed, Math.ceil((this.ids.length + 128) * 1.25) * this.dim);
                const nextBuf = new Int8Array(nextCap);
                nextBuf.set(this.vectors);
                this.vectors = nextBuf;
            }
        } else {
            this.scales[slot] = scale;
        }

        const off = slot * this.dim;
        for (let i = 0; i < this.dim; i++) {
            this.vectors[off + i] = Math.max(-127, Math.min(127, Math.round(floatVec[i] / scale)));
        }
        this._searchResultCache.clear();
    }

    async loadModel(requestedProfile = null) {
        const profileKey = MODEL_PROFILES[requestedProfile] ? requestedProfile : (this.modelProfile || 'clip-b32');
        if (this._runtime && this._loadedProfile === profileKey) return this._runtime;
        if (this._loadPromise && this._loadingProfile === profileKey) return this._loadPromise;

        this._loadingProfile = profileKey;
        this._loadPromise = (async () => {
            const hf = await import('@huggingface/transformers');
            if (!fs.existsSync(MODELS_CACHE_DIR)) fs.mkdirSync(MODELS_CACHE_DIR, { recursive: true });
            if (hf.env) {
                hf.env.cacheDir = MODELS_CACHE_DIR;
                hf.env.allowLocalModels = true;
            }

            const spec = MODEL_PROFILES[profileKey];
            const modelId = spec.id;
            const tokenizer = await hf.AutoTokenizer.from_pretrained(modelId);
            const processor = await hf.AutoProcessor.from_pretrained(modelId);

            let textModel;
            let visionModel;
            if (spec.kind === 'siglip') {
                const SigText = hf.SiglipTextModel || hf.AutoModel;
                const SigVis = hf.SiglipVisionModel || hf.AutoModel;
                textModel = await SigText.from_pretrained(modelId, { dtype: 'q8' });
                visionModel = await SigVis.from_pretrained(modelId, { dtype: 'q8' });
            } else {
                textModel = await hf.CLIPTextModelWithProjection.from_pretrained(modelId, { dtype: 'q8' });
                visionModel = await hf.CLIPVisionModelWithProjection.from_pretrained(modelId, { dtype: 'q8' });
            }

            this._runtime = { hf, spec, profileKey, tokenizer, processor, textModel, visionModel };
            this._loadedProfile = profileKey;
            this.modelProfile = profileKey;
            this.modelId = modelId;
            this.dim = spec.dim;
            return this._runtime;
        })();

        try {
            return await this._loadPromise;
        } finally {
            this._loadPromise = null;
        }
    }

    async encodeText(queryText, profileOverride = null) {
        const clean = String(queryText || '').trim();
        if (!clean) return null;
        const prof = profileOverride || this.modelProfile || 'clip-b32';
        const cacheKey = `${prof}::${clean.toLowerCase()}`;
        if (this.textQueryCache.has(cacheKey)) return this.textQueryCache.get(cacheKey);

        const rt = await this.loadModel(prof);
        const prompts = [clean, `a photo of ${clean}`];
        const inputs = rt.tokenizer(prompts, {
            padding: rt.spec.kind === 'siglip' ? 'max_length' : true,
            truncation: true
        });
        const outputs = await rt.textModel(inputs);
        const tensor = outputs.text_embeds || outputs.pooler_output || outputs.last_hidden_state;
        const data = tensor?.data;
        const dims = tensor?.dims || [];
        if (!data || dims.length < 2) return null;

        const d = dims[dims.length - 1];
        const avg = new Float32Array(d);
        for (let i = 0; i < d; i++) {
            avg[i] = ((data[i] || 0) + (data[d + i] || 0)) * 0.5;
        }
        const normed = l2Normalize(avg);

        if (this.textQueryCache.size >= 256) {
            const firstKey = this.textQueryCache.keys().next().value;
            this.textQueryCache.delete(firstKey);
        }
        this.textQueryCache.set(cacheKey, normed);
        return normed;
    }

    async encodeImage(imagePath, profileOverride = null) {
        if (!imagePath || !fs.existsSync(imagePath)) return null;
        const prof = profileOverride || this.modelProfile || 'clip-b32';
        const rt = await this.loadModel(prof);
        const RawImage = rt.hf.RawImage;

        let imageObj = null;
        try {
            imageObj = await RawImage.read(imagePath);
        } catch (_) {
            if (sharpLib) {
                const { data, info } = await sharpLib(imagePath)
                    .rotate()
                    .resize(224, 224, { fit: 'cover' })
                    .removeAlpha()
                    .raw()
                    .toBuffer({ resolveWithObject: true });
                imageObj = new RawImage(new Uint8Array(data), info.width, info.height, 3);
            }
        }
        if (!imageObj) return null;

        const imageInputs = await rt.processor(imageObj);
        const outputs = await rt.visionModel(imageInputs);
        const tensor = outputs.image_embeds || outputs.pooler_output || outputs.last_hidden_state;
        const data = tensor?.data;
        if (!data || data.length < this.dim) return null;

        const vec = new Float32Array(this.dim);
        for (let i = 0; i < this.dim; i++) vec[i] = data[i];
        return l2Normalize(vec);
    }

    async searchByText(queryText, allowedIdSet = null, topK = 300) {
        const out = new Map();
        if (!this.hasIndexedVectors() || !queryText || !String(queryText).trim()) {
            return out;
        }

        const cleanLower = String(queryText).trim().toLowerCase();
        const cacheKey = !allowedIdSet ? `${this.modelProfile}|${this.ids.length}|${topK}|${cleanLower}` : '';
        if (cacheKey) {
            const cached = this._searchResultCache.get(cacheKey);
            if (cached && (Date.now() - cached.at) < 60000) {
                return new Map(cached.entries);
            }
        }

        let qVec = null;
        try {
            qVec = await this.encodeText(queryText, this.modelProfile);
        } catch (_) {
            return out;
        }
        if (!qVec || qVec.length !== this.dim) return out;

        const dim = this.dim;
        const dim4 = dim - (dim % 4);
        const isSiglip = this.modelProfile === 'siglip2-b16';
        const scored = [];
        const vecs = this.vectors;
        const scales = this.scales;
        const ids = this.ids;

        for (let i = 0; i < ids.length; i++) {
            const sid = ids[i];
            if (allowedIdSet && !allowedIdSet.has(sid) && !allowedIdSet.has(sid.split('_')[0])) continue;

            const scale = scales[i] || 0;
            if (scale <= 0) continue;

            const off = i * dim;
            let dot = 0;
            let j = 0;
            for (; j < dim4; j += 4) {
                dot += qVec[j] * vecs[off + j]
                    + qVec[j + 1] * vecs[off + j + 1]
                    + qVec[j + 2] * vecs[off + j + 2]
                    + qVec[j + 3] * vecs[off + j + 3];
            }
            for (; j < dim; j++) {
                dot += qVec[j] * vecs[off + j];
            }
            const rawCos = dot * scale;
            const norm01 = isSiglip
                ? Math.max(0, Math.min(1, (rawCos - 0.05) / 0.12))
                : Math.max(0, Math.min(1, (rawCos - 0.19) / 0.14));
            const calibratedPct = Math.round(norm01 * 100);
            if (calibratedPct >= 30) {
                scored.push({ sid, rawCos: Number(rawCos.toFixed(4)), calibratedPct });
            }
        }

        scored.sort((a, b) => b.rawCos - a.rawCos);
        const limit = Math.min(topK, scored.length);
        for (let i = 0; i < limit; i++) {
            out.set(scored[i].sid, { rawCos: scored[i].rawCos, calibratedPct: scored[i].calibratedPct });
        }

        if (cacheKey) {
            if (this._searchResultCache.size >= 128) {
                const oldestKey = this._searchResultCache.keys().next().value;
                this._searchResultCache.delete(oldestKey);
            }
            this._searchResultCache.set(cacheKey, { at: Date.now(), entries: [...out.entries()] });
        }
        return out;
    }

    findVisualTwinsByItemId(itemId, allowedIdSet = null, topK = 6) {
        if (!this.hasIndexedVectors() || !itemId) return [];
        const rawId = String(itemId).trim();
        let slot = this.idToSlot.get(rawId);
        if (slot === undefined) {
            const clean = rawId.split('_')[0];
            if (clean) slot = this.idToSlot.get(clean);
        }
        if (slot === undefined) return [];

        const dim = this.dim;
        const dim4 = dim - (dim % 4);
        const qOff = slot * dim;
        const qScale = this.scales[slot] || 0;
        if (qScale <= 0) return [];

        const isSiglip = this.modelProfile === 'siglip2-b16';
        const candidates = [];
        const vecs = this.vectors;
        const scales = this.scales;
        const ids = this.ids;

        for (let i = 0; i < ids.length; i++) {
            if (i === slot) continue;
            const sid = ids[i];
            if (allowedIdSet && !allowedIdSet.has(sid) && !allowedIdSet.has(sid.split('_')[0])) continue;

            const scale = scales[i] || 0;
            if (scale <= 0) continue;

            const off = i * dim;
            let dot = 0;
            let j = 0;
            for (; j < dim4; j += 4) {
                dot += vecs[qOff + j] * vecs[off + j]
                    + vecs[qOff + j + 1] * vecs[off + j + 1]
                    + vecs[qOff + j + 2] * vecs[off + j + 2]
                    + vecs[qOff + j + 3] * vecs[off + j + 3];
            }
            for (; j < dim; j++) {
                dot += vecs[qOff + j] * vecs[off + j];
            }
            const rawCos = dot * qScale * scale;
            const norm01 = isSiglip
                ? Math.max(0, Math.min(1, (rawCos - 0.48) / 0.42))
                : Math.max(0, Math.min(1, (rawCos - 0.52) / 0.40));
            const calibratedPct = Math.round(norm01 * 100);
            candidates.push({
                id: sid,
                rawCos: Number(rawCos.toFixed(4)),
                calibratedPct
            });
        }

        candidates.sort((a, b) => b.rawCos - a.rawCos);
        const filtered = candidates.filter(c => c.calibratedPct >= 28);
        const picked = filtered.length >= topK ? filtered : candidates;
        return picked.slice(0, topK);
    }

    searchByVector(qVec, allowedIdSet = null, topK = 36) {
        if (!this.hasIndexedVectors() || !qVec || qVec.length !== this.dim) return [];
        const dim = this.dim;
        const dim4 = dim - (dim % 4);
        const isSiglip = this.modelProfile === 'siglip2-b16';
        const candidates = [];
        const vecs = this.vectors;
        const scales = this.scales;
        const ids = this.ids;

        for (let i = 0; i < ids.length; i++) {
            const sid = ids[i];
            if (allowedIdSet && !allowedIdSet.has(sid) && !allowedIdSet.has(sid.split('_')[0])) continue;

            const scale = scales[i] || 0;
            if (scale <= 0) continue;

            const off = i * dim;
            let dot = 0;
            let j = 0;
            for (; j < dim4; j += 4) {
                dot += qVec[j] * vecs[off + j]
                    + qVec[j + 1] * vecs[off + j + 1]
                    + qVec[j + 2] * vecs[off + j + 2]
                    + qVec[j + 3] * vecs[off + j + 3];
            }
            for (; j < dim; j++) {
                dot += qVec[j] * vecs[off + j];
            }
            const rawCos = dot * scale;
            const norm01 = isSiglip
                ? Math.max(0, Math.min(1, (rawCos - 0.48) / 0.42))
                : Math.max(0, Math.min(1, (rawCos - 0.52) / 0.40));
            const calibratedPct = Math.round(norm01 * 100);
            candidates.push({
                id: sid,
                rawCos: Number(rawCos.toFixed(4)),
                calibratedPct
            });
        }

        candidates.sort((a, b) => b.rawCos - a.rawCos);
        return candidates.slice(0, Math.max(1, Math.min(500, topK)));
    }

    stopBatchNeuralIndexing() {
        if (this.batchStatus.isRunning) {
            this.batchStatus.stopRequested = true;
        }
        return { ...this.batchStatus };
    }

    async startBatchNeuralIndexing(contentItems = [], thumbDir, opts = {}) {
        if (this.batchStatus.isRunning) return { ...this.batchStatus };
        if (!this.isPackageInstalled()) throw new Error('@huggingface/transformers is not installed');
        if (!thumbDir || !fs.existsSync(thumbDir)) throw new Error('Thumbnails directory is unavailable');

        const profileKey = MODEL_PROFILES[opts.modelProfile] ? opts.modelProfile : (this.modelProfile || 'clip-b32');
        if (profileKey !== this.modelProfile && this.ids.length > 0 && opts.resetIfChanged !== false) {
            this.ids = [];
            this.scales = [];
            this.idToSlot.clear();
            this.vectors = new Int8Array(0);
            this.modelProfile = profileKey;
            this.modelId = MODEL_PROFILES[profileKey].id;
            this.dim = MODEL_PROFILES[profileKey].dim;
            this._searchResultCache.clear();
        }

        const limit = Math.min(25000, Math.max(20, Number(opts.limit || 20000)));
        const colFilter = String(opts.collectionId || 'all').trim();

        let diskMap = new Map();
        try {
            for (const f of fs.readdirSync(thumbDir)) {
                const m = /^(.+?)\.(jpg|jpeg|webp|png)$/i.exec(f);
                if (m && (!diskMap.has(m[1]) || m[2].toLowerCase() === 'jpg')) {
                    diskMap.set(m[1], path.join(thumbDir, f));
                }
            }
        } catch (_) {}

        const scoped = colFilter !== 'all'
            ? contentItems.filter(it => (it.collectionIds || []).map(String).includes(colFilter))
            : contentItems;

        const queue = [];
        for (const it of scoped) {
            const sid = String(it?.id || '');
            if (!sid || this.idToSlot.has(sid)) continue;
            const clean = sid.split('_')[0];
            const fp = diskMap.get(sid) || (clean ? diskMap.get(clean) : '') || diskMap.get(`${sid}_c0`) || '';
            if (fp) {
                queue.push({ sid, fp });
                if (queue.length >= limit) break;
            }
        }

        if (queue.length === 0) {
            return {
                isRunning: false,
                stopRequested: false,
                modelProfile: profileKey,
                total: 0,
                processed: 0,
                failed: 0,
                neuralIndexedCount: this.ids.length,
                message: 'All cached thumbnails in scope already have local neural vectors'
            };
        }

        this.batchStatus = {
            isRunning: true,
            stopRequested: false,
            modelProfile: profileKey,
            total: queue.length,
            processed: 0,
            failed: 0,
            startedAt: new Date().toISOString(),
            lastError: ''
        };

        (async () => {
            await this.loadModel(profileKey);
            for (let i = 0; i < queue.length; i++) {
                if (this.batchStatus.stopRequested) break;
                const { sid, fp } = queue[i];
                try {
                    const vec = await this.encodeImage(fp, profileKey);
                    if (vec) {
                        this._appendVector(sid, vec);
                        this.batchStatus.processed++;
                    } else {
                        this.batchStatus.failed++;
                    }
                } catch (err) {
                    this.batchStatus.failed++;
                    this.batchStatus.lastError = err.message;
                }
                if (this.batchStatus.processed > 0 && this.batchStatus.processed % 120 === 0) {
                    this.saveIndexSync();
                }
                if ((i + 1) % 2 === 0) {
                    await new Promise(r => setTimeout(r, 15));
                } else {
                    await new Promise(r => setImmediate(r));
                }
            }
            this.saveIndexSync();
            this.batchStatus.isRunning = false;
            this.batchStatus.stopRequested = false;
            console.log(`🧠 Local Neural (${profileKey}) indexing finished: ${this.batchStatus.processed} new (${this.ids.length} total).`);
        })().catch(err => {
            this.batchStatus.isRunning = false;
            this.batchStatus.lastError = err.message;
        });

        return { ...this.batchStatus, neuralIndexedCount: this.ids.length };
    }

    getStatus() {
        return {
            neuralAvailable: this.isPackageInstalled(),
            neuralIndexedCount: this.ids.length,
            neuralModelProfile: this.modelProfile,
            neuralModelId: this.modelId,
            neuralProfiles: MODEL_PROFILES,
            neuralBatchStatus: { ...this.batchStatus }
        };
    }
}

const instance = new LocalNeuralSearch();
module.exports = instance;
module.exports.LocalNeuralSearch = LocalNeuralSearch;
module.exports.MODEL_PROFILES = MODEL_PROFILES;
