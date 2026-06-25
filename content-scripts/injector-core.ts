/**
 * ContextOS — Injector Core
 * Shared injection logic used by all platform adapters.
 * Handles pasting text into AI chat input fields.
 */

class InjectorCore {
  platform: string;

  /**
   * @param {string} platform - Platform ID
   */
  constructor(platform: string) {
    this.platform = platform;
  }

  /**
   * Get the input field element. Must be overridden by adapters.
   * @returns {HTMLElement|null}
   */
  getInputField(): any {
    throw new Error('getInputField() must be implemented by adapter');
  }

  /**
   * Inject text into the AI chat input field.
   * Uses multiple strategies to handle different input implementations.
   * @param {string} text - The prompt text to inject
   * @returns {{ success: boolean, method?: string, error?: string }}
   */
  inject(text) {
    const input = this.getInputField();
    if (!input) {
      return { success: false, error: 'Input field not found' };
    }

    // Try strategies in order
    const strategies = [
      () => this._injectViaInputEvent(input, text),
      () => this._injectViaExecCommand(input, text),
      () => this._injectViaClipboard(input, text),
      () => this._injectViaValue(input, text),
    ];

    for (const strategy of strategies) {
      const result = strategy();
      if (result.success) return result;
    }

    return { success: false, error: 'All injection strategies failed' };
  }

  /**
   * Strategy 1: Set value/textContent and dispatch Input events.
   * Works for most modern React/Vue-based inputs.
   * @param {HTMLElement} input
   * @param {string} text
   * @returns {{ success: boolean, method?: string }}
   */
  _injectViaInputEvent(input, text) {
    try {
      // Focus the input
      input.focus();

      // Determine if it's a textarea, contenteditable div, etc.
      if (input.tagName === 'TEXTAREA' || input.tagName === 'INPUT') {
        // Native setter to bypass React's synthetic event system
        const nativeSetter = Object.getOwnPropertyDescriptor(
          HTMLTextAreaElement.prototype, 'value'
        )?.set || Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype, 'value'
        )?.set;

        if (nativeSetter) {
          nativeSetter.call(input, text);
        } else {
          input.value = text;
        }
      } else if (input.contentEditable === 'true') {
        // For contenteditable divs (used by ChatGPT, Claude, etc.)
        // Create a paragraph element with the text
        input.textContent = '';

        const p = document.createElement('p');
        p.textContent = text;
        input.appendChild(p);
      }

      // Dispatch events that React/Vue/etc. listen for
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));

      return { success: true, method: 'inputEvent' };
    } catch {
      return { success: false };
    }
  }

  /**
   * Strategy 2: Use document.execCommand('insertText').
   * Works in contenteditable fields.
   * @param {HTMLElement} input
   * @param {string} text
   * @returns {{ success: boolean, method?: string }}
   */
  _injectViaExecCommand(input, text) {
    try {
      input.focus();

      // Select all existing content
      if (input.contentEditable === 'true') {
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(input);
        selection.removeAllRanges();
        selection.addRange(range);
      }

      // Insert text (this is deprecated but still works in most browsers)
      const success = document.execCommand('insertText', false, text);
      return success ? { success: true, method: 'execCommand' } : { success: false };
    } catch {
      return { success: false };
    }
  }

  /**
   * Strategy 3: Use the Clipboard API to paste.
   * @param {HTMLElement} input
   * @param {string} text
   * @returns {{ success: boolean, method?: string }}
   */
  _injectViaClipboard(input, text) {
    try {
      input.focus();

      // Create a paste event with the text
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/plain', text);

      const pasteEvent = new ClipboardEvent('paste', {
        bubbles: true,
        cancelable: true,
        clipboardData,
      });

      input.dispatchEvent(pasteEvent);
      return { success: true, method: 'clipboard' };
    } catch {
      return { success: false };
    }
  }

  /**
   * Strategy 4: Direct value assignment (last resort).
   * May not trigger framework event handlers.
   * @param {HTMLElement} input
   * @param {string} text
   * @returns {{ success: boolean, method?: string }}
   */
  _injectViaValue(input, text) {
    try {
      input.focus();

      if (input.tagName === 'TEXTAREA' || input.tagName === 'INPUT') {
        input.value = text;
      } else {
        input.textContent = text;
      }

      return { success: true, method: 'directValue' };
    } catch {
      return { success: false };
    }
  }
}
