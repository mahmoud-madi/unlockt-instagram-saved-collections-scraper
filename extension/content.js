/**
 * Unlockt (v6.7) - Instagram In-Page Content Script & HUD Bridge
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * Developed by: Mahmoud Madi (Digital Marketing & IT Specialist)
 * Organizations: Premier Tech (For Integrated Solutions) & VOXO AI (AI & Media Agency)
 * Purpose: Instagram Navigation Watcher & Quick Sync Overlay HUD
 * License: MIT License (Open Source)
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 */

(function () {
    'use strict';

    // Check if we're on Instagram
    if (!window.location.hostname.includes('instagram.com')) return;

    let vaultButton = null;
    let isLoggedIn = false;

    // Initialize
    init();

    function init() {
        // Check login status
        checkLoginStatus();

        // Watch for navigation changes (Instagram is SPA)
        observeNavigation();

        // Inject vault button after page loads
        setTimeout(() => {
            injectVaultButton();
            if (location.pathname.includes('/saved')) {
                enhanceSavedPage();
                enhanceCollectionsOnPage();
            }
        }, 2000);
    }

    function checkLoginStatus() {
        // Check for logged-in indicators
        const hasSession = document.cookie.includes('sessionid');
        const hasUserId = document.cookie.includes('ds_user_id');
        isLoggedIn = hasSession && hasUserId;

        // Notify extension
        chrome.runtime.sendMessage({
            action: 'loginStatusChanged',
            loggedIn: isLoggedIn
        });
    }

    function observeNavigation() {
        // Instagram uses client-side navigation
        let lastUrl = location.href;

        new MutationObserver(() => {
            if (location.href !== lastUrl) {
                lastUrl = location.href;
                onNavigate();
            }
        }).observe(document.body, { subtree: true, childList: true });
    }

    function onNavigate() {
        // Re-inject button on navigation if needed
        setTimeout(() => {
            if (!document.getElementById('ig-vault-button')) {
                injectVaultButton();
            }
        }, 1000);

        // Add special features on saved page
        if (location.pathname.includes('/saved')) {
            enhanceSavedPage();
            enhanceCollectionsOnPage();
        }
    }

    function injectVaultButton() {
        // Don't inject if already exists
        if (document.getElementById('ig-vault-button')) return;

        // Find the nav section to add our button
        const nav = document.querySelector('nav') || document.querySelector('[role="navigation"]');
        if (!nav) return;

        // Create vault button
        vaultButton = document.createElement('div');
        vaultButton.id = 'ig-vault-button';
        vaultButton.className = 'ig-vault-button';
        vaultButton.innerHTML = `
            <button class="vault-nav-btn" title="Sync to Vault">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                    <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                </svg>
            </button>
        `;

        vaultButton.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            showVaultPanel();
        };

        // Try to insert in navigation
        const moreButton = nav.querySelector('[aria-label="Settings"]') ||
            nav.querySelector('[aria-label="More"]') ||
            nav.lastElementChild;

        if (moreButton && moreButton.parentNode) {
            moreButton.parentNode.insertBefore(vaultButton, moreButton);
        }
    }

    function showVaultPanel() {
        // Remove existing panel
        const existing = document.getElementById('ig-vault-panel');
        if (existing) {
            existing.remove();
            return;
        }

        const panel = document.createElement('div');
        panel.id = 'ig-vault-panel';
        panel.className = 'ig-vault-panel';
        panel.innerHTML = `
            <div class="vault-panel-header">
                <div class="vault-logo">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                        <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                    </svg>
                </div>
                <h3>Instagram Saved Vault</h3>
                <button class="vault-close" id="vaultClosePanelBtn">×</button>
            </div>
            <div class="vault-panel-body">
                <div class="vault-status ${isLoggedIn ? 'logged-in' : 'logged-out'}">
                    <span class="status-dot"></span>
                    <span>${isLoggedIn ? 'Connected to Instagram' : 'Not logged in'}</span>
                </div>
                <button class="vault-sync-btn" id="vaultSyncBtn" ${!isLoggedIn ? 'disabled' : ''}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="23 4 23 10 17 10"></polyline>
                        <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
                    </svg>
                    <span>Sync Saved Content</span>
                </button>
                <div class="vault-progress" id="vaultProgress" style="display: none;">
                    <div class="progress-bar">
                        <div class="progress-fill" id="progressFill"></div>
                    </div>
                    <span class="progress-text" id="progressText">Syncing...</span>
                </div>
                <div class="vault-actions">
                    <a href="http://localhost:3000" target="_blank" class="vault-open-btn">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                            <polyline points="15 3 21 3 21 9"></polyline>
                            <line x1="10" y1="14" x2="21" y2="3"></line>
                        </svg>
                        Open Vault App
                    </a>
                </div>
            </div>
        `;

        document.body.appendChild(panel);

        const closeBtn = document.getElementById('vaultClosePanelBtn');
        if (closeBtn) closeBtn.onclick = () => panel.remove();

        // Add sync button handler
        document.getElementById('vaultSyncBtn').onclick = startSync;
    }

    async function startSync() {
        const btn = document.getElementById('vaultSyncBtn');
        const progress = document.getElementById('vaultProgress');
        const progressFill = document.getElementById('progressFill');
        const progressText = document.getElementById('progressText');

        btn.disabled = true;
        btn.innerHTML = '<span>Syncing...</span>';
        progress.style.display = 'block';

        try {
            // Start sync via background script
            const result = await chrome.runtime.sendMessage({ action: 'startSync' });

            if (result.success) {
                progressFill.style.width = '100%';
                progressText.textContent = `Synced ${result.count} items!`;
                btn.innerHTML = `
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="20 6 9 17 4 12"></polyline>
                    </svg>
                    <span>Sync Complete!</span>
                `;

                // Show results
                setTimeout(() => {
                    showSyncResults(result);
                }, 500);
            } else {
                throw new Error(result.error || 'Sync failed');
            }
        } catch (error) {
            progressText.textContent = `Error: ${error.message}`;
            btn.disabled = false;
            btn.innerHTML = `
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <polyline points="23 4 23 10 17 10"></polyline>
                    <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
                </svg>
                <span>Try Again</span>
            `;
        }
    }

    function showSyncResults(result) {
        const panel = document.getElementById('ig-vault-panel');
        if (!panel) return;

        const body = panel.querySelector('.vault-panel-body');
        body.innerHTML = `
            <div class="sync-results">
                <div class="result-header">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="20 6 9 17 4 12"></polyline>
                    </svg>
                    <h4>Sync Complete!</h4>
                </div>
                <div class="result-stats">
                    <div class="stat">
                        <span class="stat-value">${result.posts || 0}</span>
                        <span class="stat-label">Posts</span>
                    </div>
                    <div class="stat">
                        <span class="stat-value">${result.reels || 0}</span>
                        <span class="stat-label">Reels</span>
                    </div>
                    <div class="stat">
                        <span class="stat-value">${result.audio || 0}</span>
                        <span class="stat-label">Audio</span>
                    </div>
                </div>
                <a href="http://localhost:3000" target="_blank" class="vault-open-btn large">
                    Open Vault to Browse & Search
                </a>
            </div>
        `;
    }

    function enhanceSavedPage() {
        // Add vault features to saved page
        const header = document.querySelector('header') || document.querySelector('[role="banner"]');
        if (!header) return;

        // Check if we already added the button
        if (document.getElementById('vault-saved-sync')) return;

        // Add sync button near saved header
        const syncBtn = document.createElement('button');
        syncBtn.id = 'vault-saved-sync';
        syncBtn.className = 'vault-saved-sync';
        syncBtn.innerHTML = `
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
            </svg>
            Sync All to Vault
        `;
        syncBtn.onclick = () => showVaultPanel();
        header.appendChild(syncBtn);
    }

})();


