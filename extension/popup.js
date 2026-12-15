/**
 * Unlockt (v6.7) - Chromium Extension Popup Controller
 * Developed by: Mahmoud Madi (Digital Marketing & IT Specialist)
 * Organizations: Premier Tech (For Integrated Solutions) & VOXO AI (AI & Media Agency)
 * Purpose: Interactive State Manager, Local Server Health Gatekeeper & Sync Dispatcher
 * License: MIT License (Open Source)
 */

// 100% Offline Local SVG Avatar Generator (Zero External Telemetry)
function getLocalAvatarSvg(name = 'User', size = 100, bg = 'E1306C', color = 'fff') {
    const initial = (name ? String(name).charAt(0) : 'U').toUpperCase();
    const bgColor = bg.startsWith('#') ? bg : '#' + bg;
    const fgColor = color.startsWith('#') ? color : '#' + color;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="100%" height="100%" fill="${bgColor}"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif" font-weight="bold" font-size="${Math.round(size * 0.45)}" fill="${fgColor}">${initial}</text></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

// HTML escape helper (required by renderCollectionsChecklist)
function escapeHtml(str) {
    return (str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
let isServerOnline = false;
let attentionDismissed = false;

document.addEventListener('DOMContentLoaded', init);

function init() {
    setupCollectionsListeners();
    console.log('Popup initialized');

    // Setup all event listeners
    const reloadExtBtn = document.getElementById('reloadExtBtn');
    const loginBtn = document.getElementById('loginBtn');
    const retryLoginBtn = document.getElementById('retryLoginBtn');
    const syncBtn = document.getElementById('syncBtn');
    const continueSyncBtn = document.getElementById('continueSyncBtn');
    const openAppBtn = document.getElementById('openAppBtn');
    const viewSavedBtn = document.getElementById('viewSavedBtn');
    const openAppCompleteBtn = document.getElementById('openAppCompleteBtn');
    const doneBtn = document.getElementById('doneBtn');
    const retryErrorBtn = document.getElementById('retryErrorBtn');
    const openGuideHeaderBtn = document.getElementById('openGuideHeaderBtn');
    const headerServerStatus = document.getElementById('headerServerStatus');

    if (reloadExtBtn) {
        reloadExtBtn.addEventListener('click', () => {
            const span = reloadExtBtn.querySelector('span');
            if (span) span.textContent = '...';
            chrome.runtime.reload();
            setTimeout(() => window.location.reload(), 200);
        });
    }

    if (loginBtn) loginBtn.addEventListener('click', openInstagram);
    if (retryLoginBtn) retryLoginBtn.addEventListener('click', checkLoginStatus);
    
    // Sync buttons trigger interactive disclaimer & confirmation
    if (syncBtn) syncBtn.addEventListener('click', () => requestPopupSync('startSync'));
    if (continueSyncBtn) continueSyncBtn.addEventListener('click', () => requestPopupSync('continueSync'));

    // Sync New Only button
    const syncNewBtn = document.getElementById('syncNewBtn');
    if (syncNewBtn) syncNewBtn.addEventListener('click', () => requestPopupSync('syncNewOnly'));

    // Confirmation screen buttons
    const cancelPopupSyncBtn = document.getElementById('cancelPopupSyncBtn');
    const cancelPopupSyncTopBtn = document.getElementById('cancelPopupSyncTopBtn');
    const confirmPopupSyncBtn = document.getElementById('confirmPopupSyncBtn');

    if (cancelPopupSyncBtn) cancelPopupSyncBtn.addEventListener('click', () => showState('ready'));
    if (cancelPopupSyncTopBtn) cancelPopupSyncTopBtn.addEventListener('click', () => showState('ready'));
    if (confirmPopupSyncBtn) confirmPopupSyncBtn.addEventListener('click', executeConfirmedPopupSync);

    if (openAppBtn) openAppBtn.addEventListener('click', openVaultApp);
    if (viewSavedBtn) viewSavedBtn.addEventListener('click', viewSaved);
    if (openAppCompleteBtn) openAppCompleteBtn.addEventListener('click', openVaultApp);
    if (doneBtn) doneBtn.addEventListener('click', () => window.close());
    if (retryErrorBtn) retryErrorBtn.addEventListener('click', retrySync);

    // Guide & Server Modals
    if (openGuideHeaderBtn) openGuideHeaderBtn.addEventListener('click', () => showServerSetupModal());
    if (headerServerStatus) headerServerStatus.addEventListener('click', () => {
        if (!isServerOnline) showServerSetupModal();
        else openVaultApp();
    });

    // Stage 1 Modal Listeners
    const closeServerSetupBtn = document.getElementById('closeServerSetupBtn');
    const dismissServerSetupBtn = document.getElementById('dismissServerSetupBtn');
    const testAndOpenServerBtn = document.getElementById('testAndOpenServerBtn');
    const openFullGuideTabBtn = document.getElementById('openFullGuideTabBtn');

    if (closeServerSetupBtn) closeServerSetupBtn.addEventListener('click', handleStage1Close);
    if (dismissServerSetupBtn) dismissServerSetupBtn.addEventListener('click', handleStage1Close);
    if (testAndOpenServerBtn) testAndOpenServerBtn.addEventListener('click', handleTestAndOpenServer);
    if (openFullGuideTabBtn) openFullGuideTabBtn.addEventListener('click', openFullGuideTab);

    // Stage 2 Urgent Attention Modal Listeners
    const closeAttentionModalBtn = document.getElementById('closeAttentionModalBtn');
    const ackAttentionBtn = document.getElementById('ackAttentionBtn');
    const openGuideFromAttentionBtn = document.getElementById('openGuideFromAttentionBtn');

    if (closeAttentionModalBtn) closeAttentionModalBtn.addEventListener('click', hideServerAttentionModal);
    if (ackAttentionBtn) ackAttentionBtn.addEventListener('click', () => {
        attentionDismissed = true;
        hideServerAttentionModal();
    });
    if (openGuideFromAttentionBtn) openGuideFromAttentionBtn.addEventListener('click', openFullGuideTab);

    // Copy buttons
    document.querySelectorAll('.btn-mini-copy').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const targetId = btn.getAttribute('data-target');
            const targetEl = document.getElementById(targetId);
            if (targetEl) {
                navigator.clipboard.writeText(targetEl.textContent.trim()).then(() => {
                    const originalText = btn.textContent;
                    btn.classList.add('copied');
                    btn.textContent = 'Copied!';
                    setTimeout(() => {
                        btn.classList.remove('copied');
                        btn.textContent = originalText;
                    }, 2000);
                });
            }
        });
    });

    // Check login & server status
    checkLoginStatus();
    checkLocalServerHealth();
}

