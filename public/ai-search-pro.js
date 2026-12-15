/**
 * Unlockt HyperSearch v3 UI Controller
 * - Exact-Phrase-First Precision Tier Pills, Calibrated Accuracy %, Matched/Missing Term Coverage
 * - Local Skin-Safe HSV Color Grounding & Local Offline ONNX CLIP / SigLIP 2 Batch Controls
 * - Why It Chose This reasons, Clickable Video Timestamps, Vision Object/Style Tags & Deep Scan
 */
(function () {
    'use strict';

    const STORAGE_KEY = 'unlockt_ai_search_settings_v3';
    const DEFAULT_SETTINGS = {
        showAccuracy: true,
        showTermCoverage: true,
        showWhy: true,
        showTimestamps: true,
        showVisionTags: true,
        minAccuracy: 0,
        groupBy: 'none',
        matchMode: 'smart',
        languageFilter: 'all',
        styleFilter: 'all',
        neuralModelProfile: 'clip-b32',
        aiQueryExpand: false,
        layers: {
            text: true,
            vision: true,
            color: true,
            neural: true,
            style: true,
            audio: true,
            metadata: true,
            semantic: true
        }
    };

    const TIER_META = [
        { id: 'exact_phrase', label: 'Exact Phrase', icon: '🎯' },
        { id: 'all_terms_visual', label: 'Visual + All Terms', icon: '✨' },
        { id: 'visual_neural', label: 'Visual AI', icon: '👁️' },
        { id: 'primary_subject', label: 'Main Subject Only', icon: '🔍' },
        { id: 'partial_modifier', label: 'Partial / Modifier', icon: '🎨' },
        { id: 'semantic_related', label: 'Semantic', icon: '🧠' }
    ];

    let settings = loadSettings();
    let intelLoaded = false;
    let intelPollTimer = null;
    let activeTierFilter = 'all';

    function loadSettings() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
            const parsed = JSON.parse(raw);
            return {
                ...DEFAULT_SETTINGS,
                ...parsed,
                layers: { ...DEFAULT_SETTINGS.layers, ...(parsed.layers || {}) }
            };
        } catch (_) {
            return JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
        }
    }

    function saveSettings() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
        } catch (_) {}
    }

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

    function fmtShortDate(iso) {
        if (!iso) return '';
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return '';
        return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    }

    function syncSettingsDom() {
        const setCheck = (id, val) => { const el = document.getElementById(id); if (el) el.checked = Boolean(val); };
        const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };

        setCheck('aiSetShowAccuracy', settings.showAccuracy);
        setCheck('aiSetShowTermCoverage', settings.showTermCoverage);
        setCheck('aiSetShowWhy', settings.showWhy);
        setCheck('aiSetShowTimestamps', settings.showTimestamps);
        setCheck('aiSetShowVisionTags', settings.showVisionTags);
        setCheck('aiSetQueryExpand', settings.aiQueryExpand);
        setVal('aiSearchMinAccSlider', String(settings.minAccuracy || 0));
        const accLbl = document.getElementById('aiSearchMinAccVal');
        if (accLbl) accLbl.textContent = `${settings.minAccuracy || 0}%`;

        setVal('aiSearchGroupBySelect', settings.groupBy || 'none');
        setVal('aiSearchMatchModeSelect', settings.matchMode || 'smart');
        setVal('aiSearchLangSelect', settings.languageFilter || 'all');
        setVal('aiSearchStyleSelect', settings.styleFilter || 'all');
        setVal('aiNeuralModelSelect', settings.neuralModelProfile || 'clip-b32');

        setCheck('aiLayerText', settings.layers.text);
        setCheck('aiLayerVision', settings.layers.vision);
        setCheck('aiLayerColor', settings.layers.color);
        setCheck('aiLayerNeural', settings.layers.neural);
        setCheck('aiLayerStyle', settings.layers.style);
        setCheck('aiLayerAudio', settings.layers.audio);
        setCheck('aiLayerMeta', settings.layers.metadata);
        setCheck('aiLayerSemantic', settings.layers.semantic);
    }

    // ------------------------------------------------------------------------
    // Settings Panel & Live Reactivity
    // ------------------------------------------------------------------------
    function toggleAiSearchSettingsPanel() {
        const drawer = document.getElementById('aiSearchSettingsDrawer');
        const btn = document.getElementById('aiSearchSettingsBtn');
        if (!drawer) return;
        const willShow = drawer.classList.contains('hidden');
        drawer.classList.toggle('hidden', !willShow);
        if (btn) btn.classList.toggle('active', willShow);
        syncSettingsDom();
    }
    window.toggleAiSearchSettingsPanel = toggleAiSearchSettingsPanel;

    function updateAiSearchDisplaySetting(key, value) {
        settings[key] = value;
        saveSettings();
        if (window.state?.lastSearchResponse) {
            renderSuperSearchResults(window.state.lastSearchResponse, true);
        }
    }
    window.updateAiSearchDisplaySetting = updateAiSearchDisplaySetting;

    function onAiSearchMinAccuracyChange(val) {
        const num = Math.max(0, Math.min(95, Number(val) || 0));
        settings.minAccuracy = num;
        const lbl = document.getElementById('aiSearchMinAccVal');
        if (lbl) lbl.textContent = `${num}%`;
        saveSettings();
        if (window.state?.lastSearchResponse) {
            renderSuperSearchResults(window.state.lastSearchResponse, true);
        }
    }
    window.onAiSearchMinAccuracyChange = onAiSearchMinAccuracyChange;

    function onAiSearchMatchModeChange(val) {
        settings.matchMode = ['smart', 'all_terms', 'exact_only'].includes(String(val)) ? String(val) : 'smart';
        saveSettings();
        syncSettingsDom();
        const hasQuery = Boolean(document.getElementById('aiSearchInput')?.value?.trim());
        if (hasQuery || settings.languageFilter !== 'all' || settings.styleFilter !== 'all') {
            if (typeof window.performAISearch === 'function') window.performAISearch();
        }
    }
    window.onAiSearchMatchModeChange = onAiSearchMatchModeChange;

    function updateAiSearchEngineSetting(key, value, isLayer = false) {
        if (isLayer) {
            settings.layers[key] = Boolean(value);
        } else {
            settings[key] = value;
        }
        saveSettings();
        const hasQuery = Boolean(document.getElementById('aiSearchInput')?.value?.trim());
        if (hasQuery || settings.languageFilter !== 'all' || settings.styleFilter !== 'all') {
            if (typeof window.performAISearch === 'function') window.performAISearch();
        }
    }
    window.updateAiSearchEngineSetting = updateAiSearchEngineSetting;

    function setAiSearchTierFilter(tierId) {
        activeTierFilter = tierId || 'all';
        if (window.state?.lastSearchResponse) {
            renderSuperSearchResults(window.state.lastSearchResponse, true);
        }
    }
    window.setAiSearchTierFilter = setAiSearchTierFilter;

    function resetAiSearchSettings() {
        settings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
        activeTierFilter = 'all';
        saveSettings();
        syncSettingsDom();
        if (window.state?.lastSearchResponse) {
            renderSuperSearchResults(window.state.lastSearchResponse, true);
        }
        if (typeof window.showToast === 'function') window.showToast('AI Search settings reset to defaults', 'info');
    }
    window.resetAiSearchSettings = resetAiSearchSettings;

    function getAiSearchRequestOptions() {
        return {
            minAccuracy: Number(settings.minAccuracy || 0),
            languageFilter: settings.languageFilter || 'all',
            styleFilter: settings.styleFilter || 'all',
            matchMode: settings.matchMode || 'smart',
            useLocalColor: settings.layers.color !== false,
            useLocalNeural: settings.layers.neural !== false,
            aiQueryExpand: Boolean(settings.aiQueryExpand),
            layers: { ...settings.layers }
        };
    }
    window.getAiSearchRequestOptions = getAiSearchRequestOptions;

    // ------------------------------------------------------------------------
    // Vault Intelligence Bar + Local HSV Color & Offline CLIP/SigLIP2 Indexers
    // ------------------------------------------------------------------------
    function _scheduleIntelPoll() {
        if (intelPollTimer) return;
        intelPollTimer = setTimeout(() => {
            intelPollTimer = null;
            loadAiSearchIntelligenceStatus(true);
        }, 2500);
    }

    async function loadAiSearchIntelligenceStatus(force = false) {
        if (intelLoaded && !force) {
            syncSettingsDom();
            return;
        }
        try {
            const res = await fetch('/api/search/intelligence-status').then(r => r.json());
            if (!res.success) return;
            intelLoaded = true;

            const styleSel = document.getElementById('aiSearchStyleSelect');
            if (styleSel && styleSel.options.length <= 1 && Array.isArray(res.editingStyles)) {
                styleSel.innerHTML = '<option value="all">🎬 All Editing Styles</option>' +
                    res.editingStyles.map(s => `<option value="${esc(s.id)}">${esc(s.icon)} ${esc(s.name)}</option>`).join('');
            }
            const langSel = document.getElementById('aiSearchLangSelect');
            if (langSel && langSel.options.length <= 1 && Array.isArray(res.languageDefinitions)) {
                langSel.innerHTML = '<option value="all">🌍 All Languages</option>' +
                    res.languageDefinitions.map(l => `<option value="${esc(l.id)}">${esc(l.flag)} ${esc(l.name)} (${(l.count || 0).toLocaleString()})</option>`).join('');
            }
            syncSettingsDom();

            const bar = document.getElementById('aiSearchIntelBar');
            if (bar) {
                const langs = res.languages || {};
                const visCount = res.visionIndexedCount || 0;
                const colorCount = res.colorIndexedCount || 0;
                const neuralCount = res.neuralIndexedCount || 0;
                const neuralProf = res.neuralModelProfile === 'siglip2-b16' ? 'SigLIP 2' : 'CLIP';
                const cjkTotal = (langs.japanese || 0) + (langs.korean || 0) + (langs.chinese || 0);

                const visRunning = Boolean(res.visionBatchStatus?.isRunning);
                const colRunning = Boolean(res.colorBatchStatus?.isRunning);
                const neuRunning = Boolean(res.neuralBatchStatus?.isRunning);

                const colorBtnLbl = colRunning
                    ? `🎨 Indexing Colors ${res.colorBatchStatus.processed || 0}/${res.colorBatchStatus.total || 0}...`
                    : '🎨 Index All Colors (Free)';
                const neuralBtnLbl = neuRunning
                    ? `🧠 ${neuralProf} ${res.neuralBatchStatus.processed || 0}/${res.neuralBatchStatus.total || 0}...`
                    : `🧠 Index All Offline ${neuralProf} (Free)`;
                const visBtnLbl = visRunning
                    ? `👁️ Gemini ${res.visionBatchStatus.processed || 0}/${res.visionBatchStatus.total || 0}...`
                    : '👁️ Gemini 12× Sheet (+120)';

                bar.innerHTML = `
                    <div class="ais-intel-pills">
                        <span class="ais-intel-title">⚡ Vault Radar:</span>
                        <button type="button" class="ais-intel-chip" onclick="quickCountSearch('how many saved russian')" title="Show & count all Russian/Cyrillic saves">🇷🇺 Russian <b>${(langs.russian || 0).toLocaleString()}</b></button>
                        <button type="button" class="ais-intel-chip" onclick="quickCountSearch('how many saved arabic')" title="Show & count all Arabic saves">🇪🇬 Arabic <b>${(langs.arabic || 0).toLocaleString()}</b></button>
                        <button type="button" class="ais-intel-chip" onclick="quickCountSearch('japanese')" title="Show & count Asian / CJK script saves">🌏 CJK <b>${cjkTotal.toLocaleString()}</b></button>
                        <span class="ais-intel-chip static">🎨 Color Index <b>${colorCount.toLocaleString()}</b></span>
                        <span class="ais-intel-chip static">🧠 Local ${esc(neuralProf)} <b>${neuralCount.toLocaleString()}</b></span>
                        <span class="ais-intel-chip static">👁️ Vision AI <b>${visCount.toLocaleString()}</b></span>
                    </div>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                        <button type="button" id="aiColorBatchBtn" class="ais-vision-index-btn" style="background:linear-gradient(135deg,#059669,#0d9488);" ${colRunning ? 'disabled' : ''} onclick="startAiSearchColorIndex(this)">${colorBtnLbl}</button>
                        ${colRunning ? `<button type="button" class="voxo-mini-action" onclick="stopAiSearchColorIndex()" title="Pause local color indexing & save checkpoint">⏹ Stop</button>` : ''}
                        <button type="button" id="aiNeuralBatchBtn" class="ais-vision-index-btn" style="background:linear-gradient(135deg,#4f46e5,#7c3aed);" ${neuRunning ? 'disabled' : ''} onclick="startAiSearchNeuralIndex(this)">${neuralBtnLbl}</button>
                        ${neuRunning ? `<button type="button" class="voxo-mini-action" onclick="stopAiSearchNeuralIndex()" title="Pause offline neural indexing & save checkpoint">⏹ Stop</button>` : ''}
                        <button type="button" id="aiVisionBatchBtn" class="ais-vision-index-btn" ${visRunning ? 'disabled' : ''} onclick="startAiSearchVisionBatch(this)">${visBtnLbl}</button>
                    </div>
                `;

                if (visRunning || colRunning || neuRunning) {
                    _scheduleIntelPoll();
                }
            }
        } catch (_) {}
    }
    window.loadAiSearchIntelligenceStatus = loadAiSearchIntelligenceStatus;

    function quickCountSearch(queryStr) {
        const inp = document.getElementById('aiSearchInput');
        if (inp) inp.value = queryStr;
        if (typeof window.performAISearch === 'function') window.performAISearch();
    }
    window.quickCountSearch = quickCountSearch;

    async function startAiSearchColorIndex(btn) {
        if (btn) {
            btn.disabled = true;
            btn.textContent = '⏳ Starting HSV Color Indexer...';
        }
        try {
            const colId = document.getElementById('aiSearchCollectionSelect')?.value || 'all';
            const res = await fetch('/api/search/color-index/start', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ limit: 20000, collectionId: colId })
            }).then(r => r.json());
            if (!res.success) throw new Error(res.error || 'Color indexer failed');
            if (typeof window.showToast === 'function') {
                window.showToast(`Started local Skin-Safe HSV Color Indexer (${res.status?.total || 0} queued)!`, 'success');
            }
            _scheduleIntelPoll();
        } catch (err) {
            if (typeof window.showToast === 'function') window.showToast(`Color Index error: ${err.message}`, 'error');
            if (btn) {
                btn.disabled = false;
                btn.textContent = '🎨 Index All Colors (Free)';
            }
        }
    }
    window.startAiSearchColorIndex = startAiSearchColorIndex;

    async function stopAiSearchColorIndex() {
        try {
            await fetch('/api/search/color-index/stop', { method: 'POST' });
            if (typeof window.showToast === 'function') window.showToast('Pausing & saving local color index checkpoint...', 'info');
            setTimeout(() => loadAiSearchIntelligenceStatus(true), 1200);
        } catch (_) {}
    }
    window.stopAiSearchColorIndex = stopAiSearchColorIndex;

    async function startAiSearchNeuralIndex(btn) {
        if (btn) {
            btn.disabled = true;
            btn.textContent = '⏳ Loading Local ONNX Model...';
        }
        try {
            const colId = document.getElementById('aiSearchCollectionSelect')?.value || 'all';
            const modelProfile = document.getElementById('aiNeuralModelSelect')?.value || settings.neuralModelProfile || 'clip-b32';
            const res = await fetch('/api/search/neural-index/start', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ limit: 20000, collectionId: colId, modelProfile })
            }).then(r => r.json());
            if (!res.success) throw new Error(res.error || 'Neural indexer failed');
            if (typeof window.showToast === 'function') {
                window.showToast(`Started Offline ${modelProfile} Vision Indexer (${res.status?.total || 0} queued)!`, 'success');
            }
            _scheduleIntelPoll();
        } catch (err) {
            if (typeof window.showToast === 'function') window.showToast(`Neural Index error: ${err.message}`, 'error');
            if (btn) {
                btn.disabled = false;
                btn.textContent = '🧠 Index All Offline CLIP (Free)';
            }
        }
    }
    window.startAiSearchNeuralIndex = startAiSearchNeuralIndex;

    async function stopAiSearchNeuralIndex() {
        try {
            await fetch('/api/search/neural-index/stop', { method: 'POST' });
            if (typeof window.showToast === 'function') window.showToast('Pausing & saving offline CLIP/SigLIP2 checkpoint...', 'info');
            setTimeout(() => loadAiSearchIntelligenceStatus(true), 1200);
        } catch (_) {}
    }
    window.stopAiSearchNeuralIndex = stopAiSearchNeuralIndex;

    async function startAiSearchVisionBatch(btn) {
        if (btn) {
            btn.disabled = true;
            btn.textContent = '⏳ Starting 12× Vision Indexer...';
        }
        try {
            const colId = document.getElementById('aiSearchCollectionSelect')?.value || 'all';
            const res = await fetch('/api/search/vision-index-batch', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ limit: 120, collectionId: colId })
            }).then(r => r.json());
            if (!res.success) throw new Error(res.error || 'Vision indexer failed');
            if (typeof window.showToast === 'function') {
                window.showToast(`Started Free 12-tile Vision Object/Style Indexer (${res.status?.total || 0} queued)!`, 'success');
            }
            _scheduleIntelPoll();
        } catch (err) {
            if (typeof window.showToast === 'function') window.showToast(`Vision Index error: ${err.message}`, 'error');
            if (btn) {
                btn.disabled = false;
                btn.textContent = '👁️ Gemini 12× Sheet (+120)';
            }
        }
    }
    window.startAiSearchVisionBatch = startAiSearchVisionBatch;

    async function deepVisionScanSingleItem(itemId, btn) {
        if (!itemId) return;
        if (btn) {
            btn.disabled = true;
            btn.textContent = '⏳ Scanning frames...';
        }
        try {
            const res = await fetch(`/api/search/vision-index-item/${encodeURIComponent(itemId)}`, { method: 'POST' }).then(r => r.json());
            if (!res.success) throw new Error(res.error || 'Deep scan failed');
            if (Array.isArray(window.state?.searchResults)) {
                const target = window.state.searchResults.find(it => String(it.id) === String(itemId));
                if (target && res.vision) {
                    target.visionMeta = res.vision;
                    if (Array.isArray(res.vision.keyframeMoments)) {
                        target.matchedTimestamps = res.vision.keyframeMoments.map(m => ({
                            sec: Number(m.sec || 0),
                            timeLabel: `${Math.floor(Number(m.sec || 0) / 60)}:${String(Math.round(Number(m.sec || 0)) % 60).padStart(2, '0')}`,
                            label: m.label,
                            source: 'vision'
                        }));
                    }
                    if (Array.isArray(res.vision.editingStyles)) target.matchedStyles = res.vision.editingStyles;
                }
            }
            if (window.state?.lastSearchResponse) {
                renderSuperSearchResults(window.state.lastSearchResponse, true);
            }
            if (typeof window.showToast === 'function') window.showToast('Multi-frame Vision Objects & Timestamps indexed!', 'success');
        } catch (err) {
            if (typeof window.showToast === 'function') window.showToast(`Scan failed: ${err.message}`, 'error');
            if (btn) {
                btn.disabled = false;
                btn.textContent = '👁️ Deep Scan';
            }
        }
    }
    window.deepVisionScanSingleItem = deepVisionScanSingleItem;

    // ------------------------------------------------------------------------
    // Clickable Timestamp Jump in Modal Video
    // ------------------------------------------------------------------------
    function openSearchResultAtTime(itemId, sec = 0) {
        const list = window.state?.searchResults || [];
        const item = list.find(x => String(x.id) === String(itemId))
            || (window.state?.allContent || []).find(x => String(x.id) === String(itemId));
        if (!item || typeof window.openModal !== 'function') return;

        window.openModal(item, list.length ? list : undefined);
        const jumpSec = Math.max(0, Number(sec) || 0);
        setTimeout(() => {
            const vid = document.getElementById('modalVideo');
            if (!vid) return;
            const applySeek = () => {
                try {
                    vid.currentTime = jumpSec;
                    vid.play?.().catch(() => {});
                } catch (_) {}
            };
            if (vid.readyState >= 1) {
                applySeek();
            } else {
                vid.addEventListener('loadedmetadata', applySeek, { once: true });
                vid.addEventListener('canplay', applySeek, { once: true });
            }
            if (typeof window.showToast === 'function' && jumpSec > 0) {
                const mm = Math.floor(jumpSec / 60);
                const ss = String(Math.round(jumpSec) % 60).padStart(2, '0');
                window.showToast(`⏱ Jumped to ${mm}:${ss}`, 'info');
            }
        }, 120);
    }
    window.openSearchResultAtTime = openSearchResultAtTime;

    // ------------------------------------------------------------------------
    // Explainable Card Builder (Clean Footer Below 1:1 Thumbnail + Term Swatches)
    // ------------------------------------------------------------------------
    const COLOR_HEX_MAP = {
        red: '#ef4444',
        pink: '#ec4899',
        orange: '#f97316',
        yellow: '#eab308',
        gold: '#f59e0b',
        green: '#22c55e',
        cyan: '#06b6d4',
        blue: '#3b82f6',
        purple: '#a855f7',
        brown: '#b45309',
        black: '#334155',
        white: '#f8fafc',
        gray: '#94a3b8'
    };

    function formatTermCoverageChip(m, item) {
        const term = String(m.term || '').trim();
        const via = String(m.via || '').toLowerCase();
        if (via === 'visual_color') {
            const colorKey = item.visualColorMatch?.colorId || term.toLowerCase();
            const hex = COLOR_HEX_MAP[colorKey] || COLOR_HEX_MAP[term.toLowerCase()] || '#ef4444';
            const pctMatch = /(\d+)\s*%/.exec(String(m.detail || ''));
            const pct = pctMatch ? Number(pctMatch[1]) : Number(item.visualColorMatch?.fgPct || 0);
            const pctLabel = pct > 0 ? ` · ${pct}%` : '';
            return `<span class="ais-term-hit ais-term-color" title="${esc(pct > 0 ? `${pct}% foreground ${colorKey} pixels` : (m.detail || 'Visual color match'))}"><span class="ais-color-dot" style="background:${hex};"></span>✓ ${esc(term)}${pctLabel}</span>`;
        }
        if (via === 'hashtag') {
            return `<span class="ais-term-hit" title="Matched in hashtag">✓ #${esc(term)}</span>`;
        }
        if (via === 'creator') {
            const handle = String(m.detail || '').trim().startsWith('@') ? String(m.detail).trim() : `@${term}`;
            return `<span class="ais-term-hit" title="Matched in creator profile">✓ ${esc(handle)}</span>`;
        }
        const viaLabelMap = {
            caption: 'caption',
            vision: 'vision',
            forensic: 'vision',
            collection: 'folder',
            ocr: 'text',
            audio: 'audio',
            notes: 'notes'
        };
        const suffix = viaLabelMap[via] ? ` · ${viaLabelMap[via]}` : '';
        return `<span class="ais-term-hit" title="${esc(m.detail || via || 'Exact match')}">✓ ${esc(term)}${suffix ? `<span class="ais-term-via">${esc(suffix)}</span>` : ''}</span>`;
    }

    function buildSearchResultTile(item, allResults) {
        const card = typeof window.createContentCard === 'function'
            ? window.createContentCard(item, allResults)
            : document.createElement('div');

        const acc = Number(item.accuracyPct || item.relevanceScore || 0);
        const tierId = item.matchTier || '';
        let tierKey = 'semantic';
        let tierClass = acc >= 80 ? 'tier-high' : (acc >= 55 ? 'tier-mid' : 'tier-low');
        if (tierId === 'exact_phrase') {
            tierClass = 'tier-exact';
            tierKey = 'exact';
        } else if (tierId === 'all_terms_visual' || tierId === 'visual_neural') {
            tierClass = 'tier-visual';
            tierKey = 'visual';
        } else if (tierId === 'primary_subject') {
            tierClass = 'tier-subject';
            tierKey = 'subject';
        } else if (tierId === 'partial_modifier') {
            tierClass = 'tier-partial';
            tierKey = 'partial';
        }

        const tierIcon = item.matchTierIcon || '🎯';
        const tierLabel = item.matchTierLabel || '';
        const parts = [];

        // Row 1: Tier + Accuracy % + Saved Date
        if (settings.showAccuracy && acc > 0) {
            parts.push(`<div class="ais-acc-bar"><div class="ais-acc-bar-fill" style="width:${Math.max(4, Math.min(100, acc))}%"></div></div>`);
            parts.push(`<div class="ais-meta-top-row">
                <span class="ais-acc-pill ${tierClass}">${esc(tierIcon)} ${acc}%${tierLabel ? ` · ${esc(tierLabel)}` : ''}</span>
                ${item.dateInfo?.savedAt ? `<span class="ais-date-chip">${esc(fmtShortDate(item.dateInfo.savedAt))}</span>` : ''}
            </div>`);
        } else if (settings.showTimestamps && item.dateInfo?.savedAt) {
            parts.push(`<div class="ais-meta-top-row">
                <span class="ais-date-chip">Saved ${esc(fmtShortDate(item.dateInfo.savedAt))}</span>
            </div>`);
        }

        // Row 2: Clean Matched vs Missing Term Coverage Pills
        const hasShownColorChip = Boolean(settings.showTermCoverage && Array.isArray(item.matchedTerms) && item.matchedTerms.some(m => m.via === 'visual_color'));
        if (settings.showTermCoverage && ((item.matchedTerms && item.matchedTerms.length > 0) || (item.missingTerms && item.missingTerms.length > 0))) {
            const hitPills = (item.matchedTerms || []).map(m => formatTermCoverageChip(m, item)).join('');
            const missPills = (item.missingTerms || []).map(t =>
                `<span class="ais-term-miss" title="Not detected in this item">✗ ${esc(t)}</span>`
            ).join('');
            parts.push(`<div class="ais-term-cov-row">${hitPills}${missPills}</div>`);
        }

        // Row 3: Compact "Why It Chose This" chips (up to 3) & snippet
        if (settings.showWhy && Array.isArray(item.matchReasons) && item.matchReasons.length > 0) {
            const top = item.matchReasons[0];
            parts.push(`<div class="ais-why-box">
                <div class="ais-why-pills">
                    ${item.matchReasons.slice(0, 3).map(r => `<span class="ais-why-pill" title="${esc(r.snippet || r.label)}">${esc(r.icon)} ${esc(r.label)}</span>`).join('')}
                </div>
                ${top.snippet ? `<div class="ais-why-snippet" title="${esc(top.snippet)}">"${esc(top.snippet)}"</div>` : ''}
            </div>`);
        }

        // Row 4: Clickable Video Timestamps
        if (settings.showTimestamps && Array.isArray(item.matchedTimestamps) && item.matchedTimestamps.length > 0) {
            parts.push(`<div class="ais-ts-row">
                <span class="ais-ts-heading">⏱ Moments:</span>
                ${item.matchedTimestamps.map(ts => `<button type="button" class="ais-ts-btn" onclick="event.stopPropagation(); openSearchResultAtTime('${esc(item.id)}', ${Number(ts.sec || 0)})" title="${esc(ts.label)}">${esc(ts.timeLabel)} · ${esc(String(ts.label || '').slice(0, 22))}</button>`).join('')}
            </div>`);
        }

        // Row 5: Vision Objects / Editing Styles + Deep Scan button
        if (settings.showVisionTags) {
            const visObjs = item.visionMeta?.objects || [];
            const styles = item.matchedStyles || [];
            const chips = [...visObjs.slice(0, 2), ...styles.slice(0, 1).map(s => `🎬 ${s.replace(/_/g, ' ')}`)];
            if (!hasShownColorChip && item.visualColorMatch?.fgPct >= 4) {
                chips.unshift(`🎨 ${item.visualColorMatch.fgPct}% ${item.visualColorMatch.colorId}`);
            }
            if (item.neuralClipPct >= 35) {
                chips.unshift(`🧠 ${item.neuralClipPct}% Visual`);
            }
            parts.push(`<div class="ais-vision-row">
                <div class="ais-vision-chips">
                    ${chips.map(c => `<span class="ais-vision-chip">${esc(c)}</span>`).join('')}
                </div>
                <button type="button" class="ais-deepscan-btn" onclick="event.stopPropagation(); deepVisionScanSingleItem('${esc(item.id)}', this)" title="Scan 4 video keyframes with Gemini Vision to index visible objects &amp; timestamps">${item.visionMeta ? '🔄 Re-Scan' : '👁️ Scan'}</button>
            </div>`);
        }

        if (parts.length === 0) {
            return card;
        }

        const tile = document.createElement('div');
        tile.className = `ais-result-tile ais-tier-${tierKey}`;
        const metaDiv = document.createElement('div');
        metaDiv.className = 'ai-search-card-meta';
        metaDiv.innerHTML = parts.join('');
        metaDiv.addEventListener('click', (e) => {
            if (!e.target.closest('button')) {
                card.click();
            }
        });
        tile.appendChild(card);
        tile.appendChild(metaDiv);
        return tile;
    }

    function getGroupKeyForItem(item, groupBy) {
        if (groupBy === 'tier') return `${item.matchTierIcon || '🎯'} ${item.matchTierLabel || 'Ranked Match'}`;
        if (groupBy === 'reason') return item.matchReasons?.[0]?.label || 'General Match';
        if (groupBy === 'collection') return (item.collectionNames && item.collectionNames[0]) || 'Uncategorized';
        if (groupBy === 'creator') return item.username ? `@${item.username}` : 'Unknown Creator';
        if (groupBy === 'language') return (item.detectedLanguages && item.detectedLanguages[0]) || 'other';
        return 'All';
    }

    function renderSuperSearchResults(response, keepScrollOrFilter = false) {
        const container = document.getElementById('searchResults');
        if (!container) return;

        if (!keepScrollOrFilter) {
            activeTierFilter = 'all';
        }

        const rawResults = response.results || [];
        const minAcc = Number(settings.minAccuracy || 0);
        let results = minAcc > 0
            ? rawResults.filter(r => Number(r.accuracyPct || r.relevanceScore || 0) >= minAcc)
            : rawResults;

        if (activeTierFilter !== 'all') {
            results = results.filter(r => r.matchTier === activeTierFilter);
        }

        const matchedCols = Array.isArray(response.matchedCollections) ? response.matchedCollections : [];
        const answer = response.queryAnswer;
        const tCounts = response.tierCounts || answer?.tierCounts || {};

        if (results.length === 0 && matchedCols.length === 0) {
            container.innerHTML = `
                <div class="search-empty">
                    <div class="empty-icon">🔍</div>
                    <h3>No matches above ${minAcc}% accuracy for "${esc(response.query || '')}"</h3>
                    <p>Switch Match Mode to <b>Smart Tiered</b>, lower the Min Accuracy slider in ⚙️ Search Settings, or click a Tier pill.</p>
                    <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:10px;">
                        ${activeTierFilter !== 'all' ? `<button type="button" class="voxo-pill-btn" onclick="setAiSearchTierFilter('all')">Show All Tiers</button>` : ''}
                        ${minAcc > 0 ? `<button type="button" class="voxo-pill-btn" onclick="onAiSearchMinAccuracyChange(0); syncSettingsDom?.();">Reset Min Accuracy to 0%</button>` : ''}
                        <button type="button" class="voxo-pill-btn" style="background:rgba(168,85,247,0.2);border-color:#a855f7;color:#e9d5ff;" data-query="${esc(response.query || '')}" onclick="askVaultAboutCurrentSearch(this.dataset.query)">✨ Ask Vault AI Instead</button>
                    </div>
                </div>
            `;
            return;
        }

        const tierPillsHtml = Object.values(tCounts).some(v => v > 0) ? `
            <div class="ais-tier-bar">
                <button type="button" class="ais-tier-pill ${activeTierFilter === 'all' ? 'active' : ''}" onclick="setAiSearchTierFilter('all')">🌐 All <b>${rawResults.length.toLocaleString()}</b></button>
                ${TIER_META.map(tm => {
                    const cnt = Number(tCounts[tm.id] || 0);
                    if (!cnt) return '';
                    return `<button type="button" class="ais-tier-pill ${activeTierFilter === tm.id ? 'active' : ''}" onclick="setAiSearchTierFilter('${tm.id}')">${tm.icon} ${esc(tm.label)} <b>${cnt.toLocaleString()}</b></button>`;
                }).join('')}
            </div>
        ` : '';

        const answerHtml = answer ? `
            <div id="aiSearchAnswerBanner" class="ais-answer-banner">
                <div class="ais-answer-main">
                    <div class="ais-answer-badge">${answer.isCountQuery ? '📊 INSTANT VAULT COUNT ANSWER' : '🧠 HYPERSEARCH v3 SUMMARY (EXACT PHRASE FIRST)'}</div>
                    <h3>${esc(answer.headline)}</h3>
                    <div class="ais-answer-kpis">
                        <span>🎯 <b>${results.length.toLocaleString()}</b> visible${minAcc > 0 ? ` (above ${minAcc}%)` : ''}</span>
                        <span>🎬 <b>${(answer.breakdown?.reels || 0).toLocaleString()}</b> Reels</span>
                        <span>📸 <b>${(answer.breakdown?.posts || 0).toLocaleString()}</b> Posts</span>
                        <span>📑 <b>${(answer.breakdown?.carousels || 0).toLocaleString()}</b> Carousels</span>
                        <span>👁️ <b>${(answer.breakdown?.visionIndexed || 0).toLocaleString()}</b> Vision-Indexed</span>
                        <span>▶ <b>${fmtNum(answer.totalViews || 0)}</b> Total Views</span>
                        <span>✨ Avg Accuracy <b>${answer.avgAccuracyPct || 0}%</b></span>
                    </div>
                    ${tierPillsHtml}
                    ${(answer.topCreators || []).length > 0 ? `
                        <div class="ais-answer-chips">
                            <span style="color:#94a3b8;font-size:11px;">Top Creators:</span>
                            ${answer.topCreators.slice(0, 4).map(c => `<span class="ais-top-chip">@${esc(c.username)} (${c.count})</span>`).join('')}
                        </div>` : ''}
                </div>
                <div class="ais-answer-actions">
                    <button type="button" class="voxo-pill-btn" onclick="if(window.openExportSearchBrief) openExportSearchBrief()">📋 Brief HTML</button>
                    <button type="button" class="voxo-pill-btn" style="background:rgba(168,85,247,0.2);border-color:rgba(168,85,247,0.45);color:#e9d5ff;" data-query="${esc(response.query || '')}" onclick="askVaultAboutCurrentSearch(this.dataset.query)">✨ Ask Vault AI</button>
                    <button type="button" class="voxo-pill-btn" style="background:rgba(236,72,153,0.18);border-color:rgba(236,72,153,0.4);color:#fbcfe8;" onclick="sendTopSearchResultsToBlender()">🎛️ Mix Top 5</button>
                </div>
            </div>
        ` : '';

        const matchedColsHtml = matchedCols.length > 0 ? `
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:14px;padding:10px 14px;border-radius:10px;background:rgba(15,23,42,0.55);border:1px solid rgba(168,85,247,0.22);">
                <span style="font-size:11.5px;color:#d8b4fe;font-weight:700;">📁 Matching Collections:</span>
                ${matchedCols.map(c => `<button type="button" class="voxo-pill-btn" style="font-size:11.5px;padding:4px 10px;" onclick="const s=document.getElementById('aiSearchCollectionSelect');if(s){s.value='${esc(String(c.id))}';performAISearch();}">${esc(c.name)} (${c.count || 0})</button>`).join('')}
            </div>` : '';

        const displayLimit = Number(window._aiSearchDisplayLimit || 48);
        const visibleItems = results.slice(0, displayLimit);
        const hasMore = results.length > visibleItems.length;

        container.innerHTML = `
            ${answerHtml}
            ${matchedColsHtml}
            <div class="search-results-header" style="flex-wrap:wrap;gap:10px;">
                <div>
                    <h3>${results.length.toLocaleString()} results ${response.query ? `for "${esc(response.query)}"` : ''}</h3>
                    <span class="search-time">Showing ${visibleItems.length} of ${results.length.toLocaleString()} · Computed in ${Number(response.searchTime || 0).toFixed(2)}s · Mode: ${esc(response.matchMode || 'smart')} / ${esc(response.searchType || 'semantic')}</span>
                </div>
            </div>
            <div id="searchResultsMount"></div>
            ${hasMore ? `<div style="text-align:center;margin-top:20px;"><button type="button" class="voxo-btn voxo-btn-primary" style="padding:10px 24px;" onclick="loadMoreSearchResults()">Load +48 More (${results.length - visibleItems.length} remaining)</button></div>` : ''}
        `;

        const mount = document.getElementById('searchResultsMount');
        if (!mount) return;

        const groupBy = settings.groupBy || 'none';
        if (groupBy !== 'none') {
            const groups = new Map();
            for (const it of visibleItems) {
                const gk = getGroupKeyForItem(it, groupBy);
                if (!groups.has(gk)) groups.set(gk, []);
                groups.get(gk).push(it);
            }
            for (const [gk, list] of groups.entries()) {
                const secEl = document.createElement('div');
                secEl.className = 'ais-group-section';
                secEl.innerHTML = `<div class="ais-group-header"><span>${esc(gk)}</span><span class="ais-group-count">${list.length} item${list.length === 1 ? '' : 's'}</span></div>`;
                const grid = document.createElement('div');
                grid.className = 'content-grid ais-results-grid';
                list.forEach(it => grid.appendChild(buildSearchResultTile(it, results)));
                secEl.appendChild(grid);
                mount.appendChild(secEl);
            }
        } else {
            const grid = document.createElement('div');
            grid.className = 'content-grid ais-results-grid';
            grid.id = 'searchResultsGrid';
            visibleItems.forEach(it => grid.appendChild(buildSearchResultTile(it, results)));
            mount.appendChild(grid);
        }
    }
    window.renderSuperSearchResults = renderSuperSearchResults;

    function openExportSearchBrief() {
        const ids = (window.state?.searchResults || []).slice(0, 20).map(it => it.id);
        const q = document.getElementById('aiSearchInput')?.value?.trim() || 'AI Search Results';
        if (typeof window.exportSelectedItemsBrief === 'function' && window.state) {
            fetch('/api/briefs/export-html', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ itemIds: ids, title: `AI Search Brief — ${q}`, saveToStudio: true })
            }).then(r => r.json()).then(res => {
                if (res.success && res.fileUrl) window.open(res.fileUrl, '_blank', 'noopener');
            }).catch(() => {});
        }
    }
    window.openExportSearchBrief = openExportSearchBrief;
    window.syncSettingsDom = syncSettingsDom;
})();
