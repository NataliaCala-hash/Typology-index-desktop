// Patch helper inside web/app/font_forge_compiler.js
function buildThroughLineContour(throughCfg, advanceWidth, ascender, descender, direction = 'horizontal-ltr') {
  const geom = window.FontForgeGeometry;
  if (!geom || !throughCfg || !throughCfg.mode || throughCfg.mode === 'none') return null;

  const resolved = geom.resolveThroughLineForDirection
    ? geom.resolveThroughLineForDirection(throughCfg, direction)
    : {
        active: true,
        axis: throughCfg.axis || (throughCfg.mode === 'mongolian-spine' ? 'vertical' : 'horizontal'),
        offsetUpm: Number(throughCfg.offsetUpm) || 720,
        thicknessUpm: Number(throughCfg.thicknessUpm) || 55
      };
  if (!resolved.active) return null;

  const halfT = Math.max(5, Math.round(resolved.thicknessUpm * 0.5));
  if (resolved.axis === 'vertical') {
    const cx = Math.round(resolved.offsetUpm);
    const yTop = Math.round(ascender || 800);
    const yBot = Math.round(descender || -200);
    return geom.createContour(
      [
        geom.createPoint(cx - halfT, yTop, 'corner'),
        geom.createPoint(cx - halfT, yBot, 'corner'),
        geom.createPoint(cx + halfT, yBot, 'corner'),
        geom.createPoint(cx + halfT, yTop, 'corner')
      ],
      true,
      { kind: 'through-line' }
    );
  }

  const cy = Math.round(resolved.offsetUpm);
  const xEnd = Math.max(200, Math.round(advanceWidth || 600));
  return geom.createContour(
    [
      geom.createPoint(0, cy + halfT, 'corner'),
      geom.createPoint(0, cy - halfT, 'corner'),
      geom.createPoint(xEnd, cy - halfT, 'corner'),
      geom.createPoint(xEnd, cy + halfT, 'corner')
    ],
    true,
    { kind: 'through-line' }
  );
}