/**
 * Unlockt (v6.7) - Extension <-> Webapp PostMessage Bridge
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * Developed by: Mahmoud Madi (Digital Marketing & IT Specialist)
 * Organizations: Premier Tech (For Integrated Solutions) & VOXO AI (AI & Media Agency)
 * Purpose: Real-time IPC Bridge between Express Webapp & Extension Background Worker
 * License: MIT License (Open Source)
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 */

console.log('🔗 Vault Bridge: Connected to Instagram Saved Vault extension');

// Listen for messages from the webpage
window.addEventListener('message', async (event) => {
    // Only accept messages from our webapp
    if (event.source !== window) return;

    const { type, payload } = event.data || {};

    if (type === 'VAULT_REFRESH_VIDEO') {
        console.log('🔄 Vault Bridge: Refresh video request for', payload.instagramId);

        try {
            // Send message to background script
            const response = await chrome.runtime.sendMessage({
                action: 'refreshVideoUrl',
                instagramId: payload.instagramId,
                mediaId: payload.mediaId
            });

            // Send response back to webpage
            window.postMessage({
                type: 'VAULT_VIDEO_REFRESHED',
                payload: { instagramId: payload.instagramId, mediaId: payload.mediaId, success: response?.success || false, videoUrl: response?.videoUrl, error: response?.error }
            }, '*');

        } catch (error) {
            console.error('Vault Bridge error:', error);
            window.postMessage({
                type: 'VAULT_VIDEO_REFRESHED',
                payload: {
                    instagramId: payload.instagramId,
                    success: false,
                    error: error.message
                }
            }, '*');
        }
    }

    // Single thumbnail refresh
    if (type === 'VAULT_REFRESH_THUMBNAIL') {
        console.log('🔄 Vault Bridge: Refresh thumbnail request for', payload.instagramId);

        try {
            const response = await chrome.runtime.sendMessage({
                action: 'refreshThumbnailUrl',
                instagramId: payload.instagramId,
                mediaId: payload.mediaId
            });

            window.postMessage({
                type: 'VAULT_THUMBNAIL_REFRESHED',
                payload: {
                    id: payload.id,
                    instagramId: payload.instagramId,
                    success: response?.success || false,
                    thumbnailUrl: response?.thumbnailUrl,
                    mediaUrl: response?.mediaUrl,
                    carouselUrls: response?.carouselUrls,
                    error: response?.error
                }
            }, '*');

        } catch (error) {
            console.error('Vault Bridge thumbnail error:', error);
            window.postMessage({
                type: 'VAULT_THUMBNAIL_REFRESHED',
                payload: {
                    id: payload.id,
                    instagramId: payload.instagramId,
                    success: false,
                    error: error.message
                }
            }, '*');
        }
    }

    // Batch thumbnail refresh
    if (type === 'VAULT_BATCH_REFRESH_THUMBNAILS') {
        console.log('🔄 Vault Bridge: Batch refresh request for', payload.items?.length, 'items');

        try {
            // Forward the entire batch to the background script so it can run its own batch processing
            // including the crucial background video caching
            chrome.runtime.sendMessage({
                action: 'batchRefreshThumbnails',
                items: payload.items || []
            }, (response) => {
                // Background script handles individual progress via chrome.tabs.sendMessage, 
                // but we can also handle the final response here if needed.
                window.postMessage({
                    type: 'VAULT_BATCH_REFRESH_COMPLETE',
                    payload: response || { success: true }
                }, '*');
            });
            
            // Note: The individual VAULT_THUMBNAIL_REFRESHED messages will now be sent
            // by the background script using chrome.tabs.sendMessage, which vault-bridge needs to listen for.

        } catch (error) {
            console.error('Vault Bridge batch error:', error);
            window.postMessage({
                type: 'VAULT_BATCH_REFRESH_COMPLETE',
                payload: { success: false, error: error.message }
            }, '*');
        }
    }

    // Cache thumbnails via extension (downloads with Instagram cookies)
    if (type === 'VAULT_CACHE_THUMBNAILS') {
        console.log('📸 Vault Bridge: Cache thumbnails request for', payload.items?.length, 'items');

        try {
            const items = payload.items || [];
            let completed = 0, cached = 0, failed = 0;

            for (const item of items) {
                try {
                    const response = await chrome.runtime.sendMessage({
                        action: 'cacheThumbnail',
                        id: item.id,
                        url: item.thumbnailUrl || item.mediaUrl
                    });

                    completed++;
                    if (response?.success) cached++;
                    else failed++;

                    // Progress update every 10 items
                    if (completed % 10 === 0) {
                        window.postMessage({
                            type: 'VAULT_CACHE_PROGRESS',
                            payload: { completed, cached, failed, total: items.length }
                        }, '*');
                    }
                } catch (err) {
                    completed++;
                    failed++;
                }
            }

            window.postMessage({
                type: 'VAULT_CACHE_COMPLETE',
                payload: { total: items.length, cached, failed }
            }, '*');

        } catch (error) {
            console.error('Vault Bridge cache error:', error);
            window.postMessage({
                type: 'VAULT_CACHE_COMPLETE',
                payload: { success: false, error: error.message }
            }, '*');
        }
    }

    
    // Collections sync request from Web App
    if (type === 'VAULT_TRIGGER_COLLECTION_SYNC') {
        console.log('📁 Vault Bridge: Collection sync request received:', payload);
        chrome.runtime.sendMessage({
            action: payload.action || 'startCollectionsSync',
            collectionId: payload.collectionId || null,
            collectionName: payload.collectionName || '',
            selectedCollectionIds: payload.selectedCollectionIds || null,
            mode: payload.mode || 'all',
            options: payload.options || { downloadMedia: true }
        }, (response) => {
            window.postMessage({
                type: 'VAULT_COLLECTION_SYNC_COMPLETED',
                payload: response || { success: true, collectionId: payload.collectionId || null }
            }, '*');
        });
    }

    
    if (type === 'VAULT_CACHE_VIDEO') {
        chrome.runtime.sendMessage({
            action: 'cacheVideoDirect',
            id: payload.id,
            videoUrl: payload.videoUrl
        }).catch(() => {});
    }

    // VOXO Brand Leads CRM: Deep Scrape Instagram Business Profiles & Suggested Accounts
    if (type === 'VAULT_SCRAPE_BRAND_PROFILES') {
        chrome.runtime.sendMessage({
            action: 'scrapeBrandProfiles',
            leads: payload.leads || [],
            includeSuggested: payload.includeSuggested !== false
        }, (response) => {
            window.postMessage({
                type: 'VAULT_BRAND_PROFILES_SCRAPED',
                payload: response || { success: false, error: 'No response from extension' }
            }, '*');
        });
    }

    // VOXO Brand Leads CRM: Open Instagram DM with Personalized Pitch HUD
    if (type === 'VAULT_OPEN_AND_AUTOFILL_DM') {
        chrome.runtime.sendMessage({
            action: 'openAndAutofillBrandDm',
            username: payload.username,
            brandName: payload.brandName,
            message: payload.message,
            templateName: payload.templateName
        }, (response) => {
            window.postMessage({
                type: 'VAULT_DM_OPENED',
                payload: response || { success: true }
            }, '*');
        });
    }

    // Deep 18+ / Age-Restricted & Carousel Multi-Slide Rescue via Extension
    if (type === 'VAULT_RESCUE_18PLUS_AND_CAROUSELS') {
        chrome.runtime.sendMessage({
            action: 'rescue18PlusAndCarousels',
            items: payload.items || []
        }, (response) => {
            window.postMessage({
                type: 'VAULT_18PLUS_RESCUE_COMPLETED',
                payload: response || { success: false, error: 'No response from extension' }
            }, '*');
        });
    }

    if (type === 'VAULT_RESCUE_SINGLE_ITEM_TAB') {
        chrome.runtime.sendMessage({
            action: 'rescueSingleItemInTab',
            shortcode: payload.shortcode,
            cleanId: payload.cleanId
        }, (response) => {
            window.postMessage({
                type: 'VAULT_RESCUE_SINGLE_ITEM_TAB_COMPLETED',
                payload: response || { success: true }
            }, '*');
        });
    }

    if (type === 'VAULT_CHECK_EXTENSION' || type === 'VAULT_PING') {
        window.postMessage({
            type: 'VAULT_BRIDGE_READY',
            payload: { connected: true, version: '7.0.0' }
        }, '*');
        // Confirm extension is connected
        window.postMessage({
            type: 'VAULT_EXTENSION_READY',
            payload: { connected: true, version: '1.0.3' }
        }, '*');
    }
});

