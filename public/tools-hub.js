/**
 * Unlockt Open Source Creator & Media Studio Controller
 * Frontend coordinator for local FFmpeg 2025, yt-dlp, edge-tts, Sharp,
 * Tesseract OCR, ColorThief, Music-Metadata, and Gemini Audio/Vision engines.
 */

let selectedToolReelId = null;
let _cachedDropdownItems = [];
let _lastTranscriptText = '';

function fmtBytesMB(bytes) {
    return `${(Number(bytes || 0) / (1024 * 1024)).toFixed(2)} MB`;
}

function getSelectedToolItem() {
    if (!selectedToolReelId) return null;
    return _cachedDropdownItems.find(i => String(i.id) === String(selectedToolReelId)) ||
        (window.state?.savedContent || []).find(i => String(i.id) === String(selectedToolReelId)) ||
        (window.state?.allContent || []).find(i => String(i.id) === String(selectedToolReelId)) ||
        { id: selectedToolReelId };
}

function switchToolsHubTab(tabName, btnEl) {
    document.querySelectorAll('.toolshub-tab-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelectorAll('.toolshub-panel').forEach(panel => panel.classList.remove('active'));

    if (btnEl) {
        btnEl.classList.add('active');
    } else {
        const matchBtn = document.querySelector(`.toolshub-tab-btn[onclick*="'${tabName}'"]`);
        if (matchBtn) matchBtn.classList.add('active');
    }
    const target = document.getElementById(`toolsPanel_${tabName}`);
    if (target) target.classList.add('active');
}
window.switchToolsHubTab = switchToolsHubTab;

/**
 * Initialize Tools Hub View
 */
function initToolsHubView() {
    populateToolCollectionFilter();
    populateReelDropdown();
    loadToolsVaultHealth();
}
window.initToolsHubView = initToolsHubView;

function populateToolCollectionFilter() {
    const sel = document.getElementById('toolReelCollectionSelect');
    const ytColSel = document.getElementById('ytDlpCollectionSelect');
    const cols = [...(window.state?.collections || [])].filter(c => c.type !== 'smart').sort((a, b) => (b.count || 0) - (a.count || 0));
    if (cols.length === 0) return;
    if (sel) {
        const prev = sel.value || 'all';
        sel.innerHTML = `<option value="all">🌐 All Collections (${(window.state?.allContent || []).length})</option>` +
            cols.map(c => `<option value="${escapeHtml(String(c.id))}">📁 ${escapeHtml(c.name)} (${c.count || 0})</option>`).join('');
        sel.value = [...sel.options].some(o => o.value === prev) ? prev : 'all';
    }
    if (ytColSel) {
        const prevYt = ytColSel.value || '';
        ytColSel.innerHTML = `<option value="">📁 Uncategorized (Inbox)</option>` +
            cols.map(c => `<option value="${escapeHtml(String(c.id))}">📁 ${escapeHtml(c.name)}</option>`).join('');
        ytColSel.value = [...ytColSel.options].some(o => o.value === prevYt) ? prevYt : '';
    }
}

async function populateReelDropdown() {
    const select = document.getElementById('toolReelSelect');
    if (!select) return;

    const collectionId = document.getElementById('toolReelCollectionSelect')?.value || 'all';
    const q = (document.getElementById('toolReelFilterInput')?.value || '').trim();
    const onlyCached = document.getElementById('toolOnlyCachedCheck')?.checked !== false;

    let items = [];
    try {
        const params = new URLSearchParams({
            collectionId,
            q,
            filter: onlyCached ? 'cached' : 'all',
            sort: 'views',
            limit: '80'
        });
        const res = await fetch(`/api/ai/vault-candidates?${params.toString()}`).then(r => r.json());
        if (res && res.success && Array.isArray(res.items)) {
            items = res.items;
        }
        if (items.length === 0 && onlyCached) {
            params.set('filter', 'all');
            const fallback = await fetch(`/api/ai/vault-candidates?${params.toString()}`).then(r => r.json());
            if (fallback && fallback.success && Array.isArray(fallback.items)) items = fallback.items;
        }
    } catch (_) {}

    if (items.length === 0) {
        items = (window.state?.allContent || window.state?.savedContent || []).filter(i => i.type === 'reel' || i.isVideo).slice(0, 80);
    }

    if (items.length === 0) {
        select.innerHTML = '<option value="">No matching reels found</option>';
        return;
    }

    _cachedDropdownItems = items;

    select.innerHTML = '<option value="">-- Choose a Saved Reel from your Vault --</option>' +
        items.map(item => `
            <option value="${escapeHtml(String(item.id))}">${item.isCachedVideo ? '🎥 ' : ''}${item.isAnalyzed ? '⚡ ' : ''}@${escapeHtml(item.username || 'user')} - ${escapeHtml((item.caption || 'Reel').substring(0, 42))} (${(item.views || 0).toLocaleString()} views)</option>
        `).join('');

    const stillExists = selectedToolReelId && items.some(i => String(i.id) === String(selectedToolReelId));
    if (stillExists) {
        select.value = selectedToolReelId;
    } else if (items.length > 0) {
        selectedToolReelId = items[0].id;
        select.value = items[0].id;
        updateSelectedReelPreview(items[0]);
    }
}
window.populateReelDropdown = populateReelDropdown;

function handleToolReelSelectChange() {
    const select = document.getElementById('toolReelSelect');
    if (!select) return;
    const id = select.value;
    if (!id) return;
    selectedToolReelId = id;
    const item = getSelectedToolItem();
    if (item) updateSelectedReelPreview(item);
}
window.handleToolReelSelectChange = handleToolReelSelectChange;

function pickRandomToolReel() {
    const items = _cachedDropdownItems.length > 0
        ? _cachedDropdownItems
        : (window.state?.savedContent || []).filter(i => i.type === 'reel' || i.isVideo);
    if (items.length === 0) return;
    const random = items[Math.floor(Math.random() * items.length)];
    const select = document.getElementById('toolReelSelect');
    if (select) {
        select.value = random.id;
        selectedToolReelId = random.id;
        updateSelectedReelPreview(random);
    }
}
window.pickRandomToolReel = pickRandomToolReel;

function updateSelectedReelPreview(item) {
    const thumb = document.getElementById('toolReelThumb');
    const user = document.getElementById('toolReelUser');
    const caption = document.getElementById('toolReelCaption');
    const targetUser = document.getElementById('forensicTabTargetUser');

    if (thumb) thumb.src = item.localThumbnail || `/api/thumbnails/${item.id}`;
    if (user) user.textContent = '@' + (item.username || 'creator');
    if (caption) caption.textContent = (item.caption || 'No caption').substring(0, 120);
    if (targetUser) targetUser.textContent = '@' + (item.username || 'selected');
}

async function analyzeCurrentToolReel() {
    if (!selectedToolReelId) {
        if (window.showToast) showToast('Please select a reel first', 'warning');
        return;
    }
    const existing = window.aiState?.analyses?.[selectedToolReelId];
    if (existing && typeof openAnalysisModal === 'function') {
        openAnalysisModal(selectedToolReelId);
        return;
    }
    if (typeof window.analyzeReelInteractive === 'function') {
        await window.analyzeReelInteractive(selectedToolReelId, null, false);
    } else if (typeof openAnalysisModal === 'function') {
        openAnalysisModal(selectedToolReelId);
    }
}
window.analyzeCurrentToolReel = analyzeCurrentToolReel;

function copyPaletteCss(hexListStr) {
    const hexes = String(hexListStr || '').split(',').map(s => s.trim()).filter(Boolean);
    if (hexes.length === 0) return;
    const cssBlock = `:root {\n${hexes.map((h, i) => `  --reel-color-${i + 1}: ${h};`).join('\n')}\n}`;
    navigator.clipboard.writeText(cssBlock);
    if (window.showToast) showToast('Copied CSS palette variables!', 'success');
}
window.copyPaletteCss = copyPaletteCss;

/**
 * ⚡ Run All-in-One Reel Inspector on the Selected Reel Simultaneously
 */
async function runAllToolsOnSelectedReel() {
    if (!selectedToolReelId) {
        if (window.showToast) showToast('Please select a reel first', 'warning');
        return;
    }

    const btn = document.getElementById('runAllToolsBtn');
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '⏳ Running Inspector (Multi-Frame OCR + Palette + Audio + Cuts + Vectors)...';
    }

    const item = getSelectedToolItem() || {};

    try {
        const [paletteRes, ocrRes, audioRes, sentimentRes, similarRes, forensicRes] = await Promise.allSettled([
            fetch(`/api/tools/palette/${encodeURIComponent(selectedToolReelId)}`).then(r => r.json()),
            fetch(`/api/tools/ocr/${encodeURIComponent(selectedToolReelId)}`).then(r => r.json()),
            fetch(`/api/tools/audio-inspect/${encodeURIComponent(selectedToolReelId)}`).then(r => r.json()),
            fetch('/api/tools/sentiment', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: item.caption || '' })
            }).then(r => r.json()),
            fetch(`/api/ai/similar/${encodeURIComponent(selectedToolReelId)}`).then(r => r.json()),
            fetch(`/api/tools/forensic-measure/${encodeURIComponent(selectedToolReelId)}`).then(r => r.json())
        ]);

        // 1. Color Palette with Copyable HEX + CSS Export
        const paletteContainer = document.getElementById('toolOutPalette');
        if (paletteContainer) {
            const p = paletteRes.status === 'fulfilled' && paletteRes.value?.success ? paletteRes.value.palette : null;
            if (p) {
                const rgb = p.dominantRgb || [128, 128, 128];
                const domHex = p.dominantHex || `#${rgb.map(n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')).join('')}`;
                const hexes = Array.isArray(p.paletteHex) && p.paletteHex.length > 0 ? p.paletteHex : [domHex];
                paletteContainer.innerHTML = `
                    <div class="swatch-row">
                        <div class="swatch-box" style="background: rgb(${rgb[0]},${rgb[1]},${rgb[2]});cursor:pointer;" onclick="navigator.clipboard.writeText('${domHex}'); if(window.showToast) showToast('Copied ${domHex}','success')" title="Copy ${domHex}"></div>
                        <div>
                            <div style="font-weight:700;color:#fff;font-size:13px;">Mood: <span style="color:#38bdf8;">${escapeHtml(p.mood)}</span> · <code>${domHex}</code></div>
                            <div style="font-size:11px;color:#94a3b8;">Brightness: ${p.brightness}/255 · Click any swatch</div>
                        </div>
                    </div>
                    ${Array.isArray(p.palette) ? `
                        <div class="color-palette-bar" style="gap:3px;">
                            ${p.palette.map((c, idx) => {
                                const cRgb = Array.isArray(c) ? c : [c._r || c.r || 100, c._g || c.g || 100, c._b || c.b || 100];
                                const hex = hexes[idx] || `#${cRgb.map(n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')).join('')}`;
                                return `<div class="color-palette-slice" style="background: rgb(${cRgb.join(',')});cursor:pointer;" onclick="navigator.clipboard.writeText('${hex}'); if(window.showToast) showToast('Copied ${hex}','success')" title="Click to copy ${hex}"></div>`;
                            }).join('')}
                        </div>
                    ` : ''}
                    <div style="margin-top:6px;">
                        <button type="button" class="voxo-pill-btn" style="font-size:10.5px;padding:3px 9px;" onclick="copyPaletteCss('${escapeHtml(hexes.join(','))}')">🎨 Copy CSS Palette</button>
                    </div>
                `;
            } else {
                paletteContainer.innerHTML = '<span style="color:#94a3b8;font-size:12px;">Cover thumbnail not cached locally for palette scan</span>';
            }
        }

        // 2. Enhanced OCR On-Screen Text (cover + video hook frames)
        const ocrContainer = document.getElementById('toolOutOcr');
        if (ocrContainer) {
            const ocr = ocrRes.status === 'fulfilled' && ocrRes.value?.success ? ocrRes.value.onScreenText : '';
            if (ocr) {
                ocrContainer.innerHTML = `
                    <div style="background:rgba(15,23,42,0.8);border:1px solid rgba(168,85,247,0.3);padding:10px;border-radius:8px;font-size:12.5px;color:#f1f5f9;line-height:1.5;max-height:120px;overflow-y:auto;white-space:pre-wrap;">${escapeHtml(ocr)}</div>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
                        <button type="button" class="voxo-pill-btn" style="font-size:10.5px;padding:3px 8px;" data-ocr="${escapeHtml(ocr)}" onclick="navigator.clipboard.writeText(this.dataset.ocr); if(window.showToast) showToast('OCR Copied!','success');">📋 Copy OCR</button>
                        <button type="button" class="voxo-pill-btn" style="font-size:10.5px;padding:3px 8px;" data-ocr="${escapeHtml(ocr)}" onclick="sendTranscriptToVoiceover(this.dataset.ocr)">🎙️ Voiceover</button>
                    </div>
                `;
            } else {
                ocrContainer.innerHTML = '<span style="color:#64748b;font-size:12px;">No clear overlay text found on cover or hook frames</span>';
            }
        }

        // 3. Audio + Resolution Specs (with quick Extract MP3 jump)
        const audioContainer = document.getElementById('toolOutAudio');
        if (audioContainer) {
            const a = audioRes.status === 'fulfilled' && audioRes.value?.success ? audioRes.value.audio : null;
            if (a) {
                audioContainer.innerHTML = `
                    <div style="font-size:12.5px;color:#e2e8f0;line-height:1.6;">
                        <div>⏱️ Duration: <strong>${a.durationSeconds || 0}s</strong> · Codec: <strong>${escapeHtml((a.codec || 'AAC').toUpperCase())}</strong> ${a.resolution ? `· ${escapeHtml(a.resolution)}` : ''}</div>
                        <div style="color:#94a3b8;font-size:11px;">Bitrate: ${Math.round((a.bitrate || 128000) / 1000)} kbps · Sample Rate: ${a.sampleRate || 44100} Hz (${a.channels || 2} ch)${a.meanVolumeDb != null ? ` · Mean: ${a.meanVolumeDb} dB` : ''}</div>
                    </div>
                    <div style="margin-top:6px;">
                        <button type="button" class="voxo-pill-btn" style="font-size:10.5px;padding:3px 8px;" onclick="switchToolsHubTab('media_studio'); runStudioExtractAudio('mp3');">🎵 Rip MP3 Now</button>
                    </div>
                `;
            } else {
                audioContainer.innerHTML = '<span style="color:#64748b;font-size:12px;">Media not cached as local MP4 — sync folder or download to inspect</span>';
            }
        }

        // 4. Bilingual Sentiment + Hook Power Score
        const sentContainer = document.getElementById('toolOutSentiment');
        if (sentContainer) {
            const s = sentimentRes.status === 'fulfilled' && sentimentRes.value?.success ? sentimentRes.value.sentiment : null;
            if (s) {
                sentContainer.innerHTML = `
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                        <span style="font-weight:700;color:#fff;font-size:12.5px;">Tone: <strong style="color:#f472b6;">${escapeHtml(s.tone)}</strong></span>
                        <span style="font-size:11px;color:#fde047;background:rgba(234,179,8,0.16);padding:2px 8px;border-radius:12px;font-weight:700;">⚡ Hook Power: ${s.hookPowerScore || 0}/100</span>
                    </div>
                    <div style="font-size:11px;color:#94a3b8;margin-top:4px;">Lang: <b>${escapeHtml(s.detectedLanguage || 'Auto')}</b> · Polarity: <b>${s.score}</b> · ${s.hasCta ? '✅ Has CTA' : 'No explicit CTA'}</div>
                    <div style="font-size:11px;color:#94a3b8;margin-top:3px;">
                        ${s.positiveWords?.length ? `<span style="color:#4ade80;">+ ${escapeHtml(s.positiveWords.slice(0, 5).join(', '))}</span>` : ''}
                        ${s.negativeWords?.length ? `<span style="color:#f87171;margin-left:6px;">- ${escapeHtml(s.negativeWords.slice(0, 5).join(', '))}</span>` : ''}
                    </div>
                    <div style="margin-top:6px;">
                        <button type="button" class="voxo-pill-btn" style="font-size:10.5px;padding:3px 8px;" onclick="loadCaptionIntoVoiceover(); switchToolsHubTab('voiceover');">🎙️ Dub Caption</button>
                    </div>
                `;
            }
        }

        // 5. Vector Twins
        const similarContainer = document.getElementById('toolOutSimilar');
        if (similarContainer) {
            const sims = similarRes.status === 'fulfilled' && similarRes.value?.success ? similarRes.value.results : [];
            if (sims.length > 0) {
                similarContainer.innerHTML = `
                    <div style="display:flex;gap:8px;overflow-x:auto;padding-bottom:4px;">
                        ${sims.slice(0, 4).map(sm => `
                            <div style="width:70px;flex-shrink:0;cursor:pointer;text-align:center;" onclick="openItemFromCacheCenter('${sm.id}')">
                                <img src="${sm.localThumbnail || `/api/thumbnails/${sm.id}`}" style="width:70px;height:95px;object-fit:cover;border-radius:6px;border:1px solid rgba(255,255,255,0.1);" onerror="this.src='/unlockt-logo.png'">
                                <div style="font-size:10px;color:#cbd5e1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;">@${escapeHtml(sm.username || 'user')}</div>
                                <div style="font-size:9.5px;color:#38bdf8;font-weight:700;">${Math.round((sm.similarity || 0) * 100)}% match</div>
                            </div>
                        `).join('')}
                    </div>
                `;
            } else {
                similarContainer.innerHTML = '<span style="color:#64748b;font-size:12px;">No close vector twins found yet</span>';
            }
        }

        // 6. Live FFmpeg Motion & Cuts Summary + Quick Studio Shortcuts
        const forensicContainer = document.getElementById('toolOutForensic');
        if (forensicContainer) {
            const analyses = window.aiState?.analyses || {};
            const a = analyses[selectedToolReelId];
            const measured = (a && a.measured) || (forensicRes.status === 'fulfilled' && forensicRes.value?.success ? forensicRes.value.measured : null);

            if (measured) {
                const dur = measured.analyzedSeconds || 1;
                const markers = (measured.cutTimestamps || []).map(t => `<span style="position:absolute;left:${Math.min(99, (t / dur) * 100)}%;top:0;bottom:0;width:2px;background:#f472b6;"></span>`).join('');
                forensicContainer.innerHTML = `
                    <div style="font-size:12px;color:#e2e8f0;line-height:1.5;">
                        <div>Pacing: <strong style="color:#ec4899;">${escapeHtml(measured.pacingClass || 'steady')}</strong> (${escapeHtml(measured.pacingTrend || 'steady')})</div>
                        <div style="color:#94a3b8;font-size:11px;margin-top:2px;">Shots: <b>${measured.shotCount || 1}</b> (${(measured.cutTimestamps || []).length} cuts) · First 3s Cuts: <b>${measured.cutsInFirst3s ?? 0}</b> · Silence: <b>${measured.silenceRatioPct ?? 0}%</b></div>
                        <div style="position:relative;height:14px;background:rgba(30,41,59,0.9);border-radius:4px;margin:6px 0;overflow:hidden;">${markers}</div>
                        <div style="display:flex;gap:6px;flex-wrap:wrap;">
                            ${a
                                ? `<button type="button" class="voxo-btn voxo-btn-accent" style="padding:4px 10px;font-size:11px;" onclick="openAnalysisModal('${selectedToolReelId}')">🔬 Full Breakdown</button>`
                                : `<button type="button" class="voxo-btn voxo-btn-primary" style="padding:4px 10px;font-size:11px;" onclick="analyzeCurrentToolReel()">⚡ AI Vision Audit</button>`}
                            <button type="button" class="voxo-pill-btn" style="font-size:10.5px;padding:3px 8px;" onclick="switchToolsHubTab('storyboard'); runStudioStoryboard();">🎞️ Storyboard</button>
                        </div>
                    </div>
                `;
            } else {
                forensicContainer.innerHTML = `
                    <div style="font-size:11.5px;color:#94a3b8;line-height:1.4;">
                        Video file is not cached locally for FFmpeg cut detection.
                        <div style="margin-top:6px;">
                            <button type="button" class="voxo-btn voxo-btn-primary" style="padding:4px 10px;font-size:11px;" onclick="analyzeCurrentToolReel()">⚡ Analyze Cover &amp; Captions</button>
                        </div>
                    </div>
                `;
            }
        }

        const resultsBox = document.getElementById('toolMultiResultsBox');
        if (resultsBox) resultsBox.classList.remove('hidden');
        if (window.showToast) showToast('⚡ All Inspector engines finished!', 'success');
    } catch (e) {
        console.error('Run All Tools Error:', e);
        if (window.showToast) showToast('Error: ' + e.message, 'error');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '⚡ Run Inspector On This Reel';
        }
    }
}
window.runAllToolsOnSelectedReel = runAllToolsOnSelectedReel;

