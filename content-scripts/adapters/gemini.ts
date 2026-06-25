/**
 * ContextOS — Gemini Adapter
 * DOM selectors and extraction logic for gemini.google.com
 */

(function () {
  'use strict';

  // ─── Selectors (multi-strategy, fallback chain) ─────────────────────

  const SELECTORS = {
    // Conversation turn containers
    turnContainer: [
      'user-query, model-response',
      'message-content',
      'div[class*="message-container"]',
    ],

    // User message content
    userMessage: [
      'user-query',
      'div[class*="user-query"]',
    ],

    // Assistant message content
    assistantMessage: [
      'model-response',
      'div[class*="model-response"]',
    ],

    // The chat input field
    inputField: [
      'rich-textarea p',
      'rich-textarea',
      'textarea',
      'div[contenteditable="true"]',
    ],

    // Conversation title
    title: [
      'title',
      'h1',
    ],
  };

  class GeminiExtractor extends ExtractorCore {
    constructor() {
      super(PLATFORMS.GEMINI);
    }

    extractTurns() {
      const turns: any[] = [];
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

      if (turns.length > LIMITS.MAX_TURNS_PER_EXTRACTION) {
        return turns.slice(-LIMITS.MAX_TURNS_PER_EXTRACTION);
      }

      return turns;
    }

    getTitle() {
      const docTitle = document.title;
      if (docTitle && docTitle !== 'Gemini') {
        return docTitle;
      }
      return 'Gemini Conversation';
    }

    _detectRole(el: Element): string {
      const tagName = el.tagName.toLowerCase();
      if (tagName === 'user-query' || el.classList.contains('user-query')) return 'user';
      if (tagName === 'model-response' || el.classList.contains('model-response')) return 'assistant';
      return 'assistant';
    }

    _getContentElement(turnEl: Element, role: string): Element | null {
      if (role === 'user') {
        return this.queryWithFallback(SELECTORS.userMessage, turnEl) || turnEl;
      }
      return this.queryWithFallback(SELECTORS.assistantMessage, turnEl) || turnEl;
    }
  }

  class GeminiInjector extends InjectorCore {
    constructor() {
      super(PLATFORMS.GEMINI);
    }

    getInputField() {
      const extractor = new GeminiExtractor();
      return extractor.queryWithFallback(SELECTORS.inputField);
    }
  }

  const extractor = new GeminiExtractor();
  const injector = new GeminiInjector();

  chrome.runtime.sendMessage({
    type: MSG.CONTENT_READY,
    payload: { platform: PLATFORMS.GEMINI },
  });

  const health = extractor.healthCheck();
  if (!health.healthy) {
    chrome.runtime.sendMessage({
      type: MSG.ADAPTER_DEGRADED,
      payload: { platform: PLATFORMS.GEMINI, reason: health.reason },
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