// Listen for messages from the background script and forward them to the webpage
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'BATCH_REFRESH_PROGRESS') {
        const { id, completed, total, result } = message.payload || {};
        window.postMessage({
            type: 'VAULT_THUMBNAIL_REFRESHED',
            payload: {
                id: id,
                // Result contains success, thumbnailUrl, mediaUrl, carouselUrls, error
                ...result,
                batchProgress: { completed, total }
            }
        }, '*');
    }
    if (message.type === 'BRAND_SCRAPE_PROGRESS') {
        window.postMessage({
            type: 'VAULT_BRAND_SCRAPE_PROGRESS',
            payload: message.payload || {}
        }, '*');
    }
    if (message.type === 'RESCUE_18PLUS_PROGRESS') {
        window.postMessage({
            type: 'VAULT_RESCUE_18PLUS_PROGRESS',
            payload: message.payload || {}
        }, '*');
    }
    if (message.type === 'RESCUE_18PLUS_ACTION_BLOCK') {
        window.postMessage({
            type: 'VAULT_RESCUE_18PLUS_ACTION_BLOCK',
            payload: message.payload || {}
        }, '*');
    }
});

// Notify page that bridge is ready
window.postMessage({
    type: 'VAULT_BRIDGE_READY',
    payload: { connected: true }
}, '*');

