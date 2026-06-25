/**
 * ContextOS — Data Migration
 * Handles renaming of old generic storage keys to the new contextos_* namespaces.
 */

async function migrateStorage() {
  const OLD_KEYS = {
    PREFERENCES: 'prefs',
    HISTORY: 'history',
    SNAPSHOT_PREFIX: 'snapshot:',
    COMPRESSED_PREFIX: 'compressed:',
  };

  try {
    // 1. Check if we need to migrate preferences
    const syncData = await chrome.storage.sync.get(null);
    if (syncData[OLD_KEYS.PREFERENCES]) {
      console.log('[ContextOS] Migrating preferences...');
      await chrome.storage.sync.set({ [STORAGE_KEYS.PREFERENCES]: syncData[OLD_KEYS.PREFERENCES] });
      await chrome.storage.sync.remove(OLD_KEYS.PREFERENCES);
    }

    // 2. Migrate local data (History and Snapshots)
    const localData = await chrome.storage.local.get(null);
    const updates: Record<string, any> = {};
    const keysToRemove: string[] = [];

    // History
    if (localData[OLD_KEYS.HISTORY]) {
      console.log('[ContextOS] Migrating history...');
      updates[STORAGE_KEYS.HISTORY] = localData[OLD_KEYS.HISTORY];
      keysToRemove.push(OLD_KEYS.HISTORY);
    }

    // Snapshots and Compressed
    let migratedCount = 0;
    for (const [key, value] of Object.entries(localData)) {
      if (key.startsWith(OLD_KEYS.SNAPSHOT_PREFIX) && !key.startsWith(STORAGE_KEYS.SNAPSHOT_PREFIX)) {
        const id = key.replace(OLD_KEYS.SNAPSHOT_PREFIX, '');
        updates[STORAGE_KEYS.SNAPSHOT_PREFIX + id] = value;
        keysToRemove.push(key);
        migratedCount++;
      } else if (key.startsWith(OLD_KEYS.COMPRESSED_PREFIX) && !key.startsWith(STORAGE_KEYS.COMPRESSED_PREFIX)) {
        const id = key.replace(OLD_KEYS.COMPRESSED_PREFIX, '');
        updates[STORAGE_KEYS.COMPRESSED_PREFIX + id] = value;
        keysToRemove.push(key);
      }
    }

    if (Object.keys(updates).length > 0) {
      console.log(`[ContextOS] Migrating ${migratedCount} snapshots/compressed objects...`);
      await chrome.storage.local.set(updates);
      await chrome.storage.local.remove(keysToRemove);
    }

    // 3. Migrate session data (if active)
    const sessionData = await chrome.storage.session.get(null);
    const sessionUpdates: Record<string, any> = {};
    const sessionKeysToRemove: string[] = [];

    if (sessionData['session:activeExtraction']) {
      sessionUpdates[STORAGE_KEYS.ACTIVE_EXTRACTION] = sessionData['session:activeExtraction'];
      sessionKeysToRemove.push('session:activeExtraction');
    }

    for (const [key, value] of Object.entries(sessionData)) {
      if (key.startsWith('session:adapterCache:') && !key.startsWith(STORAGE_KEYS.ADAPTER_CACHE_PREFIX)) {
        const id = key.replace('session:adapterCache:', '');
        sessionUpdates[STORAGE_KEYS.ADAPTER_CACHE_PREFIX + id] = value;
        sessionKeysToRemove.push(key);
      }
    }

    if (Object.keys(sessionUpdates).length > 0) {
      await chrome.storage.session.set(sessionUpdates);
      await chrome.storage.session.remove(sessionKeysToRemove);
    }

    if (keysToRemove.length > 0 || sessionKeysToRemove.length > 0 || syncData[OLD_KEYS.PREFERENCES]) {
      console.log('[ContextOS] Storage migration completed successfully.');
    }
  } catch (err) {
    console.error('[ContextOS] Migration failed:', err);
  }
}
