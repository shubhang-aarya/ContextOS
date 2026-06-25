/**
 * ContextOS — Extractor Core
 * Shared extraction logic used by all platform adapters.
 * Provides the base interface and utilities for DOM-based conversation extraction.
 */

/**
 * Base extractor class. Each adapter extends this with platform-specific selectors.
 */
class ExtractorCore {
  platform: string;
  _observer: MutationObserver | null;

  /**
   * @param {string} platform - Platform ID from PLATFORMS constant
   */
  constructor(platform: string) {
    this.platform = platform;
    this._observer = null;
  }

  /**
   * Extract all conversation turns from the current page.
   * Must be overridden by adapters.
   * @returns {Turn[]}
   */
  extractTurns(): any[] {
    throw new Error('extractTurns() must be implemented by adapter');
  }

  /**
   * Get the conversation title from the page.
   * Must be overridden by adapters.
   * @returns {string}
   */
  getTitle() {
    return document.title || 'Untitled Conversation';
  }

  /**
   * Build the full conversation response for the service worker.
   * @returns {{ platform: string, title: string, turns: Turn[] }}
   */
  getConversation() {
    const turns = this.extractTurns();
    const title = this.getTitle();
    return { platform: this.platform, title, turns };
  }

  /**
   * Query the DOM with multiple selector strategies (fallback chain).
   * Returns the first match found across all selectors.
   * @param {string[]} selectors - CSS selectors in priority order
   * @param {Document | Element} [root=document] - Root element to search within
   * @returns {Element|null}
   */
  queryWithFallback(selectors: string[], root: Document | Element = document): Element | null {
    for (const selector of selectors) {
      try {
        const el = root.querySelector(selector);
        if (el) return el;
      } catch {
        // Invalid selector — skip
      }
    }
    return null;
  }

  /**
   * Query all matching elements with multiple selector strategies.
   * Returns results from the first selector that matches anything.
   * @param {string[]} selectors - CSS selectors in priority order
   * @param {Document | Element} [root=document]
   * @returns {Element[]}
   */
  queryAllWithFallback(selectors: string[], root: Document | Element = document): Element[] {
    for (const selector of selectors) {
      try {
        const els = root.querySelectorAll(selector);
        if (els.length > 0) return Array.from(els);
      } catch {
        // Invalid selector — skip
      }
    }
    return [];
  }

  /**
   * Extract clean text content from an element, preserving code blocks.
   * @param {Element} element
   * @returns {string}
   */
  extractTextContent(element) {
    if (!element) return '';

    const clone = element.cloneNode(true);

    // Preserve code blocks by replacing <pre>/<code> with fenced markers
    const codeBlocks = clone.querySelectorAll('pre');
    codeBlocks.forEach(pre => {
      const codeEl = pre.querySelector('code');
      const code = codeEl || pre;

      // Try to detect language from class (e.g., "language-javascript")
      const langClass = code.className.match(/language-(\w+)/);
      const lang = langClass ? langClass[1] : '';

      const text = code.textContent || '';
      const marker = document.createElement('span');
      marker.textContent = '\n```' + lang + '\n' + text + '\n```\n';
      pre.replaceWith(marker);
    });

    // Preserve inline code
    const inlineCode = clone.querySelectorAll('code');
    inlineCode.forEach(code => {
      const text = code.textContent || '';
      code.textContent = '`' + text + '`';
    });

    // Convert lists to readable format
    const listItems = clone.querySelectorAll('li');
    listItems.forEach(li => {
      li.textContent = '- ' + (li.textContent || '').trim() + '\n';
    });

    return normalizeWhitespace(clone.textContent || '');
  }

  /**
   * Run an adapter health check.
   * @returns {{ healthy: boolean, reason?: string }}
   */
  healthCheck() {
    try {
      const turns = this.extractTurns();
      if (turns.length === 0) {
        return { healthy: false, reason: 'No conversation turns found' };
      }
      return { healthy: true };
    } catch (err) {
      return { healthy: false, reason: err.message };
    }
  }

  /**
   * Set up a MutationObserver to detect new conversation turns.
   * @param {Element} target - Element to observe
   * @param {Function} callback - Called when new turns appear
   * @returns {MutationObserver}
   */
  observeNewTurns(target: Element, callback: Function) {
    if (this._observer) {
      this._observer.disconnect();
    }

    this._observer = new MutationObserver((mutations) => {
      // Debounce: only fire if childList changed
      const hasNewNodes = mutations.some(m => m.addedNodes.length > 0);
      if (hasNewNodes) {
        callback();
      }
    });

    this._observer.observe(target, {
      childList: true,
      subtree: true,
    });

    return this._observer;
  }

  /**
   * Clean up the observer.
   */
  destroy() {
    if (this._observer) {
      this._observer.disconnect();
      this._observer = null;
    }
  }
}
