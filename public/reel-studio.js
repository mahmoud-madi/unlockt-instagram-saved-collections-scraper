/* ==========================================================================
   Unlockt 9:16 Reel Studio — 12 Cinema Formats, 10 Unusual Hooks & FFT Engine
   Runs 100% offline from locally cached MP4s, thumbnails, and vault JSON.
   ========================================================================== */
(function () {
    'use strict';

    const FORMATS = [
        {
            id: 'ai_search_reveal',
            name: 'AI Search Reveal',
            section: 'search',
            sectionLabel: 'AI Search',
            defaultHook: 'typewriter_hud',
            hookHint: 'Drifting vault wall -> typed search -> radial scores -> 9:16 drop',
            desc: 'Types a prompt over a moving thumbnail wall, sweeps a scan beam across real semantic hits, and expands #1.',
            defaultHeadline: 'POV: 15,000 saves & you find THIS in 0.3s'
        },
        {
            id: 'viral_forensic_hud',
            name: 'Live Viral Forensic HUD',
            section: 'ailab',
            sectionLabel: 'AI Viral Lab',
            defaultHook: 'laser_scan',
            hookHint: 'ARRI viewfinder + 0-3s hook ring + live FFT audio & HEX swatches',
            desc: 'Plays your reel inside a cinema camera HUD with real AI hook breakdown, live FFT audio spectrum & HEX palette.',
            defaultHeadline: 'Why this reel went viral (AI Forensic HUD)'
        },
        {
            id: 'vault_wrapped',
            name: 'Vault Wrapped 2026',
            section: 'analytics',
            sectionLabel: 'Analytics',
            defaultHook: 'stamp_impact',
            hookHint: 'Drifting wall -> odometer spin -> bar race -> #1 creator spotlight',
            desc: 'Spotify-Wrapped kinetic numbers with moving backdrop, collection race, top creator card & shutter drop.',
            defaultHeadline: 'Inside my offline Instagram Vault'
        },
        {
            id: 'visual_twin_split',
            name: 'Visual Twin Split-Screen',
            section: 'similar',
            sectionLabel: 'Similar Saves',
            defaultHook: 'curtain_split',
            hookHint: 'Live hero on top + horizontal filmstrip scan -> synced twin lock',
            desc: 'Plays your reference reel on top while gliding a filmstrip scanner below that locks your real visual twin.',
            defaultHeadline: 'Same vibe, different creator (AI Twin Match)'
        },
        {
            id: 'moodboard_cinema',
            name: 'Multi-Reel Moodboard',
            section: 'collections',
            sectionLabel: 'Collections',
            defaultHook: 'clean_minimal',
            hookHint: 'Issue masthead + 3-strip / 2x2 / Hero+3 rail + Pantone HEX cards',
            desc: 'Editorial lookbook playing multiple collection reels in sync with audio-reactive border & Pantone color cards.',
            defaultHeadline: 'ISSUE 01 // COLLECTION MOODBOARD'
        },
        {
            id: 'brand_crm_pitch',
            name: 'Saved Reel -> Client Pitch',
            section: 'leads',
            sectionLabel: 'Brand CRM',
            defaultHook: 'ios_toast',
            hookHint: 'Floating tilted phone playing brand reel -> blurred CRM card -> DM',
            desc: 'Plays a brand reel inside a tilted iPhone linking down to its masked VOXO CRM lead & typing AI pitch.',
            defaultHeadline: 'Turning Instagram Saves into Agency Clients'
        },
        {
            id: 'chaos_to_vault',
            name: 'Expired vs Offline Vault',
            section: 'cache',
            sectionLabel: 'Cache Center',
            defaultHook: 'glitch_tear',
            hookHint: 'Multi-slice RGB glitch expired error -> diagonal laser wipe -> vault',
            desc: 'Corrupts a real reel frame into a glitching Link Expired alert before an emerald laser wipes into offline MP4s.',
            defaultHeadline: 'Creators delete reels. My Vault keeps them forever.'
        },
        {
            id: 'film_35mm_strip',
            name: '35mm Kodak Film Strip',
            section: 'creative',
            sectionLabel: 'Creative Cinema',
            defaultHook: 'film_flash',
            hookHint: 'Kodak 5219 sprockets + grain + rotating 3-2-1 radar leader gate',
            desc: 'Authentic celluloid gate with procedural grain, sprocket perforations, countdown radar & amber halation burn.',
            defaultHeadline: '35mm Vault Roll // Offline Cinema'
        },
        {
            id: 'ios_notification_hook',
            name: 'Lockscreen Alert Morph',
            section: 'creative',
            sectionLabel: 'Viral Social',
            defaultHook: 'ios_toast',
            hookHint: 'Playing reel behind Dynamic Island lockscreen -> tap ripple morph',
            desc: 'Hero reel plays subtly behind the lockscreen as 3 spring alerts land and a finger tap morphs into bright HD.',
            defaultHeadline: 'Stop losing inspiration inside Instagram Saves'
        },
        {
            id: 'magnifier_loupe',
            name: 'Optical Magnifier Bento',
            section: 'creative',
            sectionLabel: 'Editorial Art',
            defaultHook: 'iris_punch',
            hookHint: '3-waypoint 2.2x optical loupe with crosshair -> iris punch open',
            desc: 'Glides a true 2.2x optical glass lens over a 3x5 bento wall with coordinate reticle before iris-punching open.',
            defaultHeadline: 'Hunting down one aesthetic frame out of 15,000'
        },
        {
            id: 'kinetic_receipt',
            name: 'Brutalist Vault Receipt',
            section: 'creative',
            sectionLabel: 'Editorial Poster',
            defaultHook: 'typewriter_hud',
            hookHint: 'Zigzag thermal receipt over reel -> rotated two-half tear split',
            desc: 'Sawtooth Swiss receipt prints live telemetry & barcode before tearing cleanly in opposite angles to reveal video.',
            defaultHeadline: 'RECEIPT #2026 // UNLOCKT STUDIO'
        },
        {
            id: 'beat_cut_trailer',
            name: 'Rhythmic Beat-Cut Trailer',
            section: 'creative',
            sectionLabel: 'Hype Trailer',
            defaultHook: 'stamp_impact',
            hookHint: 'Ken Burns zoom flash-cuts + camera shake + bass vignette drop',
            desc: 'Accelerating beat-cut montage with punchy zoom & shake synced to bold 1-word stamps landing on your hero reel.',
            defaultHeadline: 'SAVE. INDEX. SEARCH. REMIX. OWN. UNLOCKT.'
        }
    ];

    const HOOK_STYLES = [
        { id: 'auto', name: '✨ Format Signature Hook (Auto)' },
        { id: 'glitch_tear', name: '⚡ RGB Split & Glitch Tear' },
        { id: 'laser_scan', name: '🎯 Biometric Laser Reticle Scan' },
        { id: 'iris_punch', name: '⭕ Optical Circle Iris Punch' },
        { id: 'curtain_split', name: '✂️ Center Shutter Curtain Split' },
        { id: 'ios_toast', name: '🔔 Spring Lockscreen Alert Drop' },
        { id: 'stamp_impact', name: '💥 Bold Impact Stamp + Flash' },
        { id: 'typewriter_hud', name: '⌨️ Live Terminal / Query Typewriter' },
        { id: 'film_flash', name: '🎞️ 35mm Celluloid Gate Flash' },
        { id: 'clean_minimal', name: '🧊 Clean Minimal Kinetic Fade' }
    ];

    const THEMES = {
        neon_magenta: { name: 'Neon Magenta / Violet', bg1: '#090714', bg2: '#1a0b2e', accent: '#ec4899', accent2: '#8b5cf6', text: '#ffffff', muted: '#cbd5e1' },
        cyber_cyan: { name: 'Cyber Cyan / Blue', bg1: '#050b14', bg2: '#0b2239', accent: '#38bdf8', accent2: '#22d3ee', text: '#f8fafc', muted: '#94a3b8' },
        gold_noir: { name: 'Champagne Gold Noir', bg1: '#0a0907', bg2: '#1f180c', accent: '#f59e0b', accent2: '#fde047', text: '#fefce8', muted: '#d6d3d1' },
        editorial_paper: { name: 'Swiss Warm Ink', bg1: '#111111', bg2: '#1c1917', accent: '#fb7185', accent2: '#f4f4f5', text: '#fafaf9', muted: '#a8a29e' },
        emerald_vault: { name: 'Emerald Vault Matrix', bg1: '#04100c', bg2: '#07241a', accent: '#10b981', accent2: '#34d399', text: '#ecfdf5', muted: '#a7f3d0' }
    };

    const SECTION_BADGES = {
        all: 'All Sections',
        reelstudio: 'Reel Studio',
        space3d: '3D Space',
        search: 'AI Search',
        ailab: 'AI Viral Lab',
        analytics: 'Analytics',
        similar: 'Similar Saves',
        collections: 'Collections / 5-in-1',
        leads: 'Brand CRM',
        cache: 'Cache Center',
        creative: 'Creative Formats',
        toolshub: 'Super Tools'
    };

    const studio = {
        initialized: false,
        activeTab: 'director',
        selectedFormat: 'ai_search_reveal',
        hookStyle: 'auto',
        themeId: 'neon_magenta',
        collectionId: 'all',
        moodboardLayout: 'strips',
        pacingMode: 'balanced',
        queryText: 'black luxury cinematic reel',
        customHookText: '',
        qualityKey: '1080_60',
        maxHeroSec: 0,
        showWatermark: true,
        demoAudio: true,
        showSafeZone: false,
        focusItemId: '',
        shuffleNonce: 0,
        context: null,
        lastContextKey: '',
        libraryFiles: [],
        libraryFilter: 'all',

        // Playback / Recording engine
        running: false,
        isRecording: false,
        isDemo: false,
        startPerfMs: 0,
        rafId: 0,
        lockedSeed: null,
        heroActivated: false,
        heroSilentPreviewStarted: false,
        auxActivated: false,
        heroDurationSec: 12,
        heroVideoEl: null,
        auxVideoEls: [],
        thumbImages: new Map(),
        paletteSampleTick: 0,
        sampledColors: ['#ec4899', '#8b5cf6', '#38bdf8', '#f59e0b', '#10b981'],
        samplerCanvas: null,
        samplerCtx: null,

        // WebAudio & FFT Analyser & MediaRecorder
        audioCtx: null,
        audioDest: null,
        analyser: null,
        fftBuffer: null,
        keepAliveOsc: null,
        keepAliveGain: null,
        videoSourceMap: typeof WeakMap !== 'undefined' ? new WeakMap() : null,
        mediaRecorder: null,
        recordedChunks: [],
        lastWebmBlob: null,
        lastObjectUrl: ''
    };

    function getCanvasDims() {
        if (studio.qualityKey === '720_60') return { w: 720, h: 1280, fps: 60, bitrate: 12000000 };
        if (studio.qualityKey === '1080_30') return { w: 1080, h: 1920, fps: 30, bitrate: 15000000 };
        return { w: 1080, h: 1920, fps: 60, bitrate: 20000000 };
    }

    function getFormatObj(id) {
        return FORMATS.find(f => f.id === id) || FORMATS[0];
    }

    function effectiveHookStyle(fmt) {
        return studio.hookStyle && studio.hookStyle !== 'auto' ? studio.hookStyle : (fmt.defaultHook || 'clean_minimal');
    }

    function getPacingScale(mode = studio.pacingMode) {
        if (mode === 'snappy') return 0.68;
        if (mode === 'dramatic') return 1.32;
        return 1.0;
    }

    function clamp(v, min, max) {
        return v < min ? min : (v > max ? max : v);
    }

    function easeOutCubic(t) {
        const u = clamp(t, 0, 1);
        return 1 - Math.pow(1 - u, 3);
    }

    function easeInOutCubic(t) {
        const u = clamp(t, 0, 1);
        return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    }

    function easeOutBack(t) {
        const u = clamp(t, 0, 1);
        const c1 = 1.70158;
        const c3 = c1 + 1;
        return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
    }

    function drawRoundRect(ctx, x, y, w, h, r) {
        const safeW = Math.max(1, w);
        const safeH = Math.max(1, h);
        const rad = Math.max(0, Math.min(r, safeW * 0.5, safeH * 0.5));
        ctx.beginPath();
        ctx.moveTo(x + rad, y);
        ctx.arcTo(x + safeW, y, x + safeW, y + safeH, rad);
        ctx.arcTo(x + safeW, y + safeH, x, y + safeH, rad);
        ctx.arcTo(x, y + safeH, x, y, rad);
        ctx.arcTo(x, y, x + safeW, y, rad);
        ctx.closePath();
    }

    function drawCoverMedia(ctx, media, x, y, w, h, radius = 0, zoom = 1) {
        const mw = media?.videoWidth || media?.naturalWidth || media?.width || 0;
        const mh = media?.videoHeight || media?.naturalHeight || media?.height || 0;
        if (!mw || !mh) return false;
        ctx.save();
        if (radius > 0) {
            drawRoundRect(ctx, x, y, w, h, radius);
            ctx.clip();
        } else {
            ctx.beginPath();
            ctx.rect(x, y, w, h);
            ctx.clip();
        }
        const scale = Math.max(w / mw, h / mh) * Math.max(1, zoom || 1);
        const dw = mw * scale;
        const dh = mh * scale;
        const dx = x + (w - dw) * 0.5;
        const dy = y + (h - dh) * 0.5;
        try {
            ctx.drawImage(media, dx, dy, dw, dh);
        } catch (_) {}
        ctx.restore();
        return true;
    }

    function truncateText(ctx, text, maxWidth) {
        const str = String(text || '').replace(/\s+/g, ' ').trim();
        if (!str || maxWidth <= 0) return '';
        if (ctx.measureText(str).width <= maxWidth) return str;
        let lo = 0;
        let hi = str.length;
        while (lo < hi) {
            const mid = (lo + hi + 1) >> 1;
            if (ctx.measureText(str.slice(0, mid) + '…').width <= maxWidth) lo = mid;
            else hi = mid - 1;
        }
        return str.slice(0, Math.max(1, lo)) + '…';
    }

    function wrapTextLines(ctx, text, maxWidth, maxLines = 3) {
        const words = String(text || '').trim().split(/\s+/).filter(Boolean);
        if (!words.length) return [];
        const lines = [];
        let cur = '';
        for (let i = 0; i < words.length; i++) {
            const w = words[i];
            const candidate = cur ? `${cur} ${w}` : w;
            if (ctx.measureText(candidate).width <= maxWidth) {
                cur = candidate;
            } else {
                if (cur) {
                    lines.push(cur);
                    cur = w;
                } else {
                    lines.push(truncateText(ctx, w, maxWidth));
                    cur = '';
                }
                if (lines.length >= maxLines) break;
            }
        }
        if (cur && lines.length < maxLines) lines.push(truncateText(ctx, cur, maxWidth));
        return lines.slice(0, maxLines);
    }

    function escapeHtml(s) {
        return String(s || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function formatBytes(b) {
        const n = Number(b || 0);
        if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
        if (n >= 1024) return `${Math.round(n / 1024)} KB`;
        return `${n} B`;
    }

    function setStatus(text, isBusy = false) {
        const el = document.getElementById('rsStatusText');
        if (el) el.textContent = text;
        const phaseEl = document.getElementById('rsPhasePill');
        if (phaseEl) {
            phaseEl.innerHTML = studio.isRecording
                ? `<span class="rs-rec-dot"></span>REC • ${escapeHtml(text)}`
                : escapeHtml(text);
        }
        const demoBtn = document.getElementById('rsDemoBtn');
        const recBtn = document.getElementById('rsRecordBtn');
        const shufBtn = document.getElementById('rsShuffleBtn');
        const stopBtn = document.getElementById('rsStopBtn');
        if (demoBtn) demoBtn.disabled = studio.running || isBusy;
        if (recBtn) recBtn.disabled = studio.running || isBusy;
        if (shufBtn) shufBtn.disabled = studio.running || isBusy;
        if (stopBtn) stopBtn.disabled = !studio.running;
    }

    function updateLockedTakePill(seed) {
        const pill = document.getElementById('rsLockedTakeInfo');
        if (!pill) return;
        if (!seed || !seed.hero) {
            pill.classList.add('hidden');
            return;
        }
        const fmt = getFormatObj(seed.formatId);
        let desc = `🎯 Locked Take (${fmt.name}): @${seed.hero.username}`;
        if (seed.formatId === 'brand_crm_pitch' && seed.lead) {
            desc = `🏢 Brand Pitch: @${seed.lead.username} (${seed.lead.niche})`;
        } else if (seed.formatId === 'visual_twin_split' && seed.twin) {
            desc = `🪞 Twin Pair: @${seed.hero.username} ↔ @${seed.twin.username} (${seed.twin.similarityScore || 85}% match)`;
        } else if (seed.formatId === 'ai_search_reveal') {
            desc = `🔍 Search Take: "${seed.query}" → @${seed.hero.username} (${seed.hero.matchScore || 90}%)`;
        }
        pill.textContent = desc;
        pill.classList.remove('hidden');
    }

    // ----------------------------------------------------------------------
    // Data Loading (Strictly 100% Offline Vault Data)
    // ----------------------------------------------------------------------
    async function loadStudioContext(collectionId = studio.collectionId, opts = {}) {
        try {
            const qs = new URLSearchParams();
            if (collectionId && collectionId !== 'all') qs.set('collectionId', collectionId);
            const qVal = (opts.q !== undefined ? opts.q : studio.queryText || '').trim();
            if (qVal) qs.set('q', qVal);
            const itemVal = (opts.itemId !== undefined ? opts.itemId : studio.focusItemId || '').trim();
            if (itemVal && itemVal !== 'auto') qs.set('itemId', itemVal);

            const key = qs.toString();
            const res = await fetch(`/api/reel-studio/context${key ? `?${key}` : ''}`);
            if (!res.ok) return studio.context;
            const data = await res.json();
            if (data && data.success) {
                studio.context = data;
                studio.lastContextKey = key;
                populateCollectionSelect(data.collections || []);
                populateHeroReelSelect(data.cachedReels || []);
                if (collectionId && collectionId !== 'all' && (!data.cachedReels || data.cachedReels.length === 0) && !studio.running) {
                    setStatus('Selected collection has 0 cached MP4s — cache videos or switch to All Vault');
                }
            }
        } catch (err) {
            console.warn('[ReelStudio] Context load notice:', err?.message || err);
        }
        return studio.context;
    }

    function populateCollectionSelect(collections) {
        const sel = document.getElementById('rsCollectionSelect');
        if (!sel) return;
        const prev = studio.collectionId || sel.value || 'all';
        const opts = ['<option value="all">🌐 All Cached Collections</option>'];
        (collections || []).forEach(c => {
            if (!c || !c.id) return;
            opts.push(`<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)} (${c.cachedVideoCount || 0} MP4s)</option>`);
        });
        sel.innerHTML = opts.join('');
        if ([...sel.options].some(o => o.value === prev)) {
            sel.value = prev;
        } else {
            sel.value = 'all';
            studio.collectionId = 'all';
        }
    }

    function populateHeroReelSelect(reels) {
        const sel = document.getElementById('rsHeroReelSelect');
        if (!sel) return;
        const prev = studio.focusItemId || sel.value || 'auto';
        const opts = ['<option value="auto">🎲 Auto / Best Match</option>'];
        (reels || []).slice(0, 50).forEach(r => {
            const scoreBadge = r.hasAnalysis && r.viralScore ? ` ★${r.viralScore}` : '';
            opts.push(`<option value="${escapeHtml(r.id)}">@${escapeHtml(r.username)}${scoreBadge}</option>`);
        });
        sel.innerHTML = opts.join('');
        if ([...sel.options].some(o => o.value === prev)) {
            sel.value = prev;
        } else {
            sel.value = 'auto';
            if (prev !== 'auto') studio.focusItemId = '';
        }
    }

    async function refreshReelStudioLibrary() {
        try {
            const res = await fetch('/api/tools/studio-files');
            if (!res.ok) return [];
            const data = await res.json();
            studio.libraryFiles = Array.isArray(data.files) ? data.files : [];
            updateCountsUI();
            renderLibraryGrid();
            return studio.libraryFiles;
        } catch (_) {
            return [];
        }
    }

    function updateCountsUI() {
        const count = (studio.libraryFiles || []).filter(f => f.ext === '.mp4' || f.ext === '.webm').length;
        const topBadge = document.getElementById('topReelStudioCountBadge');
        if (topBadge) {
            topBadge.textContent = String(count);
            topBadge.classList.toggle('hidden', count === 0);
        }
        const tabCount = document.getElementById('rsLibraryTabCount');
        if (tabCount) tabCount.textContent = String(count);
        const totalSize = (studio.libraryFiles || []).reduce((acc, f) => acc + (Number(f.sizeBytes) || 0), 0);
        const statsEl = document.getElementById('rsLibraryStats');
        if (statsEl) {
            statsEl.textContent = `${count} recording${count === 1 ? '' : 's'} • ${formatBytes(totalSize)} on disk`;
        }
    }

    // ----------------------------------------------------------------------
    // UI Rendering (Format Cards, Section Map, Library Grid)
    // ----------------------------------------------------------------------
    function renderFormatCards() {
        const host = document.getElementById('rsFormatsGrid');
        if (!host) return;
        host.innerHTML = FORMATS.map(fmt => `
            <button type="button" class="rs-format-card ${studio.selectedFormat === fmt.id ? 'active' : ''}"
                onclick="selectReelStudioFormat('${fmt.id}')">
                <div class="rs-format-top">
                    <span class="rs-format-name">${escapeHtml(fmt.name)}</span>
                    <span class="rs-format-badge">${escapeHtml(fmt.sectionLabel)}</span>
                </div>
                <div class="rs-format-desc">${escapeHtml(fmt.desc)}</div>
                <div class="rs-format-hook">🎬 ${escapeHtml(fmt.hookHint)}</div>
            </button>
        `).join('');
    }

    function renderSectionMap() {
        const host = document.getElementById('rsSectionMapGrid');
        if (!host) return;
        const entries = [
            { title: '🪐 3D Space Cinema', desc: 'Fly through 3D collection planets, spirals, walls & roulette spins with 6+ camera styles and direct 9:16 recording.', actionLabel: 'Open 3D Space', onClick: "switchView('space3d')" },
            { title: '🧠 AI Search Reveal', desc: 'Drifting vault wall -> auto-typed search -> real EmbeddingGemma match scores flashing in -> 9:16 reel play.', actionLabel: 'Record AI Search', onClick: "openReelStudioPreset('ai_search_reveal', { autoDemo: true })" },
            { title: '⚡ Live Viral Forensic HUD', desc: 'ARRI viewfinder + real AI virality score + 0-3s hook ring + live WebAudio FFT spectrum + HEX swatches.', actionLabel: 'Record Forensic HUD', onClick: "openReelStudioPreset('viral_forensic_hud', { autoDemo: true })" },
            { title: '📊 Vault Wrapped (Analytics)', desc: 'Drifting wall, animated odometer counters, collection bar race, top creator spotlight & beat drop.', actionLabel: 'Record Wrapped', onClick: "openReelStudioPreset('vault_wrapped', { autoDemo: true })" },
            { title: '🪞 Visual Twin Split-Screen', desc: 'Reference reel playing on top while a horizontal filmstrip locks your true EmbeddingGemma 2 visual twin.', actionLabel: 'Record Visual Twin', onClick: "openReelStudioPreset('visual_twin_split', { autoDemo: true })" },
            { title: '🎞️ Collection Moodboard (5-in-1)', desc: 'Editorial lookbook in 3-strip, 2x2 grid, or Hero+3 rail layout with live sampled Pantone color cards.', actionLabel: 'Record Moodboard', onClick: "openReelStudioPreset('moodboard_cinema', { autoDemo: true })" },
            { title: '🏢 Brand CRM Pitch Demo', desc: 'Tilted phone playing the brand reel linking to its masked VOXO CRM lead card & live typed pitch.', actionLabel: 'Record CRM Pitch', onClick: "openReelStudioPreset('brand_crm_pitch', { autoDemo: true })" },
            { title: '💾 Expired vs Cached Vault', desc: 'Corrupted Instagram Link Expired RGB glitch wiping via diagonal laser into your permanent MP4 wall.', actionLabel: 'Record Before/After', onClick: "openReelStudioPreset('chaos_to_vault', { autoDemo: true })" },
            { title: '🎨 Creative Cinema & Viral Social', desc: '35mm Kodak film roll, Lockscreen morph over live video, 2.2x Optical Loupe, Receipt Tear & Beat-Cut Trailer.', actionLabel: 'Explore Studio', onClick: "switchReelStudioTab('director')" }
        ];
        host.innerHTML = entries.map(e => `
            <div class="rs-section-card">
                <div>
                    <h4>${e.title}</h4>
                    <p>${e.desc}</p>
                </div>
                <button type="button" class="rs-btn rs-btn-record" style="flex:0;" onclick="${e.onClick}">🎬 ${e.actionLabel}</button>
            </div>
        `).join('');
    }

    function renderLibraryGrid() {
        const filterRow = document.getElementById('rsLibraryFilters');
        const grid = document.getElementById('rsLibraryGrid');
        if (!grid) return;

        const mediaFiles = (studio.libraryFiles || []).filter(f => f.ext === '.mp4' || f.ext === '.webm');
        const sectionCounts = new Map();
        mediaFiles.forEach(f => {
            const sec = f.section || 'reelstudio';
            sectionCounts.set(sec, (sectionCounts.get(sec) || 0) + 1);
        });

        if (filterRow) {
            const keys = ['all', ...sectionCounts.keys()];
            filterRow.innerHTML = keys.map(k => {
                const label = SECTION_BADGES[k] || k;
                const cnt = k === 'all' ? mediaFiles.length : (sectionCounts.get(k) || 0);
                return `<button type="button" class="rs-filter-pill ${studio.libraryFilter === k ? 'active' : ''}" onclick="filterReelStudioLibrary('${escapeHtml(k)}')">${escapeHtml(label)} (${cnt})</button>`;
            }).join('');
        }

        const shown = studio.libraryFilter === 'all'
            ? mediaFiles
            : mediaFiles.filter(f => (f.section || 'reelstudio') === studio.libraryFilter);

        if (shown.length === 0) {
            grid.innerHTML = `
                <div style="grid-column:1/-1;text-align:center;padding:42px 20px;background:rgba(15,23,42,0.65);border-radius:14px;border:1px dashed rgba(255,255,255,0.14);color:#94a3b8;">
                    <div style="font-size:32px;margin-bottom:8px;">🎬</div>
                    <div style="font-size:15px;font-weight:700;color:#e2e8f0;">No 9:16 recordings in this filter yet</div>
                    <div style="font-size:12.5px;margin-top:4px;">Pick any format in Studio Director (or record inside 3D Space) and hit <b>Record 9:16 MP4</b>.</div>
                </div>
            `;
            return;
        }

        grid.innerHTML = shown.map(f => {
            const secLabel = SECTION_BADGES[f.section] || f.section || 'Studio';
            const titleText = f.formatName || f.title || f.filename;
            const resText = (f.width && f.height) ? `${f.width}×${f.height}` : '9:16';
            const durText = f.durationSec ? `${Number(f.durationSec).toFixed(1)}s` : '';
            const fpsText = f.fps ? `${f.fps}fps` : '';
            const audText = f.hasAudio ? '🔊 Audio' : '🔇 Muted';
            return `
                <div class="rs-lib-card">
                    <div class="rs-lib-video-wrap">
                        <video src="${escapeHtml(f.fileUrl)}" controls preload="metadata" playsinline></video>
                        <span class="rs-lib-section-tag">${escapeHtml(secLabel)}</span>
                    </div>
                    <div class="rs-lib-body">
                        <div class="rs-lib-title" title="${escapeHtml(f.filename)}">${escapeHtml(titleText)}</div>
                        <div class="rs-lib-meta">
                            <span>${escapeHtml(resText)}</span>
                            ${fpsText ? `<span>• ${escapeHtml(fpsText)}</span>` : ''}
                            ${durText ? `<span>• ${escapeHtml(durText)}</span>` : ''}
                            <span>• ${escapeHtml(formatBytes(f.sizeBytes))}</span>
                            <span>• ${audText}</span>
                        </div>
                        <div class="rs-lib-actions">
                            <a href="${escapeHtml(f.downloadUrl)}" download="${escapeHtml(f.filename)}" style="background:linear-gradient(135deg,#ec4899,#8b5cf6);color:#fff;">⬇ Download</a>
                            <button type="button" onclick="deleteReelStudioRecording('${escapeHtml(f.filename)}')" style="background:rgba(239,68,68,0.16);color:#fca5a5;border-color:rgba(239,68,68,0.35);">🗑 Delete</button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }

    function populateSelectors() {
        const hookSel = document.getElementById('rsHookSelect');
        if (hookSel && !hookSel.options.length) {
            hookSel.innerHTML = HOOK_STYLES.map(h => `<option value="${h.id}">${escapeHtml(h.name)}</option>`).join('');
            hookSel.value = studio.hookStyle;
        }
        const themeSel = document.getElementById('rsThemeSelect');
        if (themeSel && !themeSel.options.length) {
            themeSel.innerHTML = Object.entries(THEMES).map(([id, t]) => `<option value="${id}">${escapeHtml(t.name)}</option>`).join('');
            themeSel.value = studio.themeId;
        }
    }

    // ----------------------------------------------------------------------
    // Media, Preload & WebAudio FFT Engine
    // ----------------------------------------------------------------------
    function pickRandomSubset(arr, count, seedOffset = 0) {
        const copy = [...(arr || [])];
        if (!copy.length) return [];
        for (let i = copy.length - 1; i > 0; i--) {
            const r = Math.abs(Math.sin((seedOffset + 1) * (i + 1) * 9301) * 49297) % 1;
            const rand = seedOffset ? r : Math.random();
            const j = Math.floor(rand * (i + 1));
            [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy.slice(0, count);
    }

    function createSeedSnapshot(reuseLocked = false) {
        if (reuseLocked && studio.lockedSeed) {
            return studio.lockedSeed;
        }
        const ctxData = studio.context || {};
        const reelsPool = Array.isArray(ctxData.cachedReels) ? ctxData.cachedReels : [];
        const searchPool = Array.isArray(ctxData.searchMatches) && ctxData.searchMatches.length
            ? ctxData.searchMatches
            : reelsPool.map((r, i) => ({ ...r, matchScore: Math.max(60, 92 - i * 4) }));
        const analyzedPool = Array.isArray(ctxData.analyzedReels) && ctxData.analyzedReels.length
            ? ctxData.analyzedReels
            : reelsPool;
        const simPool = Array.isArray(ctxData.similarReels) ? ctxData.similarReels : [];
        const leads = Array.isArray(ctxData.leads) ? ctxData.leads : [];

        const validLeads = leads.filter(l => l.sampleVideoUrl || l.sampleThumbUrl);
        const leadPool = validLeads.length ? validLeads : leads;
        const pickedLead = leadPool.length
            ? leadPool[(studio.shuffleNonce + Math.floor(Math.random() * leadPool.length)) % leadPool.length]
            : {
                username: 'maison_studio',
                fullName: 'Maison Studio',
                niche: 'Fashion & Apparel',
                phone: '+20 100 555 0192',
                whatsappNumber: '+15550100192',
                email: 'hello@maison-studio.com',
                dealValue: 750
            };

        let hero = null;
        if (studio.selectedFormat === 'brand_crm_pitch' && pickedLead?.sampleVideoUrl && !studio.focusItemId) {
            hero = reelsPool.find(r => r.videoUrl === pickedLead.sampleVideoUrl) || {
                id: pickedLead.sampleReelId || 'lead_sample',
                cleanId: String(pickedLead.sampleReelId || '').split('_')[0],
                username: pickedLead.username,
                fullName: pickedLead.fullName,
                caption: pickedLead.sampleCaption || '',
                videoUrl: pickedLead.sampleVideoUrl,
                thumbnailUrl: pickedLead.sampleThumbUrl,
                type: 'reel',
                hasAnalysis: false,
                viralScore: 91
            };
        }
        if (!hero && studio.focusItemId && studio.focusItemId !== 'auto') {
            hero = ctxData.focusedReel ||
                reelsPool.find(r => String(r.id) === String(studio.focusItemId) || String(r.cleanId) === String(studio.focusItemId)) ||
                null;
        }
        if (!hero && studio.selectedFormat === 'ai_search_reveal' && searchPool.length) {
            const idx = studio.shuffleNonce ? (studio.shuffleNonce % Math.min(4, searchPool.length)) : 0;
            hero = searchPool[idx];
        }
        if (!hero && studio.selectedFormat === 'viral_forensic_hud' && analyzedPool.length) {
            hero = analyzedPool[Math.floor(Math.random() * Math.min(10, analyzedPool.length))];
        }
        if (!hero && reelsPool.length) {
            const topWindow = Math.min(30, reelsPool.length);
            hero = reelsPool[Math.floor(Math.random() * topWindow)];
        }

        const others = pickRandomSubset(reelsPool.filter(r => !hero || r.id !== hero.id), 6);
        const searchCards = studio.selectedFormat === 'ai_search_reveal' && searchPool.length
            ? [hero, ...searchPool.filter(m => !hero || m.id !== hero.id).slice(0, 3)].filter(Boolean)
            : [hero, ...others.slice(0, 3)].filter(Boolean);
        const twin = simPool.find(s => !hero || s.id !== hero.id) || others[0] || hero;
        const pickedReels = hero ? [hero, ...(twin && twin.id !== hero.id ? [twin] : []), ...others.filter(o => !twin || o.id !== twin.id)] : others;
        const thumbs = pickRandomSubset(ctxData.cachedThumbs || [], 20);

        const fmt = getFormatObj(studio.selectedFormat);
        const headline = (studio.customHookText || '').trim() || fmt.defaultHeadline;
        const query = (studio.queryText || '').trim() || 'black luxury cinematic reel';

        const seed = {
            formatId: studio.selectedFormat,
            hookStyle: effectiveHookStyle(fmt),
            themeId: studio.themeId,
            moodboardLayout: studio.moodboardLayout || 'strips',
            pacingScale: getPacingScale(studio.pacingMode),
            headline,
            query,
            hero,
            twin,
            similarReels: simPool,
            searchCards,
            pickedReels,
            thumbs,
            lead: pickedLead,
            summary: ctxData.summary || { totalSaved: 15793, totalCollections: 140, cachedVideosCount: reelsPool.length || 14581 },
            topCollections: (ctxData.topCollections || []).slice(0, 5),
            topCreators: (ctxData.topCreators || []).slice(0, 4)
        };
        studio.lockedSeed = seed;
        updateLockedTakePill(seed);
        return seed;
    }

    function createVideoElement(srcUrl) {
        const v = document.createElement('video');
        v.crossOrigin = 'anonymous';
        v.playsInline = true;
        v.muted = true;
        v.preload = 'auto';
        v.src = srcUrl;
        try { v.load(); } catch (_) {}
        return v;
    }

    function waitForVideoReady(video, timeoutMs = 4500) {
        return new Promise((resolve) => {
            if (!video) return resolve(false);
            if (video.readyState >= 2) return resolve(true);
            let done = false;
            const finish = (ok) => {
                if (done) return;
                done = true;
                video.removeEventListener('canplay', onReady);
                video.removeEventListener('loadeddata', onReady);
                video.removeEventListener('error', onErr);
                clearTimeout(timer);
                resolve(ok);
            };
            const onReady = () => finish(true);
            const onErr = () => finish(false);
            const timer = setTimeout(() => finish(video.readyState >= 1), timeoutMs);
            video.addEventListener('canplay', onReady);
            video.addEventListener('loadeddata', onReady);
            video.addEventListener('error', onErr);
        });
    }

    function preloadImages(urls, timeoutMs = 2200) {
        const list = [...new Set((urls || []).filter(Boolean))];
        if (!list.length || typeof Image === 'undefined') return Promise.resolve();
        const loaders = list.map(u => new Promise((resolve) => {
            if (studio.thumbImages.has(u)) {
                const existing = studio.thumbImages.get(u);
                if (existing && existing.complete) return resolve(true);
            }
            const img = new Image();
            img.crossOrigin = 'anonymous';
            studio.thumbImages.set(u, img);
            let done = false;
            const finish = () => {
                if (done) return;
                done = true;
                resolve(true);
            };
            img.onload = finish;
            img.onerror = finish;
            img.src = u;
        }));
        return Promise.race([
            Promise.all(loaders),
            new Promise(r => setTimeout(r, timeoutMs))
        ]);
    }

    function cleanupMediaElements() {
        if (studio.heroVideoEl) {
            try { studio.heroVideoEl.pause(); studio.heroVideoEl.removeAttribute('src'); studio.heroVideoEl.load(); } catch (_) {}
            studio.heroVideoEl = null;
        }
        (studio.auxVideoEls || []).forEach(v => {
            try { v.pause(); v.removeAttribute('src'); v.load(); } catch (_) {}
        });
        studio.auxVideoEls = [];
        studio.heroActivated = false;
        studio.heroSilentPreviewStarted = false;
        studio.auxActivated = false;
    }

    function primeAudioContextSync(withKeepAlive = false) {
        const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
        if (!AC) return;
        try {
            if (!studio.audioCtx) {
                studio.audioCtx = new AC();
                studio.audioDest = studio.audioCtx.createMediaStreamDestination();
                if (typeof studio.audioCtx.createAnalyser === 'function') {
                    studio.analyser = studio.audioCtx.createAnalyser();
                    studio.analyser.fftSize = 64;
                    studio.analyser.smoothingTimeConstant = 0.78;
                    studio.fftBuffer = new Uint8Array(studio.analyser.frequencyBinCount);
                }
            }
            if (studio.audioCtx.state === 'suspended') {
                studio.audioCtx.resume().catch(() => {});
            }
            if (withKeepAlive && !studio.keepAliveOsc && studio.audioDest) {
                const osc = studio.audioCtx.createOscillator();
                const g = studio.audioCtx.createGain();
                osc.frequency.value = 60;
                g.gain.value = 0.00001;
                osc.connect(g);
                g.connect(studio.audioDest);
                osc.start();
                studio.keepAliveOsc = osc;
                studio.keepAliveGain = g;
            }
        } catch (_) {}
    }

    async function ensureAudioGraph(wantAudio) {
        if (!wantAudio) return null;
        primeAudioContextSync(true);
        if (studio.audioCtx && studio.audioCtx.state === 'suspended') {
            await Promise.race([
                studio.audioCtx.resume().catch(() => {}),
                new Promise(r => setTimeout(r, 250))
            ]);
        }
        return studio.audioDest?.stream || null;
    }

    function connectVideoAudio(videoEl) {
        if (!videoEl || !studio.audioCtx || !studio.videoSourceMap) return;
        const wantGraph = studio.isRecording || studio.demoAudio;
        if (!wantGraph) return;
        try {
            let src = studio.videoSourceMap.get(videoEl);
            if (!src) {
                src = studio.audioCtx.createMediaElementSource(videoEl);
                if (studio.analyser) {
                    src.connect(studio.analyser);
                    if (studio.audioDest) studio.analyser.connect(studio.audioDest);
                    studio.analyser.connect(studio.audioCtx.destination);
                } else {
                    if (studio.audioDest) src.connect(studio.audioDest);
                    src.connect(studio.audioCtx.destination);
                }
                studio.videoSourceMap.set(videoEl, src);
            }
        } catch (_) {}
    }

    function getAudioEnergy(sec = 0) {
        if (studio.analyser && studio.fftBuffer && studio.heroActivated && studio.heroVideoEl && !studio.heroVideoEl.paused) {
            try {
                studio.analyser.getByteFrequencyData(studio.fftBuffer);
                const len = studio.fftBuffer.length;
                let bassSum = 0;
                let midSum = 0;
                let totalSum = 0;
                const bands = [];
                for (let i = 0; i < len; i++) {
                    const v = studio.fftBuffer[i] / 255;
                    totalSum += v;
                    if (i < 5) bassSum += v;
                    else if (i < 16) midSum += v;
                    if (i < 24) bands.push(v);
                }
                if (totalSum > 0.05) {
                    return {
                        bass: clamp(bassSum / 5, 0, 1),
                        mid: clamp(midSum / 11, 0, 1),
                        overall: clamp(totalSum / Math.max(1, len), 0, 1),
                        bands
                    };
                }
            } catch (_) {}
        }
        // Subtle deterministic fallback when audio isn't playing yet or in unit tests
        const bands = [];
        for (let i = 0; i < 24; i++) {
            bands.push(0.22 + 0.55 * Math.abs(Math.sin(sec * 5.0 + i * 0.58)));
        }
        return {
            bass: 0.35 + 0.25 * Math.abs(Math.sin(sec * 3.8)),
            mid: 0.4 + 0.2 * Math.abs(Math.cos(sec * 4.5)),
            overall: 0.35,
            bands
        };
    }

    async function prepareSessionAssets(seed, withAudio) {
        cleanupMediaElements();
        studio.thumbImages.clear();

        const imgUrls = [
            seed.hero?.thumbnailUrl,
            seed.twin?.thumbnailUrl,
            seed.lead?.sampleThumbUrl,
            ...(seed.searchCards || []).map(c => c.thumbnailUrl),
            ...(seed.similarReels || []).slice(0, 6).map(s => s.thumbnailUrl),
            ...(seed.pickedReels || []).slice(0, 8).map(r => r.thumbnailUrl),
            ...(seed.thumbs || []).slice(0, 18).map(t => t.thumbnailUrl)
        ];

        const vidSetup = (async () => {
            if (seed.hero?.videoUrl) {
                studio.heroVideoEl = createVideoElement(seed.hero.videoUrl);
                await waitForVideoReady(studio.heroVideoEl, 5000);
                try {
                    studio.heroVideoEl.pause();
                    studio.heroVideoEl.currentTime = 0;
                } catch (_) {}
                const rawDur = Number(studio.heroVideoEl.duration || 0);
                const naturalDur = Number.isFinite(rawDur) && rawDur >= 2 ? Math.min(rawDur, 45) : 12;
                studio.heroDurationSec = studio.maxHeroSec > 0 ? Math.min(naturalDur, studio.maxHeroSec) : naturalDur;
            } else {
                studio.heroDurationSec = 6;
            }

            const auxSources = [];
            if (seed.formatId === 'visual_twin_split' && seed.twin?.videoUrl) {
                auxSources.push(seed.twin.videoUrl);
            } else if (['moodboard_cinema', 'beat_cut_trailer'].includes(seed.formatId)) {
                seed.pickedReels.slice(1, 4).forEach(r => r?.videoUrl && auxSources.push(r.videoUrl));
            }
            if (auxSources.length) {
                const auxPromises = [];
                auxSources.forEach(src => {
                    const av = createVideoElement(src);
                    av.muted = true;
                    av.loop = true;
                    studio.auxVideoEls.push(av);
                    auxPromises.push(waitForVideoReady(av, 3500).then(() => {
                        try { av.pause(); av.currentTime = 0; } catch (_) {}
                    }));
                });
                await Promise.all(auxPromises);
            }
        })();

        await Promise.all([preloadImages(imgUrls, 2200), vidSetup]);
        if (withAudio || studio.demoAudio) await ensureAudioGraph(Boolean(withAudio));
    }

    function startSilentHeroPreview() {
        const v = studio.heroVideoEl;
        if (!v || studio.heroSilentPreviewStarted || studio.heroActivated) return;
        studio.heroSilentPreviewStarted = true;
        try {
            v.currentTime = 0;
            v.loop = true;
            v.muted = true;
            v.volume = 0;
            const p = v.play();
            if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch (_) {}
    }

    function activateHeroVideoNow(elapsedHeroSec = 0) {
        if (!studio.heroVideoEl || studio.heroActivated) return;
        studio.heroActivated = true;
        studio.heroSilentPreviewStarted = false;
        try {
            studio.heroVideoEl.currentTime = Math.max(0, elapsedHeroSec);
            studio.heroVideoEl.loop = false;
            const wantSound = studio.isRecording || studio.demoAudio;
            studio.heroVideoEl.muted = !wantSound;
            studio.heroVideoEl.volume = wantSound ? 1 : 0;
            if (wantSound) connectVideoAudio(studio.heroVideoEl);
            const p = studio.heroVideoEl.play();
            if (p && typeof p.catch === 'function') {
                p.catch(() => {
                    studio.heroVideoEl.muted = true;
                    studio.heroVideoEl.play().catch(() => {});
                });
            }
        } catch (_) {}
    }

    function activateAuxVideos() {
        if (studio.auxActivated) return;
        studio.auxActivated = true;
        (studio.auxVideoEls || []).forEach(v => {
            try {
                v.currentTime = 0;
                v.muted = true;
                const p = v.play();
                if (p && typeof p.catch === 'function') p.catch(() => {});
            } catch (_) {}
        });
    }

    function sampleVideoPalette(videoEl) {
        studio.paletteSampleTick++;
        if (studio.paletteSampleTick % 16 !== 1 || !videoEl || videoEl.readyState < 2) {
            return studio.sampledColors;
        }
        try {
            if (!studio.samplerCanvas) {
                studio.samplerCanvas = document.createElement('canvas');
                studio.samplerCanvas.width = 24;
                studio.samplerCanvas.height = 24;
                studio.samplerCtx = studio.samplerCanvas.getContext('2d', { willReadFrequently: true });
            }
            const sctx = studio.samplerCtx;
            if (!sctx) return studio.sampledColors;
            sctx.drawImage(videoEl, 0, 0, 24, 24);
            const data = sctx.getImageData(0, 0, 24, 24).data;
            const pts = [[4, 4], [19, 4], [12, 12], [5, 19], [19, 19]];
            studio.sampledColors = pts.map(([px, py]) => {
                const off = (py * 24 + px) * 4;
                return '#' + [data[off], data[off + 1], data[off + 2]].map(c => c.toString(16).padStart(2, '0')).join('');
            });
        } catch (_) {}
        return studio.sampledColors;
    }

    // ----------------------------------------------------------------------
    // Cinema Visual Craft & Shared Hook Transitions (Zero ctx.filter)
    // ----------------------------------------------------------------------
    function drawBackdrop(ctx, w, h, theme, elapsedSec) {
        ctx.save();
        const g = ctx.createLinearGradient(0, 0, w * 0.4, h);
        g.addColorStop(0, theme.bg1);
        g.addColorStop(0.55, theme.bg2);
        g.addColorStop(1, '#04050a');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);

        const ox1 = w * (0.28 + 0.14 * Math.sin(elapsedSec * 0.6));
        const oy1 = h * (0.22 + 0.08 * Math.cos(elapsedSec * 0.5));
        const rad1 = ctx.createRadialGradient(ox1, oy1, 10, ox1, oy1, w * 0.62);
        rad1.addColorStop(0, theme.accent + '3b');
        rad1.addColorStop(1, 'transparent');
        ctx.fillStyle = rad1;
        ctx.fillRect(0, 0, w, h);

        const ox2 = w * (0.72 + 0.12 * Math.cos(elapsedSec * 0.55));
        const oy2 = h * (0.76 + 0.08 * Math.sin(elapsedSec * 0.45));
        const rad2 = ctx.createRadialGradient(ox2, oy2, 10, ox2, oy2, w * 0.58);
        rad2.addColorStop(0, theme.accent2 + '33');
        rad2.addColorStop(1, 'transparent');
        ctx.fillStyle = rad2;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
    }

    function drawMovingMasonryWall(ctx, w, h, thumbs, sec, alpha = 0.24) {
        const list = (thumbs || []).filter(t => t?.thumbnailUrl);
        if (!list.length) return;
        ctx.save();
        ctx.globalAlpha = alpha;
        const cols = 3;
        const gap = w * 0.025;
        const cw = (w + w * 0.12 - gap * (cols + 1)) / cols;
        const ch = cw * 1.48;
        const startX = -w * 0.06;
        for (let c = 0; c < cols; c++) {
            const dir = c % 2 === 0 ? -1 : 1;
            const offset = ((sec * h * 0.055 * dir) % (ch + gap));
            for (let r = -1; r < 5; r++) {
                const idx = Math.abs(c * 7 + r + 10) % list.length;
                const img = studio.thumbImages.get(list[idx].thumbnailUrl);
                const x = startX + gap + c * (cw + gap);
                const y = r * (ch + gap) + offset;
                if (img) drawCoverMedia(ctx, img, x, y, cw, ch, 14);
            }
        }
        ctx.restore();
    }

    function drawProceduralFilmGrain(ctx, w, h, sec, alpha = 0.12) {
        ctx.save();
        ctx.globalAlpha = alpha;
        const seed = Math.floor(sec * 24);
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i < 48; i++) {
            const px = ((Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453) % 1 + 1) % 1 * w;
            const py = ((Math.cos(seed * 4.1414 + i * 31.7) * 24634.6345) % 1 + 1) % 1 * h;
            const sz = (i % 3) + 1.5;
            ctx.fillRect(px, py, sz, sz);
        }
        // Occasional hairline vertical gate scratch
        const lx = (((seed * 37) % 97) / 97) * w;
        ctx.fillStyle = 'rgba(255,240,210,0.22)';
        ctx.fillRect(lx, 0, 1.5, h);
        ctx.restore();
    }

    function drawCornerBrackets(ctx, x, y, w, h, len, color, lw = 3) {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = lw;
        ctx.beginPath();
        // Top-Left
        ctx.moveTo(x, y + len); ctx.lineTo(x, y); ctx.lineTo(x + len, y);
        // Top-Right
        ctx.moveTo(x + w - len, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + len);
        // Bottom-Left
        ctx.moveTo(x, y + h - len); ctx.lineTo(x, y + h); ctx.lineTo(x + len, y + h);
        // Bottom-Right
        ctx.moveTo(x + w - len, y + h); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h - len);
        ctx.stroke();
        ctx.restore();
    }

    function drawCircularArcScore(ctx, cx, cy, rad, pct, label, theme) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(8, 11, 22, 0.85)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = Math.max(4, rad * 0.14);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(cx, cy, rad, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * clamp(pct / 100, 0, 1));
        ctx.strokeStyle = theme.accent2;
        ctx.lineWidth = Math.max(4, rad * 0.14);
        ctx.stroke();

        ctx.font = `900 ${Math.round(rad * 0.54)}px Inter, sans-serif`;
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, cx, cy + 1);
        ctx.restore();
    }

    function drawFloatingPhoneFrame(ctx, media, fallbackImg, cx, cy, pw, ph, tiltRad, accent) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(tiltRad);
        const x = -pw * 0.5;
        const y = -ph * 0.5;

        // Bezel shadow + body
        drawRoundRect(ctx, x - 6, y - 6, pw + 12, ph + 12, 34);
        ctx.fillStyle = '#090d1a';
        ctx.fill();
        ctx.strokeStyle = accent;
        ctx.lineWidth = 4;
        ctx.stroke();

        // Screen content
        let drew = false;
        if (media && media.readyState >= 2) {
            drew = drawCoverMedia(ctx, media, x, y, pw, ph, 28);
        }
        if (!drew && fallbackImg) {
            drew = drawCoverMedia(ctx, fallbackImg, x, y, pw, ph, 28);
        }
        if (!drew) {
            drawRoundRect(ctx, x, y, pw, ph, 28);
            ctx.fillStyle = '#1e293b';
            ctx.fill();
        }

        // Dynamic Island notch
        drawRoundRect(ctx, -pw * 0.18, y + 12, pw * 0.36, Math.max(12, ph * 0.032), 10);
        ctx.fillStyle = '#05070e';
        ctx.fill();
        ctx.restore();
    }

    function drawWatermarkFooter(ctx, w, h, theme) {
        if (!studio.showWatermark) return;
        ctx.save();
        ctx.font = `700 ${Math.round(w * 0.022)}px Inter, sans-serif`;
        const label = 'UNLOCKT • OFFLINE VAULT STUDIO';
        const tw = ctx.measureText(label).width;
        const pw = tw + w * 0.05;
        const ph = h * 0.024;
        const px = (w - pw) * 0.5;
        const py = h - ph - h * 0.02;
        drawRoundRect(ctx, px, py, pw, ph, ph * 0.5);
        ctx.fillStyle = 'rgba(8, 12, 24, 0.8)';
        ctx.fill();
        ctx.strokeStyle = theme.accent + '77';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, w * 0.5, py + ph * 0.52);
        ctx.restore();
    }

    function drawHeadlineBanner(ctx, w, h, text, t, theme, yRatio = 0.125) {
        const alpha = easeOutCubic(clamp(t * 2.8, 0, 1)) * (1 - clamp((t - 0.86) * 6, 0, 1));
        if (alpha <= 0.01) return;
        ctx.save();
        ctx.globalAlpha = alpha;
        const fontSize = Math.round(w * 0.047);
        ctx.font = `900 ${fontSize}px Inter, sans-serif`;
        const lines = wrapTextLines(ctx, text, w * 0.8, 3);
        const lineH = fontSize * 1.24;
        const boxH = lines.length * lineH + h * 0.028;
        const boxW = w * 0.88;
        const bx = (w - boxW) * 0.5;
        const by = h * yRatio - boxH * 0.5 + (1 - easeOutBack(clamp(t * 2.2, 0, 1))) * 26;

        drawRoundRect(ctx, bx, by, boxW, boxH, 24);
        ctx.fillStyle = 'rgba(8, 11, 22, 0.88)';
        ctx.fill();
        ctx.strokeStyle = theme.accent + 'aa';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        ctx.fillStyle = theme.text;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        lines.forEach((ln, idx) => {
            ctx.fillText(ln, w * 0.5, by + h * 0.014 + (idx + 0.5) * lineH);
        });
        ctx.restore();
    }

    function drawTransitionOverlay(ctx, w, h, hookStyle, transProgress, theme) {
        const p = clamp(transProgress, 0, 1);
        if (p <= 0.001 || p >= 0.999) return;
        ctx.save();
        switch (hookStyle) {
            case 'iris_punch': {
                const rad = Math.max(8, w * 1.25 * easeOutCubic(p));
                ctx.fillStyle = '#04060d';
                ctx.globalAlpha = (1 - p) * 0.85;
                ctx.beginPath();
                ctx.rect(0, 0, w, h);
                ctx.arc(w * 0.5, h * 0.5, rad, 0, Math.PI * 2, true);
                ctx.fill();
                ctx.beginPath();
                ctx.arc(w * 0.5, h * 0.5, rad, 0, Math.PI * 2);
                ctx.strokeStyle = theme.accent2;
                ctx.lineWidth = 7 * (1 - p) + 2;
                ctx.stroke();
                break;
            }
            case 'curtain_split': {
                const halfW = w * 0.5 * (1 - easeInOutCubic(p));
                ctx.fillStyle = '#05070e';
                ctx.fillRect(0, 0, halfW, h);
                ctx.fillRect(w - halfW, 0, halfW, h);
                ctx.fillStyle = theme.accent;
                ctx.fillRect(halfW - 3, 0, 3, h);
                ctx.fillRect(w - halfW, 0, 3, h);
                break;
            }
            case 'glitch_tear': {
                if (p < 0.82) {
                    for (let s = 0; s < 14; s++) {
                        const gy = ((s * 0.071 + p * 2.1) % 1) * h;
                        const gh = h * 0.022;
                        ctx.fillStyle = s % 2 === 0 ? '#22d3eeaa' : '#ec4899aa';
                        ctx.fillRect(Math.sin(p * 44 + s) * w * 0.2, gy, w * 0.86, gh);
                    }
                }
                break;
            }
            case 'laser_scan': {
                const sy = p * h;
                const grad = ctx.createLinearGradient(0, sy - h * 0.1, 0, sy + 6);
                grad.addColorStop(0, 'transparent');
                grad.addColorStop(1, theme.accent2 + 'cc');
                ctx.fillStyle = grad;
                ctx.fillRect(0, sy - h * 0.1, w, h * 0.105);
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, sy - 2, w, 5);
                drawCornerBrackets(ctx, w * 0.08, h * 0.08, w * 0.84, h * 0.84, w * 0.08, theme.accent2, 4);
                break;
            }
            case 'ios_toast': {
                const nt = easeOutBack(clamp(1 - p, 0, 1));
                const py = h * 0.06 * nt - h * 0.04;
                drawRoundRect(ctx, w * 0.15, py, w * 0.7, h * 0.048, 24);
                ctx.fillStyle = 'rgba(12, 18, 34, 0.92)';
                ctx.fill();
                ctx.strokeStyle = theme.accent;
                ctx.lineWidth = 2.5;
                ctx.stroke();
                ctx.font = `800 ${Math.round(w * 0.025)}px Inter, sans-serif`;
                ctx.fillStyle = '#fff';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText('⚡ LAUNCHING OFFLINE MASTER...', w * 0.5, py + h * 0.025);
                break;
            }
            case 'typewriter_hud': {
                ctx.fillStyle = 'rgba(8, 12, 24, 0.68)';
                ctx.globalAlpha = 1 - p;
                ctx.fillRect(0, h * 0.45, w, h * 0.09);
                ctx.fillStyle = theme.accent2;
                ctx.fillRect(w * 0.1, h * 0.52, w * 0.8 * p, 5);
                ctx.font = `700 ${Math.round(w * 0.027)}px monospace`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(`[LOCK_TARGET] ${(p * 100).toFixed(0)}% READY`, w * 0.5, h * 0.485);
                break;
            }
            case 'film_flash': {
                const warm = p < 0.48 ? (1 - p / 0.48) : 0;
                ctx.fillStyle = `rgba(251, 191, 36, ${warm * 0.7})`;
                ctx.fillRect(0, 0, w, h);
                break;
            }
            case 'stamp_impact': {
                const flash = p < 0.32 ? (1 - p / 0.32) : 0;
                ctx.fillStyle = `rgba(255,255,255,${flash * 0.76})`;
                ctx.fillRect(0, 0, w, h);
                break;
            }
            case 'clean_minimal':
            default: {
                ctx.fillStyle = `rgba(6, 9, 18, ${(1 - p) * 0.55})`;
                ctx.fillRect(0, 0, w, h);
                break;
            }
        }
        ctx.restore();
    }

    // ----------------------------------------------------------------------
    // 12 Cinema Format Renderers (Motion on Frame 0 + Pacing + Audio FFT)
    // ----------------------------------------------------------------------
    function renderFullHeroVideo(ctx, w, h, seed, theme, heroElapsed, statusLabel = '', zoom = 1) {
        if (studio.heroVideoEl && studio.heroVideoEl.readyState >= 2) {
            drawCoverMedia(ctx, studio.heroVideoEl, 0, 0, w, h, 0, zoom);
        } else {
            const thumb = seed.hero?.thumbnailUrl ? studio.thumbImages.get(seed.hero.thumbnailUrl) : null;
            if (!thumb || !drawCoverMedia(ctx, thumb, 0, 0, w, h, 0, zoom)) {
                drawBackdrop(ctx, w, h, theme, heroElapsed);
            }
        }

        ctx.save();
        const topGrad = ctx.createLinearGradient(0, 0, 0, h * 0.18);
        topGrad.addColorStop(0, 'rgba(0,0,0,0.62)');
        topGrad.addColorStop(1, 'transparent');
        ctx.fillStyle = topGrad;
        ctx.fillRect(0, 0, w, h * 0.18);

        const botGrad = ctx.createLinearGradient(0, h * 0.74, 0, h);
        botGrad.addColorStop(0, 'transparent');
        botGrad.addColorStop(1, 'rgba(0,0,0,0.84)');
        ctx.fillStyle = botGrad;
        ctx.fillRect(0, h * 0.74, w, h * 0.26);

        const uname = seed.hero?.username ? `@${seed.hero.username}` : '@unlockt_vault';
        ctx.font = `800 ${Math.round(w * 0.033)}px Inter, sans-serif`;
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(truncateText(ctx, uname, w * 0.85), w * 0.06, h * 0.875);
        if (statusLabel) {
            ctx.font = `600 ${Math.round(w * 0.024)}px Inter, sans-serif`;
            ctx.fillStyle = theme.accent2;
            ctx.fillText(truncateText(ctx, statusLabel, w * 0.88), w * 0.06, h * 0.905);
        }
        ctx.restore();
    }

    function drawAiSearchReveal(ctx, w, h, seed, theme, sec) {
        const ps = seed.pacingScale || 1;
        const introDur = 4.2 * ps;
        if (sec < introDur) {
            const np = sec / ps; // normalized 0..4.2 pacing clock
            drawBackdrop(ctx, w, h, theme, sec);
            drawMovingMasonryWall(ctx, w, h, seed.thumbs, sec, 0.22);
            ctx.save();
            ctx.fillStyle = 'rgba(5, 7, 15, 0.56)';
            ctx.fillRect(0, 0, w, h);

            drawHeadlineBanner(ctx, w, h, seed.headline, sec / introDur, theme, 0.115);

            // Raycast frosted search bar
            const barW = w * 0.86;
            const barH = h * 0.065;
            const bx = (w - barW) * 0.5;
            const by = h * 0.21;
            drawRoundRect(ctx, bx, by, barW, barH, 28);
            ctx.fillStyle = 'rgba(12, 18, 34, 0.94)';
            ctx.fill();
            ctx.strokeStyle = theme.accent;
            ctx.lineWidth = 3;
            ctx.stroke();

            const typedFrac = clamp(np / 1.25, 0, 1);
            const shownChars = Math.floor(seed.query.length * typedFrac);
            const cursor = Math.floor(sec * 3.5) % 2 === 0 ? '|' : '';
            ctx.font = `700 ${Math.round(w * 0.032)}px Inter, sans-serif`;
            ctx.fillStyle = '#ffffff';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(truncateText(ctx, `🔍  ${seed.query.slice(0, shownChars)}${cursor}`, barW - w * 0.08), bx + w * 0.04, by + barH * 0.52);

            if (np > 0.95) {
                ctx.font = `700 ${Math.round(w * 0.022)}px Inter, sans-serif`;
                ctx.fillStyle = theme.accent2;
                ctx.textAlign = 'center';
                ctx.fillText('⚡ EmbeddingGemma 2 Vector Search • 0.28s', w * 0.5, by + barH + h * 0.022);
            }

            // 4 Real Semantic Match Cards with Circular Match Arc
            const cards = seed.searchCards && seed.searchCards.length ? seed.searchCards : seed.pickedReels.slice(0, 4);
            const cardW = w * 0.4;
            const cardH = cardW * 1.46;
            const startY = h * 0.335;
            const gapX = w * 0.05;
            const gapY = h * 0.024;
            const leftX = (w - cardW * 2 - gapX) * 0.5;

            cards.slice(0, 4).forEach((c, idx) => {
                const appearT = clamp((np - 1.1 - idx * 0.15) / 0.44, 0, 1);
                if (appearT <= 0) return;
                const col = idx % 2;
                const row = Math.floor(idx / 2);
                const cx = leftX + col * (cardW + gapX);
                const cy = startY + row * (cardH + gapY) + (1 - easeOutBack(appearT)) * 54;

                ctx.save();
                ctx.globalAlpha = easeOutCubic(appearT);
                const thumb = c.thumbnailUrl ? studio.thumbImages.get(c.thumbnailUrl) : null;
                if (!thumb || !drawCoverMedia(ctx, thumb, cx, cy, cardW, cardH, 22)) {
                    drawRoundRect(ctx, cx, cy, cardW, cardH, 22);
                    ctx.fillStyle = '#1e293b';
                    ctx.fill();
                }
                drawRoundRect(ctx, cx, cy, cardW, cardH, 22);
                ctx.strokeStyle = idx === 0 && np > 2.2 ? theme.accent2 : 'rgba(255,255,255,0.24)';
                ctx.lineWidth = idx === 0 && np > 2.2 ? 6 : 2;
                ctx.stroke();

                if (idx === 0 && np > 2.2) {
                    drawCornerBrackets(ctx, cx - 8, cy - 8, cardW + 16, cardH + 16, w * 0.04, theme.accent2, 4);
                }

                const scorePct = c.matchScore || (94 - idx * 5);
                drawCircularArcScore(ctx, cx + cardW - w * 0.055, cy + w * 0.055, w * 0.038, scorePct * appearT, `${scorePct}%`, theme);

                drawRoundRect(ctx, cx + 12, cy + cardH - h * 0.036, cardW - 24, h * 0.026, 10);
                ctx.fillStyle = 'rgba(6, 9, 18, 0.85)';
                ctx.fill();
                ctx.fillStyle = '#f8fafc';
                ctx.font = `700 ${Math.round(w * 0.021)}px Inter, sans-serif`;
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';
                ctx.fillText(truncateText(ctx, `@${c.username || 'creator'}`, cardW - 44), cx + 22, cy + cardH - h * 0.022);
                ctx.restore();
            });

            if (np > 3.35) {
                const zt = easeInOutCubic((np - 3.35) / 0.85);
                const curX = leftX * (1 - zt);
                const curY = startY * (1 - zt);
                const curW = cardW + (w - cardW) * zt;
                const curH = cardH + (h - cardH) * zt;
                const thumb = seed.hero?.thumbnailUrl ? studio.thumbImages.get(seed.hero.thumbnailUrl) : null;
                if (thumb) drawCoverMedia(ctx, thumb, curX, curY, curW, curH, 22 * (1 - zt));
                drawTransitionOverlay(ctx, w, h, seed.hookStyle, zt, theme);
            }
            ctx.restore();
            return { phase: 'intro', label: 'AI Search Intro' };
        }

        const heroElapsed = sec - introDur;
        activateHeroVideoNow(heroElapsed);
        const audio = getAudioEnergy(sec);
        renderFullHeroVideo(ctx, w, h, seed, theme, heroElapsed, `🔍 "${seed.query}" • ${seed.hero?.matchScore || 94}% Semantic Match`, 1 + audio.bass * 0.025);
        if (heroElapsed < 0.4) {
            drawTransitionOverlay(ctx, w, h, seed.hookStyle, 0.5 + heroElapsed / 0.8, theme);
        }
        return { phase: 'hero', heroElapsed, label: 'Playing Top Match' };
    }

    function drawViralForensicHud(ctx, w, h, seed, theme, sec) {
        const heroElapsed = sec;
        activateHeroVideoNow(heroElapsed);
        const audio = getAudioEnergy(sec);
        renderFullHeroVideo(ctx, w, h, seed, theme, heroElapsed, seed.hero?.genre ? `⚡ ${seed.hero.genre} • AI Forensic HUD` : '⚡ Live AI Forensic Telemetry', 1 + audio.bass * 0.02);

        const colors = sampleVideoPalette(studio.heroVideoEl);
        const viralScore = seed.hero?.viralScore > 0 ? seed.hero.viralScore : 94;
        const hookType = seed.hero?.hookType || 'Pattern-Interrupt Visual';

        ctx.save();
        // ARRI Viewfinder Corner Brackets & REC Timecode
        drawCornerBrackets(ctx, w * 0.035, h * 0.028, w * 0.93, h * 0.915, w * 0.045, theme.accent2 + '88', 2.5);
        const totalFrames = Math.floor(sec * 60);
        const hh = String(Math.floor(sec / 3600)).padStart(2, '0');
        const mm = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
        const ss = String(Math.floor(sec % 60)).padStart(2, '0');
        const ff = String(totalFrames % 60).padStart(2, '0');
        ctx.font = `700 ${Math.round(w * 0.02)}px monospace`;
        ctx.fillStyle = '#fca5a5';
        ctx.textAlign = 'left';
        ctx.fillText(`● REC  ${hh}:${mm}:${ss}:${ff}`, w * 0.06, h * 0.042);

        // Top Forensic Bar
        drawRoundRect(ctx, w * 0.05, h * 0.056, w * 0.9, h * 0.078, 22);
        ctx.fillStyle = 'rgba(7, 10, 20, 0.85)';
        ctx.fill();
        ctx.strokeStyle = theme.accent + '99';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.font = `900 ${Math.round(w * 0.035)}px Inter, sans-serif`;
        ctx.fillStyle = theme.accent2;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`VIRAL SCORE ${viralScore}/100`, w * 0.085, h * 0.083);
        ctx.font = `600 ${Math.round(w * 0.022)}px Inter, sans-serif`;
        ctx.fillStyle = '#e2e8f0';
        ctx.fillText(truncateText(ctx, `Hook: ${hookType}`, w * 0.64), w * 0.085, h * 0.112);

        // 0-3s Hook Retention Ring
        const pct = clamp(sec / 3.0, 0, 1);
        drawCircularArcScore(ctx, w * 0.86, h * 0.095, w * 0.03, pct * 100, sec < 3 ? `${(3 - sec).toFixed(1)}s` : 'LOCK', theme);

        if (sec < 3.8) {
            drawHeadlineBanner(ctx, w, h, seed.headline, sec / 3.8, theme, 0.21);
        } else if (seed.hero?.hookSummary && sec < 8.5) {
            drawHeadlineBanner(ctx, w, h, `💡 ${seed.hero.hookSummary}`, clamp((sec - 3.8) / 4.7, 0, 1), theme, 0.2);
        }

        // Real WebAudio FFT 24-Band Spectrum
        const bars = 24;
        const bw = (w * 0.88) / bars;
        const byBase = h * 0.758;
        for (let i = 0; i < bars; i++) {
            const bandVal = audio.bands[i % audio.bands.length] || 0.3;
            const bh = Math.max(4, h * 0.045 * bandVal);
            ctx.fillStyle = i % 3 === 0 ? theme.accent : theme.accent2;
            ctx.globalAlpha = 0.86;
            ctx.fillRect(w * 0.06 + i * bw, byBase - bh, bw * 0.65, bh);
        }
        ctx.globalAlpha = 1;

        // Live 5-Color Swatches + HEX codes
        const swW = w * 0.16;
        const swH = h * 0.022;
        const startX = w * 0.06;
        const swY = h * 0.778;
        ctx.font = `700 ${Math.round(w * 0.017)}px monospace`;
        ctx.textAlign = 'center';
        colors.forEach((hex, idx) => {
            const x = startX + idx * (swW + w * 0.019);
            drawRoundRect(ctx, x, swY, swW, swH, 8);
            ctx.fillStyle = hex;
            ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.4)';
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.fillStyle = '#e2e8f0';
            ctx.fillText(hex.toUpperCase(), x + swW * 0.5, swY + swH + h * 0.014);
        });

        // Live Playback Timeline Scrubber
        const dur = Math.max(1, studio.heroDurationSec || 12);
        const prog = clamp(heroElapsed / dur, 0, 1);
        drawRoundRect(ctx, w * 0.06, h * 0.835, w * 0.88, 6, 3);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fill();
        drawRoundRect(ctx, w * 0.06, h * 0.835, Math.max(6, w * 0.88 * prog), 6, 3);
        ctx.fillStyle = theme.accent;
        ctx.fill();

        if (sec < 0.8) {
            drawTransitionOverlay(ctx, w, h, seed.hookStyle, sec / 0.8, theme);
        }
        ctx.restore();
        return { phase: 'hero', heroElapsed, label: 'Forensic HUD Active' };
    }

    function drawVaultWrapped(ctx, w, h, seed, theme, sec) {
        const ps = seed.pacingScale || 1;
        const introDur = 5.4 * ps;
        if (sec < introDur) {
            const np = sec / ps;
            drawBackdrop(ctx, w, h, theme, sec);
            drawMovingMasonryWall(ctx, w, h, seed.thumbs, sec, 0.16);
            ctx.save();
            ctx.fillStyle = 'rgba(5, 7, 15, 0.58)';
            ctx.fillRect(0, 0, w, h);

            drawHeadlineBanner(ctx, w, h, seed.headline, sec / introDur, theme, 0.115);

            const spinT = easeOutCubic(clamp(np / 1.7, 0, 1));
            const savedCount = Math.round((seed.summary.totalSaved || 15000) * spinT);
            const colCount = Math.round((seed.summary.totalCollections || 100) * spinT);

            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = `900 ${Math.round(w * 0.135)}px Inter, sans-serif`;
            ctx.fillStyle = theme.accent2;
            ctx.fillText(savedCount.toLocaleString(), w * 0.5, h * 0.265);

            ctx.font = `700 ${Math.round(w * 0.029)}px Inter, sans-serif`;
            ctx.fillStyle = '#e2e8f0';
            ctx.fillText(`SAVED ITEMS • ${colCount} COLLECTIONS • ${seed.summary.cachedVideosCount || 0} MP4s`, w * 0.5, h * 0.335);

            const cols = seed.topCollections.length
                ? seed.topCollections
                : [{ name: 'Design', count: 1400 }, { name: 'Models', count: 980 }, { name: 'Motion', count: 620 }];
            const maxC = Math.max(...cols.map(c => c.count || 1), 1);

            cols.slice(0, 4).forEach((col, idx) => {
                const bt = easeOutCubic(clamp((np - 0.9 - idx * 0.18) / 0.85, 0, 1));
                const ry = h * (0.395 + idx * 0.075);
                const barH = h * 0.052;
                const fullW = w * 0.84;
                const fillW = fullW * ((col.count || 1) / maxC) * bt;

                drawRoundRect(ctx, w * 0.08, ry, fullW, barH, 16);
                ctx.fillStyle = 'rgba(255,255,255,0.08)';
                ctx.fill();

                drawRoundRect(ctx, w * 0.08, ry, Math.max(24, fillW), barH, 16);
                ctx.fillStyle = idx === 0 ? theme.accent : theme.accent2 + 'cc';
                ctx.fill();

                ctx.font = `800 ${Math.round(w * 0.028)}px Inter, sans-serif`;
                ctx.fillStyle = '#ffffff';
                ctx.textAlign = 'left';
                ctx.fillText(truncateText(ctx, `#${idx + 1} ${col.name}`, fullW * 0.68), w * 0.105, ry + barH * 0.52);
                ctx.textAlign = 'right';
                ctx.fillText(Math.round((col.count || 0) * bt).toLocaleString(), w * 0.895, ry + barH * 0.52);
            });

            const topCreator = seed.topCreators?.[0];
            if (topCreator && np > 2.0) {
                const ct = easeOutBack(clamp((np - 2.0) / 0.5, 0, 1));
                const cy = h * 0.72 + (1 - ct) * 35;
                drawRoundRect(ctx, w * 0.08, cy, w * 0.84, h * 0.095, 22);
                ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
                ctx.fill();
                ctx.strokeStyle = theme.accent;
                ctx.lineWidth = 2.5;
                ctx.stroke();

                ctx.textAlign = 'left';
                ctx.font = `700 ${Math.round(w * 0.023)}px Inter, sans-serif`;
                ctx.fillStyle = theme.accent2;
                ctx.fillText('👑 #1 MOST SAVED CREATOR', w * 0.12, cy + h * 0.032);
                ctx.font = `900 ${Math.round(w * 0.038)}px Inter, sans-serif`;
                ctx.fillStyle = '#fff';
                ctx.fillText(`@${topCreator.username} • ${topCreator.count} saves`, w * 0.12, cy + h * 0.067);
            }

            if (np > 4.6) {
                drawTransitionOverlay(ctx, w, h, seed.hookStyle, (np - 4.6) / 0.8, theme);
            }
            ctx.restore();
            return { phase: 'intro', label: 'Vault Wrapped Stats' };
        }

        const heroElapsed = sec - introDur;
        activateHeroVideoNow(heroElapsed);
        renderFullHeroVideo(ctx, w, h, seed, theme, heroElapsed, '📊 Top Collection Winner • Vault Wrapped');
        return { phase: 'hero', heroElapsed, label: 'Wrapped Highlight Reel' };
    }

    function drawVisualTwinSplit(ctx, w, h, seed, theme, sec) {
        const ps = seed.pacingScale || 1;
        const halfH = h * 0.5;
        const scanDur = 2.6 * ps;
        activateHeroVideoNow(sec);
        if (sec >= scanDur) activateAuxVideos();
        const audio = getAudioEnergy(sec);

        if (studio.heroVideoEl && studio.heroVideoEl.readyState >= 2) {
            drawCoverMedia(ctx, studio.heroVideoEl, 0, 0, w, halfH, 0);
        } else {
            const hImg = seed.hero?.thumbnailUrl ? studio.thumbImages.get(seed.hero.thumbnailUrl) : null;
            if (!hImg || !drawCoverMedia(ctx, hImg, 0, 0, w, halfH, 0)) {
                drawBackdrop(ctx, w, halfH, theme, sec);
            }
        }

        const auxVid = studio.auxVideoEls[0];
        const twinPct = seed.twin?.similarityScore || 86;
        if (sec < scanDur) {
            // Horizontal gliding filmstrip roulette of vault candidates!
            const scanPool = (seed.similarReels && seed.similarReels.length) ? seed.similarReels : (seed.thumbs || []);
            ctx.save();
            ctx.translate(0, halfH);
            drawBackdrop(ctx, w, halfH, theme, sec);
            const tileW = w * 0.44;
            const tileH = halfH * 0.82;
            const gap = w * 0.04;
            const slideOffset = (sec / scanDur) * (tileW + gap) * 6;
            for (let k = -1; k < 4; k++) {
                const idx = (k + Math.floor(sec * 4) + 10) % Math.max(1, scanPool.length);
                const tImg = scanPool[idx]?.thumbnailUrl ? studio.thumbImages.get(scanPool[idx].thumbnailUrl) : null;
                const tx = (k * (tileW + gap) - (slideOffset % (tileW + gap))) + w * 0.28;
                const ty = (halfH - tileH) * 0.5;
                if (tImg) drawCoverMedia(ctx, tImg, tx, ty, tileW, tileH, 20);
                drawRoundRect(ctx, tx, ty, tileW, tileH, 20);
                ctx.strokeStyle = theme.accent2 + '88';
                ctx.lineWidth = 3;
                ctx.stroke();
            }
            const pct = Math.min(twinPct, Math.round(52 + (sec / scanDur) * (twinPct - 52)));
            drawRoundRect(ctx, w * 0.2, halfH * 0.42, w * 0.6, h * 0.068, 22);
            ctx.fillStyle = 'rgba(6, 10, 22, 0.9)';
            ctx.fill();
            ctx.strokeStyle = theme.accent2;
            ctx.lineWidth = 3;
            ctx.stroke();
            ctx.font = `900 ${Math.round(w * 0.034)}px Inter, sans-serif`;
            ctx.fillStyle = theme.accent2;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`SCANNING VECTORS... ${pct}%`, w * 0.5, halfH * 0.42 + h * 0.034);
            ctx.restore();
        } else if (auxVid && auxVid.readyState >= 2) {
            drawCoverMedia(ctx, auxVid, 0, halfH, w, halfH, 0);
        } else {
            const twinThumb = seed.twin?.thumbnailUrl ? studio.thumbImages.get(seed.twin.thumbnailUrl) : null;
            if (!twinThumb || !drawCoverMedia(ctx, twinThumb, 0, halfH, w, halfH, 0)) {
                drawBackdrop(ctx, w, halfH, theme, sec);
            }
        }

        // Audio-reactive glowing center seam
        ctx.save();
        ctx.fillStyle = theme.accent;
        ctx.fillRect(0, halfH - (3 + audio.bass * 4), w, 6 + audio.bass * 8);
        drawRoundRect(ctx, w * 0.22, halfH - h * 0.027, w * 0.56, h * 0.054, 26);
        ctx.fillStyle = 'rgba(9, 12, 24, 0.94)';
        ctx.fill();
        ctx.strokeStyle = theme.accent;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.font = `900 ${Math.round(w * 0.028)}px Inter, sans-serif`;
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(sec < scanDur ? '🔍 MATCHING EMBEDDINGS...' : `🪞 ${twinPct}% VISUAL TWIN`, w * 0.5, halfH);

        ctx.font = `800 ${Math.round(w * 0.025)}px Inter, sans-serif`;
        ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        if (seed.hero?.username) ctx.fillText(`@${seed.hero.username} (Reference)`, w * 0.05, h * 0.055);
        if (sec >= scanDur && seed.twin?.username) ctx.fillText(`@${seed.twin.username} (${twinPct}% Match)`, w * 0.05, halfH + h * 0.055);
        ctx.restore();

        if (sec < 3.2 * ps) {
            drawHeadlineBanner(ctx, w, h, seed.headline, sec / (3.2 * ps), theme, 0.14);
        }
        if (sec >= scanDur && sec < scanDur + 0.55) {
            drawTransitionOverlay(ctx, w, h, seed.hookStyle, (sec - scanDur) / 0.55, theme);
        }
        return { phase: 'hero', heroElapsed: sec, label: 'Dual Split Playback' };
    }

    function drawMoodboardCinema(ctx, w, h, seed, theme, sec) {
        drawBackdrop(ctx, w, h, theme, sec);
        activateHeroVideoNow(sec);
        activateAuxVideos();
        const audio = getAudioEnergy(sec);

        const vids = [studio.heroVideoEl, ...studio.auxVideoEls].filter(Boolean);
        const layout = seed.moodboardLayout || 'strips';

        ctx.save();
        ctx.font = `900 ${Math.round(w * 0.04)}px Inter, sans-serif`;
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(truncateText(ctx, seed.headline, w * 0.88), w * 0.5, h * 0.072);

        const drawTile = (idx, x, y, tw, th, animShift = 0) => {
            const v = vids[idx] || vids[0];
            let drew = false;
            if (v && v.readyState >= 2) drew = drawCoverMedia(ctx, v, x + animShift, y, tw, th, 22);
            if (!drew) {
                const r = seed.pickedReels[idx] || seed.pickedReels[0];
                const img = r?.thumbnailUrl ? studio.thumbImages.get(r.thumbnailUrl) : null;
                if (img) drawCoverMedia(ctx, img, x + animShift, y, tw, th, 22);
            }
            drawRoundRect(ctx, x + animShift, y, tw, th, 22);
            ctx.strokeStyle = idx === 0 ? theme.accent : 'rgba(255,255,255,0.22)';
            ctx.lineWidth = idx === 0 ? (3.5 + audio.bass * 3.5) : 2;
            ctx.stroke();

            const uname = seed.pickedReels[idx]?.username;
            if (uname) {
                ctx.font = `700 ${Math.round(w * 0.022)}px Inter, sans-serif`;
                ctx.fillStyle = 'rgba(255,255,255,0.92)';
                ctx.textAlign = 'left';
                ctx.fillText(truncateText(ctx, `@${uname}`, tw - 32), x + animShift + 16, y + th - 20);
            }
        };

        const topM = h * 0.125;
        const botM = h * 0.11;
        const usableH = h - topM - botM;

        if (layout === 'grid2x2') {
            const gap = w * 0.032;
            const cw = (w - w * 0.1 - gap) / 2;
            const ch = (usableH - gap) / 2;
            for (let i = 0; i < 4; i++) {
                const col = i % 2;
                const row = Math.floor(i / 2);
                const pop = easeOutBack(clamp((sec - i * 0.12) / 0.5, 0, 1));
                drawTile(i, w * 0.05 + col * (cw + gap), topM + row * (ch + gap) + (1 - pop) * 40, cw, ch, 0);
            }
        } else if (layout === 'hero_rail') {
            const gap = h * 0.014;
            const mainH = usableH * 0.66;
            const railH = usableH - mainH - gap;
            const railW = (w * 0.9 - w * 0.04) / 3;
            drawTile(0, w * 0.05, topM, w * 0.9, mainH, 0);
            for (let i = 1; i <= 3; i++) {
                drawTile(i, w * 0.05 + (i - 1) * (railW + w * 0.02), topM + mainH + gap, railW, railH, 0);
            }
        } else {
            const gap = h * 0.014;
            const stripH = (usableH - gap * 2) / 3;
            for (let i = 0; i < 3; i++) {
                const slideIn = easeOutBack(clamp((sec - i * 0.15) / 0.55, 0, 1));
                const shift = (1 - slideIn) * (i % 2 === 0 ? -w * 0.35 : w * 0.35);
                drawTile(i, w * 0.05, topM + i * (stripH + gap), w * 0.9, stripH, shift);
            }
        }

        const colors = sampleVideoPalette(studio.heroVideoEl);
        const swW = (w * 0.9 - w * 0.04) / 5;
        ctx.font = `700 ${Math.round(w * 0.016)}px monospace`;
        ctx.textAlign = 'center';
        colors.forEach((hex, idx) => {
            const sx = w * 0.05 + idx * (swW + w * 0.01);
            drawRoundRect(ctx, sx, h * 0.905, swW, h * 0.02, 8);
            ctx.fillStyle = hex;
            ctx.fill();
            ctx.fillStyle = '#cbd5e1';
            ctx.fillText(hex.toUpperCase(), sx + swW * 0.5, h * 0.938);
        });
        ctx.restore();
        return { phase: 'hero', heroElapsed: sec, label: 'Moodboard Playing' };
    }

    function drawBrandCrmPitch(ctx, w, h, seed, theme, sec) {
        const ps = seed.pacingScale || 1;
        const introDur = 4.8 * ps;

        if (sec < introDur) {
            startSilentHeroPreview(); // Muted silent loop inside floating tilted iPhone
            const np = sec / ps;
            drawBackdrop(ctx, w, h, theme, sec);
            drawMovingMasonryWall(ctx, w, h, seed.thumbs, sec, 0.14);
            ctx.save();
            ctx.fillStyle = 'rgba(5, 8, 18, 0.56)';
            ctx.fillRect(0, 0, w, h);

            drawHeadlineBanner(ctx, w, h, seed.headline, sec / introDur, theme, 0.105);

            // Floating tilted live phone frame on top!
            const pw = w * 0.36;
            const ph = pw * 1.62;
            const px = w * 0.5;
            const py = h * 0.335 + Math.sin(sec * 2.2) * 8;
            const tilt = Math.sin(sec * 1.4) * 0.035;
            const fallbackThumb = seed.lead.sampleThumbUrl || seed.hero?.thumbnailUrl;
            const fallbackImg = fallbackThumb ? studio.thumbImages.get(fallbackThumb) : null;
            drawFloatingPhoneFrame(ctx, studio.heroVideoEl, fallbackImg, px, py, pw, ph, tilt, theme.accent);

            // Glowing connector pulse down to CRM Card
            const pulseY = h * 0.49 + ((sec * 1.6) % 1) * h * 0.04;
            ctx.fillStyle = theme.accent2;
            ctx.fillRect(w * 0.5 - 2, h * 0.48, 4, h * 0.048);
            ctx.beginPath();
            ctx.arc(w * 0.5, pulseY, 6, 0, Math.PI * 2);
            ctx.fill();

            const cardAppear = easeOutBack(clamp((np - 0.65) / 0.55, 0, 1));
            const cy = h * 0.528 + (1 - cardAppear) * 55;
            drawRoundRect(ctx, w * 0.08, cy, w * 0.84, h * 0.28, 26);
            ctx.fillStyle = 'rgba(13, 18, 34, 0.94)';
            ctx.fill();
            ctx.strokeStyle = theme.accent2 + '99';
            ctx.lineWidth = 2.5;
            ctx.stroke();

            ctx.textAlign = 'left';
            ctx.textBaseline = 'alphabetic';
            ctx.font = `900 ${Math.round(w * 0.039)}px Inter, sans-serif`;
            ctx.fillStyle = '#fff';
            ctx.fillText(truncateText(ctx, `@${seed.lead.username}`, w * 0.74), w * 0.125, cy + h * 0.055);
            ctx.font = `700 ${Math.round(w * 0.024)}px Inter, sans-serif`;
            ctx.fillStyle = theme.accent2;
            ctx.fillText(truncateText(ctx, `${seed.lead.niche} • Est. Deal $${seed.lead.dealValue || 500}`, w * 0.74), w * 0.125, cy + h * 0.088);

            drawRoundRect(ctx, w * 0.125, cy + h * 0.11, w * 0.54, h * 0.036, 12);
            ctx.fillStyle = 'rgba(16, 185, 129, 0.2)';
            ctx.fill();
            ctx.font = `700 ${Math.round(w * 0.023)}px Inter, sans-serif`;
            ctx.fillStyle = '#6ee7b7';
            ctx.fillText('WhatsApp: +•• ••• •••• (Privacy Masked)', w * 0.145, cy + h * 0.134);

            const pitchText = 'Hi team! Love your shoot. We create 90% realistic AI studio lookbooks & campaigns.';
            const shown = np < 1.35 ? '...' : pitchText.slice(0, Math.floor(pitchText.length * clamp((np - 1.35) / 2.2, 0, 1)));
            ctx.font = `600 ${Math.round(w * 0.024)}px Inter, sans-serif`;
            ctx.fillStyle = '#e2e8f0';
            wrapTextLines(ctx, `"${shown}"`, w * 0.73, 2).forEach((ln, idx) => {
                ctx.fillText(ln, w * 0.125, cy + h * 0.186 + idx * h * 0.031);
            });

            if (np > 3.2) {
                drawRoundRect(ctx, w * 0.125, cy + h * 0.23, w * 0.34, h * 0.032, 12);
                ctx.fillStyle = theme.accent;
                ctx.fill();
                ctx.font = `800 ${Math.round(w * 0.02)}px Inter, sans-serif`;
                ctx.fillStyle = '#fff';
                ctx.fillText('✓ READY TO PITCH', w * 0.15, cy + h * 0.252);
            }

            if (np > 4.0) drawTransitionOverlay(ctx, w, h, seed.hookStyle, (np - 4.0) / 0.8, theme);
            ctx.restore();
            return { phase: 'intro', label: 'Brand Lead Pitch' };
        }
        const heroElapsed = sec - introDur;
        activateHeroVideoNow(0);
        renderFullHeroVideo(ctx, w, h, seed, theme, heroElapsed, `🏢 Pitching @${seed.lead.username} • VOXO CRM`);
        return { phase: 'hero', heroElapsed, label: 'Brand Reel Playback' };
    }

    function drawChaosToVault(ctx, w, h, seed, theme, sec) {
        const ps = seed.pacingScale || 1;
        const introDur = 4.0 * ps;
        if (sec < introDur) {
            const np = sec / ps;
            ctx.save();
            if (np < 1.85) {
                // Real thumbnail getting corrupted by RGB split glitch slices
                const heroImg = seed.hero?.thumbnailUrl ? studio.thumbImages.get(seed.hero.thumbnailUrl) : null;
                if (heroImg) drawCoverMedia(ctx, heroImg, 0, 0, w, h, 0);
                ctx.fillStyle = 'rgba(7, 8, 12, 0.78)';
                ctx.fillRect(0, 0, w, h);

                if (np > 0.7) {
                    for (let s = 0; s < 10; s++) {
                        const gy = ((s * 0.1 + np * 2.2) % 1) * h;
                        ctx.fillStyle = s % 2 === 0 ? 'rgba(239,68,68,0.45)' : 'rgba(34,211,238,0.4)';
                        ctx.fillRect(Math.sin(np * 45 + s) * 40, gy, w, h * 0.018);
                    }
                }

                const jitter = Math.sin(np * 40) * (np > 1.0 ? 16 : 3);
                drawRoundRect(ctx, w * 0.12 + jitter, h * 0.34, w * 0.76, h * 0.25, 28);
                ctx.fillStyle = 'rgba(24, 24, 27, 0.94)';
                ctx.fill();
                ctx.strokeStyle = '#ef4444';
                ctx.lineWidth = 4;
                ctx.stroke();

                ctx.textAlign = 'center';
                ctx.font = `900 ${Math.round(w * 0.07)}px Inter, sans-serif`;
                ctx.fillStyle = '#ef4444';
                ctx.fillText('⚠️ LINK EXPIRED', w * 0.5 + jitter, h * 0.44);
                ctx.font = `600 ${Math.round(w * 0.028)}px Inter, sans-serif`;
                ctx.fillStyle = '#a1a1aa';
                ctx.fillText('Video removed or unavailable on Instagram', w * 0.5, h * 0.505);
            } else {
                drawBackdrop(ctx, w, h, theme, sec);
                const wallT = easeOutCubic((np - 1.85) / 0.85);
                const thumbs = seed.thumbs || [];
                const cols = 3, rows = 4;
                const pad = w * 0.04;
                const cellW = (w - pad * (cols + 1)) / cols;
                const cellH = cellW * 1.45;
                for (let r = 0; r < rows; r++) {
                    for (let c = 0; c < cols; c++) {
                        const idx = r * cols + c;
                        const item = thumbs[idx % Math.max(1, thumbs.length)];
                        const img = item?.thumbnailUrl ? studio.thumbImages.get(item.thumbnailUrl) : null;
                        const cx = pad + c * (cellW + pad);
                        const cy = h * 0.175 + r * (cellH + pad * 0.7) + (1 - wallT) * 90;
                        if (!img || !drawCoverMedia(ctx, img, cx, cy, cellW, cellH, 16)) {
                            drawRoundRect(ctx, cx, cy, cellW, cellH, 16);
                            ctx.fillStyle = '#1e293b';
                            ctx.fill();
                        }
                        drawRoundRect(ctx, cx + 10, cy + 10, cellW * 0.64, h * 0.022, 8);
                        ctx.fillStyle = '#10b981';
                        ctx.fill();
                        ctx.font = `800 ${Math.round(w * 0.017)}px Inter, sans-serif`;
                        ctx.fillStyle = '#fff';
                        ctx.textAlign = 'left';
                        ctx.fillText('⚡ MP4 OFFLINE', cx + 18, cy + 10 + h * 0.015);
                    }
                }
                drawHeadlineBanner(ctx, w, h, seed.headline, (np - 1.85) / 2.15, theme, 0.11);
                if (np > 3.25) drawTransitionOverlay(ctx, w, h, seed.hookStyle, (np - 3.25) / 0.75, theme);
            }
            ctx.restore();
            return { phase: 'intro', label: 'Offline Vault Rescue' };
        }
        const heroElapsed = sec - introDur;
        activateHeroVideoNow(heroElapsed);
        renderFullHeroVideo(ctx, w, h, seed, theme, heroElapsed, '⚡ Permanent Local MP4 • Zero Cloud');
        return { phase: 'hero', heroElapsed, label: 'Permanent Offline Play' };
    }

    function drawFilm35mmStrip(ctx, w, h, seed, theme, sec) {
        const ps = seed.pacingScale || 1;
        const introDur = 3.8 * ps;
        if (sec < introDur) {
            const np = sec / ps;
            ctx.save();
            ctx.fillStyle = '#0c0a09';
            ctx.fillRect(0, 0, w, h);

            const holeW = w * 0.042;
            const holeH = h * 0.028;
            const stepY = h * 0.055;
            const offset = (sec * h * 0.44) % stepY;
            ctx.fillStyle = '#e7e5e4';
            for (let y = -stepY; y < h + stepY; y += stepY) {
                drawRoundRect(ctx, w * 0.025, y + offset, holeW, holeH, 6);
                ctx.fill();
                drawRoundRect(ctx, w - w * 0.025 - holeW, y + offset, holeW, holeH, 6);
                ctx.fill();
            }

            ctx.font = `700 ${Math.round(w * 0.02)}px monospace`;
            ctx.fillStyle = '#f59e0b99';
            ctx.textAlign = 'center';
            ctx.fillText('KODAK 5219 • UNLOCKT VAULT 65MM', w * 0.5, h * 0.04);

            const frameW = w * 0.74;
            const frameH = h * 0.44;
            const fx = (w - frameW) * 0.5 + Math.sin(sec * 18) * 1.5;
            const thumbs = seed.pickedReels.length ? seed.pickedReels : seed.thumbs;
            for (let i = 0; i < 3; i++) {
                const fy = h * 0.25 + (i - 1) * (frameH + h * 0.03) - clamp(np / 3.8, 0, 1) * frameH * 0.3;
                const item = thumbs[i % Math.max(1, thumbs.length)];
                const img = item?.thumbnailUrl ? studio.thumbImages.get(item.thumbnailUrl) : null;
                if (img) drawCoverMedia(ctx, img, fx, fy, frameW, frameH, 14);
                drawRoundRect(ctx, fx, fy, frameW, frameH, 14);
                ctx.strokeStyle = '#f59e0b';
                ctx.lineWidth = 3;
                ctx.stroke();
            }

            const num = np < 1.2 ? '3' : (np < 2.4 ? '2' : '1');
            ctx.beginPath();
            ctx.arc(w * 0.5, h * 0.5, w * 0.145, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(12, 10, 9, 0.78)';
            ctx.fill();
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 5;
            ctx.stroke();

            const sweepAngle = (sec * 5.2) % (Math.PI * 2) - Math.PI * 0.5;
            ctx.beginPath();
            ctx.moveTo(w * 0.5, h * 0.5);
            ctx.lineTo(w * 0.5 + Math.cos(sweepAngle) * w * 0.145, h * 0.5 + Math.sin(sweepAngle) * w * 0.145);
            ctx.strokeStyle = '#fde04788';
            ctx.lineWidth = 4;
            ctx.stroke();

            ctx.font = `900 ${Math.round(w * 0.12)}px Inter, sans-serif`;
            ctx.fillStyle = '#fde047';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(num, w * 0.5, h * 0.5);

            drawProceduralFilmGrain(ctx, w, h, sec, 0.16);
            if (np > 3.1) drawTransitionOverlay(ctx, w, h, seed.hookStyle, (np - 3.1) / 0.7, theme);
            ctx.restore();
            return { phase: 'intro', label: '35mm Film Leader' };
        }
        const heroElapsed = sec - introDur;
        activateHeroVideoNow(heroElapsed);
        renderFullHeroVideo(ctx, w, h, seed, theme, heroElapsed, '🎞️ 35mm Vault Roll');
        return { phase: 'hero', heroElapsed, label: 'Cinema Roll Playing' };
    }

    function drawIosNotificationHook(ctx, w, h, seed, theme, sec) {
        const ps = seed.pacingScale || 1;
        const introDur = 4.1 * ps;

        if (sec < introDur) {
            startSilentHeroPreview(); // Muted silent background motion behind lockscreen
            const np = sec / ps;
            renderFullHeroVideo(ctx, w, h, seed, theme, sec, '', 1.04);
            ctx.save();
            ctx.fillStyle = 'rgba(6, 9, 20, 0.72)';
            ctx.fillRect(0, 0, w, h);

            // Dynamic Island pill
            drawRoundRect(ctx, w * 0.36, h * 0.028, w * 0.28, h * 0.025, 16);
            ctx.fillStyle = '#02040a';
            ctx.fill();

            const nowD = new Date();
            const hhmm = `${String(nowD.getHours()).padStart(2, '0')}:${String(nowD.getMinutes()).padStart(2, '0')}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = `800 ${Math.round(w * 0.145)}px Inter, sans-serif`;
            ctx.fillStyle = 'rgba(255,255,255,0.96)';
            ctx.fillText(hhmm, w * 0.5, h * 0.16);
            ctx.font = `600 ${Math.round(w * 0.03)}px Inter, sans-serif`;
            ctx.fillStyle = theme.muted;
            ctx.fillText('Unlockt Offline Cinema', w * 0.5, h * 0.21);

            const savedStr = (seed.summary.totalSaved || 15793).toLocaleString();
            const notifs = [
                { icon: '📸', app: 'INSTAGRAM', body: `${savedStr} saved reels... good luck finding that one clip 😅`, delay: 0.2 },
                { icon: '🧠', app: 'UNLOCKT AI', body: `Found "@${seed.hero?.username || 'creator'}" offline in 0.28s ⚡`, delay: 0.95 },
                { icon: '🎬', app: 'VAULT PLAYER', body: 'Playing 1080p60 Master MP4 — Tap to open', delay: 1.85 }
            ];
            notifs.forEach((n, idx) => {
                const nt = easeOutBack(clamp((np - n.delay) / 0.52, 0, 1));
                if (nt <= 0.02) return;
                const nw = w * 0.88;
                const nh = h * 0.108;
                const nx = (w - nw) * 0.5;
                const ny = h * (0.275 + idx * 0.132) - (1 - nt) * 38;
                ctx.save();
                ctx.globalAlpha = clamp(nt, 0, 1);
                drawRoundRect(ctx, nx, ny, nw, nh, 26);
                ctx.fillStyle = idx === 2 ? 'rgba(236, 72, 153, 0.3)' : 'rgba(18, 24, 44, 0.9)';
                ctx.fill();
                ctx.strokeStyle = idx >= 1 ? theme.accent : 'rgba(255,255,255,0.2)';
                ctx.lineWidth = 2;
                ctx.stroke();

                drawRoundRect(ctx, nx + 20, ny + nh * 0.22, nh * 0.56, nh * 0.56, 16);
                ctx.fillStyle = 'rgba(255,255,255,0.12)';
                ctx.fill();
                ctx.font = `${Math.round(w * 0.044)}px Inter, sans-serif`;
                ctx.textAlign = 'center';
                ctx.fillText(n.icon, nx + 20 + nh * 0.28, ny + nh * 0.52);

                const txX = nx + 34 + nh * 0.56;
                ctx.textAlign = 'left';
                ctx.font = `800 ${Math.round(w * 0.022)}px Inter, sans-serif`;
                ctx.fillStyle = theme.accent2;
                ctx.fillText(n.app, txX, ny + nh * 0.3);
                ctx.font = `600 ${Math.round(w * 0.026)}px Inter, sans-serif`;
                ctx.fillStyle = '#fff';
                wrapTextLines(ctx, n.body, nw - (txX - nx) - 24, 2).forEach((ln, li) => {
                    ctx.fillText(ln, txX, ny + nh * 0.58 + li * h * 0.026);
                });

                // Animated tap ripple on 3rd notification
                if (idx === 2 && np > 3.0) {
                    const rt = clamp((np - 3.0) / 0.55, 0, 1);
                    ctx.beginPath();
                    ctx.arc(nx + nw * 0.72, ny + nh * 0.5, 16 + rt * 52, 0, Math.PI * 2);
                    ctx.strokeStyle = `rgba(255,255,255,${1 - rt})`;
                    ctx.lineWidth = 4;
                    ctx.stroke();
                }
                ctx.restore();
            });

            if (np > 3.35) drawTransitionOverlay(ctx, w, h, seed.hookStyle, (np - 3.35) / 0.75, theme);
            ctx.restore();
            return { phase: 'intro', label: 'Lockscreen Alert Hook' };
        }
        const heroElapsed = sec - introDur;
        activateHeroVideoNow(0);
        renderFullHeroVideo(ctx, w, h, seed, theme, heroElapsed, '🔔 Opened from Unlockt Alert');
        return { phase: 'hero', heroElapsed, label: 'Playing Reel' };
    }

    function drawBentoTiles(ctx, w, h, seed, thumbs) {
        const cols = 3, rows = 5;
        const pad = w * 0.028;
        const cellW = (w - pad * (cols + 1)) / cols;
        const cellH = (h - pad * (rows + 1)) / rows;
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const idx = r * cols + c;
                const cx = pad + c * (cellW + pad);
                const cy = pad + r * (cellH + pad);
                const isCenter = r === 2 && c === 1;
                const imgUrl = isCenter ? seed.hero?.thumbnailUrl : thumbs[idx % Math.max(1, thumbs.length)]?.thumbnailUrl;
                const img = imgUrl ? studio.thumbImages.get(imgUrl) : null;
                if (!img || !drawCoverMedia(ctx, img, cx, cy, cellW, cellH, 14)) {
                    drawRoundRect(ctx, cx, cy, cellW, cellH, 14);
                    ctx.fillStyle = '#1e293b';
                    ctx.fill();
                }
            }
        }
        return { cx: pad + 1 * (cellW + pad) + cellW * 0.5, cy: pad + 2 * (cellH + pad) + cellH * 0.5 };
    }

    function drawMagnifierLoupe(ctx, w, h, seed, theme, sec) {
        const ps = seed.pacingScale || 1;
        const introDur = 4.2 * ps;
        if (sec < introDur) {
            const np = sec / ps;
            drawBackdrop(ctx, w, h, theme, sec);
            const thumbs = seed.thumbs || [];
            const target = drawBentoTiles(ctx, w, h, seed, thumbs);

            const moveT = easeInOutCubic(clamp(np / 2.8, 0, 1));
            const lx = w * (0.22 + 0.34 * Math.sin(moveT * Math.PI * 1.5)) * (1 - moveT) + target.cx * moveT;
            const ly = h * (0.24 + 0.34 * Math.cos(moveT * Math.PI)) * (1 - moveT) + target.cy * moveT;
            const loupeR = w * (np > 3.25 ? (0.21 + easeInOutCubic((np - 3.25) / 0.95) * 1.05) : 0.21);

            ctx.save();
            ctx.beginPath();
            ctx.arc(lx, ly, loupeR, 0, Math.PI * 2);
            ctx.clip();
            ctx.fillStyle = '#04060d';
            ctx.fill();
            const zoom = 2.15;
            ctx.translate(lx, ly);
            ctx.scale(zoom, zoom);
            ctx.translate(-lx, -ly);
            drawBentoTiles(ctx, w, h, seed, thumbs);
            ctx.restore();

            ctx.save();
            ctx.beginPath();
            ctx.arc(lx, ly, loupeR, 0, Math.PI * 2);
            ctx.strokeStyle = theme.accent2;
            ctx.lineWidth = 6;
            ctx.stroke();

            // Lens crosshair & specular highlight arc
            ctx.strokeStyle = 'rgba(255,255,255,0.45)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(lx - 18, ly); ctx.lineTo(lx + 18, ly);
            ctx.moveTo(lx, ly - 18); ctx.lineTo(lx, ly + 18);
            ctx.stroke();

            ctx.font = `700 ${Math.round(w * 0.02)}px monospace`;
            ctx.fillStyle = theme.accent2;
            ctx.textAlign = 'center';
            ctx.fillText(`SCAN [${Math.round(lx)}, ${Math.round(ly)}] • 2.2x`, lx, Math.min(h - 30, ly + loupeR + h * 0.024));
            ctx.restore();

            drawHeadlineBanner(ctx, w, h, seed.headline, sec / introDur, theme, 0.12);
            return { phase: 'intro', label: 'Optical Loupe Scan' };
        }
        const heroElapsed = sec - introDur;
        activateHeroVideoNow(heroElapsed);
        renderFullHeroVideo(ctx, w, h, seed, theme, heroElapsed, '🔎 Optical Iris Lock');
        return { phase: 'hero', heroElapsed, label: 'Iris Expanded Playback' };
    }

    function drawKineticReceipt(ctx, w, h, seed, theme, sec) {
        const ps = seed.pacingScale || 1;
        const introDur = 4.2 * ps;

        if (sec < introDur) {
            const np = sec / ps;
            if (np > 2.6) startSilentHeroPreview();
            renderFullHeroVideo(ctx, w, h, seed, theme, 0, '');
            if (np <= 3.0) {
                ctx.save();
                ctx.fillStyle = 'rgba(6, 9, 18, 0.65)';
                ctx.fillRect(0, 0, w, h);
                ctx.restore();
            }

            const rw = w * 0.82;
            const rh = h * 0.72;
            const rx = (w - rw) * 0.5;
            const scrollUp = easeOutCubic(clamp(np / 1.1, 0, 1));
            const ry = h * 0.14 + (1 - scrollUp) * h * 0.42;
            const tearT = np > 3.0 ? easeInOutCubic((np - 3.0) / 1.2) : 0;
            const splitY = ry + rh * 0.52;

            const drawReceiptBody = () => {
                ctx.fillStyle = '#fafaf9';
                ctx.fillRect(rx, ry, rw, rh);

                // Sawtooth zigzag perforated top & bottom
                const teeth = 24;
                const tw = rw / teeth;
                ctx.beginPath();
                for (let i = 0; i < teeth; i++) {
                    const tx = rx + i * tw;
                    ctx.moveTo(tx, ry);
                    ctx.lineTo(tx + tw * 0.5, ry - 12);
                    ctx.lineTo(tx + tw, ry);
                    ctx.moveTo(tx, ry + rh);
                    ctx.lineTo(tx + tw * 0.5, ry + rh + 12);
                    ctx.lineTo(tx + tw, ry + rh);
                }
                ctx.fill();

                ctx.fillStyle = '#111827';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.font = `900 ${Math.round(w * 0.05)}px monospace`;
                ctx.fillText('UNLOCKT STUDIO', w * 0.5, ry + h * 0.068);
                ctx.font = `700 ${Math.round(w * 0.023)}px monospace`;
                ctx.fillText('================================', w * 0.5, ry + h * 0.105);

                const rows = [
                    ['SAVED ITEMS', Number(seed.summary.totalSaved || 15793).toLocaleString()],
                    ['COLLECTIONS', String(seed.summary.totalCollections || 140)],
                    ['CACHED MP4s', Number(seed.summary.cachedVideosCount || 14581).toLocaleString()],
                    ['CREATOR', `@${seed.hero?.username || 'creator'}`],
                    ['MASTER', '1080x1920 @ 60FPS'],
                    ['PRIVACY', '100% LOCAL VAULT']
                ];
                rows.forEach(([k, v], idx) => {
                    const lineY = ry + h * (0.165 + idx * 0.054);
                    ctx.textAlign = 'left';
                    ctx.fillStyle = '#52525b';
                    ctx.fillText(k, rx + 36, lineY);
                    ctx.textAlign = 'right';
                    ctx.fillStyle = '#09090b';
                    ctx.fillText(truncateText(ctx, v, rw * 0.52), rx + rw - 36, lineY);
                });

                ctx.strokeStyle = '#9ca3af';
                ctx.lineWidth = 2;
                ctx.setLineDash([8, 8]);
                ctx.beginPath();
                ctx.moveTo(rx + 18, splitY);
                ctx.lineTo(rx + rw - 18, splitY);
                ctx.stroke();
                ctx.setLineDash([]);

                const bxStart = rx + 50;
                const bwTotal = rw - 100;
                const byBar = ry + h * 0.56;
                for (let i = 0; i < 42; i++) {
                    const bw = ((i * 7) % 3 + 1) * (bwTotal / 120);
                    ctx.fillStyle = '#09090b';
                    ctx.fillRect(bxStart + (i / 42) * bwTotal, byBar, bw, h * 0.085);
                }
            };

            // Rotated two-half tear split!
            ctx.save();
            ctx.beginPath();
            ctx.rect(0, 0, w, splitY);
            ctx.clip();
            ctx.translate(w * 0.5, splitY);
            ctx.rotate(-tearT * 0.12);
            ctx.translate(-w * 0.5, -splitY - tearT * h * 0.62);
            drawReceiptBody();
            ctx.restore();

            ctx.save();
            ctx.beginPath();
            ctx.rect(0, splitY, w, h - splitY);
            ctx.clip();
            ctx.translate(w * 0.5, splitY);
            ctx.rotate(tearT * 0.12);
            ctx.translate(-w * 0.5, -splitY + tearT * h * 0.62);
            drawReceiptBody();
            ctx.restore();

            return { phase: 'intro', label: 'Vault Receipt Print' };
        }
        const heroElapsed = sec - introDur;
        activateHeroVideoNow(0);
        renderFullHeroVideo(ctx, w, h, seed, theme, heroElapsed, '🧾 Verified Offline Receipt');
        return { phase: 'hero', heroElapsed, label: 'Hero Reel Playback' };
    }

    function drawBeatCutTrailer(ctx, w, h, seed, theme, sec) {
        const ps = seed.pacingScale || 1;
        const cuts = [0.65 * ps, 1.2 * ps, 1.65 * ps, 2.05 * ps, 2.4 * ps, 2.75 * ps];
        const parsedWords = String(seed.headline || '').split(/[\s.•]+/).map(s => s.trim().toUpperCase()).filter(Boolean);
        const words = parsedWords.length >= 4 ? parsedWords.slice(0, 6) : ['SAVE.', 'INDEX.', 'SEARCH.', 'REMIX.', 'OWN.', 'UNLOCKT.'];
        const introDur = cuts[cuts.length - 1];

        if (sec < introDur) {
            let step = 0;
            let segStart = 0;
            for (let i = 0; i < cuts.length; i++) {
                if (sec < cuts[i]) {
                    step = i;
                    segStart = i === 0 ? 0 : cuts[i - 1];
                    break;
                }
            }
            const segProg = clamp((sec - segStart) / Math.max(0.12, cuts[step] - segStart), 0, 1);
            const pool = seed.pickedReels.length ? seed.pickedReels : seed.thumbs;
            const item = pool[step % Math.max(1, pool.length)];
            const img = item?.thumbnailUrl ? studio.thumbImages.get(item.thumbnailUrl) : null;
            const shakeX = Math.sin(segProg * 40) * (1 - segProg) * 14;
            const shakeY = Math.cos(segProg * 35) * (1 - segProg) * 14;

            ctx.save();
            ctx.translate(shakeX, shakeY);
            if (!img || !drawCoverMedia(ctx, img, 0, 0, w, h, 0, 1 + segProg * 0.16)) {
                drawBackdrop(ctx, w, h, theme, sec);
            }
            ctx.fillStyle = 'rgba(0,0,0,0.4)';
            ctx.fillRect(-30, -30, w + 60, h + 60);

            const punchScale = 1 + (1 - easeOutBack(clamp(segProg * 2.6, 0, 1))) * 0.22;
            ctx.translate(w * 0.5, h * 0.5);
            ctx.scale(punchScale, punchScale);
            ctx.font = `900 ${Math.round(w * 0.138)}px Inter, sans-serif`;
            ctx.fillStyle = step === cuts.length - 1 ? theme.accent : '#ffffff';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(words[step % words.length] || 'PLAY.', 0, 0);
            ctx.restore();

            if (segProg < 0.2) {
                ctx.save();
                ctx.fillStyle = `rgba(255,255,255,${(1 - segProg / 0.2) * 0.5})`;
                ctx.fillRect(0, 0, w, h);
                ctx.restore();
            }
            return { phase: 'intro', label: `Beat Cut ${step + 1}/${cuts.length}` };
        }

        const heroElapsed = sec - introDur;
        activateHeroVideoNow(heroElapsed);
        const audio = getAudioEnergy(sec);
        renderFullHeroVideo(ctx, w, h, seed, theme, heroElapsed, '⚡ Beat-Cut Montage Drop', 1 + audio.bass * 0.03);
        if (heroElapsed < 0.35) {
            drawTransitionOverlay(ctx, w, h, seed.hookStyle, heroElapsed / 0.35, theme);
        }
        return { phase: 'hero', heroElapsed, label: 'Main Drop Playing' };
    }

    function renderFrameWithContext(ctx, dims, sec, seedOverride = null) {
        const seed = seedOverride || studio.lockedSeed || createSeedSnapshot(true);
        const theme = THEMES[seed.themeId] || THEMES.neon_magenta;

        let res = { phase: 'hero', heroElapsed: sec, label: 'Playing' };
        switch (seed.formatId) {
            case 'ai_search_reveal': res = drawAiSearchReveal(ctx, dims.w, dims.h, seed, theme, sec); break;
            case 'viral_forensic_hud': res = drawViralForensicHud(ctx, dims.w, dims.h, seed, theme, sec); break;
            case 'vault_wrapped': res = drawVaultWrapped(ctx, dims.w, dims.h, seed, theme, sec); break;
            case 'visual_twin_split': res = drawVisualTwinSplit(ctx, dims.w, dims.h, seed, theme, sec); break;
            case 'moodboard_cinema': res = drawMoodboardCinema(ctx, dims.w, dims.h, seed, theme, sec); break;
            case 'brand_crm_pitch': res = drawBrandCrmPitch(ctx, dims.w, dims.h, seed, theme, sec); break;
            case 'chaos_to_vault': res = drawChaosToVault(ctx, dims.w, dims.h, seed, theme, sec); break;
            case 'film_35mm_strip': res = drawFilm35mmStrip(ctx, dims.w, dims.h, seed, theme, sec); break;
            case 'ios_notification_hook': res = drawIosNotificationHook(ctx, dims.w, dims.h, seed, theme, sec); break;
            case 'magnifier_loupe': res = drawMagnifierLoupe(ctx, dims.w, dims.h, seed, theme, sec); break;
            case 'kinetic_receipt': res = drawKineticReceipt(ctx, dims.w, dims.h, seed, theme, sec); break;
            case 'beat_cut_trailer': res = drawBeatCutTrailer(ctx, dims.w, dims.h, seed, theme, sec); break;
            default: res = drawAiSearchReveal(ctx, dims.w, dims.h, seed, theme, sec); break;
        }

        drawWatermarkFooter(ctx, dims.w, dims.h, theme);
        return res;
    }

    function renderCanvasFrame(sec) {
        const canvas = document.getElementById('reelStudioCanvas');
        if (!canvas || typeof canvas.getContext !== 'function') return { phase: 'idle' };
        const ctx = canvas.getContext('2d');
        if (!ctx) return { phase: 'idle' };

        const dims = getCanvasDims();
        if (canvas.width !== dims.w || canvas.height !== dims.h) {
            canvas.width = dims.w;
            canvas.height = dims.h;
        }
        return renderFrameWithContext(ctx, dims, sec);
    }

    function drawIdlePoster() {
        const canvas = document.getElementById('reelStudioCanvas');
        if (!canvas || typeof canvas.getContext !== 'function') return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const dims = getCanvasDims();
        canvas.width = dims.w;
        canvas.height = dims.h;
        const theme = THEMES[studio.themeId] || THEMES.neon_magenta;
        const fmt = getFormatObj(studio.selectedFormat);
        drawBackdrop(ctx, dims.w, dims.h, theme, 0);
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `900 ${Math.round(dims.w * 0.062)}px Inter, sans-serif`;
        ctx.fillStyle = '#fff';
        ctx.fillText(fmt.name, dims.w * 0.5, dims.h * 0.43);
        ctx.font = `600 ${Math.round(dims.w * 0.03)}px Inter, sans-serif`;
        ctx.fillStyle = theme.accent2;
        wrapTextLines(ctx, fmt.hookHint, dims.w * 0.8, 2).forEach((ln, i) => {
            ctx.fillText(ln, dims.w * 0.5, dims.h * 0.505 + i * dims.h * 0.042);
        });
        ctx.font = `700 ${Math.round(dims.w * 0.027)}px Inter, sans-serif`;
        ctx.fillStyle = '#94a3b8';
        ctx.fillText('Click ▶ Watch Demo or ⏺ Record 9:16 MP4', dims.w * 0.5, dims.h * 0.62);
        ctx.restore();
        drawWatermarkFooter(ctx, dims.w, dims.h, theme);
    }

    // ----------------------------------------------------------------------
    // Session Loop (Demo + Live Recording -> Auto H.264 MP4 Export)
    // ----------------------------------------------------------------------
    function tickLoop(now) {
        if (!studio.running) return;
        try {
            const sec = Math.max(0, (now - studio.startPerfMs) / 1000);
            const info = renderCanvasFrame(sec);
            const phasePill = document.getElementById('rsPhasePill');
            if (phasePill) {
                phasePill.innerHTML = `${studio.isRecording ? '<span class="rs-rec-dot"></span>REC ' : 'DEMO '}• ${sec.toFixed(1)}s • ${escapeHtml(info.label || '')}`;
            }

            if (info.phase === 'hero') {
                const v = studio.heroVideoEl;
                const heroElapsed = Number(info.heroElapsed || 0);
                const maxCap = studio.maxHeroSec > 0 ? studio.maxHeroSec : studio.heroDurationSec;
                const videoEnded = v && studio.heroActivated && heroElapsed > 0.35 && (v.ended || (v.duration > 0 && v.currentTime >= v.duration - 0.08));
                if (videoEnded || heroElapsed >= maxCap + 0.25) {
                    stopReelStudioSession(true);
                    return;
                }
            } else if (sec > 35) {
                stopReelStudioSession(true);
                return;
            }
        } catch (err) {
            console.error('[ReelStudio] Render error:', err);
            setStatus(`Stopped (${err.message})`);
            stopReelStudioSession(false);
            return;
        }
        studio.rafId = window.requestAnimationFrame(tickLoop);
    }

    async function runSession(recordMode) {
        if (studio.running) await stopReelStudioSession(false);
        const readyBox = document.getElementById('rsExportReadyBox');
        if (readyBox) readyBox.classList.add('hidden');

        if (studio.lastObjectUrl) {
            try { URL.revokeObjectURL(studio.lastObjectUrl); } catch (_) {}
            studio.lastObjectUrl = '';
        }

        setStatus(recordMode ? 'Preparing 9:16 recording engine...' : 'Preparing demo preview...', true);

        const qsCheck = new URLSearchParams();
        if (studio.collectionId && studio.collectionId !== 'all') qsCheck.set('collectionId', studio.collectionId);
        if (studio.queryText?.trim()) qsCheck.set('q', studio.queryText.trim());
        if (studio.focusItemId && studio.focusItemId !== 'auto') qsCheck.set('itemId', studio.focusItemId);
        if (!studio.context || studio.lastContextKey !== qsCheck.toString()) {
            await loadStudioContext(studio.collectionId, { q: studio.queryText, itemId: studio.focusItemId });
        }

        const reuse = Boolean(recordMode && studio.lockedSeed && studio.lockedSeed.formatId === studio.selectedFormat);
        const seed = createSeedSnapshot(reuse);
        await prepareSessionAssets(seed, recordMode);

        studio.isRecording = Boolean(recordMode);
        studio.isDemo = !recordMode;
        studio.running = true;
        studio.startPerfMs = performance.now();
        studio.recordedChunks = [];
        studio.lastWebmBlob = null;

        if (recordMode) {
            const canvas = document.getElementById('reelStudioCanvas');
            const dims = getCanvasDims();
            if (!canvas || typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
                setStatus('Browser does not support Canvas recording');
                studio.running = false;
                return;
            }
            const videoStream = canvas.captureStream(dims.fps);
            const combined = new MediaStream();
            videoStream.getVideoTracks().forEach(t => combined.addTrack(t));
            const audioStream = await ensureAudioGraph(true);
            if (audioStream) {
                audioStream.getAudioTracks().forEach(t => combined.addTrack(t));
            }
            const mimes = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
            const mimeType = mimes.find(m => MediaRecorder.isTypeSupported(m)) || 'video/webm';
            const rec = new MediaRecorder(combined, { mimeType, videoBitsPerSecond: dims.bitrate });
            rec.ondataavailable = (ev) => {
                if (ev.data && ev.data.size > 0) studio.recordedChunks.push(ev.data);
            };
            studio.mediaRecorder = rec;
            rec.start(250);
            setStatus('Recording 9:16 Cinema...');
        } else {
            setStatus('Playing live demo (hit Record to keep exact take)');
        }

        studio.rafId = window.requestAnimationFrame(tickLoop);
    }

    async function stopReelStudioSession(finalizeExport = false) {
        if (studio.rafId) {
            cancelAnimationFrame(studio.rafId);
            studio.rafId = 0;
        }
        const wasRecording = studio.isRecording && studio.mediaRecorder && studio.mediaRecorder.state !== 'inactive';
        studio.running = false;
        studio.isRecording = false;
        studio.isDemo = false;

        if (studio.heroVideoEl) {
            try { studio.heroVideoEl.pause(); } catch (_) {}
        }
        (studio.auxVideoEls || []).forEach(v => { try { v.pause(); } catch (_) {} });

        if (wasRecording) {
            await new Promise((resolve) => {
                studio.mediaRecorder.onstop = () => resolve();
                try { studio.mediaRecorder.stop(); } catch (_) { resolve(); }
            });
            studio.lastWebmBlob = new Blob(studio.recordedChunks, { type: 'video/webm' });
            if (finalizeExport && studio.lastWebmBlob.size > 1024) {
                await exportReelStudioMp4();
            } else {
                setStatus('Recording stopped');
            }
        } else {
            setStatus(finalizeExport ? 'Demo finished — hit ⏺ Record to export MP4!' : 'Stopped');
        }
    }

    async function exportReelStudioMp4() {
        if (!studio.lastWebmBlob || studio.lastWebmBlob.size < 1024) {
            setStatus('No recorded video payload available');
            return;
        }
        const fmt = getFormatObj(studio.selectedFormat);
        const dims = getCanvasDims();
        const colName = studio.collectionId === 'all'
            ? 'All Vault'
            : (studio.context?.collections?.find(c => String(c.id) === String(studio.collectionId))?.name || studio.collectionId);
        const stem = `reelstudio_${fmt.id}`;
        const qs = new URLSearchParams({
            fps: String(dims.fps),
            name: stem,
            section: fmt.section,
            format: fmt.id,
            formatName: fmt.name,
            hook: effectiveHookStyle(fmt),
            title: studio.lockedSeed?.headline || fmt.name,
            collection: colName
        });

        setStatus('Mastering Instagram H.264 MP4 via FFmpeg...', true);
        try {
            const res = await fetch(`/api/tools/convert-reel-mp4?${qs.toString()}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/octet-stream' },
                body: studio.lastWebmBlob
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.error || 'MP4 conversion failed');
            }
            showExportReadyCard(data);
            setStatus(`Saved ${data.filename} (${formatBytes(data.sizeBytes)})`);
            refreshReelStudioLibrary();
        } catch (err) {
            setStatus(`MP4 error: ${err.message} (WebM fallback ready)`);
            const objUrl = URL.createObjectURL(studio.lastWebmBlob);
            studio.lastObjectUrl = objUrl;
            showExportReadyCard({
                fileUrl: objUrl,
                downloadUrl: '',
                filename: `${stem}.webm`,
                sizeBytes: studio.lastWebmBlob.size,
                width: dims.w,
                height: dims.h,
                fps: dims.fps,
                isWebmOnly: true
            });
        }
    }

    function showExportReadyCard(data) {
        const box = document.getElementById('rsExportReadyBox');
        const vid = document.getElementById('rsResultPreview');
        const info = document.getElementById('rsResultMetaText');
        const dlMp4 = document.getElementById('rsDownloadMp4Link');
        if (!box) return;
        box.classList.remove('hidden');
        if (vid && data.fileUrl) {
            vid.src = data.fileUrl;
        }
        if (info) {
            info.textContent = `${data.width || 1080}×${data.height || 1920} • ${data.fps || 60}fps • ${data.durationSec ? data.durationSec + 's • ' : ''}${formatBytes(data.sizeBytes)} ${data.hasAudio ? '• 🔊 Audio' : ''}`;
        }
        if (dlMp4) {
            if (data.downloadUrl) {
                dlMp4.href = data.downloadUrl;
                dlMp4.setAttribute('download', data.filename || 'unlockt_reel.mp4');
                dlMp4.classList.remove('hidden');
            } else {
                dlMp4.classList.add('hidden');
            }
        }
    }

    // ----------------------------------------------------------------------
    // Public API Handlers
    // ----------------------------------------------------------------------
    function syncInputsToState() {
        const q = document.getElementById('rsQueryInput');
        const h = document.getElementById('rsHeadlineInput');
        const hook = document.getElementById('rsHookSelect');
        const theme = document.getElementById('rsThemeSelect');
        const col = document.getElementById('rsCollectionSelect');
        const heroSel = document.getElementById('rsHeroReelSelect');
        const mbLayout = document.getElementById('rsMoodboardLayoutSelect');
        const pacing = document.getElementById('rsPacingSelect');
        const qual = document.getElementById('rsQualitySelect');
        const dur = document.getElementById('rsDurationSelect');
        const wm = document.getElementById('rsWatermarkCheck');
        const demoAud = document.getElementById('rsDemoAudioCheck');
        const sz = document.getElementById('rsSafeZoneCheck');

        if (q && q.value !== studio.queryText) {
            studio.queryText = q.value;
            studio.lockedSeed = null;
        }
        if (h) studio.customHookText = h.value;
        if (hook) studio.hookStyle = hook.value;
        if (theme) studio.themeId = theme.value;
        if (mbLayout) studio.moodboardLayout = mbLayout.value;
        if (pacing) studio.pacingMode = pacing.value;
        if (heroSel) {
            const newHero = heroSel.value === 'auto' ? '' : heroSel.value;
            if (newHero !== studio.focusItemId) {
                studio.focusItemId = newHero;
                studio.lockedSeed = null;
            }
        }
        if (col && col.value !== studio.collectionId) {
            studio.collectionId = col.value;
            studio.focusItemId = '';
            studio.lockedSeed = null;
            loadStudioContext(studio.collectionId, { q: studio.queryText });
        }
        if (qual) studio.qualityKey = qual.value;
        if (dur) studio.maxHeroSec = Number(dur.value || 0);
        if (wm) studio.showWatermark = Boolean(wm.checked);
        if (demoAud) studio.demoAudio = Boolean(demoAud.checked);
        if (sz) {
            studio.showSafeZone = Boolean(sz.checked);
            const ov = document.getElementById('rsSafeZoneOverlay');
            if (ov) ov.classList.toggle('hidden', !studio.showSafeZone);
        }
    }

    function bindControlListeners() {
        [
            'rsQueryInput', 'rsHeadlineInput', 'rsHookSelect', 'rsThemeSelect',
            'rsCollectionSelect', 'rsHeroReelSelect', 'rsMoodboardLayoutSelect',
            'rsPacingSelect', 'rsQualitySelect', 'rsDurationSelect',
            'rsWatermarkCheck', 'rsDemoAudioCheck', 'rsSafeZoneCheck'
        ].forEach(id => {
            const el = document.getElementById(id);
            if (!el || el.dataset.rsBound) return;
            el.dataset.rsBound = '1';
            el.addEventListener('change', () => {
                syncInputsToState();
                if (id === 'rsHeroReelSelect' || id === 'rsQueryInput') {
                    loadStudioContext(studio.collectionId, { q: studio.queryText, itemId: studio.focusItemId });
                }
                if (!studio.running) drawIdlePoster();
            });
        });
    }

    async function initReelStudioView() {
        populateSelectors();
        renderFormatCards();
        renderSectionMap();
        bindControlListeners();
        if (!studio.initialized) {
            studio.initialized = true;
            await Promise.all([loadStudioContext(studio.collectionId, { q: studio.queryText, itemId: studio.focusItemId }), refreshReelStudioLibrary()]);
        } else {
            refreshReelStudioLibrary();
        }
        selectReelStudioFormat(studio.selectedFormat);
    }

    function pauseReelStudioLoop() {
        if (studio.running && !studio.isRecording) {
            stopReelStudioSession(false);
        }
    }

    function switchReelStudioTab(tab) {
        studio.activeTab = tab || 'director';
        const tabs = {
            director: document.getElementById('rsTabDirector'),
            sections: document.getElementById('rsTabSections'),
            library: document.getElementById('rsTabLibrary'),
            studioos: document.getElementById('rsTabStudioOs')
        };
        Object.entries(tabs).forEach(([k, el]) => {
            if (el) el.classList.toggle('hidden', k !== studio.activeTab);
        });
        document.querySelectorAll('.rs-tab-btn[data-rstab]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.rstab === studio.activeTab);
        });
        if (studio.activeTab === 'library') {
            refreshReelStudioLibrary();
        } else if (studio.activeTab === 'studioos') {
            if (typeof window.initCreatorOsView === 'function') window.initCreatorOsView();
        } else if (studio.activeTab === 'director' && !studio.running) {
            drawIdlePoster();
        }
    }

    function selectReelStudioFormat(formatId) {
        studio.selectedFormat = getFormatObj(formatId).id;
        studio.lockedSeed = null;
        renderFormatCards();
        const qWrap = document.getElementById('rsQueryFieldWrap');
        if (qWrap) qWrap.classList.toggle('hidden', studio.selectedFormat !== 'ai_search_reveal');
        const mbWrap = document.getElementById('rsMoodboardLayoutWrap');
        if (mbWrap) mbWrap.classList.toggle('hidden', studio.selectedFormat !== 'moodboard_cinema');
        if (!studio.running) drawIdlePoster();
    }

    async function openReelStudioPreset(formatId, opts = {}) {
        if (typeof window.switchView === 'function') {
            window.switchView('reelStudio');
        }
        switchReelStudioTab(opts.tab || 'director');
        if (formatId) {
            studio.selectedFormat = getFormatObj(formatId).id;
        }
        if (opts.query) {
            studio.queryText = String(opts.query);
            const qi = document.getElementById('rsQueryInput');
            if (qi) qi.value = studio.queryText;
        }
        if (opts.collectionId) {
            studio.collectionId = String(opts.collectionId);
        }
        if (opts.itemId) {
            studio.focusItemId = String(opts.itemId);
        } else {
            studio.focusItemId = '';
        }
        studio.lockedSeed = null;
        await loadStudioContext(studio.collectionId, { q: studio.queryText, itemId: studio.focusItemId });
        await initReelStudioView();
        selectReelStudioFormat(studio.selectedFormat);
        if (opts.autoDemo) {
            startReelStudioDemo();
        }
    }

    function startReelStudioDemo() {
        syncInputsToState();
        primeAudioContextSync(false);
        studio.lockedSeed = null;
        return runSession(false);
    }

    function startReelStudioRecord() {
        syncInputsToState();
        primeAudioContextSync(true);
        return runSession(true);
    }

    function shuffleReelStudioTake() {
        studio.shuffleNonce++;
        studio.focusItemId = '';
        const heroSel = document.getElementById('rsHeroReelSelect');
        if (heroSel) heroSel.value = 'auto';
        studio.lockedSeed = null;
        return startReelStudioDemo();
    }

    function downloadReelStudioWebm() {
        if (!studio.lastWebmBlob) return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(studio.lastWebmBlob);
        a.download = `unlockt_${studio.selectedFormat}_${Date.now()}.webm`;
        document.body.appendChild(a);
        a.click();
        a.remove();
    }

    function filterReelStudioLibrary(sectionKey) {
        studio.libraryFilter = sectionKey || 'all';
        renderLibraryGrid();
    }

    async function deleteReelStudioRecording(filename) {
        if (!filename) return;
        try {
            const res = await fetch(`/api/tools/studio-file/${encodeURIComponent(filename)}`, { method: 'DELETE' });
            const data = await res.json();
            if (data.success) {
                await refreshReelStudioLibrary();
            }
        } catch (err) {
            console.warn('[ReelStudio] Delete failed:', err?.message);
        }
    }

    function recordCurrentAiSearch() {
        const input = document.getElementById('aiSearchInput');
        const q = (input && input.value.trim()) ? input.value.trim() : 'black luxury cinematic reel';
        openReelStudioPreset('ai_search_reveal', { query: q, autoDemo: true });
    }

    function recordCurrentModalVisualTwin(itemId) {
        if (typeof window.closeModal === 'function') window.closeModal();
        openReelStudioPreset('visual_twin_split', { itemId: itemId || '', autoDemo: true });
    }

    if (typeof document !== 'undefined') {
        document.addEventListener('DOMContentLoaded', () => {
            setTimeout(() => {
                if (typeof fetch === 'function') refreshReelStudioLibrary().catch(() => {});
            }, 900);
        });
    }

    function __reelStudioRenderFrameAt(formatId, hookStyle, sec, ctx, w = 1080, h = 1920, extra = {}) {
        const fmt = getFormatObj(formatId);
        const seed = {
            formatId: fmt.id,
            hookStyle: hookStyle || fmt.defaultHook || 'clean_minimal',
            themeId: extra.themeId || 'neon_magenta',
            moodboardLayout: extra.moodboardLayout || 'strips',
            pacingScale: getPacingScale(extra.pacingMode || 'balanced'),
            headline: fmt.defaultHeadline,
            query: 'luxury minimal editorial reel',
            hero: { id: 'h1', cleanId: 'h1', username: 'test_creator', viralScore: 95, hookType: 'Visual Hook', hookSummary: 'Fast movement in 0-2s', genre: 'Editorial' },
            twin: { id: 'h2', cleanId: 'h2', username: 'twin_creator', similarityScore: 88 },
            similarReels: [{ id: 'h2', username: 'twin_creator', similarityScore: 88 }],
            searchCards: [
                { id: 'h1', username: 'creator1', matchScore: 95 },
                { id: 'h2', username: 'creator2', matchScore: 87 },
                { id: 'h3', username: 'creator3', matchScore: 79 },
                { id: 'h4', username: 'creator4', matchScore: 71 }
            ],
            pickedReels: [
                { id: 'h1', username: 'creator1' },
                { id: 'h2', username: 'creator2' },
                { id: 'h3', username: 'creator3' },
                { id: 'h4', username: 'creator4' }
            ],
            thumbs: [{ thumbnailUrl: '' }],
            lead: { username: 'maison_brand', niche: 'Fashion & Apparel', dealValue: 750 },
            summary: { totalSaved: 15793, totalCollections: 140, cachedVideosCount: 14581 },
            topCollections: [{ name: 'Models', count: 1791 }, { name: 'Funny', count: 1738 }, { name: 'Brands', count: 1265 }],
            topCreators: [{ username: 'wealth', count: 36 }]
        };
        return renderFrameWithContext(ctx, { w, h }, sec, seed);
    }

    window.initReelStudioView = initReelStudioView;
    window.pauseReelStudioLoop = pauseReelStudioLoop;
    window.openReelStudioPreset = openReelStudioPreset;
    window.switchReelStudioTab = switchReelStudioTab;
    window.selectReelStudioFormat = selectReelStudioFormat;
    window.startReelStudioDemo = startReelStudioDemo;
    window.startReelStudioRecord = startReelStudioRecord;
    window.shuffleReelStudioTake = shuffleReelStudioTake;
    window.stopReelStudioSession = stopReelStudioSession;
    window.exportReelStudioMp4 = exportReelStudioMp4;
    window.downloadReelStudioWebm = downloadReelStudioWebm;
    window.refreshReelStudioLibrary = refreshReelStudioLibrary;
    window.filterReelStudioLibrary = filterReelStudioLibrary;
    window.deleteReelStudioRecording = deleteReelStudioRecording;
    window.recordCurrentAiSearch = recordCurrentAiSearch;
    window.recordCurrentModalVisualTwin = recordCurrentModalVisualTwin;
    window.refreshReelStudioCountBadge = refreshReelStudioLibrary;
    window.__reelStudioRenderFrameAt = __reelStudioRenderFrameAt;
})();
