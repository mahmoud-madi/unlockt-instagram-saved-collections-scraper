
async function syncCookiesToServer() {
    try {
        const cookies = await chrome.cookies.getAll({ domain: '.instagram.com' });
        if (cookies && cookies.length > 0) {
            const cookieHeader = cookies.map(c => `${c.name}=${c.value}`).join('; ');
            const csrf = cookies.find(c => c.name === 'csrftoken')?.value;
            const ds_user_id = cookies.find(c => c.name === 'ds_user_id')?.value;
            fetch('http://localhost:3000/api/instagram/sync-cookies', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ cookieHeader, csrfToken: csrf, userId: ds_user_id })
            }).catch(() => {});
        }
    } catch (e) {}
}

﻿/**
 * Unlockt (v6.7) - Chromium Extension Background Service Worker
 * â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”
 * Developed by: Mahmoud Madi (Digital Marketing & IT Specialist)
 * Organizations: Premier Tech (For Integrated Solutions) & VOXO AI (AI & Media Agency)
 * Purpose: Instagram GraphQL & REST API Saved Media Extraction Engine
 * License: MIT License (Open Source)
 * â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”
 * Core Capabilities:
 *  - Automated Instagram Session Discovery & Multi-Endpoint Pagination Traversal
 *  - Humanized Randomized Rate-Limit Jitter Delays (1.2s - 2.8s) for Account Protection
 *  - Multi-Slide Carousel Graph Decomposition (Photos, Videos, Dimensions)
 *  - High-Bitrate Reel Video Stream Resolution & Lossless Audio Metadata Parsing
 *  - Incremental Syncing ("Quick Sync New") & Resumable Cursor Bookmarks
 * â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”
 */

// Automatically open the Setup Guide on first install
chrome.runtime.onInstalled.addListener((details) => {
    if (details.reason === 'install') {
        chrome.tabs.create({
            url: chrome.runtime.getURL('setup-guide.html')
        });
    }
});

// State - reset at start
let syncState = {
    isRunning: false,
    progress: 0,
    total: 0,
    currentType: '',
    error: null,
    options: {
        downloadMedia: true // Default to true
    }
};

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('Received message:', request.action);

    if (request.action === 'openSetupGuide') {
        chrome.tabs.create({
            url: chrome.runtime.getURL('setup-guide.html')
        });
        sendResponse({ success: true });
        return true;
    }

    if (request.action === 'checkServerHealth') {
        fetch('http://localhost:3000/api/health')
            .then(res => res.json())
            .then(data => sendResponse({ online: true, data }))
            .catch(err => sendResponse({ online: false, error: err.message }));
        return true;
    }

    if (request.action === 'startSync') {
        // Store options
        syncState.options.downloadMedia = request.options?.downloadMedia !== false;

        startFullSync(false) // Fresh sync
            .then(result => {
                console.log('Sync completed:', result);
                sendResponse(result);
            })
            .catch(error => {
                console.error('Sync error:', error);
                syncState.isRunning = false;
                sendResponse({ success: false, error: error.message });
            });
        return true; // Keep channel open for async response
    }

    if (request.action === 'continueSync') {
        // Store options
        syncState.options.downloadMedia = request.options?.downloadMedia !== false;
        
        // Continue from last saved position
        if (syncState.isRunning) {
            console.log('Resetting stuck sync state');
            syncState.isRunning = false;
        }

        startFullSync(true, false) // Resume sync, not incremental
            .then(result => {
                console.log('Continue sync completed:', result);
                sendResponse(result);
            })
            .catch(error => {
                console.error('Continue sync error:', error);
                syncState.isRunning = false;
                sendResponse({ success: false, error: error.message });
            });
        return true;
    }

    if (request.action === 'syncNewOnly') {
        // Store options
        syncState.options.downloadMedia = request.options?.downloadMedia !== false;

        // Only sync new content (incremental)
        if (syncState.isRunning) {
            console.log('Resetting stuck sync state');
            syncState.isRunning = false;
        }

        startFullSync(false, true) // Fresh start but incremental mode
            .then(result => {
                console.log('Incremental sync completed:', result);
                sendResponse(result);
            })
            .catch(error => {
                console.error('Incremental sync error:', error);
                syncState.isRunning = false;
                sendResponse({ success: false, error: error.message });
            });
        return true;
    }

    if (request.action === 'checkSyncCursor') {
        getSyncCursor()
            .then(cursor => sendResponse({ hasCursor: !!cursor, cursor }))
            .catch(() => sendResponse({ hasCursor: false }));
        return true;
    }

    if (request.action === 'getSyncState') {
        sendResponse(syncState);
        return true;
    }

    
    if (request.action === 'cacheVideoDirect') {
        cacheRefreshedMediaToServer(request.id, {
            success: true,
            mediaUrl: request.videoUrl
        }).catch(err => console.warn('cacheVideoDirect error:', err));
        sendResponse({ queued: true });
        return true;
    }

    if (request.action === 'syncCookies') {
        syncCookiesToServer().then(() => sendResponse({ success: true })).catch(() => sendResponse({ success: false }));
        return true;
    }

    if (request.action === 'refreshVideoUrl') {
        // Fetch fresh video URL for a specific post
        refreshVideoUrl(request.instagramId, request.mediaId)
            .then(result => sendResponse(result))
            .catch(error => sendResponse({ success: false, error: error.message }));
        return true;
    }

    if (request.action === 'refreshThumbnailUrl') {
        // Fetch fresh thumbnail/image URL for a specific post
        refreshThumbnailUrl(request.instagramId, request.mediaId)
            .then(result => sendResponse(result))
            .catch(error => sendResponse({ success: false, error: error.message }));
        return true;
    }

    if (request.action === 'batchRefreshThumbnails') {
        // Refresh thumbnails for multiple items
        batchRefreshThumbnails(request.items, sender)
            .then(result => sendResponse(result))
            .catch(error => sendResponse({ success: false, error: error.message }));
        return true;
    }


    if (request.action === 'checkLogin') {
        checkInstagramLogin()
            .then(result => sendResponse(result))
            .catch(error => sendResponse({ loggedIn: false, error: error.message }));
        return true;
    }

    if (request.action === 'resetSync') {
        syncState = {
            isRunning: false,
            progress: 0,
            total: 0,
            currentType: '',
            error: null,
            options: { downloadMedia: true }
        };
        // Also clear the cursor
        chrome.storage.local.remove(['syncCursor', 'syncProgress', 'syncTimestamp']);
        sendResponse({ success: true });
        return true;
    }

    if (request.action === 'clearSyncCursor') {
        chrome.storage.local.remove(['syncCursor', 'syncProgress', 'syncTimestamp']);
        sendResponse({ success: true });
        return true;
    }

    if (request.action === 'repairImages') {
        // Repair broken/missing thumbnails for ALL uncached items
        repairBrokenImages(sender)
            .then(result => sendResponse(result))
            .catch(error => sendResponse({ success: false, error: error.message }));
        return true;
    }

    if (request.action === 'getRepairProgress') {
        sendResponse(repairState);
        return true;
    }

    // ===================================
    // COLLECTIONS & HISTORY MESSAGE HANDLERS
    // ===================================
    if (request.action === 'saveDiscoveredCollections') {
        const discovered = request.collections || [];
        if (discovered.length > 0) {
            chrome.storage.local.get(['discoveredCollections', 'cachedCollectionsList'], (st) => {
                const existing = st.discoveredCollections || [];
                const merged = [...existing];
                discovered.forEach(d => {
                    if (!merged.some(m => String(m.id) === String(d.id))) {
                        merged.push(d);
                    }
                });
                chrome.storage.local.set({ discoveredCollections: merged, cachedCollectionsList: merged });
            });
            fetch('http://localhost:3000/api/collections/save-list', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ collections: discovered })
            }).catch(() => {});
        }
        sendResponse({ success: true });
        return true;
    }

    if (request.action === 'getCollectionsList') {
        fetchCollectionsList()
            .then(collections => sendResponse({ success: true, collections }))
            .catch(error => sendResponse({ success: false, error: error.message }));
        return true;
    }

    if (request.action === 'startCollectionsSync') {
        collectionsSyncState.options.downloadMedia = request.options?.downloadMedia !== false;
        startCollectionsSync({
            targetCollectionId: request.collectionId || null,
            targetCollectionName: request.collectionName || '',
            selectedCollectionIds: request.selectedCollectionIds || null,
            mode: request.mode || (request.collectionId ? 'single' : (request.selectedCollectionIds?.length ? 'selected' : 'all')),
            downloadMedia: request.options?.downloadMedia !== false
        })
            .then(result => sendResponse(result))
            .catch(error => {
                console.error('Collections sync error:', error);
                collectionsSyncState.isRunning = false;
                sendResponse({ success: false, error: error.message });
            });
        return true;
    }

    if (request.action === 'syncNewCollections') {
        collectionsSyncState.options.downloadMedia = request.options?.downloadMedia !== false;
        startCollectionsSync({
            targetCollectionId: request.collectionId || null,
            targetCollectionName: request.collectionName || '',
            selectedCollectionIds: request.selectedCollectionIds || null,
            mode: 'incremental',
            downloadMedia: request.options?.downloadMedia !== false
        })
            .then(result => sendResponse(result))
            .catch(error => {
                console.error('Sync new collections error:', error);
                collectionsSyncState.isRunning = false;
                sendResponse({ success: false, error: error.message });
            });
        return true;
    }

    if (request.action === 'continueCollectionsSync') {
        collectionsSyncState.options.downloadMedia = request.options?.downloadMedia !== false;
        startCollectionsSync({
            mode: 'resume',
            downloadMedia: request.options?.downloadMedia !== false
        })
            .then(result => sendResponse(result))
            .catch(error => {
                console.error('Continue collections sync error:', error);
                collectionsSyncState.isRunning = false;
                sendResponse({ success: false, error: error.message });
            });
        return true;
    }

    if (request.action === 'getCollectionStatus') {
        const colId = request.collectionId;
        fetch(`http://localhost:3000/api/collections/${colId}`)
            .then(r => r.json())
            .then(data => sendResponse(data))
            .catch(err => sendResponse({ success: false, error: err.message }));
        return true;
    }

    if (request.action === 'getCollectionsSyncState') {
        sendResponse(collectionsSyncState);
        return true;
    }

    if (request.action === 'getCollectionSyncCursor') {
        getCollectionSyncResumeState()
            .then(state => sendResponse({ success: true, hasResumeState: !!state, resumeState: state }))
            .catch(err => sendResponse({ success: false, error: err.message }));
        return true;
    }

    if (request.action === 'clearCollectionSyncCursor') {
        clearCollectionResumeState()
            .then(() => sendResponse({ success: true }))
            .catch(err => sendResponse({ success: false, error: err.message }));
        return true;
    }

    if (request.action === 'scrapeBrandProfiles') {
        scrapeBrandProfilesFromExtension(request.leads || [], request.includeSuggested !== false, sender)
            .then(result => sendResponse(result))
            .catch(error => sendResponse({ success: false, error: error.message }));
        return true;
    }

    if (request.action === 'openAndAutofillBrandDm') {
        openAndAutofillBrandDmInInstagram(request)
            .then(result => sendResponse(result))
            .catch(error => sendResponse({ success: false, error: error.message }));
        return true;
    }

    if (request.action === 'rescue18PlusAndCarousels') {
        rescue18PlusAndCarouselsFromExtension(request.items || [], sender)
            .then(result => sendResponse(result))
            .catch(error => sendResponse({ success: false, error: error.message }));
        return true;
    }

    if (request.action === 'rescueSingleItemInTab') {
        rescueSingleItemInTab(request.shortcode, request.cleanId)
            .then(result => sendResponse(result))
            .catch(error => sendResponse({ success: false, error: error.message }));
        return true;
    }

    if (request.action === 'parseCollectionUrl') {
        fetch('http://localhost:3000/api/collections/parse-url', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: request.url })
        })
            .then(res => res.json())
            .then(data => sendResponse(data))
            .catch(err => sendResponse({ success: false, error: err.message }));
        return true;
    }

    if (request.action === 'getSyncHistory') {
        chrome.storage.local.get(['syncHistory'], (st) => {
            sendResponse({ success: true, history: st.syncHistory || [] });
        });
        return true;
    }

    if (request.action === 'clearSyncHistory') {
        chrome.storage.local.set({ syncHistory: [] }, () => {
            fetch('http://localhost:3000/api/history/clear', { method: 'POST' }).catch(() => {});
            sendResponse({ success: true });
        });
        return true;
    }

});

// Check if user is logged into Instagram
async function checkInstagramLogin() {
    try {
        console.log('Checking Instagram login...');
        let cookies = await chrome.cookies.getAll({ domain: '.instagram.com' });
        if (!cookies || cookies.length === 0) {
            cookies = await chrome.cookies.getAll({ url: 'https://www.instagram.com' });
        }
        console.log('Found', (cookies || []).length, 'cookies');

        const sessionId = cookies.find(c => c.name === 'sessionid');
        const userId = cookies.find(c => c.name === 'ds_user_id');

        console.log('Session ID found:', !!sessionId);
        console.log('User ID found:', !!userId);

        if (sessionId && userId) {
            // Check chrome.storage.local cache first for instant username display
            let cachedUser = null;
            try {
                const stored = await chrome.storage.local.get('userInfo');
                if (stored?.userInfo && stored.userInfo.userId === userId.value) {
                    cachedUser = stored.userInfo;
                }
            } catch (e) {}

            // Trigger profile sync in background without blocking the login check
            fetchUserInfo(userId.value).then(async (uInfo) => {
                if (uInfo && uInfo.username && uInfo.username !== 'User') {
                    try {
                        await fetch('http://localhost:3000/api/user/profile', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify(uInfo),
                            signal: AbortSignal.timeout(2000)
                        });
                    } catch (e) {}
                }
            }).catch(() => {});

            return {
                loggedIn: true,
                userId: userId.value,
                username: cachedUser?.username || 'User',
                fullName: cachedUser?.fullName || 'Instagram User',
                profilePic: cachedUser?.profilePic || ''
            };
        }
        return { loggedIn: false };
    } catch (error) {
        console.error('Error checking login:', error);
        return { loggedIn: false, error: error.message };
    }
}