/**
 * Tab 1a: FFmpeg Audio Extractor (MP3 / WAV)
 */
async function runStudioExtractAudio(format = 'mp3') {
    if (!selectedToolReelId) {
        if (window.showToast) showToast('Select a cached reel first', 'warning');
        return;
    }
    const out = document.getElementById('studioAudioOut');
    const mp3Btn = document.getElementById('studioExtractMp3Btn');
    const wavBtn = document.getElementById('studioExtractWavBtn');
    if (mp3Btn) mp3Btn.disabled = true;
    if (wavBtn) wavBtn.disabled = true;
    if (out) out.innerHTML = `<span style="color:#38bdf8;">⏳ Extracting ${format.toUpperCase()} audio via FFmpeg...</span>`;

    try {
        const res = await fetch('/api/tools/extract-audio', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: selectedToolReelId, format })
        }).then(r => r.json());

        if (!res.success) throw new Error(res.error || 'Extraction failed');

        if (out) {
            out.innerHTML = `
                <div class="studio-result-card">
                    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
                        <span style="color:#34d399;font-weight:700;">✅ ${escapeHtml(res.filename)}</span>
                        <span style="font-size:11.5px;color:#94a3b8;">${fmtBytesMB(res.sizeBytes)} · ${(res.format || format).toUpperCase()}</span>
                    </div>
                    <audio controls src="${res.fileUrl}"></audio>
                    <div class="studio-btn-row">
                        <a href="${res.downloadUrl}" download="${escapeHtml(res.filename)}" class="voxo-btn voxo-btn-accent" style="padding:6px 14px;font-size:12px;text-decoration:none;">⬇️ Download ${escapeHtml((res.format || format).toUpperCase())}</a>
                    </div>
                </div>
            `;
        }
        if (window.showToast) showToast(`Extracted ${format.toUpperCase()} audio!`, 'success');
    } catch (err) {
        if (out) out.innerHTML = `<span style="color:#f87171;">⚠️ ${escapeHtml(err.message)}</span>`;
    } finally {
        if (mp3Btn) mp3Btn.disabled = false;
        if (wavBtn) wavBtn.disabled = false;
    }
}
window.runStudioExtractAudio = runStudioExtractAudio;

