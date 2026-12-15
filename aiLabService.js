// ==============================================================================
// UNLOCKT - REEL FORENSICS / MULTIMODAL VIRAL ANALYSIS AGENT
// Inspired by Meta Ranking Framework & Reel Forensics Taxonomy v2.0.0
// Developed for Mahmoud Madi | VOXO Labs (@voxolabs.ai)
// ==============================================================================

require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const fs = require('fs');
const path = require('path');

const ANALYSES_FILE = path.join(__dirname, 'data', 'ai-analyses.json');
const REMIXES_FILE = path.join(__dirname, 'data', 'ai-remixes.json');
const THUMBNAILS_DIR = path.join(__dirname, 'thumbnails');

let _analysesMemCache = { mtimeMs: -1, data: null };
let _remixesMemCache = { mtimeMs: -1, data: null };

function ensureFiles() {
    if (!fs.existsSync(path.dirname(ANALYSES_FILE))) {
        fs.mkdirSync(path.dirname(ANALYSES_FILE), { recursive: true });
    }
    if (!fs.existsSync(ANALYSES_FILE)) {
        fs.writeFileSync(ANALYSES_FILE, JSON.stringify({}, null, 2), 'utf8');
    }
    if (!fs.existsSync(REMIXES_FILE)) {
        fs.writeFileSync(REMIXES_FILE, JSON.stringify([], null, 2), 'utf8');
    }
}

function loadAnalyses() {
    ensureFiles();
    try {
        const st = fs.statSync(ANALYSES_FILE);
        if (_analysesMemCache.data && _analysesMemCache.mtimeMs === st.mtimeMs) {
            return _analysesMemCache.data;
        }
        const parsed = JSON.parse(fs.readFileSync(ANALYSES_FILE, 'utf8'));
        _analysesMemCache = { mtimeMs: st.mtimeMs, data: parsed };
        return parsed;
    } catch (e) {
        return {};
    }
}

function saveAnalyses(data) {
    ensureFiles();
    const tmp = `${ANALYSES_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, ANALYSES_FILE);
    try {
        const st = fs.statSync(ANALYSES_FILE);
        _analysesMemCache = { mtimeMs: st.mtimeMs, data };
    } catch (_) {
        _analysesMemCache = { mtimeMs: -1, data: null };
    }
}

function deleteAnalysis(id) {
    const clean = String(id || '').trim();
    const analyses = loadAnalyses();
    let deleted = false;
    for (const k of Object.keys(analyses)) {
        if (String(k) === clean || String(k).split('_')[0] === clean.split('_')[0]) {
            delete analyses[k];
            deleted = true;
        }
    }
    if (deleted) saveAnalyses(analyses);
    return { deleted, count: Object.keys(analyses).length };
}

function loadRemixes() {
    ensureFiles();
    try {
        const st = fs.statSync(REMIXES_FILE);
        if (_remixesMemCache.data && _remixesMemCache.mtimeMs === st.mtimeMs) {
            return _remixesMemCache.data;
        }
        const parsed = JSON.parse(fs.readFileSync(REMIXES_FILE, 'utf8'));
        _remixesMemCache = { mtimeMs: st.mtimeMs, data: parsed };
        return parsed;
    } catch (e) {
        return [];
    }
}

function saveRemixes(data) {
    ensureFiles();
    const tmp = `${REMIXES_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, REMIXES_FILE);
    try {
        const st = fs.statSync(REMIXES_FILE);
        _remixesMemCache = { mtimeMs: st.mtimeMs, data };
    } catch (_) {
        _remixesMemCache = { mtimeMs: -1, data: null };
    }
}

// Resilient Gemini Invoker
async function callGemini(parts, responseMimeType = 'application/json', opts = {}) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
        throw new Error('GEMINI_API_KEY is not configured in .env');
    }

    const defaultModels = ['gemini-3.1-flash-lite', 'gemini-3-flash-preview'];
    const deepModels = ['gemini-3-flash-preview', 'gemini-3.1-flash-lite'];
    const models = opts.deep ? deepModels : defaultModels;

    let lastError = null;

    for (const model of models) {
        try {
            const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: AbortSignal.timeout(opts.deep ? 180000 : 60000),
                body: JSON.stringify({
                    contents: [{ parts }],
                    generationConfig: responseMimeType ? { responseMimeType } : undefined
                })
            });

            const data = await response.json();
            if (response.ok && data.candidates?.[0]?.content?.parts?.[0]?.text) {
                return {
                    modelUsed: model,
                    text: data.candidates[0].content.parts[0].text
                };
            } else if (data.error) {
                lastError = data.error.message;
            }
        } catch (err) {
            lastError = err.message;
        }
    }

    throw new Error(`Gemini API failed across all fallback models. Last error: ${lastError}`);
}

