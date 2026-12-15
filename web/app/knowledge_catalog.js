// web/app/knowledge_catalog.js
// Lightweight aggregator combining all modular domain catalogs into window.KnowledgeCatalog
window.KnowledgeCatalog = (() => {
  const BUILTIN_ENTITIES = [
    ...(window.CatalogLanguages?.ENTITIES || []),
    ...(window.CatalogOntologies?.ENTITIES || []),
    ...(window.CatalogFeatures?.ENTITIES || []),
    ...(window.CatalogSemiotics?.ENTITIES || [])
  ];

  return { BUILTIN_ENTITIES };
})();