/**
 * Tab 1b: FFmpeg Trimmer, Muter & WhatsApp Compressor
 */
async function runStudioTrimVideo() {
    if (!selectedToolReelId) {
        if (window.showToast) showToast('Select a cached reel first', 'warning');
        return;
    }
    const startSec = document.getElementById('trimStartSec')?.value || '0';
    const endSec = document.getElementById('trimEndSec')?.value || '';
    const speed = document.getElementById('trimSpeedSelect')?.value || '1';
    const muteAudio = Boolean(document.getElementById('trimMuteCheck')?.checked);
    const compressUnder10Mb = Boolean(document.getElementById('trimCompressCheck')?.checked);

    const btn = document.getElementById('studioTrimBtn');
    const out = document.getElementById('studioTrimOut');
    if (btn) {
        btn.disabled = true;
        btn.textContent = '⏳ Rendering FFmpeg MP4...';
    }
    if (out) out.innerHTML = '<span style="color:#38bdf8;">⏳ Encoding H.264 MP4 via FFmpeg...</span>';

    try {
        const res = await fetch('/api/tools/trim-video', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                id: selectedToolReelId,
                startSec: Number(startSec) || 0,
                endSec: endSec !== '' ? Number(endSec) : null,
                speed: Number(speed) || 1,
                muteAudio,
                compressUnder10Mb
            })
        }).then(r => r.json());

        if (!res.success) throw new Error(res.error || 'Video render failed');

        if (out) {
            out.innerHTML = `
                <div class="studio-result-card">
                    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
                        <span style="color:#34d399;font-weight:700;">✅ Ready (~${res.durationEstimate}s)</span>
                        <span style="font-size:11.5px;color:#94a3b8;">${fmtBytesMB(res.sizeBytes)}</span>
                    </div>
                    <video controls playsinline src="${res.fileUrl}"></video>
                    <div class="studio-btn-row">
                        <a href="${res.downloadUrl}" download="${escapeHtml(res.filename)}" class="voxo-btn voxo-btn-primary" style="padding:6px 14px;font-size:12px;text-decoration:none;">⬇️ Download Edited MP4</a>
                    </div>
                </div>
            `;
        }
        if (window.showToast) showToast('Video rendered successfully!', 'success');
    } catch (err) {
        if (out) out.innerHTML = `<span style="color:#f87171;">⚠️ ${escapeHtml(err.message)}</span>`;
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.textContent = '✂️ Render Edited MP4';
        }
    }
}
window.runStudioTrimVideo = runStudioTrimVideo;

