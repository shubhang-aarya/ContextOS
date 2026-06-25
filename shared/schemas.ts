/**
 * ContextOS — Shared Schemas
 * JSDoc type definitions for all data structures.
 * These serve as documentation and IDE hints (no runtime cost).
 */

/**
 * A single conversation turn.
 * @typedef {Object} Turn
 * @property {"user"|"assistant"|"system"} role
 * @property {string} content - Plain text (code blocks preserved as-is)
 * @property {number} index - 0-based position in the conversation
 */

/**
 * A full conversation snapshot extracted from an AI platform.
 * @typedef {Object} ConversationSnapshot
 * @property {string} id - SHA-256 hash of sourceURL + extractedAt
 * @property {string} sourceAI - Platform ID (from PLATFORMS constant)
 * @property {string} sourceURL - Full URL of the conversation
 * @property {number} extractedAt - Unix timestamp (ms)
 * @property {Turn[]} turns - Ordered conversation turns
 * @property {SnapshotMetadata} metadata
 */

/**
 * @typedef {Object} SnapshotMetadata
 * @property {string} title - Conversation title if available
 * @property {number} turnCount
 * @property {number} tokenEstimate - Rough token count
 */

/**
 * Compressed context derived from a snapshot.
 * @typedef {Object} CompressedContext
 * @property {string} snapshotId - Links to parent ConversationSnapshot
 * @property {number} createdAt - Unix timestamp (ms)
 * @property {ContextSections} sections
 * @property {string} continuationPrompt - Final assembled prompt
 * @property {number} tokenEstimate - Token count of the prompt
 */

/**
 * @typedef {Object} ContextSections
 * @property {string} requirements
 * @property {string} architecture
 * @property {string} completed
 * @property {string} pending
 * @property {string} bugs
 * @property {string} decisions
 * @property {string} codeContext
 */

/**
 * User preferences synced across devices.
 * @typedef {Object} UserPreferences
 * @property {"minimal"|"balanced"|"aggressive"} compressionLevel
 * @property {string|null} defaultTarget - Preferred target platform ID
 * @property {boolean} autoExtract
 * @property {string} promptTemplate - Custom continuation prompt template
 * @property {"system"|"light"|"dark"} theme
 */

/**
 * A record of a context transfer.
 * @typedef {Object} TransferRecord
 * @property {string} snapshotId
 * @property {string} sourceAI
 * @property {string} targetAI
 * @property {number} transferredAt - Unix timestamp (ms)
 * @property {string} title - Conversation title for display
 * @property {number} tokenEstimate
 */

/**
 * Adapter health status reported by content scripts.
 * @typedef {Object} AdapterStatus
 * @property {string} platform
 * @property {boolean} healthy
 * @property {string} [degradedReason] - Reason if not healthy
 * @property {number} checkedAt - Unix timestamp (ms)
 */

/**
 * Classified turn — a Turn with category tags attached.
 * @typedef {Object} ClassifiedTurn
 * @property {"user"|"assistant"|"system"} role
 * @property {string} content
 * @property {number} index
 * @property {string[]} categories - Array of CATEGORIES values
 * @property {number} priority - 0-1 score (higher = more important)
 */