// Check if local node server is reachable
async function checkLocalServerHealth() {
    const pill = document.getElementById('headerServerStatus');
    try {
        const res = await fetch('http://localhost:3000/api/health', { method: 'GET', cache: 'no-store' });
        if (res.ok) {
            isServerOnline = true;
            if (pill) {
                pill.className = 'server-status-pill online';
                pill.querySelector('.status-text').textContent = 'Server Online';
            }
            return true;
        }
    } catch (e) { }

    isServerOnline = false;
    if (pill) {
        pill.className = 'server-status-pill offline';
        pill.querySelector('.status-text').textContent = 'Server Offline (Click)';
    }
    return false;
}

// Stage 1 Modal: Local Server Setup
function showServerSetupModal() {
    hideServerAttentionModal();
    const modal = document.getElementById('serverSetupModal');
    if (modal) modal.classList.remove('hidden');
}

function hideServerSetupModal() {
    const modal = document.getElementById('serverSetupModal');
    if (modal) modal.classList.add('hidden');
}

// If user cancels Stage 1 without server running -> Trigger Stage 2 Attention Modal!
function handleStage1Close() {
    hideServerSetupModal();
    if (!isServerOnline && !attentionDismissed) {
        setTimeout(() => {
            showServerAttentionModal();
        }, 150);
    }
}

// Stage 2 Modal: Urgent Attention Alert
function showServerAttentionModal() {
    const modal = document.getElementById('serverAttentionModal');
    if (modal) modal.classList.remove('hidden');
}

function hideServerAttentionModal() {
    const modal = document.getElementById('serverAttentionModal');
    if (modal) modal.classList.add('hidden');
}

async function handleTestAndOpenServer() {
    const btn = document.getElementById('testAndOpenServerBtn');
    if (btn) btn.textContent = 'Testing connection...';

    const online = await checkLocalServerHealth();
    if (online) {
        if (btn) btn.textContent = '✅ Server Online! Opening...';
        setTimeout(() => {
            hideServerSetupModal();
            chrome.tabs.create({ url: 'http://localhost:3000' });
            if (btn) btn.textContent = '🚀 Test & Open Dashboard';
        }, 600);
    } else {
        if (btn) {
            btn.textContent = '❌ Server Offline - Run npm start';
            setTimeout(() => {
                btn.textContent = '🚀 Test & Open Dashboard';
            }, 2500);
        }
    }
}

function openFullGuideTab() {
    chrome.tabs.create({ url: chrome.runtime.getURL('setup-guide.html') });
}

let pendingPopupSyncAction = 'syncNewOnly';