/**
 * Tab 2: Storyboard Contact Sheet & Keyframe Extractor (FFmpeg + Sharp)
 */
async function runStudioStoryboard() {
    if (!selectedToolReelId) {
        if (window.showToast) showToast('Select a cached reel first', 'warning');
        return;
    }
    const frameCount = Number(document.getElementById('storyboardFrameCount')?.value || 9);
    const btn = document.getElementById('studioStoryboardBtn');
    const out = document.getElementById('studioStoryboardOut');

    if (btn) {
        btn.disabled = true;
        btn.textContent = '⏳ Extracting Frames & Building PNG...';
    }
    if (out) out.innerHTML = '<span style="color:#38bdf8;">⏳ Extracting keyframes via FFmpeg and compositing HD Contact Sheet with Sharp...</span>';

    try {
        const res = await fetch('/api/tools/storyboard', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: selectedToolReelId, frameCount })
        }).then(r => r.json());

        if (!res.success) throw new Error(res.error || 'Storyboard generation failed');

        if (out) {
            out.innerHTML = `
                <div class="studio-result-card">
                    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
                        <span style="color:#34d399;font-weight:700;">✅ Storyboard (${res.frameCount} HD Frames)</span>
                        <a href="${res.contactSheetDownloadUrl}" download="${escapeHtml(res.contactSheetFile)}" class="voxo-btn voxo-btn-accent" style="padding:6px 14px;font-size:12px;text-decoration:none;">⬇️ Download Full Contact Sheet PNG</a>
                    </div>
                    <img src="${res.contactSheetUrl}" alt="Storyboard Contact Sheet" class="studio-storyboard-sheet">
                    <div style="font-size:12px;color:#94a3b8;font-weight:700;margin-top:6px;">Individual HD Frames:</div>
                    <div class="studio-frames-grid">
                        ${(res.frames || []).map((f, idx) => `
                            <div class="studio-frame-tile">
                                <img src="${f.url}" alt="Frame ${idx + 1}" loading="lazy">
                                <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:#cbd5e1;">
                                    <span>#${idx + 1} (${f.timestampSec}s)</span>
                                    <a href="${f.downloadUrl}" download="${escapeHtml(f.filename)}" style="color:#38bdf8;text-decoration:none;font-weight:700;">⬇️ JPG</a>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        }
        if (window.showToast) showToast(`Extracted ${res.frameCount} HD frames & Contact Sheet!`, 'success');
    } catch (err) {
        if (out) out.innerHTML = `<span style="color:#f87171;">⚠️ ${escapeHtml(err.message)}</span>`;
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.textContent = '🎞️ Generate Storyboard & Frames';
        }
    }
}
window.runStudioStoryboard = runStudioStoryboard;