// ===================================
// IN-PAGE COLLECTIONS DETECTOR & HUD
// ===================================

// Global progress listener for in-page HUD
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.action === 'COLLECTION_SYNC_PROGRESS') {
        const state = msg.state;
        if (!state) return;

        const hud = document.getElementById('vault-single-col-hud');
        const btn = document.getElementById('vaultSyncThisColBtn');
        if (hud && btn) {
            const activeId = hud.dataset.collectionId;
            const isTargetCol = !state.targetCollectionId || String(state.targetCollectionId) === String(activeId);

            if (state.isRunning && isTargetCol) {
                btn.disabled = true;
                btn.style.background = 'linear-gradient(135deg, #6366f1, #8b5cf6)';
                btn.innerHTML = `
                    <svg class="vault-hud-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="12" height="12">
                        <line x1="12" y1="2" x2="12" y2="6"></line>
                        <line x1="12" y1="18" x2="12" y2="22"></line>
                        <line x1="4.93" y1="4.93" x2="7.76" y2="7.76"></line>
                        <line x1="16.24" y1="16.24" x2="19.07" y2="19.07"></line>
                        <line x1="2" y1="12" x2="6" y2="12"></line>
                        <line x1="18" y1="12" x2="22" y2="12"></line>
                        <line x1="4.93" y1="19.07" x2="7.76" y2="16.24"></line>
                        <line x1="16.24" y1="7.76" x2="19.07" y2="4.93"></line>
                    </svg>
                    <span>Syncing (${state.itemsSyncedInCurrent || 0})...</span>
                `;
            } else if (!state.isRunning && state.totalItemsSynced !== undefined) {
                btn.disabled = false;
                btn.style.background = '#10b981';
                const count = state.itemsSyncedInCurrent || state.totalItemsSynced || 0;
                btn.innerHTML = `
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" width="12" height="12">
                        <polyline points="20 6 9 17 4 12"></polyline>
                    </svg>
                    <span>✓ Synced (${count})</span>
                `;
            }
        }

        const allColsBtn = document.getElementById('inPageSyncAllColsBtn');
        if (allColsBtn) {
            if (state.isRunning) {
                allColsBtn.disabled = true;
                allColsBtn.textContent = `Syncing (${state.currentIndex || 1}/${state.totalCollections || 1}) • ${state.totalItemsSynced || 0} items...`;
            } else if (!state.isRunning && state.totalItemsSynced !== undefined) {
                allColsBtn.disabled = false;
                allColsBtn.textContent = `✓ Synced ${state.totalItemsSynced || 0} Items`;
                allColsBtn.style.background = '#10b981';
            }
        }
    }
});

