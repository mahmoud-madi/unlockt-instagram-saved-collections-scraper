const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const axios = require('axios');

const BASE_URL = 'http://localhost:3000';
const api = axios.create({
    baseURL: BASE_URL,
    proxy: false,
    httpAgent: new http.Agent({ keepAlive: false }),
    timeout: 20000,
    validateStatus: () => true
});

function rawHttpGet(pathUrl, acceptGzip = true) {
    return new Promise((resolve, reject) => {
        const t0 = Date.now();
        const req = http.get({
            hostname: 'localhost',
            port: 3000,
            path: pathUrl,
            headers: acceptGzip ? { 'Accept-Encoding': 'gzip' } : { 'Accept-Encoding': 'identity' }
        }, (res) => {
            const chunks = [];
            res.on('data', c => chunks.push(c));
            res.on('end', () => {
                resolve({
                    status: res.statusCode,
                    ms: Date.now() - t0,
                    encoding: res.headers['content-encoding'] || 'none',
                    wireBytes: Buffer.concat(chunks).length
                });
            });
        });
        req.on('error', reject);
    });
}

test('API Health & Performance SLAs', async () => {
    const rStatus = await api.get('/api/status');
    assert.equal(rStatus.status, 200);
    assert.equal(rStatus.data.connected, true);

    const tCache = Date.now();
    const rCache = await api.get('/api/cache-stats');
    const cacheMs = Date.now() - tCache;
    assert.equal(rCache.status, 200);
    assert.equal(rCache.data.success, true);
    assert.ok(rCache.data.stats.cachedCount > 0);
    assert.ok(cacheMs < 300, `/api/cache-stats took ${cacheMs}ms (expected < 300ms)`);

    const tVh = Date.now();
    const rVh = await api.get('/api/tools/vault-health');
    const vhMs = Date.now() - tVh;
    assert.equal(rVh.status, 200);
    assert.ok(vhMs < 300, `/api/tools/vault-health took ${vhMs}ms (expected < 300ms)`);
    for (const k of ['lancedb', 'tesseract', 'fuse', 'colorthief', 'musicMetadata', 'sentiment', 'ffmpeg', 'geminiApi']) {
        assert.equal(rVh.data.engines[k], true, `Expected engine ${k} to be active`);
    }

    const rSelf = await api.get('/api/diagnostics/selftest');
    assert.equal(rSelf.status, 200);
    assert.equal(rSelf.data.success, true);
    assert.equal(rSelf.data.allPassed, true, `Self-test failed: ${JSON.stringify(rSelf.data.checks)}`);

    const tCand = Date.now();
    const rCand = await api.get('/api/ai/vault-candidates?limit=10');
    const candMs = Date.now() - tCand;
    assert.equal(rCand.status, 200);
    assert.ok(rCand.data.items.length > 0);
    assert.ok(candMs < 500, `/api/ai/vault-candidates took ${candMs}ms (expected < 500ms)`);

    const tCols = Date.now();
    const rCols = await api.get('/api/collections');
    const colsMs = Date.now() - tCols;
    assert.equal(rCols.status, 200);
    assert.ok(rCols.data.instagramCollections.length > 0);
    assert.ok(rCols.data.smartCollections.length >= 4);
    assert.ok(colsMs < 500, `/api/collections took ${colsMs}ms (expected < 500ms)`);

    const tSum = Date.now();
    const rSum = await api.get('/api/collections-folder/status?summaryOnly=1');
    const sumMs = Date.now() - tSum;
    const sumBytes = Buffer.byteLength(JSON.stringify(rSum.data));
    assert.equal(rSum.status, 200);
    assert.equal(rSum.data.summaryOnly, true);
    assert.ok(sumBytes < 5000, `summaryOnly payload was ${sumBytes} bytes (expected < 5000)`);
    assert.ok(sumMs < 100, `summaryOnly took ${sumMs}ms (expected < 100ms)`);
});