/**
 * Tab 3: Neural AI Voiceover & Auto-SRT via Gemini Native Multilingual TTS + FFmpeg
 */
function loadCaptionIntoVoiceover() {
    const item = getSelectedToolItem();
    const area = document.getElementById('voiceoverScriptInput');
    if (!area) return;
    const text = (item?.caption || '').trim();
    if (!text) {
        if (window.showToast) showToast('Selected reel has no caption', 'warning');
        return;
    }
    area.value = text;
    if (window.showToast) showToast('Loaded reel caption into Voiceover Studio', 'success');
}
window.loadCaptionIntoVoiceover = loadCaptionIntoVoiceover;

async function runStudioVoiceover() {
    const text = (document.getElementById('voiceoverScriptInput')?.value || '').trim();
    if (!text) {
        if (window.showToast) showToast('Enter a script for the voiceover first', 'warning');
        return;
    }
    const voice = document.getElementById('voiceoverVoiceSelect')?.value || 'Kore';
    const style = document.getElementById('voiceoverStyleSelect')?.value || 'natural';
    const rate = document.getElementById('voiceoverRateSelect')?.value || '1.0';

    const btn = document.getElementById('studioVoiceoverBtn');
    const out = document.getElementById('studioVoiceoverOut');
    if (btn) {
        btn.disabled = true;
        btn.textContent = '⏳ Synthesizing Neural Voice...';
    }
    if (out) out.innerHTML = '<span style="color:#38bdf8;">⏳ Generating studio MP3 + synced .SRT captions via Gemini TTS &amp; FFmpeg...</span>';

    try {
        const res = await fetch('/api/tools/voiceover', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text, voice, style, rate })
        }).then(r => r.json());

        if (!res.success) throw new Error(res.error || 'Voiceover generation failed');

        if (out) {
            out.innerHTML = `
                <div class="studio-result-card">
                    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
                        <span style="color:#34d399;font-weight:700;">✅ Voice: ${escapeHtml(res.voice)}${res.durationSeconds ? ` (${res.durationSeconds}s)` : ''}</span>
                        <span style="font-size:11.5px;color:#94a3b8;">${fmtBytesMB(res.sizeBytes)} · ${escapeHtml(res.modelUsed || 'Gemini TTS')}</span>
                    </div>
                    <audio controls src="${res.audioUrl}"></audio>
                    <div class="studio-btn-row">
                        <a href="${res.downloadAudioUrl}" download="${escapeHtml(res.mp3File)}" class="voxo-btn voxo-btn-accent" style="padding:6px 14px;font-size:12px;text-decoration:none;">⬇️ Download Voiceover MP3</a>
                        ${res.srtUrl ? `<a href="${res.srtUrl}" download="${escapeHtml(res.srtFile)}" class="voxo-pill-btn" style="text-decoration:none;">📝 Download Synced .SRT</a>` : ''}
                    </div>
                    ${res.srtText ? `<pre class="studio-pre-box">${escapeHtml(res.srtText)}</pre>` : ''}
                </div>
            `;
        }
        if (window.showToast) showToast('Voiceover MP3 & SRT ready!', 'success');
    } catch (err) {
        if (out) out.innerHTML = `<span style="color:#f87171;">⚠️ ${escapeHtml(err.message)}</span>`;
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.textContent = '🎙️ Generate Voiceover MP3 + SRT';
        }
    }
}
window.runStudioVoiceover = runStudioVoiceover;

/**
 * Tab 4: Audio Transcription & Translation to SRT / VTT
 */