function requestPopupSync(action) {
    pendingPopupSyncAction = action || 'syncNewOnly';
    
    const icon = document.getElementById('popupSyncModalIcon');
    const title = document.getElementById('popupSyncModalTitle');
    const badge = document.getElementById('popupSyncModalBadge');
    const desc = document.getElementById('popupSyncModalDesc');
    const confirmBtn = document.getElementById('confirmPopupSyncBtn');

    if (action === 'syncNewOnly') {
        if (icon) icon.textContent = '⚡';
        if (title) title.textContent = 'Sync New Content Only';
        if (badge) {
            badge.textContent = 'RECOMMENDED � FAST & SAFE';
            badge.style.background = 'rgba(16, 185, 129, 0.15)';
            badge.style.color = '#10b981';
            badge.style.borderColor = 'rgba(16, 185, 129, 0.3)';
        }
        if (desc) desc.textContent = 'Extracts recently saved items since your previous sync session with minimal requests. Safest for daily use.';
        if (confirmBtn) confirmBtn.textContent = 'Proceed & Sync';
    } else if (action === 'startSync') {
        if (icon) icon.textContent = '🔄';
        if (title) title.textContent = 'Full Vault Sync (All Saves)';
        if (badge) {
            badge.textContent = 'FULL ARCHIVE � ALL CONTENT';
            badge.style.background = 'rgba(225, 48, 108, 0.15)';
            badge.style.color = '#e1306c';
            badge.style.borderColor = 'rgba(225, 48, 108, 0.3)';
        }
        if (desc) desc.textContent = 'Traverses your entire Instagram saved vault from the beginning with anti-detection pacing delay.';
        if (confirmBtn) confirmBtn.textContent = 'Proceed & Sync';
    } else if (action === 'continueSync') {
        if (icon) icon.textContent = '▶️';
        if (title) title.textContent = 'Continue Sync (Resume Archive)';
        if (badge) {
            badge.textContent = 'RESUME SESSION � PAGINATION';
            badge.style.background = 'rgba(247, 119, 55, 0.15)';
            badge.style.color = '#f77737';
            badge.style.borderColor = 'rgba(247, 119, 55, 0.3)';
        }
        if (desc) desc.textContent = 'Resumes extracting older saved items right where your previous sync paused without duplicate downloads.';
        if (confirmBtn) confirmBtn.textContent = 'Proceed & Sync';
    }

    showState('confirmSync');
}

function executeConfirmedPopupSync() {
    if (pendingPopupSyncAction === 'startSync') {
        startSync();
    } else if (pendingPopupSyncAction === 'continueSync') {
        continueSync();
    } else {
        syncNewOnly();
    }
}

async function checkLoginStatus() {
    showState('checking');
    console.log('Checking login status...');

    try {
        const status = await Promise.race([
            chrome.runtime.sendMessage({ action: 'checkLogin' }),
            new Promise((_, reject) => setTimeout(() => reject(new Error('Login check timed out')), 4500))
        ]).catch(err => {
            console.warn('Login check timed out or failed:', err);
            return null;
        });

        if (status && status.loggedIn) {
            console.log('User is logged in:', status);

            const usernameEl = document.getElementById('username');
            const fullNameEl = document.getElementById('fullName');
            const avatarImg = document.getElementById('userAvatarImg');
            const avatarSvg = document.getElementById('userAvatarSvg');

            const displayUsername = status.username || 'user';

            if (usernameEl) usernameEl.textContent = '@' + displayUsername;
            if (fullNameEl) fullNameEl.textContent = status.fullName || displayUsername;

            if (avatarImg) {
                const fallback = getLocalAvatarSvg(displayUsername, 200, 'E1306C', 'fff');
                avatarImg.onerror = () => {
                    avatarImg.src = fallback;
                };
                avatarImg.src = status.profilePic || fallback;
                avatarImg.classList.remove('hidden');
                if (avatarSvg) avatarSvg.classList.add('hidden');
            }

            // Check if ANY sync is running (Collections or General)
            const activeSync = await checkActiveSync();
            if (activeSync && activeSync.isRunning) {
                showState('syncing');
                const s = activeSync.state || {};
                updateProgress(s.progress || 10, s.currentType || 'Syncing content in background...');
                if (activeSync.type === 'collections') {
                    pollCollectionsSyncProgress();
                } else {
                    startProgressPolling();
                }
                return;
            }

            // Check if there's a saved cursor for resume
            await checkForResumeCursor();

            showState('ready');
        } else {
            console.log('Not logged in - missing cookies');
            showState('login');
        }

    } catch (error) {
        console.error('Error checking login:', error);
        showState('login');
    }
}

async function checkForResumeCursor() {
    try {
        const result = await chrome.runtime.sendMessage({ action: 'checkSyncCursor' });
        console.log('Cursor check result:', result);

        const resumeInfo = document.getElementById('resumeInfo');
        const continueSyncBtn = document.getElementById('continueSyncBtn');
        const resumeItemCount = document.getElementById('resumeItemCount');
        const syncBtnText = document.getElementById('syncBtnText');

        if (result && result.hasCursor && result.cursor) {
            // Show resume UI
            if (resumeInfo) resumeInfo.classList.remove('hidden');
            if (continueSyncBtn) continueSyncBtn.classList.remove('hidden');
            if (resumeItemCount) resumeItemCount.textContent = result.cursor.itemCount || 0;
            if (syncBtnText) syncBtnText.textContent = 'Start Fresh Sync';
        } else {
            // Hide resume UI
            if (resumeInfo) resumeInfo.classList.add('hidden');
            if (continueSyncBtn) continueSyncBtn.classList.add('hidden');
            if (syncBtnText) syncBtnText.textContent = 'Sync Saved Content';
        }
    } catch (e) {
        console.log('Could not check cursor:', e);
    }
}

