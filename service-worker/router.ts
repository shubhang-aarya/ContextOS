/**
 * ContextOS — Message Router
 * Dispatches incoming messages by type to the appropriate handler.
 * All handlers are async and return a response object.
 */

/**
 * Handle an incoming message and route to the correct handler.
 * @param {Object} message - { type, payload }
 * @param {chrome.runtime.MessageSender} sender
 * @returns {Promise<Object>} Response payload
 */
async function routeMessage(message, sender) {
  const { type, payload = {} } = message;

  switch (type) {
    // ── Content Script → Service Worker ────────────────────
    case MSG.CONTENT_READY:
      return handleContentReady(payload, sender);

    case MSG.ADAPTER_DEGRADED:
      return handleAdapterDegraded(payload, sender);

    // ── Side Panel → Service Worker ───────────────────────
    case MSG.EXTRACT_REQUEST:
      return handleExtractRequest(payload);

    case MSG.TRANSFER_REQUEST:
      return handleTransferRequest(payload);

    case MSG.GET_HISTORY:
      return handleGetHistory();

    case MSG.GET_PREFERENCES:
      return handleGetPreferences();

    case MSG.SET_PREFERENCES:
      return handleSetPreferences(payload);

    case MSG.DELETE_SNAPSHOT:
      return handleDeleteSnapshot(payload);

    case MSG.CLEAR_HISTORY:
      return handleClearHistory();

    case MSG.REBUILD_PROMPT:
      return handleRebuildPrompt(payload);

    case MSG.LOAD_SNAPSHOT:
      return handleLoadSnapshot(payload);

    case MSG.RENAME_SNAPSHOT:
      return handleRenameSnapshot(payload);

    case MSG.DUPLICATE_SNAPSHOT:
      return handleDuplicateSnapshot(payload);

    case MSG.EXPORT_DATA:
      return handleExportData(payload);

    default:
      console.warn('[ContextOS Router] Unknown message type:', type);
      return { error: `Unknown message type: ${type}` };
  }
}

// ─── Handler: Content Script Ready ───────────────────────────────────

async function handleContentReady(payload, sender) {
  const { platform } = payload;
  const tabId = sender.tab?.id;

  if (tabId && platform) {
    await cacheAdapterStatus(tabId, {
      platform,
      healthy: true,
      checkedAt: Date.now(),
    });
  }

  return { ok: true };
}

// ─── Handler: Adapter Degraded ───────────────────────────────────────

async function handleAdapterDegraded(payload, sender) {
  const { platform, reason } = payload;
  const tabId = sender.tab?.id;

  if (tabId) {
    await cacheAdapterStatus(tabId, {
      platform,
      healthy: false,
      degradedReason: reason,
      checkedAt: Date.now(),
    });
  }

  console.warn(`[ContextOS] Adapter degraded: ${platform} — ${reason}`);
  return { ok: true };
}

// ─── Handler: Extract Request ────────────────────────────────────────

async function handleExtractRequest(payload) {
  const { tabId } = payload;

  if (!tabId) {
    return { error: 'No tabId provided' };
  }

  // Prevent double extractions
  const active: any = await getActiveExtraction();
  if (active && active.status === 'running') {
    return { error: 'Extraction already in progress' };
  }

  try {
    await setActiveExtraction({ tabId, status: 'running', startedAt: Date.now() });

    // Ask the content script for conversation data
    let conversation;
    try {
      conversation = await chrome.tabs.sendMessage(tabId, {
        type: MSG.GET_CONVERSATION,
        payload: {},
      });
    } catch (err) {
      await setActiveExtraction(null);
      return { error: `Could not reach content script: ${err.message}` };
    }

    if (!conversation || !conversation.turns || conversation.turns.length === 0) {
      await setActiveExtraction(null);
      return { error: 'No conversation data found on this page' };
    }

    // Get the tab URL for the snapshot
    const tab = await chrome.tabs.get(tabId);
    const sourceURL = tab.url || '';
    const sourceAI = conversation.platform || detectPlatformFromURL(sourceURL);

    // Generate snapshot ID
    const snapshotId = await generateId(sourceURL + Date.now());

    // Build the snapshot
    const snapshot = {
      id: snapshotId,
      sourceAI,
      sourceURL,
      extractedAt: Date.now(),
      turns: conversation.turns,
      metadata: {
        title: conversation.title || 'Untitled Conversation',
        turnCount: conversation.turns.length,
        tokenEstimate: estimateTokens(conversation.turns.map(t => t.content).join(' ')),
      },
    };

    // Run the context pipeline
    const prefs = await loadPreferences();
    const targetAI = prefs.defaultTarget || 'chatgpt';
    const compressed = runContextPipeline(
      snapshot.turns,
      sourceAI,
      prefs.compressionLevel,
      prefs.promptTemplate || undefined,
      targetAI
    );
    compressed.snapshotId = snapshotId;

    // Save to storage
    await saveSnapshot(snapshot);
    await saveCompressed(compressed);

    // Add to history
    await addHistoryRecord({
      snapshotId,
      sourceAI,
      targetAI: '',
      transferredAt: Date.now(),
      title: snapshot.metadata.title,
      tokenEstimate: compressed.tokenEstimate,
    });

    await setActiveExtraction(null);

    return {
      ok: true,
      snapshot: {
        id: snapshot.id,
        sourceAI,
        title: snapshot.metadata.title,
        turnCount: snapshot.metadata.turnCount,
        tokenEstimate: snapshot.metadata.tokenEstimate,
      },
      compressed,
    };
  } catch (err) {
    await setActiveExtraction(null);
    console.error('[ContextOS] Extraction failed:', err);
    return { error: `Extraction failed: ${err.message}` };
  }
}