function copyTranscriptText() {
    if (!_lastTranscriptText) return;
    navigator.clipboard.writeText(_lastTranscriptText);
    if (window.showToast) showToast('Transcript copied to clipboard!', 'success');
}
window.copyTranscriptText = copyTranscriptText;

function sendTranscriptToVoiceover(customText = null) {
    const txt = (typeof customText === 'string' && customText.trim()) ? customText : _lastTranscriptText;
    if (!txt) {
        if (window.showToast) showToast('No text to send yet', 'warning');
        return;
    }
    const area = document.getElementById('voiceoverScriptInput');
    if (area) area.value = txt;
    switchToolsHubTab('voiceover');
    if (window.showToast) showToast('Sent text to AI Voiceover Studio!', 'success');
}
window.sendTranscriptToVoiceover = sendTranscriptToVoiceover;

async function runStudioTranscribe() {
    if (!selectedToolReelId) {
        if (window.showToast) showToast('Select a cached reel first', 'warning');
        return;
    }
    const translateTo = document.getElementById('transcribeTranslateSelect')?.value || 'none';
    const btn = document.getElementById('studioTranscribeBtn');
    const out = document.getElementById('studioTranscribeOut');

    if (btn) {
        btn.disabled = true;
        btn.textContent = '⏳ Transcribing Audio...';
    }
    if (out) out.innerHTML = '<span style="color:#38bdf8;">⏳ Extracting audio track via FFmpeg &amp; generating timestamped SRT/VTT subtitles...</span>';

    try {
        const res = await fetch('/api/tools/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: selectedToolReelId, translateTo })
        }).then(r => r.json());

        if (!res.success) throw new Error(res.error || 'Transcription failed');

        _lastTranscriptText = (translateTo !== 'none' && res.translatedTranscript)
            ? res.translatedTranscript
            : (res.transcript || '');

        if (out) {
            out.innerHTML = `
                <div class="studio-result-card">
                    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
                        <span style="color:#34d399;font-weight:700;">✅ Language: ${escapeHtml(res.language || 'Auto')} (${escapeHtml(res.modelUsed || 'Gemini')})</span>
                        <div class="studio-btn-row">
                            <button type="button" class="voxo-pill-btn" onclick="copyTranscriptText()">📋 Copy Transcript</button>
                            <button type="button" class="voxo-pill-btn" onclick="sendTranscriptToVoiceover()">🎙️ Dub in Voiceover</button>
                            <a href="${res.srtDownloadUrl}" download="${escapeHtml(res.srtFile)}" class="voxo-btn voxo-btn-accent" style="padding:5px 12px;font-size:11.5px;text-decoration:none;">⬇️ .SRT</a>
                            <a href="${res.vttDownloadUrl}" download="${escapeHtml(res.vttFile)}" class="voxo-pill-btn" style="text-decoration:none;">⬇️ .VTT</a>
                        </div>
                    </div>
                    ${res.transcript ? `
                        <div style="font-size:11.5px;color:#94a3b8;font-weight:700;">Verbatim Transcript:</div>
                        <pre class="studio-pre-box">${escapeHtml(res.transcript)}</pre>
                    ` : ''}
                    ${res.translatedTranscript ? `
                        <div style="font-size:11.5px;color:#fbbf24;font-weight:700;">Translated Script:</div>
                        <pre class="studio-pre-box">${escapeHtml(res.translatedTranscript)}</pre>
                    ` : ''}
                    <div style="font-size:11.5px;color:#94a3b8;font-weight:700;">Timestamped Subtitles (.SRT):</div>
                    <pre class="studio-pre-box">${escapeHtml(res.srtText || '')}</pre>
                </div>
            `;
        }
        if (window.showToast) showToast('Subtitles generated!', 'success');
    } catch (err) {
        if (out) out.innerHTML = `<span style="color:#f87171;">⚠️ ${escapeHtml(err.message)}</span>`;
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.textContent = '📝 Transcribe & Export Subtitles';
        }
    }
}
window.runStudioTranscribe = runStudioTranscribe;

/**
 * Tab 5: Universal Media Downloader (yt-dlp/yt-dlp 2026)
 */
async function testYtDlpDownload() {
    const input = document.getElementById('ytDlpUrlInput');
    const url = (input?.value || '').trim();
    const mode = document.getElementById('ytDlpModeSelect')?.value || 'mp4';
    const saveToVault = Boolean(document.getElementById('ytDlpSaveToVaultCheck')?.checked);
    const collectionId = document.getElementById('ytDlpCollectionSelect')?.value || '';
    if (!url) {
        if (window.showToast) showToast('Please enter a public video/reel URL', 'warning');
        return;
    }

    const btn = document.getElementById('ytDlpSubmitBtn');
    const out = document.getElementById('ytDlpOutput');
    if (btn) {
        btn.disabled = true;
        btn.textContent = `⏳ Extracting ${mode.toUpperCase()}...`;
    }
    if (out) out.innerHTML = `<span style="color:#38bdf8;">⏳ Running yt-dlp 2026 Python extractor (${mode.toUpperCase()})...</span>`;

    try {
        const res = await fetch('/api/tools/ytdlp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url, mode, saveToVault, collectionId })
        });
        const data = await res.json();
        if (data.success) {
            const playerHtml = data.mediaType === 'audio'
                ? `<audio controls src="${data.fileUrl}"></audio>`
                : `<video controls playsinline src="${data.fileUrl}"></video>`;
            if (out) {
                out.innerHTML = `
                    <div class="studio-result-card">
                        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
                            <span style="color:#34d399;font-weight:700;">✅ ${escapeHtml(data.filename)}${data.savedItem ? ` • Saved to Vault (${escapeHtml((data.savedItem.sourcePlatform || 'web').toUpperCase())})` : ''}</span>
                            <span style="font-size:11.5px;color:#94a3b8;">${fmtBytesMB(data.sizeBytes)}</span>
                        </div>
                        ${playerHtml}
                        <div class="studio-btn-row">
                            <a href="${data.downloadUrl}" download="${escapeHtml(data.filename)}" class="voxo-btn voxo-btn-primary" style="padding:6px 14px;font-size:12px;text-decoration:none;">⬇️ Download ${escapeHtml(mode.toUpperCase())}</a>
                        </div>
                    </div>
                `;
            }
            if (window.showToast) showToast('yt-dlp extraction completed!', 'success');
        } else {
            if (out) out.innerHTML = `<span style="color:#f87171;">⚠️ Extraction failed: ${escapeHtml(data.error || 'Check URL')}</span>`;
        }
    } catch (err) {
        if (out) out.innerHTML = `<span style="color:#f87171;">⚠️ Error: ${escapeHtml(err.message)}</span>`;
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.textContent = '⬇️ Download to Studio';
        }
    }
}
window.testYtDlpDownload = testYtDlpDownload;

