/**
 * ContextOS — Claude Adapter
 * DOM selectors and extraction logic for claude.ai
 *
 * Claude's DOM structure (as of mid-2026):
 * - Conversation is rendered in a main content area
 * - User and assistant messages have distinct containers
 * - Human messages often have a "human" role indicator
 * - Assistant messages contain rendered markdown
 * - The input is a contenteditable div (ProseMirror-based)
 */

(function () {
  'use strict';

  // ─── Selectors (multi-strategy, fallback chain) ─────────────────────

  const SELECTORS = {
    // Conversation turn containers
    turnContainer: [
      '[data-testid="user-message"], [data-testid="assistant-message"]',
      'div[class*="font-claude-message"], div[class*="font-user-message"]',
      'div.group[class*="message"]',
      'div[data-is-streaming]',
    ],

    // User message wrapper
    userMessage: [
      '[data-testid="user-message"]',
      'div[class*="font-user-message"]',
      'div.whitespace-pre-wrap',
    ],

    // Assistant message wrapper
    assistantMessage: [
      '[data-testid="assistant-message"]',
      'div[class*="font-claude-message"]',
      'div[class*="grid-cols"] div.grid',
    ],

    // The chat input field
    inputField: [
      'div[contenteditable="true"].ProseMirror',
      'div[contenteditable="true"][class*="ProseMirror"]',
      'fieldset div[contenteditable="true"]',
      'div[contenteditable="true"]',
    ],

    // Conversation content area (for MutationObserver)
    conversationArea: [
      'div[class*="conversation-content"]',
      'main div[class*="flex-col"]',
      'main',
    ],
  };

  // ─── Claude Extractor ───────────────────────────────────────────────

  class ClaudeExtractor extends ExtractorCore {
    constructor() {
      super(PLATFORMS.CLAUDE);
    }

    extractTurns() {
      const turns = [];

      // Strategy 1: Look for clearly marked user/assistant messages
      const userMessages = this.queryAllWithFallback(SELECTORS.userMessage);
      const assistantMessages = this.queryAllWithFallback(SELECTORS.assistantMessage);

      if (userMessages.length > 0 || assistantMessages.length > 0) {
        // Build an interleaved list by DOM order
        const allMessages = [];

        userMessages.forEach(el => {
          allMessages.push({ el, role: 'user', position: this._getDOMPosition(el) });
        });

        assistantMessages.forEach(el => {
          allMessages.push({ el, role: 'assistant', position: this._getDOMPosition(el) });
        });

        // Sort by DOM position
        allMessages.sort((a, b) => a.position - b.position);

        allMessages.forEach((msg, index) => {
          const content = this.extractTextContent(msg.el);
          if (content.trim()) {
            turns.push({
              role: msg.role,
              content: content.trim(),
              index,
            });
          }
        });
      }

      // Strategy 2: Fallback — use general turn containers
      if (turns.length === 0) {
        const containers = this.queryAllWithFallback(SELECTORS.turnContainer);
        containers.forEach((el, index) => {
          const role = this._detectRole(el);
          const content = this.extractTextContent(el);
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
      // Claude puts the conversation name in the document title
      const docTitle = document.title;
      if (docTitle && docTitle !== 'Claude' && !docTitle.startsWith('Claude')) {
        // Often formatted as "Title - Claude"
        const parts = docTitle.split(' - ');
        if (parts.length > 1) {
          return parts.slice(0, -1).join(' - ').trim();
        }
        return docTitle.trim();
      }

      // Try sidebar active element
      const activeChat = this.queryWithFallback([
        'nav a[aria-current="page"] span',
        'nav a.bg-accent span',
        'a[href*="/chat/"].font-medium',
      ]);

      if (activeChat && activeChat.textContent.trim()) {
        return activeChat.textContent.trim();
      }

      return 'Claude Conversation';
    }

    /**
     * Detect role of a message element.
     * @param {Element} el
     * @returns {"user"|"assistant"}
     */
    _detectRole(el) {
      const testId = el.getAttribute('data-testid') || '';
      if (testId.includes('user')) return 'user';
      if (testId.includes('assistant')) return 'assistant';

      const className = el.className || '';
      if (className.includes('user')) return 'user';
      if (className.includes('claude') || className.includes('assistant')) return 'assistant';

      // Check for "Human" / "Assistant" label text
      const text = el.textContent || '';
      const firstLine = text.split('\n')[0].trim().toLowerCase();
      if (firstLine.startsWith('human')) return 'user';

      return 'assistant';
    }

    /**
     * Get a numeric DOM position for sorting elements.
     * @param {Element} el
     * @returns {number}
     */
    _getDOMPosition(el) {
      // Use the element's offset from the top of the document
      const rect = el.getBoundingClientRect();
      return rect.top + window.scrollY;
    }
  }

  // ─── Claude Injector ────────────────────────────────────────────────

  class ClaudeInjector extends InjectorCore {
    constructor() {
      super(PLATFORMS.CLAUDE);
    }

    getInputField() {
      const extractor = new ClaudeExtractor();
      return extractor.queryWithFallback(SELECTORS.inputField);
    }
  }

  // ─── Initialize Adapter ─────────────────────────────────────────────

  const extractor = new ClaudeExtractor();
  const injector = new ClaudeInjector();

  // Report readiness to service worker
  chrome.runtime.sendMessage({
    type: MSG.CONTENT_READY,
    payload: { platform: PLATFORMS.CLAUDE },
  });

  // Run health check
  const health = extractor.healthCheck();
  if (!health.healthy) {
    chrome.runtime.sendMessage({
      type: MSG.ADAPTER_DEGRADED,
      payload: { platform: PLATFORMS.CLAUDE, reason: health.reason },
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