// Local thumbnail & video paths
function findLocalVideoPath(item) {
    if (!item) return null;
    const candidates = [
        item.id,
        item.instagramId,
        item.code,
        item.id ? String(item.id).split('_')[0] : null
    ].filter(Boolean);

    for (const cid of candidates) {
        const p = path.join(__dirname, 'videos', `${cid}.mp4`);
        if (fs.existsSync(p)) return p;
    }
    return null;
}

function findThumbnailPath(item) {
    if (!item) return null;
    const candidates = [
        item.id,
        item.instagramId,
        item.code,
        item.id ? String(item.id).split('_')[0] : null
    ].filter(Boolean);

    for (const cid of candidates) {
        for (const ext of ['.jpg', '.webp', '.png']) {
            const p = path.join(__dirname, 'thumbnails', `${cid}${ext}`);
            if (fs.existsSync(p)) return p;
        }
    }
    return null;
}

function findThumbnailBase64(item) {
    const p = findThumbnailPath(item);
    if (p && fs.existsSync(p)) {
        const ext = path.extname(p).toLowerCase();
        return {
            mimeType: ext === '.png' ? 'image/png' : (ext === '.webp' ? 'image/webp' : 'image/jpeg'),
            data: fs.readFileSync(p).toString('base64')
        };
    }
    return null;
}