function cleanText(str) {
    if (!str) return '';
    try {
        let decoded = str.replace(/\\u([0-9a-fA-F]{4})/g, (match, hex) => String.fromCharCode(parseInt(hex, 16)));
        decoded = decoded.replace(/\\u0026/g, '&');
        return decoded.trim();
    } catch (e) {
        return str;
    }
}

// Fetch complete user info (username, full_name, profile_pic) with robust multi-strategy fallbacks
async function fetchUserInfo(userId) {
    // Strategy 0: Check chrome.storage.local cache first
    try {
        const stored = await chrome.storage.local.get('userInfo');
        if (stored?.userInfo && stored.userInfo.userId === userId && stored.userInfo.username && stored.userInfo.username !== 'User') {
            stored.userInfo.fullName = cleanText(stored.userInfo.fullName || stored.userInfo.username);
            stored.userInfo.profilePic = cleanText(stored.userInfo.profilePic || '');
            return stored.userInfo;
        }
    } catch (e) {}

    let userInfo = {
        userId: userId,
        username: 'User',
        fullName: 'Instagram User',
        profilePic: ''
    };

    // Strategy 0.5: Check local server user profile cache (instant, 1ms)
    try {
        const sRes = await fetch('http://localhost:3000/api/status', { signal: AbortSignal.timeout(1500) });
        if (sRes.ok) {
            const sData = await sRes.json();
            if (sData?.user && sData.user.username && sData.user.username !== 'User') {
                userInfo.username = sData.user.username;
                userInfo.fullName = cleanText(sData.user.fullName || sData.user.username);
                userInfo.profilePic = cleanText(sData.user.profilePic || '');
                await chrome.storage.local.set({ userInfo });
                return userInfo;
            }
        }
    } catch (_) {}

    // Strategy 1: Fetch web endpoint https://www.instagram.com/api/v1/accounts/current_user/?edit=true
    try {
        const res = await fetch('https://www.instagram.com/api/v1/accounts/current_user/?edit=true', {
            headers: {
                'X-IG-App-ID': '936619743392459',
                'X-Requested-With': 'XMLHttpRequest'
            },
            credentials: 'include',
            signal: AbortSignal.timeout(2500)
        });
        if (res.ok) {
            const data = await res.json();
            if (data.user) {
                userInfo.username = data.user.username || userInfo.username;
                userInfo.fullName = cleanText(data.user.full_name || userInfo.username);
                userInfo.profilePic = cleanText(data.user.profile_pic_url || '');
                await chrome.storage.local.set({ userInfo });
                return userInfo;
            }
        }
    } catch (e) {
        console.log('Strategy 1 current_user failed:', e);
    }

    // Strategy 2: Fetch www.instagram.com main HTML and extract via regex
    try {
        const res = await fetch('https://www.instagram.com/', {
            credentials: 'include',
            signal: AbortSignal.timeout(2000)
        });
        if (res.ok) {
            const html = await res.text();
            const usernameMatch = html.match(/"username"\s*:\s*"([^"]+)"/);
            const fullNameMatch = html.match(/"full_name"\s*:\s*"([^"]+)"/);
            const picMatch = html.match(/"profile_pic_url"\s*:\s*"([^"]+)"/);
            if (usernameMatch && usernameMatch[1]) {
                userInfo.username = usernameMatch[1];
                userInfo.fullName = cleanText(fullNameMatch ? fullNameMatch[1] : usernameMatch[1]);
                if (picMatch && picMatch[1]) {
                    userInfo.profilePic = cleanText(picMatch[1]);
                }
                await chrome.storage.local.set({ userInfo });
                return userInfo;
            }
        }
    } catch (e) {
        console.log('Strategy 2 main html parse failed:', e);
    }

    // Strategy 3: Execute content script query on open Instagram tab
    try {
        const tabs = await chrome.tabs.query({ url: '*://*.instagram.com/*' });
        if (tabs && tabs.length > 0) {
            const results = await chrome.scripting.executeScript({
                target: { tabId: tabs[0].id },
                func: () => {
                    try {
                        const shared = window._sharedData?.config?.viewer;
                        if (shared && shared.username) {
                            return {
                                username: shared.username,
                                fullName: shared.full_name || shared.username,
                                profilePic: shared.profile_pic_url || ''
                            };
                        }
                    } catch (e) {}
                    return null;
                }
            });
            if (results && results[0] && results[0].result) {
                const r = results[0].result;
                userInfo.username = r.username || userInfo.username;
                userInfo.fullName = cleanText(r.fullName || userInfo.username);
                userInfo.profilePic = cleanText(r.profilePic || '');
                await chrome.storage.local.set({ userInfo });
                return userInfo;
            }
        }
    } catch (e) {
        console.log('Strategy 3 tab query failed:', e);
    }

    // Strategy 4: Fallback to i.instagram.com mobile endpoint
    try {
        const res = await fetch(`https://i.instagram.com/api/v1/users/${userId}/info/`, {
            headers: {
                'X-IG-App-ID': '936619743392459',
                'X-Requested-With': 'XMLHttpRequest'
            },
            credentials: 'include'
        });
        if (res.ok) {
            const data = await res.json();
            if (data.user) {
                userInfo.username = data.user.username || userInfo.username;
                userInfo.fullName = cleanText(data.user.full_name || userInfo.username);
                userInfo.profilePic = cleanText(data.user.profile_pic_url || '');
                await chrome.storage.local.set({ userInfo });
                return userInfo;
            }
        }
    } catch (e) {
        console.log('Strategy 4 i.instagram.com info failed:', e);
    }

    return userInfo;
}

// Start full sync of all saved content
async function startFullSync(resume = false, incremental = false) {
    console.log(resume ? 'Starting resume sync...' : (incremental ? 'Starting incremental sync...' : 'Starting fresh sync...'));

    const prevOptions = syncState.options || { downloadMedia: true };
    syncState = {
        isRunning: true,
        progress: 5,
        total: 0,
        currentType: resume ? 'Resuming sync...' : 'Connecting to Instagram...',
        error: null,
        options: prevOptions
    };

    try {
        const loginStatus = await checkInstagramLogin();
        console.log('Login status:', loginStatus);

        if (!loginStatus.loggedIn) {
            throw new Error('Not logged into Instagram. Please log in first.');
        }

        const userId = loginStatus.userId;
        let existingContent = [];
        let resumeCursor = null;

        // If resuming, get the saved cursor and load existing content
        if (resume) {
            console.log('[RESUME] Attempting to load saved cursor...');
            const cursorData = await getSyncCursor();
            console.log('[RESUME] Got cursor data:', cursorData);

            if (cursorData && cursorData.cursor) {
                resumeCursor = cursorData.cursor;
                syncState.currentType = `Resuming from item ${cursorData.itemCount}...`;
                console.log('[RESUME] Will resume from cursor:', resumeCursor.substring(0, 50) + '...');

                // Load existing synced content from server
                try {
                    const response = await fetch('http://localhost:3000/api/saved?limit=10000');
                    const data = await response.json();
                    if (data.success && data.data) {
                        existingContent = data.data;
                        console.log('[RESUME] Loaded', existingContent.length, 'existing items from server');
                    }
                } catch (e) {
                    console.log('[RESUME] Could not load existing content:', e.message);
                }
            } else {
                console.log('[RESUME] WARNING: No saved cursor found! Starting fresh instead.');
                syncState.currentType = 'No saved position, starting fresh...';
            }
        }

        const allContent = [...existingContent];

        // Fetch saved posts with "Sync-as-you-go" batches
        syncState.currentType = resume && resumeCursor ? 'Continuing fetch...' : 'Fetching saved posts...';
        syncState.progress = 15;
        console.log('Fetching saved posts (batch mode)...');

        // fetchSavedPosts now takes loginStatus to handle intermediate syncing
        const posts = await fetchSavedPosts(userId, resumeCursor, incremental, loginStatus);

        // Add final posts if any weren't synced in the last batch
        const existingIds = new Set(existingContent.map(i => i.id));
        const newPosts = posts.filter(p => !existingIds.has(p.id));
        allContent.push(...newPosts);
        console.log('Final fetch state:', allContent.length, 'total items');

        syncState.progress = 50;
        syncState.total = allContent.length;

        // Try to fetch reels (may fail if not available)
        syncState.currentType = 'Checking for reels...';
        try {
            const reels = await fetchSavedReels(userId);
            if (reels.length > 0) {
                // Batch sync reels immediately
                await sendToLocalServer(reels, loginStatus);
                await cacheThumbnailsToServer(reels);
                allContent.push(...reels);
            }
            console.log('Fetched', reels.length, 'reels');
        } catch (e) {
            console.log('Could not fetch reels:', e.message);
        }

        syncState.progress = 75;

        // Try to fetch audio
        syncState.currentType = 'Checking for audio...';
        try {
            const audio = await fetchSavedAudio(userId);
            if (audio.length > 0) {
                await sendToLocalServer(audio, loginStatus);
                // Audio covers are usually small/robust, can cache now or later
                allContent.push(...audio);
            }
            console.log('Fetched', audio.length, 'audio tracks');
        } catch (e) {
            console.log('Could not fetch audio:', e.message);
        }

        // Smart Auto-Sync Updated Collections after Sync / Sync New (when not resuming mid-cursor)
        if (!resume) {
            try {
                syncState.progress = 85;
                syncState.currentType = 'Checking updated collections...';
                const [igCols, localRes] = await Promise.all([
                    fetchCollectionsList().catch(() => []),
                    fetch('http://localhost:3000/api/collections').then(r => r.ok ? r.json() : null).catch(() => null)
                ]);
                const localColsList = localRes?.instagramCollections || localRes?.collections || [];
                const localMap = new Map(localColsList.map(c => [String(c.id), c]));

                const changedIds = [];
                for (const igCol of (igCols || [])) {
                    if (!igCol || !igCol.id) continue;
                    const cid = String(igCol.id);
                    if (cid === 'all' || cid === 'audio' || igCol.type === 'ALL_MEDIA_AUTO_COLLECTION' || igCol.type === 'AUDIO_AUTO_COLLECTION') continue;
                    const localCol = localMap.get(cid);
                    const igCount = Number(igCol.count || 0);
                    const localCount = Number(localCol?.count || 0);
                    const coverMissing = Boolean(
                        igCol.coverMediaId &&
                        igCount > 0 &&
                        localCol &&
                        !(Array.isArray(localCol.previewThumbnails) && localCol.previewThumbnails.some(t => String(t).includes(String(igCol.coverMediaId).split('_')[0])))
                    );

                    if (!localCol || igCount > localCount || (igCount > 0 && localCount === 0) || coverMissing) {
                        changedIds.push(cid);
                    }
                }

                if (changedIds.length > 0 && !collectionsSyncState.isRunning) {
                    syncState.currentType = `Syncing ${changedIds.length} updated collection(s)...`;
                    await startCollectionsSync({
                        selectedCollectionIds: changedIds,
                        mode: 'incremental',
                        downloadMedia: prevOptions.downloadMedia
                    }).catch(e => console.warn('Auto collection delta sync notice:', e.message));
                }
            } catch (colSyncErr) {
                console.warn('Auto collection delta check skipped:', colSyncErr.message);
            }
        }

        syncState.progress = 95;
        syncState.currentType = 'Sync complete!';

        // Count by type
        const postCount = allContent.filter(i => i.type === 'post' || i.type === 'carousel').length;
        const reelCount = allContent.filter(i => i.type === 'reel').length;
        const audioCount = allContent.filter(i => i.type === 'audio').length;

        syncState = {
            isRunning: false,
            progress: 100,
            total: allContent.length,
            currentType: 'Complete!',
            error: null,
            options: prevOptions
        };

        return {
            success: true,
            count: allContent.length,
            posts: postCount,
            reels: reelCount,
            audio: audioCount
        };

    } catch (error) {
        console.error('Sync error:', error);
        syncState = {
            isRunning: false,
            progress: 0,
            total: 0,
            currentType: 'Error',
            error: error.message,
            options: prevOptions
        };
        throw error;
    }
}