/**
 * Tab 6: Open-Source Stack Directory, Live Engine Health & Studio File Cleanup
 */
const OPEN_SOURCE_STACK_REPOS = [
    { name: 'FFmpeg 2025', repo: 'FFmpeg/FFmpeg', url: 'https://github.com/FFmpeg/FFmpeg', key: 'ffmpeg', role: 'Audio rip, video trimming, WhatsApp <10MB compression & cut detection' },
    { name: 'yt-dlp (2026)', repo: 'yt-dlp/yt-dlp', url: 'https://github.com/yt-dlp/yt-dlp', key: 'ytDlp', role: 'Universal 1080p MP4 & MP3 downloader for IG, TikTok, Shorts & X' },
    { name: 'Gemini Native TTS + FFmpeg', repo: 'googleapis/js-genai', url: 'https://github.com/googleapis/js-genai', key: 'geminiApi', role: 'Multilingual Arabic/English neural voiceover MP3 + synced .SRT' },
    { name: 'Sharp + libvips', repo: 'lovell/sharp', url: 'https://github.com/lovell/sharp', key: 'sharp', role: 'High-speed image preprocessing for OCR & HD Storyboard PNG grids' },
    { name: 'Tesseract.js v7', repo: 'naptha/tesseract.js', url: 'https://github.com/naptha/tesseract.js', key: 'tesseract', role: 'Offline bilingual Arabic + English on-screen reel text OCR' },
    { name: 'ColorThief v3', repo: 'lokesh/color-thief', url: 'https://github.com/lokesh/color-thief', key: 'colorthief', role: 'Dominant aesthetic color grading, HEX swatches & CSS variable export' },
    { name: 'Music-Metadata', repo: 'Borewit/music-metadata', url: 'https://github.com/Borewit/music-metadata', key: 'musicMetadata', role: 'MP4/AAC codec, sample rate, channel & audio stream parser' },
    { name: 'gallery-dl', repo: 'mikf/gallery-dl', url: 'https://github.com/mikf/gallery-dl', key: 'galleryDl', role: 'Installed Python extractor available for multi-image gallery archival' },
    { name: 'Fuse.js v7', repo: 'krisk/Fuse', url: 'https://github.com/krisk/Fuse', key: 'fuse', role: 'In-memory typo-tolerant fuzzy indexing across 14,100+ vault items' },
    { name: 'Sentiment', repo: 'thisandagain/sentiment', url: 'https://github.com/thisandagain/sentiment', key: 'sentiment', role: 'Bilingual hook power scorer & multimodal Gemini Audio/Vision subtitles' }
];

function renderStudioHeroPills(engines) {
    const wrap = document.getElementById('toolshubEnginePills');
    if (!wrap || !engines) return;
    const pills = [
        ['FFmpeg 2025', engines.ffmpeg],
        ['yt-dlp 2026', engines.ytDlp],
        ['Gemini TTS + FFmpeg', engines.geminiApi && engines.ffmpeg],
        ['lovell/sharp', engines.sharp],
        ['Tesseract OCR', engines.tesseract],
        ['ColorThief', engines.colorthief],
        ['Music-Metadata', engines.musicMetadata],
        ['Gemini Audio/Vision', engines.geminiApi]
    ];
    wrap.innerHTML = pills.map(([label, ok]) =>
        `<span class="toolshub-pill ${ok ? 'active' : ''}"><span class="dot" style="background:${ok ? '#10b981' : '#f59e0b'};"></span> ${escapeHtml(label)}</span>`
    ).join('') + `<button type="button" class="rs-inline-record-btn" style="margin-left:auto;" onclick="switchView('reelStudio')" title="Open 12-Format 9:16 Reel Studio &amp; Recordings Library">🎬 Open 9:16 Reel Studio</button>`;
}

async function loadStudioFilesList() {
    const listBox = document.getElementById('toolsStudioFilesList');
    if (!listBox) return;
    try {
        const res = await fetch('/api/tools/studio-files').then(r => r.json());
        if (!res.success) return;
        const files = res.files || [];
        if (files.length === 0) {
            listBox.innerHTML = '<div style="font-size:12px;color:#64748b;">Studio output folder is clean (0 files).</div>';
            return;
        }
        listBox.innerHTML = `
            <div style="background:rgba(15,23,42,0.6);border:1px solid rgba(255,255,255,0.08);border-radius:10px;padding:12px;">
                <div style="font-size:12px;font-weight:700;color:#cbd5e1;margin-bottom:8px;">📂 Recent Studio Outputs (${files.length} files · ${fmtBytesMB(res.totalBytes)})</div>
                <div style="display:flex;flex-direction:column;gap:6px;max-height:170px;overflow-y:auto;">
                    ${files.slice(0, 12).map(f => `
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px;background:rgba(30,41,59,0.5);padding:6px 10px;border-radius:6px;">
                            <span style="color:#e2e8f0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(f.filename)}</span>
                            <div style="display:flex;gap:10px;align-items:center;flex-shrink:0;">
                                <span style="color:#94a3b8;font-size:11px;">${fmtBytesMB(f.sizeBytes)}</span>
                                <a href="/api/tools/studio-file/${encodeURIComponent(f.filename)}?download=1" download="${escapeHtml(f.filename)}" style="color:#38bdf8;text-decoration:none;font-weight:700;">⬇️ Download</a>
                            </div>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    } catch (_) {}
}

async function cleanToolsStudioOutputs() {
    try {
        const res = await fetch('/api/tools/studio-files', { method: 'DELETE' }).then(r => r.json());
        if (res.success) {
            if (window.showToast) showToast(`Cleaned ${res.removed || 0} studio output files`, 'success');
            loadStudioFilesList();
        }
    } catch (err) {
        if (window.showToast) showToast('Cleanup error: ' + err.message, 'error');
    }
}
window.cleanToolsStudioOutputs = cleanToolsStudioOutputs;

