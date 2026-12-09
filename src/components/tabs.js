/**
 * Tabs — вкладки по паттерну WAI-ARIA Tabs:
 * стрелки ←/→, Home/End переключают вкладку, Tab уводит фокус в панель.
 * Активна только одна вкладка с tabindex="0" («roving tabindex»).
 */
export function initTabs(root) {
  const tabs = [...root.querySelectorAll('[role="tab"]')];
  if (tabs.length === 0) return;

  const select = (nextTab, { focus = true } = {}) => {
    tabs.forEach((tab) => {
      const isSelected = tab === nextTab;
      tab.setAttribute('aria-selected', String(isSelected));
      tab.tabIndex = isSelected ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !isSelected;
    });
    if (focus) nextTab.focus();
  };

  root.addEventListener('click', (event) => {
    const tab = event.target.closest('[role="tab"]');
    if (tab) select(tab);
  });

  root.addEventListener('keydown', (event) => {
    const index = tabs.indexOf(document.activeElement);
    if (index === -1) return;

    const keyMap = {
      ArrowRight: (index + 1) % tabs.length,
      ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    if (!(event.key in keyMap)) return;

    event.preventDefault();
    select(tabs[keyMap[event.key]]);
  });
}
