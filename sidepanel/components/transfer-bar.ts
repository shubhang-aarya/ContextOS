/**
 * ContextOS — Transfer Bar Component
 * Manages target AI selection, copy to clipboard, and transfer actions.
 */

const TransferBar = {
  _currentSnapshotId: null,

  /**
   * Show the transfer bar and configure it.
   * @param {string} snapshotId - The snapshot ID for this transfer
   * @param {string} [defaultTarget] - Pre-selected target AI
   * @param {string} [sourceAI] - Source AI to exclude from options
   */
  show(snapshotId, defaultTarget, sourceAI) {
    const bar = (document.getElementById('transfer-bar') as any);
    const select = (document.getElementById('target-select') as any);

    this._currentSnapshotId = snapshotId;

    // Disable the source AI option (no point transferring to yourself)
    const options = select.querySelectorAll('option');
    options.forEach(opt => {
      opt.disabled = opt.value === sourceAI;
    });

    // Set default target
    if (defaultTarget && defaultTarget !== sourceAI) {
      select.value = defaultTarget;
    } else {
      // Auto-select first non-source option
      for (const opt of options) {
        if (opt.value && opt.value !== sourceAI) {
          select.value = opt.value;
          break;
        }
      }
    }

    bar.classList.remove('hidden');
  },

  /**
   * Get the selected target AI platform.
   * @returns {string}
   */
  getTarget() {
    return (document.getElementById('target-select') as any)?.value || '';
  },

  /**
   * Copy the current prompt to clipboard.
   * @param {string} prompt
   * @returns {Promise<boolean>}
   */
  async copyToClipboard(prompt) {
    try {
      await navigator.clipboard.writeText(prompt);
      return true;
    } catch {
      // Fallback for restricted contexts
      try {
        const textarea = document.createElement('textarea');
        textarea.value = prompt;
        textarea.style.position = 'fixed';
        textarea.style.left = '-9999px';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        return true;
      } catch {
        return false;
      }
    }
  },

  /**
   * Hide the transfer bar.
   */
  hide() {
    (document.getElementById('transfer-bar') as any).classList.add('hidden');
  },
};