// Analyze a single reel with Deep Forensics v3 (real video + audio + measured pacing)
async function analyzeReel(item, forceRefresh = false) {
    if (!item) throw new Error('Reel item is required');
    const id = item.id || item.instagramId || item.code;
    if (!id) throw new Error('Reel ID missing');

    const analyses = loadAnalyses();
    const existing = analyses[id];
    const isIncomplete = existing && (!existing.executive_diagnosis || !existing.first_3_seconds_magnification || !existing.meta_algorithm_signals);
    if (existing && !forceRefresh && !isIncomplete) {
        if (!existing.localAlgorithmRouting) {
            try {
                const viralIntel = require('./viralIntelligenceEngine');
                existing.localAlgorithmRouting = await viralIntel.predictAlgorithmRouting({ item }, [], analyses);
            } catch (_) {}
        }
        return { cached: true, ...existing };
    }

    const deepAnalyzer = require('./deepVideoAnalyzer');
    const toolsHub = require('./toolsHubService');
    const videoPath = findLocalVideoPath(item);
    const thumbPath = findThumbnailPath(item);
    const parts = [];
    const tempFiles = [];
    let inputMode = 'metadata_only';
    let framesUsedCount = 0;
    let measured = null;

    // 1) Measure real facts from the file (cuts, pacing, loudness, silence)
    if (videoPath) {
        try { measured = await deepAnalyzer.measure(videoPath, id); }
        catch (e) { console.warn('[AI Forensics] measure failed:', e.message); }
    }

    // 2) Send the ACTUAL video (with audio) so Gemini sees motion and hears speech/music
    if (videoPath) {
        try {
            const proxy = await deepAnalyzer.buildProxy(videoPath, id);
            if (proxy) {
                tempFiles.push(proxy.path);
                parts.push({ inlineData: { mimeType: 'video/mp4', data: fs.readFileSync(proxy.path).toString('base64') } });
                inputMode = 'full_video_with_audio';
                framesUsedCount = Math.max(1, Math.round((measured?.analyzedSeconds || 0)));
            }
        } catch (e) { console.warn('[AI Forensics] proxy failed:', e.message); }
    }

    // 3) Fallback: 3 hook keyframes
    if (inputMode === 'metadata_only' && videoPath) {
        try {
            const tempDir = path.join(__dirname, 'data', 'temp_frames');
            const frames = await toolsHub.extractHookFrames(videoPath, tempDir, `forensic_${id}`);
            const labels = ['KEYFRAME 0.5s (opening hook):', 'KEYFRAME 1.5s (development):', 'KEYFRAME 3.0s (retention anchor):'];
            frames.forEach((f, i) => {
                tempFiles.push(f);
                parts.push({ text: labels[i] || `KEYFRAME ${i + 1}:` });
                parts.push({ inlineData: { mimeType: 'image/jpeg', data: fs.readFileSync(f).toString('base64') } });
                framesUsedCount++;
            });
            if (frames.length) inputMode = 'keyframes_only';
        } catch (_) {}
    }

    // 4) Fallback: cover thumbnail
    if (inputMode === 'metadata_only' && thumbPath) {
        try {
            const ext = path.extname(thumbPath).toLowerCase();
            parts.push({ text: 'COVER THUMBNAIL:' });
            parts.push({ inlineData: { mimeType: ext === '.png' ? 'image/png' : (ext === '.webp' ? 'image/webp' : 'image/jpeg'), data: fs.readFileSync(thumbPath).toString('base64') } });
            inputMode = 'thumbnail_only';
            framesUsedCount = 1;
        } catch (_) {}
    }

    // 5) OCR on cover (extra grounding)
    let onScreenText = '';
    try { if (thumbPath) onScreenText = await toolsHub.extractOnScreenText(thumbPath); } catch (_) {}

    const caption = item.caption || item.searchText || '';
    const audioMeta = item.audioInfo ? `${item.audioInfo.title || ''} by ${item.audioInfo.artist || ''}` : 'Original Audio / Unknown';
    const collections = (item.collectionNames || (item.collections || []).map(c => c.name || c)).join(', ');
    let visualColorHint = 'Not profiled';
    try {
        const cRec = require('./localVisualColorEngine').getColorRecord(String(id));
        if (cRec && cRec.full) {
            const topCols = Object.entries(cRec.full).filter(([, v]) => v >= 8).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k}:${v}%`);
            visualColorHint = `luma=${cRec.luma}, dark=${cRec.dark}%, bright=${cRec.bright}%, topColors=[${topCols.join(', ')}]`;
        }
    } catch (_) {}

    const views = Math.max(Number(item.views || 0), 1);
    const likes = Number(item.likes || 0);
    const comments = Number(item.comments || 0);
    const metrics = {
        views: Number(item.views || 0), likes, comments,
        likeToViewPct: Math.round((likes / views) * 10000) / 100,
        commentToViewPct: Math.round((comments / views) * 100000) / 1000,
        commentsPer1kLikes: likes ? Math.round((comments / likes) * 1000) : 0,
        engagementRatePct: Math.round(((likes + comments) / views) * 10000) / 100
    };

    const m = measured;
    const measuredBlock = m ? `MEASURED FACTS (computed by FFmpeg from the real file - treat as ground truth):
- Duration analyzed: ${m.analyzedSeconds}s | Resolution: ${m.probe.width}x${m.probe.height} @ ${m.probe.fps}fps
- Shots: ${m.shotCount} | Cuts: ${m.cutTimestamps.length} at seconds [${m.cutTimestamps.slice(0, 40).join(', ')}]
- Average shot length: ${m.avgShotLengthSec}s (longest ${m.longestShotSec}s, shortest ${m.shortestShotSec}s) | Cuts/min: ${m.cutsPerMinute}
- Cuts inside first 3 seconds: ${m.cutsInFirst3s} | Pacing class: ${m.pacingClass} | Pacing trend: ${m.pacingTrend}
- Audio present: ${m.probe.hasAudio} | Mean loudness: ${m.audio.meanVolumeDb} dB | Peak: ${m.audio.maxVolumeDb} dB
- Silence: ${m.audio.silentSeconds}s (${m.silenceRatioPct}% of video) | Audio starts at: ${m.audio.firstSoundAtSec}s` : 'MEASURED FACTS: unavailable (video file not cached locally).';

    const inputNote = inputMode === 'full_video_with_audio'
        ? 'You are given the FULL VIDEO with audio. Watch and listen to all of it. Transcribe the actual speech.'
        : (inputMode === 'keyframes_only' ? 'You only have 3 keyframes (0.5s, 1.5s, 3.0s). Do NOT invent what happens later; mark unknown parts as "غير متاح".'
            : (inputMode === 'thumbnail_only' ? 'You only have the cover image. Do NOT invent video content; mark unknown parts as "غير متاح".' : 'No visual input. Use only metadata and say what is unknown.'));

    const prompt = `ROLE: Lead Video Forensics Scientist and Instagram algorithm reverse-engineer at VOXO Labs (@voxolabs.ai).
Perform the deepest possible, evidence-based teardown of this Reel. ${inputNote}

METADATA:
- Creator: @${item.username || 'unknown'} | Audio label: ${audioMeta}
- Views ${metrics.views.toLocaleString()} | Likes ${likes.toLocaleString()} | Comments ${comments.toLocaleString()}
- Like/View ${metrics.likeToViewPct}% | Comment/View ${metrics.commentToViewPct}% | Comments per 1k likes ${metrics.commentsPer1kLikes} | Engagement ${metrics.engagementRatePct}%
- Caption: "${caption.substring(0, 1200)}"
- Cover OCR: "${onScreenText ? onScreenText.replace(/\s+/g, ' ').trim() : 'none'}"
- Visual Color & Contrast (HSV): ${visualColorHint}
- Saved in collections: ${collections || 'Uncategorized'}

${measuredBlock}

STRICT RULES:
1. EVIDENCE ONLY: every claim must point to something seen/heard/measured. Cite timestamps (e.g. "0:02"). No generic marketing filler.
2. Use the MEASURED FACTS for pacing claims; never contradict them.
3. If something cannot be determined, write "غير متاح" instead of guessing.
4. Scores are integers 0-100 and must each include a one-line "evidence".
5. Narratives in sharp Egyptian Arabic (عامية مصرية احترافية) with English technical terms. JSON keys in English snake_case. Output strictly valid JSON only.

JSON SCHEMA:
{
  "executive_diagnosis": {
    "one_sentence_summary": "", "creative_premise": "", "primary_viewer_promise": "",
    "main_viral_mechanism_hypothesis": "", "why_a_viewer_might_send": "", "why_a_viewer_might_rewatch": "",
    "why_a_viewer_might_save": "", "top_5_takeaways": ["","","","",""]
  },
  "first_3_seconds_magnification": {
    "zero_to_one_second": {"visual_trigger": "", "auditory_trigger": ""},
    "one_to_three_seconds": {"information_gap": "", "swipe_resistance_strategy": ""}
  },
  "hook_architecture": {
    "primary_hook_type": "Curiosity Gap | Pattern Interrupt | Aspirational Payoff | Negative Urgency | Contrarian Opinion | Relatable Frustration",
    "visual_hook": "", "verbal_or_text_hook": "", "clarity_rating_0_to_10": 8
  },
  "meta_algorithm_signals": {
    "watch_time_retention_mechanic": "", "share_send_propensity": "high | medium | low", "loop_seam_smoothness": ""
  },
  "instagram_audience_routing": {
    "macro_niche": "",
    "micro_niche": "",
    "sub_micro_niche": "",
    "primary_seed_cohort": "exact IG viewer type IG shows this to first in Trial Reels",
    "paradox_cross_audience": "any non-obvious or paradox audience IG routes this to (e.g. calm decompression viewers watching dark-sky fireworks) and why",
    "categorization_signals": ["visual/audio/keyword signals Meta classifier attaches"],
    "mosseri_signals": {
      "watch_time_score": 0,
      "dm_sends_score": 0,
      "rewatch_loop_score": 0,
      "save_utility_score": 0
    }
  },
  "transcript": {
    "language": "", "full_text": "verbatim speech or 'لا يوجد كلام'",
    "segments": [{"t": "0:00", "text": ""}]
  },
  "scene_timeline": [
    {"start_s": 0, "end_s": 2.1, "shot_description": "", "camera_and_editing": "", "on_screen_text": "", "audio": "", "retention_role": "hook | context | escalation | payoff | CTA | loop"}
  ],
  "pacing_analysis": {"verdict": "", "how_pacing_serves_retention": "", "weak_spots": ""},
  "audio_analysis": {
    "voice": "type, gender-neutral description, tone, energy", "speech_rate": "slow | normal | fast | none",
    "music": "genre/mood/trend status or none", "sound_effects": "", "audio_hook_in_first_3s": "", "audio_visual_sync": ""
  },
  "on_screen_text_timeline": [{"t": "0:00", "text": "", "purpose": ""}],
  "psychology": {
    "target_audience": "", "emotions_triggered": ["",""], "cognitive_biases_used": ["",""],
    "identity_or_status_trigger": "", "comment_bait_or_cta": ""
  },
  "retention_curve_prediction": [
    {"at_pct": 0, "estimated_retention_pct": 100, "reason": ""},
    {"at_pct": 25, "estimated_retention_pct": 0, "reason": ""},
    {"at_pct": 50, "estimated_retention_pct": 0, "reason": ""},
    {"at_pct": 75, "estimated_retention_pct": 0, "reason": ""},
    {"at_pct": 100, "estimated_retention_pct": 0, "reason": ""}
  ],
  "scorecard": {
    "hook_strength": {"score": 0, "evidence": ""}, "pacing": {"score": 0, "evidence": ""},
    "clarity": {"score": 0, "evidence": ""}, "emotional_pull": {"score": 0, "evidence": ""},
    "shareability": {"score": 0, "evidence": ""}, "saveability": {"score": 0, "evidence": ""},
    "loopability": {"score": 0, "evidence": ""}, "originality": {"score": 0, "evidence": ""},
    "production_quality": {"score": 0, "evidence": ""}
  },
  "weaknesses_and_risks": ["", ""],
  "what_made_it_work_vs_average_reel": "",
  "improvement_playbook": {
    "how_to_beat_it": ["","",""],
    "alternative_hooks_egyptian_arabic": ["","","","",""]
  },
  "genre": "",
  "estimated_virality_score": 0,
  "recreation_blueprint": {
    "creative_dna": "", "distinct_new_concept": "",
    "first_frame_prompt": "English text-to-image prompt",
    "voice_lines_egyptian_arabic": "full ready-to-record script", "music_and_sound_cues": ""
  }
}`;

    parts.push({ text: prompt });

    let result;
    try {
        result = await callGemini(parts, 'application/json', { deep: true });
    } finally {
        deepAnalyzer.cleanupTemp(tempFiles);
    }
    let parsed;
    try {
        parsed = JSON.parse(result.text);
    } catch (e) {
        const cleaned = result.text.replace(/```json/g, '').replace(/```/g, '').trim();
        parsed = JSON.parse(cleaned);
    }

    const record = {
        id,
        analyzedAt: new Date().toISOString(),
        modelUsed: result.modelUsed,
        analysisDepth: 'deep_v3',
        inputMode,
        hasVisualInspection: inputMode !== 'metadata_only',
        framesCount: framesUsedCount,
        hasOcr: !!onScreenText,
        onScreenText: onScreenText || '',
        measured: measured || null,
        metrics,
        reelInfo: {
            id,
            username: item.username,
            caption: caption.substring(0, 200),
            instagramUrl: item.instagramUrl || `https://www.instagram.com/p/${item.code || id}`,
            localThumbnail: item.localThumbnail || `/api/thumbnails/${id}`,
            likes: item.likes,
            views: item.views,
            collections
        },
        genre: parsed.genre || 'Viral Content',
        hook_type: parsed.hook_architecture?.primary_hook_type || 'Curiosity Gap',
        visual_hook: parsed.hook_architecture?.visual_hook || '',
        verbal_or_text_hook: parsed.hook_architecture?.verbal_or_text_hook || '',
        estimated_virality_score: parsed.estimated_virality_score || 0,
        ...parsed
    };

    // Attach semantically similar reels (Gemini Embedding 2)
    try {
        const embeddingEngine = require('./embeddingEngine');
        const rawSaved = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'saved.json'), 'utf8'));
        const similar = embeddingEngine.findSimilar(id, rawSaved.content || [], 4);
        record.similar_reels = (similar || []).map(s => ({
            id: s.id,
            username: s.username,
            type: s.type,
            similarityPct: Math.round((s.similarity || 0) * 100),
            caption: (s.caption || '').slice(0, 90),
            thumbnailUrl: `/api/thumbnails/${s.id}`
        }));
    } catch (_) {
        record.similar_reels = [];
    }

    analyses[id] = record;
    try {
        const viralIntel = require('./viralIntelligenceEngine');
        record.localAlgorithmRouting = await viralIntel.predictAlgorithmRouting({ item }, [], analyses);
    } catch (_) {}
    saveAnalyses(analyses);

    return { cached: false, ...record };
}