test('Gzip compression reduces JSON and static asset wire size by >50%', async () => {
    for (const ep of ['/api/leads', '/api/collections', '/app.js']) {
        const [gz, plain] = await Promise.all([rawHttpGet(ep, true), rawHttpGet(ep, false)]);
        assert.equal(gz.status, 200);
        assert.equal(gz.encoding, 'gzip', `${ep} should return content-encoding: gzip`);
        const savedRatio = 1 - (gz.wireBytes / plain.wireBytes);
        assert.ok(savedRatio > 0.5, `${ep} saved ${(savedRatio * 100).toFixed(1)}% (expected > 50%)`);
    }
});

test('Saved content pagination clamping, filters, and Analytics count parity', async () => {
    const rClamp = await api.get('/api/saved?page=-1&limit=999999');
    assert.equal(rClamp.status, 200);
    assert.equal(rClamp.data.pagination.currentPage, 1);
    assert.ok(rClamp.data.data.length > 0 && rClamp.data.data.length <= 2000);

    const [rCar, rCached, rAnalyzed, rQ, rAn] = await Promise.all([
        api.get('/api/saved?type=carousel&limit=5'),
        api.get('/api/saved?type=cached&limit=5'),
        api.get('/api/saved?type=analyzed&limit=5'),
        api.get('/api/saved?q=marketing&limit=5'),
        api.get('/api/analytics')
    ]);

    assert.equal(rCar.status, 200);
    assert.ok(rCar.data.data.length > 0);
    assert.equal(rCached.status, 200);
    assert.equal(rCached.data.data[0].hasLocalVideo, true);
    assert.equal(rAnalyzed.status, 200);
    assert.ok(rAnalyzed.data.data.length > 0);
    assert.equal(rQ.status, 200);
    assert.ok(rQ.data.data.length > 0);

    // Parity between /api/saved stats and /api/analytics byType
    assert.equal(rClamp.data.stats.carousels, rAn.data.analytics.byType.carousels);
    assert.equal(rClamp.data.stats.singlePosts, rAn.data.analytics.byType.posts);
});

test('AI Search modes, Arabic normalization, scoping, sorting, and mode sanitization', async () => {
    const [sAr, sImg, sAud, sColSort, sInvalid] = await Promise.all([
        api.post('/api/search', { query: 'هوكس تسويق', searchType: 'semantic', sortBy: 'relevance' }),
        api.post('/api/search', { query: 'fashion', searchType: 'image', filters: ['has:cached'] }),
        api.post('/api/search', { query: 'original', searchType: 'audio' }),
        api.post('/api/search', { query: 'brand', searchType: 'text', collectionId: 'all', sortBy: 'views' }),
        api.post('/api/search', { query: 'marketing', searchType: 'invalid_mode' })
    ]);

    assert.equal(sAr.status, 200);
    assert.ok(sAr.data.results.length > 0);
    assert.ok(Array.isArray(sAr.data.matchedCollections) && sAr.data.matchedCollections.length > 0);

    assert.equal(sImg.status, 200);
    assert.ok(sImg.data.results.length > 0);

    assert.equal(sAud.status, 200);
    assert.ok(sAud.data.results.length > 0);

    assert.equal(sColSort.status, 200);
    if (sColSort.data.results.length >= 2) {
        assert.ok(Number(sColSort.data.results[0].views || 0) >= Number(sColSort.data.results[1].views || 0));
    }

    assert.equal(sInvalid.status, 200);
    assert.equal(sInvalid.data.searchType, 'semantic');
    assert.ok(sInvalid.data.results.length > 0);
});