// Fetch saved posts with resume capability and incremental sync
async function fetchSavedPosts(userId, resumeFromCursor = null, incremental = false, loginStatus = null) {
    const allItems = [];
    const unsentBuffer = [];
    let maxId = resumeFromCursor; // Start from saved cursor if resuming
    let hasMore = true;
    let attempts = 0;
    const maxAttempts = 1500; // Supports up to ~30,000 saved items in a full sync
    const batchSize = 50; // Save cursor progress every N pages
    let consecutiveDuplicates = 0;
    const duplicateThreshold = 12; // Require 12 consecutive existing items before stopping incremental sync

    // Fetch existing keys for fast incremental deduplication
    let existingIds = new Set();
    if (incremental) {
        try {
            syncState.currentType = 'Checking latest sync frontier...';
            const response = await fetch('http://localhost:3000/api/vault-keys');
            const data = await response.json();
            if (data.success && data.baseIds) {
                data.baseIds.forEach(id => existingIds.add(String(id)));
                (data.codes || []).forEach(c => existingIds.add(String(c)));
                console.log(`[INCREMENTAL] Loaded ${existingIds.size} keys from /api/vault-keys`);
            }
        } catch (e) {
            console.log('[INCREMENTAL] Vault keys error:', e.message);
        }
    }

    // If resuming, notify user
    if (resumeFromCursor) {
        syncState.currentType = 'Resuming from last position...';
        console.log('Resuming sync from cursor:', resumeFromCursor);
    }

    while (hasMore && attempts < maxAttempts) {
        try {
            let url = 'https://www.instagram.com/api/v1/feed/saved/posts/';
            if (maxId) {
                url += `?max_id=${maxId}`;
            }

            console.log('Fetching page', attempts + 1, ':', url);

            const response = await fetch(url, {
                headers: {
                    'X-IG-App-ID': '936619743392459',
                    'X-ASBD-ID': '129477',
                    'X-Requested-With': 'XMLHttpRequest',
                    'Accept': '*/*'
                },
                credentials: 'include'
            });

            if (!response.ok) {
                console.log('API response not ok:', response.status);
                // Try GraphQL fallback
                const graphqlItems = await fetchSavedViaGraphQL(userId);
                return [...allItems, ...graphqlItems];
            }

            const data = await response.json();
            console.log('Got response with', data.items?.length || 0, 'items');

            if (data.items && data.items.length > 0) {
                const processed = data.items.map(item => processMediaItem(item));

                // If incremental mode, check for duplicates and stop early after hitting frontier
                let pageItemsToSync = [];
                if (incremental && existingIds.size > 0) {
                    let hitFrontier = false;
                    const newItems = [];
                    for (const item of processed) {
                        const rawId = String(item.id || '').split('_')[0];
                        const code = item.code || item.instagramId || '';
                        const isExisting = existingIds.has(String(item.id)) ||
                                           (rawId && existingIds.has(rawId)) ||
                                           (code && existingIds.has(code));
                        if (!isExisting) {
                            newItems.push(item);
                            consecutiveDuplicates = 0;
                        } else {
                            consecutiveDuplicates++;
                            if (consecutiveDuplicates >= duplicateThreshold) {
                                hitFrontier = true;
                                break;
                            }
                        }
                    }

                    if (newItems.length > 0) {
                        allItems.push(...newItems);
                        pageItemsToSync = newItems;
                        console.log(`[INCREMENTAL] Page ${attempts + 1}: ${newItems.length} new items collected`);
                    }

                    if (hitFrontier) {
                        console.log(`[INCREMENTAL] Stopping - reached sync frontier (${consecutiveDuplicates} consecutive items already in vault)`);
                        syncState.currentType = `Frontier reached: Found ${allItems.length} new items. Older items already synced.`;
                        hasMore = false;
                    }
                } else {
                    allItems.push(...processed);
                    pageItemsToSync = processed;
                }

                // Buffer & flush EVERY page cleanly so no odd-numbered page is ever dropped
                if (pageItemsToSync.length > 0) {
                    unsentBuffer.push(...pageItemsToSync);
                }
                if (unsentBuffer.length > 0) {
                    const batchToSync = [...unsentBuffer];
                    console.log(`📦 Pre-syncing batch of ${batchToSync.length} items to server (page ${attempts + 1})...`);
                    try {
                        await sendToLocalServer(batchToSync, loginStatus || { userId, username: 'User' });
                        unsentBuffer.length = 0;
                        if (syncState.options.downloadMedia !== false) {
                            cacheThumbnailsToServer(batchToSync).catch(e => console.log('Background cache error:', e.message));
                        }
                    } catch (e) {
                        console.log('Intermediate batch sync failed, will retry on next page/end:', e.message);
                    }
                }

                syncState.total = allItems.length;
                syncState.progress = Math.min(45, 15 + Math.floor(attempts / 3));
                syncState.currentType = incremental
                    ? `Fetching posts... (${allItems.length} new, page ${attempts + 1})`
                    : `Fetching posts... (${allItems.length} found, page ${attempts + 1})`;
            }

            if (hasMore) {
                hasMore = data.more_available === true;
            }
            maxId = data.next_max_id;
            attempts++;

            // Save cursor periodically so we can resume if interrupted
            if (attempts % batchSize === 0 && maxId) {
                await saveSyncCursor(maxId, allItems.length);
                console.log(`Saved progress: ${allItems.length} items, cursor: ${maxId}`);
            }

            // Rate limiting - slightly longer delay to avoid blocks
            if (hasMore) {
                await sleep(1000);
            }

        } catch (error) {
            console.error('Error fetching page:', error);
            syncState.currentType = `Error on page ${attempts + 1}, stopping...`;
            // Save cursor before stopping so we can resume
            if (maxId) {
                await saveSyncCursor(maxId, allItems.length);
            }
            break;
        }
    }

    // Final safety flush if any buffered items failed a transient intermediate send
    if (unsentBuffer.length > 0) {
        try {
            await sendToLocalServer([...unsentBuffer], loginStatus || { userId, username: 'User' });
            if (syncState.options.downloadMedia !== false) {
                cacheThumbnailsToServer([...unsentBuffer]).catch(() => {});
            }
            unsentBuffer.length = 0;
        } catch (flushErr) {
            console.error('Final saved posts flush failed:', flushErr.message);
        }
    }

    // Save final cursor for future continuation
    if (maxId && hasMore) {
        await saveSyncCursor(maxId, allItems.length);
        syncState.currentType = `Fetched ${allItems.length} items. More available - use "Continue Sync" later.`;
    } else {
        // Clear cursor if we're done
        await chrome.storage.local.remove(['syncCursor', 'syncProgress']);
    }

    return allItems;
}

// Save sync cursor for resumability
async function saveSyncCursor(cursor, itemCount) {
    await chrome.storage.local.set({
        syncCursor: cursor,
        syncProgress: itemCount,
        syncTimestamp: Date.now()
    });
}

// Get saved sync cursor
async function getSyncCursor() {
    const data = await chrome.storage.local.get(['syncCursor', 'syncProgress', 'syncTimestamp']);
    if (data.syncCursor) {
        return {
            cursor: data.syncCursor,
            itemCount: data.syncProgress || 0,
            timestamp: data.syncTimestamp
        };
    }
    return null;
}

// Fallback to GraphQL API
async function fetchSavedViaGraphQL(userId) {
    const allItems = [];
    let cursor = null;
    let hasMore = true;
    let attempts = 0;

    while (hasMore && attempts < 100) {
        try {
            const variables = {
                id: userId,
                first: 50
            };
            if (cursor) {
                variables.after = cursor;
            }

            const queryHash = '2ce1d673055b99c320f5a4f1520f8aed';
            const url = `https://www.instagram.com/graphql/query/?query_hash=${queryHash}&variables=${encodeURIComponent(JSON.stringify(variables))}`;

            const response = await fetch(url, {
                headers: {
                    'X-IG-App-ID': '936619743392459',
                    'X-Requested-With': 'XMLHttpRequest'
                },
                credentials: 'include'
            });

            if (!response.ok) {
                console.log('GraphQL not available');
                break;
            }

            const data = await response.json();
            const savedMedia = data?.data?.user?.edge_saved_media;

            if (savedMedia?.edges) {
                const items = savedMedia.edges.map(edge => processGraphQLItem(edge.node));
                allItems.push(...items);

                hasMore = savedMedia.page_info?.has_next_page || false;
                cursor = savedMedia.page_info?.end_cursor;
            } else {
                hasMore = false;
            }

            attempts++;
            if (hasMore) await sleep(800);

        } catch (error) {
            console.error('GraphQL error:', error);
            break;
        }
    }

    return allItems;
}

// Fetch saved reels
async function fetchSavedReels(userId) {
    try {
        const response = await fetch('https://www.instagram.com/api/v1/feed/saved/reels/', {
            headers: {
                'X-IG-App-ID': '936619743392459',
                'X-Requested-With': 'XMLHttpRequest'
            },
            credentials: 'include'
        });

        if (!response.ok) return [];

        const data = await response.json();
        if (data.items) {
            return data.items.map(item => ({
                ...processMediaItem(item),
                type: 'reel'
            }));
        }
        return [];
    } catch {
        return [];
    }
}

// Fetch saved audio
async function fetchSavedAudio(userId) {
    try {
        const response = await fetch('https://www.instagram.com/api/v1/music/saved_music/', {
            headers: {
                'X-IG-App-ID': '936619743392459',
                'X-Requested-With': 'XMLHttpRequest'
            },
            credentials: 'include'
        });

        if (!response.ok) return [];

        const data = await response.json();
        if (data.items) {
            return data.items.map(item => ({
                id: item.audio_asset_id || item.id || Math.random().toString(36).substr(2, 9),
                type: 'audio',
                audioTitle: item.title || 'Unknown Track',
                audioArtist: item.subtitle || item.artist_name || 'Unknown Artist',
                thumbnailUrl: item.cover_artwork_uri || item.thumbnail_url,
                duration: item.duration_in_ms ? Math.floor(item.duration_in_ms / 1000) : 0,
                savedAt: new Date().toISOString(),
                mediaUrl: item.progressive_download_url || ''
            }));
        }
        return [];
    } catch {
        return [];
    }
}

// Process media item from Instagram API
function processMediaItem(item) {
    const media = item.media || item;

    // Extract carousel media if present
    let carouselMedia = null;
    if (media.carousel_media && media.carousel_media.length > 0) {
        carouselMedia = media.carousel_media.map((cm, index) => ({
            index: index,
            isVideo: cm.media_type === 2 || !!cm.video_versions,
            imageUrl: cm.image_versions2?.candidates?.[0]?.url || '',
            videoUrl: cm.video_versions?.[0]?.url || '',
            thumbnailUrl: cm.image_versions2?.candidates?.[0]?.url || '',
            // Audio from carousel item
            hasAudio: !!(cm.audio || cm.clips_metadata?.audio_type)
        }));
    }

    // Extract audio info from post (music clips, original audio, etc.)
    let audioInfo = null;
    const musicMetadata = media.music_metadata || media.clips_metadata?.music_info;
    const audioClip = media.audio || media.clips_metadata?.original_sound_info;

    if (musicMetadata) {
        const musicAsset = musicMetadata.music_asset_info || musicMetadata;
        audioInfo = {
            title: musicAsset.title || musicAsset.display_title || 'Unknown',
            artist: musicAsset.display_artist || musicAsset.ig_username || 'Unknown Artist',
            audioId: musicAsset.audio_cluster_id || musicAsset.audio_asset_id || '',
            coverUrl: musicAsset.cover_artwork_uri || musicAsset.cover_artwork_thumbnail_uri || ''
        };
    } else if (audioClip) {
        audioInfo = {
            title: audioClip.audio_title || 'Original Audio',
            artist: audioClip.ig_artist?.username || media.user?.username || 'Unknown',
            audioId: audioClip.audio_asset_id || '',
            coverUrl: audioClip.cover_artwork_thumbnail_uri || ''
        };
    }

    // Extract views from multiple possible fields
    const viewCount = media.play_count ||
        media.view_count ||
        media.video_view_count ||
        media.ig_play_count ||
        media.view_count ||
        media.clips_metadata?.play_count ||
        0;

    const { coauthors, taggedUsers } = extractCoauthorsAndTagsFromMedia(media, media.user?.username);

    return {
        id: String(media.pk || media.id || Math.random().toString(36).substr(2, 9)),
        instagramId: media.code || media.shortcode || '',
        type: detectMediaType(media),
        username: media.user?.username || 'unknown',
        userProfilePic: media.user?.profile_pic_url || '',
        userId: media.user?.pk || media.user?.id || '',
        caption: media.caption?.text || '',
        hashtags: extractHashtags(media.caption?.text || ''),
        likes: media.like_count || 0,
        comments: media.comment_count || 0,
        mediaUrl: getMediaUrl(media),
        thumbnailUrl: getThumbnailUrl(media),
        duration: media.video_duration || 0,
        views: viewCount,
        savedAt: new Date().toISOString(),
        postedAt: media.taken_at ? new Date(media.taken_at * 1000).toISOString() : new Date().toISOString(),
        carouselMedia: carouselMedia,
        carouselCount: carouselMedia ? carouselMedia.length : 0,
        // Audio info for posts and reels
        audioInfo: audioInfo,
        hasAudio: !!audioInfo,
        coauthors,
        taggedUsers
    };
}

function extractCoauthorsAndTagsFromMedia(media, primaryUsername = '') {
    const primaryLower = String(primaryUsername || media?.user?.username || media?.owner?.username || '').trim().toLowerCase();
    const coauthorMap = new Map();
    const taggedMap = new Map();

    const addUser = (targetMap, uObj) => {
        if (!uObj || typeof uObj !== 'object') return;
        const uname = String(uObj.username || '').trim();
        if (!uname) return;
        const lower = uname.toLowerCase();
        if (lower === primaryLower) return;
        if (!targetMap.has(lower)) {
            targetMap.set(lower, {
                username: uname,
                fullName: uObj.full_name || uObj.fullName || uname,
                userId: String(uObj.pk || uObj.id || uObj.userId || ''),
                avatarUrl: uObj.profile_pic_url || uObj.avatarUrl || '',
                isVerified: Boolean(uObj.is_verified || uObj.isVerified)
            });
        }
    };

    if (Array.isArray(media?.coauthor_producers)) {
        media.coauthor_producers.forEach(u => addUser(coauthorMap, u));
    }
    if (Array.isArray(media?.invited_coauthor_producers)) {
        media.invited_coauthor_producers.forEach(u => addUser(coauthorMap, u));
    }
    if (Array.isArray(media?.usertags?.in)) {
        media.usertags.in.forEach(entry => {
            const u = entry?.user;
            if (!u?.username) return;
            const lower = String(u.username).trim().toLowerCase();
            if (!coauthorMap.has(lower)) addUser(taggedMap, u);
        });
    }
    if (Array.isArray(media?.edge_media_to_tagged_user?.edges)) {
        media.edge_media_to_tagged_user.edges.forEach(edge => {
            const u = edge?.node?.user;
            if (!u?.username) return;
            const lower = String(u.username).trim().toLowerCase();
            if (!coauthorMap.has(lower)) addUser(taggedMap, u);
        });
    }

    return {
        coauthors: Array.from(coauthorMap.values()),
        taggedUsers: Array.from(taggedMap.values())
    };
}