// Ask Your Vault (RAG AI Chat Assistant)
async function askVaultRAG(question, allItems = [], options = {}) {
    const embeddingEngine = require('./embeddingEngine');
    return await embeddingEngine.askVault(question, allItems, options);
}

function findVaultItemByAnyId(allItems, rid) {
    const s = String(rid || '').trim();
    const sBase = s.split('_')[0];
    return (allItems || []).find(i =>
        String(i.id || '') === s ||
        String(i.instagramId || '') === s ||
        String(i.code || '') === s ||
        (sBase && String(i.id || '').split('_')[0] === sBase)
    );
}

// Standalone AI Viral Hook & Mini-Script Generator Grounded in Saved Vault Reels
async function generateViralHooksAndScript(topic, allItems = [], options = {}) {
    if (!topic || typeof topic !== 'string' || !topic.trim()) {
        throw new Error('Topic or product description is required');
    }
    const {
        niche = '',
        language = 'eg_ar',
        style = 'viral_reel',
        collectionId = 'all'
    } = options || {};

    const cleanTopic = topic.trim();
    const analyses = loadAnalyses();
    let inspiredItems = [];
    let algorithmRouting = null;
    try {
        const aiSearchEngine = require('./aiSearchEngine');
        const embeddingEngine = require('./embeddingEngine');
        const sOut = await aiSearchEngine.executeSuperSearch({
            query: `${cleanTopic} ${niche}`.trim(),
            collectionId: collectionId !== 'all' ? collectionId : null,
            limit: 10,
            items: allItems,
            analysesMap: analyses,
            embeddingEngine,
            thumbDir: THUMBNAILS_DIR
        });
        inspiredItems = (sOut.results || []).slice(0, 8);
    } catch (_) {}
    if (inspiredItems.length === 0) {
        try {
            const embeddingEngine = require('./embeddingEngine');
            inspiredItems = embeddingEngine.searchSemantic(`${cleanTopic} ${niche}`, allItems, 8, collectionId, { analysesMap: analyses });
        } catch (_) {}
    }
    try {
        algorithmRouting = await require('./viralIntelligenceEngine').predictAlgorithmRouting({ ideaText: cleanTopic, niche }, allItems, analyses);
    } catch (_) {}

    if (inspiredItems.length === 0) {
        const scoped = (collectionId && collectionId !== 'all')
            ? allItems.filter(i => (i.collectionIds || []).map(String).includes(String(collectionId)))
            : allItems;
        inspiredItems = [...scoped]
            .sort((a, b) => (Number(b.views || 0) + Number(b.likes || 0) * 5) - (Number(a.views || 0) + Number(a.likes || 0) * 5))
            .slice(0, 6);
    }

    const inspirationContext = inspiredItems.map((r, idx) => {
        const an = analyses[String(r.id)] || analyses[r.instagramId] || analyses[r.code];
        return {
            ref: idx + 1,
            username: `@${r.username || 'creator'}`,
            caption: (r.caption || '').slice(0, 260),
            views: r.views || 0,
            likes: r.likes || 0,
            forensicHook: an ? `${an.hook_type || ''}: ${an.visual_hook || ''} | ${an.verbal_or_text_hook || ''}` : ''
        };
    });

    const langGuide = {
        eg_ar: 'Natural, punchy Egyptian Arabic (عامية مصرية ذكية وسلسة) keeping English production terms where helpful.',
        en: 'Crisp, modern, high-retention English — conversational and direct.',
        gulf_ar: 'Modern, executive Gulf (Khaleeji) Arabic blended naturally with English creative markers.'
    }[language] || 'Natural, punchy Egyptian Arabic.';

    const styleGuide = {
        viral_reel: 'Short-form Viral Reel (15–30s) maximizing 3s hold rate, rewatches, and DM shares.',
        brand_ad: 'Studio-level Brand Campaign / AI Modeling Ad Reel built to convert product interest into orders or inquiries.',
        ugc_shoot: 'Authentic UGC-style Creator Testimonial / Product Story feel — casual, relatable, anti-ad.',
        faceless: 'Faceless B-Roll + Bold On-Screen Text + Voiceover format with fast visual transitions.'
    }[style] || 'Short-form Viral Reel (15–30s).';

    const prompt = `ROLE: Elite Viral Hooks & Short-Form Script Architect at VOXO Labs (@voxolabs.ai) Studio.
Topic / Goal: "${cleanTopic}"
${niche ? `Niche / Industry: ${niche}` : ''}
Language: ${langGuide}
Style Format: ${styleGuide}

Top Saved Vault References to draw structural inspiration from:
${JSON.stringify(inspirationContext, null, 2)}

Produce 6 distinct scroll-stopping opening hooks (2–3 seconds each) PLUS 1 complete ready-to-shoot Mini-Script modeled on the best retention patterns in these vault saves.
Output strictly valid JSON matching this schema:
{
  "hooks": [
    {
      "type": "Curiosity Gap | Contrarian | Visual Shock | Relatable Pain | Social Proof | Specific Number",
      "hook_text": "exact spoken + on-screen opening line",
      "visual_idea": "concrete first-frame camera/action direction (1.5s)",
      "why_it_works": "brief 1-line psychological reason"
    }
  ],
  "mini_script": {
    "title": "punchy concept title",
    "hook_0_2s": "opening visual + spoken hook + big text overlay",
    "body_2_15s": "concise beat-by-beat script keeping pacing fast",
    "cta_loop": "ending CTA or seamless loop line back to frame 1",
    "caption": "ready-to-paste Instagram caption + 4-6 relevant hashtags",
    "ai_visual_prompt": "English text-to-image / AI video generation prompt for the opening shot"
  }
}`;

    const result = await callGemini([{ text: prompt }], 'application/json');
    let parsed;
    try {
        parsed = JSON.parse(result.text);
    } catch (_) {
        const cleaned = result.text.replace(/```json/g, '').replace(/```/g, '').trim();
        parsed = JSON.parse(cleaned);
    }

    return {
        success: true,
        topic: cleanTopic,
        niche,
        language,
        style,
        modelUsed: result.modelUsed,
        algorithmRouting,
        hooks: Array.isArray(parsed.hooks) ? parsed.hooks : [],
        mini_script: parsed.mini_script || {},
        inspired_by: inspiredItems.slice(0, 6).map(r => ({
            id: r.id,
            username: r.username,
            views: r.views || 0,
            likes: r.likes || 0,
            thumbnailUrl: `/api/thumbnails/${r.id}`
        }))
    };
}

