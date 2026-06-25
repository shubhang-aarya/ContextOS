/**
 * ContextOS — Shared Utilities
 * Hashing, token estimation, text helpers.
 */

/**
 * Generate a SHA-256 hash of a string (hex-encoded).
 * @param {string} text
 * @returns {Promise<string>}
 */
async function generateId(text) {
  const encoder = new TextEncoder();
  const data = encoder.encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Estimate token count for a text string.
 * Uses the ~1.3 tokens per word heuristic (good enough for planning, not billing).
 * @param {string} text
 * @returns {number}
 */
function estimateTokens(text) {
  if (!text) return 0;
  const words = text.trim().split(/\s+/).length;
  return Math.ceil(words * 1.3);
}

/**
 * Truncate text to a maximum length, appending an ellipsis if truncated.
 * @param {string} text
 * @param {number} maxLength
 * @returns {string}
 */
function truncate(text, maxLength = 200) {
  if (!text || text.length <= maxLength) return text || '';
  return text.slice(0, maxLength - 1) + '…';
}

/**
 * Format a Unix timestamp (ms) to a human-readable relative time string.
 * @param {number} timestamp
 * @returns {string}
 */
function timeAgo(timestamp) {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);

  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 2592000) return `${Math.floor(seconds / 86400)}d ago`;
  return new Date(timestamp).toLocaleDateString();
}

/**
 * Debounce a function call.
 * @param {Function} fn
 * @param {number} delay - Milliseconds
 * @returns {Function}
 */
function debounce(fn, delay = 300) {
  let timer;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}

/**
 * Sanitize text for safe insertion into the DOM (prevent XSS).
 * @param {string} text
 * @returns {string}
 */
function sanitizeText(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

/**
 * Extract code blocks from text, returning both the blocks and the text without them.
 * @param {string} text
 * @returns {{ codeBlocks: string[], textWithoutCode: string }}
 */
function extractCodeBlocks(text) {
  const codeBlockRegex = /```[\s\S]*?```/g;
  const codeBlocks = text.match(codeBlockRegex) || [];
  const textWithoutCode = text.replace(codeBlockRegex, '[CODE_BLOCK]').trim();
  return { codeBlocks, textWithoutCode };
}

/**
 * Normalize whitespace: collapse multiple newlines, trim lines.
 * @param {string} text
 * @returns {string}
 */
function normalizeWhitespace(text) {
  return text
    .split('\n')
    .map(line => line.trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
