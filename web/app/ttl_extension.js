// web/app/ttl_extension.js
window.TurtleExtensionLoader = (() => {
  const BASE_ONTOLOGY_IRIs = {
    BFO: { prefix: 'bfo', iri: 'http://purl.obolibrary.org/obo/bfo.owl#' },
    CCO: { prefix: 'cco', iri: 'http://www.ontologyrepository.com/CommonCoreOntologies/' },
    DLP: { prefix: 'dlp', iri: 'http://www.loa-cnr.it/ontologies/DLP_397.owl#' },
    DUL: { prefix: 'dul', iri: 'http://www.ontologydesignpatterns.org/ont/dul/DUL.owl#' }
  };

  function buildStandaloneTurtle({ name, namespaceIri, extendsOntology, bodyTurtle }) {
    const parent = BASE_ONTOLOGY_IRIs[extendsOntology];
    const extraPrefix = parent ? `@prefix ${parent.prefix}: <${parent.iri}> .\n` : '';
    const importsLine = parent ? `    owl:imports <${parent.iri.replace(/#$/, '')}> ;\n` : '';

    const normalized = `@prefix : <${namespaceIri}> .
@prefix owl: <http://www.w3.org/2002/07/owl#> .
@prefix rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix skos: <http://www.w3.org/2004/02/skos/core#> .
${extraPrefix}
<${namespaceIri.replace(/#$/, '')}> a owl:Ontology ;
${importsLine}    rdfs:label "${name}" .

${bodyTurtle.trim()}
`;
    // Register every newly defined class/property directly into the OLS Entity Inspector
    window.EntityInspector.parseTurtleIntoRegistry(normalized, name);
    return normalized;
  }

  return { buildStandaloneTurtle, BASE_ONTOLOGY_IRIs };
})();