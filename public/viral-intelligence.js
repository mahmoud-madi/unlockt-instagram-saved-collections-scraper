/**
 * Unlockt Viral Intelligence & Psychology Frontend Controller (v4.0)
 * Powers:
 *  - Analytics 4-Level Niche Map (Macro -> Niche -> Micro -> Sub-Micro)
 *  - Analytics Psychographic Seed Audience & Paradox Bridge Matrix
 *  - Analytics Mosseri 2026 Signal Bars & 15K HSV Color DNA
 *  - AI Viral Lab: Algorithm & Audience Decoder, Micro-Niche Architect, Pre-Publish Scorer & A/B Lab
 */
(function () {
    'use strict';

    let cachedIntel = null;
    let selectedDecoderReelId = '';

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
        if (v >= 1000000000) return `${(v / 1000000000).toFixed(2)}B`;
        if (v >= 1000000) return `${(v / 1000000).toFixed(1)}M`;
        if (v >= 1000) return `${(v / 1000).toFixed(1)}K`;
        return String(Math.round(v));
    }

    function notify(msg, type = 'info') {
        if (typeof window.showToast === 'function') window.showToast(msg, type);
    }

    function scoreColor(val) {
        if (val >= 78) return '#34d399';
        if (val >= 58) return '#fbbf24';
        return '#f87171';
    }

    // ------------------------------------------------------------------------
    // 1. Load & Cache Vault Viral Intelligence
    // ------------------------------------------------------------------------
    async function loadViralIntelligenceData(force = false) {
        if (cachedIntel && !force) {
            populateArchitectMacroSelect(cachedIntel);
            populateDecoderReelSelect();
            return cachedIntel;
        }
        try {
            const colId = document.getElementById('aiLabCollectionFilter')?.value || 'all';
            const res = await fetch(`/api/ai/viral-intelligence?collectionId=${encodeURIComponent(colId)}`).then(r => r.json());
            if (res && res.success) {
                cachedIntel = res;
                populateArchitectMacroSelect(res);
                populateDecoderReelSelect();
                return res;
            }
        } catch (err) {
            console.warn('loadViralIntelligenceData error:', err.message);
        }
        return null;
    }
    window.loadViralIntelligenceData = loadViralIntelligenceData;

    function populateArchitectMacroSelect(intel) {
        const sel = document.getElementById('viMacroNicheSelect');
        if (!sel || !intel?.nicheHierarchy) return;
        const prev = sel.value;
        sel.innerHTML = intel.nicheHierarchy.map(m =>
            `<option value="${esc(m.name)}">${esc(m.icon)} ${esc(m.name)} (${m.count.toLocaleString()})</option>`
        ).join('');
        if (prev && [...sel.options].some(o => o.value === prev)) sel.value = prev;
        onViMacroNicheChange();
    }

    function onViMacroNicheChange() {
        const sel = document.getElementById('viMacroNicheSelect');
        const microInp = document.getElementById('viMicroNicheInput');
        if (!sel || !cachedIntel?.nicheHierarchy) return;
        const found = cachedIntel.nicheHierarchy.find(m => m.name === sel.value);
        if (found && microInp && !microInp.dataset.userEdited) {
            const topNiche = found.niches?.[0];
            if (topNiche) microInp.value = topNiche.name;
            const subInp = document.getElementById('viSubMicroInput');
            if (subInp && !subInp.dataset.userEdited && topNiche?.microNiches?.[0]) {
                subInp.value = topNiche.microNiches[0].name;
            }
        }
    }
    window.onViMacroNicheChange = onViMacroNicheChange;

    function populateDecoderReelSelect(filterText = null) {
        const sel = document.getElementById('viDecoderReelSelect');
        if (!sel) return;
        const qRaw = filterText !== null ? String(filterText) : (document.getElementById('viDecoderReelFilter')?.value || '');
        const q = qRaw.trim().toLowerCase();

        const all = Array.isArray(window.state?.allContent) ? window.state.allContent : [];
        const candidates = Array.isArray(window.aiState?.vaultCandidates) ? window.aiState.vaultCandidates : [];
        let pool = all.length ? all : candidates;

        if (q) {
            pool = pool.filter(it => {
                const hay = `${it.username || ''} ${it.caption || ''} ${(it.collectionNames || []).join(' ')} ${it.id || ''}`.toLowerCase();
                return hay.includes(q);
            }).slice(0, 60);
        } else {
            const merged = [...candidates];
            const seen = new Set(merged.map(x => String(x.id)));
            for (const it of all) {
                if (merged.length >= 60) break;
                if (it && it.id && !seen.has(String(it.id))) {
                    seen.add(String(it.id));
                    merged.push(it);
                }
            }
            pool = merged.slice(0, 60);
        }

        const opts = ['<option value="">💡 Use Free-Text Idea / Prompt Below</option>'];
        const seenIds = new Set();
        pool.forEach(it => {
            if (!it || !it.id) return;
            const sid = String(it.id);
            if (seenIds.has(sid)) return;
            seenIds.add(sid);
            const cap = String(it.caption || '').replace(/\s+/g, ' ').slice(0, 46);
            opts.push(`<option value="${esc(sid)}">@${esc(it.username || 'creator')} · ${fmtNum(it.views || 0)} views — ${esc(cap)}</option>`);
        });

        // Dynamically inject selectedDecoderReelId if it came from anywhere in the 15.7K vault outside the first 60
        if (selectedDecoderReelId && !seenIds.has(String(selectedDecoderReelId))) {
            const targetId = String(selectedDecoderReelId);
            const found = all.find(x => String(x.id) === targetId) || candidates.find(x => String(x.id) === targetId);
            const an = window.aiState?.analyses?.[targetId];
            const u = found?.username || an?.reelInfo?.username || 'creator';
            const v = found?.views || an?.reelInfo?.views || 0;
            const cap = String(found?.caption || an?.reelInfo?.caption || `Saved Reel #${targetId}`).replace(/\s+/g, ' ').slice(0, 46);
            opts.splice(1, 0, `<option value="${esc(targetId)}">@${esc(u)} · ${fmtNum(v)} views — ${esc(cap)}</option>`);
        }

        sel.innerHTML = opts.join('');
        if (selectedDecoderReelId && [...sel.options].some(o => o.value === String(selectedDecoderReelId))) {
            sel.value = String(selectedDecoderReelId);
        }
    }

    function filterDecoderReelSelect() {
        populateDecoderReelSelect(document.getElementById('viDecoderReelFilter')?.value || '');
    }
    window.filterDecoderReelSelect = filterDecoderReelSelect;

    async function pickRandomReelForDecoder() {
        try {
            const colId = document.getElementById('aiLabCollectionFilter')?.value || 'all';
            const res = await fetch(`/api/saved/random?collectionId=${encodeURIComponent(colId)}`).then(r => r.json());
            const item = res?.item || res?.data || res;
            if (item && item.id) {
                selectedDecoderReelId = String(item.id);
                populateDecoderReelSelect('');
                const sel = document.getElementById('viDecoderReelSelect');
                if (sel) sel.value = selectedDecoderReelId;
                decodeAudienceInteractive(false);
                return;
            }
        } catch (_) {}
        const pool = window.state?.allContent || [];
        if (pool.length) {
            const pick = pool[Math.floor(Math.random() * pool.length)];
            selectedDecoderReelId = String(pick.id);
            populateDecoderReelSelect('');
            decodeAudienceInteractive(false);
        }
    }
    window.pickRandomReelForDecoder = pickRandomReelForDecoder;

    // ------------------------------------------------------------------------
    // 2. Analytics Dashboard Panels (4-Level Niche Map + Paradox Psychology + Signals + Color DNA)
    // ------------------------------------------------------------------------
    function renderAnalyticsViralIntelligence() {
        const intel = window.state?.analytics?.viralIntelligence;
        if (!intel) return;
        cachedIntel = intel;
        populateArchitectMacroSelect(intel);

        // Panel A: 4-Level Macro -> Niche -> Micro -> Sub-Micro Tree
        const treeEl = document.getElementById('analyticsNicheTree');
        if (treeEl) {
            const macros = intel.nicheHierarchy || [];
            if (!macros.length) {
                treeEl.innerHTML = '<p class="no-data">Not enough items in scope for niche mapping.</p>';
            } else {
                treeEl.innerHTML = `
                    <div class="vi-niche-grid">
                        ${macros.slice(0, 8).map(mac => `
                            <div class="vi-macro-card">
                                <div class="vi-macro-head">
                                    <div>
                                        <div class="vi-macro-title">${esc(mac.icon)} ${esc(mac.name)}</div>
                                        <div class="vi-macro-sub">${mac.count.toLocaleString()} saves (${mac.sharePct}%) · Median <b>${fmtNum(mac.medianViews)}</b> views · ${mac.avgEngagementPct}% ER</div>
                                    </div>
                                    <span class="vi-opp-badge" title="Blue Ocean Opportunity Score">${mac.opportunityScore} Opp</span>
                                </div>
                                <div class="vi-macro-tags">
                                    ${mac.dominantVisualMood && mac.dominantVisualMood !== 'Unprofiled' ? `<span class="vi-mini-tag">🎨 ${esc(mac.dominantVisualMood)}</span>` : ''}
                                    ${(mac.topColors || []).map(c => `<span class="vi-mini-tag">${esc(c)}</span>`).join('')}
                                    ${(mac.topStyles || []).slice(0, 2).map(s => `<span class="vi-mini-tag">🎬 ${esc(s.replace(/_/g, ' '))}</span>`).join('')}
                                </div>
                                <div class="vi-subniche-list">
                                    ${(mac.niches || []).slice(0, 3).map(sub => {
                                        const topMicro = sub.microNiches?.[0];
                                        const topSubMicro = topMicro?.subMicroNiches?.[0];
                                        return `
                                            <div class="vi-subniche-row">
                                                <div style="flex:1;min-width:0;">
                                                    <div class="vi-sub-name">↳ ${esc(sub.name)} <span class="vi-sub-cnt">(${sub.count.toLocaleString()} · Opp ${sub.opportunityScore})</span></div>
                                                    ${topMicro ? `<div class="vi-micro-path">Micro: <b>${esc(topMicro.name)}</b>${topSubMicro ? ` → Sub-Micro: <span>${esc(topSubMicro.name)}</span>` : ''}</div>` : ''}
                                                </div>
                                                <div style="display:flex;gap:4px;flex-shrink:0;">
                                                    <button type="button" class="voxo-mini-action" data-query="${esc(sub.name)}" onclick="searchNicheInAiSearch(this.dataset.query)" title="Search matching saves in AI Search">🔍</button>
                                                    <button type="button" class="voxo-mini-action" data-macro="${esc(mac.name)}" data-sub="${esc(sub.name)}" data-micro="${esc(topMicro?.name || '')}" onclick="jumpToMicroNicheArchitect(this.dataset.macro, this.dataset.sub, this.dataset.micro)" title="Architect unbeatable content for this micro-niche">🎯 Architect</button>
                                                </div>
                                            </div>`;
                                    }).join('')}
                                </div>
                            </div>
                        `).join('')}
                    </div>
                `;
            }
        }

        // Panel B: IG Seed Audience & Paradox Psychology Matrix
        const psychEl = document.getElementById('analyticsAudiencePsych');
        if (psychEl) {
            const archs = intel.audiencePsychology || [];
            if (!archs.length) {
                psychEl.innerHTML = '<p class="no-data">Not enough items for psychographic mapping.</p>';
            } else {
                psychEl.innerHTML = `
                    <div class="vi-psych-grid">
                        ${archs.slice(0, 8).map(a => `
                            <div class="vi-psych-card">
                                <div class="vi-psych-head">
                                    <span>${esc(a.icon)} <b>${esc(a.name)}</b></span>
                                    <span class="vi-psych-pct">${a.count.toLocaleString()} (${a.sharePct}%)</span>
                                </div>
                                <div class="vi-psych-lever">🎯 Primary IG Lever: <b>${esc(a.primarySignal)}</b> · Avg ${fmtNum(a.avgViews)} views</div>
                                <div class="vi-paradox-pill">
                                    <b>🌙 Paradox Routing:</b> ${esc(a.paradoxBridge)}
                                </div>
                                <div class="vi-psych-foot">
                                    <span>${(a.triggers || []).slice(0, 3).map(t => `<span class="vi-mini-tag">${esc(t)}</span>`).join('')}</span>
                                    <button type="button" class="voxo-mini-action" data-preset="${esc(a.sampleConcept || a.name)}" data-mood="${esc(a.sampleMood || '')}" onclick="fillDecoderPreset(this.dataset.preset, this.dataset.mood)" title="Test this archetype in Decoder">🧠 Decode</button>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                `;
            }
        }

        // Panel C: Mosseri 2026 Algorithm Signal Profile
        const sigEl = document.getElementById('analyticsAlgoSignals');
        if (sigEl) {
            const s = intel.algorithmSignals || {};
            const bars = [
                { label: '⏱️ Watch Time & Hold', val: s.watchTimeHold || 0 },
                { label: '📩 Sends Per Reach (DM Shares)', val: s.dmSendsPropensity || 0 },
                { label: '🔁 Rewatch & Loop Potential', val: s.rewatchLoop || 0 },
                { label: '🔖 Save / Bookmark Utility', val: s.saveUtility || 0 },
                { label: '🎯 Interest-Graph Niche Clarity', val: s.nicheClarity || 0 },
                { label: '✨ Visual Contrast & Originality', val: s.visualOriginality || 0 }
            ];
            sigEl.innerHTML = `
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                    <span style="font-size:12px;color:var(--text-secondary);">Overall Vault 2026 Algorithmic Readiness</span>
                    <span style="font-size:18px;font-weight:900;color:${scoreColor(s.overallReadiness || 0)};">${s.overallReadiness || 0} / 100</span>
                </div>
                <div style="display:flex;flex-direction:column;gap:8px;">
                    ${bars.map(b => `
                        <div>
                            <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text-primary);margin-bottom:3px;">
                                <span>${b.label}</span>
                                <b style="color:${scoreColor(b.val)};">${b.val}/100</b>
                            </div>
                            <div class="vi-meter-track"><div class="vi-meter-fill" style="width:${b.val}%;background:${scoreColor(b.val)};"></div></div>
                        </div>
                    `).join('')}
                </div>
                ${(s.recommendations || []).length ? `<div class="vi-recs-box">${s.recommendations.map(r => `<div>• ${esc(r)}</div>`).join('')}</div>` : ''}
            `;
        }

        // Panel D: Winning Visual Color & Mood DNA (from 15K HSV Color Index)
        const dnaEl = document.getElementById('analyticsVisualDna');
        if (dnaEl) {
            const moods = intel.visualColorDna || [];
            const cov = intel.engineCoverage || {};
            dnaEl.innerHTML = `
                <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px;font-size:11px;color:var(--text-secondary);">
                    <span>🎨 HSV Profiled: <b style="color:var(--success);">${(cov.colorIndexed || 0).toLocaleString()}</b></span>
                    <span>🧠 Offline CLIP: <b style="color:#f3d0ff;">${(cov.neuralIndexed || 0).toLocaleString()}</b></span>
                    <span>👁️ Vision AI: <b style="color:var(--ig-pink);">${(cov.visionIndexed || 0).toLocaleString()}</b></span>
                </div>
                ${moods.length ? moods.map(m => `
                    <div class="vi-dna-row">
                        <span class="vi-dna-swatch" style="background:${esc(m.hex)};"></span>
                        <div style="flex:1;min-width:0;">
                            <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text-primary);">
                                <b>${esc(m.mood)}</b>
                                <span>${m.count.toLocaleString()} (${m.sharePct}%)</span>
                            </div>
                            <div style="font-size:11px;color:var(--text-secondary);">Median <b>${fmtNum(m.medianViews)}</b> views · Avg ${m.avgEngagementPct}% ER</div>
                        </div>
                        ${(m.sampleIds || []).length ? `<div class="vi-mini-thumbs">${m.sampleIds.slice(0, 3).map(sid => `<img src="/api/thumbnails/${esc(String(sid))}" loading="lazy" onerror="this.style.display='none'" data-itemid="${esc(String(sid))}" onclick="if(window.openItemFromCacheCenter) openItemFromCacheCenter(this.dataset.itemid)">`).join('')}</div>` : ''}
                        <button type="button" class="voxo-mini-action" data-mood="${esc(m.mood)}" onclick="searchNicheInAiSearch(this.dataset.mood)" title="Search visuals with this mood">🔍</button>
                    </div>
                `).join('') : '<p class="no-data">Run Local HSV Color indexing in AI Search to unlock Visual Mood DNA.</p>'}
            `;
        }
    }
    window.renderAnalyticsViralIntelligence = renderAnalyticsViralIntelligence;

    function searchNicheInAiSearch(query) {
        if (!query) return;
        if (typeof window.switchView === 'function') window.switchView('aisearch');
        setTimeout(() => {
            const inp = document.getElementById('aiSearchInput');
            if (inp) {
                inp.value = query;
                if (typeof window.performAISearch === 'function') window.performAISearch();
            }
        }, 80);
    }
    window.searchNicheInAiSearch = searchNicheInAiSearch;

    // ------------------------------------------------------------------------
    // 3. Cross-View Jumps & Decoder Tab
    // ------------------------------------------------------------------------
    function jumpToMicroNicheArchitect(macro, micro, subMicro) {
        if (typeof window.switchView === 'function') window.switchView('ailab');
        if (typeof window.switchAISubTab === 'function') window.switchAISubTab('architect');
        setTimeout(() => {
            const macSel = document.getElementById('viMacroNicheSelect');
            if (macSel && macro && [...macSel.options].some(o => o.value === macro)) {
                macSel.value = macro;
            }
            const microInp = document.getElementById('viMicroNicheInput');
            if (microInp) {
                microInp.value = micro || '';
                microInp.dataset.userEdited = '1';
            }
            const subInp = document.getElementById('viSubMicroInput');
            if (subInp) {
                subInp.value = subMicro || '';
                subInp.dataset.userEdited = '1';
            }
            notify(`Loaded "${micro || macro}" into Micro-Niche Architect!`, 'info');
        }, 80);
    }
    window.jumpToMicroNicheArchitect = jumpToMicroNicheArchitect;

    function decodeReelInViralLab(itemId) {
        selectedDecoderReelId = String(itemId || '');
        if (typeof window.switchView === 'function') window.switchView('ailab');
        if (typeof window.switchAISubTab === 'function') window.switchAISubTab('decoder');
        setTimeout(() => {
            populateDecoderReelSelect();
            const sel = document.getElementById('viDecoderReelSelect');
            if (sel) sel.value = selectedDecoderReelId;
            decodeAudienceInteractive(false);
        }, 100);
    }
    window.decodeReelInViralLab = decodeReelInViralLab;

    function fillDecoderPreset(ideaText, mood = '', dur = 14) {
        if (typeof window.switchView === 'function') window.switchView('ailab');
        if (typeof window.switchAISubTab === 'function') window.switchAISubTab('decoder');
        setTimeout(() => {
            const sel = document.getElementById('viDecoderReelSelect');
            if (sel) sel.value = '';
            const inp = document.getElementById('viDecoderIdeaInput');
            if (inp) inp.value = ideaText;
            const mSel = document.getElementById('viDecoderMoodSelect');
            if (mSel && mood) mSel.value = mood;
            const dInp = document.getElementById('viDecoderDurationInput');
            if (dInp && dur) dInp.value = String(dur);
            decodeAudienceInteractive(false);
        }, 100);
    }
    window.fillDecoderPreset = fillDecoderPreset;

    async function decodeAudienceInteractive(deepAI = false, btn = null) {
        const out = document.getElementById('aiDecoderOutput');
        const itemId = document.getElementById('viDecoderReelSelect')?.value || '';
        const ideaText = document.getElementById('viDecoderIdeaInput')?.value?.trim() || '';
        const visualMood = document.getElementById('viDecoderMoodSelect')?.value || '';
        const durationSec = Number(document.getElementById('viDecoderDurationInput')?.value || 15);
        const language = document.getElementById('viDecoderLangSelect')?.value || 'eg_ar';

        if (!itemId && !ideaText) {
            notify('Select a saved reel or enter any Reel idea/description to decode', 'info');
            return;
        }
        if (btn) {
            btn.disabled = true;
            btn.dataset.orig = btn.innerHTML;
            btn.innerHTML = deepAI ? '🧠 Gemini Decoding...' : '⏳ Decoding...';
        }
        if (out) out.innerHTML = '<div style="padding:24px;text-align:center;color:#94a3b8;">⏳ Mapping Instagram Interest Graph, Paradox Audience &amp; Mosseri Signals...</div>';

        try {
            const res = await fetch('/api/ai/decode-audience', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ itemId: itemId || undefined, ideaText, visualMood, durationSec, language, deepAI })
            }).then(r => r.json());

            if (!res.success) throw new Error(res.error || 'Decode failed');
            renderDecoderOutput(res);
        } catch (err) {
            if (out) out.innerHTML = `<div style="padding:18px;color:#fca5a5;">⚠️ ${esc(err.message)}</div>`;
            notify(`Decode failed: ${err.message}`, 'error');
        } finally {
            if (btn && btn.dataset.orig) {
                btn.disabled = false;
                btn.innerHTML = btn.dataset.orig;
            }
        }
    }
    window.decodeAudienceInteractive = decodeAudienceInteractive;

    function renderDecoderOutput(res) {
        const out = document.getElementById('aiDecoderOutput');
        if (!out) return;
        const r = res.routing || {};
        const np = r.nichePath || {};
        const seed = r.primaryArchetype || {};
        const par = r.paradoxAudience || {};
        const ai = res.aiDeep || null;

        out.innerHTML = `
            <div class="vi-decode-grid">
                <div class="vi-panel">
                    <div class="vi-panel-label">🧬 4-Level Interest-Graph Categorization</div>
                    <div class="vi-niche-crumb">
                        <span>${esc(np.macroIcon || '🎯')} ${esc(np.macro || '')}</span> →
                        <span>${esc(np.niche || '')}</span> →
                        <b>${esc(np.micro || '')}</b> →
                        <span style="color:#6ee7b7;">${esc(np.subMicro || '')}</span>
                    </div>
                    <div class="vi-seed-box">
                        <div class="vi-subhead">${esc(seed.icon || '👥')} Phase 1 Seed Cohort (${seed.confidence || 0}% match)</div>
                        <div style="font-size:15px;font-weight:800;color:#fff;margin-bottom:4px;">${esc(seed.name || '')}</div>
                        <div style="font-size:12px;color:#38bdf8;margin-bottom:6px;">Mosseri Primary Signal: <b>${esc(seed.primarySignal || '')}</b></div>
                        <p style="margin:0;font-size:12.5px;color:#cbd5e1;line-height:1.5;">${esc(seed.whyIgRoutesHere || '')}</p>
                    </div>
                    <div class="vi-paradox-box">
                        <div class="vi-subhead">${esc(par.icon || '🌙')} Hidden Paradox Cross-Audience</div>
                        <div style="font-size:15px;font-weight:800;color:#f472b6;margin-bottom:4px;">${esc(par.cohortName || '')}</div>
                        ${par.triggerReason ? `<div style="font-size:11px;color:#c4b5fd;margin-bottom:5px;">⚡ <b>Trigger:</b> ${esc(par.triggerReason)}</div>` : ''}
                        <p style="margin:0 0 6px;font-size:12.5px;color:#e2e8f0;line-height:1.5;">${esc(par.whyParadoxWorks || '')}</p>
                        <div style="font-size:11.5px;color:#fde68a;">💡 <b>Play:</b> ${esc(par.bestOptimization || '')}</div>
                    </div>
                    ${(r.classifierTags || []).length ? `
                        <div class="vi-classifier-strip">
                            <span style="font-size:11px;color:#94a3b8;font-weight:700;">🏷️ Meta Interest Graph:</span>
                            ${r.classifierTags.map(t => `<span class="vi-mini-tag">${esc(t)}</span>`).join('')}
                        </div>
                    ` : ''}
                    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
                        <button type="button" class="voxo-mini-action" data-macro="${esc(np.macro || '')}" data-niche="${esc(np.niche || '')}" data-micro="${esc(np.micro || '')}" onclick="jumpToMicroNicheArchitect(this.dataset.macro, this.dataset.niche, this.dataset.micro)">🎯 Build Blueprint From This</button>
                    </div>
                </div>

                <div class="vi-panel">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                        <span class="vi-panel-label" style="margin:0;">📡 Mosseri 2026 6-Signal Forecast</span>
                        <span style="font-size:18px;font-weight:900;color:${scoreColor(r.algorithmScore || 0)};">${r.algorithmScore || 0}/100</span>
                    </div>
                    <div style="display:flex;flex-direction:column;gap:8px;">
                        ${Object.values(r.mosseriSignals || {}).map(s => `
                            <div>
                                <div style="display:flex;justify-content:space-between;font-size:11.5px;color:#e2e8f0;">
                                    <span>${esc(s.label)} <small style="color:#64748b;">(${s.weightPct}%)</small></span>
                                    <b style="color:${scoreColor(s.score)};">${s.score}</b>
                                </div>
                                <div class="vi-meter-track"><div class="vi-meter-fill" style="width:${s.score}%;background:${scoreColor(s.score)};"></div></div>
                                <div style="font-size:10.5px;color:#94a3b8;margin-top:2px;">${esc(s.reason)}</div>
                            </div>
                        `).join('')}
                    </div>
                    <div class="vi-funnel-box">
                        <div><b>Phase 1 (Trial 0–24h):</b> ${esc(r.funnel?.phase1TrialSeed || '')}</div>
                        <div><b>Phase 2 (Spillover):</b> ${esc(r.funnel?.phase2Spillover || '')}</div>
                        <div><b>Phase 3 (Breakout):</b> ${esc(r.funnel?.phase3ExploreBreakout || '')}</div>
                    </div>
                </div>
            </div>

            ${ai ? `
                <div class="vi-ai-upgrade-card">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                        <strong style="color:#e9d5ff;font-size:14.5px;">✨ Gemini Deep Algorithm &amp; Psychology Diagnosis (${esc(ai.modelUsed || 'Gemini')})</strong>
                    </div>
                    <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;">
                        ${(ai.ig_classifier_tags || []).map(t => `<span class="vi-mini-tag">🏷️ ${esc(t)}</span>`).join('')}
                    </div>
                    <div class="vi-decode-grid" style="margin-bottom:12px;">
                        <div class="vi-sub-card"><b>Primary Audience Mind:</b><p>${esc(ai.primary_audience_psychology || '')}</p></div>
                        <div class="vi-sub-card"><b>Paradox Routing Deep Why:</b><p>${esc(ai.paradox_cross_audience_insight || '')}</p></div>
                    </div>
                    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px;margin-bottom:12px;">
                        ${(ai.three_unbeatable_hooks || []).map(h => `
                            <div class="vi-sub-card">
                                <div style="font-size:11px;color:#f472b6;font-weight:700;">${esc(h.style)}</div>
                                <div style="font-size:13.5px;font-weight:800;color:#fff;margin:5px 0;">"${esc(h.hook_0_2s)}"</div>
                                <div style="font-size:11.5px;color:#94a3b8;">${esc(h.why_beats_99pct)}</div>
                            </div>
                        `).join('')}
                    </div>
                    <div class="vi-decode-grid">
                        <div class="vi-sub-card"><b>📩 DM-Send Trigger Line:</b><p>${esc(ai.dm_send_trigger_line || '')}</p></div>
                        <div class="vi-sub-card"><b>🔁 Seamless Loop Bridge:</b><p>${esc(ai.seamless_loop_bridge || '')}</p></div>
                    </div>
                    <div class="vi-sub-card" style="margin-top:10px;display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">
                        <div style="flex:1;min-width:220px;">
                            <b>🔎 IG SEO Categorization Caption:</b>
                            <p>${esc(ai.ig_seo_caption || '')}</p>
                        </div>
                        <div style="display:flex;gap:6px;flex-wrap:wrap;">
                            <button type="button" class="voxo-mini-action" data-ha="${esc(ai.three_unbeatable_hooks?.[0]?.hook_0_2s || '')}" data-hb="${esc(ai.three_unbeatable_hooks?.[1]?.hook_0_2s || '')}" data-cap="${esc(ai.ig_seo_caption || '')}" onclick="sendDraftToPrePublishScorer({hookA:this.dataset.ha,hookB:this.dataset.hb,caption:this.dataset.cap})">⚡ Test Hooks in A/B Scorer</button>
                            <button type="button" class="voxo-mini-action" data-copy="${esc(ai.ig_seo_caption || '')}" onclick="copyBlueprintText(this.dataset.copy, this)">📋 Copy Caption</button>
                        </div>
                    </div>
                </div>
            ` : `
                <div style="margin-top:10px;text-align:right;">
                    <button type="button" class="ailab-btn primary-glow" style="padding:8px 14px;font-size:12px;" onclick="decodeAudienceInteractive(true, this)">✨ Upgrade with Gemini Deep Psychology + 3 Unbeatable Hooks</button>
                </div>
            `}

            ${(r.clipVisualTwins || []).length ? `
                <div class="vi-panel" style="margin-top:12px;border-color:rgba(168,85,247,0.35);">
                    <div class="vi-panel-label">👁️ Offline CLIP Visual-Graph Twins (15.7K Vision Index)</div>
                    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;">
                        ${r.clipVisualTwins.map(tw => `
                            <div class="vi-twin-card" onclick="if(window.openItemFromCacheCenter) openItemFromCacheCenter('${esc(String(tw.id))}')">
                                <img src="${esc(tw.thumbnailUrl)}" onerror="this.src='/unlockt-logo.png'">
                                <div style="min-width:0;flex:1;">
                                    <div style="font-size:12px;font-weight:700;color:#fff;">@${esc(tw.username || 'creator')}</div>
                                    <div style="font-size:11px;color:#c4b5fd;"><span class="vi-clip-badge">${tw.clipPct}% CLIP match</span> · ${fmtNum(tw.views)} views</div>
                                    <div style="font-size:10.5px;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(tw.caption || '')}</div>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </div>
            ` : ''}

            ${(r.vaultTwins || []).length ? `
                <div class="vi-panel" style="margin-top:12px;">
                    <div class="vi-panel-label">🧬 Closest Vault Reference Twins (EmbeddingGemma + HyperSearch)</div>
                    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;">
                        ${r.vaultTwins.map(tw => `
                            <div class="vi-twin-card" onclick="if(window.openItemFromCacheCenter) openItemFromCacheCenter('${esc(String(tw.id))}')">
                                <img src="${esc(tw.thumbnailUrl)}" onerror="this.src='/unlockt-logo.png'">
                                <div style="min-width:0;flex:1;">
                                    <div style="font-size:12px;font-weight:700;color:#fff;">@${esc(tw.username || 'creator')}</div>
                                    <div style="font-size:11px;color:#6ee7b7;">${tw.similarityPct}% match · ${fmtNum(tw.views)} views</div>
                                    <div style="font-size:10.5px;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(tw.caption || '')}</div>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </div>
            ` : ''}
        `;
    }

    // ------------------------------------------------------------------------
    // 4. Unbeatable Micro-Niche Blueprint Architect
    // ------------------------------------------------------------------------
    async function generateMicroNicheBlueprintInteractive(btn = null, mode = 'gemini') {
        const macroNiche = document.getElementById('viMacroNicheSelect')?.value || '';
        const microNiche = document.getElementById('viMicroNicheInput')?.value?.trim() || '';
        const subMicroNiche = document.getElementById('viSubMicroInput')?.value?.trim() || '';
        const customTopic = document.getElementById('viCustomTopicInput')?.value?.trim() || '';
        const goal = document.getElementById('viBlueprintGoalSelect')?.value || 'max_dm_shares';
        const language = document.getElementById('viBlueprintLangSelect')?.value || 'eg_ar';
        const enableParadox = document.getElementById('viParadoxModeCheck')?.checked !== false;
        const collectionId = document.getElementById('aiLabCollectionFilter')?.value || 'all';
        const out = document.getElementById('viBlueprintOutput');

        if (!macroNiche && !microNiche && !customTopic) {
            notify('Select a Macro-Niche or enter your custom topic', 'info');
            return;
        }
        if (btn) {
            btn.disabled = true;
            btn.dataset.orig = btn.innerHTML;
            btn.innerHTML = mode === 'local' ? '⚡ Building Local Blueprint...' : '✨ Gemini Synthesizing...';
        }
        if (out) out.innerHTML = '<div style="padding:26px;text-align:center;color:#94a3b8;">⏳ Matching HyperSearch + HSV Colors + CLIP Twins &amp; drafting Unbeatable Blueprint...</div>';

        try {
            const res = await fetch('/api/ai/micro-niche-blueprint', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ macroNiche, microNiche, subMicroNiche, customTopic, goal, language, mode, enableParadox, collectionId })
            }).then(r => r.json());

            if (!res.success) throw new Error(res.error || 'Blueprint generation failed');
            renderSingleBlueprint(res.blueprint, out);
            await loadSavedBlueprints();
            notify(res.blueprint?.fallbackWarning ? 'Gemini busy — generated Local Vault Blueprint!' : 'Unbeatable Micro-Niche Blueprint generated & saved!', 'success');
        } catch (err) {
            if (out) out.innerHTML = `<div style="padding:18px;color:#fca5a5;">⚠️ ${esc(err.message)}</div>`;
            notify(`Blueprint error: ${err.message}`, 'error');
        } finally {
            if (btn && btn.dataset.orig) {
                btn.disabled = false;
                btn.innerHTML = btn.dataset.orig;
            }
        }
    }
    window.generateMicroNicheBlueprintInteractive = generateMicroNicheBlueprintInteractive;

    function renderSingleBlueprint(bp, container) {
        if (!bp || !container) return;
        const np = bp.niche_path || {};
        const strat = bp.seed_audience_strategy || {};
        const scr = bp.retention_script || {};
        const vis = bp.visual_direction || {};
        const trig = bp.algorithm_triggers || {};
        const ab = bp.trial_reel_ab_test || {};
        const fullCopyText = [
            `TITLE: ${bp.title}`,
            `NICHE: ${np.macro} -> ${np.niche} -> ${np.micro} -> ${np.sub_micro}`,
            `HOOKS:\n` + (bp.hooks_pack || []).map((h, i) => `  ${i + 1}. [${h.type}] ${h.hook_0_2s}`).join('\n'),
            `SCRIPT:\n  0-2s: ${scr['0_2s_hook']}\n  2-6s: ${scr['2_6s_escalation']}\n  6-14s: ${scr['6_14s_payoff']}\n  14-20s Loop: ${scr['14_20s_loop_bridge']}`,
            `CAPTION:\n${trig.ig_seo_caption}\n${(trig.hashtags || []).join(' ')}`
        ].join('\n\n');
        const promptsCopyText = (vis.ai_video_prompts || []).join('\n\n');
        const hookA = bp.hooks_pack?.[0]?.hook_0_2s || '';
        const hookB = bp.hooks_pack?.[1]?.hook_0_2s || '';
        const scriptSummary = [scr['0_2s_hook'], scr['2_6s_escalation'], scr['6_14s_payoff'], scr['14_20s_loop_bridge']].filter(Boolean).join(' ');
        const engLabel = bp.engineMode === 'local_vault' ? '⚡ Local Vault Engine (Free)' : (bp.engineMode === 'local_fallback' ? '⚡ Local Fallback Engine' : `✨ ${bp.modelUsed || 'Gemini'}`);

        container.innerHTML = `
            <div class="vi-ai-upgrade-card">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
                    <div>
                        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                            <span style="font-size:11px;color:#f472b6;font-weight:700;">${esc(np.macro || '')} → ${esc(np.niche || '')} → ${esc(np.micro || '')}</span>
                            <span class="vi-engine-pill">${esc(engLabel)}</span>
                        </div>
                        <h3 style="margin:3px 0;color:#fff;font-size:18px;">${esc(bp.title || 'Micro-Niche Blueprint')}</h3>
                        <div style="font-size:11.5px;color:#6ee7b7;">Sub-Micro: ${esc(np.sub_micro || '')} · Algorithm Score: <b>${bp.algorithmScore || 85}/100</b></div>
                        ${bp.fallbackWarning ? `<div style="font-size:11px;color:#fde68a;margin-top:3px;">ℹ️ Gemini busy (${esc(bp.fallbackWarning)}), auto-generated offline from vault winners.</div>` : ''}
                    </div>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                        <button type="button" class="voxo-mini-action" data-ha="${esc(hookA)}" data-hb="${esc(hookB)}" data-sc="${esc(scriptSummary)}" data-cap="${esc(trig.ig_seo_caption || '')}" onclick="sendDraftToPrePublishScorer({hookA:this.dataset.ha,hookB:this.dataset.hb,script:this.dataset.sc,caption:this.dataset.cap})">⚡ Test Hooks in A/B Scorer</button>
                        <button type="button" class="voxo-mini-action" data-title="${esc(bp.title || 'Micro-Niche Blueprint')}" data-ha="${esc(hookA)}" data-hb="${esc(hookB)}" data-cap="${esc(trig.ig_seo_caption || '')}" onclick="sendToContentPipeline({title:this.dataset.title,stage:'scripted',hookA:this.dataset.ha,hookB:this.dataset.hb,caption:this.dataset.cap,sourceType:'blueprint'})">📅 Pipeline</button>
                        ${promptsCopyText ? `<button type="button" class="voxo-mini-action" data-copy="${esc(promptsCopyText)}" onclick="copyBlueprintText(this.dataset.copy, this)">📋 Copy AI Prompts</button>` : ''}
                        <button type="button" class="voxo-pill-btn" data-copy="${esc(fullCopyText)}" onclick="copyBlueprintText(this.dataset.copy, this)">📋 Copy Full Blueprint</button>
                    </div>
                </div>

                <div class="vi-decode-grid" style="margin-bottom:12px;">
                    <div class="vi-sub-card"><b>🎯 Primary Seed Cohort:</b><p>${esc(strat.primary_cohort || '')}</p></div>
                    <div class="vi-sub-card" style="border-color:rgba(236,72,153,0.35);"><b>🌙 Paradox Cross-Audience:</b><p>${esc(strat.paradox_cross_audience || '')}</p></div>
                </div>
                <div class="vi-sub-card" style="margin-bottom:12px;"><b>🧠 Why Instagram Pushes This:</b><p>${esc(strat.why_ig_pushes_this || '')}</p></div>

                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px;margin-bottom:12px;">
                    ${(bp.hooks_pack || []).map(h => `
                        <div class="vi-sub-card">
                            <div style="font-size:11px;color:#38bdf8;font-weight:700;">${esc(h.type)}</div>
                            <div style="font-size:13.5px;font-weight:800;color:#fff;margin:5px 0;">"${esc(h.hook_0_2s)}"</div>
                            <div style="font-size:11.5px;color:#94a3b8;">🎥 ${esc(h.first_frame_action)}</div>
                        </div>
                    `).join('')}
                </div>

                <div class="vi-sub-card" style="margin-bottom:12px;">
                    <b>⏱️ Second-by-Second Retention Script</b>
                    <div class="vi-script-beats">
                        <div><span>0–2s Hook:</span> ${esc(scr['0_2s_hook'] || '')}</div>
                        <div><span>2–6s Escalation:</span> ${esc(scr['2_6s_escalation'] || '')}</div>
                        <div><span>6–14s Payoff:</span> ${esc(scr['6_14s_payoff'] || '')}</div>
                        <div><span>14–20s Seamless Loop:</span> ${esc(scr['14_20s_loop_bridge'] || '')}</div>
                    </div>
                </div>

                <div class="vi-decode-grid" style="margin-bottom:12px;">
                    <div class="vi-sub-card">
                        <b>🎨 Visual &amp; Pacing Direction</b>
                        <div style="display:flex;gap:6px;align-items:center;margin:6px 0;">
                            ${(vis.color_palette_hex || []).map(hx => `<span class="vi-dna-swatch" style="background:${esc(hx)};" title="${esc(hx)}"></span>`).join('')}
                            <span style="font-size:12px;color:#cbd5e1;">${esc(vis.lighting_mood || '')} · ${esc(vis.pacing_cuts_per_min || '')}</span>
                        </div>
                        ${(vis.ai_video_prompts || []).map((pr, idx) => `<div style="font-size:11px;color:#94a3b8;margin-top:4px;"><b>AI Prompt #${idx + 1}:</b> ${esc(pr)}</div>`).join('')}
                    </div>
                    <div class="vi-sub-card">
                        <b>📡 Triggers &amp; Trial Reel A/B Test</b>
                        <div style="font-size:12px;color:#cbd5e1;margin-top:4px;"><b>📩 DM Trigger:</b> ${esc(trig.dm_send_trigger || '')}</div>
                        <div style="font-size:12px;color:#cbd5e1;margin-top:4px;"><b>🔖 Save Trigger:</b> ${esc(trig.save_trigger || '')}</div>
                        <div style="font-size:11.5px;color:#fbbf24;margin-top:6px;"><b>🧪 Trial A/B:</b> ${esc(ab.variant_a || '')} <b>vs</b> ${esc(ab.variant_b || '')}</div>
                    </div>
                </div>

                <div class="vi-sub-card">
                    <b>🔎 IG SEO Caption:</b>
                    <p>${esc(trig.ig_seo_caption || '')} <span style="color:#38bdf8;">${(trig.hashtags || []).map(esc).join(' ')}</span></p>
                </div>

                ${(bp.inspiredBy || []).length ? `
                    <div class="vi-sub-card" style="margin-top:10px;">
                        <b>📌 Grounded Vault Inspiration Reels</b>
                        <div style="display:flex;gap:8px;overflow-x:auto;padding-top:8px;">
                            ${bp.inspiredBy.map(ir => `
                                <div class="vi-twin-card" style="min-width:170px;" onclick="if(window.openItemFromCacheCenter) openItemFromCacheCenter('${esc(String(ir.id))}')">
                                    <img src="${esc(ir.thumbnailUrl || `/api/thumbnails/${ir.id}`)}" onerror="this.src='/unlockt-logo.png'">
                                    <div style="min-width:0;">
                                        <div style="font-size:11.5px;font-weight:700;color:#fff;">@${esc(ir.username || 'creator')}</div>
                                        <div style="font-size:10.5px;color:#6ee7b7;">${fmtNum(ir.views || 0)} views</div>
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                ` : ''}
            </div>
        `;
    }

    async function loadSavedBlueprints() {
        const listEl = document.getElementById('viSavedBlueprintsList');
        const badgeEl = document.getElementById('aiBlueprintsCountBadge');
        try {
            const res = await fetch('/api/ai/blueprints').then(r => r.json());
            const bps = res.blueprints || [];
            if (badgeEl) badgeEl.textContent = String(bps.length);
            if (!listEl) return;
            if (!bps.length) {
                listEl.innerHTML = '<div style="color:#64748b;font-size:12px;padding:12px;">No saved micro-niche blueprints yet.</div>';
                return;
            }
            listEl.innerHTML = bps.slice(0, 12).map(bp => `
                <div class="vi-saved-bp-row">
                    <div style="flex:1;min-width:0;cursor:pointer;" onclick="viewSavedBlueprintById('${esc(String(bp.id))}')">
                        <div style="font-size:13px;font-weight:700;color:#fff;">${esc(bp.title || 'Blueprint')}</div>
                        <div style="font-size:11px;color:#94a3b8;">${esc(bp.niche_path?.macro || '')} → ${esc(bp.niche_path?.micro || '')} · ${new Date(bp.createdAt).toLocaleDateString()}</div>
                    </div>
                    <button type="button" class="voxo-mini-action" style="color:#fca5a5;" onclick="deleteSavedBlueprint('${esc(String(bp.id))}')">🗑️</button>
                </div>
            `).join('');
            window.__savedBlueprintsCache = bps;
        } catch (_) {}
    }
    window.loadSavedBlueprints = loadSavedBlueprints;

    window.viewSavedBlueprintById = function (id) {
        const bp = (window.__savedBlueprintsCache || []).find(x => String(x.id) === String(id));
        const out = document.getElementById('viBlueprintOutput');
        if (bp && out) renderSingleBlueprint(bp, out);
    };

    async function deleteSavedBlueprint(id) {
        try {
            await fetch(`/api/ai/blueprints/${encodeURIComponent(id)}`, { method: 'DELETE' });
            await loadSavedBlueprints();
            notify('Blueprint deleted', 'info');
        } catch (_) {}
    }
    window.deleteSavedBlueprint = deleteSavedBlueprint;

    function copyBlueprintText(txt, btn) {
        navigator.clipboard?.writeText(String(txt || '')).then(() => {
            if (btn) {
                const old = btn.textContent;
                btn.textContent = '✓ Copied!';
                setTimeout(() => { btn.textContent = old; }, 1400);
            }
            notify('Copied to clipboard!', 'success');
        }).catch(() => {});
    }
    window.copyBlueprintText = copyBlueprintText;

    // ------------------------------------------------------------------------
    // 5. Pre-Publish Mosseri Scorer & Hook A/B Comparator
    // ------------------------------------------------------------------------
    function fillScorerPreset(hookA, hookB, script, caption, dur = 16, mood = '') {
        if (typeof window.switchView === 'function') window.switchView('ailab');
        if (typeof window.switchAISubTab === 'function') window.switchAISubTab('scorer');
        setTimeout(() => {
            const setVal = (id, v) => { const el = document.getElementById(id); if (el && v !== undefined) el.value = v; };
            setVal('viScoreHookA', hookA || '');
            setVal('viScoreHookB', hookB || '');
            setVal('viScoreScript', script || '');
            setVal('viScoreCaption', caption || '');
            setVal('viScoreDuration', String(dur || 16));
            if (mood) setVal('viScoreMood', mood);
            runPrePublishScorer(false);
        }, 80);
    }
    window.fillScorerPreset = fillScorerPreset;

    function sendDraftToPrePublishScorer(draft = {}) {
        return fillScorerPreset(draft.hookA || '', draft.hookB || '', draft.script || '', draft.caption || '', draft.durationSec || 16, draft.visualMood || '');
    }
    window.sendDraftToPrePublishScorer = sendDraftToPrePublishScorer;

    function renderHookScoreCard(title, hk, isWinner) {
        if (!hk) return '';
        const dims = [
            { lbl: 'Curiosity', v: hk.curiosityGap || 0 },
            { lbl: 'Specificity', v: hk.specificity || 0 },
            { lbl: 'Brevity', v: hk.brevity || 0 },
            { lbl: 'DM Pull', v: hk.dmPull || 0 }
        ];
        return `
            <div class="vi-sub-card ${isWinner ? 'vi-winner-card' : ''}">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                    <b>${esc(title)} ${isWinner ? '🏆' : ''}</b>
                    <b style="color:${scoreColor(hk.total || 0)};">${hk.total || 0}/100</b>
                </div>
                <div style="font-size:11px;color:#94a3b8;margin:4px 0 7px;">${hk.words || 0} words</div>
                ${dims.map(d => `
                    <div class="vi-dim-row">
                        <span>${d.lbl}</span>
                        <div class="vi-meter-track" style="flex:1;height:5px;"><div class="vi-meter-fill" style="width:${d.v}%;background:${scoreColor(d.v)};"></div></div>
                        <b style="color:${scoreColor(d.v)};">${d.v}</b>
                    </div>
                `).join('')}
                ${(hk.notes || []).length ? `<div style="margin-top:6px;font-size:10.5px;color:#cbd5e1;display:flex;flex-direction:column;gap:2px;">${hk.notes.slice(0, 3).map(n => `<div>• ${esc(n)}</div>`).join('')}</div>` : ''}
            </div>`;
    }

    async function runPrePublishScorer(aiDoctor = false, btn = null) {
        const hookA = document.getElementById('viScoreHookA')?.value?.trim() || '';
        const hookB = document.getElementById('viScoreHookB')?.value?.trim() || '';
        const script = document.getElementById('viScoreScript')?.value?.trim() || '';
        const caption = document.getElementById('viScoreCaption')?.value?.trim() || '';
        const durationSec = Number(document.getElementById('viScoreDuration')?.value || 18);
        const visualMood = document.getElementById('viScoreMood')?.value || '';
        const language = document.getElementById('viScoreLangSelect')?.value || 'eg_ar';
        const out = document.getElementById('viScorerOutput');

        if (!hookA && !script && !caption) {
            notify('Enter at least Hook A or a Draft Script/Caption to score', 'info');
            return;
        }
        if (btn) {
            btn.disabled = true;
            btn.dataset.orig = btn.innerHTML;
            btn.innerHTML = aiDoctor ? '🧠 Running AI Doctor...' : '⏳ Scoring...';
        }
        try {
            const res = await fetch('/api/ai/score-draft', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ hookA, hookB, script, caption, durationSec, visualMood, language, aiDoctor })
            }).then(r => r.json());

            if (!res.success) throw new Error(res.error || 'Scoring failed');

            const doc = res.aiDoctorUpgrade;
            const np = res.nichePath || {};
            out.innerHTML = `
                <div class="vi-decode-grid">
                    <div class="vi-panel">
                        <div class="vi-panel-label">🥊 Hook A/B Head-to-Head Winner: <span style="color:#6ee7b7;">Hook ${esc(res.winner)}</span> ${res.margin ? `(+${res.margin} pts)` : ''}</div>
                        <div class="vi-ab-grid">
                            ${renderHookScoreCard('Hook A', res.hookA, res.winner === 'A')}
                            ${res.hookB ? renderHookScoreCard('Hook B', res.hookB, res.winner === 'B') : ''}
                        </div>
                        <div style="margin-top:12px;">
                            <div class="vi-panel-label">📈 Predicted Retention Curve · Ideal Length: <span style="color:#38bdf8;">${esc(res.idealDurationRange || '12–20s')}</span></div>
                            <div class="vi-retention-bars">
                                ${(res.retentionCurve || []).map(pt => `
                                    <div class="vi-ret-col">
                                        <div class="vi-ret-pct">${pt.retentionPct}%</div>
                                        <div class="vi-ret-track"><div class="vi-ret-fill" style="height:${pt.retentionPct}%;background:${scoreColor(pt.retentionPct)};"></div></div>
                                        <div class="vi-ret-lbl">${esc(pt.label)}</div>
                                    </div>
                                `).join('')}
                            </div>
                        </div>
                    </div>

                    <div class="vi-panel">
                        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                            <span class="vi-panel-label" style="margin:0;">📡 Mosseri 2026 Draft Score</span>
                            <b style="font-size:18px;color:${scoreColor(res.algorithmScore || 0)};">${res.algorithmScore}/100</b>
                        </div>
                        <div class="vi-niche-crumb" style="margin-bottom:9px;">
                            🎯 <b>${esc(np.macro || '')}</b> → ${esc(np.niche || '')} · 🌙 <b style="color:#f472b6;">${esc(res.paradoxAudience?.cohortName || '')}</b>
                        </div>
                        <div style="display:flex;flex-direction:column;gap:7px;">
                            ${Object.values(res.mosseriSignals || {}).map(s => `
                                <div>
                                    <div style="display:flex;justify-content:space-between;font-size:11.5px;color:#e2e8f0;"><span>${esc(s.label)}</span><b style="color:${scoreColor(s.score)};">${s.score}</b></div>
                                    <div class="vi-meter-track"><div class="vi-meter-fill" style="width:${s.score}%;background:${scoreColor(s.score)};"></div></div>
                                </div>
                            `).join('')}
                        </div>
                        ${(res.weakSpotAlerts || []).length ? `
                            <div class="vi-recs-box" style="margin-top:10px;border-color:rgba(248,113,113,0.35);">
                                <b style="color:#fca5a5;">⚠️ Weak Spots to Fix Before Posting:</b>
                                ${res.weakSpotAlerts.slice(0, 4).map(w => `<div>• <b>${esc(w.label)} (${w.score}):</b> ${esc(w.fix)}</div>`).join('')}
                            </div>
                        ` : ''}
                    </div>
                </div>
                ${(res.vaultBenchmarkTwins || []).length ? `
                    <div class="vi-panel" style="margin-top:12px;">
                        <div class="vi-panel-label">🧬 Closest Vault Benchmark Reels (Pre-Publish Reference Targets)</div>
                        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;">
                            ${res.vaultBenchmarkTwins.map(tw => `
                                <div class="vi-twin-card" onclick="if(window.openItemFromCacheCenter) openItemFromCacheCenter('${esc(String(tw.id))}')">
                                    <img src="${esc(tw.thumbnailUrl)}" onerror="this.src='/unlockt-logo.png'">
                                    <div style="min-width:0;flex:1;">
                                        <div style="font-size:12px;font-weight:700;color:#fff;">@${esc(tw.username || 'creator')}</div>
                                        <div style="font-size:11px;color:#6ee7b7;">${tw.similarityPct}% match · ${fmtNum(tw.views)} views</div>
                                        <div style="font-size:10.5px;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(tw.caption || '')}</div>
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                ` : ''}
                ${doc ? `
                    <div class="vi-ai-upgrade-card" style="margin-top:12px;">
                        <strong style="color:#6ee7b7;">🩺 AI Retention Doctor Upgrade (${esc(doc.modelUsed || 'Gemini')})</strong>
                        <div class="vi-decode-grid" style="margin-top:8px;">
                            <div class="vi-sub-card"><b>🎣 Upgraded 0–2s Hook:</b><p>${esc(doc.upgraded_hook || '')}</p></div>
                            <div class="vi-sub-card"><b>📩 DM-Share Trigger:</b><p>${esc(doc.upgraded_dm_trigger || '')}</p></div>
                            <div class="vi-sub-card"><b>🔁 Loop Bridge Ending:</b><p>${esc(doc.upgraded_loop_ending || '')}</p></div>
                            <div class="vi-sub-card"><b>🔎 IG SEO Caption:</b><p>${esc(doc.upgraded_caption || '')}</p></div>
                        </div>
                    </div>
                ` : ''}
            `;
        } catch (err) {
            if (out) out.innerHTML = `<div style="padding:16px;color:#fca5a5;">⚠️ ${esc(err.message)}</div>`;
        } finally {
            if (btn && btn.dataset.orig) {
                btn.disabled = false;
                btn.innerHTML = btn.dataset.orig;
            }
        }
    }
    window.runPrePublishScorer = runPrePublishScorer;
})();
