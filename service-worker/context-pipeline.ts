/**
 * ContextOS — Context Pipeline
 * The core algorithm: Classify → Prioritize → Compress → Template
 * Runs entirely in the service worker. No external API calls.
 */

// ─── Classification Keyword Banks ────────────────────────────────────

const KEYWORD_BANKS = {
  [CATEGORIES.REQUIREMENT]: [
    'i need', 'i want', 'the app should', 'must support', 'should be able',
    'requirement', 'feature', 'user story', 'acceptance criteria', 'spec',
    'it should', 'we need', 'needs to', 'has to', 'please add', 'please make',
    'the system should', 'the system must', 'functional requirement',
  ],
  [CATEGORIES.ARCHITECTURE]: [
    'architecture', 'tech stack', 'database', 'schema', 'api endpoint',
    'component', 'microservice', 'frontend', 'backend', 'infrastructure',
    'deploy', 'ci/cd', 'docker', 'kubernetes', 'react', 'vue', 'angular',
    'node', 'python', 'rust', 'go', 'typescript', 'graphql', 'rest api',
    'postgres', 'mongodb', 'redis', 'aws', 'gcp', 'azure', 'design pattern',
    'folder structure', 'file structure', 'project structure', 'module',
  ],
  [CATEGORIES.COMPLETED]: [
    'done', 'implemented', 'finished', 'completed', 'working now',
    'already built', 'we have', 'i\'ve created', 'i\'ve added', 'i\'ve built',
    'pushed', 'merged', 'deployed', 'shipped', 'released', 'tested',
    'verified', 'confirmed working', 'all good', 'looks good',
  ],
  [CATEGORIES.PENDING]: [
    'todo', 'to do', 'next step', 'still need', 'remaining', 'not yet',
    'haven\'t', 'need to', 'will do', 'plan to', 'going to', 'upcoming',
    'backlog', 'later', 'after this', 'then we', 'next up', 'outstanding',
    'blocked', 'waiting on', 'depends on',
  ],
  [CATEGORIES.BUG]: [
    'error', 'bug', 'not working', 'fails', 'broken', 'crash', 'exception',
    'stack trace', 'traceback', 'undefined', 'null', 'nan', 'typeerror',
    'referenceerror', 'syntaxerror', 'unexpected', 'issue', 'problem',
    'regression', 'doesn\'t work', 'won\'t', 'can\'t', 'unable to',
  ],
  [CATEGORIES.DECISION]: [
    'decided', 'let\'s go with', 'chose', 'we\'ll use', 'going with',
    'picked', 'selected', 'opted for', 'trade-off', 'tradeoff', 'pros and cons',
    'instead of', 'rather than', 'over', 'because', 'the reason',
    'agreed on', 'consensus', 'decision',
  ],
  [CATEGORIES.NOISE]: [
    'hello', 'hi', 'hey', 'thanks', 'thank you', 'great', 'awesome',
    'perfect', 'cool', 'ok', 'okay', 'sure', 'got it', 'understood',
    'sounds good', 'makes sense', 'absolutely', 'definitely', 'no problem',
    'you\'re welcome', 'glad to help', 'happy to help', 'of course',
  ],
};

// ─── Stage 1: Classify ──────────────────────────────────────────────

/**
 * Classify a single turn by matching against keyword banks.
 * @param {Turn} turn
 * @returns {ClassifiedTurn}
 */
function classifyTurn(turn) {
  const lowerContent = turn.content.toLowerCase();
  const categories = [];

  // Check for code blocks first
  if (turn.content.includes('```')) {
    categories.push(CATEGORIES.CODE);
  }

  // Match against keyword banks
  for (const [category, keywords] of Object.entries(KEYWORD_BANKS)) {
    if (category === CATEGORIES.NOISE && turn.content.length > 100) {
      // Long messages are unlikely to be pure noise
      continue;
    }
    const matches = keywords.filter(kw => lowerContent.includes(kw));
    if (matches.length > 0) {
      categories.push(category);
    }
  }

  // If only noise was detected and the message is short, it's noise
  if (categories.length === 1 && categories[0] === CATEGORIES.NOISE && turn.content.length < 50) {
    return { ...turn, categories: [CATEGORIES.NOISE], priority: 0 };
  }

  // Remove noise if other categories were also detected
  const filtered = categories.filter(c => c !== CATEGORIES.NOISE);

  // If nothing matched, tag as uncategorized (still included)
  if (filtered.length === 0 && categories.length === 0) {
    // Untagged — include but lower priority
    return { ...turn, categories: [], priority: 0.3 };
  }

  return {
    ...turn,
    categories: filtered.length > 0 ? filtered : categories,
    priority: filtered.length > 0 ? 0.5 : 0,
  };
}

/**
 * Classify all turns in a conversation.
 * @param {Turn[]} turns
 * @returns {ClassifiedTurn[]}
 */
function classifyConversation(turns) {
  return turns.map(classifyTurn);
}

