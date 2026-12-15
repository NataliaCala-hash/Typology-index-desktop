// chrome-extension/popup.js
document.getElementById('sendCurrent').addEventListener('click', async () => {
  const statusEl = document.getElementById('status');
  statusEl.textContent = 'Sending...';

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;

  const isPdf = tab.url.toLowerCase().includes('.pdf');
  chrome.runtime.sendMessage(
    {
      type: 'SEND_SCHOLAR_PAPER',
      payload: {
        title: tab.title || 'Captured Document',
        scholarUrl: tab.url,
        pdfUrl: isPdf ? tab.url : ''
      }
    },
    (response) => {
      if (response && response.ok) {
        statusEl.textContent = response.result.pdfSaved
          ? 'Saved PDF and metadata to Typology Index.'
          : 'Saved page metadata to Typology Index.';
      } else {
        statusEl.textContent = response?.error || 'Failed to connect to desktop app.';
      }
    }
  );
});