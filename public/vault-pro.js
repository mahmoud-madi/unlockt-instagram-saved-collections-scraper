/**
 * Unlockt Pro Frontend Controllers
 * Creative Brief & CapCut/Premiere Editor Pack Exporters, Searchable Hook Bank,
 * Viral Outliers & Trending Audio Renderers, 64d Visual Indexer, AI Auto-Organizer,
 * Ban-Safe Official IG Export Importer, White-Label Agency Profile & Local MCP Config.
 */
(function () {
    'use strict';

    const stateHookBank = {
        loaded: false,
        hooks: [],
        hookTypes: []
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
        if (v >= 1000000000) return `${(v / 1000000000).toFixed(2)}B`;
        if (v >= 1000000) return `${(v / 1000000).toFixed(1)}M`;
        if (v >= 1000) return `${(v / 1000).toFixed(1)}K`;
        return String(Math.round(v));
    }

    function notify(msg, type = 'info') {
        if (typeof window.showToast === 'function') window.showToast(msg, type);
    }

    function triggerBlobDownload(blob, filename) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
    }

    // ------------------------------------------------------------------------
    // 1. Creative Brief HTML/PDF & CapCut/Premiere Editor Pack ZIP Exporters
    // ------------------------------------------------------------------------
    async function runBriefExport(mode, payload) {
        try {
            if (mode === 'zip') {
                notify('Packaging Editor ZIP (Brief + MP4s + Moodboard)...', 'info');
                const res = await fetch('/api/briefs/export-editor-pack', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                if (!res.ok) {
                    const errJson = await res.json().catch(() => ({}));
                    throw new Error(errJson.error || `HTTP ${res.status}`);
                }
                const blob = await res.blob();
                const safeSlug = String(payload.title || 'unlockt_editor_pack').toLowerCase().replace(/[^a-z0-9_-]+/g, '_').slice(0, 40) || 'unlockt';
                triggerBlobDownload(blob, `${safeSlug}_editor_pack.zip`);
                notify('Downloaded Editor Reference ZIP Pack!', 'success');
                return;
            }

            notify('Building standalone Creative Brief (HTML/PDF)...', 'info');
            const res = await fetch('/api/briefs/export-html', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...payload, saveToStudio: true })
            }).then(r => r.json());

            if (!res.success) throw new Error(res.error || 'Brief generation failed');
            if (res.fileUrl) {
                window.open(res.fileUrl, '_blank', 'noopener');
            } else if (res.html) {
                const blob = new Blob([res.html], { type: 'text/html' });
                triggerBlobDownload(blob, `${String(payload.title || 'creative_brief').replace(/[^a-z0-9_-]+/gi, '_')}.html`);
            }
            notify(`Creative Brief ready (${res.itemCount} references)!`, 'success');
        } catch (err) {
            notify(`Export failed: ${err.message}`, 'error');
        }
    }

    function exportCollectionBriefHtml() {
        const col = window.state?.currentOpenCollection;
        const cid = col?.id || 'all';
        const title = col?.name ? `${col.name} — Creative Brief` : 'Unlockt Creative Brief';
        return runBriefExport('html', { collectionId: cid, title });
    }
    window.exportCollectionBriefHtml = exportCollectionBriefHtml;

    function exportCollectionEditorZip() {
        const col = window.state?.currentOpenCollection;
        const cid = col?.id || 'all';
        const title = col?.name ? `${col.name} Editor Pack` : 'Unlockt Editor Pack';
        return runBriefExport('zip', { collectionId: cid, title });
    }
    window.exportCollectionEditorZip = exportCollectionEditorZip;

    function exportSelectedItemsBrief(mode = 'html') {
        const selected = window.state?.selectedItems;
        const ids = selected instanceof Set ? [...selected] : (Array.isArray(selected) ? selected : []);
        if (!ids.length) {
            notify('Select at least 1 item first', 'warning');
            return;
        }
        return runBriefExport(mode, { itemIds: ids, title: `Selected (${ids.length}) Reference Brief` });
    }
    window.exportSelectedItemsBrief = exportSelectedItemsBrief;

    function exportSingleItemBriefHtml(itemId) {
        if (!itemId) return;
        return runBriefExport('html', { itemIds: [String(itemId)], title: `Reference Brief — ${itemId}` });
    }
    window.exportSingleItemBriefHtml = exportSingleItemBriefHtml;

    // ------------------------------------------------------------------------
    // 2. Searchable Hook Bank (AI Viral Lab Sub-Tab)
    // ------------------------------------------------------------------------
    async function loadHookBank(force = false) {
        if (stateHookBank.loaded && !force) {
            renderHookBankGrid();
            return;
        }
        const grid = document.getElementById('aiHookBankGrid');
        if (grid) grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:30px;color:#94a3b8;">⏳ Indexing hooks across vault & AI forensics...</div>';
        try {
            const q = document.getElementById('hookBankSearchInput')?.value?.trim() || '';
            const hookType = document.getElementById('hookBankTypeSelect')?.value || 'all';
            const language = document.getElementById('hookBankLangSelect')?.value || 'all';
            const qs = new URLSearchParams({ q, hookType, language, limit: '90' });
            const res = await fetch(`/api/ai/hook-bank?${qs.toString()}`).then(r => r.json());
            if (!res.success) throw new Error(res.error || 'Failed loading Hook Bank');
            stateHookBank.loaded = true;
            stateHookBank.hooks = res.hooks || [];
            stateHookBank.hookTypes = res.hookTypes || [];

            const typeSel = document.getElementById('hookBankTypeSelect');
            if (typeSel && typeSel.options.length <= 1 && stateHookBank.hookTypes.length > 0) {
                typeSel.innerHTML = '<option value="all">🎯 All Hook Types</option>' +
                    stateHookBank.hookTypes.map(t => `<option value="${esc(t.toLowerCase())}">${esc(t)}</option>`).join('');
            }
            const badge = document.getElementById('aiHooksBankCountBadge');
            if (badge) badge.textContent = String(res.total || stateHookBank.hooks.length);
            renderHookBankGrid();
        } catch (err) {
            if (grid) grid.innerHTML = `<div style="grid-column:1/-1;color:#fca5a5;padding:20px;">Error loading Hook Bank: ${esc(err.message)}</div>`;
        }
    }
    window.loadHookBank = loadHookBank;

    function filterHookBank() {
        clearTimeout(window._hookBankFilterTimer);
        window._hookBankFilterTimer = setTimeout(() => loadHookBank(true), 220);
    }
    window.filterHookBank = filterHookBank;

    function renderHookBankGrid() {
        const grid = document.getElementById('aiHookBankGrid');
        if (!grid) return;
        const list = stateHookBank.hooks || [];
        if (list.length === 0) {
            grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:36px;color:#94a3b8;background:rgba(15,23,42,0.4);border-radius:14px;">No hooks match your current filters.</div>';
            return;
        }
        grid.innerHTML = list.map((h, idx) => `
            <div style="background:rgba(15,23,42,0.75);border:1px solid rgba(168,85,247,0.28);border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:9px;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                    <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                        <img src="${esc(h.thumbnailUrl)}" style="width:36px;height:46px;object-fit:cover;border-radius:6px;background:#020617;cursor:pointer;" onerror="this.style.display='none'" onclick="if(window.openItemFromCacheCenter) openItemFromCacheCenter('${esc(h.id)}')">
                        <div style="min-width:0;">
                            <div style="font-size:12.5px;font-weight:800;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">@${esc(h.username)}</div>
                            <div style="font-size:10.5px;color:#c4b5fd;">${esc(h.hookType)} · ${esc(h.language)}</div>
                        </div>
                    </div>
                    <span style="padding:4px 9px;border-radius:999px;font-size:11px;font-weight:800;background:${h.source === 'forensic' ? 'rgba(236,72,153,0.22)' : 'rgba(56,189,248,0.18)'};color:${h.source === 'forensic' ? '#f9a8d4' : '#7dd3fc'};">🔥 ${h.score}</span>
                </div>
                ${h.verbalHook ? `<div style="font-size:12.5px;color:#f8fafc;background:rgba(255,255,255,0.04);padding:8px 10px;border-radius:8px;line-height:1.4;">"${esc(h.verbalHook)}"</div>` : ''}
                ${h.visualHook ? `<div style="font-size:11.5px;color:#cbd5e1;"><strong style="color:#38bdf8;">Visual:</strong> ${esc(h.visualHook)}</div>` : ''}
                <div style="display:flex;justify-content:space-between;align-items:center;margin-top:auto;padding-top:4px;font-size:11px;color:#94a3b8;">
                    <span>▶ ${fmtNum(h.views)} · ♥ ${fmtNum(h.likes)}</span>
                    <div style="display:flex;gap:6px;">
                        <button type="button" class="voxo-mini-action" style="padding:4px 8px;font-size:11px;" onclick="copyHookBankText(${idx})">📋 Copy</button>
                        <button type="button" class="voxo-mini-action" style="padding:4px 8px;font-size:11px;background:rgba(168,85,247,0.22);color:#e9d5ff;" onclick="if(window.openItemFromCacheCenter) openItemFromCacheCenter('${esc(h.id)}')">▶ Watch</button>
                    </div>
                </div>
            </div>
        `).join('');
    }

    function copyHookBankText(idx) {
        const h = stateHookBank.hooks[idx];
        if (!h) return;
        const txt = [h.verbalHook ? `Opening Line: ${h.verbalHook}` : '', h.visualHook ? `Visual Hook: ${h.visualHook}` : ''].filter(Boolean).join('\n');
        navigator.clipboard?.writeText(txt).catch(() => {});
        notify('Copied hook template to clipboard!', 'success');
    }
    window.copyHookBankText = copyHookBankText;

    // ------------------------------------------------------------------------
    // 3. Analytics: Breakout Viral Outliers & Trending Audio Sound Vault
    // ------------------------------------------------------------------------
    let _outlierMode = 'auto';
    let _outlierOverrideList = null;
    let _outlierScopeKey = '';

    function renderOutliersPanel(list, mode = 'auto') {
        const outBox = document.getElementById('analyticsViralOutliers');
        if (!outBox) return;

        const tabs = [
            { id: 'auto', label: 'Auto' },
            { id: 'creator', label: 'vs Creator' },
            { id: 'niche', label: 'vs Niche' },
            { id: 'global', label: 'vs Archive' }
        ];
        const confLabels = { high: 'High', medium: 'Medium', low: 'Low', very_low: 'Very low' };
        const fmtMult = (v) => (v != null && Number.isFinite(Number(v)) ? `${v}x` : '—');

        const tabsHtml = `
            <div class="an-outlier-tabs" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;align-items:center;">
                ${tabs.map(t => `
                    <button type="button" class="an-outlier-tab ${mode === t.id ? 'active' : ''}" onclick="switchOutlierBaselineMode('${t.id}')">${t.label}</button>
                `).join('')}
            </div>`;

        const rowsHtml = list.length === 0
            ? '<p class="no-data">No outliers match this baseline mode yet — save more posts from the same creator or collection (20+ items with views) to build reliable baselines.</p>'
            : list.map(o => {
                const bType = o.baselineType || (Number(o.creatorSampleCount || 0) >= 2 ? 'creator' : 'global_median');
                const pillCls = bType === 'creator' ? 'creator' : (bType === 'niche' ? 'niche' : 'global');
                const baseLabel = bType === 'creator'
                    ? `vs Creator (${o.creatorSampleCount})`
                    : (bType === 'niche' ? `vs Niche: ${o.nicheName || 'Collection'}` : 'vs Archive median');
                const confKey = o.confidence || (bType === 'creator' ? 'medium' : 'very_low');
                const confLabel = confLabels[confKey] || 'Very low';
                const cM = fmtMult(o.creatorMultiplier);
                const nM = fmtMult(o.nicheMultiplier);
                const gM = fmtMult(o.globalMultiplier ?? (bType === 'global_median' ? o.multiplier : null));
                return `
                <div class="an-media-row">
                    <div style="display:flex;flex-direction:column;gap:3px;align-items:flex-start;flex-shrink:0;">
                        <span class="an-badge-pill ${pillCls}" title="Primary comparison baseline: ${esc(baseLabel)}">${o.multiplier}x · ${esc(baseLabel)}</span>
                        <span class="an-conf-chip ${esc(confKey)}" title="Baseline confidence">${esc(confLabel)}</span>
                    </div>
                    <img class="an-media-thumb" src="${esc(o.thumbnailUrl)}" onerror="this.style.display='none'" data-itemid="${esc(o.id)}" onclick="if(window.openItemFromCacheCenter) openItemFromCacheCenter(this.dataset.itemid)">
                    <div style="flex:1;min-width:0;">
                        <div style="font-size:12px;font-weight:700;color:var(--text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">@${esc(o.username)} · ▶ ${fmtNum(o.views)} <span style="color:var(--text-secondary);font-weight:400;">(base ${fmtNum(o.baselineViews ?? o.creatorAvgViews)})</span></div>
                        <div style="font-size:10.5px;color:var(--text-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Creator ${cM} · Niche ${nM} · Archive ${gM}</div>
                        <div style="font-size:11px;color:var(--text-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(o.caption || '')}</div>
                    </div>
                    <button type="button" class="voxo-mini-action" style="padding:4px 8px;font-size:10.5px;flex-shrink:0;" data-itemid="${esc(o.id)}" onclick="if(window.openItemFromCacheCenter) openItemFromCacheCenter(this.dataset.itemid)">▶</button>
                </div>`;
            }).join('');

        outBox.innerHTML = `${tabsHtml}${rowsHtml}<div style="font-size:10.5px;color:var(--text-secondary);margin-top:6px;opacity:0.85;">ℹ️ Archive-median scores are not true outliers.</div>`;
    }

    async function switchOutlierBaselineMode(mode) {
        _outlierMode = ['auto', 'creator', 'niche', 'global'].includes(mode) ? mode : 'auto';
        const outBox = document.getElementById('analyticsViralOutliers');
        if (!outBox) return;
        const colId = document.getElementById('analyticsCollectionSelect')?.value || 'all';
        try {
            const res = await fetch(`/api/analytics/outliers?mode=${encodeURIComponent(_outlierMode)}&limit=10&collectionId=${encodeURIComponent(colId)}`).then(r => r.json());
            if (res.success && Array.isArray(res.outliers)) {
                _outlierOverrideList = res.outliers;
                renderOutliersPanel(_outlierOverrideList, _outlierMode);
            }
        } catch (err) {
            notify(`Failed to load ${mode} outliers: ${err.message}`, 'error');
        }
    }
    window.switchOutlierBaselineMode = switchOutlierBaselineMode;

    function renderAnalyticsOutliersAndAudio() {
        const an = window.state?.analytics;
        if (!an) return;

        const colId = document.getElementById('analyticsCollectionSelect')?.value || 'all';
        const scopeKey = `${an.totalSaved || 0}:${colId}`;
        if (scopeKey !== _outlierScopeKey) {
            _outlierScopeKey = scopeKey;
            _outlierMode = 'auto';
            _outlierOverrideList = null;
        }

        const outList = Array.isArray(_outlierOverrideList) ? _outlierOverrideList : (an.viralOutliers || []);
        renderOutliersPanel(outList, _outlierMode);

        const audBox = document.getElementById('analyticsTrendingAudio');
        if (audBox) {
            const tracks = an.trendingAudio || [];
            audBox.innerHTML = tracks.length === 0
                ? '<p class="no-data">No audio track metadata indexed in current scope.</p>'
                : tracks.map(t => `
                    <div class="an-media-row" style="justify-content:space-between;">
                        <div style="min-width:0;flex:1;">
                            <div style="font-size:12.5px;font-weight:700;color:var(--text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">🎵 ${esc(t.title)}</div>
                            <div style="font-size:11px;color:var(--text-secondary);">${esc(t.artist || 'Creator Sound')} · <b style="color:var(--ig-pink);">${t.count}</b> saved uses · ${fmtNum(t.avgViews)} avg views</div>
                        </div>
                        ${t.sampleIds && t.sampleIds[0]
                            ? `<button type="button" class="voxo-mini-action" style="padding:4px 9px;font-size:11px;flex-shrink:0;" data-itemid="${esc(t.sampleIds[0])}" onclick="if(window.openItemFromCacheCenter) openItemFromCacheCenter(this.dataset.itemid)">▶ Open</button>`
                            : ''}
                    </div>
                `).join('');
        }
    }
    window.renderAnalyticsOutliersAndAudio = renderAnalyticsOutliersAndAudio;

    // ------------------------------------------------------------------------
    // 4. Visual 64d Indexer, Smart Auto-Organizer, Official IG Import & MCP
    // ------------------------------------------------------------------------
    async function triggerVisualBatchIndex(btn) {
        if (btn) {
            btn.disabled = true;
            btn.textContent = '⏳ Indexing 64d Visuals...';
        }
        try {
            const res = await fetch('/api/embeddings/visual-index', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ limit: 3000 })
            }).then(r => r.json());
            if (!res.success) throw new Error(res.error || 'Visual indexing failed');
            notify(`Visual perceptual indexer started (${res.status?.total || 0} queued thumbnails)!`, 'success');
            setTimeout(() => { if (window.loadToolsVaultHealth) window.loadToolsVaultHealth(true); }, 2500);
        } catch (err) {
            notify(`Visual index error: ${err.message}`, 'error');
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.textContent = '👁️ Index Visuals (64d)';
            }
        }
    }
    window.triggerVisualBatchIndex = triggerVisualBatchIndex;

    async function runAutoOrganize(apply = false, btn = null) {
        const out = document.getElementById('proAutoOrganizeStatus');
        if (btn) btn.disabled = true;
        if (out) out.textContent = apply ? 'Applying AI collection sorting...' : 'Scanning uncategorized saves...';
        try {
            const res = await fetch('/api/vault/auto-organize', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ apply, limit: 40, minScore: 0.24 })
            }).then(r => r.json());
            if (!res.success) throw new Error(res.error || 'Auto-organize failed');
            if (apply) {
                if (out) out.innerHTML = `<span style="color:#6ee7b7;">✅ Sorted ${res.appliedCount} items into matching collections!</span>`;
                notify(`AI organized ${res.appliedCount} uncategorized saves!`, 'success');
            } else {
                const sample = (res.suggestions || []).slice(0, 3).map(s => `@${s.username} → ${s.suggestedCollectionName} (${s.confidence}%)`).join(' · ');
                if (out) {
                    out.innerHTML = res.suggestionCount > 0
                        ? `<span style="color:#d8b4fe;">Found <b>${res.suggestionCount}</b> confident matches. ${esc(sample)}</span>`
                        : '<span style="color:#94a3b8;">No uncategorized items crossed the confidence threshold.</span>';
                }
            }
        } catch (err) {
            if (out) out.innerHTML = `<span style="color:#fca5a5;">${esc(err.message)}</span>`;
        } finally {
            if (btn) btn.disabled = false;
        }
    }
    window.previewAiAutoOrganize = (btn) => runAutoOrganize(false, btn);
    window.applyAiAutoOrganize = (btn) => runAutoOrganize(true, btn);

    async function handleOfficialIgJsonUpload(inputEl) {
        const file = inputEl?.files?.[0];
        if (!file) return;
        const out = document.getElementById('officialIgImportStatus');
        if (out) out.textContent = `Parsing ${file.name}...`;
        try {
            const txt = await file.text();
            const parsedJson = JSON.parse(txt);
            const res = await fetch('/api/import/instagram-official', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ payload: parsedJson })
            }).then(r => r.json());
            if (!res.success) throw new Error(res.error || 'Import failed');
            const summary = `Imported ${res.importedItems} new saves & ${res.importedCollections} folders (${res.skippedDuplicates} already in vault).`;
            if (out) out.innerHTML = `<span style="color:#6ee7b7;">✅ ${esc(summary)}</span>`;
            notify(summary, 'success');
        } catch (err) {
            if (out) out.innerHTML = `<span style="color:#fca5a5;">⚠️ ${esc(err.message)}</span>`;
            notify(`Official import error: ${err.message}`, 'error');
        } finally {
            inputEl.value = '';
        }
    }
    window.handleOfficialIgJsonUpload = handleOfficialIgJsonUpload;

    async function copyMcpConfigSnippet() {
        try {
            const res = await fetch('/api/mcp/config').then(r => r.json());
            if (!res.success) throw new Error('Failed to load MCP config');
            await navigator.clipboard.writeText(JSON.stringify(res.snippet, null, 2));
            const out = document.getElementById('proMcpStatus');
            if (out) out.innerHTML = `<span style="color:#6ee7b7;">✅ Copied ${res.tools?.length || 6}-tool MCP JSON (${esc(res.endpoint)})</span>`;
            notify('Copied Local MCP Server JSON config for Claude / Cursor!', 'success');
        } catch (err) {
            notify(`MCP copy error: ${err.message}`, 'error');
        }
    }
    window.copyMcpConfigSnippet = copyMcpConfigSnippet;

    // ------------------------------------------------------------------------
    // 5. White-Label Agency Profile Modal
    // ------------------------------------------------------------------------
    async function openAgencyProfileModal() {
        const modal = document.getElementById('agencyProfileModal');
        if (!modal) return;
        modal.classList.remove('hidden');
        try {
            const res = await fetch('/api/agency-profile').then(r => r.json());
            if (res.success && res.profile) {
                const p = res.profile;
                const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
                setVal('apAgencyName', p.agencyName);
                setVal('apTagline', p.tagline);
                setVal('apWebsiteUrl', p.websiteUrl);
                setVal('apOfferSummary', p.offerSummary);
                setVal('apStarterPrice', p.starterPrice);
                setVal('apCountryCode', p.defaultCountryCode);
                setVal('apBrandAccent', p.brandAccent || '#ec4899');
            }
        } catch (_) {}
    }
    window.openAgencyProfileModal = openAgencyProfileModal;

    function closeAgencyProfileModal() {
        const modal = document.getElementById('agencyProfileModal');
        if (modal) modal.classList.add('hidden');
    }
    window.closeAgencyProfileModal = closeAgencyProfileModal;

    async function saveAgencyProfileForm() {
        const val = (id) => document.getElementById(id)?.value?.trim() || '';
        const payload = {
            agencyName: val('apAgencyName'),
            tagline: val('apTagline'),
            websiteUrl: val('apWebsiteUrl'),
            offerSummary: val('apOfferSummary'),
            starterPrice: val('apStarterPrice'),
            defaultCountryCode: val('apCountryCode'),
            brandAccent: val('apBrandAccent')
        };
        try {
            const res = await fetch('/api/agency-profile', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            }).then(r => r.json());
            if (!res.success) throw new Error(res.error || 'Save failed');
            notify('Agency white-label profile saved!', 'success');
            closeAgencyProfileModal();
        } catch (err) {
            notify(`Save failed: ${err.message}`, 'error');
        }
    }
    window.saveAgencyProfileForm = saveAgencyProfileForm;
})();
