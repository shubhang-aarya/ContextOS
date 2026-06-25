/**
 * ContextOS — Service Worker Entry Point
 * Imports all modules and registers top-level event listeners.
 *
 * IMPORTANT (Manifest V3 rules):
 * - All event listeners MUST be registered synchronously at the top level.
 * - No state in global variables — use chrome.storage.
 * - Use chrome.alarms for timers, not setTimeout/setInterval.
 */

// ─── Module Imports ──────────────────────────────────────────────────
// Note: These are loaded via importScripts since content_scripts share
// the same files. The service worker uses type: "module" in manifest,
// but shared files use global scope for compatibility with content scripts.

importScripts(
  '../shared/constants.js',
  '../shared/utils.js',
  '../shared/schemas.js',
  '../shared/handoff-profiles.js',
  'migration.js',
  'storage-manager.js',
  'context-pipeline.js',
  'router.js'
);

// ─── Event: Extension Installed / Updated ────────────────────────────

chrome.runtime.onInstalled.addListener(async (details) => {
  try {
    // Run data migration from generic keys to ContextOS namespace
    await migrateStorage();
    
    if (details.reason === 'install') {
      // Set default preferences on first install
      await savePreferences(DEFAULT_PREFERENCES);
      console.log('[ContextOS] Installed — defaults set');
    }

    if (details.reason === 'update') {
      console.log('[ContextOS] Updated to', chrome.runtime.getManifest().version);
    }

    // Create alarm for periodic stale snapshot cleanup
    await chrome.alarms.create('contextos-cleanup', {
      periodInMinutes: 60 * 24, // Once per day
    });
  } catch (err) {
    console.error('[ContextOS] Initialization failed:', err);
  }
});

// ─── Event: Extension Icon Clicked → Open Side Panel ─────────────────

chrome.action.onClicked.addListener(async (tab) => {
  try {
    await chrome.sidePanel.open({ windowId: tab.windowId });
  } catch (err) {
    console.error('[ContextOS] Failed to open side panel:', err);
  }
});

// ─── Event: Message Router ───────────────────────────────────────────

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    try {
      const response = await routeMessage(message, sender);
      sendResponse(response);
    } catch (err) {
      console.error('[ContextOS] Message handling error:', err);
      sendResponse({ error: err.message });
    }
  })();
  return true; // Keep channel open for async response
});

// ─── Event: Alarm Handler ────────────────────────────────────────────

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'contextos-cleanup') {
    const evicted = await evictStaleSnapshots();
    if (evicted > 0) {
      console.log(`[ContextOS] Evicted ${evicted} stale snapshots`);
    }
  }
});

// ─── Event: Tab Removed → Clean Up Session Cache ─────────────────────

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const key = STORAGE_KEYS.ADAPTER_CACHE_PREFIX + tabId;
  await chrome.storage.session.remove(key);
});

console.log('[ContextOS] Service worker loaded');