// ─── Stage 2: Prioritize ────────────────────────────────────────────

/**
 * Apply recency bias and deduplicate classified turns.
 * @param {ClassifiedTurn[]} classified
 * @returns {ClassifiedTurn[]}
 */
function prioritizeTurns(classified) {
  const total = classified.length;
  if (total === 0) return [];

  return classified
    .map((turn, i) => {
      // Recency: linear ramp from 0.2 (oldest) to 1.0 (newest)
      const recency = 0.2 + 0.8 * (i / Math.max(total - 1, 1));

      // Category importance multiplier
      let importance = 1.0;
      if (turn.categories.includes(CATEGORIES.BUG)) importance = 1.3;
      if (turn.categories.includes(CATEGORIES.DECISION)) importance = 1.2;
      if (turn.categories.includes(CATEGORIES.PENDING)) importance = 1.1;
      if (turn.categories.includes(CATEGORIES.NOISE)) importance = 0;

      return {
        ...turn,
        priority: turn.priority * recency * importance,
      };
    })
    .filter(t => !t.categories.includes(CATEGORIES.NOISE))
    .sort((a, b) => b.priority - a.priority);
}

// ─── Stage 3: Compress ──────────────────────────────────────────────

/**
 * Group turns by category and compress based on level.
 * @param {ClassifiedTurn[]} prioritized
 * @param {"minimal"|"balanced"|"aggressive"} level
 * @returns {ContextSections}
 */
function compressTurns(prioritized, level) {
  const groups = {
    requirements: [],
    architecture: [],
    completed: [],
    pending: [],
    bugs: [],
    decisions: [],
    codeContext: [],
  };

  // Group turns by their primary category
  for (const turn of prioritized) {
    const content = turn.content;

    if (turn.categories.includes(CATEGORIES.REQUIREMENT)) {
      groups.requirements.push(content);
    }
    if (turn.categories.includes(CATEGORIES.ARCHITECTURE)) {
      groups.architecture.push(content);
    }
    if (turn.categories.includes(CATEGORIES.COMPLETED)) {
      groups.completed.push(content);
    }
    if (turn.categories.includes(CATEGORIES.PENDING)) {
      groups.pending.push(content);
    }
    if (turn.categories.includes(CATEGORIES.BUG)) {
      groups.bugs.push(content);
    }
    if (turn.categories.includes(CATEGORIES.DECISION)) {
      groups.decisions.push(content);
    }
    if (turn.categories.includes(CATEGORIES.CODE)) {
      groups.codeContext.push(content);
    }
  }

  // Apply compression strategy per level
  const sections = {};
  for (const [key, items] of Object.entries(groups)) {
    if (items.length === 0) {
      sections[key] = '';
      continue;
    }

    switch (level) {
      case COMPRESSION.MINIMAL:
        // Keep everything, just deduplicate and join
        sections[key] = deduplicateItems(items).join('\n\n');
        break;

      case COMPRESSION.BALANCED:
        // Summarize: take key sentences, limit code blocks
        sections[key] = balancedCompress(items, key);
        break;

      case COMPRESSION.AGGRESSIVE:
        // Bullet points only, no code
        sections[key] = aggressiveCompress(items, key);
        break;

      default:
        sections[key] = deduplicateItems(items).join('\n\n');
    }
  }

  return sections;
}

/**
 * Remove near-duplicate items (exact match after normalization).
 * @param {string[]} items
 * @returns {string[]}
 */
function deduplicateItems(items) {
  const seen = new Set();
  return items.filter(item => {
    const normalized = item.toLowerCase().replace(/\s+/g, ' ').trim();
    // Use first 100 chars as fingerprint to catch restated ideas
    const fingerprint = normalized.slice(0, 100);
    if (seen.has(fingerprint)) return false;
    seen.add(fingerprint);
    return true;
  });
}

/**
 * Balanced compression: extract key sentences, trim code blocks to signatures.
 * @param {string[]} items
 * @param {string} sectionKey
 * @returns {string}
 */
function balancedCompress(items, sectionKey) {
  const deduped = deduplicateItems(items);

  return deduped.map(item => {
    // For code context, reduce to signatures/filenames
    if (sectionKey === 'codeContext') {
      return compressCodeBlock(item);
    }

    // For other sections, take first 3 sentences per item
    const sentences = item.split(/(?<=[.!?])\s+/);
    if (sentences.length <= 3) return item;
    return sentences.slice(0, 3).join(' ') + '…';
  }).join('\n\n');
}

/**
 * Aggressive compression: bullet-point summary, no code.
 * @param {string[]} items
 * @param {string} sectionKey
 * @returns {string}
 */
