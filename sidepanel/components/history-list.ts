/**
 * ContextOS — History List Component
 * Renders the list of past extractions/transfers.
 */

const HistoryList = {
  /**
   * Render the history list.
   * @param {TransferRecord[]} records
   * @param {Function} onSelect - Called when a record is clicked: (snapshotId) => void
   * @param {Function} onDelete - Called when delete is clicked: (snapshotId) => void
   * @param {Function} onRename - Called when rename is clicked
   * @param {Function} onDuplicate - Called when duplicate is clicked
   * @param {Function} onCopyPrompt - Called when copy is clicked
   */
  render(records, onSelect, onDelete, onRename, onDuplicate, onCopyPrompt) {
    const listEl = (document.getElementById('history-list') as any);
    const emptyEl = (document.getElementById('history-empty') as any);

    // Clear existing items (preserve empty state element)
    const existingItems = listEl.querySelectorAll('.history-item');
    existingItems.forEach(el => el.remove());

    if (!records || records.length === 0) {
      emptyEl.classList.remove('hidden');
      return;
    }

    emptyEl.classList.add('hidden');

    records.forEach(record => {
      const item = this._createHistoryItem(record, onSelect, onDelete);
      listEl.appendChild(item);
    });
  },

  /**
   * Create a single history item element.
   * @param {TransferRecord} record
   * @param {Function} onSelect
   * @param {Function} onDelete
   * @returns {HTMLElement}
   */
  _createHistoryItem(record, onSelect, onDelete) {
    const item = document.createElement('div');
    item.className = 'history-item';
    item.setAttribute('data-snapshot-id', record.snapshotId);

    // Icon (first letter of source AI)
    const icon = document.createElement('div');
    icon.className = 'history-item-icon';
    const platformName = PLATFORM_NAMES[record.sourceAI] || record.sourceAI;
    icon.textContent = platformName.charAt(0).toUpperCase();

    // Body
    const body = document.createElement('div');
    body.className = 'history-item-body';

    const title = document.createElement('div');
    title.className = 'history-item-title';
    title.textContent = record.title || 'Untitled';

    const meta = document.createElement('div');
    meta.className = 'history-item-meta';

    const source = document.createElement('span');
    source.textContent = platformName;

    const time = document.createElement('span');
    time.textContent = timeAgo(record.transferredAt);

    const tokens = document.createElement('span');
    tokens.textContent = `~${record.tokenEstimate} tokens`;

    meta.appendChild(source);
    meta.appendChild(time);
    meta.appendChild(tokens);

    body.appendChild(title);
    body.appendChild(meta);

    // Actions
    const actions = document.createElement('div');
    actions.className = 'history-item-actions';

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'icon-btn';
    deleteBtn.title = 'Delete';
    deleteBtn.setAttribute('aria-label', 'Delete extraction');
    deleteBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>';
    deleteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      onDelete(record.snapshotId);
    });

    actions.appendChild(deleteBtn);

    // Click handler for the whole item
    item.addEventListener('click', () => onSelect(record.snapshotId));

    item.appendChild(icon);
    item.appendChild(body);
    item.appendChild(actions);

    return item;
  },
};
