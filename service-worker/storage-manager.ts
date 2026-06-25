/**
 * ContextOS — Storage Manager
 * CRUD wrapper around chrome.storage for snapshots, compressed contexts,
 * history, and preferences. All state the service worker needs is here.
 */

// ─── Preferences ─────────────────────────────────────────────────────

/**
 * Load user preferences, merging with defaults.
 * @returns {Promise<UserPreferences>}
 */
async function loadPreferences() {
  const result: any = await chrome.storage.sync.get(STORAGE_KEYS.PREFERENCES);
  const stored = result[STORAGE_KEYS.PREFERENCES] || {};
  return { ...DEFAULT_PREFERENCES, ...stored };
}

/**
 * Save user preferences (partial update — merged with existing).
 * @param {Partial<UserPreferences>} updates
 * @returns {Promise<UserPreferences>}
 */
async function savePreferences(updates) {
  const current = await loadPreferences();
  const merged = { ...current, ...updates };
  await chrome.storage.sync.set({ [STORAGE_KEYS.PREFERENCES]: merged });
  return merged;
}

// ─── Snapshots ───────────────────────────────────────────────────────

/**
 * Save a conversation snapshot.
 * @param {ConversationSnapshot} snapshot
 * @returns {Promise<void>}
 */
async function saveSnapshot(snapshot) {
  const key = STORAGE_KEYS.SNAPSHOT_PREFIX + snapshot.id;
  await chrome.storage.local.set({ [key]: snapshot });
}

/**
 * Load a conversation snapshot by ID.
 * @param {string} id
 * @returns {Promise<ConversationSnapshot|null>}
 */
async function loadSnapshot(id) {
  const key = STORAGE_KEYS.SNAPSHOT_PREFIX + id;
  const result = await chrome.storage.local.get(key);
  return result[key] || null;
}

/**
 * Delete a snapshot and its associated compressed context.
 * @param {string} id
 * @returns {Promise<void>}
 */
async function deleteSnapshot(id) {
  const snapshotKey = STORAGE_KEYS.SNAPSHOT_PREFIX + id;
  const compressedKey = STORAGE_KEYS.COMPRESSED_PREFIX + id;
  await chrome.storage.local.remove([snapshotKey, compressedKey]);
}

// ─── Compressed Contexts ─────────────────────────────────────────────

/**
 * Save a compressed context.
 * @param {CompressedContext} compressed
 * @returns {Promise<void>}
 */
async function saveCompressed(compressed) {
  const key = STORAGE_KEYS.COMPRESSED_PREFIX + compressed.snapshotId;
  await chrome.storage.local.set({ [key]: compressed });
}

/**
 * Load a compressed context by snapshot ID.
 * @param {string} snapshotId
 * @returns {Promise<CompressedContext|null>}
 */
async function loadCompressed(snapshotId) {
  const key = STORAGE_KEYS.COMPRESSED_PREFIX + snapshotId;
  const result = await chrome.storage.local.get(key);
  return result[key] || null;
}

// ─── Transfer History ────────────────────────────────────────────────

/**
 * Add a record to transfer history.
 * @param {TransferRecord} record
 * @returns {Promise<void>}
 */
async function addHistoryRecord(record: any) {
  const result: any = await chrome.storage.local.get(STORAGE_KEYS.HISTORY);
  const history: any[] = result[STORAGE_KEYS.HISTORY] || [];

  history.unshift(record);

  // Enforce max history limit
  if (history.length > LIMITS.MAX_HISTORY_ITEMS) {
    const evicted = history.splice(LIMITS.MAX_HISTORY_ITEMS);
    // Clean up snapshots for evicted records
    for (const item of evicted) {
      await deleteSnapshot(item.snapshotId);
    }
  }

  await chrome.storage.local.set({ [STORAGE_KEYS.HISTORY]: history });
}

/**
 * Load all transfer history records.
 * @returns {Promise<TransferRecord[]>}
 */
async function loadHistory() {
  const result: any = await chrome.storage.local.get(STORAGE_KEYS.HISTORY);
  const history: any[] = result[STORAGE_KEYS.HISTORY] || [];
  return history;
}

/**
 * Delete a single history record by snapshotId and clean up its data.
 * @param {string} snapshotId
 * @returns {Promise<void>}
 */
async function deleteHistoryRecord(snapshotId: string) {
  const result: any = await chrome.storage.local.get(STORAGE_KEYS.HISTORY);
  const history: any[] = result[STORAGE_KEYS.HISTORY] || [];

  const filtered = history.filter(r => r.snapshotId !== snapshotId);
  await chrome.storage.local.set({ [STORAGE_KEYS.HISTORY]: filtered });
  await deleteSnapshot(snapshotId);
}

/**
 * Clear all history and associated snapshots.
 * @returns {Promise<void>}
 */
async function clearHistory() {
  const history = await loadHistory();
  for (const record of history) {
    await deleteSnapshot(record.snapshotId);
  }
  await chrome.storage.local.set({ [STORAGE_KEYS.HISTORY]: [] });
}

/**
 * Rename a history record.
 * @param {string} snapshotId
 * @param {string} newTitle
 * @returns {Promise<void>}
 */
