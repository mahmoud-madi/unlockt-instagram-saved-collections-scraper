const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const zlib = require('node:zlib');
const axios = require('axios');

const ROOT = path.resolve(__dirname, '..');
const api = axios.create({
    baseURL: 'http://localhost:3000',
    proxy: false,
    httpAgent: new http.Agent({ keepAlive: false }),
    timeout: 30000,
    validateStatus: () => true
});

test('Random Viral Inspiration Reel (/api/saved/random) returns cached all-vault and collection-scoped items', async () => {
    const [rAll, rBrands] = await Promise.all([
        api.get('/api/saved/random?collectionId=all&onlyCached=1'),
        api.get('/api/saved/random?collectionId=all&onlyCached=0')
    ]);

    assert.equal(rAll.status, 200);
    assert.equal(rAll.data.success, true);
    assert.ok(rAll.data.poolSize > 0);
    assert.ok(rAll.data.item && rAll.data.item.id);
    assert.ok(typeof rAll.data.item.username === 'string');

    assert.equal(rBrands.status, 200);
    assert.equal(rBrands.data.success, true);
    assert.ok(rBrands.data.item && rBrands.data.item.id);
});

test('Vault Hygiene Audit (/api/vault/hygiene) scores vault health cleanly within SLA', async () => {
    const t0 = Date.now();
    const res = await api.get('/api/vault/hygiene');
    const ms = Date.now() - t0;

    assert.equal(res.status, 200);
    assert.equal(res.data.success, true);
    assert.ok(res.data.healthScore >= 0 && res.data.healthScore <= 100);
    assert.ok(res.data.metrics.totalItems > 0);
    assert.ok(res.data.metrics.duplicateCanonicalCount >= 0);
    assert.ok(Array.isArray(res.data.recommendations) && res.data.recommendations.length >= 1);
    assert.ok(ms < 500, `/api/vault/hygiene took ${ms}ms (expected < 500ms)`);
});

test('Bulk Organizer (/api/saved/bulk-action) validates input and performs zero-residue tag roundtrip', async () => {
    const [badEmpty, badAction] = await Promise.all([
        api.post('/api/saved/bulk-action', { itemIds: [], action: 'star' }),
        api.post('/api/saved/bulk-action', { itemIds: ['123'], action: 'invalidAction' })
    ]);
    assert.equal(badEmpty.status, 400);
    assert.equal(badAction.status, 400);

    const listRes = await api.get('/api/saved?limit=1');
    assert.equal(listRes.status, 200);
    const targetId = listRes.data.data[0]?.id;
    assert.ok(targetId, 'Expected at least 1 saved item for bulk test');

    const tag = '__unlockt_autotest__';
    try {
        const addRes = await api.post('/api/saved/bulk-action', {
            itemIds: [targetId],
            action: 'addTag',
            tag
        });
        assert.equal(addRes.status, 200);
        assert.equal(addRes.data.success, true);
        assert.equal(addRes.data.affectedCount, 1);

        const checkTagged = await api.get(`/api/saved?userTag=${encodeURIComponent(tag)}&limit=5`);
        assert.equal(checkTagged.status, 200);
        assert.ok(checkTagged.data.data.some(it => String(it.id) === String(targetId)));
    } finally {
        const remRes = await api.post('/api/saved/bulk-action', {
            itemIds: [targetId],
            action: 'removeTag',
            tag
        });
        assert.equal(remRes.status, 200);
        assert.equal(remRes.data.affectedCount, 1);
    }

    const verifyClean = await api.get(`/api/saved?userTag=${encodeURIComponent(tag)}&limit=5`);
    assert.equal(verifyClean.status, 200);
    assert.equal(verifyClean.data.data.length, 0, 'Test tag should be cleanly removed after roundtrip');
});

