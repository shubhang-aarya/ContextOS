/**
 * ContextOS — Grok Adapter
 * DOM selectors and extraction logic for grok.com
 */

(function () {
  'use strict';

  // ─── Selectors (multi-strategy, fallback chain) ─────────────────────

  const SELECTORS = {
    // Conversation turn containers
    turnContainer: [
      'div.message',
      'div[class*="message-"]',
      'div.group\\/message',
    ],

    // User message content
    userMessage: [
      'div.message-user',
      'div[class*="user-"]',
    ],

    // Assistant message content
    assistantMessage: [
      'div.message-assistant',
      'div[class*="assistant-"]',
    ],

    // The chat input field
    inputField: [
      'textarea',
      'div[contenteditable="true"]',
    ],

    // Conversation title
    title: [
      'title',
      'h1',
    ],
  };

  class GrokExtractor extends ExtractorCore {
    constructor() {
      super(PLATFORMS.GROK);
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
      if (docTitle && docTitle !== 'Grok') {
        return docTitle;
      }
      return 'Grok Conversation';
    }

    _detectRole(el: Element): string {
      const className = el.className || '';
      if (className.includes('user')) return 'user';
      if (className.includes('assistant') || className.includes('grok')) return 'assistant';
      // Fallback logic
      const text = el.textContent || '';
      if (text.startsWith('You')) return 'user';
      return 'assistant';
    }

    _getContentElement(turnEl: Element, role: string): Element | null {
      if (role === 'user') {
        return this.queryWithFallback(SELECTORS.userMessage, turnEl) || turnEl;
      }
      return this.queryWithFallback(SELECTORS.assistantMessage, turnEl) || turnEl;
    }
  }

  class GrokInjector extends InjectorCore {
    constructor() {
      super(PLATFORMS.GROK);
    }

    getInputField() {
      const extractor = new GrokExtractor();
      return extractor.queryWithFallback(SELECTORS.inputField);
    }
  }

  const extractor = new GrokExtractor();
  const injector = new GrokInjector();

  chrome.runtime.sendMessage({
    type: MSG.CONTENT_READY,
    payload: { platform: PLATFORMS.GROK },
  });

  const health = extractor.healthCheck();
  if (!health.healthy) {
    chrome.runtime.sendMessage({
      type: MSG.ADAPTER_DEGRADED,
      payload: { platform: PLATFORMS.GROK, reason: health.reason },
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