// Process GraphQL item
function processGraphQLItem(node) {
    const { coauthors, taggedUsers } = extractCoauthorsAndTagsFromMedia(node, node.owner?.username);
    return {
        id: node.id,
        instagramId: node.shortcode || '',
        type: node.is_video ? 'reel' : 'post',
        username: node.owner?.username || 'unknown',
        userProfilePic: node.owner?.profile_pic_url || '',
        userId: node.owner?.id || '',
        caption: node.edge_media_to_caption?.edges?.[0]?.node?.text || '',
        hashtags: extractHashtags(node.edge_media_to_caption?.edges?.[0]?.node?.text || ''),
        likes: node.edge_liked_by?.count || node.edge_media_preview_like?.count || 0,
        comments: node.edge_media_to_comment?.count || 0,
        mediaUrl: node.is_video ? node.video_url : node.display_url,
        thumbnailUrl: node.thumbnail_src || node.display_url,
        duration: node.video_duration || 0,
        views: node.video_view_count || 0,
        savedAt: new Date().toISOString(),
        postedAt: node.taken_at_timestamp ? new Date(node.taken_at_timestamp * 1000).toISOString() : new Date().toISOString(),
        coauthors,
        taggedUsers
    };
}

function getMediaUrl(media) {
    if (media.carousel_media) {
        return media.carousel_media[0]?.image_versions2?.candidates?.[0]?.url ||
            media.carousel_media[0]?.video_versions?.[0]?.url || '';
    }
    if (media.video_versions) {
        return media.video_versions[0]?.url || '';
    }
    if (media.image_versions2) {
        return media.image_versions2.candidates?.[0]?.url || '';
    }
    return '';
}

function getThumbnailUrl(media) {
    if (media.image_versions2) {
        return media.image_versions2.candidates?.[0]?.url || '';
    }
    if (media.carousel_media) {
        return media.carousel_media[0]?.image_versions2?.candidates?.[0]?.url || '';
    }
    return '';
}

function detectMediaType(media) {
    if (media.product_type === 'clips' || media.product_type === 'reels') {
        return 'reel';
    }
    if (media.media_type === 2 || media.is_video) {
        return 'reel';
    }
    return 'post';
}

function extractHashtags(text) {
    if (!text) return [];
    const regex = /#[\w\u0590-\u05ff\u0600-\u06ff]+/g;
    return text.match(regex) || [];
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// Send data to local server
async function sendToLocalServer(content, loginStatus) {
    try {
        const response = await fetch('http://localhost:3000/api/sync', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                userId: loginStatus.userId,
                username: loginStatus.username,
                fullName: loginStatus.fullName,
                profilePic: loginStatus.profilePic,
                content: content,
                syncedAt: new Date().toISOString()
            })
        });

        if (!response.ok) {
            const text = await response.text();
            throw new Error(`Server error: ${text}`);
        }

        return await response.json();
    } catch (error) {
        console.log('Server not available:', error.message);
        // Store locally as backup
        await chrome.storage.local.set({
            savedContent: content,
            lastSync: new Date().toISOString(),
            user: loginStatus
        });
        throw new Error('Local vault server not running. Please make sure the server is started.');
    }
}

// Cache thumbnails through the extension (has Instagram cookies)
// Downloads images using the browser's authenticated session, converts to base64,
// and sends to the local server for persistent storage

// Helper: convert blob to base64 string (chunked to avoid stack overflow on large images)
async function blobToBase64(blob) {
    const arrayBuffer = await blob.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    let binary = '';
    const chunkSize = 32768;
    for (let c = 0; c < bytes.length; c += chunkSize) {
        binary += String.fromCharCode.apply(null, bytes.subarray(c, c + chunkSize));
    }
    return btoa(binary);
}

async function cacheThumbnailsToServer(content) {
    // Check which thumbnails are already cached to avoid duplicate work
    let alreadyCachedStats = null;
    try {
        const statsResp = await fetch('http://localhost:3000/api/cache-stats');
        if (statsResp.ok) {
            alreadyCachedStats = await statsResp.json();
            console.log(`Server already has ${alreadyCachedStats.stats?.cachedCount || 0} thumbnails cached.`);
        }
    } catch (e) { }

    // Filter items that have thumbnail URLs
    const itemsToCache = content.filter(item => {
        const url = item.thumbnailUrl || item.mediaUrl;
        return url && item.id;
    });

    if (itemsToCache.length === 0) return;

    console.log(`ðŸ“¸ Starting background caching of ${itemsToCache.length} thumbnails...`);
    let cached = 0, failed = 0, skipped = 0;
    const batchSize = 3; // Smaller batch size to prevent Instagram rate-limiting

    for (let i = 0; i < itemsToCache.length; i += batchSize) {
        const batch = itemsToCache.slice(i, i + batchSize);

        // Update progress on service worker console
        if (i % 30 === 0 && i !== 0) {
            console.log(`ðŸ“¸ Caching Progress: ${cached} cached, ${failed} failed, ${skipped} skipped (${i}/${itemsToCache.length})`);
        }

        await Promise.allSettled(batch.map(async (item) => {
            try {
                // Check if already cached on server via HEAD request
                const checkResp = await fetch(`http://localhost:3000/api/thumbnails/${item.id}`, { method: 'HEAD' });
                if (checkResp.ok) {
                    skipped++;
                } else {
                    const url = item.thumbnailUrl || item.mediaUrl;
                    // Attempt to download the image directly (avoids parsing HTML if it's an image link)
                    const response = await fetch(url);
                    
                    // Verify that what we got back is actually an image, not a login redirect page
                    const contentType = response.headers.get("content-type");
                    if (!response.ok || !contentType || !contentType.includes("image")) {
                        failed++;
                        return; // Probably rate-limited or redirected
                    }

                    const blob = await response.blob();
                    const base64 = await blobToBase64(blob);

                    // Send base64 to local Node server
                    const saveResp = await fetch('http://localhost:3000/api/cache-thumbnail-data', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ id: item.id, imageData: base64 })
                    });

                    if (saveResp.ok) {
                        cached++;
                    } else {
                        failed++;
                    }
                }

                // Also deeply cache carousel images per-slide (using _c{index} keys)
                if (item.carouselMedia && item.carouselMedia.length > 1) {
                    for (let ci = 0; ci < item.carouselMedia.length; ci++) {
                        const cm = item.carouselMedia[ci];
                        const carouselCacheId = `${item.id}_c${ci}`;
                        const cmUrl = cm.imageUrl || cm.thumbnailUrl;
                        if (!cmUrl) continue;

                        try {
                            const cmCheck = await fetch(`http://localhost:3000/api/thumbnails/${carouselCacheId}`, { method: 'HEAD' });
                            if (cmCheck.ok) continue; // Already cached
                            
                            const cmResp = await fetch(cmUrl);
                            const cmType = cmResp.headers.get("content-type");
                            if (cmResp.ok && cmType && cmType.includes("image")) {
                                const cmBlob = await cmResp.blob();
                                const cmBase64 = await blobToBase64(cmBlob);
                                await fetch('http://localhost:3000/api/cache-thumbnail-data', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ id: carouselCacheId, imageData: cmBase64 })
                                });
                            }
                        } catch (e) { }
                    }
                }
            } catch (e) {
                failed++;
            }
        }));

        // Backoff slightly between internal batches to avoid triggering Instagram's scraper defenses
        await sleep(150);
    }

    console.log(`ðŸ“¸ Thumbnail background caching complete: ${cached} cached, ${failed} failed, ${skipped} already cached`);
}


// Shortcode <-> 64-bit BigInt ID Bi-directional Converter
const B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function shortcodeToId(shortcode) {
    if (!shortcode || typeof shortcode !== 'string') return null;
    let id = 0n;
    for (let i = 0; i < shortcode.length; i++) {
        const char = shortcode[i];
        const index = B64_ALPHABET.indexOf(char);
        if (index === -1) return null;
        id = id * 64n + BigInt(index);
    }
    return id.toString();
}

function idToShortcode(idStr) {
    try {
        if (!idStr) return null;
        const clean = String(idStr).split('_')[0];
        if (!/^\d+$/.test(clean)) return null;
        let id = BigInt(clean);
        let shortcode = '';
        while (id > 0n) {
            const rem = Number(id % 64n);
            shortcode = B64_ALPHABET[rem] + shortcode;
            id = id / 64n;
        }
        return shortcode.length >= 8 ? shortcode : null;
    } catch (e) {
        return null;
    }
}

function saveFreshVideoUrlToServer(id, shortcode, videoUrl) {
    if (!videoUrl) return;
    fetch('http://localhost:3000/api/update-video-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, shortcode, videoUrl })
    }).then(r => r.json()).then(data => {
        console.log('⚡ Server saved fresh video URL:', data);
    }).catch(err => {
        console.warn('Could not post updated video URL to server:', err.message);
    });
}

// ===================================
// On-Demand Video Refresh (Rock-Solid Candidate Resolution)
// ===================================
async function refreshVideoUrl(instagramId, mediaId) {
    console.log('?? Refreshing video URL for:', instagramId, 'mediaId:', mediaId);

    // Sync cookies to local server in background
    syncCookiesToServer().catch(() => {});

    // Build ordered list of candidate media IDs
    const candidateIds = [];

    // 1. If instagramId is a shortcode, calculate exact 64-bit integer ID
    if (instagramId && !/^\d+$/.test(instagramId)) {
        const computedId = shortcodeToId(instagramId);
        if (computedId) candidateIds.push(computedId);
    }

    // 2. Direct mediaId provided
    if (mediaId) {
        const cleanMediaId = String(mediaId).split('_')[0];
        if (!candidateIds.includes(cleanMediaId)) candidateIds.push(cleanMediaId);
    }

    // 3. If instagramId is numeric
    if (instagramId && /^\d+$/.test(instagramId)) {
        const cleanIgId = String(instagramId).split('_')[0];
        if (!candidateIds.includes(cleanIgId)) candidateIds.push(cleanIgId);
    }

    const shortcode = (instagramId && !/^\d+$/.test(instagramId)) 
        ? instagramId 
        : (idToShortcode(mediaId) || instagramId);

    const csrfCookie = await chrome.cookies.get({ url: 'https://www.instagram.com', name: 'csrftoken' }).catch(() => null);

    const igHeaders = {
        'X-IG-App-ID': '936619743392459',
        'X-ASBD-ID': '129477',
        'X-Requested-With': 'XMLHttpRequest',
        'X-IG-WWW-Claim': '0',
        'Accept': '*/*'
    };
    if (csrfCookie && csrfCookie.value) {
        igHeaders['X-CSRFToken'] = csrfCookie.value;
    }

    const onFreshFound = (vUrl, cidUsed) => {
        const targetId = mediaId || cidUsed || shortcode;
        saveFreshVideoUrlToServer(targetId, shortcode, vUrl);
        // Automatically download and permanently cache video to disk in background
        cacheRefreshedMediaToServer(targetId, { success: true, mediaUrl: vUrl }).catch(e => {
            console.warn('Background auto-cache error:', e.message);
        });
        return { success: true, videoUrl: vUrl };
    };

    // Strategy A: Query Instagram Mobile/Web Media Info API with each candidate ID
    for (const cid of candidateIds) {
        try {
            console.log('Querying Instagram media info for ID:', cid);
            const response = await fetch(`https://www.instagram.com/api/v1/media/${cid}/info/`, {
                headers: igHeaders,
                credentials: 'include'
            });

            if (response.ok) {
                const contentType = response.headers.get("content-type");
                if (contentType && contentType.includes("application/json")) {
                    const data = await response.json();
                    const item = data.items?.[0];
                    if (item) {
                        const videoUrl = item.video_versions?.[0]?.url ||
                            item.clips_info?.clips?.[0]?.clip?.video_versions?.[0]?.url ||
                            item.carousel_media?.find(m => m.video_versions?.length)?.video_versions?.[0]?.url;
                        if (videoUrl) {
                            console.log('? Got fresh video URL via candidate ID:', cid);
                            return onFreshFound(videoUrl, cid);
                        }
                    }
                }
            }
        } catch (e) {
            console.log('Strategy A error for ID ' + cid + ':', e.message);
        }
    }

    // Strategy B: Query Reel / Post endpoint with ?__a=1&__d=dis
    if (shortcode) {
        const urlsToTry = [
            `https://www.instagram.com/reel/${shortcode}/?__a=1&__d=dis`,
            `https://www.instagram.com/p/${shortcode}/?__a=1&__d=dis`
        ];
        for (const targetUrl of urlsToTry) {
            try {
                console.log('Trying direct JSON endpoint:', targetUrl);
                const rResp = await fetch(targetUrl, {
                    headers: igHeaders,
                    credentials: 'include'
                });
                if (rResp.ok) {
                    const contentType = rResp.headers.get("content-type");
                    if (contentType && contentType.includes("application/json")) {
                        const rData = await rResp.json();
                        const item = rData.items?.[0] || rData.graphql?.shortcode_media;
                        const vUrl = item?.video_versions?.[0]?.url ||
                            item?.clips_info?.clips?.[0]?.clip?.video_versions?.[0]?.url ||
                            item?.video_url;
                        if (vUrl) {
                            console.log('? Got fresh video URL via direct JSON endpoint');
                            return onFreshFound(vUrl, shortcode);
                        }
                    }
                }
            } catch (e) {
                console.log('Strategy B error:', e.message);
            }
        }
    }

    // Strategy C: GraphQL doc query
    if (shortcode) {
        try {
            const gqlUrl = `https://www.instagram.com/graphql/query/?doc_id=8845758582119845&variables=${encodeURIComponent(JSON.stringify({ shortcode }))}`;
            const gqlResp = await fetch(gqlUrl, { headers: igHeaders, credentials: 'include' });
            if (gqlResp.ok) {
                const contentType = gqlResp.headers.get("content-type");
                if (contentType && contentType.includes("application/json")) {
                    const gqlData = await gqlResp.json();
                    const media = gqlData?.data?.xdt_shortcode_media || gqlData?.data?.shortcode_media;
                    const vUrl = media?.video_url || media?.video_versions?.[0]?.url;
                    if (vUrl) {
                        console.log('? Got fresh video URL via GraphQL query');
                        return onFreshFound(vUrl, shortcode);
                    }
                }
            }
        } catch (e) {
            console.log('Strategy C error:', e.message);
        }
    }

    // Strategy D: Page Scrape fallback
    if (shortcode) {
        try {
            const pageResponse = await fetch(`https://www.instagram.com/p/${shortcode}/`, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
                },
                credentials: 'include'
            });

            if (pageResponse.ok) {
                const html = await pageResponse.text();
                const videoMatch = html.match(/"video_url":"([^"]+)"/);
                if (videoMatch) {
                    const videoUrl = videoMatch[1].replace(/\\u0026/g, '&');
                    console.log('? Got fresh video URL via page scrape');
                    return onFreshFound(videoUrl, shortcode);
                }
            }
        } catch (e) {
            console.log('Strategy D error:', e.message);
        }
    }

    throw new Error('Could not fetch fresh video URL from Instagram.');
}