// ─── Handler: Transfer Request ───────────────────────────────────────

async function handleTransferRequest(payload) {
  const { targetAI, prompt, snapshotId } = payload;

  if (!prompt) {
    return { error: 'No prompt provided' };
  }

  try {
    // Find or open the target AI tab
    const targetURL = PLATFORM_URLS[targetAI];
    if (!targetURL) {
      // Fallback: just copy to clipboard via the side panel
      return { ok: true, action: 'copy', prompt };
    }

    // Search for an existing tab with the target AI
    const tabs = await chrome.tabs.query({ url: targetURL + '*' });
    let targetTab;

    if (tabs.length > 0) {
      // Activate existing tab
      targetTab = tabs[0];
      await chrome.tabs.update(targetTab.id, { active: true });
      await chrome.windows.update(targetTab.windowId, { focused: true });
    } else {
      // Open a new tab
      targetTab = await chrome.tabs.create({ url: targetURL, active: true });
    }

    // Wait a moment for the tab to load, then inject
    // We'll rely on the content script's CONTENT_READY message
    // For MVP, return the prompt for manual paste
    return {
      ok: true,
      action: 'opened',
      targetTabId: targetTab.id,
      prompt,
    };
  } catch (err) {
    console.error('[ContextOS] Transfer failed:', err);
    return { error: `Transfer failed: ${err.message}` };
  }
}

// ─── Handler: Get History ────────────────────────────────────────────

async function handleGetHistory() {
  const history = await loadHistory();
  return { ok: true, history };
}

// ─── Handler: Get Preferences ────────────────────────────────────────

async function handleGetPreferences() {
  const prefs = await loadPreferences();
  return { ok: true, preferences: prefs };
}

// ─── Handler: Set Preferences ────────────────────────────────────────

async function handleSetPreferences(payload) {
  const updated = await savePreferences(payload);
  return { ok: true, preferences: updated };
}

// ─── Handler: Delete Snapshot ────────────────────────────────────────

async function handleDeleteSnapshot(payload) {
  const { snapshotId } = payload;
  await deleteHistoryRecord(snapshotId);
  return { ok: true };
}

// ─── Handler: Clear History ──────────────────────────────────────────

async function handleClearHistory() {
  await clearHistory();
  return { ok: true };
}

// ─── Handler: Rebuild Prompt ─────────────────────────────────────────

async function handleRebuildPrompt(payload) {
  const { sections, sourceAI, targetAI, customTemplate } = payload;
  const displayName = PLATFORM_NAMES[sourceAI] || sourceAI;
  const prompt = assemblePrompt(sections, displayName, customTemplate, targetAI);
  const tokenEstimate = estimateTokens(prompt);
  return { ok: true, prompt, tokenEstimate };
}

// ─── Handler: Load Snapshot ──────────────────────────────────────────

