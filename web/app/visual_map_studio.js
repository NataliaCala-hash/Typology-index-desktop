// web/app/visual_map_studio.js
// Interactive Visual Map Creator for Worldbuilding:
// Customizable Continents/Landmasses, International Borders, Internal Divisional Lines (Provinces/Dioceses/Fronts),
// City, Town, Village, Capital, Fortress, Port & Ruin Markers, Rivers/Trade Routes, Terrain Stamps, Compass & Scale.
window.VisualMapStudio = (() => {
  let uid = 1;
  const nextId = (prefix = 'map') => `${prefix}-${Date.now()}-${uid++}`;

  const MARKER_PRESETS = {
    capital: { label: 'Capital City', radius: 9, shape: 'star', defaultColor: '#dc2626', fontSize: 14, bold: true },
    city: { label: 'Major City', radius: 7, shape: 'double-circle', defaultColor: '#1d4ed8', fontSize: 12.5, bold: true },
    town: { label: 'Town', radius: 5, shape: 'circle', defaultColor: '#0f172a', fontSize: 11.5, bold: false },
    village: { label: 'Village / Settlement', radius: 3.5, shape: 'dot', defaultColor: '#475569', fontSize: 10.5, bold: false },
    fortress: { label: 'Fortress / Citadel', radius: 6.5, shape: 'square', defaultColor: '#7c2d12', fontSize: 11.5, bold: true },
    port: { label: 'Port / Harbor', radius: 6, shape: 'diamond', defaultColor: '#0369a1', fontSize: 11.5, bold: false },
    ruin: { label: 'Ancient Ruin / Sacred Site', radius: 6, shape: 'triangle', defaultColor: '#7e22ce', fontSize: 11, bold: false }
  };

  const LINE_STYLES = {
    'national-border': { label: 'National / Sovereign Border', stroke: '#991b1b', width: 3.2, dash: 'none' },
    'divisional-line': { label: 'Internal Divisional Line (Province / Duchy)', stroke: '#475569', width: 1.8, dash: '7,4' },
    'sub-division': { label: 'Sub-Divisional / Canton Boundary', stroke: '#64748b', width: 1.3, dash: '3,3' },
    'disputed-border': { label: 'Disputed / Ceasefire Line', stroke: '#d97706', width: 2.2, dash: '8,4,2,4' },
    'river': { label: 'Major River / Waterway', stroke: '#0284c7', width: 2.8, dash: 'none' },
    'trade-route': { label: 'Imperial Road / Trade Route', stroke: '#92400e', width: 2.0, dash: '5,3' },
    'sea-lane': { label: 'Maritime Sea Lane', stroke: '#0369a1', width: 1.5, dash: '4,6' }
  };

  function createDefaultMapData(worldTitle = 'Aethelgard & The Inland Sea') {
    return {
      title: `${worldTitle} — Political & Divisional Atlas`,
      width: 1000,
      height: 640,
      oceanColor: '#cfe8f8',
      parchmentTint: false,
      showGrid: true,
      gridSpacing: 80,
      showCompass: true,
      scaleLabel: '100 Leagues / 300 km',
      polygons: [
        {
          id: 'poly-west',
          name: 'Western Continent of Valen',
          fill: '#e9e2c9',
          stroke: '#5c4d3c',
          strokeWidth: 2.4,
          dash: 'none',
          points: [
            { x: 95, y: 110 },
            { x: 375, y: 85 },
            { x: 465, y: 195 },
            { x: 430, y: 365 },
            { x: 485, y: 495 },
            { x: 250, y: 555 },
            { x: 105, y: 440 },
            { x: 75, y: 260 }
          ]
        },
        {
          id: 'poly-east',
          name: 'Eastern Archipelago & Aurelian Reach',
          fill: '#e3dfc2',
          stroke: '#5c4d3c',
          strokeWidth: 2.4,
          dash: 'none',
          points: [
            { x: 590, y: 130 },
            { x: 875, y: 105 },
            { x: 925, y: 295 },
            { x: 860, y: 515 },
            { x: 635, y: 530 },
            { x: 565, y: 345 }
          ]
        }
      ],
      lines: [
        {
          id: 'line-border-1',
          name: 'Valen–Khorath Sovereign Border',
          styleKey: 'national-border',
          stroke: '#991b1b',
          width: 3.2,
          dash: 'none',
          points: [
            { x: 112, y: 295 },
            { x: 255, y: 280 },
            { x: 340, y: 315 },
            { x: 435, y: 300 }
          ]
        },
        {
          id: 'line-div-1',
          name: 'Northern March Divisional Line',
          styleKey: 'divisional-line',
          stroke: '#475569',
          width: 1.8,
          dash: '7,4',
          points: [
            { x: 235, y: 98 },
            { x: 250, y: 195 },
            { x: 255, y: 280 }
          ]
        },
        {
          id: 'line-div-2',
          name: 'Aurelian Prefectural Division',
          styleKey: 'divisional-line',
          stroke: '#475569',
          width: 1.8,
          dash: '7,4',
          points: [
            { x: 572, y: 325 },
            { x: 745, y: 310 },
            { x: 912, y: 335 }
          ]
        },
        {
          id: 'line-river-1',
          name: 'River Syr',
          styleKey: 'river',
          stroke: '#0284c7',
          width: 2.8,
          dash: 'none',
          points: [
            { x: 185, y: 145 },
            { x: 265, y: 215 },
            { x: 355, y: 245 },
            { x: 452, y: 255 }
          ]
        }
      ],
      markers: [
        { id: 'mk-1', name: 'Oakhaven', kind: 'capital', x: 345, y: 232, color: '#dc2626', notes: 'Imperial capital at the mouth of River Syr.' },
        { id: 'mk-2', name: 'Dunmere', kind: 'city', x: 175, y: 190, color: '#1d4ed8', notes: 'Northern highland trade hub.' },
        { id: 'mk-3', name: 'Brambleford', kind: 'town', x: 265, y: 230, color: '#0f172a', notes: 'River crossing and customs town.' },
        { id: 'mk-4', name: 'Khorath Prime', kind: 'capital', x: 285, y: 420, color: '#dc2626', notes: 'Southern confederation capital.' },
        { id: 'mk-5', name: 'Aurelia', kind: 'city', x: 675, y: 225, color: '#1d4ed8', notes: 'Eastern scholarly port city.' },
        { id: 'mk-6', name: 'Saltwatch', kind: 'town', x: 775, y: 415, color: '#0f172a', notes: 'Southern coastal market town.' }
      ],
      features: [
        { id: 'tf-1', kind: 'mountains', label: 'Ironspine Peaks', x: 175, y: 135, scale: 1.1 },
        { id: 'tf-2', kind: 'forest', label: 'Whisperwood', x: 205, y: 365, scale: 1.0 },
        { id: 'tf-3', kind: 'mountains', label: 'Suncrest Range', x: 785, y: 215, scale: 1.0 }
      ]
    };
  }

  function escapeXml(s) {
    return String(s || '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function renderMarkerGlyph(m, isSelected) {
    const preset = MARKER_PRESETS[m.kind] || MARKER_PRESETS.town;
    const r = preset.radius;
    const col = m.color || preset.defaultColor;
    const ring = isSelected
      ? `<circle cx="${m.x}" cy="${m.y}" r="${r + 6}" fill="none" stroke="#2563eb" stroke-width="2" stroke-dasharray="3,2" />`
      : '';

    let glyph = '';
    if (preset.shape === 'star') {
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? r + 2 : (r + 2) * 0.45;
        const ang = (Math.PI / 5) * i - Math.PI / 2;
        pts.push(`${(m.x + rad * Math.cos(ang)).toFixed(1)},${(m.y + rad * Math.sin(ang)).toFixed(1)}`);
      }
      glyph = `<polygon points="${pts.join(' ')}" fill="${col}" stroke="#ffffff" stroke-width="1.3" />`;
    } else if (preset.shape === 'double-circle') {
      glyph = `<circle cx="${m.x}" cy="${m.y}" r="${r}" fill="#ffffff" stroke="${col}" stroke-width="2.2" />
               <circle cx="${m.x}" cy="${m.y}" r="${r * 0.48}" fill="${col}" />`;
    } else if (preset.shape === 'square') {
      glyph = `<rect x="${m.x - r}" y="${m.y - r}" width="${r * 2}" height="${r * 2}" fill="${col}" stroke="#ffffff" stroke-width="1.3" />`;
    } else if (preset.shape === 'diamond') {
      glyph = `<polygon points="${m.x},${m.y - r - 1} ${m.x + r + 1},${m.y} ${m.x},${m.y + r + 1} ${m.x - r - 1},${m.y}" fill="${col}" stroke="#ffffff" stroke-width="1.3" />`;
    } else if (preset.shape === 'triangle') {
      glyph = `<polygon points="${m.x},${m.y - r - 1} ${m.x + r + 1},${m.y + r} ${m.x - r - 1},${m.y + r}" fill="${col}" stroke="#ffffff" stroke-width="1.3" />`;
    } else {
      glyph = `<circle cx="${m.x}" cy="${m.y}" r="${r}" fill="${col}" stroke="#ffffff" stroke-width="1.2" />`;
    }

    return `
      <g class="wb-map-marker" data-mid="${m.id}" style="cursor:grab;">
        ${ring}
        ${glyph}
        <text x="${m.x}" y="${m.y - r - 5}" text-anchor="middle" font-size="${preset.fontSize}"
          font-family="Georgia, 'Times New Roman', serif" font-weight="${preset.bold ? '700' : '600'}"
          fill="#0f172a" stroke="#ffffff" stroke-width="3" paint-order="stroke">${escapeXml(m.name)}</text>
      </g>
    `;
  }

  function renderTerrainStamp(f, isSelected) {
    const sc = Number(f.scale) || 1;
    const ring = isSelected
      ? `<circle cx="${f.x}" cy="${f.y}" r="${26 * sc}" fill="none" stroke="#2563eb" stroke-width="1.8" stroke-dasharray="3,2" />`
      : '';
    let art = '';
    if (f.kind === 'mountains') {
      art = `
        <polygon points="${f.x - 22 * sc},${f.y + 10 * sc} ${f.x - 8 * sc},${f.y - 16 * sc} ${f.x + 6 * sc},${f.y + 10 * sc}" fill="#a89f91" stroke="#44403c" stroke-width="1.3" />
        <polygon points="${f.x - 4 * sc},${f.y + 10 * sc} ${f.x + 11 * sc},${f.y - 20 * sc} ${f.x + 25 * sc},${f.y + 10 * sc}" fill="#b8afa2" stroke="#44403c" stroke-width="1.3" />
      `;
    } else if (f.kind === 'forest') {
      art = `
        <circle cx="${f.x - 10 * sc}" cy="${f.y - 2 * sc}" r="${9 * sc}" fill="#65a30d" opacity="0.78" stroke="#365314" stroke-width="1.1" />
        <circle cx="${f.x + 8 * sc}" cy="${f.y - 4 * sc}" r="${10 * sc}" fill="#4d7c0f" opacity="0.78" stroke="#365314" stroke-width="1.1" />
        <circle cx="${f.x}" cy="${f.y + 5 * sc}" r="${9 * sc}" fill="#65a30d" opacity="0.82" stroke="#365314" stroke-width="1.1" />
      `;
    } else {
      art = `<ellipse cx="${f.x}" cy="${f.y}" rx="${20 * sc}" ry="${10 * sc}" fill="#cbd5e1" opacity="0.65" stroke="#64748b" stroke-width="1.1" />`;
    }

    return `
      <g class="wb-map-feature" data-fid="${f.id}" style="cursor:grab;">
        ${ring}
        ${art}
        ${
          f.label
            ? `<text x="${f.x}" y="${f.y + 22 * sc}" text-anchor="middle" font-size="10.5" font-style="italic"
                font-family="Georgia, serif" fill="#334155" stroke="#ffffff" stroke-width="2.5" paint-order="stroke">${escapeXml(f.label)}</text>`
            : ''
        }
      </g>
    `;
  }

  function renderMapSvg(mapData, selState = {}, draftPoints = []) {
    const w = Number(mapData.width) || 1000;
    const h = Number(mapData.height) || 640;
    const bgFill = mapData.parchmentTint ? '#f4ecd8' : (mapData.oceanColor || '#cfe8f8');

    // Optional coordinate graticule grid
    let gridSvg = '';
    if (mapData.showGrid) {
      const step = Math.max(40, Number(mapData.gridSpacing) || 80);
      const lines = [];
      for (let gx = step; gx < w; gx += step) {
        lines.push(`<line x1="${gx}" y1="0" x2="${gx}" y2="${h}" stroke="#0f172a" stroke-opacity="0.11" stroke-width="1" />`);
      }
      for (let gy = step; gy < h; gy += step) {
        lines.push(`<line x1="0" y1="${gy}" x2="${w}" y2="${gy}" stroke="#0f172a" stroke-opacity="0.11" stroke-width="1" />`);
      }
      gridSvg = `<g>${lines.join('')}</g>`;
    }

    // Continents / Regions / Polygons
    const polysSvg = (mapData.polygons || [])
      .map((poly) => {
        const isSel = selState.type === 'polygon' && selState.id === poly.id;
        const ptsStr = (poly.points || []).map((p) => `${p.x},${p.y}`).join(' ');
        const cx = poly.points.reduce((a, p) => a + p.x, 0) / (poly.points.length || 1);
        const cy = poly.points.reduce((a, p) => a + p.y, 0) / (poly.points.length || 1);
        const handles = isSel
          ? (poly.points || [])
              .map(
                (pt, idx) =>
                  `<circle class="wb-poly-vertex" data-pid="${poly.id}" data-vidx="${idx}" cx="${pt.x}" cy="${pt.y}" r="5.5" fill="#2563eb" stroke="#ffffff" stroke-width="1.5" style="cursor:move;" />`
              )
              .join('')
          : '';
        return `
          <g class="wb-map-poly" data-pid="${poly.id}" style="cursor:pointer;">
            <polygon points="${ptsStr}" fill="${poly.fill || '#e9e2c9'}"
              stroke="${isSel ? '#2563eb' : (poly.stroke || '#5c4d3c')}"
              stroke-width="${isSel ? (Number(poly.strokeWidth) || 2) + 1.2 : (poly.strokeWidth || 2)}"
              stroke-dasharray="${poly.dash || 'none'}" stroke-linejoin="round" />
            ${
              poly.name
                ? `<text x="${cx}" y="${cy}" text-anchor="middle" font-size="13" font-family="Georgia, serif"
                    letter-spacing="1.4" fill="#3f3626" opacity="0.72" font-weight="700">${escapeXml(poly.name.toUpperCase())}</text>`
                : ''
            }
            ${handles}
          </g>
        `;
      })
      .join('');

    // Borders, Divisional Lines, Rivers & Trade Routes
    const linesSvg = (mapData.lines || [])
      .map((ln) => {
        const isSel = selState.type === 'line' && selState.id === ln.id;
        const ptsStr = (ln.points || []).map((p) => `${p.x},${p.y}`).join(' ');
        const handles = isSel
          ? (ln.points || [])
              .map(
                (pt, idx) =>
                  `<circle class="wb-line-vertex" data-lid="${ln.id}" data-vidx="${idx}" cx="${pt.x}" cy="${pt.y}" r="5.5" fill="#2563eb" stroke="#ffffff" stroke-width="1.5" style="cursor:move;" />`
              )
              .join('')
          : '';
        return `
          <g class="wb-map-line" data-lid="${ln.id}" style="cursor:pointer;">
            <polyline points="${ptsStr}" fill="none" stroke="transparent" stroke-width="14" />
            <polyline points="${ptsStr}" fill="none"
              stroke="${isSel ? '#2563eb' : (ln.stroke || '#475569')}"
              stroke-width="${isSel ? (Number(ln.width) || 2) + 1.3 : (ln.width || 2)}"
              stroke-dasharray="${ln.dash || 'none'}"
              stroke-linecap="round" stroke-linejoin="round" />
            ${handles}
          </g>
        `;
      })
      .join('');

    const featuresSvg = (mapData.features || [])
      .map((f) => renderTerrainStamp(f, selState.type === 'feature' && selState.id === f.id))
      .join('');

    const markersSvg = (mapData.markers || [])
      .map((m) => renderMarkerGlyph(m, selState.type === 'marker' && selState.id === m.id))
      .join('');

    // Active vertex-drawing preview
    let draftSvg = '';
    if (draftPoints.length) {
      const dPts = draftPoints.map((p) => `${p.x},${p.y}`).join(' ');
      draftSvg = `
        <g>
          <polyline points="${dPts}" fill="none" stroke="#2563eb" stroke-width="2.2" stroke-dasharray="5,3" />
          ${draftPoints.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="4.5" fill="#2563eb" stroke="#ffffff" stroke-width="1.2" />`).join('')}
        </g>
      `;
    }

    // Cartouche Title, Compass Rose & Scale Bar
    const compassSvg = mapData.showCompass
      ? `
      <g transform="translate(${w - 64}, 64)">
        <circle cx="0" cy="0" r="24" fill="rgba(255,255,255,0.82)" stroke="#334155" stroke-width="1.3" />
        <polygon points="0,-20 5,0 0,20 -5,0" fill="#991b1b" />
        <polygon points="-20,0 0,-5 20,0 0,5" fill="#334155" />
        <text x="0" y="-27" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0f172a">N</text>
      </g>`
      : '';

    const scaleSvg = mapData.scaleLabel
      ? `
      <g transform="translate(24, ${h - 32})">
        <rect x="-6" y="-14" width="175" height="26" rx="3" fill="rgba(255,255,255,0.84)" stroke="#475569" stroke-width="1" />
        <line x1="6" y1="3" x2="96" y2="3" stroke="#0f172a" stroke-width="2.5" />
        <line x1="6" y1="-2" x2="6" y2="7" stroke="#0f172a" stroke-width="2" />
        <line x1="51" y1="-1" x2="51" y2="6" stroke="#0f172a" stroke-width="1.5" />
        <line x1="96" y1="-2" x2="96" y2="7" stroke="#0f172a" stroke-width="2" />
        <text x="104" y="6" font-size="10.5" font-weight="700" fill="#0f172a">${escapeXml(mapData.scaleLabel)}</text>
      </g>`
      : '';

    const titleCartouche = mapData.title
      ? `
      <g transform="translate(18, 18)">
        <rect x="0" y="0" width="${Math.min(w - 140, mapData.title.length * 8.2 + 28)}" height="32" rx="4"
          fill="rgba(255,255,255,0.88)" stroke="#5c4d3c" stroke-width="1.5" />
        <text x="14" y="21" font-size="14" font-family="Georgia, serif" font-weight="700" fill="#1e293b">${escapeXml(mapData.title)}</text>
      </g>`
      : '';

    return `<svg id="wb-map-svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg"
      style="background:${bgFill};border:2px solid #475569;border-radius:6px;user-select:none;display:block;">
      ${gridSvg}
      ${polysSvg}
      ${linesSvg}
      ${featuresSvg}
      ${markersSvg}
      ${draftSvg}
      ${titleCartouche}
      ${compassSvg}
      ${scaleSvg}
    </svg>`;
  }

  function renderEmbeddedEditor(container, worldObj, onSaveCallback) {
    if (!worldObj.mapData) {
      worldObj.mapData = createDefaultMapData(worldObj.name || 'World');
    }
    const mapData = worldObj.mapData;
    let activeTool = 'select'; // 'select' | 'add-marker' | 'draw-border' | 'draw-division' | 'draw-river' | 'draw-poly' | 'add-terrain'
    let newMarkerKind = 'city';
    let newTerrainKind = 'mountains';
    let draftPoints = [];
    let selected = { type: 'marker', id: mapData.markers[0]?.id || null };

    function draw() {
      container.innerHTML = `
        <div class="card" style="padding:12px;">
          <!-- Map Toolbar -->
          <div class="row" style="justify-content:space-between;margin-bottom:8px;padding-bottom:8px;border-bottom:1px solid var(--card-border);">
            <div class="row" style="gap:6px;">
              <button type="button" class="btn ${activeTool === 'select' ? '' : 'ghost'}" data-mtool="select">✋ Select / Drag</button>
              <button type="button" class="btn ${activeTool === 'add-marker' ? '' : 'ghost'}" data-mtool="add-marker">📍 Place City / Town Marker</button>
              <select id="wb-new-mk-kind" style="padding:4px 7px;font-size:12px;">
                ${Object.entries(MARKER_PRESETS)
                  .map(([k, cfg]) => `<option value="${k}" ${newMarkerKind === k ? 'selected' : ''}>${cfg.label}</option>`)
                  .join('')}
              </select>
              <button type="button" class="btn ${activeTool === 'draw-border' ? '' : 'ghost'}" data-mtool="draw-border">🟥 Draw Border</button>
              <button type="button" class="btn ${activeTool === 'draw-division' ? '' : 'ghost'}" data-mtool="draw-division">✂️ Draw Divisional Line</button>
              <button type="button" class="btn ${activeTool === 'draw-river' ? '' : 'ghost'}" data-mtool="draw-river">🌊 Draw River / Route</button>
              <button type="button" class="btn ${activeTool === 'draw-poly' ? '' : 'ghost'}" data-mtool="draw-poly">🏝️ Draw Region / Landmass</button>
              <button type="button" class="btn ${activeTool === 'add-terrain' ? '' : 'ghost'}" data-mtool="add-terrain">⛰️ Stamp Terrain</button>
            </div>
            <div class="row" style="gap:6px;">
              ${
                draftPoints.length
                  ? `<button type="button" class="btn" id="wb-finish-shape">✅ Finish Shape (${draftPoints.length} pts)</button>
                     <button type="button" class="btn danger" id="wb-cancel-shape">Cancel</button>`
                  : ''
              }
              <button type="button" class="btn secondary" id="wb-export-svg">Export SVG Map</button>
            </div>
          </div>

          <div style="font-size:11.5px;color:var(--muted);margin-bottom:8px;">
            ${
              activeTool === 'select'
                ? 'Click any marker, border, divisional line, region, or terrain stamp to edit its properties, or drag markers and vertices directly on the map.'
                : activeTool === 'add-marker'
                ? `Click anywhere on the map canvas to place a new <strong>${MARKER_PRESETS[newMarkerKind]?.label}</strong>.`
                : activeTool === 'add-terrain'
                ? `Click anywhere on the map canvas to stamp <strong>${newTerrainKind}</strong>.`
                : 'Click points on the map canvas to trace vertices, then click <strong>✅ Finish Shape</strong> above (or double-click).'
            }
          </div>

          <div style="display:grid;grid-template-columns:1.8fr 1fr;gap:14px;align-items:start;">
            <!-- Left: Interactive SVG Map Viewport -->
            <div id="wb-svg-host" style="overflow:auto;max-height:70vh;border-radius:6px;"></div>

            <!-- Right: Selected Feature / Border / Marker / Canvas Inspector -->
            <div id="wb-map-inspector" class="card" style="max-height:70vh;overflow:auto;margin-bottom:0;"></div>
          </div>
        </div>
      `;

      const svgHost = container.querySelector('#wb-svg-host');
      svgHost.innerHTML = renderMapSvg(mapData, selected, draftPoints);
      const svgEl = svgHost.querySelector('#wb-map-svg');

      // Tool buttons
      container.querySelectorAll('[data-mtool]').forEach((btn) => {
        btn.onclick = () => {
          activeTool = btn.dataset.mtool;
          draftPoints = [];
          draw();
        };
      });

      container.querySelector('#wb-new-mk-kind').onchange = (e) => {
        newMarkerKind = e.target.value;
        activeTool = 'add-marker';
        draw();
      };

      const finishBtn = container.querySelector('#wb-finish-shape');
      if (finishBtn) finishBtn.onclick = commitDraftShape;
      const cancelBtn = container.querySelector('#wb-cancel-shape');
      if (cancelBtn) cancelBtn.onclick = () => { draftPoints = []; draw(); };

      container.querySelector('#wb-export-svg').onclick = () => {
        const cleanSvg = renderMapSvg(mapData, {}, []);
        window.typologyDesktop?.exportFile({
          defaultName: `${(mapData.title || 'world_map').replace(/\W+/g, '_')}.svg`,
          content: cleanSvg,
          isBase64: false
        });
      };

      function getSvgCoords(ev) {
        const rect = svgEl.getBoundingClientRect();
        return {
          x: Math.max(10, Math.min(mapData.width - 10, Math.round(ev.clientX - rect.left))),
          y: Math.max(10, Math.min(mapData.height - 10, Math.round(ev.clientY - rect.top)))
        };
      }

      function commitDraftShape() {
        if (activeTool === 'draw-poly' && draftPoints.length >= 3) {
          const np = {
            id: nextId('poly'),
            name: `Region ${mapData.polygons.length + 1}`,
            fill: '#e6dfc3',
            stroke: '#5c4d3c',
            strokeWidth: 2.2,
            dash: 'none',
            points: [...draftPoints]
          };
          mapData.polygons.push(np);
          selected = { type: 'polygon', id: np.id };
        } else if (
          (activeTool === 'draw-border' || activeTool === 'draw-division' || activeTool === 'draw-river') &&
          draftPoints.length >= 2
        ) {
          const styleKey =
            activeTool === 'draw-border'
              ? 'national-border'
              : activeTool === 'draw-division'
              ? 'divisional-line'
              : 'river';
          const st = LINE_STYLES[styleKey];
          const nl = {
            id: nextId('line'),
            name:
              activeTool === 'draw-border'
                ? `Border ${mapData.lines.length + 1}`
                : activeTool === 'draw-division'
                ? `Divisional Line ${mapData.lines.length + 1}`
                : `River / Route ${mapData.lines.length + 1}`,
            styleKey,
            stroke: st.stroke,
            width: st.width,
            dash: st.dash,
            points: [...draftPoints]
          };
          mapData.lines.push(nl);
          selected = { type: 'line', id: nl.id };
        }
        draftPoints = [];
        activeTool = 'select';
        if (onSaveCallback) onSaveCallback();
        draw();
      }

      // Dragging markers, terrain stamps, and polygon/line vertices
      let dragTarget = null;

      svgEl.querySelectorAll('.wb-map-marker').forEach((g) => {
        g.onmousedown = (ev) => {
          if (activeTool !== 'select') return;
          ev.stopPropagation();
          selected = { type: 'marker', id: g.dataset.mid };
          dragTarget = { kind: 'marker', item: mapData.markers.find((m) => m.id === g.dataset.mid) };
          renderMapInspector();
        };
      });

      svgEl.querySelectorAll('.wb-map-feature').forEach((g) => {
        g.onmousedown = (ev) => {
          if (activeTool !== 'select') return;
          ev.stopPropagation();
          selected = { type: 'feature', id: g.dataset.fid };
          dragTarget = { kind: 'feature', item: mapData.features.find((f) => f.id === g.dataset.fid) };
          renderMapInspector();
        };
      });

      svgEl.querySelectorAll('.wb-poly-vertex').forEach((c) => {
        c.onmousedown = (ev) => {
          ev.stopPropagation();
          const poly = mapData.polygons.find((p) => p.id === c.dataset.pid);
          if (poly) dragTarget = { kind: 'vertex', pt: poly.points[Number(c.dataset.vidx)] };
        };
      });

      svgEl.querySelectorAll('.wb-line-vertex').forEach((c) => {
        c.onmousedown = (ev) => {
          ev.stopPropagation();
          const ln = mapData.lines.find((l) => l.id === c.dataset.lid);
          if (ln) dragTarget = { kind: 'vertex', pt: ln.points[Number(c.dataset.vidx)] };
        };
      });

      svgEl.querySelectorAll('.wb-map-line').forEach((g) => {
        g.onclick = (ev) => {
          if (activeTool !== 'select') return;
          ev.stopPropagation();
          selected = { type: 'line', id: g.dataset.lid };
          draw();
        };
      });

      svgEl.querySelectorAll('.wb-map-poly').forEach((g) => {
        g.onclick = (ev) => {
          if (activeTool !== 'select') return;
          ev.stopPropagation();
          selected = { type: 'polygon', id: g.dataset.pid };
          draw();
        };
      });

      svgEl.onmousemove = (ev) => {
        if (!dragTarget) return;
        const pos = getSvgCoords(ev);
        if (dragTarget.kind === 'marker' || dragTarget.kind === 'feature') {
          dragTarget.item.x = pos.x;
          dragTarget.item.y = pos.y;
        } else if (dragTarget.kind === 'vertex' && dragTarget.pt) {
          dragTarget.pt.x = pos.x;
          dragTarget.pt.y = pos.y;
        }
        svgHost.innerHTML = renderMapSvg(mapData, selected, draftPoints);
      };

      window.addEventListener(
        'mouseup',
        () => {
          if (dragTarget) {
            dragTarget = null;
            if (onSaveCallback) onSaveCallback();
            draw();
          }
        },
        { once: true }
      );

      svgEl.onclick = (ev) => {
        if (activeTool === 'select') return;
        const pos = getSvgCoords(ev);
        if (activeTool === 'add-marker') {
          const preset = MARKER_PRESETS[newMarkerKind] || MARKER_PRESETS.town;
          const nm = {
            id: nextId('mk'),
            name: `${preset.label.split(' ')[0]} ${mapData.markers.length + 1}`,
            kind: newMarkerKind,
            x: pos.x,
            y: pos.y,
            color: preset.defaultColor,
            notes: ''
          };
          mapData.markers.push(nm);
          selected = { type: 'marker', id: nm.id };
          activeTool = 'select';
          if (onSaveCallback) onSaveCallback();
          draw();
        } else if (activeTool === 'add-terrain') {
          const nf = {
            id: nextId('tf'),
            kind: newTerrainKind,
            label: newTerrainKind === 'mountains' ? 'Highland Range' : 'Great Forest',
            x: pos.x,
            y: pos.y,
            scale: 1.0
          };
          mapData.features.push(nf);
          selected = { type: 'feature', id: nf.id };
          activeTool = 'select';
          if (onSaveCallback) onSaveCallback();
          draw();
        } else if (
          activeTool === 'draw-border' ||
          activeTool === 'draw-division' ||
          activeTool === 'draw-river' ||
          activeTool === 'draw-poly'
        ) {
          draftPoints.push(pos);
          draw();
        }
      };

      svgEl.ondblclick = () => {
        if (draftPoints.length >= 2) commitDraftShape();
      };

      renderMapInspector();
    }

    function renderMapInspector() {
      const insp = container.querySelector('#wb-map-inspector');
      if (!insp) return;

      const globalSection = `
        <details style="margin-bottom:12px;">
          <summary style="cursor:pointer;font-weight:700;color:var(--heading-color);">🌐 Map Canvas & Cartouche Settings</summary>
          <div style="margin-top:8px;">
            <label style="display:block;font-size:12px;margin-bottom:6px;">Map Title
              <input id="wm-title" value="${escapeXml(mapData.title)}" style="width:100%;margin-top:2px;" />
            </label>
            <div class="grid-2" style="margin-bottom:6px;">
              <label style="font-size:12px;">Ocean / Base Color
                <input id="wm-ocean" type="color" value="${mapData.oceanColor || '#cfe8f8'}" style="width:100%;height:30px;padding:2px;" />
              </label>
              <label style="font-size:12px;">Scale Bar Label
                <input id="wm-scale" value="${escapeXml(mapData.scaleLabel || '')}" style="width:100%;" />
              </label>
            </div>
            <div class="row" style="font-size:12px;">
              <label><input type="checkbox" id="wm-grid" ${mapData.showGrid ? 'checked' : ''} /> Graticule Grid</label>
              <label><input type="checkbox" id="wm-compass" ${mapData.showCompass ? 'checked' : ''} /> Compass Rose</label>
              <label><input type="checkbox" id="wm-parchment" ${mapData.parchmentTint ? 'checked' : ''} /> Parchment Base</label>
            </div>
          </div>
        </details>
        <hr style="border-color:var(--td-border);" />
      `;

      let itemHtml = '';

      if (selected.type === 'marker') {
        const m = mapData.markers.find((x) => x.id === selected.id);
        if (m) {
          itemHtml = `
            <h4 style="margin:0 0 8px 0;">📍 City / Town Marker Inspector</h4>
            <label style="display:block;font-size:12px;margin-bottom:6px;">Settlement Name
              <input id="mk-name" value="${escapeXml(m.name)}" style="width:100%;margin-top:2px;" />
            </label>
            <div class="grid-2" style="margin-bottom:6px;">
              <label style="font-size:12px;">Marker Tier
                <select id="mk-kind" style="width:100%;">
                  ${Object.entries(MARKER_PRESETS)
                    .map(([k, cfg]) => `<option value="${k}" ${m.kind === k ? 'selected' : ''}>${cfg.label}</option>`)
                    .join('')}
                </select>
              </label>
              <label style="font-size:12px;">Marker Color
                <input id="mk-col" type="color" value="${m.color || '#dc2626'}" style="width:100%;height:30px;padding:2px;" />
              </label>
            </div>
            <label style="display:block;font-size:12px;margin-bottom:10px;">Gazetteer / Lore Notes
              <textarea id="mk-notes" rows="3" style="width:100%;margin-top:2px;">${escapeXml(m.notes || '')}</textarea>
            </label>
            <button type="button" class="btn danger" id="mk-del">Delete Marker</button>
          `;
        }
      } else if (selected.type === 'line') {
        const ln = mapData.lines.find((x) => x.id === selected.id);
        if (ln) {
          itemHtml = `
            <h4 style="margin:0 0 8px 0;">✂️ Border / Divisional Line Inspector</h4>
            <label style="display:block;font-size:12px;margin-bottom:6px;">Border / Division Name
              <input id="ln-name" value="${escapeXml(ln.name)}" style="width:100%;margin-top:2px;" />
            </label>
            <label style="display:block;font-size:12px;margin-bottom:6px;">Line Classification Preset
              <select id="ln-style" style="width:100%;">
                ${Object.entries(LINE_STYLES)
                  .map(([k, cfg]) => `<option value="${k}" ${ln.styleKey === k ? 'selected' : ''}>${cfg.label}</option>`)
                  .join('')}
              </select>
            </label>
            <div class="grid-3" style="margin-bottom:10px;">
              <label style="font-size:12px;">Color
                <input id="ln-col" type="color" value="${ln.stroke || '#991b1b'}" style="width:100%;height:30px;padding:2px;" />
              </label>
              <label style="font-size:12px;">Width (px)
                <input id="ln-width" type="number" step="0.5" min="0.5" max="10" value="${ln.width || 2}" style="width:100%;" />
              </label>
              <label style="font-size:12px;">Dash Pattern
                <select id="ln-dash" style="width:100%;">
                  <option value="none" ${(ln.dash || 'none') === 'none' ? 'selected' : ''}>Solid Line</option>
                  <option value="7,4" ${ln.dash === '7,4' ? 'selected' : ''}>Dashed (7,4)</option>
                  <option value="3,3" ${ln.dash === '3,3' ? 'selected' : ''}>Dotted (3,3)</option>
                  <option value="8,4,2,4" ${ln.dash === '8,4,2,4' ? 'selected' : ''}>Dash-Dot</option>
                </select>
              </label>
            </div>
            <div class="row">
              <button type="button" class="btn secondary" id="ln-add-pt">+ Add Midpoint Vertex</button>
              <button type="button" class="btn danger" id="ln-del">Delete Line</button>
            </div>
          `;
        }
      } else if (selected.type === 'polygon') {
        const poly = mapData.polygons.find((x) => x.id === selected.id);
        if (poly) {
          itemHtml = `
            <h4 style="margin:0 0 8px 0;">🏝️ Continent / Region Polygon Inspector</h4>
            <label style="display:block;font-size:12px;margin-bottom:6px;">Region / Landmass Name
              <input id="pl-name" value="${escapeXml(poly.name)}" style="width:100%;margin-top:2px;" />
            </label>
            <div class="grid-3" style="margin-bottom:10px;">
              <label style="font-size:12px;">Land Fill
                <input id="pl-fill" type="color" value="${poly.fill || '#e9e2c9'}" style="width:100%;height:30px;padding:2px;" />
              </label>
              <label style="font-size:12px;">Coast / Border
                <input id="pl-stroke" type="color" value="${poly.stroke || '#5c4d3c'}" style="width:100%;height:30px;padding:2px;" />
              </label>
              <label style="font-size:12px;">Border Width
                <input id="pl-width" type="number" step="0.5" min="0.5" max="8" value="${poly.strokeWidth || 2}" style="width:100%;" />
              </label>
            </div>
            <button type="button" class="btn danger" id="pl-del">Delete Region</button>
          `;
        }
      } else if (selected.type === 'feature') {
        const tf = mapData.features.find((x) => x.id === selected.id);
        if (tf) {
          itemHtml = `
            <h4 style="margin:0 0 8px 0;">⛰️ Terrain Feature Inspector</h4>
            <label style="display:block;font-size:12px;margin-bottom:6px;">Feature Name
              <input id="tf-name" value="${escapeXml(tf.label || '')}" style="width:100%;margin-top:2px;" />
            </label>
            <div class="grid-2" style="margin-bottom:10px;">
              <label style="font-size:12px;">Terrain Type
                <select id="tf-kind" style="width:100%;">
                  <option value="mountains" ${tf.kind === 'mountains' ? 'selected' : ''}>Mountain Range</option>
                  <option value="forest" ${tf.kind === 'forest' ? 'selected' : ''}>Forest / Woodland</option>
                  <option value="marsh" ${tf.kind === 'marsh' ? 'selected' : ''}>Marsh / Highland</option>
                </select>
              </label>
              <label style="font-size:12px;">Scale
                <input id="tf-scale" type="number" step="0.1" min="0.5" max="2.5" value="${tf.scale || 1}" style="width:100%;" />
              </label>
            </div>
            <button type="button" class="btn danger" id="tf-del">Delete Terrain Stamp</button>
          `;
        }
      } else {
        itemHtml = '<p style="font-size:12.5px;color:var(--muted);">Click any city marker, border, divisional line, or region on the map to configure it.</p>';
      }

      insp.innerHTML = globalSection + itemHtml;

      // Global bindings
      insp.querySelector('#wm-title').oninput = (e) => { mapData.title = e.target.value; if (onSaveCallback) onSaveCallback(); draw(); };
      insp.querySelector('#wm-ocean').oninput = (e) => { mapData.oceanColor = e.target.value; if (onSaveCallback) onSaveCallback(); draw(); };
      insp.querySelector('#wm-scale').oninput = (e) => { mapData.scaleLabel = e.target.value; if (onSaveCallback) onSaveCallback(); draw(); };
      insp.querySelector('#wm-grid').onchange = (e) => { mapData.showGrid = e.target.checked; if (onSaveCallback) onSaveCallback(); draw(); };
      insp.querySelector('#wm-compass').onchange = (e) => { mapData.showCompass = e.target.checked; if (onSaveCallback) onSaveCallback(); draw(); };
      insp.querySelector('#wm-parchment').onchange = (e) => { mapData.parchmentTint = e.target.checked; if (onSaveCallback) onSaveCallback(); draw(); };

      // Marker bindings
      if (selected.type === 'marker') {
        const m = mapData.markers.find((x) => x.id === selected.id);
        if (m) {
          insp.querySelector('#mk-name').oninput = (e) => { m.name = e.target.value; if (onSaveCallback) onSaveCallback(); draw(); };
          insp.querySelector('#mk-kind').onchange = (e) => {
            m.kind = e.target.value;
            m.color = MARKER_PRESETS[m.kind]?.defaultColor || m.color;
            if (onSaveCallback) onSaveCallback();
            draw();
          };
          insp.querySelector('#mk-col').oninput = (e) => { m.color = e.target.value; if (onSaveCallback) onSaveCallback(); draw(); };
          insp.querySelector('#mk-notes').oninput = (e) => { m.notes = e.target.value; if (onSaveCallback) onSaveCallback(); };
          insp.querySelector('#mk-del').onclick = () => {
            mapData.markers = mapData.markers.filter((x) => x.id !== m.id);
            selected = { type: null, id: null };
            if (onSaveCallback) onSaveCallback();
            draw();
          };
        }
      } else if (selected.type === 'line') {
        const ln = mapData.lines.find((x) => x.id === selected.id);
        if (ln) {
          insp.querySelector('#ln-name').oninput = (e) => { ln.name = e.target.value; if (onSaveCallback) onSaveCallback(); };
          insp.querySelector('#ln-style').onchange = (e) => {
            ln.styleKey = e.target.value;
            const st = LINE_STYLES[ln.styleKey];
            if (st) {
              ln.stroke = st.stroke;
              ln.width = st.width;
              ln.dash = st.dash;
            }
            if (onSaveCallback) onSaveCallback();
            draw();
          };
          insp.querySelector('#ln-col').oninput = (e) => { ln.stroke = e.target.value; if (onSaveCallback) onSaveCallback(); draw(); };
          insp.querySelector('#ln-width').oninput = (e) => { ln.width = Number(e.target.value) || 2; if (onSaveCallback) onSaveCallback(); draw(); };
          insp.querySelector('#ln-dash').onchange = (e) => { ln.dash = e.target.value; if (onSaveCallback) onSaveCallback(); draw(); };
          insp.querySelector('#ln-add-pt').onclick = () => {
            if (ln.points.length >= 2) {
              const p1 = ln.points[ln.points.length - 2];
              const p2 = ln.points[ln.points.length - 1];
              ln.points.splice(ln.points.length - 1, 0, {
                x: Math.round((p1.x + p2.x) / 2),
                y: Math.round((p1.y + p2.y) / 2)
              });
              if (onSaveCallback) onSaveCallback();
              draw();
            }
          };
          insp.querySelector('#ln-del').onclick = () => {
            mapData.lines = mapData.lines.filter((x) => x.id !== ln.id);
            selected = { type: null, id: null };
            if (onSaveCallback) onSaveCallback();
            draw();
          };
        }
      } else if (selected.type === 'polygon') {
        const poly = mapData.polygons.find((x) => x.id === selected.id);
        if (poly) {
          insp.querySelector('#pl-name').oninput = (e) => { poly.name = e.target.value; if (onSaveCallback) onSaveCallback(); draw(); };
          insp.querySelector('#pl-fill').oninput = (e) => { poly.fill = e.target.value; if (onSaveCallback) onSaveCallback(); draw(); };
          insp.querySelector('#pl-stroke').oninput = (e) => { poly.stroke = e.target.value; if (onSaveCallback) onSaveCallback(); draw(); };
          insp.querySelector('#pl-width').oninput = (e) => { poly.strokeWidth = Number(e.target.value) || 2; if (onSaveCallback) onSaveCallback(); draw(); };
          insp.querySelector('#pl-del').onclick = () => {
            mapData.polygons = mapData.polygons.filter((x) => x.id !== poly.id);
            selected = { type: null, id: null };
            if (onSaveCallback) onSaveCallback();
            draw();
          };
        }
      } else if (selected.type === 'feature') {
        const tf = mapData.features.find((x) => x.id === selected.id);
        if (tf) {
          insp.querySelector('#tf-name').oninput = (e) => { tf.label = e.target.value; if (onSaveCallback) onSaveCallback(); draw(); };
          insp.querySelector('#tf-kind').onchange = (e) => { tf.kind = e.target.value; if (onSaveCallback) onSaveCallback(); draw(); };
          insp.querySelector('#tf-scale').oninput = (e) => { tf.scale = Number(e.target.value) || 1; if (onSaveCallback) onSaveCallback(); draw(); };
          insp.querySelector('#tf-del').onclick = () => {
            mapData.features = mapData.features.filter((x) => x.id !== tf.id);
            selected = { type: null, id: null };
            if (onSaveCallback) onSaveCallback();
            draw();
          };
        }
      }
    }

    draw();
  }

  return { createDefaultMapData, renderEmbeddedEditor, renderMapSvg };
})();