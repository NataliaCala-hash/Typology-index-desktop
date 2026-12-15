// web/app/ortho_v2.js
window.OrthographyBlock = (() => {
  function attach(textareaEl, getRulesFn, getFontFamilyFn) {
    let keyBuffer = '';
    let bufferTimer = null;

    function applyFont() {
      const fontName = getFontFamilyFn ? getFontFamilyFn() : '';
      if (fontName) {
        textareaEl.style.fontFamily = `"${fontName}", "Noto Sans", sans-serif`;
      }
    }

    textareaEl.addEventListener('keydown', (e) => {
      const rules = getRulesFn() || [];
      // 1. Check explicit modifier shortcuts (e.g., "Ctrl+Alt+K", "Alt+S")
      const comboParts = [];
      if (e.ctrlKey) comboParts.push('Ctrl');
      if (e.altKey) comboParts.push('Alt');
      if (e.shiftKey && e.key.length > 1) comboParts.push('Shift');
      if (!['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) {
        comboParts.push(e.key.length === 1 ? e.key.toUpperCase() : e.key);
      }
      const combo = comboParts.join('+');

      const shortcutRule = rules.find((r) => r.type === 'shortcut' && r.trigger.toLowerCase() === combo.toLowerCase());
      if (shortcutRule) {
        e.preventDefault();
        insertAtCursor(textareaEl, shortcutRule.output);
        keyBuffer = '';
        return;
      }
    });

    textareaEl.addEventListener('input', () => {
      const rules = (getRulesFn() || [])
        .filter((r) => r.type !== 'shortcut' && r.trigger)
        .sort((a, b) => b.trigger.length - a.trigger.length); // Longest sequence first

      const pos = textareaEl.selectionStart;
      const before = textareaEl.value.slice(0, pos);
      const after = textareaEl.value.slice(pos);

      for (const rule of rules) {
        if (before.endsWith(rule.trigger)) {
          const nextBefore = before.slice(0, before.length - rule.trigger.length) + rule.output;
          textareaEl.value = nextBefore + after;
          textareaEl.selectionStart = textareaEl.selectionEnd = nextBefore.length;
          break;
        }
      }
    });

    applyFont();
    return { refreshFont: applyFont };
  }

  function insertAtCursor(el, text) {
    const start = el.selectionStart;
    const end = el.selectionEnd;
    el.value = el.value.slice(0, start) + text + el.value.slice(end);
    el.selectionStart = el.selectionEnd = start + text.length;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }

  return { attach };
})();