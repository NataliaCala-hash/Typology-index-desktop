// web/app/language_workspace_practice_ui.js
// Split Practice Mode, Interlinear Glossing, Morphemic/Phonetic Segmentation &
// Praat TextGrid / ASR Alignment UI for StudioLanguageWorkspace.

window.LanguageWorkspacePracticeUI = (() => {
  let lastLinguisticCheck = null;
  let lastGlossCheck = null;
  let lastFullGlossResult = null;
  let lastSegmentation = null;
  let lastAsrAlignment = [];
  let currentGlossExercise = null;
  let glossCycleIdx = 0;
  let questionCycleIdx = 0;

  const DEFAULT_PROMPTS_BY_LANG = {
    fr: [
      'Bonjour ! Comment t’appelles-tu et qu’est-ce que tu étudies aujourd’hui ?',
      'Peux-tu décrire une phrase complexe avec une proposition subordonnée ?',
      'Quelle est la différence entre l’imparfait et le passé composé dans ton exemple ?'
    ],
    es: [
      '¡Hola! ¿Cómo describes el orden de palabras y la concordancia en tu oración?',
      '¿Puedes dar un ejemplo de modo subjuntivo en contexto?'
    ],
    de: [
      'Hallo! Wie funktioniert die Verbstellung im Hauptsatz und Nebensatz?',
      'Kannst du ein Beispiel mit Kasusmarkierung bilden?'
    ],
    en: [
      'Hello! Describe a key typological or morphosyntactic pattern in the language you are studying.',
      'Give an example sentence and explain how its arguments and tense/aspect are marked.'
    ]
  };

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function resetTurnCache() {
    lastLinguisticCheck = null;
    lastGlossCheck = null;
    lastFullGlossResult = null;
    lastSegmentation = null;
    lastAsrAlignment = [];
    currentGlossExercise = null;
  }

  function parsePraatTextGridIntervals(rawText) {
    if (window.SharedLanguageStudioCore?.parseTextGrid) {
      return window.SharedLanguageStudioCore.parseTextGrid(rawText).map((r) => ({
        xmin: Number(r.xmin ?? 0),
        xmax: Number(r.xmax ?? 0),
        tier: 'tx',
        text: r.l2 || '',
        gloss: r.gloss || '',
        en: r.en || ''
      }));
    }
    const src = String(rawText || '');
    const intervals = [];
    const blockRe = /intervals\s*\[\d+\]:\s*xmin\s*=\s*([0-9.]+)\s*xmax\s*=\s*([0-9.]+)\s*text\s*=\s*"([\s\S]*?)"/gi;
    let m;
    while ((m = blockRe.exec(src)) !== null) {
      intervals.push({ xmin: Number(m[1]), xmax: Number(m[2]), tier: 'tx', text: m[3].replace(/""/g, '"').trim() });
    }
    if (!intervals.length) {
      src.split(/\r?\n/).forEach((line, idx) => {
        const clean = line.trim();
        if (clean) intervals.push({ xmin: idx * 2, xmax: (idx + 1) * 2, tier: 'tx', text: clean });
      });
    }
    return intervals;
  }

  function renderPracticeTab(body, page, helpers = {}) {
    if (!body || !page) return;
    const ps = page.practiceSession;
    const bridge = window.LanguageWorkspaceAiBridge;
    const shared = window.SharedLanguageStudioCore;
    const codes = bridge?.ensureLanguageCodes
      ? bridge.ensureLanguageCodes(page)
      : {
          code: page.glottocodeOrIso || 'und',
          profileCode: ps.voiceLang || page.glottocodeOrIso || 'und',
          parserCode: page.parserCode || 'und-parser',
          scopeKey: `lang:${page.id}`
        };

    const isYua = Boolean(helpers.isYucatecMayaPage?.(page));
    const imp = isYua ? window.ApertiumYuaImporter || null : null;
    const pModel = isYua ? (page.importedParser || imp?.createDefaultParsedModel?.()) : null;
    const parserProxy = helpers.ensureLanguageParser?.(page) || page.parserState || null;
    const scopeKey = codes.scopeKey || window.MowlCorpusStore?.makeScopeKey?.('lang', page.id) || `lang:${page.id}`;
    const presetCodes = new Set((helpers.voicePresets || []).map((p) => p.code));

    const isGlossMode = ps.practiceKind === 'gloss';
    const isFullGlossMode = ps.practiceKind === 'fullgloss';
    const isAsrMode = ps.practiceKind === 'asr';

    if (isGlossMode && !currentGlossExercise) {
      currentGlossExercise =
        isYua && imp?.generateGlossExerciseFromParser
          ? imp.generateGlossExerciseFromParser(pModel, glossCycleIdx)
          : {
              sentence: page.lexicon?.[0]?.form || ps.currentQuestion || 'Sample sentence.',
              translation: page.lexicon?.[0]?.gloss || 'Gloss clue.',
              expectedGloss: page.lexicon?.[0]?.gloss || 'LEX',
              expectedMorphemes: page.lexicon?.[0]?.form || '',
              corrections: []
            };
    }

    body.innerHTML = `
      <div id="lw-pm-agent-host" style="margin-bottom:10px;"></div>

      <div class="card" style="border-left:4px solid #10b981;">
        <div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          <div class="row" style="gap:6px;flex-wrap:wrap;">
            <h3 style="margin:0;">🎙️ Practice, Glossing & Segmentation</h3>
            <span class="pill">Page: ${escapeHtml(codes.code)}</span>
            <span class="pill">Profile: ${escapeHtml(codes.profileCode)}</span>
            <span class="pill">Parser: ${escapeHtml(codes.parserCode)}</span>
          </div>
          <div class="row" style="gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn ${!isGlossMode && !isFullGlossMode && !isAsrMode ? '' : 'ghost'}" id="lw-pm-kind-qa" style="padding:3px 9px;font-size:11px;">💬 Q&A + Check</button>
            <button type="button" class="btn ${isGlossMode ? '' : 'ghost'}" id="lw-pm-kind-gloss" style="padding:3px 9px;font-size:11px;">🏷️ Sentence → Gloss</button>
            <button type="button" class="btn ${isFullGlossMode ? '' : 'ghost'}" id="lw-pm-kind-fullgloss" style="padding:3px 9px;font-size:11px;">📝 Text → Complete Gloss</button>
            <button type="button" class="btn ${isAsrMode ? '' : 'ghost'}" id="lw-pm-kind-asr" style="padding:3px 9px;font-size:11px;">🎧 ASR & TextGrid Align</button>
          </div>
        </div>

        <div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          <div class="row" style="gap:6px;">
            <label style="font-size:12px;"><strong>Profile / Voice Code:</strong>
              <select id="lw-pm-lang" style="font-weight:700;">
                ${isYua ? `<option value="yua" ${ps.voiceLang === 'yua' ? 'selected' : ''}>Yucatec Maya (yua + apertium-yua)</option>` : ''}
                ${(helpers.voicePresets || []).map((p) => `<option value="${escapeHtml(p.code)}" ${ps.voiceLang === p.code ? 'selected' : ''}>${escapeHtml(p.label)}</option>`).join('')}
                ${!presetCodes.has(ps.voiceLang) && ps.voiceLang && ps.voiceLang !== 'yua' ? `<option value="${escapeHtml(ps.voiceLang)}" selected>${escapeHtml(ps.voiceLang)}</option>` : ''}
              </select>
            </label>
            <input id="lw-pm-custom-code" value="${escapeHtml(ps.voiceLang)}" placeholder="Code (yua, fr)" style="width:95px;font-size:11.5px;" />
          </div>
          <div class="row" style="gap:8px;">
            ${!isFullGlossMode && !isAsrMode ? `<button type="button" class="btn ghost" id="lw-pm-next-q" style="padding:4px 9px;font-size:11.5px;">${isGlossMode ? '🎲 New Sentence' : '❓ Generate Question'}</button>` : ''}
            <button type="button" class="btn secondary" id="lw-pm-ai-turn" style="padding:4px 9px;font-size:11.5px;">🤖 AI Agent Turn</button>
            <label style="font-size:11.5px;cursor:pointer;"><input type="checkbox" id="lw-pm-auto" ${ps.autoSpeakResponse !== false ? 'checked' : ''} /> Auto-Audio</label>
          </div>
        </div>

        <div id="lw-pm-tags" style="margin-bottom:10px;"></div>

        ${
          isAsrMode
            ? `
            <div class="card" style="margin-bottom:0;border-left:3px solid #0284c7;">
              <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                <strong>Praat TextGrid / ASR Interval Transcription & Word2Vec Alignment</strong>
                <div class="row" style="gap:6px;">
                  <label class="btn ghost" style="padding:3px 9px;font-size:11px;cursor:pointer;">
                    📂 Load .TextGrid
                    <input type="file" id="lw-asr-tg-file" accept=".TextGrid,.txt" style="display:none;" />
                  </label>
                  <button type="button" class="btn secondary" id="lw-asr-corpus-btn" style="padding:3px 9px;font-size:11px;">+ Feed Word2Vec Corpus</button>
                  <button type="button" class="btn" id="lw-asr-align-btn" style="padding:3px 9px;font-size:11px;">▶ Transcribe & Align Intervals</button>
                </div>
              </div>
              <textarea id="lw-asr-tg-raw" class="mono" rows="5" style="width:100%;margin-bottom:8px;" placeholder="Paste Praat .TextGrid intervals or one utterance per line (leave interval text empty to invoke ASR adapter)...">${escapeHtml(ps.asrTextGridRaw || '')}</textarea>
              <div id="lw-pm-status" style="font-size:11.5px;color:var(--muted);">Ready for Praat TextGrid / ASR interval alignment (${escapeHtml(scopeKey)}).</div>
              ${
                lastAsrAlignment.length
                  ? `<div style="margin-top:8px;overflow:auto;">
                      <table>
                        <thead><tr><th>Interval</th><th>Transcript</th><th>Phonetic / Prosody</th><th>Morphemes</th><th>Interlinear Gloss</th><th>UNKs</th></tr></thead>
                        <tbody>
                          ${lastAsrAlignment
                            .map(
                              (row) => `<tr>
                                <td class="mono">${Number(row.xmin || 0).toFixed(2)}–${Number(row.xmax || 0).toFixed(2)}s</td>
                                <td><strong>${escapeHtml(row.transcript || '(no ASR model bound)')}</strong></td>
                                <td class="mono">${escapeHtml(row.phoneticSegmentation || '')}</td>
                                <td class="mono">${escapeHtml(row.morphemeLine || '')}</td>
                                <td class="mono">${escapeHtml(row.glossLine || '')}</td>
                                <td class="mono">${escapeHtml((row.unknownTokens || []).join(', ') || '—')}</td>
                              </tr>`
                            )
                            .join('')}
                        </tbody>
                      </table>
                    </div>`
                  : ''
              }
            </div>
          `
            : isFullGlossMode
            ? `
            <div class="card" style="margin-bottom:0;">
              <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                <strong>Input ${escapeHtml(page.languageName)} Text for Complete Gloss & Segmentation</strong>
                <div class="row" style="gap:5px;">
                  <button type="button" class="btn ghost" id="lw-pm-speak-fullgloss" style="padding:3px 9px;font-size:11px;">🔊 Audio</button>
                  <button type="button" class="btn secondary" id="lw-pm-run-fullgloss" style="padding:3px 9px;font-size:11px;">🔍 Segment & Gloss</button>
                  <button type="button" class="btn" id="lw-pm-save-fullgloss" style="padding:3px 9px;font-size:11px;">✓ Gloss & Log</button>
                </div>
              </div>
              <textarea id="lw-pm-fullgloss-input" class="mono" rows="3" style="width:100%;margin-bottom:6px;" placeholder="Type or paste text in ${escapeHtml(page.languageName)}...">${escapeHtml(ps.fullGlossSourceText)}</textarea>
              <div id="lw-pm-status" style="font-size:11.5px;color:var(--muted);">
                ${helpers.getLastVoiceDiag?.() ? `Last status: ${escapeHtml(helpers.getLastVoiceDiag())}` : `Parser code: ${escapeHtml(codes.parserCode)}`}
              </div>
            </div>

            ${
              lastFullGlossResult && lastFullGlossResult.ok
                ? `
                <div class="card" style="padding:10px 12px;margin-top:10px;margin-bottom:0;border-left:4px solid #0284c7;">
                  <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                    <strong>📖 Complete Gloss & Segmentation Breakdown</strong>
                    <span class="pill">${isYua ? 'apertium-yua' : escapeHtml(codes.parserCode)}</span>
                  </div>
                  <div class="mono" style="padding:8px 10px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:4px;font-size:12px;margin-bottom:8px;">
                    <div><strong>Text:</strong> ${escapeHtml(lastFullGlossResult.input)}</div>
                    ${lastSegmentation?.phoneticSegmentation ? `<div><strong>Phonetic / Prosody:</strong> ${escapeHtml(lastSegmentation.phoneticSegmentation)}</div>` : ''}
                    <div><strong>Morphemes:</strong> ${escapeHtml(lastFullGlossResult.morphemeLine)}</div>
                    <div><strong>Gloss:</strong> ${escapeHtml(lastFullGlossResult.glossLine)}</div>
                  </div>
                  <table>
                    <thead><tr><th>Surface</th><th>Morphemes</th><th>POS / Node</th><th>Gloss</th><th>Notes</th></tr></thead>
                    <tbody>
                      ${(lastFullGlossResult.tokens || [])
                        .map(
                          (t) => `<tr>
                            <td class="mono"><strong>${escapeHtml(t.surface)}</strong></td>
                            <td class="mono">${escapeHtml(Array.isArray(t.morphemes) ? t.morphemes.join('-') : t.morphemes || '')}</td>
                            <td class="mono">${escapeHtml(t.pos || '')} / ${escapeHtml(t.ud || t.syntacticNode || '')}</td>
                            <td class="mono"><strong>${escapeHtml(Array.isArray(t.glossParts) ? t.glossParts.join('.') : t.gloss || '')}</strong></td>
                            <td>${escapeHtml(t.syntaxNote || '')}</td>
                          </tr>`
                        )
                        .join('')}
                    </tbody>
                  </table>
                </div>`
                : ''
            }
          `
            : isGlossMode
            ? `
            <div class="grid-2" style="align-items:start;">
              <div class="card" style="margin-bottom:0;">
                <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                  <strong>1. Example Sentence (${escapeHtml(codes.profileCode)})</strong>
                  <button type="button" class="btn" id="lw-pm-speak-ex" style="padding:3px 9px;font-size:11px;">🔊 Audio</button>
                </div>
                <div class="mono" style="padding:8px 10px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:4px;font-size:13px;font-weight:700;margin-bottom:6px;">
                  ${escapeHtml(currentGlossExercise?.sentence || '')}
                </div>
                <div style="font-size:11.5px;color:var(--muted);margin-bottom:6px;">
                  Clue: <em>${escapeHtml(currentGlossExercise?.translation || '')}</em>
                </div>
                <div id="lw-pm-status" style="font-size:11.5px;color:var(--muted);">Parser: ${escapeHtml(codes.parserCode)}</div>
              </div>

              <div class="card" style="margin-bottom:0;">
                <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                  <strong>2. Enter Interlinear Gloss</strong>
                  <div class="row" style="gap:5px;">
                    <button type="button" class="btn ghost" id="lw-pm-check-gloss" style="padding:3px 9px;font-size:11px;">🔍 Check Gloss</button>
                    <button type="button" class="btn" id="lw-pm-submit-gloss" style="padding:3px 9px;font-size:11px;">✓ Submit Gloss</button>
                  </div>
                </div>
                <textarea id="lw-pm-gloss-input" class="mono" rows="4" style="width:100%;" placeholder="e.g., INCP-1SG.A COME PREP HOUSE">${escapeHtml(ps.userGloss)}</textarea>
              </div>
            </div>

            ${
              lastGlossCheck
                ? `<div class="card" style="padding:10px 12px;margin-top:10px;margin-bottom:0;border-left:4px solid ${lastGlossCheck.ok ? '#10b981' : '#f59e0b'};">
                    <strong>${lastGlossCheck.ok ? '✅ Gloss Verified' : '✏️ Gloss Guidance'}</strong>
                    <div class="mono" style="margin-top:6px;font-size:11.5px;">
                      <div><strong>Morphemes:</strong> ${escapeHtml(lastGlossCheck.suggestedMorphemes || '')}</div>
                      <div><strong>Reference Gloss:</strong> ${escapeHtml(lastGlossCheck.suggestedGloss || '')}</div>
                    </div>
                  </div>`
                : ''
            }
          `
            : `
            <div class="grid-2" style="align-items:start;">
              <div class="card" style="margin-bottom:0;">
                <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                  <strong>1. Question Prompt (${escapeHtml(codes.profileCode)})</strong>
                  <div class="row" style="gap:5px;">
                    <button type="button" class="btn ghost" id="lw-pm-type-q" style="padding:3px 8px;font-size:11px;">⌨️ Type Out</button>
                    <button type="button" class="btn" id="lw-pm-ask-voice" style="padding:3px 9px;font-size:11px;">🔊 Audio</button>
                  </div>
                </div>
                <textarea id="lw-pm-question" rows="4" style="width:100%;margin-bottom:8px;">${escapeHtml(ps.currentQuestion)}</textarea>
                <div id="lw-pm-status" style="font-size:11.5px;color:var(--muted);">Parser: ${escapeHtml(codes.parserCode)}</div>
              </div>

              <div class="card" style="margin-bottom:0;">
                <div class="row" style="justify-content:space-between;margin-bottom:6px;">
                  <strong>2. Your Answer (${escapeHtml(codes.profileCode)})</strong>
                  <div class="row" style="gap:5px;">
                    <button type="button" class="btn ghost" id="lw-pm-check-only" style="padding:3px 9px;font-size:11px;">🔍 Check & Segment</button>
                    <button type="button" class="btn secondary" id="lw-pm-repeat-voice" style="padding:3px 9px;font-size:11px;">🔊 Audio</button>
                    <button type="button" class="btn" id="lw-pm-submit-turn" style="padding:3px 9px;font-size:11px;">✓ Check & Submit</button>
                  </div>
                </div>
                <textarea id="lw-pm-response" rows="4" style="width:100%;" placeholder="Type your answer...">${escapeHtml(ps.userResponse)}</textarea>
              </div>
            </div>

            ${
              lastLinguisticCheck
                ? `<div class="card" style="padding:10px 12px;margin-top:10px;margin-bottom:0;border-left:4px solid ${lastLinguisticCheck.ok ? '#10b981' : '#f59e0b'};">
                    <strong>${lastLinguisticCheck.ok ? '✅ Parser Check Passed' : '✏️ Parser Diagnostics'}</strong>
                    ${lastLinguisticCheck.correctedText ? `<div class="mono" style="margin-top:5px;font-size:11.5px;"><strong>Normalized:</strong> ${escapeHtml(lastLinguisticCheck.correctedText)}</div>` : ''}
                  </div>`
                : ''
            }
          `
        }

        ${
          lastSegmentation
            ? `<div class="mono" style="margin-top:10px;padding:8px 10px;background:var(--table-bg);border:1px solid var(--card-border);border-radius:4px;font-size:11.5px;white-space:pre-wrap;"><strong>Multi-Level Segmentation (${escapeHtml(lastSegmentation.langCode)}):</strong>
Phonetic/Prosody: ${escapeHtml(lastSegmentation.phoneticSegmentation || '—')}
Morphemes: ${escapeHtml(lastSegmentation.morphemeLine || '—')}
Gloss: ${escapeHtml(lastSegmentation.glossLine || '—')}
Translation: ${escapeHtml(lastSegmentation.translationLine || '—')}
UNKs: ${escapeHtml((lastSegmentation.unknownTokens || []).join(', ') || 'none')}</div>`
            : ''
        }
      </div>

      <div class="card">
        <h3 style="margin-top:0;">Practice Log (${ps.history.filter((h) => helpers.matchesBinderFilter?.(h.binderTags) ?? true).length} Turns)</h3>
        <div>
          ${
            ps.history
              .filter((h) => helpers.matchesBinderFilter?.(h.binderTags) ?? true)
              .map(
                (item, idx) => `<div class="card" style="padding:9px 11px;margin-bottom:8px;border-left:4px solid #10b981;">
                  <div class="row" style="justify-content:space-between;margin-bottom:4px;">
                    <div><span class="pill">${escapeHtml(item.lang || codes.profileCode)}</span> ${item.checkSummary ? `<span class="pill">${escapeHtml(item.checkSummary)}</span>` : ''}</div>
                    <div class="row" style="gap:5px;">
                      <button type="button" class="btn ghost lw-pm-play-q" data-i="${idx}" style="padding:2px 7px;font-size:10.5px;">🔊 Q</button>
                      <button type="button" class="btn ghost lw-pm-play-a" data-i="${idx}" style="padding:2px 7px;font-size:10.5px;">🔊 A</button>
                      <button type="button" class="btn danger lw-pm-del" data-i="${idx}" style="padding:2px 7px;font-size:10.5px;">×</button>
                    </div>
                  </div>
                  <div style="font-size:12px;"><strong>${item.kind === 'gloss' ? 'Sentence' : item.kind === 'fullgloss' ? 'Text' : 'Q'}:</strong> ${escapeHtml(item.question)}</div>
                  <div style="font-size:12px;margin-top:3px;"><strong>${item.kind === 'gloss' ? 'Gloss' : item.kind === 'fullgloss' ? 'Complete Gloss' : 'A'}:</strong> ${escapeHtml(item.response)}</div>
                </div>`
              )
              .join('') || '<p style="color:var(--muted);font-size:12px;">No practice turns recorded yet.</p>'
          }
        </div>
      </div>
    `;

    if (window.AiAgentUI?.render) {
      window.AiAgentUI.render(body.querySelector('#lw-pm-agent-host'), {
        scopeKey,
        parser: parserProxy,
        langCode: codes.code,
        ttlBody: window.StudioOnto?.exportTurtle?.() || '',
        onTurnComplete: (res) => {
          const text = res?.reply || res?.parseResult?.input || '';
          if (text && bridge?.segmentText) {
            lastSegmentation = bridge.segmentText(text, { page, parser: parserProxy });
          }
          renderPracticeTab(body, page, helpers);
        }
      });
    }

    helpers.renderBinderTagsEditor?.('lw-pm-tags', ps.binderTags, (nextTags) => {
      ps.binderTags = nextTags;
      helpers.syncPageToCatalog?.(page, false);
      window.StudioStore?.commit?.();
      renderPracticeTab(body, page, helpers);
    });

    const statusEl = body.querySelector('#lw-pm-status');
    const redraw = () => renderPracticeTab(body, page, helpers);

    body.querySelector('#lw-pm-kind-qa').onclick = () => { ps.practiceKind = 'qa'; window.StudioStore?.commit?.(); redraw(); };
    body.querySelector('#lw-pm-kind-gloss').onclick = () => { ps.practiceKind = 'gloss'; currentGlossExercise = null; window.StudioStore?.commit?.(); redraw(); };
    body.querySelector('#lw-pm-kind-fullgloss').onclick = () => { ps.practiceKind = 'fullgloss'; window.StudioStore?.commit?.(); redraw(); };
    body.querySelector('#lw-pm-kind-asr').onclick = () => { ps.practiceKind = 'asr'; window.StudioStore?.commit?.(); redraw(); };

    body.querySelector('#lw-pm-lang').onchange = (e) => {
      ps.voiceLang = e.target.value;
      bridge?.ensureLanguageCodes?.(page);
      window.StudioStore?.commit?.();
      redraw();
    };
    body.querySelector('#lw-pm-custom-code').oninput = (e) => {
      ps.voiceLang = e.target.value.trim() || codes.code;
      bridge?.ensureLanguageCodes?.(page);
      window.StudioStore?.commit?.();
    };
    body.querySelector('#lw-pm-auto').onchange = (e) => { ps.autoSpeakResponse = e.target.checked; window.StudioStore?.commit?.(); };

    body.querySelector('#lw-pm-ai-turn').onclick = async () => {
      if (!bridge?.runPracticeTurn) return;
      if (statusEl) statusEl.textContent = '🤖 Running AI Agent turn with parser & mOWL bindings...';
      const out = await bridge.runPracticeTurn({
        mode: isFullGlossMode ? 'gloss-and-respond' : ps.userResponse ? 'answer-question' : 'ask-question',
        prompt: ps.userResponse || ps.fullGlossSourceText || ps.currentQuestion,
        page,
        parser: parserProxy
      });
      if (out?.segmentation) lastSegmentation = out.segmentation;
      if (out?.turn?.utterance && !isFullGlossMode && !isGlossMode) {
        ps.currentQuestion = out.turn.utterance;
      }
      redraw();
    };

    const nextQBtn = body.querySelector('#lw-pm-next-q');
    if (nextQBtn) {
      nextQBtn.onclick = () => {
        if (isGlossMode) {
          glossCycleIdx += 1;
          lastGlossCheck = null;
          currentGlossExercise =
            isYua && imp?.generateGlossExerciseFromParser
              ? imp.generateGlossExerciseFromParser(pModel, glossCycleIdx)
              : {
                  sentence: page.lexicon?.[glossCycleIdx % Math.max(1, page.lexicon.length)]?.form || 'Sample sentence.',
                  translation: page.lexicon?.[glossCycleIdx % Math.max(1, page.lexicon.length)]?.gloss || 'Gloss clue.',
                  expectedGloss: 'LEX',
                  expectedMorphemes: '',
                  corrections: []
                };
          redraw();
          return;
        }
        questionCycleIdx += 1;
        const nextQ =
          isYua && imp?.generateQuestionFromParser
            ? imp.generateQuestionFromParser(pModel, questionCycleIdx).question
            : (DEFAULT_PROMPTS_BY_LANG[ps.voiceLang] || DEFAULT_PROMPTS_BY_LANG.en)[questionCycleIdx % 2];
        ps.currentQuestion = nextQ;
        window.StudioStore?.commit?.();
        helpers.animateTypedSentenceIntoBox?.(body.querySelector('#lw-pm-question'), nextQ);
      };
    }

    if (isAsrMode) {
      const tgArea = body.querySelector('#lw-asr-tg-raw');
      tgArea.oninput = (e) => { ps.asrTextGridRaw = e.target.value; window.StudioStore?.commit?.(); };
      body.querySelector('#lw-asr-tg-file').onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        ps.asrTextGridRaw = await f.text();
        window.StudioStore?.commit?.();
        redraw();
      };
      body.querySelector('#lw-asr-corpus-btn').onclick = () => {
        if (!shared?.importTextGridAsCorpus) return;
        const stats = shared.importTextGridAsCorpus(page, tgArea.value, 'practice-textgrid', parserProxy);
        shared.syncAllSubsystems(page, parserProxy, scopeKey);
        helpers.persistLanguageParser?.(page, parserProxy);
        if (statusEl) {
          statusEl.textContent = `✅ Fed ${stats.intervals} interval(s) & ${stats.addedLines} Word2Vec line(s) into ${codes.code}.`;
        }
      };
      body.querySelector('#lw-asr-align-btn').onclick = async () => {
        const intervals = parsePraatTextGridIntervals(tgArea.value);
        if (bridge?.alignAsrTextGrid) {
          lastAsrAlignment = await bridge.alignAsrTextGrid({
            intervals,
            rawTextGrid: tgArea.value,
            page,
            parser: parserProxy,
            feedWord2Vec: true
          });
        }
        redraw();
      };
    } else if (isFullGlossMode) {
      const fgArea = body.querySelector('#lw-pm-fullgloss-input');
      fgArea.oninput = (e) => { ps.fullGlossSourceText = e.target.value; window.StudioStore?.commit?.(); };
      body.querySelector('#lw-pm-speak-fullgloss').onclick = () => {
        if (fgArea.value.trim()) helpers.speakText?.(fgArea.value.trim(), ps.voiceLang, (m) => { if (statusEl) statusEl.textContent = m; });
      };
      const computeFullGloss = (srcTxt) => {
        lastSegmentation = bridge?.segmentText?.(srcTxt, { page, parser: parserProxy }) || null;
        if (isYua && imp?.glossYucatecText) return imp.glossYucatecText(srcTxt, pModel);
        return {
          ok: true,
          input: srcTxt,
          morphemeLine: lastSegmentation?.morphemeLine || srcTxt,
          glossLine: lastSegmentation?.glossLine || srcTxt,
          syntaxSummary: `Parser: ${codes.parserCode}`,
          tokens: lastSegmentation?.tokens || []
        };
      };
      body.querySelector('#lw-pm-run-fullgloss').onclick = () => {
        ps.fullGlossSourceText = fgArea.value.trim();
        lastFullGlossResult = computeFullGloss(ps.fullGlossSourceText);
        window.StudioStore?.commit?.();
        redraw();
      };
      body.querySelector('#lw-pm-save-fullgloss').onclick = async () => {
        const srcTxt = fgArea.value.trim();
        if (!srcTxt) return;
        ps.fullGlossSourceText = srcTxt;
        lastFullGlossResult = computeFullGloss(srcTxt);
        ps.history.unshift({
          id: `pm-${Date.now()}`,
          kind: 'fullgloss',
          lang: codes.profileCode,
          question: srcTxt,
          response: lastFullGlossResult.glossLine || srcTxt,
          checkSummary: 'Full Gloss',
          binderTags: [...(ps.binderTags || ['practice', 'gloss'])],
          timestamp: new Date().toISOString()
        });
        shared?.addWord2VecTexts?.(page, [srcTxt], { parser: parserProxy, autoTrain: true });
        shared?.syncAllSubsystems?.(page, parserProxy, scopeKey);
        helpers.persistLanguageParser?.(page, parserProxy);
        helpers.syncPageToCatalog?.(page, true);
        if (ps.autoSpeakResponse !== false) await helpers.speakText?.(srcTxt, ps.voiceLang, (m) => { if (statusEl) statusEl.textContent = m; });
        redraw();
      };
    } else if (isGlossMode) {
      const gArea = body.querySelector('#lw-pm-gloss-input');
      gArea.oninput = (e) => { ps.userGloss = e.target.value; window.StudioStore?.commit?.(); };
      body.querySelector('#lw-pm-speak-ex').onclick = () => {
        if (currentGlossExercise?.sentence) helpers.speakText?.(currentGlossExercise.sentence, ps.voiceLang, (m) => { if (statusEl) statusEl.textContent = m; });
      };
      const evalGloss = (gText) => {
        lastSegmentation = bridge?.segmentText?.(currentGlossExercise?.sentence || '', { page, parser: parserProxy }) || null;
        if (isYua && imp?.checkAndCorrectGloss) return imp.checkAndCorrectGloss(gText, currentGlossExercise, pModel);
        return {
          ok: Boolean(gText.trim()),
          suggestedGloss: lastSegmentation?.glossLine || currentGlossExercise?.expectedGloss || '',
          suggestedMorphemes: lastSegmentation?.morphemeLine || currentGlossExercise?.expectedMorphemes || ''
        };
      };
      body.querySelector('#lw-pm-check-gloss').onclick = () => {
        ps.userGloss = gArea.value.trim();
        lastGlossCheck = evalGloss(ps.userGloss);
        redraw();
      };
      body.querySelector('#lw-pm-submit-gloss').onclick = async () => {
        const gText = gArea.value.trim();
        if (!gText) return;
        ps.userGloss = gText;
        lastGlossCheck = evalGloss(gText);
        ps.history.unshift({
          id: `pm-${Date.now()}`,
          kind: 'gloss',
          lang: codes.profileCode,
          question: currentGlossExercise?.sentence || 'Sentence',
          response: gText,
          checkSummary: lastGlossCheck.ok ? 'Gloss OK' : 'Gloss Fixed',
          binderTags: [...(ps.binderTags || ['practice', 'gloss'])],
          timestamp: new Date().toISOString()
        });
        helpers.persistLanguageParser?.(page, parserProxy);
        helpers.syncPageToCatalog?.(page, true);
        if (ps.autoSpeakResponse !== false && currentGlossExercise?.sentence) {
          await helpers.speakText?.(currentGlossExercise.sentence, ps.voiceLang, (m) => { if (statusEl) statusEl.textContent = m; });
        }
        redraw();
      };
    } else {
      const qArea = body.querySelector('#lw-pm-question');
      const rArea = body.querySelector('#lw-pm-response');
      body.querySelector('#lw-pm-type-q').onclick = () => { if (qArea.value.trim()) helpers.animateTypedSentenceIntoBox?.(qArea, qArea.value.trim()); };
      qArea.oninput = (e) => { ps.currentQuestion = e.target.value; window.StudioStore?.commit?.(); };
      rArea.oninput = (e) => { ps.userResponse = e.target.value; window.StudioStore?.commit?.(); };
      const evalQa = (qText, rText) => {
        lastSegmentation = bridge?.segmentText?.(rText, { page, parser: parserProxy }) || null;
        if (isYua && imp?.analyzeAndCorrectResponse) return imp.analyzeAndCorrectResponse(rText, pModel, qText);
        const unk = lastSegmentation?.unknownTokens || [];
        return { ok: unk.length === 0, correctedText: rText };
      };
      body.querySelector('#lw-pm-check-only').onclick = () => {
        ps.userResponse = rArea.value.trim();
        lastLinguisticCheck = evalQa(qArea.value, ps.userResponse);
        redraw();
      };
      body.querySelector('#lw-pm-ask-voice').onclick = () => {
        if (qArea.value.trim()) helpers.speakText?.(qArea.value.trim(), ps.voiceLang, (m) => { if (statusEl) statusEl.textContent = m; });
      };
      body.querySelector('#lw-pm-repeat-voice').onclick = () => {
        if (rArea.value.trim()) helpers.speakText?.(rArea.value.trim(), ps.voiceLang, (m) => { if (statusEl) statusEl.textContent = m; });
      };
      body.querySelector('#lw-pm-submit-turn').onclick = async () => {
        const qText = qArea.value.trim();
        const rText = rArea.value.trim();
        if (!rText) return;
        ps.currentQuestion = qText;
        ps.userResponse = rText;
        lastLinguisticCheck = evalQa(qText, rText);
        ps.history.unshift({
          id: `pm-${Date.now()}`,
          kind: 'qa',
          lang: codes.profileCode,
          question: qText || '(Prompt)',
          response: rText,
          checkSummary: lastLinguisticCheck.ok ? 'Parser OK' : 'Corrected',
          binderTags: [...(ps.binderTags || ['practice'])],
          timestamp: new Date().toISOString()
        });
        shared?.addWord2VecTexts?.(page, [rText], { parser: parserProxy, autoTrain: true });
        shared?.syncAllSubsystems?.(page, parserProxy, scopeKey);
        helpers.persistLanguageParser?.(page, parserProxy);
        helpers.syncPageToCatalog?.(page, true);
        if (ps.autoSpeakResponse !== false) await helpers.speakText?.(rText, ps.voiceLang, (m) => { if (statusEl) statusEl.textContent = m; });
        redraw();
      };
    }

    body.querySelectorAll('.lw-pm-play-q').forEach((btn) => {
      btn.onclick = () => {
        const it = ps.history[Number(btn.dataset.i)];
        if (it?.question) helpers.speakText?.(it.question, it.lang || ps.voiceLang, (m) => { if (statusEl) statusEl.textContent = m; });
      };
    });
    body.querySelectorAll('.lw-pm-play-a').forEach((btn) => {
      btn.onclick = () => {
        const it = ps.history[Number(btn.dataset.i)];
        if (it?.response) helpers.speakText?.(it.response, it.lang || ps.voiceLang, (m) => { if (statusEl) statusEl.textContent = m; });
      };
    });
    body.querySelectorAll('.lw-pm-del').forEach((btn) => {
      btn.onclick = () => {
        ps.history.splice(Number(btn.dataset.i), 1);
        helpers.persistLanguageParser?.(page, parserProxy);
        helpers.syncPageToCatalog?.(page, true);
        redraw();
      };
    });
  }

  return {
    resetTurnCache,
    parsePraatTextGridIntervals,
    renderPracticeTab
  };
})();