test('Compressed Snapshot Backup Manager (/api/backups/create & /api/backups) creates valid gzip archive', async () => {
    const createRes = await api.post('/api/backups/create');
    assert.equal(createRes.status, 200);
    assert.equal(createRes.data.success, true);
    const backup = createRes.data.backup;
    assert.ok(backup && backup.filename && backup.filename.endsWith('.json.gz'));
    assert.ok(backup.sizeBytes > 100);
    assert.ok(backup.counts.items > 0);

    const listRes = await api.get('/api/backups');
    assert.equal(listRes.status, 200);
    assert.equal(listRes.data.success, true);
    assert.ok(listRes.data.backups.some(b => b.filename === backup.filename));

    const backupFile = path.join(ROOT, 'data', 'backups', backup.filename);
    assert.ok(fs.existsSync(backupFile), `Expected backup file on disk: ${backupFile}`);
    const parsed = JSON.parse(zlib.gunzipSync(fs.readFileSync(backupFile)).toString('utf8'));
    assert.ok(parsed.saved && Array.isArray(parsed.saved.content));
    assert.ok(parsed.leads && typeof parsed.leads === 'object');
    assert.ok(parsed.analyses && typeof parsed.analyses === 'object');
    assert.ok(Array.isArray(parsed.remixes));
});

test('9:16 Reel Studio offline context & studio library listing (/api/reel-studio/context & /api/tools/studio-files)', async () => {
    const [ctxRes, qRes, libRes, badDelRes] = await Promise.all([
        api.get('/api/reel-studio/context'),
        api.get('/api/reel-studio/context?q=cars'),
        api.get('/api/tools/studio-files'),
        api.delete('/api/tools/studio-file/..%2Fbad.mp4')
    ]);

    assert.equal(ctxRes.status, 200);
    assert.equal(ctxRes.data.success, true);
    assert.ok(ctxRes.data.summary && typeof ctxRes.data.summary.totalSaved === 'number');
    assert.ok(Array.isArray(ctxRes.data.collections));
    assert.ok(Array.isArray(ctxRes.data.cachedReels) && ctxRes.data.cachedReels.length > 0);
    assert.ok(Array.isArray(ctxRes.data.cachedThumbs));

    const analyzed = Array.isArray(ctxRes.data.analyzedReels) ? ctxRes.data.analyzedReels : [];
    if (analyzed.length > 0) {
        assert.ok(analyzed[0].viralScore > 0, `Expected non-zero viralScore on analyzed reel, got ${analyzed[0].viralScore}`);
        assert.ok(typeof analyzed[0].hookType === 'string' && analyzed[0].hookType.length > 0, 'Expected non-empty hookType');
    }

    assert.equal(qRes.status, 200);
    assert.ok(Array.isArray(qRes.data.searchMatches) && qRes.data.searchMatches.length > 0, 'Expected searchMatches for ?q=cars');
    assert.ok(qRes.data.searchMatches[0].matchScore >= 50 && qRes.data.searchMatches[0].matchScore <= 98);

    const firstId = ctxRes.data.cachedReels[0].id;
    const itemRes = await api.get(`/api/reel-studio/context?itemId=${encodeURIComponent(firstId)}`);
    assert.equal(itemRes.status, 200);
    assert.equal(itemRes.data.focusedReel?.id, firstId);
    assert.ok(Array.isArray(itemRes.data.similarReels) && itemRes.data.similarReels.length > 0);
    assert.ok(itemRes.data.similarReels[0].similarityScore >= 35 && itemRes.data.similarReels[0].similarityScore <= 98);

    assert.equal(libRes.status, 200);
    assert.equal(libRes.data.success, true);
    assert.ok(Array.isArray(libRes.data.files));
    for (const f of libRes.data.files.slice(0, 5)) {
        assert.ok(typeof f.section === 'string' && f.section.length > 0);
        assert.ok(typeof f.fileUrl === 'string' && f.fileUrl.startsWith('/api/tools/studio-file/'));
        assert.ok(typeof f.downloadUrl === 'string' && f.downloadUrl.includes('?download=1'));
    }

    assert.equal(badDelRes.status, 400);
});