function aggressiveCompress(items, sectionKey) {
  if (sectionKey === 'codeContext') {
    // Extract only file names and function names
    const mentions = new Set();
    for (const item of items) {
      // Match file-like patterns
      const files = item.match(/[\w-]+\.\w{1,5}/g) || [];
      files.forEach(f => mentions.add(f));
      // Match function-like patterns
      const funcs = item.match(/(?:function|const|let|var|def|class)\s+(\w+)/g) || [];
      funcs.forEach(f => mentions.add(f));
    }
    return mentions.size > 0
      ? '- ' + Array.from(mentions).join('\n- ')
      : '';
  }

  // For all other sections, extract the first sentence of each item
  const deduped = deduplicateItems(items);
  return deduped.map(item => {
    const firstSentence = item.split(/(?<=[.!?])\s+/)[0];
    return '- ' + truncate(firstSentence, 150);
  }).join('\n');
}

/**
 * Compress a code block: keep language tag, function/class signatures, remove bodies.
 * @param {string} text
 * @returns {string}
 */
function compressCodeBlock(text) {
  const { codeBlocks, textWithoutCode } = extractCodeBlocks(text);

  const compressed = codeBlocks.map(block => {
    // Extract language from opening fence
    const langMatch = block.match(/^```(\w*)/);
    const lang = langMatch ? langMatch[1] : '';

    // Remove fences
    const inner = block.replace(/^```\w*\n?/, '').replace(/\n?```$/, '');

    // Extract signatures only (lines with function/class/const/def/import)
    const signatureLines = inner.split('\n').filter(line =>
      /^\s*(export\s+)?(function|class|const|let|var|def|import|from|interface|type|struct|enum)\s/.test(line) ||
      /^\s*(public|private|protected|static|async)\s/.test(line)
    );

    if (signatureLines.length > 0) {
      return '```' + lang + '\n' + signatureLines.join('\n') + '\n```';
    }

    // If no signatures found, truncate to first 5 lines
    const lines = inner.split('\n');
    if (lines.length <= 5) return block;
    return '```' + lang + '\n' + lines.slice(0, 5).join('\n') + '\n// ... (' + (lines.length - 5) + ' more lines)\n```';
  });

  // Combine non-code text summary with compressed code
  const textSummary = textWithoutCode.replace(/\[CODE_BLOCK\]/g, '').trim();
  const parts = [];
  if (textSummary) parts.push(truncate(textSummary, 200));
  parts.push(...compressed);
  return parts.join('\n\n');
}

// ─── Stage 4: Template ──────────────────────────────────────────────

/**
 * Assemble the final continuation prompt from compressed sections.
 * @param {ContextSections} sections
 * @param {string} sourceAI - Display name of the source platform
 * @param {string} [customTemplate] - User's custom template (optional)
 * @param {string} [targetAI] - ID of the target platform (optional)
 * @returns {string}
 */
function assemblePrompt(sections, sourceAI, customTemplate, targetAI) {
  const template = customTemplate || (typeof getHandoffProfile === 'function' ? getHandoffProfile(targetAI) : DEFAULT_TEMPLATE);

  // Build sections block
  const sectionEntries = [
    { label: 'Project Requirements', content: sections.requirements },
    { label: 'Architecture & Tech Stack', content: sections.architecture },
    { label: 'Work Completed', content: sections.completed },
    { label: 'Pending Tasks', content: sections.pending },
    { label: 'Known Bugs / Issues', content: sections.bugs },
    { label: 'Key Decisions Made', content: sections.decisions },
    { label: 'Relevant Code Context', content: sections.codeContext },
  ];

  const sectionsText = sectionEntries
    .filter(s => s.content && s.content.trim())
    .map(s => `## ${s.label}\n${s.content}`)
    .join('\n\n');

  // Extract last pending task for the "immediate next task" line
  const lastPending = sections.pending
    ? sections.pending.split('\n').filter(l => l.trim()).pop() || 'Continue where we left off.'
    : 'Continue where we left off.';

  return template
    .replace('{sourceAI}', sourceAI)
    .replace('{sections}', sectionsText)
    .replace('{lastPending}', lastPending);
}

// ─── Public API: Run Full Pipeline ───────────────────────────────────

/**
 * Run the full context pipeline: Classify → Prioritize → Compress → Template.
 * @param {Turn[]} turns
 * @param {string} sourceAI - Platform ID
 * @param {"minimal"|"balanced"|"aggressive"} compressionLevel
 * @param {string} [customTemplate]
 * @param {string} [targetAI]
 * @returns {CompressedContext}
 */
function runContextPipeline(turns, sourceAI, compressionLevel, customTemplate, targetAI) {
  // Stage 1: Classify
  const classified = classifyConversation(turns);

  // Stage 2: Prioritize
  const prioritized = prioritizeTurns(classified);

  // Stage 3: Compress
  const sections = compressTurns(prioritized, compressionLevel);

  // Stage 4: Template
  const displayName = PLATFORM_NAMES[sourceAI] || sourceAI;
  const continuationPrompt = assemblePrompt(sections, displayName, customTemplate, targetAI);

  return {
    snapshotId: '', // Set by caller after snapshot is saved
    createdAt: Date.now(),
    sections,
    continuationPrompt,
    tokenEstimate: estimateTokens(continuationPrompt),
  };
}
