const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');

test('Syntax check: all 25 backend and frontend JS files parse cleanly', () => {
    const jsFiles = [
        'server.js',
        'aiLabService.js',
        'deepVideoAnalyzer.js',
        'embeddingEngine.js',
        'toolsHubService.js',
        'vaultProService.js',
        'aiSearchEngine.js',
        'localVisualColorEngine.js',
        'localNeuralSearch.js',
        'viralIntelligenceEngine.js',
        'creatorOsService.js',
        'localMediaAiService.js',
        'leadHunterService.js',
        'public/app.js',
        'public/ai-lab.js',
        'public/ai-lab-deep.js',
        'public/tools-hub.js',
        'public/space-3d.js',
        'public/reel-studio.js',
        'public/vault-pro.js',
        'public/ai-search-pro.js',
        'public/viral-intelligence.js',
        'public/creator-os.js',
        'public/local-media-ai.js',
        'public/lead-hunter.js'
    ];
    for (const rel of jsFiles) {
        const fullPath = path.join(ROOT, rel);
        assert.ok(fs.existsSync(fullPath), `Missing source file: ${rel}`);
        execFileSync(process.execPath, ['--check', fullPath], { stdio: 'pipe' });
        if (rel.startsWith('public/')) {
            new vm.Script(fs.readFileSync(fullPath, 'utf8'), { filename: rel });
        }
    }
});

test('Browser boot check: frontend scripts evaluate cleanly in JSDOM and hide splash screen', async () => {
    const { JSDOM } = require('jsdom');
    const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
    const dom = new JSDOM(html, { url: 'http://localhost:3000/', runScripts: 'outside-only' });
    const win = dom.window;
    const errors = [];
    win.addEventListener('error', (e) => errors.push(e.error?.message || e.message));
    win.fetch = async (url) => ({
        ok: true,
        status: 200,
        json: async () => ({
            connected: true,
            contentCount: 1,
            user: { username: 'test_user' },
            data: [],
            stats: {},
            collections: [],
            instagramCollections: [],
            smartCollections: [],
            analytics: {
                byType: {},
                engagement: {},
                bestPostingTimes: { hours: [], days: [] },
                hourlyDistribution: [],
                dayOfWeekDistribution: [],
                topHashtags: [],
                topAccounts: [],
                topCollections: [],
                topViralReels: [],
                savingTrend: [],
                aiRecommendations: []
            }
        }),
        text: async () => '{}'
    });
    win.matchMedia = () => ({ matches: false, addEventListener: () => {} });
    win.ResizeObserver = class { observe() {} disconnect() {} };
    win.IntersectionObserver = class { observe() {} disconnect() {} };

    try {
        for (const rel of ['public/app.js', 'public/ai-lab.js', 'public/ai-lab-deep.js', 'public/tools-hub.js', 'public/space-3d.js', 'public/reel-studio.js', 'public/vault-pro.js', 'public/ai-search-pro.js', 'public/viral-intelligence.js', 'public/creator-os.js', 'public/local-media-ai.js', 'public/lead-hunter.js']) {
            win.eval(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
        }
        win.document.dispatchEvent(new win.Event('DOMContentLoaded'));
        await new Promise((r) => setTimeout(r, 450));
        if (typeof win.switchView === 'function') {
            win.switchView('space3d');
            await new Promise((r) => setTimeout(r, 50));
            win.switchView('reelStudio');
            await new Promise((r) => setTimeout(r, 50));
            win.switchView('dashboard');
        }
        assert.deepEqual(errors, [], `Uncaught boot errors: ${errors.join('; ')}`);
        assert.equal(win.__UNLOCKT_BOOTED, true, 'Expected window.__UNLOCKT_BOOTED to be true');
        assert.equal(win.document.getElementById('loadingScreen')?.classList.contains('hidden'), true, 'Splash screen should hide after init');
    } finally {
        win.close();
    }
});

test('Static HTML integrity: zero duplicate IDs and all upgraded UI IDs exist', () => {
    const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
    const idCounts = new Map();
    for (const m of html.matchAll(/\bid="([^"]+)"/g)) {
        const id = m[1];
        idCounts.set(id, (idCounts.get(id) || 0) + 1);
    }
    const dups = [...idCounts.entries()].filter(([, c]) => c > 1);
    assert.deepEqual(dups, [], `Duplicate HTML IDs found: ${JSON.stringify(dups)}`);

    const requiredIds = [
        'topLiveSyncPill',
        'dashboardHealthStrip',
        'totalPosts',
        'totalReels',
        'totalCarousels',
        'totalCachedOffline',
        'filterKeyword',
        'cdSortSelect',
        'dmLiveVaultPanel',
        'shortcutsModal',
        'aiSearchCollectionSelect',
        'analyticsVaultHealth',
        'toolsPanel_health',
        'commandPaletteModal',
        'cmdPaletteInput',
        'cmdPaletteList',
        'topRandomReelBtn',
        'topReelStudioBtn',
        'space3dView',
        'space3dCanvas',
        'reelStudioView',
        'reelStudioCanvas',
        'analyticsViralOutliers',
        'analyticsTrendingAudio',
        'aiHookBankTabContent',
        'aiHookBankGrid',
        'ytDlpSaveToVaultCheck',
        'toolsProConnectorsStrip',
        'agencyProfileModal',
        'aiSearchSettingsDrawer',
        'aiSearchMinAccSlider',
        'aiSearchLangSelect',
        'aiSearchStyleSelect',
        'aiSearchIntelBar',
        'aiSearchMatchModeSelect',
        'aiLayerColor',
        'aiLayerNeural',
        'aiSetShowTermCoverage',
        'aiNeuralModelSelect',
        'analyticsNicheTree',
        'analyticsAudiencePsych',
        'analyticsAlgoSignals',
        'analyticsVisualDna',
        'analyticsSubTabs',
        'analyticsDurationSweetSpot',
        'analyticsForgottenGold',
        'analyticsCollectionOverlap',
        'analyticsCreatorDna',
        'analyticsDataIntegrity',
        'analyticsWeekdayHeatmap',
        'aiDecoderTabContent',
        'aiArchitectTabContent',
        'aiScorerTabContent',
        'aiBlueprintsCountBadge',
        'viDecoderReelFilter',
        'topCreatorOsBtn',
        'creatorOsView',
        'cosMoodboardViewport',
        'cosGalaxyCanvas',
        'cosPipelineKanban',
        'maiWaveformCanvas',
        'aiReverseImageBtn',
        'leadHunterView',
        'lhPoolTableBody',
        'lhRunBanner',
        'lhKpiPool',
        'lhExportBanner',
        'aiSearchAskVaultBtn',
        'leadsWorkspaceSwitcher',
        'rsTabStudioOs',
        'lhInspectModal',
        'lhPoolCardsGrid',
        'lhSessionsBar',
        'lhMediaPreviewModal'
    ];
    for (const id of requiredIds) {
        assert.ok(idCounts.has(id), `Expected upgraded HTML ID "${id}" in public/index.html`);
    }
});