// ===================================
// On-Demand Thumbnail/Image Refresh
// ===================================
async function refreshThumbnailUrl(instagramId, mediaId) {
    console.log('🔄 Refreshing thumbnail URL for:', instagramId, 'mediaId:', mediaId);

    const candidateIds = [];
    if (instagramId && !/^\d+$/.test(instagramId)) {
        const computedId = shortcodeToId(instagramId);
        if (computedId) candidateIds.push(computedId);
    }
    if (mediaId) {
        const cleanMediaId = String(mediaId).split('_')[0];
        if (!candidateIds.includes(cleanMediaId)) candidateIds.push(cleanMediaId);
    }
    if (instagramId && /^\d+$/.test(instagramId)) {
        const cleanIgId = String(instagramId).split('_')[0];
        if (!candidateIds.includes(cleanIgId)) candidateIds.push(cleanIgId);
    }

    const shortcode = (instagramId && !/^\d+$/.test(instagramId)) 
        ? instagramId 
        : (idToShortcode(mediaId) || instagramId);

    const csrfCookie = await chrome.cookies.get({ url: 'https://www.instagram.com', name: 'csrftoken' }).catch(() => null);
    const igHeaders = {
        'X-IG-App-ID': '936619743392459',
        'X-ASBD-ID': '129477',
        'X-Requested-With': 'XMLHttpRequest',
        'X-IG-WWW-Claim': '0',
        'Accept': '*/*'
    };
    if (csrfCookie && csrfCookie.value) {
        igHeaders['X-CSRFToken'] = csrfCookie.value;
    }

    const extractDashBaseUrl = (dashXml) => {
        if (!dashXml || typeof dashXml !== 'string') return null;
        try {
            const matches = [...dashXml.matchAll(/<BaseURL[^>]*>([^<]+)<\/BaseURL>/gi)];
            for (const m of matches) {
                const u = (m[1] || '').replace(/&amp;/g, '&').replace(/\\u0026/g, '&').trim();
                if (u.startsWith('http') && !u.includes('mp4a')) return u;
            }
            if (matches[0]?.[1]) return matches[0][1].replace(/&amp;/g, '&').replace(/\\u0026/g, '&').trim();
        } catch (e) {}
        return null;
    };

    for (const cid of candidateIds) {
        try {
            const response = await fetch(`https://www.instagram.com/api/v1/media/${cid}/info/`, {
                headers: igHeaders,
                credentials: 'include'
            });

            if (response.ok) {
                const contentType = response.headers.get("content-type");
                if (contentType && contentType.includes("application/json")) {
                    const data = await response.json();
                    const media = data.items?.[0];
                    if (media) {
                        const is18PlusRecovered = Boolean(
                            media.sharing_friction_info?.should_have_sharing_friction ||
                            media.media_overlay_info ||
                            media.sensitivity_friction_info ||
                            media.is_sensitive_content
                        );
                        const dashVideoUrl = extractDashBaseUrl(
                            media.video_dash_manifest ||
                            media.clips_metadata?.original_sound_info?.dash_manifest
                        );
                        const thumbnailUrl = media.image_versions2?.candidates?.[0]?.url ||
                            media.carousel_media?.[0]?.image_versions2?.candidates?.[0]?.url;
                        const isVideo = media.media_type === 2 || Boolean(media.video_versions?.length || dashVideoUrl);
                        const videoUrl = media.video_versions?.[0]?.url ||
                            media.clips_info?.clips?.[0]?.clip?.video_versions?.[0]?.url ||
                            dashVideoUrl ||
                            null;
                        const mediaUrl = isVideo ? (videoUrl || thumbnailUrl) : thumbnailUrl;
                        let carouselUrls = null;
                        if (Array.isArray(media.carousel_media) && media.carousel_media.length > 0) {
                            carouselUrls = media.carousel_media.map((cm, idx) => {
                                const cmDash = extractDashBaseUrl(cm.video_dash_manifest);
                                const cmVid = cm.video_versions?.[0]?.url || cmDash || null;
                                const cmImg = cm.image_versions2?.candidates?.[0]?.url || '';
                                return {
                                    id: cm.id || `${mediaId || cid}_c${idx}`,
                                    imageUrl: cmImg,
                                    thumbnailUrl: cmImg,
                                    isVideo: Boolean(cm.media_type === 2 || cmVid),
                                    videoUrl: cmVid
                                };
                            });
                        }
                        if (thumbnailUrl || videoUrl || (carouselUrls && carouselUrls.length > 0)) {
                            console.log('✅ Got fresh media URL via candidate ID:', cid);
                            // Also persist carousel slides + attributes to local server immediately
                            fetch('http://localhost:3000/api/update-carousel-slides', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                    id: mediaId || cid,
                                    shortcode,
                                    slides: carouselUrls || [],
                                    videoUrl,
                                    thumbnailUrl,
                                    likes: media.like_count ?? null,
                                    comments: media.comment_count ?? null,
                                    views: media.play_count ?? media.view_count ?? null,
                                    caption: media.caption?.text || null,
                                    is18PlusRecovered
                                })
                            }).catch(() => {});
                            return { success: true, thumbnailUrl, mediaUrl, videoUrl, carouselUrls, is18PlusRecovered };
                        }
                    }
                }
            }
        } catch (e) {
            console.log('Thumbnail query error for ID ' + cid + ':', e.message);
        }
    }

    // GraphQL Sidecar / 18+ Fallback
    if (shortcode) {
        try {
            const gqlUrl = `https://www.instagram.com/graphql/query/?doc_id=8845758582119845&variables=${encodeURIComponent(JSON.stringify({ shortcode }))}`;
            const gqlResp = await fetch(gqlUrl, { headers: igHeaders, credentials: 'include' });
            if (gqlResp.ok) {
                const gqlData = await gqlResp.json();
                const mNode = gqlData?.data?.xdt_shortcode_media || gqlData?.data?.shortcode_media;
                if (mNode) {
                    const dashVid = extractDashBaseUrl(mNode.dash_info?.video_dash_manifest);
                    const videoUrl = mNode.video_url || mNode.video_versions?.[0]?.url || dashVid || null;
                    const thumbnailUrl = mNode.display_url || mNode.thumbnail_src || null;
                    let carouselUrls = null;
                    if (Array.isArray(mNode.edge_sidecar_to_children?.edges) && mNode.edge_sidecar_to_children.edges.length > 0) {
                        carouselUrls = mNode.edge_sidecar_to_children.edges.map((edge, idx) => {
                            const n = edge?.node || {};
                            const cVid = n.video_url || extractDashBaseUrl(n.dash_info?.video_dash_manifest) || null;
                            const cImg = n.display_url || n.thumbnail_src || '';
                            return {
                                id: n.id || `${mediaId || shortcode}_c${idx}`,
                                imageUrl: cImg,
                                thumbnailUrl: cImg,
                                isVideo: Boolean(n.is_video || cVid),
                                videoUrl: cVid
                            };
                        });
                    }
                    if (thumbnailUrl || videoUrl || (carouselUrls && carouselUrls.length > 0)) {
                        fetch('http://localhost:3000/api/update-carousel-slides', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                id: mediaId || shortcode,
                                shortcode,
                                slides: carouselUrls || [],
                                videoUrl,
                                thumbnailUrl,
                                is18PlusRecovered: true
                            })
                        }).catch(() => {});
                        return {
                            success: true,
                            thumbnailUrl,
                            mediaUrl: videoUrl || thumbnailUrl,
                            videoUrl,
                            carouselUrls,
                            is18PlusRecovered: true
                        };
                    }
                }
            }
        } catch (e) {}
    }

    // Page Scrape Fallback
    if (shortcode) {
        try {
            const pageResponse = await fetch(`https://www.instagram.com/p/${shortcode}/`, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                    'Accept': 'text/html,application/xhtml+xml'
                },
                credentials: 'include'
            });

            if (pageResponse.ok) {
                const html = await pageResponse.text();
                const imgMatch = html.match(/"display_url":"([^"]+)"/);
                if (imgMatch) {
                    const thumbnailUrl = imgMatch[1].replace(/\\u0026/g, '&');
                    return { success: true, thumbnailUrl, mediaUrl: thumbnailUrl };
                }
                const ogMatch = html.match(/<meta property="og:image" content="([^"]+)"/);
                if (ogMatch) {
                    const thumbnailUrl = ogMatch[1].replace(/&amp;/g, '&');
                    return { success: true, thumbnailUrl, mediaUrl: thumbnailUrl };
                }
            }
        } catch (e) {}
    }

    throw new Error('Could not fetch fresh image URL from Instagram.');
}

// Cache a single refreshed item's media to the server immediately
async function cacheRefreshedMediaToServer(itemId, result) {
    try {
        // 1. Cache the thumbnail image
        if (result.thumbnailUrl) {
            try {
                const resp = await fetch(result.thumbnailUrl);
                if (resp.ok) {
                    const blob = await resp.blob();
                    const base64 = await blobToBase64(blob);
                    await fetch('http://localhost:3000/api/cache-thumbnail-data', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ id: itemId, imageData: base64 })
                    });
                    console.log(`âœ… Permanently cached thumbnail for ${itemId}`);
                }
            } catch (e) { console.warn('Thumbnail cache failed:', e.message); }
        }

        // 2. Cache the main video (if this is a reel/video)
        // Key fix: we download it HERE in the extension (while authenticated) and push to server
        if (result.mediaUrl && result.mediaUrl !== result.thumbnailUrl) {
            try {
                // Check if already cached
                const checkResp = await fetch(`http://localhost:3000/api/check-video-cached?id=${itemId}`);
                const checkData = await checkResp.json();
                if (!checkData.cached) {
                    console.log(`ðŸ“¥ Downloading video for ${itemId} while authenticated...`);
                    const videoResp = await fetch(result.mediaUrl, {
                        headers: { 'Referer': 'https://www.instagram.com/' },
                        credentials: 'include'
                    });
                    if (videoResp.ok) {
                        const videoBlob = await videoResp.blob();
                        if (videoBlob.size > 1000) {
                            const videoBase64 = await blobToBase64(videoBlob);
                            const saveResp = await fetch('http://localhost:3000/api/cache-video-data', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ id: itemId, videoData: videoBase64 })
                            });
                            if (saveResp.ok) {
                                console.log(`âœ… Permanently cached video for ${itemId} (${(videoBlob.size / 1024 / 1024).toFixed(1)} MB)`);
                            }
                        }
                    } else {
                        console.warn(`âŒ Could not download video for ${itemId}: HTTP ${videoResp.status}`);
                    }
                } else {
                    console.log(`â­ Video already cached for ${itemId}`);
                }
            } catch (e) { console.warn('Video cache failed:', e.message); }
        }

        // 3. Cache carousel images and videos
        if (result.carouselUrls && result.carouselUrls.length > 1) {
            for (let i = 0; i < result.carouselUrls.length; i++) {
                const slide = result.carouselUrls[i];
                
                // Carousel thumbnail
                if (slide.imageUrl) {
                    try {
                        const cmResp = await fetch(slide.imageUrl);
                        if (cmResp.ok) {
                            const cmBlob = await cmResp.blob();
                            const cmBase64 = await blobToBase64(cmBlob);
                            await fetch('http://localhost:3000/api/cache-thumbnail-data', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ id: `${itemId}_c${i}`, imageData: cmBase64 })
                            });
                        }
                    } catch (e) { /* skip */ }
                }

                // Carousel video slide
                if (slide.isVideo && slide.videoUrl) {
                    try {
                        const carouselId = `${itemId}_c${i}`;
                        const checkResp = await fetch(`http://localhost:3000/api/check-video-cached?id=${carouselId}`);
                        const checkData = await checkResp.json();
                        if (!checkData.cached) {
                            const cvResp = await fetch(slide.videoUrl, {
                                headers: { 'Referer': 'https://www.instagram.com/' },
                                credentials: 'include'
                            });
                            if (cvResp.ok) {
                                const cvBlob = await cvResp.blob();
                                if (cvBlob.size > 1000) {
                                    const cvBase64 = await blobToBase64(cvBlob);
                                    await fetch('http://localhost:3000/api/cache-video-data', {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ id: carouselId, videoData: cvBase64 })
                                    });
                                    console.log(`âœ… Cached carousel video slide ${i} for ${itemId}`);
                                }
                            }
                        }
                    } catch (e) { /* skip */ }
                }

                await sleep(200); // small gap between carousel items
            }
        }
    } catch (e) {
        console.error('Error caching refreshed media:', e);
    }
}

// Batch refresh thumbnails
async function batchRefreshThumbnails(items, sender) {
    console.log(`ðŸ”„ Batch refreshing ${items.length} thumbnails`);
    const results = [];
    let completed = 0;

    for (const item of items) {
        try {
            const result = await refreshThumbnailUrl(item.instagramId, item.mediaId);
            
            if (result.success) {
                // Ensure permanent local caching immediately
                await cacheRefreshedMediaToServer(item.id, result);
            }
            
            results.push({ id: item.id, ...result });

            // Send progress update to the tab
            if (sender?.tab?.id) {
                try {
                    chrome.tabs.sendMessage(sender.tab.id, {
                        type: 'BATCH_REFRESH_PROGRESS',
                        payload: {
                            id: item.id,
                            completed: ++completed,
                            total: items.length,
                            result
                        }
                    });
                } catch (e) { }
            }

            // Rate limit: wait 500ms between requests to avoid Instagram rate limiting
            await new Promise(r => setTimeout(r, 500));
        } catch (error) {
            results.push({ id: item.id, success: false, error: error.message });
            completed++;
        }
    }

    return { success: true, results, total: items.length, refreshed: results.filter(r => r.success).length };
}

