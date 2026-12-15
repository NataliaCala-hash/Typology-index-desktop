// web/app/entity_page.js
window.EntityInspector = (() => {
  const registry = new Map(); // id -> EntityRecord

  function toWikipediaUrl(label, explicitWiki) {
    if (explicitWiki) return explicitWiki;
    const clean = (label || '')
      .replace(/^[a-z]+:/i, '')
      .replace(/([a-z])([A-Z])/g, '$1_$2')
      .trim()
      .replace(/\s+/g, '_');
    return `https://en.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(clean)}`;
  }

  function registerEntity(record) {
    const id = record.iri || record.id || record.label;
    if (!id) return;
    const existing = registry.get(id) || {};
    registry.set(id, {
      ...existing,
      ...record,
      id,
      wikipediaUrl: toWikipediaUrl(record.label || id, record.wikipediaUrl)
    });
  }

  function parseTurtleIntoRegistry(ttlText, sourceOntology) {
    const prefixMap = {};
    const prefixRegex = /@prefix\s+([a-zA-Z0-9_-]*):\s*<([^>]+)>\s*\./g;
    let m;
    while ((m = prefixRegex.exec(ttlText)) !== null) {
      prefixMap[m[1]] = m[2];
    }

    // Split Turtle blocks terminated by '.'
    const blocks = ttlText.split(/\.\s*\n/);
    for (const block of blocks) {
      const trimmed = block.trim();
      if (!trimmed || trimmed.startsWith('@') || trimmed.startsWith('#')) continue;

      const subjMatch = trimmed.match(/^([^\s;]+)\s+([\s\S]+)$/);
      if (!subjMatch) continue;
      const subject = subjMatch[1];
      const body = subjMatch[2];

      let kind = 'Ontology Term';
      if (/owl:Class|rdfs:Class/.test(body)) kind = 'Ontology Class';
      else if (/owl:ObjectProperty/.test(body)) kind = 'Object Property';
      else if (/owl:DatatypeProperty/.test(body)) kind = 'Datatype Property';
      else if (/owl:AnnotationProperty/.test(body)) kind = 'Annotation Property';
      else if (/rdf:Property/.test(body)) kind = 'RDF Property';

      const labelMatch = body.match(/rdfs:label\s+"([^"]+)"/);
      const defMatch = body.match(/(?:skos:definition|obo:IAO_0000115|rdfs:comment)\s+"([^"]+)"/);
      const subClassMatch = body.match(/rdfs:subClassOf\s+([^\s;]+)/);
      const subPropMatch = body.match(/rdfs:subPropertyOf\s+([^\s;]+)/);
      const domainMatch = body.match(/rdfs:domain\s+([^\s;]+)/);
      const rangeMatch = body.match(/rdfs:range\s+([^\s;]+)/);

      const label = labelMatch ? labelMatch[1] : subject.replace(/^[^:]+:/, '');
      registerEntity({
        id: subject,
        iri: subject,
        label,
        kind,
        ontology: sourceOntology,
        definition: defMatch ? defMatch[1] : '',
        parent: subClassMatch?.[1] || subPropMatch?.[1] || null,
        domain: domainMatch?.[1] || null,
        range: rangeMatch?.[1] || null,
        rawAxioms: trimmed
      });
    }
  }

  async function indexAllSources() {
    // Index Ontology files
    const ontoFiles = [
      ['BFO', 'app/bfo.txt'],
      ['CCO', 'app/cco.txt'],
      ['DLP', 'app/dlp.txt'],
      ['DUL', 'app/dul.txt']
    ];
    for (const [name, url] of ontoFiles) {
      try {
        const res = await fetch(url);
        if (res.ok) parseTurtleIntoRegistry(await res.text(), name);
      } catch {}
    }

    // Index Linguistic Features (atlas.json) & Terms (terms.json)
    try {
      const atlas = await (await fetch('app/atlas.json')).json();
      const features = Array.isArray(atlas) ? atlas : (atlas.features || Object.values(atlas));
      for (const f of features) {
        if (!f || typeof f !== 'object') continue;
        registerEntity({
          id: f.id || f.code || f.name,
          label: f.name || f.title || f.id,
          kind: 'Linguistic Feature',
          ontology: f.area || 'Typological Atlas',
          definition: f.description || f.summary || '',
          values: f.values || f.categories || [],
          wikipediaUrl: f.wikipedia || null
        });
      }
    } catch {}

    try {
      const terms = await (await fetch('app/terms.json')).json();
      const list = Array.isArray(terms) ? terms : Object.values(terms);
      for (const t of list) {
        if (!t || typeof t !== 'object') continue;
        registerEntity({
          id: t.id || t.term || t.name,
          label: t.term || t.name || t.id,
          kind: 'Linguistic Term / Feature',
          ontology: t.category || 'Linguistic Terminology',
          definition: t.definition || t.description || '',
          wikipediaUrl: t.wikipedia || null
        });
      }
    } catch {}
  }

  function renderEntityPage(container, entityId) {
    const item = registry.get(entityId);
    if (!item) {
      container.innerHTML = `<div class="v2-card">Entity <code>${entityId}</code> not found.</div>`;
      return;
    }

    const children = [...registry.values()].filter((e) => e.parent === item.id);

    container.innerHTML = `
      <div class="ols-page">
        <div class="ols-header">
          <span class="ols-badge">${item.kind}</span>
          <span class="ols-source">${item.ontology || ''}</span>
          <h2>${item.label}</h2>
          <div class="ols-iri"><code>${item.iri || item.id}</code></div>
          <div class="ols-actions">
            <a href="${item.wikipediaUrl}" target="_blank" rel="noopener" class="v2-btn v2-btn-primary">
              Open on Wikipedia ↗
            </a>
          </div>
        </div>

        <table class="ols-table">
          <tbody>
            <tr><th>Definition</th><td>${item.definition || '<em>No formal textual definition in source.</em>'}</td></tr>
            ${item.parent ? `<tr><th>SubClass / SubProperty Of</th><td><a href="#" data-inspect="${item.parent}">${item.parent}</a></td></tr>` : ''}
            ${item.domain ? `<tr><th>rdfs:domain</th><td><a href="#" data-inspect="${item.domain}">${item.domain}</a></td></tr>` : ''}
            ${item.range ? `<tr><th>rdfs:range</th><td><a href="#" data-inspect="${item.range}">${item.range}</a></td></tr>` : ''}
            ${item.values?.length ? `<tr><th>Feature Values</th><td>${item.values.map((v) => `<span class="v2-pill">${typeof v === 'string' ? v : (v.name || v.label)}</span>`).join(' ')}</td></tr>` : ''}
            ${children.length ? `<tr><th>Direct Sub-entities (${children.length})</th><td>${children.map((c) => `<a href="#" class="v2-pill" data-inspect="${c.id}">${c.label}</a>`).join(' ')}</td></tr>` : ''}
          </tbody>
        </table>

        ${item.rawAxioms ? `<details open><summary>Source Axioms (Turtle)</summary><pre class="v2-code">${item.rawAxioms}</pre></details>` : ''}
      </div>
    `;

    container.querySelectorAll('[data-inspect]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        renderEntityPage(container, el.dataset.inspect);
      });
    });
  }

  return {
    indexAllSources,
    registerEntity,
    parseTurtleIntoRegistry,
    search: (q) => {
      const needle = (q || '').toLowerCase();
      return [...registry.values()].filter(
        (e) => (e.label || '').toLowerCase().includes(needle) || (e.id || '').toLowerCase().includes(needle)
      );
    },
    renderEntityPage
  };
})();