async function checkActiveSync() {
    try {
        const colState = await chrome.runtime.sendMessage({ action: 'getCollectionsSyncState' });
        if (colState && colState.isRunning) {
            return { isRunning: true, type: 'collections', state: colState };
        }
        const genState = await chrome.runtime.sendMessage({ action: 'getSyncState' });
        if (genState && genState.isRunning) {
            return { isRunning: true, type: 'general', state: genState };
        }
    } catch (e) {
        console.log('Could not check active sync state:', e);
    }
    return { isRunning: false };
}

let progressPollingInterval = null;

function startProgressPolling() {
    if (progressPollingInterval) {
        clearInterval(progressPollingInterval);
    }

    progressPollingInterval = setInterval(async () => {
        try {
            const state = await chrome.runtime.sendMessage({ action: 'getSyncState' });
            if (state && state.isRunning) {
                updateProgress(state.progress, state.currentType);
            } else {
                // Sync finished, stop polling and check results
                clearInterval(progressPollingInterval);
                progressPollingInterval = null;

                // Reload to get final state
                checkLoginStatus();
            }
        } catch (e) {
            console.log('Progress poll error:', e);
        }
    }, 500);
}

function stopProgressPolling() {
    if (progressPollingInterval) {
        clearInterval(progressPollingInterval);
        progressPollingInterval = null;
    }
}

function showState(state) {
    console.log('Showing state:', state);

    // Hide all states
    const states = document.querySelectorAll('.state');
    states.forEach(el => {
        el.classList.remove('active');
        el.style.display = 'none';
    });

    // Show target state
    const targetEl = document.getElementById(state + 'State');
    if (targetEl) {
        targetEl.classList.add('active');
        targetEl.style.display = 'block';
    }
}

async function startSync() {
    console.log('Starting sync (fire-and-forget)...');
    showState('syncing');
    updateProgress(0, 'Initializing sync in background...');

    const downloadMedia = document.getElementById('downloadMediaToggle')?.checked !== false;
    
    chrome.runtime.sendMessage({ 
        action: 'startSync',
        options: { downloadMedia }
    }).catch(e => {
        console.log('Sync message sent (may complete in background):', e?.message || 'ok');
    });

    startProgressPolling();
}

async function continueSync() {
    console.log('Continuing sync (fire-and-forget)...');
    showState('syncing');
    updateProgress(0, 'Resuming sync in background...');

    const downloadMedia = document.getElementById('downloadMediaToggle')?.checked !== false;

    chrome.runtime.sendMessage({ 
        action: 'continueSync',
        options: { downloadMedia }
    }).catch(e => {
        console.log('Continue sync message sent (may complete in background):', e?.message || 'ok');
    });

    startProgressPolling();
}

async function syncNewOnly() {
    console.log('Syncing new content only (fire-and-forget)...');
    showState('syncing');
    updateProgress(0, 'Checking for new content...');

    const downloadMedia = document.getElementById('downloadMediaToggle')?.checked !== false;

    chrome.runtime.sendMessage({ 
        action: 'syncNewOnly',
        options: { downloadMedia }
    }).catch(e => {
        console.log('Sync new only message sent (may complete in background):', e?.message || 'ok');
    });

    startProgressPolling();
}

function retrySync() {
    console.log('Retrying sync...');
    chrome.runtime.sendMessage({ action: 'resetSync' })
        .then(() => {
            checkLoginStatus();
        })
        .catch(() => {
            checkLoginStatus();
        });
}

function updateProgress(percent, status) {
    const bar = document.querySelector('.progress-fill');
    const text = document.querySelector('.progress-text');
    const statusEl = document.querySelector('.sync-status');

    if (bar) bar.style.width = percent + '%';
    if (text) text.textContent = Math.round(percent) + '%';
    if (statusEl) statusEl.textContent = status || 'Processing...';
}

function openInstagram() {
    chrome.tabs.create({ url: 'https://www.instagram.com/accounts/login/' });
}

// Open dashboard or guide if offline
async function openVaultApp() {
    const online = await checkLocalServerHealth();
    if (online) {
        chrome.tabs.create({ url: 'http://localhost:3000' });
    } else {
        showServerSetupModal();
    }
}

function viewSaved() {
    chrome.tabs.create({ url: 'https://www.instagram.com/saved/' });
}

console.log('Popup script loaded');

// ===================================
// COLLECTIONS SYNC EXTENSION CONTROLLER
// ===================================
let cachedPopupCollections = [];
let selectedCollectionIds = new Set();