async function renameHistoryRecord(snapshotId: string, newTitle: string) {
  const result: any = await chrome.storage.local.get(STORAGE_KEYS.HISTORY);
  const history: any[] = result[STORAGE_KEYS.HISTORY] || [];

  const updated = history.map(r =>
    r.snapshotId === snapshotId ? { ...r, title: newTitle } : r
  );
  await chrome.storage.local.set({ [STORAGE_KEYS.HISTORY]: updated });

  // Also update the snapshot metadata title
  const snapshot: any = await loadSnapshot(snapshotId);
  if (snapshot) {
    snapshot.metadata.title = newTitle;
    await saveSnapshot(snapshot);
  }
}

/**
 * Duplicate a snapshot and its compressed context, creating a new history record.
 * @param {string} snapshotId
 * @returns {Promise<string>} The new snapshot ID
 */
async function duplicateSnapshot(snapshotId: string) {
  const snapshot: any = await loadSnapshot(snapshotId);
  const compressed: any = await loadCompressed(snapshotId);
  if (!snapshot) throw new Error('Snapshot not found');

  const newId = await generateId(snapshotId + Date.now());
  const newSnapshot = { ...snapshot, id: newId, extractedAt: Date.now() };
  newSnapshot.metadata = { ...snapshot.metadata, title: snapshot.metadata.title + ' (copy)' };
  await saveSnapshot(newSnapshot);

  if (compressed) {
    const newCompressed = { ...compressed, snapshotId: newId };
    await saveCompressed(newCompressed);
  }

  await addHistoryRecord({
    snapshotId: newId,
    sourceAI: snapshot.sourceAI,
    targetAI: '',
    transferredAt: Date.now(),
    title: newSnapshot.metadata.title,
    tokenEstimate: compressed?.tokenEstimate || 0,
  });

  return newId;
}

/**
 * Load a snapshot and its compressed context together.
 * @param {string} snapshotId
 * @returns {Promise<{snapshot: any, compressed: any} | null>}
 */
async function loadSnapshotWithCompressed(snapshotId: string) {
  const snapshot = await loadSnapshot(snapshotId);
  if (!snapshot) return null;
  const compressed = await loadCompressed(snapshotId);
  return { snapshot, compressed };
}

// ─── Session State ───────────────────────────────────────────────────

/**
 * Set active extraction state (ephemeral — survives SW restart, not browser restart).
 * @param {{ tabId: number, status: string, startedAt: number } | null} state
 * @returns {Promise<void>}
 */
async function setActiveExtraction(state) {
  if (state === null) {
    await chrome.storage.session.remove(STORAGE_KEYS.ACTIVE_EXTRACTION);
  } else {
    await chrome.storage.session.set({ [STORAGE_KEYS.ACTIVE_EXTRACTION]: state });
  }
}

/**
 * Get active extraction state.
 * @returns {Promise<{ tabId: number, status: string, startedAt: number } | null>}
 */
async function getActiveExtraction() {
  const result = await chrome.storage.session.get(STORAGE_KEYS.ACTIVE_EXTRACTION);
  return result[STORAGE_KEYS.ACTIVE_EXTRACTION] || null;
}

/**
 * Cache adapter status for a tab.
 * @param {number} tabId
 * @param {AdapterStatus} status
 * @returns {Promise<void>}
 */
async function cacheAdapterStatus(tabId, status) {
  const key = STORAGE_KEYS.ADAPTER_CACHE_PREFIX + tabId;
  await chrome.storage.session.set({ [key]: status });
}

/**
 * Get cached adapter status for a tab.
 * @param {number} tabId
 * @returns {Promise<AdapterStatus|null>}
 */
async function getCachedAdapterStatus(tabId) {
  const key = STORAGE_KEYS.ADAPTER_CACHE_PREFIX + tabId;
  const result = await chrome.storage.session.get(key);
  return result[key] || null;
}

// ─── Retention / Quota Management ────────────────────────────────────

/**
 * Evict snapshots older than the retention period.
 * Called periodically via chrome.alarms.
 * @returns {Promise<number>} Number of evicted snapshots
 */
async function evictStaleSnapshots() {
  const cutoff = Date.now() - (LIMITS.SNAPSHOT_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const allData = await chrome.storage.local.get(null);
  const keysToRemove = [];

  for (const [key, val] of Object.entries(allData)) {
    const value: any = val;
    if (key.startsWith(STORAGE_KEYS.SNAPSHOT_PREFIX) && value.extractedAt < cutoff) {
      keysToRemove.push(key);
      keysToRemove.push(key.replace(STORAGE_KEYS.SNAPSHOT_PREFIX, STORAGE_KEYS.COMPRESSED_PREFIX));
    }
  }

  if (keysToRemove.length > 0) {
    await chrome.storage.local.remove(keysToRemove);
  }

  // Also clean history
  const result: any = await chrome.storage.local.get(STORAGE_KEYS.HISTORY);
  const history: any[] = result[STORAGE_KEYS.HISTORY] || [];
  const validIds = new Set();
  for (const [key] of Object.entries(await chrome.storage.local.get(null))) {
    if (key.startsWith(STORAGE_KEYS.SNAPSHOT_PREFIX)) {
      validIds.add(key.replace(STORAGE_KEYS.SNAPSHOT_PREFIX, ''));
    }
  }
  const cleaned = history.filter(r => validIds.has(r.snapshotId));
  if (cleaned.length !== history.length) {
    await chrome.storage.local.set({ [STORAGE_KEYS.HISTORY]: cleaned });
  }

  return keysToRemove.length / 2;
}