test('Analytics structure, scoping, empty collection fallback, and non-mutation invariant', async () => {
    const before = await api.post('/api/search', { query: 'a', searchType: 'text', sortBy: 'newest' });
    const idsBefore = (before.data.results || []).slice(0, 5).map(r => r.id);

    const [anAll, anBrands, anEmpty] = await Promise.all([
        api.get('/api/analytics'),
        api.get('/api/analytics?collectionId=all&range=90d'),
        api.get('/api/analytics?collectionId=nonexistent_collection_xyz&range=30d')
    ]);

    const after = await api.post('/api/search', { query: 'a', searchType: 'text', sortBy: 'newest' });
    const idsAfter = (after.data.results || []).slice(0, 5).map(r => r.id);

    assert.equal(anAll.status, 200);
    const a = anAll.data.analytics;
    assert.ok(a.storageUsed > 0);
    assert.equal(a.hourlyDistribution.length, 24);
    assert.equal(a.dayOfWeekDistribution.length, 7);
    assert.ok(a.topCollections.length > 0);
    assert.ok(a.topViralReels.length > 0);
    assert.ok(Array.isArray(a.durationBuckets) && a.durationBuckets.length === 5, 'Expected 5 Reel durationBuckets');
    assert.ok(Array.isArray(a.collectionOverlap), 'Expected collectionOverlap array');
    assert.ok(Array.isArray(a.forgottenGold), 'Expected forgottenGold array');
    assert.ok(a.creatorConcentration && typeof a.creatorConcentration.explorerScorePct === 'number', 'Expected creatorConcentration');
    assert.ok(a.dataIntegrity && typeof a.dataIntegrity.missingViewsCount === 'number', 'Expected dataIntegrity');
    assert.ok(a.weekdayHourHeatmap && Array.isArray(a.weekdayHourHeatmap.cells) && a.weekdayHourHeatmap.cells.length === 42, 'Expected 42 weekdayHourHeatmap cells');
    assert.ok(a.contentPerformance?.carousels && typeof a.contentPerformance.carousels.count === 'number', 'Expected carousels performance');

    assert.equal(anBrands.status, 200);
    assert.ok(anBrands.data.analytics.totalSaved > 0);
    assert.ok(anBrands.data.analytics.totalSaved < a.totalSaved);

    assert.equal(anEmpty.status, 200);
    assert.equal(anEmpty.data.analytics.totalSaved, 0);

    assert.deepEqual(idsBefore, idsAfter, 'Analytics queries must not mutate in-memory content order');
});