// ===================================
// Repair Broken Images - Batch re-cache all uncached thumbnails
// ===================================
let repairState = {
    running: false,
    total: 0,
    processed: 0,
    cached: 0,
    failed: 0,
    skipped: 0,
    currentItem: null
};

async function repairBrokenImages(sender) {
    if (repairState.running) {
        return { success: false, error: 'Repair already in progress' };
    }

    const loginStatus = await checkInstagramLogin();
    if (!loginStatus.loggedIn) {
        return { success: false, error: 'Not logged into Instagram' };
    }

    repairState = { running: true, total: 0, processed: 0, cached: 0, failed: 0, skipped: 0, currentItem: null };

    try {
        // Get the full count of uncached items
        const countResp = await fetch('http://localhost:3000/api/uncached-items?limit=1&offset=0');
        const countData = await countResp.json();
        repairState.total = countData.total || 0;

        if (repairState.total === 0) {
            repairState.running = false;
            return { success: true, message: 'All images already cached!', cached: 0, failed: 0, total: 0 };
        }

        console.log(`ðŸ”§ Starting repair of ${repairState.total} uncached items...`);

        const batchSize = 50; // Fetch items in batches
        let offset = 0;
        let hasMore = true;

        while (hasMore && repairState.running) {
            const resp = await fetch(`http://localhost:3000/api/uncached-items?limit=${batchSize}&offset=${offset}`);
            if (!resp.ok) break;
            const data = await resp.json();
            const items = data.items || [];

            if (items.length === 0) break;
            hasMore = data.hasMore;

            // Process each item in this batch
            for (const item of items) {
                if (!repairState.running) break; // Allow cancellation

                repairState.currentItem = item.instagramId || item.id;
                repairState.processed++;

                try {
                    // Step 1: Try to reuse the stored URL first (might still be valid for recent items)
                    const storedUrl = item.thumbnailUrl || item.mediaUrl;
                    let cached = false;

                    if (storedUrl) {
                        try {
                            const directResp = await fetch(storedUrl);
                            const ct = directResp.headers.get('content-type');
                            if (directResp.ok && ct && ct.includes('image')) {
                                const blob = await directResp.blob();
                                if (blob.size > 500) {
                                    const base64 = await blobToBase64(blob);
                                    const saveResp = await fetch('http://localhost:3000/api/cache-thumbnail-data', {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ id: item.id, imageData: base64 })
                                    });
                                    if (saveResp.ok) {
                                        cached = true;
                                        repairState.cached++;
                                    }
                                }
                            }
                        } catch (e) { /* stored URL expired - fall through to refresh */ }
                    }

                    // Step 2: If stored URL failed, fetch fresh URL from Instagram API
                    if (!cached && item.instagramId) {
                        const refreshResult = await refreshThumbnailUrl(item.instagramId, item.id);
                        if (refreshResult.success && refreshResult.thumbnailUrl) {
                            // Cache the main thumbnail
                            try {
                                const freshResp = await fetch(refreshResult.thumbnailUrl);
                                const ct = freshResp.headers.get('content-type');
                                if (freshResp.ok && ct && ct.includes('image')) {
                                    const blob = await freshResp.blob();
                                    if (blob.size > 500) {
                                        const base64 = await blobToBase64(blob);
                                        const saveResp = await fetch('http://localhost:3000/api/cache-thumbnail-data', {
                                            method: 'POST',
                                            headers: { 'Content-Type': 'application/json' },
                                            body: JSON.stringify({ id: item.id, imageData: base64 })
                                        });
                                        if (saveResp.ok) {
                                            cached = true;
                                            repairState.cached++;

                                            // Also update the stored URL in the database so it stays fresh
                                            await fetch('http://localhost:3000/api/update-thumbnail-url', {
                                                method: 'POST',
                                                headers: { 'Content-Type': 'application/json' },
                                                body: JSON.stringify({
                                                    id: item.id,
                                                    thumbnailUrl: refreshResult.thumbnailUrl,
                                                    mediaUrl: refreshResult.mediaUrl || refreshResult.thumbnailUrl
                                                })
                                            });
                                        }
                                    }
                                }
                            } catch (e) { /* image download failed */ }

                            // Cache carousel slides too
                            if (refreshResult.carouselUrls && refreshResult.carouselUrls.length > 1) {
                                for (let ci = 0; ci < refreshResult.carouselUrls.length; ci++) {
                                    const cmUrl = refreshResult.carouselUrls[ci].imageUrl;
                                    if (!cmUrl) continue;
                                    try {
                                        const cmResp = await fetch(cmUrl);
                                        const cmCt = cmResp.headers.get('content-type');
                                        if (cmResp.ok && cmCt && cmCt.includes('image')) {
                                            const cmBlob = await cmResp.blob();
                                            if (cmBlob.size > 500) {
                                                const cmBase64 = await blobToBase64(cmBlob);
                                                await fetch('http://localhost:3000/api/cache-thumbnail-data', {
                                                    method: 'POST',
                                                    headers: { 'Content-Type': 'application/json' },
                                                    body: JSON.stringify({ id: `${item.id}_c${ci}`, imageData: cmBase64 })
                                                });
                                            }
                                        }
                                    } catch (e) { /* carousel slide failed */ }
                                    await sleep(100); // small delay between carousel slides
                                }
                            }
                        } else {
                            repairState.failed++;
                        }
                    } else if (!cached) {
                        repairState.failed++;
                    }

                    // Send progress update to the frontend page
                    // Use chrome.runtime.sendMessage to broadcast to listeners
                    try {
                        chrome.runtime.sendMessage({
                            type: 'REPAIR_PROGRESS',
                            payload: { ...repairState }
                        });
                    } catch (e) { /* no listeners */ }

                } catch (e) {
                    repairState.failed++;
                    console.log(`Failed to repair item ${item.id}:`, e.message);
                }

                // Rate limit: significantly slower (1.5s to 3.5s) to avoid Instagram blocking account!
                const delay = 1500 + Math.random() * 2000;
                await sleep(delay);
            }

            offset += batchSize;
            // Larger delay between batches (5 to 10 seconds)
            const batchDelay = 5000 + Math.random() * 5000;
            await sleep(batchDelay);
        }

        repairState.running = false;
        repairState.currentItem = null;
        console.log(`ðŸ”§ Repair complete: ${repairState.cached} cached, ${repairState.failed} failed, ${repairState.skipped} skipped`);

        return {
            success: true,
            total: repairState.total,
            cached: repairState.cached,
            failed: repairState.failed,
            message: `Repaired ${repairState.cached} images. ${repairState.failed} could not be fetched.`
        };

    } catch (error) {
        repairState.running = false;
        console.error('Repair error:', error);
        return { success: false, error: error.message };
    }
}



// ===================================================================
// INSTAGRAM SAVED COLLECTIONS VAULT ENGINE & SYNC HISTORY
// ===================================================================

let collectionsSyncState = {
    isRunning: false,
    mode: 'all', // 'all' | 'single' | 'selected' | 'incremental' | 'resume'
    targetCollectionId: null,
    targetCollectionName: '',
    currentCollection: null,
    currentIndex: 0,
    totalCollections: 0,
    itemsSyncedInCurrent: 0,
    totalItemsSynced: 0,
    currentType: '',
    progress: 0,
    error: null,
    options: {
        downloadMedia: true
    }
};

async function logSyncHistory(entry) {
    try {
        const st = await chrome.storage.local.get(['syncHistory']);
        const history = st.syncHistory || [];
        history.unshift({
            id: 'sh_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
            timestamp: new Date().toISOString(),
            ...entry
        });
        if (history.length > 50) history.length = 50;
        await chrome.storage.local.set({ syncHistory: history });
    } catch (e) {
        console.warn('Failed to log sync history locally:', e);
    }
}

/**
 * Fetch the authenticated user's saved collections list from Instagram (with pagination)
 */
async function fetchCollectionsList() {
    console.log('📦 Fetching Instagram saved collections list (paginated)...');
    let collections = [];

    // Tier 1: Try Instagram API with CSRF token cookie + Pagination
    try {
        const csrfCookie = await chrome.cookies.get({ url: 'https://www.instagram.com', name: 'csrftoken' }).catch(() => null);
        const headers = {
            'X-IG-App-ID': '936619743392459',
            'X-ASBD-ID': '129477',
            'X-Requested-With': 'XMLHttpRequest',
            'Accept': '*/*'
        };
        if (csrfCookie && csrfCookie.value) {
            headers['X-CSRFToken'] = csrfCookie.value;
        }

        let nextMaxId = null;
        let pageCount = 0;
        const maxPages = 20;

        do {
            let url = 'https://www.instagram.com/api/v1/collections/list/?collection_types=["ALL_MEDIA_AUTO_COLLECTION","MEDIA","AUDIO_AUTO_COLLECTION"]';
            if (nextMaxId) {
                url += `&max_id=${encodeURIComponent(nextMaxId)}`;
            }

            const response = await fetch(url, {
                headers,
                credentials: 'include'
            });

            if (!response.ok) {
                console.warn(`Instagram collections page ${pageCount + 1} status:`, response.status);
                break;
            }

            const data = await response.json();
            const rawItems = data.items || data.collections || [];
            if (rawItems.length > 0) {
                rawItems.forEach(item => {
                    const id = String(item.collection_id || item.id || '');
                    if (!id || collections.some(c => String(c.id) === id)) return;
                    const rawName = item.collection_name || item.name || 'Untitled';
                    const slug = encodeURIComponent(rawName.toLowerCase().replace(/\s+/g, '-'));
                    let coverUrl = '';
                    if (item.cover_media) {
                        coverUrl = item.cover_media.image_versions2?.candidates?.[0]?.url || '';
                    }
                    collections.push({
                        id,
                        name: rawName,
                        slug,
                        type: item.collection_type || 'MEDIA',
                        count: item.collection_media_count || 0,
                        coverUrl,
                        coverMediaId: item.cover_media?.id ? String(item.cover_media.id) : '',
                        coverMediaCode: item.cover_media?.code || ''
                    });
                });
            }

            if (data.more_available && data.next_max_id && data.next_max_id !== nextMaxId) {
                nextMaxId = data.next_max_id;
                pageCount++;
                await new Promise(r => setTimeout(r, 250));
            } else {
                break;
            }
        } while (pageCount < maxPages);

        console.log(`Discovered ${collections.length} collections from Instagram API across ${pageCount + 1} pages`);
    } catch (apiErr) {
        console.warn('Instagram API collections fetch notice:', apiErr.message);
    }

    // Tier 2: Merge from Local Server Cache (e.g. Russian, Bikini, Beauty, Apps, etc.)
    try {
        const sRes = await fetch('http://localhost:3000/api/collections');
        if (sRes.ok) {
            const sData = await sRes.json();
            const serverCols = sData.instagramCollections || (sData.collections || []).filter(c => c.type !== 'smart');
            serverCols.forEach(sc => {
                const existing = collections.find(c => String(c.id) === String(sc.id));
                if (!existing) {
                    collections.push({
                        id: String(sc.id),
                        name: sc.name,
                        slug: sc.slug || encodeURIComponent(sc.name.toLowerCase().replace(/\s+/g, '-')),
                        type: sc.type || 'MEDIA',
                        count: sc.count || sc.itemCount || 0,
                        coverUrl: sc.coverUrl || ''
                    });
                } else if (!existing.count && (sc.count || sc.itemCount)) {
                    existing.count = sc.count || sc.itemCount;
                }
            });
        }
    } catch (srvErr) {
        console.warn('Local server collections fetch notice:', srvErr.message);
    }

    // Tier 3: Merge from Chrome Storage
    try {
        const stored = await chrome.storage.local.get(['cachedCollectionsList', 'discoveredCollections']);
        const extra = [...(stored.cachedCollectionsList || []), ...(stored.discoveredCollections || [])];
        extra.forEach(ec => {
            if (ec && ec.id && !collections.some(c => String(c.id) === String(ec.id))) {
                collections.push(ec);
            }
        });
    } catch (stErr) {}

    // Cache merged collections
    if (collections.length > 0) {
        chrome.storage.local.set({ cachedCollectionsList: collections, collectionsLastFetched: Date.now() });
        fetch('http://localhost:3000/api/collections/save-list', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ collections })
        }).catch(() => {});
    }

    return collections;
}

function broadcastCollectionsProgress() {
    try {
        chrome.tabs.query({}, (tabs) => {
            if (!tabs) return;
            tabs.forEach(tab => {
                if (tab.url && tab.url.includes('instagram.com')) {
                    chrome.tabs.sendMessage(tab.id, {
                        action: 'COLLECTION_SYNC_PROGRESS',
                        state: collectionsSyncState
                    }).catch(() => {});
                }
            });
        });
    } catch (e) {}
}