test('Warm SLA & Tools Palette Normalization (/api/reel-studio/context, /api/ai/similar, /api/search, /api/tools/palette)', async () => {
    // Prime context cache once
    const primeRes = await api.get('/api/reel-studio/context');
    assert.equal(primeRes.status, 200);
    const sampleId = primeRes.data.cachedReels?.[0]?.id;
    assert.ok(sampleId, 'Expected at least 1 cached reel for warm SLA checks');

    // Warm context + query + similar + semantic search timing
    const tCtx0 = Date.now();
    const ctxWarm = await api.get('/api/reel-studio/context');
    const ctxMs = Date.now() - tCtx0;

    const tQ0 = Date.now();
    const qWarm = await api.get('/api/reel-studio/context?q=cars');
    const qMs = Date.now() - tQ0;

    // Prime & warm AI similar and semantic search
    await api.get(`/api/ai/similar/${encodeURIComponent(sampleId)}`);
    const tSim0 = Date.now();
    const simWarm = await api.get(`/api/ai/similar/${encodeURIComponent(sampleId)}`);
    const simMs = Date.now() - tSim0;

    await api.post('/api/search', { query: 'luxury cars', limit: 20 });
    const tSearch0 = Date.now();
    const searchWarm = await api.post('/api/search', { query: 'luxury cars', limit: 20 });
    const searchMs = Date.now() - tSearch0;

    assert.equal(ctxWarm.status, 200);
    assert.equal(qWarm.status, 200);
    assert.equal(simWarm.status, 200);
    assert.equal(searchWarm.status, 200);
    assert.ok(ctxMs < 350, `Warm /api/reel-studio/context took ${ctxMs}ms (expected < 350ms)`);
    assert.ok(qMs < 350, `Warm /api/reel-studio/context?q=cars took ${qMs}ms (expected < 350ms)`);
    assert.ok(simMs < 250, `Warm /api/ai/similar/:id took ${simMs}ms (expected < 250ms)`);
    assert.ok(searchMs < 350, `Warm POST /api/search took ${searchMs}ms (expected < 350ms)`);

    // Tools palette normalized [r, g, b] check
    const palRes = await api.get(`/api/tools/palette/${encodeURIComponent(sampleId)}`);
    assert.equal(palRes.status, 200);
    if (palRes.data?.success && palRes.data?.palette?.palette) {
        for (const c of palRes.data.palette.palette) {
            assert.ok(Array.isArray(c) && c.length === 3, `Expected [r,g,b] array in API palette, got ${JSON.stringify(c)}`);
        }
    }
});

test('Unlockt Pro endpoints: Brief HTML & Editor ZIP, Hook Bank, Outliers, Audio, Auto-Organize, Agency Profile, Visual Embeddings & MCP', async () => {
    const [anRes, hbRes, outRes, audRes, profRes, embRes, mcpCfgRes, autoOrgRes] = await Promise.all([
        api.get('/api/analytics'),
        api.get('/api/ai/hook-bank?limit=15'),
        api.get('/api/analytics/outliers?limit=8'),
        api.get('/api/analytics/trending-audio?limit=10'),
        api.get('/api/agency-profile'),
        api.get('/api/embeddings/status'),
        api.get('/api/mcp/config'),
        api.post('/api/vault/auto-organize', { apply: false, limit: 8 })
    ]);

    assert.equal(anRes.status, 200);
    assert.ok(Array.isArray(anRes.data.analytics?.viralOutliers), 'Analytics must include viralOutliers');
    assert.ok(Array.isArray(anRes.data.analytics?.trendingAudio), 'Analytics must include trendingAudio');

    assert.equal(hbRes.status, 200);
    assert.equal(hbRes.data.success, true);
    assert.ok(Array.isArray(hbRes.data.hooks) && hbRes.data.hooks.length > 0, 'Expected hooks in Hook Bank');

    assert.equal(outRes.status, 200);
    assert.ok(Array.isArray(outRes.data.outliers));

    assert.equal(audRes.status, 200);
    assert.ok(Array.isArray(audRes.data.tracks));

    assert.equal(profRes.status, 200);
    assert.ok(profRes.data.profile && typeof profRes.data.profile.agencyName === 'string');

    assert.equal(embRes.status, 200);
    assert.equal(typeof embRes.data.visualIndexed, 'number');

    assert.equal(mcpCfgRes.status, 200);
    assert.ok(Array.isArray(mcpCfgRes.data.tools) && mcpCfgRes.data.tools.length >= 6);

    assert.equal(autoOrgRes.status, 200);
    assert.equal(autoOrgRes.data.apply, false);
    assert.ok(Array.isArray(autoOrgRes.data.suggestions));

    // Brief HTML & Editor ZIP streaming test on 2 items
    const listRes = await api.get('/api/saved?limit=2');
    const twoIds = (listRes.data.data || []).map(x => x.id).filter(Boolean);
    assert.ok(twoIds.length >= 1);

    const briefRes = await api.post('/api/briefs/export-html', { itemIds: twoIds, title: 'AutoTest Brief', saveToStudio: false });
    assert.equal(briefRes.status, 200);
    assert.equal(briefRes.data.success, true);
    assert.ok(typeof briefRes.data.html === 'string' && briefRes.data.html.includes('<!DOCTYPE html>'));

    const zipRes = await api.post('/api/briefs/export-editor-pack', { itemIds: twoIds, title: 'AutoTest Pack' }, { responseType: 'arraybuffer' });
    assert.equal(zipRes.status, 200);
    const zipBuf = Buffer.from(zipRes.data);
    assert.ok(zipBuf.length > 200 && zipBuf.slice(0, 2).toString('utf8') === 'PK', 'Expected valid ZIP header PK');

    // Live MCP JSON-RPC tool call
    const mcpRpc = await api.post('/api/mcp', {
        jsonrpc: '2.0',
        id: 99,
        method: 'tools/call',
        params: { name: 'search_vault', arguments: { query: 'luxury cars', limit: 3 } }
    });
    assert.equal(mcpRpc.status, 200);
    assert.ok(mcpRpc.data.result?.content?.[0]?.text);
});

