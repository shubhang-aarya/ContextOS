/**
 * ContextOS — Handoff Profiles
 * Specialized templates optimized for each target AI platform.
 */

// Default generic template
const DEFAULT_TEMPLATE = `You are continuing a conversation that was started in {sourceAI}.
Here is the full context of the project so far:
{sections}
---

Please continue from where we left off. The immediate next task is:
{lastPending}`;

// Claude prefers XML tags for context
const CLAUDE_TEMPLATE = `You are continuing a conversation that was started in {sourceAI}.

<context>
{sections}
</context>

Please continue from where we left off. The immediate next task is:
<task>
{lastPending}
</task>`;

// ChatGPT prefers markdown headers and explicit role prompting
const CHATGPT_TEMPLATE = `You are an AI assistant continuing a conversation originally started in {sourceAI}.
Read the following project context and resume the workflow.

# Context
{sections}

---
# Next Steps
The immediate next task is:
{lastPending}

Awaiting your response to proceed.`;

// Gemini prefers clear, direct instructions with bullet points
const GEMINI_TEMPLATE = `You are continuing a conversation from {sourceAI}.

Here is the project state:
{sections}

Your immediate next task is:
- {lastPending}

Please provide the next required output.`;

// Grok prefers conversational, context-rich prompts
const GROK_TEMPLATE = `We are switching our conversation from {sourceAI} to you.
Here is what we have been working on:

{sections}

Let's pick up right where we left off. The immediate next thing to do is:
{lastPending}

What are your thoughts?`;

// Copilot prefers structured context for code/search
const COPILOT_TEMPLATE = `Continuing a session from {sourceAI}.

[Context]
{sections}

[Task]
{lastPending}

Please provide the solution or next step.`;

const HANDOFF_PROFILES: Record<string, string> = {
  chatgpt: CHATGPT_TEMPLATE,
  claude: CLAUDE_TEMPLATE,
  gemini: GEMINI_TEMPLATE,
  grok: GROK_TEMPLATE,
  copilot: COPILOT_TEMPLATE,
  default: DEFAULT_TEMPLATE,
};

/**
 * Get the appropriate handoff template for a target AI.
 * @param {string} targetAI 
 * @returns {string}
 */
function getHandoffProfile(targetAI: string): string {
  return HANDOFF_PROFILES[targetAI] || HANDOFF_PROFILES['default'];
}