function setupCollectionsListeners() {
    const toggleSelectAllBtn = document.getElementById('toggleSelectAllColsBtn');
    const toggleCustomUrlBtn = document.getElementById('toggleCustomUrlBtn');
    const customUrlRow = document.getElementById('customCollectionUrlRow');
    const detectCustomUrlBtn = document.getElementById('detectCustomUrlBtn');
    const startSelectedColSyncBtn = document.getElementById('startSelectedColSyncBtn');
    const syncNewColsBtn = document.getElementById('syncNewColsBtn');
    const continueColSyncBtn = document.getElementById('continueColSyncBtn');

    if (toggleSelectAllBtn) {
        toggleSelectAllBtn.addEventListener('click', toggleSelectAllCollections);
    }

    if (toggleCustomUrlBtn) {
        toggleCustomUrlBtn.addEventListener('click', () => {
            if (customUrlRow) {
                const isHidden = customUrlRow.classList.toggle('hidden');
                const textEl = document.getElementById('toggleCustomUrlText');
                if (textEl) textEl.textContent = isHidden ? '+ Add Custom Collection URL / ID' : '- Close Custom Collection Input';
            }
        });
    }

    if (detectCustomUrlBtn) {
        detectCustomUrlBtn.addEventListener('click', async () => {
            const input = document.getElementById('customCollectionUrlInput');
            if (!input || !input.value.trim()) return;
            const url = input.value.trim();

            try {
                detectCustomUrlBtn.textContent = '...';
                const resp = await chrome.runtime.sendMessage({
                    action: 'parseCollectionUrl',
                    url
                });

                if (resp && resp.success) {
                    const colsToAdd = resp.collections || (resp.collection ? [resp.collection] : []);
                    if (colsToAdd.length > 0) {
                        colsToAdd.forEach(col => {
                            const existingIdx = cachedPopupCollections.findIndex(c => String(c.id) === String(col.id));
                            if (existingIdx >= 0) {
                                cachedPopupCollections[existingIdx].name = col.name;
                                cachedPopupCollections[existingIdx].slug = col.slug || col.name.toLowerCase().replace(/\s+/g, '-');
                            } else {
                                cachedPopupCollections.unshift({
                                    id: String(col.id),
                                    name: col.name,
                                    slug: col.slug || col.name.toLowerCase().replace(/\s+/g, '-'),
                                    count: col.count || 0
                                });
                            }
                            selectedCollectionIds.add(String(col.id));
                        });
                        chrome.storage.local.set({ cachedCollectionsList: cachedPopupCollections });
                        renderCollectionsChecklist();
                        if (customUrlRow) customUrlRow.classList.add('hidden');
                        input.value = '';
                    } else {
                        alert('Could not detect collection from URL. Format: .../saved/<name>/<id>/');
                    }
                } else {
                    alert('Could not detect collection from URL: ' + (resp?.error || 'Invalid format'));
                }
            } catch (e) {
                alert('Error detecting collection: ' + e.message);
            } finally {
                detectCustomUrlBtn.textContent = 'Add';
            }
        });
    }

    if (startSelectedColSyncBtn) {
        startSelectedColSyncBtn.addEventListener('click', () => {
            if (selectedCollectionIds.size === 0) {
                alert('Please select at least one collection folder to sync.');
                return;
            }
            startCollectionsSelectedSync(Array.from(selectedCollectionIds));
        });
    }

    if (syncNewColsBtn) {
        syncNewColsBtn.addEventListener('click', () => {
            if (selectedCollectionIds.size === 0) {
                alert('Please select at least one collection folder to sync.');
                return;
            }
            startCollectionsNewOnlySync(Array.from(selectedCollectionIds));
        });
    }

    if (continueColSyncBtn) {
        continueColSyncBtn.addEventListener('click', () => {
            continueCollectionsSync();
        });
    }

    // Load collections checklist
    loadPopupCollectionsList();
    checkCollectionResumeState();
    loadPopupSyncHistory();

    // Toggle history dropdown
    const toggleHistBtn = document.getElementById('toggleSyncHistoryBtn');
    const histSection = document.getElementById('syncHistorySection');
    const histDropdown = document.getElementById('syncHistoryDropdown');
    if (toggleHistBtn && histSection && histDropdown) {
        toggleHistBtn.addEventListener('click', () => {
            const isHidden = histDropdown.classList.contains('hidden');
            if (isHidden) {
                histDropdown.classList.remove('hidden');
                histSection.classList.add('expanded');
                loadPopupSyncHistory();
            } else {
                histDropdown.classList.add('hidden');
                histSection.classList.remove('expanded');
            }
        });
    }

    // Clear history button
    const clearHistBtn = document.getElementById('popupClearHistoryBtn');
    if (clearHistBtn) {
        clearHistBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            if (confirm('Clear sync history records?')) {
                await chrome.runtime.sendMessage({ action: 'clearSyncHistory' }).catch(() => {});
                await fetch('http://localhost:3000/api/history/clear', { method: 'POST' }).catch(() => {});
                loadPopupSyncHistory();
            }
        });
    }

    // Auto-Scan button: sends message to Instagram tab to auto-scroll and discover all folders
    const autoScanBtn = document.getElementById('autoScanTabBtn');
    if (autoScanBtn) {
        autoScanBtn.addEventListener('click', async () => {
            autoScanBtn.disabled = true;
            autoScanBtn.textContent = 'Scanning...';
            try {
                const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
                const currentTab = tabs[0];
                if (currentTab && currentTab.url && currentTab.url.includes('instagram.com')) {
                    const res = await chrome.tabs.sendMessage(currentTab.id, { action: 'AUTO_SCROLL_DISCOVER_COLLECTIONS' });
                    if (res && res.count) {
                        autoScanBtn.textContent = `Found ${res.count}!`;
                        setTimeout(() => loadPopupCollectionsList(), 500);
                    }
                } else {
                    // Not on Instagram tab: just reload from server & API
                    await loadPopupCollectionsList();
                    autoScanBtn.textContent = 'Refreshed!';
                }
            } catch (err) {
                console.log('Auto-scan tab notice:', err);
                await loadPopupCollectionsList();
                autoScanBtn.textContent = 'Refreshed!';
            }
            setTimeout(() => {
                autoScanBtn.disabled = false;
                autoScanBtn.textContent = '⚡ Auto-Scan';
            }, 3000);
        });
    }

    // Live search & filter for folder checklist
    const filterInput = document.getElementById('filterCollectionsInput');
    const clearFilterBtn = document.getElementById('clearColFilterBtn');
    if (filterInput) {
        filterInput.addEventListener('input', (e) => {
            currentFilterQuery = (e.target.value || '').trim().toLowerCase();
            if (clearFilterBtn) {
                if (currentFilterQuery) clearFilterBtn.classList.remove('hidden');
                else clearFilterBtn.classList.add('hidden');
            }
            renderCollectionsChecklist();
        });
    }
    if (clearFilterBtn) {
        clearFilterBtn.addEventListener('click', () => {
            if (filterInput) filterInput.value = '';
            currentFilterQuery = '';
            clearFilterBtn.classList.add('hidden');
            renderCollectionsChecklist();
        });
    }
}