test('Super AI Search API: NL count queries (Russian/Messi), Editing Styles, Explainability, MinAccuracy & Intelligence Status', async () => {
    const intelRes = await api.get('/api/search/intelligence-status');
    assert.equal(intelRes.status, 200);
    assert.equal(intelRes.data.success, true);
    assert.ok(intelRes.data.languages.russian > 0, 'Expected Russian/Cyrillic saves in vault');
    assert.ok(intelRes.data.languages.arabic > 0, 'Expected Arabic saves in vault');
    assert.ok(Array.isArray(intelRes.data.editingStyles) && intelRes.data.editingStyles.length >= 8);
    assert.equal(typeof intelRes.data.colorIndexedCount, 'number');
    assert.equal(typeof intelRes.data.neuralIndexedCount, 'number');

    // Warm up profile cache once
    await api.post('/api/search', { query: 'how many saved russian', limit: 50 });

    const tRu = Date.now();
    const ruRes = await api.post('/api/search', { query: 'how many saved russian', limit: 50 });
    const ruMs = Date.now() - tRu;

    const messiRes = await api.post('/api/search', { query: 'how much saved messi', limit: 50 });
    const styleRes = await api.post('/api/search', { query: 'dark moody speed ramp', searchType: 'style', minAccuracy: 40, limit: 50 });

    assert.equal(ruRes.status, 200);
    assert.equal(ruRes.data.queryAnswer?.isCountQuery, true);
    assert.ok(ruRes.data.queryAnswer?.totalMatches > 100, `Expected >100 Russian saves, got ${ruRes.data.queryAnswer?.totalMatches}`);
    assert.ok(ruRes.data.results[0].accuracyPct > 0);
    assert.ok(Array.isArray(ruRes.data.results[0].matchReasons) && ruRes.data.results[0].matchReasons.length > 0);
    assert.ok(ruMs < 350, `Warm Russian NL search took ${ruMs}ms (expected < 350ms)`);

    assert.equal(messiRes.status, 200);
    assert.equal(messiRes.data.queryAnswer?.isCountQuery, true);
    assert.ok(messiRes.data.results.length >= 1, 'Expected Messi search matches');
    assert.ok(Array.isArray(messiRes.data.results[0].matchReasons) && messiRes.data.results[0].matchReasons.length > 0);

    assert.equal(styleRes.status, 200);
    for (const r of (styleRes.data.results || []).slice(0, 10)) {
        assert.ok(r.accuracyPct >= 40, `Expected accuracyPct >= 40, got ${r.accuracyPct}`);
    }

    // HyperSearch v3: Exact-Phrase-First + Tier ordering + Zero substring leakage ("red bikini")
    const redBikiniRes = await api.post('/api/search', { query: 'red bikini', limit: 30 });
    assert.equal(redBikiniRes.status, 200);
    assert.ok(redBikiniRes.data.tierCounts && typeof redBikiniRes.data.tierCounts === 'object', 'Expected tierCounts on response');
    const rbResults = redBikiniRes.data.results || [];
    assert.ok(rbResults.length >= 2, 'Expected exact red bikini matches in vault');
    assert.equal(rbResults[0].tierRank, 1, 'Top result for "red bikini" must be Tier 1 exact phrase match');
    assert.ok(rbResults[0].accuracyPct >= 92, `Top Tier 1 accuracyPct must be >= 92, got ${rbResults[0].accuracyPct}`);
    for (let i = 1; i < rbResults.length; i++) {
        assert.ok(rbResults[i].tierRank >= rbResults[i - 1].tierRank, 'Results must be ordered by non-decreasing tierRank');
        if (rbResults[i].tierRank === rbResults[i - 1].tierRank) {
            assert.ok(rbResults[i].accuracyPct <= rbResults[i - 1].accuracyPct, 'Same-tier results must be sorted by descending accuracyPct');
        }
    }
    for (const r of rbResults) {
        const cap = String(r.caption || '').toLowerCase();
        if (cap.includes('ignored') && !/\bred\b/.test(cap) && !/\bbikini\b/.test(cap) && !r.visualColorMatch) {
            assert.fail(`Substring leak detected on caption: ${cap}`);
        }
    }
});

