/**
 * Unlockt Creator OS v8.0 Frontend Controller
 * Powers:
 *  - Infinite Creative Moodboard Canvas (Drag, Zoom/Pan, Notes, Palettes, SVG Edges, PNG & HTML Export)
 *  - 2D CLIP Taste Galaxy (PCA Vector Map, Cluster Islands, Hover Preview, Shift+Drag Lasso Select)
 *  - Content Production Pipeline (7-Stage Kanban + Monthly Calendar + .ICS Export + Blueprint/Remix Import)
 *  - Creator Intelligence Spy Leaderboard + VOXO 1-Click Client Pitch Studio
 *  - Universal Multi-Platform URL / Local Importer + CLIP Visual Duplicate Cleaner
 */
(function () {
    'use strict';

    const STAGES = [
        { id: 'idea', label: '💡 Idea' },
        { id: 'blueprint', label: '🧬 Blueprint' },
        { id: 'scripted', label: '✍️ Scripted' },
        { id: 'filmed', label: '🎥 Filmed' },
        { id: 'edited', label: '✂️ Edited' },
        { id: 'trial_ab', label: '🧪 Trial A/B' },
        { id: 'published', label: '🚀 Published' }
    ];

    const stateCos = {
        initialized: false,
        activeTab: 'moodboard',
        boards: [],
        currentBoard: null,
        connectMode: false,
        connectFromId: '',
        galaxyData: null,
        galaxyCam: { zoom: 1, offX: 0, offY: 0 },
        galaxyPointsScreen: [],
        lassoIds: [],
        pipelineCards: [],
        pipelineView: 'kanban',
        calYear: new Date().getFullYear(),
        calMonth: new Date().getMonth(),
        spyCreators: [],
        dupGroups: []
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
        if (v >= 1000000) return `${(v / 1000000).toFixed(1)}M`;
        if (v >= 1000) return `${(v / 1000).toFixed(1)}K`;
        return String(Math.round(v));
    }

    function notify(msg, type = 'info') {
        if (typeof window.showToast === 'function') window.showToast(msg, type);
    }

    // ------------------------------------------------------------------------
    // View Switching & Boot
    // ------------------------------------------------------------------------
    function openCreatorOs(tabName = 'moodboard') {
        if (typeof window.switchView === 'function') window.switchView('reelStudio');
        if (typeof window.switchReelStudioTab === 'function') window.switchReelStudioTab('studioos');
        switchCreatorOsTab(tabName);
    }
    window.openCreatorOs = openCreatorOs;

    function switchCreatorOsTab(tabName, btn = null) {
        stateCos.activeTab = tabName || 'moodboard';
        const tabs = document.querySelectorAll('.cos-subtab');
        tabs.forEach(t => t.classList.toggle('active', t.dataset.costab === stateCos.activeTab));
        if (btn) btn.classList.add('active');

        ['moodboard', 'galaxy', 'pipeline', 'mediaai', 'spy', 'import'].forEach(k => {
            const pane = document.getElementById(`cosTab_${k}`);
            if (!pane) return;
            pane.classList.toggle('hidden', k !== stateCos.activeTab);
        });

        if (stateCos.activeTab === 'moodboard') loadMoodboardsList();
        if (stateCos.activeTab === 'galaxy') loadClipGalaxy2D();
        if (stateCos.activeTab === 'pipeline') loadPipelineBoard();
        if (stateCos.activeTab === 'mediaai' && typeof window.initLocalMediaAiView === 'function') window.initLocalMediaAiView();
        if (stateCos.activeTab === 'spy') { loadCreatorSpy(); loadLeadsForPitchSelect(); }
        if (stateCos.activeTab === 'import') populateImportCollectionDropdowns();
    }
    window.switchCreatorOsTab = switchCreatorOsTab;

    function initCreatorOsView() {
        if (!stateCos.initialized) {
            stateCos.initialized = true;
            bindMoodboardViewportEvents();
            bindGalaxyCanvasEvents();
            populateImportCollectionDropdowns();
        }
        switchCreatorOsTab(stateCos.activeTab || 'moodboard');
    }
    window.initCreatorOsView = initCreatorOsView;

    function populateImportCollectionDropdowns() {
        const cols = (window.state?.collections || []).filter(c => c.type !== 'smart');
        ['cosGalaxyCollectionSelect', 'cosImportColSelect', 'cosLocalColSelect'].forEach(id => {
            const sel = document.getElementById(id);
            if (!sel) return;
            const prev = sel.value || 'all';
            const opts = ['<option value="all">🌐 All Collections</option>'];
            cols.forEach(c => opts.push(`<option value="${esc(String(c.id))}">📁 ${esc(c.name)} (${c.count || 0})</option>`));
            sel.innerHTML = opts.join('');
            sel.value = [...sel.options].some(o => o.value === prev) ? prev : 'all';
        });
    }

    // ------------------------------------------------------------------------
    // 1. Infinite Creative Moodboard & Shotboard Canvas
    // ------------------------------------------------------------------------
    async function loadMoodboardsList() {
        try {
            const res = await fetch('/api/creator-os/moodboards').then(r => r.json());
            stateCos.boards = res.boards || [];
            if (!stateCos.currentBoard) {
                if (stateCos.boards.length > 0) {
                    stateCos.currentBoard = structuredClone ? structuredClone(stateCos.boards[0]) : JSON.parse(JSON.stringify(stateCos.boards[0]));
                } else {
                    stateCos.currentBoard = { id: '', title: 'VOXO & Creative Campaign Board', viewport: { x: 0, y: 0, zoom: 1 }, nodes: [], edges: [] };
                }
            }
            const sel = document.getElementById('cosMoodboardBoardSelect');
            if (sel) {
                sel.innerHTML = stateCos.boards.length
                    ? stateCos.boards.map(b => `<option value="${esc(b.id)}">${esc(b.title)} (${b.nodes?.length || 0})</option>`).join('')
                    : '<option value="">New Moodboard</option>';
                if (stateCos.currentBoard?.id && [...sel.options].some(o => o.value === stateCos.currentBoard.id)) {
                    sel.value = stateCos.currentBoard.id;
                }
            }
            const titleInp = document.getElementById('cosMoodboardTitleInput');
            if (titleInp && stateCos.currentBoard) titleInp.value = stateCos.currentBoard.title || '';
            renderMoodboardStage();
            searchMoodboardVaultPicker();
        } catch (err) {
            console.warn('loadMoodboardsList error:', err.message);
        }
    }

    function selectMoodboardFromDropdown() {
        const id = document.getElementById('cosMoodboardBoardSelect')?.value;
        const found = stateCos.boards.find(b => String(b.id) === String(id));
        if (found) {
            stateCos.currentBoard = JSON.parse(JSON.stringify(found));
            const titleInp = document.getElementById('cosMoodboardTitleInput');
            if (titleInp) titleInp.value = stateCos.currentBoard.title || '';
            renderMoodboardStage();
        }
    }
    window.selectMoodboardFromDropdown = selectMoodboardFromDropdown;

    function createNewMoodboard() {
        const title = prompt('Moodboard title:', 'New Campaign Shotboard');
        if (!title) return;
        stateCos.currentBoard = { id: `mb_${Date.now()}`, title: title.trim(), viewport: { x: 0, y: 0, zoom: 1 }, nodes: [], edges: [] };
        saveCurrentMoodboard(true);
    }
    window.createNewMoodboard = createNewMoodboard;

    async function saveCurrentMoodboard(silent = false) {
        if (!stateCos.currentBoard) return;
        const titleInp = document.getElementById('cosMoodboardTitleInput');
        if (titleInp && titleInp.value.trim()) stateCos.currentBoard.title = titleInp.value.trim();
        try {
            const res = await fetch('/api/creator-os/moodboards', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(stateCos.currentBoard)
            }).then(r => r.json());
            if (res.success && res.board) {
                stateCos.currentBoard = res.board;
                await loadMoodboardsList();
                if (!silent) notify('Moodboard saved locally!', 'success');
            }
        } catch (err) {
            notify(`Save failed: ${err.message}`, 'error');
        }
    }
    window.saveCurrentMoodboard = saveCurrentMoodboard;

    async function deleteCurrentMoodboard() {
        if (!stateCos.currentBoard?.id || !confirm('Delete this moodboard?')) return;
        await fetch(`/api/creator-os/moodboards/${encodeURIComponent(stateCos.currentBoard.id)}`, { method: 'DELETE' });
        stateCos.currentBoard = null;
        await loadMoodboardsList();
        notify('Moodboard deleted', 'info');
    }
    window.deleteCurrentMoodboard = deleteCurrentMoodboard;

    function addMoodboardCustomNode(kind = 'note') {
        if (!stateCos.currentBoard) return;
        const idx = stateCos.currentBoard.nodes.length;
        const vp = stateCos.currentBoard.viewport || { x: 0, y: 0, zoom: 1 };
        const node = {
            id: `n_${Date.now()}_${idx}`,
            kind,
            x: Math.round((80 - vp.x) / vp.zoom + (idx % 3) * 40),
            y: Math.round((80 - vp.y) / vp.zoom + (idx % 3) * 40),
            w: kind === 'header' ? 320 : 230,
            color: kind === 'prompt' ? '#a855f7' : (kind === 'palette' ? '#38bdf8' : '#ec4899'),
            text: kind === 'header' ? 'SECTION HEADER' : (kind === 'prompt' ? 'AI Video / Photoshoot Prompt...' : (kind === 'palette' ? 'Brand Palette' : 'Creative / Hook Note...')),
            hexList: kind === 'palette' ? ['#0f172a', '#ec4899', '#38bdf8', '#f59e0b'] : []
        };
        stateCos.currentBoard.nodes.push(node);
        renderMoodboardStage();
    }
    window.addMoodboardCustomNode = addMoodboardCustomNode;

    function toggleMoodboardConnectMode(btn) {
        stateCos.connectMode = !stateCos.connectMode;
        stateCos.connectFromId = '';
        const vp = document.getElementById('cosMoodboardViewport');
        if (vp) vp.classList.toggle('connect-mode', stateCos.connectMode);
        if (btn) btn.classList.toggle('active', stateCos.connectMode);
        renderMoodboardStage();
    }
    window.toggleMoodboardConnectMode = toggleMoodboardConnectMode;

    function removeMoodboardNode(nodeId) {
        if (!stateCos.currentBoard) return;
        stateCos.currentBoard.nodes = (stateCos.currentBoard.nodes || []).filter(n => n.id !== nodeId);
        stateCos.currentBoard.edges = (stateCos.currentBoard.edges || []).filter(e => e.from !== nodeId && e.to !== nodeId);
        renderMoodboardStage();
    }
    window.removeMoodboardNode = removeMoodboardNode;

    function updateMoodboardNodeText(nodeId, val) {
        const n = stateCos.currentBoard?.nodes?.find(x => x.id === nodeId);
        if (n) n.text = val;
    }
    window.updateMoodboardNodeText = updateMoodboardNodeText;

    function searchMoodboardVaultPicker() {
        const q = (document.getElementById('cosMoodboardVaultSearch')?.value || '').trim().toLowerCase();
        const box = document.getElementById('cosMoodboardVaultResults');
        if (!box) return;
        const pool = window.state?.allContent || [];
        const matches = (q
            ? pool.filter(it => `${it.username || ''} ${it.caption || ''} ${(it.collectionNames || []).join(' ')}`.toLowerCase().includes(q))
            : pool
        ).slice(0, 24);

        box.innerHTML = matches.map(it => `
            <div class="cos-mb-pick-row">
                <img src="${esc(it.localThumbnail || `/api/thumbnails/${it.id}`)}" onerror="this.src='/unlockt-logo.png'">
                <div style="flex:1;min-width:0;">
                    <div style="font-size:11.5px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">@${esc(it.username || 'creator')}</div>
                    <div style="font-size:10px;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(it.caption || '')}</div>
                </div>
                <button type="button" class="voxo-mini-action" data-id="${esc(String(it.id))}" onclick="addVaultItemToCurrentMoodboard(this.dataset.id)" title="Place on Moodboard">+</button>
            </div>
        `).join('') || '<div style="font-size:11px;color:#64748b;padding:8px;">No matching saves</div>';
    }
    window.searchMoodboardVaultPicker = searchMoodboardVaultPicker;

    function addVaultItemToCurrentMoodboard(itemId) {
        const it = (window.state?.allContent || []).find(x => String(x.id) === String(itemId));
        if (!it || !stateCos.currentBoard) return;
        const idx = stateCos.currentBoard.nodes.length;
        stateCos.currentBoard.nodes.push({
            id: `n_${Date.now()}_${idx}`,
            kind: 'reel',
            x: 80 + (idx % 4) * 235,
            y: 80 + Math.floor(idx / 4) * 305,
            w: 210,
            itemId: String(it.id),
            username: it.username || 'creator',
            thumbnailUrl: it.localThumbnail || `/api/thumbnails/${it.id}`,
            views: Number(it.views || 0),
            text: String(it.caption || '').slice(0, 140),
            color: '#ec4899'
        });
        renderMoodboardStage();
        notify(`Added @${it.username || 'item'} to Moodboard`, 'success');
    }
    window.addVaultItemToCurrentMoodboard = addVaultItemToCurrentMoodboard;

    async function sendItemToMoodboard(itemId) {
        const it = (window.state?.allContent || []).find(x => String(x.id) === String(itemId));
        if (!it) return;
        const res = await fetch('/api/creator-os/moodboards/add-items', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                boardId: stateCos.currentBoard?.id || undefined,
                items: [{
                    id: String(it.id),
                    itemId: String(it.id),
                    kind: 'reel',
                    username: it.username || 'creator',
                    views: Number(it.views || 0),
                    caption: String(it.caption || '').slice(0, 180),
                    thumbnailUrl: `/api/thumbnails/${it.id}`
                }]
            })
        }).then(r => r.json());
        if (res.success && res.board) {
            stateCos.currentBoard = res.board;
            notify(`Added to Moodboard "${res.board.title}"!`, 'success');
        }
    }
    window.sendItemToMoodboard = sendItemToMoodboard;

    async function exportMoodboardHtmlDeck() {
        await saveCurrentMoodboard(true);
        if (!stateCos.currentBoard?.id) return;
        const res = await fetch(`/api/creator-os/moodboards/${encodeURIComponent(stateCos.currentBoard.id)}/export-html`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ board: stateCos.currentBoard })
        }).then(r => r.json());
        if (res.success && res.fileUrl) {
            window.open(res.fileUrl, '_blank', 'noopener');
            notify('Moodboard Deck HTML/PDF opened!', 'success');
        }
    }
    window.exportMoodboardHtmlDeck = exportMoodboardHtmlDeck;

    function exportMoodboardPng() {
        const board = stateCos.currentBoard;
        if (!board || !(board.nodes || []).length) {
            notify('Add at least 1 card to export PNG', 'info');
            return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = 1600;
        canvas.height = 1000;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#070b14';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 28px Inter, Arial, sans-serif';
        ctx.fillText(board.title || 'Creative Moodboard', 36, 48);

        const imgs = [];
        board.nodes.forEach(n => {
            const x = Math.max(20, Math.min(1360, n.x));
            const y = Math.max(70, Math.min(820, n.y));
            ctx.fillStyle = '#0f172a';
            ctx.strokeStyle = n.color || '#ec4899';
            ctx.lineWidth = 2;
            ctx.fillRect(x, y, n.w || 210, n.kind === 'reel' ? 240 : 120);
            ctx.strokeRect(x, y, n.w || 210, n.kind === 'reel' ? 240 : 120);
            ctx.fillStyle = '#e2e8f0';
            ctx.font = 'bold 13px Inter, Arial, sans-serif';
            ctx.fillText(n.kind === 'reel' ? `@${n.username || 'creator'}` : (n.text || '').slice(0, 34), x + 10, y + 22);
            if (n.kind === 'reel' && n.thumbnailUrl) {
                imgs.push({ url: n.thumbnailUrl, x, y, w: n.w || 210 });
            }
        });

        Promise.all(imgs.map(im => new Promise(res => {
            const image = new Image();
            image.crossOrigin = 'anonymous';
            image.onload = () => { ctx.drawImage(image, im.x + 4, im.y + 30, im.w - 8, 198); res(); };
            image.onerror = () => res();
            image.src = im.url;
        }))).then(() => {
            const a = document.createElement('a');
            a.download = `${(board.title || 'moodboard').replace(/[^a-z0-9_-]+/gi, '_')}.png`;
            a.href = canvas.toDataURL('image/png');
            a.click();
            notify('Exported Moodboard PNG!', 'success');
        });
    }
    window.exportMoodboardPng = exportMoodboardPng;

    function resetMoodboardZoom() {
        if (!stateCos.currentBoard) return;
        stateCos.currentBoard.viewport = { x: 0, y: 0, zoom: 1 };
        renderMoodboardStage();
    }
    window.resetMoodboardZoom = resetMoodboardZoom;

    function renderMoodboardStage() {
        const stage = document.getElementById('cosMoodboardStage');
        if (!stage || !stateCos.currentBoard) return;
        const vp = stateCos.currentBoard.viewport || { x: 0, y: 0, zoom: 1 };
        stage.style.transform = `translate(${vp.x}px, ${vp.y}px) scale(${vp.zoom})`;

        const nodes = stateCos.currentBoard.nodes || [];
        const edges = stateCos.currentBoard.edges || [];
        const nodesById = new Map(nodes.map(n => [n.id, n]));

        const edgePaths = edges.map(e => {
            const a = nodesById.get(e.from);
            const b = nodesById.get(e.to);
            if (!a || !b) return '';
            const x1 = a.x + (a.w || 210) / 2;
            const y1 = a.y + 80;
            const x2 = b.x + (b.w || 210) / 2;
            const y2 = b.y + 80;
            const cx = (x1 + x2) / 2;
            return `<path d="M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}" stroke="${esc(e.color || '#38bdf8')}" stroke-width="3" fill="none" stroke-dasharray="6 4"/>`;
        }).join('');

        const nodesHtml = nodes.map(n => `
            <div class="cos-mb-node ${stateCos.connectFromId === n.id ? 'connecting' : ''}" data-nodeid="${esc(n.id)}" style="left:${n.x}px;top:${n.y}px;width:${n.w || 210}px;border-top:3px solid ${esc(n.color || '#ec4899')};">
                <div class="cos-mb-node-head">
                    <span>${n.kind === 'reel' ? `@${esc(n.username || 'creator')}` : esc(n.kind.toUpperCase())}</span>
                    <div style="display:flex;gap:4px;">
                        ${n.itemId ? `<button type="button" class="voxo-mini-action" style="padding:1px 5px;font-size:10px;" data-item="${esc(n.itemId)}" onclick="event.stopPropagation(); if(window.openItemFromCacheCenter) openItemFromCacheCenter(this.dataset.item)">▶</button>` : ''}
                        <button type="button" class="voxo-mini-action" style="padding:1px 5px;font-size:10px;color:#fca5a5;" data-nid="${esc(n.id)}" onclick="event.stopPropagation(); removeMoodboardNode(this.dataset.nid)">✕</button>
                    </div>
                </div>
                ${n.kind === 'reel' ? `<img src="${esc(n.thumbnailUrl || `/api/thumbnails/${n.itemId}`)}" onerror="this.src='/unlockt-logo.png'">` : ''}
                ${n.hexList?.length ? `<div style="display:flex;gap:6px;padding:8px 10px 0;">${n.hexList.map(hx => `<span class="vi-dna-swatch" style="background:${esc(hx)};" title="${esc(hx)}"></span>`).join('')}</div>` : ''}
                <textarea rows="${n.kind === 'reel' ? 2 : 3}" data-nid="${esc(n.id)}" oninput="updateMoodboardNodeText(this.dataset.nid, this.value)">${esc(n.text || '')}</textarea>
            </div>
        `).join('');

        stage.innerHTML = `<svg id="cosMoodboardEdgesSvg" class="cos-mb-edges">${edgePaths}</svg>${nodesHtml}`;
    }

    function bindMoodboardViewportEvents() {
        const vp = document.getElementById('cosMoodboardViewport');
        if (!vp) return;
        let dragMode = null; // 'node' | 'pan'
        let activeNodeId = '';
        let startX = 0, startY = 0, origX = 0, origY = 0;

        vp.addEventListener('pointerdown', (ev) => {
            if (!stateCos.currentBoard) return;
            const nodeEl = ev.target.closest('.cos-mb-node');
            if (ev.target.tagName === 'TEXTAREA' || ev.target.tagName === 'BUTTON') return;

            if (nodeEl && stateCos.connectMode) {
                const nid = nodeEl.dataset.nodeid;
                if (!stateCos.connectFromId) {
                    stateCos.connectFromId = nid;
                    renderMoodboardStage();
                } else if (stateCos.connectFromId !== nid) {
                    stateCos.currentBoard.edges.push({ id: `e_${Date.now()}`, from: stateCos.connectFromId, to: nid, color: '#38bdf8' });
                    stateCos.connectFromId = '';
                    renderMoodboardStage();
                }
                return;
            }

            startX = ev.clientX;
            startY = ev.clientY;
            if (nodeEl) {
                dragMode = 'node';
                activeNodeId = nodeEl.dataset.nodeid;
                const node = stateCos.currentBoard.nodes.find(n => n.id === activeNodeId);
                if (!node) return;
                origX = node.x;
                origY = node.y;
            } else {
                dragMode = 'pan';
                origX = stateCos.currentBoard.viewport?.x || 0;
                origY = stateCos.currentBoard.viewport?.y || 0;
            }
            vp.setPointerCapture?.(ev.pointerId);
        });

        vp.addEventListener('pointermove', (ev) => {
            if (!dragMode || !stateCos.currentBoard) return;
            const zoom = stateCos.currentBoard.viewport?.zoom || 1;
            const dx = ev.clientX - startX;
            const dy = ev.clientY - startY;
            if (dragMode === 'node') {
                const node = stateCos.currentBoard.nodes.find(n => n.id === activeNodeId);
                if (node) {
                    node.x = Math.round(origX + dx / zoom);
                    node.y = Math.round(origY + dy / zoom);
                    renderMoodboardStage();
                }
            } else if (dragMode === 'pan') {
                stateCos.currentBoard.viewport.x = Math.round(origX + dx);
                stateCos.currentBoard.viewport.y = Math.round(origY + dy);
                renderMoodboardStage();
            }
        });

        vp.addEventListener('pointerup', () => { dragMode = null; activeNodeId = ''; });

        vp.addEventListener('wheel', (ev) => {
            if (!stateCos.currentBoard) return;
            ev.preventDefault();
            const z = stateCos.currentBoard.viewport?.zoom || 1;
            const nextZ = Math.max(0.35, Math.min(2.2, Number((z + (ev.deltaY < 0 ? 0.08 : -0.08)).toFixed(2))));
            stateCos.currentBoard.viewport.zoom = nextZ;
            renderMoodboardStage();
        }, { passive: false });
    }

    // ------------------------------------------------------------------------
    // 2. 2D CLIP Taste Galaxy (PCA Vector Map + Shift+Lasso)
    // ------------------------------------------------------------------------
    async function loadClipGalaxy2D() {
        const colId = document.getElementById('cosGalaxyCollectionSelect')?.value || 'all';
        const limit = document.getElementById('cosGalaxyLimitSelect')?.value || '2500';
        const statsEl = document.getElementById('cosGalaxyStats');
        if (statsEl) statsEl.textContent = '⏳ Computing 2D CLIP visual projection...';
        try {
            const res = await fetch(`/api/creator-os/clip-galaxy?collectionId=${encodeURIComponent(colId)}&limit=${encodeURIComponent(limit)}`).then(r => r.json());
            if (!res.success) throw new Error(res.error || 'Failed loading galaxy');
            stateCos.galaxyData = res;
            if (statsEl) statsEl.textContent = `🌌 Showing ${res.points.length.toLocaleString()} of ${res.totalIndexed.toLocaleString()} CLIP vectors · ${res.islands.length} Visual Islands · ${res.elapsedMs}ms (Drag to pan, Wheel to zoom, Shift+Drag to Lasso)`;
            drawGalaxyCanvas();
        } catch (err) {
            if (statsEl) statsEl.textContent = `⚠️ ${err.message}`;
        }
    }
    window.loadClipGalaxy2D = loadClipGalaxy2D;

    function resetGalaxyCamera() {
        stateCos.galaxyCam = { zoom: 1, offX: 0, offY: 0 };
        stateCos.lassoIds = [];
        updateLassoBar();
        drawGalaxyCanvas();
    }
    window.resetGalaxyCamera = resetGalaxyCamera;

    function drawGalaxyCanvas(lassoBox = null) {
        const canvas = document.getElementById('cosGalaxyCanvas');
        if (!canvas || !stateCos.galaxyData) return;
        const rect = canvas.getBoundingClientRect();
        const w = Math.max(300, Math.round(rect.width || 900));
        const h = Math.max(240, Math.round(rect.height || 580));
        if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
        }
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, w, h);

        // Starfield backdrop
        ctx.fillStyle = '#060913';
        ctx.fillRect(0, 0, w, h);

        const cam = stateCos.galaxyCam;
        const pad = 42;
        const toScreen = (nx, ny) => [
            ((nx + 1) / 2) * (w - pad * 2) * cam.zoom + pad * cam.zoom + cam.offX + w * (1 - cam.zoom) * 0.5,
            ((ny + 1) / 2) * (h - pad * 2) * cam.zoom + pad * cam.zoom + cam.offY + h * (1 - cam.zoom) * 0.5
        ];

        const lassoSet = new Set(stateCos.lassoIds);
        const pts = stateCos.galaxyData.points || [];
        const screenPts = [];
        const rBase = Math.max(2.6, Math.min(6.5, 2.8 * Math.sqrt(cam.zoom)));

        for (let i = 0; i < pts.length; i++) {
            const p = pts[i];
            const [sx, sy] = toScreen(p.x, p.y);
            if (sx < -12 || sx > w + 12 || sy < -12 || sy > h + 12) continue;
            const isSel = lassoSet.has(p.id);
            ctx.beginPath();
            ctx.arc(sx, sy, isSel ? rBase + 2.5 : rBase, 0, Math.PI * 2);
            ctx.fillStyle = p.colorHex || '#38bdf8';
            ctx.globalAlpha = isSel ? 1 : 0.78;
            ctx.fill();
            if (isSel) {
                ctx.lineWidth = 2;
                ctx.strokeStyle = '#ffffff';
                ctx.stroke();
            }
            screenPts.push({ p, sx, sy, r: rBase + 3 });
        }
        ctx.globalAlpha = 1;
        stateCos.galaxyPointsScreen = screenPts;

        // Island labels
        ctx.font = 'bold 12px Inter, Arial, sans-serif';
        ctx.textAlign = 'center';
        for (const isl of (stateCos.galaxyData.islands || [])) {
            const [ix, iy] = toScreen(isl.cx, isl.cy);
            const label = `${isl.label} (${isl.count})`;
            const tw = ctx.measureText(label).width + 16;
            ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
            ctx.strokeStyle = 'rgba(168, 85, 247, 0.55)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect ? ctx.roundRect(ix - tw / 2, iy - 12, tw, 22, 11) : ctx.rect(ix - tw / 2, iy - 12, tw, 22);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#e9d5ff';
            ctx.fillText(label, ix, iy + 3);
        }

        if (lassoBox) {
            ctx.strokeStyle = '#ec4899';
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 4]);
            ctx.strokeRect(lassoBox.x, lassoBox.y, lassoBox.w, lassoBox.h);
            ctx.fillStyle = 'rgba(236, 72, 153, 0.14)';
            ctx.fillRect(lassoBox.x, lassoBox.y, lassoBox.w, lassoBox.h);
            ctx.setLineDash([]);
        }
    }
    window.drawGalaxyCanvas = drawGalaxyCanvas;

    function updateLassoBar() {
        const bar = document.getElementById('cosGalaxyLassoBar');
        const cnt = document.getElementById('cosGalaxyLassoCount');
        if (!bar || !cnt) return;
        if (stateCos.lassoIds.length > 0) {
            bar.classList.remove('hidden');
            cnt.textContent = `${stateCos.lassoIds.length} cluster items selected`;
        } else {
            bar.classList.add('hidden');
        }
    }

    async function sendLassoToMoodboard() {
        if (!stateCos.lassoIds.length || !stateCos.galaxyData) return;
        const byId = new Map(stateCos.galaxyData.points.map(p => [p.id, p]));
        const items = stateCos.lassoIds.slice(0, 12).map(id => byId.get(id)).filter(Boolean).map(p => ({
            id: p.id, itemId: p.id, kind: 'reel', username: p.username, views: p.views, caption: p.caption, thumbnailUrl: p.thumbnailUrl
        }));
        const res = await fetch('/api/creator-os/moodboards/add-items', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ boardTitle: 'Galaxy Cluster Board', items })
        }).then(r => r.json());
        if (res.success) {
            stateCos.currentBoard = res.board;
            openCreatorOs('moodboard');
            notify(`Added ${res.addedCount} Galaxy items to Moodboard!`, 'success');
        }
    }
    window.sendLassoToMoodboard = sendLassoToMoodboard;

    function sendLassoToBlender() {
        if (!stateCos.lassoIds.length) return;
        if (typeof window.sendCitedReelsToAiBlender === 'function') {
            window.sendCitedReelsToAiBlender(stateCos.lassoIds.slice(0, 5));
        }
    }
    window.sendLassoToBlender = sendLassoToBlender;

    function bindGalaxyCanvasEvents() {
        const canvas = document.getElementById('cosGalaxyCanvas');
        const tip = document.getElementById('cosGalaxyTooltip');
        if (!canvas) return;
        let mode = null; // 'pan' | 'lasso'
        let sx0 = 0, sy0 = 0, origOffX = 0, origOffY = 0;

        canvas.addEventListener('pointerdown', (ev) => {
            const rect = canvas.getBoundingClientRect();
            sx0 = ev.clientX - rect.left;
            sy0 = ev.clientY - rect.top;
            if (ev.shiftKey) {
                mode = 'lasso';
            } else {
                mode = 'pan';
                origOffX = stateCos.galaxyCam.offX;
                origOffY = stateCos.galaxyCam.offY;
            }
            canvas.setPointerCapture?.(ev.pointerId);
        });

        canvas.addEventListener('pointermove', (ev) => {
            const rect = canvas.getBoundingClientRect();
            const mx = ev.clientX - rect.left;
            const my = ev.clientY - rect.top;

            if (mode === 'pan') {
                stateCos.galaxyCam.offX = origOffX + (mx - sx0);
                stateCos.galaxyCam.offY = origOffY + (my - sy0);
                drawGalaxyCanvas();
                return;
            }
            if (mode === 'lasso') {
                const box = { x: Math.min(sx0, mx), y: Math.min(sy0, my), w: Math.abs(mx - sx0), h: Math.abs(my - sy0) };
                stateCos.lassoIds = stateCos.galaxyPointsScreen
                    .filter(s => s.sx >= box.x && s.sx <= box.x + box.w && s.sy >= box.y && s.sy <= box.y + box.h)
                    .map(s => s.p.id);
                updateLassoBar();
                drawGalaxyCanvas(box);
                return;
            }

            // Hover tooltip
            let hit = null;
            for (let i = stateCos.galaxyPointsScreen.length - 1; i >= 0; i--) {
                const s = stateCos.galaxyPointsScreen[i];
                if (Math.hypot(s.sx - mx, s.sy - my) <= s.r + 2) { hit = s; break; }
            }
            if (tip) {
                if (hit) {
                    tip.classList.remove('hidden');
                    tip.style.left = `${Math.min(rect.width - 235, mx + 14)}px`;
                    tip.style.top = `${Math.min(rect.height - 200, my + 14)}px`;
                    tip.innerHTML = `
                        <img src="${esc(hit.p.thumbnailUrl)}" onerror="this.src='/unlockt-logo.png'">
                        <div style="font-size:12px;font-weight:800;color:#fff;">@${esc(hit.p.username)} · ${fmtNum(hit.p.views)} views</div>
                        <div style="font-size:10.5px;color:${esc(hit.p.colorHex)};margin:2px 0;">${esc(hit.p.macroName)}</div>
                        <div style="font-size:10.5px;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(hit.p.caption || '')}</div>
                    `;
                } else {
                    tip.classList.add('hidden');
                }
            }
        });

        canvas.addEventListener('pointerup', (ev) => {
            if (mode === 'pan') {
                const rect = canvas.getBoundingClientRect();
                const mx = ev.clientX - rect.left;
                const my = ev.clientY - rect.top;
                if (Math.hypot(mx - sx0, my - sy0) < 4) {
                    const hit = stateCos.galaxyPointsScreen.find(s => Math.hypot(s.sx - mx, s.sy - my) <= s.r + 3);
                    if (hit && window.openItemFromCacheCenter) window.openItemFromCacheCenter(hit.p.id);
                }
            }
            mode = null;
            drawGalaxyCanvas();
        });

        canvas.addEventListener('wheel', (ev) => {
            ev.preventDefault();
            stateCos.galaxyCam.zoom = Math.max(0.5, Math.min(6, Number((stateCos.galaxyCam.zoom * (ev.deltaY < 0 ? 1.15 : 0.87)).toFixed(2))));
            drawGalaxyCanvas();
        }, { passive: false });
    }

    // ------------------------------------------------------------------------
    // 3. Content Production Pipeline & Calendar
    // ------------------------------------------------------------------------
    async function loadPipelineBoard() {
        try {
            const res = await fetch('/api/creator-os/pipeline').then(r => r.json());
            stateCos.pipelineCards = res.cards || [];
            renderPipelineView();
        } catch (err) {
            console.warn('loadPipelineBoard error:', err.message);
        }
    }

    function setPipelineViewMode(mode) {
        stateCos.pipelineView = mode === 'calendar' ? 'calendar' : 'kanban';
        document.getElementById('cosPipelineKanban')?.classList.toggle('hidden', stateCos.pipelineView !== 'kanban');
        document.getElementById('cosPipelineCalendar')?.classList.toggle('hidden', stateCos.pipelineView !== 'calendar');
        renderPipelineView();
    }
    window.setPipelineViewMode = setPipelineViewMode;

    function shiftPipelineMonth(delta) {
        const d = new Date(stateCos.calYear, stateCos.calMonth + Number(delta || 0), 1);
        stateCos.calYear = d.getFullYear();
        stateCos.calMonth = d.getMonth();
        renderPipelineView();
    }
    window.shiftPipelineMonth = shiftPipelineMonth;

    function renderPipelineView() {
        const kb = document.getElementById('cosPipelineKanban');
        const cal = document.getElementById('cosPipelineCalendar');
        if (kb && stateCos.pipelineView === 'kanban') {
            kb.innerHTML = STAGES.map((st, sIdx) => {
                const cards = stateCos.pipelineCards.filter(c => c.stage === st.id);
                return `
                    <div class="cos-k-col">
                        <div class="cos-k-col-head"><span>${st.label}</span><span class="ailab-subtab-badge">${cards.length}</span></div>
                        ${cards.map(c => `
                            <div class="cos-k-card">
                                <div style="font-weight:800;color:#fff;font-size:12.5px;">${esc(c.title)}</div>
                                ${c.microNiche ? `<div style="color:#f472b6;font-size:10.5px;">${esc(c.microNiche)}</div>` : ''}
                                ${c.scheduledDate ? `<div style="color:#38bdf8;font-size:10.5px;">📅 ${esc(c.scheduledDate)}</div>` : ''}
                                ${c.hookA ? `<div style="color:#cbd5e1;font-size:10.5px;">🎣 "${esc(c.hookA.slice(0, 68))}"</div>` : ''}
                                ${(c.trialMetrics?.hold3sPct || c.trialMetrics?.views) ? `<div style="color:#6ee7b7;font-size:10.5px;">📊 3s ${c.trialMetrics.hold3sPct}% · DM ${c.trialMetrics.dmSendsPerReach} · ${fmtNum(c.trialMetrics.views)} views</div>` : ''}
                                <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px;">
                                    ${sIdx > 0 ? `<button type="button" class="voxo-mini-action" data-id="${esc(c.id)}" data-stage="${STAGES[sIdx - 1].id}" onclick="movePipelineCardStage(this.dataset.id, this.dataset.stage)">←</button>` : ''}
                                    ${sIdx < STAGES.length - 1 ? `<button type="button" class="voxo-mini-action" data-id="${esc(c.id)}" data-stage="${STAGES[sIdx + 1].id}" onclick="movePipelineCardStage(this.dataset.id, this.dataset.stage)">→</button>` : ''}
                                    <button type="button" class="voxo-mini-action" data-id="${esc(c.id)}" onclick="promptEditPipelineCard(this.dataset.id)">✏️</button>
                                    <button type="button" class="voxo-mini-action" style="color:#fca5a5;" data-id="${esc(c.id)}" onclick="deletePipelineCardUi(this.dataset.id)">🗑️</button>
                                </div>
                            </div>
                        `).join('')}
                    </div>`;
            }).join('');
        }

        if (cal && stateCos.pipelineView === 'calendar') {
            const first = new Date(stateCos.calYear, stateCos.calMonth, 1);
            const daysInMonth = new Date(stateCos.calYear, stateCos.calMonth + 1, 0).getDate();
            const startDow = first.getDay();
            const monthTitle = first.toLocaleString('en-US', { month: 'long', year: 'numeric' });
            const cells = [];
            for (let i = 0; i < startDow; i++) cells.push('<div class="cos-cal-cell" style="opacity:0.3;"></div>');
            for (let day = 1; day <= daysInMonth; day++) {
                const iso = `${stateCos.calYear}-${String(stateCos.calMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                const dayCards = stateCos.pipelineCards.filter(c => c.scheduledDate === iso);
                cells.push(`
                    <div class="cos-cal-cell">
                        <div style="font-weight:800;color:#94a3b8;">${day}</div>
                        ${dayCards.map(c => `<div class="cos-cal-pill" title="${esc(c.title)}">${esc(c.title)}</div>`).join('')}
                    </div>
                `);
            }
            cal.innerHTML = `
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                    <button type="button" class="voxo-pill-btn" onclick="shiftPipelineMonth(-1)">◀ Prev</button>
                    <h3 style="margin:0;color:#fff;">📅 ${esc(monthTitle)}</h3>
                    <button type="button" class="voxo-pill-btn" onclick="shiftPipelineMonth(1)">Next ▶</button>
                </div>
                <div class="cos-cal-grid">${cells.join('')}</div>
            `;
        }
    }

    async function addQuickPipelineCard() {
        const title = document.getElementById('cosNewPipeTitle')?.value?.trim() || '';
        if (!title) { notify('Enter a Reel concept title', 'info'); return; }
        const stage = document.getElementById('cosNewPipeStage')?.value || 'idea';
        const scheduledDate = document.getElementById('cosNewPipeDate')?.value || '';
        const hookA = document.getElementById('cosNewPipeHook')?.value?.trim() || '';
        await sendToContentPipeline({ title, stage, scheduledDate, hookA, sourceType: 'manual' }, false);
        const tEl = document.getElementById('cosNewPipeTitle'); if (tEl) tEl.value = '';
        const hEl = document.getElementById('cosNewPipeHook'); if (hEl) hEl.value = '';
    }
    window.addQuickPipelineCard = addQuickPipelineCard;

    async function sendToContentPipeline(card = {}, openAfter = true) {
        const res = await fetch('/api/creator-os/pipeline', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(card)
        }).then(r => r.json());
        if (res.success) {
            await loadPipelineBoard();
            notify(`Added "${res.card.title}" to Production Pipeline!`, 'success');
            if (openAfter) openCreatorOs('pipeline');
        }
    }
    window.sendToContentPipeline = sendToContentPipeline;

    async function movePipelineCardStage(id, stage) {
        await fetch('/api/creator-os/pipeline', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id, stage })
        });
        await loadPipelineBoard();
    }
    window.movePipelineCardStage = movePipelineCardStage;

    async function promptEditPipelineCard(id) {
        const c = stateCos.pipelineCards.find(x => x.id === id);
        if (!c) return;
        const nextDate = prompt('Scheduled post date (YYYY-MM-DD, optional):', c.scheduledDate || new Date().toISOString().slice(0, 10));
        if (nextDate === null) return;
        const hold3 = prompt('Trial Reel 3-sec hold % (e.g. 68):', String(c.trialMetrics?.hold3sPct || 0));
        const views = prompt('Trial / Post views count:', String(c.trialMetrics?.views || 0));
        await fetch('/api/creator-os/pipeline', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                id,
                scheduledDate: nextDate.trim(),
                trialMetrics: { ...c.trialMetrics, hold3sPct: Number(hold3 || 0), views: Number(views || 0) }
            })
        });
        await loadPipelineBoard();
        notify('Pipeline card updated!', 'success');
    }
    window.promptEditPipelineCard = promptEditPipelineCard;

    async function deletePipelineCardUi(id) {
        await fetch(`/api/creator-os/pipeline/${encodeURIComponent(id)}`, { method: 'DELETE' });
        await loadPipelineBoard();
        notify('Pipeline card deleted', 'info');
    }
    window.deletePipelineCardUi = deletePipelineCardUi;

    async function importBlueprintsIntoPipeline() {
        const res = await fetch('/api/ai/blueprints').then(r => r.json());
        const bps = (res.blueprints || []).slice(0, 5);
        for (const b of bps) {
            if (stateCos.pipelineCards.some(c => c.sourceId === b.id)) continue;
            await fetch('/api/creator-os/pipeline', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    title: b.title || 'Micro-Niche Blueprint',
                    stage: 'blueprint',
                    macroNiche: b.niche_path?.macro || '',
                    microNiche: b.niche_path?.micro || b.niche_path?.niche || '',
                    hookA: b.hooks_pack?.[0]?.hook_0_2s || '',
                    hookB: b.hooks_pack?.[1]?.hook_0_2s || '',
                    sourceType: 'blueprint',
                    sourceId: b.id
                })
            });
        }
        await loadPipelineBoard();
        notify('Imported blueprints into Pipeline!', 'success');
    }
    window.importBlueprintsIntoPipeline = importBlueprintsIntoPipeline;

    // ------------------------------------------------------------------------
    // 4. Creator Intelligence Spy & VOXO 1-Click Client Pitch Studio
    // ------------------------------------------------------------------------
    async function loadCreatorSpy() {
        const q = document.getElementById('cosSpySearch')?.value?.trim() || '';
        const sortBy = document.getElementById('cosSpySort')?.value || 'saves';
        const grid = document.getElementById('cosSpyGrid');
        if (!grid) return;
        grid.innerHTML = '<div style="padding:20px;color:#94a3b8;">⏳ Profiling top saved creators...</div>';
        try {
            const res = await fetch(`/api/creator-os/creator-spy?search=${encodeURIComponent(q)}&sortBy=${encodeURIComponent(sortBy)}&limit=40`).then(r => r.json());
            stateCos.spyCreators = res.creators || [];
            grid.innerHTML = stateCos.spyCreators.map(c => `
                <div class="vi-panel">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                        <b style="color:#fff;font-size:14px;">@${esc(c.username)}</b>
                        <span class="vi-opp-badge">${c.saveCount} saves</span>
                    </div>
                    <div style="font-size:11.5px;color:#cbd5e1;margin-bottom:6px;">
                        👁️ ${c.viewsKnownCount === 0 || c.totalViews === 0 ? '<b>Views n/a</b>' : `Total <b>${fmtNum(c.totalViews)}</b>`}${Number(c.viewsKnownCount || 0) >= 2 && Number(c.outlierMultiplier || 0) > 0 ? ` · 🚀 Peak Outlier <b>${c.outlierMultiplier}x</b>` : ''} · ${c.avgEngagementPct}% ER
                    </div>
                    <div style="font-size:11px;color:#f472b6;margin-bottom:8px;">🎯 ${esc(c.dominantNiche)} · 🎨 ${esc(c.dominantMood)}</div>
                    <div class="vi-mini-thumbs" style="margin-bottom:8px;">
                        ${(c.sampleItems || []).map(it => `<img src="${esc(it.thumbnailUrl)}" style="width:52px;height:66px;" onerror="this.src='/unlockt-logo.png'" onclick="if(window.openItemFromCacheCenter) openItemFromCacheCenter('${esc(String(it.id))}')">`).join('')}
                    </div>
                    <button type="button" class="voxo-mini-action" data-brand="${esc(c.username)}" data-niche="${esc(c.dominantNiche)}" onclick="openVoxoPitchForLead(this.dataset.brand, this.dataset.niche, '', this.dataset.brand)">✨ Pitch Similar VOXO Style</button>
                </div>
            `).join('') || '<p class="no-data">No matching creators found</p>';
        } catch (err) {
            grid.innerHTML = `<div style="color:#fca5a5;">${esc(err.message)}</div>`;
        }
    }
    window.loadCreatorSpy = loadCreatorSpy;

    async function loadLeadsForPitchSelect() {
        const sel = document.getElementById('cosPitchLeadSelect');
        if (!sel) return;
        try {
            const res = await fetch('/api/leads').then(r => r.json());
            const leads = Object.values(res.leads || {});
            sel.innerHTML = '<option value="">💼 Pick Brand Lead or Enter Custom Below</option>' +
                leads.slice(0, 60).map(l => `<option value="${esc(l.username || '')}" data-brand="${esc(l.fullName || l.username || '')}" data-niche="${esc(l.niche || l.categoryName || 'Fashion & Lifestyle')}" data-wa="${esc(l.whatsappNumber || l.phone || '')}">${esc(l.fullName || l.username)} (@${esc(l.username)})</option>`).join('');
        } catch (_) {}
    }

    function onSelectPitchLead() {
        const sel = document.getElementById('cosPitchLeadSelect');
        const opt = sel?.selectedOptions?.[0];
        if (!opt || !opt.value) return;
        const bEl = document.getElementById('cosPitchBrandInput');
        const nEl = document.getElementById('cosPitchNicheInput');
        const wEl = document.getElementById('cosPitchWhatsappInput');
        if (bEl) bEl.value = opt.dataset.brand || opt.value;
        if (nEl) nEl.value = opt.dataset.niche || '';
        if (wEl) wEl.value = opt.dataset.wa || '';
    }
    window.onSelectPitchLead = onSelectPitchLead;

    function openVoxoPitchForLead(brandName, niche, whatsapp = '', handle = '') {
        openCreatorOs('spy');
        setTimeout(() => {
            const bEl = document.getElementById('cosPitchBrandInput'); if (bEl) bEl.value = brandName || '';
            const nEl = document.getElementById('cosPitchNicheInput'); if (nEl) nEl.value = niche || '';
            const wEl = document.getElementById('cosPitchWhatsappInput'); if (wEl) wEl.value = whatsapp || '';
            const aEl = document.getElementById('cosPitchAngleInput'); if (aEl && handle) aEl.value = `Inspired by @${handle}`;
            generateVoxoPitchInteractive();
        }, 120);
    }
    window.openVoxoPitchForLead = openVoxoPitchForLead;

    async function generateVoxoPitchInteractive() {
        const brandName = document.getElementById('cosPitchBrandInput')?.value?.trim() || 'Client Brand';
        const niche = document.getElementById('cosPitchNicheInput')?.value?.trim() || 'Fashion & Lifestyle';
        const whatsapp = document.getElementById('cosPitchWhatsappInput')?.value?.trim() || '';
        const customAngle = document.getElementById('cosPitchAngleInput')?.value?.trim() || '';
        const out = document.getElementById('cosPitchOutput');
        if (!out) return;
        out.innerHTML = '<div style="padding:18px;color:#94a3b8;">⏳ Matching 15K visual references &amp; building VOXO pitch deck...</div>';
        try {
            const res = await fetch('/api/creator-os/voxo-pitch', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ brandName, niche, whatsapp, customAngle })
            }).then(r => r.json());
            if (!res.success || !res.pitch) throw new Error(res.error || 'Pitch generation failed');
            const p = res.pitch;
            const waClean = String(p.whatsapp || '').replace(/[^0-9]/g, '');
            const waHref = waClean ? `https://wa.me/${waClean}?text=${encodeURIComponent(p.whatsappMessage)}` : '';

            out.innerHTML = `
                <div class="vi-ai-upgrade-card">
                    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
                        <div>
                            <h3 style="margin:0;color:#fff;">✨ VOXO Pitch Deck Ready: ${esc(p.brandName)}</h3>
                            <div style="font-size:11.5px;color:#6ee7b7;">IG Seed Match: ${p.routing?.algorithmScore || 0}/100 · Paradox: ${esc(p.routing?.paradoxAudience?.cohortName || '')}</div>
                        </div>
                        <div style="display:flex;gap:8px;flex-wrap:wrap;">
                            <a href="${esc(p.fileUrl)}" target="_blank" rel="noopener" class="ailab-btn primary-glow" style="text-decoration:none;">🌐 Open Pitch Deck HTML/PDF</a>
                            ${waHref ? `<a href="${esc(waHref)}" target="_blank" rel="noopener" class="ailab-btn secondary" style="text-decoration:none;">💬 Send WhatsApp Pitch</a>` : ''}
                        </div>
                    </div>
                    <div class="vi-decode-grid">
                        <div class="vi-sub-card">
                            <b>💬 Human WhatsApp Message</b>
                            <p>${esc(p.whatsappMessage)}</p>
                            <button type="button" class="voxo-mini-action" style="margin-top:6px;" data-copy="${esc(p.whatsappMessage)}" onclick="if(window.copyBlueprintText) copyBlueprintText(this.dataset.copy, this)">📋 Copy WhatsApp</button>
                        </div>
                        <div class="vi-sub-card">
                            <b>📩 Instagram DM Message</b>
                            <p>${esc(p.dmMessage)}</p>
                            <button type="button" class="voxo-mini-action" style="margin-top:6px;" data-copy="${esc(p.dmMessage)}" onclick="if(window.copyBlueprintText) copyBlueprintText(this.dataset.copy, this)">📋 Copy DM</button>
                        </div>
                    </div>
                </div>
            `;
        } catch (err) {
            out.innerHTML = `<div style="color:#fca5a5;">⚠️ ${esc(err.message)}</div>`;
        }
    }
    window.generateVoxoPitchInteractive = generateVoxoPitchInteractive;

    // ------------------------------------------------------------------------
    // 5. Universal Importer & CLIP Visual Duplicate Cleaner
    // ------------------------------------------------------------------------
    async function importUrlToVault() {
        const url = document.getElementById('cosImportUrlInput')?.value?.trim() || '';
        const collectionId = document.getElementById('cosImportColSelect')?.value || 'all';
        const out = document.getElementById('cosImportResult');
        if (!url) { notify('Paste a TikTok, YouTube Shorts, Pinterest, X, or IG URL', 'info'); return; }
        if (out) out.innerHTML = '<div style="color:#94a3b8;padding:10px;">⏳ Downloading & indexing into local Vault...</div>';
        try {
            const res = await fetch('/api/tools/ytdlp', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ url, mode: 'mp4', saveToVault: true, collectionId })
            }).then(r => r.json());
            if (!res.success) throw new Error(res.error || 'Import failed');
            if (out) out.innerHTML = `<div class="vi-sub-card" style="border-color:rgba(16,185,129,0.5);">✅ Imported <b>${esc(res.filename)}</b> (${Math.round((res.sizeBytes || 0) / 1024)} KB) into Vault &amp; Color/Semantic Index!</div>`;
            notify('Imported into local Vault!', 'success');
        } catch (err) {
            if (out) out.innerHTML = `<div style="color:#fca5a5;padding:8px;">⚠️ ${esc(err.message)}</div>`;
        }
    }
    window.importUrlToVault = importUrlToVault;

    async function importLocalMediaFile() {
        const inp = document.getElementById('cosLocalFileInput');
        const file = inp?.files?.[0];
        if (!file) { notify('Choose an MP4, JPG, or PNG file first', 'info'); return; }
        const colId = document.getElementById('cosLocalColSelect')?.value || 'all';
        const caption = document.getElementById('cosLocalCaptionInput')?.value?.trim() || '';
        const out = document.getElementById('cosImportResult');
        if (out) out.innerHTML = '<div style="color:#94a3b8;padding:10px;">⏳ Reading & indexing local file...</div>';
        const reader = new FileReader();
        reader.onload = async () => {
            try {
                const res = await fetch('/api/creator-os/import-local', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ filename: file.name, dataUrl: reader.result, caption, collectionId: colId })
                }).then(r => r.json());
                if (!res.success) throw new Error(res.error || 'Upload failed');
                if (out) out.innerHTML = `<div class="vi-sub-card" style="border-color:rgba(16,185,129,0.5);">✅ Added <b>${esc(res.item.id)}</b> to Vault!</div>`;
                notify('Local media added to Vault!', 'success');
            } catch (err) {
                if (out) out.innerHTML = `<div style="color:#fca5a5;padding:8px;">⚠️ ${esc(err.message)}</div>`;
            }
        };
        reader.readAsDataURL(file);
    }
    window.importLocalMediaFile = importLocalMediaFile;

    async function scanClipDuplicates() {
        const threshold = Number(document.getElementById('cosDedupeThreshold')?.value || 0.955);
        const box = document.getElementById('cosDedupeResults');
        if (!box) return;
        box.innerHTML = '<div style="padding:18px;color:#94a3b8;">⏳ Scanning 15,792 CLIP vectors with 12-bit SimHash...</div>';
        try {
            const res = await fetch(`/api/creator-os/duplicates?threshold=${threshold}&maxGroups=45`).then(r => r.json());
            stateCos.dupGroups = res.groups || [];
            if (!stateCos.dupGroups.length) {
                box.innerHTML = `<div class="vi-sub-card">✨ Zero visual duplicates found above ${Math.round(threshold * 100)}% across ${res.scannedCount?.toLocaleString() || 0} CLIP vectors (${res.elapsedMs}ms).</div>`;
                return;
            }
            box.innerHTML = `
                <div style="margin-bottom:10px;font-size:12px;color:#fde68a;">Found <b>${stateCos.dupGroups.length}</b> duplicate clusters (${res.totalDuplicates} extra copies) across ${res.scannedCount.toLocaleString()} vectors in <b>${res.elapsedMs}ms</b>.</div>
                <div class="cos-dup-grid">
                    ${stateCos.dupGroups.map(g => `
                        <div class="cos-dup-card">
                            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                                <b style="color:#fff;">Primary Keep</b>
                                <span class="vi-opp-badge" style="color:#fde68a;border-color:rgba(245,158,11,0.5);">${g.similarityPct}% Identical</span>
                            </div>
                            <div class="cos-dup-row">
                                <img src="${esc(g.primaryItem.thumbnailUrl)}" onerror="this.src='/unlockt-logo.png'" onclick="if(window.openItemFromCacheCenter) openItemFromCacheCenter('${esc(g.primaryItem.id)}')">
                                <div style="flex:1;min-width:0;">
                                    <div style="font-size:12px;font-weight:700;color:#6ee7b7;">@${esc(g.primaryItem.username)} · ${fmtNum(g.primaryItem.views)} views</div>
                                    <div style="font-size:10.5px;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(g.primaryItem.caption)}</div>
                                </div>
                            </div>
                            ${g.duplicates.map(d => `
                                <div class="cos-dup-row" style="border:1px dashed rgba(248,113,113,0.35);">
                                    <img src="${esc(d.thumbnailUrl)}" onerror="this.src='/unlockt-logo.png'" onclick="if(window.openItemFromCacheCenter) openItemFromCacheCenter('${esc(d.id)}')">
                                    <div style="flex:1;min-width:0;">
                                        <div style="font-size:11.5px;font-weight:700;color:#fca5a5;">Repost/Copy: @${esc(d.username)} · ${fmtNum(d.views)} views</div>
                                        <div style="font-size:10px;color:#94a3b8;">${esc((d.collectionNames || []).join(', ') || 'Vault')}</div>
                                    </div>
                                    <button type="button" class="voxo-mini-action" data-did="${esc(d.id)}" onclick="tagDuplicateItem(this.dataset.did, this)">🏷️ Tag Dup</button>
                                </div>
                            `).join('')}
                        </div>
                    `).join('')}
                </div>
            `;
        } catch (err) {
            box.innerHTML = `<div style="color:#fca5a5;">⚠️ ${esc(err.message)}</div>`;
        }
    }
    window.scanClipDuplicates = scanClipDuplicates;

    async function tagDuplicateItem(id, btn) {
        await fetch('/api/item-metadata', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id, addTag: 'duplicate' })
        });
        if (btn) btn.textContent = '✓ Tagged';
        notify('Tagged as "duplicate" for review', 'info');
    }
    window.tagDuplicateItem = tagDuplicateItem;
})();