let currentFilterQuery = '';

function renderCollectionsChecklist() {
    const listEl = document.getElementById('collectionsChecklist');
    if (!listEl) return;

    listEl.innerHTML = '';

    if (cachedPopupCollections.length === 0) {
        listEl.innerHTML = `
            <div class="checklist-empty">
                <span>No folders detected yet. Open Instagram /saved/ tab or paste link below.</span>
            </div>
        `;
        updateColSyncButtonLabels();
        return;
    }

    let displayCols = cachedPopupCollections;
    if (currentFilterQuery) {
        const q = currentFilterQuery.toLowerCase();
        displayCols = cachedPopupCollections.filter(c => {
            const name = (c.name || '').toLowerCase();
            const slug = (c.slug || '').toLowerCase();
            const id = String(c.id || '');
            return name.includes(q) || slug.includes(q) || id.includes(q);
        });
    }

    const searchInput = document.getElementById('filterCollectionsInput');
    if (searchInput && !currentFilterQuery) {
        searchInput.placeholder = `🔍 Search ${cachedPopupCollections.length} folders (e.g. Brands, Audio)...`;
    }

    if (displayCols.length === 0) {
        listEl.innerHTML = `
            <div class="checklist-empty" style="padding: 16px; text-align: center; color: #94a3b8; font-size: 11px;">
                <span>No folders matching "<strong>${escapeHtml(currentFilterQuery)}</strong>"</span>
            </div>
        `;
        updateColSyncButtonLabels();
        return;
    }

    displayCols.forEach(c => {
        const item = document.createElement('div');
        const cid = String(c.id);
        const isChecked = selectedCollectionIds.has(cid);
        item.className = 'checklist-item' + (isChecked ? ' selected' : '');
        item.dataset.id = cid;

        const folderSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>';

        item.innerHTML = `
            <div class="checklist-item-left">
                <input type="checkbox" class="checklist-checkbox" ${isChecked ? 'checked' : ''} />
                <span class="checklist-folder-icon">${folderSvg}</span>
                <span class="checklist-name" title="${escapeHtml(c.name)}">${escapeHtml(c.name)}</span>
            </div>
            <span class="checklist-count">${c.count || c.media_count || 0}</span>
        `;

        // Click row or checkbox to toggle
        item.addEventListener('click', (e) => {
            const cb = item.querySelector('.checklist-checkbox');
            if (e.target !== cb) {
                cb.checked = !cb.checked;
            }
            if (cb.checked) {
                selectedCollectionIds.add(cid);
                item.classList.add('selected');
            } else {
                selectedCollectionIds.delete(cid);
                item.classList.remove('selected');
            }
            updateColSyncButtonLabels();
        });

        listEl.appendChild(item);
    });

    updateColSyncButtonLabels();
}

function toggleSelectAllCollections() {
    if (cachedPopupCollections.length === 0) return;

    if (selectedCollectionIds.size === cachedPopupCollections.length) {
        // Deselect all
        selectedCollectionIds.clear();
    } else {
        // Select all
        cachedPopupCollections.forEach(c => selectedCollectionIds.add(String(c.id)));
    }

    renderCollectionsChecklist();
}