function checkInPageCollectionStatus(collectionId) {
    const btn = document.getElementById('vaultSyncThisColBtn');
    if (!btn) return;

    chrome.runtime.sendMessage({ action: 'getCollectionStatus', collectionId })
        .then(res => {
            if (res && res.success && res.totalItems > 0) {
                btn.disabled = false;
                btn.style.background = '#10b981';
                btn.innerHTML = `
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" width="12" height="12">
                        <polyline points="20 6 9 17 4 12"></polyline>
                    </svg>
                    <span>✓ Synced (${res.totalItems})</span>
                `;
            } else {
                btn.disabled = false;
                btn.style.background = 'linear-gradient(135deg, #4f46e5, #7c3aed)';
                btn.innerHTML = `
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="12" height="12">
                        <polyline points="23 4 23 10 17 10"></polyline>
                        <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
                    </svg>
                    <span>Sync to Vault</span>
                `;
            }
        })
        .catch(() => {});
}

function enhanceCollectionsOnPage() {
    const pathname = window.location.pathname;

    // Check if on specific collection page: /username/saved/<slug>/<id>/
    const singleColMatch = pathname.match(/\/saved\/([^/?#]+)\/(\d+)/i);
    if (singleColMatch) {
        const slug = singleColMatch[1];
        const collectionId = singleColMatch[2];
        const rawName = decodeURIComponent(slug).replace(/[-_]/g, ' ').replace(/\b\w/g, l => l.toUpperCase());

        // Also check if Instagram rendered a visible header
        const headerEl = document.querySelector('header h1, header h2, div[role="main"] h1, div[role="main"] h2');
        const name = (headerEl && headerEl.textContent.trim()) ? headerEl.textContent.trim() : rawName;

        let hud = document.getElementById('vault-single-col-hud');
        if (hud) {
            // Update if collection changed!
            if (hud.dataset.collectionId !== collectionId) {
                hud.dataset.collectionId = collectionId;
                hud.dataset.collectionName = name;
                const titleSpan = document.getElementById('vaultHudTitle');
                if (titleSpan) titleSpan.textContent = name;
                checkInPageCollectionStatus(collectionId);
            }
        } else {
            hud = document.createElement('div');
            hud.id = 'vault-single-col-hud';
            hud.dataset.collectionId = collectionId;
            hud.dataset.collectionName = name;
            hud.style.cssText = 'position: fixed; top: 16px; right: 75px; z-index: 9999; display: flex; align-items: center; gap: 8px; background: rgba(18, 21, 35, 0.94); border: 1px solid rgba(99, 102, 241, 0.4); border-radius: 30px; padding: 6px 14px; box-shadow: 0 8px 24px rgba(0,0,0,0.55); backdrop-filter: blur(12px); font-family: -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif;';
            hud.innerHTML = `
                <span style="display:flex; align-items:center;">
                    <svg viewBox="0 0 24 24" fill="none" stroke="#818cf8" stroke-width="2" width="15" height="15">
                        <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>
                    </svg>
                </span>
                <span id="vaultHudTitle" style="font-size: 12px; font-weight: 700; color: #fff; max-width: 140px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${name}</span>
                <button id="vaultSyncThisColBtn" style="background: linear-gradient(135deg, #4f46e5, #7c3aed); border: none; border-radius: 20px; color: #fff; padding: 6px 13px; font-size: 11px; font-weight: 600; cursor: pointer; display: flex; align-items: center; gap: 5px; transition: all 0.2s ease;">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="12" height="12">
                        <polyline points="23 4 23 10 17 10"></polyline>
                        <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
                    </svg>
                    <span>Sync to Vault</span>
                </button>
            `;

            document.body.appendChild(hud);

            document.getElementById('vaultSyncThisColBtn').addEventListener('click', async () => {
                const btn = document.getElementById('vaultSyncThisColBtn');
                const curId = hud.dataset.collectionId || collectionId;
                const curName = hud.dataset.collectionName || name;
                btn.disabled = true;
                btn.innerHTML = `
                    <svg class="vault-hud-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="12" height="12">
                        <line x1="12" y1="2" x2="12" y2="6"></line>
                        <line x1="12" y1="18" x2="12" y2="22"></line>
                        <line x1="4.93" y1="4.93" x2="7.76" y2="7.76"></line>
                        <line x1="16.24" y1="16.24" x2="19.07" y2="19.07"></line>
                        <line x1="2" y1="12" x2="6" y2="12"></line>
                        <line x1="18" y1="12" x2="22" y2="12"></line>
                    </svg>
                    <span>Syncing...</span>
                `;

                try {
                    const res = await chrome.runtime.sendMessage({
                        action: 'startCollectionsSync',
                        collectionId: curId,
                        collectionName: curName,
                        mode: 'single'
                    });

                    if (res && res.success) {
                        btn.disabled = false;
                        btn.innerHTML = `<span>✓ Synced (${res.totalItemsSynced || 0})</span>`;
                        btn.style.background = '#10b981';
                    } else {
                        throw new Error(res?.error || 'Sync failed');
                    }
                } catch (e) {
                    btn.disabled = false;
                    btn.innerHTML = '<span>Try Again</span>';
                    alert('Collection sync error: ' + e.message);
                }
            });

            checkInPageCollectionStatus(collectionId);
        }

        // Hide bottom bar on single collection page to keep screen clean
        const bottomBar = document.getElementById('vault-saved-collections-bar');
        if (bottomBar) bottomBar.remove();

        return;
    }

    // If NOT on single collection page, remove single collection HUD
    const hudToRemove = document.getElementById('vault-single-col-hud');
    if (hudToRemove) hudToRemove.remove();

    // Check if on /saved/ root page: detect collections with continuous scanning & auto-scroll
    if (pathname.includes('/saved')) {
        if (!window.__vaultDiscoveredColsMap) {
            window.__vaultDiscoveredColsMap = new Map();
        }

        
        // Zero-scroll Instagram Internal API Scanner
        async function autoScanCollectionsViaApi() {
            try {
                let nextMaxId = null;
                let page = 0;
                const maxPages = 35;
                let newlyDiscoveredCount = 0;

                const csrf = (document.cookie.match(/csrftoken=([^;]+)/) || [])[1] || '';
                const headers = {
                    'X-IG-App-ID': '936619743392459',
                    'X-ASBD-ID': '129477',
                    'X-Requested-With': 'XMLHttpRequest',
                    'Accept': '*/*'
                };
                if (csrf) headers['X-CSRFToken'] = csrf;

                do {
                    let url = '/api/v1/collections/list/?collection_types=["ALL_MEDIA_AUTO_COLLECTION","MEDIA","AUDIO_AUTO_COLLECTION"]';
                    if (nextMaxId) {
                        url += '&max_id=' + encodeURIComponent(nextMaxId);
                    }

                    const res = await fetch(url, { headers, credentials: 'include' });
                    if (!res.ok) {
                        console.warn('[Vault Content] /api/v1/collections/list status:', res.status);
                        break;
                    }
                    const data = await res.json();
                    const items = data.items || data.collections || [];
                    if (items.length > 0) {
                        items.forEach(item => {
                            const id = String(item.collection_id || item.id || '');
                            if (!id) return;
                            const name = item.collection_name || item.name || 'Untitled';
                            const slug = encodeURIComponent(name.toLowerCase().replace(/\s+/g, '-'));
                            const count = item.collection_media_count || 0;
                            const coverUrl = item.cover_media?.image_versions2?.candidates?.[0]?.url || '';
                            const colObj = { id, name, slug, count, coverUrl, type: item.collection_type || 'MEDIA' };

                            if (!window.__vaultDiscoveredColsMap.has(id)) {
                                window.__vaultDiscoveredColsMap.set(id, colObj);
                                newlyDiscoveredCount++;
                            } else {
                                const existing = window.__vaultDiscoveredColsMap.get(id);
                                if (!existing.count && count) existing.count = count;
                                if (!existing.coverUrl && coverUrl) existing.coverUrl = coverUrl;
                            }
                        });
                    }

                    if (data.more_available && data.next_max_id && data.next_max_id !== nextMaxId) {
                        nextMaxId = data.next_max_id;
                        page++;
                        await new Promise(r => setTimeout(r, 180));
                    } else {
                        break;
                    }
                } while (page < maxPages);

                if (window.__vaultDiscoveredColsMap.size > 0) {
                    const allCols = Array.from(window.__vaultDiscoveredColsMap.values());
                    chrome.runtime.sendMessage({
                        action: 'saveDiscoveredCollections',
                        collections: allCols
                    }).catch(() => {});

                    const badge = document.getElementById('vault-cols-found-badge');
                    if (badge) {
                        badge.textContent = allCols.length + ' Folders';
                    }
                }
                return window.__vaultDiscoveredColsMap.size;
            } catch (err) {
                console.warn('[Vault Content] API auto-scan notice:', err);
                return scanVisibleCollections();
            }
        }

        function scanVisibleCollections() {
            const links = document.querySelectorAll('a[href*="/saved/"]');
            let newlyFound = 0;
            const newCols = [];

            links.forEach(a => {
                const href = a.getAttribute('href') || '';

                // Special 1: All Posts
                if (href.includes('/saved/all-posts')) {
                    if (!window.__vaultDiscoveredColsMap.has('all')) {
                        const titleEl = a.querySelector('span, h2, h3, div[dir="auto"]') || a;
                        const name = (titleEl.textContent || 'كل المنشورات / All Posts').trim();
                        const colObj = { id: 'all', name: name || 'كل المنشورات / All Posts', slug: 'all-posts', type: 'ALL_MEDIA_AUTO_COLLECTION' };
                        window.__vaultDiscoveredColsMap.set('all', colObj);
                        newCols.push(colObj);
                        newlyFound++;
                    }
                    return;
                }

                // Special 2: Audio
                if (href.includes('/saved/audio')) {
                    if (!window.__vaultDiscoveredColsMap.has('audio')) {
                        const titleEl = a.querySelector('span, h2, h3, div[dir="auto"]') || a;
                        const name = (titleEl.textContent || 'صوت / Audio').trim();
                        const colObj = { id: 'audio', name: name || 'صوت / Audio', slug: 'audio', type: 'AUDIO_AUTO_COLLECTION' };
                        window.__vaultDiscoveredColsMap.set('audio', colObj);
                        newCols.push(colObj);
                        newlyFound++;
                    }
                    return;
                }

                // Regular Collection
                const m = href.match(/\/saved\/([^/?#]+)\/(\d+)/i);
                if (m) {
                    const slug = m[1];
                    const id = m[2];
                    const titleEl = a.querySelector('span, h2, h3, div[dir="auto"]') || a;
                    const name = (titleEl.textContent || slug).trim();
                    const img = a.querySelector('img');
                    const coverUrl = img ? img.src : '';

                    if (!window.__vaultDiscoveredColsMap.has(id)) {
                        const colObj = { id, name, slug, coverUrl, type: 'MEDIA' };
                        window.__vaultDiscoveredColsMap.set(id, colObj);
                        newCols.push(colObj);
                        newlyFound++;
                    }
                }
            });

            if (newCols.length > 0) {
                chrome.runtime.sendMessage({
                    action: 'saveDiscoveredCollections',
                    collections: Array.from(window.__vaultDiscoveredColsMap.values())
                }).catch(() => {});

                // Update bottom bar badge if present
                const badge = document.getElementById('vault-cols-found-badge');
                if (badge) {
                    badge.textContent = `${window.__vaultDiscoveredColsMap.size} Folders`;
                }
            }
            return window.__vaultDiscoveredColsMap.size;
        }

        // Run initial scan
        scanVisibleCollections();
        autoScanCollectionsViaApi();

        // Listen for scroll & DOM changes to detect collections loaded as user scrolls
        if (!window.__vaultScanAttached) {
            window.__vaultScanAttached = true;
            let scrollTimer = null;
            window.addEventListener('scroll', () => {
                clearTimeout(scrollTimer);
                scrollTimer = setTimeout(scanVisibleCollections, 250);
            }, { passive: true });

            const observer = new MutationObserver(() => {
                clearTimeout(scrollTimer);
                scrollTimer = setTimeout(scanVisibleCollections, 350);
            });
            observer.observe(document.body, { childList: true, subtree: true });

            // Listen for auto-scroll request from popup
            chrome.runtime.onMessage.addListener((msg, sender, sendResp) => {
                if (msg.action === 'AUTO_SCROLL_DISCOVER_COLLECTIONS' || msg.action === 'FETCH_COLLECTIONS_FROM_PAGE') {
                    (async () => {
                        const count = await startAutoScrollDiscovery();
                        sendResp({
                            success: true,
                            count: count,
                            collections: Array.from(window.__vaultDiscoveredColsMap.values())
                        });
                    })();
                    return true;
                }
            });
        }

        // Auto-scroll discovery helper function
        async function startAutoScrollDiscovery() {
            let lastHeight = 0;
            let sameHeightCount = 0;
            const scrollStep = 550;
            const maxSteps = 45;

            for (let step = 0; step < maxSteps; step++) {
                window.scrollBy({ top: scrollStep, behavior: 'smooth' });
                await new Promise(r => setTimeout(r, 400));
                scanVisibleCollections();

                const currentHeight = document.documentElement.scrollHeight;
                if (currentHeight === lastHeight) {
                    sameHeightCount++;
                    if (sameHeightCount >= 4) break; // reached end
                } else {
                    sameHeightCount = 0;
                    lastHeight = currentHeight;
                }
            }
            // Scroll back to top
            window.scrollTo({ top: 0, behavior: 'smooth' });
            return scanVisibleCollections();
        }

        // Add bottom bar button on saved overview page
        if (!document.getElementById('vault-saved-collections-bar')) {
            const bar = document.createElement('div');
            bar.id = 'vault-saved-collections-bar';
            bar.style.cssText = 'position: fixed; bottom: 20px; right: 20px; z-index: 9999; display: flex; align-items: center; gap: 8px; background: rgba(17, 20, 34, 0.95); border: 1px solid rgba(99, 102, 241, 0.4); border-radius: 30px; padding: 8px 16px; box-shadow: 0 10px 30px rgba(0,0,0,0.6); backdrop-filter: blur(12px); font-family: -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif;';
            bar.innerHTML = `
                <span style="display:flex; align-items:center;">
                    <svg viewBox="0 0 24 24" fill="none" stroke="#818cf8" stroke-width="2" width="16" height="16">
                        <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>
                    </svg>
                </span>
                <span style="font-size: 12px; font-weight: 700; color: #fff;">Saved Vault</span>
                <span id="vault-cols-found-badge" style="background: rgba(99, 102, 241, 0.2); border: 1px solid rgba(99, 102, 241, 0.4); border-radius: 12px; padding: 2px 8px; font-size: 10px; font-weight: 700; color: #a5b4fc;">
                    Scanning...
                </span>
                <button id="inPageAutoScrollBtn" style="background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.18); border-radius: 20px; color: #e2e8f0; padding: 5px 12px; font-size: 11px; font-weight: 600; cursor: pointer; display: flex; align-items: center; gap: 4px; transition: all 0.2s ease;" title="Automatically scroll down to discover all hidden folders">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="12" height="12"><polyline points="7 13 12 18 17 13"></polyline><polyline points="7 6 12 11 17 6"></polyline></svg>
                    <span>Auto-Scroll All</span>
                </button>
                <button id="inPageSyncAllColsBtn" style="background: linear-gradient(135deg, #4f46e5, #7c3aed); border: none; border-radius: 20px; color: #fff; padding: 6px 14px; font-size: 11.5px; font-weight: 600; cursor: pointer; transition: all 0.2s ease;">
                    Sync All Collections
                </button>
                <a href="http://localhost:3000" target="_blank" style="background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.15); border-radius: 20px; color: #e2e8f0; padding: 6px 12px; font-size: 11px; text-decoration: none; font-weight: 600;">
                    Open App
                </a>
            `;

            document.body.appendChild(bar);

            const autoScrollBtn = document.getElementById('inPageAutoScrollBtn');
        if (autoScrollBtn) {
            autoScrollBtn.addEventListener('click', async () => {
                autoScrollBtn.disabled = true;
                autoScrollBtn.innerHTML = '<span>Scrolling & Scanning...</span>';
                if (typeof startAutoScrollDiscovery === 'function') {
                    const count = await startAutoScrollDiscovery();
                    autoScrollBtn.disabled = false;
                    autoScrollBtn.innerHTML = `<span>Found ${count} Folders</span>`;
                    setTimeout(() => {
                        autoScrollBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="12" height="12"><polyline points="7 13 12 18 17 13"></polyline><polyline points="7 6 12 11 17 6"></polyline></svg><span>Auto-Scroll All</span>';
                    }, 4000);
                }
            });
        }

        document.getElementById('inPageSyncAllColsBtn').addEventListener('click', async () => {
                const btn = document.getElementById('inPageSyncAllColsBtn');
                btn.disabled = true;
                btn.textContent = 'Syncing Collections...';
                try {
                    const res = await chrome.runtime.sendMessage({
                        action: 'startCollectionsSync',
                        mode: 'all'
                    });
                    if (res && res.success) {
                        btn.textContent = `✓ Synced ${res.collectionsCount || 0} Collections`;
                        btn.style.background = '#10b981';
                    } else {
                        throw new Error(res?.error || 'Failed');
                    }
                } catch (e) {
                    btn.disabled = false;
                    btn.textContent = 'Try Again';
                    alert(e.message);
                }
            });
        }
    }
}

// ===================================
// VOXO AI FASHION STUDIO — IN-PAGE INSTAGRAM DM OUTREACH HUD
// ===================================
(function initVoxoOutreachHud() {
    if (!window.location.hostname.includes('instagram.com')) return;

    function checkAndRenderVoxoHud() {
        if (!chrome?.storage?.local) return;
        chrome.storage.local.get(['pendingVoxoDm'], (res) => {
            const dm = res?.pendingVoxoDm;
            if (!dm || !dm.message) return;
            // Expire after 15 minutes
            if (Date.now() - (dm.timestamp || 0) > 15 * 60 * 1000) return;

            if (document.getElementById('voxo-dm-assistant-hud')) return;

            const hud = document.createElement('div');
            hud.id = 'voxo-dm-assistant-hud';
            hud.style.cssText = 'position:fixed;bottom:24px;left:24px;z-index:999999;width:360px;background:linear-gradient(145deg,rgba(15,15,26,0.97),rgba(28,18,45,0.97));border:1px solid rgba(168,85,247,0.55);border-radius:16px;padding:16px;box-shadow:0 20px 50px rgba(0,0,0,0.75);color:#fff;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;backdrop-filter:blur(16px);';
            hud.innerHTML = `
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                    <div style="display:flex;align-items:center;gap:8px;">
                        <span style="background:linear-gradient(135deg,#ec4899,#8b5cf6);padding:4px 8px;border-radius:6px;font-size:10px;font-weight:800;letter-spacing:0.5px;">VOXO AI STUDIO</span>
                        <strong style="font-size:13px;color:#f3e8ff;">Pitch for @${dm.username}</strong>
                    </div>
                    <button id="voxoHudCloseBtn" style="background:none;border:none;color:#9ca3af;font-size:18px;cursor:pointer;line-height:1;">&times;</button>
                </div>
                <textarea id="voxoHudMsgBox" rows="5" style="width:100%;background:rgba(0,0,0,0.4);border:1px solid rgba(255,255,255,0.15);border-radius:10px;color:#f8fafc;font-size:12px;padding:8px 10px;resize:vertical;margin-bottom:10px;outline:none;font-family:inherit;"></textarea>
                <div style="display:flex;gap:8px;">
                    <button id="voxoHudInsertBtn" style="flex:1;background:linear-gradient(135deg,#ec4899,#8b5cf6);border:none;border-radius:10px;color:#fff;font-weight:700;font-size:12px;padding:9px 12px;cursor:pointer;">
                        ✨ Auto-Fill & Copy DM
                    </button>
                    <button id="voxoHudDoneBtn" style="background:rgba(16,185,129,0.2);border:1px solid rgba(16,185,129,0.5);border-radius:10px;color:#6ee7b7;font-weight:700;font-size:12px;padding:9px 12px;cursor:pointer;">
                        ✓ Done
                    </button>
                </div>
                <div id="voxoHudStatus" style="font-size:11px;color:#c4b5fd;margin-top:8px;display:none;"></div>
            `;
            document.body.appendChild(hud);

            const msgBox = document.getElementById('voxoHudMsgBox');
            if (msgBox) msgBox.value = dm.message;

            document.getElementById('voxoHudCloseBtn').onclick = () => hud.remove();
            document.getElementById('voxoHudDoneBtn').onclick = () => {
                chrome.storage.local.remove(['pendingVoxoDm']);
                hud.remove();
            };

            document.getElementById('voxoHudInsertBtn').onclick = async () => {
                const text = msgBox ? msgBox.value : dm.message;
                const statusEl = document.getElementById('voxoHudStatus');
                try {
                    await navigator.clipboard.writeText(text);
                } catch (e) {}

                // Try finding Instagram DM textbox
                const dmInput = document.querySelector('[role="textbox"][contenteditable="true"]') ||
                    document.querySelector('div[contenteditable="true"]') ||
                    document.querySelector('textarea[placeholder*="Message"]');

                if (dmInput) {
                    dmInput.focus();
                    document.execCommand('insertText', false, text);
                    if (statusEl) {
                        statusEl.style.display = 'block';
                        statusEl.textContent = '✅ Inserted into Instagram DM box & copied to clipboard! Press Enter to send.';
                    }
                } else {
                    if (statusEl) {
                        statusEl.style.display = 'block';
                        statusEl.textContent = '📋 Copied to clipboard! Click "Message" and press Ctrl+V.';
                    }
                }
            };
        });
    }

    setTimeout(checkAndRenderVoxoHud, 1800);
})();



// =========================================================================
// PASSIVE REAL-TIME VIDEO SNIFFER (Zero-API, 100% Action-Block Immune)
// Passively intercepts high-res video CDN URLs as you browse Instagram
// =========================================================================
(function initPassiveVideoSniffer() {
    const sniffedSet = new Set();

    function sniffVideoElement(video) {
        if (!video) return;
        const vUrl = video.src || video.currentSrc || video.querySelector('source')?.src;
        if (!vUrl || !vUrl.startsWith('http') || vUrl.startsWith('blob:') || !vUrl.includes('.mp4')) return;
        if (sniffedSet.has(vUrl)) return;
        sniffedSet.add(vUrl);

        let shortcode = null;
        const pathMatch = window.location.pathname.match(/\/(?:reel|p)\/([A-Za-z0-9_-]+)/);
        if (pathMatch) {
            shortcode = pathMatch[1];
        } else {
            const parentAnchor = video.closest('article, [role="dialog"], div')?.querySelector('a[href*="/reel/"], a[href*="/p/"]');
            if (parentAnchor) {
                const aMatch = (parentAnchor.getAttribute('href') || '').match(/\/(?:reel|p)\/([A-Za-z0-9_-]+)/);
                if (aMatch) shortcode = aMatch[1];
            }
        }

        if (shortcode) {
            fetch('http://localhost:3000/api/cache-video-url', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ shortcode, videoUrl: vUrl })
            }).catch(() => {});
        }
    }

    const observer = new MutationObserver((mutations) => {
        for (const m of mutations) {
            if (m.addedNodes) {
                for (const node of m.addedNodes) {
                    if (node.nodeType === 1) {
                        if (node.tagName === 'VIDEO') sniffVideoElement(node);
                        else if (node.querySelectorAll) {
                            node.querySelectorAll('video').forEach(sniffVideoElement);
                        }
                    }
                }
            }
            if (m.type === 'attributes' && m.attributeName === 'src' && m.target?.tagName === 'VIDEO') {
                sniffVideoElement(m.target);
            }
        }
    });

    try {
        if (document.body) {
            observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
            document.querySelectorAll('video').forEach(sniffVideoElement);
        } else {
            document.addEventListener('DOMContentLoaded', () => {
                observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
                document.querySelectorAll('video').forEach(sniffVideoElement);
            });
        }
    } catch (_) {}
})();

// Authenticated In-Page Media Resolver (Bypasses bot challenges and headless CORS blocks)
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.action === 'RESOLVE_MEDIA_IN_PAGE') {
        const { shortcode, cleanId } = msg.payload || {};
        (async () => {
            try {
                // Strategy 0: Active DOM Inspection (Zero-overhead, instant if post is on screen)
                const currentPath = window.location.pathname;
                if (shortcode && (currentPath.includes('/reel/' + shortcode) || currentPath.includes('/p/' + shortcode))) {
                    const videoEl = document.querySelector('article video, main video, video');
                    const vSrc = videoEl?.src || videoEl?.currentSrc;
                    if (vSrc && vSrc.startsWith('http') && !vSrc.startsWith('blob:')) {
                        return sendResponse({ success: true, videoUrl: vSrc, is18PlusRecovered: true, source: 'DOM_LIVE' });
                    }
                }

                // Strategy 1: GraphQL query directly inside the active authenticated tab
                if (shortcode) {
                    try {
                        const gqlUrl = `https://www.instagram.com/graphql/query/?doc_id=8845758582119845&variables=${encodeURIComponent(JSON.stringify({ shortcode }))}`;
                        const res = await fetch(gqlUrl, { credentials: 'include' });
                        if (res.ok) {
                            const cType = res.headers.get('content-type') || '';
                            if (cType.includes('json')) {
                                const data = await res.json();
                                const node = data?.data?.xdt_shortcode_media || data?.data?.shortcode_media;
                                if (node) {
                                    const dashVid = node.dash_info?.video_dash_manifest ? (node.dash_info.video_dash_manifest.match(/<BaseURL[^>]*>([^<]+.mp4[^<]*)<\/BaseURL>/i)?.[1]?.replace(/&amp;/g, '&') || null) : null;
                                    const videoUrl = node.video_url || node.video_versions?.[0]?.url || dashVid || null;
                                    const thumbnailUrl = node.display_url || node.thumbnail_src || null;
                                    let carouselUrls = null;
                                    if (Array.isArray(node.edge_sidecar_to_children?.edges)) {
                                        carouselUrls = node.edge_sidecar_to_children.edges.map((e, idx) => ({
                                            id: e.node?.id || `${cleanId || shortcode}_c${idx}`,
                                            imageUrl: e.node?.display_url || '',
                                            thumbnailUrl: e.node?.display_url || '',
                                            isVideo: Boolean(e.node?.is_video),
                                            videoUrl: e.node?.video_url || null
                                        }));
                                    }
                                    if (videoUrl || thumbnailUrl) {
                                        return sendResponse({ success: true, videoUrl, thumbnailUrl, carouselUrls, is18PlusRecovered: true });
                                    }
                                }
                            }
                        }
                    } catch (_) {}
                }

                // Strategy 2: Direct REST media info in page
                if (cleanId && /^\d+$/.test(cleanId)) {
                    try {
                        const infoUrl = `https://www.instagram.com/api/v1/media/${cleanId}/info/`;
                        const res = await fetch(infoUrl, {
                            headers: { 'X-IG-App-ID': '936619743392459', 'X-Requested-With': 'XMLHttpRequest' },
                            credentials: 'include'
                        });

                        if (res.status === 400 || res.status === 429) {
                            const errBody = await res.text().catch(() => '');
                            if (errBody.includes('feedback_required') || errBody.includes('Try Again Later')) {
                                return sendResponse({
                                    success: false,
                                    isActionBlock: true,
                                    reason: 'Instagram Action Block ("Try Again Later" - Cooldown Active)'
                                });
                            }
                        }

                        if (res.ok) {
                            const cType = res.headers.get('content-type') || '';
                            if (cType.includes('json')) {
                                const data = await res.json();
                                const m = data.items?.[0];
                                if (m) {
                                    const vUrl = m.video_versions?.[0]?.url || null;
                                    const tUrl = m.image_versions2?.candidates?.[0]?.url || null;
                                    return sendResponse({ success: true, videoUrl: vUrl, thumbnailUrl: tUrl, is18PlusRecovered: true });
                                }
                            }
                        }
                    } catch (_) {}
                }

                sendResponse({ success: false, reason: 'Media restricted, private or removed on Instagram' });
            } catch (err) {
                sendResponse({ success: false, error: err.message });
            }
        })();
        return true;
    }
});
