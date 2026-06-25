/**
 * ContextOS — Shared Constants
 * Message types, storage keys, adapter IDs, and configuration.
 */

// ─── Adapter Platform IDs ────────────────────────────────────────────
const PLATFORMS = Object.freeze({
  CHATGPT: 'chatgpt',
  CLAUDE: 'claude',
  GEMINI: 'gemini',
  GROK: 'grok',
  COPILOT: 'copilot',
});

// ─── Message Types ───────────────────────────────────────────────────
const MSG = Object.freeze({
  // Side Panel → Service Worker
  EXTRACT_REQUEST: 'EXTRACT_REQUEST',
  TRANSFER_REQUEST: 'TRANSFER_REQUEST',
  GET_HISTORY: 'GET_HISTORY',
  GET_PREFERENCES: 'GET_PREFERENCES',
  SET_PREFERENCES: 'SET_PREFERENCES',
  DELETE_SNAPSHOT: 'DELETE_SNAPSHOT',
  CLEAR_HISTORY: 'CLEAR_HISTORY',
  LOAD_SNAPSHOT: 'LOAD_SNAPSHOT',
  RENAME_SNAPSHOT: 'RENAME_SNAPSHOT',
  DUPLICATE_SNAPSHOT: 'DUPLICATE_SNAPSHOT',
  EXPORT_DATA: 'EXPORT_DATA',

  // Service Worker → Content Script
  GET_CONVERSATION: 'GET_CONVERSATION',
  INJECT_PROMPT: 'INJECT_PROMPT',

  // Side Panel → Service Worker (for prompt rebuilding)
  REBUILD_PROMPT: 'REBUILD_PROMPT',

  // Content Script → Service Worker
  CONTENT_READY: 'CONTENT_READY',
  ADAPTER_DEGRADED: 'ADAPTER_DEGRADED',

  // Service Worker → Side Panel
  CONTEXT_READY: 'CONTEXT_READY',
  TRANSFER_COMPLETE: 'TRANSFER_COMPLETE',
  EXTRACTION_ERROR: 'EXTRACTION_ERROR',
  HISTORY_DATA: 'HISTORY_DATA',
  PREFERENCES_DATA: 'PREFERENCES_DATA',
});

// ─── Storage Keys ────────────────────────────────────────────────────
const STORAGE_KEYS = Object.freeze({
  PREFERENCES: 'contextos_prefs',
  HISTORY: 'contextos_history',
  SNAPSHOT_PREFIX: 'contextos_snapshot:',
  COMPRESSED_PREFIX: 'contextos_compressed:',

  // Session keys
  ACTIVE_EXTRACTION: 'contextos_session:activeExtraction',
  ADAPTER_CACHE_PREFIX: 'contextos_session:adapterCache:',
});

// ─── Compression Levels ──────────────────────────────────────────────
const COMPRESSION = Object.freeze({
  MINIMAL: 'minimal',
  BALANCED: 'balanced',
  AGGRESSIVE: 'aggressive',
});

// ─── Context Categories ──────────────────────────────────────────────
const CATEGORIES = Object.freeze({
  REQUIREMENT: 'requirement',
  ARCHITECTURE: 'architecture',
  COMPLETED: 'completed',
  PENDING: 'pending',
  BUG: 'bug',
  DECISION: 'decision',
  CODE: 'code',
  NOISE: 'noise',
});

// ─── Default Preferences ─────────────────────────────────────────────
const DEFAULT_PREFERENCES = Object.freeze({
  compressionLevel: COMPRESSION.BALANCED,
  defaultTarget: null,
  defaultExportFormat: 'markdown',
  autoExtract: false,
  autoSave: true,
  promptTemplate: '',
  theme: 'system',
});

const EXTENSION_VERSION = '0.1.0';

// ─── Limits ──────────────────────────────────────────────────────────
const LIMITS = Object.freeze({
  MAX_HISTORY_ITEMS: 50,
  MAX_STORAGE_BYTES: 8 * 1024 * 1024, // 8MB soft cap
  SNAPSHOT_RETENTION_DAYS: 30,
  MAX_TURNS_PER_EXTRACTION: 500,
});

// ─── Platform Display Names ──────────────────────────────────────────
const PLATFORM_NAMES = Object.freeze({
  [PLATFORMS.CHATGPT]: 'ChatGPT',
  [PLATFORMS.CLAUDE]: 'Claude',
  [PLATFORMS.GEMINI]: 'Gemini',
  [PLATFORMS.GROK]: 'Grok',
  [PLATFORMS.COPILOT]: 'Copilot',
});

// ─── Platform URLs (for opening target tabs) ─────────────────────────
const PLATFORM_URLS = Object.freeze({
  [PLATFORMS.CHATGPT]: 'https://chatgpt.com/',
  [PLATFORMS.CLAUDE]: 'https://claude.ai/new',
  [PLATFORMS.GEMINI]: 'https://gemini.google.com/app',
  [PLATFORMS.GROK]: 'https://grok.com/',
  [PLATFORMS.COPILOT]: 'https://copilot.microsoft.com/',
});
