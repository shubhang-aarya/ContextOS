/**
 * ContextOS — ChatGPT Adapter
 * DOM selectors and extraction logic for chatgpt.com / chat.openai.com
 *
 * ChatGPT's DOM structure (as of mid-2026):
 * - Conversation turns are in a scrollable container
 * - User messages and assistant messages have distinct data-message-author-role attributes
 * - The input is a contenteditable div (ProseMirror-based)
 * - The title is in the sidebar or the page title
 */

(function () {
  'use strict';

  // ─── Selectors (multi-strategy, fallback chain) ─────────────────────

  const SELECTORS = {
    // Conversation turn containers
    turnContainer: [
      '[data-testid^="conversation-turn-"]',
      'article[data-testid]',
      '[data-message-author-role]',
      'div.group\\/conversation-turn',
      'main div[class*="agent-turn"], main div[class*="user-turn"]',
    ],

    // User message content within a turn
    userMessage: [
      '[data-message-author-role="user"]',
      'div[class*="whitespace-pre-wrap"]',
    ],

    // Assistant message content within a turn
    assistantMessage: [
      '[data-message-author-role="assistant"]',
      'div.markdown',
      'div[class*="markdown"]',
    ],

    // The chat input field
    inputField: [
      '#prompt-textarea',
      'div[id="prompt-textarea"]',
      'textarea[data-id="root"]',
      'div[contenteditable="true"][class*="ProseMirror"]',
      'div[contenteditable="true"]',
    ],

    // Conversation title
    title: [
      'title',
      'nav a.bg-token-sidebar-surface-secondary',
      'h1',
    ],
  };

  // ─── ChatGPT Extractor ──────────────────────────────────────────────

  class ChatGPTExtractor extends ExtractorCore {
    constructor() {
      super(PLATFORMS.CHATGPT);
    }

    extractTurns() {
      const turns = [];

      // Strategy 1: Use data-message-author-role attributes
      const messageElements = this.queryAllWithFallback(SELECTORS.turnContainer);

      if (messageElements.length > 0) {
        messageElements.forEach((el, index) => {
          const role = this._detectRole(el);
          const contentEl = this._getContentElement(el, role);
          const content = this.extractTextContent(contentEl || el);

          if (content.trim()) {
            turns.push({
              role,
              content: content.trim(),
              index,
            });
          }
        });
      }

      // Enforce turn limit
      if (turns.length > LIMITS.MAX_TURNS_PER_EXTRACTION) {
        return turns.slice(-LIMITS.MAX_TURNS_PER_EXTRACTION);
      }

      return turns;
    }

    getTitle() {
      // Try to get title from sidebar's active conversation
      const titleEl = this.queryWithFallback([
        'nav a.bg-token-sidebar-surface-secondary span',
        'nav li.relative a span',
      ]);

      if (titleEl && titleEl.textContent.trim()) {
        return titleEl.textContent.trim();
      }

      // Fall back to document title (usually "ChatGPT" or the conversation name)
      const docTitle = document.title;
      if (docTitle && docTitle !== 'ChatGPT') {
        return docTitle;
      }

      return 'ChatGPT Conversation';
    }

    /**
     * Detect the role of a turn element.
     * @param {Element} el
     * @returns {"user"|"assistant"}
     */
    _detectRole(el) {
      // Check data attributes
      const role = el.getAttribute('data-message-author-role');
      if (role === 'user') return 'user';
      if (role === 'assistant') return 'assistant';

      // Check nested elements for role attributes
      const userEl = el.querySelector('[data-message-author-role="user"]');
      if (userEl) return 'user';

      const assistantEl = el.querySelector('[data-message-author-role="assistant"]');
      if (assistantEl) return 'assistant';

      // Heuristic: check for markdown class (assistant responses have it)
      if (el.querySelector('.markdown, div[class*="markdown"]')) return 'assistant';

      // Check for avatar/icon indicators
      if (el.querySelector('img[alt*="User"], img[alt*="user"]')) return 'user';
      if (el.querySelector('img[alt*="ChatGPT"], img[alt*="GPT"]')) return 'assistant';

      // Default based on position (odd = user, even = assistant is common)
      return 'assistant';
    }

    /**
     * Get the content element within a turn.
     * @param {Element} turnEl
     * @param {"user"|"assistant"} role
     * @returns {Element|null}
     */
    _getContentElement(turnEl, role) {
      if (role === 'user') {
        return this.queryWithFallback(SELECTORS.userMessage, turnEl) || turnEl;
      }
      return this.queryWithFallback(SELECTORS.assistantMessage, turnEl) || turnEl;
    }
  }

  // ─── ChatGPT Injector ───────────────────────────────────────────────

  class ChatGPTInjector extends InjectorCore {
    constructor() {
      super(PLATFORMS.CHATGPT);
    }

    getInputField() {
      const extractor = new ChatGPTExtractor();
      return extractor.queryWithFallback(SELECTORS.inputField);
    }
  }

  // ─── Initialize Adapter ─────────────────────────────────────────────

  const extractor = new ChatGPTExtractor();
  const injector = new ChatGPTInjector();

  // Report readiness to service worker
  chrome.runtime.sendMessage({
    type: MSG.CONTENT_READY,
    payload: { platform: PLATFORMS.CHATGPT },
  });

  // Run health check
  const health = extractor.healthCheck();
  if (!health.healthy) {
    chrome.runtime.sendMessage({
      type: MSG.ADAPTER_DEGRADED,
      payload: { platform: PLATFORMS.CHATGPT, reason: health.reason },
    });
  }

  // ─── Listen for messages from the service worker ────────────────────

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    const { type, payload = {} } = message;

    if (type === MSG.GET_CONVERSATION) {
      try {
        const conversation = extractor.getConversation();
        sendResponse(conversation);
      } catch (err) {
        sendResponse({ error: err.message, turns: [] });
      }
      return true;
    }

    if (type === MSG.INJECT_PROMPT) {
      try {
        const result = injector.inject(payload.prompt);
        sendResponse(result);
      } catch (err) {
        sendResponse({ success: false, error: err.message });
      }
      return true;
    }
  });
})();
