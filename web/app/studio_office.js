// web/app/studio_office.js
// Sequential Multi-Page Word/Google-Docs Style Document Editor (with Unified Style Sheet for Linguistics Templates
// & Handwritten Notes Picture-to-Text OCR Importer), Multi-Sheet Excel-Grade Spreadsheet Engine,
// and PowerPoint-Style Beamer Slide Studio.
window.StudioOffice = (() => {
  const PAGE_SIZES = {
    letter: {
      label: 'US Letter (8.5" × 11")',
      widthPx: 816,
      minHeightPx: 1056,
      marginPx: 96,
      geometryTex: 'letterpaper, margin=1in'
    },
    a4: {
      label: 'A4 (210mm × 297mm)',
      widthPx: 794,
      minHeightPx: 1123,
      marginPx: 90,
      geometryTex: 'a4paper, margin=25mm'
    }
  };

  // ==================== HANDWRITING IMAGE PREPROCESSOR & TESSERACT OCR ENGINE ====================
  let tesseractLoadPromise = null;

  function ensureTesseractLoaded() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (tesseractLoadPromise) return tesseractLoadPromise;
    tesseractLoadPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
      script.onload = () => resolve(window.Tesseract);
      script.onerror = () => {
        tesseractLoadPromise = null;
        reject(new Error('Could not load Tesseract.js OCR library. Check internet connection or install tesseract.js locally.'));
      };
      document.head.appendChild(script);
    });
    return tesseractLoadPromise;
  }

  function preprocessHandwritingToCanvas(imgEl, canvasEl, opts = {}) {
    const contrast = Number(opts.contrast ?? 1.45);
    const threshold = Number(opts.threshold ?? 0); // 0 = grayscale enhanced; >0 = binary threshold (1..255)
    const rotateDeg = Number(opts.rotateDeg ?? 0) % 360;

    const srcW = imgEl.naturalWidth || imgEl.width || 800;
    const srcH = imgEl.naturalHeight || imgEl.height || 600;
    const swap = rotateDeg === 90 || rotateDeg === 270;
    canvasEl.width = swap ? srcH : srcW;
    canvasEl.height = swap ? srcW : srcH;

    const ctx = canvasEl.getContext('2d');
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvasEl.width, canvasEl.height);
    ctx.translate(canvasEl.width / 2, canvasEl.height / 2);
    ctx.rotate((rotateDeg * Math.PI) / 180);
    ctx.drawImage(imgEl, -srcW / 2, -srcH / 2, srcW, srcH);
    ctx.restore();

    const imgData = ctx.getImageData(0, 0, canvasEl.width, canvasEl.height);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      // Luminance grayscale
      let lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      // Contrast stretch around midpoint 128
      lum = (lum - 128) * contrast + 128;
      lum = Math.max(0, Math.min(255, lum));
      if (threshold > 0) {
        lum = lum >= threshold ? 255 : 0;
      }
      d[i] = d[i + 1] = d[i + 2] = lum;
    }
    ctx.putImageData(imgData, 0, 0);
    return canvasEl;
  }

  async function runHandwritingOcr(canvasEl, langCode = 'eng', onProgress = () => {}) {
    const Tesseract = await ensureTesseractLoaded();
    const res = await Tesseract.recognize(canvasEl, langCode, {
      logger: (m) => {
        if (m.status) {
          const pct = typeof m.progress === 'number' ? ` (${Math.round(m.progress * 100)}%)` : '';
          onProgress(`${m.status}${pct}`);
        }
      }
    });
    return (res?.data?.text || '')
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  // ==================== UNIFIED STYLE SHEET FOR LINGUISTICS TEMPLATES ====================
  const LINGUISTICS_TEMPLATES = {
    'abstract': {
      label: 'Conference Abstract (Unified Style Sheet / LSA / GLOW)',
      docClass: 'article',
      baseFontSize: 11,
      pages: [
        {
          title: 'Page 1 — Title, Phenomenon & Core Data',
          html: `<h1 style="text-align:center;">Title of Conference Abstract (Anonymous)</h1>
<p style="text-align:center;font-style:italic;">Keywords: morphosyntactic alignment, obviation, formal typology, semantic composition</p>
<h2>1. Empirical Puzzle & Claim</h2>
<p>This paper investigates a previously undocumented interaction between clause-level word order and referential prominence in <em>Language X</em>. Following the Unified Style Sheet for Linguistics, object-language forms are italicized, grammatical categories appear in small caps, and idiomatic translations are enclosed in single quotes.</p>
<pre data-raw-latex="\\ex
\\begingl
\\gla Verb-\\textsc{dir} Agent-\\textsc{prox} Patient-\\textsc{obv} //
\\glb stem-3\\textsc{sg}>4\\textsc{sg} noun-\\textsc{prox} noun-\\textsc{obv} //
\\glft \`The proximate agent acts on the obviative patient.' //
\\endgl
\\xe" style="background:var(--th-bg);color:var(--text);padding:8px;border-left:3px solid #38bdf8;font-family:monospace;">(1) Verb-DIR Agent-PROX Patient-OBV
    stem-3SG>4SG noun-PROX noun-OBV
    'The proximate agent acts on the obviative patient.'</pre>
<p>We argue that inverse morphology is triggered whenever an obviative internal argument outranks an external argument on the person/animacy hierarchy (Silverstein 1976; Aissen 1997).</p>`
        },
        {
          title: 'Page 2 — Formal Analysis & References',
          html: `<h2>2. Formal Derivation & Compositional Semantics</h2>
<p>We model the direct-inverse alternation by pairing feature-checking constraints with compositional type-driven interpretation (Heim & Kratzer 1998), ensuring that argument realization preserves scope relations.</p>
<h2>3. Typological Implications</h2>
<p>Cross-linguistic comparison across 35 languages demonstrates that hierarchical indexing correlates with head-marking clause structure (Nichols 1986).</p>
<h2>References</h2>
<p>Aissen, Judith. 1997. On the syntax of obviation. <em>Language</em> 73(4). 705–750.</p>
<p>Heim, Irene & Angelika Kratzer. 1998. <em>Semantics in generative grammar</em>. Malden, MA: Blackwell.</p>
<p>Nichols, Johanna. 1986. Head-marking and dependent-marking grammar. <em>Language</em> 62(1). 56–119.</p>`
        }
      ]
    },

    'journal': {
      label: 'Journal Article (Unified Style Sheet / Language / Linguistic Typology)',
      docClass: 'article',
      baseFontSize: 12,
      pages: [
        {
          title: 'Page 1 — Title, Abstract & Introduction',
          html: `<h1 style="text-align:center;">Title of Linguistic Journal Article</h1>
<p style="text-align:center;"><strong>Author Name</strong><br/><em>Department of Linguistics, University Affiliation</em></p>
<div style="background:var(--th-bg);color:var(--text);border-left:3px solid #38bdf8;padding:10px 14px;margin:12px 0;">
  <strong>Abstract</strong><br/>
  This article examines the cross-linguistic distribution and formal properties of [phenomenon]. Drawing on primary elicitation and a balanced typological sample, we demonstrate that [core generalization] and propose a unified formal account. <em>Keywords:</em> typology, morphosyntax, semantics, fieldwork.
</div>
<h2>1. Introduction</h2>
<p>A central question in linguistic typology and formal grammar is how languages partition [grammatical domain]. In accordance with the Unified Style Sheet for Linguistics, first paragraphs immediately following section headings are unindented, and all cited authors use full given names in the bibliography.</p>`
        },
        {
          title: 'Page 2 — Empirical Data & Typological Sample',
          html: `<h2>2. Empirical Data and Typological Distribution</h2>
<p>Table 1 summarizes the structural distribution across our 60-language sample stratified by macro-area and genealogical family (Dryer 1989).</p>
<h3>2.1 Primary Language Data</h3>
<pre data-raw-latex="\\ex
\\begingl
\\gla Stem-\\textsc{asp}-\\textsc{agr} Noun-\\textsc{case} //
\\glb root-\\textsc{pfv}-3\\textsc{sg} nominal-\\textsc{erg} //
\\glft \`The subject completed the action.' //
\\endgl
\\xe" style="background:var(--th-bg);color:var(--text);padding:8px;border-left:3px solid #38bdf8;font-family:monospace;">(1) Stem-ASP-AGR Noun-CASE
    root-PFV-3SG nominal-ERG
    'The subject completed the action.'</pre>
<p>As shown in (1), agreement morphology tracks grammatical relations independently of linear constituent order.</p>`
        },
        {
          title: 'Page 3 — Formal Analysis, Conclusion & References',
          html: `<h2>3. Formal Analysis</h2>
<p>We formalize the grammatical constraints governing (1) within an explicit syntactic-semantic architecture, deriving both the attested typological patterns and the unattested gaps.</p>
<h2>4. Conclusion</h2>
<p>The empirical patterns documented here provide new evidence for the interaction between morphological locus of marking and semantic compositionality.</p>
<h2>References</h2>
<p>Comrie, Bernard. 1989. <em>Language universals and linguistic typology</em>. 2nd edn. Chicago: University of Chicago Press.</p>
<p>Dryer, Matthew S. 1989. Large linguistic areas and language sampling. <em>Studies in Language</em> 13(2). 257–292.</p>`
        }
      ]
    },

    'book-chapter': {
      label: 'Book Chapter (Unified Style Sheet / Language Science Press / Edited Volume)',
      docClass: 'article',
      baseFontSize: 11,
      pages: [
        {
          title: 'Page 1 — Chapter Header, Abstract & Background',
          html: `<p style="font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:0.6px;">Chapter in Edited Volume</p>
<h1>Chapter Title: Cross-Linguistic Perspectives on [Phenomenon]</h1>
<p><strong>Author Name</strong> (<em>University / Institution</em>)</p>
<div style="background:var(--th-bg);color:var(--text);border:1px solid var(--card-border);padding:10px 14px;margin:12px 0;">
  <strong>Chapter Abstract:</strong> This chapter surveys the morphosyntactic and semantic properties of [phenomenon] across [language family / area], situating the empirical findings within current typological and formal frameworks.
</div>
<h2>1. Introduction and Theoretical Background</h2>
<p>Research on [phenomenon] has long highlighted the tension between surface morphological diversity and underlying structural invariants (Croft 2003; Haspelmath 2010).</p>`
        },
        {
          title: 'Page 2 — Descriptive & Analytical Sections',
          html: `<h2>2. Structural Parameters and Variation</h2>
<p>Across the languages surveyed in this volume, three distinct morphosyntactic strategies emerge:</p>
<ul>
  <li><strong>Strategy A (Head-Marking):</strong> Grammatical relations are indexed directly on the verbal complex.</li>
  <li><strong>Strategy B (Dependent-Marking):</strong> Case enclitics or adpositions flag argument roles on nominal dependents.</li>
  <li><strong>Strategy C (Isolating / Analytical):</strong> Configurational word order and serial verb constructions encode event structure.</li>
</ul>
<h2>3. Synthesis and Open Questions</h2>
<p>These findings invite closer integration between documentary fieldwork corpora and formal ontological representations.</p>
<h2>References</h2>
<p>Croft, William. 2003. <em>Typology and universals</em>. 2nd edn. Cambridge: Cambridge University Press.</p>
<p>Haspelmath, Martin. 2010. Comparative concepts and descriptive categories in crosslinguistic studies. <em>Language</em> 86(3). 663–687.</p>`
        }
      ]
    },

    'book-thesis': {
      label: 'Book / Thesis / Dissertation (Multi-Chapter Monograph — \\documentclass{book})',
      docClass: 'book',
      baseFontSize: 12,
      pages: [
        {
          title: 'Page 1 — Title Page & Front Matter',
          html: `<div style="text-align:center;padding:30px 10px;">
  <h1>A Grammar and Typological Analysis of [Language / Phenomenon]</h1>
  <p style="font-size:14pt;"><strong>Author Name</strong></p>
  <p style="font-style:italic;">A Dissertation / Monograph Submitted in Fulfillment of the Requirements for the Degree of Doctor of Philosophy in Linguistics</p>
  <p>Department of Linguistics • 2026</p>
</div>
<h2>Abstract</h2>
<p>This monograph presents a comprehensive descriptive, typological, and formal investigation of [language/phenomenon], integrating primary textual documentation, acoustic/phonological analysis, morphosyntactic modeling, and formal semantics.</p>`
        },
        {
          title: 'Page 2 — Abbreviations & Notational Conventions',
          html: `<h2>Abbreviations and Glossing Conventions</h2>
<p>Interlinear morpheme-by-morpheme glosses follow the Leipzig Glossing Rules and the Unified Style Sheet for Linguistics:</p>
<ul>
  <li><strong>1, 2, 3, 4</strong> — first, second, third, fourth (obviative) person</li>
  <li><strong>ABS</strong> — absolutive; <strong>ERG</strong> — ergative; <strong>NOM</strong> — nominative; <strong>ACC</strong> — accusative</li>
  <li><strong>DIR</strong> — direct; <strong>INV</strong> — inverse; <strong>PROX</strong> — proximate; <strong>OBV</strong> — obviative</li>
  <li><strong>PFV</strong> — perfective; <strong>IPFV</strong> — imperfective; <strong>TR</strong> — transitive; <strong>ITR</strong> — intransitive</li>
</ul>`
        },
        {
          title: 'Page 3 — Chapter 1: Introduction & Typological Profile',
          html: `<h1>Chapter 1: Introduction and Typological Profile</h1>
<h2>1.1 Genealogical Affiliation and Sociolinguistic Context</h2>
<p>This chapter introduces the genealogical classification, speaker community, and methodological corpus underlying the present study.</p>
<h2>1.2 Overview of Grammatical Architecture</h2>
<p>Subsequent chapters examine the phoneme inventory and prosody (Chapter 2), inflectional and derivational morphology (Chapter 3), clause structure and alignment (Chapter 4), and compositional semantics (Chapter 5).</p>`
        },
        {
          title: 'Page 4 — Chapter 2: Phonology, Morphosyntax & Bibliography',
          html: `<h1>Chapter 2: Phonological and Morphosyntactic Foundations</h1>
<h2>2.1 Segmental Inventory and Phonotactics</h2>
<p>Insert phoneme tables from Spreadsheets and formal phonological rules below.</p>
<h2>2.2 Clause Structure and Formal Constraints</h2>
<p>Insert HPSG AVMs, RRG layered structures, or syntactic derivations from the Visual Tree Studio.</p>
<h2>Bibliography</h2>
<p>Bickel, Balthasar. 2007. Typology in the 21st century: Major current developments. <em>Linguistic Typology</em> 11(1). 239–251.</p>
<p>Dixon, R. M. W. 2010. <em>Basic linguistic theory</em>, vol. 1: <em>Methodology</em>. Oxford: Oxford University Press.</p>`
        }
      ]
    }
  };

  function ensureDocumentPages(doc) {
    if (!Array.isArray(doc.pages) || !doc.pages.length) {
      doc.pages = [
        {
          id: `pg-${Date.now()}`,
          title: 'Page 1',
          html: doc.htmlContent || '<h1>Section 1</h1><p>Start writing your document here, import a Unified Style Sheet for Linguistics template, or click <strong>📷 Import Handwritten Note</strong> to transcribe handwritten paper notes.</p>'
        }
      ];
    }
    doc.pages.forEach((p, idx) => {
      if (!p.id) p.id = `pg-${Date.now()}-${idx}`;
      if (!p.title) p.title = `Page ${idx + 1}`;
    });
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function htmlToLatexBody(html, isBookClass = false) {
    const wrapper = document.createElement('div');
    wrapper.innerHTML = html || '';

    function walk(node) {
      if (node.nodeType === Node.TEXT_NODE) {
        return node.textContent
          .replace(/\\/g, '\\textbackslash{}')
          .replace(/([&%$#_{}])/g, '\\$1');
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return '';

      const tag = node.tagName.toLowerCase();
      if (tag === 'img' || tag === 'details') return '';

      const inner = [...node.childNodes].map(walk).join('');
      const fontSize = node.style?.fontSize;

      let wrapped = inner;
      if (fontSize) {
        const pt = parseFloat(fontSize);
        if (!isNaN(pt)) {
          const lead = (pt * 1.2).toFixed(1);
          wrapped = `{\\fontsize{${pt}pt}{${lead}pt}\\selectfont ${wrapped}}`;
        }
      }

      if (tag === 'b' || tag === 'strong') return `\\textbf{${wrapped}}`;
      if (tag === 'i' || tag === 'em') return `\\textit{${wrapped}}`;
      if (tag === 'u') return `\\underline{${wrapped}}`;
      if (tag === 'h1') return isBookClass ? `\n\\chapter{${wrapped}}\n` : `\n\\section{${wrapped}}\n`;
      if (tag === 'h2') return isBookClass ? `\n\\section{${wrapped}}\n` : `\n\\subsection{${wrapped}}\n`;
      if (tag === 'h3') return isBookClass ? `\n\\subsection{${wrapped}}\n` : `\n\\subsubsection{${wrapped}}\n`;
      if (tag === 'ul') return `\n\\begin{itemize}\n${wrapped}\\end{itemize}\n`;
      if (tag === 'ol') return `\n\\begin{enumerate}\n${wrapped}\\end{enumerate}\n`;
      if (tag === 'li') return `  \\item ${wrapped}\n`;
      if (tag === 'blockquote') return `\n\\begin{quote}\n${wrapped}\n\\end{quote}\n`;
      if (tag === 'pre' && node.dataset.rawLatex) return `\n${node.dataset.rawLatex}\n`;
      if (tag === 'p' || tag === 'div') return `${wrapped}\n\n`;
      return wrapped;
    }

    return walk(wrapper).replace(/\n{3,}/g, '\n\n').trim();
  }

  function compileDocumentToTex(doc) {
    ensureDocumentPages(doc);
    const basePt = Number(doc.baseFontSize) || 11;
    const docClass = doc.docClass || 'article';
    const pageSizeCfg = PAGE_SIZES[doc.pageSize || 'letter'] || PAGE_SIZES.letter;
    const isBook = docClass === 'book' || docClass === 'report';
    const pageBreakCmd = isBook ? '\n\n\\clearpage\n\n' : '\n\n\\newpage\n\n';

    const joinedPagesTex = doc.pages
      .map((pg, idx) => `% --- ${pg.title || `Page ${idx + 1}`} ---\n${htmlToLatexBody(pg.html || '', isBook)}`)
      .join(pageBreakCmd);

    return `\\documentclass[${basePt}pt]{${docClass}}
\\usepackage[utf8]{inputenc}
\\usepackage[T1]{fontenc}
\\usepackage[${pageSizeCfg.geometryTex}]{geometry}
\\usepackage{anyfontsize}
\\usepackage{tipa,expex,forest,amsmath,amssymb,tikz,pgfplots}
\\usepackage[authoryear]{natbib}

% Unified Style Sheet for Linguistics Formatting Conventions
\\setlength{\\parindent}{1.5em}
\\title{${(doc.title || 'Untitled Document').replace(/([&%$#_{}])/g, '\\$1')}}
\\date{\\today}

\\begin{document}
\\maketitle
${isBook ? '\\tableofcontents\n\\clearpage\n' : ''}
${joinedPagesTex}

\\end{document}`;
  }

  // ==================== 1. SEQUENTIAL TOP-TO-BOTTOM WORD-STYLE DOCUMENT EDITOR ====================
  function renderWordEditor(container, ownerObj) {
    if (!Array.isArray(ownerObj.documents)) ownerObj.documents = [];
    if (!ownerObj.documents.length) {
      ownerObj.documents.push({
        id: `doc-${Date.now()}`,
        title: `${ownerObj.name || ownerObj.title || 'Linguistics'} Manuscript`,
        docClass: 'article',
        pageSize: 'letter',
        baseFontSize: 12,
        pages: [
          {
            id: `pg-${Date.now()}-1`,
            title: 'Page 1',
            html: '<h1>1. Introduction</h1><p>Write sequentially from top to bottom across standard US Letter or A4 pages below, import a <strong>Unified Style Sheet for Linguistics</strong> template, or click <strong>📷 Import Handwritten Note</strong> to convert photographed handwritten notes into editable document text.</p>'
          }
        ]
      });
    }

    let activeDocId = ownerObj.documents[0].id;
    let activePageIdx = 0;

    function drawEditor(scrollToPageIdx = null) {
      const doc = ownerObj.documents.find((d) => d.id === activeDocId) || ownerObj.documents[0];
      ensureDocumentPages(doc);
      if (activePageIdx >= doc.pages.length) activePageIdx = doc.pages.length - 1;
      const sizeKey = doc.pageSize && PAGE_SIZES[doc.pageSize] ? doc.pageSize : 'letter';
      const pageCfg = PAGE_SIZES[sizeKey];

      container.innerHTML = `
        <div class="card" style="padding:12px;">
          <!-- Top Document & Unified Style Sheet Template Importer Bar -->
          <div class="row" style="justify-content:space-between;margin-bottom:8px;padding-bottom:8px;border-bottom:1px solid var(--card-border);">
            <div class="row">
              <select id="wd-doc-sel" title="Switch document">
                ${ownerObj.documents.map((d) => `<option value="${d.id}" ${d.id === doc.id ? 'selected' : ''}>${d.title}</option>`).join('')}
              </select>
              <input id="wd-title" value="${escapeHtml(doc.title)}" style="font-weight:700;font-size:14px;width:230px;" />
              <button type="button" class="btn ghost" id="wd-new-doc">+ New Doc</button>
            </div>

            <div class="row">
              <select id="wd-ling-tpl" style="max-width:290px;">
                <option value="">Import Linguistics Style Sheet Template...</option>
                ${Object.entries(LINGUISTICS_TEMPLATES)
                  .map(([k, t]) => `<option value="${k}">${t.label}</option>`)
                  .join('')}
              </select>
              <button type="button" class="btn" id="wd-import-tpl">Import Template</button>
              <button type="button" class="btn secondary" id="wd-toggle-tex">LaTeX (.tex)</button>
            </div>
          </div>

          <!-- Word-Style Formatting, OCR Handwriting Import & Page Dimensions Ribbon -->
          <div class="row" style="background:var(--th-bg);border:1px solid var(--card-border);padding:8px;border-radius:6px;margin-bottom:10px;gap:6px;">
            <label style="font-size:12px;">Paper Size:
              <select id="wd-page-size">
                ${Object.entries(PAGE_SIZES)
                  .map(([k, cfg]) => `<option value="${k}" ${sizeKey === k ? 'selected' : ''}>${cfg.label}</option>`)
                  .join('')}
              </select>
            </label>
            <label style="font-size:12px;">Class:
              <select id="wd-doc-class">
                <option value="article" ${(doc.docClass || 'article') === 'article' ? 'selected' : ''}>article</option>
                <option value="report" ${doc.docClass === 'report' ? 'selected' : ''}>report (Thesis)</option>
                <option value="book" ${doc.docClass === 'book' ? 'selected' : ''}>book (Monograph)</option>
              </select>
            </label>
            <label style="font-size:12px;">Doc Size:
              <select id="wd-base-pt">
                ${[10, 11, 12].map((pt) => `<option value="${pt}" ${Number(doc.baseFontSize) === pt ? 'selected' : ''}>${pt}pt</option>`).join('')}
              </select>
            </label>
            <label style="font-size:12px;">Selection:
              <select id="wd-sel-pt">
                <option value="">Font Size...</option>
                ${[8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48].map((pt) => `<option value="${pt}pt">${pt} pt</option>`).join('')}
              </select>
            </label>
            <button type="button" class="btn ghost wd-cmd" data-cmd="bold"><strong>B</strong></button>
            <button type="button" class="btn ghost wd-cmd" data-cmd="italic"><em>I</em></button>
            <button type="button" class="btn ghost wd-cmd" data-cmd="underline"><u>U</u></button>
            <button type="button" class="btn ghost wd-blk" data-tag="H1">${doc.docClass === 'book' ? 'Chapter' : 'H1'}</button>
            <button type="button" class="btn ghost wd-blk" data-tag="H2">${doc.docClass === 'book' ? 'Section' : 'H2'}</button>
            <button type="button" class="btn ghost wd-cmd" data-cmd="insertUnorderedList">• List</button>
            <button type="button" class="btn ghost wd-cmd" data-cmd="insertOrderedList">1. List</button>
            <button type="button" class="btn ghost" id="wd-ins-visual">+ Tree / AVM / CCG</button>
            <button type="button" class="btn ghost" id="wd-ins-gloss">+ Gloss</button>
            <button type="button" class="btn" id="wd-open-ocr" title="Convert handwritten notes on paper from a picture into document text">📷 Import Handwritten Note</button>
            <button type="button" class="btn secondary" id="wd-add-page" style="margin-left:auto;">+ Add Page Break</button>
          </div>

          <!-- Handwritten Notes Picture-to-Text (OCR) Drawer -->
          <div id="wd-ocr-drawer" class="card" style="display:none;border-left:4px solid #38bdf8;margin-bottom:12px;">
            <div class="row" style="justify-content:space-between;margin-bottom:8px;">
              <div>
                <h3 style="margin:0;">📷 Import Handwritten Notes from Picture (Paper-to-Text OCR)</h3>
                <div style="font-size:12px;color:var(--muted);">
                  Upload a photo/scan of handwritten paper notes (or paste an image with <code>Ctrl+V</code>), enhance ink contrast, recognize sentences, and insert into <strong>Page <span id="ocr-target-pg-num">${activePageIdx + 1}</span></strong>.
                </div>
              </div>
              <button type="button" class="btn danger" id="wd-ocr-close">Close Importer</button>
            </div>

            <div class="row" style="margin-bottom:10px;padding:8px;border-radius:6px;background:var(--th-bg);border:1px solid var(--card-border);">
              <label style="font-size:12px;"><strong>1. Select Image:</strong>
                <input type="file" id="ocr-file-inp" accept="image/*" />
              </label>
              <button type="button" class="btn ghost" id="ocr-paste-btn">📋 Paste Image from Clipboard</button>
              <label style="font-size:12px;">Language:
                <select id="ocr-lang">
                  <option value="eng" selected>English (eng)</option>
                  <option value="spa">Spanish (spa)</option>
                  <option value="fra">French (fra)</option>
                  <option value="deu">German (deu)</option>
                  <option value="por">Portuguese (por)</option>
                  <option value="lat">Latin / IPA Transcription (lat)</option>
                </select>
              </label>
              <label style="font-size:12px;">Ink Contrast:
                <select id="ocr-contrast">
                  <option value="1.0">Normal (1.0x)</option>
                  <option value="1.45" selected>Enhanced Ink (1.45x)</option>
                  <option value="1.9">High Contrast (1.9x)</option>
                </select>
              </label>
              <label style="font-size:12px;">Paper Filter:
                <select id="ocr-threshold">
                  <option value="0" selected>Grayscale Clean</option>
                  <option value="145">B&W Crisp Ink (Threshold 145)</option>
                  <option value="175">Faint Pencil Boost (Threshold 175)</option>
                </select>
              </label>
              <button type="button" class="btn ghost" id="ocr-rotate-btn">↻ Rotate 90°</button>
              <button type="button" class="btn" id="ocr-run-btn" disabled>🔍 Recognize Handwriting</button>
            </div>

            <div id="ocr-status-bar" class="pill" style="margin-bottom:10px;">Select or paste a photo of handwritten notes to begin.</div>

            <div class="grid-2">
              <div>
                <strong style="font-size:12px;display:block;margin-bottom:4px;">Preprocessed Paper Preview (Ink-Enhanced)</strong>
                <div style="border:1px solid var(--card-border);border-radius:6px;background:var(--table-bg);min-height:220px;max-height:320px;overflow:auto;display:flex;align-items:center;justify-content:center;padding:8px;">
                  <canvas id="ocr-preview-canvas" style="max-width:100%;height:auto;display:none;"></canvas>
                  <span id="ocr-empty-hint" style="font-size:12px;color:var(--muted);">No image loaded yet</span>
                </div>
              </div>

              <div style="display:flex;flex-direction:column;">
                <div class="row" style="justify-content:space-between;margin-bottom:4px;">
                  <strong style="font-size:12px;">Transcribed Sentences (Editable Before Inserting)</strong>
                  <select id="ocr-insert-mode" style="font-size:11.5px;padding:3px 6px;">
                    <option value="paragraphs">Insert as Document Paragraphs</option>
                    <option value="fieldwork">Insert as Fieldwork / Quote Block</option>
                    <option value="with-image">Insert Text + Attach Photo Reference</option>
                  </select>
                </div>
                <textarea id="ocr-result-text" rows="10" style="width:100%;flex:1;line-height:1.55;" placeholder="Recognized handwritten sentences will appear here so you can proofread or edit before inserting into the document..."></textarea>
                <div class="row" style="justify-content:flex-end;margin-top:8px;">
                  <button type="button" class="btn secondary" id="ocr-clear-btn">Clear</button>
                  <button type="button" class="btn" id="ocr-insert-doc-btn">✅ Insert Transcribed Text into Document</button>
                </div>
              </div>
            </div>
          </div>

          <!-- Continuous Sequential Top-to-Bottom Page Stack (Theme-Aware Paper Sheets) -->
          <div id="wd-scroll-desk" style="background:var(--workspace-bg);border:1px solid var(--card-border);padding:28px 16px;border-radius:6px;max-height:70vh;overflow:auto;display:flex;flex-direction:column;align-items:center;gap:28px;">
            ${doc.pages
              .map(
                (pg, idx) => `
              <div class="wd-sheet-wrapper" data-pidx="${idx}"
                style="width:${pageCfg.widthPx}px;max-width:100%;min-height:${pageCfg.minHeightPx}px;background:var(--table-bg);color:var(--text);box-shadow:0 8px 24px rgba(0,0,0,0.28);border-radius:3px;display:flex;flex-direction:column;border:${idx === activePageIdx ? '2px solid #38bdf8' : '1px solid var(--card-border)'};">
                <div style="padding:18px ${pageCfg.marginPx}px 10px;border-bottom:1px solid var(--td-border);font-size:11px;color:var(--muted);display:flex;justify-content:space-between;align-items:center;user-select:none;">
                  <span>${escapeHtml(doc.title)} — ${escapeHtml(pg.title)}</span>
                  <div class="row" style="gap:6px;">
                    <span>${pageCfg.label}</span>
                    ${
                      doc.pages.length > 1
                        ? `<button type="button" class="btn danger wd-del-page" data-pidx="${idx}" style="padding:2px 7px;font-size:10.5px;">Remove Page</button>`
                        : ''
                    }
                  </div>
                </div>

                <div class="wd-page-canvas" data-pidx="${idx}" contenteditable="true"
                  style="flex:1;padding:24px ${pageCfg.marginPx}px ${pageCfg.marginPx}px;font-size:${doc.baseFontSize || 12}pt;line-height:1.65;color:var(--text);outline:none;">${pg.html || ''}</div>

                <div style="padding:10px ${pageCfg.marginPx}px 18px;border-top:1px solid var(--td-border);font-size:11px;color:var(--muted);text-align:center;user-select:none;">
                  — Page ${idx + 1} of ${doc.pages.length} —
                </div>
              </div>`
              )
              .join('')}
          </div>

          <!-- Live Compiled LaTeX Drawer -->
          <div id="wd-tex-drawer" style="display:none;margin-top:12px;">
            <div class="row" style="justify-content:space-between;margin-bottom:6px;">
              <strong>Auto-Generated LaTeX Source (All ${doc.pages.length} Pages Combined)</strong>
              <button type="button" class="btn" id="wd-download-tex">Save .tex File</button>
            </div>
            <textarea id="wd-tex-out" class="mono" rows="13" style="width:100%;background:#0b1324;color:#a7f3d0;" readonly></textarea>
          </div>
        </div>
      `;

      const texOut = container.querySelector('#wd-tex-out');

      function getActiveCanvas() {
        return (
          container.querySelector(`.wd-page-canvas[data-pidx="${activePageIdx}"]`) ||
          container.querySelector('.wd-page-canvas')
        );
      }

      function syncAllPages() {
        doc.title = container.querySelector('#wd-title').value;
        doc.pageSize = container.querySelector('#wd-page-size').value;
        doc.docClass = container.querySelector('#wd-doc-class').value;
        doc.baseFontSize = Number(container.querySelector('#wd-base-pt').value);
        container.querySelectorAll('.wd-page-canvas').forEach((el) => {
          const i = Number(el.dataset.pidx);
          if (doc.pages[i]) doc.pages[i].html = el.innerHTML;
        });
        texOut.value = compileDocumentToTex(doc);
        StudioStore.commit();
      }

      container.querySelectorAll('.wd-page-canvas').forEach((el) => {
        el.onfocus = () => {
          const idx = Number(el.dataset.pidx);
          if (activePageIdx !== idx) {
            activePageIdx = idx;
            const pgSpan = container.querySelector('#ocr-target-pg-num');
            if (pgSpan) pgSpan.textContent = String(activePageIdx + 1);
            container.querySelectorAll('.wd-sheet-wrapper').forEach((w) => {
              w.style.border = Number(w.dataset.pidx) === activePageIdx ? '2px solid #38bdf8' : '1px solid var(--card-border)';
            });
          }
        };
        el.oninput = syncAllPages;
      });

      // ==================== HANDWRITTEN NOTES OCR DRAWER LOGIC ====================
      const ocrDrawer = container.querySelector('#wd-ocr-drawer');
      const ocrCanvas = container.querySelector('#ocr-preview-canvas');
      const ocrEmptyHint = container.querySelector('#ocr-empty-hint');
      const ocrStatus = container.querySelector('#ocr-status-bar');
      const ocrRunBtn = container.querySelector('#ocr-run-btn');
      const ocrResultTa = container.querySelector('#ocr-result-text');
      let loadedHandwritingImg = null;
      let loadedDataUrl = '';
      let currentRotate = 0;

      function refreshOcrCanvas() {
        if (!loadedHandwritingImg) return;
        ocrCanvas.style.display = 'block';
        ocrEmptyHint.style.display = 'none';
        preprocessHandwritingToCanvas(loadedHandwritingImg, ocrCanvas, {
          contrast: container.querySelector('#ocr-contrast').value,
          threshold: container.querySelector('#ocr-threshold').value,
          rotateDeg: currentRotate
        });
      }

      function loadImageFromDataUrl(dataUrl) {
        loadedDataUrl = dataUrl;
        currentRotate = 0;
        const img = new Image();
        img.onload = () => {
          loadedHandwritingImg = img;
          ocrRunBtn.disabled = false;
          refreshOcrCanvas();
          ocrStatus.textContent = 'Image loaded & ink-enhanced. Click "Recognize Handwriting" to convert to text.';
        };
        img.src = dataUrl;
      }

      container.querySelector('#wd-open-ocr').onclick = () => {
        ocrDrawer.style.display = ocrDrawer.style.display === 'none' ? 'block' : 'none';
        const pgSpan = container.querySelector('#ocr-target-pg-num');
        if (pgSpan) pgSpan.textContent = String(activePageIdx + 1);
      };
      container.querySelector('#wd-ocr-close').onclick = () => {
        ocrDrawer.style.display = 'none';
      };

      container.querySelector('#ocr-file-inp').onchange = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => loadImageFromDataUrl(reader.result);
        reader.readAsDataURL(file);
      };

      container.querySelector('#ocr-paste-btn').onclick = async () => {
        try {
          const items = await navigator.clipboard.read();
          for (const item of items) {
            const imgType = item.types.find((t) => t.startsWith('image/'));
            if (imgType) {
              const blob = await item.getType(imgType);
              const reader = new FileReader();
              reader.onload = () => loadImageFromDataUrl(reader.result);
              reader.readAsDataURL(blob);
              return;
            }
          }
          ocrStatus.textContent = 'No image found on clipboard. Copy an image first or use Select Image.';
        } catch {
          ocrStatus.textContent = 'Clipboard image read blocked; use Select Image or press Ctrl+V inside this box.';
        }
      };

      ocrDrawer.addEventListener('paste', (e) => {
        const items = e.clipboardData?.items || [];
        for (const item of items) {
          if (item.type.startsWith('image/')) {
            const file = item.getAsFile();
            if (file) {
              const reader = new FileReader();
              reader.onload = () => loadImageFromDataUrl(reader.result);
              reader.readAsDataURL(file);
              e.preventDefault();
              return;
            }
          }
        }
      });

      container.querySelector('#ocr-contrast').onchange = refreshOcrCanvas;
      container.querySelector('#ocr-threshold').onchange = refreshOcrCanvas;
      container.querySelector('#ocr-rotate-btn').onclick = () => {
        currentRotate = (currentRotate + 90) % 360;
        refreshOcrCanvas();
      };

      container.querySelector('#ocr-run-btn').onclick = async () => {
        if (!loadedHandwritingImg) return;
        ocrRunBtn.disabled = true;
        ocrRunBtn.textContent = 'Recognizing...';
        try {
          const lang = container.querySelector('#ocr-lang').value;
          const text = await runHandwritingOcr(ocrCanvas, lang, (msg) => {
            ocrStatus.textContent = `OCR Status: ${msg}`;
          });
          ocrResultTa.value = text;
          ocrStatus.textContent = text
            ? `Recognition complete (${text.split(/\s+/).filter(Boolean).length} words). Review/edit on the right and click Insert.`
            : 'No readable text detected. Try increasing Ink Contrast or switching Paper Filter to B&W Crisp Ink.';
        } catch (err) {
          ocrStatus.textContent = `OCR Error: ${err.message}`;
        } finally {
          ocrRunBtn.disabled = false;
          ocrRunBtn.textContent = '🔍 Recognize Handwriting';
        }
      };

      container.querySelector('#ocr-clear-btn').onclick = () => {
        ocrResultTa.value = '';
      };

      container.querySelector('#ocr-insert-doc-btn').onclick = () => {
        const rawText = ocrResultTa.value.trim();
        if (!rawText) {
          ocrResultTa.focus();
          return;
        }
        const targetCanvas = getActiveCanvas();
        if (!targetCanvas) return;

        const mode = container.querySelector('#ocr-insert-mode').value;
        const lines = rawText
          .split(/\n+/)
          .map((l) => l.trim())
          .filter(Boolean);

        if (mode === 'fieldwork') {
          const bq = document.createElement('blockquote');
          bq.style.cssText = 'border-left:3px solid #38bdf8;padding:8px 12px;margin:10px 0;background:var(--th-bg);';
          bq.innerHTML = `<strong>[Transcribed Handwritten Field Notes]</strong><br/>${lines.map(escapeHtml).join('<br/>')}`;
          targetCanvas.appendChild(bq);
        } else {
          for (const line of lines) {
            const p = document.createElement('p');
            p.textContent = line;
            targetCanvas.appendChild(p);
          }
          if (mode === 'with-image' && loadedDataUrl) {
            const det = document.createElement('details');
            det.style.cssText = 'margin:8px 0;padding:6px 10px;border:1px solid var(--card-border);border-radius:4px;';
            det.innerHTML = `<summary style="cursor:pointer;font-size:12px;color:var(--muted);">📷 Original Handwritten Note Image</summary><img src="${loadedDataUrl}" style="max-width:100%;margin-top:8px;border-radius:4px;" />`;
            targetCanvas.appendChild(det);
          }
        }

        syncAllPages();
        StudioStore.saveNow();
        ocrStatus.textContent = `Inserted transcribed sentences into Page ${activePageIdx + 1}!`;
      };

      // ==================== DOCUMENT MANAGEMENT & FORMATTING EVENTS ====================
      container.querySelector('#wd-doc-sel').onchange = (e) => {
        activeDocId = e.target.value;
        activePageIdx = 0;
        drawEditor();
      };
      container.querySelector('#wd-new-doc').onclick = () => {
        const nd = {
          id: `doc-${Date.now()}`,
          title: `Document ${ownerObj.documents.length + 1}`,
          docClass: 'article',
          pageSize: sizeKey,
          baseFontSize: 12,
          pages: [{ id: `pg-${Date.now()}`, title: 'Page 1', html: '<h1>1. Introduction</h1><p></p>' }]
        };
        ownerObj.documents.push(nd);
        activeDocId = nd.id;
        activePageIdx = 0;
        StudioStore.saveNow();
        drawEditor();
      };

      container.querySelector('#wd-import-tpl').onclick = () => {
        const key = container.querySelector('#wd-ling-tpl').value;
        if (!key || !LINGUISTICS_TEMPLATES[key]) return;
        const tpl = LINGUISTICS_TEMPLATES[key];
        const importedDoc = {
          id: `doc-${Date.now()}`,
          title: tpl.label.split(' (')[0],
          docClass: tpl.docClass,
          pageSize: sizeKey,
          baseFontSize: tpl.baseFontSize,
          pages: tpl.pages.map((p, idx) => ({
            id: `pg-${Date.now()}-${idx}`,
            title: p.title,
            html: p.html
          }))
        };
        ownerObj.documents.unshift(importedDoc);
        activeDocId = importedDoc.id;
        activePageIdx = 0;
        StudioStore.saveNow();
        drawEditor(0);
      };

      container.querySelector('#wd-add-page').onclick = () => {
        syncAllPages();
        const nextNum = doc.pages.length + 1;
        doc.pages.push({
          id: `pg-${Date.now()}`,
          title: `Page ${nextNum}`,
          html: `<h2>${nextNum}. Continuation</h2><p></p>`
        });
        activePageIdx = doc.pages.length - 1;
        StudioStore.saveNow();
        drawEditor(activePageIdx);
      };

      container.querySelectorAll('.wd-del-page').forEach((btn) => {
        btn.onclick = () => {
          syncAllPages();
          const delIdx = Number(btn.dataset.pidx);
          doc.pages.splice(delIdx, 1);
          activePageIdx = Math.max(0, Math.min(activePageIdx, doc.pages.length - 1));
          StudioStore.saveNow();
          drawEditor();
        };
      });

      container.querySelector('#wd-title').oninput = syncAllPages;
      container.querySelector('#wd-page-size').onchange = () => { syncAllPages(); drawEditor(); };
      container.querySelector('#wd-doc-class').onchange = () => { syncAllPages(); drawEditor(); };
      container.querySelector('#wd-base-pt').onchange = () => { syncAllPages(); drawEditor(); };

      container.querySelector('#wd-sel-pt').onchange = (e) => {
        const sizeStr = e.target.value;
        if (!sizeStr) return;
        const sel = window.getSelection();
        if (sel && sel.rangeCount && !sel.isCollapsed) {
          const span = document.createElement('span');
          span.style.fontSize = sizeStr;
          span.textContent = sel.toString();
          const range = sel.getRangeAt(0);
          range.deleteContents();
          range.insertNode(span);
        }
        e.target.value = '';
        syncAllPages();
      };

      container.querySelectorAll('.wd-cmd').forEach((b) => {
        b.onclick = () => { document.execCommand(b.dataset.cmd, false, null); syncAllPages(); };
      });
      container.querySelectorAll('.wd-blk').forEach((b) => {
        b.onclick = () => { document.execCommand('formatBlock', false, b.dataset.tag); syncAllPages(); };
      });

      container.querySelector('#wd-ins-gloss').onclick = () => {
        const targetCanvas = getActiveCanvas();
        if (!targetCanvas) return;
        const pre = document.createElement('pre');
        pre.dataset.rawLatex = StudioLatex.LATEX_SNIPPETS.gloss;
        pre.style.cssText = 'background:var(--th-bg);color:var(--text);padding:8px;border-left:3px solid #38bdf8;font-family:monospace;';
        pre.textContent = '[Interlinear Gloss Block — Translates to expex LaTeX]';
        targetCanvas.appendChild(pre);
        syncAllPages();
      };

      container.querySelector('#wd-ins-visual').onclick = () => {
        const targetCanvas = getActiveCanvas();
        if (!targetCanvas) return;
        StudioLatex.openVisualStructureBuilder((tex) => {
          const pre = document.createElement('pre');
          pre.dataset.rawLatex = tex;
          pre.style.cssText = 'background:var(--th-bg);color:var(--text);padding:8px;border-left:3px solid #38bdf8;font-family:monospace;';
          pre.textContent = tex;
          targetCanvas.appendChild(pre);
          syncAllPages();
        });
      };

      container.querySelector('#wd-toggle-tex').onclick = () => {
        const d = container.querySelector('#wd-tex-drawer');
        d.style.display = d.style.display === 'none' ? 'block' : 'none';
        syncAllPages();
      };

      container.querySelector('#wd-download-tex').onclick = () => {
        window.typologyDesktop?.exportFile({
          defaultName: `${doc.title.replace(/\W+/g, '_')}.tex`,
          content: compileDocumentToTex(doc),
          isBase64: false
        });
      };

      syncAllPages();

      if (scrollToPageIdx !== null) {
        const sheetEl = container.querySelector(`.wd-sheet-wrapper[data-pidx="${scrollToPageIdx}"]`);
        if (sheetEl) sheetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }

    drawEditor();
  }

  // ==================== 2. MULTI-SHEET EXCEL-GRADE SPREADSHEET ENGINE ====================
  function renderExcelEditor(container, ownerObj, preferredSheetId = null) {
    if (!Array.isArray(ownerObj.spreadsheets)) ownerObj.spreadsheets = [];
    if (!ownerObj.spreadsheets.length) {
      ownerObj.spreadsheets.push({
        id: `sheet-${Date.now()}`,
        title: 'Typological Paradigm Matrix',
        rows: [
          ['Category / Tier', 'Form / Affix', 'Semantic Core', 'Agreement / Concord', 'Example'],
          ['Class I', 'a-', 'Human / Rational', 'Subject / Object', 'a-kʼat'],
          ['Class II', 'mu-', 'Plants / Trees', 'Subject / Object', 'mu-tʼu'],
          ['Count', '', '', '', '=COUNTA(A2:A3)']
        ]
      });
    }

    let activeSheetId = preferredSheetId && ownerObj.spreadsheets.some((s) => s.id === preferredSheetId)
      ? preferredSheetId
      : ownerObj.spreadsheets[0].id;

    let selectedCell = { r: 1, c: 0 };

    function colLettersToIndex(letters) {
      let idx = 0;
      for (let i = 0; i < letters.length; i++) {
        idx = idx * 26 + (letters.charCodeAt(i) - 64);
      }
      return idx - 1;
    }

    function expandRange(sheet, startRef, endRef, depth) {
      const m1 = startRef.match(/^([A-Z]+)(\d+)$/);
      const m2 = endRef.match(/^([A-Z]+)(\d+)$/);
      if (!m1 || !m2) return [];
      const c1 = colLettersToIndex(m1[1]);
      const r1 = Number(m1[2]) - 1;
      const c2 = colLettersToIndex(m2[1]);
      const r2 = Number(m2[2]) - 1;
      const vals = [];
      for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) {
        for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) {
          vals.push(evalCell(sheet, r, c, depth + 1));
        }
      }
      return vals;
    }

    function evalCell(sheet, r, c, depth = 0) {
      if (depth > 15) return '#CYCLE';
      const raw = sheet.rows[r]?.[c];
      if (raw === undefined || raw === null) return '';
      const str = String(raw);
      if (!str.startsWith('=')) return str;

      try {
        let expr = str.slice(1).trim();

        const fnHandlers = {
          SUM: (arr) => arr.filter((v) => !isNaN(Number(v)) && v !== '').reduce((a, b) => a + Number(b), 0),
          AVERAGE: (arr) => {
            const nums = arr.filter((v) => !isNaN(Number(v)) && v !== '').map(Number);
            return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
          },
          MIN: (arr) => {
            const nums = arr.filter((v) => !isNaN(Number(v)) && v !== '').map(Number);
            return nums.length ? Math.min(...nums) : 0;
          },
          MAX: (arr) => {
            const nums = arr.filter((v) => !isNaN(Number(v)) && v !== '').map(Number);
            return nums.length ? Math.max(...nums) : 0;
          },
          COUNT: (arr) => arr.filter((v) => !isNaN(Number(v)) && v !== '').length,
          COUNTA: (arr) => arr.filter((v) => String(v).trim() !== '').length,
          MEDIAN: (arr) => {
            const nums = arr.filter((v) => !isNaN(Number(v)) && v !== '').map(Number).sort((a, b) => a - b);
            if (!nums.length) return 0;
            const mid = Math.floor(nums.length / 2);
            return nums.length % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
          },
          STDEV: (arr) => {
            const nums = arr.filter((v) => !isNaN(Number(v)) && v !== '').map(Number);
            if (nums.length < 2) return 0;
            const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
            return Math.sqrt(nums.reduce((acc, x) => acc + (x - mean) ** 2, 0) / (nums.length - 1));
          },
          CONCAT: (arr) => `"${arr.join('')}"`
        };

        expr = expr.replace(
          /\b(SUM|AVERAGE|MIN|MAX|COUNT|COUNTA|MEDIAN|STDEV|CONCAT)\(([A-Z]+\d+):([A-Z]+\d+)\)/gi,
          (_m, fnName, sRef, eRef) => {
            const vals = expandRange(sheet, sRef.toUpperCase(), eRef.toUpperCase(), depth);
            return fnHandlers[fnName.toUpperCase()](vals);
          }
        );

        expr = expr.replace(/\b([A-Z]+)(\d+)\b/g, (_m, colL, rowN) => {
          const val = evalCell(sheet, Number(rowN) - 1, colLettersToIndex(colL), depth + 1);
          if (val === '' || val === null) return '0';
          return isNaN(Number(val)) ? JSON.stringify(String(val)) : Number(val);
        });

        const ROUND = (x, d = 0) => Number(Number(x).toFixed(d));
        const ABS = Math.abs;
        const SQRT = Math.sqrt;
        const LOG = Math.log10;
        const LN = Math.log;
        const IF = (cond, a, b) => (cond ? a : b);

        expr = expr.replace(/\^/g, '**');

        const result = Function('ROUND', 'ABS', 'SQRT', 'LOG', 'LN', 'IF', `"use strict"; return (${expr});`)(
          ROUND, ABS, SQRT, LOG, LN, IF
        );
        if (typeof result === 'number') {
          return Number.isFinite(result) ? Number(result.toFixed(4)) : '#DIV/0!';
        }
        return result;
      } catch {
        return '#ERR';
      }
    }

    function toLatexTabular(sheet) {
      const cols = sheet.rows[0]?.length || 1;
      const spec = '|' + Array(cols).fill('l').join('|') + '|';
      const lines = sheet.rows
        .map((r, ri) => r.map((_, ci) => evalCell(sheet, ri, ci)).join(' & ') + ' \\\\ ' + (ri === 0 ? '\\hline' : ''))
        .join('\n');
      return `\\begin{tabular}{${spec}}\n\\hline\n${lines}\n\\hline\n\\end{tabular}`;
    }

    function drawGrid() {
      const sheet = ownerObj.spreadsheets.find((s) => s.id === activeSheetId) || ownerObj.spreadsheets[0];
      if (!Array.isArray(sheet.rows)) {
        sheet.rows = [['Col A', 'Col B', 'Col C'], ['', '', ''], ['', '', '']];
      }
      if (selectedCell.r >= sheet.rows.length) selectedCell.r = 0;
      if (selectedCell.c >= (sheet.rows[0]?.length || 1)) selectedCell.c = 0;

      const activeRaw = sheet.rows[selectedCell.r]?.[selectedCell.c] ?? '';
      const activeLabel = `${String.fromCharCode(65 + selectedCell.c)}${selectedCell.r + 1}`;
      const linkedFeatures = (ownerObj.assignedFeatures || []).filter((af) => af.linkedSheetId === sheet.id);

      container.innerHTML = `
        <div class="card">
          <div class="row" style="justify-content:space-between;margin-bottom:10px;padding-bottom:8px;border-bottom:1px solid var(--card-border);">
            <div class="row">
              <label style="font-size:12.5px;"><strong>Active Sheet:</strong>
                <select id="xl-sheet-select">
                  ${ownerObj.spreadsheets
                    .map((s) => `<option value="${s.id}" ${s.id === sheet.id ? 'selected' : ''}>${s.title}</option>`)
                    .join('')}
                </select>
              </label>
              <input id="xl-title" value="${escapeHtml(sheet.title)}" style="font-weight:700;" title="Rename spreadsheet" />
              <button type="button" class="btn" id="xl-new-sheet">+ New Spreadsheet</button>
              ${ownerObj.spreadsheets.length > 1 ? `<button type="button" class="btn danger" id="xl-del-sheet">Delete Sheet</button>` : ''}
            </div>
            <div class="row">
              <button type="button" class="btn ghost" id="xl-add-row">+ Row</button>
              <button type="button" class="btn ghost" id="xl-add-col">+ Column</button>
              <button type="button" class="btn ghost" id="xl-insert-sum">+ AutoSum Row</button>
              <button type="button" class="btn secondary" id="xl-export-tex">Export LaTeX Table (.tex)</button>
            </div>
          </div>

          ${
            linkedFeatures.length
              ? `<div style="background:var(--th-bg);border:1px solid var(--card-border);padding:6px 10px;border-radius:6px;margin-bottom:8px;font-size:12.5px;">
                  <strong>Linked Typological Features:</strong>
                  ${linkedFeatures.map((lf) => `<span class="pill">${lf.name}</span>`).join(' ')}
                </div>`
              : ''
          }

          <div class="row" style="background:var(--th-bg);border:1px solid var(--card-border);padding:6px 10px;border-radius:6px;margin-bottom:8px;">
            <strong class="mono" style="min-width:44px;color:var(--heading-color);">${activeLabel}</strong>
            <span class="mono" style="color:#38bdf8;font-weight:700;">fx</span>
            <input id="xl-formula-bar" class="mono" value="${String(activeRaw).replace(/"/g, '"')}" style="flex:1;" placeholder="Enter value or formula: =SUM(C2:C4), =AVERAGE(...), =COUNTA(...), =IF(cond, a, b), =ROUND(x, 2)" />
          </div>
          <div style="font-size:11.5px;color:var(--muted);margin-bottom:10px;">
            Supported Excel Functions: <code>=SUM(A1:A5)</code>, <code>=AVERAGE(...)</code>, <code>=MIN(...)</code>, <code>=MAX(...)</code>, <code>=COUNT(...)</code>, <code>=COUNTA(...)</code>, <code>=MEDIAN(...)</code>, <code>=STDEV(...)</code>, <code>=IF(cond, a, b)</code>, <code>=ROUND(x, n)</code>, <code>=ABS(x)</code>, <code>=SQRT(x)</code>, <code>=LOG(x)</code>, <code>+ - * / ^</code>
          </div>

          <div style="overflow:auto;">
            <table>
              <thead>
                <tr><th style="width:40px;">#</th>${sheet.rows[0].map((_, ci) => `<th>${String.fromCharCode(65 + ci)}</th>`).join('')}</tr>
              </thead>
              <tbody>
                ${sheet.rows
                  .map(
                    (row, ri) => `
                  <tr>
                    <td style="background:var(--th-bg);color:var(--th-text);font-weight:700;">${ri + 1}</td>
                    ${row
                      .map((cell, ci) => {
                        const isSel = selectedCell.r === ri && selectedCell.c === ci;
                        const displayVal = isSel ? cell : evalCell(sheet, ri, ci);
                        return `
                        <td style="padding:1px;border:${isSel ? '2px solid #38bdf8' : '1px solid var(--td-border)'};">
                          <input class="xl-cell" data-r="${ri}" data-c="${ci}" value="${String(displayVal).replace(/"/g, '"')}"
                            title="Formula: ${cell}"
                            style="width:100%;border:none;box-shadow:none;padding:6px;background:${ri === 0 ? 'var(--th-bg)' : 'var(--input-bg)'};color:${ri === 0 ? 'var(--th-text)' : 'var(--input-text)'};font-weight:${ri === 0 ? '700' : '400'};" />
                        </td>`;
                      })
                      .join('')}
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>

          <details style="margin-top:10px;"><summary>Live LaTeX <code>tabular</code> Output</summary><pre class="mono" id="xl-tex-pre">${toLatexTabular(sheet)}</pre></details>
        </div>
      `;

      container.querySelector('#xl-sheet-select').onchange = (e) => {
        activeSheetId = e.target.value;
        selectedCell = { r: 1, c: 0 };
        drawGrid();
      };
      container.querySelector('#xl-title').oninput = (e) => {
        sheet.title = e.target.value;
        const opt = container.querySelector(`#xl-sheet-select option[value="${sheet.id}"]`);
        if (opt) opt.textContent = sheet.title;
        StudioStore.commit();
      };
      container.querySelector('#xl-new-sheet').onclick = () => {
        const ns = {
          id: `sheet-${Date.now()}`,
          title: `Sheet ${ownerObj.spreadsheets.length + 1}`,
          rows: [
            ['Category', 'Form / Morpheme', 'Gloss / Function', 'Distribution', 'Example'],
            ['', '', '', '', ''],
            ['', '', '', '', '']
          ]
        };
        ownerObj.spreadsheets.push(ns);
        activeSheetId = ns.id;
        StudioStore.saveNow();
        drawGrid();
      };
      const delSheetBtn = container.querySelector('#xl-del-sheet');
      if (delSheetBtn) {
        delSheetBtn.onclick = () => {
          ownerObj.spreadsheets = ownerObj.spreadsheets.filter((s) => s.id !== sheet.id);
          activeSheetId = ownerObj.spreadsheets[0].id;
          StudioStore.saveNow();
          drawGrid();
        };
      }

      container.querySelector('#xl-add-row').onclick = () => { sheet.rows.push(Array(sheet.rows[0].length).fill('')); StudioStore.saveNow(); drawGrid(); };
      container.querySelector('#xl-add-col').onclick = () => { sheet.rows.forEach((r) => r.push('')); StudioStore.saveNow(); drawGrid(); };
      container.querySelector('#xl-insert-sum').onclick = () => {
        const lastDataRow = sheet.rows.length;
        const newRow = sheet.rows[0].map((_, ci) => {
          if (ci === 0) return 'Total';
          const colL = String.fromCharCode(65 + ci);
          return `=SUM(${colL}2:${colL}${lastDataRow})`;
        });
        sheet.rows.push(newRow);
        StudioStore.saveNow();
        drawGrid();
      };

      const fBar = container.querySelector('#xl-formula-bar');
      fBar.oninput = () => {
        sheet.rows[selectedCell.r][selectedCell.c] = fBar.value;
        StudioStore.commit();
        container.querySelector('#xl-tex-pre').textContent = toLatexTabular(sheet);
      };
      fBar.onkeydown = (e) => { if (e.key === 'Enter') drawGrid(); };

      container.querySelectorAll('.xl-cell').forEach((inp) => {
        const r = Number(inp.dataset.r);
        const c = Number(inp.dataset.c);
        inp.onfocus = () => {
          if (selectedCell.r !== r || selectedCell.c !== c) {
            selectedCell = { r, c };
            drawGrid();
            const refocused = container.querySelector(`.xl-cell[data-r="${r}"][data-c="${c}"]`);
            if (refocused) refocused.focus();
          }
        };
        inp.oninput = () => {
          sheet.rows[r][c] = inp.value;
          fBar.value = inp.value;
          container.querySelector('#xl-tex-pre').textContent = toLatexTabular(sheet);
          StudioStore.commit();
        };
        inp.onkeydown = (e) => {
          if (e.key === 'Enter') {
            selectedCell = { r: Math.min(sheet.rows.length - 1, r + 1), c };
            drawGrid();
          }
        };
      });

      container.querySelector('#xl-export-tex').onclick = () => {
        window.typologyDesktop?.exportFile({ defaultName: `${sheet.title.replace(/\W+/g, '_')}.tex`, content: toLatexTabular(sheet), isBase64: false });
      };
    }

    drawGrid();
  }

  // ==================== 3. POWERPOINT-STYLE SLIDE EDITOR ====================
  function renderPowerPointEditor(container, ownerObj) {
    if (!Array.isArray(ownerObj.presentations)) ownerObj.presentations = [];
    if (!ownerObj.presentations.length) {
      ownerObj.presentations.push({
        id: `pres-${Date.now()}`,
        title: 'Conference Presentation',
        theme: 'Madrid',
        slides: [
          { title: 'Typological Overview', titleSizePt: 24, bodySizePt: 14, bullets: ['VAU transitive word order', 'Direct-inverse alignment & obviation'], notes: 'Introduce core typological parameters.' }
        ]
      });
    }
    const pres = ownerObj.presentations[0];
    if (!Array.isArray(pres.slides)) {
      pres.slides = [{ title: 'Slide 1', titleSizePt: 24, bodySizePt: 14, bullets: ['Point 1'], notes: '' }];
    }
    let activeSlideIdx = 0;

    function compileBeamer() {
      const framesTex = pres.slides
        .map((s) => {
          const tPt = Number(s.titleSizePt) || 24;
          const bPt = Number(s.bodySizePt) || 14;
          const items = (s.bullets || []).map((b) => `  \\item {\\fontsize{${bPt}pt}{${(bPt * 1.2).toFixed(1)}pt}\\selectfont ${b}}`).join('\n');
          return `\\begin{frame}{{\\fontsize{${tPt}pt}{${(tPt * 1.15).toFixed(1)}pt}\\selectfont ${s.title}}}\n\\begin{itemize}\n${items}\n\\end{itemize}\n\\note{${s.notes || ''}}\n\\end{frame}`;
        })
        .join('\n\n');

      return `\\documentclass{beamer}\n\\usetheme{${pres.theme || 'Madrid'}}\n\\usepackage{anyfontsize,tipa,expex,forest,tikz,pgfplots}\n\\title{${pres.title}}\n\\begin{document}\n\\frame{\\titlepage}\n\n${framesTex}\n\\end{document}`;
    }

    function draw() {
      const s = pres.slides[activeSlideIdx];
      container.innerHTML = `
        <div class="card">
          <div class="row" style="justify-content:space-between;margin-bottom:10px;">
            <div class="row">
              <input id="pp-title" value="${escapeHtml(pres.title)}" style="font-weight:700;" />
              <label>Beamer Theme: <select id="pp-theme">${['Madrid','Singapore','Berlin','Warsaw','metropolis'].map((t) => `<option ${pres.theme===t?'selected':''}>${t}</option>`).join('')}</select></label>
            </div>
            <div class="row">
              <button type="button" class="btn" id="pp-add-slide">+ New Slide</button>
              <button type="button" class="btn secondary" id="pp-export-tex">Export Beamer LaTeX (.tex)</button>
            </div>
          </div>

          <div class="row" style="background:var(--th-bg);border:1px solid var(--card-border);padding:8px;border-radius:6px;margin-bottom:12px;">
            <label>Title Font Size:
              <select id="pp-tsize">${[18,20,24,28,32,36,44].map((pt) => `<option value="${pt}" ${Number(s.titleSizePt||24)===pt?'selected':''}>${pt} pt</option>`).join('')}</select>
            </label>
            <label>Body Font Size:
              <select id="pp-bsize">${[10,12,14,16,18,20,24].map((pt) => `<option value="${pt}" ${Number(s.bodySizePt||14)===pt?'selected':''}>${pt} pt</option>`).join('')}</select>
            </label>
            <button type="button" class="btn ghost" id="pp-ins-tree">+ Insert Tree / AVM / CCG</button>
          </div>

          <div style="display:grid;grid-template-columns:190px 1fr;gap:14px;">
            <div style="border-right:1px solid var(--card-border);padding-right:10px;">
              ${pres.slides.map((sl, idx) => `<div class="card sl-thumb" data-i="${idx}" style="padding:8px;cursor:pointer;border:${idx===activeSlideIdx?'2px solid #38bdf8':'1px solid var(--card-border)'};"><strong>${idx + 1}. ${sl.title}</strong></div>`).join('')}
            </div>
            <div>
              <div style="aspect-ratio:16/9;background:var(--table-bg);color:var(--text);border:2px solid var(--card-border);border-radius:8px;padding:24px 32px;box-shadow:0 6px 18px rgba(0,0,0,0.25);">
                <div style="font-size:${s.titleSizePt || 24}pt;font-weight:700;color:var(--heading-color);border-bottom:2px solid #38bdf8;padding-bottom:8px;margin-bottom:14px;">${s.title}</div>
                <ul style="font-size:${s.bodySizePt || 14}pt;line-height:1.5;color:var(--text);">
                  ${(s.bullets || []).map((b) => `<li>${b}</li>`).join('')}
                </ul>
              </div>

              <div class="grid-2" style="margin-top:12px;">
                <label>Slide Title <input id="sl-ed-title" value="${escapeHtml(s.title)}" style="width:100%;" /></label>
                <label>Speaker Notes <input id="sl-ed-notes" value="${escapeHtml(s.notes || '')}" style="width:100%;" /></label>
              </div>
              <label style="display:block;margin-top:8px;">Slide Bullets / LaTeX Content (one per line)
                <textarea id="sl-ed-bullets" rows="4" style="width:100%;">${(s.bullets || []).join('\n')}</textarea>
              </label>
            </div>
          </div>
          <details style="margin-top:10px;"><summary>Compiled Beamer LaTeX Source</summary><pre class="mono" id="pp-tex-pre">${compileBeamer()}</pre></details>
        </div>
      `;

      container.querySelectorAll('.sl-thumb').forEach((el) => (el.onclick = () => { activeSlideIdx = Number(el.dataset.i); draw(); }));
      container.querySelector('#pp-title').oninput = (e) => { pres.title = e.target.value; StudioStore.commit(); };
      container.querySelector('#pp-theme').onchange = (e) => { pres.theme = e.target.value; StudioStore.commit(); draw(); };
      container.querySelector('#pp-tsize').onchange = (e) => { s.titleSizePt = Number(e.target.value); StudioStore.commit(); draw(); };
      container.querySelector('#pp-bsize').onchange = (e) => { s.bodySizePt = Number(e.target.value); StudioStore.commit(); draw(); };
      container.querySelector('#sl-ed-title').oninput = (e) => { s.title = e.target.value; StudioStore.commit(); container.querySelector('#pp-tex-pre').textContent = compileBeamer(); };
      container.querySelector('#sl-ed-notes').oninput = (e) => { s.notes = e.target.value; StudioStore.commit(); };
      container.querySelector('#sl-ed-bullets').oninput = (e) => { s.bullets = e.target.value.split('\n'); StudioStore.commit(); container.querySelector('#pp-tex-pre').textContent = compileBeamer(); };
      container.querySelector('#pp-add-slide').onclick = () => {
        pres.slides.push({ title: `Slide ${pres.slides.length + 1}`, titleSizePt: 24, bodySizePt: 14, bullets: ['New point'], notes: '' });
        activeSlideIdx = pres.slides.length - 1;
        StudioStore.saveNow();
        draw();
      };
      container.querySelector('#pp-ins-tree').onclick = () => {
        StudioLatex.openVisualStructureBuilder((tex) => {
          s.bullets.push(tex);
          StudioStore.saveNow();
          draw();
        });
      };
      container.querySelector('#pp-export-tex').onclick = () => {
        window.typologyDesktop?.exportFile({ defaultName: `${pres.title.replace(/\W+/g, '_')}.tex`, content: compileBeamer(), isBase64: false });
      };
    }

    draw();
  }

  return { renderWordEditor, renderExcelEditor, renderPowerPointEditor, LINGUISTICS_TEMPLATES };
})();