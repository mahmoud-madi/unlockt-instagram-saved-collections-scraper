/* ============================================================================
   Unlockt 3D Space — Ultra-Smooth Collection Galaxy & 9:16 Media Universe
   ============================================================================ */
(function () {
    'use strict';

    const DEFAULT_FOV = 700;
    const BASE_CAM_BOUND = 5200;
    const MAX_CONCURRENT_IMAGES = 4;
    const MAX_IMAGE_CACHE = 480;
    const MAX_BAKES_PER_FRAME = 1;
    const STAR_COUNT = 260;
    const SETTINGS_KEY = 'unlockt_space3d_settings_v1';

    const CARD_TEX_W = 216;
    const CARD_TEX_H = 384; // Exact 9:16 aspect ratio
    const ORB_TEX_SIZE = 160;

    const PERF_PRESETS = {
        lite: { dpr: 0.85, maxDrawn: 75 },
        smooth: { dpr: 1.0, maxDrawn: 140 },
        crisp: { dpr: null, maxDrawn: 240 }
    };

    const PLANET_PALETTES = [
        ['#ec4899', '#8b5cf6', '#1e1035'],
        ['#38bdf8', '#6366f1', '#111c44'],
        ['#f59e0b', '#ef4444', '#380909'],
        ['#10b981', '#06b6d4', '#062c3b'],
        ['#a855f7', '#ec4899', '#2b0649'],
        ['#f43f5e', '#fb923c', '#3d0414'],
        ['#22d3ee', '#3b82f6', '#0b1426']
    ];

    const DEFAULT_SETTINGS = {
        hoverVideoPreview: true,
        showHoverInfo: true,
        showLabels: true,
        showSpaceFx: true,
        cardScale: 1.0,
        spacing: 1.0,
        moveSpeed: 1.0,
        cardAspect: '9:16',
        perfMode: 'smooth'
    };

    const SIZE_STEPS = [
        { label: 'S', scale: 0.8 },
        { label: 'M', scale: 1.0 },
        { label: 'L', scale: 1.25 },
        { label: 'XL', scale: 1.55 }
    ];

    const state3d = {
        initialized: false,
        running: false,
        rafId: null,
        modalPauseTimer: null,
        lastFrameTime: 0,
        mode: 'galaxy', // 'galaxy' | 'collection'
        collectionId: '__galaxy__',
        collectionName: 'All Collections',
        typeFilter: 'all',
        limit: 180,
        page: 1,
        totalItems: 0,
        totalPages: 1,
        worldExtent: 2600,
        searchQuery: '',
        layout: 'planets', // 'planets' | 'sphere' | 'spiral' | 'wall'
        nodeStyle: 'orb',  // 'orb' | 'card'
        userPinnedStyle: false,
        dragMode: 'glide', // 'glide' | 'orbit'
        autoDrift: true,
        settings: { ...DEFAULT_SETTINGS },

        collections: [],
        allNodes: [],
        nodes: [],
        currentItems: [],

        // Camera & smoothed targets
        camX: 0, camY: 0, camZ: -980,
        yaw: 0, pitch: 0.06, fov: DEFAULT_FOV,
        targetX: 0, targetY: 0, targetZ: -980,
        targetYaw: 0, targetPitch: 0.06,
        vx: 0, vy: 0, vz: 0,

        // Pointer / gesture state
        dragging: false,
        dragButton: 0,
        dragAction: 'glide',
        dragStartX: 0, dragStartY: 0,
        lastPointerX: 0, lastPointerY: 0,
        pointerMovedDist: 0,
        mouseX: -9999, mouseY: -9999,
        hoveredNode: null,
        lastHoverNode: null,
        lastHoverX: -9999,
        lastHoverY: -9999,
        hoverVideoTimer: null,
        activeHoverVideoEl: null,
        pinchDist: 0,

        // Held keys / D-pad thrust
        keysHeld: new Set(),
        dpadThrust: { x: 0, y: 0, z: 0 },

        // Warp animation when entering a planet
        warp: null,

        // Canvas metrics & pre-rendered offscreen buffers
        width: 1100,
        height: 640,
        dpr: 1,
        ctx: null,
        bgCanvas: null,
        sphereShadeCanvas: null,
        resizeObserver: null,

        // Texture & sprite streaming
        imageCache: new Map(), // url -> { img, bitmap, status, lastUsed, cardSprite, orbSprite, baked }
        activeLoads: 0,
        pendingQueue: [],
        queuedUrls: new Set(),
        pendingBakeQueue: [],

        // Background stars & rendered hit list
        stars: [],
        projectedHitList: [],
        lastHudUpdate: 0,
        lastHudKey: '',
        lastSceneKey: '',
        loadToken: 0
    };

    const HOOK_LABELS = {
        warp_drop: '🚀 Hyperspace Warp Drop',
        vortex_dive: '🌀 Spiral Vortex Dive',
        macro_pullback: '🔍 Macro Mystery Pull-Back',
        dutch_sweep: '🎥 Dutch-Angle Cinema Roll',
        radar_lock: '🎯 Target Radar Punches',
        orbit_eclipse: '🌑 Dark Eclipse Reveal',
        whip_orbit: '🌪️ 360° Whip-Pan Orbit',
        curtain_rise: '🌅 Low Horizon Sunrise Rise',
        dolly_vertigo: '🌀 Hitchcock Vertigo Zoom',
        slingshot_arc: '☄️ Gravity Slingshot Flyby'
    };

    const MODE_LABELS = {
        roulette: '🎲 Vault Roulette',
        showcase: '🌌 Luxury Flythrough',
        top3_countdown: '🏆 Top 3 Spotlight',
        planet_dive: '🪐 Planet Deep Dive',
        beat_cut: '⚡ 4-Angle Director',
        split_versus: '⚔️ This vs That Duel',
        mosaic_wall: '🎞️ Gallery Walk',
        heartbeat_zoom: '💓 Beat Pulse Drop',
        mystery_blur: '🕵️ Mystery Reveal',
        manual_cine: '🕹️ Free Director Cam'
    };

    const CREATOR_PRESETS = {
        viral_roulette: {
            mode: 'roulette', role: 'viral_creator', lens: 'standard', hook: 'radar_lock',
            grade: 'cyber_neon', sfxMode: 'subtle', outro: 'zoom_back', textStyle: 'bold_viral',
            textAnim: 'pop_spring', textPos: 'top', textTiming: 'hook_only',
            hookText: 'POV: Opening 1 random saved reel', subText: 'Wait until it locks on 👀',
            progressBar: true, cinemaFx: true
        },
        luxury_editorial: {
            mode: 'mosaic_wall', role: 'luxury_fashion', lens: 'anamorphic', hook: 'curtain_rise',
            grade: 'warm_film', sfxMode: 'subtle', outro: 'fade_black', textStyle: 'minimal_serif',
            textAnim: 'fade_blur', textPos: 'center', textTiming: 'until_video',
            hookText: 'Curated Aesthetics Archive', subText: 'Save for creative direction',
            progressBar: false, cinemaFx: true
        },
        fpv_hype: {
            mode: 'heartbeat_zoom', role: 'fpv_drone', lens: 'wide', hook: 'whip_orbit',
            grade: 'cyber_neon', sfxMode: 'scifi', outro: 'flash_cut', textStyle: 'neon_glow',
            textAnim: 'word_by_word', textPos: 'top', textTiming: 'hook_only',
            hookText: 'Which reel hits hardest?', subText: 'Drop your vote below 👇',
            progressBar: true, cinemaFx: true
        },
        mystery_drop: {
            mode: 'mystery_blur', role: 'cinema_dp', lens: 'telephoto', hook: 'orbit_eclipse',
            grade: 'noir_3d', sfxMode: 'subtle', outro: 'zoom_back', textStyle: 'glass_pill',
            textAnim: 'slide_up', textPos: 'center', textTiming: 'until_video',
            hookText: '3… 2… 1… Wait for the reveal', subText: '',
            progressBar: false, cinemaFx: true
        },
        duel_versus: {
            mode: 'split_versus', role: 'viral_creator', lens: 'standard', hook: 'dutch_sweep',
            grade: 'golden_hour', sfxMode: 'subtle', outro: 'zoom_back', textStyle: 'news_ticker',
            textAnim: 'pop_spring', textPos: 'top', textTiming: 'until_video',
            hookText: 'Option A or Option B?', subText: 'Pick yours before the lock-on!',
            progressBar: true, cinemaFx: true
        }
    };

    const director = {
        active: false,
        isRecording: false,
        mode: 'roulette',
        role: 'cinema_dp',
        lens: 'standard',
        hook: 'random',
        resolvedHook: 'macro_pullback',
        lastHookId: '',
        targetMode: 'random_cached',
        introPace: 'cinematic',
        playMode: 'full_video',
        sfxMode: 'off',
        grade: 'none',
        outro: 'zoom_back',
        quality: '1080_30',
        hookText: '',
        subText: '',
        textStyle: 'bold_viral',
        textAnim: 'pop_spring',
        textPos: 'top',
        textTiming: 'hook_only',
        watermark: '',
        cinemaFx: true,
        includeAudio: true,
        showCredit: true,
        showStats: true,
        progressBar: false,
        showLabels: false,

        startTimeMs: 0,
        totalDuration: 15,
        segments: [],
        targets: [],
        lastBlueprint: null,
        activeTargetKey: '',
        playedTargetKeys: new Set(),
        preloadedTargetKeys: new Set(),
        sfxFiredKeys: new Set(),

        recCanvas: null,
        recCtx: null,
        recBgCanvas: null,
        recVideoTrack: null,
        lastRecFrameMs: 0,
        recFrameCounter: 0,
        fpsSampleCount: 0,
        fpsSampleStartMs: 0,
        liveFps: 0,
        audioActiveLive: false,
        monitorRect: null, // { x, y, w, h } on main stage canvas

        heroVideoEl: null,
        audioCtx: null,
        mediaSource: null,
        streamDest: null,
        silOsc: null,
        silGain: null,
        mediaCache: new Map(), // node.key -> { fallbackImg, carouselImgs, videoUrl, videoDuration }

        mediaRecorder: null,
        recordedChunks: [],
        lastBlob: null,
        lastBlobUrl: '',
        lastMeta: null,
        recStopIntent: 'save', // 'save' | 'discard'
        lastHudTick: 0,

        // Manual Director Cam state
        manualHeroNode: null,
        manualHeroClosing: false,
        manualHeroStartMs: 0,
        manualHeroExpand: 0
    };

    function getEl(id) {
        return document.getElementById(id);
    }

    function escapeHtml3d(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function formatCompactNum(num) {
        const n = Number(num || 0);
        if (!Number.isFinite(n) || n <= 0) return '0';
        if (n >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
        if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'K';
        return String(Math.round(n));
    }

    function hashString(str) {
        let h = 2166136261;
        const s = String(str || '');
        for (let i = 0; i < s.length; i++) {
            h ^= s.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return h >>> 0;
    }

    function getPaletteForKey(key) {
        return PLANET_PALETTES[hashString(key) % PLANET_PALETTES.length];
    }

    function drawRoundedRectPath(ctx, x, y, w, h, r) {
        const rr = Math.min(r, w * 0.5, h * 0.5);
        ctx.beginPath();
        ctx.moveTo(x + rr, y);
        ctx.arcTo(x + w, y, x + w, y + h, rr);
        ctx.arcTo(x + w, y + h, x, y + h, rr);
        ctx.arcTo(x, y + h, x, y, rr);
        ctx.arcTo(x, y, x + w, y, rr);
        ctx.closePath();
    }

    // ------------------------------------------------------------------------
    // Settings Persistence & Live Application
    // ------------------------------------------------------------------------
    function loadSettings() {
        try {
            if (typeof localStorage !== 'undefined') {
                const raw = localStorage.getItem(SETTINGS_KEY);
                if (raw) {
                    const parsed = JSON.parse(raw);
                    if (parsed && typeof parsed === 'object') {
                        state3d.settings = {
                            ...DEFAULT_SETTINGS,
                            ...parsed,
                            cardScale: Math.max(0.65, Math.min(1.65, Number(parsed.cardScale) || 1.0)),
                            spacing: Math.max(0.65, Math.min(1.65, Number(parsed.spacing) || 1.0)),
                            moveSpeed: Math.max(0.5, Math.min(2.0, Number(parsed.moveSpeed) || 1.0)),
                            cardAspect: ['9:16', '4:5', '1:1'].includes(parsed.cardAspect) ? parsed.cardAspect : '9:16',
                            perfMode: PERF_PRESETS[parsed.perfMode] ? parsed.perfMode : 'smooth'
                        };
                    }
                }
            }
        } catch (_) {}
    }

    function saveSettings() {
        try {
            if (typeof localStorage !== 'undefined') {
                localStorage.setItem(SETTINGS_KEY, JSON.stringify(state3d.settings));
            }
        } catch (_) {}
    }

    function getSizeLabelForScale(scale) {
        let best = SIZE_STEPS[1];
        let bestDiff = Infinity;
        for (const st of SIZE_STEPS) {
            const d = Math.abs((scale || 1.0) - st.scale);
            if (d < bestDiff) {
                bestDiff = d;
                best = st;
            }
        }
        return best.label;
    }

    function getAspectRatioMultiplier() {
        const a = state3d.settings.cardAspect || '9:16';
        if (a === '1:1') return 1.0;
        if (a === '4:5') return 1.25;
        return 16 / 9;
    }

    function syncSettingsUI() {
        const s = state3d.settings;
        const setChk = (id, v) => { const el = getEl(id); if (el) el.checked = Boolean(v); };
        const setVal = (id, v) => { const el = getEl(id); if (el) el.value = String(v); };
        const setTxt = (id, t) => { const el = getEl(id); if (el) el.textContent = t; };

        setChk('space3dSetHoverVideo', s.hoverVideoPreview);
        setChk('space3dSetHoverInfo', s.showHoverInfo);
        setChk('space3dSetShowLabels', s.showLabels);
        setChk('space3dSetShowSpaceFx', s.showSpaceFx);

        setVal('space3dSetCardScale', s.cardScale);
        setTxt('space3dValCardScale', `${s.cardScale.toFixed(2)}x`);
        setTxt('space3dSizeBtn', `📐 Size: ${getSizeLabelForScale(s.cardScale)}`);

        setVal('space3dSetSpacing', s.spacing);
        setTxt('space3dValSpacing', `${s.spacing.toFixed(2)}x`);

        setVal('space3dSetSpeed', s.moveSpeed);
        setTxt('space3dValSpeed', `${s.moveSpeed.toFixed(1)}x`);

        setVal('space3dSetAspect', s.cardAspect || '9:16');
        setVal('space3dSetPerfMode', s.perfMode);
    }

    function getPerfConfig() {
        const preset = PERF_PRESETS[state3d.settings.perfMode] || PERF_PRESETS.smooth;
        const dpr = preset.dpr != null ? preset.dpr : Math.min(window.devicePixelRatio || 1, 1.35);
        return { dpr, maxDrawn: preset.maxDrawn };
    }

    function initStars() {
        if (state3d.stars.length > 0) return;
        const colors = ['#ffffff', '#e0f2fe', '#fce7f3', '#ddd6fe', '#bae6fd', '#fde68a'];
        for (let i = 0; i < STAR_COUNT; i++) {
            state3d.stars.push({
                x: (Math.random() - 0.5) * 4400,
                y: (Math.random() - 0.5) * 3200,
                z: (Math.random() - 0.5) * 4400,
                size: 0.7 + Math.random() * 1.7,
                alpha: 0.28 + Math.random() * 0.68,
                twinklePhase: Math.random() * Math.PI * 2,
                color: colors[i % colors.length]
            });
        }
    }

    // ------------------------------------------------------------------------
    // Pre-rendered Offscreen Backdrop & Sphere Lighting Sprites
    // ------------------------------------------------------------------------
    function ensureSphereShadeSprite() {
        if (state3d.sphereShadeCanvas || typeof document === 'undefined') return;
        const c = document.createElement('canvas');
        c.width = ORB_TEX_SIZE;
        c.height = ORB_TEX_SIZE;
        let sctx = null;
        try { sctx = c.getContext('2d'); } catch (_) { sctx = null; }
        if (!sctx) return;

        const r = ORB_TEX_SIZE * 0.5;
        const shade = sctx.createRadialGradient(r * 0.66, r * 0.66, r * 0.08, r, r, r * 1.04);
        shade.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
        shade.addColorStop(0.55, 'rgba(0, 0, 0, 0.02)');
        shade.addColorStop(1, 'rgba(2, 4, 14, 0.6)');
        sctx.fillStyle = shade;
        sctx.beginPath();
        sctx.arc(r, r, r, 0, Math.PI * 2);
        sctx.fill();
        state3d.sphereShadeCanvas = c;
    }

    function rebuildBackgroundCanvas() {
        if (typeof document === 'undefined') return;
        const w = Math.max(320, state3d.width);
        const h = Math.max(320, state3d.height);
        const halfW = w * 0.5;
        const halfH = h * 0.5;

        if (!state3d.bgCanvas) state3d.bgCanvas = document.createElement('canvas');
        state3d.bgCanvas.width = w;
        state3d.bgCanvas.height = h;
        let bctx = null;
        try { bctx = state3d.bgCanvas.getContext('2d'); } catch (_) { bctx = null; }
        if (!bctx) return;

        const bgGrad = bctx.createRadialGradient(halfW, halfH * 0.85, 60, halfW, halfH, Math.max(w, h) * 0.88);
        bgGrad.addColorStop(0, '#141a3a');
        bgGrad.addColorStop(0.45, '#090b1a');
        bgGrad.addColorStop(1, '#04050c');
        bctx.fillStyle = bgGrad;
        bctx.fillRect(0, 0, w, h);

        const neb1 = bctx.createRadialGradient(w * 0.22, h * 0.26, 10, w * 0.22, h * 0.26, w * 0.44);
        neb1.addColorStop(0, 'rgba(139, 92, 246, 0.16)');
        neb1.addColorStop(1, 'rgba(139, 92, 246, 0)');
        bctx.fillStyle = neb1;
        bctx.fillRect(0, 0, w, h);

        const neb2 = bctx.createRadialGradient(w * 0.78, h * 0.72, 10, w * 0.78, h * 0.72, w * 0.46);
        neb2.addColorStop(0, 'rgba(236, 72, 153, 0.12)');
        neb2.addColorStop(1, 'rgba(236, 72, 153, 0)');
        bctx.fillStyle = neb2;
        bctx.fillRect(0, 0, w, h);
    }

    // ------------------------------------------------------------------------
    // Off-Main-Thread Texture Decoding & Pre-baked 9:16 Card / Orb Sprites
    // ------------------------------------------------------------------------
    function touchImageCache(url) {
        const entry = state3d.imageCache.get(url);
        if (entry) {
            entry.lastUsed = performance.now ? performance.now() : Date.now();
        }
        return entry;
    }

    function evictImageCacheIfNeeded() {
        if (state3d.imageCache.size <= MAX_IMAGE_CACHE) return;
        let oldestUrl = null;
        let oldestTime = Infinity;
        for (const [url, entry] of state3d.imageCache.entries()) {
            if (entry.status !== 'loading' && entry.lastUsed < oldestTime) {
                oldestTime = entry.lastUsed;
                oldestUrl = url;
            }
        }
        if (oldestUrl) {
            const stale = state3d.imageCache.get(oldestUrl);
            if (stale && stale.bitmap && typeof stale.bitmap.close === 'function') {
                try { stale.bitmap.close(); } catch (_) {}
            }
            state3d.imageCache.delete(oldestUrl);
        }
    }

    function bakeSpritesForEntry(entry) {
        if (!entry || entry.baked || entry.status !== 'ready' || typeof document === 'undefined') return;
        const src = entry.bitmap || entry.img;
        if (!src) return;
        entry.baked = true;

        const iw = src.naturalWidth || src.width || 1;
        const ih = src.naturalHeight || src.height || 1;
        const imgRatio = iw / ih;

        // 1. Pre-bake exact 9:16 rounded cardSprite (216 x 384)
        const cc = document.createElement('canvas');
        cc.width = CARD_TEX_W;
        cc.height = CARD_TEX_H;
        let cctx = null;
        try { cctx = cc.getContext('2d'); } catch (_) { cctx = null; }
        if (cctx) {
            cctx.save();
            drawRoundedRectPath(cctx, 0, 0, CARD_TEX_W, CARD_TEX_H, 18);
            cctx.clip();

            cctx.fillStyle = '#090c1a';
            cctx.fillRect(0, 0, CARD_TEX_W, CARD_TEX_H);

            if (imgRatio <= 0.78) {
                const scale = Math.max(CARD_TEX_W / iw, CARD_TEX_H / ih);
                const dw = iw * scale;
                const dh = ih * scale;
                cctx.drawImage(src, (CARD_TEX_W - dw) * 0.5, (CARD_TEX_H - dh) * 0.5, dw, dh);
            } else {
                const bgScale = Math.max(CARD_TEX_W / iw, CARD_TEX_H / ih);
                const bgW = iw * bgScale;
                const bgH = ih * bgScale;
                cctx.save();
                cctx.globalAlpha = 0.28;
                cctx.drawImage(src, (CARD_TEX_W - bgW) * 0.5, (CARD_TEX_H - bgH) * 0.5, bgW, bgH);
                cctx.restore();

                cctx.fillStyle = 'rgba(4, 6, 16, 0.45)';
                cctx.fillRect(0, 0, CARD_TEX_W, CARD_TEX_H);

                const fgScale = Math.min(CARD_TEX_W / iw, (CARD_TEX_H * 0.86) / ih);
                const fgW = iw * fgScale;
                const fgH = ih * fgScale;
                cctx.drawImage(src, (CARD_TEX_W - fgW) * 0.5, (CARD_TEX_H - fgH) * 0.5, fgW, fgH);
            }

            const scrim = cctx.createLinearGradient(0, CARD_TEX_H * 0.65, 0, CARD_TEX_H);
            scrim.addColorStop(0, 'rgba(0,0,0,0)');
            scrim.addColorStop(1, 'rgba(3,5,14,0.68)');
            cctx.fillStyle = scrim;
            cctx.fillRect(0, 0, CARD_TEX_W, CARD_TEX_H);
            cctx.restore();
            entry.cardSprite = cc;
        }

        // 2. Pre-bake circular orbSprite (160 x 160) with sphere lighting
        ensureSphereShadeSprite();
        const oc = document.createElement('canvas');
        oc.width = ORB_TEX_SIZE;
        oc.height = ORB_TEX_SIZE;
        let octx = null;
        try { octx = oc.getContext('2d'); } catch (_) { octx = null; }
        if (octx) {
            const r = ORB_TEX_SIZE * 0.5;
            octx.save();
            octx.beginPath();
            octx.arc(r, r, r, 0, Math.PI * 2);
            octx.clip();

            const side = Math.min(iw, ih);
            octx.drawImage(src, (iw - side) * 0.5, (ih - side) * 0.5, side, side, 0, 0, ORB_TEX_SIZE, ORB_TEX_SIZE);
            if (state3d.sphereShadeCanvas) {
                octx.drawImage(state3d.sphereShadeCanvas, 0, 0);
            }
            octx.restore();
            entry.orbSprite = oc;
        }

        // Release raw decoded bitmap & HD JPEG immediately after baking GPU sprites
        if (entry.bitmap && typeof entry.bitmap.close === 'function') {
            try { entry.bitmap.close(); } catch (_) {}
        }
        entry.bitmap = null;
        entry.img = null;
    }

    function processBakeQueue() {
        let count = 0;
        while (count < MAX_BAKES_PER_FRAME && state3d.pendingBakeQueue.length > 0) {
            const entry = state3d.pendingBakeQueue.shift();
            if (entry && !entry.baked) {
                bakeSpritesForEntry(entry);
                count++;
            }
        }
    }

    function pumpImageQueue() {
        if (typeof Image === 'undefined') return;
        while (state3d.activeLoads < MAX_CONCURRENT_IMAGES && state3d.pendingQueue.length > 0) {
            const next = state3d.pendingQueue.shift();
            if (!next) continue;
            state3d.queuedUrls.delete(next.url);
            const existing = state3d.imageCache.get(next.url);
            if (existing && existing.status !== 'loading') continue;

            state3d.activeLoads++;
            const entry = existing || {
                img: new Image(),
                bitmap: null,
                status: 'loading',
                lastUsed: performance.now ? performance.now() : Date.now(),
                cardSprite: null,
                orbSprite: null,
                baked: false
            };
            entry.status = 'loading';
            state3d.imageCache.set(next.url, entry);

            const finish = (status) => {
                entry.status = status;
                entry.lastUsed = performance.now ? performance.now() : Date.now();
                state3d.activeLoads = Math.max(0, state3d.activeLoads - 1);
                pumpImageQueue();

                if (status === 'ready') {
                    if (typeof createImageBitmap === 'function' && entry.img) {
                        createImageBitmap(entry.img)
                            .then((bmp) => {
                                entry.bitmap = bmp;
                                state3d.pendingBakeQueue.push(entry);
                            })
                            .catch(() => {
                                state3d.pendingBakeQueue.push(entry);
                            });
                    } else {
                        state3d.pendingBakeQueue.push(entry);
                    }
                } else {
                    entry.img = null;
                }
            };

            entry.img.onload = () => finish('ready');
            entry.img.onerror = () => finish('error');
            entry.img.decoding = 'async';
            entry.img.src = next.url;
        }
    }

    function requestNodeSprites(url, priority) {
        if (!url || typeof Image === 'undefined') return null;
        const cached = touchImageCache(url);
        if (cached) {
            return cached.status === 'ready' ? cached : null;
        }
        if (!state3d.queuedUrls.has(url)) {
            evictImageCacheIfNeeded();
            state3d.queuedUrls.add(url);
            if (priority > 0.65) {
                state3d.pendingQueue.unshift({ url, priority });
            } else {
                state3d.pendingQueue.push({ url, priority });
            }
            if (state3d.pendingQueue.length > 180) {
                const dropped = state3d.pendingQueue.pop();
                if (dropped) state3d.queuedUrls.delete(dropped.url);
            }
            pumpImageQueue();
        }
        return null;
    }

    // ------------------------------------------------------------------------
    // Layout Geometry Builders (planets, sphere, spiral, wall)
    // ------------------------------------------------------------------------
    function assignNodePositions(nodes, layout) {
        const count = nodes.length;
        if (count === 0) return;

        const goldenAngle = Math.PI * (3 - Math.sqrt(5));
        const sp = state3d.settings.spacing || 1.0;
        const aspectBoost = state3d.nodeStyle === 'card'
            ? (state3d.settings.cardAspect === '1:1' ? 1.0 : (state3d.settings.cardAspect === '4:5' ? 1.1 : 1.24))
            : 1.0;
        const tallSpaceBoost = aspectBoost * sp;

        if (layout === 'sphere') {
            const radius = Math.max(430, Math.sqrt(count) * 86) * tallSpaceBoost;
            for (let i = 0; i < count; i++) {
                const yNorm = count === 1 ? 0 : 1 - (i / (count - 1)) * 2;
                const rAtY = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));
                const theta = goldenAngle * i;
                nodes[i].baseX = Math.cos(theta) * rAtY * radius;
                nodes[i].baseY = yNorm * radius * 0.92;
                nodes[i].baseZ = Math.sin(theta) * rAtY * radius;
            }
        } else if (layout === 'spiral') {
            const arms = 3;
            const maxRadius = Math.max(760, Math.sqrt(count) * 145) * tallSpaceBoost;
            for (let i = 0; i < count; i++) {
                const arm = i % arms;
                const step = Math.floor(i / arms);
                const maxSteps = Math.max(1, Math.ceil(count / arms));
                const t = step / maxSteps;
                const r = (150 * sp) + t * maxRadius;
                const angle = (arm * ((Math.PI * 2) / arms)) + t * Math.PI * 4.4;
                const tiltY = (Math.sin(angle * 0.7 + i * 0.3) * 155 + (t - 0.5) * 200) * tallSpaceBoost;
                nodes[i].baseX = Math.cos(angle) * r;
                nodes[i].baseY = tiltY;
                nodes[i].baseZ = Math.sin(angle) * r;
            }
        } else if (layout === 'wall') {
            const cols = Math.max(4, Math.min(13, Math.ceil(Math.sqrt(count * 1.55))));
            const rows = Math.ceil(count / cols);
            const spacingX = 220 * sp;
            const spacingY = 335 * sp;
            const arcRadius = Math.max(980, cols * 135) * sp;
            for (let i = 0; i < count; i++) {
                const col = i % cols;
                const row = Math.floor(i / cols);
                const colNorm = cols > 1 ? (col / (cols - 1)) - 0.5 : 0;
                const theta = colNorm * Math.min(1.7, cols * 0.135);
                nodes[i].baseX = Math.sin(theta) * arcRadius;
                nodes[i].baseY = (row - (rows - 1) / 2) * spacingY;
                nodes[i].baseZ = Math.cos(theta) * arcRadius - arcRadius + 260;
            }
        } else {
            const spread = Math.max(540, Math.sqrt(count) * 150) * tallSpaceBoost;
            for (let i = 0; i < count; i++) {
                const n = nodes[i];
                const seed = hashString(n.key || i);
                const radialT = Math.sqrt((i + 0.65) / (count + 0.5));
                const theta = i * goldenAngle + ((seed % 100) / 100) * 0.35;
                const r = (i === 0 && count > 8 ? 0 : (140 * sp) + radialT * spread);
                const waveY = (((seed >> 8) % 200) / 200 - 0.5) * Math.min(980 * sp, (320 * sp) + spread * 0.72);
                const zLayer = Math.sin(theta * 1.7 + radialT * 3.1) * (spread * 0.68) + (((seed >> 16) % 200) / 200 - 0.5) * (300 * sp);
                n.baseX = Math.cos(theta) * r * 1.15;
                n.baseY = waveY;
                n.baseZ = zLayer;
            }
        }

        let maxAbsCoord = 0;
        for (let i = 0; i < count; i++) {
            nodes[i].x = nodes[i].baseX;
            nodes[i].y = nodes[i].baseY;
            nodes[i].z = nodes[i].baseZ;
            const m = Math.max(Math.abs(nodes[i].baseX), Math.abs(nodes[i].baseY), Math.abs(nodes[i].baseZ));
            if (m > maxAbsCoord) maxAbsCoord = m;
        }
        state3d.worldExtent = Math.max(1800, Math.round(maxAbsCoord + 600));
    }

    function getCameraBound() {
        return Math.max(BASE_CAM_BOUND, (state3d.worldExtent || 2600) + 2800);
    }

    function clampCameraTargets() {
        const bound = getCameraBound();
        state3d.targetX = Math.max(-bound, Math.min(bound, state3d.targetX));
        state3d.targetY = Math.max(-bound, Math.min(bound, state3d.targetY));
        state3d.targetZ = Math.max(-bound, Math.min(bound, state3d.targetZ));
        state3d.targetPitch = Math.max(-1.25, Math.min(1.25, state3d.targetPitch));
    }

    function getDefaultCameraForState() {
        const count = Math.max(1, state3d.nodes.length);
        const cardDistBoost = state3d.nodeStyle === 'card' ? 1.14 : 1;
        if (state3d.layout === 'wall') {
            return { x: 0, y: 0, z: Math.round(-980 * cardDistBoost), yaw: 0, pitch: 0.02 };
        }
        if (state3d.layout === 'spiral') {
            return { x: 0, y: -150, z: Math.round(-Math.min(1950, 820 + Math.sqrt(count) * 50) * cardDistBoost), yaw: 0, pitch: 0.34 };
        }
        if (state3d.layout === 'sphere') {
            return { x: 0, y: 0, z: Math.round(-Math.min(1880, 780 + Math.sqrt(count) * 54) * cardDistBoost), yaw: 0, pitch: 0.08 };
        }
        const depth = state3d.mode === 'galaxy' ? -1080 : -Math.round(Math.min(1780, 800 + Math.sqrt(count) * 46) * cardDistBoost);
        return { x: 0, y: 0, z: depth, yaw: 0, pitch: 0.06 };
    }

    function resetCamera(immediate) {
        const def = getDefaultCameraForState();
        state3d.targetX = def.x;
        state3d.targetY = def.y;
        state3d.targetZ = def.z;
        state3d.targetYaw = def.yaw;
        state3d.targetPitch = def.pitch;
        state3d.vx = 0;
        state3d.vy = 0;
        state3d.vz = 0;
        if (immediate) {
            state3d.camX = def.x;
            state3d.camY = def.y;
            state3d.camZ = def.z;
            state3d.yaw = def.yaw;
            state3d.pitch = def.pitch;
        }
    }

    // ------------------------------------------------------------------------
    // Data Loading (Collections Galaxy & Collection Items)
    // ------------------------------------------------------------------------
    function setLoadingOverlay(visible, text) {
        const overlay = getEl('space3dLoadingOverlay');
        if (!overlay) return;
        overlay.classList.toggle('hidden', !visible);
        const label = overlay.querySelector('.space3d-loading-text');
        if (label && text) label.textContent = text;
    }

    function syncStyleToggleUI() {
        const styleBtn = getEl('space3dStyleToggle');
        if (!styleBtn) return;
        styleBtn.textContent = state3d.nodeStyle === 'orb' ? '🪐 Planets' : '🃏 9:16 Cards';
        styleBtn.classList.toggle('active', state3d.nodeStyle === 'card');
    }

    function getSliceRangeText() {
        if (state3d.mode !== 'collection') return '';
        if (state3d.limit === 'all') {
            return `${state3d.nodes.length.toLocaleString()} Covers`;
        }
        const total = Math.max(state3d.nodes.length, state3d.totalItems || 0);
        if (total === 0) return '0 Covers';
        const perPage = Number(state3d.limit) || 180;
        const startIdx = ((Math.max(1, state3d.page) - 1) * perPage) + 1;
        const endIdx = Math.min(total, startIdx + Math.max(0, state3d.currentItems.length - 1));
        if (state3d.totalPages > 1) {
            return `${startIdx.toLocaleString()}–${endIdx.toLocaleString()} of ${total.toLocaleString()}`;
        }
        return `${state3d.nodes.length.toLocaleString()} Covers`;
    }

    function updateSceneTitle() {
        const el = getEl('space3dSceneTitle');
        if (!el) return;
        const key = `${state3d.mode}|${state3d.collectionName}|${state3d.nodes.length}|${state3d.layout}|${state3d.page}|${state3d.limit}|${state3d.totalItems}`;
        if (key === state3d.lastSceneKey) return;
        state3d.lastSceneKey = key;
        if (state3d.mode === 'galaxy') {
            el.textContent = `🪐 All Collections Galaxy · ${state3d.nodes.length} Planets`;
        } else {
            el.textContent = `🎬 ${state3d.collectionName} · ${getSliceRangeText()}`;
        }
    }

    function clearSearchInput() {
        state3d.searchQuery = '';
        const searchEl = getEl('space3dSearchInput');
        if (searchEl) {
            searchEl.value = '';
            searchEl.placeholder = state3d.mode === 'galaxy'
                ? '🔍 Search collections...'
                : '🔍 Filter @user / caption...';
        }
    }

    function syncPageNavUI() {
        const nav = getEl('space3dPageNav');
        const sel = getEl('space3dPageSelect');
        const prevBtn = getEl('space3dPrevPageBtn');
        const nextBtn = getEl('space3dNextPageBtn');
        if (!nav || !sel) return;

        const show = state3d.mode === 'collection' && state3d.limit !== 'all' && state3d.totalPages > 1;
        nav.classList.toggle('hidden', !show);
        if (!show) {
            sel.innerHTML = '';
            return;
        }

        const perPage = Number(state3d.limit) || 180;
        const total = Math.max(1, state3d.totalItems || perPage * state3d.totalPages);
        const totalPages = Math.max(1, state3d.totalPages || 1);
        const curPage = Math.max(1, Math.min(totalPages, state3d.page || 1));

        let html = '';
        for (let p = 1; p <= totalPages; p++) {
            const s = (p - 1) * perPage + 1;
            const e = Math.min(total, p * perPage);
            html += `<option value="${p}">${s.toLocaleString()}–${e.toLocaleString()} / ${total.toLocaleString()} (${p}/${totalPages})</option>`;
        }
        sel.innerHTML = html;
        sel.value = String(curPage);
        if (prevBtn) prevBtn.disabled = curPage <= 1;
        if (nextBtn) nextBtn.disabled = curPage >= totalPages;
    }

    function buildCollectionPlanetNodes(collections) {
        const visible = (collections || []).filter(c =>
            c &&
            c.type !== 'ALL_MEDIA_AUTO_COLLECTION' &&
            c.type !== 'AUDIO_AUTO_COLLECTION' &&
            Number(c.count || 0) > 0
        );
        const sorted = [...visible].sort((a, b) => Number(b.count || 0) - Number(a.count || 0));
        const maxCount = Math.max(1, sorted[0]?.count || 1);

        return sorted.map((col, idx) => {
            const c = Math.max(1, Number(col.count || 1));
            const sizeScale = 0.72 + Math.sqrt(c / maxCount) * 0.95;
            const thumb = col.coverUrl || (Array.isArray(col.previewThumbnails) && col.previewThumbnails[0]) || '';
            const seed = hashString(col.id || col.name || idx);
            return {
                kind: 'collection',
                key: `col_${col.id}`,
                id: String(col.id),
                title: col.name || 'Collection',
                subtitle: `${c.toLocaleString()} saved items`,
                badge: `${c.toLocaleString()} items`,
                thumbUrl: thumb,
                radius: Math.round(48 * sizeScale),
                palette: getPaletteForKey(col.id || col.name),
                hasRing: c >= 25 || (seed % 3 === 0),
                ringTilt: ((seed % 60) - 30) * 0.015,
                phase: (seed % 628) / 100,
                hoverT: 0,
                highlightUntil: 0,
                _labelCache: null,
                collection: col,
                item: null,
                baseX: 0, baseY: 0, baseZ: 0,
                x: 0, y: 0, z: 0
            };
        });
    }

    function buildItemSpaceNodes(items) {
        return (items || []).map((item, idx) => {
            const idStr = String(item.id || idx);
            const isReel = item.type === 'reel' || item.type === 'video' || Boolean(item.isVideo);
            const isCarousel = item.type === 'carousel' || (Array.isArray(item.carouselMedia) && item.carouselMedia.length > 1);
            const likes = Math.max(Number(item.likes || 0), Number(item.likeCount || 0));
            const views = Math.max(Number(item.views || 0), Number(item.viewCount || 0), Number(item.playCount || 0));
            const engagementBoost = Math.min(0.45, Math.log10(Math.max(10, likes + views * 0.1)) * 0.08);
            const seed = hashString(idStr);

            return {
                kind: 'item',
                key: `item_${idStr}`,
                id: idStr,
                title: item.username ? `@${item.username}` : 'Instagram Save',
                subtitle: isReel ? 'Reel / Video' : (isCarousel ? 'Carousel' : 'Photo Post'),
                badge: isReel ? 'REEL' : (isCarousel ? 'CAROUSEL' : 'POST'),
                isReel,
                isCarousel,
                isCached: Boolean(item.hasLocalVideo || item.hasLocalThumbnail),
                likes,
                views,
                thumbUrl: `/api/thumbnails/${encodeURIComponent(idStr)}`,
                radius: Math.round(42 * (0.9 + engagementBoost)),
                palette: getPaletteForKey(item.username || idStr),
                hasRing: isReel,
                ringTilt: ((seed % 50) - 25) * 0.015,
                phase: (seed % 628) / 100,
                hoverT: 0,
                highlightUntil: 0,
                _labelCache: null,
                collection: null,
                item,
                baseX: 0, baseY: 0, baseZ: 0,
                x: 0, y: 0, z: 0
            };
        });
    }

    function populateCollectionSelect(collections) {
        const sel = getEl('space3dCollectionSelect');
        if (!sel) return;
        const prev = state3d.collectionId || '__galaxy__';
        const valid = (collections || [])
            .filter(c => c && c.type !== 'AUDIO_AUTO_COLLECTION' && Number(c.count || 0) > 0)
            .sort((a, b) => {
                if (a.type === 'ALL_MEDIA_AUTO_COLLECTION') return -1;
                if (b.type === 'ALL_MEDIA_AUTO_COLLECTION') return 1;
                return Number(b.count || 0) - Number(a.count || 0);
            });

        let html = '<option value="__galaxy__">🌌 All Collections (3D Planets)</option>';
        for (const c of valid) {
            const label = c.type === 'ALL_MEDIA_AUTO_COLLECTION'
                ? `✨ All Saved Vault (${Number(c.count || 0).toLocaleString()})`
                : `🪐 ${escapeHtml3d(c.name || c.id)} (${Number(c.count || 0).toLocaleString()})`;
            html += `<option value="${escapeHtml3d(c.id)}">${label}</option>`;
        }
        sel.innerHTML = html;
        sel.value = [...sel.options].some(o => o.value === prev) ? prev : '__galaxy__';
    }

    function applySearchFilterAndLayout(shouldResetCam) {
        const q = (state3d.searchQuery || '').trim().toLowerCase();
        if (!q) {
            state3d.nodes = state3d.allNodes.slice();
        } else {
            state3d.nodes = state3d.allNodes.filter(n => {
                if (n.kind === 'collection') {
                    return (n.title || '').toLowerCase().includes(q);
                }
                const it = n.item || {};
                const hay = `${it.username || ''} ${it.fullName || ''} ${it.caption || ''} ${(it.userTags || []).join(' ')}`.toLowerCase();
                return hay.includes(q);
            });
        }
        assignNodePositions(state3d.nodes, state3d.layout);
        if (shouldResetCam) resetCamera(false);
        updateSceneTitle();
        updateHudBar(true);
    }

    async function loadGalaxyMode() {
        const token = ++state3d.loadToken;
        state3d.mode = 'galaxy';
        state3d.collectionId = '__galaxy__';
        state3d.collectionName = 'All Collections';
        state3d.page = 1;
        state3d.totalItems = 0;
        state3d.totalPages = 1;
        state3d.hoveredNode = null;
        hideHoverCard();
        clearSearchInput();
        syncPageNavUI();

        if (!state3d.userPinnedStyle) {
            state3d.nodeStyle = 'orb';
            syncStyleToggleUI();
        }

        const sel = getEl('space3dCollectionSelect');
        if (sel && sel.value !== '__galaxy__') sel.value = '__galaxy__';
        const backBtn = getEl('space3dBackGalaxyBtn');
        if (backBtn) backBtn.classList.add('hidden');

        if (!state3d.collections || state3d.collections.length === 0) {
            setLoadingOverlay(true, 'Mapping your 3D Collection Galaxy...');
            try {
                const cachedCols = window.state?.instagramCollections;
                if (Array.isArray(cachedCols) && cachedCols.length > 0) {
                    state3d.collections = cachedCols;
                } else {
                    const res = await fetch('/api/collections');
                    const data = await res.json();
                    if (token !== state3d.loadToken) return;
                    state3d.collections = data.instagramCollections || data.collections || [];
                }
            } catch (e) {
                console.warn('[Space3D] Failed to load collections:', e.message);
            } finally {
                setLoadingOverlay(false);
            }
        }
        if (token !== state3d.loadToken) return;

        populateCollectionSelect(state3d.collections);
        state3d.currentItems = [];
        state3d.allNodes = buildCollectionPlanetNodes(state3d.collections);
        applySearchFilterAndLayout(true);
    }

    async function loadCollectionSpace(collectionId, collectionLabel, page = 1) {
        const token = ++state3d.loadToken;
        const cid = String(collectionId || 'all');
        const wasDifferentContext = state3d.mode !== 'collection' || state3d.collectionId !== cid;
        const targetPage = Math.max(1, parseInt(page, 10) || 1);

        state3d.mode = 'collection';
        state3d.collectionId = cid;
        state3d.page = targetPage;
        state3d.hoveredNode = null;
        hideHoverCard();
        if (wasDifferentContext) {
            clearSearchInput();
        }

        if (!state3d.userPinnedStyle) {
            state3d.nodeStyle = 'card';
            syncStyleToggleUI();
        }

        const colObj = (state3d.collections || []).find(c => String(c.id) === cid);
        state3d.collectionName = collectionLabel || colObj?.name || (cid === 'all' ? 'All Saved Vault' : 'Collection');

        const sel = getEl('space3dCollectionSelect');
        if (sel && [...sel.options].some(o => o.value === cid)) {
            sel.value = cid;
        }
        const backBtn = getEl('space3dBackGalaxyBtn');
        if (backBtn) backBtn.classList.remove('hidden');

        setLoadingOverlay(true, targetPage > 1
            ? `Loading slice #${targetPage} of "${state3d.collectionName}"...`
            : `Warping into "${state3d.collectionName}"...`);
        try {
            const wantAll = state3d.limit === 'all';
            const perPage = wantAll ? 2000 : Math.max(40, Math.min(2000, Number(state3d.limit) || 180));
            const baseParams = new URLSearchParams({
                page: String(wantAll ? 1 : targetPage),
                limit: String(perPage),
                sortBy: 'date'
            });
            if (cid && cid !== 'all') baseParams.set('collectionId', cid);
            if (state3d.typeFilter && state3d.typeFilter !== 'all') baseParams.set('type', state3d.typeFilter);

            const res = await fetch(`/api/saved?${baseParams.toString()}`);
            const data = await res.json();
            if (token !== state3d.loadToken) return;

            let items = Array.isArray(data.data) ? data.data.slice() : [];
            const totalPages = Math.max(1, Number(data.pagination?.totalPages || 1));
            const totalItems = Number(data.pagination?.totalItems || items.length);

            if (wantAll && totalPages > 1) {
                const maxPages = cid === 'all' ? Math.min(totalPages, 3) : totalPages;
                for (let p = 2; p <= maxPages; p++) {
                    if (token !== state3d.loadToken) return;
                    setLoadingOverlay(true, `Loading "${state3d.collectionName}" (${items.length.toLocaleString()} / ${totalItems.toLocaleString()} covers)...`);
                    const nextParams = new URLSearchParams(baseParams);
                    nextParams.set('page', String(p));
                    const nextRes = await fetch(`/api/saved?${nextParams.toString()}`);
                    const nextData = await nextRes.json();
                    if (token !== state3d.loadToken) return;
                    if (Array.isArray(nextData.data) && nextData.data.length > 0) {
                        items = items.concat(nextData.data);
                    } else {
                        break;
                    }
                }
            }

            state3d.page = wantAll ? 1 : Math.min(targetPage, totalPages);
            state3d.totalItems = totalItems;
            state3d.totalPages = wantAll ? 1 : totalPages;
            syncPageNavUI();

            state3d.currentItems = items;
            state3d.allNodes = buildItemSpaceNodes(items);
            applySearchFilterAndLayout(true);
        } catch (e) {
            console.warn('[Space3D] Failed to load collection items:', e.message);
        } finally {
            if (token === state3d.loadToken) {
                setLoadingOverlay(false);
            }
        }
    }

    function openCollectionInSpace3D(collectionId) {
        if (typeof window.switchView === 'function' && window.state?.currentView !== 'space3d') {
            window.switchView('space3d');
        }
        loadCollectionSpace(collectionId);
    }

    // ------------------------------------------------------------------------
    // Hover Info Card + Muted Hover Video Preview (Zero Decoder/DOM Leaks)
    // ------------------------------------------------------------------------
    function clearHoverVideo() {
        if (state3d.hoverVideoTimer) {
            clearTimeout(state3d.hoverVideoTimer);
            state3d.hoverVideoTimer = null;
        }
        if (state3d.activeHoverVideoEl) {
            try {
                state3d.activeHoverVideoEl.pause();
                state3d.activeHoverVideoEl.removeAttribute('src');
                state3d.activeHoverVideoEl.load();
                state3d.activeHoverVideoEl.remove();
            } catch (_) {}
            state3d.activeHoverVideoEl = null;
        }
    }

    function scheduleHoverVideoPreview(n) {
        clearHoverVideo();
        if (!state3d.settings.hoverVideoPreview || !state3d.settings.showHoverInfo) return;
        if (!n || n.kind !== 'item' || !n.isReel || !n.item) return;
        if (!n.item.hasLocalVideo && !n.item.localVideoFile) return; // Avoid slow remote CDN bursts on quick hover

        state3d.hoverVideoTimer = setTimeout(() => {
            state3d.hoverVideoTimer = null;
            if (state3d.lastHoverNode !== n || !state3d.running) return;
            const mediaBox = document.querySelector('#space3dHoverCard .space3d-hover-media');
            if (!mediaBox || typeof document === 'undefined') return;

            const v = document.createElement('video');
            v.className = 'space3d-hover-video';
            v.muted = true;
            v.loop = true;
            v.playsInline = true;
            v.autoplay = true;
            v.src = n.item.localVideoFile
                ? `/videos/${encodeURIComponent(n.item.localVideoFile)}`
                : `/api/proxy-video?id=${encodeURIComponent(n.id)}`;
            v.onerror = () => {
                try { v.remove(); } catch (_) {}
                if (state3d.activeHoverVideoEl === v) state3d.activeHoverVideoEl = null;
            };
            mediaBox.appendChild(v);
            state3d.activeHoverVideoEl = v;
            v.play().catch(() => {});
        }, 300);
    }

    function hideHoverCard() {
        clearHoverVideo();
        const card = getEl('space3dHoverCard');
        if (card && !card.classList.contains('hidden')) {
            card.classList.add('hidden');
        }
        state3d.lastHoverNode = null;
    }

    function showHoverCard(proj) {
        if (!state3d.settings.showHoverInfo) {
            hideHoverCard();
            return;
        }
        const card = getEl('space3dHoverCard');
        if (!card || !proj || !proj.node) {
            hideHoverCard();
            return;
        }
        const n = proj.node;

        if (state3d.lastHoverNode !== n) {
            clearHoverVideo();
            state3d.lastHoverNode = n;
            const imgEntry = n.thumbUrl ? state3d.imageCache.get(n.thumbUrl) : null;
            const thumbSrc = (imgEntry && imgEntry.status === 'ready') ? n.thumbUrl : '';

            if (n.kind === 'collection') {
                card.innerHTML = `
                    <div class="space3d-hover-media">
                        ${thumbSrc ? `<img src="${escapeHtml3d(thumbSrc)}" alt="">` : `<div class="space3d-hover-fallback" style="background:linear-gradient(135deg,${n.palette[0]},${n.palette[1]});">🪐</div>`}
                        <span class="space3d-hover-badge">COLLECTION</span>
                    </div>
                    <div class="space3d-hover-info">
                        <div class="space3d-hover-title">${escapeHtml3d(n.title)}</div>
                        <div class="space3d-hover-sub">${escapeHtml3d(n.subtitle)}</div>
                        <div class="space3d-hover-hint">Click planet to enter · Double-click to fly closer</div>
                    </div>
                `;
            } else {
                const it = n.item || {};
                const caption = (it.caption || '').trim().slice(0, 90);
                const statsParts = [];
                if (n.likes > 0) statsParts.push(`❤️ ${formatCompactNum(n.likes)}`);
                if (n.views > 0) statsParts.push(`▶ ${formatCompactNum(n.views)}`);
                card.innerHTML = `
                    <div class="space3d-hover-media">
                        ${thumbSrc ? `<img src="${escapeHtml3d(thumbSrc)}" alt="">` : `<div class="space3d-hover-fallback" style="background:linear-gradient(135deg,${n.palette[0]},${n.palette[1]});">${n.isReel ? '🎬' : '📷'}</div>`}
                        <span class="space3d-hover-badge ${n.isReel ? 'reel' : ''}">${escapeHtml3d(n.badge)}</span>
                    </div>
                    <div class="space3d-hover-info">
                        <div class="space3d-hover-title">${escapeHtml3d(n.title)}${statsParts.length ? ` <span class="space3d-hover-metrics">${statsParts.join(' · ')}</span>` : ''}</div>
                        ${caption ? `<div class="space3d-hover-caption">${escapeHtml3d(caption)}${(it.caption || '').length > 90 ? '…' : ''}</div>` : `<div class="space3d-hover-sub">${escapeHtml3d(n.subtitle)}</div>`}
                        <div class="space3d-hover-hint">${n.isReel ? 'Click to watch reel ▶' : 'Click to open post'} · Double-click to zoom close</div>
                    </div>
                `;
                scheduleHoverVideoPreview(n);
            }
        }

        const margin = 16;
        const cardW = 310;
        const cardH = 132;
        const halfExtentX = proj.hw || proj.sr;
        let x = proj.sx + halfExtentX + 16;
        let y = proj.sy - cardH * 0.5;
        if (x + cardW > state3d.width - margin) {
            x = Math.max(margin, proj.sx - halfExtentX - cardW - 16);
        }
        y = Math.max(margin, Math.min(state3d.height - cardH - margin, y));
        x = Math.round(x);
        y = Math.round(y);

        if (x !== state3d.lastHoverX || y !== state3d.lastHoverY) {
            state3d.lastHoverX = x;
            state3d.lastHoverY = y;
            card.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        }
        card.classList.remove('hidden');
    }

    function updateHudBar(force) {
        const hud = getEl('space3dHudStats');
        if (!hud) return;
        const distFromCenter = Math.hypot(state3d.camX, state3d.camY, state3d.camZ);
        const zoomPct = Math.round(Math.max(15, Math.min(400, (1200 / Math.max(250, distFromCenter + 450)) * 100)));
        const key = `${state3d.mode}|${state3d.nodes.length}|${state3d.collectionName}|${zoomPct}|${state3d.dragMode}|${state3d.settings.perfMode}|${state3d.page}|${state3d.totalPages}`;
        if (!force && key === state3d.lastHudKey) return;
        state3d.lastHudKey = key;

        const modeLabel = state3d.mode === 'galaxy'
            ? `🪐 ${state3d.nodes.length} Planets`
            : `🎬 ${getSliceRangeText()} (${state3d.settings.cardAspect || '9:16'}) · ${state3d.collectionName}`;
        hud.innerHTML = `
            <span class="space3d-hud-pill">${escapeHtml3d(modeLabel)}</span>
            <span class="space3d-hud-pill">Zoom ${zoomPct}%</span>
            <span class="space3d-hud-hint">Drag: ${state3d.dragMode === 'glide' ? 'Move Space' : '3D Orbit'} · Wheel: Zoom · WASD · Click to ${state3d.mode === 'galaxy' ? 'Enter' : 'Watch'}</span>
        `;
    }

    // ------------------------------------------------------------------------
    // 3D Projection & Ultra-Smooth Canvas Renderer
    // ------------------------------------------------------------------------
    function projectPointFromCam(wx, wy, wz, camX, camY, camZ, cosY, sinY, cosP, sinP, fov, halfW, halfH) {
        const dx = wx - camX;
        const dy = wy - camY;
        const dz = wz - camZ;

        const x1 = dx * cosY - dz * sinY;
        const z1 = dx * sinY + dz * cosY;

        const y2 = dy * cosP - z1 * sinP;
        const z2 = dy * sinP + z1 * cosP;

        if (z2 <= 45 || z2 > 15000) return null;

        const scale = fov / z2;
        return {
            sx: halfW + x1 * scale,
            sy: halfH + y2 * scale,
            zCam: z2,
            scale
        };
    }

    function projectPoint(wx, wy, wz, cosY, sinY, cosP, sinP, halfW, halfH) {
        return projectPointFromCam(wx, wy, wz, state3d.camX, state3d.camY, state3d.camZ, cosY, sinY, cosP, sinP, state3d.fov, halfW, halfH);
    }

    function drawGuideOrbitalRingsCam(ctx, camX, camY, camZ, cosY, sinY, cosP, sinP, fov, halfW, halfH) {
        const rings = [320, 680, 1080];
        const steps = 40;
        ctx.save();
        ctx.lineWidth = 1;
        for (let rIdx = 0; rIdx < rings.length; rIdx++) {
            const radius = rings[rIdx] * (state3d.settings.spacing || 1.0);
            ctx.strokeStyle = rIdx === 1 ? 'rgba(236, 72, 153, 0.08)' : 'rgba(139, 92, 246, 0.09)';
            ctx.beginPath();
            let started = false;
            for (let s = 0; s <= steps; s++) {
                const a = (s / steps) * Math.PI * 2;
                const pr = projectPointFromCam(Math.cos(a) * radius, 0, Math.sin(a) * radius, camX, camY, camZ, cosY, sinY, cosP, sinP, fov, halfW, halfH);
                if (!pr) {
                    started = false;
                    continue;
                }
                if (!started) {
                    ctx.moveTo(pr.sx, pr.sy);
                    started = true;
                } else {
                    ctx.lineTo(pr.sx, pr.sy);
                }
            }
            ctx.stroke();
        }
        ctx.restore();
    }

    function getCachedLabelMetrics(ctx, n, fontSize) {
        const rawText = n.kind === 'collection'
            ? `${n.title.length > 20 ? `${n.title.slice(0, 19)}…` : n.title} (${n.collection?.count || 0})`
            : (n.title.length > 17 ? `${n.title.slice(0, 16)}…` : n.title);
        const cacheKey = `${rawText}|${fontSize}`;
        if (!n._labelCache || n._labelCache.key !== cacheKey) {
            ctx.font = `600 ${fontSize}px Inter, -apple-system, sans-serif`;
            n._labelCache = {
                key: cacheKey,
                text: rawText,
                fontSize,
                tw: ctx.measureText(rawText).width
            };
        }
        return n._labelCache;
    }

    function drawMediaCover(ctx, media, x, y, w, h, zoom = 1.0) {
        const mw = media.videoWidth || media.naturalWidth || media.width || 0;
        const mh = media.videoHeight || media.naturalHeight || media.height || 0;
        if (!mw || !mh) return;
        const scale = Math.max(w / mw, h / mh) * Math.max(1.0, zoom);
        const dw = mw * scale;
        const dh = mh * scale;
        ctx.drawImage(media, x + (w - dw) * 0.5, y + (h - dh) * 0.5, dw, dh);
    }

    function drawDirectorBackground(ctx, w, h) {
        if (director.recBgCanvas && director.recBgCanvas.width === w && director.recBgCanvas.height === h) {
            ctx.drawImage(director.recBgCanvas, 0, 0);
            return;
        }
        if (typeof document !== 'undefined') {
            if (!director.recBgCanvas) director.recBgCanvas = document.createElement('canvas');
            director.recBgCanvas.width = w;
            director.recBgCanvas.height = h;
            let bctx = null;
            try { bctx = director.recBgCanvas.getContext('2d'); } catch (_) { bctx = null; }
            if (bctx) {
                const halfW = w * 0.5;
                const halfH = h * 0.5;
                const g = bctx.createRadialGradient(halfW, halfH * 0.78, 40, halfW, halfH, Math.max(w, h) * 0.85);
                g.addColorStop(0, '#171c42');
                g.addColorStop(0.48, '#090b1c');
                g.addColorStop(1, '#03040a');
                bctx.fillStyle = g;
                bctx.fillRect(0, 0, w, h);

                const n1 = bctx.createRadialGradient(w * 0.2, h * 0.22, 10, w * 0.2, h * 0.22, w * 0.65);
                n1.addColorStop(0, 'rgba(139, 92, 246, 0.20)');
                n1.addColorStop(1, 'rgba(139, 92, 246, 0)');
                bctx.fillStyle = n1;
                bctx.fillRect(0, 0, w, h);

                const n2 = bctx.createRadialGradient(w * 0.82, h * 0.76, 10, w * 0.82, h * 0.76, w * 0.65);
                n2.addColorStop(0, 'rgba(236, 72, 153, 0.16)');
                n2.addColorStop(1, 'rgba(236, 72, 153, 0)');
                bctx.fillStyle = n2;
                bctx.fillRect(0, 0, w, h);

                ctx.drawImage(director.recBgCanvas, 0, 0);
                return;
            }
        }
        ctx.fillStyle = '#04050c';
        ctx.fillRect(0, 0, w, h);
    }

    function drawSceneToContext(ctx, w, h, cam, timeSec, dt, now, opts = {}) {
        const halfW = w * 0.5;
        const halfH = h * 0.5;
        const interactive = Boolean(opts.interactive);
        const fov = cam.fov || state3d.fov || DEFAULT_FOV;
        const roll = Number(cam.roll || 0);
        const showLabels = opts.showLabels != null ? Boolean(opts.showLabels) : state3d.settings.showLabels;
        const showSpaceFx = opts.showSpaceFx != null ? Boolean(opts.showSpaceFx) : state3d.settings.showSpaceFx;
        const maxDrawn = opts.maxDrawn || getPerfConfig().maxDrawn;

        if (opts.usePortraitBg) {
            drawDirectorBackground(ctx, w, h);
        } else if (state3d.bgCanvas) {
            ctx.drawImage(state3d.bgCanvas, 0, 0, w, h);
        } else {
            ctx.fillStyle = '#04050c';
            ctx.fillRect(0, 0, w, h);
        }

        const cosY = Math.cos(cam.yaw || 0);
        const sinY = Math.sin(cam.yaw || 0);
        const cosP = Math.cos(cam.pitch || 0);
        const sinP = Math.sin(cam.pitch || 0);

        if (Math.abs(roll) > 0.0004) {
            ctx.save();
            ctx.translate(halfW, halfH);
            ctx.rotate(roll);
            ctx.translate(-halfW, -halfH);
        }

        const hero = opts.heroOverlay;
        const isOpaqueHero = Boolean(hero && hero.node && hero.expandT >= 0.992);

        if (!isOpaqueHero) {
            if (showSpaceFx) {
                for (let i = 0; i < state3d.stars.length; i++) {
                    const s = state3d.stars[i];
                    const rx = s.x * cosY - s.z * sinY;
                    const rz = s.x * sinY + s.z * cosY;
                    const ry = s.y * cosP - rz * sinP;
                    const fz = s.y * sinP + rz * cosP + 2100;
                    if (fz <= 80) continue;
                    const pScale = fov / fz;
                    const px = halfW + (rx - cam.camX * 0.12) * pScale;
                    const py = halfH + (ry - cam.camY * 0.12) * pScale;
                    if (px < -120 || px > w + 120 || py < -120 || py > h + 120) continue;
                    const twinkle = 0.65 + 0.35 * Math.sin(timeSec * 1.8 + s.twinklePhase);
                    ctx.globalAlpha = s.alpha * twinkle;
                    ctx.fillStyle = s.color;
                    const dotSize = Math.max(1.1, s.size * pScale * 1.15);
                    ctx.fillRect(px, py, dotSize, dotSize);
                }
                ctx.globalAlpha = 1;

                if (state3d.layout === 'planets' || state3d.layout === 'spiral') {
                    drawGuideOrbitalRingsCam(ctx, cam.camX, cam.camY, cam.camZ, cosY, sinY, cosP, sinP, fov, halfW, halfH);
                }
            }

            // Project & frustum-cull nodes
            const projectedAll = [];
            const nodes = state3d.nodes;
            const isCardStyle = state3d.nodeStyle === 'card';
            const cScale = state3d.settings.cardScale || 1.0;
            const aspectMult = getAspectRatioMultiplier();

            for (let i = 0; i < nodes.length; i++) {
                const n = nodes[i];
                const bob = state3d.autoDrift ? Math.sin(timeSec * 1.1 + n.phase) * 8 : 0;
                const pr = projectPointFromCam(n.baseX, n.baseY + bob, n.baseZ, cam.camX, cam.camY, cam.camZ, cosY, sinY, cosP, sinP, fov, halfW, halfH);
                if (!pr) continue;
                const sr = n.radius * cScale * pr.scale;
                if (sr < 3.2) continue;
                const hw = isCardStyle ? (sr * 0.73) : sr;
                const hh = isCardStyle ? (hw * aspectMult) : sr;
                const pad = Math.max(hw, hh) * 1.4 + 90;
                if (pr.sx < -pad || pr.sx > w + pad || pr.sy < -pad || pr.sy > h + pad) continue;
                projectedAll.push({
                    node: n,
                    sx: pr.sx,
                    sy: pr.sy,
                    sr,
                    hw,
                    hh,
                    zCam: pr.zCam
                });
            }

            projectedAll.sort((a, b) => b.zCam - a.zCam);
            const projected = projectedAll.length > maxDrawn
                ? projectedAll.slice(projectedAll.length - maxDrawn)
                : projectedAll;

            // Front-to-back hit test
            let hoveredProj = null;
            const hitMouseX = opts.mouseX != null ? opts.mouseX : state3d.mouseX;
            const hitMouseY = opts.mouseY != null ? opts.mouseY : state3d.mouseY;
            if (!state3d.dragging && hitMouseX >= 0 && hitMouseY >= 0 && (interactive || opts.allowHitTest)) {
                for (let i = projected.length - 1; i >= 0; i--) {
                    const p = projected[i];
                    const dx = hitMouseX - p.sx;
                    const dy = hitMouseY - p.sy;
                    if (isCardStyle) {
                        if (Math.abs(dx) <= p.hw * 1.05 && Math.abs(dy) <= p.hh * 1.05) {
                            hoveredProj = p;
                            break;
                        }
                    } else {
                        const hitR = p.sr * 1.06;
                        if (dx * dx + dy * dy <= hitR * hitR) {
                            hoveredProj = p;
                            break;
                        }
                    }
                }
            }
            if (interactive || opts.allowHitTest) {
                state3d.hoveredNode = hoveredProj ? hoveredProj.node : null;
                const canvasEl = getEl('space3dCanvas');
                if (canvasEl) {
                    canvasEl.style.cursor = state3d.dragging ? 'grabbing' : (hoveredProj ? 'pointer' : 'grab');
                }
            }

            const hoverEase = 1 - Math.pow(0.0005, dt);
            const drawnCount = projected.length;
            const labelCutoffIdx = Math.max(0, drawnCount - 28);
            const lockNode = opts.lockNode || null;
            const lockPulse = Number(opts.lockPulse || 0);
            var heroProj = null;

            for (let i = 0; i < drawnCount; i++) {
                const p = projected[i];
                const n = p.node;
                if (hero && hero.node === n) heroProj = p;
                const isLocked = lockNode === n;
                const isHovered = (interactive && (hoveredProj === p || n.highlightUntil > now)) || isLocked;
                n.hoverT += ((isHovered ? 1 : 0) - (n.hoverT || 0)) * hoverEase;
                const scaleBoost = 1 + n.hoverT * 0.14 + (isLocked ? lockPulse * 0.08 : 0);
                const depthFade = Math.max(0.28, Math.min(1, 1 - (p.zCam - 950) / 5400));

                ctx.globalAlpha = depthFade;
                const tex = (n.thumbUrl && p.sr >= 14)
                    ? requestNodeSprites(n.thumbUrl, Math.min(1, p.sr / 54))
                    : null;

                if (!isCardStyle) {
                    const radius = p.sr * scaleBoost;

                    if (n.hoverT > 0.04 || isLocked) {
                        ctx.beginPath();
                        ctx.arc(p.sx, p.sy, radius * (1.16 + n.hoverT * 0.1), 0, Math.PI * 2);
                        ctx.strokeStyle = isLocked ? '#f472b6' : `${n.palette[0]}88`;
                        ctx.lineWidth = isLocked ? Math.max(3, radius * 0.08) : 3.5;
                        ctx.stroke();
                    }

                    if (n.hasRing && radius > 14 && showSpaceFx) {
                        ctx.save();
                        ctx.translate(p.sx, p.sy);
                        ctx.rotate(n.ringTilt);
                        ctx.strokeStyle = isHovered ? 'rgba(255,255,255,0.68)' : `${n.palette[0]}88`;
                        ctx.lineWidth = Math.max(1.2, radius * 0.065);
                        ctx.beginPath();
                        ctx.ellipse(0, 0, radius * 1.48, radius * 0.38, 0, Math.PI, Math.PI * 2);
                        ctx.stroke();
                        ctx.restore();
                    }

                    if (tex && tex.orbSprite) {
                        ctx.drawImage(tex.orbSprite, p.sx - radius, p.sy - radius, radius * 2, radius * 2);
                    } else {
                        ctx.fillStyle = n.palette[1];
                        ctx.beginPath();
                        ctx.arc(p.sx, p.sy, radius, 0, Math.PI * 2);
                        ctx.fill();
                    }

                    ctx.beginPath();
                    ctx.arc(p.sx, p.sy, radius, 0, Math.PI * 2);
                    ctx.strokeStyle = isLocked ? '#fbbf24' : (isHovered ? '#ffffff' : 'rgba(255, 255, 255, 0.28)');
                    ctx.lineWidth = isLocked ? 3.2 : (isHovered ? 2.4 : Math.max(1, radius * 0.032));
                    ctx.stroke();

                    if (n.hasRing && radius > 14 && showSpaceFx) {
                        ctx.save();
                        ctx.translate(p.sx, p.sy);
                        ctx.rotate(n.ringTilt);
                        ctx.strokeStyle = isHovered ? '#f9a8d4' : `${n.palette[0]}cc`;
                        ctx.lineWidth = Math.max(1.4, radius * 0.075);
                        ctx.beginPath();
                        ctx.ellipse(0, 0, radius * 1.48, radius * 0.38, 0, 0, Math.PI);
                        ctx.stroke();
                        ctx.restore();
                    }

                    if (n.isReel && radius > 25) {
                        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
                        ctx.beginPath();
                        ctx.arc(p.sx, p.sy, radius * 0.26, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.fillStyle = 'rgba(255,255,255,0.92)';
                        const tri = radius * 0.13;
                        ctx.beginPath();
                        ctx.moveTo(p.sx - tri * 0.5, p.sy - tri);
                        ctx.lineTo(p.sx + tri * 1.15, p.sy);
                        ctx.lineTo(p.sx - tri * 0.5, p.sy + tri);
                        ctx.closePath();
                        ctx.fill();
                    }
                } else {
                    const cw = p.hw * 2 * scaleBoost;
                    const ch = p.hh * 2 * scaleBoost;
                    const cx = p.sx - cw * 0.5;
                    const cy = p.sy - ch * 0.5;
                    const cr = Math.max(5, Math.min(18, cw * 0.085));

                    if (n.hoverT > 0.04 || isLocked) {
                        if (isLocked) {
                            drawRoundedRectPath(ctx, cx - 7, cy - 7, cw + 14, ch + 14, cr + 7);
                            ctx.strokeStyle = 'rgba(236, 72, 153, 0.30)';
                            ctx.lineWidth = 10;
                            ctx.stroke();
                        }
                        drawRoundedRectPath(ctx, cx - 4, cy - 4, cw + 8, ch + 8, cr + 4);
                        ctx.strokeStyle = isLocked ? '#f472b6' : `${n.palette[0]}88`;
                        ctx.lineWidth = isLocked ? 4.5 : 4;
                        ctx.stroke();
                    }

                    const dirCached = (opts.usePortraitBg && isLocked) ? director.mediaCache.get(n.key) : null;
                    const hiResImg = (dirCached && dirCached.fallbackImg && dirCached.fallbackImg.complete && dirCached.fallbackImg.naturalWidth > 0)
                        ? dirCached.fallbackImg : null;

                    if (hiResImg) {
                        ctx.save();
                        drawRoundedRectPath(ctx, cx, cy, cw, ch, cr);
                        ctx.clip();
                        drawMediaCover(ctx, hiResImg, cx, cy, cw, ch, 1.0);
                        ctx.restore();
                    } else if (tex && tex.cardSprite) {
                        const a = state3d.settings.cardAspect || '9:16';
                        if (a === '1:1') {
                            ctx.drawImage(tex.cardSprite, 0, 84, CARD_TEX_W, CARD_TEX_W, cx, cy, cw, ch);
                        } else if (a === '4:5') {
                            ctx.drawImage(tex.cardSprite, 0, 57, CARD_TEX_W, 270, cx, cy, cw, ch);
                        } else {
                            ctx.drawImage(tex.cardSprite, cx, cy, cw, ch);
                        }
                    } else {
                        ctx.fillStyle = n.palette[2];
                        drawRoundedRectPath(ctx, cx, cy, cw, ch, cr);
                        ctx.fill();
                    }

                    drawRoundedRectPath(ctx, cx, cy, cw, ch, cr);
                    ctx.strokeStyle = isLocked ? '#fde047' : (isHovered ? '#ffffff' : 'rgba(255,255,255,0.24)');
                    ctx.lineWidth = isLocked ? 2.8 : (isHovered ? 2.2 : 1);
                    ctx.stroke();

                    // Neon corner target brackets when locked on by Director
                    if (isLocked && cw > 34) {
                        const bLen = Math.min(26, cw * 0.22);
                        const padB = 9 + lockPulse * 4;
                        ctx.strokeStyle = '#38bdf8';
                        ctx.lineWidth = 3;
                        ctx.beginPath();
                        ctx.moveTo(cx - padB, cy - padB + bLen); ctx.lineTo(cx - padB, cy - padB); ctx.lineTo(cx - padB + bLen, cy - padB);
                        ctx.moveTo(cx + cw + padB - bLen, cy - padB); ctx.lineTo(cx + cw + padB, cy - padB); ctx.lineTo(cx + cw + padB, cy - padB + bLen);
                        ctx.moveTo(cx - padB, cy + ch + padB - bLen); ctx.lineTo(cx - padB, cy + ch + padB); ctx.lineTo(cx - padB + bLen, cy + ch + padB);
                        ctx.moveTo(cx + cw + padB - bLen, cy + ch + padB); ctx.lineTo(cx + cw + padB, cy + ch + padB); ctx.lineTo(cx + cw + padB, cy + ch + padB - bLen);
                        ctx.stroke();
                    }

                    if (n.isReel && cw > 38) {
                        const playR = Math.min(20, cw * 0.16);
                        ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
                        ctx.beginPath();
                        ctx.arc(p.sx, p.sy, playR, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.fillStyle = '#ffffff';
                        const tri = playR * 0.46;
                        ctx.beginPath();
                        ctx.moveTo(p.sx - tri * 0.45, p.sy - tri);
                        ctx.lineTo(p.sx + tri * 1.1, p.sy);
                        ctx.lineTo(p.sx - tri * 0.45, p.sy + tri);
                        ctx.closePath();
                        ctx.fill();
                    }
                }

                const labelThreshold = state3d.mode === 'galaxy' ? 20 : 28;
                if (showLabels && ((i >= labelCutoffIdx && p.sr > labelThreshold) || isHovered)) {
                    const yOffset = !isCardStyle
                        ? (p.sr * scaleBoost) + (n.hasRing ? 14 : 11)
                        : (p.hh * scaleBoost) + 12;
                    const fontSize = Math.max(10, Math.min(13, Math.round(p.sr * 0.23)));
                    const lbl = getCachedLabelMetrics(ctx, n, fontSize);
                    const pillW = lbl.tw + 14;
                    const pillH = fontSize + 8;
                    ctx.fillStyle = isHovered ? 'rgba(139, 92, 246, 0.94)' : 'rgba(7, 10, 22, 0.8)';
                    drawRoundedRectPath(ctx, p.sx - pillW * 0.5, p.sy + yOffset - pillH * 0.5, pillW, pillH, pillH * 0.5);
                    ctx.fill();
                    ctx.font = `600 ${fontSize}px Inter, -apple-system, sans-serif`;
                    ctx.fillStyle = '#f8fafc';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(lbl.text, p.sx, p.sy + yOffset + 0.5);
                }
            }
            ctx.globalAlpha = 1;

            if (interactive || opts.allowHitTest) {
                state3d.projectedHitList = projected.slice().reverse();
            }
            if (interactive) {
                if (hoveredProj) {
                    showHoverCard(hoveredProj);
                } else {
                    hideHoverCard();
                }
            }
        }

        if (Math.abs(roll) > 0.0004) {
            ctx.restore();
        }

        // 3D Cinema Atmosphere Wash (applied only to 3D space layer, keeping video true-color)
        if (!isOpaqueHero && opts.grade && opts.grade !== 'none') {
            ctx.save();
            if (opts.grade === 'noir_3d') {
                try {
                    ctx.globalCompositeOperation = 'saturation';
                    ctx.fillStyle = '#808080';
                    ctx.fillRect(0, 0, w, h);
                } catch (_) {}
                ctx.globalCompositeOperation = 'source-over';
            } else if (opts.grade === 'cyber_neon') {
                ctx.fillStyle = 'rgba(168, 85, 247, 0.14)';
                ctx.fillRect(0, 0, w, h);
            } else if (opts.grade === 'warm_film') {
                ctx.fillStyle = 'rgba(245, 158, 11, 0.11)';
                ctx.fillRect(0, 0, w, h);
            } else if (opts.grade === 'moody_teal') {
                ctx.fillStyle = 'rgba(14, 165, 233, 0.13)';
                ctx.fillRect(0, 0, w, h);
            } else if (opts.grade === 'golden_hour') {
                const gg = ctx.createLinearGradient(0, 0, w, h);
                gg.addColorStop(0, 'rgba(251, 146, 60, 0.16)');
                gg.addColorStop(1, 'rgba(236, 72, 153, 0.08)');
                ctx.fillStyle = gg;
                ctx.fillRect(0, 0, w, h);
            }
            ctx.restore();
        }

        // Artistic Hero Expansion into full-bleed 9:16 playback
        if (hero && hero.node && hero.expandT > 0.002) {
            const isCardStyleHero = state3d.nodeStyle === 'card';
            const tRaw = Math.max(0, Math.min(1, hero.expandT));
            const t = tRaw < 0.5 ? 4 * tRaw * tRaw * tRaw : 1 - Math.pow(-2 * tRaw + 2, 3) / 2;

            if (!isOpaqueHero && t > 0.01) {
                ctx.fillStyle = `rgba(3, 4, 12, ${t * 0.86})`;
                ctx.fillRect(0, 0, w, h);
            }

            let sx0 = halfW - w * 0.16;
            let sy0 = halfH - (w * 0.16 * 16 / 9);
            let sw0 = w * 0.32;
            let sh0 = w * 0.32 * 16 / 9;
            if (!isOpaqueHero && typeof heroProj !== 'undefined' && heroProj) {
                const startW = isCardStyleHero ? heroProj.hw * 2.2 : heroProj.sr * 2.0;
                const startH = isCardStyleHero ? heroProj.hh * 2.2 : heroProj.sr * 2.0;
                sw0 = Math.max(40, startW);
                sh0 = Math.max(40, startH);
                sx0 = heroProj.sx - sw0 * 0.5;
                sy0 = heroProj.sy - sh0 * 0.5;
            }

            const rx = isOpaqueHero ? 0 : sx0 + (0 - sx0) * t;
            const ry = isOpaqueHero ? 0 : sy0 + (0 - sy0) * t;
            const rw = isOpaqueHero ? w : sw0 + (w - sw0) * t;
            const rh = isOpaqueHero ? h : sh0 + (h - sh0) * t;
            const startRad = isCardStyleHero ? Math.min(20, sw0 * 0.085) : sw0 * 0.5;
            const rad = isOpaqueHero ? 0 : startRad * (1 - t);

            ctx.save();
            if (!isOpaqueHero) {
                drawRoundedRectPath(ctx, rx, ry, rw, rh, rad);
                ctx.clip();
            }

            ctx.fillStyle = '#050712';
            ctx.fillRect(rx, ry, rw, rh);

            const vid = hero.videoEl;
            const imgs = hero.carouselImgs || [];
            const fallback = hero.fallbackImg;
            const elSec = Number(hero.elapsedHeroSec || 0);

            if (vid && vid.readyState >= 2 && vid.videoWidth > 0) {
                drawMediaCover(ctx, vid, rx, ry, rw, rh, 1.0);
            } else if (imgs.length > 1) {
                const slideDur = 2.2;
                const idx = Math.floor(elSec / slideDur) % imgs.length;
                const nextIdx = (idx + 1) % imgs.length;
                const slideProg = (elSec % slideDur) / slideDur;
                const curImg = imgs[idx];
                if (curImg && curImg.complete && curImg.naturalWidth > 0) {
                    drawMediaCover(ctx, curImg, rx, ry, rw, rh, 1.0 + slideProg * 0.07);
                }
                if (slideProg > 0.82 && imgs[nextIdx] && imgs[nextIdx].complete && imgs[nextIdx].naturalWidth > 0) {
                    ctx.save();
                    ctx.globalAlpha = (slideProg - 0.82) / 0.18;
                    drawMediaCover(ctx, imgs[nextIdx], rx, ry, rw, rh, 1.0);
                    ctx.restore();
                }
            } else if (fallback && fallback.complete && fallback.naturalWidth > 0) {
                drawMediaCover(ctx, fallback, rx, ry, rw, rh, 1.0 + Math.min(0.09, elSec * 0.013));
            } else {
                const entry = hero.node.thumbUrl ? state3d.imageCache.get(hero.node.thumbUrl) : null;
                if (entry && entry.cardSprite) {
                    drawMediaCover(ctx, entry.cardSprite, rx, ry, rw, rh, 1.02);
                }
            }

            // Bottom safety scrim & optional attribution + stats pill
            if (t > 0.65 && (opts.showCredit !== false || opts.showStats)) {
                const attrAlpha = (t - 0.65) / 0.35;
                ctx.save();
                ctx.globalAlpha = attrAlpha;
                const bGrad = ctx.createLinearGradient(rx, ry + rh * 0.68, rx, ry + rh);
                bGrad.addColorStop(0, 'rgba(0,0,0,0)');
                bGrad.addColorStop(1, 'rgba(3,5,14,0.68)');
                ctx.fillStyle = bGrad;
                ctx.fillRect(rx, ry + rh * 0.68, rw, rh * 0.32);

                const safeY = Math.round(h * 0.855);
                const fontPx = Math.max(14, Math.round(w * 0.032));
                ctx.font = `700 ${fontPx}px Inter, -apple-system, sans-serif`;
                const parts = [];
                if (opts.showCredit !== false) {
                    parts.push(hero.node.kind === 'collection'
                        ? `🪐 ${hero.node.title} · ${hero.node.badge}`
                        : `${hero.node.title} · ${hero.node.badge}`);
                }
                if (opts.showStats && hero.node.kind === 'item') {
                    const st = [];
                    if (hero.node.views > 0) st.push(`▶ ${formatCompactNum(hero.node.views)}`);
                    if (hero.node.likes > 0) st.push(`❤️ ${formatCompactNum(hero.node.likes)}`);
                    if (st.length) parts.push(st.join(' · '));
                }
                const titleTxt = parts.join('   |   ');
                if (titleTxt) {
                    const tw = ctx.measureText(titleTxt).width;
                    const pw = Math.min(w * 0.88, tw + Math.round(w * 0.055));
                    const ph = fontPx + Math.round(w * 0.028);
                    const px = Math.round(w * 0.06);
                    ctx.fillStyle = 'rgba(9, 13, 28, 0.72)';
                    drawRoundedRectPath(ctx, px, safeY - ph * 0.5, pw, ph, ph * 0.5);
                    ctx.fill();
                    ctx.strokeStyle = 'rgba(244, 114, 182, 0.48)';
                    ctx.lineWidth = Math.max(1.5, w * 0.0025);
                    ctx.stroke();

                    ctx.fillStyle = '#f8fafc';
                    ctx.textAlign = 'left';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(titleTxt, px + Math.round(w * 0.027), safeY + 1, pw - Math.round(w * 0.04));
                }
                ctx.restore();
            }

            ctx.restore();

            // Shimmer edge ring during card bloom
            if (t > 0.02 && t < 0.96) {
                ctx.save();
                ctx.globalAlpha = Math.sin(t * Math.PI);
                drawRoundedRectPath(ctx, rx, ry, rw, rh, rad);
                ctx.strokeStyle = '#f472b6';
                ctx.lineWidth = Math.max(2.5, w * 0.005);
                ctx.stroke();
                ctx.restore();
            }
        }

        // Cinema Effects (Warp streaks, Dark Eclipse mask, Filmic Vignette)
        if (opts.warpStreaks && opts.warpStreaks > 0.01) {
            ctx.save();
            const streakA = Math.min(0.85, opts.warpStreaks);
            ctx.lineWidth = Math.max(1.5, w * 0.0028);
            for (let i = 0; i < 36; i++) {
                const ang = (i / 36) * Math.PI * 2 + timeSec * 0.15;
                const rInner = Math.min(w, h) * (0.14 + (i % 3) * 0.08);
                const rOuter = Math.max(w, h) * (0.55 + streakA * 0.35);
                ctx.strokeStyle = i % 2 === 0
                    ? `rgba(167, 139, 250, ${streakA * 0.55})`
                    : `rgba(56, 189, 248, ${streakA * 0.45})`;
                ctx.beginPath();
                ctx.moveTo(halfW + Math.cos(ang) * rInner, halfH + Math.sin(ang) * rInner);
                ctx.lineTo(halfW + Math.cos(ang) * rOuter, halfH + Math.sin(ang) * rOuter);
                ctx.stroke();
            }
            ctx.restore();
        }

        if (opts.eclipseAlpha && opts.eclipseAlpha > 0.01) {
            ctx.save();
            const ea = Math.min(0.95, Math.max(0, opts.eclipseAlpha));
            const eg = ctx.createRadialGradient(halfW, halfH, Math.min(w, h) * (0.12 + (1 - ea) * 0.45), halfW, halfH, Math.max(w, h) * 0.8);
            eg.addColorStop(0, `rgba(2, 3, 10, ${ea})`);
            eg.addColorStop(1, `rgba(2, 3, 10, ${ea * 0.7})`);
            ctx.fillStyle = eg;
            ctx.fillRect(0, 0, w, h);
            ctx.restore();
        }

        if (opts.cinemaFx) {
            ctx.save();
            const vg = ctx.createRadialGradient(halfW, halfH, Math.min(w, h) * 0.34, halfW, halfH, Math.max(w, h) * 0.78);
            vg.addColorStop(0, 'rgba(0,0,0,0)');
            vg.addColorStop(1, 'rgba(2, 3, 10, 0.48)');
            ctx.fillStyle = vg;
            ctx.fillRect(0, 0, w, h);
            ctx.restore();
        }

        // Anamorphic letterbox bars (smoothly open when video expands)
        if (opts.lens === 'anamorphic') {
            const heroExp = hero ? hero.expandT : 0;
            const barFrac = 0.075 * (1 - heroExp);
            if (barFrac > 0.003) {
                const barH = Math.round(h * barFrac);
                ctx.fillStyle = '#020308';
                ctx.fillRect(0, 0, w, barH);
                ctx.fillRect(0, h - barH, w, barH);
            }
        }

        // Mystery countdown teaser veil
        if (opts.mysteryText && opts.mysteryAlpha > 0.01) {
            ctx.save();
            ctx.fillStyle = `rgba(4, 6, 16, ${Math.min(0.85, opts.mysteryAlpha * 0.72)})`;
            ctx.fillRect(0, 0, w, h);
            ctx.globalAlpha = Math.min(1, opts.mysteryAlpha);
            const mFont = Math.max(44, Math.round(w * 0.14));
            ctx.font = `900 ${mFont}px Inter, -apple-system, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#f472b6';
            ctx.fillText(opts.mysteryText, halfW, halfH);
            ctx.restore();
        }

        // Top-3 / Duel Countdown Spotlight Badge (#3 / #2 / #1 / OPTION A / WINNER)
        if (opts.spotlightBadge) {
            ctx.save();
            const fontPx = Math.max(16, Math.round(w * 0.042));
            ctx.font = `800 ${fontPx}px Inter, -apple-system, sans-serif`;
            const badgeText = opts.spotlightBadge;
            const bw = ctx.measureText(badgeText).width + Math.round(w * 0.07);
            const bh = fontPx + Math.round(w * 0.036);
            const bx = halfW - bw * 0.5;
            const by = Math.round(h * 0.12);
            const grad = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
            grad.addColorStop(0, 'rgba(225, 29, 72, 0.92)');
            grad.addColorStop(1, 'rgba(147, 51, 234, 0.92)');
            ctx.fillStyle = grad;
            drawRoundedRectPath(ctx, bx, by, bw, bh, bh * 0.5);
            ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.45)';
            ctx.lineWidth = Math.max(1.5, w * 0.0025);
            ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(badgeText, halfW, by + bh * 0.5 + 1);
            ctx.restore();
        }

        // Kinetic Hook Intro Typography + Sub-Caption
        if (opts.hookTitle && opts.hookTitleAlpha > 0.01) {
            drawKineticHookText(ctx, w, h, opts);
        }

        // Optional Brand Watermark
        if (opts.watermark && String(opts.watermark).trim()) {
            ctx.save();
            ctx.globalAlpha = 0.68;
            const wmPx = Math.max(12, Math.round(w * 0.026));
            ctx.font = `700 ${wmPx}px Inter, -apple-system, sans-serif`;
            ctx.textAlign = 'right';
            ctx.textBaseline = 'top';
            ctx.fillStyle = '#e2e8f0';
            ctx.fillText(String(opts.watermark).trim(), Math.round(w * 0.93), Math.round(h * 0.065));
            ctx.restore();
        }

        // Optional Top Retention Progress Bar
        if (opts.progressBar && opts.progressFrac >= 0) {
            const pH = Math.max(4, Math.round(h * 0.0045));
            ctx.fillStyle = 'rgba(255,255,255,0.16)';
            ctx.fillRect(0, 0, w, pH);
            const pGrad = ctx.createLinearGradient(0, 0, w, 0);
            pGrad.addColorStop(0, '#f43f5e');
            pGrad.addColorStop(0.5, '#a855f7');
            pGrad.addColorStop(1, '#38bdf8');
            ctx.fillStyle = pGrad;
            ctx.fillRect(0, 0, Math.round(w * clamp01(opts.progressFrac)), pH);
        }

        if (opts.flashAlpha && opts.flashAlpha > 0.01) {
            ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(1, Math.max(0, opts.flashAlpha))})`;
            ctx.fillRect(0, 0, w, h);
        }

        if (opts.fadeOutAlpha && opts.fadeOutAlpha > 0.01) {
            ctx.fillStyle = `rgba(2, 3, 10, ${Math.min(1, Math.max(0, opts.fadeOutAlpha))})`;
            ctx.fillRect(0, 0, w, h);
        }

        if (isOpaqueHero && (interactive || opts.allowHitTest)) {
            state3d.projectedHitList = [];
        }
    }

    function drawKineticHookText(ctx, w, h, opts) {
        const rawMain = String(opts.hookTitle || '').trim();
        if (!rawMain) return;
        const animProg = clamp01(opts.hookAnimProg != null ? opts.hookAnimProg : 1);
        const styleMode = opts.textStyle || 'bold_viral';
        const animMode = opts.textAnim || 'pop_spring';
        const posMode = opts.textPos || 'top';
        const subStr = String(opts.subText || '').trim();

        let visibleMain = rawMain;
        if (animMode === 'typewriter') {
            const chars = Math.max(1, Math.round(rawMain.length * clamp01(animProg * 1.45)));
            visibleMain = rawMain.slice(0, chars);
        } else if (animMode === 'word_by_word') {
            const allWords = rawMain.split(/\s+/);
            const count = Math.max(1, Math.ceil(allWords.length * clamp01(animProg * 1.4)));
            visibleMain = allWords.slice(0, count).join(' ');
        }

        let scaleT = 1.0;
        let offsetY = 0;
        let alphaMult = 1.0;
        if (animMode === 'pop_spring' && animProg < 0.35) {
            const p = animProg / 0.35;
            scaleT = 0.72 + Math.sin(p * Math.PI * 0.65) * 0.34;
        } else if (animMode === 'slide_up' && animProg < 0.35) {
            const p = easeOutCubic(animProg / 0.35);
            offsetY = (1 - p) * h * 0.04;
            alphaMult = p;
        } else if (animMode === 'fade_blur' && animProg < 0.4) {
            alphaMult = animProg / 0.4;
        }

        const halfW = w * 0.5;
        const baseY = posMode === 'center' ? h * 0.47 : (posMode === 'bottom' ? h * 0.74 : h * 0.19);
        const fontPx = Math.max(18, Math.round(w * (styleMode === 'minimal_serif' ? 0.044 : 0.047)));
        const fontFamily = styleMode === 'minimal_serif' ? 'Georgia, "Times New Roman", serif'
            : (styleMode === 'typewriter' ? '"Consolas", "Courier New", monospace' : 'Inter, -apple-system, sans-serif');
        const fontWeight = styleMode === 'minimal_serif' ? '700' : '800';

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, opts.hookTitleAlpha * alphaMult));
        ctx.translate(halfW, baseY + offsetY);
        ctx.scale(scaleT, scaleT);
        ctx.translate(-halfW, -(baseY + offsetY));

        ctx.font = `${fontWeight} ${fontPx}px ${fontFamily}`;
        const words = visibleMain.split(/\s+/);
        const maxLineW = w * 0.78;
        const lines = [];
        let line = '';
        for (const word of words) {
            const test = line ? `${line} ${word}` : word;
            if (ctx.measureText(test).width > maxLineW && line) {
                lines.push(line);
                line = word;
            } else {
                line = test;
            }
        }
        if (line) lines.push(line);

        const lineH = Math.round(fontPx * 1.3);
        const maxMeasured = lines.length ? Math.max(...lines.map(l => ctx.measureText(l).width)) : 40;
        const subPx = Math.max(13, Math.round(w * 0.031));
        ctx.font = `600 ${subPx}px ${fontFamily}`;
        const subW = subStr ? Math.min(w * 0.8, ctx.measureText(subStr).width) : 0;
        const boxW = Math.min(w * 0.88, Math.max(maxMeasured, subW) + Math.round(w * 0.09));
        const extraSubH = subStr ? Math.round(subPx * 1.65) : 0;
        const boxH = lines.length * lineH + extraSubH + Math.round(w * 0.044);
        const boxX = halfW - boxW * 0.5;
        const boxY = baseY + offsetY;

        if (styleMode === 'bold_viral') {
            ctx.fillStyle = 'rgba(10, 10, 22, 0.86)';
            drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, Math.round(w * 0.028));
            ctx.fill();
            const g = ctx.createLinearGradient(boxX, boxY, boxX + boxW, boxY + boxH);
            g.addColorStop(0, '#f43f5e');
            g.addColorStop(1, '#a855f7');
            ctx.strokeStyle = g;
            ctx.lineWidth = Math.max(3, w * 0.0045);
            ctx.stroke();
        } else if (styleMode === 'neon_glow') {
            ctx.fillStyle = 'rgba(4, 12, 28, 0.84)';
            drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, Math.round(w * 0.028));
            ctx.fill();
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
            ctx.lineWidth = Math.max(6, w * 0.009);
            ctx.stroke();
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = Math.max(2, w * 0.003);
            ctx.stroke();
        } else if (styleMode === 'news_ticker') {
            ctx.fillStyle = '#e11d48';
            drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, Math.round(w * 0.018));
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = Math.max(2, w * 0.003);
            ctx.stroke();
        } else if (styleMode === 'minimal_serif') {
            ctx.fillStyle = 'rgba(4, 5, 10, 0.56)';
            drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, Math.round(w * 0.016));
            ctx.fill();
            ctx.strokeStyle = 'rgba(253, 224, 71, 0.45)';
            ctx.lineWidth = Math.max(1.5, w * 0.002);
            ctx.stroke();
        } else {
            // glass_pill or typewriter
            ctx.fillStyle = styleMode === 'typewriter' ? 'rgba(3, 14, 10, 0.88)' : 'rgba(9, 13, 28, 0.72)';
            drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, Math.round(w * 0.032));
            ctx.fill();
            ctx.strokeStyle = styleMode === 'typewriter' ? 'rgba(52, 211, 153, 0.7)' : 'rgba(244, 114, 182, 0.55)';
            ctx.lineWidth = Math.max(2, w * 0.0028);
            ctx.stroke();
        }

        ctx.font = `${fontWeight} ${fontPx}px ${fontFamily}`;
        ctx.fillStyle = styleMode === 'minimal_serif' ? '#fef3c7' : (styleMode === 'typewriter' ? '#6ee7b7' : '#ffffff');
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let li = 0; li < lines.length; li++) {
            ctx.fillText(lines[li], halfW, boxY + Math.round(w * 0.022) + li * lineH + lineH * 0.5);
        }
        if (subStr) {
            ctx.font = `600 ${subPx}px ${fontFamily}`;
            ctx.fillStyle = styleMode === 'news_ticker' ? '#fde047' : '#f9a8d4';
            ctx.fillText(subStr, halfW, boxY + Math.round(w * 0.024) + lines.length * lineH + subPx * 0.7, boxW - Math.round(w * 0.05));
        }
        ctx.restore();
    }

    function renderFrame(now) {
        if (!state3d.running || !state3d.ctx) return;

        // Auto-pause 3D canvas while content modal is open so video playback gets 100% CPU/GPU
        const modal = getEl('contentModal');
        if (modal && !modal.classList.contains('hidden')) {
            hideHoverCard();
            if (!state3d.modalPauseTimer) {
                state3d.modalPauseTimer = setTimeout(() => {
                    state3d.modalPauseTimer = null;
                    if (state3d.running && typeof requestAnimationFrame === 'function') {
                        state3d.lastFrameTime = performance.now ? performance.now() : Date.now();
                        state3d.rafId = requestAnimationFrame(renderFrame);
                    }
                }, 250);
            }
            return;
        }

        const dt = Math.min(0.05, Math.max(0.001, (now - (state3d.lastFrameTime || now)) / 1000));
        state3d.lastFrameTime = now;
        const timeSec = now * 0.001;

        if (!director.active) {
            processBakeQueue();
        }

        // Update interactive camera whenever Director is idle OR in manual_cine mode
        if (!director.active || director.mode === 'manual_cine') {
            if (state3d.warp) {
                const elapsed = now - state3d.warp.start;
                const t = Math.min(1, elapsed / state3d.warp.duration);
                const ease = 1 - Math.pow(1 - t, 3);
                state3d.camX = state3d.warp.fromX + (state3d.warp.toX - state3d.warp.fromX) * ease;
                state3d.camY = state3d.warp.fromY + (state3d.warp.toY - state3d.warp.fromY) * ease;
                state3d.camZ = state3d.warp.fromZ + (state3d.warp.toZ - state3d.warp.fromZ) * ease;
                state3d.targetX = state3d.camX;
                state3d.targetY = state3d.camY;
                state3d.targetZ = state3d.camZ;
                if (t >= 1) {
                    const targetCol = state3d.warp.collection;
                    state3d.warp = null;
                    if (targetCol) {
                        loadCollectionSpace(targetCol.id, targetCol.name);
                    }
                }
            } else {
                let moveRight = state3d.dpadThrust.x;
                let moveUp = state3d.dpadThrust.y;
                let moveForward = state3d.dpadThrust.z;

                if (state3d.keysHeld.has('ArrowLeft') || state3d.keysHeld.has('KeyA')) moveRight -= 1;
                if (state3d.keysHeld.has('ArrowRight') || state3d.keysHeld.has('KeyD')) moveRight += 1;
                if (state3d.keysHeld.has('ArrowUp') || state3d.keysHeld.has('KeyW')) moveUp -= 1;
                if (state3d.keysHeld.has('ArrowDown') || state3d.keysHeld.has('KeyS')) moveUp += 1;
                if (state3d.keysHeld.has('KeyE') || state3d.keysHeld.has('Equal') || state3d.keysHeld.has('NumpadAdd')) moveForward += 1;
                if (state3d.keysHeld.has('KeyQ') || state3d.keysHeld.has('Minus') || state3d.keysHeld.has('NumpadSubtract')) moveForward -= 1;

                const speed = 920 * (state3d.settings.moveSpeed || 1.0) * dt;
                const cosYaw = Math.cos(state3d.yaw);
                const sinYaw = Math.sin(state3d.yaw);
                const cosPitch = Math.cos(state3d.pitch);
                const sinPitch = Math.sin(state3d.pitch);

                if (moveRight !== 0) {
                    state3d.targetX += moveRight * speed * cosYaw;
                    state3d.targetZ -= moveRight * speed * sinYaw;
                }
                if (moveUp !== 0) {
                    state3d.targetX -= moveUp * speed * sinYaw * sinPitch;
                    state3d.targetY += moveUp * speed * cosPitch;
                    state3d.targetZ -= moveUp * speed * cosYaw * sinPitch;
                }
                if (moveForward !== 0) {
                    state3d.targetX += moveForward * speed * sinYaw * cosPitch;
                    state3d.targetY += moveForward * speed * sinPitch;
                    state3d.targetZ += moveForward * speed * cosYaw * cosPitch;
                }

                state3d.targetX += state3d.vx * dt;
                state3d.targetY += state3d.vy * dt;
                state3d.targetZ += state3d.vz * dt;
                const damp = Math.pow(0.06, dt);
                state3d.vx *= damp;
                state3d.vy *= damp;
                state3d.vz *= damp;

                clampCameraTargets();

                if (state3d.autoDrift && !state3d.dragging && !state3d.hoveredNode && moveRight === 0 && moveUp === 0 && moveForward === 0) {
                    state3d.targetYaw += 0.042 * dt;
                }

                const lerp = 1 - Math.pow(0.0004, dt);
                state3d.camX += (state3d.targetX - state3d.camX) * lerp;
                state3d.camY += (state3d.targetY - state3d.camY) * lerp;
                state3d.camZ += (state3d.targetZ - state3d.camZ) * lerp;
                state3d.yaw += (state3d.targetYaw - state3d.yaw) * lerp;
                state3d.pitch += (state3d.targetPitch - state3d.pitch) * lerp;
            }
        }

        const ctx = state3d.ctx;
        const w = state3d.width;
        const h = state3d.height;
        ctx.setTransform(state3d.dpr, 0, 0, state3d.dpr, 0, 0);

        if (director.active) {
            try {
                renderDirectorFrame(ctx, w, h, dt, now);
            } catch (err) {
                console.error('[Space3D Director] Render recovery:', err);
                stopDirectorSession(false);
            }
        } else {
            drawSceneToContext(ctx, w, h, state3d, timeSec, dt, now, { interactive: true });
            if (now - state3d.lastHudUpdate > 240) {
                state3d.lastHudUpdate = now;
                updateHudBar(false);
            }
        }

        if (typeof requestAnimationFrame === 'function') {
            state3d.rafId = requestAnimationFrame(renderFrame);
        }
    }

    // ------------------------------------------------------------------------
    // 9:16 Cinema Director & High-Quality Recorder Engine
    // ------------------------------------------------------------------------
    function clamp01(x) {
        return Math.max(0, Math.min(1, x));
    }

    function lerpNum(a, b, t) {
        return a + (b - a) * t;
    }

    function lerpAngle(a, b, t) {
        let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (diff < -Math.PI) diff += Math.PI * 2;
        return a + diff * t;
    }

    function easeInOutCubic(t) {
        const u = clamp01(t);
        return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    }

    function easeOutCubic(t) {
        return 1 - Math.pow(1 - clamp01(t), 3);
    }

    function easeOutExpo(t) {
        const u = clamp01(t);
        return u >= 1 ? 1 : 1 - Math.pow(2, -10 * u);
    }

    function lookAtCam(fromX, fromY, fromZ, toX, toY, toZ, roll = 0, fovZoom = 1.0) {
        const dx = toX - fromX;
        const dy = toY - fromY;
        const dz = toZ - fromZ;
        const horiz = Math.hypot(dx, dz) || 0.0001;
        return {
            camX: fromX,
            camY: fromY,
            camZ: fromZ,
            yaw: Math.atan2(dx, dz),
            pitch: Math.atan2(dy, horiz),
            roll,
            fovZoom
        };
    }

    function blendCam(a, b, t) {
        return {
            camX: lerpNum(a.camX, b.camX, t),
            camY: lerpNum(a.camY, b.camY, t),
            camZ: lerpNum(a.camZ, b.camZ, t),
            yaw: lerpAngle(a.yaw, b.yaw, t),
            pitch: lerpNum(a.pitch, b.pitch, t),
            roll: lerpNum(a.roll || 0, b.roll || 0, t),
            fovZoom: lerpNum(a.fovZoom || 1, b.fovZoom || 1, t)
        };
    }

    function getQualityConfig(qKey) {
        if (qKey === '1080_60') return { w: 1080, h: 1920, fps: 60, bps: 22000000, label: '1080×1920 · 60fps' };
        if (qKey === '720_60') return { w: 720, h: 1280, fps: 60, bps: 12000000, label: '720×1280 · 60fps' };
        return { w: 1080, h: 1920, fps: 30, bps: 16000000, label: '1080×1920 · 30fps' };
    }

    function formatClockTime(sec) {
        const s = Math.max(0, Math.floor(sec));
        const mm = String(Math.floor(s / 60)).padStart(2, '0');
        const ss = String(s % 60).padStart(2, '0');
        return `${mm}:${ss}`;
    }

    function resolveNodeVideoUrl(node) {
        if (!node || node.kind !== 'item' || !node.item || !node.isReel) return '';
        const it = node.item;
        if (it.localVideoFile) return `/videos/${encodeURIComponent(it.localVideoFile)}`;
        if (it.hasLocalVideo) return `/api/proxy-video?id=${encodeURIComponent(node.id)}`;
        if (it.videoUrl) return `/api/proxy-video?url=${encodeURIComponent(it.videoUrl)}&id=${encodeURIComponent(node.id)}`;
        return '';
    }

    function ensureHeroVideoEl() {
        if (typeof document === 'undefined') return null;
        if (!director.heroVideoEl) {
            const v = document.createElement('video');
            v.playsInline = true;
            v.loop = false;
            v.preload = 'auto';
            v.style.display = 'none';
            director.heroVideoEl = v;
        }
        director.heroVideoEl.loop = false;
        return director.heroVideoEl;
    }

    function pauseHeroVideo() {
        const v = director.heroVideoEl;
        if (!v) return;
        try {
            v.pause();
        } catch (_) {}
    }

    async function preloadNodeMedia(node, isPrimaryVideo = true) {
        if (!node || typeof Image === 'undefined') return null;
        const cached = director.mediaCache.get(node.key) || { fallbackImg: null, carouselImgs: [], videoUrl: '', videoDuration: 0 };
        director.mediaCache.set(node.key, cached);

        const loadImg = (url) => new Promise((resolve) => {
            if (!url) return resolve(null);
            const im = new Image();
            im.onload = () => resolve(im);
            im.onerror = () => resolve(null);
            im.src = url;
            setTimeout(() => resolve(im.complete ? im : null), 1200);
        });

        const imgTasks = [];
        if (!cached.fallbackImg && node.thumbUrl) {
            imgTasks.push(loadImg(node.thumbUrl).then(im => { if (im) cached.fallbackImg = im; }));
        }

        if (isPrimaryVideo && node.kind === 'collection' && node.collection && Array.isArray(node.collection.previewThumbnails) && cached.carouselImgs.length === 0) {
            const urls = node.collection.previewThumbnails.slice(0, 5);
            imgTasks.push(Promise.all(urls.map(u => loadImg(u))).then(list => {
                cached.carouselImgs = list.filter(Boolean);
            }));
        } else if (isPrimaryVideo && node.kind === 'item' && node.isCarousel && node.item && Array.isArray(node.item.carouselMedia) && cached.carouselImgs.length === 0) {
            const count = Math.min(5, node.item.carouselMedia.length);
            const urls = Array.from({ length: count }, (_, idx) => `/api/carousel-img/${encodeURIComponent(node.id)}/${idx}`);
            imgTasks.push(Promise.all(urls.map(u => loadImg(u))).then(list => {
                cached.carouselImgs = list.filter(Boolean);
            }));
        }

        const vUrl = resolveNodeVideoUrl(node);
        cached.videoUrl = vUrl;

        if (isPrimaryVideo && vUrl) {
            const v = ensureHeroVideoEl();
            if (v) {
                if (v.getAttribute('src') === vUrl && v.readyState >= 2) {
                    if (Number.isFinite(v.duration) && v.duration > 0.5) {
                        cached.videoDuration = v.duration;
                    }
                } else {
                    await new Promise((resolve) => {
                        let done = false;
                        const finish = () => {
                            if (done) return;
                            done = true;
                            if (Number.isFinite(v.duration) && v.duration > 0.5) {
                                cached.videoDuration = v.duration;
                            }
                            v.removeEventListener('canplay', finish);
                            v.removeEventListener('loadedmetadata', finish);
                            v.removeEventListener('loadeddata', finish);
                            v.removeEventListener('error', finish);
                            resolve();
                        };
                        try {
                            v.pause();
                            if (v.getAttribute('src') !== vUrl) {
                                v.src = vUrl;
                                v.load();
                            } else {
                                v.currentTime = 0;
                            }
                        } catch (_) {
                            finish();
                            return;
                        }
                        if (v.readyState >= 2 && Number.isFinite(v.duration) && v.duration > 0.5) {
                            finish();
                            return;
                        }
                        v.addEventListener('canplay', finish, { once: true });
                        v.addEventListener('loadedmetadata', finish, { once: true });
                        v.addEventListener('loadeddata', finish, { once: true });
                        v.addEventListener('error', finish, { once: true });
                        setTimeout(finish, 2400);
                    });
                }
            }
        }

        await Promise.all(imgTasks);
        return cached;
    }

    function activateHeroPlayback(node) {
        if (!node) return;
        const cached = director.mediaCache.get(node.key);
        const vUrl = cached ? cached.videoUrl : resolveNodeVideoUrl(node);
        const v = director.heroVideoEl;
        if (!v || !vUrl) {
            pauseHeroVideo();
            return;
        }
        try {
            if (v.getAttribute('src') !== vUrl) {
                v.src = vUrl;
                v.load();
            } else {
                v.currentTime = 0;
            }
            v.muted = !director.includeAudio;
            v.volume = director.includeAudio ? 0.92 : 0;
            if (director.audioCtx && director.audioCtx.state === 'suspended') {
                director.audioCtx.resume().catch(() => {});
            }
            v.play().catch(() => {
                v.muted = true;
                v.play().catch(() => {});
            });
        } catch (_) {}
    }

    async function ensureRecordingAudioStream(wantAudio, forDemoOnly = false) {
        const v = ensureHeroVideoEl();
        if (!v) return null;
        const needSfx = director.sfxMode && director.sfxMode !== 'off';
        if (forDemoOnly && !needSfx && !director.audioCtx) {
            // In Demo without SFX and before any recording, native <video> plays directly with zero WebAudio hang risk
            director.audioActiveLive = Boolean(wantAudio);
            return null;
        }
        if (!wantAudio && !needSfx) {
            director.audioActiveLive = false;
            return null;
        }
        const AudioCtx = (typeof AudioContext !== 'undefined') ? AudioContext
            : (typeof webkitAudioContext !== 'undefined' ? webkitAudioContext : null);
        if (!AudioCtx) return null;
        try {
            if (!director.audioCtx) {
                director.audioCtx = new AudioCtx();
            }
            if (director.audioCtx.state === 'suspended') {
                await Promise.race([
                    director.audioCtx.resume().catch(() => {}),
                    new Promise(r => setTimeout(r, 250))
                ]);
            }

            // Connect heroVideoEl ONCE (browser WebAudio allows a single MediaElementSource per element)
            if (!director.mediaSource) {
                director.mediaSource = director.audioCtx.createMediaElementSource(v);
                director.mediaSource.connect(director.audioCtx.destination);
            }

            if (forDemoOnly) {
                director.audioActiveLive = Boolean(wantAudio);
                return null;
            }

            // Always create a fresh MediaStreamDestination per take so previous track.stop() never silences take #2+
            releaseSilentAudioKeepalive();
            if (director.streamDest && director.mediaSource) {
                try { director.mediaSource.disconnect(director.streamDest); } catch (_) {}
            }
            director.streamDest = director.audioCtx.createMediaStreamDestination();
            if (wantAudio) {
                director.mediaSource.connect(director.streamDest);
            }

            // Silent zero-gain oscillator keeps WebM Opus audio track active from t=0 with zero drift
            director.silOsc = director.audioCtx.createOscillator();
            director.silGain = director.audioCtx.createGain();
            director.silGain.gain.value = 0;
            director.silOsc.connect(director.silGain);
            director.silGain.connect(director.streamDest);
            director.silOsc.start();

            director.audioActiveLive = Boolean(wantAudio);
            return director.streamDest.stream;
        } catch (err) {
            console.warn('[Space3D Director] Audio capture fallback:', err.message);
            director.audioActiveLive = false;
            return null;
        }
    }

    function playDirectorSfx(kind) {
        if (director.sfxMode === 'off' || !director.audioCtx) return;
        const ctxA = director.audioCtx;
        if (ctxA.state === 'suspended') {
            ctxA.resume().catch(() => {});
        }
        try {
            const nowT = ctxA.currentTime;
            const outBus = ctxA.createGain();
            const isSci = director.sfxMode === 'scifi';
            outBus.gain.value = isSci ? 0.22 : 0.14;
            outBus.connect(ctxA.destination);
            if (director.isRecording && director.streamDest) {
                outBus.connect(director.streamDest);
            }

            if (kind === 'tick') {
                const osc = ctxA.createOscillator();
                const g = ctxA.createGain();
                osc.type = isSci ? 'triangle' : 'sine';
                osc.frequency.setValueAtTime(isSci ? 920 : 660, nowT);
                osc.frequency.exponentialRampToValueAtTime(isSci ? 1480 : 980, nowT + 0.055);
                g.gain.setValueAtTime(0.001, nowT);
                g.gain.linearRampToValueAtTime(0.45, nowT + 0.008);
                g.gain.exponentialRampToValueAtTime(0.001, nowT + 0.075);
                osc.connect(g);
                g.connect(outBus);
                osc.start(nowT);
                osc.stop(nowT + 0.085);
            } else if (kind === 'lock') {
                const osc1 = ctxA.createOscillator();
                const osc2 = ctxA.createOscillator();
                const g = ctxA.createGain();
                osc1.type = 'sine';
                osc2.type = isSci ? 'sawtooth' : 'triangle';
                osc1.frequency.setValueAtTime(isSci ? 115 : 220, nowT);
                osc1.frequency.exponentialRampToValueAtTime(isSci ? 52 : 330, nowT + 0.36);
                osc2.frequency.setValueAtTime(440, nowT);
                osc2.frequency.exponentialRampToValueAtTime(660, nowT + 0.25);
                g.gain.setValueAtTime(0.001, nowT);
                g.gain.linearRampToValueAtTime(0.55, nowT + 0.03);
                g.gain.exponentialRampToValueAtTime(0.001, nowT + 0.45);
                osc1.connect(g);
                osc2.connect(g);
                g.connect(outBus);
                osc1.start(nowT);
                osc2.start(nowT);
                osc1.stop(nowT + 0.48);
                osc2.stop(nowT + 0.48);
            } else {
                // 'whoosh': gentle filtered white-noise sweep
                const dur = 0.5;
                const buf = ctxA.createBuffer(1, Math.floor(ctxA.sampleRate * dur), ctxA.sampleRate);
                const ch = buf.getChannelData(0);
                for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1);
                const noise = ctxA.createBufferSource();
                noise.buffer = buf;
                const filt = ctxA.createBiquadFilter();
                filt.type = 'bandpass';
                filt.Q.value = isSci ? 2.4 : 1.4;
                filt.frequency.setValueAtTime(160, nowT);
                filt.frequency.exponentialRampToValueAtTime(isSci ? 1200 : 760, nowT + 0.22);
                filt.frequency.exponentialRampToValueAtTime(190, nowT + dur);
                const g = ctxA.createGain();
                g.gain.setValueAtTime(0.001, nowT);
                g.gain.linearRampToValueAtTime(0.45, nowT + 0.14);
                g.gain.exponentialRampToValueAtTime(0.001, nowT + dur);
                noise.connect(filt);
                filt.connect(g);
                g.connect(outBus);
                noise.start(nowT);
                noise.stop(nowT + dur);
            }
        } catch (_) {}
    }

    function triggerSfxOnce(key, kind) {
        if (director.sfxFiredKeys.has(key)) return;
        director.sfxFiredKeys.add(key);
        playDirectorSfx(kind);
    }

    function releaseSilentAudioKeepalive() {
        if (director.silOsc) {
            try { director.silOsc.stop(); } catch (_) {}
            try { director.silOsc.disconnect(); } catch (_) {}
            director.silOsc = null;
        }
        if (director.silGain) {
            try { director.silGain.disconnect(); } catch (_) {}
            director.silGain = null;
        }
    }

    function pickSupportedMimeType() {
        if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
            return '';
        }
        const candidates = [
            'video/webm;codecs=h264,opus',
            'video/mp4;codecs=avc1.64002a,mp4a.40.2',
            'video/webm;codecs=vp8,opus',
            'video/webm;codecs=vp9,opus',
            'video/webm;codecs=vp8',
            'video/webm'
        ];
        return candidates.find(m => MediaRecorder.isTypeSupported(m)) || 'video/webm';
    }

    function chooseHookId(requestedHook) {
        const allHooks = Object.keys(HOOK_LABELS);
        if (requestedHook && HOOK_LABELS[requestedHook]) return requestedHook;
        const pool = allHooks.filter(h => h !== director.lastHookId);
        const pick = pool[Math.floor(Math.random() * pool.length)] || allHooks[0];
        director.lastHookId = pick;
        return pick;
    }

    function computeSceneMetrics() {
        const nodes = state3d.nodes || [];
        if (nodes.length === 0) {
            return { cx: 0, cy: 0, cz: 0, spread: 950 };
        }
        let sx = 0, sy = 0, sz = 0;
        for (let i = 0; i < nodes.length; i++) {
            sx += nodes[i].baseX;
            sy += nodes[i].baseY;
            sz += nodes[i].baseZ;
        }
        const cx = sx / nodes.length;
        const cy = sy / nodes.length;
        const cz = sz / nodes.length;
        let maxD = 500;
        for (let i = 0; i < nodes.length; i++) {
            const d = Math.hypot(nodes[i].baseX - cx, nodes[i].baseY - cy, nodes[i].baseZ - cz);
            if (d > maxD) maxD = d;
        }
        return { cx, cy, cz, spread: Math.min(2600, Math.max(760, maxD * 0.85)) };
    }

    function shuffleCopy(arr) {
        const a = arr.slice();
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const tmp = a[i];
            a[i] = a[j];
            a[j] = tmp;
        }
        return a;
    }

    function pickDirectorTargets(neededCount, targetMode) {
        const all = (state3d.nodes || []).slice();
        if (all.length === 0) return [];

        const scoreVal = (n) => (n.views || 0) + (n.likes || 0) * 8 + (n.collection ? Number(n.collection.count || 0) : 0);
        const isCachedReel = (n) => n.kind === 'item' && n.isReel && n.item && (n.item.hasLocalVideo || n.item.localVideoFile);
        const isReel = (n) => n.kind === 'item' && n.isReel;

        let ordered = [];
        if (targetMode === 'top_views') {
            ordered = all.slice().sort((a, b) => scoreVal(b) - scoreVal(a));
            const topPool = ordered.slice(0, Math.min(18, ordered.length));
            ordered = shuffleCopy(topPool).concat(ordered.slice(topPool.length));
        } else if (targetMode === 'random_cached') {
            const cachedReels = shuffleCopy(all.filter(isCachedReel));
            const otherReels = shuffleCopy(all.filter(n => !isCachedReel(n) && isReel(n)));
            const rest = shuffleCopy(all.filter(n => !isReel(n)));
            ordered = cachedReels.concat(otherReels, rest);
        } else if (targetMode === 'selected' && state3d.hoveredNode) {
            ordered = [state3d.hoveredNode].concat(shuffleCopy(all.filter(n => n !== state3d.hoveredNode)));
        } else {
            ordered = shuffleCopy(all);
        }

        const picked = [];
        const used = new Set();
        for (const n of ordered) {
            if (!used.has(n.key)) {
                used.add(n.key);
                picked.push(n);
                if (picked.length >= neededCount) break;
            }
        }
        // Fallback duplicates if fewer than neededCount nodes exist in filtered view
        while (picked.length < neededCount && all.length > 0) {
            picked.push(all[picked.length % all.length]);
        }
        return picked;
    }

    function heroCamForNode(node, metrics, distScale = 1.0, angleOffset = 0.08, yOffset = -12, roll = 0) {
        // Point camera inward toward the node from its outer radial side so card fills frame cleanly
        const rx = node.baseX - metrics.cx;
        const rz = node.baseZ - metrics.cz;
        const baseTheta = (Math.hypot(rx, rz) > 60) ? Math.atan2(rx, rz) : (Math.PI + 0.25);
        const theta = baseTheta + angleOffset;
        const dist = (state3d.nodeStyle === 'orb' ? 310 : 395) * distScale;
        const fromX = node.baseX + Math.sin(theta) * dist;
        const fromY = node.baseY + yOffset;
        const fromZ = node.baseZ + Math.cos(theta) * dist;
        return lookAtCam(fromX, fromY, fromZ, node.baseX, node.baseY, node.baseZ, roll, 1.0);
    }

    function getIntroPaceMult(pace) {
        if (pace === 'fast') return 0.68;
        if (pace === 'slow') return 1.45;
        if (pace === 'epic') return 1.95;
        return 1.0;
    }

    function resolveTargetPlayDuration(node, playMode, bloomOverlapSec = 0) {
        if (!node) return 6;
        const cached = director.mediaCache.get(node.key) || {};
        const vDur = Number(cached.videoDuration || 0);
        const hasVid = Boolean(cached.videoUrl || resolveNodeVideoUrl(node));
        let rawSec = 6.5;
        if (hasVid && vDur > 0.5) {
            if (playMode === 'cap_10') rawSec = Math.min(10, vDur);
            else if (playMode === 'cap_15') rawSec = Math.min(15, vDur);
            else if (playMode === 'cap_30') rawSec = Math.min(30, vDur);
            else if (playMode === 'photo_6') rawSec = Math.min(6, vDur);
            else rawSec = Math.min(90, vDur);
        } else if (hasVid) {
            rawSec = playMode === 'photo_6' ? 6 : (playMode === 'cap_10' ? 10 : 12);
        } else {
            rawSec = playMode === 'photo_6' ? 6 : (node.isCarousel ? 8.5 : 6.5);
        }
        return Math.max(1.5, rawSec - bloomOverlapSec);
    }

    function buildHookSegment(hookId, decoys, hero, metrics, pm, fixedTheta = null) {
        const entryTheta = (fixedTheta != null && Number.isFinite(fixedTheta)) ? fixedTheta : (Math.random() * Math.PI * 2);
        const entryR = metrics.spread * 0.92;
        const entryCam = lookAtCam(
            metrics.cx + Math.sin(entryTheta) * entryR,
            metrics.cy - 90,
            metrics.cz + Math.cos(entryTheta) * entryR,
            metrics.cx,
            metrics.cy,
            metrics.cz,
            0,
            1.0
        );

        const hookLabel = HOOK_LABELS[hookId] || '✨ Cinema Opener';
        const d0 = decoys[0] || hero;
        const d1 = decoys[1] || d0;
        const d2 = decoys[2] || hero;

        if (hookId === 'warp_drop') {
            const dirX = Math.sin(entryTheta);
            const dirZ = Math.cos(entryTheta);
            const farCam = lookAtCam(
                metrics.cx + dirX * (entryR + 3400),
                metrics.cy - 280,
                metrics.cz + dirZ * (entryR + 3400),
                metrics.cx,
                metrics.cy,
                metrics.cz,
                -0.18,
                0.62
            );
            return {
                endCam: entryCam,
                segment: {
                    id: 'hook',
                    actLabel: hookLabel,
                    duration: 2.3 * pm,
                    fn: (u) => {
                        const e = easeOutExpo(u);
                        return {
                            cam: blendCam(farCam, entryCam, e),
                            warpStreaks: (1 - e) * 0.95
                        };
                    }
                }
            };
        }

        if (hookId === 'vortex_dive') {
            return {
                endCam: entryCam,
                segment: {
                    id: 'hook',
                    actLabel: hookLabel,
                    duration: 2.7 * pm,
                    fn: (u) => {
                        const e = easeInOutCubic(u);
                        const th = entryTheta - (1 - e) * 2.4;
                        const r = lerpNum(metrics.spread * 1.38, entryR, e);
                        const y = lerpNum(metrics.cy - metrics.spread * 1.25, -90, e);
                        const roll = Math.sin(e * Math.PI) * 0.16;
                        return {
                            cam: lookAtCam(metrics.cx + Math.sin(th) * r, y, metrics.cz + Math.cos(th) * r, metrics.cx, metrics.cy, metrics.cz, roll, lerpNum(0.86, 1.0, e))
                        };
                    }
                }
            };
        }

        if (hookId === 'macro_pullback') {
            const closeCam = heroCamForNode(d0, metrics, 0.48, 0.2, 18, 0.21);
            return {
                endCam: entryCam,
                segment: {
                    id: 'hook',
                    actLabel: hookLabel,
                    duration: 2.8 * pm,
                    fn: (u) => {
                        if (u < 0.22) {
                            const micro = heroCamForNode(d0, metrics, lerpNum(0.45, 0.56, u / 0.22), 0.2, 18, lerpNum(0.22, 0.18, u / 0.22));
                            return { cam: micro, lockNode: d0, lockPulse: 0.4 };
                        }
                        const e = easeInOutCubic((u - 0.22) / 0.78);
                        return { cam: blendCam(closeCam, entryCam, e) };
                    }
                }
            };
        }

        if (hookId === 'dutch_sweep') {
            const lowLeft = lookAtCam(
                metrics.cx + Math.sin(entryTheta - 1.15) * metrics.spread * 0.96,
                metrics.cy + metrics.spread * 0.48,
                metrics.cz + Math.cos(entryTheta - 1.15) * metrics.spread * 0.96,
                metrics.cx,
                metrics.cy - 120,
                metrics.cz,
                -0.27,
                0.92
            );
            return {
                endCam: entryCam,
                segment: {
                    id: 'hook',
                    actLabel: hookLabel,
                    duration: 2.5 * pm,
                    fn: (u) => ({ cam: blendCam(lowLeft, entryCam, easeInOutCubic(u)) })
                }
            };
        }

        if (hookId === 'radar_lock') {
            const c0 = heroCamForNode(d0, metrics, 0.92, -0.15, -18, -0.07);
            const c1 = heroCamForNode(d1, metrics, 0.88, 0.14, 15, 0.06);
            const c2 = heroCamForNode(d2, metrics, 0.95, -0.08, -10, -0.04);
            return {
                endCam: entryCam,
                segment: {
                    id: 'hook',
                    actLabel: hookLabel,
                    duration: 2.5 * pm,
                    fn: (u) => {
                        if (u < 0.28) {
                            const k = easeOutCubic(u / 0.28);
                            return {
                                cam: { ...c0, fovZoom: 1 + Math.sin(k * Math.PI) * 0.14 },
                                lockNode: d0,
                                lockPulse: Math.sin(k * Math.PI)
                            };
                        }
                        if (u < 0.56) {
                            const k = easeOutCubic((u - 0.28) / 0.28);
                            return {
                                cam: blendCam(c0, c1, k),
                                lockNode: d1,
                                lockPulse: Math.sin(k * Math.PI)
                            };
                        }
                        if (u < 0.80) {
                            const k = easeOutCubic((u - 0.56) / 0.24);
                            return {
                                cam: blendCam(c1, c2, k),
                                lockNode: d2,
                                lockPulse: Math.sin(k * Math.PI)
                            };
                        }
                        const k = easeInOutCubic((u - 0.80) / 0.20);
                        return { cam: blendCam(c2, entryCam, k) };
                    }
                }
            };
        }

        if (hookId === 'whip_orbit') {
            return {
                entryTheta,
                endCam: entryCam,
                segment: {
                    id: 'hook',
                    actLabel: hookLabel,
                    duration: 2.35 * pm,
                    fn: (u) => {
                        const e = easeOutExpo(u);
                        const th = entryTheta - (1 - e) * 3.65;
                        const r = lerpNum(metrics.spread * 0.58, entryR, e);
                        const y = lerpNum(metrics.cy + 140, metrics.cy - 90, e);
                        return {
                            cam: lookAtCam(metrics.cx + Math.sin(th) * r, y, metrics.cz + Math.cos(th) * r, metrics.cx, metrics.cy, metrics.cz, (1 - e) * 0.22, lerpNum(0.84, 1.0, e)),
                            warpStreaks: (1 - e) * 0.45
                        };
                    }
                }
            };
        }

        if (hookId === 'curtain_rise') {
            const lowCam = lookAtCam(
                metrics.cx + Math.sin(entryTheta - 0.35) * entryR * 0.78,
                metrics.cy + metrics.spread * 0.72,
                metrics.cz + Math.cos(entryTheta - 0.35) * entryR * 0.78,
                metrics.cx,
                metrics.cy - 180,
                metrics.cz,
                -0.12,
                0.92
            );
            return {
                entryTheta,
                endCam: entryCam,
                segment: {
                    id: 'hook',
                    actLabel: hookLabel,
                    duration: 2.6 * pm,
                    fn: (u) => ({ cam: blendCam(lowCam, entryCam, easeInOutCubic(u)) })
                }
            };
        }

        if (hookId === 'dolly_vertigo') {
            const c0 = heroCamForNode(hero, metrics, 1.35, 0.02, -10, 0);
            const c1 = heroCamForNode(hero, metrics, 0.72, 0.02, -10, 0);
            return {
                entryTheta,
                endCam: entryCam,
                segment: {
                    id: 'hook',
                    actLabel: hookLabel,
                    sfxOnEnter: 'whoosh',
                    duration: 2.55 * pm,
                    fn: (u) => {
                        const e = easeInOutCubic(u);
                        if (u < 0.72) {
                            const k = easeInOutCubic(u / 0.72);
                            const c = blendCam(c0, c1, k);
                            c.fovZoom = lerpNum(1.42, 0.76, k);
                            return { cam: c, lockNode: hero, lockPulse: k * 0.65 };
                        }
                        return { cam: blendCam(c1, entryCam, easeInOutCubic((u - 0.72) / 0.28)) };
                    }
                }
            };
        }

        if (hookId === 'slingshot_arc') {
            return {
                entryTheta,
                endCam: entryCam,
                segment: {
                    id: 'hook',
                    actLabel: hookLabel,
                    sfxOnEnter: 'whoosh',
                    duration: 2.4 * pm,
                    fn: (u) => {
                        const e = easeOutExpo(u);
                        const th = entryTheta - (1 - e) * 2.85;
                        const r = lerpNum(metrics.spread * 0.42, entryR, e);
                        const y = metrics.cy + Math.sin((1 - e) * Math.PI) * 320 - 60;
                        return {
                            cam: lookAtCam(metrics.cx + Math.sin(th) * r, y, metrics.cz + Math.cos(th) * r, metrics.cx, metrics.cy, metrics.cz, Math.sin(e * Math.PI) * 0.24, lerpNum(0.82, 1.0, e)),
                            warpStreaks: (1 - e) * 0.62
                        };
                    }
                }
            };
        }

        // Default / 'orbit_eclipse'
        return {
            entryTheta,
            endCam: entryCam,
            segment: {
                id: 'hook',
                actLabel: hookLabel,
                sfxOnEnter: 'whoosh',
                duration: 2.6 * pm,
                fn: (u) => {
                    const e = easeInOutCubic(u);
                    const th = entryTheta + (1 - e) * 2.35;
                    const r = lerpNum(metrics.spread * 1.12, entryR, e);
                    return {
                        cam: lookAtCam(metrics.cx + Math.sin(th) * r, lerpNum(180, -90, e), metrics.cz + Math.cos(th) * r, metrics.cx, metrics.cy, metrics.cz, lerpNum(0.14, 0, e), 1.0),
                        eclipseAlpha: Math.max(0, (1 - e * 1.25) * 0.92)
                    };
                }
            }
        };
    }

    function applyRoleAndLensCamera(cam, role, lens, elapsedSec, expandT) {
        if (!cam) return cam;
        const out = { ...cam };
        const lensMult = lens === 'wide' ? 0.78 : (lens === 'telephoto' ? 1.32 : 1.0);
        out.fovZoom = (out.fovZoom || 1.0) * lerpNum(lensMult, 1.0, expandT);

        const damping = 1 - clamp01(expandT * 1.35);
        if (damping <= 0.01) return out;

        if (role === 'fpv_drone') {
            out.roll = (out.roll || 0) * 1.65 + Math.sin(elapsedSec * 2.1) * 0.065 * damping;
        } else if (role === 'documentary') {
            out.yaw += Math.sin(elapsedSec * 2.7) * 0.008 * damping;
            out.pitch += Math.cos(elapsedSec * 3.1) * 0.006 * damping;
            out.roll = (out.roll || 0) + Math.sin(elapsedSec * 1.9) * 0.012 * damping;
        } else if (role === 'luxury_fashion') {
            out.roll = (out.roll || 0) * 0.35;
        } else if (role === 'minimal_zen') {
            out.roll = 0;
        } else if (role === 'viral_creator') {
            out.fovZoom *= (1 + Math.sin(elapsedSec * 4.2) * 0.025 * damping);
        }
        return out;
    }

    function appendOutroSegment(segments, hero, endCam, outroType) {
        if (!outroType || outroType === 'clean_cut') return;
        if (outroType === 'flash_cut') {
            segments.push({
                id: 'outro',
                actLabel: '⚡ Cinema Flash Transition...',
                sfxOnEnter: 'lock',
                duration: 0.45,
                fn: (u, segElapsed) => {
                    const cached = hero ? (director.mediaCache.get(hero.key) || {}) : {};
                    const flash = u < 0.4 ? (u / 0.4) : (1 - (u - 0.4) / 0.6);
                    return {
                        cam: endCam,
                        flashAlpha: flash * 0.92,
                        fadeOutAlpha: u > 0.45 ? (u - 0.45) / 0.55 : 0,
                        heroOverlay: hero ? {
                            node: hero,
                            expandT: 1.0,
                            videoEl: director.heroVideoEl,
                            fallbackImg: cached.fallbackImg || null,
                            carouselImgs: cached.carouselImgs || [],
                            elapsedHeroSec: segElapsed + 1.0
                        } : null
                    };
                }
            });
            return;
        }
        if (outroType === 'fade_black') {
            segments.push({
                id: 'outro',
                actLabel: '🌑 Cinema Fade Out...',
                duration: 0.65,
                fn: (u, segElapsed) => {
                    const cached = hero ? (director.mediaCache.get(hero.key) || {}) : {};
                    return {
                        cam: endCam,
                        fadeOutAlpha: easeOutCubic(u),
                        heroOverlay: hero ? {
                            node: hero,
                            expandT: 1.0,
                            videoEl: director.heroVideoEl,
                            fallbackImg: cached.fallbackImg || null,
                            carouselImgs: cached.carouselImgs || [],
                            elapsedHeroSec: segElapsed + 1.0
                        } : null
                    };
                }
            });
            return;
        }
        // 'zoom_back'
        if (hero) {
            segments.push({
                id: 'outro',
                actLabel: '🪐 Pulling Back to 3D Space...',
                sfxOnEnter: 'whoosh',
                duration: 0.85,
                fn: (u, segElapsed) => {
                    const cached = director.mediaCache.get(hero.key) || {};
                    return {
                        cam: endCam,
                        heroOverlay: {
                            node: hero,
                            expandT: 1 - easeInOutCubic(u),
                            videoEl: director.heroVideoEl,
                            fallbackImg: cached.fallbackImg || null,
                            carouselImgs: cached.carouselImgs || [],
                            elapsedHeroSec: segElapsed + 1.0
                        }
                    };
                }
            });
        }
    }

    function selectTimelineSeed(cfg, blueprint = null) {
        const picked = (blueprint && Array.isArray(blueprint.targets) && blueprint.targets.length > 0)
            ? blueprint.targets.slice()
            : pickDirectorTargets(6, cfg.targetMode);
        const hookId = (blueprint && blueprint.hookId && HOOK_LABELS[blueprint.hookId])
            ? blueprint.hookId
            : chooseHookId(cfg.hook);
        const entryTheta = (blueprint && Number.isFinite(blueprint.entryTheta))
            ? blueprint.entryTheta
            : (Math.random() * Math.PI * 2);
        return { picked, hookId, entryTheta };
    }

    function buildDirectorTimeline(cfg, seed) {
        const pacingMult = getIntroPaceMult(cfg.introPace);
        const metrics = computeSceneMetrics();
        const picked = seed.picked || [];
        const hero = picked[0];
        const decoys = picked.slice(1);
        const hookId = seed.hookId;
        const fixedTheta = seed.entryTheta;

        director.resolvedHook = hookId;
        director.targets = picked;
        director.lastBlueprint = { hookId, entryTheta: fixedTheta, targets: picked.slice() };
        director.activeTargetKey = '';
        director.playedTargetKeys = new Set();
        director.preloadedTargetKeys = new Set();
        director.sfxFiredKeys = new Set();

        if (!hero) {
            return { segments: [], totalDuration: 0, primaryTarget: null, allTargets: [] };
        }

        const segments = [];
        if (cfg.mode === 'manual_cine') {
            return {
                segments: [{
                    id: 'manual',
                    actLabel: '🕹️ Free Director Cam · Drag / WASD / Click to Play',
                    duration: 3600,
                    fn: () => null
                }],
                totalDuration: 3600,
                primaryTarget: null,
                allTargets: []
            };
        }

        const hookRes = buildHookSegment(hookId, decoys, hero, metrics, pacingMult, fixedTheta);
        segments.push(hookRes.segment);
        const entryCam = hookRes.endCam;
        const entryTheta = fixedTheta;

        if (cfg.mode === 'showcase') {
            const flySec = Math.max(8, Math.round(11 * pacingMult));
            segments.push({
                id: 'showcase_sweep',
                actLabel: `${HOOK_LABELS[hookId]} · Act 2: Luxury Drone Flythrough`,
                duration: flySec * 0.55,
                fn: (u) => {
                    const th = entryTheta + u * 1.55;
                    const r = metrics.spread * lerpNum(0.92, 0.62, easeInOutCubic(u));
                    const y = metrics.cy - 90 + Math.sin(u * Math.PI * 1.5) * 210;
                    const roll = Math.sin(u * Math.PI * 2) * 0.055;
                    const lookX = metrics.cx + Math.cos(u * Math.PI) * 140;
                    return {
                        cam: lookAtCam(metrics.cx + Math.sin(th) * r, y, metrics.cz + Math.cos(th) * r, lookX, metrics.cy + 20, metrics.cz, roll, 1.0)
                    };
                }
            });
            segments.push({
                id: 'showcase_interior',
                actLabel: '🌌 Act 3: Deep Constellation Thread',
                duration: flySec * 0.45,
                fn: (u) => {
                    const e = easeInOutCubic(u);
                    const th = entryTheta + 1.55 + e * 1.45;
                    const r = metrics.spread * lerpNum(0.62, 1.05, e);
                    const y = metrics.cy + lerpNum(-120, 140, e);
                    return {
                        cam: lookAtCam(metrics.cx + Math.sin(th) * r, y, metrics.cz + Math.cos(th) * r, metrics.cx, metrics.cy - 30, metrics.cz, lerpNum(0.04, -0.04, e), lerpNum(1.06, 0.96, e)),
                        fadeOutAlpha: cfg.outro === 'fade_black' && u > 0.85 ? (u - 0.85) / 0.15 : 0
                    };
                }
            });
        } else if (cfg.mode === 'top3_countdown') {
            const top3 = [picked[2] || hero, picked[1] || hero, hero];
            const labels = ['#3 HIGHLIGHT', '#2 PICK', '#1 TOP REEL'];
            let curCam = entryCam;
            top3.forEach((itemNode, idx) => {
                const badge = labels[idx];
                const approachCam = heroCamForNode(itemNode, metrics, 0.98, idx % 2 === 0 ? -0.09 : 0.09, -14, 0);
                const holdPlay = idx === 2 ? resolveTargetPlayDuration(itemNode, cfg.playMode, 0) : 2.8;

                segments.push({
                    id: `top3_fly_${idx}`,
                    actLabel: `${badge} · Approaching ${itemNode.title}`,
                    duration: 1.5 * pacingMult,
                    preloadTarget: itemNode,
                    fn: (u) => {
                        const e = easeInOutCubic(u);
                        return {
                            cam: blendCam(curCam, approachCam, e),
                            lockNode: u > 0.45 ? itemNode : null,
                            lockPulse: u > 0.45 ? (u - 0.45) * 1.8 : 0,
                            spotlightBadge: badge
                        };
                    }
                });

                segments.push({
                    id: `top3_bloom_${idx}`,
                    actLabel: `${badge} · Opening ${itemNode.title}`,
                    duration: 0.45,
                    fn: (u) => {
                        const cached = director.mediaCache.get(itemNode.key) || {};
                        return {
                            cam: approachCam,
                            lockNode: itemNode,
                            spotlightBadge: badge,
                            heroOverlay: {
                                node: itemNode,
                                expandT: u,
                                videoEl: null,
                                fallbackImg: cached.fallbackImg || null,
                                carouselImgs: cached.carouselImgs || [],
                                elapsedHeroSec: 0
                            }
                        };
                    }
                });

                segments.push({
                    id: idx === 2 ? 'top3_final_play' : `top3_play_${idx}`,
                    actLabel: `${badge} · Playing ${itemNode.title}`,
                    duration: holdPlay,
                    playTarget: itemNode,
                    isMainPlay: idx === 2,
                    fn: (u, segElapsed) => {
                        const shrinkStart = (idx === 2 && cfg.outro !== 'zoom_back') ? 1.01 : 0.88;
                        const expandT = u > shrinkStart ? (1 - (u - shrinkStart) / (1 - shrinkStart)) : 1.0;
                        const cached = director.mediaCache.get(itemNode.key) || {};
                        return {
                            cam: approachCam,
                            lockNode: itemNode,
                            spotlightBadge: badge,
                            heroOverlay: {
                                node: itemNode,
                                expandT,
                                videoEl: expandT >= 0.96 ? director.heroVideoEl : null,
                                fallbackImg: cached.fallbackImg || null,
                                carouselImgs: cached.carouselImgs || [],
                                elapsedHeroSec: segElapsed
                            }
                        };
                    }
                });
                curCam = approachCam;
            });
            if (cfg.outro === 'fade_black') {
                appendOutroSegment(segments, hero, curCam, 'fade_black');
            }
        } else if (cfg.mode === 'planet_dive') {
            const heroCam = heroCamForNode(hero, metrics, 0.92, 0.04, -10, 0);
            const playSec = resolveTargetPlayDuration(hero, cfg.playMode, 0);
            segments.push({
                id: 'planet_spiral',
                actLabel: `${HOOK_LABELS[hookId]} · Act 2: Orbital Spiral Dive`,
                duration: 3.7 * pacingMult,
                preloadTarget: hero,
                fn: (u) => {
                    const e = easeInOutCubic(u);
                    const th = entryTheta + e * 2.75;
                    const r = metrics.spread * lerpNum(0.92, 0.56, e);
                    const orbitCam = lookAtCam(metrics.cx + Math.sin(th) * r, metrics.cy - 180 * (1 - e), metrics.cz + Math.cos(th) * r, hero.baseX, hero.baseY, hero.baseZ, Math.sin(e * Math.PI) * 0.09, 1.0);
                    return {
                        cam: e > 0.58 ? blendCam(orbitCam, heroCam, easeInOutCubic((e - 0.58) / 0.42)) : orbitCam,
                        lockNode: e > 0.65 ? hero : null,
                        lockPulse: e > 0.65 ? (e - 0.65) * 2.8 : 0
                    };
                }
            });
            segments.push({
                id: 'planet_bloom',
                actLabel: `🪐 Act 3: Deep Dive Reveal · ${hero.title}`,
                duration: 0.9,
                fn: (u) => {
                    const cached = director.mediaCache.get(hero.key) || {};
                    return {
                        cam: heroCam,
                        lockNode: hero,
                        heroOverlay: {
                            node: hero,
                            expandT: u,
                            videoEl: null,
                            fallbackImg: cached.fallbackImg || null,
                            carouselImgs: cached.carouselImgs || [],
                            elapsedHeroSec: 0
                        }
                    };
                }
            });
            segments.push({
                id: 'planet_play',
                actLabel: `🎬 Playing ${hero.title}`,
                duration: playSec,
                playTarget: hero,
                isMainPlay: true,
                fn: (u, segElapsed) => {
                    const cached = director.mediaCache.get(hero.key) || {};
                    return {
                        cam: heroCam,
                        heroOverlay: {
                            node: hero,
                            expandT: 1.0,
                            videoEl: director.heroVideoEl,
                            fallbackImg: cached.fallbackImg || null,
                            carouselImgs: cached.carouselImgs || [],
                            elapsedHeroSec: segElapsed
                        }
                    };
                }
            });
            appendOutroSegment(segments, hero, heroCam, cfg.outro);
        } else if (cfg.mode === 'beat_cut') {
            const cut1A = lookAtCam(metrics.cx + metrics.spread * 0.72, metrics.cy - 440, metrics.cz - metrics.spread * 0.72, hero.baseX, hero.baseY, hero.baseZ, 0.04, 0.92);
            const cut1B = lookAtCam(metrics.cx + metrics.spread * 0.45, metrics.cy - 360, metrics.cz - metrics.spread * 0.85, hero.baseX, hero.baseY, hero.baseZ, 0, 1.0);
            const cut2A = heroCamForNode(hero, metrics, 1.45, -0.62, 210, -0.15);
            const cut2B = heroCamForNode(hero, metrics, 1.15, -0.22, 95, -0.06);
            const cut3A = heroCamForNode(hero, metrics, 1.05, 0.42, -35, 0.06);
            const cut3B = heroCamForNode(hero, metrics, 0.88, 0.03, -8, 0);
            const playSec = resolveTargetPlayDuration(hero, cfg.playMode, 0);

            segments.push({
                id: 'beat_1',
                actLabel: '⚡ Cut 1/4: High Crane Establish',
                duration: 1.5 * pacingMult,
                fn: (u) => ({ cam: blendCam(cut1A, cut1B, easeOutCubic(u)) })
            });
            segments.push({
                id: 'beat_2',
                actLabel: '⚡ Cut 2/4: Low Dutch Diagonal',
                duration: 1.5 * pacingMult,
                preloadTarget: hero,
                fn: (u) => ({ cam: blendCam(cut2A, cut2B, easeInOutCubic(u)), lockNode: u > 0.5 ? hero : null, lockPulse: u > 0.5 ? 0.5 : 0 })
            });
            segments.push({
                id: 'beat_3',
                actLabel: '⚡ Cut 3/4: Tight Parallax Orbit',
                duration: 1.5 * pacingMult,
                fn: (u) => ({ cam: blendCam(cut3A, cut3B, easeInOutCubic(u)), lockNode: hero, lockPulse: 0.7 + Math.sin(u * Math.PI * 2) * 0.3 })
            });
            segments.push({
                id: 'beat_4_bloom',
                actLabel: `⚡ Cut 4/4: Opening · ${hero.title}`,
                duration: 0.8,
                fn: (u) => {
                    const cached = director.mediaCache.get(hero.key) || {};
                    return {
                        cam: cut3B,
                        heroOverlay: {
                            node: hero,
                            expandT: u,
                            videoEl: null,
                            fallbackImg: cached.fallbackImg || null,
                            carouselImgs: cached.carouselImgs || [],
                            elapsedHeroSec: 0
                        }
                    };
                }
            });
            segments.push({
                id: 'beat_4_play',
                actLabel: `🎬 Playing ${hero.title}`,
                duration: playSec,
                playTarget: hero,
                isMainPlay: true,
                fn: (u, segElapsed) => {
                    const cached = director.mediaCache.get(hero.key) || {};
                    return {
                        cam: cut3B,
                        heroOverlay: {
                            node: hero,
                            expandT: 1.0,
                            videoEl: director.heroVideoEl,
                            fallbackImg: cached.fallbackImg || null,
                            carouselImgs: cached.carouselImgs || [],
                            elapsedHeroSec: segElapsed
                        }
                    };
                }
            });
            appendOutroSegment(segments, hero, cut3B, cfg.outro);
        } else if (cfg.mode === 'split_versus') {
            const optA = decoys[0] || hero;
            const optB = hero;
            const cA = heroCamForNode(optA, metrics, 0.92, -0.1, -10, -0.04);
            const cB = heroCamForNode(optB, metrics, 0.92, 0.1, -10, 0.04);
            const cWin = heroCamForNode(optB, metrics, 0.85, 0, -6, 0);
            const playSec = resolveTargetPlayDuration(optB, cfg.playMode, 0);

            segments.push({
                id: 'vs_show_a',
                actLabel: `⚔️ Option A: ${optA.title}`,
                sfxOnEnter: 'tick',
                duration: 1.9 * pacingMult,
                fn: (u) => ({ cam: blendCam(entryCam, cA, easeInOutCubic(u)), lockNode: u > 0.35 ? optA : null, lockPulse: 0.7, spotlightBadge: 'OPTION A' })
            });
            segments.push({
                id: 'vs_show_b',
                actLabel: `⚔️ Option B: ${optB.title}`,
                sfxOnEnter: 'tick',
                duration: 1.9 * pacingMult,
                preloadTarget: optB,
                fn: (u) => ({ cam: blendCam(cA, cB, easeInOutCubic(u)), lockNode: u > 0.3 ? optB : null, lockPulse: 0.85, spotlightBadge: 'OPTION B' })
            });
            segments.push({
                id: 'vs_winner_bloom',
                actLabel: `🏆 WINNER LOCKED: ${optB.title}`,
                sfxOnEnter: 'lock',
                duration: 0.95,
                fn: (u) => {
                    const cached = director.mediaCache.get(optB.key) || {};
                    return {
                        cam: blendCam(cB, cWin, easeOutCubic(u)),
                        lockNode: optB,
                        spotlightBadge: u < 0.75 ? '🏆 WINNER PICK' : '',
                        heroOverlay: {
                            node: optB, expandT: u, videoEl: null,
                            fallbackImg: cached.fallbackImg || null, carouselImgs: cached.carouselImgs || [], elapsedHeroSec: 0
                        }
                    };
                }
            });
            segments.push({
                id: 'vs_winner_play',
                actLabel: `🎬 Playing Winner: ${optB.title}`,
                duration: playSec,
                playTarget: optB,
                isMainPlay: true,
                fn: (u, segElapsed) => {
                    const cached = director.mediaCache.get(optB.key) || {};
                    return {
                        cam: cWin,
                        heroOverlay: {
                            node: optB, expandT: 1.0, videoEl: director.heroVideoEl,
                            fallbackImg: cached.fallbackImg || null, carouselImgs: cached.carouselImgs || [], elapsedHeroSec: segElapsed
                        }
                    };
                }
            });
            appendOutroSegment(segments, optB, cWin, cfg.outro);
        } else if (cfg.mode === 'mosaic_wall') {
            const cTrackA = heroCamForNode(decoys[1] || hero, metrics, 1.5, -0.45, 20, 0);
            const cTrackB = heroCamForNode(decoys[0] || hero, metrics, 1.35, 0.35, -15, 0);
            const cHero = heroCamForNode(hero, metrics, 0.88, 0, -6, 0);
            const playSec = resolveTargetPlayDuration(hero, cfg.playMode, 0);

            segments.push({
                id: 'mosaic_walk',
                actLabel: '🎞️ Act 2: Museum Gallery Tracking Walk',
                sfxOnEnter: 'whoosh',
                duration: 3.6 * pacingMult,
                preloadTarget: hero,
                fn: (u) => {
                    const e = easeInOutCubic(u);
                    if (e < 0.5) return { cam: blendCam(entryCam, cTrackA, e * 2) };
                    return { cam: blendCam(cTrackA, cTrackB, (e - 0.5) * 2), lockNode: e > 0.85 ? hero : null, lockPulse: 0.4 };
                }
            });
            segments.push({
                id: 'mosaic_stepin',
                actLabel: `🎞️ Stepping Into ${hero.title}`,
                sfxOnEnter: 'lock',
                duration: 1.15,
                fn: (u) => {
                    const cached = director.mediaCache.get(hero.key) || {};
                    return {
                        cam: blendCam(cTrackB, cHero, easeInOutCubic(u)),
                        lockNode: hero,
                        heroOverlay: {
                            node: hero, expandT: u < 0.2 ? 0 : (u - 0.2) / 0.8, videoEl: null,
                            fallbackImg: cached.fallbackImg || null, carouselImgs: cached.carouselImgs || [], elapsedHeroSec: 0
                        }
                    };
                }
            });
            segments.push({
                id: 'mosaic_play',
                actLabel: `🎬 Playing ${hero.title}`,
                duration: playSec,
                playTarget: hero,
                isMainPlay: true,
                fn: (u, segElapsed) => {
                    const cached = director.mediaCache.get(hero.key) || {};
                    return {
                        cam: cHero,
                        heroOverlay: {
                            node: hero, expandT: 1.0, videoEl: director.heroVideoEl,
                            fallbackImg: cached.fallbackImg || null, carouselImgs: cached.carouselImgs || [], elapsedHeroSec: segElapsed
                        }
                    };
                }
            });
            appendOutroSegment(segments, hero, cHero, cfg.outro);
        } else if (cfg.mode === 'heartbeat_zoom') {
            const b0 = heroCamForNode(decoys[0] || hero, metrics, 1.12, -0.25, -18, -0.06);
            const b1 = heroCamForNode(decoys[1] || hero, metrics, 1.05, 0.25, 16, 0.06);
            const b2 = heroCamForNode(decoys[2] || hero, metrics, 0.95, -0.14, -8, -0.04);
            const b3 = heroCamForNode(hero, metrics, 0.86, 0, -5, 0);
            const playSec = resolveTargetPlayDuration(hero, cfg.playMode, 0);
            const beatPairs = [[b0, decoys[0] || hero], [b1, decoys[1] || hero], [b2, decoys[2] || hero]];

            beatPairs.forEach(([camB, nodeB], idx) => {
                segments.push({
                    id: `hb_beat_${idx}`,
                    actLabel: `💓 Beat Cut ${idx + 1}/4`,
                    sfxOnEnter: 'tick',
                    duration: 0.72 * pacingMult,
                    preloadTarget: idx === 2 ? hero : null,
                    fn: (u) => ({
                        cam: { ...camB, fovZoom: 1.0 + Math.sin(u * Math.PI) * 0.16 },
                        lockNode: nodeB,
                        lockPulse: 0.9
                    })
                });
            });
            segments.push({
                id: 'hb_drop_bloom',
                actLabel: `💓 Beat 4/4: DROP INTO ${hero.title}`,
                sfxOnEnter: 'lock',
                duration: 0.7,
                fn: (u) => {
                    const cached = director.mediaCache.get(hero.key) || {};
                    return {
                        cam: b3,
                        lockNode: hero,
                        heroOverlay: {
                            node: hero, expandT: easeOutExpo(u), videoEl: null,
                            fallbackImg: cached.fallbackImg || null, carouselImgs: cached.carouselImgs || [], elapsedHeroSec: 0
                        }
                    };
                }
            });
            segments.push({
                id: 'hb_play',
                actLabel: `🎬 Playing ${hero.title}`,
                duration: playSec,
                playTarget: hero,
                isMainPlay: true,
                fn: (u, segElapsed) => {
                    const cached = director.mediaCache.get(hero.key) || {};
                    return {
                        cam: b3,
                        heroOverlay: {
                            node: hero, expandT: 1.0, videoEl: director.heroVideoEl,
                            fallbackImg: cached.fallbackImg || null, carouselImgs: cached.carouselImgs || [], elapsedHeroSec: segElapsed
                        }
                    };
                }
            });
            appendOutroSegment(segments, hero, b3, cfg.outro);
        } else if (cfg.mode === 'mystery_blur') {
            const cHero = heroCamForNode(hero, metrics, 0.88, 0, -6, 0);
            const playSec = resolveTargetPlayDuration(hero, cfg.playMode, 0);
            segments.push({
                id: 'mystery_countdown',
                actLabel: '🕵️ Act 2: Mystery Silhouette 3… 2… 1…',
                sfxOnEnter: 'tick',
                duration: 2.7 * pacingMult,
                preloadTarget: hero,
                fn: (u) => {
                    const th = entryTheta + u * 1.4;
                    const r = lerpNum(metrics.spread * 0.85, 420, easeInOutCubic(u));
                    const orb = lookAtCam(hero.baseX + Math.sin(th) * r, hero.baseY - 25, hero.baseZ + Math.cos(th) * r, hero.baseX, hero.baseY, hero.baseZ, Math.sin(u * Math.PI) * 0.08, 1.0);
                    const countTxt = u < 0.33 ? '3' : (u < 0.66 ? '2' : '1');
                    if (u > 0.33 && u < 0.38) triggerSfxOnce('mys_2', 'tick');
                    if (u > 0.66 && u < 0.72) triggerSfxOnce('mys_1', 'tick');
                    return {
                        cam: u > 0.72 ? blendCam(orb, cHero, easeInOutCubic((u - 0.72) / 0.28)) : orb,
                        lockNode: hero,
                        lockPulse: 0.8,
                        mysteryText: countTxt,
                        mysteryAlpha: 0.92
                    };
                }
            });
            segments.push({
                id: 'mystery_reveal',
                actLabel: `✨ REVEAL: ${hero.title}`,
                sfxOnEnter: 'lock',
                duration: 0.75,
                fn: (u) => {
                    const cached = director.mediaCache.get(hero.key) || {};
                    return {
                        cam: cHero,
                        heroOverlay: {
                            node: hero, expandT: easeOutExpo(u), videoEl: null,
                            fallbackImg: cached.fallbackImg || null, carouselImgs: cached.carouselImgs || [], elapsedHeroSec: 0
                        }
                    };
                }
            });
            segments.push({
                id: 'mystery_play',
                actLabel: `🎬 Playing ${hero.title}`,
                duration: playSec,
                playTarget: hero,
                isMainPlay: true,
                fn: (u, segElapsed) => {
                    const cached = director.mediaCache.get(hero.key) || {};
                    return {
                        cam: cHero,
                        heroOverlay: {
                            node: hero, expandT: 1.0, videoEl: director.heroVideoEl,
                            fallbackImg: cached.fallbackImg || null, carouselImgs: cached.carouselImgs || [], elapsedHeroSec: segElapsed
                        }
                    };
                }
            });
            appendOutroSegment(segments, hero, cHero, cfg.outro);
        } else {
            // Default: 'roulette' — Vault Roulette
            const glideEndTheta = entryTheta + 1.05;
            const glideEndCam = lookAtCam(
                metrics.cx + Math.sin(glideEndTheta) * (metrics.spread * 0.72),
                metrics.cy + 45,
                metrics.cz + Math.cos(glideEndTheta) * (metrics.spread * 0.72),
                metrics.cx,
                metrics.cy,
                metrics.cz,
                0.04,
                1.0
            );
            segments.push({
                id: 'roulette_glide',
                actLabel: `${HOOK_LABELS[hookId]} · Act 2: Slow 3D Glide`,
                duration: 3.3 * pacingMult,
                fn: (u) => {
                    const e = easeInOutCubic(u);
                    const th = lerpNum(entryTheta, glideEndTheta, e);
                    const r = metrics.spread * lerpNum(0.92, 0.72, e);
                    const y = metrics.cy + lerpNum(-90, 45, e) + Math.sin(e * Math.PI * 2) * 85;
                    const roll = Math.sin(e * Math.PI * 2) * 0.055;
                    return { cam: lookAtCam(metrics.cx + Math.sin(th) * r, y, metrics.cz + Math.cos(th) * r, metrics.cx, metrics.cy, metrics.cz, roll, 1.0) };
                }
            });

            const r0 = decoys[0] || hero;
            const r1 = decoys[1] || hero;
            const r2 = decoys[2] || hero;
            const cR0 = heroCamForNode(r0, metrics, 1.15, -0.14, -20, -0.04);
            const cR1 = heroCamForNode(r1, metrics, 1.08, 0.16, 15, 0.04);
            const cR2 = heroCamForNode(r2, metrics, 1.02, -0.10, -10, -0.02);
            const cHero = heroCamForNode(hero, metrics, 0.90, 0.02, -6, 0);
            const playSec = resolveTargetPlayDuration(hero, cfg.playMode, 0);

            segments.push({
                id: 'roulette_scan',
                actLabel: '🎲 Act 3: Choosing Random Pick...',
                sfxOnEnter: 'tick',
                duration: 2.7 * pacingMult,
                preloadTarget: hero,
                fn: (u) => {
                    if (u < 0.22) {
                        const k = easeInOutCubic(u / 0.22);
                        return { cam: blendCam(glideEndCam, cR0, k), lockNode: r0, lockPulse: 0.45 };
                    }
                    if (u < 0.48) {
                        triggerSfxOnce('r_tick_1', 'tick');
                        const k = easeInOutCubic((u - 0.22) / 0.26);
                        return { cam: blendCam(cR0, cR1, k), lockNode: r1, lockPulse: 0.65 };
                    }
                    if (u < 0.76) {
                        triggerSfxOnce('r_tick_2', 'tick');
                        const k = easeInOutCubic((u - 0.48) / 0.28);
                        return { cam: blendCam(cR1, cR2, k), lockNode: r2, lockPulse: 0.85 };
                    }
                    triggerSfxOnce('r_lock_hero', 'lock');
                    const k = easeOutCubic((u - 0.76) / 0.24);
                    return { cam: blendCam(cR2, cHero, k), lockNode: hero, lockPulse: 1.0 };
                }
            });

            segments.push({
                id: 'roulette_bloom',
                actLabel: `✨ Locked on ${hero.title} · Expanding 9:16`,
                duration: 1.15,
                fn: (u) => {
                    const cached = director.mediaCache.get(hero.key) || {};
                    const pushCam = heroCamForNode(hero, metrics, lerpNum(0.90, 0.72, easeOutCubic(u)), lerpNum(0.02, 0, u), -4, 0);
                    return {
                        cam: pushCam,
                        lockNode: hero,
                        lockPulse: 1.0,
                        heroOverlay: {
                            node: hero,
                            expandT: u < 0.25 ? 0 : (u - 0.25) / 0.75,
                            videoEl: null,
                            fallbackImg: cached.fallbackImg || null,
                            carouselImgs: cached.carouselImgs || [],
                            elapsedHeroSec: 0
                        }
                    };
                }
            });

            segments.push({
                id: 'roulette_play',
                actLabel: `🎬 Playing ${hero.title}`,
                duration: playSec,
                playTarget: hero,
                isMainPlay: true,
                fn: (u, segElapsed) => {
                    const cached = director.mediaCache.get(hero.key) || {};
                    return {
                        cam: cHero,
                        heroOverlay: {
                            node: hero,
                            expandT: 1.0,
                            videoEl: director.heroVideoEl,
                            fallbackImg: cached.fallbackImg || null,
                            carouselImgs: cached.carouselImgs || [],
                            elapsedHeroSec: segElapsed
                        }
                    };
                }
            });
            appendOutroSegment(segments, hero, cHero, cfg.outro);
        }

        const totalDuration = segments.reduce((acc, s) => acc + s.duration, 0);
        return { segments, totalDuration, primaryTarget: hero, allTargets: picked };
    }

    function updateDirectorLiveHud(elapsedSec, phaseLabel) {
        const badge = getEl('space3dRecBadge');
        const tel = getEl('space3dRecTelemetry');
        const phase = getEl('space3dRecPhaseLabel');
        if (badge) {
            badge.classList.toggle('is-recording', director.isRecording);
            if (director.isRecording) {
                badge.textContent = director.mode === 'manual_cine'
                    ? `● REC ${formatClockTime(elapsedSec)}`
                    : `● REC ${formatClockTime(elapsedSec)} / ${formatClockTime(director.totalDuration)}`;
            } else {
                badge.textContent = `▶ LIVE DEMO ${formatClockTime(elapsedSec)} / ${formatClockTime(director.totalDuration)}`;
            }
        }
        if (tel) {
            const fpsTxt = director.liveFps > 0 ? `${director.liveFps} fps` : `${getQualityConfig(director.quality).fps} fps`;
            const audTxt = director.includeAudio ? (director.audioActiveLive ? '🔊 Audio Live' : '🔊 Audio') : '🔇 Video Only';
            tel.textContent = `${fpsTxt} · ${audTxt}`;
        }
        if (phase && phaseLabel) {
            phase.textContent = phaseLabel;
        }
        const rerollBtn = getEl('space3dRecRerollBtn');
        const goLiveBtn = getEl('space3dRecGoLiveBtn');
        if (rerollBtn) rerollBtn.classList.toggle('hidden', director.isRecording);
        if (goLiveBtn) goLiveBtn.classList.toggle('hidden', director.isRecording);
    }

    function renderDirectorFrame(mainCtx, stageW, stageH, dt, now) {
        const qCfg = director.isRecording
            ? getQualityConfig(director.quality)
            : { w: 720, h: 1280, fps: 60 };
        const recW = qCfg.w;
        const recH = qCfg.h;

        if (!director.recCanvas && typeof document !== 'undefined') {
            director.recCanvas = document.createElement('canvas');
        }
        if (director.recCanvas && (director.recCanvas.width !== recW || director.recCanvas.height !== recH)) {
            director.recCanvas.width = recW;
            director.recCanvas.height = recH;
            director.recCtx = director.recCanvas.getContext('2d');
        }
        if (!director.recCtx) return;

        const elapsedSec = Math.max(0, (now - director.startTimeMs) / 1000);
        const timeSec = now * 0.001;
        let evalState = null;
        let activePhaseText = '';
        let introEndSec = 0;

        if (director.mode === 'manual_cine') {
            let heroOverlay = null;
            if (director.manualHeroNode) {
                const animElapsed = (now - director.manualHeroStartMs) / 1000;
                const step = dt / 0.55;
                director.manualHeroExpand = director.manualHeroClosing
                    ? Math.max(0, director.manualHeroExpand - step)
                    : Math.min(1, director.manualHeroExpand + step);
                if (director.manualHeroClosing && director.manualHeroExpand <= 0.001) {
                    director.manualHeroNode = null;
                    director.manualHeroClosing = false;
                    pauseHeroVideo();
                } else {
                    const cached = director.mediaCache.get(director.manualHeroNode.key) || {};
                    heroOverlay = {
                        node: director.manualHeroNode,
                        expandT: director.manualHeroExpand,
                        videoEl: director.heroVideoEl,
                        fallbackImg: cached.fallbackImg || null,
                        carouselImgs: cached.carouselImgs || [],
                        elapsedHeroSec: animElapsed
                    };
                }
            }
            const baseFov = Math.min(recW, recH) * 1.15;
            evalState = {
                cam: { camX: state3d.camX, camY: state3d.camY, camZ: state3d.camZ, yaw: state3d.yaw, pitch: state3d.pitch, roll: 0, fov: baseFov },
                heroOverlay
            };
            activePhaseText = director.manualHeroNode
                ? `Playing ${director.manualHeroNode.title} (Click stage to return to 3D)`
                : 'Free 9:16 Cam · Drag/WASD & Click any card to play in frame';
        } else {
            let cursor = 0;
            let seg = null;
            let segElapsed = elapsedSec;
            for (let i = 0; i < director.segments.length; i++) {
                const s = director.segments[i];
                if (!s.playTarget && !s.isMainPlay && s.id !== 'outro') {
                    introEndSec += s.duration;
                }
                if (!seg && (elapsedSec <= cursor + s.duration || i === director.segments.length - 1)) {
                    seg = s;
                    segElapsed = Math.max(0, elapsedSec - cursor);
                }
                cursor += s.duration;
            }

            if (seg) {
                activePhaseText = seg.actLabel;
                if (seg.sfxOnEnter) {
                    triggerSfxOnce(`seg_${seg.id}`, seg.sfxOnEnter);
                }
                if (seg.preloadTarget && !director.preloadedTargetKeys.has(seg.preloadTarget.key)) {
                    director.preloadedTargetKeys.add(seg.preloadTarget.key);
                    preloadNodeMedia(seg.preloadTarget, true).catch(() => {});
                }
                if (seg.playTarget && !director.playedTargetKeys.has(seg.playTarget.key)) {
                    director.playedTargetKeys.add(seg.playTarget.key);
                    director.activeTargetKey = seg.playTarget.key;
                    activateHeroPlayback(seg.playTarget);
                } else if (!seg.playTarget && director.activeTargetKey && seg.id !== 'outro') {
                    director.activeTargetKey = '';
                    pauseHeroVideo();
                }

                // Dynamically sync video duration & detect natural end so videos always play to end without looping/cutting
                if (seg.isMainPlay && director.heroVideoEl) {
                    const vid = director.heroVideoEl;
                    if (director.playMode === 'full_video' && Number.isFinite(vid.duration) && vid.duration > 0.5) {
                        const targetSegDur = Math.max(1.5, Math.min(90, vid.duration));
                        if (Math.abs(seg.duration - targetSegDur) > 0.2) {
                            seg.duration = targetSegDur;
                            director.totalDuration = director.segments.reduce((acc, s) => acc + s.duration, 0);
                        }
                    }
                    if (vid.ended && segElapsed < seg.duration - 0.05) {
                        director.startTimeMs -= (seg.duration - segElapsed) * 1000;
                        segElapsed = seg.duration;
                    }
                }

                const localU = clamp01(segElapsed / Math.max(0.05, seg.duration));
                evalState = seg.fn(localU, segElapsed);
            }
        }

        // Synchronized FPS Pacing: skip redundant 60Hz canvas draws when recording at 30fps
        const targetIntervalMs = director.isRecording ? (1000 / Math.max(24, qCfg.fps)) : 0;
        const shouldDrawRecFrame = !director.isRecording
            || !director.lastRecFrameMs
            || (now - director.lastRecFrameMs >= targetIntervalMs - 2);

        if (shouldDrawRecFrame) {
            director.lastRecFrameMs = now;
            director.recFrameCounter++;
            director.fpsSampleCount++;
            if (!director.fpsSampleStartMs) director.fpsSampleStartMs = now;
            if (now - director.fpsSampleStartMs >= 500) {
                director.liveFps = Math.round((director.fpsSampleCount * 1000) / Math.max(1, now - director.fpsSampleStartMs));
                director.fpsSampleCount = 0;
                director.fpsSampleStartMs = now;
            }

            const heroExpT = evalState && evalState.heroOverlay ? evalState.heroOverlay.expandT : 0;
            let cam = (evalState && evalState.cam) ? { ...evalState.cam } : {
                camX: state3d.camX, camY: state3d.camY, camZ: state3d.camZ, yaw: state3d.yaw, pitch: state3d.pitch, roll: 0, fovZoom: 1.0
            };
            cam = applyRoleAndLensCamera(cam, director.role, director.lens, elapsedSec, heroExpT);
            cam.fov = Math.min(recW, recH) * 1.15 * (cam.fovZoom || 1.0);

            const hookTextStr = (director.hookText || '').trim();
            let hookTitleAlpha = 0;
            let hookAnimProg = 1;
            const textDurEnd = director.textTiming === 'always' ? 9999
                : (director.textTiming === 'until_video' ? Math.max(3.2, introEndSec + 0.3) : 3.4);
            if (hookTextStr && elapsedSec < textDurEnd) {
                hookAnimProg = clamp01(elapsedSec / 1.1);
                if (elapsedSec < 0.25) hookTitleAlpha = elapsedSec / 0.25;
                else if (director.textTiming !== 'always' && elapsedSec > textDurEnd - 0.5) hookTitleAlpha = Math.max(0, (textDurEnd - elapsedSec) / 0.5);
                else hookTitleAlpha = 1;
            }

            const monPt = (director.mode === 'manual_cine') ? stageToMonitorCoords(state3d.mouseX, state3d.mouseY) : { x: -9999, y: -9999 };
            director.recCtx.imageSmoothingEnabled = true;
            director.recCtx.imageSmoothingQuality = 'high';
            drawSceneToContext(director.recCtx, recW, recH, cam, timeSec, dt, now, {
                interactive: false,
                allowHitTest: director.mode === 'manual_cine',
                mouseX: monPt.x,
                mouseY: monPt.y,
                usePortraitBg: true,
                maxDrawn: (state3d.nodes && state3d.nodes.length > 260) ? 85 : 120,
                showLabels: director.showLabels,
                cinemaFx: director.cinemaFx,
                grade: director.grade,
                lens: director.lens,
                showCredit: director.showCredit,
                showStats: director.showStats,
                progressBar: director.progressBar,
                progressFrac: director.totalDuration > 0 ? clamp01(elapsedSec / director.totalDuration) : 0,
                watermark: director.watermark,
                textStyle: director.textStyle,
                textAnim: director.textAnim,
                textPos: director.textPos,
                subText: director.subText,
                hookAnimProg,
                mysteryText: evalState ? evalState.mysteryText : '',
                mysteryAlpha: evalState ? evalState.mysteryAlpha : 0,
                flashAlpha: evalState ? evalState.flashAlpha : 0,
                fadeOutAlpha: evalState ? evalState.fadeOutAlpha : 0,
                lockNode: evalState ? evalState.lockNode : null,
                lockPulse: evalState ? evalState.lockPulse : 0,
                warpStreaks: evalState ? evalState.warpStreaks : 0,
                eclipseAlpha: evalState ? evalState.eclipseAlpha : 0,
                spotlightBadge: evalState ? evalState.spotlightBadge : '',
                heroOverlay: evalState ? evalState.heroOverlay : null,
                hookTitle: hookTextStr,
                hookTitleAlpha
            });

            if (director.isRecording && director.recVideoTrack && typeof director.recVideoTrack.requestFrame === 'function') {
                try { director.recVideoTrack.requestFrame(); } catch (_) {}
            }
        }

        // Preview blit onto stage monitor (at 60fps capture, mirror every 2nd frame to protect capture headroom)
        const shouldMirrorStage = !director.isRecording || qCfg.fps <= 30 || (director.recFrameCounter % 2 === 0);
        if (shouldMirrorStage) {
            mainCtx.fillStyle = '#03040a';
            mainCtx.fillRect(0, 0, stageW, stageH);

            const padY = 62;
            const maxH = Math.max(200, stageH - padY * 2);
            const maxW = Math.max(120, stageW - 32);
            let monH = maxH;
            let monW = monH * (9 / 16);
            if (monW > maxW) {
                monW = maxW;
                monH = monW * (16 / 9);
            }
            const monX = (stageW - monW) * 0.5;
            const monY = (stageH - monH) * 0.5 + 14;
            director.monitorRect = { x: monX, y: monY, w: monW, h: monH, recW, recH };

            drawRoundedRectPath(mainCtx, monX - 4, monY - 4, monW + 8, monH + 8, 17);
            mainCtx.strokeStyle = director.isRecording ? 'rgba(225, 29, 72, 0.25)' : 'rgba(56, 189, 248, 0.22)';
            mainCtx.lineWidth = 8;
            mainCtx.stroke();

            mainCtx.save();
            mainCtx.imageSmoothingQuality = director.isRecording ? 'low' : 'medium';
            drawRoundedRectPath(mainCtx, monX, monY, monW, monH, 14);
            mainCtx.clip();
            mainCtx.drawImage(director.recCanvas, monX, monY, monW, monH);
            mainCtx.restore();

            drawRoundedRectPath(mainCtx, monX, monY, monW, monH, 14);
            mainCtx.strokeStyle = director.isRecording ? 'rgba(251, 113, 133, 0.85)' : 'rgba(125, 211, 252, 0.7)';
            mainCtx.lineWidth = 2;
            mainCtx.stroke();
        }

        if (now - director.lastHudTick > 140) {
            director.lastHudTick = now;
            updateDirectorLiveHud(elapsedSec, activePhaseText);
        }

        // Auto-stop when automated timeline finishes
        if (director.mode !== 'manual_cine' && elapsedSec >= director.totalDuration) {
            stopDirectorSession(true);
        }
    }

    function readDirectorFormConfig() {
        const activeCard = document.querySelector('#space3dRecModeGrid .space3d-rec-mode-card.active');
        director.mode = activeCard?.dataset?.recMode || director.mode || 'roulette';
        director.role = getEl('space3dRecRole')?.value || 'cinema_dp';
        director.lens = getEl('space3dRecLens')?.value || 'standard';
        director.hook = getEl('space3dRecHook')?.value || 'random';
        director.targetMode = getEl('space3dRecTarget')?.value || 'random_cached';
        director.introPace = getEl('space3dRecIntroPace')?.value || 'cinematic';
        director.playMode = getEl('space3dRecPlayMode')?.value || 'full_video';
        director.sfxMode = getEl('space3dRecSfx')?.value || 'subtle';
        director.grade = getEl('space3dRecGrade')?.value || 'none';
        director.outro = getEl('space3dRecOutro')?.value || 'zoom_back';
        director.quality = getEl('space3dRecQuality')?.value || '1080_30';
        director.hookText = getEl('space3dRecHookText')?.value || '';
        director.subText = getEl('space3dRecSubText')?.value || '';
        director.textStyle = getEl('space3dRecTextStyle')?.value || 'bold_viral';
        director.textAnim = getEl('space3dRecTextAnim')?.value || 'pop_spring';
        director.textPos = getEl('space3dRecTextPos')?.value || 'top';
        director.textTiming = getEl('space3dRecTextTiming')?.value || 'hook_only';
        director.watermark = getEl('space3dRecWatermark')?.value || '';
        director.cinemaFx = getEl('space3dRecCinemaFx') ? Boolean(getEl('space3dRecCinemaFx').checked) : true;
        director.includeAudio = getEl('space3dRecAudio') ? Boolean(getEl('space3dRecAudio').checked) : true;
        director.showCredit = getEl('space3dRecShowCredit') ? Boolean(getEl('space3dRecShowCredit').checked) : true;
        director.showStats = getEl('space3dRecShowStats') ? Boolean(getEl('space3dRecShowStats').checked) : true;
        director.progressBar = getEl('space3dRecProgressBar') ? Boolean(getEl('space3dRecProgressBar').checked) : false;
        director.showLabels = getEl('space3dRecLabels') ? Boolean(getEl('space3dRecLabels').checked) : false;
        return {
            mode: director.mode,
            role: director.role,
            lens: director.lens,
            hook: director.hook,
            targetMode: director.targetMode,
            introPace: director.introPace,
            playMode: director.playMode,
            sfxMode: director.sfxMode,
            grade: director.grade,
            outro: director.outro,
            quality: director.quality,
            hookText: director.hookText
        };
    }

    function setDirectorControlsChrome(isLive) {
        getEl('space3dRecLiveHud')?.classList.toggle('hidden', !isLive);
        getEl('space3dHudStats')?.classList.toggle('hidden', isLive);
        getEl('space3dDpad')?.classList.toggle('hidden', isLive);
        if (isLive) hideHoverCard();
        const recBtn = getEl('space3dRecordBtn');
        if (recBtn) {
            recBtn.classList.toggle('is-recording', isLive && director.isRecording);
            recBtn.textContent = (isLive && director.isRecording) ? '🔴 Recording 9:16...' : '🎬 Record 9:16';
        }
    }

    function closeDirectorPanel() {
        const panel = getEl('space3dDirectorPanel');
        const btn = getEl('space3dRecordBtn');
        if (panel) panel.classList.add('hidden');
        if (btn && !director.isRecording) btn.classList.remove('active');
    }

    function closeRecResultModal() {
        const modal = getEl('space3dRecResultModal');
        const vid = getEl('space3dRecPreviewVideo');
        if (vid) {
            try { vid.pause(); } catch (_) {}
        }
        if (modal) modal.classList.add('hidden');
    }

    function openRecResultModal(blob, meta) {
        if (!blob) return;
        if (director.lastBlobUrl && typeof URL !== 'undefined' && URL.revokeObjectURL) {
            try { URL.revokeObjectURL(director.lastBlobUrl); } catch (_) {}
        }
        director.lastBlob = blob;
        director.lastMeta = meta;
        director.lastBlobUrl = (typeof URL !== 'undefined' && URL.createObjectURL) ? URL.createObjectURL(blob) : '';

        const vid = getEl('space3dRecPreviewVideo');
        if (vid && director.lastBlobUrl) {
            vid.src = director.lastBlobUrl;
            vid.play().catch(() => {});
        }
        const mb = (blob.size / (1024 * 1024)).toFixed(2);
        const metaEl = getEl('space3dRecResultMeta');
        if (metaEl) {
            metaEl.textContent = `${meta.qualityLabel} · ${meta.modeLabel} · ${meta.hookLabel} · ${mb} MB`;
        }
        const statusEl = getEl('space3dRecConvertStatus');
        if (statusEl) {
            statusEl.textContent = 'Click "Export Instagram MP4" for H.264 1080×1920 faststart output ready to upload directly to Instagram Reels.';
        }
        const mp4Btn = getEl('space3dRecExportMp4Btn');
        if (mp4Btn) {
            mp4Btn.disabled = false;
            mp4Btn.textContent = '⬇️ Export Instagram MP4 (H.264 9:16)';
        }
        getEl('space3dRecResultModal')?.classList.remove('hidden');
    }

    async function startDirectorSession(recordMode, opts = {}) {
        if (!state3d.nodes || state3d.nodes.length === 0) {
            const status = getEl('space3dRecStatusText');
            if (status) status.textContent = '⚠️ Open a collection or load items into 3D Space first!';
            return;
        }
        const blueprint = (opts && opts.reuseBlueprint && director.lastBlueprint) ? director.lastBlueprint : null;
        if (director.active) {
            stopDirectorSession(false);
        }

        const cfg = readDirectorFormConfig();
        // Synchronously wake AudioContext while still inside the user click gesture
        if (director.audioCtx && director.audioCtx.state === 'suspended') {
            try { director.audioCtx.resume().catch(() => {}); } catch (_) {}
        }
        closeDirectorPanel();
        closeSettingsPanel();
        closeRecResultModal();

        const demoBtn = getEl('space3dRecDemoBtn');
        const startBtn = getEl('space3dRecStartBtn');
        if (demoBtn) demoBtn.disabled = true;
        if (startBtn) startBtn.disabled = true;

        try {
            const seed = selectTimelineSeed(cfg, blueprint);
            const status = getEl('space3dRecStatusText');
            if (status) status.textContent = '⏳ Preloading reel video & crisp textures...';

            // Preload primary target video + lightweight thumbnails for up to 3 decoys
            const preloadList = seed.picked.slice(0, 4);
            await Promise.all(preloadList.map((n, idx) => preloadNodeMedia(n, idx === 0)));

            // Prepare audio pipeline safely
            await ensureRecordingAudioStream(director.includeAudio, !recordMode);

            const timeline = buildDirectorTimeline(cfg, seed);
            if (seed.picked[0]) director.preloadedTargetKeys.add(seed.picked[0].key);
            director.segments = timeline.segments;
            director.totalDuration = timeline.totalDuration;
            director.manualHeroNode = null;
            director.manualHeroExpand = 0;
            director.manualHeroClosing = false;

            // Pre-request nearby card sprites (keep light on huge collections)
            const spritePreCount = state3d.nodes.length > 260 ? 24 : 40;
            for (let i = 0; i < Math.min(spritePreCount, state3d.nodes.length); i++) {
                const nd = state3d.nodes[i];
                if (nd.thumbUrl) requestNodeSprites(nd.thumbUrl, 0.9);
            }

            director.isRecording = Boolean(recordMode);
            director.recordedChunks = [];
            director.recStopIntent = 'save';
            director.recVideoTrack = null;
            director.lastRecFrameMs = 0;
            director.recFrameCounter = 0;
            director.fpsSampleCount = 0;
            director.fpsSampleStartMs = 0;
            director.liveFps = 0;

            const qCfg = recordMode ? getQualityConfig(cfg.quality) : { w: 720, h: 1280, fps: 60, bps: 9000000, label: '720×1280 Demo' };
            if (!director.recCanvas && typeof document !== 'undefined') {
                director.recCanvas = document.createElement('canvas');
            }
            if (director.recCanvas) {
                director.recCanvas.width = qCfg.w;
                director.recCanvas.height = qCfg.h;
                director.recCtx = director.recCanvas.getContext('2d');
            }

            if (recordMode && director.recCanvas && typeof director.recCanvas.captureStream === 'function' && typeof MediaRecorder !== 'undefined') {
                // Capture with manual requestFrame() if supported so FPS stays locked without browser frame-drop bias
                let canvasStream = director.recCanvas.captureStream(0);
                let vTracks = canvasStream.getVideoTracks();
                if (!vTracks.length || typeof vTracks[0].requestFrame !== 'function') {
                    canvasStream = director.recCanvas.captureStream(qCfg.fps);
                    vTracks = canvasStream.getVideoTracks();
                }
                director.recVideoTrack = vTracks[0] || null;
                const tracks = [...vTracks];
                if (director.includeAudio || (director.sfxMode && director.sfxMode !== 'off')) {
                    const aStream = await ensureRecordingAudioStream(director.includeAudio, false);
                    if (aStream) {
                        tracks.push(...aStream.getAudioTracks());
                    }
                }
                const combinedStream = new MediaStream(tracks);
                const mimeType = pickSupportedMimeType();
                const opts = { videoBitsPerSecond: qCfg.bps };
                if (mimeType) opts.mimeType = mimeType;
                if (tracks.some(t => t.kind === 'audio')) opts.audioBitsPerSecond = 192000;

                const mr = new MediaRecorder(combinedStream, opts);
                const metaSnap = {
                    qualityLabel: qCfg.label,
                    fps: qCfg.fps,
                    mode: cfg.mode,
                    modeLabel: MODE_LABELS[cfg.mode] || cfg.mode,
                    hookLabel: HOOK_LABELS[director.resolvedHook] || 'Cinema Opener'
                };
                mr.ondataavailable = (ev) => {
                    if (ev.data && ev.data.size > 0) {
                        director.recordedChunks.push(ev.data);
                    }
                };
                mr.onstop = () => {
                    releaseSilentAudioKeepalive();
                    try { combinedStream.getTracks().forEach(t => t.stop()); } catch (_) {}
                    const shouldSave = director.recStopIntent === 'save' && director.recordedChunks.length > 0;
                    const blobType = mimeType || 'video/webm';
                    const finalBlob = shouldSave ? new Blob(director.recordedChunks, { type: blobType }) : null;
                    director.mediaRecorder = null;
                    director.recVideoTrack = null;
                    if (finalBlob && finalBlob.size > 1024) {
                        openRecResultModal(finalBlob, metaSnap);
                    }
                };
                director.mediaRecorder = mr;
                mr.start(200);
            }

            director.active = true;
            director.startTimeMs = performance.now ? performance.now() : Date.now();
            director.lastHudTick = 0;
            setDirectorControlsChrome(true);
            updateDirectorLiveHud(0, `${HOOK_LABELS[director.resolvedHook] || '🎬 Action!'}`);
        } catch (err) {
            console.error('[Space3D Director] Failed to launch:', err);
            stopDirectorSession(false);
            const status = getEl('space3dRecStatusText');
            if (status) status.textContent = `❌ Could not start: ${err.message}`;
        } finally {
            if (demoBtn) demoBtn.disabled = false;
            if (startBtn) startBtn.disabled = false;
        }
    }

    function stopDirectorSession(saveRecording = true) {
        const wasRecording = director.isRecording && director.mediaRecorder;
        director.recStopIntent = saveRecording ? 'save' : 'discard';
        director.active = false;
        director.isRecording = false;
        director.activeTargetKey = '';
        director.playedTargetKeys = new Set();
        director.preloadedTargetKeys = new Set();
        director.sfxFiredKeys = new Set();
        director.monitorRect = null;
        director.manualHeroNode = null;
        director.manualHeroExpand = 0;
        pauseHeroVideo();
        setDirectorControlsChrome(false);

        if (wasRecording) {
            try {
                if (director.mediaRecorder.state !== 'inactive') {
                    director.mediaRecorder.stop();
                }
            } catch (_) {
                releaseSilentAudioKeepalive();
            }
        } else {
            releaseSilentAudioKeepalive();
        }
    }

    function downloadRecordedWebm() {
        if (!director.lastBlob || typeof document === 'undefined') return;
        const a = document.createElement('a');
        a.href = director.lastBlobUrl;
        a.download = `unlockt_3d_reel_${Date.now()}.webm`;
        document.body.appendChild(a);
        a.click();
        a.remove();
    }

    async function exportRecordedMp4() {
        if (!director.lastBlob || director.lastBlob.size < 1024) {
            const st = getEl('space3dRecConvertStatus');
            if (st) st.textContent = '❌ No recorded video data found — please record a new take.';
            return;
        }
        const btn = getEl('space3dRecExportMp4Btn');
        const statusEl = getEl('space3dRecConvertStatus');
        const fps = director.lastMeta?.fps || 60;
        const colSlug = String(state3d.collectionName || 'vault').replace(/[^a-z0-9_-]+/gi, '_').slice(0, 20);
        if (btn) {
            btn.disabled = true;
            btn.textContent = '⏳ Converting to Instagram H.264 MP4...';
        }
        if (statusEl) {
            statusEl.textContent = `Uploading ${(director.lastBlob.size / (1024 * 1024)).toFixed(2)} MB and transcoding to Instagram H.264 MP4...`;
        }
        const modeLabel = (DIRECTOR_MODES.find(m => m.id === director.mode)?.label || director.mode || '3D Space Cinema').slice(0, 60);
        const convertQs = new URLSearchParams({
            fps: String(fps),
            name: `space3d_${colSlug}`,
            section: 'space3d',
            format: director.mode || 'roulette',
            formatName: modeLabel,
            hook: director.hookStyle || 'auto',
            title: `${state3d.collectionName || 'Vault'} • ${modeLabel}`,
            collection: state3d.collectionName || 'All Vault'
        });
        try {
            const res = await fetch(`/api/tools/convert-reel-mp4?${convertQs.toString()}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/octet-stream' },
                body: director.lastBlob
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.error || `Server error (${res.status})`);
            }
            const mb = (Number(data.sizeBytes || 0) / (1024 * 1024)).toFixed(2);
            const dimLabel = (data.width && data.height) ? `${data.width}×${data.height} · ` : '';
            const audBadge = data.hasAudio ? '🔊 Stereo AAC' : '🔇 Video Only';
            if (statusEl) {
                statusEl.innerHTML = `✅ Ready! <strong>${escapeHtml3d(data.filename)}</strong> (${dimLabel}${fps}fps CFR · ${audBadge} · ${mb} MB) — Saved in <code>downloads/studio/</code>`;
            }
            if (typeof window.refreshReelStudioCountBadge === 'function') {
                window.refreshReelStudioCountBadge();
            }
            const a = document.createElement('a');
            a.href = data.downloadUrl;
            a.download = data.filename;
            document.body.appendChild(a);
            a.click();
            a.remove();
        } catch (err) {
            if (statusEl) {
                statusEl.textContent = `❌ MP4 conversion error: ${err.message} (You can still download the instant WebM!)`;
            }
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.textContent = '⬇️ Export Instagram MP4 (H.264 9:16)';
            }
        }
    }

    function startRenderLoop() {
        if (state3d.running) return;
        const canvas = getEl('space3dCanvas');
        if (!canvas) return;
        let ctx = null;
        try { ctx = canvas.getContext('2d'); } catch (_) { ctx = null; }
        if (!ctx) return; // JSDOM safe guard
        state3d.ctx = ctx;
        state3d.running = true;
        state3d.lastFrameTime = performance.now ? performance.now() : Date.now();
        resizeCanvas();
        if (typeof requestAnimationFrame === 'function') {
            state3d.rafId = requestAnimationFrame(renderFrame);
        }
    }

    function pauseSpace3DLoop() {
        if (director.active) {
            stopDirectorSession(false);
        }
        closeDirectorPanel();
        closeRecResultModal();
        state3d.running = false;
        if (state3d.modalPauseTimer) {
            clearTimeout(state3d.modalPauseTimer);
            state3d.modalPauseTimer = null;
        }
        if (state3d.rafId && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(state3d.rafId);
        }
        state3d.rafId = null;
        state3d.keysHeld.clear();
        state3d.dpadThrust = { x: 0, y: 0, z: 0 };
        hideHoverCard();

        if (typeof document !== 'undefined') {
            document.body.classList.remove('space3d-immersive-fs');
            if (document.fullscreenElement && document.exitFullscreen) {
                document.exitFullscreen().catch(() => {});
            }
            const fsBtn = getEl('space3dFullscreenBtn');
            if (fsBtn) {
                fsBtn.textContent = '⛶ Full';
                fsBtn.classList.remove('active');
            }
        }
    }

    function resizeCanvas() {
        const stage = getEl('space3dStage');
        const canvas = getEl('space3dCanvas');
        if (!stage || !canvas) return;
        const rect = stage.getBoundingClientRect ? stage.getBoundingClientRect() : { width: 1100, height: 640 };
        const w = Math.max(320, Math.round(rect.width || 1100));
        const h = Math.max(320, Math.round(rect.height || 640));
        const { dpr } = getPerfConfig();
        state3d.width = w;
        state3d.height = h;
        state3d.dpr = dpr;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        rebuildBackgroundCanvas();
    }

    // ------------------------------------------------------------------------
    // Interactions (Drag, Wheel Zoom, Click-to-Watch, Fullscreen, Settings)
    // ------------------------------------------------------------------------
    function stageToMonitorCoords(sx, sy) {
        const mr = director.monitorRect;
        if (!mr || mr.w <= 0 || mr.h <= 0) return { x: sx, y: sy };
        return {
            x: ((sx - mr.x) / mr.w) * mr.recW,
            y: ((sy - mr.y) / mr.h) * mr.recH
        };
    }

    function hitTestScreen(sx, sy) {
        const pt = (director.active && director.mode === 'manual_cine') ? stageToMonitorCoords(sx, sy) : { x: sx, y: sy };
        const hits = state3d.projectedHitList || [];
        const isCardStyle = state3d.nodeStyle === 'card';
        for (let i = 0; i < hits.length; i++) {
            const p = hits[i];
            const dx = pt.x - p.sx;
            const dy = pt.y - p.sy;
            if (isCardStyle) {
                if (Math.abs(dx) <= p.hw * 1.05 && Math.abs(dy) <= p.hh * 1.05) {
                    return p;
                }
            } else {
                const hitR = p.sr * 1.06;
                if (dx * dx + dy * dy <= hitR * hitR) {
                    return p;
                }
            }
        }
        return null;
    }

    function flyToNode(node) {
        if (!node) return;
        const now = performance.now ? performance.now() : Date.now();
        node.highlightUntil = now + 1800;
        const offsetZ = state3d.nodeStyle === 'card' ? 430 : 340;
        state3d.targetX = node.baseX;
        state3d.targetY = node.baseY;
        state3d.targetZ = node.baseZ - offsetZ;
        state3d.targetYaw = 0;
        state3d.targetPitch = 0;
        clampCameraTargets();
    }

    function flyToRandomNode() {
        if (!state3d.nodes || state3d.nodes.length === 0) return;
        const idx = Math.floor(Math.random() * state3d.nodes.length);
        flyToNode(state3d.nodes[idx]);
    }

    function handleNodeClick(node) {
        if (!node) return;
        if (director.active && director.mode === 'manual_cine') {
            if (director.manualHeroNode) {
                director.manualHeroClosing = true;
                return;
            }
            director.manualHeroNode = node;
            director.manualHeroClosing = false;
            director.manualHeroExpand = 0;
            director.manualHeroStartMs = performance.now ? performance.now() : Date.now();
            preloadNodeMedia(node, true).then(() => {
                if (director.active && director.manualHeroNode === node && !director.manualHeroClosing) {
                    activateHeroPlayback(node);
                }
            }).catch(() => {});
            return;
        }
        if (director.active) return;
        if (node.kind === 'collection' && node.collection) {
            state3d.warp = {
                start: performance.now ? performance.now() : Date.now(),
                duration: 360,
                fromX: state3d.camX,
                fromY: state3d.camY,
                fromZ: state3d.camZ,
                toX: node.baseX * 0.9,
                toY: node.baseY * 0.9,
                toZ: node.baseZ - 260,
                collection: node.collection
            };
        } else if (node.kind === 'item' && node.item) {
            if (typeof window.openModal === 'function') {
                window.openModal(node.item, state3d.currentItems);
            }
        }
    }

    function closeSettingsPanel() {
        const panel = getEl('space3dSettingsPanel');
        const btn = getEl('space3dSettingsBtn');
        if (panel) panel.classList.add('hidden');
        if (btn) btn.classList.remove('active');
    }

    function bindCanvasEvents(canvas) {
        if (!canvas || canvas.dataset.space3dBound === '1') return;
        canvas.dataset.space3dBound = '1';

        canvas.addEventListener('contextmenu', (e) => e.preventDefault());

        canvas.addEventListener('pointerdown', (e) => {
            closeSettingsPanel();
            closeDirectorPanel();
            if (e.pointerType === 'touch') return;
            state3d.dragging = true;
            state3d.dragButton = e.button;
            const useAlternate = (e.button === 2 || e.shiftKey);
            state3d.dragAction = state3d.dragMode === 'glide'
                ? (useAlternate ? 'orbit' : 'glide')
                : (useAlternate ? 'glide' : 'orbit');
            state3d.dragStartX = e.clientX;
            state3d.dragStartY = e.clientY;
            state3d.lastPointerX = e.clientX;
            state3d.lastPointerY = e.clientY;
            state3d.pointerMovedDist = 0;
            if (canvas.setPointerCapture) {
                try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
            }
        });

        canvas.addEventListener('pointermove', (e) => {
            if (e.pointerType === 'touch') return;
            const rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, top: 0 };
            state3d.mouseX = e.clientX - rect.left;
            state3d.mouseY = e.clientY - rect.top;

            if (!state3d.dragging) return;
            const dx = e.clientX - state3d.lastPointerX;
            const dy = e.clientY - state3d.lastPointerY;
            state3d.lastPointerX = e.clientX;
            state3d.lastPointerY = e.clientY;
            state3d.pointerMovedDist += Math.hypot(dx, dy);

            const spd = state3d.settings.moveSpeed || 1.0;
            if (state3d.dragAction === 'orbit') {
                state3d.targetYaw -= dx * 0.0052;
                state3d.targetPitch = Math.max(-1.25, Math.min(1.25, state3d.targetPitch - dy * 0.0052));
            } else {
                const camDist = Math.hypot(state3d.camX, state3d.camY, state3d.camZ);
                const panScale = Math.max(1.15, Math.min(4.2, camDist / 680)) * spd;
                const cosY = Math.cos(state3d.yaw);
                const sinY = Math.sin(state3d.yaw);
                const cosP = Math.cos(state3d.pitch);
                const sinP = Math.sin(state3d.pitch);
                state3d.targetX -= (dx * cosY - dy * sinY * sinP) * panScale;
                state3d.targetY -= dy * cosP * panScale;
                state3d.targetZ -= (-dx * sinY - dy * cosY * sinP) * panScale;
                clampCameraTargets();
            }
        });

        const endPointerDrag = (e) => {
            if (!state3d.dragging) return;
            state3d.dragging = false;
            if (state3d.pointerMovedDist < 6 && e.button === 0) {
                if (director.active && director.mode === 'manual_cine' && director.manualHeroNode) {
                    director.manualHeroClosing = true;
                    return;
                }
                const rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, top: 0 };
                const hit = hitTestScreen(e.clientX - rect.left, e.clientY - rect.top);
                if (hit) handleNodeClick(hit.node);
            }
        };

        canvas.addEventListener('pointerup', endPointerDrag);
        canvas.addEventListener('pointercancel', () => { state3d.dragging = false; });
        canvas.addEventListener('mouseleave', () => {
            state3d.mouseX = -9999;
            state3d.mouseY = -9999;
            hideHoverCard();
        });

        canvas.addEventListener('dblclick', (e) => {
            const rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, top: 0 };
            const hit = hitTestScreen(e.clientX - rect.left, e.clientY - rect.top);
            if (hit && hit.node) flyToNode(hit.node);
        });

        canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            const spd = state3d.settings.moveSpeed || 1.0;
            const step = -Math.sign(e.deltaY) * Math.min(340, Math.max(95, Math.abs(e.deltaY) * 1.5)) * spd;
            const cosY = Math.cos(state3d.yaw);
            const sinY = Math.sin(state3d.yaw);
            const cosP = Math.cos(state3d.pitch);
            const sinP = Math.sin(state3d.pitch);
            state3d.targetX += step * sinY * cosP;
            state3d.targetY += step * sinP;
            state3d.targetZ += step * cosY * cosP;
            clampCameraTargets();
        }, { passive: false });

        canvas.addEventListener('touchstart', (e) => {
            closeSettingsPanel();
            if (e.touches.length === 1) {
                state3d.dragging = true;
                state3d.lastPointerX = e.touches[0].clientX;
                state3d.lastPointerY = e.touches[0].clientY;
                state3d.pointerMovedDist = 0;
            } else if (e.touches.length === 2) {
                state3d.dragging = false;
                state3d.pinchDist = Math.hypot(
                    e.touches[0].clientX - e.touches[1].clientX,
                    e.touches[0].clientY - e.touches[1].clientY
                );
            }
        }, { passive: true });

        canvas.addEventListener('touchmove', (e) => {
            if (e.touches.length === 1 && state3d.dragging) {
                const dx = e.touches[0].clientX - state3d.lastPointerX;
                const dy = e.touches[0].clientY - state3d.lastPointerY;
                state3d.lastPointerX = e.touches[0].clientX;
                state3d.lastPointerY = e.touches[0].clientY;
                state3d.pointerMovedDist += Math.hypot(dx, dy);
                if (state3d.dragMode === 'orbit') {
                    state3d.targetYaw -= dx * 0.006;
                    state3d.targetPitch = Math.max(-1.25, Math.min(1.25, state3d.targetPitch - dy * 0.006));
                } else {
                    const camDist = Math.hypot(state3d.camX, state3d.camY, state3d.camZ);
                    const panScale = Math.max(1.15, Math.min(4.2, camDist / 650)) * (state3d.settings.moveSpeed || 1.0);
                    const cosY = Math.cos(state3d.yaw);
                    const sinY = Math.sin(state3d.yaw);
                    const cosP = Math.cos(state3d.pitch);
                    const sinP = Math.sin(state3d.pitch);
                    state3d.targetX -= (dx * cosY - dy * sinY * sinP) * panScale;
                    state3d.targetY -= dy * cosP * panScale;
                    state3d.targetZ -= (-dx * sinY - dy * cosY * sinP) * panScale;
                    clampCameraTargets();
                }
            } else if (e.touches.length === 2) {
                const dist = Math.hypot(
                    e.touches[0].clientX - e.touches[1].clientX,
                    e.touches[0].clientY - e.touches[1].clientY
                );
                const delta = (dist - (state3d.pinchDist || dist)) * 3.2;
                state3d.pinchDist = dist;
                const cosY = Math.cos(state3d.yaw);
                const sinY = Math.sin(state3d.yaw);
                const cosP = Math.cos(state3d.pitch);
                const sinP = Math.sin(state3d.pitch);
                state3d.targetX += delta * sinY * cosP;
                state3d.targetY += delta * sinP;
                state3d.targetZ += delta * cosY * cosP;
                clampCameraTargets();
            }
        }, { passive: true });

        canvas.addEventListener('touchend', (e) => {
            if (state3d.dragging && state3d.pointerMovedDist < 10 && e.changedTouches.length > 0) {
                const rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, top: 0 };
                const t = e.changedTouches[0];
                const hit = hitTestScreen(t.clientX - rect.left, t.clientY - rect.top);
                if (hit) handleNodeClick(hit.node);
            }
            state3d.dragging = false;
            state3d.pinchDist = 0;
        });
    }

    function bindHoldButton(btnId, vec) {
        const btn = getEl(btnId);
        if (!btn || btn.dataset.bound === '1') return;
        btn.dataset.bound = '1';
        const start = (e) => {
            e.preventDefault();
            const spd = state3d.settings.moveSpeed || 1.0;
            state3d.dpadThrust = { ...vec };
            const cosY = Math.cos(state3d.yaw);
            const sinY = Math.sin(state3d.yaw);
            const cosP = Math.cos(state3d.pitch);
            const sinP = Math.sin(state3d.pitch);
            state3d.targetX += (vec.x * 115 * cosY - vec.y * 115 * sinY * sinP + vec.z * 130 * sinY * cosP) * spd;
            state3d.targetY += (vec.y * 115 * cosP + vec.z * 130 * sinP) * spd;
            state3d.targetZ += (-vec.x * 115 * sinY - vec.y * 115 * cosY * sinP + vec.z * 130 * cosY * cosP) * spd;
            clampCameraTargets();
        };
        const stop = () => {
            state3d.dpadThrust = { x: 0, y: 0, z: 0 };
        };
        btn.addEventListener('pointerdown', start);
        btn.addEventListener('pointerup', stop);
        btn.addEventListener('pointerleave', stop);
        btn.addEventListener('pointercancel', stop);
    }

    function bindSettingsControls() {
        const panel = getEl('space3dSettingsPanel');
        const btn = getEl('space3dSettingsBtn');
        btn?.addEventListener('click', (e) => {
            e.stopPropagation();
            if (!panel) return;
            const willOpen = panel.classList.contains('hidden');
            panel.classList.toggle('hidden', !willOpen);
            btn.classList.toggle('active', willOpen);
        });
        getEl('space3dSettingsClose')?.addEventListener('click', () => closeSettingsPanel());

        getEl('space3dSetHoverVideo')?.addEventListener('change', (e) => {
            state3d.settings.hoverVideoPreview = Boolean(e.target.checked);
            if (!state3d.settings.hoverVideoPreview) clearHoverVideo();
            saveSettings();
        });
        getEl('space3dSetHoverInfo')?.addEventListener('change', (e) => {
            state3d.settings.showHoverInfo = Boolean(e.target.checked);
            if (!state3d.settings.showHoverInfo) hideHoverCard();
            saveSettings();
        });
        getEl('space3dSetShowLabels')?.addEventListener('change', (e) => {
            state3d.settings.showLabels = Boolean(e.target.checked);
            saveSettings();
        });
        getEl('space3dSetShowSpaceFx')?.addEventListener('change', (e) => {
            state3d.settings.showSpaceFx = Boolean(e.target.checked);
            saveSettings();
        });

        getEl('space3dSetCardScale')?.addEventListener('input', (e) => {
            state3d.settings.cardScale = Math.max(0.65, Math.min(1.65, Number(e.target.value) || 1.0));
            const lbl = getEl('space3dValCardScale');
            if (lbl) lbl.textContent = `${state3d.settings.cardScale.toFixed(2)}x`;
            const sBtn = getEl('space3dSizeBtn');
            if (sBtn) sBtn.textContent = `📐 Size: ${getSizeLabelForScale(state3d.settings.cardScale)}`;
            saveSettings();
        });
        getEl('space3dSetAspect')?.addEventListener('change', (e) => {
            const v = e.target.value;
            state3d.settings.cardAspect = ['9:16', '4:5', '1:1'].includes(v) ? v : '9:16';
            assignNodePositions(state3d.nodes, state3d.layout);
            updateHudBar(true);
            saveSettings();
        });
        getEl('space3dSetSpacing')?.addEventListener('input', (e) => {
            state3d.settings.spacing = Math.max(0.65, Math.min(1.65, Number(e.target.value) || 1.0));
            const lbl = getEl('space3dValSpacing');
            if (lbl) lbl.textContent = `${state3d.settings.spacing.toFixed(2)}x`;
            assignNodePositions(state3d.nodes, state3d.layout);
            saveSettings();
        });
        getEl('space3dSetSpeed')?.addEventListener('input', (e) => {
            state3d.settings.moveSpeed = Math.max(0.5, Math.min(2.0, Number(e.target.value) || 1.0));
            const lbl = getEl('space3dValSpeed');
            if (lbl) lbl.textContent = `${state3d.settings.moveSpeed.toFixed(1)}x`;
            saveSettings();
        });
        getEl('space3dSetPerfMode')?.addEventListener('change', (e) => {
            const val = e.target.value;
            state3d.settings.perfMode = PERF_PRESETS[val] ? val : 'smooth';
            resizeCanvas();
            updateHudBar(true);
            saveSettings();
        });
    }

    function updateDirectorEstimateStatus() {
        const statusEl = getEl('space3dRecStatusText');
        if (!statusEl) return;
        const cfg = readDirectorFormConfig();
        const modeName = MODE_LABELS[cfg.mode] || cfg.mode;
        if (cfg.mode === 'manual_cine') {
            statusEl.textContent = `${modeName} · Records live at ${getQualityConfig(cfg.quality).label} until you click Stop.`;
            return;
        }
        const pm = getIntroPaceMult(cfg.introPace);
        const introSec = Math.round((cfg.mode === 'showcase' ? 13.5 : (cfg.mode === 'top3_countdown' ? 6.5 : 8.5)) * pm);
        const playLabel = cfg.playMode === 'full_video' ? 'Full Video to End'
            : (cfg.playMode === 'photo_6' ? '6s' : cfg.playMode.replace('cap_', 'Max ') + 's');
        const hookName = cfg.hook === 'random' ? 'Random Hook' : (HOOK_LABELS[cfg.hook] || cfg.hook);
        statusEl.textContent = `${modeName} · ${hookName} · ~${introSec}s 3D Intro + ${playLabel} (${getQualityConfig(cfg.quality).label})`;
    }

    function applyCreatorPreset(presetKey) {
        const p = CREATOR_PRESETS[presetKey];
        if (!p) return;
        const setVal = (id, v) => { const el = getEl(id); if (el && v != null) el.value = v; };
        const setChk = (id, v) => { const el = getEl(id); if (el && v != null) el.checked = Boolean(v); };

        const modeGrid = getEl('space3dRecModeGrid');
        if (modeGrid) {
            modeGrid.querySelectorAll('.space3d-rec-mode-card').forEach(c => {
                c.classList.toggle('active', c.dataset.recMode === p.mode);
            });
        }
        director.mode = p.mode;
        setVal('space3dRecRole', p.role);
        setVal('space3dRecLens', p.lens);
        setVal('space3dRecHook', p.hook);
        setVal('space3dRecGrade', p.grade);
        setVal('space3dRecSfx', p.sfxMode);
        setVal('space3dRecOutro', p.outro);
        setVal('space3dRecTextStyle', p.textStyle);
        setVal('space3dRecTextAnim', p.textAnim);
        setVal('space3dRecTextPos', p.textPos);
        setVal('space3dRecTextTiming', p.textTiming);
        setVal('space3dRecHookText', p.hookText);
        setVal('space3dRecSubText', p.subText);
        setChk('space3dRecProgressBar', p.progressBar);
        setChk('space3dRecCinemaFx', p.cinemaFx);
        updateDirectorEstimateStatus();
    }

    function bindDirectorControls() {
        const panel = getEl('space3dDirectorPanel');
        const btn = getEl('space3dRecordBtn');

        btn?.addEventListener('click', (e) => {
            e.stopPropagation();
            if (director.active) {
                stopDirectorSession(true);
                return;
            }
            if (!panel) return;
            closeSettingsPanel();
            const willOpen = panel.classList.contains('hidden');
            panel.classList.toggle('hidden', !willOpen);
            btn.classList.toggle('active', willOpen);
            if (willOpen) updateDirectorEstimateStatus();
        });

        getEl('space3dDirectorClose')?.addEventListener('click', () => closeDirectorPanel());

        const tabsWrap = getEl('space3dRecTabs');
        if (tabsWrap) {
            tabsWrap.querySelectorAll('.space3d-rec-tab').forEach(tabBtn => {
                tabBtn.addEventListener('click', () => {
                    const target = tabBtn.dataset.recTab || 'director';
                    tabsWrap.querySelectorAll('.space3d-rec-tab').forEach(b => b.classList.remove('active'));
                    tabBtn.classList.add('active');
                    ['director', 'text', 'export'].forEach(k => {
                        getEl(`space3dRecTab_${k}`)?.classList.toggle('hidden', k !== target);
                    });
                });
            });
        }

        const quickPresets = getEl('space3dRecQuickPresets');
        if (quickPresets) {
            quickPresets.querySelectorAll('[data-preset]').forEach(pBtn => {
                pBtn.addEventListener('click', () => {
                    applyCreatorPreset(pBtn.dataset.preset);
                    const statusEl = getEl('space3dRecStatusText');
                    if (statusEl) statusEl.textContent = `✨ Loaded preset: ${pBtn.textContent} — click Watch Demo!`;
                });
            });
        }

        const modeGrid = getEl('space3dRecModeGrid');
        if (modeGrid) {
            modeGrid.querySelectorAll('.space3d-rec-mode-card').forEach(card => {
                card.addEventListener('click', () => {
                    modeGrid.querySelectorAll('.space3d-rec-mode-card').forEach(c => c.classList.remove('active'));
                    card.classList.add('active');
                    director.mode = card.dataset.recMode || 'roulette';
                    updateDirectorEstimateStatus();
                });
            });
        }

        ['space3dRecHook', 'space3dRecRole', 'space3dRecLens', 'space3dRecTarget', 'space3dRecIntroPace', 'space3dRecPlayMode', 'space3dRecSfx', 'space3dRecGrade', 'space3dRecOutro', 'space3dRecQuality'].forEach(id => {
            getEl(id)?.addEventListener('change', () => updateDirectorEstimateStatus());
        });

        const presetsWrap = getEl('space3dRecHookPresets');
        if (presetsWrap) {
            presetsWrap.querySelectorAll('[data-hook-text]').forEach(chip => {
                chip.addEventListener('click', () => {
                    const inp = getEl('space3dRecHookText');
                    if (inp) {
                        inp.value = chip.dataset.hookText || '';
                        director.hookText = inp.value;
                    }
                });
            });
        }

        getEl('space3dRecDemoBtn')?.addEventListener('click', () => startDirectorSession(false, { reuseBlueprint: false }));
        getEl('space3dRecStartBtn')?.addEventListener('click', () => startDirectorSession(true, { reuseBlueprint: false }));

        getEl('space3dRecRerollBtn')?.addEventListener('click', () => startDirectorSession(false, { reuseBlueprint: false }));
        getEl('space3dRecGoLiveBtn')?.addEventListener('click', () => startDirectorSession(true, { reuseBlueprint: true }));
        getEl('space3dRecStopBtn')?.addEventListener('click', () => stopDirectorSession(true));

        getEl('space3dRecResultClose')?.addEventListener('click', () => closeRecResultModal());
        getEl('space3dRecDownloadWebmBtn')?.addEventListener('click', () => downloadRecordedWebm());
        getEl('space3dRecExportMp4Btn')?.addEventListener('click', () => exportRecordedMp4());
        getEl('space3dRecNewTakeBtn')?.addEventListener('click', () => {
            closeRecResultModal();
            const dp = getEl('space3dDirectorPanel');
            const rb = getEl('space3dRecordBtn');
            if (dp) dp.classList.remove('hidden');
            if (rb) rb.classList.add('active');
            updateDirectorEstimateStatus();
        });
    }

    function syncFullscreenButton() {
        const isFs = Boolean(document.fullscreenElement) || document.body.classList.contains('space3d-immersive-fs');
        const fsBtn = getEl('space3dFullscreenBtn');
        if (fsBtn) {
            fsBtn.textContent = isFs ? '✕ Exit Full' : '⛶ Full';
            fsBtn.classList.toggle('active', isFs);
        }
    }

    function bindHudControls() {
        const view = getEl('space3dView');
        if (!view || view.dataset.controlsBound === '1') return;
        view.dataset.controlsBound = '1';

        getEl('space3dBackGalaxyBtn')?.addEventListener('click', () => loadGalaxyMode());

        getEl('space3dCollectionSelect')?.addEventListener('change', (e) => {
            const val = e.target.value;
            if (!val || val === '__galaxy__') {
                loadGalaxyMode();
            } else {
                loadCollectionSpace(val, null, 1);
            }
        });

        getEl('space3dTypeSelect')?.addEventListener('change', (e) => {
            state3d.typeFilter = e.target.value || 'all';
            if (state3d.mode === 'collection') {
                loadCollectionSpace(state3d.collectionId, state3d.collectionName, 1);
            }
        });

        getEl('space3dLimitSelect')?.addEventListener('change', (e) => {
            const rawVal = e.target.value;
            state3d.limit = rawVal === 'all' ? 'all' : Math.max(40, Math.min(2000, Number(rawVal) || 180));
            if (state3d.mode === 'collection') {
                loadCollectionSpace(state3d.collectionId, state3d.collectionName, 1);
            }
        });

        getEl('space3dPrevPageBtn')?.addEventListener('click', () => {
            if (state3d.mode === 'collection' && state3d.page > 1) {
                loadCollectionSpace(state3d.collectionId, state3d.collectionName, state3d.page - 1);
            }
        });

        getEl('space3dNextPageBtn')?.addEventListener('click', () => {
            if (state3d.mode === 'collection' && state3d.page < state3d.totalPages) {
                loadCollectionSpace(state3d.collectionId, state3d.collectionName, state3d.page + 1);
            }
        });

        getEl('space3dPageSelect')?.addEventListener('change', (e) => {
            const nextPage = Math.max(1, parseInt(e.target.value, 10) || 1);
            if (state3d.mode === 'collection') {
                loadCollectionSpace(state3d.collectionId, state3d.collectionName, nextPage);
            }
        });

        getEl('space3dSearchInput')?.addEventListener('input', (e) => {
            state3d.searchQuery = e.target.value || '';
            applySearchFilterAndLayout(false);
        });

        const layoutGroup = getEl('space3dLayoutGroup');
        if (layoutGroup) {
            layoutGroup.querySelectorAll('[data-layout]').forEach(btn => {
                btn.addEventListener('click', () => {
                    layoutGroup.querySelectorAll('[data-layout]').forEach(b => b.classList.remove('active'));
                    btn.classList.add('active');
                    state3d.layout = btn.dataset.layout || 'planets';
                    assignNodePositions(state3d.nodes, state3d.layout);
                    resetCamera(false);
                    updateSceneTitle();
                    updateHudBar(true);
                });
            });
        }

        const styleBtn = getEl('space3dStyleToggle');
        styleBtn?.addEventListener('click', () => {
            state3d.userPinnedStyle = true;
            state3d.nodeStyle = state3d.nodeStyle === 'orb' ? 'card' : 'orb';
            syncStyleToggleUI();
            assignNodePositions(state3d.nodes, state3d.layout);
            updateHudBar(true);
        });

        getEl('space3dSizeBtn')?.addEventListener('click', () => {
            const curLabel = getSizeLabelForScale(state3d.settings.cardScale);
            const curIdx = SIZE_STEPS.findIndex(s => s.label === curLabel);
            const next = SIZE_STEPS[(curIdx + 1) % SIZE_STEPS.length];
            state3d.settings.cardScale = next.scale;
            syncSettingsUI();
            saveSettings();
        });

        const dragBtn = getEl('space3dDragToggle');
        dragBtn?.addEventListener('click', () => {
            state3d.dragMode = state3d.dragMode === 'glide' ? 'orbit' : 'glide';
            dragBtn.textContent = state3d.dragMode === 'glide' ? '✋ Move Space' : '🔄 3D Orbit';
            updateHudBar(true);
        });

        const driftBtn = getEl('space3dDriftBtn');
        driftBtn?.addEventListener('click', () => {
            state3d.autoDrift = !state3d.autoDrift;
            driftBtn.classList.toggle('active', state3d.autoDrift);
            driftBtn.textContent = state3d.autoDrift ? '✨ Drift: ON' : '✨ Drift: OFF';
        });

        getEl('space3dRandomBtn')?.addEventListener('click', () => flyToRandomNode());
        getEl('space3dResetBtn')?.addEventListener('click', () => resetCamera(false));
        getEl('space3dResetCam')?.addEventListener('click', () => resetCamera(false));

        // Immersive Fullscreen: fullscreen document.documentElement so #contentModal stays ON TOP of 3D Space
        const fsBtn = getEl('space3dFullscreenBtn');
        fsBtn?.addEventListener('click', () => {
            const isFs = Boolean(document.fullscreenElement) || document.body.classList.contains('space3d-immersive-fs');
            if (isFs) {
                document.body.classList.remove('space3d-immersive-fs');
                if (document.fullscreenElement && document.exitFullscreen) {
                    document.exitFullscreen().catch(() => {});
                }
            } else {
                document.body.classList.add('space3d-immersive-fs');
                const root = document.documentElement;
                if (root && root.requestFullscreen) {
                    root.requestFullscreen().catch(() => {});
                }
            }
            syncFullscreenButton();
            setTimeout(resizeCanvas, 60);
        });

        bindSettingsControls();
        bindDirectorControls();
        bindHoldButton('space3dNavUp', { x: 0, y: -1, z: 0 });
        bindHoldButton('space3dNavDown', { x: 0, y: 1, z: 0 });
        bindHoldButton('space3dNavLeft', { x: -1, y: 0, z: 0 });
        bindHoldButton('space3dNavRight', { x: 1, y: 0, z: 0 });
        bindHoldButton('space3dZoomIn', { x: 0, y: 0, z: 1 });
        bindHoldButton('space3dZoomOut', { x: 0, y: 0, z: -1 });

        if (!window.__SPACE3D_KEY_BOUND) {
            window.__SPACE3D_KEY_BOUND = true;
            window.addEventListener('keydown', (e) => {
                if (window.state?.currentView !== 'space3d') return;
                const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
                if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
                const contentModal = getEl('contentModal');
                if (contentModal && !contentModal.classList.contains('hidden')) return;

                if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
                    e.preventDefault();
                }
                if (e.code === 'Escape') {
                    closeSettingsPanel();
                    closeDirectorPanel();
                    if (director.active && director.mode === 'manual_cine' && director.manualHeroNode) {
                        director.manualHeroClosing = true;
                    } else if (director.active && !director.isRecording) {
                        stopDirectorSession(false);
                    }
                    return;
                }
                if (e.code === 'KeyR') {
                    resetCamera(false);
                    return;
                }
                if (e.code === 'Space') {
                    getEl('space3dDriftBtn')?.click();
                    return;
                }
                state3d.keysHeld.add(e.code);
            });

            window.addEventListener('keyup', (e) => {
                state3d.keysHeld.delete(e.code);
            });
        }
    }

    function initSpace3DView() {
        loadSettings();
        syncSettingsUI();
        initStars();
        ensureSphereShadeSprite();
        bindHudControls();

        const canvas = getEl('space3dCanvas');
        const stage = getEl('space3dStage');
        bindCanvasEvents(canvas);

        if (stage && !state3d.resizeObserver && typeof ResizeObserver === 'function') {
            state3d.resizeObserver = new ResizeObserver(() => resizeCanvas());
            state3d.resizeObserver.observe(stage);
        }
        if (!window.__SPACE3D_RESIZE_BOUND) {
            window.__SPACE3D_RESIZE_BOUND = true;
            window.addEventListener('resize', resizeCanvas);
            document.addEventListener('fullscreenchange', () => {
                if (window.state?.currentView === 'space3d') {
                    document.body.classList.toggle('space3d-immersive-fs', Boolean(document.fullscreenElement));
                } else {
                    document.body.classList.remove('space3d-immersive-fs');
                }
                syncFullscreenButton();
                setTimeout(resizeCanvas, 60);
            });
        }

        resizeCanvas();
        startRenderLoop();

        if (!state3d.initialized) {
            state3d.initialized = true;
            loadGalaxyMode();
        }
    }

    window.initSpace3DView = initSpace3DView;
    window.pauseSpace3DLoop = pauseSpace3DLoop;
    window.openCollectionInSpace3D = openCollectionInSpace3D;
})();