// 5-in-1 Master Viral Reel Synthesizer
async function remixReels(reelIds, allItems, userCustomGoal = '', options = {}) {
    if (!Array.isArray(reelIds) || reelIds.length < 2) {
        throw new Error('Please select between 2 and 5 reels to remix.');
    }

    const { language = 'eg_ar', format = 'viral_reel' } = options || {};
    const analyses = loadAnalyses();
    const selectedAnalyses = [];

    for (const rid of reelIds.slice(0, 5)) {
        const ridStr = String(rid);
        const existingAn = analyses[ridStr] || analyses[ridStr.split('_')[0]];
        if (existingAn) {
            selectedAnalyses.push(existingAn);
        } else {
            const item = findVaultItemByAnyId(allItems, rid);
            if (item) {
                const a = await analyzeReel(item);
                selectedAnalyses.push(a);
            }
        }
    }

    if (selectedAnalyses.length < 2) {
        throw new Error('Could not gather enough analyzed reels for remixing.');
    }

    const langDirective = {
        eg_ar: 'Storyboard & Script in natural, punchy Egyptian Arabic (بالعامية المصرية الجذابة للميديا) while keeping ai_visual_prompts in crisp English.',
        en: 'Storyboard, Script, Hooks & Caption in natural, crisp English ready for immediate production.',
        gulf_ar: 'Storyboard & Script in modern Gulf (Khaleeji) Arabic while keeping ai_visual_prompts in crisp English.'
    }[language] || 'Storyboard & Script in natural Egyptian Arabic.';

    const formatDirective = {
        viral_reel: 'Target Format: High-Retention 15–30s Viral Reel engineered for DM shares and seamless loops.',
        brand_ad: 'Target Format: High-Converting Studio/AI Brand Campaign Ad showcasing the product cleanly in the first 3 seconds.',
        ugc_shoot: 'Target Format: Organic UGC-style Product Story & Creator Shoot feel with relatable storytelling.',
        faceless: 'Target Format: Faceless B-Roll + Dynamic Captions + AI Voiceover Reel.'
    }[format] || 'Target Format: High-Retention 15–30s Viral Reel.';

    const prompt = `ROLE: You are the Chief Creative Officer and Viral Media Director at VOXO Labs (@voxolabs.ai).
You are given in-depth forensic analyses of ${selectedAnalyses.length} high-performing viral reels.
Your mission is to engineer ONE MASTER VIRAL REEL (5-in-1 Fusion) that borrows the single strongest mechanism from each reel.

INPUT REEL ANALYSES:
${JSON.stringify(selectedAnalyses, null, 2)}

${userCustomGoal ? `TARGET NICHE / CLIENT CREATIVE GOAL: ${userCustomGoal}` : ''}
${formatDirective}

LANGUAGE & FORMAT:
- Output strictly valid JSON.
- ${langDirective}
- Retain clear English production and technical markers where appropriate.

JSON SCHEMA:
{
  "master_title": "punchy title for the fused concept",
  "target_audience": "specific target audience",
  "combined_formula": {
    "what_was_borrowed": [
      "Reel 1 (@user): visual pattern interrupt or opening mechanic borrowed",
      "Reel 2 (@user): curiosity gap / emotional trigger borrowed"
    ]
  },
  "alternative_hooks": [
    "Option 1 (0-2s spoken + text hook)",
    "Option 2 (0-2s contrarian/shock hook)",
    "Option 3 (0-2s visual demonstration hook)"
  ],
  "storyboard_timeline": {
    "0_to_2s": {
      "visual": "opening frame and camera movement",
      "audio": "opening SFX or voice cue",
      "on_screen_text": "bold screen overlay"
    },
    "2_to_8s": {
      "visual": "escalation cuts and product/reveal visuals",
      "audio": "voice energy and music build",
      "on_screen_text": "key proof overlay"
    },
    "8_to_15s": {
      "visual": "payoff shot and seamless loop seam",
      "audio": "closing phrase feeding back to 0:00",
      "on_screen_text": "clear CTA"
    }
  },
  "viral_psychology": "deep explanation of why this hybrid outperforms the individual reels",
  "full_shooting_script": "complete ready-to-record script with visual/actor/camera cues",
  "audio_direction": "suggested music style, BPM, and beat drop cues",
  "caption_and_hashtags": "ready-to-paste IG caption + 5 targeted hashtags",
  "ai_visual_prompts": [
    "English visual generation prompt for Shot 1 (Midjourney / VOXO / Veo)",
    "English visual generation prompt for key product/payoff frame"
  ]
}`;

    const result = await callGemini([{ text: prompt }], 'application/json', { deep: true });
    let parsed;
    try {
        parsed = JSON.parse(result.text);
    } catch (e) {
        const cleaned = result.text.replace(/```json/g, '').replace(/```/g, '').trim();
        parsed = JSON.parse(cleaned);
    }

    const remixRecord = {
        id: 'remix_' + Date.now(),
        createdAt: new Date().toISOString(),
        modelUsed: result.modelUsed,
        language,
        format,
        sourceReelCount: selectedAnalyses.length,
        sourceReels: selectedAnalyses.map(s => ({
            id: s.id,
            username: s.reelInfo?.username,
            genre: s.genre,
            hook_type: s.hook_type
        })),
        customGoal: userCustomGoal || null,
        ...parsed
    };

    const remixes = loadRemixes();
    remixes.unshift(remixRecord);
    saveRemixes(remixes);

    return remixRecord;
}

module.exports = {
    analyzeReel,
    remixReels,
    loadAnalyses,
    deleteAnalysis,
    loadRemixes,
    saveRemixes,
    askVaultRAG,
    generateViralHooksAndScript,
    callGemini
};
