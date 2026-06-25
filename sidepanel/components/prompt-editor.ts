/**
 * ContextOS — Prompt Editor Component
 * Manages the editable continuation prompt textarea.
 */

const PromptEditor = {
  _currentPrompt: '',
  _versions: [] as string[],
  _currentIndex: -1,
  _initialized: false,

  /**
   * Render the prompt editor with the compressed prompt.
   * @param {string} prompt - The continuation prompt text
   * @param {number} tokenEstimate - Estimated token count
   */
  render(prompt, tokenEstimate) {
    const editor = (document.getElementById('prompt-editor') as any);
    const textarea = (document.getElementById('prompt-textarea') as any);
    const tokenCount = (document.getElementById('token-count') as any);

    this._currentPrompt = prompt;
    textarea.value = prompt;
    tokenCount.textContent = `~${tokenEstimate} tokens`;

    // Initialize versions
    this._versions = [prompt];
    this._currentIndex = 0;
    this._updateVersionUI();

    if (!this._initialized) {
      // Set up live token counting on edit
      textarea.addEventListener('input', debounce(() => {
        this._currentPrompt = textarea.value;
        const newEstimate = estimateTokens(textarea.value);
        tokenCount.textContent = `~${newEstimate} tokens`;
      }, 200));

      // Setup version controls
      const btnSave = document.getElementById('btn-save-version');
      const btnPrev = document.getElementById('btn-prev-version');
      const btnNext = document.getElementById('btn-next-version');

      btnSave?.addEventListener('click', () => {
        if (this._currentPrompt && this._versions[this._currentIndex] !== this._currentPrompt) {
          // If we're not at the end, truncate future versions
          if (this._currentIndex < this._versions.length - 1) {
            this._versions = this._versions.slice(0, this._currentIndex + 1);
          }
          this._versions.push(this._currentPrompt);
          this._currentIndex = this._versions.length - 1;
          this._updateVersionUI();
          // Assume showToast is available globally
          (window as any).showToast?.('Version saved');
        }
      });

      btnPrev?.addEventListener('click', () => {
        if (this._currentIndex > 0) {
          this._currentIndex--;
          this.setPrompt(this._versions[this._currentIndex]);
          this._updateVersionUI();
        }
      });

      btnNext?.addEventListener('click', () => {
        if (this._currentIndex < this._versions.length - 1) {
          this._currentIndex++;
          this.setPrompt(this._versions[this._currentIndex]);
          this._updateVersionUI();
        }
      });

      this._initialized = true;
    }

    // Show editor
    editor.classList.remove('hidden');
  },

  _updateVersionUI() {
    const versionsContainer = document.getElementById('prompt-versions');
    const display = document.getElementById('version-display');
    const btnPrev = document.getElementById('btn-prev-version') as HTMLButtonElement;
    const btnNext = document.getElementById('btn-next-version') as HTMLButtonElement;

    if (!versionsContainer || !display || !btnPrev || !btnNext) return;

    if (this._versions.length > 1) {
      versionsContainer.classList.remove('hidden');
      display.textContent = `v${this._currentIndex + 1}/${this._versions.length}`;
      btnPrev.disabled = this._currentIndex === 0;
      btnNext.disabled = this._currentIndex === this._versions.length - 1;
    } else {
      versionsContainer.classList.add('hidden');
    }
  },

  /**
   * Get the current prompt text (may have been edited by the user).
   * @returns {string}
   */
  getPrompt() {
    const textarea = (document.getElementById('prompt-textarea') as any);
    return textarea ? textarea.value : this._currentPrompt;
  },

  /**
   * Update the prompt text programmatically.
   * @param {string} prompt
   */
  setPrompt(prompt) {
    this._currentPrompt = prompt;
    const textarea = (document.getElementById('prompt-textarea') as any);
    if (textarea) {
      textarea.value = prompt;
      const tokenCount = (document.getElementById('token-count') as any);
      if (tokenCount) {
        tokenCount.textContent = `~${estimateTokens(prompt)} tokens`;
      }
    }
  },

  /**
   * Hide the prompt editor.
   */
  hide() {
    (document.getElementById('prompt-editor') as any).classList.add('hidden');
  },
};
