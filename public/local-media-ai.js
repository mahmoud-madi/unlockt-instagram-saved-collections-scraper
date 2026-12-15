/**
 * Unlockt Local Media AI & Reverse Image Search Frontend Controller (v8.0)
 * Powers:
 *  - Reverse Image / Screenshot Search inside AI Search (File, Drag-Drop, Ctrl+V Paste)
 *  - Interactive Audio Waveform + Beat-Drop Scrubber
 *  - Offline Local Whisper Transcription + Batch Queue
 *  - Hormozi Kinetic Captions Burner + Beat-Synced 9:16 B-Roll Montage
 *  - Offline BRIA Background Removal PNG & Depth Anything V2 2.5D Parallax MP4
 *  - Premiere Pro / DaVinci Resolve / CapCut (.fcpxml & .edl) NLE Export
 */
(function () {
    'use strict';

    const stateMai = {
        selectedItemId: '',
        cachedReels: [],
        lastWaveform: null,
        montageClips: [],
        batchPollTimer: null
    };

    function esc(s) {
        if (typeof window.escapeHtml === 'function') return window.escapeHtml(s);
        return String(s ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function fmtNum(n) {
        if (typeof window.formatNumberDisplay === 'function') return window.formatNumberDisplay(n);
        const v = Number(n || 0);
        if (v >= 1000000) return `${(v / 1000000).toFixed(1)}M`;
        if (v >= 1000) return `${(v / 1000).toFixed(1)}K`;
        return String(Math.round(v));
    }

    function notify(msg, type = 'info') {
        if (typeof window.showToast === 'function') window.showToast(msg, type);
    }

    // ------------------------------------------------------------------------
    // 1. Reverse Image / Screenshot Search (File, Drag-Drop, Ctrl+V)
    // ------------------------------------------------------------------------
    document.addEventListener('DOMContentLoaded', () => {
        const searchView = document.getElementById('searchView');
        if (searchView) {
            searchView.addEventListener('dragover', (e) => {
                if (e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); }
            });
            searchView.addEventListener('drop', (e) => {
                const file = e.dataTransfer?.files?.[0];
                if (file && file.type.startsWith('image/')) {
                    e.preventDefault();
                    runReverseImageFile(file);
                }
            });
        }

        document.addEventListener('paste', (e) => {
            const sv = document.getElementById('searchView');
            if (!sv || !sv.classList.contains('active')) return;
            const items = e.clipboardData?.items || [];
            for (const it of items) {
                if (it.type && it.type.startsWith('image/')) {
                    const blob = it.getAsFile();
                    if (blob) {
                        e.preventDefault();
                        runReverseImageFile(blob);
                        break;
                    }
                }
            }
        });
    });

    function triggerReverseImageUpload() {
        document.getElementById('aiReverseImageInput')?.click();
    }
    window.triggerReverseImageUpload = triggerReverseImageUpload;

    function onReverseImageInputChange(ev) {
        const file = ev?.target?.files?.[0];
        if (file) runReverseImageFile(file);
    }
    window.onReverseImageInputChange = onReverseImageInputChange;

    function runReverseImageFile(file) {
        const reader = new FileReader();
        reader.onload = async () => {
            const dataUrl = String(reader.result || '');
            const bar = document.getElementById('aiReverseImageBar');
            const colId = document.getElementById('aiSearchCollectionSelect')?.value || 'all';
            if (bar) {
                bar.classList.remove('hidden');
                bar.innerHTML = `<img src="${esc(dataUrl)}"> <span>⏳ Searching 15,792 Offline CLIP vectors for visual matches...</span>`;
            }
            try {
                const res = await fetch('/api/search/reverse-image', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ imageDataUrl: dataUrl, collectionId: colId, limit: 40 })
                }).then(r => r.json());
                if (!res.success) throw new Error(res.error || 'Reverse image search failed');

                if (bar) {
                    bar.innerHTML = `
                        <img src="${esc(dataUrl)}">
                        <span>📸 Matched <b>${res.results.length}</b> saves across <b>${(res.indexedVectors || 0).toLocaleString()}</b> CLIP vectors in <b>${res.elapsedMs}ms</b></span>
                        <button type="button" class="voxo-mini-action" onclick="clearReverseImageBar()">✕ Clear</button>
                    `;
                }
                const enriched = (res.results || []).map(r => ({
                    ...r,
                    accuracyPct: Number(r.visualMatchPct || r.accuracyPct || 0),
                    neuralClipPct: Number(r.visualMatchPct || r.accuracyPct || 0),
                    matchTier: 'visual_neural',
                    matchTierIcon: '📸',
                    matchTierLabel: 'Visual Match'
                }));

                const revResp = {
                    success: true,
                    query: '📸 Reverse Image Search',
                    mode: 'clip_reverse_image',
                    matchMode: 'clip_reverse_image',
                    searchType: 'visual',
                    results: enriched,
                    totalResults: enriched.length,
                    searchTimeMs: res.elapsedMs || 0,
                    searchTime: Number(((res.elapsedMs || 0) / 1000).toFixed(2)),
                    matchingCollections: []
                };

                if (window.state) {
                    window.state.searchResults = enriched;
                    window.state.lastSearchResponse = revResp;
                }

                const resultsBox = document.getElementById('searchResults');
                if (typeof window.renderSuperSearchResults === 'function') {
                    window.renderSuperSearchResults(revResp, false);
                } else if (resultsBox) {
                    resultsBox.innerHTML = `
                        <div class="search-results-header">
                            <div>
                                <h3>📸 Reverse Image Visual Matches (${enriched.length})</h3>
                                <span class="search-time">Computed in ${((res.elapsedMs || 0) / 1000).toFixed(2)}s · Offline CLIP Image-to-Image</span>
                            </div>
                        </div>
                        <div class="content-grid" id="reverseImageGrid"></div>
                    `;
                    const grid = document.getElementById('reverseImageGrid');
                    enriched.forEach(r => {
                        if (typeof window.createContentCard === 'function') {
                            grid.appendChild(window.createContentCard(r, enriched));
                        } else {
                            const card = document.createElement('div');
                            card.className = 'ais-rev-card';
                            card.innerHTML = `
                                <div class="ais-rev-media">
                                    <img src="${esc(r.thumbnailUrl || `/api/thumbnails/${r.id}`)}" onerror="this.src='/unlockt-logo.png'">
                                    <span class="ais-acc-badge high">📸 ${r.accuracyPct}% Match</span>
                                </div>
                                <div class="ais-rev-info">
                                    <div class="card-username">@${esc(r.username || 'creator')}</div>
                                    <div class="card-caption">${esc(r.caption || '')}</div>
                                    <div class="card-stats"><span>▶ ${fmtNum(r.views || 0)}</span></div>
                                </div>
                            `;
                            grid.appendChild(card);
                        }
                    });
                }
            } catch (err) {
                if (bar) bar.innerHTML = `<span style="color:#fca5a5;">⚠️ ${esc(err.message)}</span>`;
            }
        };
        reader.readAsDataURL(file);
    }

    function clearReverseImageBar() {
        const bar = document.getElementById('aiReverseImageBar');
        if (bar) { bar.classList.add('hidden'); bar.innerHTML = ''; }
        const inp = document.getElementById('aiReverseImageInput');
        if (inp) inp.value = '';
    }
    window.clearReverseImageBar = clearReverseImageBar;

    // ------------------------------------------------------------------------
    // 2. Audio, Whisper, Beat-Sync & Local AI Studio
    // ------------------------------------------------------------------------
    async function openReelInMediaAiStudio(itemId) {
        stateMai.selectedItemId = String(itemId || '');
        if (typeof window.openCreatorOs === 'function') window.openCreatorOs('mediaai');
        setTimeout(() => initLocalMediaAiView(), 120);
    }
    window.openReelInMediaAiStudio = openReelInMediaAiStudio;

    async function initLocalMediaAiView() {
        await Promise.all([loadMediaAiStatus(), populateMediaAiReelSelect()]);
        if (stateMai.selectedItemId) {
            const sel = document.getElementById('maiReelSelect');
            if (sel) sel.value = stateMai.selectedItemId;
            loadSelectedMediaAiReel();
        }
    }
    window.initLocalMediaAiView = initLocalMediaAiView;

    async function loadMediaAiStatus() {
        const box = document.getElementById('maiWhisperStatus');
        if (!box) return;
        try {
            const st = await fetch('/api/media-ai/status').then(r => r.json());
            if (!st.success) return;
            const bs = st.batchTranscribeStatus || {};
            box.innerHTML = `🎙️ Whisper Transcripts: <b style="color:#6ee7b7;">${st.whisperTranscriptsCount || 0}</b> · CLIP Vectors: <b style="color:#c4b5fd;">${(st.neuralVectorsCount || 0).toLocaleString()}</b>${bs.isRunning ? ` · <span style="color:#fbbf24;">⏳ Batch running (${bs.processed}/${bs.total})</span>` : ''}`;
            if (bs.isRunning && !stateMai.batchPollTimer) {
                stateMai.batchPollTimer = setInterval(loadMediaAiStatus, 2500);
            } else if (!bs.isRunning && stateMai.batchPollTimer) {
                clearInterval(stateMai.batchPollTimer);
                stateMai.batchPollTimer = null;
            }
        } catch (_) { }
    }

    async function populateMediaAiReelSelect() {
        const sel = document.getElementById('maiReelSelect');
        if (!sel) return;
        const filter = (document.getElementById('maiReelFilter')?.value || '').trim().toLowerCase();
        if (stateMai.cachedReels.length === 0) {
            try {
                const ctx = await fetch('/api/reel-studio/context').then(r => r.json());
                stateMai.cachedReels = ctx.cachedReels || [];
            } catch (_) {
                stateMai.cachedReels = (window.state?.allContent || []).filter(i => i.hasLocalVideo).slice(0, 120);
            }
        }
        const filtered = (filter
            ? stateMai.cachedReels.filter(r => `${r.username || ''} ${r.caption || ''} ${r.id || ''}`.toLowerCase().includes(filter))
            : stateMai.cachedReels
        ).slice(0, 80);

        const opts = filtered.map(r => `<option value="${esc(String(r.id))}">@${esc(r.username || 'creator')} · ${fmtNum(r.views || 0)} views — ${esc(String(r.caption || '').slice(0, 42))}</option>`);
        if (stateMai.selectedItemId && !filtered.some(r => String(r.id) === String(stateMai.selectedItemId))) {
            opts.unshift(`<option value="${esc(stateMai.selectedItemId)}">Selected Reel #${esc(stateMai.selectedItemId)}</option>`);
        }
        sel.innerHTML = opts.join('') || '<option value="">No cached MP4 reels found yet</option>';
        if (stateMai.selectedItemId && [...sel.options].some(o => o.value === stateMai.selectedItemId)) {
            sel.value = stateMai.selectedItemId;
        } else if (!stateMai.selectedItemId && sel.options[0]?.value) {
            stateMai.selectedItemId = sel.options[0].value;
            sel.value = stateMai.selectedItemId;
            loadSelectedMediaAiReel();
        }
    }
    window.populateMediaAiReelSelect = populateMediaAiReelSelect;

    function pickRandomCachedReelForMediaAi() {
        if (!stateMai.cachedReels.length) return;
        const pick = stateMai.cachedReels[Math.floor(Math.random() * stateMai.cachedReels.length)];
        stateMai.selectedItemId = String(pick.id);
        const sel = document.getElementById('maiReelSelect');
        if (sel) sel.value = stateMai.selectedItemId;
        loadSelectedMediaAiReel();
    }
    window.pickRandomCachedReelForMediaAi = pickRandomCachedReelForMediaAi;

    async function loadSelectedMediaAiReel() {
        const id = document.getElementById('maiReelSelect')?.value || stateMai.selectedItemId;
        if (!id) return;
        stateMai.selectedItemId = id;
        const vid = document.getElementById('maiVideoPreview');
        if (vid) {
            vid.src = `/api/video/${encodeURIComponent(id)}`;
            vid.load?.();
        }
        const metaEl = document.getElementById('maiWaveformMeta');
        if (metaEl) metaEl.textContent = '⏳ Analyzing FFmpeg audio waveform & beat drops...';
        try {
            const wf = await fetch(`/api/media-ai/waveform/${encodeURIComponent(id)}`).then(r => r.json());
            if (!wf.success) throw new Error(wf.error || 'Waveform failed');
            stateMai.lastWaveform = wf;
            if (metaEl) metaEl.innerHTML = `🎵 Estimated BPM: <b style="color:#6ee7b7;">${wf.bpm || 'Silent'}</b> · Duration: <b>${wf.durationSec}s</b> · Beat Drops: <b style="color:#f472b6;">${(wf.beatTimestamps || []).length}</b> (Click waveform to seek)`;
            drawWaveformCanvas();
        } catch (err) {
            if (metaEl) metaEl.textContent = `⚠️ ${err.message}`;
        }
    }
    window.loadSelectedMediaAiReel = loadSelectedMediaAiReel;

    function drawWaveformCanvas() {
        const canvas = document.getElementById('maiWaveformCanvas');
        const wf = stateMai.lastWaveform;
        if (!canvas || !wf) return;
        const rect = canvas.getBoundingClientRect();
        const w = Math.max(300, Math.round(rect.width || 620));
        const h = 110;
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#070b14';
        ctx.fillRect(0, 0, w, h);

        const peaks = wf.waveformPeaks || [];
        const bw = w / Math.max(1, peaks.length);
        for (let i = 0; i < peaks.length; i++) {
            const bh = Math.max(4, peaks[i] * (h - 20));
            const x = i * bw;
            const y = (h - bh) / 2;
            ctx.fillStyle = '#38bdf8';
            ctx.fillRect(x + 0.5, y, Math.max(1, bw - 1.5), bh);
        }

        // Beat-drop vertical markers
        const dur = Math.max(0.5, wf.durationSec || 1);
        ctx.fillStyle = '#ec4899';
        for (const bt of (wf.beatTimestamps || [])) {
            const bx = (bt / dur) * w;
            ctx.fillRect(bx, 0, 2, h);
        }

        canvas.onclick = (ev) => {
            const r = canvas.getBoundingClientRect();
            const frac = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width));
            const vid = document.getElementById('maiVideoPreview');
            if (vid && wf.durationSec) vid.currentTime = frac * wf.durationSec;
        };
    }

    async function transcribeCurrentReelLocal(btn) {
        const id = stateMai.selectedItemId || document.getElementById('maiReelSelect')?.value;
        if (!id) return;
        const model = document.getElementById('maiWhisperModelSelect')?.value || 'tiny';
        const out = document.getElementById('maiTranscriptOutput');
        if (btn) { btn.disabled = true; btn.dataset.orig = btn.textContent; btn.textContent = '⏳ Running Local Whisper...'; }
        if (out) out.innerHTML = '<div style="color:#94a3b8;">⏳ Extracting 16kHz audio &amp; transcribing offline (first run downloads quantized Whisper ONNX)...</div>';
        try {
            const res = await fetch(`/api/media-ai/transcribe/${encodeURIComponent(id)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ model })
            }).then(r => r.json());
            if (!res.success || !res.transcript) throw new Error(res.error || 'Transcription failed');
            const tr = res.transcript;
            out.innerHTML = `
                <div class="vi-sub-card">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                        <b>🎙️ Local Transcript (${esc(tr.modelId || 'Whisper')})</b>
                        <button type="button" class="voxo-mini-action" data-copy="${esc(tr.text)}" onclick="if(window.copyBlueprintText) copyBlueprintText(this.dataset.copy, this)">📋 Copy Text</button>
                    </div>
                    <p style="color:#f8fafc;">${esc(tr.text || '(No speech detected)')}</p>
                    ${(tr.segments || []).slice(0, 12).map(s => `<div style="font-size:11px;color:#94a3b8;margin-top:3px;"><b style="color:#38bdf8;">[${esc(s.t)}]</b> ${esc(s.text)}</div>`).join('')}
                </div>
            `;
            loadMediaAiStatus();
            notify('Local transcription indexed into AI Search!', 'success');
        } catch (err) {
            if (out) out.innerHTML = `<div style="color:#fca5a5;">⚠️ ${esc(err.message)}</div>`;
        } finally {
            if (btn && btn.dataset.orig) { btn.disabled = false; btn.textContent = btn.dataset.orig; }
        }
    }
    window.transcribeCurrentReelLocal = transcribeCurrentReelLocal;

    async function startBatchWhisperQueue() {
        const res = await fetch('/api/media-ai/transcribe/batch/start', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ limit: 25, model: 'tiny' })
        }).then(r => r.json());
        loadMediaAiStatus();
        notify(res.status?.total ? `Started background Whisper queue (${res.status.total} reels)` : (res.status?.message || 'Queue checked'), 'info');
    }
    window.startBatchWhisperQueue = startBatchWhisperQueue;

    async function stopBatchWhisperQueue() {
        await fetch('/api/media-ai/transcribe/batch/stop', { method: 'POST' });
        loadMediaAiStatus();
        notify('Stopping Whisper batch after current reel', 'info');
    }
    window.stopBatchWhisperQueue = stopBatchWhisperQueue;

    async function burnHormoziCaptionsUi(btn) {
        const itemId = stateMai.selectedItemId || document.getElementById('maiReelSelect')?.value;
        const style = document.getElementById('maiCaptionStyleSelect')?.value || 'hormozi';
        const customText = document.getElementById('maiCustomCaptionsInput')?.value?.trim() || '';
        const out = document.getElementById('maiCaptionsOutput');
        if (!itemId) return;
        if (btn) { btn.disabled = true; btn.dataset.orig = btn.textContent; btn.textContent = '🔥 Rendering 9:16 Captions...'; }
        try {
            const res = await fetch('/api/media-ai/burn-captions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ itemId, style, customText })
            }).then(r => r.json());
            if (!res.success) throw new Error(res.error || 'Caption burn failed');
            out.innerHTML = `<div class="vi-sub-card" style="border-color:rgba(16,185,129,0.5);">✅ Rendered <b>${esc(res.filename)}</b> — <a href="${esc(res.downloadUrl)}" class="voxo-pill-link">⬇️ Download MP4</a> <a href="${esc(res.fileUrl)}" target="_blank" class="voxo-pill-link">👁️ Preview</a></div>`;
            notify('Kinetic captions MP4 rendered!', 'success');
        } catch (err) {
            if (out) out.innerHTML = `<div style="color:#fca5a5;">⚠️ ${esc(err.message)}</div>`;
        } finally {
            if (btn && btn.dataset.orig) { btn.disabled = false; btn.textContent = btn.dataset.orig; }
        }
    }
    window.burnHormoziCaptionsUi = burnHormoziCaptionsUi;

    function addCurrentReelToMontagePool() {
        const id = stateMai.selectedItemId || document.getElementById('maiReelSelect')?.value;
        if (!id || stateMai.montageClips.includes(id)) return;
        if (stateMai.montageClips.length >= 6) { notify('Max 6 B-Roll clips in Beat Montage pool', 'warning'); return; }
        stateMai.montageClips.push(id);
        renderMontagePoolUi();
    }
    window.addCurrentReelToMontagePool = addCurrentReelToMontagePool;

    function renderMontagePoolUi() {
        const el = document.getElementById('maiMontagePool');
        if (!el) return;
        el.innerHTML = stateMai.montageClips.length
            ? stateMai.montageClips.map(id => `<span class="vi-mini-tag">🎞️ ${esc(id.slice(0, 12))}</span>`).join(' ')
            : '<span style="color:#64748b;font-size:11px;">No clips queued yet (uses current reel audio/BPM + queued video clips)</span>';
    }

    async function buildBeatMontageUi(btn) {
        const audioItemId = stateMai.selectedItemId || document.getElementById('maiReelSelect')?.value;
        if (!audioItemId) return;
        const clips = stateMai.montageClips.length ? stateMai.montageClips : [audioItemId];
        const out = document.getElementById('maiCaptionsOutput');
        if (btn) { btn.disabled = true; btn.dataset.orig = btn.textContent; btn.textContent = '🎵 Building Beat Montage...'; }
        try {
            const res = await fetch('/api/media-ai/beat-montage', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ audioItemId, clipItemIds: clips, maxDurationSec: 16 })
            }).then(r => r.json());
            if (!res.success) throw new Error(res.error || 'Montage failed');
            out.innerHTML = `<div class="vi-sub-card" style="border-color:rgba(16,185,129,0.5);">🎵 Built <b>${esc(res.filename)}</b> (${res.bpm} BPM · ${res.cutIntervalSec}s beat cuts) — <a href="${esc(res.downloadUrl)}" class="voxo-pill-link">⬇️ Download MP4</a></div>`;
            notify('Beat-Synced Montage ready!', 'success');
        } catch (err) {
            if (out) out.innerHTML = `<div style="color:#fca5a5;">⚠️ ${esc(err.message)}</div>`;
        } finally {
            if (btn && btn.dataset.orig) { btn.disabled = false; btn.textContent = btn.dataset.orig; }
        }
    }
    window.buildBeatMontageUi = buildBeatMontageUi;

    async function runLocalVisualEffectUi(kind, btn) {
        const itemId = stateMai.selectedItemId || document.getElementById('maiReelSelect')?.value;
        const out = document.getElementById('maiVisualAiOutput');
        if (!itemId) return;
        if (btn) { btn.disabled = true; btn.dataset.orig = btn.textContent; btn.textContent = '⏳ Running ONNX Model...'; }
        const endpoint = kind === 'depth' ? '/api/media-ai/depth-parallax' : '/api/media-ai/remove-bg';
        try {
            const res = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ itemId })
            }).then(r => r.json());
            if (!res.success) throw new Error(res.error || 'Processing failed');
            out.innerHTML = kind === 'depth'
                ? `<div class="vi-sub-card">🌊 Depth 2.5D Parallax Ready: <a href="${esc(res.downloadUrl)}" class="voxo-pill-link">⬇️ Parallax MP4</a> · <a href="${esc(res.depthUrl)}" target="_blank" class="voxo-pill-link">👁️ Depth Map PNG</a></div>`
                : `<div class="vi-sub-card">✂️ Transparent Cutout PNG Ready: <a href="${esc(res.downloadUrl)}" class="voxo-pill-link">⬇️ Download PNG</a></div>`;
            notify('Local AI Visual render complete!', 'success');
        } catch (err) {
            if (out) out.innerHTML = `<div style="color:#fca5a5;">⚠️ ${esc(err.message)}</div>`;
        } finally {
            if (btn && btn.dataset.orig) { btn.disabled = false; btn.textContent = btn.dataset.orig; }
        }
    }
    window.runLocalVisualEffectUi = runLocalVisualEffectUi;

    async function exportNleTimelineUi(format = 'fcpxml') {
        const itemId = stateMai.selectedItemId || document.getElementById('maiReelSelect')?.value;
        if (!itemId) return;
        const beats = stateMai.lastWaveform?.beatTimestamps || [];
        const res = await fetch('/api/media-ai/export-nle', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ itemId, format, beats })
        }).then(r => r.json());
        if (!res.success) { notify(res.error || 'Export failed', 'error'); return; }
        const blob = new Blob([res.content], { type: res.mimeType || 'application/xml' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = res.filename;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 3000);
        notify(`Exported ${res.filename}!`, 'success');
    }
    window.exportNleTimelineUi = exportNleTimelineUi;
})();