async function loadToolsVaultHealth(forceRefresh = false) {
    const box = document.getElementById('toolsVaultHealthContent');
    const stackGrid = document.getElementById('toolsOpenSourceStackGrid');
    try {
        const res = await fetch(`/api/tools/vault-health${forceRefresh ? '?refresh=1' : ''}`).then(r => r.json());
        if (!res.success) throw new Error(res.error || 'Health check failed');
        const e = res.engines || {};
        const d = res.disk || {};
        const v = res.vectors || {};
        const vt = res.vault || {};
        renderStudioHeroPills(e);

        const fmtGB = (bytes) => `${(Number(bytes || 0) / 1073741824).toFixed(2)} GB`;
        const pill = (name, ok) => `<span style="padding:5px 10px;border-radius:8px;font-size:12px;font-weight:700;background:${ok ? 'rgba(16,185,129,0.16)' : 'rgba(239,68,68,0.16)'};color:${ok ? '#6ee7b7' : '#fca5a5'};border:1px solid ${ok ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.35)'};">${ok ? '✅' : '⚠️'} ${name}</span>`;

        if (box) {
            box.innerHTML = `
                <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
                    ${pill('FFmpeg 2025', e.ffmpeg)}
                    ${pill('yt-dlp 2026', e.ytDlp)}
                    ${pill('Gemini TTS + FFmpeg', e.geminiApi && e.ffmpeg)}
                    ${pill('lovell/sharp', e.sharp)}
                    ${pill('Tesseract OCR', e.tesseract)}
                    ${pill('ColorThief', e.colorthief)}
                    ${pill('Music-Metadata', e.musicMetadata)}
                    ${pill('gallery-dl', e.galleryDl)}
                    ${pill('Fuse.js', e.fuse)}
                    ${pill('Gemini Audio/Vision', e.geminiApi)}
                </div>
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:10px;">
                    <div style="background:rgba(15,23,42,0.75);border:1px solid rgba(255,255,255,0.08);border-radius:10px;padding:12px;">
                        <div style="font-size:11px;color:#94a3b8;">LOCAL DISK CACHE</div>
                        <div style="font-size:19px;font-weight:800;color:#38bdf8;margin-top:2px;">${fmtGB(d.totalDiskBytes)}</div>
                        <div style="font-size:11px;color:#cbd5e1;margin-top:2px;">${(d.cachedVideosCount || 0).toLocaleString()} MP4 · ${(d.thumbnailsCount || 0).toLocaleString()} thumbs</div>
                    </div>
                    <div style="background:rgba(15,23,42,0.75);border:1px solid rgba(255,255,255,0.08);border-radius:10px;padding:12px;">
                        <div style="font-size:11px;color:#94a3b8;">&lt;10 MB COMPRESSED CACHE</div>
                        <div style="font-size:19px;font-weight:800;color:#6ee7b7;margin-top:2px;">${(d.compressedUnder10mbCount || 0).toLocaleString()} reels</div>
                        <div style="font-size:11px;color:#cbd5e1;margin-top:2px;">${fmtGB(d.compressedUnder10mbBytes)} compact copies</div>
                    </div>
                    <div style="background:rgba(15,23,42,0.75);border:1px solid rgba(255,255,255,0.08);border-radius:10px;padding:12px;">
                        <div style="font-size:11px;color:#94a3b8;">VECTOR INDEX (EMBEDDING 2 + VISUAL)</div>
                        <div style="font-size:19px;font-weight:800;color:#d8b4fe;margin-top:2px;">${(v.gemini3072d || 0).toLocaleString()} (3072d)</div>
                        <div style="font-size:11px;color:#cbd5e1;margin-top:2px;">${(v.local256d || 0).toLocaleString()} text 256d · ${(v.visual64d || 0).toLocaleString()} visual 64d</div>
                    </div>
                    <div style="background:rgba(15,23,42,0.75);border:1px solid rgba(255,255,255,0.08);border-radius:10px;padding:12px;">
                        <div style="font-size:11px;color:#94a3b8;">VAULT INTELLIGENCE</div>
                        <div style="font-size:19px;font-weight:800;color:#f472b6;margin-top:2px;">${(vt.totalItems || 0).toLocaleString()} items</div>
                        <div style="font-size:11px;color:#cbd5e1;margin-top:2px;">${vt.aiAnalysesCount || 0} forensics · ${vt.brandLeadsCount || 0} CRM leads</div>
                    </div>
                </div>
            `;
        }

        if (stackGrid) {
            stackGrid.innerHTML = OPEN_SOURCE_STACK_REPOS.map(r => {
                const ok = Boolean(e[r.key]);
                return `
                    <div class="studio-repo-card">
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                            <strong style="color:#fff;font-size:13px;">${escapeHtml(r.name)}</strong>
                            <span style="font-size:10.5px;font-weight:700;color:${ok ? '#34d399' : '#fca5a5'};">${ok ? '● Live' : '○ Offline'}</span>
                        </div>
                        <div style="font-size:11.5px;color:#94a3b8;line-height:1.4;">${escapeHtml(r.role)}</div>
                        <a href="${r.url}" target="_blank" rel="noopener noreferrer">github.com/${escapeHtml(r.repo)} ↗</a>
                    </div>
                `;
            }).join('');
        }

        loadStudioFilesList();
    } catch (err) {
        if (box) box.innerHTML = `<span style="color:#fca5a5;">Error loading health diagnostics: ${escapeHtml(err.message)}</span>`;
    }
}
window.loadToolsVaultHealth = loadToolsVaultHealth;

async function triggerToolsBatchVectorIndex(btn) {
    if (btn) {
        btn.disabled = true;
        btn.textContent = '⏳ Starting Gemini 3072d Batch...';
    }
    try {
        const res = await fetch('/api/embeddings/batch-index', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ limit: 100 })
        }).then(r => r.json());
        if (res.success) {
            if (window.showToast) window.showToast('⚡ Started indexing +100 Gemini Embedding 2 (3072d) vectors in background!', 'success');
            setTimeout(() => loadToolsVaultHealth(true), 2500);
        }
    } catch (e) {
        if (window.showToast) window.showToast('Vector index error: ' + e.message, 'error');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.textContent = '⚡ Index +100 Gemini 3072d Vectors';
        }
    }
}
window.triggerToolsBatchVectorIndex = triggerToolsBatchVectorIndex;

// Backward-compatible shims for any external callers
function handleFuzzySearchInput() {}
window.handleFuzzySearchInput = handleFuzzySearchInput;
async function testSentimentInteractive() {}
window.testSentimentInteractive = testSentimentInteractive;