async function fetchCollectionPosts(collection, options = {}) {
    const {
        resumeCursor = null,
        incremental = false,
        downloadMedia = true,
        loginStatus = null,
        maxAttempts = 500,
        batchSize = 20
    } = options;

    const collectionId = String(collection.id);
    const collectionName = collection.name || 'Collection';
    const collectionSlug = collection.slug || encodeURIComponent(collectionName.toLowerCase().replace(/\s+/g, '-'));

    console.log(`📦 Starting scrape for collection "${collectionName}" (ID: ${collectionId})`);

    const allItems = [];
    let totalNewInCol = 0;
    let serverErrors = [];
    let maxId = resumeCursor;
    let hasMore = true;
    let attempts = 0;
    let consecutiveDuplicates = 0;
    const duplicateThreshold = 5;

    // Fetch existing IDs for incremental mode (using fast /api/vault-keys and fallback)
    let existingIds = new Set();
    if (incremental) {
        try {
            const keysRes = await fetch(`http://localhost:3000/api/vault-keys?collectionId=${encodeURIComponent(collectionId)}`);
            if (keysRes.ok) {
                const keysData = await keysRes.json();
                if (keysData.success && Array.isArray(keysData.baseIds)) {
                    keysData.baseIds.forEach(id => existingIds.add(String(id)));
                    (keysData.codes || []).forEach(c => existingIds.add(String(c)));
                    console.log(`[COLLECTION-INCREMENTAL] Loaded ${existingIds.size} existing keys for "${collectionName}" from /api/vault-keys`);
                }
            }
        } catch (e) {
            console.log('[COLLECTION-INCREMENTAL] Vault keys error:', e.message);
        }

        if (existingIds.size === 0) {
            try {
                const res = await fetch(`http://localhost:3000/api/collections/${collectionId}`);
                if (res.ok) {
                    const colData = await res.json();
                    const list = colData.items || colData.content || [];
                    if (Array.isArray(list)) {
                        list.forEach(item => {
                            if (item.id) {
                                existingIds.add(String(item.id));
                                existingIds.add(String(item.id).split('_')[0]);
                            }
                            if (item.code) existingIds.add(String(item.code));
                            if (item.instagramId) existingIds.add(String(item.instagramId));
                        });
                        console.log(`[COLLECTION-INCREMENTAL] Loaded ${existingIds.size} fallback keys for "${collectionName}"`);
                    }
                }
            } catch (e) {
                console.log('Could not fetch existing collection items:', e.message);
            }
        }
    }

    const csrfCookie = await chrome.cookies.get({ url: 'https://www.instagram.com', name: 'csrftoken' }).catch(() => null);
    const headers = {
        'X-IG-App-ID': '936619743392459',
        'X-ASBD-ID': '129477',
        'X-Requested-With': 'XMLHttpRequest',
        'Accept': '*/*'
    };
    if (csrfCookie && csrfCookie.value) {
        headers['X-CSRFToken'] = csrfCookie.value;
    }

    while (hasMore && attempts < maxAttempts && collectionsSyncState.isRunning) {
        try {
            let url;
            if (collectionId === 'all' || collectionId === 'all-posts' || collectionId === 'ALL_MEDIA_AUTO_COLLECTION') {
                url = `https://www.instagram.com/api/v1/feed/saved/posts/?count=${batchSize}`;
            } else if (collectionId === 'audio' || collectionId === 'AUDIO_AUTO_COLLECTION') {
                url = `https://www.instagram.com/api/v1/feed/saved/audio/?count=${batchSize}`;
            } else {
                url = `https://www.instagram.com/api/v1/feed/collection/${collectionId}/posts/?count=${batchSize}`;
            }
            if (maxId) {
                url += `&max_id=${encodeURIComponent(maxId)}`;
            }

            console.log(`Scraping "${collectionName}" page ${attempts + 1} (max_id: ${maxId || 'start'})...`);

            const response = await fetch(url, { headers, credentials: 'include' });

            if (response.status === 429) {
                console.warn('Rate limited on collection scrape. Pausing for 60 seconds...');
                collectionsSyncState.currentType = 'Rate limit hit. Pausing 60s to protect account...';
                broadcastCollectionsProgress();
                await sleep(60000);
                continue;
            }

            if (!response.ok) {
                console.error(`HTTP error ${response.status} fetching collection ${collectionName}`);
                break;
            }

            const data = await response.json();
            const items = data.items || [];

            if (items.length === 0) {
                hasMore = false;
                break;
            }

            const processed = [];
            for (const item of items) {
                try {
                    const post = item.media || item;
                    const parsed = parseCollectionPost(post, collection);
                    if (parsed) {
                        processed.push(parsed);
                    }
                } catch (pe) {
                    console.warn('Error parsing collection post item:', pe.message);
                }
            }

            if (processed.length > 0) {
                let hitFrontier = false;
                const newItemsInPage = [];

                if (incremental) {
                    for (const p of processed) {
                        const pId = String(p.id || '');
                        const pCode = p.code || p.instagramId || '';
                        const pBaseId = pId.split('_')[0];
                        const isExisting = existingIds.has(pId) || 
                            (pCode && existingIds.has(pCode)) || 
                            (pBaseId && existingIds.has(pBaseId));

                        if (!isExisting) {
                            allItems.push(p);
                            newItemsInPage.push(p);
                            consecutiveDuplicates = 0;
                        } else {
                            consecutiveDuplicates++;
                            // Require 12 consecutive already-synced items before concluding we hit the older frontier.
                            if (consecutiveDuplicates >= 12) {
                                hitFrontier = true;
                                break;
                            }
                        }
                    }
                } else {
                    allItems.push(...processed);
                    newItemsInPage.push(...processed);
                }

                // Only send new items to server in incremental mode
                const batchToSend = incremental ? newItemsInPage : processed;
                if (batchToSend.length > 0) {
                    try {
                        const srvRes = await fetch('http://localhost:3000/api/sync-collection', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                collection: {
                                    id: collectionId,
                                    name: collectionName,
                                    slug: collectionSlug,
                                    coverUrl: collection.coverUrl || (processed[0]?.thumbnailUrl) || ''
                                },
                                content: batchToSend,
                                cursor: data.next_max_id || maxId,
                                isComplete: data.more_available !== true || hitFrontier,
                                syncedAt: new Date().toISOString()
                            })
                        });

                        if (srvRes.ok) {
                            const srvData = await srvRes.json();
                            if (srvData.newCount) totalNewInCol += srvData.newCount;
                        } else {
                            const errBody = await srvRes.text().catch(() => `HTTP ${srvRes.status}`);
                            const errMsg = `Server /api/sync-collection failed (${srvRes.status}): ${errBody.slice(0, 200)}`;
                            console.error(errMsg);
                            serverErrors.push(errMsg);
                            collectionsSyncState.error = errMsg;
                            collectionsSyncState.currentType = `⚠️ Server save error on "${collectionName}": ${srvRes.status}`;
                            broadcastCollectionsProgress();
                        }

                        if (downloadMedia !== false) {
                            cacheThumbnailsToServer(batchToSend).catch(e => console.log('Thumbnail cache:', e.message));
                        }
                    } catch (err) {
                        const errMsg = `Intermediate batch sync-collection error: ${err.message}`;
                        console.error(errMsg);
                        serverErrors.push(errMsg);
                        collectionsSyncState.error = errMsg;
                    }
                }

                if (hitFrontier) {
                    console.log(`[COLLECTION-INCREMENTAL] Reached latest sync frontier in "${collectionName}" (${consecutiveDuplicates} existing items encountered). Stopping early.`);
                    hasMore = false;
                    break;
                }

                collectionsSyncState.itemsSyncedInCurrent = allItems.length;
                collectionsSyncState.currentType = `Syncing "${collectionName}" (${allItems.length} items collected, page ${attempts + 1})...`;

                const expectedTotal = (collection && (collection.media_count || collection.count) && (collection.media_count || collection.count) > 0) ? (collection.media_count || collection.count) : 30;
                const colFraction = Math.min(0.95, allItems.length / expectedTotal);
                if (collectionsSyncState.totalCollections > 1) {
                    const baseCol = Math.max(0, collectionsSyncState.currentIndex - 1);
                    collectionsSyncState.progress = Math.min(95, Math.floor(((baseCol + colFraction) / collectionsSyncState.totalCollections) * 85) + 10);
                } else {
                    collectionsSyncState.progress = Math.min(95, Math.floor(colFraction * 85) + 10);
                }
                broadcastCollectionsProgress();
            }

            hasMore = data.more_available === true;
            maxId = data.next_max_id;
            attempts++;

            if (maxId && attempts % 2 === 0) {
                await saveCollectionCursor(collectionId, maxId, allItems.length, collectionName);
            }

            if (hasMore) {
                await sleep(1200);
            }

        } catch (error) {
            console.error(`Error scraping collection ${collectionName}:`, error);
            if (maxId) {
                await saveCollectionCursor(collectionId, maxId, allItems.length, collectionName);
            }
            break;
        }
    }

    if (hasMore && maxId) {
        await saveCollectionCursor(collectionId, maxId, allItems.length, collectionName);
        console.log(`📦 Collection "${collectionName}" paused at cursor ${maxId}. Resumable via "Continue Sync".`);
    } else {
        await clearSingleCollectionCursor(collectionId);
        console.log(`✅ Collection "${collectionName}" completed (${allItems.length} items)!`);
    }

    return {
        collectionId,
        collectionName,
        itemsCount: allItems.length,
        newCount: totalNewInCol,
        serverErrors,
        hasMore,
        cursor: maxId
    };
}

function parseCollectionPost(post, collection) {
    if (!post || !post.id) return null;

    const id = String(post.id);
    const code = post.code || '';
    const instagramUrl = code ? `https://www.instagram.com/p/${code}/` : '';

    let type = 'post';
    if (post.media_type === 2 || post.video_versions) {
        type = 'reel';
    } else if (post.media_type === 8 || (post.carousel_media && post.carousel_media.length > 0)) {
        type = 'carousel';
    }

    let thumbnailUrl = '';
    if (post.image_versions2 && post.image_versions2.candidates && post.image_versions2.candidates.length > 0) {
        thumbnailUrl = post.image_versions2.candidates[0].url || '';
    }

    let mediaUrl = thumbnailUrl;
    if (type === 'reel' && post.video_versions && post.video_versions.length > 0) {
        mediaUrl = post.video_versions[0].url || '';
    }

    let carouselItems = [];
    if (type === 'carousel' && Array.isArray(post.carousel_media)) {
        carouselItems = post.carousel_media.map((cm, idx) => {
            const isVid = cm.media_type === 2 || !!cm.video_versions;
            const thumb = cm.image_versions2?.candidates?.[0]?.url || '';
            const vid = isVid ? (cm.video_versions?.[0]?.url || '') : null;
            return {
                id: String(cm.id || `${id}_${idx}`),
                type: isVid ? 'video' : 'post',
                isVideo: isVid,
                imageUrl: thumb,
                thumbnailUrl: thumb,
                videoUrl: vid,
                mediaUrl: vid || thumb
            };
        });
    }

    const caption = post.caption?.text || '';
    const user = post.user || {};
    const username = user.username || '';
    const fullName = user.full_name || username;
    const userProfilePic = user.profile_pic_url || '';
    const isVerified = user.is_verified || false;

    const likeCount = post.like_count || 0;
    const commentCount = post.comment_count || 0;
    const viewCount = post.play_count || post.view_count || 0;
    const duration = post.video_duration || 0;
    const postedAt = post.taken_at ? new Date(post.taken_at * 1000).toISOString() : new Date().toISOString();

    const collectionId = String(collection.id);
    const collectionName = collection.name || 'Collection';
    const { coauthors, taggedUsers } = extractCoauthorsAndTagsFromMedia(post, username);

    return {
        id,
        code,
        instagramId: code,
        type,
        instagramUrl,
        thumbnailUrl,
        mediaUrl,
        carouselItems,
        carouselMedia: carouselItems,
        caption,
        username,
        fullName,
        userProfilePic,
        isVerified,
        likes: likeCount,
        likeCount,
        comments: commentCount,
        commentCount,
        views: viewCount,
        duration,
        postedAt,
        syncedAt: new Date().toISOString(),
        coauthors,
        taggedUsers,
        collections: [{ id: collectionId, name: collectionName }],
        collectionIds: [collectionId],
        collectionNames: [collectionName]
    };
}