test('AI Viral Lab Pro v4 & Analytics Viral Intelligence APIs', async () => {
    const [anRes, viRes, bpRes, decRes, scoreRes] = await Promise.all([
        api.get('/api/analytics'),
        api.get('/api/ai/viral-intelligence'),
        api.get('/api/ai/blueprints'),
        api.post('/api/ai/decode-audience', { ideaText: 'fireworks at night in slow motion calm sky', durationSec: 12, deepAI: false }),
        api.post('/api/ai/score-draft', {
            hookA: 'Why 90% of fashion brands quit physical studios for AI prompts?',
            hookB: 'Hey guys welcome back to another video',
            script: 'Send this to a brand founder.',
            durationSec: 16,
            aiDoctor: false
        })
    ]);

    assert.equal(anRes.status, 200);
    assert.ok(anRes.data.analytics?.viralIntelligence, 'Expected analytics.viralIntelligence payload');
    assert.ok(Array.isArray(anRes.data.analytics.viralIntelligence.nicheHierarchy));

    assert.equal(viRes.status, 200);
    assert.equal(viRes.data.success, true);
    assert.ok(viRes.data.nicheHierarchy.length >= 4, 'Expected at least 4 macro niches');
    assert.ok(viRes.data.audiencePsychology.length >= 5, 'Expected at least 5 psychographic archetypes');
    assert.ok(viRes.data.visualColorDna.length >= 3, 'Expected HSV color DNA mood buckets');

    assert.equal(bpRes.status, 200);
    assert.ok(Array.isArray(bpRes.data.blueprints));

    assert.equal(decRes.status, 200);
    assert.equal(decRes.data.success, true);
    assert.equal(decRes.data.routing?.primaryArchetype?.id, 'hypnotic_calm');
    assert.ok(/calm|decompression|night/i.test(decRes.data.routing?.paradoxAudience?.cohortName || ''));
    assert.equal(Object.keys(decRes.data.routing?.mosseriSignals || {}).length, 6);

    assert.equal(scoreRes.status, 200);
    assert.equal(scoreRes.data.success, true);
    assert.equal(scoreRes.data.winner, 'A');
    assert.equal(scoreRes.data.retentionCurve?.length, 5);
    assert.equal(Object.keys(scoreRes.data.mosseriSignals || {}).length, 6);

    // v4.5 CLIP Image-to-Image Visual Twins, Opportunities Radar & Local Blueprint Roundtrip
    const savedSample = await api.get('/api/saved?limit=1');
    const realId = savedSample.data?.data?.[0]?.id;
    assert.ok(realId, 'Expected at least 1 saved item for live CLIP twin verification');

    const [clipRes, decItemRes, oppRes, bpCreateRes] = await Promise.all([
        api.get(`/api/ai/clip-visual-twins/${encodeURIComponent(realId)}?limit=4`),
        api.post('/api/ai/decode-audience', { itemId: realId, deepAI: false }),
        api.get('/api/ai/opportunities'),
        api.post('/api/ai/micro-niche-blueprint', {
            macroNiche: 'Fashion, Modeling & Visual Lookbooks',
            microNiche: 'Studio & AI Modeling Campaigns',
            customTopic: '__test_voxo_local_bp__',
            mode: 'local',
            language: 'en'
        })
    ]);

    assert.equal(clipRes.status, 200);
    assert.equal(clipRes.data.success, true);
    assert.ok(clipRes.data.indexedCount >= 15000, `Expected >=15000 CLIP vectors, got ${clipRes.data.indexedCount}`);
    assert.ok(Array.isArray(clipRes.data.twins) && clipRes.data.twins.length >= 1, 'Expected CLIP visual twins');
    assert.ok(clipRes.data.elapsedMs < 150, `CLIP twin search took ${clipRes.data.elapsedMs}ms (expected < 150ms)`);

    assert.equal(decItemRes.status, 200);
    assert.ok(Array.isArray(decItemRes.data.routing?.clipVisualTwins) && decItemRes.data.routing.clipVisualTwins.length >= 1);
    assert.ok(Array.isArray(decItemRes.data.routing?.classifierTags) && decItemRes.data.routing.classifierTags.length >= 3);

    assert.equal(oppRes.status, 200);
    assert.equal(oppRes.data.success, true);
    assert.ok(Array.isArray(oppRes.data.topOpportunities) && oppRes.data.topOpportunities.length >= 3);

    assert.equal(bpCreateRes.status, 200);
    assert.equal(bpCreateRes.data.blueprint?.engineMode, 'local_vault');
    const createdBpId = bpCreateRes.data.blueprint?.id;
    if (createdBpId) {
        const delRes = await api.delete(`/api/ai/blueprints/${encodeURIComponent(createdBpId)}`);
        assert.equal(delRes.status, 200);
    }
});