function updateColSyncButtonLabels() {
    const label = document.getElementById('colSyncBtnLabel');
    const selectAllBtn = document.getElementById('toggleSelectAllColsBtn');
    const badge = document.getElementById('collectionsCountBadge');
    const syncBtn = document.getElementById('startSelectedColSyncBtn');

    const count = selectedCollectionIds.size;
    const total = cachedPopupCollections.length;

    if (badge) {
        badge.textContent = total > 0 ? `${total} Folders` : 'Ready';
    }

    if (selectAllBtn) {
        selectAllBtn.textContent = (count === total && total > 0) ? 'Deselect All' : 'Select All';
    }

    if (label) {
        if (total === 0) {
            label.textContent = 'Sync Collections';
        } else if (count === total) {
            label.textContent = `Sync All (${total} Folders)`;
        } else if (count === 1) {
            const firstId = Array.from(selectedCollectionIds)[0];
            const found = cachedPopupCollections.find(c => String(c.id) === String(firstId));
            label.textContent = `Sync "${found ? found.name : 'Folder'}"`;
        } else if (count > 0) {
            label.textContent = `Sync Selected (${count} Folders)`;
        } else {
            label.textContent = 'Select Folders to Sync';
        }
    }

    if (syncBtn) {
        syncBtn.style.opacity = (count === 0 && total > 0) ? '0.5' : '1';
    }
}

async function loadPopupCollectionsList() {
    // Tier 1: Try Local Server Cache FIRST for instant 76 folders display
    try {
        const sRes = await fetch('http://localhost:3000/api/collections');
        if (sRes.ok) {
            const sData = await sRes.json();
            const cols = sData.instagramCollections || sData.collections || [];
            if (cols.length > 0) {
                cachedPopupCollections = cols;
                selectedCollectionIds.clear();
                cols.forEach(c => selectedCollectionIds.add(String(c.id)));
                chrome.storage.local.set({ cachedCollectionsList: cols });
                renderCollectionsChecklist();
            }
        }
    } catch (e) {}

    // Tier 2: Storage seed fallback if server was sleeping
    if (cachedPopupCollections.length === 0) {
        try {
            const stored = await chrome.storage.local.get(['cachedCollectionsList']);
            if (stored.cachedCollectionsList && stored.cachedCollectionsList.length > 0) {
                cachedPopupCollections = stored.cachedCollectionsList;
                selectedCollectionIds.clear();
                cachedPopupCollections.forEach(c => selectedCollectionIds.add(String(c.id)));
                renderCollectionsChecklist();
            }
        } catch (e) {}
    }

    // Tier 3: Fetch updated paginated list from Instagram API via background worker
    try {
        const resp = await chrome.runtime.sendMessage({ action: 'getCollectionsList' });
        if (resp && resp.success && resp.collections && resp.collections.length > 0) {
            cachedPopupCollections = resp.collections;
            chrome.storage.local.set({ cachedCollectionsList: resp.collections });
            // Maintain selections
            if (selectedCollectionIds.size === 0) {
                cachedPopupCollections.forEach(c => selectedCollectionIds.add(String(c.id)));
            }
            renderCollectionsChecklist();
        }
    } catch (e) {
        console.log('Background collections fetch notice:', e);
    }
}

async function checkCollectionResumeState() {
    try {
        const resp = await chrome.runtime.sendMessage({ action: 'getCollectionSyncCursor' });
        const continueBtn = document.getElementById('continueColSyncBtn');
        const continueText = document.getElementById('continueColBtnText');

        if (resp && resp.success && resp.hasResumePosition && resp.resumeState) {
            const colName = resp.resumeState.currentCollection?.name || 'Collection';
            if (continueText) continueText.textContent = `Continue Sync ("${colName}")`;
            if (continueBtn) continueBtn.classList.remove('hidden');
        } else {
            if (continueBtn) continueBtn.classList.add('hidden');
        }
    } catch (e) {
        console.log('Error checking resume state:', e);
    }
}

async function startCollectionsSelectedSync(selectedIds) {
    updateProgress(5, 'Starting Collections Sync...');
    showState('syncing');
    pollCollectionsSyncProgress();

    try {
        const downloadMedia = document.getElementById('downloadMediaToggle')?.checked !== false;
        const result = await chrome.runtime.sendMessage({
            action: 'startCollectionsSync',
            selectedCollectionIds: selectedIds,
            options: { downloadMedia }
        });

        if (result && result.success) {
            handleCollectionsSyncComplete(result);
        } else {
            throw new Error(result?.error || 'Collections sync failed');
        }
    } catch (error) {
        showError(error.message);
    }
}

async function startCollectionsNewOnlySync(selectedIds) {
    updateProgress(5, 'Scanning for new items in collections...');
    showState('syncing');
    pollCollectionsSyncProgress();

    try {
        const downloadMedia = document.getElementById('downloadMediaToggle')?.checked !== false;
        const result = await chrome.runtime.sendMessage({
            action: 'syncNewCollections',
            selectedCollectionIds: selectedIds,
            options: { downloadMedia }
        });

        if (result && result.success) {
            handleCollectionsSyncComplete(result);
        } else {
            throw new Error(result?.error || 'Sync new failed');
        }
    } catch (error) {
        showError(error.message);
    }
}

async function continueCollectionsSync() {
    showState('syncing');
    updateProgress(5, 'Resuming collection sync from saved cursor...');
    pollCollectionsSyncProgress();

    try {
        const downloadMedia = document.getElementById('downloadMediaToggle')?.checked !== false;
        const result = await chrome.runtime.sendMessage({
            action: 'continueCollectionsSync',
            options: { downloadMedia }
        });

        if (result && result.success) {
            handleCollectionsSyncComplete(result);
        } else {
            throw new Error(result?.error || 'Continue collections sync failed');
        }
    } catch (err) {
        showState('error');
        document.getElementById('errorMessage').textContent = err.message;
    }
}

