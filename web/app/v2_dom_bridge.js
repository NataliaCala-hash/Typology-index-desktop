// web/app/v2_dom_bridge.js
// Directly bridges the existing Typology Index DOM & storage to Electron disk persistence and v2 features.
(() => {
  const PINNED_TO_REMOVE = new Set(['otomanguean', 'bantu', 'grassfields bantu']);

  // 1. PERSISTENT STORAGE BRIDGE (Intercepts localStorage & syncs to disk via Electron)
  async function initPersistentStorageBridge() {
    if (!window.typologyDesktop?.loadLibrary) return;

    const diskData = await window.typologyDesktop.loadLibrary();
    if (diskData && diskData.localStorageSnapshot) {
      for (const [k, v] of Object.entries(diskData.localStorageSnapshot)) {
        try {
          if (localStorage.getItem(k) !== v) {
            localStorage.setItem(k, v);
          }
        } catch {}
      }
    }

    // Wrap localStorage.setItem & removeItem so every save in the app writes straight to disk
    const origSetItem = localStorage.setItem.bind(localStorage);
    const origRemoveItem = localStorage.removeItem.bind(localStorage);
    let syncTimer = null;

    function syncAllToDisk() {
      clearTimeout(syncTimer);
      syncTimer = setTimeout(async () => {
        const snapshot = {};
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          snapshot[key] = localStorage.getItem(key);
        }
        const current = await window.typologyDesktop.loadLibrary();
        current.localStorageSnapshot = snapshot;
        await window.typologyDesktop.saveLibrary(current);
      }, 200);
    }

    localStorage.setItem = (k, v) => {
      origSetItem(k, v);
      syncAllToDisk();
    };
    localStorage.removeItem = (k) => {
      origRemoveItem(k);
      syncAllToDisk();
    };

    // Hide the "Internal storage is not available in this view" warning banner
    document.querySelectorAll('p, div, span').forEach((el) => {
      if (el.children.length === 0 && /Internal storage is not available/i.test(el.textContent || '')) {
        el.textContent = 'Persistent Desktop Library active — papers, projects, conlangs, courses, and ontologies save automatically to disk.';
        el.style.color = '#15803d';
      }
    });

    // Listen for papers sent from the Google Scholar Chrome Extension
    window.typologyDesktop.onPaperIngested((paper) => {
      syncAllToDisk();
      // Trigger a refresh of the Saved Papers counter / list if present
      window.dispatchEvent(new CustomEvent('typology:scholar-paper-saved', { detail: paper }));
    });
  }

  // 2. REMOVE OTOMANGUEAN, BANTU, AND GRASSFIELDS BANTU FROM PINNED TOP BAR
  function removePinnedLanguageFamilies() {
    // Target small pill/chip buttons or badges above the family list (without touching the main table/list rows)
    document.querySelectorAll('button, .chip, .pill, .tag, [role="button"]').forEach((el) => {
      const text = (el.textContent || '').trim().toLowerCase();
      if (PINNED_TO_REMOVE.has(text)) {
        el.remove();
      }
    });
  }

  // 3. CONFIGURABLE WEEKS IN COURSES (Adds + Add Week / - Remove Week & Week Count input)
  function enhanceCourseWeeksUI() {
    // Look for the "Fill X empty weeks with a typology outline" button in the Courses -> Weeks tab
    const buttons = [...document.querySelectorAll('button')];
    const fillBtn = buttons.find((b) => /Fill \d+ empty weeks/i.test(b.textContent || ''));
    if (!fillBtn || document.getElementById('v2-week-config-bar')) return;

    const parent = fillBtn.parentElement;
    // Find all week accordion/details blocks inside the same section
    const section = parent.parentElement || document.body;

    function getWeekElements() {
      return [...section.querySelectorAll('details, .week-item, [class*="week"]')].filter((el) =>
        /^[\s▸►▼]*Week\s+\d+/i.test(el.textContent || '')
      );
    }

    const initialWeeks = getWeekElements();
    const currentCount = initialWeeks.length || 10;

    const bar = document.createElement('span');
    bar.id = 'v2-week-config-bar';
    bar.style.cssText = 'display:inline-flex;align-items:center;gap:6px;margin-left:12px;background:#f1f5f9;padding:4px 10px;border-radius:6px;border:1px solid #cbd5e1;font-size:13px;';
    bar.innerHTML = `
      <strong>Weeks:</strong>
      <input id="v2-week-num-input" type="number" min="1" max="52" value="${currentCount}" style="width:54px;padding:3px 6px;border:1px solid #94a3b8;border-radius:4px;" />
      <button type="button" id="v2-add-week" style="padding:3px 8px;background:#1d4ed8;color:#fff;border:none;border-radius:4px;cursor:pointer;">+ Week</button>
      <button type="button" id="v2-sub-week" style="padding:3px 8px;background:#475569;color:#fff;border:none;border-radius:4px;cursor:pointer;">- Week</button>
    `;
    fillBtn.insertAdjacentElement('afterend', bar);

    function setWeekCount(targetCount) {
      targetCount = Math.max(1, Math.min(52, Number(targetCount) || 1));
      const weeks = getWeekElements();
      if (!weeks.length) return;

      const listParent = weeks[0].parentElement;
      const template = weeks[weeks.length - 1];

      if (targetCount > weeks.length) {
        for (let n = weeks.length + 1; n <= targetCount; n++) {
          const clone = template.cloneNode(true);
          // Update "Week X" label inside summary or header
          const summary = clone.querySelector('summary') || clone.firstElementChild || clone;
          summary.innerHTML = summary.innerHTML.replace(/Week\s+\d+/i, `Week ${n}`);
          // Clear any text inputs inside the cloned week
          clone.querySelectorAll('input, textarea').forEach((inp) => { inp.value = ''; });
          listParent.appendChild(clone);
        }
      } else if (targetCount < weeks.length) {
        for (let i = weeks.length - 1; i >= targetCount; i--) {
          weeks[i].remove();
        }
      }

      bar.querySelector('#v2-week-num-input').value = targetCount;
      // Update the tab label ("10 weeks" -> "N weeks") and button text if present
      document.querySelectorAll('button, a, span').forEach((el) => {
        if (/^\d+\s+weeks$/i.test((el.textContent || '').trim())) {
          el.textContent = `${targetCount} weeks`;
        }
      });
      fillBtn.textContent = fillBtn.textContent.replace(/Fill \d+ empty weeks/i, `Fill ${targetCount} empty weeks`);
    }

    bar.querySelector('#v2-add-week').onclick = () => {
      const cur = Number(bar.querySelector('#v2-week-num-input').value) || getWeekElements().length;
      setWeekCount(cur + 1);
    };
    bar.querySelector('#v2-sub-week').onclick = () => {
      const cur = Number(bar.querySelector('#v2-week-num-input').value) || getWeekElements().length;
      setWeekCount(cur - 1);
    };
    bar.querySelector('#v2-week-num-input').onchange = (e) => setWeekCount(e.target.value);
  }

  // 4. LATEX EDITOR & EXPORT INJECTION FOR DOCUMENTS AND PRESENTATIONS
  function enhanceDocsAndPresentationsWithLatex() {
    // A. Documents Toolbar: inject "Edit in LaTeX" & "Export .tex" next to "Export .md"
    const exportMdBtn = [...document.querySelectorAll('button')].find(
      (b) => (b.textContent || '').trim() === 'Export .md'
    );
    if (exportMdBtn && !document.getElementById('v2-doc-latex-btn')) {
      const texBtn = document.createElement('button');
      texBtn.id = 'v2-doc-latex-btn';
      texBtn.type = 'button';
      texBtn.textContent = 'LaTeX Editor / .tex';
      texBtn.className = exportMdBtn.className;
      texBtn.style.cssText = 'margin-left:6px;background:#1e3a8a;color:#fff;border:none;border-radius:4px;padding:4px 10px;cursor:pointer;font-weight:600;';

      texBtn.onclick = () => {
        // Grab active document title and editor content
        const container = exportMdBtn.closest('div')?.parentElement || document.body;
        const titleInput = container.querySelector('input[type="text"], input:not([type])');
        const editorEl = container.querySelector('[contenteditable="true"], textarea');
        const docTitle = titleInput?.value || 'Typology Document';
        const rawText = editorEl ? (editorEl.innerText || editorEl.value || '') : '';

        window.LatexStudio.openLatexEditor(
          {
            title: docTitle,
            sections: [{ heading: docTitle, body: rawText }]
          },
          'document'
        );
      };

      exportMdBtn.insertAdjacentElement('afterend', texBtn);
    }

    // B. Presentations Tab: inject "Edit Slides in LaTeX (Beamer)" next to Slide title / Layout
    const slideTitleLabel = [...document.querySelectorAll('label, div, span')].find(
      (el) => el.children.length === 0 && (el.textContent || '').trim() === 'Slide title'
    );
    if (slideTitleLabel && !document.getElementById('v2-slide-latex-btn')) {
      const slideTexBtn = document.createElement('button');
      slideTexBtn.id = 'v2-slide-latex-btn';
      slideTexBtn.type = 'button';
      slideTexBtn.textContent = 'Edit Presentation in LaTeX (Beamer)';
      slideTexBtn.style.cssText = 'margin:8px 0;background:#1e3a8a;color:#fff;border:none;border-radius:5px;padding:6px 12px;cursor:pointer;font-weight:600;';

      slideTexBtn.onclick = () => {
        const panel = slideTitleLabel.parentElement;
        const inputs = panel ? [...panel.querySelectorAll('input, textarea')] : [];
        const slideTitle = inputs[0]?.value || 'Presentation Slide';
        const bulletsRaw = inputs[1]?.value || '';
        const bullets = bulletsRaw.split('\n').map((l) => l.trim()).filter(Boolean);

        window.LatexStudio.openLatexEditor(
          {
            title: slideTitle,
            frames: [{ title: slideTitle, bullets: bullets.length ? bullets : ['Slide content'] }]
          },
          'presentation'
        );
      };

      slideTitleLabel.insertAdjacentElement('beforebegin', slideTexBtn);
    }
  }

  // Run enhancements on load and whenever tabs/views switch in the SPA
  function runAllDomHooks() {
    removePinnedLanguageFamilies();
    enhanceCourseWeeksUI();
    enhanceDocsAndPresentationsWithLatex();
  }

  window.addEventListener('DOMContentLoaded', async () => {
    await initPersistentStorageBridge();
    runAllDomHooks();

    const observer = new MutationObserver(() => {
      runAllDomHooks();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });
})();