test('Creator OS v8 & Local Media AI APIs: 2D Galaxy, SimHash Dedupe, Creator Spy, Moodboards, Pipeline & NLE', async () => {
    const [galaxyRes, dedupeRes, spyRes, maiStatusRes, cachedSample] = await Promise.all([
        api.get('/api/creator-os/clip-galaxy?limit=400'),
        api.get('/api/creator-os/duplicates?threshold=0.96&maxGroups=15'),
        api.get('/api/creator-os/creator-spy?limit=5'),
        api.get('/api/media-ai/status'),
        api.get('/api/saved/random?collectionId=all&onlyCached=1')
    ]);

    assert.equal(galaxyRes.status, 200);
    assert.equal(galaxyRes.data.success, true);
    assert.ok(Array.isArray(galaxyRes.data.points) && galaxyRes.data.points.length >= 100);

    assert.equal(dedupeRes.status, 200);
    assert.equal(dedupeRes.data.success, true);
    assert.ok(Array.isArray(dedupeRes.data.groups));

    assert.equal(spyRes.status, 200);
    assert.equal(spyRes.data.success, true);
    assert.ok(Array.isArray(spyRes.data.creators) && spyRes.data.creators.length >= 1);

    assert.equal(maiStatusRes.status, 200);
    assert.equal(maiStatusRes.data.success, true);

    // Moodboard create -> list -> HTML export (persist:false) -> delete
    let mbId = null;
    try {
        const mbCreate = await api.post('/api/creator-os/moodboards', {
            title: '__feature_test_board_v8__',
            nodes: [{ id: 'n1', kind: 'note', text: 'Demo', x: 20, y: 20 }],
            edges: []
        });
        assert.equal(mbCreate.status, 200);
        mbId = mbCreate.data.board?.id;
        assert.ok(mbId);
        const mbHtml = await api.post(`/api/creator-os/moodboards/${encodeURIComponent(mbId)}/export-html`, { persist: false });
        assert.equal(mbHtml.status, 200);
        assert.equal(mbHtml.data?.success, true);
        assert.ok(String(mbHtml.data?.html || '').includes('__feature_test_board_v8__'));
    } finally {
        if (mbId) {
            const mbDel = await api.delete(`/api/creator-os/moodboards/${encodeURIComponent(mbId)}`);
            assert.equal(mbDel.status, 200);
        }
    }

    // Pipeline card create -> .ics export -> delete
    let cardId = null;
    try {
        const pipeCreate = await api.post('/api/creator-os/pipeline', {
            title: '__feature_test_pipe_v8__',
            stage: 'trial_reel',
            scheduledDate: '2026-12-22',
            hookA: 'Test Hook'
        });
        assert.equal(pipeCreate.status, 200);
        cardId = pipeCreate.data.card?.id;
        assert.ok(cardId);
        const icsRes = await api.get('/api/creator-os/pipeline/export.ics');
        assert.equal(icsRes.status, 200);
        assert.ok(String(icsRes.data).includes('__feature_test_pipe_v8__'));
    } finally {
        if (cardId) {
            const pipeDel = await api.delete(`/api/creator-os/pipeline/${encodeURIComponent(cardId)}`);
            assert.equal(pipeDel.status, 200);
        }
    }

    // NLE export + waveform on a cached item if available
    const cachedId = cachedSample.data?.item?.id;
    if (cachedId) {
        const [nleFcpxml, nleEdl, waveRes] = await Promise.all([
            api.post('/api/media-ai/export-nle', { itemId: cachedId, format: 'fcpxml', beats: [1.0, 2.0] }),
            api.post('/api/media-ai/export-nle', { itemId: cachedId, format: 'edl', beats: [1.0] }),
            api.get(`/api/media-ai/waveform/${encodeURIComponent(cachedId)}`)
        ]);
        assert.equal(nleFcpxml.status, 200);
        assert.equal(nleFcpxml.data?.success, true);
        assert.ok(String(nleFcpxml.data.content || '').includes('<fcpxml'));
        assert.equal(nleEdl.status, 200);
        assert.equal(nleEdl.data?.success, true);
        assert.ok(String(nleEdl.data.content || '').includes('FCM: NON-DROP FRAME'));
        assert.equal(waveRes.status, 200);
        assert.equal(waveRes.data.success, true);
        assert.ok(Array.isArray(waveRes.data.waveformPeaks) && waveRes.data.waveformPeaks.length >= 24);
    }
});

