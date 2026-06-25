/**
 * ContextOS — Context Viewer Component
 * Renders the extracted context as collapsible sections.
 */

const ContextViewer = {
  /**
   * Section display configuration.
   */
  SECTION_CONFIG: [
    { key: 'requirements', label: 'Requirements', icon: '📋' },
    { key: 'architecture', label: 'Architecture & Tech Stack', icon: '🏗️' },
    { key: 'completed', label: 'Work Completed', icon: '✅' },
    { key: 'pending', label: 'Pending Tasks', icon: '📝' },
    { key: 'bugs', label: 'Known Bugs / Issues', icon: '🐛' },
    { key: 'decisions', label: 'Key Decisions', icon: '⚖️' },
    { key: 'codeContext', label: 'Code Context', icon: '💻' },
  ],

  /**
   * Render the context viewer with snapshot and compressed data.
   * @param {{ snapshot: Object, compressed: CompressedContext }} data
   */
  render(data) {
    const { snapshot, compressed } = data;
    const viewer = (document.getElementById('context-viewer') as any);
    const title = (document.getElementById('context-title') as any);
    const meta = (document.getElementById('context-meta') as any);
    const sectionsEl = (document.getElementById('context-sections') as any);

    // Set title
    title.textContent = snapshot.title || 'Extracted Context';

    // Set metadata
    const platformName = PLATFORM_NAMES[snapshot.sourceAI] || snapshot.sourceAI;
    meta.innerHTML = '';

    const items = [
      `From ${sanitizeText(platformName)}`,
      `${snapshot.turnCount} turns`,
      `~${compressed.tokenEstimate} tokens`,
    ];

    items.forEach(text => {
      const span = document.createElement('span');
      span.textContent = text;
      meta.appendChild(span);
    });

    // Render sections
    sectionsEl.innerHTML = '';
    const sections = compressed.sections;

    this.SECTION_CONFIG.forEach(config => {
      const content = sections[config.key];
      if (!content || !content.trim()) return;

      const section = this._createSection(config, content);
      sectionsEl.appendChild(section);
    });

    // Show viewer
    viewer.classList.remove('hidden');
  },

  /**
   * Create a collapsible section element.
   * @param {{ key: string, label: string, icon: string }} config
   * @param {string} content
   * @returns {HTMLElement}
   */
  _createSection(config, content) {
    const section = document.createElement('div');
    section.className = 'section';
    section.setAttribute('data-section', config.key);

    // Header
    const header = document.createElement('div');
    header.className = 'section-header';
    header.addEventListener('click', () => {
      section.classList.toggle('expanded');
    });

    const label = document.createElement('span');
    label.className = 'section-label';
    label.textContent = `${config.icon} ${config.label}`;

    const chevron = document.createElement('span');
    chevron.className = 'section-chevron';
    chevron.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';

    header.appendChild(label);
    header.appendChild(chevron);

    // Content
    const contentWrapper = document.createElement('div');
    contentWrapper.className = 'section-content';

    const textEl = document.createElement('div');
    textEl.className = 'section-text';
    textEl.textContent = content;

    contentWrapper.appendChild(textEl);

    section.appendChild(header);
    section.appendChild(contentWrapper);

    return section;
  },

  /**
   * Hide the context viewer.
   */
  hide() {
    (document.getElementById('context-viewer') as any).classList.add('hidden');
  },
};
