function injectScholarButtons() {
  const results = document.querySelectorAll('.gs_r.gs_or.gs_scl');
  results.forEach((card) => {
    if (card.dataset.typologyBound) return;
    card.dataset.typologyBound = 'true';

    const titleEl = card.querySelector('.gs_rt a') || card.querySelector('.gs_rt');
    const metaEl = card.querySelector('.gs_a');
    const snippetEl = card.querySelector('.gs_rs');
    const pdfLinkEl = card.querySelector('.gs_or_ggsm a');
    const footerEl = card.querySelector('.gs_fl');

    if (!footerEl || !titleEl) return;

    const btn = document.createElement('a');
    btn.href = '#';
    btn.textContent = 'Send to Typology Index';
    btn.style.marginLeft = '10px';
    btn.style.fontWeight = '600';
    btn.style.color = '#1a73e8';

    btn.addEventListener('click', (e) => {
      e.preventDefault();
      btn.textContent = 'Sending...';

      const payload = {
        title: titleEl.textContent.replace(/^\[PDF\]\s*/i, '').trim(),
        authors: metaEl ? metaEl.textContent.trim() : '',
        snippet: snippetEl ? snippetEl.textContent.trim() : '',
        scholarUrl: titleEl.href || window.location.href,
        pdfUrl: pdfLinkEl ? pdfLinkEl.href : (titleEl.href?.endsWith('.pdf') ? titleEl.href : '')
      };

      chrome.runtime.sendMessage({ type: 'SEND_SCHOLAR_PAPER', payload }, (response) => {
        if (response && response.ok) {
          btn.textContent = response.result.pdfSaved
            ? 'Sent (Metadata + PDF)'
            : 'Sent (Metadata only)';
          btn.style.color = '#137333';
        } else {
          btn.textContent = 'App Not Running';
          btn.style.color = '#c5221f';
        }
      });
    });

    footerEl.appendChild(btn);
  });
}

injectScholarButtons();