test('Super Tools Hub, AI Lab, and Brand Leads CRM APIs', async () => {
    const [fz, sentAr, sentEmpty, cand, analyses, remixes, leads, leadHist] = await Promise.all([
        api.get('/api/tools/fuzzy-search?q=marketng'),
        api.post('/api/tools/sentiment', { text: 'اسرار النجاح في التسويق الرقمي! احصل على خصم حصري الآن' }),
        api.post('/api/tools/sentiment', {}),
        api.get('/api/ai/vault-candidates?filter=cached&limit=3'),
        api.get('/api/ai/analyses'),
        api.get('/api/ai/remixes'),
        api.get('/api/leads?collectionId=all'),
        api.get('/api/leads/history/nonexistent_user_xyz')
    ]);

    assert.equal(fz.status, 200);
    assert.ok(fz.data.results.length > 0);

    assert.equal(sentAr.status, 200);
    assert.equal(sentAr.data.sentiment.detectedLanguage, 'Arabic');
    assert.ok(sentAr.data.sentiment.hookPowerScore > 0);

    assert.equal(sentEmpty.status, 200);
    assert.equal(sentEmpty.data.sentiment.score, 0);

    assert.equal(analyses.status, 200);
    assert.equal(typeof analyses.data.analyses, 'object');
    assert.equal(remixes.status, 200);
    assert.ok(Array.isArray(remixes.data.remixes));

    assert.equal(leads.status, 200);
    assert.ok(leads.data.stats.totalBrands > 0);
    assert.ok(leads.data.stats.hygiene && typeof leads.data.stats.hygiene.readyToPitchCount === 'number', 'Expected stats.hygiene summary');
    assert.equal(leadHist.status, 200);
    assert.deepEqual(leadHist.data.history, []);

    const hygDry = await api.post('/api/leads/hygiene-clean', { dryRun: true });
    assert.equal(hygDry.status, 200);
    assert.equal(hygDry.data.dryRun, true);
    assert.equal(typeof hygDry.data.totalScanned, 'number');

    const cachedItem = (cand.data.items || [])[0];
    assert.ok(cachedItem && cachedItem.id, 'Expected at least 1 cached candidate reel');
    const cid = encodeURIComponent(cachedItem.id);
    const [pal, aud, foren, missingForen] = await Promise.all([
        api.get(`/api/tools/palette/${cid}`),
        api.get(`/api/tools/audio-inspect/${cid}`),
        api.get(`/api/tools/forensic-measure/${cid}`),
        api.get('/api/tools/forensic-measure/nonexistent_999')
    ]);
    assert.equal(pal.status, 200);
    assert.match(pal.data.palette?.dominantHex || '', /^#[0-9a-f]{6}$/i);
    assert.equal(aud.status, 200);
    assert.ok(aud.data.audio && aud.data.audio.durationSeconds >= 0);
    assert.equal(foren.status, 200);
    assert.equal(foren.data.success, true);
    assert.equal(missingForen.status, 200);
    assert.equal(missingForen.data.success, false);
});

test('Security hardening: SSRF, path traversal, and cross-site mutation blocked', async () => {
    const [ssrfLoop, ssrfExt, travRoot, travThumb, csrf] = await Promise.all([
        api.get('/api/proxy-image?url=http://127.0.0.1:3000/api/status'),
        api.get('/api/proxy-image?url=https://evil.example.com/a.jpg'),
        rawHttpGet('/..%2fserver.js', false),
        rawHttpGet('/api/thumbnails/../../server.js', false),
        api.post('/api/search', { query: 'test' }, { headers: { 'sec-fetch-site': 'cross-site' } })
    ]);

    assert.equal(ssrfLoop.status, 400);
    assert.equal(ssrfExt.status, 400);
    assert.equal(travRoot.status, 404);
    assert.equal(travThumb.status, 404);
    assert.equal(csrf.status, 403);
});

test('True Outliers, Collection Duplicates, Unknown Metrics & Lead Proposal Endpoints', async () => {
    const [dupRes, mergeBadRes, outCreatorRes, anRes, leadsRes, nopePropRes] = await Promise.all([
        api.get('/api/collections/duplicates'),
        api.post('/api/collections/merge', {}),
        api.get('/api/analytics/outliers?mode=creator&limit=10'),
        api.get('/api/analytics'),
        api.get('/api/leads'),
        api.get('/api/leads/proposal/__nope__')
    ]);

    assert.equal(dupRes.status, 200);
    assert.equal(dupRes.data.success, true);
    assert.ok(Array.isArray(dupRes.data.groups), 'Expected groups array');

    assert.equal(mergeBadRes.status, 400);

    assert.equal(outCreatorRes.status, 200);
    assert.equal(outCreatorRes.data.success, true);
    for (const o of (outCreatorRes.data.outliers || [])) {
        assert.equal(o.baselineType, 'creator');
    }

    assert.equal(anRes.status, 200);
    const a = anRes.data.analytics;
    assert.ok(a.engagement?.coverage && typeof a.engagement.coverage.reelsWithViews === 'number', 'Expected engagement.coverage');
    assert.equal(typeof a.dataIntegrity?.viewsNotApplicableCount, 'number', 'Expected viewsNotApplicableCount');

    assert.equal(nopePropRes.status, 404);

    const firstLead = Array.isArray(leadsRes.data?.leads) ? leadsRes.data.leads[0] : null;
    assert.ok(firstLead?.username, 'Expected at least one CRM lead for proposal endpoint');
    const propRes = await api.get(`/api/leads/proposal/${encodeURIComponent(firstLead.username)}`);
    assert.equal(propRes.status, 200);
    assert.match(String(propRes.headers['content-type'] || ''), /text\/html/);
    assert.ok(String(propRes.data).includes('Prepared for'));
});

test('Lead Hunter Studio: sort/mediaFilter pool query, duplicate count & restore validation', async () => {
    const [poolRes, restoreBadRes] = await Promise.all([
        api.get('/api/lead-hunter/pool?sortBy=followers_asc&mediaFilter=all'),
        api.post('/api/lead-hunter/pool/restore', {})
    ]);

    assert.equal(poolRes.status, 200);
    assert.equal(poolRes.data.success, true);
    assert.equal(typeof poolRes.data.duplicateSessionsCount, 'number', 'Expected duplicateSessionsCount');
    assert.ok(Array.isArray(poolRes.data.leads), 'Expected leads array');

    assert.equal(restoreBadRes.status, 400);
});