test('Lead Hunter Studio APIs: status, collection/@tag mining, CLIP visual lookalikes & Excel/PDF exports', async () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const poolFile = path.join(__dirname, '..', 'data', 'lead_hunter_pool.json');
    const studioDir = path.join(__dirname, '..', 'downloads', 'studio');
    const hadPoolBackup = fs.existsSync(poolFile) ? fs.readFileSync(poolFile, 'utf8') : null;
    const createdExports = [];

    try {
        const [statusRes, mineRes, clipRes, geoRes, bulkRes] = await Promise.all([
            api.get('/api/lead-hunter/status'),
            api.post('/api/lead-hunter/mine-collections', {
                collectionQuery: 'Russian, Models',
                extractOwners: true,
                extractCaptionMentions: true,
                excludeMegaBrands: true,
                limit: 25,
                autoStage: true
            }),
            api.post('/api/lead-hunter/clip-visual', {
                queryText: 'editorial swimwear beach photoshoot',
                topK: 30,
                autoStage: false
            }),
            api.post('/api/lead-hunter/niche-geo', {
                nicheQuery: 'independent swimwear brand',
                country: 'GB',
                enrichTopN: 0,
                autoStage: false
            }),
            api.post('/api/lead-hunter/import-bulk', {
                rawText: '@__feature_test_brand_uk__, https://instagram.com/fashionnova',
                countryHint: 'GB',
                enrichTopN: 0,
                useMonid: false,
                excludeMegaBrands: true
            })
        ]);

        assert.equal(statusRes.status, 200);
        assert.equal(statusRes.data.success, true);

        assert.equal(mineRes.status, 200);
        assert.equal(mineRes.data.success, true);
        assert.ok(Array.isArray(mineRes.data.leads) && mineRes.data.leads.length >= 1, 'Expected leads mined from saved collections');

        assert.equal(clipRes.status, 200);
        assert.equal(clipRes.data.success, true);
        assert.ok(Array.isArray(clipRes.data.leads) && clipRes.data.leads.length >= 1, 'Expected CLIP visual lookalike accounts');

        assert.equal(geoRes.status, 200);
        assert.equal(geoRes.data.success, true);
        assert.ok(geoRes.data.matchedCount >= 1, `Expected live UK swimwear discovery via Monid tinyfish, got ${geoRes.data.matchedCount} (warnings: ${JSON.stringify(geoRes.data.warnings || [])})`);

        assert.equal(bulkRes.status, 200);
        assert.equal(bulkRes.data.success, true);
        assert.equal(bulkRes.data.importedCount, 1);
        assert.ok(bulkRes.data.sessionId, 'Expected standalone sessionId returned for bulk import');

        // Verify sessions endpoints (list -> filter -> rename -> delete)
        const [sessListRes, sessPoolRes, sessRenameRes] = await Promise.all([
            api.get('/api/lead-hunter/sessions'),
            api.get(`/api/lead-hunter/pool?sessionId=${encodeURIComponent(bulkRes.data.sessionId)}`),
            api.post(`/api/lead-hunter/sessions/${encodeURIComponent(bulkRes.data.sessionId)}/rename`, { title: '__renamed_test_sess__' })
        ]);
        assert.equal(sessListRes.status, 200);
        assert.ok(Array.isArray(sessListRes.data.sessions) && sessListRes.data.sessions.length >= 1);
        assert.equal(sessPoolRes.status, 200);
        assert.equal(sessPoolRes.data.leads.length, 1);
        assert.equal(sessRenameRes.status, 200);
        assert.equal(sessRenameRes.data.session?.title, '__renamed_test_sess__');

        const sessDelRes = await api.delete(`/api/lead-hunter/sessions/${encodeURIComponent(bulkRes.data.sessionId)}?deleteLeads=0`);
        assert.equal(sessDelRes.status, 200);

        const updRes = await api.post('/api/lead-hunter/pool/update', {
            username: '__feature_test_brand_uk__',
            email: 'hello@testukbrand.co.uk',
            aiPitch: 'Updated VOXO custom pitch'
        });
        assert.equal(updRes.status, 200);
        assert.equal(updRes.data.lead?.email, 'hello@testukbrand.co.uk');

        const topHandles = mineRes.data.leads.slice(0, 5).map(l => l.username);
        const selRes = await api.post('/api/lead-hunter/pool/select', { usernames: topHandles, selected: true });
        assert.equal(selRes.status, 200);
        assert.ok(selRes.data.selectedCount >= topHandles.length);

        const [xlRes, pdfRes] = await Promise.all([
            api.post('/api/lead-hunter/export-excel', {
                usernames: topHandles,
                title: '__test_lh_portfolio__',
                slug: 'unit_test'
            }),
            api.post('/api/lead-hunter/export-pdf', {
                usernames: topHandles,
                title: '__test_lh_portfolio__',
                slug: 'unit_test',
                captureScreenshots: false
            })
        ]);

        assert.equal(xlRes.status, 200);
        assert.equal(xlRes.data.success, true);
        assert.ok(xlRes.data.filename && xlRes.data.filename.endsWith('.xlsx'));
        createdExports.push(xlRes.data.filename);

        assert.equal(pdfRes.status, 200);
        assert.equal(pdfRes.data.success, true);
        assert.ok(pdfRes.data.filename && pdfRes.data.filename.endsWith('.pdf'));
        assert.ok(pdfRes.data.pages >= 2);
        createdExports.push(pdfRes.data.filename);
    } finally {
        if (hadPoolBackup !== null) {
            try { fs.writeFileSync(poolFile, hadPoolBackup, 'utf8'); } catch (_) {}
        } else {
            try { if (fs.existsSync(poolFile)) fs.unlinkSync(poolFile); } catch (_) {}
        }
        for (const fn of createdExports) {
            try {
                const fp = path.join(studioDir, fn);
                if (fs.existsSync(fp)) fs.unlinkSync(fp);
            } catch (_) {}
        }
    }
});