async function startCollectionsSync(options = {}) {
    const {
        targetCollectionId = null,
        targetCollectionName = '',
        selectedCollectionIds = null,
        mode = 'all',
        downloadMedia = true
    } = options;

    if (collectionsSyncState.isRunning) {
        console.log('Resetting stuck collections sync state');
        collectionsSyncState.isRunning = false;
    }

    const loginStatus = await checkInstagramLogin();
    if (!loginStatus.loggedIn) {
        throw new Error('Not logged into Instagram. Please log into Instagram in your browser first.');
    }

    collectionsSyncState = {
        isRunning: true,
        mode,
        targetCollectionId,
        targetCollectionName,
        currentCollection: null,
        currentIndex: 0,
        totalCollections: 0,
        itemsSyncedInCurrent: 0,
        totalItemsSynced: 0,
        currentType: 'Initializing collections...',
        progress: 5,
        error: null,
        options: { downloadMedia }
    };

    try {
        let collectionsToSync = [];
        let resumeInfo = null;

        if (mode === 'resume') {
            resumeInfo = await getCollectionSyncResumeState();
            if (resumeInfo && resumeInfo.pendingCollections && resumeInfo.pendingCollections.length > 0) {
                collectionsToSync = resumeInfo.pendingCollections;
            } else if (resumeInfo && resumeInfo.currentCollection) {
                collectionsToSync = [resumeInfo.currentCollection];
            }
            console.log(`Resuming collection sync with ${collectionsToSync.length} collections remaining.`);
        } else if (selectedCollectionIds && Array.isArray(selectedCollectionIds) && selectedCollectionIds.length > 0) {
            const allCols = await fetchCollectionsList().catch(() => []);
            collectionsToSync = allCols.filter(c => selectedCollectionIds.includes(String(c.id)));
            if (collectionsToSync.length === 0) {
                collectionsToSync = selectedCollectionIds.map(id => {
                    const match = allCols.find(c => String(c.id) === String(id));
                    return match || { id: String(id), name: `Collection ${String(id).slice(-4)}`, slug: `collection-${String(id).slice(-4)}` };
                });
            }
            console.log(`Starting sync for ${collectionsToSync.length} selected collections.`);
        } else if (targetCollectionId) {
            const allCols = await fetchCollectionsList().catch(() => []);
            const found = allCols.find(c => String(c.id) === String(targetCollectionId));
            collectionsToSync = [found || {
                id: String(targetCollectionId),
                name: targetCollectionName || `Collection ${targetCollectionId.slice(-4)}`,
                slug: (targetCollectionName || 'collection').toLowerCase().replace(/\s+/g, '-')
            }];
        } else {
            collectionsSyncState.currentType = 'Fetching collections list from Instagram...';
            collectionsToSync = await fetchCollectionsList();
            if (!collectionsToSync || collectionsToSync.length === 0) {
                throw new Error('No Instagram saved collections found for this account.');
            }
        }

        collectionsSyncState.totalCollections = collectionsToSync.length;
        let totalItems = 0;
        const results = [];

        for (let i = 0; i < collectionsToSync.length; i++) {
            const col = collectionsToSync[i];
            collectionsSyncState.currentCollection = col;
            collectionsSyncState.currentIndex = i + 1;
            collectionsSyncState.itemsSyncedInCurrent = 0;
            collectionsSyncState.progress = Math.min(95, Math.floor(10 + ((i) / collectionsToSync.length) * 85));
            collectionsSyncState.currentType = `Syncing "${col.name}" (Collection ${i + 1} of ${collectionsToSync.length})...`;

            const resumeCursor = (resumeInfo && String(resumeInfo.currentCollection?.id) === String(col.id))
                ? resumeInfo.cursor
                : null;

            const remaining = collectionsToSync.slice(i);
            await saveCollectionSyncResumeState(col, resumeCursor, remaining);

            const result = await fetchCollectionPosts(col, {
                resumeCursor,
                incremental: mode === 'incremental',
                downloadMedia,
                loginStatus
            });

            results.push(result);
            totalItems += result.itemsCount;
            collectionsSyncState.totalItemsSynced = totalItems;
            broadcastCollectionsProgress();

            if (i < collectionsToSync.length - 1) {
                collectionsSyncState.currentType = `Completed "${col.name}". Cooling down before next collection...`;
                await sleep(1500);
            }
        }

        await clearCollectionResumeState();

        collectionsSyncState = {
            isRunning: false,
            mode,
            currentCollection: null,
            currentIndex: collectionsToSync.length,
            totalCollections: collectionsToSync.length,
            itemsSyncedInCurrent: 0,
            totalItemsSynced: totalItems,
            currentType: 'Collections sync complete!',
            progress: 100,
            error: null,
            options: { downloadMedia }
        };
        broadcastCollectionsProgress();

        const totalNewInSync = results.reduce((acc, r) => acc + (r.newCount || 0), 0);
        const historyEntry = {
            type: mode === 'single' ? 'Single Folder' : (mode === 'selected' ? 'Selected Folders' : 'All Folders'),
            collectionName: mode === 'single' ? (collectionsToSync[0]?.name || 'Folder') : `${collectionsToSync.length} Folders`,
            collectionsCount: collectionsToSync.length,
            itemsSynced: totalItems,
            newAdded: totalNewInSync,
            timestamp: new Date().toISOString(),
            status: 'completed',
            details: results.map(r => ({ name: r.collectionName, count: r.itemsCount, newCount: r.newCount || 0 }))
        };
        logSyncHistory(historyEntry);
        fetch('http://localhost:3000/api/history/log', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(historyEntry)
        }).catch(() => {});

        return {
            success: true,
            collectionsCount: collectionsToSync.length,
            totalItemsSynced: totalItems,
            details: results
        };

    } catch (error) {
        console.error('startCollectionsSync failed:', error);
        collectionsSyncState.isRunning = false;
        collectionsSyncState.error = error.message;
        collectionsSyncState.currentType = `Error: ${error.message}`;
        throw error;
    }
}

async function saveCollectionCursor(collectionId, cursor, itemCount, collectionName) {
    const data = await chrome.storage.local.get(['collectionCursors']) || {};
    const cursors = data.collectionCursors || {};
    cursors[String(collectionId)] = {
        cursor,
        itemCount,
        collectionName,
        timestamp: Date.now()
    };
    await chrome.storage.local.set({ collectionCursors: cursors });
}

async function clearSingleCollectionCursor(collectionId) {
    const data = await chrome.storage.local.get(['collectionCursors']);
    if (data && data.collectionCursors) {
        delete data.collectionCursors[String(collectionId)];
        await chrome.storage.local.set({ collectionCursors: data.collectionCursors });
    }
}

async function saveCollectionSyncResumeState(currentCollection, cursor, pendingCollections) {
    await chrome.storage.local.set({
        collectionsResumeState: {
            currentCollection,
            cursor,
            pendingCollections,
            timestamp: Date.now()
        }
    });
}

async function getCollectionSyncResumeState() {
    const data = await chrome.storage.local.get(['collectionsResumeState']);
    return data.collectionsResumeState || null;
}

async function clearCollectionResumeState() {
    await chrome.storage.local.remove(['collectionsResumeState']);
}

// ===================================
// VOXO BRAND LEADS & OUTREACH EXTENSION ENGINE
// ===================================
async function scrapeBrandProfilesFromExtension(leads, includeSuggested = true, sender = null) {
    await syncCookiesToServer();
    const cookies = await chrome.cookies.getAll({ domain: '.instagram.com' });
    const csrf = cookies.find(c => c.name === 'csrftoken')?.value || '';

    const headers = {
        'X-IG-App-ID': '936619743392459',
        'X-ASBD-ID': '129477',
        'X-Requested-With': 'XMLHttpRequest',
        'Accept': '*/*'
    };
    if (csrf) headers['X-CSRFToken'] = csrf;

    const profiles = [];
    const suggestedAccounts = [];
    const total = leads.length;
    let completed = 0;

    for (const item of leads) {
        const username = item.username;
        if (!username) continue;
        completed++;

        if (sender?.tab?.id) {
            chrome.tabs.sendMessage(sender.tab.id, {
                type: 'BRAND_SCRAPE_PROGRESS',
                payload: { completed, total, currentUsername: username }
            }).catch(() => {});
        }

        try {
            const resp = await fetch(`https://www.instagram.com/api/v1/users/web_profile_info/?username=${encodeURIComponent(username)}`, {
                method: 'GET',
                credentials: 'include',
                headers
            });
            if (resp.ok) {
                const json = await resp.json();
                const user = json?.data?.user;
                if (user) {
                    const resolvedId = String(user.id || user.pk || item.userId || '');
                    const itemSuggested = [];

                    const chainEdges = user.edge_chaining?.edges || [];
                    for (const edge of chainEdges) {
                        const n = edge?.node;
                        if (n && n.username && !n.is_private) {
                            const sObj = {
                                username: n.username,
                                userId: String(n.id || ''),
                                fullName: n.full_name || n.username,
                                isVerified: Boolean(n.is_verified),
                                avatarUrl: n.profile_pic_url || '',
                                discoveredFrom: username
                            };
                            itemSuggested.push(sObj);
                            suggestedAccounts.push(sObj);
                        }
                    }

                    if (includeSuggested && itemSuggested.length === 0 && resolvedId) {
                        try {
                            const cResp = await fetch(`https://www.instagram.com/api/v1/discover/chaining/?target_id=${resolvedId}`, {
                                method: 'GET',
                                credentials: 'include',
                                headers
                            });
                            if (cResp.ok) {
                                const cJson = await cResp.json();
                                for (const u of (cJson.users || []).slice(0, 20)) {
                                    if (u && u.username && !u.is_private) {
                                        const sObj = {
                                            username: u.username,
                                            userId: String(u.pk || u.id || ''),
                                            fullName: u.full_name || u.username,
                                            isVerified: Boolean(u.is_verified),
                                            avatarUrl: u.profile_pic_url || '',
                                            categoryName: u.category || '',
                                            discoveredFrom: username
                                        };
                                        itemSuggested.push(sObj);
                                        suggestedAccounts.push(sObj);
                                    }
                                }
                            }
                        } catch (e) {}
                    }

                    const profileObj = {
                        username: user.username || username,
                        userId: resolvedId,
                        fullName: user.full_name || username,
                        bio: user.biography || '',
                        followers: user.edge_followed_by?.count ?? user.follower_count ?? 0,
                        following: user.edge_follow?.count ?? user.following_count ?? 0,
                        postsCount: user.edge_owner_to_timeline_media?.count ?? user.media_count ?? 0,
                        isVerified: Boolean(user.is_verified),
                        isBusiness: Boolean(user.is_business_account || user.is_professional_account),
                        categoryName: user.category_name || user.category || '',
                        publicEmail: user.business_email || user.public_email || '',
                        publicPhone: user.business_phone_number || user.public_phone_number || '',
                        whatsappNumber: user.whatsapp_number || '',
                        externalUrl: user.external_url || (Array.isArray(user.bio_links) && user.bio_links[0]?.url) || '',
                        city: user.city_name || user.address_street || '',
                        hdProfilePicUrl: user.profile_pic_url_hd || user.profile_pic_url || '',
                        suggestedAccounts: itemSuggested
                    };
                    profiles.push(profileObj);

                    // Save incrementally to local vault server
                    await fetch('http://localhost:3000/api/leads/save-enriched', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            profiles: [profileObj],
                            suggestedAccounts: itemSuggested,
                            sourceUsername: username
                        })
                    }).catch(() => {});
                }
            }
        } catch (err) {
            console.warn('Extension profile scrape error for', username, err.message);
        }

        // Humanized anti-detection jitter (1.1s - 2.1s)
        if (completed < total) {
            await new Promise(r => setTimeout(r, 1100 + Math.floor(Math.random() * 1000)));
        }
    }

    return {
        success: true,
        enrichedCount: profiles.length,
        discoveredSuggestedCount: suggestedAccounts.length
    };
}

async function openAndAutofillBrandDmInInstagram(request) {
    const { username, brandName, message, templateName } = request;
    await chrome.storage.local.set({
        pendingVoxoDm: {
            username,
            brandName: brandName || username,
            message: message || '',
            templateName: templateName || 'VOXO AI Campaign Pitch',
            timestamp: Date.now()
        }
    });

    await fetch('http://localhost:3000/api/leads/log-dm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, message, templateName, channel: 'instagram_dm_extension' })
    }).catch(() => {});

    await chrome.tabs.create({
        url: `https://ig.me/m/${encodeURIComponent(username)}`
    });

    return { success: true, username };
}

// ===================================
// 18+ / AGE-RESTRICTED & CAROUSEL DEEP RESCUE ENGINE (Authenticated Browser Session)
// ===================================
async function rescue18PlusAndCarouselsFromExtension(items, sender = null) {
    await syncCookiesToServer();
    let rescuedCount = 0;
    let failedCount = 0;
    let consecutiveActionBlocks = 0;
    const total = Array.isArray(items) ? items.length : 0;

    for (let i = 0; i < total; i++) {
        const item = items[i];
        if (!item) continue;
        const itemId = item.id || item.cleanId;
        const shortcode = item.instagramId || item.shortcode || idToShortcode(itemId);

        if (sender?.tab?.id) {
            chrome.tabs.sendMessage(sender.tab.id, {
                type: 'RESCUE_18PLUS_PROGRESS',
                payload: {
                    completed: i + 1,
                    total,
                    id: itemId,
                    username: item.username || 'unknown',
                    rescuedCount,
                    failedCount
                }
            }).catch(() => {});
        }

        try {
            const cleanId = String(itemId).split('_')[0];
            let resolved = null;
            let actionBlockReported = false;

            // Priority 1: Query directly through an active Instagram tab if open!
            const igTabs = await chrome.tabs.query({ url: '*://*.instagram.com/*' }).catch(() => []);
            const activeIgTab = igTabs.find(t => t.active) || igTabs[0];

            if (activeIgTab && activeIgTab.id) {
                resolved = await new Promise((resolve) => {
                    chrome.tabs.sendMessage(activeIgTab.id, {
                        action: 'RESOLVE_MEDIA_IN_PAGE',
                        payload: { shortcode, cleanId }
                    }, (resp) => {
                        if (chrome.runtime.lastError || !resp) {
                            resolve(null);
                        } else if (resp.isActionBlock) {
                            actionBlockReported = true;
                            resolve(null);
                        } else if (resp.success) {
                            resolve(resp);
                        } else {
                            resolve(null);
                        }
                    });
                });
            }

            if (actionBlockReported) {
                consecutiveActionBlocks++;
                if (consecutiveActionBlocks >= 2) {
                    if (sender?.tab?.id) {
                        chrome.tabs.sendMessage(sender.tab.id, {
                            type: 'RESCUE_18PLUS_ACTION_BLOCK',
                            payload: {
                                message: 'Instagram Action Block ("Try Again Later"). Pausing rescue to protect your account. Cooldown active (~15-30 min).'
                            }
                        }).catch(() => {});
                    }
                    console.warn('⚠️ Halting Extension Rescue: Instagram Action Block detected.');
                    break;
                }
            } else if (resolved) {
                consecutiveActionBlocks = 0;
            }

            // Priority 2: Fallback to Service Worker resolution if no IG tab and no action block
            if (!resolved && consecutiveActionBlocks === 0) {
                try {
                    resolved = await refreshThumbnailUrl(shortcode, itemId);
                } catch (_) {
                    try {
                        resolved = await refreshVideoUrl(shortcode, itemId);
                    } catch (_) {}
                }
            }

            if (resolved && (resolved.videoUrl || resolved.mediaUrl || resolved.thumbnailUrl)) {
                await cacheRefreshedMediaToServer(cleanId, {
                    ...resolved,
                    mediaUrl: resolved.videoUrl || resolved.mediaUrl
                });
                rescuedCount++;
            } else {
                failedCount++;
            }
        } catch (err) {
            failedCount++;
        }

        if (i < total - 1) {
            await sleep(1500 + Math.floor(Math.random() * 1000));
        }
    }

    return {
        success: true,
        rescuedCount,
        failedCount,
        total,
        actionBlocked: consecutiveActionBlocks >= 2
    };
}

async function rescueSingleItemInTab(shortcode, cleanId) {
    if (!shortcode) return { success: false, error: 'Missing shortcode' };
    try {
        const targetUrl = `https://www.instagram.com/reel/${shortcode}/`;
        const tab = await chrome.tabs.create({ url: targetUrl, active: false });
        await sleep(4000);
        await chrome.tabs.remove(tab.id).catch(() => {});
        return { success: true };
    } catch (e) {
        return { success: false, error: e.message };
    }
}


