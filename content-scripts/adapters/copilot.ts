/**
 * ContextOS — Copilot Adapter
 * DOM selectors and extraction logic for copilot.microsoft.com
 */

(function () {
  'use strict';

  // ─── Selectors (multi-strategy, fallback chain) ─────────────────────

  const SELECTORS = {
    // Conversation turn containers
    turnContainer: [
      'cib-message',
      'div[class*="message"]',
    ],

    // User message content
    userMessage: [
      'cib-shared[type="text"]',
      'div.user-message',
    ],

    // Assistant message content
    assistantMessage: [
      'cib-shared[type="text"]',
      'div.bot-message',
    ],

    // The chat input field
    inputField: [
      'cib-text-input',
      'textarea',
      'div[contenteditable="true"]',
    ],

    // Conversation title
    title: [
      'title',
      'h1',
    ],
  };

  class CopilotExtractor extends ExtractorCore {
    constructor() {
      super(PLATFORMS.COPILOT);
    }

    extractTurns() {
      const turns: any[] = [];
      const messageElements = this.queryAllWithFallback(SELECTORS.turnContainer);

      if (messageElements.length > 0) {
        messageElements.forEach((el, index) => {
          const role = this._detectRole(el);
          const contentEl = this._getContentElement(el, role);
          // For Web Components, we might need to pierce the shadow DOM,
          // but for MVP we use basic DOM extraction if it's exposed.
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

      if (turns.length > LIMITS.MAX_TURNS_PER_EXTRACTION) {
        return turns.slice(-LIMITS.MAX_TURNS_PER_EXTRACTION);
      }

      return turns;
    }

    getTitle() {
      const docTitle = document.title;
      if (docTitle && docTitle !== 'Copilot') {
        return docTitle;
      }
      return 'Copilot Conversation';
    }

    _detectRole(el: Element): string {
      const source = el.getAttribute('source') || '';
      if (source === 'user') return 'user';
      if (source === 'bot') return 'assistant';
      // Default fallback
      return 'assistant';
    }

    _getContentElement(turnEl: Element, role: string): Element | null {
      if (role === 'user') {
        return this.queryWithFallback(SELECTORS.userMessage, turnEl) || turnEl;
      }
      return this.queryWithFallback(SELECTORS.assistantMessage, turnEl) || turnEl;
    }
  }

  class CopilotInjector extends InjectorCore {
    constructor() {
      super(PLATFORMS.COPILOT);
    }

    getInputField() {
      const extractor = new CopilotExtractor();
      return extractor.queryWithFallback(SELECTORS.inputField);
    }
  }

  const extractor = new CopilotExtractor();
  const injector = new CopilotInjector();

  chrome.runtime.sendMessage({
    type: MSG.CONTENT_READY,
    payload: { platform: PLATFORMS.COPILOT },
  });

  const health = extractor.healthCheck();
  if (!health.healthy) {
    chrome.runtime.sendMessage({
      type: MSG.ADAPTER_DEGRADED,
      payload: { platform: PLATFORMS.COPILOT, reason: health.reason },
    });
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    const { type, payload = {} } = message;

    if (type === MSG.GET_CONVERSATION) {
      try {
        const conversation = extractor.getConversation();
        sendResponse(conversation);
      } catch (err: any) {
        sendResponse({ error: err.message, turns: [] });
      }
      return true;
    }

    if (type === MSG.INJECT_PROMPT) {
      try {
        const result = injector.inject(payload.prompt);
        sendResponse(result);
      } catch (err: any) {
        sendResponse({ success: false, error: err.message });
      }
      return true;
    }
  });
})();
