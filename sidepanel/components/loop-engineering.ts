/**
 * ContextOS — Loop Engineering Component
 * Templates and logic for the Loop Engineering tab.
 * Future Roadmap feature for complex AI chains.
 */

const LoopEngineering = {
  // Common prompts for iteration loops
  TEMPLATES: {
    SECURITY: 'Review this code for security vulnerabilities, injection flaws, and authorization bypasses. Provide a strict analysis.',
    PERFORMANCE: 'Analyze this code for performance bottlenecks. Suggest optimizations for memory usage and execution speed.',
    ACCESSIBILITY: 'Audit this UI code for WCAG accessibility compliance. Check ARIA roles, contrast, and keyboard navigation.',
    MAINTAINABILITY: 'Review this architecture for maintainability, technical debt, and SOLID principles. Suggest refactoring.',
    UX: 'Evaluate this flow from a UX perspective. Suggest improvements for friction points and user mental models.',
  } as Record<string, string>,

  render() {
    const loopPanel = document.getElementById('panel-loop');
    if (!loopPanel) return;

    // Create a simple UI for the loop templates
    const container = document.createElement('div');
    container.className = 'loop-templates';
    container.style.marginTop = '16px';
    container.style.padding = '0 16px';

    const title = document.createElement('h4');
    title.textContent = 'Quick Loop Prompts';
    title.style.marginBottom = '12px';
    title.style.fontSize = '14px';
    title.style.color = 'var(--text-color)';
    container.appendChild(title);

    const list = document.createElement('div');
    list.style.display = 'flex';
    list.style.flexDirection = 'column';
    list.style.gap = '8px';

    for (const [key, prompt] of Object.entries(this.TEMPLATES)) {
      const btn = document.createElement('button');
      btn.className = 'btn btn-secondary';
      btn.style.textAlign = 'left';
      btn.style.padding = '12px';
      btn.style.justifyContent = 'flex-start';
      btn.style.height = 'auto';
      btn.style.fontSize = '13px';
      
      const label = document.createElement('strong');
      label.textContent = key.charAt(0) + key.slice(1).toLowerCase();
      label.style.display = 'block';
      label.style.marginBottom = '4px';

      const desc = document.createElement('span');
      desc.textContent = prompt as string;
      desc.style.color = 'var(--text-muted)';
      desc.style.fontWeight = 'normal';

      btn.appendChild(label);
      btn.appendChild(desc);

      btn.addEventListener('click', () => {
        // Find the prompt editor and prepend the loop text
        const currentPrompt = PromptEditor.getPrompt();
        if (currentPrompt) {
          PromptEditor.setPrompt(`${prompt}\n\n---\n\n${currentPrompt}`);
          
          // Switch to extract tab to show the editor
          const tabs = document.querySelectorAll('.tab');
          tabs.forEach(t => t.classList.remove('active'));
          document.querySelector('[data-tab="extract"]')?.classList.add('active');
          
          const panels = document.querySelectorAll('.tab-panel');
          panels.forEach(p => p.classList.remove('active'));
          document.getElementById('panel-extract')?.classList.add('active');
          
          // Show toast
          (window as any).showToast?.('Loop prompt applied!');
        }
      });

      list.appendChild(btn);
    }

    container.appendChild(list);

    // Remove empty state and append our list
    const emptyState = loopPanel.querySelector('.empty-state');
    if (emptyState) {
      emptyState.replaceWith(container);
    } else {
      loopPanel.appendChild(container);
    }
  }
};
