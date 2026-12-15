/**
 * Unlockt Lead Hunter Studio (v9.3)
 * 3-Mode Prospect Finder + Standalone Saved Fetch Sessions + Save ALL to CRM
 * + Full CRM Lead Cards with 2 Reels & 1 Post Preview + Local Avatar/Thumb Cache.
 */

(function () {
    const state = {
        activeTab: 'snowball',
        activeMoreSubtab: 'niche_geo',
        viewMode: 'cards',
        activeSessionId: 'all',
        sessions: [],
        duplicateSessionsCount: 0,
        poolLeads: [],
        totalPool: 0,
        sessionLeadsCount: 0,
        selectedCount: 0,
        contactableCount: 0,
        busy: false,
        collectionsLoaded: false,
        inspectUsername: '',
        triageIndex: 0,
        triageStats: { kept: 0, deleted: 0, pushed: 0, skipped: 0 },
        undoStack: []
    };

    function esc(v) {
        return String(v == null ? '' : v)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function byId(id) {
        return document.getElementById(id);
    }

    function resolveImgSrc(localUrl, remoteUrl) {
        if (localUrl && String(localUrl).startsWith('/')) return String(localUrl);
        if (!remoteUrl) return '';
        const s = String(remoteUrl).trim();
        if (!s) return '';
        if (s.startsWith('/')) return s;
        if (/^https?:\/\//i.test(s)) return `/api/proxy-image?url=${encodeURIComponent(s)}`;
        return s;
    }

    function fmtNum(n) {
        const v = Number(n || 0);
        if (!v) return '—';
        if (v >= 1000000) return `${(v / 1000000).toFixed(1)}M`;
        if (v >= 1000) return `${(v / 1000).toFixed(1)}K`;
        return String(v);
    }

    function setBanner(htmlMsg, isError = false) {
        const el = byId('lhRunBanner');
        if (!el) return;
        if (!htmlMsg) {
            el.classList.add('hidden');
            el.innerHTML = '';
            return;
        }
        el.classList.remove('hidden');
        el.style.borderColor = isError ? 'rgba(239,68,68,0.55)' : 'rgba(48,209,88,0.45)';
        el.style.background = isError ? 'rgba(127,29,29,0.35)' : 'var(--bg-secondary)';
        el.innerHTML = `<div>${htmlMsg}</div>`;
    }

    function setBusy(isBusy, msg) {
        state.busy = isBusy;
        document.querySelectorAll('.lh-run-btn').forEach(btn => {
            btn.disabled = isBusy;
        });
        if (msg) setBanner(esc(msg));
    }

    function switchLeadsWorkspace(mode = 'crm') {
        const targetMode = mode === 'hunter' ? 'hunter' : 'crm';
        window.__activeLeadsWorkspace = targetMode;

        const crmEl = byId('leadsCrmWorkspace');
        const hunterEl = byId('leadHunterView');
        if (crmEl) crmEl.classList.toggle('hidden', targetMode !== 'crm');
        if (hunterEl) hunterEl.classList.toggle('hidden', targetMode !== 'hunter');

        document.querySelectorAll('.leads-ws-btn[data-leadstab]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.leadstab === targetMode);
        });

        if (targetMode === 'hunter') {
            refreshLeadHunterStatusAndPool();
        } else if (typeof window.loadLeadsStudio === 'function') {
            window.loadLeadsStudio();
        }
    }

    function switchLeadHunterTab(tabId) {
        const normalized = (tabId === 'niche_geo' || tabId === 'clip_visual' || tabId === 'bulk_import' || tabId === 'more')
            ? 'more'
            : (tabId === 'collections' ? 'collections' : 'snowball');
        state.activeTab = normalized;

        document.querySelectorAll('.lh-tab-btn[data-lhtab]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.lhtab === normalized);
        });
        document.querySelectorAll('.lh-panel').forEach(p => {
            p.classList.toggle('active', p.id === `lhPanel_${normalized}`);
        });

        if (tabId === 'niche_geo' || tabId === 'clip_visual' || tabId === 'bulk_import') {
            switchLeadHunterMoreSubtab(tabId);
        }
    }

    function switchLeadHunterMoreSubtab(subId) {
        state.activeMoreSubtab = subId || 'niche_geo';
        document.querySelectorAll('.lh-subtab-btn[data-lhsub]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.lhsub === state.activeMoreSubtab);
        });
        document.querySelectorAll('.lh-subpanel').forEach(p => {
            p.classList.toggle('active', p.id === `lhSubPanel_${state.activeMoreSubtab}`);
        });
    }

    function switchLeadHunterViewMode(mode) {
        state.viewMode = (mode === 'table' || mode === 'triage') ? mode : 'cards';
        const gridEl = byId('lhPoolCardsGrid');
        const tableWrap = byId('lhPoolTableWrap');
        const triageWrap = byId('lhPoolTriageWrap');
        const cardsBtn = byId('lhViewCardsBtn');
        const tableBtn = byId('lhViewTableBtn');
        const triageBtn = byId('lhViewTriageBtn');

        if (gridEl) gridEl.classList.toggle('hidden', state.viewMode !== 'cards');
        if (tableWrap) tableWrap.classList.toggle('hidden', state.viewMode !== 'table');
        if (triageWrap) triageWrap.classList.toggle('hidden', state.viewMode !== 'triage');
        if (cardsBtn) cardsBtn.classList.toggle('active', state.viewMode === 'cards');
        if (tableBtn) tableBtn.classList.toggle('active', state.viewMode === 'table');
        if (triageBtn) triageBtn.classList.toggle('active', state.viewMode === 'triage');
        if (state.viewMode === 'triage') renderTriageStage();
    }

    function switchLeadHunterSession(sessionId) {
        state.activeSessionId = sessionId || 'all';
        refreshLeadHunterStatusAndPool();
    }

    function renderSessionsBar() {
        const pillsWrap = byId('lhSessionsPills');
        const saveSessBtn = byId('lhSaveSessionBtn');
        const renameBtn = byId('lhRenameSessBtn');
        const deleteBtn = byId('lhDeleteSessBtn');
        const mergeBtn = byId('lhMergeDupSessBtn');
        if (!pillsWrap) return;

        if (mergeBtn) {
            const dupCnt = Number(state.duplicateSessionsCount || 0);
            mergeBtn.classList.toggle('hidden', dupCnt === 0);
            if (dupCnt > 0) mergeBtn.textContent = `🧹 Merge Dupes (${dupCnt})`;
        }

        const isSpecific = state.activeSessionId && state.activeSessionId !== 'all'
            && state.sessions.some(s => s.id === state.activeSessionId);
        if (!isSpecific) state.activeSessionId = 'all';

        if (renameBtn) renameBtn.classList.toggle('hidden', !isSpecific);
        if (deleteBtn) deleteBtn.classList.toggle('hidden', !isSpecific);
        if (saveSessBtn) {
            saveSessBtn.textContent = isSpecific ? `💾 Save Session (${state.sessionLeadsCount})` : '💾 Save Session';
            saveSessBtn.classList.toggle('hidden', !isSpecific);
        }

        const pills = [
            `<button type="button" class="lh-session-pill ${state.activeSessionId === 'all' ? 'active' : ''}" data-sid="all" onclick="switchLeadHunterSession(this.dataset.sid)">🌐 All Sessions (${state.totalPool})</button>`
        ];
        for (const s of (state.sessions || [])) {
            const activeCls = state.activeSessionId === s.id ? 'active' : '';
            pills.push(`<button type="button" class="lh-session-pill ${activeCls}" data-sid="${esc(s.id)}" onclick="switchLeadHunterSession(this.dataset.sid)" title="${esc(s.querySummary || s.title)}">${esc(s.title)}</button>`);
        }
        pillsWrap.innerHTML = pills.join('');
    }

    async function loadCollectionsDropdown() {
        const select = byId('lhMineCollectionSelect');
        if (!select) return;
        try {
            const resp = await fetch('/api/collections');
            if (!resp.ok) return;
            const data = await resp.json();
            const cols = Array.isArray(data.instagramCollections)
                ? data.instagramCollections
                : (Array.isArray(data.collections) ? data.collections : []);
            const sorted = cols
                .filter(c => c && c.name && c.type !== 'smart')
                .sort((a, b) => (b.count || 0) - (a.count || 0));
            const opts = ['<option value="">-- Match by Keyword or Pick Collection --</option>'];
            for (const c of sorted) {
                opts.push(`<option value="${esc(c.id)}">${esc(c.name)} (${Number(c.count || 0)})</option>`);
            }
            select.innerHTML = opts.join('');
            state.collectionsLoaded = true;
        } catch (_) {}
    }

    function getTierBounds(tierVal) {
        if (tierVal === 'micro') return { minFollowers: 0, maxFollowers: 2000 };
        if (tierVal === 'boutique') return { minFollowers: 2000, maxFollowers: 20000 };
        if (tierVal === 'mid') return { minFollowers: 20000, maxFollowers: 100000 };
        return { minFollowers: 0, maxFollowers: 0 };
    }

    async function refreshLeadHunterStatusAndPool() {
        if (!state.collectionsLoaded) {
            loadCollectionsDropdown();
        }
        try {
            const q = byId('lhPoolSearch')?.value || '';
            const country = byId('lhPoolCountryFilter')?.value || 'ALL';
            const engine = byId('lhPoolEngineFilter')?.value || 'all';
            const tierBounds = getTierBounds(byId('lhPoolTierFilter')?.value || 'all');
            const hasContact = Boolean(byId('lhPoolContactOnly')?.checked);
            const selectedOnly = Boolean(byId('lhPoolSelectedOnly')?.checked);
            const hideInCrm = Boolean(byId('lhPoolHideCrm')?.checked);
            const sortBy = byId('lhPoolSortSelect')?.value || 'fit';
            const mediaFilter = byId('lhPoolMediaFilter')?.value || 'all';

            const qs = new URLSearchParams({
                sessionId: state.activeSessionId || 'all',
                search: q,
                country,
                sourceEngine: engine,
                minFollowers: String(tierBounds.minFollowers),
                maxFollowers: String(tierBounds.maxFollowers),
                hasContact: hasContact ? '1' : '0',
                selectedOnly: selectedOnly ? '1' : '0',
                hideInCrm: hideInCrm ? '1' : '0',
                sortBy,
                mediaFilter
            });

            const [statusRes, poolRes] = await Promise.all([
                fetch('/api/lead-hunter/status').then(r => r.json()).catch(() => ({})),
                fetch(`/api/lead-hunter/pool?${qs.toString()}`).then(r => r.json()).catch(() => ({}))
            ]);

            if (poolRes && poolRes.success) {
                state.poolLeads = poolRes.leads || [];
                state.sessions = poolRes.sessions || [];
                state.duplicateSessionsCount = Number(poolRes.duplicateSessionsCount || 0);
                state.totalPool = poolRes.totalPool || 0;
                state.sessionLeadsCount = poolRes.sessionLeadsCount || state.poolLeads.length;
                state.selectedCount = poolRes.selectedCount || 0;
                state.contactableCount = poolRes.contactableCount || 0;
            }

            if (byId('lhKpiPool')) byId('lhKpiPool').textContent = String(state.totalPool);
            if (byId('lhKpiSelected')) byId('lhKpiSelected').textContent = String(state.selectedCount);
            if (byId('lhKpiContactable')) byId('lhKpiContactable').textContent = String(state.contactableCount);
            if (byId('lhKpiClip')) byId('lhKpiClip').textContent = statusRes.clipIndexedCount ? Number(statusRes.clipIndexedCount).toLocaleString() : '0';

            const navBadge = byId('lhNavBadge');
            if (navBadge) {
                navBadge.textContent = state.totalPool > 0 ? String(state.totalPool) : 'NEW';
            }

            const countEl = byId('lhPoolVisibleCount');
            if (countEl) {
                countEl.textContent = `${state.poolLeads.length} shown (${state.selectedCount} selected) • ${state.totalPool} total across ${state.sessions.length} session(s)`;
            }

            renderSessionsBar();
            renderPoolCards();
            renderPoolTable();
            if (state.viewMode === 'triage') renderTriageStage();
        } catch (err) {
            console.warn('Lead Hunter refresh error:', err);
        }
    }

    function getSourceBadgeHtml(l) {
        if (l.leadSource === 'caption_mention') return '<span class="voxo-source-pill">🏷️ @Tagged</span>';
        if (l.sourceEngine === 'suggest_snowball') return '<span class="voxo-source-pill">❄️ Similar</span>';
        if (l.sourceEngine === 'collection_miner') return '<span class="voxo-source-pill">📁 Saved</span>';
        if (l.sourceEngine === 'clip_visual') return '<span class="voxo-source-pill">🎨 CLIP</span>';
        if (l.sourceEngine === 'bulk_import') return '<span class="voxo-source-pill">📋 Imported</span>';
        return '<span class="voxo-source-pill">🌍 Found</span>';
    }

    function formatMediaTypeBadge(m) {
        if (!m) return '📷 POST';
        if (m.mediaType === 'reel') return '▶ REEL';
        if (m.mediaType === 'carousel') {
            const cnt = Number(m.slideCount || 0);
            return cnt > 1 ? `🖼️ ${cnt} SLIDES` : '🖼️ CAROUSEL';
        }
        return '📷 POST';
    }

    function renderCardMediaStrip(l, extraTileClass = '') {
        const list = Array.isArray(l.sampleMedia) && l.sampleMedia.length
            ? l.sampleMedia.slice(0, 3)
            : (Array.isArray(l.sampleItems) ? l.sampleItems.slice(0, 3).map(s => ({
                id: s.id,
                shortcode: s.shortcode || s.id,
                mediaType: s.mediaType === 'reel' ? 'reel' : (s.mediaType === 'carousel' ? 'carousel' : 'post'),
                localThumbUrl: s.thumbUrl,
                thumbUrl: s.thumbUrl,
                views: 0,
                likes: 0
            })) : []);

        if (!list.length) return '';

        const tiles = list.map((m, idx) => {
            const imgSrc = resolveImgSrc(m.localThumbUrl, m.thumbUrl);
            const badge = formatMediaTypeBadge(m);
            const stat = m.mediaType === 'reel' && m.views > 0
                ? `${fmtNum(m.views)} views`
                : (m.likes > 0 ? `♥ ${fmtNum(m.likes)}` : (m.mediaType === 'reel' ? 'Reel' : (m.mediaType === 'carousel' ? 'Carousel' : 'Post')));
            return `
                <div class="lh-media-tile ${extraTileClass}" data-user="${esc(l.username)}" data-idx="${idx}" onclick="lhOpenMediaPreview(this.dataset.user, Number(this.dataset.idx))" title="Click to preview ${esc(badge)}">
                    ${imgSrc ? `<img src="${esc(imgSrc)}" alt="${esc(badge)}" loading="lazy" onerror="this.onerror=null;this.style.display='none';">` : ''}
                    <span class="lh-media-type-badge">${esc(badge)}</span>
                    <span class="lh-media-stats">${esc(stat)}</span>
                </div>`;
        });
        return `<div class="lh-media-strip">${tiles.join('')}</div>`;
    }

    function renderPoolCards() {
        const container = byId('lhPoolCardsGrid');
        if (!container) return;

        const leads = state.poolLeads || [];
        if (!leads.length) {
            container.innerHTML = `
                <div style="grid-column:1/-1;text-align:center;padding:36px 18px;border:1px dashed rgba(148,163,184,0.28);border-radius:14px;color:#94a3b8;">
                    No prospects in this view — run a search above or switch sessions.
                </div>`;
            return;
        }

        const cards = leads.slice(0, 120).map((l) => {
            const u = l.username || '';
            const fit = Number(l.fitScore || 0);
            const fallbackThumb = l.sampleMedia && l.sampleMedia[0] && (l.sampleMedia[0].localThumbUrl || l.sampleMedia[0].thumbUrl);
            const avatarSrc = resolveImgSrc(l.localAvatarUrl, l.avatarUrl || fallbackThumb || '');
            const initials = esc((u.slice(0, 2) || 'LH').toUpperCase());
            const avatarHtml = avatarSrc
                ? `<img class="lh-avatar-circle" src="${esc(avatarSrc)}" alt="@${esc(u)}" loading="lazy" onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='flex';"><div class="lh-avatar-initials" style="display:none;">${initials}</div>`
                : `<div class="lh-avatar-initials">${initials}</div>`;

            const waNum = String(l.whatsapp || l.phone || '').replace(/\D/g, '');
            const waText = l.aiPitch ? `?text=${encodeURIComponent(String(l.aiPitch).slice(0, 420))}` : '';
            const contactsHtml = [
                waNum.length >= 8 ? `<a href="https://wa.me/${esc(waNum)}${waText}" target="_blank" class="voxo-contact-chip wa" title="Open WhatsApp with Pitch">📞 ${esc(l.whatsapp || l.phone)}</a>` : (l.phone ? `<span class="voxo-contact-chip">📞 ${esc(l.phone)}</span>` : ''),
                l.email ? `<a href="mailto:${esc(l.email)}" class="voxo-contact-chip mail" title="Send Email">✉️ ${esc(l.email)}</a>` : '',
                l.website ? `<a href="${esc(l.website)}" target="_blank" class="voxo-contact-chip web" title="Visit Website">🌐 ${esc(l.website.replace(/^https?:\/\/(www\.)?/, '').slice(0, 24))}</a>` : ''
            ].filter(Boolean).join('');

            return `
                <div class="voxo-lead-card ${l.selected ? 'selected' : ''}">
                    <button type="button" class="lh-card-quick-x" data-user="${esc(u)}" onclick="lhDeleteSingle(this.dataset.user)" title="Quick remove @${esc(u)} (with Undo)">✕</button>
                    <div class="voxo-lead-top">
                        <input type="checkbox" ${l.selected ? 'checked' : ''} data-user="${esc(u)}" onchange="lhToggleOne(this.dataset.user, this.checked)" style="cursor:pointer;width:15px;height:15px;accent-color:#10b981;">
                        <div class="voxo-lead-logo-wrap" data-user="${esc(u)}" onclick="lhOpenInspectModal(this.dataset.user)" style="cursor:pointer;">
                            ${avatarHtml}
                        </div>
                        <div class="voxo-lead-title-col">
                            <div class="voxo-lead-name-row">
                                <span class="voxo-lead-fullname" title="${esc(l.fullName || u)}">${esc(l.fullName || u)}</span>
                                ${l.isVerified ? '<span title="Verified" style="color:#38bdf8;font-size:13px;">✓</span>' : ''}
                            </div>
                            <div style="display:flex;align-items:center;gap:6px;margin-top:2px;flex-wrap:wrap;">
                                <a href="https://instagram.com/${esc(u)}" target="_blank" class="voxo-lead-handle">@${esc(u)} ↗</a>
                                ${l.inCrm ? '<span class="voxo-status-badge" style="background:rgba(16,185,129,0.2);color:#6ee7b7;">In CRM</span>' : '<span class="voxo-status-badge" style="background:rgba(99,102,241,0.2);color:#c7d2fe;">Staged</span>'}
                            </div>
                        </div>
                        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;">
                            <span class="voxo-score-badge" title="VOXO AI Lead Fit Score">${fit}% Fit</span>
                            <button type="button" data-user="${esc(u)}" onclick="lhToggleStar(this.dataset.user)" style="background:none;border:none;cursor:pointer;font-size:15px;" title="Star Prospect">${l.isStarred ? '⭐' : '☆'}</button>
                        </div>
                    </div>

                    <div class="voxo-lead-niche-row">
                        <span class="voxo-niche-pill">${esc(l.categoryName || (l.brandType === 'brand' ? '🛍️ Brand' : '✨ Creator'))}</span>
                        ${getSourceBadgeHtml(l)}
                        ${l.countryCode && l.countryCode !== 'GLOBAL' ? `<span class="voxo-city-pill">📍 ${esc(l.countryCode)} • ${esc((l.language || 'en').toUpperCase())}</span>` : ''}
                        ${l.city ? `<span class="voxo-city-pill">${esc(l.city.slice(0, 22))}</span>` : ''}
                        ${l.storePlatform ? `<span class="voxo-platform-pill">🛒 ${esc(l.storePlatform)}</span>` : ''}
                        ${Number(l.activeAdsCount || 0) > 0 ? `<span class="voxo-city-pill" style="background:rgba(16,185,129,0.18);color:#6ee7b7;">📢 ${l.activeAdsCount} Ads</span>` : ''}
                    </div>

                    ${l.bio ? `<p style="font-size:11.5px;color:#cbd5e1;line-height:1.4;margin:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">${esc(l.bio)}</p>` : `<p style="font-size:11px;color:#64748b;margin:0;">${esc(l.discoveredFrom || 'Discovered prospect')}</p>`}

                    <div class="voxo-lead-metrics">
                        <div class="voxo-m-box">
                            <strong>${fmtNum(l.followers)}</strong>
                            <span>Followers</span>
                        </div>
                        <div class="voxo-m-box">
                            <strong>${fmtNum(l.postsCount)}</strong>
                            <span>Posts</span>
                        </div>
                        <div class="voxo-m-box">
                            <strong>${l.avgViews > 0 ? fmtNum(l.avgViews) : fmtNum(l.following)}</strong>
                            <span>${l.avgViews > 0 ? 'Avg Views' : 'Following'}</span>
                        </div>
                        <div class="voxo-m-box">
                            <strong>${l.avgLikes > 0 ? fmtNum(l.avgLikes) : (l.savedHits ? l.savedHits : `${fit}%`)}</strong>
                            <span>${l.avgLikes > 0 ? 'Avg Likes' : (l.savedHits ? 'Saved Hits' : 'Fit Score')}</span>
                        </div>
                    </div>

                    ${contactsHtml ? `<div class="voxo-contacts-strip">${contactsHtml}</div>` : '<div style="font-size:11px;color:#64748b;">No direct contact yet — click <b>⚡ Enrich</b> to crawl bio &amp; site</div>'}

                    ${renderCardMediaStrip(l)}

                    <div class="voxo-lead-actions">
                        <button type="button" class="voxo-card-btn dm" data-user="${esc(u)}" onclick="lhQuickDm(this.dataset.user)" title="Copy Personalized VOXO Pitch &amp; Open Instagram">💬 Pitch DM</button>
                        ${waNum.length >= 8 ? `<a class="voxo-card-btn" href="https://wa.me/${esc(waNum)}${waText}" target="_blank" style="background:rgba(16,185,129,0.16);color:#34d399;border-color:rgba(16,185,129,0.35);text-decoration:none;" title="Open WhatsApp with Pitch">📱 WhatsApp</a>` : ''}
                        <button type="button" class="voxo-card-btn" data-user="${esc(u)}" onclick="lhSnowballFromRow(this.dataset.user)" title="Pull Instagram Suggested Accounts similar to this brand">❄️ Similar</button>
                        <button type="button" class="voxo-card-btn" data-user="${esc(u)}" onclick="lhEnrichSingle(this.dataset.user)" title="Fetch 2 Reels + 1 Post, Bio, Email &amp; Website">⚡ Enrich</button>
                        <button type="button" class="voxo-card-btn" data-user="${esc(u)}" onclick="lhOpenInspectModal(this.dataset.user)" title="Edit Contacts, Notes &amp; Pitch">🔍 Dossier</button>
                        <button type="button" class="voxo-card-btn" data-user="${esc(u)}" onclick="lhPushSingleToCrm(this.dataset.user)" title="Save this brand into Brand Leads CRM" style="color:${l.inCrm ? '#6ee7b7' : '#a5b4fc'};">${l.inCrm ? '✅ CRM' : '➕ CRM'}</button>
                        <button type="button" class="voxo-card-btn" data-user="${esc(u)}" onclick="lhDeleteSingle(this.dataset.user)" title="Remove from Hunter Pool" style="color:#f87171;flex:0 0 36px;">🗑️</button>
                    </div>
                </div>`;
        });
        container.innerHTML = cards.join('');
    }

    function renderPoolTable() {
        const tbody = byId('lhPoolTableBody');
        if (!tbody) return;

        const leads = state.poolLeads || [];
        if (!leads.length) {
            tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:28px;color:#94a3b8;">No staged prospects match right now.</td></tr>';
            return;
        }

        const rows = leads.slice(0, 200).map((l) => {
            const u = l.username || '';
            const fit = Number(l.fitScore || 0);
            const fitCls = fit >= 78 ? 'high' : (fit >= 58 ? 'mid' : 'low');

            const contactLines = [];
            if (l.email) contactLines.push(`<div><strong>Email:</strong> <a class="lh-handle-link" href="mailto:${esc(l.email)}">${esc(l.email)}</a></div>`);
            if (l.whatsapp) {
                const waDigits = String(l.whatsapp).replace(/\D/g, '');
                const waText = l.aiPitch ? `?text=${encodeURIComponent(String(l.aiPitch).slice(0, 400))}` : '';
                contactLines.push(`<div><strong>WA:</strong> <a class="lh-handle-link" href="https://wa.me/${esc(waDigits)}${waText}" target="_blank">${esc(l.whatsapp)}</a></div>`);
            } else if (l.phone) {
                contactLines.push(`<div><strong>Tel:</strong> ${esc(l.phone)}</div>`);
            }
            if (l.website) contactLines.push(`<div><strong>Web:</strong> <a class="lh-handle-link" href="${esc(l.website)}" target="_blank">${esc(l.website.replace(/^https?:\/\/(www\.)?/, '').slice(0, 32))}</a></div>`);

            const mediaCount = Array.isArray(l.sampleMedia) ? l.sampleMedia.length : 0;
            return `
                <tr>
                    <td style="text-align:center;">
                        <input type="checkbox" ${l.selected ? 'checked' : ''} data-user="${esc(u)}" onchange="lhToggleOne(this.dataset.user, this.checked)">
                    </td>
                    <td>
                        <a class="lh-handle-link" href="https://instagram.com/${esc(u)}" target="_blank">@${esc(u)}</a>
                        <div style="font-size:11px;color:#cbd5e1;">${esc(l.fullName || '')}</div>
                        ${l.categoryName ? `<div style="font-size:10px;color:#94a3b8;">${esc(l.categoryName)} • ${mediaCount} media</div>` : ''}
                    </td>
                    <td style="white-space:nowrap;">${fmtNum(l.followers)}</td>
                    <td><span class="lh-fit-pill ${fitCls}">${fit}</span></td>
                    <td style="min-width:170px;">${contactLines.join('') || '<span style="color:#64748b;">—</span>'}</td>
                    <td style="max-width:180px;font-size:11px;color:#cbd5e1;">${esc(l.discoveredFrom || l.sourceEngine || '')}</td>
                    <td style="max-width:240px;font-size:11px;color:#cbd5e1;">${esc((l.aiPitch || '').slice(0, 120))}</td>
                    <td style="white-space:nowrap;">
                        <button type="button" class="lh-btn-secondary" style="padding:4px 7px;font-size:11px;" data-user="${esc(u)}" onclick="lhOpenInspectModal(this.dataset.user)">Dossier</button>
                        <button type="button" class="lh-btn-secondary" style="padding:4px 7px;font-size:11px;" data-user="${esc(u)}" onclick="lhSnowballFromRow(this.dataset.user)">❄️</button>
                        <button type="button" class="lh-btn-secondary" style="padding:4px 7px;font-size:11px;" data-user="${esc(u)}" onclick="lhEnrichSingle(this.dataset.user)">Enrich</button>
                        <button type="button" class="lh-btn-secondary" style="padding:4px 7px;font-size:11px;color:#fca5a5;" data-user="${esc(u)}" onclick="lhDeleteSingle(this.dataset.user)" title="Remove with Undo">🗑️</button>
                    </td>
                </tr>`;
        });
        tbody.innerHTML = rows.join('');
    }

    function applyLeadHunterPreset(preset) {
        if (preset === 'uk_micro') {
            switchLeadHunterTab('snowball');
            if (byId('lhSnowballSeed')) byId('lhSnowballSeed').value = byId('lhSnowballSeed').value || 'mak_swimwear';
            if (byId('lhSnowballMinF')) byId('lhSnowballMinF').value = '0';
            if (byId('lhSnowballMaxF')) byId('lhSnowballMaxF').value = '5000';
            if (byId('lhSnowballCountry')) byId('lhSnowballCountry').value = 'ALL';
            if (byId('lhSnowballTargetCount')) byId('lhSnowballTargetCount').value = '12';
            if (byId('lhSnowballDepth')) byId('lhSnowballDepth').value = '1';
            setBanner('Preset loaded: Seed set with <5,000 followers & 12 Full Leads target (2 Reels + 1 Post + CRM data). Click <b>Find Similar Brands</b>.');
        } else if (preset === 'russian_vault') {
            switchLeadHunterTab('collections');
            if (byId('lhMineKeywords')) byId('lhMineKeywords').value = 'russian, models, bikini, brands';
            if (byId('lhMineCountry')) byId('lhMineCountry').value = 'RU';
            if (byId('lhMineBrandType')) byId('lhMineBrandType').value = 'all';
            runCollectionMiner();
        } else if (preset === 'models_tags') {
            switchLeadHunterTab('collections');
            if (byId('lhMineKeywords')) byId('lhMineKeywords').value = 'models, hot, dance, brands';
            if (byId('lhMineCountry')) byId('lhMineCountry').value = 'ALL';
            if (byId('lhMineBrandType')) byId('lhMineBrandType').value = 'tagged_brands';
            runCollectionMiner();
        } else if (preset === 'uk_geo') {
            switchLeadHunterTab('niche_geo');
            if (byId('lhGeoQuery')) byId('lhGeoQuery').value = 'independent swimwear brand';
            if (byId('lhGeoCountry')) byId('lhGeoCountry').value = 'GB';
            if (byId('lhGeoMaxF')) byId('lhGeoMaxF').value = '5000';
            setBanner('Preset loaded: Ready to search UK niche brands. Click <b>Search Brands</b>.');
        }
    }

    async function runSnowballHunter() {
        const seedUsername = byId('lhSnowballSeed')?.value?.trim() || '';
        if (!seedUsername) return setBanner('Enter a seed Instagram @username first.', true);
        const targetCount = Number(byId('lhSnowballTargetCount')?.value || 12);
        setBusy(true, `Pulling Suggested Accounts around @${seedUsername.replace(/^@+/, '')} & fetching up to ${targetCount} full profiles + 2 Reels/1 Post...`);
        try {
            const resp = await fetch('/api/lead-hunter/snowball', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    seedUsername,
                    minFollowers: Number(byId('lhSnowballMinF')?.value || 0),
                    maxFollowers: Number(byId('lhSnowballMaxF')?.value || 0),
                    countryFilter: byId('lhSnowballCountry')?.value || 'ALL',
                    depth: Number(byId('lhSnowballDepth')?.value || 1),
                    targetCount,
                    useMonid: true,
                    strictFollowerFilter: Boolean(byId('lhSnowballStrictF')?.checked),
                    excludeMegaBrands: byId('lhSnowballExcludeMega')?.checked !== false,
                    voxoOffer: byId('lhVoxoOfferSelect')?.value || 'ai_lookbook'
                })
            });
            const data = await resp.json();
            if (!resp.ok || !data.success) {
                return setBanner(esc(data.error || 'Snowball failed.'), true);
            }
            if (data.sessionId) state.activeSessionId = data.sessionId;
            const sessNote = data.mergedIntoExistingSession ? 'Updated existing session' : 'Saved new session';
            setBanner(`${sessNote}: discovered ${data.rawDiscoveredCount}, scanned ${data.scannedCount || data.enrichedCount}, matched <b>${data.matchedCount} full profiles</b> with cached avatars, Reels &amp; Posts.`);
            await refreshLeadHunterStatusAndPool();
        } catch (err) {
            setBanner(`Snowball error: ${esc(err.message)}`, true);
        } finally {
            setBusy(false);
        }
    }

    function lhSnowballFromRow(username) {
        if (!username) return;
        switchLeadHunterTab('snowball');
        if (byId('lhSnowballSeed')) byId('lhSnowballSeed').value = username;
        runSnowballHunter();
    }

    async function runCollectionMiner() {
        const colId = byId('lhMineCollectionSelect')?.value || '';
        const colQuery = byId('lhMineKeywords')?.value?.trim() || '';
        setBusy(true, 'Mining saved vault collections and @tag mentions locally...');
        try {
            const resp = await fetch('/api/lead-hunter/mine-collections', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    collectionIds: colId ? [colId] : [],
                    collectionQuery: colQuery,
                    countryFilter: byId('lhMineCountry')?.value || 'ALL',
                    brandTypeFilter: byId('lhMineBrandType')?.value || 'all',
                    extractOwners: byId('lhMineOwners')?.checked !== false,
                    extractCaptionMentions: byId('lhMineMentions')?.checked !== false,
                    excludeMegaBrands: byId('lhMineExcludeMega')?.checked !== false,
                    enrichTopN: Number(byId('lhMineEnrichTopN')?.value || 0),
                    limit: Number(byId('lhMineLimit')?.value || 100),
                    voxoOffer: byId('lhVoxoOfferSelect')?.value || 'ai_lookbook'
                })
            });
            const data = await resp.json();
            if (!resp.ok || !data.success) {
                return setBanner(esc(data.error || 'Collection mining failed.'), true);
            }
            if (data.sessionId) state.activeSessionId = data.sessionId;
            setBanner(`Saved new session: scanned ${data.matchedItemsCount} items -> extracted <b>${data.uniqueAccountsCount} accounts</b> (${data.addedCount} new).`);
            await refreshLeadHunterStatusAndPool();
        } catch (err) {
            setBanner(`Miner error: ${esc(err.message)}`, true);
        } finally {
            setBusy(false);
        }
    }

    async function runNicheGeoFinder() {
        const nicheQuery = byId('lhGeoQuery')?.value?.trim() || '';
        if (!nicheQuery) return setBanner('Enter a niche keyword (e.g., "independent swimwear brand").', true);
        setBusy(true, `Searching ${byId('lhGeoCountry')?.value || 'GB'} brands for "${nicheQuery}"...`);
        try {
            const resp = await fetch('/api/lead-hunter/niche-geo', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    nicheQuery,
                    country: byId('lhGeoCountry')?.value || 'GB',
                    minFollowers: Number(byId('lhGeoMinF')?.value || 0),
                    maxFollowers: Number(byId('lhGeoMaxF')?.value || 0),
                    usePaidSearch: Boolean(byId('lhGeoPaidSearch')?.checked),
                    excludeMegaBrands: byId('lhGeoExcludeMega')?.checked !== false,
                    voxoOffer: byId('lhVoxoOfferSelect')?.value || 'ai_lookbook'
                })
            });
            const data = await resp.json();
            if (!resp.ok || !data.success) {
                return setBanner(esc(data.error || 'Niche + Geo search failed.'), true);
            }
            if (data.sessionId) state.activeSessionId = data.sessionId;
            setBanner(`Saved new session: matched ${data.matchedCount} prospects, enriched ${data.enrichedCount}.`);
            await refreshLeadHunterStatusAndPool();
        } catch (err) {
            setBanner(`Geo Finder error: ${esc(err.message)}`, true);
        } finally {
            setBusy(false);
        }
    }

    async function runClipLookalikeHunter() {
        const queryText = byId('lhClipQuery')?.value?.trim() || '';
        const seedItemId = byId('lhClipItemId')?.value?.trim() || '';
        if (!queryText && !seedItemId) return setBanner('Enter a visual style query or saved item ID.', true);
        setBusy(true, 'Scanning 15.7K CLIP vectors for visually matching brands & creators...');
        try {
            const resp = await fetch('/api/lead-hunter/clip-visual', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    queryText,
                    seedItemId,
                    topK: Number(byId('lhClipTopK')?.value || 90),
                    excludeMegaBrands: byId('lhClipExcludeMega')?.checked !== false,
                    voxoOffer: byId('lhVoxoOfferSelect')?.value || 'ai_lookbook'
                })
            });
            const data = await resp.json();
            if (!resp.ok || !data.success) {
                return setBanner(esc(data.error || 'CLIP visual lookalike search failed.'), true);
            }
            if (data.sessionId) state.activeSessionId = data.sessionId;
            setBanner(`Saved new session from ${data.scannedVectorsCount} top vectors -> ${data.addedCount} new + ${data.updatedCount} updated.`);
            await refreshLeadHunterStatusAndPool();
        } catch (err) {
            setBanner(`CLIP Hunter error: ${esc(err.message)}`, true);
        } finally {
            setBusy(false);
        }
    }

    async function runBulkSeedImport() {
        const rawText = byId('lhBulkRawInput')?.value?.trim() || '';
        if (!rawText) return setBanner('Paste Instagram handles or profile URLs first.', true);
        setBusy(true, 'Importing handles & fetching full profiles + 2 Reels/1 Post...');
        try {
            const resp = await fetch('/api/lead-hunter/import-bulk', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    rawText,
                    countryHint: byId('lhBulkCountry')?.value || 'GLOBAL',
                    enrichTopN: Number(byId('lhBulkEnrichTopN')?.value || 10),
                    excludeMegaBrands: byId('lhBulkExcludeMega')?.checked !== false,
                    voxoOffer: byId('lhVoxoOfferSelect')?.value || 'ai_lookbook'
                })
            });
            const data = await resp.json();
            if (!resp.ok || !data.success) {
                return setBanner(esc(data.error || 'Bulk import failed.'), true);
            }
            if (data.sessionId) state.activeSessionId = data.sessionId;
            setBanner(`Saved new session: imported ${data.importedCount} accounts, enriched ${data.enrichedCount}.`);
            await refreshLeadHunterStatusAndPool();
        } catch (err) {
            setBanner(`Bulk import error: ${esc(err.message)}`, true);
        } finally {
            setBusy(false);
        }
    }

    async function runDeepEnrich(usernamesOverride) {
        const chosen = Array.isArray(usernamesOverride) && usernamesOverride.length
            ? usernamesOverride
            : (state.poolLeads || []).filter(l => l.selected).map(l => l.username).slice(0, 15);
        if (!chosen.length) return setBanner('Select prospects first (tick checkboxes on cards) or click ⚡ Enrich on any card.', true);
        setBusy(true, `Fetching full CRM info, cached avatar, 2 Reels + 1 Post & website contacts for ${chosen.length} prospect(s)...`);
        try {
            const resp = await fetch('/api/lead-hunter/enrich', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    usernames: chosen,
                    checkWebsite: true,
                    checkMetaAds: Boolean(byId('lhEnrichMetaAds')?.checked),
                    checkShopify: Boolean(byId('lhEnrichShopify')?.checked)
                })
            });
            const data = await resp.json();
            if (!resp.ok || !data.success) {
                return setBanner(esc(data.error || 'Deep enrich failed.'), true);
            }
            setBanner(`Enriched ${data.enrichedCount} prospect(s) with full CRM metrics, 2 Reels + 1 Post & cached avatars.`);
            await refreshLeadHunterStatusAndPool();
        } catch (err) {
            setBanner(`Enrich error: ${esc(err.message)}`, true);
        } finally {
            setBusy(false);
        }
    }

    function lhOpenMediaPreview(username, idx) {
        const lead = (state.poolLeads || []).find(l => l.username === username);
        const modal = byId('lhMediaPreviewModal');
        if (!lead || !modal) return;
        const list = Array.isArray(lead.sampleMedia) && lead.sampleMedia.length ? lead.sampleMedia : (lead.sampleItems || []);
        const m = list[idx];
        if (!m) return;

        const stageEl = byId('lhMediaStage');
        const statsEl = byId('lhMediaStats');
        const capEl = byId('lhMediaCaption');
        const titleEl = byId('lhMediaModalTitle');
        const openBtn = byId('lhMediaOpenIgBtn');

        const isReel = m.mediaType === 'reel' || Boolean(m.videoUrl);
        const isCarousel = m.mediaType === 'carousel';
        if (titleEl) titleEl.textContent = `${isReel ? '🎬 Reel' : (isCarousel ? '🖼️ Carousel' : '📷 Post')} by @${username}`;

        const posterSrc = resolveImgSrc(m.localThumbUrl, m.thumbUrl);
        if (stageEl) {
            if (isReel && m.videoUrl) {
                const proxiedVid = `/api/proxy-video?url=${encodeURIComponent(m.videoUrl)}`;
                stageEl.innerHTML = `<video src="${esc(proxiedVid)}" poster="${esc(posterSrc)}" controls autoplay playsinline style="max-height:440px;max-width:100%;border-radius:10px;"></video>`;
            } else if (posterSrc) {
                stageEl.innerHTML = `<img src="${esc(posterSrc)}" alt="Post preview" style="max-height:440px;max-width:100%;object-fit:contain;border-radius:10px;">`;
            } else {
                stageEl.innerHTML = '<div style="padding:36px;color:var(--text-secondary);">Preview image unavailable offline — click Open on Instagram.</div>';
            }
        }
        if (statsEl) {
            statsEl.innerHTML = `
                <span>${isReel ? '▶ Views: ' + fmtNum(m.views) : (isCarousel ? `🖼️ Carousel (${m.slideCount || '2+'} slides)` : '📷 Post')}</span>
                <span>♥ Likes: ${fmtNum(m.likes)}</span>
                <span>💬 Comments: ${fmtNum(m.comments)}</span>`;
        }
        if (capEl) capEl.textContent = m.caption || 'No caption stored.';
        if (openBtn) openBtn.href = m.url || `https://instagram.com/${encodeURIComponent(username)}`;

        modal.classList.remove('hidden');
    }

    function lhCloseMediaPreview() {
        const modal = byId('lhMediaPreviewModal');
        const stageEl = byId('lhMediaStage');
        if (stageEl) stageEl.innerHTML = '';
        if (modal) modal.classList.add('hidden');
    }

    function lhBuildHeroAvatarHtml(lead, size = 68) {
        const u = lead.username || '';
        const fallbackThumb = lead.sampleMedia && lead.sampleMedia[0] && (lead.sampleMedia[0].localThumbUrl || lead.sampleMedia[0].thumbUrl);
        const avatarSrc = resolveImgSrc(lead.localAvatarUrl, lead.avatarUrl || fallbackThumb || '');
        const initials = esc((u.slice(0, 2) || 'LH').toUpperCase());
        const style = `width:${size}px;height:${size}px;`;
        return avatarSrc
            ? `<img class="lh-avatar-circle" style="${style}" src="${esc(avatarSrc)}" alt="@${esc(u)}" loading="lazy" onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='flex';"><div class="lh-avatar-initials" style="display:none;${style}">${initials}</div>`
            : `<div class="lh-avatar-initials" style="${style}">${initials}</div>`;
    }

    function lhOpenInspectModal(username) {
        const lead = (state.poolLeads || []).find(l => l.username === username);
        const modal = byId('lhInspectModal');
        if (!lead || !modal) return;
        state.inspectUsername = username;

        if (byId('lhInspectTitle')) {
            byId('lhInspectTitle').innerHTML = `🏢 ${esc(lead.fullName || username)} <span style="color:var(--ig-pink);font-size:14px;">@${esc(username)}</span>`;
        }

        const heroEl = byId('lhInspectHero');
        if (heroEl) {
            const fit = Number(lead.fitScore || 0);
            heroEl.innerHTML = `
                <div class="lh-dossier-hero">
                    <div style="flex-shrink:0;">${lhBuildHeroAvatarHtml(lead, 68)}</div>
                    <div style="flex:1;min-width:0;">
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0;">
                                <strong style="font-size:16px;color:var(--text-primary);">${esc(lead.fullName || username)}</strong>
                                ${lead.isVerified ? '<span title="Verified" style="color:#38bdf8;font-size:13px;">✓</span>' : ''}
                                <a href="https://instagram.com/${esc(username)}" target="_blank" class="voxo-lead-handle">@${esc(username)} ↗</a>
                            </div>
                            <span class="voxo-score-badge">${fit}% VOXO Fit</span>
                        </div>
                        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
                            <span class="voxo-niche-pill">${esc(lead.categoryName || (lead.brandType === 'brand' ? '🛍️ Brand' : '✨ Creator'))}</span>
                            ${getSourceBadgeHtml(lead)}
                            ${lead.inCrm ? '<span class="voxo-status-badge" style="background:rgba(48,209,88,0.18);color:#6ee7b7;">✅ In CRM</span>' : '<span class="voxo-status-badge" style="background:rgba(131,58,180,0.22);color:#e9d5ff;">Staged</span>'}
                            ${lead.countryCode && lead.countryCode !== 'GLOBAL' ? `<span class="voxo-city-pill">📍 ${esc(lead.countryCode)} • ${esc((lead.language || 'en').toUpperCase())}</span>` : ''}
                            ${lead.storePlatform ? `<span class="voxo-platform-pill">🛒 ${esc(lead.storePlatform)}</span>` : ''}
                            ${Number(lead.activeAdsCount || 0) > 0 ? `<span class="voxo-city-pill" style="background:rgba(16,185,129,0.18);color:#6ee7b7;">📢 ${lead.activeAdsCount} Ads</span>` : ''}
                        </div>
                    </div>
                </div>
                <div class="voxo-lead-metrics" style="margin-top:12px;">
                    <div class="voxo-m-box"><strong>${fmtNum(lead.followers)}</strong><span>Followers</span></div>
                    <div class="voxo-m-box"><strong>${fmtNum(lead.postsCount)}</strong><span>Posts</span></div>
                    <div class="voxo-m-box"><strong>${lead.avgViews > 0 ? fmtNum(lead.avgViews) : fmtNum(lead.following)}</strong><span>${lead.avgViews > 0 ? 'Avg Views' : 'Following'}</span></div>
                    <div class="voxo-m-box"><strong>${lead.avgLikes > 0 ? fmtNum(lead.avgLikes) : `${fit}%`}</strong><span>${lead.avgLikes > 0 ? 'Avg Likes' : 'Fit Score'}</span></div>
                </div>`;
        }

        if (byId('lhInspectBio')) {
            byId('lhInspectBio').textContent = lead.bio || `No bio cached yet for @${username} — click ⚡ Refresh 3 Media below to pull bio, contacts, Reels & Posts.`;
        }
        if (byId('lhInspectEmail')) byId('lhInspectEmail').value = lead.email || '';
        if (byId('lhInspectWa')) byId('lhInspectWa').value = lead.whatsapp || lead.phone || '';
        if (byId('lhInspectWeb')) byId('lhInspectWeb').value = lead.website || '';
        if (byId('lhInspectNotes')) byId('lhInspectNotes').value = lead.notes || '';
        if (byId('lhInspectPitch')) byId('lhInspectPitch').value = lead.aiPitch || '';

        const thumbsEl = byId('lhInspectThumbs');
        if (thumbsEl) {
            const stripHtml = renderCardMediaStrip(lead);
            if (stripHtml) {
                const tmp = document.createElement('div');
                tmp.innerHTML = stripHtml;
                thumbsEl.innerHTML = tmp.firstElementChild ? tmp.firstElementChild.innerHTML : '';
            } else {
                thumbsEl.innerHTML = '<div style="grid-column:1/-1;font-size:11.5px;color:var(--text-secondary);padding:12px;text-align:center;border:1px dashed var(--border-color);border-radius:10px;">No fetched media yet — click <b>⚡ Refresh 3 Media</b> to pull 2 Reels + 1 Post/Carousel.</div>';
            }
        }

        const igBtn = byId('lhInspectOpenIg');
        if (igBtn) igBtn.href = `https://instagram.com/${encodeURIComponent(username)}`;

        const waBtn = byId('lhInspectOpenWa');
        if (waBtn) {
            const d = String(lead.whatsapp || lead.phone || '').replace(/\D/g, '');
            const text = lead.aiPitch ? `?text=${encodeURIComponent(String(lead.aiPitch).slice(0, 450))}` : '';
            waBtn.href = d.length >= 8 ? `https://wa.me/${d}${text}` : '#';
            waBtn.style.display = d.length >= 8 ? 'inline-flex' : 'none';
        }

        const copyBtn = byId('lhInspectCopyBtn');
        if (copyBtn) copyBtn.onclick = () => lhCopyPitch(username);

        const enrichBtn = byId('lhInspectEnrichBtn');
        if (enrichBtn) enrichBtn.onclick = () => lhEnrichSingle(username);

        const simBtn = byId('lhInspectSimilarBtn');
        if (simBtn) simBtn.onclick = () => { lhCloseInspectModal(); lhSnowballFromRow(username); };

        const pushBtn = byId('lhInspectPushCrmBtn');
        if (pushBtn) {
            pushBtn.textContent = lead.inCrm ? '🔄 Update in CRM' : '➕ Push to CRM';
            pushBtn.onclick = () => lhPushSingleToCrm(username);
        }

        const propBtn = byId('lhInspectProposalBtn');
        if (propBtn) {
            propBtn.classList.toggle('hidden', !lead.inCrm);
            propBtn.onclick = () => window.open('/api/leads/proposal/' + encodeURIComponent(username), '_blank');
        }

        const delBtn = byId('lhInspectDeleteBtn');
        if (delBtn) delBtn.onclick = () => { lhCloseInspectModal(); lhDeleteSingle(username); };

        modal.classList.remove('hidden');
    }

    function lhNavigateInspect(delta = 1) {
        const list = state.poolLeads || [];
        if (!list.length) return;
        const curIdx = list.findIndex(l => l.username === state.inspectUsername);
        const nextIdx = curIdx < 0 ? 0 : (curIdx + delta + list.length) % list.length;
        if (list[nextIdx]) lhOpenInspectModal(list[nextIdx].username);
    }

    function lhCloseInspectModal() {
        const modal = byId('lhInspectModal');
        if (modal) modal.classList.add('hidden');
    }

    async function lhSaveInspectChanges() {
        if (!state.inspectUsername) return;
        const email = byId('lhInspectEmail')?.value?.trim() || '';
        const wa = byId('lhInspectWa')?.value?.trim() || '';
        const website = byId('lhInspectWeb')?.value?.trim() || '';
        const notes = byId('lhInspectNotes')?.value?.trim() || '';
        const aiPitch = byId('lhInspectPitch')?.value?.trim() || '';

        const resp = await fetch('/api/lead-hunter/pool/update', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: state.inspectUsername, email, whatsapp: wa, phone: wa, website, notes, aiPitch })
        });
        const data = await resp.json();
        if (!resp.ok || !data.success) {
            return setBanner(esc(data.error || 'Failed saving prospect edits.'), true);
        }
        lhCloseInspectModal();
        setBanner(`Saved updated contacts & VOXO pitch for @${esc(state.inspectUsername)}.`);
        await refreshLeadHunterStatusAndPool();
    }

    async function lhToggleStar(username) {
        const cur = (state.poolLeads || []).find(l => l.username === username);
        if (!cur) return;
        await fetch('/api/lead-hunter/pool/update', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, isStarred: !cur.isStarred })
        });
        await refreshLeadHunterStatusAndPool();
    }

    function lhQuickDm(username) {
        const lead = (state.poolLeads || []).find(l => l.username === username);
        if (lead && lead.aiPitch && navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(lead.aiPitch).catch(() => {});
        }
        setBanner(`Copied VOXO pitch for @${esc(username)} and opened Instagram profile.`);
        window.open(`https://instagram.com/${encodeURIComponent(username)}`, '_blank', 'noopener');
    }

    async function lhPushSingleToCrm(username) {
        if (!username) return;
        const resp = await fetch('/api/lead-hunter/push-to-crm', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ usernames: [username], mode: 'selected' })
        });
        const data = await resp.json();
        if (resp.ok && data.success) {
            setBanner(`Saved @${esc(username)} (with full metrics &amp; 2 Reels/1 Post) to Brand Leads CRM. <button type="button" class="lh-btn-secondary" style="margin-left:8px;padding:3px 9px;" onclick="switchLeadsWorkspace('crm')">🏢 Open Brand CRM &rarr;</button>`);
            await refreshLeadHunterStatusAndPool();
        }
    }

    async function lhPushSessionToCrm() {
        if (!state.activeSessionId || state.activeSessionId === 'all') return;
        setBusy(true, 'Saving entire active session to Brand Leads CRM...');
        try {
            const resp = await fetch('/api/lead-hunter/push-to-crm', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ mode: 'session', sessionId: state.activeSessionId })
            });
            const data = await resp.json();
            if (!resp.ok || !data.success) return setBanner(esc(data.error || 'Save session failed.'), true);
            setBanner(`Saved Session to Brand Leads CRM: <b>${data.pushedNew} new</b>, ${data.updatedExisting} updated. <button type="button" class="lh-btn-secondary" style="margin-left:8px;padding:3px 9px;" onclick="switchLeadsWorkspace('crm')">🏢 Open Brand CRM &rarr;</button>`);
            await refreshLeadHunterStatusAndPool();
        } finally {
            setBusy(false);
        }
    }

    async function lhPushAllSessionsToCrm() {
        if (!state.totalPool) return setBanner('No staged leads to save.', true);
        setBusy(true, `Saving all ${state.totalPool} staged prospects across all sessions to Brand Leads CRM...`);
        try {
            const resp = await fetch('/api/lead-hunter/push-to-crm', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ mode: 'all' })
            });
            const data = await resp.json();
            if (!resp.ok || !data.success) return setBanner(esc(data.error || 'Save all failed.'), true);
            setBanner(`Saved ALL ${data.totalProcessed} prospects to Brand Leads CRM (${data.pushedNew} new, ${data.updatedExisting} updated). <button type="button" class="lh-btn-secondary" style="margin-left:8px;padding:3px 9px;" onclick="switchLeadsWorkspace('crm')">🏢 Open Brand CRM &rarr;</button>`);
            await refreshLeadHunterStatusAndPool();
        } finally {
            setBusy(false);
        }
    }

    async function lhRenameCurrentSession() {
        if (!state.activeSessionId || state.activeSessionId === 'all') return;
        const cur = (state.sessions || []).find(s => s.id === state.activeSessionId);
        const nextTitle = window.prompt('Rename fetch session:', cur ? cur.title : '');
        if (!nextTitle || !nextTitle.trim()) return;
        await fetch(`/api/lead-hunter/sessions/${encodeURIComponent(state.activeSessionId)}/rename`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title: nextTitle.trim() })
        });
        await refreshLeadHunterStatusAndPool();
    }

    async function lhDeleteCurrentSession() {
        if (!state.activeSessionId || state.activeSessionId === 'all') return;
        if (!window.confirm('Delete this fetch session and remove any prospects unique to it?')) return;
        await fetch(`/api/lead-hunter/sessions/${encodeURIComponent(state.activeSessionId)}?deleteLeads=1`, {
            method: 'DELETE'
        });
        state.activeSessionId = 'all';
        await refreshLeadHunterStatusAndPool();
    }

    async function lhDeleteSingle(username) {
        if (!username) return;
        // Optimistic removal from UI so fast cleanup feels instant
        const prevLeads = state.poolLeads || [];
        const targetIdx = prevLeads.findIndex(l => l.username === username);
        state.poolLeads = prevLeads.filter(l => l.username !== username);
        if (targetIdx >= 0 && state.triageIndex >= state.poolLeads.length && state.triageIndex > 0) {
            state.triageIndex = Math.max(0, state.poolLeads.length - 1);
        }
        renderPoolCards();
        renderPoolTable();
        if (state.viewMode === 'triage') renderTriageStage();

        try {
            const resp = await fetch('/api/lead-hunter/pool/clear', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ mode: 'list', usernames: [username] })
            });
            const data = await resp.json();
            if (resp.ok && data.success && Array.isArray(data.removedLeads) && data.removedLeads.length > 0) {
                state.undoStack.unshift({
                    leads: data.removedLeads,
                    sessionLinks: data.removedSessionLinks || []
                });
                if (state.undoStack.length > 25) state.undoStack.length = 25;
                setBanner(`Removed <b>@${esc(username)}</b> from pool. <button type="button" class="lh-btn-secondary" style="margin-left:8px;padding:3px 10px;" onclick="lhUndoLastDelete()">↩️ Undo</button>`);
            }
        } catch (err) {
            setBanner(`Remove error: ${esc(err.message)}`, true);
        }
        await refreshLeadHunterStatusAndPool();
    }

    async function lhUndoLastDelete() {
        const entry = state.undoStack.shift();
        if (!entry || !Array.isArray(entry.leads) || entry.leads.length === 0) {
            setBanner('Nothing to undo.', true);
            return;
        }
        try {
            const resp = await fetch('/api/lead-hunter/pool/restore', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ leads: entry.leads, sessionLinks: entry.sessionLinks || [] })
            });
            const data = await resp.json();
            if (!resp.ok || !data.success) throw new Error(data.error || 'Restore failed');
            setBanner(`Restored <b>${data.restoredCount}</b> prospect(s) back to pool.`);
            await refreshLeadHunterStatusAndPool();
        } catch (err) {
            setBanner(`Undo failed: ${esc(err.message)}`, true);
        }
    }

    async function lhDeleteSelected() {
        const selected = (state.poolLeads || []).filter(l => l.selected).map(l => l.username);
        if (!selected.length) return setBanner('Tick checkboxes on cards first (or use Quick Triage).', true);
        const resp = await fetch('/api/lead-hunter/pool/clear', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mode: 'list', usernames: selected })
        });
        const data = await resp.json();
        if (resp.ok && data.success && Array.isArray(data.removedLeads) && data.removedLeads.length > 0) {
            state.undoStack.unshift({ leads: data.removedLeads, sessionLinks: data.removedSessionLinks || [] });
            if (state.undoStack.length > 25) state.undoStack.length = 25;
            setBanner(`Removed <b>${data.removed}</b> selected prospect(s). <button type="button" class="lh-btn-secondary" style="margin-left:8px;padding:3px 10px;" onclick="lhUndoLastDelete()">↩️ Undo</button>`);
        }
        await refreshLeadHunterStatusAndPool();
    }

    async function lhCleanEmptyOrPrivate() {
        const resp = await fetch('/api/lead-hunter/pool/clear', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mode: 'empty_or_private' })
        });
        const data = await resp.json();
        if (resp.ok && data.success) {
            if (data.removed > 0 && Array.isArray(data.removedLeads)) {
                state.undoStack.unshift({ leads: data.removedLeads, sessionLinks: data.removedSessionLinks || [] });
                if (state.undoStack.length > 25) state.undoStack.length = 25;
                setBanner(`Cleaned <b>${data.removed}</b> empty / private account(s). <button type="button" class="lh-btn-secondary" style="margin-left:8px;padding:3px 10px;" onclick="lhUndoLastDelete()">↩️ Undo</button>`);
            } else {
                setBanner('No empty or private accounts found to clean.');
            }
        }
        await refreshLeadHunterStatusAndPool();
    }

    async function lhMergeDuplicateSessions() {
        setBusy(true, 'Merging duplicate fetch sessions for identical seed accounts...');
        try {
            const resp = await fetch('/api/lead-hunter/sessions/merge-duplicates', { method: 'POST' });
            const data = await resp.json();
            if (!resp.ok || !data.success) throw new Error(data.error || 'Merge failed');
            state.activeSessionId = 'all';
            setBanner(data.removedSessions > 0
                ? `Merged <b>${data.mergedGroups}</b> duplicate group(s) (${data.removedSessions} duplicate session tab(s) removed).`
                : 'All sessions are already unique.');
            await refreshLeadHunterStatusAndPool();
        } catch (err) {
            setBanner(`Session merge error: ${esc(err.message)}`, true);
        } finally {
            setBusy(false);
        }
    }

    async function lhEnrichMissingMedia() {
        const missing = (state.poolLeads || [])
            .filter(l => !Array.isArray(l.sampleMedia) || l.sampleMedia.length < 3)
            .slice(0, 10)
            .map(l => l.username);
        if (!missing.length) return setBanner('All visible prospects already have 3 media items!');
        await runDeepEnrich(missing);
    }

    function renderTriageStage() {
        const wrap = byId('lhPoolTriageWrap');
        if (!wrap) return;
        const leads = state.poolLeads || [];
        if (!leads.length) {
            wrap.innerHTML = `
                <div style="text-align:center;padding:40px 20px;border:1px dashed var(--border-color);border-radius:14px;color:var(--text-secondary);">
                    No prospects left to triage in this filter!
                    ${state.undoStack.length ? `<div style="margin-top:10px;"><button type="button" class="lh-btn-secondary" onclick="lhUndoLastDelete()">↩️ Undo Last Delete</button></div>` : ''}
                </div>`;
            return;
        }

        if (state.triageIndex >= leads.length) state.triageIndex = Math.max(0, leads.length - 1);
        if (state.triageIndex < 0) state.triageIndex = 0;
        const l = leads[state.triageIndex];
        const u = l.username || '';
        const fit = Number(l.fitScore || 0);
        const st = state.triageStats;

        const waNum = String(l.whatsapp || l.phone || '').replace(/\D/g, '');
        const waText = l.aiPitch ? `?text=${encodeURIComponent(String(l.aiPitch).slice(0, 420))}` : '';
        const contactsHtml = [
            waNum.length >= 8 ? `<a href="https://wa.me/${esc(waNum)}${waText}" target="_blank" class="voxo-contact-chip wa">📞 ${esc(l.whatsapp || l.phone)}</a>` : (l.phone ? `<span class="voxo-contact-chip">📞 ${esc(l.phone)}</span>` : ''),
            l.email ? `<a href="mailto:${esc(l.email)}" class="voxo-contact-chip mail">✉️ ${esc(l.email)}</a>` : '',
            l.website ? `<a href="${esc(l.website)}" target="_blank" class="voxo-contact-chip web">🌐 ${esc(l.website.replace(/^https?:\/\/(www\.)?/, '').slice(0, 28))}</a>` : ''
        ].filter(Boolean).join('');

        const mediaList = Array.isArray(l.sampleMedia) ? l.sampleMedia.slice(0, 3) : [];
        let rightMediaHtml = '';
        if (mediaList.length > 0) {
            const stripTmp = document.createElement('div');
            stripTmp.innerHTML = renderCardMediaStrip(l, 'triage-lg');
            const tiles = stripTmp.firstElementChild ? stripTmp.firstElementChild.innerHTML : '';
            const missingSlots = Math.max(0, 3 - mediaList.length);
            const placeholders = Array.from({ length: missingSlots }, () => `
                <div class="lh-media-placeholder">
                    <span>No media slot</span>
                    <button type="button" class="voxo-mini-action" style="font-size:10px;padding:3px 8px;" data-user="${esc(u)}" onclick="lhEnrichSingle(this.dataset.user)">⚡ Fetch</button>
                </div>`).join('');
            rightMediaHtml = `<div class="lh-media-strip">${tiles}${placeholders}</div>`;
        } else {
            rightMediaHtml = `
                <div class="lh-media-strip">
                    <div class="lh-media-placeholder" style="grid-column:1 / -1;aspect-ratio:auto;min-height:190px;">
                        <div style="font-size:13px;font-weight:700;color:var(--text-primary);">No 3-media preview cached yet for @${esc(u)}</div>
                        <div>Click below to pull 2 Reels + 1 Post/Carousel &amp; Contacts</div>
                        <button type="button" class="lh-btn-primary lh-run-btn" data-user="${esc(u)}" onclick="lhEnrichSingle(this.dataset.user)">⚡ Fetch 3 Media + Bio</button>
                    </div>
                </div>`;
        }

        wrap.innerHTML = `
            <div class="lh-triage-topbar">
                <div>
                    <strong style="color:var(--text-primary);">⚡ Quick Triage:</strong> Prospect <b>${state.triageIndex + 1}</b> of <b>${leads.length}</b>
                    <span style="margin-left:10px;color:#6ee7b7;">✅ Kept ${st.kept}</span>
                    <span style="margin-left:8px;color:#fca5a5;">🗑️ Removed ${st.deleted}</span>
                    <span style="margin-left:8px;color:#f9a8d4;">🚀 Pushed ${st.pushed}</span>
                </div>
                <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                    <span style="font-size:11px;opacity:0.8;">Keys: D Delete • S Skip • K Keep • P CRM • E Enrich • Z Undo</span>
                    <button type="button" class="lh-btn-secondary" style="padding:4px 9px;" onclick="lhTriageStep(-1)">‹ Prev</button>
                    <button type="button" class="lh-btn-secondary" style="padding:4px 9px;" onclick="lhTriageStep(1)">Next ›</button>
                </div>
            </div>
            <div class="lh-triage-stage">
                <div style="display:flex;flex-direction:column;gap:12px;min-width:0;">
                    <div class="lh-dossier-hero">
                        <div style="flex-shrink:0;">${lhBuildHeroAvatarHtml(l, 76)}</div>
                        <div style="flex:1;min-width:0;">
                            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0;">
                                    <strong style="font-size:18px;color:var(--text-primary);">${esc(l.fullName || u)}</strong>
                                    ${l.isVerified ? '<span style="color:#38bdf8;">✓</span>' : ''}
                                    <a href="https://instagram.com/${esc(u)}" target="_blank" class="voxo-lead-handle">@${esc(u)} ↗</a>
                                </div>
                                <span class="voxo-score-badge">${fit}% Fit</span>
                            </div>
                            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
                                <span class="voxo-niche-pill">${esc(l.categoryName || (l.brandType === 'brand' ? '🛍️ Brand' : '✨ Creator'))}</span>
                                ${getSourceBadgeHtml(l)}
                                ${l.inCrm ? '<span class="voxo-status-badge" style="background:rgba(48,209,88,0.18);color:#6ee7b7;">In CRM</span>' : '<span class="voxo-status-badge" style="background:rgba(131,58,180,0.22);color:#e9d5ff;">Staged</span>'}
                                ${l.countryCode && l.countryCode !== 'GLOBAL' ? `<span class="voxo-city-pill">📍 ${esc(l.countryCode)} • ${esc((l.language || 'en').toUpperCase())}</span>` : ''}
                                ${l.storePlatform ? `<span class="voxo-platform-pill">🛒 ${esc(l.storePlatform)}</span>` : ''}
                                ${Number(l.activeAdsCount || 0) > 0 ? `<span class="voxo-city-pill" style="background:rgba(16,185,129,0.18);color:#6ee7b7;">📢 ${l.activeAdsCount} Ads</span>` : ''}
                            </div>
                        </div>
                    </div>
                    <div class="voxo-lead-metrics">
                        <div class="voxo-m-box"><strong>${fmtNum(l.followers)}</strong><span>Followers</span></div>
                        <div class="voxo-m-box"><strong>${fmtNum(l.postsCount)}</strong><span>Posts</span></div>
                        <div class="voxo-m-box"><strong>${l.avgViews > 0 ? fmtNum(l.avgViews) : fmtNum(l.following)}</strong><span>${l.avgViews > 0 ? 'Avg Views' : 'Following'}</span></div>
                        <div class="voxo-m-box"><strong>${l.avgLikes > 0 ? fmtNum(l.avgLikes) : `${fit}%`}</strong><span>${l.avgLikes > 0 ? 'Avg Likes' : 'Fit Score'}</span></div>
                    </div>
                    <div class="lh-dossier-bio">${esc(l.bio || l.discoveredFrom || 'No bio cached yet.')}</div>
                    ${contactsHtml ? `<div class="voxo-contacts-strip">${contactsHtml}</div>` : '<div style="font-size:11.5px;color:var(--text-secondary);">No direct email/phone cached yet — press E to Enrich.</div>'}
                </div>
                <div style="display:flex;flex-direction:column;gap:8px;min-width:0;">
                    <div style="font-size:12px;font-weight:700;color:var(--text-secondary);text-transform:uppercase;">🎬 Recent Content (${mediaList.length}/3 Fetched — Click to Play/Zoom)</div>
                    ${rightMediaHtml}
                </div>
            </div>
            <div class="lh-triage-dock">
                <button type="button" class="lh-triage-btn danger" onclick="lhTriageAction('delete')">🗑️ Delete (D)</button>
                <button type="button" class="lh-triage-btn" onclick="lhTriageAction('skip')">⏭️ Skip (S)</button>
                <button type="button" class="lh-triage-btn keep" onclick="lhTriageAction('keep')">✅ Keep &amp; Select (K)</button>
                <button type="button" class="lh-triage-btn push" onclick="lhTriageAction('push')">🚀 Push to CRM (P)</button>
                <button type="button" class="lh-triage-btn" onclick="lhTriageAction('enrich')">⚡ Enrich 3 Media (E)</button>
                <button type="button" class="lh-triage-btn" data-user="${esc(u)}" onclick="lhOpenInspectModal(this.dataset.user)">🔍 Full Dossier</button>
                ${state.undoStack.length > 0 ? `<button type="button" class="lh-triage-btn" onclick="lhUndoLastDelete()">↩️ Undo (Z)</button>` : ''}
            </div>`;
    }

    function lhTriageStep(delta = 1) {
        const len = (state.poolLeads || []).length;
        if (!len) return;
        state.triageIndex = (state.triageIndex + delta + len) % len;
        renderTriageStage();
    }

    async function lhTriageAction(action) {
        const leads = state.poolLeads || [];
        if (!leads.length) return;
        if (state.triageIndex >= leads.length) state.triageIndex = leads.length - 1;
        const lead = leads[state.triageIndex];
        if (!lead) return;
        const u = lead.username;

        if (action === 'delete') {
            state.triageStats.deleted++;
            await lhDeleteSingle(u);
        } else if (action === 'keep') {
            state.triageStats.kept++;
            lead.selected = true;
            await fetch('/api/lead-hunter/pool/select', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ usernames: [u], selected: true })
            }).catch(() => {});
            if (state.triageIndex + 1 < leads.length) state.triageIndex++;
            else state.triageIndex = 0;
            renderTriageStage();
        } else if (action === 'push') {
            state.triageStats.pushed++;
            await lhPushSingleToCrm(u);
            if (state.triageIndex + 1 < (state.poolLeads || []).length) state.triageIndex++;
            renderTriageStage();
        } else if (action === 'enrich') {
            await lhEnrichSingle(u);
        } else {
            state.triageStats.skipped++;
            lhTriageStep(1);
        }
    }

    document.addEventListener('keydown', (e) => {
        if (state.viewMode !== 'triage') return;
        const viewEl = byId('leadHunterView');
        if (!viewEl || viewEl.classList.contains('hidden')) return;
        const inspectModal = byId('lhInspectModal');
        const mediaModal = byId('lhMediaPreviewModal');
        if ((inspectModal && !inspectModal.classList.contains('hidden')) || (mediaModal && !mediaModal.classList.contains('hidden'))) return;
        const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable)) return;

        const k = String(e.key || '').toLowerCase();
        if (k === 'd' || k === 'delete' || k === 'backspace' || e.key === 'ArrowLeft') {
            e.preventDefault();
            lhTriageAction('delete');
        } else if (k === 'k' || k === 'enter' || e.key === 'ArrowRight') {
            e.preventDefault();
            lhTriageAction('keep');
        } else if (k === 's' || e.key === ' ') {
            e.preventDefault();
            lhTriageAction('skip');
        } else if (k === 'p') {
            e.preventDefault();
            lhTriageAction('push');
        } else if (k === 'e') {
            e.preventDefault();
            lhTriageAction('enrich');
        } else if (k === 'z') {
            e.preventDefault();
            lhUndoLastDelete();
        }
    });

    async function lhToggleOne(username, checked) {
        await fetch('/api/lead-hunter/pool/select', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ usernames: [username], selected: Boolean(checked) })
        }).catch(() => {});
        await refreshLeadHunterStatusAndPool();
    }

    async function lhSelectVisible(selected) {
        const visibleHandles = (state.poolLeads || []).slice(0, 200).map(l => l.username);
        if (!visibleHandles.length) return;
        await fetch('/api/lead-hunter/pool/select', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ usernames: visibleHandles, selected: Boolean(selected) })
        });
        await refreshLeadHunterStatusAndPool();
    }

    async function lhClearPool(mode) {
        await fetch('/api/lead-hunter/pool/clear', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mode })
        });
        await refreshLeadHunterStatusAndPool();
    }

    async function lhPushSelectedToCrm() {
        const selected = (state.poolLeads || []).filter(l => l.selected).map(l => l.username);
        if (!selected.length) return setBanner('Tick checkboxes on cards first, or click 💾 Save Session / 🚀 Save ALL to CRM.', true);
        setBusy(true, `Saving ${selected.length} selected prospects into Brand Leads CRM...`);
        try {
            const resp = await fetch('/api/lead-hunter/push-to-crm', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ usernames: selected, mode: 'selected' })
            });
            const data = await resp.json();
            if (!resp.ok || !data.success) return setBanner(esc(data.error || 'Push to CRM failed.'), true);
            setBanner(`Saved to Brand Leads CRM: ${data.pushedNew} new leads, ${data.updatedExisting} updated. <button type="button" class="lh-btn-secondary" style="margin-left:8px;padding:3px 9px;" onclick="switchLeadsWorkspace('crm')">🏢 Open Brand CRM &rarr;</button>`);
            await refreshLeadHunterStatusAndPool();
        } catch (err) {
            setBanner(`CRM push error: ${esc(err.message)}`, true);
        } finally {
            setBusy(false);
        }
    }

    async function lhExportPackage(format) {
        const selectedOnly = state.selectedCount > 0;
        const selectedHandles = selectedOnly ? (state.poolLeads || []).filter(l => l.selected).map(l => l.username) : [];
        const endpoint = format === 'excel' ? '/api/lead-hunter/export-excel' : '/api/lead-hunter/export-pdf';
        const withShots = Boolean(byId('lhPdfLiveScreenshots')?.checked);
        setBusy(true, `Generating ${format === 'excel' ? '3-Sheet Styled Excel (.xlsx)' : 'Interactive Visual PDF Portfolio'}...`);
        try {
            const resp = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    usernames: selectedHandles,
                    selectedOnly,
                    sessionId: state.activeSessionId || 'all',
                    captureScreenshots: format === 'pdf' && withShots,
                    maxScreenshots: withShots ? 8 : 0,
                    title: byId('lhExportTitle')?.value?.trim() || 'VOXO Lead Hunter Portfolio',
                    slug: format === 'excel' ? 'leads_excel' : 'leads_dossier'
                })
            });
            const data = await resp.json();
            if (!resp.ok || !data.success) return setBanner(esc(data.error || 'Export failed.'), true);

            const box = byId('lhExportBanner');
            if (box) {
                box.classList.remove('hidden');
                box.innerHTML = `
                    <div><strong>Export Ready:</strong> ${esc(data.filename)} (${data.rows || 0} prospects${data.pages ? `, ${data.pages} pages` : ''})</div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                        <a class="lh-btn-primary" href="${esc(data.downloadUrl)}" download="${esc(data.filename)}" style="text-decoration:none;">Download ${format === 'excel' ? '.xlsx' : '.pdf'}</a>
                        ${format === 'pdf' ? `<a class="lh-btn-secondary" href="${esc(data.previewUrl)}" target="_blank" style="text-decoration:none;">Open Interactive PDF</a>` : ''}
                    </div>`;
            }
            setBanner(`Exported ${esc(data.filename)} successfully.`);
        } catch (err) {
            setBanner(`Export error: ${esc(err.message)}`, true);
        } finally {
            setBusy(false);
        }
    }

    function lhCopyPitch(username) {
        const found = (state.poolLeads || []).find(l => l.username === username);
        if (!found || !found.aiPitch) return;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(found.aiPitch).then(() => {
                setBanner(`Copied localized VOXO pitch for @${esc(username)} to clipboard.`);
            }).catch(() => {});
        }
    }

    function lhEnrichSingle(username) {
        if (username) runDeepEnrich([username]);
    }

    // ========================================================================
    // Full-Screen Creative 3D-CoverFlow Visual Lead Cleaner Arena
    // ========================================================================
    const vcState = {
        open: false,
        source: 'hunter', // 'hunter' | 'crm'
        filter: 'all',    // 'all' | 'has_3' | 'missing_media' | 'contactable' | 'micro' | 'not_crm'
        index: 0,
        queue: [],
        stats: { kept: 0, deleted: 0, pushed: 0, skipped: 0 },
        animating: false
    };

    function getCrmLeadsStore() {
        if (typeof leadsState !== 'undefined' && leadsState) return leadsState;
        if (window.leadsState) return window.leadsState;
        return null;
    }

    function lhVcGetMediaList(l) {
        if (!l) return [];
        if (vcState.source === 'crm') {
            return Array.isArray(l.sampleMedia)
                ? l.sampleMedia.slice(0, 3).map(m => ({
                    id: m.id,
                    mediaType: m.type === 'reel' ? 'reel' : (m.type === 'carousel' ? 'carousel' : 'post'),
                    thumbUrl: m.thumbnail || `/api/thumbnails/${encodeURIComponent(String(m.id || ''))}`,
                    localThumbUrl: m.thumbnail || '',
                    views: Number(m.views || 0),
                    likes: Number(m.likes || 0)
                }))
                : [];
        }
        return Array.isArray(l.sampleMedia) && l.sampleMedia.length
            ? l.sampleMedia.slice(0, 3)
            : (Array.isArray(l.sampleItems) ? l.sampleItems.slice(0, 3).map(s => ({
                id: s.id,
                shortcode: s.shortcode || s.id,
                mediaType: s.mediaType === 'reel' ? 'reel' : (s.mediaType === 'carousel' ? 'carousel' : 'post'),
                localThumbUrl: s.thumbUrl,
                thumbUrl: s.thumbUrl,
                views: 0,
                likes: 0
            })) : []);
    }

    function lhVcGetAvatarHtml(lead, size = 68) {
        if (!lead) return '';
        const u = lead.username || 'B';
        const initials = esc((u.slice(0, 2) || 'LH').toUpperCase());
        const style = `width:${size}px;height:${size}px;`;
        let src = '';
        if (vcState.source === 'crm') {
            const rawLogo = String(lead.logoUrl || '').trim();
            const rawFb = String(lead.fallbackThumb || '').trim();
            if (rawLogo.startsWith('/api/') || rawLogo.startsWith('/thumbnails/')) src = rawLogo;
            else if (/^https?:\/\//i.test(rawLogo)) src = `/api/proxy-image?url=${encodeURIComponent(rawLogo)}`;
            else if (rawFb) src = rawFb;
        } else {
            const media = lhVcGetMediaList(lead);
            const fallbackThumb = media[0] && (media[0].localThumbUrl || media[0].thumbUrl);
            src = resolveImgSrc(lead.localAvatarUrl, lead.avatarUrl || fallbackThumb || '');
        }
        return src
            ? `<img class="lh-avatar-circle" style="${style}" src="${esc(src)}" alt="@${esc(u)}" onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='flex';"><div class="lh-avatar-initials" style="display:none;${style}">${initials}</div>`
            : `<div class="lh-avatar-initials" style="${style}">${initials}</div>`;
    }

    function rebuildVcQueue() {
        let base = [];
        if (vcState.source === 'crm') {
            const store = getCrmLeadsStore();
            base = (store?.filteredLeads && store.filteredLeads.length) ? [...store.filteredLeads] : [...(store?.allLeads || [])];
        } else {
            base = [...(state.poolLeads || [])];
        }

        const f = vcState.filter;
        vcState.queue = base.filter(l => {
            if (!l || !l.username) return false;
            const media = lhVcGetMediaList(l);
            const hasContact = Boolean(l.email || l.phone || l.whatsapp || l.whatsappNormalized || l.website);
            const followers = Number(l.followers || 0);
            if (f === 'has_3') return media.length >= 3;
            if (f === 'missing_media') return media.length < 3;
            if (f === 'contactable') return hasContact;
            if (f === 'micro') return followers > 0 && followers <= 5000;
            if (f === 'not_crm') return !l.inCrm;
            return true;
        });

        if (vcState.index >= vcState.queue.length) vcState.index = Math.max(0, vcState.queue.length - 1);
        if (vcState.index < 0) vcState.index = 0;
    }

    async function openVisualLeadCleaner(source = 'hunter') {
        vcState.source = source === 'crm' ? 'crm' : 'hunter';
        vcState.open = true;
        vcState.index = 0;
        vcState.filter = 'all';
        vcState.animating = false;

        if (vcState.source === 'hunter') {
            if (!state.poolLeads.length) await refreshLeadHunterStatusAndPool();
        } else {
            const store = getCrmLeadsStore();
            if (!store || !Array.isArray(store.allLeads) || !store.allLeads.length) {
                try {
                    const data = await fetch('/api/leads').then(r => r.json());
                    if (data && data.success && Array.isArray(data.leads) && store) {
                        store.allLeads = data.leads;
                        store.filteredLeads = data.leads;
                    }
                } catch (_) {}
            }
        }

        const badgeEl = byId('lhVcSourceBadge');
        if (badgeEl) badgeEl.textContent = vcState.source === 'crm' ? 'BRAND LEADS CRM' : 'LEAD HUNTER';

        const sessSel = byId('lhVcSessionSelect');
        if (sessSel) {
            if (vcState.source === 'hunter') {
                sessSel.classList.remove('hidden');
                const opts = [`<option value="all">🌐 All Sessions (${state.totalPool})</option>`];
                for (const s of (state.sessions || [])) {
                    opts.push(`<option value="${esc(s.id)}" ${state.activeSessionId === s.id ? 'selected' : ''}>${esc(s.title)}</option>`);
                }
                sessSel.innerHTML = opts.join('');
            } else {
                sessSel.classList.add('hidden');
            }
        }

        const overlay = byId('lhVisualCleanerOverlay');
        if (overlay) overlay.classList.remove('hidden');
        document.body.style.overflow = 'hidden';

        rebuildVcQueue();
        renderVisualCleaner();
    }

    function closeVisualLeadCleaner() {
        vcState.open = false;
        const overlay = byId('lhVisualCleanerOverlay');
        if (overlay) overlay.classList.add('hidden');
        document.body.style.overflow = '';
        if (vcState.source === 'hunter') {
            refreshLeadHunterStatusAndPool();
        } else if (typeof window.loadLeadsStudio === 'function') {
            window.loadLeadsStudio();
        }
    }

    async function lhVcOnFilterChange() {
        const sessSel = byId('lhVcSessionSelect');
        if (vcState.source === 'hunter' && sessSel) {
            state.activeSessionId = sessSel.value || 'all';
            await refreshLeadHunterStatusAndPool();
        }
        vcState.index = 0;
        rebuildVcQueue();
        renderVisualCleaner();
    }

    function lhVcSetFilter(filterKey) {
        vcState.filter = filterKey || 'all';
        vcState.index = 0;
        rebuildVcQueue();
        renderVisualCleaner();
    }

    function lhVcJump(idx) {
        const len = vcState.queue.length;
        if (!len) return;
        vcState.index = Math.max(0, Math.min(len - 1, Number(idx || 0)));
        renderVisualCleaner();
    }

    function lhVcOpenDossier(username) {
        if (!username) return;
        if (vcState.source === 'crm' && typeof window.openLeadDossierModal === 'function') {
            window.openLeadDossierModal(username);
        } else {
            lhOpenInspectModal(username);
        }
    }

    function lhVcOpenMedia(username, idx) {
        const lead = vcState.queue.find(l => l.username === username);
        if (!lead) return;
        if (vcState.source === 'crm') {
            const m = (lead.sampleMedia || [])[idx];
            if (m && m.id && typeof window.openLeadSampleMedia === 'function') {
                window.openLeadSampleMedia(String(m.id));
            }
        } else {
            lhOpenMediaPreview(username, idx);
        }
    }

    function renderGhostCardHtml(lead, cls, jumpIdx) {
        if (!lead) return '';
        const u = lead.username || '';
        const media = lhVcGetMediaList(lead);
        const fit = Number(lead.fitScore || lead.leadScore || 0);
        const thumbs = [0, 1, 2].map(i => {
            const m = media[i];
            const src = m ? resolveImgSrc(m.localThumbUrl, m.thumbUrl) : '';
            return src
                ? `<img src="${esc(src)}" alt="" onerror="this.style.visibility='hidden'">`
                : `<div style="aspect-ratio:4/5;border-radius:6px;background:rgba(255,255,255,0.04);"></div>`;
        }).join('');
        return `
            <div class="lh-vc-ghost ${cls}" onclick="lhVcJump(${jumpIdx})" title="Jump to @${esc(u)}">
                <div style="display:flex;align-items:center;gap:10px;">
                    <div style="flex-shrink:0;">${lhVcGetAvatarHtml(lead, 42)}</div>
                    <div style="min-width:0;flex:1;">
                        <div style="font-size:13px;font-weight:800;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(lead.fullName || u)}</div>
                        <div style="font-size:11px;color:var(--ig-pink);">@${esc(u)} · ${fit}% Fit</div>
                    </div>
                </div>
                <div class="lh-vc-ghost-thumb-row">${thumbs}</div>
            </div>`;
    }

    function attachVcDragHandlers(cardEl) {
        if (!cardEl) return;
        let startX = 0;
        let startY = 0;
        let dragging = false;

        cardEl.addEventListener('pointerdown', (e) => {
            if (e.button !== 0 || vcState.animating) return;
            if (e.target.closest('button, a, input, textarea, select, .lh-vc-media-card, .voxo-contact-chip')) return;
            dragging = true;
            startX = e.clientX;
            startY = e.clientY;
            cardEl.classList.add('dragging');
            try { cardEl.setPointerCapture(e.pointerId); } catch (_) {}
        });

        cardEl.addEventListener('pointermove', (e) => {
            if (!dragging) return;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            const rot = Math.max(-14, Math.min(14, dx * 0.035));
            cardEl.style.transform = `translate3d(${dx}px, ${dy * 0.55}px, 0) rotate(${rot}deg)`;

            const delStamp = cardEl.querySelector('.lh-vc-stamp.del');
            const keepStamp = cardEl.querySelector('.lh-vc-stamp.keep');
            const pushStamp = cardEl.querySelector('.lh-vc-stamp.push');
            if (delStamp) delStamp.style.opacity = dx < -25 ? String(Math.min(1, Math.abs(dx) / 115)) : '0';
            if (keepStamp) keepStamp.style.opacity = dx > 25 ? String(Math.min(1, dx / 115)) : '0';
            if (pushStamp) pushStamp.style.opacity = dy < -25 && Math.abs(dx) < 90 ? String(Math.min(1, Math.abs(dy) / 110)) : '0';
        });

        const endDrag = (e) => {
            if (!dragging) return;
            dragging = false;
            cardEl.classList.remove('dragging');
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            if (dx < -115) {
                lhVcAction('delete');
            } else if (dx > 115) {
                lhVcAction('keep');
            } else if (dy < -110 && Math.abs(dx) < 95) {
                lhVcAction('push');
            } else {
                cardEl.style.transform = '';
                cardEl.querySelectorAll('.lh-vc-stamp').forEach(s => { s.style.opacity = '0'; });
            }
        };

        cardEl.addEventListener('pointerup', endDrag);
        cardEl.addEventListener('pointercancel', endDrag);
    }

    function renderVisualCleaner() {
        const overlay = byId('lhVisualCleanerOverlay');
        if (!overlay || !vcState.open) return;

        const queue = vcState.queue || [];
        const total = queue.length;
        const idx = Math.max(0, Math.min(total - 1, vcState.index));
        vcState.index = idx;

        const progEl = byId('lhVcProgressBar');
        if (progEl) progEl.style.width = total > 0 ? `${Math.round(((idx + 1) / total) * 100)}%` : '0%';

        const undoBtn = byId('lhVcUndoBtn');
        if (undoBtn) {
            const hasUndo = vcState.source === 'hunter' && state.undoStack.length > 0;
            undoBtn.classList.toggle('hidden', !hasUndo);
            if (hasUndo) undoBtn.textContent = `↩️ Undo (${state.undoStack.length})`;
        }

        const filterDefs = vcState.source === 'crm'
            ? [
                { id: 'all', label: 'All' },
                { id: 'has_3', label: '3 Media' },
                { id: 'contactable', label: 'Contactable' },
                { id: 'micro', label: '<5K Micro' }
            ]
            : [
                { id: 'all', label: 'All' },
                { id: 'has_3', label: '3/3 Media' },
                { id: 'missing_media', label: 'Missing Media' },
                { id: 'contactable', label: 'Contactable' },
                { id: 'micro', label: '<5K Micro' },
                { id: 'not_crm', label: 'Not in CRM' }
            ];
        const fWrap = byId('lhVcFilterPills');
        if (fWrap) {
            fWrap.innerHTML = filterDefs.map(fd => `
                <button type="button" class="lh-vc-fpill ${vcState.filter === fd.id ? 'active' : ''}" onclick="lhVcSetFilter('${fd.id}')">${fd.label}</button>
            `).join('');
        }

        const statsEl = byId('lhVcStatsBar');
        if (statsEl) {
            const s = vcState.stats;
            statsEl.innerHTML = `
                <span><b style="color:#fff;">${total > 0 ? idx + 1 : 0}</b> / ${total}</span>
                <span style="color:#6ee7b7;">✅ Kept ${s.kept}</span>
                <span style="color:#fca5a5;">🗑️ Removed ${s.deleted}</span>
                <span style="color:#f472b6;">🚀 ${vcState.source === 'crm' ? 'Proposals' : 'Pushed'} ${s.pushed}</span>`;
        }

        const stageEl = byId('lhVcStage');
        const dockEl = byId('lhVcDock');
        const stripEl = byId('lhVcFilmstrip');

        if (!total) {
            if (stageEl) {
                stageEl.innerHTML = `
                    <div class="lh-vc-hero-card" style="text-align:center;max-width:520px;padding:42px 24px;">
                        <h3 style="margin:0 0 8px;color:#fff;">All clear in this filter ✨</h3>
                        <p style="margin:0 0 16px;color:var(--text-secondary);font-size:13px;">Switch filter pills above or exit back to your workspace.</p>
                        <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
                            <button type="button" class="lh-btn-secondary" onclick="lhVcSetFilter('all')">Show All Leads</button>
                            ${vcState.source === 'hunter' && state.undoStack.length ? '<button type="button" class="lh-btn-primary" onclick="lhVcUndo()">↩️ Undo Last Delete</button>' : ''}
                        </div>
                    </div>`;
            }
            if (dockEl) dockEl.innerHTML = '';
            if (stripEl) stripEl.innerHTML = '';
            return;
        }

        const lead = queue[idx];
        const u = lead.username || '';
        const fit = Number(lead.fitScore || lead.leadScore || 0);
        const media = lhVcGetMediaList(lead);
        const genre = lead.categoryName || lead.niche || (lead.brandType === 'brand' ? '🛍️ Brand' : '✨ Creator');

        const waRaw = lead.whatsappNormalized || lead.whatsapp || lead.phone || '';
        const waDigits = String(waRaw).replace(/\D/g, '');
        const waText = lead.aiPitch ? `?text=${encodeURIComponent(String(lead.aiPitch).slice(0, 420))}` : '';
        const contactsHtml = [
            waDigits.length >= 8 ? `<a href="https://wa.me/${esc(waDigits)}${waText}" target="_blank" class="voxo-contact-chip wa">📞 ${esc(waRaw)}</a>` : (lead.phone ? `<span class="voxo-contact-chip">📞 ${esc(lead.phone)}</span>` : ''),
            lead.email ? `<a href="mailto:${esc(lead.email)}" class="voxo-contact-chip mail">✉️ ${esc(lead.email)}</a>` : '',
            lead.website ? `<a href="${esc(lead.website)}" target="_blank" class="voxo-contact-chip web">🌐 ${esc(lead.website.replace(/^https?:\/\/(www\.)?/, '').slice(0, 28))}</a>` : ''
        ].filter(Boolean).join('');

        const mediaCardsHtml = [0, 1, 2].map(i => {
            const m = media[i];
            if (m) {
                const imgSrc = resolveImgSrc(m.localThumbUrl, m.thumbUrl);
                const badge = formatMediaTypeBadge(m);
                const stat = m.mediaType === 'reel' && m.views > 0
                    ? `▶ ${fmtNum(m.views)} views`
                    : (m.likes > 0 ? `♥ ${fmtNum(m.likes)} likes` : (m.mediaType === 'reel' ? 'Reel' : (m.mediaType === 'carousel' ? 'Carousel' : 'Post')));
                return `
                    <div class="lh-vc-media-card" data-user="${esc(u)}" data-idx="${i}" onclick="lhVcOpenMedia(this.dataset.user, Number(this.dataset.idx))" title="Click to play / inspect media">
                        ${imgSrc ? `<img src="${esc(imgSrc)}" alt="${esc(badge)}" onerror="this.style.display='none'">` : ''}
                        <span class="lh-media-type-badge">${esc(badge)}</span>
                        <span class="lh-media-stats">${esc(stat)}</span>
                    </div>`;
            }
            return `
                <div class="lh-media-placeholder" style="min-height:220px;border-radius:12px;">
                    <span>No Media Slot ${i + 1}</span>
                    ${vcState.source === 'hunter' ? `<button type="button" class="voxo-mini-action" style="font-size:10.5px;padding:4px 9px;" onclick="lhVcAction('enrich')">⚡ Fetch 3 Media</button>` : ''}
                </div>`;
        }).join('');

        const pushLabel = vcState.source === 'crm' ? '📄 PROPOSAL' : 'PUSH TO CRM 🚀';
        const prevGhost = idx > 0 ? renderGhostCardHtml(queue[idx - 1], 'prev', idx - 1) : '';
        const nextGhost1 = idx + 1 < total ? renderGhostCardHtml(queue[idx + 1], 'next1', idx + 1) : '';
        const nextGhost2 = idx + 2 < total ? renderGhostCardHtml(queue[idx + 2], 'next2', idx + 2) : '';

        if (stageEl) {
            stageEl.innerHTML = `
                ${prevGhost}
                <div id="lhVcHeroCard" class="lh-vc-hero-card">
                    <span class="lh-vc-stamp del">DELETE ❌</span>
                    <span class="lh-vc-stamp keep">KEEP ✅</span>
                    <span class="lh-vc-stamp push">${pushLabel}</span>
                    <div class="lh-vc-card-body">
                        <div class="lh-vc-overview">
                            <div class="lh-dossier-hero">
                                <div style="flex-shrink:0;">${lhVcGetAvatarHtml(lead, 74)}</div>
                                <div style="flex:1;min-width:0;">
                                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                                        <div style="min-width:0;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                                            <strong style="font-size:18px;color:#fff;">${esc(lead.fullName || u)}</strong>
                                            ${lead.isVerified ? '<span style="color:#38bdf8;">✓</span>' : ''}
                                            <a href="https://instagram.com/${esc(u)}" target="_blank" class="voxo-lead-handle">@${esc(u)} ↗</a>
                                        </div>
                                        <span class="voxo-score-badge">${fit}% Fit</span>
                                    </div>
                                    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
                                        <span class="voxo-niche-pill">${esc(genre)}</span>
                                        ${lead.inCrm ? '<span class="voxo-status-badge" style="background:rgba(48,209,88,0.18);color:#6ee7b7;">In CRM</span>' : (vcState.source === 'hunter' ? '<span class="voxo-status-badge" style="background:rgba(131,58,180,0.22);color:#e9d5ff;">Staged</span>' : '')}
                                        ${lead.countryCode && lead.countryCode !== 'GLOBAL' ? `<span class="voxo-city-pill">📍 ${esc(lead.countryCode)} • ${esc((lead.language || 'en').toUpperCase())}</span>` : ''}
                                        ${lead.storePlatform ? `<span class="voxo-platform-pill">🛒 ${esc(lead.storePlatform)}</span>` : ''}
                                    </div>
                                </div>
                            </div>
                            <div class="voxo-lead-metrics">
                                <div class="voxo-m-box"><strong>${fmtNum(lead.followers)}</strong><span>Followers</span></div>
                                <div class="voxo-m-box"><strong>${fmtNum(lead.postsCount || lead.savedItemsCount)}</strong><span>${vcState.source === 'crm' ? 'Saved' : 'Posts'}</span></div>
                                <div class="voxo-m-box"><strong>${lead.avgViews > 0 ? fmtNum(lead.avgViews) : fmtNum(lead.following)}</strong><span>${lead.avgViews > 0 ? 'Avg Views' : 'Following'}</span></div>
                                <div class="voxo-m-box"><strong>${lead.avgLikes > 0 ? fmtNum(lead.avgLikes) : `${fit}%`}</strong><span>${lead.avgLikes > 0 ? 'Avg Likes' : 'Fit Score'}</span></div>
                            </div>
                            <div class="lh-dossier-bio">${esc(lead.bio || lead.voxoAngle || lead.discoveredFrom || 'No bio cached yet.')}</div>
                            ${contactsHtml ? `<div class="voxo-contacts-strip">${contactsHtml}</div>` : '<div style="font-size:11.5px;color:var(--text-secondary);">No direct contact cached yet.</div>'}
                            ${lead.aiPitch ? `<div class="lh-vc-pitch-preview"><b>VOXO Pitch:</b> ${esc(lead.aiPitch)}</div>` : ''}
                        </div>
                        <div class="lh-vc-media-panel">
                            <div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;font-weight:700;color:var(--text-secondary);text-transform:uppercase;">
                                <span>🎬 ${media.length}/3 Fetched Reels, Posts &amp; Carousels (Drag card left/right or click media)</span>
                                <span style="opacity:0.75;">← Delete · Space Skip · Keep →</span>
                            </div>
                            <div class="lh-vc-media-grid">${mediaCardsHtml}</div>
                        </div>
                    </div>
                </div>
                ${nextGhost1}
                ${nextGhost2}`;
            attachVcDragHandlers(byId('lhVcHeroCard'));
        }

        if (dockEl) {
            if (vcState.source === 'crm') {
                dockEl.innerHTML = `
                    <button type="button" class="lh-triage-btn" onclick="lhVcJump(${Math.max(0, idx - 1)})">‹ Prev</button>
                    <button type="button" class="lh-triage-btn danger" onclick="lhVcAction('delete')">🗑️ Delete (← / D)</button>
                    <button type="button" class="lh-triage-btn" onclick="lhVcAction('archive')">⏸️ Archive</button>
                    <button type="button" class="lh-triage-btn" onclick="lhVcAction('skip')">⏭️ Skip (Space)</button>
                    <button type="button" class="lh-triage-btn keep" onclick="lhVcAction('keep')">⭐ Star &amp; Keep (→ / K)</button>
                    <button type="button" class="lh-triage-btn push" onclick="lhVcAction('push')">📄 Proposal Deck (↑ / P)</button>
                    <button type="button" class="lh-triage-btn" data-user="${esc(u)}" onclick="lhVcOpenDossier(this.dataset.user)">🔍 Dossier</button>
                    <button type="button" class="lh-triage-btn" onclick="lhVcJump(${Math.min(total - 1, idx + 1)})">Next ›</button>`;
            } else {
                dockEl.innerHTML = `
                    <button type="button" class="lh-triage-btn" onclick="lhVcJump(${Math.max(0, idx - 1)})">‹ Prev</button>
                    <button type="button" class="lh-triage-btn danger" onclick="lhVcAction('delete')">🗑️ Delete (← / D)</button>
                    <button type="button" class="lh-triage-btn" onclick="lhVcAction('skip')">⏭️ Skip (Space)</button>
                    <button type="button" class="lh-triage-btn keep" onclick="lhVcAction('keep')">✅ Keep &amp; Select (→ / K)</button>
                    <button type="button" class="lh-triage-btn push" onclick="lhVcAction('push')">🚀 Push to CRM (↑ / P)</button>
                    <button type="button" class="lh-triage-btn" onclick="lhVcAction('enrich')">⚡ Enrich 3 Media (E)</button>
                    <button type="button" class="lh-triage-btn" data-user="${esc(u)}" onclick="lhVcOpenDossier(this.dataset.user)">🔍 Full Dossier</button>
                    <button type="button" class="lh-triage-btn" onclick="lhVcJump(${Math.min(total - 1, idx + 1)})">Next ›</button>`;
            }
        }

        if (stripEl) {
            const start = Math.max(0, idx - 18);
            const end = Math.min(total, idx + 22);
            const chips = [];
            for (let i = start; i < end; i++) {
                const it = queue[i];
                const mCnt = lhVcGetMediaList(it).length;
                const dotColor = mCnt >= 3 ? '#34d399' : (mCnt > 0 ? '#fbbf24' : '#64748b');
                chips.push(`
                    <button type="button" class="lh-vc-mini-chip ${i === idx ? 'active' : ''}" onclick="lhVcJump(${i})" title="@${esc(it.username)} (${mCnt}/3 media)">
                        ${lhVcGetAvatarHtml(it, 24)}
                        <span>@${esc(String(it.username || '').slice(0, 14))}</span>
                        <span class="lh-vc-mini-dot" style="background:${dotColor};"></span>
                    </button>`);
            }
            stripEl.innerHTML = chips.join('');
            const activeChip = stripEl.querySelector('.lh-vc-mini-chip.active');
            if (activeChip && typeof activeChip.scrollIntoView === 'function') {
                activeChip.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
            }
        }
    }

    function animateVcCardFly(dirClass) {
        return new Promise((resolve) => {
            const card = byId('lhVcHeroCard');
            if (!card || !dirClass) return resolve();
            vcState.animating = true;
            card.classList.add(dirClass);
            setTimeout(() => {
                vcState.animating = false;
                resolve();
            }, 210);
        });
    }

    async function lhVcAction(action) {
        if (!vcState.open || vcState.animating || !vcState.queue.length) return;
        const lead = vcState.queue[vcState.index];
        if (!lead) return;
        const u = lead.username;

        if (action === 'enrich') {
            if (vcState.source === 'hunter') {
                await lhEnrichSingle(u);
                rebuildVcQueue();
                const foundIdx = vcState.queue.findIndex(x => x.username === u);
                if (foundIdx >= 0) vcState.index = foundIdx;
                renderVisualCleaner();
            }
            return;
        }

        const flyDir = action === 'delete' || action === 'archive' ? 'fly-left' : (action === 'keep' ? 'fly-right' : (action === 'push' ? 'fly-up' : ''));
        if (vcState.source === 'crm' && action === 'push') {
            vcState.stats.pushed++;
            window.open('/api/leads/proposal/' + encodeURIComponent(u), '_blank');
            if (vcState.index + 1 < vcState.queue.length) vcState.index++;
            renderVisualCleaner();
            return;
        }

        if (flyDir) await animateVcCardFly(flyDir);

        if (vcState.source === 'hunter') {
            if (action === 'delete') {
                vcState.stats.deleted++;
                vcState.queue = vcState.queue.filter(x => x.username !== u);
                state.poolLeads = (state.poolLeads || []).filter(x => x.username !== u);
                if (vcState.index >= vcState.queue.length) vcState.index = Math.max(0, vcState.queue.length - 1);
                renderVisualCleaner();

                const resp = await fetch('/api/lead-hunter/pool/clear', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ mode: 'list', usernames: [u] })
                });
                const data = await resp.json().catch(() => ({}));
                if (resp.ok && data.success && Array.isArray(data.removedLeads) && data.removedLeads.length) {
                    state.undoStack.unshift({ leads: data.removedLeads, sessionLinks: data.removedSessionLinks || [] });
                    if (state.undoStack.length > 25) state.undoStack.length = 25;
                    renderVisualCleaner();
                }
                return;
            }
            if (action === 'keep') {
                vcState.stats.kept++;
                lead.selected = true;
                await fetch('/api/lead-hunter/pool/select', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ usernames: [u], selected: true })
                }).catch(() => {});
                if (vcState.index + 1 < vcState.queue.length) vcState.index++;
                else vcState.index = 0;
                renderVisualCleaner();
                return;
            }
            if (action === 'push') {
                vcState.stats.pushed++;
                lead.inCrm = true;
                await fetch('/api/lead-hunter/push-to-crm', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ usernames: [u], mode: 'selected' })
                }).catch(() => {});
                if (vcState.filter === 'not_crm') rebuildVcQueue();
                else if (vcState.index + 1 < vcState.queue.length) vcState.index++;
                renderVisualCleaner();
                return;
            }
            vcState.stats.skipped++;
            vcState.index = (vcState.index + 1) % vcState.queue.length;
            renderVisualCleaner();
            return;
        }

        // CRM Mode
        const store = getCrmLeadsStore();
        if (action === 'delete') {
            vcState.stats.deleted++;
            vcState.queue = vcState.queue.filter(x => x.username !== u);
            if (store && Array.isArray(store.allLeads)) store.allLeads = store.allLeads.filter(x => x.username !== u);
            if (store && Array.isArray(store.filteredLeads)) store.filteredLeads = store.filteredLeads.filter(x => x.username !== u);
            if (vcState.index >= vcState.queue.length) vcState.index = Math.max(0, vcState.queue.length - 1);
            await fetch('/api/leads/delete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: u })
            }).catch(() => {});
            renderVisualCleaner();
        } else if (action === 'archive') {
            vcState.stats.deleted++;
            lead.status = 'archived';
            vcState.queue = vcState.queue.filter(x => x.username !== u);
            if (vcState.index >= vcState.queue.length) vcState.index = Math.max(0, vcState.queue.length - 1);
            await fetch('/api/leads/update', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: u, updates: { status: 'archived' } })
            }).catch(() => {});
            renderVisualCleaner();
        } else if (action === 'keep') {
            vcState.stats.kept++;
            lead.isStarred = true;
            await fetch('/api/leads/update', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: u, updates: { isStarred: true } })
            }).catch(() => {});
            if (vcState.index + 1 < vcState.queue.length) vcState.index++;
            else vcState.index = 0;
            renderVisualCleaner();
        } else {
            vcState.stats.skipped++;
            vcState.index = (vcState.index + 1) % vcState.queue.length;
            renderVisualCleaner();
        }
    }

    async function lhVcUndo() {
        if (vcState.source !== 'hunter' || !state.undoStack.length) return;
        const lastEntry = state.undoStack[0];
        const restoredHandle = lastEntry?.leads?.[0]?.username || '';
        await lhUndoLastDelete();
        rebuildVcQueue();
        if (restoredHandle) {
            const idx = vcState.queue.findIndex(x => x.username === restoredHandle);
            if (idx >= 0) vcState.index = idx;
        }
        renderVisualCleaner();
    }

    document.addEventListener('keydown', (e) => {
        if (!vcState.open) return;
        const inspectModal = byId('lhInspectModal');
        const mediaModal = byId('lhMediaPreviewModal');
        const crmModal = byId('leadDossierModal');
        if ((inspectModal && !inspectModal.classList.contains('hidden')) ||
            (mediaModal && !mediaModal.classList.contains('hidden')) ||
            (crmModal && !crmModal.classList.contains('hidden'))) return;
        const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable)) return;

        const k = String(e.key || '').toLowerCase();
        if (e.key === 'Escape') {
            e.preventDefault();
            closeVisualLeadCleaner();
        } else if (e.key === 'ArrowLeft' || k === 'd' || e.key === 'Delete' || e.key === 'Backspace') {
            e.preventDefault();
            lhVcAction('delete');
        } else if (e.key === 'ArrowRight' || k === 'k' || e.key === 'Enter') {
            e.preventDefault();
            lhVcAction('keep');
        } else if (e.key === 'ArrowUp' || k === 'p') {
            e.preventDefault();
            lhVcAction('push');
        } else if (e.key === ' ' || k === 's') {
            e.preventDefault();
            lhVcAction('skip');
        } else if (k === 'e' && vcState.source === 'hunter') {
            e.preventDefault();
            lhVcAction('enrich');
        } else if (k === 'z' && vcState.source === 'hunter') {
            e.preventDefault();
            lhVcUndo();
        }
    });

    function lhApplyReadyForCrmFilter() {
        const contactChk = byId('lhPoolContactOnly');
        const hideCrmChk = byId('lhPoolHideCrm');
        if (contactChk) contactChk.checked = true;
        if (hideCrmChk) hideCrmChk.checked = true;
        refreshLeadHunterStatusAndPool();
        setBanner('Filtered staging pool to prospects with contact info not yet in CRM.');
    }

    window.openVisualLeadCleaner = openVisualLeadCleaner;
    window.closeVisualLeadCleaner = closeVisualLeadCleaner;
    window.lhVcAction = lhVcAction;
    window.lhVcJump = lhVcJump;
    window.lhVcSetFilter = lhVcSetFilter;
    window.lhVcOnFilterChange = lhVcOnFilterChange;
    window.lhVcUndo = lhVcUndo;
    window.lhVcOpenDossier = lhVcOpenDossier;
    window.lhVcOpenMedia = lhVcOpenMedia;

    window.switchLeadsWorkspace = switchLeadsWorkspace;
    window.initLeadHunterView = refreshLeadHunterStatusAndPool;
    window.refreshLeadHunterStatusAndPool = refreshLeadHunterStatusAndPool;
    window.switchLeadHunterTab = switchLeadHunterTab;
    window.switchLeadHunterMoreSubtab = switchLeadHunterMoreSubtab;
    window.switchLeadHunterViewMode = switchLeadHunterViewMode;
    window.switchLeadHunterSession = switchLeadHunterSession;
    window.applyLeadHunterPreset = applyLeadHunterPreset;
    window.runSnowballHunter = runSnowballHunter;
    window.lhSnowballFromRow = lhSnowballFromRow;
    window.runCollectionMiner = runCollectionMiner;
    window.runNicheGeoFinder = runNicheGeoFinder;
    window.runClipLookalikeHunter = runClipLookalikeHunter;
    window.runBulkSeedImport = runBulkSeedImport;
    window.runDeepEnrich = runDeepEnrich;
    window.lhOpenMediaPreview = lhOpenMediaPreview;
    window.lhCloseMediaPreview = lhCloseMediaPreview;
    window.lhOpenInspectModal = lhOpenInspectModal;
    window.lhNavigateInspect = lhNavigateInspect;
    window.lhCloseInspectModal = lhCloseInspectModal;
    window.lhSaveInspectChanges = lhSaveInspectChanges;
    window.lhToggleStar = lhToggleStar;
    window.lhQuickDm = lhQuickDm;
    window.lhPushSingleToCrm = lhPushSingleToCrm;
    window.lhPushSessionToCrm = lhPushSessionToCrm;
    window.lhPushAllSessionsToCrm = lhPushAllSessionsToCrm;
    window.lhRenameCurrentSession = lhRenameCurrentSession;
    window.lhDeleteCurrentSession = lhDeleteCurrentSession;
    window.lhMergeDuplicateSessions = lhMergeDuplicateSessions;
    window.lhDeleteSingle = lhDeleteSingle;
    window.lhUndoLastDelete = lhUndoLastDelete;
    window.lhDeleteSelected = lhDeleteSelected;
    window.lhCleanEmptyOrPrivate = lhCleanEmptyOrPrivate;
    window.lhEnrichMissingMedia = lhEnrichMissingMedia;
    window.lhTriageAction = lhTriageAction;
    window.lhTriageStep = lhTriageStep;
    window.lhToggleOne = lhToggleOne;
    window.lhSelectVisible = lhSelectVisible;
    window.lhClearPool = lhClearPool;
    window.lhPushSelectedToCrm = lhPushSelectedToCrm;
    window.lhExportPackage = lhExportPackage;
    window.lhCopyPitch = lhCopyPitch;
    window.lhEnrichSingle = lhEnrichSingle;
    window.lhApplyReadyForCrmFilter = lhApplyReadyForCrmFilter;
})();
