const DESKTOP_ENDPOINT = 'http://127.0.0.1:48921/api/ingest-paper';

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function fetchPdfAsBase64(pdfUrl) {
  if (!pdfUrl) return null;
  try {
    const response = await fetch(pdfUrl, { credentials: 'include' });
    if (!response.ok) return null;
    const contentType = response.headers.get('content-type') || '';
    const buffer = await response.arrayBuffer();
    // Verify PDF magic header (%PDF) in case server returns HTML login wall
    const header = new TextDecoder().decode(buffer.slice(0, 5));
    if (!contentType.includes('pdf') && !header.startsWith('%PDF')) {
      return null;
    }
    return arrayBufferToBase64(buffer);
  } catch (err) {
    console.warn('PDF fetch failed:', err);
    return null;
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'SEND_SCHOLAR_PAPER') {
    (async () => {
      try {
        const pdfBase64 = await fetchPdfAsBase64(message.payload.pdfUrl);
        const res = await fetch(DESKTOP_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...message.payload,
            pdfBase64
          })
        });
        const result = await res.json();
        sendResponse({ ok: true, result });
      } catch (err) {
        sendResponse({
          ok: false,
          error: 'Could not reach Typology Index desktop app. Make sure it is open.'
        });
      }
    })();
    return true; // Keep message channel open for async response
  }
});