// web/app/glyph_scanner.js
window.GlyphScanner = (() => {
  // Converts an uploaded image File/Blob into a clean monochrome vector SVG path + glyph metrics
  async function scanImageToGlyph(file, options = {}) {
    const threshold = options.threshold ?? 145;
    const img = await loadImage(file);
    const size = 256;

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);

    // Fit image preserving aspect ratio with padding
    const scale = Math.min((size - 32) / img.width, (size - 32) / img.height);
    const w = Math.round(img.width * scale);
    const h = Math.round(img.height * scale);
    ctx.drawImage(img, Math.round((size - w) / 2), Math.round((size - h) / 2), w, h);

    const { data } = ctx.getImageData(0, 0, size, size);
    // Run-length horizontal scanline vectorization (clean, crisp contours for fonts)
    const step = 2;
    let svgPath = '';
    const scaleToEm = 1000 / size;

    for (let y = 0; y < size; y += step) {
      let runStart = -1;
      for (let x = 0; x <= size; x += step) {
        let isInk = false;
        if (x < size) {
          const idx = (y * size + x) * 4;
          const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
          isInk = lum < threshold;
        }
        if (isInk && runStart === -1) {
          runStart = x;
        } else if (!isInk && runStart !== -1) {
          const x0 = Math.round(runStart * scaleToEm);
          const x1 = Math.round(x * scaleToEm);
          // Font coordinates have Y=0 at baseline and +Y upward
          const yTop = Math.round((size - y) * scaleToEm) - 200;
          const yBot = Math.round((size - (y + step)) * scaleToEm) - 200;
          svgPath += `M${x0} ${yBot}L${x1} ${yBot}L${x1} ${yTop}L${x0} ${yTop}Z `;
          runStart = -1;
        }
      }
    }

    return {
      svgPath: svgPath.trim(),
      previewDataUrl: canvas.toDataURL('image/png'),
      advanceWidth: 680
    };
  }

  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = reject;
      img.src = url;
    });
  }

  // Allocates the next unused Unicode Private Use Area codepoint (U+E000 .. U+F8FF)
  function allocateNextPuaCodepoint(existingGlyphs) {
    const used = new Set((existingGlyphs || []).map((g) => g.codepoint));
    for (let cp = 0xe000; cp <= 0xf8ff; cp++) {
      if (!used.has(cp)) return cp;
    }
    throw new Error('Private Use Area (U+E000..U+F8FF) is full.');
  }

  // Builds an SVG Font & live @font-face so custom PUA glyphs render immediately in every editor
  function registerLiveFont(fontName, glyphs) {
    const glyphTags = glyphs
      .map((g) => {
        const hex = g.codepoint.toString(16).toUpperCase();
        return `<glyph unicode="&#x${hex};" horiz-adv-x="${g.advanceWidth || 680}" d="${g.svgPath}" />`;
      })
      .join('\n');

    const svgFont = `<?xml version="1.0" standalone="no"?>
<svg xmlns="http://www.w3.org/2000/svg">
  <defs>
    <font id="${fontName}" horiz-adv-x="680">
      <font-face font-family="${fontName}" units-per-em="1000" ascent="800" descent="-200" />
      <missing-glyph horiz-adv-x="500" />
      ${glyphTags}
    </font>
  </defs>
</svg>`;

    const encoded = btoa(unescape(encodeURIComponent(svgFont)));
    const styleId = `font-style-${fontName.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    let styleEl = document.getElementById(styleId);
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `
      @font-face {
        font-family: "${fontName}";
        src: url("data:image/svg+xml;base64,${encoded}#${fontName}") format("svg");
      }
    `;
    return svgFont;
  }

  return {
    scanImageToGlyph,
    allocateNextPuaCodepoint,
    registerLiveFont
  };
})();