function handleCollectionsSyncComplete(result) {
    if (progressPollingInterval) {
        clearInterval(progressPollingInterval);
        progressPollingInterval = null;
    }
    showState('complete');
    const total = result.totalItemsSynced || 0;
    const totalEl = document.getElementById('totalSynced');
    const postsEl = document.getElementById('syncedPosts');
    const reelsEl = document.getElementById('syncedReels');
    const audioEl = document.getElementById('syncedAudio');

    if (totalEl) totalEl.textContent = `${total} items synced!`;
    if (postsEl) postsEl.textContent = result.collectionsCount || 1;
    if (reelsEl) reelsEl.textContent = total;
    if (audioEl) audioEl.textContent = '0';
}

function pollCollectionsSyncProgress() {
    if (progressPollingInterval) {
        clearInterval(progressPollingInterval);
    }

    progressPollingInterval = setInterval(async () => {
        try {
            const state = await chrome.runtime.sendMessage({ action: 'getCollectionsSyncState' });
            if (!state || !state.isRunning) {
                clearInterval(progressPollingInterval);
                progressPollingInterval = null;
                
                if (state && state.error) {
                    showState('error');
                    const errEl = document.getElementById('errorMessage');
                    if (errEl) errEl.textContent = state.error;
                    return;
                }

                // If recently finished, transition to complete state
                if (state && state.progress >= 95) {
                    handleCollectionsSyncComplete(state);
                } else {
                    checkLoginStatus();
                }
                return;
            }

            // Real-time progress update
            updateProgress(state.progress || 10, state.currentType || 'Syncing collections in background...');
        } catch (e) {
            clearInterval(progressPollingInterval);
            progressPollingInterval = null;
        }
    }, 500);
}


// ===================================
// SYNC HISTORY POPUP LOGIC
// ===================================
async function loadPopupSyncHistory() {
    try {
        // Try server first
        let history = [];
        let stats = null;
        try {
            const res = await fetch('http://localhost:3000/api/history');
            if (res.ok) {
                const data = await res.json();
                history = data.history || [];
                stats = data.stats;
            }
        } catch (srvErr) {}

        // Fallback to chrome.storage.local
        if (history.length === 0) {
            const st = await chrome.storage.local.get(['syncHistory']);
            history = st.syncHistory || [];
        }

        renderPopupSyncHistory(history, stats);
    } catch (err) {
        console.warn('Error loading popup sync history:', err);
    }
}

function renderPopupSyncHistory(history, stats) {
    const listEl = document.getElementById('popupHistoryList');
    const badgeEl = document.getElementById('popupHistoryCountBadge');
    const totalSyncsEl = document.getElementById('popupTotalSyncsNum');
    const totalNewEl = document.getElementById('popupTotalNewNum');

    if (badgeEl) badgeEl.textContent = history.length;
    if (totalSyncsEl) totalSyncsEl.textContent = stats?.totalSyncs != null ? stats.totalSyncs : history.length;
    if (totalNewEl) {
        const totalNew = stats?.totalNewAdded != null ? stats.totalNewAdded : history.reduce((acc, h) => acc + (h.newAdded || 0), 0);
        totalNewEl.textContent = '+' + totalNew.toLocaleString();
    }

    if (!listEl) return;
    listEl.innerHTML = '';

    if (!history || history.length === 0) {
        listEl.innerHTML = '<div class="history-empty-text">No sync history recorded yet.</div>';
        return;
    }

    const folderSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>';
    const checkSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2" width="10" height="10"><polyline points="20 6 9 17 4 12"></polyline></svg>';

    // Show up to 15 most recent
    history.slice(0, 15).forEach(item => {
        const card = document.createElement('div');
        card.className = 'h-card';

        const name = escapeHtml(item.collectionName || 'All Saved Media');
        const timeAgo = formatTimeAgo(item.timestamp);
        const count = Number(item.itemsSynced || item.count || 0);
        const newCount = Number(item.newAdded || 0);
        const type = item.type === 'collection' ? 'Folder' : (item.type === 'sync_new' ? 'Sync New' : 'Full');

        card.innerHTML = `
            <div class="h-card-top">
                <div class="h-card-name" title="${name}">
                    ${folderSvg}
                    <span>${name}</span>
                </div>
                <span class="h-card-time">${timeAgo}</span>
            </div>
            <div class="h-card-badges">
                <span class="h-badge type">${type}</span>
                <span class="h-badge synced">${count.toLocaleString()} synced</span>
                ${newCount > 0 ? `<span class="h-badge new">+${newCount.toLocaleString()} new</span>` : ''}
            </div>
        `;
        listEl.appendChild(card);
    });
}

function formatTimeAgo(isoString) {
    if (!isoString) return 'recently';
    const date = new Date(isoString);
    const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
    if (diffSec < 60) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    if (diffSec < 172800) return 'Yesterday';
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