test('Static JS integrity: no missing template onclick handlers or double-bound sidebar/reset listeners', () => {
    const feFiles = ['public/app.js', 'public/ai-lab.js', 'public/ai-lab-deep.js', 'public/tools-hub.js', 'public/space-3d.js', 'public/reel-studio.js', 'public/vault-pro.js', 'public/ai-search-pro.js', 'public/viral-intelligence.js', 'public/creator-os.js', 'public/local-media-ai.js', 'public/lead-hunter.js'];
    const allJs = feFiles.map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
    const appJs = fs.readFileSync(path.join(ROOT, 'public/app.js'), 'utf8');

    const ignored = new Set([
        'event', 'this', 'if', 'for', 'while', 'switch', 'return', 'window', 'document', 'navigator',
        'console', 'alert', 'confirm', 'setTimeout', 'clearTimeout', 'Number', 'String', 'Boolean',
        'parseInt', 'encodeURIComponent', 'trim', 'preventDefault', 'stopPropagation',
        'classList', 'add', 'remove', 'toggle', 'closest', 'focus', 'click', 'value',
        'toLowerCase', 'includes', 'push'
    ]);
    const missing = [];
    for (const m of allJs.matchAll(/on(?:click|change|input)="([a-zA-Z_$][\w$]*)\s*\(/g)) {
        const fn = m[1];
        if (ignored.has(fn)) continue;
        const re = new RegExp(`(?:function\\s+${fn}\\b|window\\.${fn}\\s*=|(?:const|let|var)\\s+${fn}\\s*=)`);
        if (!re.test(allJs)) missing.push(fn);
    }
    assert.deepEqual([...new Set(missing)], [], `Missing template handler functions: ${missing.join(', ')}`);

    const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
    const missingHtmlFns = [];
    for (const m of html.matchAll(/\bon(?:click|change|input|submit|keydown|keyup)="([^"]+)"/g)) {
        for (const fm of m[1].matchAll(/(?<![.\w$])([a-zA-Z_$][\w$]*)\s*\(/g)) {
            const fn = fm[1];
            if (ignored.has(fn)) continue;
            const re = new RegExp(`(?:function\\s+${fn}\\b|window\\.${fn}\\s*=|(?:const|let|var)\\s+${fn}\\s*=)`);
            if (!re.test(allJs)) missingHtmlFns.push(fn);
        }
    }
    assert.deepEqual([...new Set(missingHtmlFns)], [], `Missing HTML inline handler functions: ${missingHtmlFns.join(', ')}`);

    const sidebarBindings = (appJs.match(/sidebarToggleBtn\?\.addEventListener|getElementById\('sidebarToggleBtn'\)\?\.addEventListener/g) || []).length;
    assert.equal(sidebarBindings, 1, `Expected 1 sidebarToggleBtn listener, found ${sidebarBindings}`);

    const resetBindings = (appJs.match(/resetAllFiltersBtn.*addEventListener/g) || []).length;
    assert.equal(resetBindings, 0, `Expected 0 redundant resetAllFiltersBtn JS listeners, found ${resetBindings}`);

    const unsafeJsonOnclick = [];
    for (const rel of feFiles) {
        const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
        if (/onclick="[^"]*\$\{JSON\.stringify/.test(src)) {
            unsafeJsonOnclick.push(rel);
        }
    }
    assert.deepEqual(unsafeJsonOnclick, [], `Unsafe inline JSON.stringify inside double-quoted onclick attribute found in: ${unsafeJsonOnclick.join(', ')}`);
});

test('toolsHubService unit tests: bilingual sentiment, fuzzySearch, and engine status', () => {
    const toolsHub = require(path.join(ROOT, 'toolsHubService.js'));

    const enRes = toolsHub.analyzeSentiment('Amazing growth hack for viral engagement! Love this!');
    assert.ok(enRes.score > 0, 'Expected positive English score');
    assert.ok(enRes.hookPowerScore > 0, 'Expected hookPowerScore > 0');

    const hypeRes = toolsHub.analyzeSentiment('This luxury supercar edit is insane 🔥');
    assert.ok(hypeRes.score > 0, `Expected positive hype score for Reels slang, got ${hypeRes.score}`);
    assert.equal(hypeRes.tone, 'positive_inspirational');
    assert.ok(!hypeRes.negativeWords.includes('insane'), 'insane in Reels copy should not be flagged negative');

    const arRes = toolsHub.analyzeSentiment('اسرار النجاح في التسويق الرقمي! احصل على خصم حصري الآن 🔥');
    assert.equal(arRes.detectedLanguage, 'Arabic');
    assert.ok(arRes.score > 0, `Expected positive Arabic score, got ${arRes.score}`);
    assert.ok(arRes.hookPowerScore > 0, `Expected Arabic hookPowerScore > 0, got ${arRes.hookPowerScore}`);

    const emptyRes = toolsHub.analyzeSentiment('');
    assert.equal(emptyRes.score, 0);
    assert.equal(emptyRes.hookPowerScore, 0);

    const mockItems = [
        { id: '1', username: 'digital_marketing_pro', caption: 'Best marketing hooks', collectionIds: ['col_a'], hashtags: ['#marketing'] },
        { id: '2', username: 'chef_anna', caption: 'Pasta recipe 5 minutes', collectionIds: ['col_b'], hashtags: ['#food'] }
    ];
    const fuzzyAll = toolsHub.fuzzySearch(mockItems, 'marketng', 10);
    assert.equal(fuzzyAll.length, 1);
    assert.equal(fuzzyAll[0].id, '1');
    assert.ok(fuzzyAll[0].fuzzyScore >= 0 && fuzzyAll[0].fuzzyScore <= 100);

    const fuzzyScoped = toolsHub.fuzzySearch(mockItems, 'marketng', 10, 'col_b');
    assert.equal(fuzzyScoped.length, 0, 'Scoped fuzzy search should respect collectionId');

    const engines = toolsHub.getEnginesStatus();
    for (const k of ['lancedb', 'tesseract', 'fuse', 'colorthief', 'musicMetadata', 'sentiment', 'ffmpeg', 'geminiApi']) {
        assert.equal(typeof engines[k], 'boolean', `Engine flag ${k} must be boolean`);
    }
});

test('aiLabService and embeddingEngine unit tests: cached loaders and semantic ranking', () => {
    const aiLab = require(path.join(ROOT, 'aiLabService.js'));
    const embeddingEngine = require(path.join(ROOT, 'embeddingEngine.js'));

    const a1 = aiLab.loadAnalyses();
    const a2 = aiLab.loadAnalyses();
    assert.ok(a1 && typeof a1 === 'object' && !Array.isArray(a1));
    assert.strictEqual(a1, a2, 'Repeated loadAnalyses() calls should reuse cached object while mtime is unchanged');

    const r1 = aiLab.loadRemixes();
    const r2 = aiLab.loadRemixes();
    assert.ok(Array.isArray(r1));
    assert.strictEqual(r1, r2, 'Repeated loadRemixes() calls should reuse cached array while mtime is unchanged');

    const emptySearch = embeddingEngine.searchSemantic('', [{ id: 'x', caption: 'hello' }]);
    assert.deepEqual(emptySearch, []);

    const sampleItems = [
        { id: 'm1', username: 'brand_studio', caption: 'Fashion campaign commercial shoot behind the scenes', hashtags: ['#fashion'], collectionNames: ['brands'] },
        { id: 'm2', username: 'coding_daily', caption: 'JavaScript async await benchmark tutorial', hashtags: ['#js'], collectionNames: ['tech'] }
    ];
    const ranked = embeddingEngine.searchSemantic('fashion campaign shoot', sampleItems, 10);
    assert.ok(ranked.length >= 1, 'Semantic search should return at least 1 match on mock items');
    assert.equal(ranked[0].id, 'm1', 'Top ranked mock item should match fashion campaign');

    // Position invariance: prefixing a word must not scramble vector dimensions
    const v1 = embeddingEngine.vectorizeTextLocal('black luxury car');
    const v2 = embeddingEngine.vectorizeTextLocal('cinematic black luxury car');
    const posSim = embeddingEngine.cosineSimilarity(v1, v2);
    assert.ok(posSim > 0.65, `Expected position-invariant cosine similarity > 0.65, got ${posSim.toFixed(3)}`);

    // Word-boundary precision: "ai" must not substring-match "rained" / "main" / "said" / "wait"
    const falsePos = embeddingEngine.searchSemantic('ai', [{ id: 'fp1', username: 'test', caption: 'it rained main said wait' }], 5);
    assert.equal(falsePos.length, 0, 'Short token search "ai" should not substring-match inside other words');

    // Full-vault findSimilar: must work across local vault even when only target has a Gemini 3072d vector
    const simTargetId = '__sim_target__';
    const simCandId = '__sim_cand__';
    embeddingEngine.geminiEmbeddings.set(simTargetId, new Float32Array(3072).fill(0.01));
    const simRes = embeddingEngine.findSimilar(simTargetId, [
        { id: simTargetId, username: 'studio', caption: 'luxury dark perfume commercial bottle', collectionIds: ['c1'], collectionNames: ['Luxury'] },
        { id: simCandId, username: 'atelier', caption: 'luxury perfume bottle studio lighting', collectionIds: ['c1'], collectionNames: ['Luxury'] }
    ], 5);
    assert.ok(simRes.some(x => x.id === simCandId), 'findSimilar must bridge Gemini-embedded targets to full local vault');

    // Lexical profile cache: repeated calls must populate cache cleanly and return identical results
    const lexItems = [
        { id: '__lex_1__', username: 'car_club', caption: 'Midnight supercar tunnel run', collectionIds: ['cars'], collectionNames: ['Cars'], hashtags: ['#supercar'] },
        { id: '__lex_2__', username: 'car_daily', caption: 'Midnight supercar exhaust sound', collectionIds: ['cars'], collectionNames: ['Cars'], hashtags: ['#luxury'] }
    ];
    const rLex1 = embeddingEngine.searchSemantic('midnight supercar', lexItems, 5);
    const rLex2 = embeddingEngine.searchSemantic('midnight supercar', lexItems, 5);
    assert.equal(rLex1.length, rLex2.length);
    assert.equal(rLex1[0].id, rLex2[0].id);
    assert.ok(embeddingEngine.itemLexCache.has('__lex_1__'), 'Expected itemLexCache to cache lexical profile');

    embeddingEngine.geminiEmbeddings.delete(simTargetId);
    embeddingEngine.embeddings.delete(simTargetId);
    embeddingEngine.embeddings.delete(simCandId);
    embeddingEngine.itemLexCache.delete(simTargetId);
    embeddingEngine.itemLexCache.delete(simCandId);
    embeddingEngine.embeddings.delete('__lex_1__');
    embeddingEngine.embeddings.delete('__lex_2__');
    embeddingEngine.itemLexCache.delete('__lex_1__');
    embeddingEngine.itemLexCache.delete('__lex_2__');
});

test('FFmpeg 9:16 MP4 Master produces strict yuv420p H.264 with audio & normalized ColorThief palette', async () => {
    const toolsHub = require(path.join(ROOT, 'toolsHubService.js'));

    // 1. ColorThief normalization on any cached local thumbnail
    const thumbDir = path.join(ROOT, 'thumbnails');
    if (fs.existsSync(thumbDir)) {
        const firstThumb = fs.readdirSync(thumbDir).find(f => /\.(jpg|jpeg|png|webp)$/i.test(f));
        if (firstThumb) {
            const pal = await toolsHub.extractDominantColors(path.join(thumbDir, firstThumb));
            if (pal) {
                assert.ok(Array.isArray(pal.palette) && pal.palette.length > 0);
                for (const c of pal.palette) {
                    assert.ok(Array.isArray(c) && c.length === 3, `Expected [r,g,b] triple, got ${JSON.stringify(c)}`);
                    assert.ok(c.every(v => typeof v === 'number' && v >= 0 && v <= 255));
                }
                assert.ok(pal.paletteHex.every(h => /^#[0-9a-f]{6}$/i.test(h)));
            }
        }
    }

    // 2. End-to-End WebM -> H.264 9:16 Master MP4 via FFmpeg
    const tmpWebm = path.join(os.tmpdir(), `unlockt_e2e_test_${Date.now()}.webm`);
    let createdMp4Name = '';
    try {
        execFileSync('ffmpeg', [
            '-y',
            '-f', 'lavfi', '-i', 'testsrc2=size=360x640:rate=30:duration=1',
            '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1',
            '-c:v', 'libvpx', '-b:v', '400k',
            '-c:a', 'libopus', '-b:a', '64k',
            '-shortest', tmpWebm
        ], { stdio: 'pipe', timeout: 30000 });

        const webmBuf = fs.readFileSync(tmpWebm);
        const master = await toolsHub.convertWebmBufferToInstagramMp4(webmBuf, {
            stem: 'unit_test_master',
            fps: 30,
            section: 'reelstudio',
            formatId: 'unit_test',
            formatName: 'Unit Master Test'
        });
        createdMp4Name = master.filename;

        assert.ok(createdMp4Name.endsWith('_9x16.mp4'));
        assert.equal(master.videoCodec, 'h264');
        assert.equal(master.pixFmt, 'yuv420p', `Expected Instagram-standard yuv420p, got ${master.pixFmt}`);
        assert.equal(master.hasAudio, true);
        assert.equal(master.width % 2, 0);
        assert.equal(master.height % 2, 0);

        const outPath = path.join(toolsHub.STUDIO_OUTPUT_DIR, createdMp4Name);
        const probeJson = execFileSync('ffprobe', [
            '-v', 'error',
            '-show_entries', 'stream=codec_name,codec_type,pix_fmt,width,height',
            '-of', 'json',
            outPath
        ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
        const parsed = JSON.parse(probeJson);
        const vStream = (parsed.streams || []).find(s => s.codec_type === 'video');
        assert.ok(vStream);
        assert.equal(vStream.codec_name, 'h264');
        assert.equal(vStream.pix_fmt, 'yuv420p');
        assert.ok((parsed.streams || []).some(s => s.codec_type === 'audio' && s.codec_name === 'aac'));

        const listed = toolsHub.listStudioOutputs();
        assert.ok(listed.some(f => f.filename === createdMp4Name));
    } finally {
        try { if (fs.existsSync(tmpWebm)) fs.unlinkSync(tmpWebm); } catch (_) {}
        if (createdMp4Name) {
            try { toolsHub.deleteStudioOutputFile(createdMp4Name); } catch (_) {}
        }
    }
});

test('Reel Studio 12 formats x 10 hook styles render matrix & HTML tab CSS isolation', async () => {
    const { JSDOM } = require('jsdom');
    const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
    const dom = new JSDOM(html, { url: 'http://localhost:3000/', runScripts: 'outside-only' });
    const win = dom.window;

    try {
        for (const tabId of ['rsTabDirector', 'rsTabSections', 'rsTabLibrary']) {
            const el = win.document.getElementById(tabId);
            assert.ok(el, `Missing Reel Studio tab element #${tabId}`);
            assert.ok(el.classList.contains('rs-tab-pane'), `#${tabId} must have class rs-tab-pane`);
            assert.equal(el.style.display, '', `#${tabId} must not use inline style display overriding .hidden`);
        }

        win.fetch = async () => ({ ok: true, status: 200, json: async () => ({ success: true, files: [] }) });
        win.eval(fs.readFileSync(path.join(ROOT, 'public', 'reel-studio.js'), 'utf8'));
        assert.equal(typeof win.__reelStudioRenderFrameAt, 'function');

        const makeGrad = () => ({ addColorStop: () => {} });
        const mockCtx = {
            save: () => {}, restore: () => {}, beginPath: () => {}, closePath: () => {},
            moveTo: () => {}, lineTo: () => {}, arc: () => {}, arcTo: () => {}, rect: () => {},
            clip: () => {}, fill: () => {}, stroke: () => {}, fillRect: () => {}, strokeRect: () => {},
            fillText: () => {}, drawImage: () => {}, translate: () => {}, scale: () => {}, rotate: () => {},
            setLineDash: () => {}, measureText: (s) => ({ width: String(s || '').length * 10 }),
            createLinearGradient: makeGrad, createRadialGradient: makeGrad,
            fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '16px Inter',
            textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1
        };

        const formats = [
            'ai_search_reveal', 'viral_forensic_hud', 'vault_wrapped', 'visual_twin_split',
            'moodboard_cinema', 'brand_crm_pitch', 'chaos_to_vault', 'film_35mm_strip',
            'ios_notification_hook', 'magnifier_loupe', 'kinetic_receipt', 'beat_cut_trailer'
        ];
        const hooks = [
            'auto', 'glitch_tear', 'laser_scan', 'iris_punch', 'curtain_split',
            'ios_toast', 'stamp_impact', 'typewriter_hud', 'film_flash', 'clean_minimal'
        ];

        for (const fmt of formats) {
            for (const hook of hooks) {
                for (const t of [0.6, 2.2, 3.6, 6.0]) {
                    const out = win.__reelStudioRenderFrameAt(fmt, hook, t, mockCtx, 1080, 1920);
                    assert.ok(out && typeof out.phase === 'string', `Render failed for ${fmt} / ${hook} @ ${t}s`);
                }
            }
        }
        for (const pacingMode of ['snappy', 'balanced', 'dramatic']) {
            for (const moodboardLayout of ['strips', 'grid2x2', 'hero_rail']) {
                const out = win.__reelStudioRenderFrameAt('moodboard_cinema', 'auto', 1.5, mockCtx, 1080, 1920, { pacingMode, moodboardLayout });
                assert.equal(out.phase, 'hero');
            }
        }

        // Verify silent-preview intro formats transition cleanly into full-screen hero playback
        for (const introFmt of ['brand_crm_pitch', 'ios_notification_hook', 'kinetic_receipt']) {
            const introFrame = win.__reelStudioRenderFrameAt(introFmt, 'auto', 0.5, mockCtx, 1080, 1920, { pacingMode: 'balanced' });
            assert.equal(introFrame.phase, 'intro', `${introFmt} should be in intro phase at 0.5s`);
            const heroFrame = win.__reelStudioRenderFrameAt(introFmt, 'auto', 6.0, mockCtx, 1080, 1920, { pacingMode: 'balanced' });
            assert.equal(heroFrame.phase, 'hero', `${introFmt} should enter hero phase at 6.0s`);
        }
    } finally {
        win.close();
    }
});

test('vaultProService & Multimodal Visual Vector unit tests (Briefs, Hook Bank, Outliers, Audio Vault, IG Export, MCP, 64d Visual)', async () => {
    const vaultPro = require(path.join(ROOT, 'vaultProService.js'));
    const embeddingEngine = require(path.join(ROOT, 'embeddingEngine.js'));

    // 1. Visual 64d Perceptual Vector
    const thumbDir = path.join(ROOT, 'thumbnails');
    if (fs.existsSync(thumbDir)) {
        const firstThumb = fs.readdirSync(thumbDir).find(f => /\.(jpg|jpeg|png|webp)$/i.test(f));
        if (firstThumb) {
            const vVec = await embeddingEngine.computeVisualVector(path.join(thumbDir, firstThumb));
            assert.ok(vVec instanceof Float32Array && vVec.length === 64, 'Expected 64d Float32Array visual vector');
            let sq = 0;
            for (let i = 0; i < 64; i++) sq += vVec[i] * vVec[i];
            assert.ok(Math.abs(Math.sqrt(sq) - 1.0) < 0.05, 'Visual vector should be L2 unit-normalized');
        }
    }

    // 2. Creative Brief HTML (XSS escaped) + Markdown
    const mockItems = [
        {
            id: 'vp1', username: 'editorial_studio', type: 'reel',
            caption: 'Editorial <script>alert(1)</script> shoot',
            views: 250000, likes: 18000,
            audioInfo: { title: 'Midnight Synth', artist: 'Artist X' },
            collectionIds: ['c1'], collectionNames: ['Editorial'],
            userNotes: 'Shoot with 35mm lens'
        },
        {
            id: 'vp2', username: 'editorial_studio', type: 'reel',
            caption: 'Quiet studio BTS', views: 10000, likes: 400,
            audioInfo: { title: 'Midnight Synth', artist: 'Artist X' },
            collectionIds: ['c1'], collectionNames: ['Editorial']
        }
    ];
    const mockAnalyses = {
        vp1: {
            hook_type: 'Pattern Interrupt',
            visual_hook: 'Whip pan into close-up garment detail',
            verbal_or_text_hook: 'Stop renting overpriced photo studios',
            estimated_virality_score: 92,
            genre: 'Fashion Production'
        }
    };
    const briefHtml = await vaultPro.generateCreativeBriefHtml(mockItems, {
        title: 'Test <Brand> Brief',
        analysesMap: mockAnalyses,
        thumbDir
    });
    assert.ok(briefHtml.includes('<!DOCTYPE html>'));
    assert.ok(!briefHtml.includes('<script>alert(1)</script>'), 'Must escape HTML in captions/titles');
    assert.ok(briefHtml.includes('Stop renting overpriced photo studios'));

    const briefMd = vaultPro.generateCreativeBriefMarkdown(mockItems, { title: 'MD Brief', analysesMap: mockAnalyses });
    assert.ok(briefMd.includes('# MD Brief') && briefMd.includes('@editorial_studio'));

    // 3. Hook Bank, Outliers & Trending Audio
    const hb = vaultPro.buildHookBank(mockItems, mockAnalyses, { q: 'studios' });
    assert.equal(hb.hooks.length, 1);
    assert.equal(hb.hooks[0].score, 92);

    const outliers = vaultPro.computeViralOutliers(mockItems, { minMultiplier: 1.5 });
    assert.equal(outliers.length, 1);
    assert.equal(outliers[0].id, 'vp1');
    assert.ok(outliers[0].multiplier >= 1.5);

    const audioVault = vaultPro.buildTrendingAudioVault(mockItems);
    assert.equal(audioVault[0].title, 'Midnight Synth');
    assert.equal(audioVault[0].count, 2);

    // 4. Official IG Data Export Parser + Latin-1 UTF-8 Mojibake decoding
    const arLatin1 = Buffer.from('تصوير براندات', 'utf8').toString('latin1');
    const parsedIg = vaultPro.parseOfficialInstagramExport({
        saved_saved_media: [
            { title: arLatin1, string_map_data: { 'Saved on': { href: 'https://www.instagram.com/reel/CyMockCode12/', timestamp: 1730000000 } } }
        ]
    });
    assert.equal(parsedIg.content.length, 1);
    assert.equal(parsedIg.content[0].instagramId, 'CyMockCode12');
    assert.equal(parsedIg.content[0].username, 'تصوير براندات');
    assert.equal(parsedIg.content[0].type, 'reel');

    // 5. Local MCP JSON-RPC 2.0
    const mcpInit = vaultPro.handleMcpJsonRpc({ jsonrpc: '2.0', id: 1, method: 'initialize' });
    assert.equal(mcpInit.result.serverInfo.name, 'unlockt-vault-mcp');
    const mcpList = vaultPro.handleMcpJsonRpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    assert.ok(mcpList.result.tools.length >= 6);
    const mcpCall = vaultPro.handleMcpJsonRpc(
        { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_viral_outliers', arguments: {} } },
        { items: mockItems, collections: [], analyses: mockAnalyses, embeddingEngine }
    );
    assert.ok(mcpCall.result.content[0].text.includes('editorial_studio'));
});

test('aiSearchEngine unit tests: NL count parser, 11 languages, editing styles, explainable reasons & timestamps', async () => {
    const aiSearchEngine = require(path.join(ROOT, 'aiSearchEngine.js'));
    const embeddingEngine = require(path.join(ROOT, 'embeddingEngine.js'));

    // 1. NL Count & Entity Parsing
    const pRu = aiSearchEngine.parseSmartQuery('how many saved russian');
    assert.equal(pRu.isCountQuery, true);
    assert.deepEqual(pRu.detectedLanguages, ['russian']);
    assert.deepEqual(pRu.coreTerms, []);

    const pMessi = aiSearchEngine.parseSmartQuery('how much saved messi');
    assert.equal(pMessi.isCountQuery, true);
    assert.ok(pMessi.coreTerms.includes('messi'));
    assert.ok(!pMessi.coreTerms.includes('how') && !pMessi.coreTerms.includes('saved'));

    const pStyle = aiSearchEngine.parseSmartQuery('dark moody speed ramp car edit');
    assert.ok(pStyle.detectedStyles.includes('dark_moody'));
    assert.ok(pStyle.detectedStyles.includes('speed_ramp'));

    // 2. Explainable Multi-Signal Execution
    const testIdVis = '__unit_vis_1__';
    aiSearchEngine.visionIndex.set(testIdVis, {
        objects: ['sunglasses', 'espresso cup'],
        people: ['fashion model'],
        editingStyles: ['dark_moody', 'speed_ramp'],
        scene: 'Noir cafe exterior at dusk',
        mood: 'dark moody',
        colors: ['black', 'amber'],
        keyframeMoments: [{ sec: 4, label: 'Close-up sunglasses reflection' }]
    });

    const mockItems = [
        { id: '__ru_1__', username: 'moscow_vibe', caption: 'Красивый закат в Москве 🌅 0:08 transition check', collectionNames: ['Travel'], views: 50000, likes: 3000 },
        { id: '__messi_1__', username: 'football_hq', caption: 'Lionel Messi unbelievable free kick 0:12 top corner', collectionNames: ['Sports'], views: 900000, likes: 80000 },
        { id: testIdVis, username: 'noir_director', caption: 'Midnight edit breakdown', collectionNames: ['Edits'], views: 120000, likes: 9500 }
    ];
    const mockAnalyses = {
        [testIdVis]: {
            hook_type: 'Speed Ramp Cut',
            visual_hook: 'Whip pan reveal at 0:00',
            estimated_virality_score: 91
        }
    };

    try {
        const resRu = await aiSearchEngine.executeSuperSearch({
            query: 'how many saved russian',
            items: mockItems,
            analysesMap: mockAnalyses,
            embeddingEngine
        });
        assert.equal(resRu.queryAnswer.isCountQuery, true);
        assert.equal(resRu.queryAnswer.totalMatches, 1);
        assert.equal(resRu.results[0].id, '__ru_1__');
        assert.ok(resRu.results[0].accuracyPct >= 70);
        assert.ok(resRu.results[0].matchReasons.some(r => r.signal === 'language'));
        assert.ok(resRu.results[0].matchedTimestamps.some(t => t.sec === 8));

        const resMessi = await aiSearchEngine.executeSuperSearch({
            query: 'how much saved messi',
            items: mockItems,
            analysesMap: mockAnalyses,
            embeddingEngine
        });
        assert.equal(resMessi.queryAnswer.isCountQuery, true);
        assert.equal(resMessi.results[0].id, '__messi_1__');
        assert.ok(resMessi.results[0].matchedTimestamps.some(t => t.sec === 12));

        const resObj = await aiSearchEngine.executeSuperSearch({
            query: 'sunglasses',
            searchType: 'image',
            items: mockItems,
            analysesMap: mockAnalyses,
            embeddingEngine
        });
        assert.equal(resObj.results[0].id, testIdVis);
        assert.ok(resObj.results[0].matchReasons.some(r => r.signal === 'vision'));
        assert.ok(resObj.results[0].matchedTimestamps.some(t => t.sec === 4));

        const resHighAcc = await aiSearchEngine.executeSuperSearch({
            query: 'messi',
            minAccuracy: 95,
            items: mockItems,
            analysesMap: mockAnalyses,
            embeddingEngine
        });
        assert.ok(resHighAcc.results.every(r => r.accuracyPct >= 95));
    } finally {
        aiSearchEngine.visionIndex.delete(testIdVis);
        aiSearchEngine.itemProfileCache.delete(testIdVis);
        aiSearchEngine.itemProfileCache.delete('__ru_1__');
        aiSearchEngine.itemProfileCache.delete('__messi_1__');
    }
});

test('HyperSearch v3: Zero substring leakage, Exact-Phrase-First 6-tier ranking, Skin-Safe HSV Color Grounding & Match Modes', async () => {
    const sharp = require('sharp');
    const aiSearchEngine = require(path.join(ROOT, 'aiSearchEngine.js'));
    const localVisualColorEngine = require(path.join(ROOT, 'localVisualColorEngine.js'));
    const embeddingEngine = require(path.join(ROOT, 'embeddingEngine.js'));

    const tmpThumbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'unlockt_hs_v3_'));
    const mockIds = ['__hs_exact__', '__hs_glued__', '__hs_red__', '__hs_blue__', '__hs_skin__', '__hs_redword__', '__hs_sub_noise__'];

    try {
        await sharp({ create: { width: 64, height: 64, channels: 3, background: { r: 215, g: 24, b: 34 } } }).jpeg().toFile(path.join(tmpThumbDir, '__hs_red__.jpg'));
        await sharp({ create: { width: 64, height: 64, channels: 3, background: { r: 24, g: 90, b: 220 } } }).jpeg().toFile(path.join(tmpThumbDir, '__hs_blue__.jpg'));
        await sharp({ create: { width: 64, height: 64, channels: 3, background: { r: 218, g: 168, b: 134 } } }).jpeg().toFile(path.join(tmpThumbDir, '__hs_skin__.jpg'));

        const redRec = await localVisualColorEngine.analyzeImageColors(path.join(tmpThumbDir, '__hs_red__.jpg'));
        const blueRec = await localVisualColorEngine.analyzeImageColors(path.join(tmpThumbDir, '__hs_blue__.jpg'));
        const skinRec = await localVisualColorEngine.analyzeImageColors(path.join(tmpThumbDir, '__hs_skin__.jpg'));

        assert.ok(redRec && redRec.fg.red >= 70, `Expected redRec.fg.red >= 70, got ${redRec?.fg?.red}`);
        assert.ok(blueRec && blueRec.fg.red === 0 && blueRec.fg.blue >= 70, `Expected blueRec blue >= 70 & red === 0, got ${JSON.stringify(blueRec?.fg)}`);
        assert.ok(skinRec && skinRec.fg.red < 5, `Expected skin tone to be skin-safe (fg.red < 5), got ${skinRec?.fg?.red}`);

        const mockHsItems = [
            { id: '__hs_exact__', username: 'creator1', caption: 'Red bikini beach shoot golden hour', collectionNames: ['Coastal'], views: 80000, likes: 5000 },
            { id: '__hs_glued__', username: 'creator2', caption: '#redbikini summer vibes', hashtags: ['redbikini'], collectionNames: ['Summer'], views: 60000, likes: 4000 },
            { id: '__hs_red__', username: 'creator3', caption: 'bikini vibe on the coast', collectionNames: ['Beach'], views: 50000, likes: 3000 },
            { id: '__hs_blue__', username: 'creator4', caption: 'bikini vibe in greece', collectionNames: ['Beach'], views: 90000, likes: 7000 },
            { id: '__hs_redword__', username: 'creator5', caption: 'my red car at night', collectionNames: ['Cars'], views: 120000, likes: 8000 },
            { id: '__hs_sub_noise__', username: 'creator6', caption: 'The alarm refuses to be ignored and featured in shared credit', collectionNames: ['Funny'], views: 500000, likes: 40000 }
        ];

        const resSmart = await aiSearchEngine.executeSuperSearch({
            query: 'red bikini',
            searchType: 'semantic',
            thumbDir: tmpThumbDir,
            items: mockHsItems,
            embeddingEngine
        });

        const rankedIds = resSmart.results.map(r => r.id);
        assert.equal(rankedIds.includes('__hs_sub_noise__'), false, 'Substring "ignored/featured/shared/credit" MUST NOT match "red"');
        assert.equal(resSmart.results[0].id, '__hs_exact__', 'Exact phrase must rank #1');
        assert.equal(resSmart.results[0].matchTier, 'exact_phrase');
        assert.ok(resSmart.results[0].accuracyPct >= 92, `Tier 1 must be >= 92%, got ${resSmart.results[0].accuracyPct}`);
        assert.equal(resSmart.results[1].id, '__hs_glued__', 'Glued hashtag #redbikini must rank #2');
        assert.equal(resSmart.results[1].matchTier, 'exact_phrase');

        const idxRedVis = rankedIds.indexOf('__hs_red__');
        const idxBlueVis = rankedIds.indexOf('__hs_blue__');
        const idxRedWord = rankedIds.indexOf('__hs_redword__');
        assert.ok(idxRedVis === 2, `Visually red bikini must rank #3 (Tier 2 all_terms_visual), got index ${idxRedVis}`);
        assert.equal(resSmart.results[idxRedVis].matchTier, 'all_terms_visual');
        assert.ok(resSmart.results[idxRedVis].accuracyPct >= 78 && resSmart.results[idxRedVis].accuracyPct <= 91);
        assert.ok(idxBlueVis > idxRedVis, 'Visually red bikini must outrank blue bikini');
        assert.equal(resSmart.results[idxBlueVis].matchTier, 'primary_subject');
        assert.ok(resSmart.results[idxBlueVis].accuracyPct >= 46 && resSmart.results[idxBlueVis].accuracyPct <= 64);
        assert.ok(idxRedWord > idxBlueVis, 'Main subject (bikini) must outrank modifier-only (red car)');
        assert.equal(resSmart.results[idxRedWord].matchTier, 'partial_modifier');
        assert.ok(resSmart.results[idxRedWord].accuracyPct >= 24 && resSmart.results[idxRedWord].accuracyPct <= 44);

        // Match Modes: exact_only & all_terms
        const resExactOnly = await aiSearchEngine.executeSuperSearch({
            query: 'red bikini',
            matchMode: 'exact_only',
            thumbDir: tmpThumbDir,
            items: mockHsItems,
            embeddingEngine
        });
        assert.deepEqual(resExactOnly.results.map(r => r.id), ['__hs_exact__', '__hs_glued__']);

        const resAllTerms = await aiSearchEngine.executeSuperSearch({
            query: 'red bikini',
            matchMode: 'all_terms',
            thumbDir: tmpThumbDir,
            items: mockHsItems,
            embeddingEngine
        });
        assert.deepEqual(resAllTerms.results.map(r => r.id), ['__hs_exact__', '__hs_glued__', '__hs_red__']);

        // Quoted phrase + -exclusion
        const resQuoted = await aiSearchEngine.executeSuperSearch({
            query: '"red bikini" -summer',
            matchMode: 'exact_only',
            thumbDir: tmpThumbDir,
            items: mockHsItems,
            embeddingEngine
        });
        assert.deepEqual(resQuoted.results.map(r => r.id), ['__hs_exact__']);
    } finally {
        for (const id of mockIds) {
            localVisualColorEngine.colorIndex.delete(id);
            aiSearchEngine.itemProfileCache.delete(id);
            embeddingEngine.embeddings.delete(id);
            embeddingEngine.itemLexCache.delete(id);
        }
        aiSearchEngine._corpusStats.key = '';
        try { fs.rmSync(tmpThumbDir, { recursive: true, force: true }); } catch (_) {}
    }
});

test('ViralIntelligenceEngine: 4-level micro-niche discovery, Fireworks-to-Calm paradox routing, Mosseri 6-signal scoring & Hook A/B comparator', async () => {
    const viralIntel = require(path.join(ROOT, 'viralIntelligenceEngine.js'));

    // Empty vault handling
    const emptyOut = viralIntel.buildVaultViralIntelligence([], [], {});
    assert.deepEqual(emptyOut.nicheHierarchy, []);
    assert.deepEqual(emptyOut.audiencePsychology, []);

    const mockItems = [
        { id: '__vi_1__', username: 'sky_cinematography', type: 'reel', caption: 'Fireworks exploding in slow motion dark night sky calm vibes #landscape', collectionNames: ['landscape'], views: 450000, likes: 38000, comments: 600, videoDuration: 12 },
        { id: '__vi_2__', username: 'voxo_studio', type: 'reel', caption: 'AI modeling campaign prompt replaces studio shoot #ai #marketing', collectionNames: ['marketing'], views: 210000, likes: 19000, comments: 420, videoDuration: 18 },
        { id: '__vi_3__', username: 'summer_drop', type: 'reel', caption: 'Red bikini sunset beach speed ramp #bikini #fashion', collectionNames: ['bikini'], views: 320000, likes: 24000, comments: 300, videoDuration: 11 }
    ];
    const snapBefore = JSON.stringify(mockItems);

    const intel = viralIntel.buildVaultViralIntelligence(mockItems, [], {}, { noCache: true });
    assert.equal(JSON.stringify(mockItems), snapBefore, 'buildVaultViralIntelligence must not mutate items');
    assert.ok(Array.isArray(intel.nicheHierarchy) && intel.nicheHierarchy.length >= 2);
    assert.ok(intel.nicheHierarchy[0].niches.length >= 1);
    assert.ok(intel.nicheHierarchy[0].niches[0].microNiches.length >= 1);
    assert.ok(Array.isArray(intel.audiencePsychology) && intel.audiencePsychology.length >= 2);
    assert.ok(intel.algorithmSignals.overallReadiness >= 50 && intel.algorithmSignals.overallReadiness <= 100);

    // Paradox routing test: Fireworks -> Calm / Late-Night Decompression Audience (including conceptText alias)
    const route = await viralIntel.predictAlgorithmRouting({
        conceptText: 'fireworks exploding in dark night sky slow motion aesthetic',
        durationSec: 12
    }, mockItems, {});
    assert.equal(route.primaryArchetype.id, 'hypnotic_calm');
    assert.ok(/calm|decompression|night/i.test(route.paradoxAudience.cohortName));
    assert.ok(Array.isArray(route.classifierTags) && route.classifierTags.length >= 2);
    assert.ok(route.mosseriSignals.watchTimeHold.score >= 60);
    assert.ok(route.mosseriSignals.rewatchLoop.score >= 60);

    // Unclassified minimal item must NOT dump into Comedy/Memes (routes to visual_lifestyle_misc)
    const routeUnclass = await viralIntel.predictAlgorithmRouting({
        item: { id: '__vi_unclass__', username: 'studio_min', type: 'reel', caption: '...', collectionNames: [] }
    }, mockItems, {});
    assert.equal(routeUnclass.nichePath.macroId, 'visual_lifestyle_misc');

    // AI + Fashion concept triggers D2C Brand Founders paradox audience
    const routeBrand = await viralIntel.predictAlgorithmRouting({
        ideaText: 'AI modeling photoshoot campaign for fashion swimwear brand',
        durationSec: 16
    }, mockItems, {});
    assert.ok(/brand founders|creative directors/i.test(routeBrand.paradoxAudience.cohortName));

    // Hook A vs Hook B comparator
    const ab = await viralIntel.scoreDraftAndCompareAB({
        hookA: 'Why luxury brands quit $5,000 studios using 1 AI prompt?',
        hookB: 'Hey guys today we want to talk about photography',
        script: 'Send this to a brand owner.',
        durationSec: 15
    }, mockItems, {});
    assert.equal(ab.winner, 'A');
    assert.ok(ab.hookA.total > ab.hookB.total);
    assert.equal(ab.retentionCurve.length, 5);
    assert.equal(Object.keys(ab.mosseriSignals).length, 6);
    assert.ok(ab.idealDurationRange && ab.idealDurationRange.length > 0);

    // Instant Local Blueprint generator (zero Gemini API call)
    const bpOut = await viralIntel.generateUnbeatableBlueprint({
        macroNiche: 'Fashion, Modeling & Visual Lookbooks',
        microNiche: 'Studio & AI Modeling Campaigns',
        customTopic: 'VOXO AI realistic lookbook shoot',
        mode: 'local',
        language: 'en',
        persist: false
    }, mockItems, [], {});
    assert.equal(bpOut.success, true);
    assert.equal(bpOut.blueprint.engineMode, 'local_vault');
    assert.equal(bpOut.blueprint.hooks_pack.length, 3);
    assert.ok(bpOut.blueprint.retention_script['0_2s_hook']);

    // LocalNeuralSearch image-to-image twin lookup on minimal non-singleton instance
    const { LocalNeuralSearch } = require(path.join(ROOT, 'localNeuralSearch.js'));
    const mockNeural = Object.create(LocalNeuralSearch.prototype);
    mockNeural.modelProfile = 'clip-b32';
    mockNeural.dim = 4;
    mockNeural.ids = ['itemA', 'itemB', 'itemC'];
    mockNeural.idToSlot = new Map([['itemA', 0], ['itemB', 1], ['itemC', 2]]);
    mockNeural.scales = [1 / 127, 1 / 127, 1 / 127];
    mockNeural.vectors = new Int8Array([
        127, 0, 0, 0,   // itemA
        120, 10, 0, 0,  // itemB (close to A)
        0, 0, 127, 0    // itemC (orthogonal)
    ]);
    const mockTwins = mockNeural.findVisualTwinsByItemId('itemA', null, 2);
    assert.equal(mockTwins[0].id, 'itemB', 'Expected closest mock visual vector itemB to rank first');

    const vecHits = mockNeural.searchByVector(new Float32Array([1, 0, 0, 0]), null, 2);
    assert.equal(vecHits[0].id, 'itemA');
    assert.equal(vecHits[1].id, 'itemB');
});

test('Creator OS v8 & Local Media AI Studio unit tests: Moodboard, Pipeline ICS, PCA Galaxy, SimHash Dedupe, Waveform & NLE', async () => {
    const creatorOs = require(path.join(ROOT, 'creatorOsService.js'));
    const localMediaAi = require(path.join(ROOT, 'localMediaAiService.js'));
    const { LocalNeuralSearch } = require(path.join(ROOT, 'localNeuralSearch.js'));

    // 1. Moodboard CRUD + HTML pitch deck export (clean up immediately)
    let savedBoard = null;
    try {
        savedBoard = creatorOs.saveMoodboard({
            title: '__unit_test_v8_board__',
            nodes: [
                { id: 'n1', kind: 'note', text: '0-2s kinetic text', x: 40, y: 50, w: 220 },
                { id: 'n2', kind: 'prompt', text: 'Editorial 35mm film grain', x: 320, y: 50, w: 220 }
            ],
            edges: [{ from: 'n1', to: 'n2', label: 'inspires' }]
        });
        assert.ok(savedBoard.id);
        const loadedBoard = creatorOs.getMoodboard(savedBoard.id);
        assert.equal(loadedBoard.title, '__unit_test_v8_board__');
        const htmlDeck = creatorOs.exportMoodboardHtml(loadedBoard, { agencyName: 'VOXO Unit' }, { persist: false });
        assert.ok(typeof htmlDeck.html === 'string' && htmlDeck.html.includes('__unit_test_v8_board__') && htmlDeck.html.includes('VOXO Unit'));
    } finally {
        if (savedBoard?.id) assert.equal(creatorOs.deleteMoodboard(savedBoard.id).deleted, true);
    }

    // 2. Production Pipeline CRUD + .ICS export (clean up immediately)
    let card = null;
    try {
        card = creatorOs.upsertPipelineCard({
            title: '__unit_test_v8_reel__',
            stage: 'trial_reel',
            scheduledDate: '2026-12-20',
            hookA: 'Why brands quit studios'
        });
        assert.ok(card.id);
        const ics = creatorOs.exportPipelineIcs([card]);
        assert.ok(ics.includes('BEGIN:VCALENDAR') && ics.includes('__unit_test_v8_reel__') && ics.includes('END:VCALENDAR'));
    } finally {
        if (card?.id) assert.equal(creatorOs.deletePipelineCard(card.id).deleted, true);
    }

    // 3. 2D PCA projection + 12-bit SimHash Duplicate Cleaner on mock CLIP vectors
    const mockNeural = Object.create(LocalNeuralSearch.prototype);
    mockNeural.modelProfile = 'clip-b32';
    mockNeural.dim = 4;
    mockNeural.ids = ['d1', 'd2', 'd3'];
    mockNeural.idToSlot = new Map([['d1', 0], ['d2', 1], ['d3', 2]]);
    mockNeural.scales = [1 / 127, 1 / 127, 1 / 127];
    mockNeural.vectors = new Int8Array([
        127, 12, 0, 0,
        126, 13, 0, 0,
        0, 0, 127, 0
    ]);
    const pca = creatorOs.computePca2DCoordsOnVectors(mockNeural.ids, mockNeural.scales, mockNeural.vectors, mockNeural.dim, 10);
    assert.equal(pca.size, 3);
    assert.ok(Array.isArray(pca.get('d1')) && Number.isFinite(pca.get('d1')[0]) && Number.isFinite(pca.get('d1')[1]));

    const mockVault = [
        { id: 'd1', username: 'user_a', type: 'reel', caption: 'Beach shoot', likes: 1000, collectionIds: ['c1'] },
        { id: 'd2', username: 'user_b', type: 'reel', caption: 'Repost shoot', likes: 200, collectionIds: ['c1'] },
        { id: 'd3', username: 'user_c', type: 'post', caption: 'Car edit', likes: 500, collectionIds: ['c1'] }
    ];
    const dedupe = creatorOs.findVisualDuplicates(mockVault, { neuralEngine: mockNeural, threshold: 0.90 });
    assert.ok(dedupe.groups.length >= 1, 'Expected at least 1 duplicate cluster (d1 + d2)');
    assert.equal(dedupe.groups[0].primaryItem.id, 'd1');
    assert.ok(dedupe.groups[0].duplicates.some(x => x.id === 'd2'));

    // 4. Local Media AI: FCPXML + EDL NLE export & FFmpeg waveform extraction on temp MP4
    const fcpxml = localMediaAi.exportNleTimeline({
        item: { id: 'vid1', username: 'studio', videoDuration: 12 },
        format: 'fcpxml',
        beats: [1.5, 3.0],
        cuts: [4.2]
    });
    assert.ok(fcpxml.filename.endsWith('.fcpxml') && fcpxml.content.includes('<fcpxml'));
    const edl = localMediaAi.exportNleTimeline({
        item: { id: 'vid1', username: 'studio', videoDuration: 12 },
        format: 'edl',
        beats: [1.5]
    });
    assert.ok(edl.filename.endsWith('.edl') && edl.content.includes('FCM: NON-DROP FRAME'));

    const os = require('os');
    const tmpAudioMp4 = path.join(os.tmpdir(), `unlockt_unit_wave_${Date.now()}.mp4`);
    try {
        execFileSync('ffmpeg', [
            '-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1.5',
            '-f', 'lavfi', '-i', 'color=c=black:s=320x240:d=1.5',
            '-shortest', '-c:v', 'libx264', '-c:a', 'aac', tmpAudioMp4
        ], { stdio: 'pipe' });
        const wave = await localMediaAi.analyzeAudioWaveformAndBeats(tmpAudioMp4, { maxSeconds: 5, barCount: 40 });
        assert.equal(wave.hasAudio, true);
        assert.equal(wave.waveformPeaks.length, 40);
        assert.ok(wave.durationSec >= 1.0);
    } finally {
        if (fs.existsSync(tmpAudioMp4)) fs.unlinkSync(tmpAudioMp4);
    }
});

test('leadHunterService & Excel exporter unit tests: sanitizer, geo detection, collection/@tag mining, pool CRUD & 3-sheet .xlsx', async () => {
    const leadHunter = require(path.join(ROOT, 'leadHunterService.js'));

    // 1. Contact Sanitizer (glued prefixes, bogus repeating phones, UK/RU national normalization)
    assert.equal(leadHunter.sanitizeEmail('412-6127328info@massgroup.shop'), 'info@massgroup.shop');
    assert.equal(leadHunter.sanitizeEmail('mailto:Founder@LondonWear.co.uk?subject=hi'), 'founder@londonwear.co.uk');
    assert.equal(leadHunter.sanitizeEmail('hero-banner@2x.png'), '');
    assert.equal(leadHunter.sanitizePhone('12121238'), '');
    assert.equal(leadHunter.sanitizePhone('123456789'), '');
    assert.equal(leadHunter.sanitizePhone('07700900123', 'GB'), '+447700900123');
    assert.equal(leadHunter.sanitizePhone('89165558291', 'RU'), '+79165558291');

    // 2. Geo, Language & VOXO Fit Scorer
    const ukGeo = leadHunter.detectGeoAndLanguage({
        fullName: 'Cotswold Linen Studio',
        bio: 'Small batch linen dresses in London £75',
        website: 'https://cotswoldlinen.co.uk'
    });
    assert.equal(ukGeo.countryCode, 'GB');
    assert.equal(ukGeo.language, 'en');
    assert.equal(ukGeo.brandType, 'brand');

    const ruGeo = leadHunter.detectGeoAndLanguage({
        fullName: 'Одежда Москва',
        bio: 'Шоурум и бренд купальников, доставка по России +79165558291'
    });
    assert.equal(ruGeo.countryCode, 'RU');
    assert.equal(ruGeo.language, 'ru');

    const scoredRu = leadHunter.scoreLeadAndBuildPitch({
        username: 'moscow_swim_lab',
        followers: 1450,
        bio: 'Шоурум купальников Москва',
        website: 'https://moscowswim.ru',
        email: 'hi@moscowswim.ru'
    }, 'ai_lookbook');
    assert.ok(scoredRu.fitScore >= 75);
    assert.ok(scoredRu.aiPitch.includes('VOXO Studio') && /[\u0400-\u04FF]/.test(scoredRu.aiPitch));

    // 3. Collection & @Tag Brand Miner + Staging Pool CRUD + openpyxl 3-sheet Excel Export
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'unlockt_lh_unit_'));
    const tmpPoolFile = path.join(tmpDir, 'pool.json');
    const tmpJsonIn = path.join(tmpDir, 'export_in.json');
    const tmpXlsxOut = path.join(tmpDir, 'leads_out.xlsx');
    const fakeCrmDb = { leads: {} };

    // Verify 2 Reels + 1 Post media extractor
    const mediaSample = leadHunter.extractTwoReelsAndOnePost([
        { node: { id: 'p1', shortcode: 'SC_POST_1', is_video: false, display_url: 'https://img.test/p1.jpg', edge_liked_by: { count: 40 } } },
        { node: { id: 'r1', shortcode: 'SC_REEL_1', is_video: true, product_type: 'clips', thumbnail_src: 'https://img.test/r1.jpg', video_view_count: 1200, edge_liked_by: { count: 80 } } },
        { node: { id: 'r2', shortcode: 'SC_REEL_2', is_video: true, product_type: 'clips', thumbnail_src: 'https://img.test/r2.jpg', video_view_count: 800, edge_liked_by: { count: 60 } } },
        { node: { id: 'r3', shortcode: 'SC_REEL_3', is_video: true, product_type: 'clips', thumbnail_src: 'https://img.test/r3.jpg', video_view_count: 500, edge_liked_by: { count: 20 } } }
    ], [], 'testbrand');
    assert.equal(mediaSample.sampleMedia.length, 3);
    assert.equal(mediaSample.sampleMedia.filter(m => m.mediaType === 'reel').length, 2);
    assert.equal(mediaSample.sampleMedia.filter(m => m.mediaType === 'post').length, 1);
    assert.equal(mediaSample.avgLikes, 50);
    assert.equal(mediaSample.avgViews, Math.round((1200 + 800 + 500) / 3));

    try {
        leadHunter.configure({
            dataDir: tmpDir,
            poolFile: tmpPoolFile,
            thumbnailsDir: tmpDir,
            loadLeadsData: () => fakeCrmDb,
            saveLeadsData: () => {},
            loadData: () => ({
                collections: [{ id: 'col_ru', name: 'Russian' }, { id: 'col_mod', name: 'Models' }],
                content: [
                    {
                        id: 'post_1',
                        username: 'alina_model_ru',
                        collectionIds: ['col_ru', 'col_mod'],
                        collections: [{ id: 'col_ru', name: 'Russian' }],
                        caption: 'Backstage shoot in Moscow, wearing @luna_swim_ru and @fashionnova hello@lunaswim.ru +79165551234'
                    },
                    {
                        id: 'post_2',
                        username: 'brit_boutique_mini',
                        collectionIds: ['col_mod'],
                        collections: [{ id: 'col_mod', name: 'Models' }],
                        caption: 'New knitwear drop in Manchester UK! Orders: https://britknit.co.uk'
                    }
                ]
            })
        });

        assert.ok(leadHunter.MEGA_BRAND_EXCLUSIONS.has('fashionnova'));
        assert.equal(leadHunter.normalizeHandle('https'), '');
        assert.equal(leadHunter.normalizeHandle('http'), '');
        if (process.platform === 'win32') {
            const monidEntry = leadHunter.resolveMonidCliEntry();
            assert.ok(!monidEntry || fs.existsSync(monidEntry), 'Resolved Monid CLI entry must exist if detected');
        }

        const mined = await leadHunter.mineCollectionLeads({
            collectionQuery: 'Russian',
            extractOwners: true,
            extractCaptionMentions: true,
            excludeMegaBrands: true,
            autoStage: true
        });
        assert.equal(mined.success, true);
        assert.ok(mined.leads.some(l => l.username === 'alina_model_ru'));
        assert.ok(mined.leads.some(l => l.username === 'luna_swim_ru' && l.leadSource === 'caption_mention'));
        assert.ok(!mined.leads.some(l => l.username === 'fashionnova'), 'Mega-brand @fashionnova must be excluded by default');

        // Select, update editable pitch/email + star sorting
        leadHunter.updatePoolSelection(['luna_swim_ru'], true, { poolFile: tmpPoolFile });
        const upd = leadHunter.updatePoolLead('luna_swim_ru', {
            email: '412-6127328founder@lunaswim.ru',
            whatsapp: '89165558291',
            aiPitch: 'Custom edited VOXO pitch',
            isStarred: true
        }, { poolFile: tmpPoolFile });
        assert.equal(upd.success, true);
        assert.equal(upd.lead.email, 'founder@lunaswim.ru');
        assert.equal(upd.lead.whatsapp, '+79165558291');
        assert.equal(upd.lead.aiPitch, 'Custom edited VOXO pitch');
        assert.equal(upd.lead.isStarred, true);

        const bulkRes = await leadHunter.importBulkSeeds({
            rawText: '@test_uk_atelier, https://instagram.com/zara, @coastal_knit_uk',
            countryHint: 'GB',
            enrichTopN: 0,
            useMonid: false,
            excludeMegaBrands: true,
            poolFile: tmpPoolFile
        });
        assert.equal(bulkRes.success, true);
        assert.equal(bulkRes.importedCount, 2);
        assert.ok(bulkRes.sessionId, 'Expected standalone session created for bulk import');

        // Verify per-fetch sessions isolation, rename, push session/all to CRM, delete session
        const sessionsBefore = leadHunter.listSessions({ poolFile: tmpPoolFile });
        assert.ok(sessionsBefore.length >= 2, 'Expected 2 separate sessions');

        const sessScoped = leadHunter.getPool({ sessionId: bulkRes.sessionId }, { poolFile: tmpPoolFile });
        assert.equal(sessScoped.leads.length, 2);

        const ren = leadHunter.renameSession(bulkRes.sessionId, 'UK Pasted Brands', { poolFile: tmpPoolFile });
        assert.equal(ren.success, true);
        assert.equal(ren.session.title, 'UK Pasted Brands');

        const pushSess = leadHunter.pushPoolLeadsToCrm([], { mode: 'session', sessionId: bulkRes.sessionId, poolFile: tmpPoolFile });
        assert.equal(pushSess.success, true);
        assert.equal(pushSess.pushedNew, 2);

        const pushAll = leadHunter.pushPoolLeadsToCrm([], { mode: 'all', poolFile: tmpPoolFile });
        assert.equal(pushAll.success, true);
        assert.ok(pushAll.totalProcessed >= 4);

        const delSess = leadHunter.deleteSession(bulkRes.sessionId, false, { poolFile: tmpPoolFile });
        assert.equal(delSess.success, true);

        const poolView = leadHunter.getPool({ selectedOnly: true }, { poolFile: tmpPoolFile });
        assert.equal(poolView.leads.length, 1);
        assert.equal(poolView.leads[0].username, 'luna_swim_ru');

        // Run Excel exporter & verify sheets via openpyxl
        fs.writeFileSync(tmpJsonIn, JSON.stringify({
            title: 'Unit Test Prospect Portfolio',
            leads: mined.leads
        }), 'utf8');
        execFileSync('python', [
            path.join(ROOT, 'scripts', 'export_leads_package.py'),
            '--input', tmpJsonIn,
            '--output', tmpXlsxOut,
            '--mode', 'excel'
        ], { stdio: 'pipe' });
        assert.ok(fs.existsSync(tmpXlsxOut), 'Excel .xlsx output must exist');

        const sheetCheck = execFileSync('python', [
            '-c',
            `import openpyxl, json; wb=openpyxl.load_workbook(r"${tmpXlsxOut}"); print(json.dumps({"sheets": wb.sheetnames, "rows": wb["Selected Leads"].max_row}))`
        ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
        const xlsxInfo = JSON.parse(sheetCheck.trim());
        assert.deepEqual(xlsxInfo.sheets, ['Executive Summary', 'Selected Leads', 'Outreach Tracker']);
        assert.ok(xlsxInfo.rows >= 3);
    } finally {
        try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
    }
});

test('True Outliers modes, Collection Merge/Undo & Aliases, and Lead Proposal HTML', () => {
    const vaultPro = require(path.join(ROOT, 'vaultProService.js'));

    // 1. computeViralOutliers modes: creator (high confidence), niche (25-item collection), global
    const outlierItems = [
        // Creator with 5 items -> 4 others => high confidence
        { id: 'c1', username: 'pro_creator', views: 500000, likes: 30000, collectionIds: ['n1'], collections: [{ id: 'n1', name: 'NicheA' }] },
        { id: 'c2', username: 'pro_creator', views: 20000, likes: 900, collectionIds: ['n1'], collections: [{ id: 'n1', name: 'NicheA' }] },
        { id: 'c3', username: 'pro_creator', views: 25000, likes: 1100, collectionIds: ['n1'], collections: [{ id: 'n1', name: 'NicheA' }] },
        { id: 'c4', username: 'pro_creator', views: 30000, likes: 1200, collectionIds: ['n1'], collections: [{ id: 'n1', name: 'NicheA' }] },
        { id: 'c5', username: 'pro_creator', views: 22000, likes: 1000, collectionIds: ['n1'], collections: [{ id: 'n1', name: 'NicheA' }] }
    ];
    // 25 items in niche 'n2' -> niche baseline for single-save item
    for (let i = 1; i <= 24; i++) {
        outlierItems.push({
            id: `niche_${i}`,
            username: `niche_user_${i}`,
            views: 15000,
            likes: 500,
            collectionIds: ['n2'],
            collections: [{ id: 'n2', name: 'Swimwear' }]
        });
    }
    outlierItems.push({
        id: 'niche_hit',
        username: 'single_save_niche',
        views: 180000,
        likes: 9000,
        collectionIds: ['n2'],
        collections: [{ id: 'n2', name: 'Swimwear' }]
    });

    const autoOut = vaultPro.computeViralOutliers(outlierItems, { mode: 'auto', minMultiplier: 1.5 });
    const cHit = autoOut.find(o => o.id === 'c1');
    const nHit = autoOut.find(o => o.id === 'niche_hit');
    assert.ok(cHit, 'Expected multi-save creator outlier c1');
    assert.equal(cHit.baselineType, 'creator');
    assert.equal(cHit.confidence, 'high');
    assert.equal(cHit.creatorSampleCount, 5);
    assert.ok(nHit, 'Expected single-save niche outlier niche_hit');
    assert.equal(nHit.baselineType, 'niche');
    assert.equal(nHit.confidence, 'low');
    assert.equal(nHit.nicheName, 'Swimwear');

    const globalOut = vaultPro.computeViralOutliers(outlierItems, { mode: 'global', minMultiplier: 1.5 });
    assert.ok(globalOut.length > 0 && globalOut.every(o => typeof o.globalMultiplier === 'number' && o.baselineType === 'global_median'));

    // 2. Collection merge -> undo -> applyCollectionAliases round trip
    const mockData = {
        collections: [
            { id: 'col_big', name: 'Photography', type: 'MEDIA', count: 2 },
            { id: 'col_small', name: 'photography ', type: 'MEDIA', count: 1 }
        ],
        content: [
            { id: 'i1', collectionIds: ['col_big'], collections: [{ id: 'col_big', name: 'Photography' }], collectionNames: ['Photography'] },
            { id: 'i2', collectionIds: ['col_big', 'col_small'], collections: [{ id: 'col_big', name: 'Photography' }, { id: 'col_small', name: 'photography ' }], collectionNames: ['Photography', 'photography '] },
            { id: 'i3', collectionIds: ['col_small'], collections: [{ id: 'col_small', name: 'photography ' }], collectionNames: ['photography '] }
        ]
    };

    const dupGroups = vaultPro.findDuplicateCollectionGroups(mockData);
    assert.equal(dupGroups.length, 1);
    assert.equal(dupGroups[0].collections[0].id, 'col_big');

    const mergeRes = vaultPro.mergeCollectionsInData(mockData, 'col_big', ['col_small']);
    assert.equal(mergeRes.merged, 1);
    assert.equal(mergeRes.movedItems, 2);
    assert.equal(mockData.collections.length, 1);
    assert.equal(mockData.collections[0].count, 3);
    assert.equal(mockData.collectionAliases.col_small, 'col_big');
    assert.ok(mockData.content.find(i => i.id === 'i3').collectionIds.includes('col_big'));

    // Simulated re-sync item arriving with legacy source ID -> applyCollectionAliases remaps it
    mockData.content.push({
        id: 'i4',
        collectionIds: ['col_small'],
        collections: [{ id: 'col_small', name: 'photography ' }],
        collectionNames: ['photography ']
    });
    const aliased = vaultPro.applyCollectionAliases(mockData);
    assert.equal(aliased, true);
    assert.deepEqual(mockData.content.find(i => i.id === 'i4').collectionIds, ['col_big']);

    const undoRes = vaultPro.undoCollectionMerge(mockData, mergeRes.mergeIds[0]);
    assert.equal(undoRes.restoredId, 'col_small');
    assert.equal(mockData.collections.length, 2);
    assert.equal(mockData.collectionAliases.col_small, undefined);
    assert.ok(mockData.content.find(i => i.id === 'i3').collectionIds.includes('col_small'));

    // 3. Lead Proposal Deck HTML escapes XSS & renders packages
    const html = vaultPro.generateLeadProposalHtml(
        {
            username: 'test_brand',
            fullName: 'Test Swim Brand',
            bio: 'Clean luxury swimwear <script>alert(1)</script>',
            followers: 12500,
            categoryName: 'Resortwear & Swim'
        },
        {
            agency: vaultPro.DEFAULT_AGENCY_PROFILE,
            brandItems: [{ id: 'b1', views: 50000 }],
            referenceItems: [{ id: 'r1', username: 'ref_creator', views: 120000 }]
        }
    );
    assert.ok(html.includes('<!DOCTYPE html>'));
    assert.ok(!html.includes('<script>alert(1)</script>'), 'Proposal HTML must escape XSS in bio');
    assert.ok(html.includes('Prepared for <strong>@test_brand</strong>'));
    assert.ok(html.includes('Free Test') && html.includes('Starter') && html.includes('Campaign') && html.includes('Monthly Content'));
});

test('Lead Hunter Studio: session deduplication, mergeDuplicateSessions, mixed 3-media backfill & delete/restore', () => {
    const leadHunter = require(path.join(ROOT, 'leadHunterService.js'));

    // 1. Mixed 3-media selector & bidirectional backfill
    const mixCarousel = leadHunter.extractTwoReelsAndOnePost([
        { node: { id: 'r1', shortcode: 'r1', is_video: true, video_view_count: 15000, display_url: 'https://cdn.example.com/r1.jpg' } },
        { node: { id: 'r2', shortcode: 'r2', is_video: true, video_view_count: 12000, display_url: 'https://cdn.example.com/r2.jpg' } },
        { node: { id: 'r3', shortcode: 'r3', is_video: true, video_view_count: 9000, display_url: 'https://cdn.example.com/r3.jpg' } },
        { node: { id: 'c1', shortcode: 'c1', __typename: 'GraphSidecar', display_url: 'https://cdn.example.com/c1.jpg', edge_sidecar_to_children: { edges: [{ node: { id: 's1' } }, { node: { id: 's2' } }, { node: { id: 's3' } }] } } },
        { node: { id: 'c2', shortcode: 'c2', __typename: 'GraphSidecar', display_url: 'https://cdn.example.com/c2.jpg', edge_sidecar_to_children: { edges: [{ node: { id: 's4' } }, { node: { id: 's5' } }] } } }
    ], [], 'test_brand');
    assert.equal(mixCarousel.sampleMedia.length, 3);
    assert.equal(mixCarousel.sampleMedia.filter(m => m.mediaType === 'reel').length, 2);
    const car = mixCarousel.sampleMedia.find(m => m.mediaType === 'carousel');
    assert.ok(car && car.slideCount >= 3, 'Expected 2 reels + 1 carousel with slideCount >= 3');

    const zeroReels = leadHunter.extractTwoReelsAndOnePost([
        { node: { id: 'p1', shortcode: 'p1', is_video: false, display_url: 'https://cdn.example.com/p1.jpg' } },
        { node: { id: 'p2', shortcode: 'p2', is_video: false, display_url: 'https://cdn.example.com/p2.jpg' } },
        { node: { id: 'p3', shortcode: 'p3', is_video: false, display_url: 'https://cdn.example.com/p3.jpg' } },
        { node: { id: 'p4', shortcode: 'p4', is_video: false, display_url: 'https://cdn.example.com/p4.jpg' } }
    ], [], 'post_only_brand');
    assert.equal(zeroReels.sampleMedia.length, 3);
    assert.equal(zeroReels.sampleMedia.filter(m => m.mediaType === 'post').length, 3);

    const zeroPosts = leadHunter.extractTwoReelsAndOnePost([
        { node: { id: 'rv1', shortcode: 'rv1', is_video: true, display_url: 'https://cdn.example.com/rv1.jpg' } },
        { node: { id: 'rv2', shortcode: 'rv2', is_video: true, display_url: 'https://cdn.example.com/rv2.jpg' } },
        { node: { id: 'rv3', shortcode: 'rv3', is_video: true, display_url: 'https://cdn.example.com/rv3.jpg' } },
        { node: { id: 'rv4', shortcode: 'rv4', is_video: true, display_url: 'https://cdn.example.com/rv4.jpg' } }
    ], [], 'reel_only_brand');
    assert.equal(zeroPosts.sampleMedia.length, 3);
    assert.equal(zeroPosts.sampleMedia.filter(m => m.mediaType === 'reel').length, 3);

    const oneReelThreePosts = leadHunter.extractTwoReelsAndOnePost([
        { node: { id: 'or1', shortcode: 'or1', is_video: true, display_url: 'https://cdn.example.com/or1.jpg' } },
        { node: { id: 'op1', shortcode: 'op1', is_video: false, display_url: 'https://cdn.example.com/op1.jpg' } },
        { node: { id: 'op2', shortcode: 'op2', is_video: false, display_url: 'https://cdn.example.com/op2.jpg' } },
        { node: { id: 'op3', shortcode: 'op3', is_video: false, display_url: 'https://cdn.example.com/op3.jpg' } }
    ], [], 'mixed_backfill');
    assert.equal(oneReelThreePosts.sampleMedia.length, 3);
    assert.equal(oneReelThreePosts.sampleMedia.filter(m => m.mediaType === 'reel').length, 1);
    assert.equal(oneReelThreePosts.sampleMedia.filter(m => m.mediaType === 'post').length, 2);

    // 2. Session deduplication, mergeDuplicateSessions, and delete/restore roundtrip
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lh_dedupe_'));
    const tmpPool = path.join(tmpDir, 'pool.json');
    try {
        const r1 = leadHunter.upsertLeadsToPool(
            [{ username: 'brand_alpha', followers: 1200 }, { username: 'brand_beta', followers: 2200 }],
            { engine: 'suggest_snowball', seeds: ['alumar_modapraia'], sessionTitle: '❄️ @alumar_modapraia (2)', querySummary: '@alumar_modapraia • <5000 • ALL' },
            { poolFile: tmpPool }
        );
        const r2 = leadHunter.upsertLeadsToPool(
            [{ username: 'brand_beta', followers: 2300 }, { username: 'brand_gamma', followers: 1800 }],
            { engine: 'suggest_snowball', seeds: ['alumar_modapraia'], sessionTitle: '❄️ @alumar_modapraia (2)', querySummary: '@alumar_modapraia • <5000 • ALL' },
            { poolFile: tmpPool }
        );
        assert.equal(r1.sessionId, r2.sessionId, 'Re-running snowball on same seed must merge into single session');
        assert.equal(r2.mergedIntoExistingSession, true);

        const sessList = leadHunter.listSessions({ poolFile: tmpPool });
        assert.equal(sessList.length, 1);
        assert.equal(sessList[0].count, 3);

        // Simulate legacy duplicate session & verify mergeDuplicateSessions collapses them
        leadHunter.upsertLeadsToPool(
            [{ username: 'brand_delta', followers: 1500 }],
            { engine: 'suggest_snowball', seeds: ['alumar_modapraia'], forceNewSession: true, sessionTitle: '❄️ @alumar_modapraia (1)', querySummary: '@alumar_modapraia • <5000 • ALL' },
            { poolFile: tmpPool }
        );
        assert.equal(leadHunter.getPool({}, { poolFile: tmpPool }).duplicateSessionsCount, 1);
        const merged = leadHunter.mergeDuplicateSessions({ poolFile: tmpPool });
        assert.equal(merged.mergedGroups, 1);
        assert.equal(merged.removedSessions, 1);
        assert.equal(merged.sessions.length, 1);
        assert.equal(merged.sessions[0].count, 4);

        // Delete 1 lead with lossless snapshot & restore back to pool + session
        const cleared = leadHunter.clearPool('list', ['brand_gamma'], { poolFile: tmpPool });
        assert.equal(cleared.removed, 1);
        assert.equal(cleared.remaining, 3);
        assert.equal(cleared.removedLeads.length, 1);
        assert.equal(cleared.removedSessionLinks.length, 1);

        const restored = leadHunter.restoreLeadsToPool(cleared.removedLeads, cleared.removedSessionLinks, { poolFile: tmpPool });
        assert.equal(restored.success, true);
        assert.equal(restored.restoredCount, 1);
        assert.equal(restored.totalPool, 4);
        assert.equal(restored.sessions[0].count, 4);
    } finally {
        try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
    }
});
