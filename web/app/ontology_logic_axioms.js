// web/app/ontology_logic_axioms.js
// Symbolic Logic (FOL & Description Logic) Axiom Store, Built-in Definitions for
// BFO 2020 / CCO / DUL / DLP / OWL / RDFS / SKOS, Live OLS4 Axiom Lookup,
// Symbol Palette, and Search Indexer for Terms & Atlas + Ontology Studio.

window.OntologyLogicAxioms = (() => {
  const LOGIC_SYMBOLS = ['∀', '∃', '⊑', '≡', '⊓', '⊔', '¬', '→', '↔', '∧', '∨', '⊥', '⊤', '≠', '∈'];
  const olsAxiomCache = new Map();

  // Canonical First-Order Logic (FOL) & Description Logic (DL) axioms for built-in catalog entities
  const BUILTIN_AXIOMS = {
    // OWL / RDFS / RDF / SKOS
    'owl:Thing': { dl: '⊤', fol: '∀x (Thing(x))' },
    'owl:Nothing': { dl: '⊥', fol: '¬∃x (Nothing(x))' },
    'rdfs:subClassOf': { dl: 'C ⊑ D', fol: '∀x (C(x) → D(x))' },
    'rdfs:subPropertyOf': { dl: 'R ⊑ S', fol: '∀x∀y (R(x,y) → S(x,y))' },
    'rdfs:domain': { dl: '∃R.⊤ ⊑ C', fol: '∀x∀y (R(x,y) → C(x))' },
    'rdfs:range': { dl: '⊤ ⊑ ∀R.C', fol: '∀x∀y (R(x,y) → C(y))' },
    'owl:equivalentClass': { dl: 'C ≡ D', fol: '∀x (C(x) ↔ D(x))' },
    'owl:disjointWith': { dl: 'C ⊓ D ⊑ ⊥', fol: '∀x ¬(C(x) ∧ D(x))' },
    'owl:inverseOf': { dl: 'R ≡ S⁻', fol: '∀x∀y (R(x,y) ↔ S(y,x))' },
    'owl:sameAs': { dl: '{a} ≡ {b}', fol: 'a = b' },
    'owl:TransitiveProperty': { dl: 'R ∘ R ⊑ R', fol: '∀x∀y∀z ((R(x,y) ∧ R(y,z)) → R(x,z))' },
    'owl:SymmetricProperty': { dl: 'R ≡ R⁻', fol: '∀x∀y (R(x,y) → R(y,x))' },
    'owl:FunctionalProperty': { dl: '⊤ ⊑ ≤1 R.⊤', fol: '∀x∀y∀z ((R(x,y) ∧ R(x,z)) → y = z)' },
    'skos:broader': { dl: 'skos:broader ≡ skos:narrower⁻', fol: '∀x∀y (broader(x,y) → (Concept(x) ∧ Concept(y)))' },
    'skos:narrower': { dl: 'skos:narrower ≡ skos:broader⁻', fol: '∀x∀y (narrower(x,y) ↔ broader(y,x))' },

    // BFO 2020 Classes
    'bfo:BFO_0000001': { dl: 'Entity ≡ Continuant ⊔ Occurrent', fol: '∀x (Entity(x) ↔ (Continuant(x) ∨ Occurrent(x)))' },
    'bfo:BFO_0000002': { dl: 'Continuant ⊑ Entity ⊓ ¬Occurrent', fol: '∀x (Continuant(x) → (Entity(x) ∧ ¬Occurrent(x)))' },
    'bfo:BFO_0000003': { dl: 'Occurrent ⊑ Entity ⊓ ¬Continuant', fol: '∀x (Occurrent(x) → (Entity(x) ∧ ¬Continuant(x)))' },
    'bfo:BFO_0000004': { dl: 'IndepContinuant ⊑ Continuant ⊓ ¬∃inheresIn.⊤', fol: '∀x (IndepContinuant(x) ↔ (Continuant(x) ∧ ∀t (existsAt(x,t) → ¬∃y inheresIn(x,y,t))))' },
    'bfo:BFO_0000040': { dl: 'MaterialEntity ⊑ IndepContinuant', fol: '∀x (MaterialEntity(x) → (IndepContinuant(x) ∧ ∃y (Matter(y) ∧ continuantPartOf(y,x))))' },
    'bfo:BFO_0000030': { dl: 'Object ⊑ MaterialEntity', fol: '∀x (Object(x) → (MaterialEntity(x) ∧ causallyUnified(x)))' },
    'bfo:BFO_0000024': { dl: 'FiatObjectPart ⊑ MaterialEntity ⊓ ∃continuantPartOf.Object', fol: '∀x (FiatObjectPart(x) → (MaterialEntity(x) ∧ ∃y (Object(y) ∧ properContinuantPartOf(x,y))))' },
    'bfo:BFO_0000027': { dl: 'ObjectAggregate ⊑ MaterialEntity ⊓ ≥2 hasMemberPart.Object', fol: '∀x (ObjectAggregate(x) → (MaterialEntity(x) ∧ ∃y∃z (Object(y) ∧ Object(z) ∧ y ≠ z ∧ memberPartOf(y,x) ∧ memberPartOf(z,x))))' },
    'bfo:BFO_0000141': { dl: 'ImmaterialEntity ⊑ IndepContinuant ⊓ ¬∃hasContinuantPart.MaterialEntity', fol: '∀x (ImmaterialEntity(x) ↔ (IndepContinuant(x) ∧ ¬∃y (MaterialEntity(y) ∧ continuantPartOf(y,x))))' },
    'bfo:BFO_0000029': { dl: 'Site ⊑ ImmaterialEntity', fol: '∀x (Site(x) → (ImmaterialEntity(x) ∧ ∃y (MaterialEntity(y) ∧ boundedBy(x,y))))' },
    'bfo:BFO_0000020': { dl: 'SDC ⊑ Continuant ⊓ ∃inheresIn.IndepContinuant', fol: '∀x (SDC(x) → (Continuant(x) ∧ ∃y (IndepContinuant(y) ∧ inheresIn(x,y))))' },
    'bfo:BFO_0000019': { dl: 'Quality ⊑ SDC', fol: '∀x (Quality(x) → (SDC(x) ∧ ∀t (existsAt(x,t) → exhibitedAt(x,t))))' },
    'bfo:BFO_0000017': { dl: 'RealizableEntity ⊑ SDC ⊓ ∀realizedIn.Process', fol: '∀x (RealizableEntity(x) → (SDC(x) ∧ ∀p (realizes(p,x) → Process(p))))' },
    'bfo:BFO_0000023': { dl: 'Role ⊑ RealizableEntity', fol: '∀x (Role(x) → (RealizableEntity(x) ∧ externallyGrounded(x)))' },
    'bfo:BFO_0000016': { dl: 'Disposition ⊑ RealizableEntity', fol: '∀x (Disposition(x) → (RealizableEntity(x) ∧ internallyGrounded(x)))' },
    'bfo:BFO_0000034': { dl: 'Function ⊑ Disposition', fol: '∀x (Function(x) → (Disposition(x) ∧ hasTeleologicalOrigin(x)))' },
    'bfo:BFO_0000031': { dl: 'GDC ⊑ Continuant ⊓ ∃genericallyDependsOn.IndepContinuant', fol: '∀x (GDC(x) → (Continuant(x) ∧ ∀t (existsAt(x,t) → ∃y (IndepContinuant(y) ∧ genericallyDependsOn(x,y,t)))))' },
    'bfo:BFO_0000015': { dl: 'Process ⊑ Occurrent ⊓ ∃hasParticipant.Continuant', fol: '∀p (Process(p) → (Occurrent(p) ∧ ∃t (TemporalInterval(t) ∧ occupiesTemporalRegion(p,t))))' },
    'bfo:BFO_0000008': { dl: 'TemporalRegion ⊑ Occurrent', fol: '∀t (TemporalRegion(t) → (Occurrent(t) ∧ partOfTime(t)))' },

    // BFO 2020 Properties
    'bfo:BFO_0000176': { dl: 'continuantPartOf ∘ continuantPartOf ⊑ continuantPartOf', fol: '∀x∀y∀t (continuantPartOf(x,y,t) → (Continuant(x) ∧ Continuant(y)))' },
    'bfo:BFO_0000178': { dl: 'hasContinuantPart ≡ continuantPartOf⁻', fol: '∀x∀y∀t (hasContinuantPart(x,y,t) ↔ continuantPartOf(y,x,t))' },
    'bfo:BFO_0000197': { dl: '∃inheresIn.⊤ ⊑ SDC ; ⊤ ⊑ ∀inheresIn.IndepContinuant', fol: '∀x∀y (inheresIn(x,y) → (SDC(x) ∧ IndepContinuant(y)))' },
    'bfo:BFO_0000196': { dl: 'bearerOf ≡ inheresIn⁻', fol: '∀x∀y (bearerOf(x,y) ↔ inheresIn(y,x))' },
    'bfo:BFO_0000084': { dl: '∃genericallyDependsOn.⊤ ⊑ GDC', fol: '∀x∀y∀t (genericallyDependsOn(x,y,t) → (GDC(x) ∧ IndepContinuant(y)))' },
    'bfo:BFO_0000059': { dl: '∃concretizes.GDC ⊑ SDC ⊔ Process', fol: '∀x∀y∀t (concretizes(x,y,t) → ((SDC(x) ∨ Process(x)) ∧ GDC(y)))' },
    'bfo:BFO_0000055': { dl: '∃realizes.RealizableEntity ⊑ Process', fol: '∀p∀r (realizes(p,r) → (Process(p) ∧ RealizableEntity(r)))' },
    'bfo:BFO_0000056': { dl: '∃participatesIn.Process ⊑ Continuant', fol: '∀c∀p∀t (participatesIn(c,p,t) → (Continuant(c) ∧ Process(p)))' },
    'bfo:BFO_0000057': { dl: 'hasParticipant ≡ participatesIn⁻', fol: '∀p∀c∀t (hasParticipant(p,c,t) ↔ participatesIn(c,p,t))' },
    'bfo:BFO_0000132': { dl: 'occurrentPartOf ∘ occurrentPartOf ⊑ occurrentPartOf', fol: '∀x∀y (occurrentPartOf(x,y) → (Occurrent(x) ∧ Occurrent(y)))' },
    'bfo:BFO_0000063': { dl: 'precedes ∘ precedes ⊑ precedes', fol: '∀x∀y (precedes(x,y) → (Occurrent(x) ∧ Occurrent(y) ∧ ¬precedes(y,x)))' },
    'bfo:BFO_0000171': { dl: '∃locatedIn.IndepContinuant ⊑ IndepContinuant', fol: '∀x∀y∀t (locatedIn(x,y,t) → (IndepContinuant(x) ∧ IndepContinuant(y)))' },
    'bfo:BFO_0000066': { dl: '∃occursIn.(MaterialEntity ⊔ Site) ⊑ Process', fol: '∀p∀s (occursIn(p,s) → (Process(p) ∧ (MaterialEntity(s) ∨ Site(s))))' },

    // CCO
    'cco:InformationContentEntity': { dl: 'ICE ⊑ bfo:GDC ⊓ ∃cco:is_about.bfo:Entity', fol: '∀x (ICE(x) ↔ (GDC(x) ∧ ∃y (Entity(y) ∧ is_about(x,y))))' },
    'cco:InformationBearingEntity': { dl: 'IBE ⊑ bfo:MaterialEntity ⊓ ∃bfo:bearerOf.(∃bfo:concretizes.ICE)', fol: '∀x (IBE(x) → (MaterialEntity(x) ∧ ∃q∃i (Quality(q) ∧ ICE(i) ∧ inheresIn(q,x) ∧ concretizes(q,i))))' },
    'cco:Agent': { dl: 'Agent ⊑ bfo:MaterialEntity ⊓ ∃bfo:bearerOf.cco:AgentRole', fol: '∀x (Agent(x) → (MaterialEntity(x) ∧ capableOfIntentionalAct(x)))' },
    'cco:Act': { dl: 'Act ⊑ bfo:Process ⊓ ∃cco:has_agent.cco:Agent', fol: '∀p (Act(p) → (Process(p) ∧ ∃a (Agent(a) ∧ has_agent(p,a))))' },
    'cco:ActOfCommunication': { dl: 'ActOfCommunication ⊑ cco:Act ⊓ ∃bfo:BFO_0000057.cco:ICE', fol: '∀p (ActOfCommunication(p) → (Act(p) ∧ ∃a∃i (Agent(a) ∧ ICE(i) ∧ has_agent(p,a) ∧ transmits(p,i))))' },
    'cco:is_about': { dl: '∃cco:is_about.⊤ ⊑ cco:ICE', fol: '∀x∀y (is_about(x,y) → (ICE(x) ∧ Entity(y)))' },
    'cco:has_agent': { dl: 'cco:has_agent ⊑ bfo:BFO_0000057', fol: '∀p∀a (has_agent(p,a) → (Act(p) ∧ Agent(a) ∧ hasParticipant(p,a)))' },

    // DUL & DLP
    'dul:InformationObject': { dl: 'dul:InformationObject ⊑ dul:SocialObject ⊓ ∃dul:expresses.dul:Concept', fol: '∀x (InformationObject(x) → (SocialObject(x) ∧ ∃r (InformationRealization(r) ∧ realizes(r,x))))' },
    'dul:InformationRealization': { dl: 'dul:InformationRealization ⊑ dul:Entity ⊓ ∃dul:realizes.dul:InformationObject', fol: '∀r (InformationRealization(r) → ∃i (InformationObject(i) ∧ realizes(r,i)))' },
    'dul:Description': { dl: 'dul:Description ⊑ dul:SocialObject ⊓ ∃dul:defines.dul:Concept', fol: '∀d (Description(d) → (SocialObject(d) ∧ ∃c (Concept(c) ∧ defines(d,c))))' },
    'dul:Situation': { dl: 'dul:Situation ⊑ dul:SocialObject ⊓ ∃dul:satisfies.dul:Description', fol: '∀s (Situation(s) → (SocialObject(s) ∧ ∃d (Description(d) ∧ satisfies(s,d))))' },
    'dul:Event': { dl: 'dul:Event ⊑ dul:Entity ⊓ ∃dul:hasParticipant.dul:Object', fol: '∀e (Event(e) → (Entity(e) ∧ ∃o (Object(o) ∧ hasParticipant(e,o))))' },
    'dul:expresses': { dl: '∃dul:expresses.dul:Concept ⊑ dul:InformationObject', fol: '∀i∀c (expresses(i,c) → (InformationObject(i) ∧ SocialObject(c)))' },
    'dul:satisfies': { dl: '∃dul:satisfies.dul:Description ⊑ dul:Situation', fol: '∀s∀d (satisfies(s,d) → (Situation(s) ∧ Description(d)))' },
    'dlp:endurant': { dl: 'dlp:endurant ⊑ dlp:particular ⊓ ¬dlp:perdurant', fol: '∀x (ED(x) → (PT(x) ∧ ¬PD(x)))' },
    'dlp:perdurant': { dl: 'dlp:perdurant ⊑ dlp:particular ⊓ ¬dlp:endurant', fol: '∀x (PD(x) → (PT(x) ∧ ¬ED(x)))' },
    'dlp:part': { dl: 'dlp:part ∘ dlp:part ⊑ dlp:part', fol: '∀x∀y∀z ((P(x,y) ∧ P(y,z)) → P(x,z))' }
  };

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function getCustomAxiomBucket() {
    const store = window.StudioStore?.get?.();
    if (!store) return {};
    if (!store.customLogicAxioms || typeof store.customLogicAxioms !== 'object') {
      store.customLogicAxioms = {};
    }
    return store.customLogicAxioms;
  }

  function getCustomAxioms(entityId) {
    const bucket = getCustomAxiomBucket();
    const list = bucket[entityId];
    return Array.isArray(list) ? list : [];
  }

  function saveCustomAxiom(entityId, axiomText) {
    const clean = String(axiomText || '').trim();
    if (!entityId || !clean) return false;
    const bucket = getCustomAxiomBucket();
    if (!Array.isArray(bucket[entityId])) bucket[entityId] = [];
    if (!bucket[entityId].includes(clean)) {
      bucket[entityId].push(clean);
      window.StudioStore?.saveNow?.();
      return true;
    }
    return false;
  }

  function removeCustomAxiom(entityId, idx) {
    const bucket = getCustomAxiomBucket();
    if (!Array.isArray(bucket[entityId])) return false;
    bucket[entityId].splice(idx, 1);
    window.StudioStore?.saveNow?.();
    return true;
  }

  /**
   * Returns { dl, fol, customAxioms, ttlAxioms, synthesized } for any Ontology Class or Property.
   */
  function getAxiomsForEntity(ent) {
    if (!ent || !ent.id) return { dl: '', fol: '', customAxioms: [], ttlAxioms: [], synthesized: false };
    const builtin = BUILTIN_AXIOMS[ent.id] || null;
    const customAxioms = getCustomAxioms(ent.id);
    const ttlAxioms = Array.isArray(ent.symbolicAxioms) ? ent.symbolicAxioms : [];

    if (builtin) {
      return { dl: builtin.dl, fol: builtin.fol, customAxioms, ttlAxioms, synthesized: false };
    }

    // Synthesize canonical DL & FOL from parentId when no curated axiom exists
    const sym = ent.id.split(':').pop() || ent.id;
    const parentSym = ent.parentId ? (ent.parentId.split(':').pop() || ent.parentId) : null;
    const isProp = ent.kind === 'Ontology Property';

    if (parentSym) {
      return {
        dl: `${ent.id} ⊑ ${ent.parentId}`,
        fol: isProp
          ? `∀x∀y (${sym}(x, y) → ${parentSym}(x, y))`
          : `∀x (${sym}(x) → ${parentSym}(x))`,
        customAxioms,
        ttlAxioms,
        synthesized: true
      };
    }

    return {
      dl: isProp ? `${ent.id} ⊑ owl:topObjectProperty` : `${ent.id} ⊑ owl:Thing`,
      fol: isProp ? `∀x∀y (${sym}(x, y) → (Entity(x) ∧ Entity(y)))` : `∀x (${sym}(x) → Entity(x))`,
      customAxioms,
      ttlAxioms,
      synthesized: true
    };
  }

  /**
   * Combined lowercase string of all symbolic logic definitions for fast searching in Terms & Atlas.
   */
  function getSearchableAxiomText(ent) {
    if (!ent || (ent.kind !== 'Ontology Class' && ent.kind !== 'Ontology Property')) return '';
    const ax = getAxiomsForEntity(ent);
    return [ax.dl, ax.fol, ...ax.customAxioms, ...ax.ttlAxioms].filter(Boolean).join(' ').toLowerCase();
  }

  /**
   * Fetches formal FOL / Manchester / OWL symbolic axioms from EBI OLS4 when online.
   */
  async function fetchOlsSymbolicAxioms(olsId) {
    if (!olsId) return [];
    if (olsAxiomCache.has(olsId)) return olsAxiomCache.get(olsId);
    try {
      const res = await fetch(`https://www.ebi.ac.uk/ols4/api/search?q=${encodeURIComponent(olsId)}&rows=1&exact=false`);
      if (!res.ok) return [];
      const data = await res.json();
      const doc = data?.response?.docs?.[0];
      if (!doc || !doc.iri || !doc.ontology_name) {
        olsAxiomCache.set(olsId, []);
        return [];
      }

      const dblEnc = encodeURIComponent(encodeURIComponent(doc.iri));
      const detailUrl = `https://www.ebi.ac.uk/ols4/api/ontologies/${encodeURIComponent(doc.ontology_name)}/terms/${dblEnc}`;
      const detRes = await fetch(detailUrl);
      if (!detRes.ok) {
        olsAxiomCache.set(olsId, []);
        return [];
      }
      const det = await detRes.json();
      const ann = det?.annotation || {};
      const found = [];

      const logicKeys = [
        'has axiom',
        'first order logic definition',
        'first_order_logic_definition',
        'BFO FOL axiom',
        'logical_definition',
        'elucidation',
        'has associated axiom(fol)',
        'has associated axiom(nl)'
      ];
      for (const [k, v] of Object.entries(ann)) {
        const low = k.toLowerCase();
        if (logicKeys.some((lk) => low.includes(lk.toLowerCase())) || /axiom|logic|fol/i.test(low)) {
          const vals = Array.isArray(v) ? v : [v];
          for (const item of vals) {
            if (typeof item === 'string' && item.trim()) found.push({ label: k, formula: item.trim() });
          }
        }
      }

      olsAxiomCache.set(olsId, found);
      return found;
    } catch {
      return [];
    }
  }

  /**
   * Renders a compact clickable logic symbol insertion bar targeting any input/textarea selector.
   */
  function renderSymbolBarHtml(targetSelector) {
    return `
      <div class="row" style="gap:3px;margin-bottom:5px;">
        <span style="font-size:10.5px;color:var(--muted);margin-right:3px;">Logic Symbols:</span>
        ${LOGIC_SYMBOLS.map(
          (sym) =>
            `<button type="button" class="btn ghost ola-ins-sym" data-sym="${escapeHtml(sym)}" data-target="${escapeHtml(targetSelector)}" style="padding:1px 6px;font-size:11.5px;min-width:24px;">${sym}</button>`
        ).join('')}
      </div>
    `;
  }

  function bindSymbolBar(rootEl) {
    if (!rootEl) return;
    rootEl.querySelectorAll('.ola-ins-sym').forEach((btn) => {
      btn.onclick = () => {
        const target = rootEl.querySelector(btn.dataset.target);
        if (!target) return;
        const sym = btn.dataset.sym || '';
        const start = target.selectionStart ?? target.value.length;
        const end = target.selectionEnd ?? target.value.length;
        target.value = target.value.slice(0, start) + sym + target.value.slice(end);
        target.focus();
        target.selectionStart = target.selectionEnd = start + sym.length;
        target.dispatchEvent(new Event('input', { bubbles: true }));
      };
    });
  }

  return {
    LOGIC_SYMBOLS,
    BUILTIN_AXIOMS,
    getAxiomsForEntity,
    getCustomAxioms,
    saveCustomAxiom,
    removeCustomAxiom,
    getSearchableAxiomText,
    fetchOlsSymbolicAxioms,
    renderSymbolBarHtml,
    bindSymbolBar
  };
})();