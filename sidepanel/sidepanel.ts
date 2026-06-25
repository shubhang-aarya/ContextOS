/**
 * ContextOS — Side Panel Main Controller
 * Wires together all components, handles tab navigation,
 * settings, and coordinates the extract → edit → transfer flow.
 */

(function () {
  'use strict';

  // ─── State ─────────────────────────────────────────────────────────
  let currentSnapshot = null;
  let currentCompressed = null;
  let preferences = { ...DEFAULT_PREFERENCES };

  // ─── DOM References ────────────────────────────────────────────────
  const $ = (id: string) => document.getElementById(id) as any;

  const els = {
    // Tabs
    tabExtract: $('tab-extract'),
    tabHistory: $('tab-history'),
    panelExtract: $('panel-extract'),
    panelHistory: $('panel-history'),

    // Status
    statusIndicator: $('status-indicator'),
    statusText: $('status-text'),

    // Actions
    btnExtract: $('btn-extract'),
    btnCopy: $('btn-copy'),
    btnTransfer: $('btn-transfer'),

    // Capture card
    captureCard: $('capture-card'),
    captureMeta: $('capture-meta'),

    // Capture card action buttons
    btnGenSummary: $('btn-gen-summary'),
    btnGenContinuation: $('btn-gen-continuation'),
    btnExportMd: $('btn-export-md'),
    btnCopyPrompt: $('btn-copy-prompt'),

    // Settings
    btnSettings: $('btn-settings'),
    btnCloseSettings: $('btn-close-settings'),
    settingsOverlay: $('settings-overlay'),
    settingCompression: $('setting-compression'),
    settingDefaultTarget: $('setting-default-target'),
    settingExportFormat: $('setting-export-format'),
    settingTheme: $('setting-theme'),
    settingAutoExtract: $('setting-auto-extract'),
    settingAutoSave: $('setting-auto-save'),
    btnSettingsClearHistory: $('btn-settings-clear-history'),
    settingVersion: $('setting-version'),

    // History
    btnClearHistory: $('btn-clear-history'),

    // Toast
    toast: $('toast'),
    toastMessage: $('toast-message'),
  };

  // ─── Initialization ───────────────────────────────────────────────

  async function init() {
    // Load preferences
    const response = await sendMessage(MSG.GET_PREFERENCES);
    if (response.ok) {
      preferences = response.preferences;
    }

    // Apply theme
    applyTheme(preferences.theme);

    // Apply settings to UI
    if (els.settingCompression) els.settingCompression.value = preferences.compressionLevel;
    if (els.settingDefaultTarget) els.settingDefaultTarget.value = preferences.defaultTarget || '';
    if (els.settingExportFormat) els.settingExportFormat.value = preferences.defaultExportFormat || 'markdown';
    if (els.settingTheme) els.settingTheme.value = preferences.theme;
    if (els.settingAutoExtract) els.settingAutoExtract.checked = preferences.autoExtract;
    if (els.settingAutoSave) els.settingAutoSave.checked = preferences.autoSave;
    if (els.settingVersion) els.settingVersion.textContent = EXTENSION_VERSION;

    // Set up event listeners
    setupTabNavigation();
    setupExtractButton();
    setupTransferActions();
    setupTargetSelect();
    setupCaptureCardActions();
    setupSettings();
    setupHistory();

    // Init Loop Engineering
    if (typeof (window as any).LoopEngineering !== 'undefined') {
      (window as any).LoopEngineering.render();
    }

    // Auto-extract if enabled
    if (preferences.autoExtract) {
      setTimeout(() => extractContext(), 500);
    }

    // Update status
    updateStatus('ready', 'Ready');
  }

  // ─── Tab Navigation ───────────────────────────────────────────────

  function setupTabNavigation() {
    const tabs = document.querySelectorAll('.tab');
    tabs.forEach(tab => {
      tab.addEventListener('click', () => {
        const targetTab = tab.getAttribute('data-tab');
        switchTab(targetTab);
      });
    });
  }

  function switchTab(tabName) {
    // Update tab buttons
    document.querySelectorAll('.tab').forEach(t => {
      t.classList.remove('active');
      t.setAttribute('aria-selected', 'false');
    });
    const activeTab = document.querySelector(`[data-tab="${tabName}"]`);
    activeTab?.classList.add('active');
    activeTab?.setAttribute('aria-selected', 'true');

    // Update panels
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    $(`panel-${tabName}`)?.classList.add('active');

    // Load history when switching to history tab
    if (tabName === 'history') {
      loadHistory();
    }
  }

  // ─── Extract Button ───────────────────────────────────────────────

  function setupExtractButton() {
    els.btnExtract.addEventListener('click', extractContext);
  }

  async function extractContext() {
    // Get the active tab
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) {
      showToast('No active tab found', 'error');
      updateStatus('error', 'No active tab');
      return;
    }

    // Check if the tab is a supported AI platform
    const url = tab.url || '';
    const isSupportedPlatform =
      url.includes('chatgpt.com') ||
      url.includes('chat.openai.com') ||
      url.includes('claude.ai') ||
      url.includes('gemini.google.com') ||
      url.includes('grok.com') ||
      url.includes('copilot.microsoft.com');

    if (!isSupportedPlatform) {
      showToast('Navigate to a supported AI platform first (ChatGPT, Claude, Gemini, Grok, or Copilot)', 'error');
      updateStatus('error', 'Unsupported page');
      return;
    }

    // Disable button and show loading state
    els.btnExtract.disabled = true;
    els.btnExtract.innerHTML = '<span class="spinner"></span> Capturing…';
    updateStatus('active', 'Capturing context…');

    // Hide previous results
    els.captureCard?.classList.add('hidden');
    $('context-viewer')?.classList.add('hidden');
    $('prompt-editor')?.classList.add('hidden');
    $('transfer-bar')?.classList.add('hidden');

    try {
      const response = await sendMessage(MSG.EXTRACT_REQUEST, { tabId: tab.id });

      if (response.error) {
        showToast(response.error, 'error');
        updateStatus('error', 'Capture failed');
        return;
      }

      // Store results
      currentSnapshot = response.snapshot;
      currentCompressed = response.compressed;

      // Show capture success card
      showCaptureCard(currentSnapshot, currentCompressed);

      updateStatus('ready', `Captured ${currentSnapshot.turnCount} messages`);
      showToast('✓ Context captured successfully', 'success');

    } catch (err) {
      showToast(`Error: ${err.message}`, 'error');
      updateStatus('error', 'Capture failed');
    } finally {
      // Restore button
      els.btnExtract.disabled = false;
      els.btnExtract.innerHTML =
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg> Capture Context';
    }
  }

  // ─── Capture Card ─────────────────────────────────────────────────

  function showCaptureCard(snapshot, compressed) {
    if (!els.captureCard || !els.captureMeta) return;

    const platformName = PLATFORM_NAMES[snapshot.sourceAI] || snapshot.sourceAI;
    const captureTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    els.captureMeta.innerHTML = '';
    const items = [
      { icon: '🌐', text: platformName },
      { icon: '💬', text: `${snapshot.turnCount} messages` },
      { icon: '🕐', text: captureTime },
      { icon: '📊', text: `~${compressed.tokenEstimate} tokens` },
    ];

    items.forEach(item => {
      const span = document.createElement('span');
      span.className = 'capture-meta-item';
      span.textContent = `${item.icon} ${item.text}`;
      els.captureMeta.appendChild(span);
    });

    els.captureCard.classList.remove('hidden');
    // Trigger entrance animation
    els.captureCard.classList.remove('animate-in');
    void els.captureCard.offsetHeight;
    els.captureCard.classList.add('animate-in');
  }

  function setupCaptureCardActions() {
    // Summary: scroll to context viewer
    els.btnGenSummary?.addEventListener('click', () => {
      if (!currentSnapshot || !currentCompressed) {
        showToast('Capture a conversation first');
        return;
      }
      ContextViewer.render({ snapshot: currentSnapshot, compressed: currentCompressed });
      $('context-viewer')?.scrollIntoView({ behavior: 'smooth' });
    });

    // Continuation: show prompt editor
    els.btnGenContinuation?.addEventListener('click', () => {
      if (!currentCompressed) {
        showToast('Capture a conversation first');
        return;
      }
      PromptEditor.render(currentCompressed.continuationPrompt, currentCompressed.tokenEstimate);
      TransferBar.show(currentSnapshot.id, preferences.defaultTarget, currentSnapshot.sourceAI);
      $('prompt-editor')?.scrollIntoView({ behavior: 'smooth' });
    });

    // Export Markdown
    els.btnExportMd?.addEventListener('click', async () => {
      if (!currentSnapshot) { showToast('Capture a conversation first'); return; }
      const response = await sendMessage(MSG.EXPORT_DATA, { snapshotId: currentSnapshot.id, format: 'markdown' });
      if (response.ok) {
        // @ts-ignore
        ExportManager.download(response.content, response.filename, response.mimeType);
        showToast('Exported as Markdown', 'success');
      } else {
        showToast(response.error || 'Export failed', 'error');
      }
    });

    // Copy prompt
    els.btnCopyPrompt?.addEventListener('click', async () => {
      if (!currentCompressed) { showToast('Capture a conversation first'); return; }
      const success = await TransferBar.copyToClipboard(currentCompressed.continuationPrompt);
      if (success) {
        showToast('✓ Prompt copied to clipboard', 'success');
        els.btnCopyPrompt.textContent = '✓ Copied';
        setTimeout(() => { els.btnCopyPrompt.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg> Copy'; }, 2000);
      }
    });
  }

  // ─── Transfer Actions ──────────────────────────────────────────────

  function setupTransferActions() {
    els.btnCopy.addEventListener('click', handleCopy);
    els.btnTransfer.addEventListener('click', handleTransfer);
  }

  function setupTargetSelect() {
    const targetSelect = document.getElementById('target-select');
    if (targetSelect) {
      targetSelect.addEventListener('change', async (e) => {
        if (!currentCompressed || !currentSnapshot) return;

        const targetAI = (e.target as HTMLSelectElement).value;
        const response = await sendMessage(MSG.REBUILD_PROMPT, {
          sections: currentCompressed.sections,
          sourceAI: currentSnapshot.sourceAI,
          targetAI: targetAI,
          customTemplate: preferences.promptTemplate || undefined
        });

        if (response.ok) {
          PromptEditor.render(response.prompt, response.tokenEstimate);
          preferences.defaultTarget = targetAI;
          await sendMessage(MSG.SET_PREFERENCES, { defaultTarget: targetAI });
        }
      });
    }
  }

  async function handleCopy() {
    // @ts-ignore
    const prompt = PromptEditor.getPrompt();
    if (!prompt) {
      showToast('No prompt to copy');
      return;
    }

    // @ts-ignore
    const success = await TransferBar.copyToClipboard(prompt);
    if (success) {
      showToast('✓ Copied to clipboard', 'success');
      els.btnCopy.textContent = '✓ Copied';
      setTimeout(() => {
        els.btnCopy.innerHTML =
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg> Copy';
      }, 2000);
    } else {
      showToast('Copy failed — try selecting and copying manually', 'error');
    }
  }

  async function handleTransfer() {
    // @ts-ignore
    const prompt = PromptEditor.getPrompt();
    // @ts-ignore
    const targetAI = TransferBar.getTarget();

    if (!prompt) {
      showToast('No prompt to transfer');
      return;
    }

    if (!targetAI) {
      showToast('Select a target AI first');
      return;
    }

    els.btnTransfer.disabled = true;
    els.btnTransfer.innerHTML = '<span class="spinner"></span> Transferring…';

    try {
      // Copy to clipboard first (always)
      await TransferBar.copyToClipboard(prompt);

      // Send transfer request to open/activate the target tab
      const response = await sendMessage(MSG.TRANSFER_REQUEST, {
        targetAI,
        prompt,
        snapshotId: currentSnapshot?.id,
      });

      if (response.error) {
        showToast(response.error, 'error');
        return;
      }

      const targetName = PLATFORM_NAMES[targetAI] || targetAI;

      if (response.action === 'opened') {
        showToast(`Opened ${targetName} — prompt copied. Paste to continue!`, 'success');
      } else {
        showToast(`Prompt copied! Paste into ${targetName} to continue.`, 'success');
      }

    } catch (err) {
      showToast(`Transfer error: ${err.message}`, 'error');
    } finally {
      els.btnTransfer.disabled = false;
      els.btnTransfer.innerHTML =
        '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg> Transfer';
    }
  }

  // ─── Settings ──────────────────────────────────────────────────────

  function setupSettings() {
    els.btnSettings.addEventListener('click', () => {
      els.settingsOverlay.classList.remove('hidden');
    });

    els.btnCloseSettings.addEventListener('click', closeSettings);

    // Close on overlay click
    els.settingsOverlay.addEventListener('click', (e) => {
      if (e.target === els.settingsOverlay) {
        closeSettings();
      }
    });

    // Compression level
    els.settingCompression?.addEventListener('change', async () => {
      preferences.compressionLevel = els.settingCompression.value;
      await sendMessage(MSG.SET_PREFERENCES, { compressionLevel: preferences.compressionLevel });
      showToast('Compression level updated');
    });

    // Default target
    els.settingDefaultTarget?.addEventListener('change', async () => {
      preferences.defaultTarget = els.settingDefaultTarget.value || null;
      await sendMessage(MSG.SET_PREFERENCES, { defaultTarget: preferences.defaultTarget });
      showToast('Default target updated');
    });

    // Export format
    els.settingExportFormat?.addEventListener('change', async () => {
      preferences.defaultExportFormat = els.settingExportFormat.value;
      await sendMessage(MSG.SET_PREFERENCES, { defaultExportFormat: preferences.defaultExportFormat });
      showToast('Export format updated');
    });

    // Theme
    els.settingTheme?.addEventListener('change', async () => {
      preferences.theme = els.settingTheme.value;
      applyTheme(preferences.theme);
      await sendMessage(MSG.SET_PREFERENCES, { theme: preferences.theme });
    });

    // Auto-extract
    els.settingAutoExtract?.addEventListener('change', async () => {
      preferences.autoExtract = els.settingAutoExtract.checked;
      await sendMessage(MSG.SET_PREFERENCES, { autoExtract: preferences.autoExtract });
    });

    // Auto-save
    els.settingAutoSave?.addEventListener('change', async () => {
      preferences.autoSave = els.settingAutoSave.checked;
      await sendMessage(MSG.SET_PREFERENCES, { autoSave: preferences.autoSave });
    });

    // Clear history in settings
    els.btnSettingsClearHistory?.addEventListener('click', async () => {
      if (confirm('Clear all extraction history? This cannot be undone.')) {
        await sendMessage(MSG.CLEAR_HISTORY);
        showToast('History cleared', 'success');
      }
    });
  }

  function closeSettings() {
    els.settingsOverlay.classList.add('hidden');
  }

  // ─── History ───────────────────────────────────────────────────────

  function setupHistory() {
    els.btnClearHistory?.addEventListener('click', async () => {
      if (confirm('Clear all extraction history?')) {
        await sendMessage(MSG.CLEAR_HISTORY);
        loadHistory();
        showToast('History cleared', 'success');
      }
    });
  }

  async function loadHistory() {
    const response = await sendMessage(MSG.GET_HISTORY);
    if (response.ok) {
      // @ts-ignore
      HistoryList.render(
        response.history,
        handleHistorySelect,
        handleHistoryDelete,
        handleHistoryRename,
        handleHistoryDuplicate,
        handleHistoryCopyPrompt
      );
    }
  }

  async function handleHistorySelect(snapshotId) {
    switchTab('extract');
    updateStatus('active', 'Loading saved context…');

    const response = await sendMessage(MSG.LOAD_SNAPSHOT, { snapshotId });
    if (response.error) {
      showToast(response.error, 'error');
      updateStatus('error', 'Load failed');
      return;
    }

    currentSnapshot = response.snapshot;
    currentCompressed = response.compressed;

    showCaptureCard(currentSnapshot, currentCompressed);
    ContextViewer.render({ snapshot: currentSnapshot, compressed: currentCompressed });
    PromptEditor.render(currentCompressed.continuationPrompt, currentCompressed.tokenEstimate);
    TransferBar.show(currentSnapshot.id, preferences.defaultTarget, currentSnapshot.sourceAI);

    updateStatus('ready', `Loaded ${currentSnapshot.turnCount} messages`);
    showToast('Context loaded from history', 'success');
  }

  async function handleHistoryDelete(snapshotId) {
    await sendMessage(MSG.DELETE_SNAPSHOT, { snapshotId });
    loadHistory();
    showToast('Extraction deleted');
  }

  async function handleHistoryRename(snapshotId, newTitle) {
    await sendMessage(MSG.RENAME_SNAPSHOT, { snapshotId, newTitle });
    loadHistory();
    showToast('Renamed successfully');
  }

  async function handleHistoryDuplicate(snapshotId) {
    const response = await sendMessage(MSG.DUPLICATE_SNAPSHOT, { snapshotId });
    if (response.ok) {
      loadHistory();
      showToast('Duplicated successfully', 'success');
    } else {
      showToast(response.error || 'Duplicate failed', 'error');
    }
  }

  async function handleHistoryCopyPrompt(snapshotId) {
    const response = await sendMessage(MSG.LOAD_SNAPSHOT, { snapshotId });
    if (response.ok && response.compressed?.continuationPrompt) {
      const success = await TransferBar.copyToClipboard(response.compressed.continuationPrompt);
      if (success) {
        showToast('✓ Prompt copied to clipboard', 'success');
      }
    } else {
      showToast('No prompt available', 'error');
    }
  }

  // ─── Theme ─────────────────────────────────────────────────────────

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
  }

  // ─── Status Bar ────────────────────────────────────────────────────

  function updateStatus(state, text) {
    if (!els.statusIndicator) return;
    els.statusIndicator.className = 'status-indicator';
    if (state === 'active') els.statusIndicator.classList.add('active');
    if (state === 'error') els.statusIndicator.classList.add('error');
    if (state === 'degraded') els.statusIndicator.classList.add('degraded');
    els.statusText.textContent = text;
  }

  // ─── Toast ─────────────────────────────────────────────────────────

  let toastTimer = null;

  function showToast(message, variant = 'default', duration = 3000) {
    if (!els.toast || !els.toastMessage) return;

    els.toastMessage.textContent = message;
    els.toast.className = 'toast';
    if (variant === 'success') els.toast.classList.add('toast-success');
    if (variant === 'error') els.toast.classList.add('toast-error');

    // Force reflow for animation
    void els.toast.offsetHeight;
    els.toast.classList.add('visible');

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.remove('visible');
      setTimeout(() => els.toast.className = 'toast hidden', 350);
    }, duration);
  }

  // Expose showToast globally for components
  (window as any).showToast = showToast;

  // ─── Messaging Helper ─────────────────────────────────────────────

  function sendMessage(type, payload = {}) {
    return chrome.runtime.sendMessage({ type, payload });
  }

  // ─── Boot ──────────────────────────────────────────────────────────

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
