// ==============================================================================
// UNLOCKT - AI VIRAL LAB & 5-IN-1 REEL REMIX CLIENT CONTROLLER (v2.2.0)
// REEL FORENSICS v2.0.0 Interactive Taxonomy & Master Viral Blender
// Developed for Mahmoud Madi | VOXO Labs (@voxolabs.ai)
// ==============================================================================

(function () {
    // Local AI Lab State
    const aiState = {
        analyses: {},
        remixes: [],
        vaultCandidates: [],
        selectedForMixer: [], // Array of clean normalized item objects (max 5)
        activeGenreFilter: 'all',
        searchTerm: '',
        collectionId: 'all',
        statusFilter: 'all',
        sortBy: 'views',
        vaultStats: { totalReels: 0, analyzedCount: 0, cachedVideosCount: 0, avgViralityScore: 0 },
        searchDebounceTimer: null,
        isLoading: false
    };

    window.aiState = aiState;

    // Initialize when DOM is ready
    document.addEventListener('DOMContentLoaded', () => {
        initAILab();
    });

    async function initAILab() {
        renderMixerSlots();
        await loadAILabData();
    }
    window.initAILab = initAILab;

    async function populateAiLabCollectionsDropdowns() {
        let cols = (window.state && Array.isArray(window.state.collections) && window.state.collections.length > 0)
            ? window.state.collections
            : null;
        if (!cols) {
            try {
                const res = await fetch('/api/collections').then(r => r.json());
                if (Array.isArray(res)) cols = res;
                else if (Array.isArray(res.collections)) cols = res.collections;
            } catch (_) {}
        }
        if (!Array.isArray(cols)) return;
        const sortedCols = cols.filter(c => c.type !== 'smart').sort((a, b) => (b.count || 0) - (a.count || 0));
        ['aiLabCollectionFilter', 'aiHookCollectionSelect'].forEach(selId => {
            const sel = document.getElementById(selId);
            if (!sel) return;
            const prev = sel.value || 'all';
            let html = `<option value="all">🌐 All Collections</option>`;
            sortedCols.forEach(c => {
                html += `<option value="${escapeHtml(String(c.id))}">📁 ${escapeHtml(c.name)} (${c.count || 0})</option>`;
            });
            sel.innerHTML = html;
            sel.value = [...sel.options].some(o => o.value === prev) ? prev : 'all';
        });
    }

    function updateAiLabKpiStrip() {
        const analyzedArr = Object.values(aiState.analyses || {});
        const scores = analyzedArr.map(a => Number(a.estimated_virality_score || 0)).filter(n => n > 0);
        const avgScore = aiState.vaultStats.avgViralityScore || (scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0);

        const setEl = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
        setEl('aiLabStatAnalyzed', formatNumber(analyzedArr.length));
        setEl('aiLabStatAvgScore', avgScore ? `${avgScore} / 100` : '—');
        setEl('aiLabStatRemixes', formatNumber((aiState.remixes || []).length));
        setEl('aiLabStatCached', formatNumber(aiState.vaultStats.cachedVideosCount || 0));
    }

    async function loadVaultCandidates() {
        try {
            const params = new URLSearchParams({
                collectionId: aiState.collectionId || 'all',
                q: aiState.searchTerm || '',
                filter: aiState.statusFilter || 'all',
                sort: aiState.sortBy || 'views',
                limit: '36'
            });
            const res = await fetch(`/api/ai/vault-candidates?${params.toString()}`).then(r => r.json());
            if (res && res.success) {
                aiState.vaultCandidates = Array.isArray(res.items) ? res.items : [];
                aiState.vaultStats = {
                    totalReels: res.totalReels || 0,
                    analyzedCount: res.analyzedCount || 0,
                    cachedVideosCount: res.cachedVideosCount || 0,
                    avgViralityScore: res.avgViralityScore || 0
                };
                updateAiLabKpiStrip();
            }
        } catch (err) {
            console.warn('loadVaultCandidates error:', err.message);
        }
    }

    // Load analyses, remixes, collections & vault candidates from API
    async function loadAILabData(forceRefresh = false) {
        try {
            const [analysesRes, remixesRes] = await Promise.all([
                fetch('/api/ai/analyses').then(r => r.json()),
                fetch('/api/ai/remixes').then(r => r.json()),
                populateAiLabCollectionsDropdowns()
            ]);

            if (analysesRes.success) {
                aiState.analyses = analysesRes.analyses || {};
                updateAnalysesBadges();
            }

            if (remixesRes.success) {
                aiState.remixes = remixesRes.remixes || [];
                updateRemixesBadges();
            }

            await loadVaultCandidates();
            renderMixerSlots();
            renderAnalysesGrid();
            renderRemixesList();
            renderGenrePills();
            updateAiLabKpiStrip();
            if (typeof window.loadSavedBlueprints === 'function') window.loadSavedBlueprints();
        } catch (err) {
            console.error('Error loading AI Lab data:', err);
        }
    }
    window.loadAILabData = loadAILabData;

    function updateAnalysesBadges() {
        const count = Object.keys(aiState.analyses).length;
        const badge = document.getElementById('aiAnalysesCountBadge');
        if (badge) badge.textContent = count;
    }

    function updateRemixesBadges() {
        const count = aiState.remixes.length;
        const badge = document.getElementById('aiRemixesCountBadge');
        if (badge) badge.textContent = count;
    }

    // Subtab switching (7 tabs: analyses | remixes | hooks | hookbank | decoder | architect | scorer)
    window.switchAISubTab = function (tabName, btn) {
        document.querySelectorAll('.ailab-subtab').forEach(b => b.classList.remove('active'));
        if (btn) {
            btn.classList.add('active');
        } else {
            const btns = document.querySelectorAll('.ailab-subtab');
            const idxMap = { analyses: 0, remixes: 1, hooks: 2, hookbank: 3, decoder: 4, architect: 5, scorer: 6 };
            if (btns[idxMap[tabName]]) btns[idxMap[tabName]].classList.add('active');
        }

        const panes = {
            analyses: document.getElementById('aiAnalysesTabContent'),
            remixes: document.getElementById('aiRemixesTabContent'),
            hooks: document.getElementById('aiHooksTabContent'),
            hookbank: document.getElementById('aiHookBankTabContent'),
            decoder: document.getElementById('aiDecoderTabContent'),
            architect: document.getElementById('aiArchitectTabContent'),
            scorer: document.getElementById('aiScorerTabContent')
        };

        for (const [k, el] of Object.entries(panes)) {
            if (!el) continue;
            if (k === tabName) {
                el.classList.remove('hidden');
                el.classList.add('active');
            } else {
                el.classList.add('hidden');
                el.classList.remove('active');
            }
        }

        if (tabName === 'hookbank' && typeof window.loadHookBank === 'function') {
            window.loadHookBank();
        }
        if ((tabName === 'decoder' || tabName === 'architect' || tabName === 'scorer') && typeof window.loadViralIntelligenceData === 'function') {
            window.loadViralIntelligenceData();
        }
        if (tabName === 'architect' && typeof window.loadSavedBlueprints === 'function') {
            window.loadSavedBlueprints();
        }
    };

    // ==============================================================================
    // 5-IN-1 MIXER SLOTS ENGINE (BUG-FREE BY ID RESOLUTION)
    // ==============================================================================

    function renderMixerSlots() {
        const row = document.getElementById('mixerSlotsRow');
        const counter = document.getElementById('mixerSlotCount');
        const launchBtn = document.getElementById('launchRemixBtn');
        if (!row) return;

        row.innerHTML = '';
        const count = aiState.selectedForMixer.length;
        if (counter) counter.textContent = `${count} / 5`;
        if (launchBtn) launchBtn.disabled = count < 2;

        for (let i = 0; i < 5; i++) {
            const item = aiState.selectedForMixer[i];
            const slot = document.createElement('div');
            slot.className = `mixer-slot ${item ? 'filled' : ''}`;

            if (item) {
                const thumbUrl = item.localThumbnail || `/api/thumbnails/${item.id}`;
                slot.innerHTML = `
                    <img src="${thumbUrl}" class="mixer-slot-thumb" onerror="this.src='/unlockt-logo.png'">
                    <button class="mixer-slot-remove" onclick="event.stopPropagation(); removeMixerSlot(${i})" title="Remove Slot ${i + 1}">✕</button>
                    <div class="mixer-slot-overlay">@${item.username || 'Reel ' + (i + 1)}</div>
                `;
                slot.onclick = () => {
                    if (aiState.analyses[item.id]) {
                        openAnalysisModal(item.id);
                    } else if (window.openModal) {
                        const vaultItem = (window.state?.allContent || []).find(x => String(x.id) === String(item.id));
                        if (vaultItem) window.openModal(vaultItem);
                    }
                };
            } else {
                slot.innerHTML = `
                    <span class="mixer-slot-num">Slot ${i + 1}</span>
                    <span class="mixer-slot-icon">+</span>
                    <span style="font-size: 10px; color: #64748b; margin-top: 4px;">Click to Add</span>
                `;
                slot.onclick = () => {
                    const search = document.getElementById('aiAnalysesSearch');
                    if (search) {
                        search.focus();
                        search.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }
                };
            }
            row.appendChild(slot);
        }

        // Update modal button if currently open
        if (window.state && window.state.currentModalItem) {
            updateModalMixerButton(window.state.currentModalItem.id);
        }
    }
    window.renderMixerSlots = renderMixerSlots;

    window.removeMixerSlot = function (index) {
        if (index >= 0 && index < aiState.selectedForMixer.length) {
            const removed = aiState.selectedForMixer.splice(index, 1)[0];
            renderMixerSlots();
            renderAnalysesGrid();
            if (removed && window.showToast) {
                window.showToast(`Removed @${removed.username || 'reel'} from 5-in-1 blender`, 'info');
            }
        }
    };

    window.clearMixerSlots = function () {
        aiState.selectedForMixer = [];
        renderMixerSlots();
        renderAnalysesGrid();
        if (window.showToast) window.showToast('5-in-1 Mixer slots cleared', 'info');
    };

    // Robust Toggle by ID - Fixes the replacement/empty slot bug
    window.toggleMixerSelectionById = function (rawId) {
        if (!rawId) return;
        const cleanId = String(rawId).trim();
        const existingIdx = aiState.selectedForMixer.findIndex(i => String(i.id || i.instagramId || i.code) === cleanId);

        if (existingIdx >= 0) {
            aiState.selectedForMixer.splice(existingIdx, 1);
            if (window.showToast) window.showToast('Removed from 5-in-1 Blender', 'info');
        } else {
            if (aiState.selectedForMixer.length >= 5) {
                if (window.showToast) {
                    window.showToast('Max 5 reels reached for 5-in-1 Blender. Remove one first.', 'warning');
                } else {
                    alert('You can select a maximum of 5 reels for the 5-in-1 remix. Remove one to add this.');
                }
                return;
            }

            // Resolve item data cleanly across allContent, vaultCandidates, and analyses
            let item = null;
            if (window.state && Array.isArray(window.state.allContent)) {
                item = window.state.allContent.find(x => String(x.id || x.instagramId || x.code) === cleanId);
            }
            if (!item && Array.isArray(aiState.vaultCandidates)) {
                item = aiState.vaultCandidates.find(x => String(x.id || x.instagramId || x.code) === cleanId);
            }

            if (!item && aiState.analyses[cleanId]) {
                const an = aiState.analyses[cleanId];
                item = {
                    id: cleanId,
                    username: an.reelInfo?.username || 'creator',
                    caption: an.reelInfo?.caption || '',
                    localThumbnail: an.reelInfo?.localThumbnail || `/api/thumbnails/${cleanId}`,
                    instagramUrl: an.reelInfo?.instagramUrl || ''
                };
            }

            if (!item) {
                item = {
                    id: cleanId,
                    username: 'creator',
                    localThumbnail: `/api/thumbnails/${cleanId}`
                };
            }

            // Ensure clean guaranteed structure
            const normalized = {
                id: cleanId,
                username: item.username || 'creator',
                caption: item.caption || '',
                localThumbnail: item.localThumbnail || `/api/thumbnails/${cleanId}`,
                instagramUrl: item.instagramUrl || `https://instagram.com/p/${item.code || cleanId}`,
                views: item.views || 0,
                likes: item.likes || 0
            };

            aiState.selectedForMixer.push(normalized);
            if (window.showToast) window.showToast(`Added @${normalized.username} to 5-in-1 Blender! (${aiState.selectedForMixer.length}/5)`, 'success');
        }

        renderMixerSlots();
        renderAnalysesGrid();
        updateModalMixerButton(cleanId);
    };

    // Legacy compatibility wrapper
    window.toggleMixerSelection = function (item) {
        if (!item) return;
        const id = item.id || item.instagramId || item.code;
        window.toggleMixerSelectionById(id);
    };

    // Update modal button state
    function updateModalMixerButton(itemId) {
        const mixBtn = document.getElementById('modalAiMixBtn');
        if (!mixBtn) return;
        const isSelected = aiState.selectedForMixer.some(i => String(i.id) === String(itemId));
        if (isSelected) {
            mixBtn.className = 'modal-btn mix-btn selected';
            mixBtn.innerHTML = '<span class="icon">✓</span> In 5-in-1 Blender';
        } else {
            mixBtn.className = 'modal-btn mix-btn';
            mixBtn.innerHTML = '<span class="icon">🎛️</span> + Add to 5-in-1';
        }
    }
    window.updateModalMixerButton = updateModalMixerButton;

    // ==============================================================================
    // GENRE PILLS & SEARCH FILTERS
    // ==============================================================================

    function renderGenrePills() {
        const container = document.getElementById('aiGenrePills');
        if (!container) return;

        const genres = new Set();
        Object.values(aiState.analyses).forEach(a => {
            if (a.genre) genres.add(a.genre);
        });

        const list = ['all', ...Array.from(genres).slice(0, 8)];
        container.innerHTML = list.map(g => `
            <button class="ailab-genre-pill ${aiState.activeGenreFilter === g ? 'active' : ''}" onclick="filterByGenre('${escapeHtml(g)}', this)">
                ${g === 'all' ? 'All Genres' : escapeHtml(g)}
            </button>
        `).join('');
    }

    window.filterByGenre = function (genre, btn) {
        aiState.activeGenreFilter = genre;
        document.querySelectorAll('.ailab-genre-pill').forEach(b => b.classList.remove('active'));
        if (btn) btn.classList.add('active');
        renderAnalysesGrid();
    };

    window.filterAnalysesList = function () {
        const input = document.getElementById('aiAnalysesSearch');
        aiState.searchTerm = input ? input.value.toLowerCase().trim() : '';
        renderAnalysesGrid();
        clearTimeout(aiState.searchDebounceTimer);
        aiState.searchDebounceTimer = setTimeout(async () => {
            await loadVaultCandidates();
            renderAnalysesGrid();
        }, 280);
    };

    window.onChangeAiLabVaultFilter = async function () {
        aiState.collectionId = document.getElementById('aiLabCollectionFilter')?.value || 'all';
        aiState.statusFilter = document.getElementById('aiLabStatusFilter')?.value || 'all';
        aiState.sortBy = document.getElementById('aiLabSortSelect')?.value || 'views';
        await loadVaultCandidates();
        renderAnalysesGrid();
    };

    window.autoPickTop5ForBlender = function () {
        const analyzedPool = Object.values(aiState.analyses || {})
            .sort((a, b) => (Number(b.estimated_virality_score || 0) - Number(a.estimated_virality_score || 0)) || ((b.reelInfo?.views || 0) - (a.reelInfo?.views || 0)));
        const candidatePool = Array.isArray(aiState.vaultCandidates) ? aiState.vaultCandidates : [];
        const picked = [];
        const seen = new Set();

        for (const a of analyzedPool) {
            if (picked.length >= 5) break;
            const id = String(a.id);
            if (!seen.has(id)) {
                seen.add(id);
                picked.push({
                    id,
                    username: a.reelInfo?.username || 'creator',
                    caption: a.reelInfo?.caption || '',
                    localThumbnail: a.reelInfo?.localThumbnail || `/api/thumbnails/${id}`,
                    instagramUrl: a.reelInfo?.instagramUrl || '',
                    views: a.reelInfo?.views || 0,
                    likes: a.reelInfo?.likes || 0
                });
            }
        }
        for (const c of candidatePool) {
            if (picked.length >= 5) break;
            const id = String(c.id);
            if (!seen.has(id)) {
                seen.add(id);
                picked.push({
                    id,
                    username: c.username || 'creator',
                    caption: c.caption || '',
                    localThumbnail: c.localThumbnail || `/api/thumbnails/${id}`,
                    instagramUrl: c.instagramUrl || '',
                    views: c.views || 0,
                    likes: c.likes || 0
                });
            }
        }

        if (picked.length === 0) {
            if (window.showToast) window.showToast('No reels loaded yet to pick', 'warning');
            return;
        }
        aiState.selectedForMixer = picked;
        renderMixerSlots();
        renderAnalysesGrid();
        if (window.showToast) window.showToast(`✨ Loaded top ${picked.length} reels into 5-in-1 Blender!`, 'success');
    };

    // ==============================================================================
    // ANALYSES GRID & ALL-VAULT REELS DIRECT TRIGGER
    // ==============================================================================

    function renderAnalysesGrid() {
        const grid = document.getElementById('aiAnalysesGrid');
        if (!grid) return;

        const analyzedList = Object.values(aiState.analyses || {});
        const showAnalyzed = aiState.statusFilter !== 'unanalyzed';
        const showUnanalyzed = aiState.statusFilter !== 'analyzed';

        let filtered = showAnalyzed ? analyzedList.filter(item => {
            if (aiState.activeGenreFilter !== 'all' && item.genre !== aiState.activeGenreFilter) return false;
            if (aiState.searchTerm) {
                const term = aiState.searchTerm;
                const matchUser = (item.reelInfo?.username || '').toLowerCase().includes(term);
                const matchGenre = (item.genre || '').toLowerCase().includes(term);
                const matchHook = (item.visual_hook || '').toLowerCase().includes(term);
                const matchType = (item.hook_type || '').toLowerCase().includes(term);
                const matchCaption = (item.reelInfo?.caption || '').toLowerCase().includes(term);
                if (!matchUser && !matchGenre && !matchHook && !matchType && !matchCaption) return false;
            }
            if (aiState.collectionId && aiState.collectionId !== 'all' && Array.isArray(aiState.vaultCandidates) && aiState.vaultCandidates.length > 0) {
                const matchInScope = aiState.vaultCandidates.some(vc => String(vc.id) === String(item.id));
                if (!matchInScope && aiState.statusFilter !== 'analyzed') return false;
            }
            return true;
        }) : [];

        if (aiState.sortBy === 'virality') {
            filtered.sort((a, b) => (Number(b.estimated_virality_score || 0) - Number(a.estimated_virality_score || 0)));
        } else if (aiState.sortBy === 'likes') {
            filtered.sort((a, b) => (Number(b.reelInfo?.likes || 0) - Number(a.reelInfo?.likes || 0)));
        } else {
            filtered.sort((a, b) => (Number(b.reelInfo?.views || 0) - Number(a.reelInfo?.views || 0)) || (Number(b.estimated_virality_score || 0) - Number(a.estimated_virality_score || 0)));
        }

        // Pull unanalyzed / cached candidates directly from ALL 14,100+ vault items via server endpoint
        const fallbackPool = (window.state && Array.isArray(window.state.allContent)) ? window.state.allContent : [];
        const rawCandidatePool = (Array.isArray(aiState.vaultCandidates) && aiState.vaultCandidates.length > 0)
            ? aiState.vaultCandidates
            : fallbackPool;

        const unanalyzedReels = showUnanalyzed ? rawCandidatePool.filter(i => {
            const isReel = i.type === 'reel' || i.isVideo || Boolean(i.isCachedVideo);
            const idStr = String(i.id || '');
            const notYetAnalyzed = !aiState.analyses[idStr] && !aiState.analyses[idStr.split('_')[0]];
            if (!isReel || !notYetAnalyzed) return false;
            if (aiState.statusFilter === 'cached' && !i.isCachedVideo) return false;
            return true;
        }).slice(0, 24) : [];

        if (filtered.length === 0 && unanalyzedReels.length === 0) {
            grid.innerHTML = `
                <div style="grid-column: 1 / -1; text-align: center; padding: 40px; color: #94a3b8;">
                    <div style="font-size: 32px; margin-bottom: 10px;">🔍</div>
                    <h3 style="color: #fff; margin-bottom: 6px;">No reels match your filter</h3>
                    <p style="margin: 0 0 16px;">Try clearing filters or choosing another collection.</p>
                    <button class="ailab-btn secondary" onclick="document.getElementById('aiAnalysesSearch').value=''; document.getElementById('aiLabStatusFilter').value='all'; onChangeAiLabVaultFilter(); filterAnalysesList();">
                        Reset Filters
                    </button>
                </div>
            `;
            return;
        }

        let html = '';

        // Render Analyzed Cards
        filtered.forEach(analysis => {
            const isSelected = aiState.selectedForMixer.some(i => String(i.id) === String(analysis.id));
            const thumbUrl = analysis.reelInfo?.localThumbnail || `/api/thumbnails/${analysis.id}`;
            const score = analysis.estimated_virality_score || 80;
            const user = analysis.reelInfo?.username || 'creator';

            html += `
                <div class="ai-card" data-id="${analysis.id}">
                    <div class="ai-card-top">
                        <div class="ai-card-thumb-wrap" onclick="openAnalysisModal('${analysis.id}')" style="cursor: pointer;">
                            <img src="${thumbUrl}" class="ai-card-thumb" onerror="this.src='/unlockt-logo.png'">
                            <span class="ai-thumb-badge">⚡ Forensic</span>
                        </div>
                        <div class="ai-card-meta">
                            <span class="ai-card-genre">${escapeHtml(analysis.genre || 'Viral Reel')}</span>
                            <span class="ai-card-user">@${escapeHtml(user)}</span>
                            <span class="ai-card-caption">${escapeHtml(analysis.verbal_or_text_hook || analysis.reelInfo?.caption || '')}</span>
                        </div>
                    </div>

                    <div class="ai-card-hook-block">
                        <div class="ai-card-hook-label">Hook: ${escapeHtml(analysis.hook_type || 'Curiosity Gap')}</div>
                        <div style="font-size: 12px; line-height: 1.4;">${escapeHtml(analysis.visual_hook || 'High retention pattern interrupt')}</div>
                    </div>

                    <div class="ai-card-metrics-row">
                        <span class="ai-virality-meter">🔥 Virality: ${score}/100</span>
                        <span>${analysis.reelInfo?.views ? formatNumber(analysis.reelInfo.views) + ' views' : 'Analyzed'}</span>
                    </div>

                    <div class="ai-card-actions">
                        <button class="ai-btn-sm add-mixer ${isSelected ? 'selected' : ''}" onclick="toggleMixerSelectionById('${analysis.id}')">
                            ${isSelected ? '✓ In Blender' : '+ Add to 5-in-1'}
                        </button>
                        <button class="ai-btn-sm" onclick="openAnalysisModal('${analysis.id}')" style="background: rgba(168,85,247,0.2); border-color: rgba(168,85,247,0.4); color: #fff;">
                            ⚡ Deep Dive
                        </button>
                        <button class="ai-btn-sm" onclick="if(window.decodeReelInViralLab) decodeReelInViralLab('${analysis.id}')" style="background: rgba(56,189,248,0.16); border-color: rgba(56,189,248,0.35); color: #bae6fd;" title="Decode IG Seed Audience & Paradox Routing">
                            🧠 Decode
                        </button>
                        <button class="ai-btn-sm" onclick="deleteAnalysisInteractive('${analysis.id}')" style="flex:0 0 34px;color:#f87171;" title="Delete Analysis">
                            🗑️
                        </button>
                    </div>
                </div>
            `;
        });

        // Render Unanalyzed Reels from ALL vault collections with direct 1-click analysis
        unanalyzedReels.forEach(item => {
            const isSelected = aiState.selectedForMixer.some(i => String(i.id) === String(item.id));
            const thumbUrl = item.localThumbnail || `/api/thumbnails/${item.id}`;

            html += `
                <div class="ai-card unanalyzed" style="opacity: 0.92; border-style: dashed; border-color: ${item.isCachedVideo ? 'rgba(16,185,129,0.35)' : 'rgba(255,255,255,0.18)'};" data-id="${item.id}">
                    <div class="ai-card-top">
                        <div class="ai-card-thumb-wrap" onclick="if(window.openItemFromCacheCenter) openItemFromCacheCenter('${escapeHtml(String(item.id))}')" style="cursor:pointer;">
                            <img src="${thumbUrl}" class="ai-card-thumb" onerror="this.src='/unlockt-logo.png'">
                            <span class="ai-thumb-badge" style="background: ${item.isCachedVideo ? 'rgba(16,185,129,0.85)' : 'rgba(100,116,139,0.8)'};">${item.isCachedVideo ? '🎥 Video Ready' : 'Vault Reel'}</span>
                        </div>
                        <div class="ai-card-meta">
                            <span class="ai-card-genre" style="color: ${item.isCachedVideo ? '#6ee7b7' : '#94a3b8'};">${item.views ? '▶️ ' + formatNumber(item.views) + ' views' : 'Ready to Analyze'}</span>
                            <span class="ai-card-user">@${escapeHtml(item.username || 'creator')}</span>
                            <span class="ai-card-caption">${escapeHtml(item.caption || 'Reel from your Instagram saves')}</span>
                        </div>
                    </div>

                    <div class="ai-card-hook-block" style="border-left-color: #64748b; background: rgba(15,23,42,0.4);">
                        <div class="ai-card-hook-label" style="color: #94a3b8;">Unanalyzed Reel</div>
                        <div style="color: #94a3b8; font-size: 12px;">${item.isCachedVideo ? 'Full local video ready for FFmpeg cut map + Gemini 3 Vision forensics.' : 'Click below to analyze keyframes, OCR & hooks.'}</div>
                    </div>

                    <div class="ai-card-actions">
                        <button id="btnAnalyze_${item.id}" class="ai-btn-sm" style="background: linear-gradient(135deg, rgba(168,85,247,0.35), rgba(236,72,153,0.35)); color: #fff; border-color: rgba(168,85,247,0.6);" onclick="analyzeReelInteractive('${item.id}', this)">
                            ⚡ AI Forensic
                        </button>
                        <button class="ai-btn-sm add-mixer ${isSelected ? 'selected' : ''}" onclick="toggleMixerSelectionById('${item.id}')">
                            ${isSelected ? '✓ In Blender' : '+ Add'}
                        </button>
                        <button class="ai-btn-sm" onclick="if(window.decodeReelInViralLab) decodeReelInViralLab('${item.id}')" style="background: rgba(56,189,248,0.16); border-color: rgba(56,189,248,0.35); color: #bae6fd;" title="Decode IG Seed Audience & Paradox Routing">
                            🧠 Decode
                        </button>
                    </div>
                </div>
            `;
        });

        grid.innerHTML = html;
    }

    // ==============================================================================
    // INTERACTIVE SINGLE & BATCH FORENSIC ANALYSIS
    // ==============================================================================

    window.analyzeReelInteractive = async function (id, btn, forceRefresh = false) {
        if (!id) return;
        const originalText = btn ? btn.innerHTML : '';
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<span class="loading-spinner mini"></span> ⚡ Deep Analyzing...';
        }

        if (window.showToast) window.showToast('Extracting multimodal keyframes & OCR signals via Gemini...', 'info');

        try {
            // Find item in state.allContent or aiState.vaultCandidates to supply full metadata
            let reelObj = null;
            if (window.state?.allContent) {
                reelObj = window.state.allContent.find(x => String(x.id || x.instagramId || x.code) === String(id));
            }
            if (!reelObj && Array.isArray(aiState.vaultCandidates)) {
                reelObj = aiState.vaultCandidates.find(x => String(x.id || x.instagramId || x.code) === String(id));
            }

            const res = await fetch('/api/ai/analyze-reel', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id, reel: reelObj, forceRefresh })
            }).then(r => r.json());

            if (res.success && res.analysis) {
                aiState.analyses[id] = res.analysis;
                updateAnalysesBadges();
                updateAiLabKpiStrip();
                renderAnalysesGrid();
                renderGenrePills();
                if (window.showToast) window.showToast('Forensic analysis complete!', 'success');
                openAnalysisModal(id);
            } else {
                const msg = res.error || 'Failed to analyze reel';
                if (window.showToast) window.showToast(msg, 'error');
                else alert(msg);
                if (btn) {
                    btn.disabled = false;
                    btn.innerHTML = originalText || '⚡ Retry Analysis';
                }
            }
        } catch (err) {
            if (window.showToast) window.showToast('Analysis error: ' + err.message, 'error');
            else alert('Error: ' + err.message);
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = originalText || '⚡ Retry Analysis';
            }
        }
    };

    // Batch Analyze Selected from Selection Bar
    window.batchAnalyzeSelectedItems = async function () {
        if (!window.state || !window.state.selectedItems || window.state.selectedItems.size === 0) {
            if (window.showToast) window.showToast('Please select reels first from the gallery', 'info');
            return;
        }

        const selectedIds = Array.from(window.state.selectedItems);
        // Filter only video/reel items
        const reelsToAnalyze = (window.state.allContent || []).filter(i => {
            return selectedIds.includes(i.id) && (i.type === 'reel' || i.isVideo);
        });

        if (reelsToAnalyze.length === 0) {
            if (window.showToast) window.showToast('None of the selected items are reels or videos', 'warning');
            return;
        }

        const limit = Math.min(reelsToAnalyze.length, 10);
        const targetIds = reelsToAnalyze.slice(0, limit).map(i => i.id);

        if (window.showToast) {
            window.showToast(`Starting batch forensic analysis for ${targetIds.length} reels...`, 'info');
        }

        try {
            const res = await fetch('/api/ai/batch-analyze', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ reelIds: targetIds, limit })
            }).then(r => r.json());

            if (res.success) {
                await loadAILabData(true);
                if (window.showToast) {
                    window.showToast(`Successfully analyzed ${res.analyzedCount} reels!`, 'success');
                }
                // Switch to AI Lab view to show results
                if (window.switchView) window.switchView('ailab');
            } else {
                if (window.showToast) window.showToast('Batch analysis issue: ' + (res.error || ''), 'error');
            }
        } catch (err) {
            if (window.showToast) window.showToast('Batch error: ' + err.message, 'error');
        }
    };

    // Add Selected from Selection Bar directly to 5-in-1 Mixer
    window.addSelectedToMixer = function () {
        if (!window.state || !window.state.selectedItems || window.state.selectedItems.size === 0) {
            if (window.showToast) window.showToast('Please select reels first from the gallery', 'info');
            return;
        }

        const selectedIds = Array.from(window.state.selectedItems);
        const reelsToAdd = (window.state.allContent || []).filter(i => {
            return selectedIds.includes(i.id) && (i.type === 'reel' || i.isVideo);
        }).slice(0, 5);

        if (reelsToAdd.length === 0) {
            if (window.showToast) window.showToast('Please select at least 1 video or reel', 'warning');
            return;
        }

        reelsToAdd.forEach(r => {
            if (!aiState.selectedForMixer.some(x => String(x.id) === String(r.id))) {
                if (aiState.selectedForMixer.length < 5) {
                    aiState.selectedForMixer.push({
                        id: String(r.id),
                        username: r.username || 'creator',
                        caption: r.caption || '',
                        localThumbnail: r.localThumbnail || `/api/thumbnails/${r.id}`,
                        instagramUrl: r.instagramUrl || `https://instagram.com/p/${r.code || r.id}`,
                        views: r.views || 0,
                        likes: r.likes || 0
                    });
                }
            }
        });

        renderMixerSlots();
        renderAnalysesGrid();
        if (window.showToast) {
            window.showToast(`Loaded ${aiState.selectedForMixer.length} reels into 5-in-1 Blender!`, 'success');
        }
        if (window.switchView) {
            window.switchView('ailab');
            const mixerCard = document.querySelector('.ailab-mixer-card');
            if (mixerCard) mixerCard.scrollIntoView({ behavior: 'smooth' });
        }
    };

    // Batch Analyze Top 5 Unanalyzed Vault Reels button inside AI Lab
    window.startBatchAnalyzeTopReels = async function () {
        const btn = document.getElementById('aiBatchAnalyzeBtn');
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<span class="loading-spinner mini"></span> <span>Analyzing Top 5...</span>';
        }

        try {
            const res = await fetch('/api/ai/batch-analyze', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ collectionId: aiState.collectionId || 'all', limit: 5 })
            }).then(r => r.json());

            if (res.success) {
                await loadAILabData(true);
                if (window.showToast) window.showToast(`⚡ Forensic analyzed ${res.analyzedCount} top reels!`, 'success');
            } else {
                alert('Batch analysis issue: ' + (res.error || ''));
            }
        } catch (err) {
            alert('Error during batch analysis: ' + err.message);
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg><span>Analyze Top 5 Unanalyzed</span>';
            }
        }
    };

    window.deleteAnalysisInteractive = async function (id) {
        if (!id || !confirm('Delete this AI forensic analysis?')) return;
        try {
            const res = await fetch(`/api/ai/analyses/${encodeURIComponent(id)}`, { method: 'DELETE' }).then(r => r.json());
            if (res.success) {
                delete aiState.analyses[id];
                updateAnalysesBadges();
                updateAiLabKpiStrip();
                renderAnalysesGrid();
                renderGenrePills();
                closeAIModal();
                if (window.showToast) window.showToast('Analysis deleted', 'info');
            }
        } catch (err) {
            if (window.showToast) window.showToast('Delete error: ' + err.message, 'error');
        }
    };

    window.copyFullForensicReport = function (id, btn) {
        const a = aiState.analyses[id];
        if (!a) return;
        const diag = a.executive_diagnosis || {};
        const hook = a.hook_architecture || {};
        const bp = a.recreation_blueprint || {};
        const md = [
            `# Forensic Teardown: @${a.reelInfo?.username || 'creator'} (${a.estimated_virality_score || 0}/100)`,
            `**Genre:** ${a.genre || 'Viral'} | **Hook:** ${hook.primary_hook_type || a.hook_type || ''}`,
            `\n## Creative Premise\n${diag.creative_premise || diag.one_sentence_summary || ''}`,
            `\n## Visual & Verbal Hook\n- Visual: ${hook.visual_hook || a.visual_hook || ''}\n- Verbal/Text: ${hook.verbal_or_text_hook || a.verbal_or_text_hook || ''}`,
            `\n## Why It Worked\n- Send trigger: ${diag.why_a_viewer_might_send || ''}\n- Rewatch: ${diag.why_a_viewer_might_rewatch || ''}\n- Save value: ${diag.why_a_viewer_might_save || ''}`,
            bp.voice_lines_egyptian_arabic ? `\n## Script\n${bp.voice_lines_egyptian_arabic}` : '',
            bp.first_frame_prompt ? `\n## First Frame AI Prompt\n${bp.first_frame_prompt}` : ''
        ].filter(Boolean).join('\n');
        copyTextToClipboard(md, btn, '📋 Full Report Copied!');
    };

    window.generateViralHooksInteractive = async function (btnEl) {
        const topic = (document.getElementById('aiHookTopicInput')?.value || '').trim();
        if (!topic) {
            if (window.showToast) window.showToast('Enter a topic or product description first', 'warning');
            return;
        }
        const collectionId = document.getElementById('aiHookCollectionSelect')?.value || 'all';
        const language = document.getElementById('aiHookLangSelect')?.value || 'eg_ar';
        const style = document.getElementById('aiHookStyleSelect')?.value || 'viral_reel';
        const btn = btnEl || document.getElementById('aiHookGenerateBtn');
        const outEl = document.getElementById('aiHooksOutputContainer');
        const origHtml = btn ? btn.innerHTML : '';

        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<span class="loading-spinner mini"></span> Generating...';
        }
        if (outEl) {
            outEl.innerHTML = `<div style="text-align:center;padding:36px;color:#c084fc;">✨ Pulling inspiration from your saved reels &amp; generating 6 viral hooks + mini-script...</div>`;
        }

        try {
            const res = await fetch('/api/ai/generate-hooks', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ topic, language, style, collectionId })
            }).then(r => r.json());

            if (!res.success) throw new Error(res.error || 'Hook generation failed');
            const isRtl = language !== 'en';
            const hooksHtml = (res.hooks || []).map((h, i) => `
                <div class="forensic-box" style="direction:${isRtl ? 'rtl' : 'ltr'};text-align:${isRtl ? 'right' : 'left'};display:flex;flex-direction:column;gap:6px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                        <span class="ailab-pill-badge gradient">#${i + 1} · ${escapeHtml(h.type || 'Hook')}</span>
                        <button type="button" class="ailab-btn outline" style="padding:3px 9px;font-size:11px;" data-copy="${escapeHtml(h.hook_text || '')}" onclick="copyTextToClipboard(this.dataset.copy, this, '✓ Hook Copied')">📋 Copy</button>
                    </div>
                    <div style="font-size:14.5px;font-weight:700;color:#fff;line-height:1.5;">"${escapeHtml(h.hook_text || '')}"</div>
                    ${h.visual_idea ? `<div style="font-size:12px;color:#38bdf8;">🎥 <b>Visual:</b> ${escapeHtml(h.visual_idea)}</div>` : ''}
                    ${h.why_it_works ? `<div style="font-size:11.5px;color:#94a3b8;">💡 ${escapeHtml(h.why_it_works)}</div>` : ''}
                </div>
            `).join('');

            const ms = res.mini_script || {};
            const scriptFull = `${ms.title || ''}\n\n[0-2s Hook]\n${ms.hook_0_2s || ''}\n\n[2-15s Body]\n${ms.body_2_15s || ''}\n\n[CTA / Loop]\n${ms.cta_loop || ''}\n\nCaption:\n${ms.caption || ''}`;
            const ar = res.algorithmRouting || null;
            const hookAVal = res.hooks?.[0]?.hook_text || ms.hook_0_2s || '';
            const hookBVal = res.hooks?.[1]?.hook_text || '';
            const arBannerHtml = ar ? `
                <div class="vi-panel" style="margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;border-color:rgba(56,189,248,0.35);">
                    <div style="font-size:12px;color:#cbd5e1;line-height:1.5;">
                        <div>🎯 <b>IG Routing:</b> ${escapeHtml(ar.nichePath?.macro || '')} → ${escapeHtml(ar.nichePath?.niche || '')} · Mosseri Score: <b style="color:#6ee7b7;">${ar.algorithmScore || 0}/100</b></div>
                        <div>👥 <b>Seed:</b> ${escapeHtml(ar.primaryArchetype?.name || '')} · <span style="color:#f472b6;">🌙 <b>Paradox:</b> ${escapeHtml(ar.paradoxAudience?.cohortName || '')}</span></div>
                    </div>
                    <button type="button" class="voxo-pill-btn" data-ha="${escapeHtml(hookAVal)}" data-hb="${escapeHtml(hookBVal)}" data-sc="${escapeHtml(ms.body_2_15s || '')}" data-cap="${escapeHtml(ms.caption || '')}" onclick="if(window.sendDraftToPrePublishScorer) sendDraftToPrePublishScorer({hookA:this.dataset.ha,hookB:this.dataset.hb,script:this.dataset.sc,caption:this.dataset.cap})">⚡ Test Top 2 Hooks in A/B Scorer</button>
                </div>
            ` : '';

            outEl.innerHTML = `
                ${arBannerHtml}
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px;margin-bottom:18px;">
                    ${hooksHtml}
                </div>
                <div class="remix-card" style="direction:${isRtl ? 'rtl' : 'ltr'};text-align:${isRtl ? 'right' : 'left'};">
                    <div class="remix-card-header">
                        <div>
                            <h3 class="remix-title">🎬 ${escapeHtml(ms.title || 'Ready-to-Shoot Mini Script')}</h3>
                            <span class="ailab-pill-badge">Engine: ${escapeHtml(res.modelUsed || 'Gemini 3')}</span>
                        </div>
                        <button type="button" class="ailab-btn secondary" data-copy="${escapeHtml(scriptFull)}" onclick="copyTextToClipboard(this.dataset.copy, this, '✓ Script Copied')">📋 Copy Full Script</button>
                    </div>
                    <div class="remix-timeline-grid" style="direction:${isRtl ? 'rtl' : 'ltr'};">
                        <div class="timeline-step"><span class="step-label hook">0–2s Hook</span><p>${escapeHtml(ms.hook_0_2s || '')}</p></div>
                        <div class="timeline-step"><span class="step-label core">2–15s Body</span><p>${escapeHtml(ms.body_2_15s || '')}</p></div>
                        <div class="timeline-step"><span class="step-label loop">CTA / Loop</span><p>${escapeHtml(ms.cta_loop || '')}</p></div>
                    </div>
                    ${ms.caption ? `<div class="remix-script-box" style="margin-top:10px;"><b>IG Caption:</b>\n${escapeHtml(ms.caption)}</div>` : ''}
                    ${ms.ai_visual_prompt ? `<div class="forensic-box" style="direction:ltr;text-align:left;margin-top:10px;"><span class="forensic-box-title" style="color:#38bdf8;">🎨 AI First Frame / Video Prompt</span><p class="forensic-box-text" style="font-family:monospace;font-size:12px;">${escapeHtml(ms.ai_visual_prompt)}</p></div>` : ''}
                </div>
            `;
        } catch (err) {
            if (outEl) outEl.innerHTML = `<div style="color:#fca5a5;padding:16px;">Error: ${escapeHtml(err.message)}</div>`;
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = origHtml;
            }
        }
    };

    // ==============================================================================
    // 5-IN-1 REMIX SYNTHESIS ENGINE
    // ==============================================================================

    window.executeRemixSelected = async function () {
        if (aiState.selectedForMixer.length < 2) {
            alert('Please select at least 2 reels (up to 5) to synthesize.');
            return;
        }

        const launchBtn = document.getElementById('launchRemixBtn');
        const goalInput = document.getElementById('mixerCustomGoalInput');
        const customGoal = goalInput ? goalInput.value.trim() : '';
        const language = document.getElementById('mixerLangSelect')?.value || 'eg_ar';
        const format = document.getElementById('mixerFormatSelect')?.value || 'viral_reel';

        if (launchBtn) {
            launchBtn.disabled = true;
            launchBtn.innerHTML = '<span class="loading-spinner mini"></span> <span>Synthesizing 5-in-1 Master Concept...</span>';
        }

        try {
            const reelIds = aiState.selectedForMixer.map(i => i.id);
            const res = await fetch('/api/ai/remix', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ reelIds, customGoal, language, format })
            }).then(r => r.json());

            if (res.success && res.remix) {
                aiState.remixes.unshift(res.remix);
                updateRemixesBadges();
                updateAiLabKpiStrip();
                renderRemixesList();
                switchAISubTab('remixes');
                openRemixModal(res.remix.id);
            } else {
                alert('Remix failed: ' + (res.error || 'Unknown error'));
            }
        } catch (err) {
            alert('Error during remix generation: ' + err.message);
        } finally {
            if (launchBtn) {
                launchBtn.disabled = aiState.selectedForMixer.length < 2;
                launchBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg><span>Mix &amp; Generate 5-in-1 Script</span>';
            }
        }
    };

    // ==============================================================================
    // REMIXES LIST RENDERER
    // ==============================================================================

    function renderRemixesList() {
        const list = document.getElementById('aiRemixesList');
        if (!list) return;

        if (aiState.remixes.length === 0) {
            list.innerHTML = `
                <div style="text-align: center; padding: 48px 20px; color: #94a3b8; background: rgba(15,23,42,0.4); border-radius: 16px; border: 1px dashed rgba(255,255,255,0.1);">
                    <div style="font-size: 36px; margin-bottom: 12px;">🎛️</div>
                    <h3 style="color: #fff; margin-bottom: 6px;">No 5-in-1 Master Concepts Created Yet</h3>
                    <p style="margin: 0; max-width: 480px; margin: 0 auto;">Select 2 to 5 analyzed reels in the Blender above and click "Mix & Generate 5-in-1 Script" to fuse their best viral hooks, pacing, and retention mechanics into one master video.</p>
                </div>
            `;
            return;
        }

        list.innerHTML = aiState.remixes.map(remix => {
            const tl = remix.storyboard_timeline || {};
            const t0 = tl['0_to_2s'] || tl['0-2s'] || {};
            const t2 = tl['2_to_8s'] || tl['2-8s'] || {};
            const t8 = tl['8_to_15s'] || tl['8-15s'] || {};

            return `
                <div class="remix-card" data-id="${remix.id}">
                    <div class="remix-card-header">
                        <div>
                            <h3 class="remix-title">🎬 ${escapeHtml(remix.master_title || 'Master Viral Concept')}</h3>
                            <div class="remix-meta-tags">
                                <span class="ailab-pill-badge gradient">Fused from ${remix.sourceReelCount || 5} Viral Reels</span>
                                ${remix.customGoal ? `<span class="ailab-pill-badge">Goal: ${escapeHtml(remix.customGoal)}</span>` : ''}
                                <span class="ailab-pill-badge">Engine: ${escapeHtml(remix.modelUsed || 'Gemini')}</span>
                            </div>
                        </div>
                        <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                            <button class="ailab-btn outline" onclick="openRemixModal('${remix.id}')">
                                👁️ Open Full
                            </button>
                            <button class="ailab-btn outline" data-id="${escapeHtml(String(remix.id || ''))}" data-title="${escapeHtml(remix.master_title || 'Master Viral Concept')}" data-hook="${escapeHtml(String(t0.spoken_audio || t0.text || t0.visual || '').slice(0, 140))}" onclick="if(window.sendToContentPipeline)sendToContentPipeline({title:this.dataset.title,stage:'scripted',hookA:this.dataset.hook,sourceType:'remix',sourceId:this.dataset.id})">
                                📅 Pipeline
                            </button>
                            <button class="ailab-btn secondary" onclick="copyRemixScript('${remix.id}', this)">
                                📋 Copy Script
                            </button>
                            <button class="ailab-btn outline" onclick="deleteRemix('${remix.id}')" title="Delete Remix">
                                🗑️
                            </button>
                        </div>
                    </div>

                    <!-- Storyboard Timeline -->
                    <div class="remix-timeline-grid">
                        <div class="timeline-step">
                            <span class="step-label hook">0-2s Hook</span>
                            <p><strong>Visual:</strong> ${escapeHtml(t0.visual || 'Pattern interrupt')}</p>
                            <p><strong>Audio:</strong> ${escapeHtml(t0.audio || 'Punchy audio')}</p>
                        </div>
                        <div class="timeline-step">
                            <span class="step-label core">2-8s Reveal</span>
                            <p><strong>Visual:</strong> ${escapeHtml(t2.visual || 'Dynamic fast cuts')}</p>
                            <p><strong>Text:</strong> ${escapeHtml(t2.on_screen_text || '')}</p>
                        </div>
                        <div class="timeline-step">
                            <span class="step-label loop">8-15s Loop & Payoff</span>
                            <p><strong>Visual:</strong> ${escapeHtml(t8.visual || 'High retention finish')}</p>
                            <p><strong>Loop Trick:</strong> ${escapeHtml(t8.audio || 'Seamless repeat')}</p>
                        </div>
                    </div>

                    <!-- Full Shooting Script -->
                    <div class="remix-script-box" style="direction: ${remix.language === 'en' ? 'ltr' : 'rtl'}; text-align: ${remix.language === 'en' ? 'left' : 'right'}; font-family: inherit;">${escapeHtml(remix.full_shooting_script || '')}</div>
                </div>
            `;
        }).join('');
    }

    // ==============================================================================
    // INTERACTIVE FORENSIC MODAL (REEL FORENSICS v2.0.0 ARABIC-EGYPTIAN VIEWER)
    // ==============================================================================

    window.openAnalysisModal = function (id) {
        const a = aiState.analyses[id];
        if (!a) return;

        const modal = document.getElementById('aiModal');
        const title = document.getElementById('aiModalTitle');
        const body = document.getElementById('aiModalBody');
        if (!modal || !body) return;

        const user = a.reelInfo?.username || 'creator';
        title.innerHTML = `🔬 تشريح فيروسي: @${escapeHtml(user)} <span style="font-size: 13px; color: #a855f7; font-weight: normal; margin-left: 8px;">Reel Forensics v2.0.0</span>`;

        const thumbUrl = a.reelInfo?.localThumbnail || `/api/thumbnails/${id}`;
        const isSelected = aiState.selectedForMixer.some(i => String(i.id) === String(id));
        const igUrl = a.reelInfo?.instagramUrl || `https://www.instagram.com/p/${id}`;

        // Forensic Data Structure (Safe getters)
        const diag = a.executive_diagnosis || {};
        const first3s = a.first_3_seconds_magnification || {};
        const hook = a.hook_architecture || {};
        const meta = a.meta_algorithm_signals || {};
        const blueprint = a.recreation_blueprint || {};
        const takeaways = Array.isArray(diag.top_5_takeaways) ? diag.top_5_takeaways : [];

        const deepUi = (window.buildDeepForensicPanes ? window.buildDeepForensicPanes(a, escapeHtml) : { tabs: '', panes: '' });

        body.innerHTML = `
            <!-- Top Hero Overview -->
            <div style="display: flex; gap: 20px; margin-bottom: 20px; background: rgba(15,23,42,0.6); padding: 18px; border-radius: 14px; border: 1px solid rgba(255,255,255,0.08);">
                <div style="position: relative; width: 110px; height: 160px; flex-shrink: 0; border-radius: 10px; overflow: hidden; background: #000;">
                    <img src="${thumbUrl}" style="width: 100%; height: 100%; object-fit: cover;" onerror="this.src='/unlockt-logo.png'">
                    <span style="position: absolute; bottom: 4px; left: 4px; right: 4px; background: rgba(0,0,0,0.8); color: #38bdf8; font-size: 10.5px; text-align: center; border-radius: 4px; font-weight: 700; padding: 2px 0;">
                        ${a.estimated_virality_score || 85}/100
                    </span>
                </div>
                <div style="flex: 1; display: flex; flex-direction: column; gap: 6px;">
                    <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                        <div>
                            <span style="font-size: 11px; font-weight: 800; color: #ec4899; text-transform: uppercase; letter-spacing: 0.5px;">${escapeHtml(a.genre || 'Viral Content')}</span>
                            <h4 style="margin: 2px 0 0; color: #fff; font-size: 17px; font-weight: 700;">@${escapeHtml(user)}</h4>
                        </div>
                        <div style="display:flex;gap:8px;align-items:center;">
                            <button type="button" class="ailab-btn outline" style="padding: 4px 10px; font-size: 11.5px; background: rgba(168,85,247,0.2); color: #d8b4fe; border-color: rgba(168,85,247,0.5);" onclick="analyzeReelInteractive('${id}', this, true)">
                                🔄 Deep Re-Analyze (Vision &amp; OCR)
                            </button>
                            <a href="${igUrl}" target="_blank" class="ailab-btn outline" style="padding: 4px 10px; font-size: 11.5px;">
                                Instagram ↗
                            </a>
                        </div>
                    </div>
                    <p style="margin: 0; font-size: 13px; color: #94a3b8; line-height: 1.4; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;">
                        ${escapeHtml(a.reelInfo?.caption || '')}
                    </p>
                    <div style="margin-top: auto; display: flex; gap: 8px; flex-wrap: wrap;">
                        <span class="ailab-pill-badge gradient">Hook: ${escapeHtml(hook.primary_hook_type || a.hook_type || 'Curiosity')}</span>
                        <span class="ailab-pill-badge">Share Propensity: ${escapeHtml(meta.share_send_propensity || 'High')}</span>
                        <span class="ailab-pill-badge">${a.inputMode === 'full_video_with_audio' ? `🎥 Full video + audio analysed (${a.measured?.analyzedSeconds || ''}s)` : (a.framesCount > 1 ? `🎬 ${a.framesCount} Keyframes Audited` : (a.hasVisualInspection ? '👁️ Vision Audited' : 'Metadata Only'))}</span>
                        ${a.hasOcr && a.onScreenText ? `<span class="ailab-pill-badge" style="background:rgba(16,185,129,0.15);color:#34d399;border-color:rgba(16,185,129,0.4);" title="${escapeHtml(a.onScreenText)}">📝 On-Screen OCR Grounded</span>` : ''}
                    </div>
                </div>
            </div>

            <!-- Forensic Tabs -->
            <div class="forensic-tabs-bar" style="display: flex; gap: 8px; margin-bottom: 18px; border-bottom: 1px solid rgba(255,255,255,0.08); padding-bottom: 8px; flex-wrap: wrap;">
                <button class="forensic-tab active" onclick="switchForensicTab('diag', this)">📊 التحليل التنفيذي</button>
                <button class="forensic-tab" onclick="switchForensicTab('first3s', this)">⏱️ أول 3 ثواني</button>
                <button class="forensic-tab" onclick="switchForensicTab('meta', this)">🤖 إشارات ميتا</button>
                <button class="forensic-tab" onclick="switchForensicTab('blueprint', this)">🎬 الاسكريبت وإعادة الإنتاج</button>
                <button class="forensic-tab" onclick="switchForensicTab('similar', this)">🔍 ريلز مشابهة (Embedding 2)</button>
                ${deepUi.tabs}
            </div>

            <!-- Tab 1: Executive Diagnosis -->
            <div id="forensicTab_diag" class="forensic-tab-pane active" style="direction: rtl; text-align: right; display: flex; flex-direction: column; gap: 14px;">
                <div class="forensic-box">
                    <span class="forensic-box-title">💡 ملخص الفكرة الإبداعية (Creative Premise)</span>
                    <p class="forensic-box-text">${escapeHtml(diag.creative_premise || diag.one_sentence_summary || a.verbal_or_text_hook || '')}</p>
                </div>
                <div class="forensic-grid-2">
                    <div class="forensic-box">
                        <span class="forensic-box-title" style="color: #38bdf8;">🎯 وعد المشاهد (Viewer Promise)</span>
                        <p class="forensic-box-text">${escapeHtml(diag.primary_viewer_promise || 'وعد المشاهد باكتشاف معلومة صادمة وسريعة')}</p>
                    </div>
                    <div class="forensic-box">
                        <span class="forensic-box-title" style="color: #f472b6;">🚀 سر الانتشار الفيروسي (Viral Mechanism)</span>
                        <p class="forensic-box-text">${escapeHtml(diag.main_viral_mechanism_hypothesis || a.viral_factor || '')}</p>
                    </div>
                </div>
                <div class="forensic-grid-3">
                    <div class="forensic-box mini">
                        <span class="forensic-box-title" style="color: #4ade80;">💬 دافع إرساله في الـ DM</span>
                        <p class="forensic-box-text">${escapeHtml(diag.why_a_viewer_might_send || 'محتوى قابل للمشاركة الفورية بين الأصدقاء')}</p>
                    </div>
                    <div class="forensic-box mini">
                        <span class="forensic-box-title" style="color: #c084fc;">🔄 سر إعادة المشاهدة (Rewatch)</span>
                        <p class="forensic-box-text">${escapeHtml(diag.why_a_viewer_might_rewatch || 'تقطيع سريع مع نهاية غير متوقعة تقود للوب')}</p>
                    </div>
                    <div class="forensic-box mini">
                        <span class="forensic-box-title" style="color: #fbbf24;">💾 قيمة الحفظ (Save Value)</span>
                        <p class="forensic-box-text">${escapeHtml(diag.why_a_viewer_might_save || 'قيمة مرجعية يحتاجها المشاهد لاحقاً')}</p>
                    </div>
                </div>
                ${takeaways.length > 0 ? `
                    <div class="forensic-box" style="background: rgba(139,92,246,0.1); border-color: rgba(139,92,246,0.3);">
                        <span class="forensic-box-title" style="color: #c084fc;">📌 أهم 5 دروس إبداعية قابلة للتطبيق:</span>
                        <ul style="margin: 8px 20px 0 0; padding: 0; font-size: 13.5px; color: #e2e8f0; line-height: 1.6;">
                            ${takeaways.map(t => `<li>${escapeHtml(t)}</li>`).join('')}
                        </ul>
                    </div>
                ` : ''}
            </div>

            <!-- Tab 2: First 3 Seconds Magnification -->
            <div id="forensicTab_first3s" class="forensic-tab-pane hidden" style="direction: rtl; text-align: right; display: flex; flex-direction: column; gap: 14px;">
                <div class="forensic-box" style="border-left: none; border-right: 4px solid #ec4899;">
                    <span class="forensic-box-title" style="color: #ec4899;">⚡ الثانية (0 - 1): كسر السكرول الفوري (Pattern Interrupt)</span>
                    <p class="forensic-box-text"><strong>البصري:</strong> ${escapeHtml(first3s.zero_to_one_second?.visual_trigger || a.visual_hook || 'صدمة بصرية سريعة')}</p>
                    <p class="forensic-box-text" style="margin-top: 6px;"><strong>السمعي:</strong> ${escapeHtml(first3s.zero_to_one_second?.auditory_trigger || 'مؤثر صوتي خاطف للانتباه')}</p>
                </div>
                <div class="forensic-box" style="border-left: none; border-right: 4px solid #a855f7;">
                    <span class="forensic-box-title" style="color: #a855f7;">⏱️ الثواني (1 - 3): فجوة الفضول ومنع التخطي (Curiosity Gap)</span>
                    <p class="forensic-box-text"><strong>فجوة الفضول:</strong> ${escapeHtml(first3s.one_to_three_seconds?.information_gap || 'فتح تساؤل يحتاج إجابة فورية')}</p>
                    <p class="forensic-box-text" style="margin-top: 6px;"><strong>استراتيجية منع السحب (Swipe Resistance):</strong> ${escapeHtml(first3s.one_to_three_seconds?.swipe_resistance_strategy || 'تأخير المكافأة للحفاظ على وقت المشاهدة')}</p>
                </div>
                <div class="forensic-box" style="border-left: none; border-right: 4px solid #38bdf8;">
                    <span class="forensic-box-title" style="color: #38bdf8;">🎯 نوع وتصنيف الهوك (Hook Architecture)</span>
                    <p class="forensic-box-text"><strong>النوع الأساسي:</strong> ${escapeHtml(hook.primary_hook_type || a.hook_type || 'Curiosity Gap')}</p>
                    <p class="forensic-box-text" style="margin-top: 6px;"><strong>النص/الكلام الافتتاحي:</strong> ${escapeHtml(hook.verbal_or_text_hook || a.verbal_or_text_hook || '')}</p>
                    <p class="forensic-box-text" style="margin-top: 6px;"><strong>درجة الوضوح:</strong> ${hook.clarity_rating_0_to_10 || 9} / 10</p>
                </div>
            </div>

            <!-- Tab 3: Meta Algorithm Signals -->
            <div id="forensicTab_meta" class="forensic-tab-pane hidden" style="direction: rtl; text-align: right; display: flex; flex-direction: column; gap: 14px;">
                <div class="forensic-box">
                    <span class="forensic-box-title" style="color: #38bdf8;">⏱️ ميكانيزم وقت المشاهدة والاستبقاء (Watch Time Retention)</span>
                    <p class="forensic-box-text">${escapeHtml(meta.watch_time_retention_mechanic || a.retention_technique || 'تقطيع سريع مع الحفاظ على وتيرة معلومات متصاعدة')}</p>
                </div>
                <div class="forensic-box">
                    <span class="forensic-box-title" style="color: #4ade80;">💬 إشارة الإرسال في الخاص (DM Sends Signal)</span>
                    <p class="forensic-box-text">أكدت ميتا وإدارتها أن الـ DMs هي الإشارة الأقوى لانتشار الريلز خارج المتابعين. احتمالية هذا الفيديو: <strong>${escapeHtml(meta.share_send_propensity || 'عالية')}</strong>.</p>
                </div>
                <div class="forensic-box">
                    <span class="forensic-box-title" style="color: #c084fc;">🔄 قفلة اللوب (Loop Seam)</span>
                    <p class="forensic-box-text">${escapeHtml(meta.loop_seam_smoothness || 'ربط الجملة الأخيرة بالجملة الأولى ليعيد المشاهد الفيديو تلقائياً')}</p>
                </div>
            </div>

            <!-- Tab 4: Recreation Blueprint (Egyptian Arabic Script) -->
            <div id="forensicTab_blueprint" class="forensic-tab-pane hidden" style="display: flex; flex-direction: column; gap: 14px;">
                <div class="forensic-box" style="direction: rtl; text-align: right;">
                    <span class="forensic-box-title" style="color: #ec4899;">🧬 الشفرة الإبداعية المستخلصة (Creative DNA)</span>
                    <p class="forensic-box-text">${escapeHtml(blueprint.creative_dna || 'تحويل موضوع تقني أو معقد إلى مواقف يومية كوميدية وسريعة')}</p>
                </div>

                <div class="forensic-box" style="direction: rtl; text-align: right;">
                    <span class="forensic-box-title" style="color: #a855f7;">💡 فكرة جديدة مقترحة بالمصري (Distinct New Concept)</span>
                    <p class="forensic-box-text">${escapeHtml(blueprint.distinct_new_concept || a.remix_angle || '')}</p>
                </div>

                ${blueprint.first_frame_prompt ? `
                    <div class="forensic-box" style="direction: ltr; text-align: left;">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                            <span class="forensic-box-title" style="color: #38bdf8;">🎨 AI First Frame Prompt (Text-to-Image)</span>
                            <button class="ailab-btn outline" style="padding: 2px 8px; font-size: 11px;" onclick="copyTextToClipboard('${escapeJs(blueprint.first_frame_prompt)}', this)">Copy Prompt</button>
                        </div>
                        <p class="forensic-box-text" style="font-family: monospace; font-size: 12px; background: rgba(0,0,0,0.4); padding: 8px; border-radius: 6px;">${escapeHtml(blueprint.first_frame_prompt)}</p>
                    </div>
                ` : ''}

                <div class="forensic-box" style="direction: rtl; text-align: right;">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                        <span class="forensic-box-title" style="color: #4ade80;">🎙️ الاسكريبت المصري المقترح (Voiceover Script)</span>
                        <button class="ailab-btn outline" style="padding: 2px 8px; font-size: 11px;" onclick="copyTextToClipboard('${escapeJs(blueprint.voice_lines_egyptian_arabic || '')}', this)">نسخ الاسكريبت</button>
                    </div>
                    <div class="remix-script-box" style="direction: rtl; text-align: right; max-height: 220px;">${escapeHtml(blueprint.voice_lines_egyptian_arabic || 'اسكريبت مقترح بصوت مصري جذاب')}</div>
                </div>

                ${blueprint.music_and_sound_cues ? `
                    <div class="forensic-box" style="direction: rtl; text-align: right;">
                        <span class="forensic-box-title" style="color: #fbbf24;">🎵 توجيهات الموسيقى والصوت (Music & Audio Cues)</span>
                        <p class="forensic-box-text">${escapeHtml(blueprint.music_and_sound_cues)}</p>
                    </div>
                ` : ''}
            </div>

            ${deepUi.panes}

            <!-- Tab 5: Semantically Similar Reels via Google Gemini Embedding 2 -->
            <div id="forensicTab_similar" class="forensic-tab-pane hidden" style="display: flex; flex-direction: column; gap: 14px;">
                <div style="background: rgba(168,85,247,0.12); border: 1px solid rgba(168,85,247,0.3); border-radius: 10px; padding: 12px 16px; font-size: 13px; color: #d8b4fe; line-height: 1.5; direction: rtl; text-align: right;">
                    ⚡ استخراج الفيديوهات المشابهة بالذكاء الاصطناعي عبر متجهات <b>Google Gemini Embedding 2 (3072d)</b> اعتماداً على التشابه الدلالي العميق للمفهوم والفكرة وليس مجرد الكلمات الحرفية.
                </div>
                ${Array.isArray(a.similar_reels) && a.similar_reels.length > 0 ? `
                    <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px;">
                        ${a.similar_reels.map(s => `
                            <div class="cc-item-row" style="background: rgba(15,23,42,0.8); border: 1px solid rgba(168,85,247,0.35); flex-direction: column; align-items: stretch; gap: 8px; padding: 10px; border-radius: 10px;">
                                <div style="display: flex; gap: 10px; align-items: center;">
                                    <img src="${s.thumbnailUrl || `/api/thumbnails/${s.id}`}" 
                                         style="width: 52px; height: 70px; object-fit: cover; border-radius: 6px; background: #000; cursor: pointer; flex-shrink: 0;" 
                                         onerror="this.src='/unlockt-logo.png'" 
                                         onclick="if(window.openItemFromCacheCenter) window.openItemFromCacheCenter('${escapeHtml(String(s.id))}', '${escapeHtml(String(s.username || ''))}')">
                                    <div style="flex: 1; min-width: 0;">
                                        <div style="display: flex; justify-content: space-between; align-items: center;">
                                            <span style="font-weight: 700; color: #fff; font-size: 12px;">@${escapeHtml(s.username || 'creator')}</span>
                                            <span style="font-size: 10px; padding: 1px 6px; border-radius: 4px; background: rgba(168,85,247,0.25); color: #d8b4fe; font-weight: 700;">${s.similarityPct || 85}% Sim</span>
                                        </div>
                                        <div style="font-size: 11px; color: #94a3b8; margin-top: 4px; line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;">
                                            ${escapeHtml(s.caption || '')}
                                        </div>
                                    </div>
                                </div>
                                <button type="button" class="ailab-btn outline" style="padding: 4px 8px; font-size: 11px; width: 100%; margin-top: 4px;" onclick="if(window.openItemFromCacheCenter) window.openItemFromCacheCenter('${escapeHtml(String(s.id))}', '${escapeHtml(String(s.username || ''))}')">
                                    ▶ تشغيل في الخزينة
                                </button>
                            </div>
                        `).join('')}
                    </div>
                ` : `
                    <div style="text-align: center; padding: 30px; color: #94a3b8; font-size: 13px;">
                        لم يتم حساب ريلز مشابهة بعد لهذا العنصر. جاري التحديث التلقائي عبر محرك المتجهات.
                    </div>
                `}
            </div>

            <!-- Modal Bottom Actions -->
            <div style="margin-top: 24px; display: flex; justify-content: space-between; align-items: center; border-top: 1px solid rgba(255,255,255,0.08); padding-top: 16px; flex-wrap: wrap; gap: 10px;">
                <div style="display:flex;gap:8px;">
                    <button class="ailab-btn secondary" onclick="closeAIModal()">إغلاق</button>
                    <button class="ailab-btn outline" style="color:#f87171;border-color:rgba(248,113,113,0.35);" onclick="deleteAnalysisInteractive('${id}')">🗑️ Delete</button>
                </div>
                <div style="display: flex; gap: 10px; flex-wrap: wrap;">
                    <button class="ailab-btn outline" onclick="copyFullForensicReport('${id}', this)">📋 Copy Markdown Report</button>
                    <button id="modalMixBtn_${id}" class="ailab-btn ${isSelected ? 'secondary' : 'primary-glow'}" onclick="toggleMixerSelectionById('${id}'); this.textContent = aiState.selectedForMixer.some(i => String(i.id) === '${id}') ? '✓ In 5-in-1 Blender' : '+ Add to 5-in-1 Blender';">
                        ${isSelected ? '✓ In 5-in-1 Blender' : '+ Add to 5-in-1 Blender'}
                    </button>
                </div>
            </div>
        `;

        modal.classList.remove('hidden');
        document.body.style.overflow = 'hidden';
    };

    window.switchForensicTab = function (tabId, btn) {
        document.querySelectorAll('.forensic-tab').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.forensic-tab-pane').forEach(p => {
            p.classList.add('hidden');
            p.classList.remove('active');
        });

        if (btn) btn.classList.add('active');
        const target = document.getElementById(`forensicTab_${tabId}`);
        if (target) {
            target.classList.remove('hidden');
            target.classList.add('active');
        }
    };

    // Open Remix Modal
    window.openRemixModal = function (remixId) {
        const remix = aiState.remixes.find(r => r.id === remixId);
        if (!remix) return;

        const modal = document.getElementById('aiModal');
        const title = document.getElementById('aiModalTitle');
        const body = document.getElementById('aiModalBody');
        if (!modal || !body) return;

        const isRtl = remix.language !== 'en';
        const borrowed = Array.isArray(remix.combined_formula?.what_was_borrowed) ? remix.combined_formula.what_was_borrowed : [];
        const altHooks = Array.isArray(remix.alternative_hooks) ? remix.alternative_hooks : [];
        const prompts = Array.isArray(remix.ai_visual_prompts) ? remix.ai_visual_prompts : [];

        title.textContent = `🎬 Master 5-in-1 Concept: ${remix.master_title || 'Remix'}`;

        body.innerHTML = `
            <div style="margin-bottom: 16px;">
                <div class="remix-meta-tags" style="margin-bottom: 12px;">
                    <span class="ailab-pill-badge gradient">5-in-1 Fusion Complete</span>
                    ${remix.language ? `<span class="ailab-pill-badge">${escapeHtml(remix.language.toUpperCase())} · ${escapeHtml(remix.format || 'viral_reel')}</span>` : ''}
                    ${remix.customGoal ? `<span class="ailab-pill-badge">Goal: ${escapeHtml(remix.customGoal)}</span>` : ''}
                </div>
                ${borrowed.length > 0 ? `
                    <div class="forensic-box" style="margin-bottom:10px;direction:${isRtl ? 'rtl' : 'ltr'};text-align:${isRtl ? 'right' : 'left'};">
                        <span class="forensic-box-title" style="color:#38bdf8;">🧬 What Was Borrowed From Each Reel</span>
                        <ul style="margin:6px 18px 0;padding:0;font-size:12.5px;color:#e2e8f0;line-height:1.5;">${borrowed.map(b => `<li>${escapeHtml(b)}</li>`).join('')}</ul>
                    </div>` : ''}
                <div class="forensic-box" style="direction:${isRtl ? 'rtl' : 'ltr'};text-align:${isRtl ? 'right' : 'left'};">
                    <span class="forensic-box-title" style="color: #ec4899;">🧠 Viral Psychology</span>
                    <p class="forensic-box-text">${escapeHtml(remix.viral_psychology || '')}</p>
                </div>
                ${altHooks.length > 0 ? `
                    <div class="forensic-box" style="margin-top:10px;direction:${isRtl ? 'rtl' : 'ltr'};text-align:${isRtl ? 'right' : 'left'};">
                        <span class="forensic-box-title" style="color:#fbbf24;">🎣 3 Alternative Opening Hooks</span>
                        <ul style="margin:6px 18px 0;padding:0;font-size:12.5px;color:#fef3c7;line-height:1.5;">${altHooks.map(h => `<li>${escapeHtml(h)}</li>`).join('')}</ul>
                    </div>` : ''}
            </div>

            <h4 style="margin: 14px 0 8px; color: #fff; font-size: 14px; direction: ${isRtl ? 'rtl' : 'ltr'}; text-align: ${isRtl ? 'right' : 'left'};">Full Shooting Script:</h4>
            <div class="remix-script-box" style="max-height: 260px; direction: ${isRtl ? 'rtl' : 'ltr'}; text-align: ${isRtl ? 'right' : 'left'};">${escapeHtml(remix.full_shooting_script || '')}</div>

            ${remix.audio_direction ? `<div class="forensic-box" style="margin-top:10px;direction:${isRtl ? 'rtl' : 'ltr'};text-align:${isRtl ? 'right' : 'left'};"><span class="forensic-box-title" style="color:#4ade80;">🎵 Audio Direction</span><p class="forensic-box-text">${escapeHtml(remix.audio_direction)}</p></div>` : ''}
            ${remix.caption_and_hashtags ? `<div class="forensic-box" style="margin-top:10px;direction:${isRtl ? 'rtl' : 'ltr'};text-align:${isRtl ? 'right' : 'left'};"><span class="forensic-box-title" style="color:#c084fc;">✍️ Caption &amp; Hashtags</span><p class="forensic-box-text">${escapeHtml(remix.caption_and_hashtags)}</p></div>` : ''}
            ${prompts.length > 0 ? `<div class="forensic-box" style="margin-top:10px;direction:ltr;text-align:left;"><span class="forensic-box-title" style="color:#38bdf8;">🎨 AI Visual Prompts (Midjourney / VOXO / Veo)</span><ul style="margin:6px 18px 0;padding:0;font-size:12px;font-family:monospace;color:#bae6fd;line-height:1.5;">${prompts.map(p => `<li>${escapeHtml(p)}</li>`).join('')}</ul></div>` : ''}

            <div style="margin-top: 20px; display: flex; justify-content: flex-end; gap: 10px;">
                <button class="ailab-btn primary-glow" onclick="copyRemixScript('${remix.id}', this)">
                    📋 Copy Script to Clipboard
                </button>
                <button class="ailab-btn secondary" onclick="closeAIModal()">
                    Close
                </button>
            </div>
        `;

        modal.classList.remove('hidden');
        document.body.style.overflow = 'hidden';
    };

    window.closeAIModal = function () {
        const modal = document.getElementById('aiModal');
        if (modal) modal.classList.add('hidden');
        document.body.style.overflow = '';
    };

    // Helper functions
    window.copyRemixScript = function (remixId, btn) {
        const remix = aiState.remixes.find(r => r.id === remixId);
        if (!remix) return;
        const text = `TITLE: ${remix.master_title}\n\nVIRAL PSYCHOLOGY:\n${remix.viral_psychology}\n\nFULL SCRIPT:\n${remix.full_shooting_script}`;
        copyTextToClipboard(text, btn, '📋 Script Copied!');
    };

    window.copyTextToClipboard = function (text, btn, successMsg = 'Copied!') {
        if (!navigator.clipboard) {
            const ta = document.createElement('textarea');
            ta.value = text;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
        } else {
            navigator.clipboard.writeText(text);
        }

        if (btn) {
            const original = btn.innerHTML;
            btn.innerHTML = `✓ ${successMsg}`;
            setTimeout(() => {
                btn.innerHTML = original;
            }, 2000);
        }
        if (window.showToast) window.showToast(successMsg, 'success');
    };

    window.deleteRemix = async function (id) {
        if (!confirm('Are you sure you want to delete this 5-in-1 remix?')) return;
        try {
            const res = await fetch(`/api/ai/remixes/${id}`, { method: 'DELETE' }).then(r => r.json());
            if (res.success) {
                aiState.remixes = aiState.remixes.filter(r => r.id !== id);
                updateRemixesBadges();
                updateAiLabKpiStrip();
                renderRemixesList();
                if (window.showToast) window.showToast('Remix deleted', 'info');
            }
        } catch (err) {
            alert('Error deleting remix: ' + err.message);
        }
    };

    function escapeHtml(str) {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function escapeJs(str) {
        if (!str) return '';
        return String(str)
            .replace(/\\/g, '\\\\')
            .replace(/'/g, "\\'")
            .replace(/\n/g, '\\n')
            .replace(/\r/g, '');
    }

    function formatNumber(num) {
        if (!num) return '0';
        if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
        if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
        return num.toString();
    }
})();