async function handleLoadSnapshot(payload: any) {
  const { snapshotId } = payload;
  if (!snapshotId) return { error: 'No snapshotId provided' };

  const data: any = await loadSnapshotWithCompressed(snapshotId);
  if (!data) return { error: 'Snapshot not found' };

  return {
    ok: true,
    snapshot: {
      id: data.snapshot.id,
      sourceAI: data.snapshot.sourceAI,
      title: data.snapshot.metadata.title,
      turnCount: data.snapshot.metadata.turnCount,
      tokenEstimate: data.snapshot.metadata.tokenEstimate,
    },
    compressed: data.compressed,
  };
}

// ─── Handler: Rename Snapshot ────────────────────────────────────────

async function handleRenameSnapshot(payload) {
  const { snapshotId, newTitle } = payload;
  if (!snapshotId || !newTitle) return { error: 'Missing snapshotId or newTitle' };
  await renameHistoryRecord(snapshotId, newTitle);
  return { ok: true };
}

// ─── Handler: Duplicate Snapshot ─────────────────────────────────────

async function handleDuplicateSnapshot(payload) {
  const { snapshotId } = payload;
  if (!snapshotId) return { error: 'No snapshotId provided' };
  try {
    const newId = await duplicateSnapshot(snapshotId);
    return { ok: true, newSnapshotId: newId };
  } catch (err) {
    return { error: `Duplicate failed: ${err.message}` };
  }
}

// ─── Handler: Export Data ────────────────────────────────────────────

async function handleExportData(payload: any) {
  const { snapshotId, format } = payload;
  if (!snapshotId) return { error: 'No snapshotId provided' };

  const data: any = await loadSnapshotWithCompressed(snapshotId);
  if (!data) return { error: 'Snapshot not found' };

  const { snapshot, compressed } = data;

  if (format === 'json') {
    return {
      ok: true,
      content: JSON.stringify({ snapshot: { id: snapshot.id, sourceAI: snapshot.sourceAI, title: snapshot.metadata.title, extractedAt: snapshot.extractedAt, turnCount: snapshot.metadata.turnCount }, sections: compressed?.sections || {}, continuationPrompt: compressed?.continuationPrompt || '' }, null, 2),
      filename: `contextos-${snapshot.metadata.title.replace(/[^a-z0-9]/gi, '-').toLowerCase()}.json`,
      mimeType: 'application/json',
    };
  }

  // Default: markdown
  const sections = compressed?.sections || {};
  const lines = [
    `# ${snapshot.metadata.title}`,
    '',
    `**Source**: ${PLATFORM_NAMES[snapshot.sourceAI] || snapshot.sourceAI}`,
    `**Messages**: ${snapshot.metadata.turnCount}`,
    `**Captured**: ${new Date(snapshot.extractedAt).toLocaleString()}`,
    '',
    '---',
    '',
  ];

  const sectionLabels = [
    ['requirements', 'Requirements'],
    ['architecture', 'Architecture & Tech Stack'],
    ['completed', 'Completed Work'],
    ['pending', 'Pending Tasks'],
    ['bugs', 'Known Issues'],
    ['decisions', 'Key Decisions'],
    ['codeContext', 'Code Context'],
  ];

  for (const [key, label] of sectionLabels) {
    if (sections[key] && sections[key].trim()) {
      lines.push(`## ${label}`, '', sections[key], '');
    }
  }

  if (compressed?.continuationPrompt) {
    lines.push('---', '', '## Continuation Prompt', '', '```', compressed.continuationPrompt, '```', '');
  }

  return {
    ok: true,
    content: lines.join('\n'),
    filename: `contextos-${snapshot.metadata.title.replace(/[^a-z0-9]/gi, '-').toLowerCase()}.md`,
    mimeType: 'text/markdown',
  };
}

// ─── Helpers ─────────────────────────────────────────────────────────

/**
 * Detect platform from a URL.
 * @param {string} url
 * @returns {string} Platform ID
 */
function detectPlatformFromURL(url) {
  if (url.includes('chatgpt.com') || url.includes('chat.openai.com')) return PLATFORMS.CHATGPT;
  if (url.includes('claude.ai')) return PLATFORMS.CLAUDE;
  if (url.includes('gemini.google.com')) return PLATFORMS.GEMINI;
  if (url.includes('grok.com')) return PLATFORMS.GROK;
  if (url.includes('copilot.microsoft.com')) return PLATFORMS.COPILOT;
  return 'unknown';
}
