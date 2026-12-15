// web/app/catalog_semiotics.js
// Modular Knowledge Catalog Domain 4: Social Norms, Cultural Behaviors & Semiotics
window.CatalogSemiotics = (() => {
  const SOCIAL_SEMIOTIC_ENTITIES = [
    ['sem-root-semiotics', 'Semiotics & Sign Systems', null, 'Semiotics', 'Semiotics', 'Foundational theory of signs, signification, communicative codes, and multimodal meaning-making.'],
    ['sem-root-pragmatics', 'Pragmatics, Interaction & Sociolinguistic Norms', null, 'Pragmatics & Interaction', 'Pragmatics', 'Norms governing conversational inference, politeness, register shifts, and speech-act felicity.'],
    ['sem-root-social-norms', 'Social Norms & Normative Institutions', null, 'Social Norms', 'Social_norm', 'Shared behavioral expectations, moral/customary rules, sanctions, and institutional governance.'],
    ['sem-root-kinship-social', 'Kinship, Stratification & Social Organization', null, 'Social Organization', 'Social_structure', 'Rules of descent, marriage alliance, age-grades, caste/rank, and reciprocal obligations.'],
    ['sem-root-cultural-behaviors', 'Cultural Behaviors, Rituals & Symbolic Practice', null, 'Cultural Behaviors', 'Culture', 'Habitualized embodied practices, rites of passage, hospitality protocols, and sacred/taboo regimes.'],

    // Semiotics
    ['sem-peircean-triad', 'Peircean Triadic Sign Model (Representamen, Object, Interpretant)', 'sem-root-semiotics', 'Semiotics', 'Semiotic_triangle', 'Peirce’s three-place relation linking sign-vehicle, referent object, and interpreting effect.'],
    ['sem-icon', 'Iconic Sign (Iconicity & Structural Resemblance)', 'sem-peircean-triad', 'Semiotics', 'Icon_(semiotics)', 'Sign signifying its object by perceptual, diagrammatic, or structural similarity.'],
    ['sem-index', 'Indexical Sign (Indexicality & Contiguity)', 'sem-peircean-triad', 'Semiotics', 'Indexicality', 'Sign pointing to its object via spatiotemporal contiguity, causality, or social co-occurrence.'],
    ['sem-symbol', 'Symbolic Sign (Conventional / Arbitrary Sign)', 'sem-peircean-triad', 'Semiotics', 'Symbol', 'Sign grounded purely in social convention, habit, or rule without physical resemblance.'],
    ['sem-saussurean-sign', 'Saussurean Dyadic Sign (Signifier / Signified)', 'sem-root-semiotics', 'Semiotics', 'Sign_(semiotics)', 'Saussure’s binary pairing of acoustic/visual signifier and mental concept.'],
    ['sem-orders-indexicality', 'Orders of Indexicality & Enregisterment (Silverstein / Agha)', 'sem-index', 'Semiotics', 'Enregisterment', 'Process whereby linguistic or behavioral forms become linked to social personae or class.'],
    ['sem-semiotic-ideology', 'Semiotic & Language Ideologies', 'sem-root-semiotics', 'Semiotics', 'Language_ideology', 'Culturally shared beliefs about how signs, speech varieties, and scripts reflect authority or essence.'],
    ['sem-multimodal-kinesics', 'Multimodal Semiotics: Kinesics, Gesture & Proxemics', 'sem-root-semiotics', 'Semiotics', 'Proxemics', 'Culturally codified body posture, pointing taboos, gaze aversion, and interpersonal distance.'],
    ['sem-heraldry-material', 'Material Semiotics: Totems, Regalia & Heraldic Insignia', 'sem-symbol', 'Semiotics', 'Heraldry', 'Visual emblems, clan crests, scarification, and sumptuary dress encoding lineage and office.'],
    ['sem-script-orthography', 'Script Semiotics & Digraphia (Sacred vs. Vernacular Scripts)', 'sem-symbol', 'Semiotics', 'Digraphia', 'Social and religious indexing of writing systems.'],

    // Pragmatics & Sociolinguistic Norms
    ['sem-speech-acts', 'Speech Act Theory & Illocutionary Force (Austin / Searle)', 'sem-root-pragmatics', 'Pragmatics & Interaction', 'Speech_act', 'Performative utterances accomplishing social actions under felicity conditions.'],
    ['sem-cooperative-principle', 'Gricean Cooperative Principle & Conversational Maxims', 'sem-root-pragmatics', 'Pragmatics & Interaction', 'Cooperative_principle', 'Norms of Quantity, Quality, Relation, and Manner generating conversational implicatures.'],
    ['sem-politeness-face', 'Politeness Theory & Face Management (Brown & Levinson)', 'sem-root-pragmatics', 'Pragmatics & Interaction', 'Politeness_theory', 'Strategies balancing Positive Face (solidarity) and Negative Face (autonomy).'],
    ['sem-tv-pronouns', 'T–V Distinction & Social Deixis (Power vs. Solidarity)', 'sem-politeness-face', 'Pragmatics & Interaction', 'T%E2%80%93V_distinction', 'Pronoun/verb alternations encoding relative status, intimacy, or respect.'],
    ['sem-honorific-registers', 'Honorific Speech Levels & Humilific/Exalting Lexicons', 'sem-politeness-face', 'Pragmatics & Interaction', 'Honorifics_(linguistics)', 'Elaborate lexical and morphological speech levels (e.g., Javanese Krama/Ngoko, Japanese Keigo).'],
    ['sem-avoidance-speech', 'Avoidance Speech & Affinal Taboo Registers', 'sem-politeness-face', 'Pragmatics & Interaction', 'Avoidance_speech', 'Special lexical registers required in the presence of taboo affinal kin.'],
    ['sem-diglossia', 'Diglossia & High (H) vs. Low (L) Domains (Ferguson)', 'sem-root-pragmatics', 'Pragmatics & Interaction', 'Diglossia', 'Stable sociolinguistic division between prestigious codified High and vernacular Low varieties.'],
    ['sem-code-switching', 'Code-Switching, Translanguaging & Indexical Stance', 'sem-root-pragmatics', 'Pragmatics & Interaction', 'Code-switching', 'Strategic alternation between languages or registers to negotiate alignment or authority.'],

    // Social Norms & Institutions
    ['sem-descriptive-injunctive', 'Descriptive vs. Injunctive Social Norms (Cialdini)', 'sem-root-social-norms', 'Social Norms', 'Social_norm', 'Distinction between what people commonly do and what a community morally mandates.'],
    ['sem-mores-folkways', 'Folkways, Mores & Taboos (Sumner Taxonomy)', 'sem-root-social-norms', 'Social Norms', 'Mores', 'Spectrum from everyday etiquette to morally binding conventions and deeply sanctioned taboos.'],
    ['sem-reciprocity-gift', 'Generalized, Balanced & Negative Reciprocity (Mauss / Sahlins)', 'sem-root-social-norms', 'Social Norms', 'Reciprocity_(cultural_anthropology)', 'Normative obligations to give, receive, and reciprocate gifts, feasts, and labor.'],
    ['sem-hospitality-xenia', 'Sacred Hospitality & Guest-Right Protocols (Xenia / Melmastia)', 'sem-root-social-norms', 'Social Norms', 'Hospitium', 'Inviolable cultural norms obligating hosts to protect, feed, and shelter travelers.'],
    ['sem-honor-shame-guilt', 'Honor–Shame, Dignity & Guilt Moral Economies', 'sem-root-social-norms', 'Social Norms', 'Honour', 'Normative systems regulating reputation, public face, restitution, and conscience.'],
    ['sem-customary-law', 'Customary Law, Restorative Justice & Oath Ordeals', 'sem-root-social-norms', 'Social Norms', 'Customary_law', 'Non-codified legal norms enforced through councils, compensation, or ritual oaths.'],
    ['sem-sumptuary-norms', 'Sumptuary Codes & Status-Marker Restrictions', 'sem-root-social-norms', 'Social Norms', 'Sumptuary_law', 'Norms restricting garments, colors, foods, titles, or architecture to designated ranks.'],

    // Kinship & Social Organization
    ['sem-unilineal-descent', 'Lineage & Descent Systems (Patrilineal, Matrilineal, Cognatic)', 'sem-root-kinship-social', 'Social Organization', 'Lineage_(anthropology)', 'Rules tracing ancestral group membership, inheritance, and clan identity.'],
    ['sem-exogamy-endogamy', 'Exogamy, Endogamy & Moiety Marriage Alliances', 'sem-root-kinship-social', 'Social Organization', 'Exogamy', 'Norms prescribing marriage outside one’s clan/moiety or within a community.'],
    ['sem-joking-avoidance-kin', 'Joking Relationships vs. Avoidance Kinship Norms', 'sem-root-kinship-social', 'Social Organization', 'Joking_relationship', 'Institutionalized pairs of relatives bound by obligatory banter or strict mutual avoidance.'],
    ['sem-fictive-kinship', 'Fictive & Ritual Kinship (Compadrazgo, Blood Brotherhood)', 'sem-root-kinship-social', 'Social Organization', 'Fictive_kinship', 'Socially constructed kinship ties creating mutual-aid obligations.'],
    ['sem-age-sets', 'Age-Sets, Age-Grades & Gerontocratic Councils', 'sem-root-kinship-social', 'Social Organization', 'Age_set', 'Horizontal cohorts progressing collectively through warrior, elder, and ritual offices.'],

    // Cultural Behaviors & Rituals
    ['sem-rites-of-passage', 'Rites of Passage: Separation, Liminality & Reincorporation', 'sem-root-cultural-behaviors', 'Cultural Behaviors', 'Rite_of_passage', 'Tripartite ritual structure governing birth, initiation, marriage, and funerary transitions.'],
    ['sem-taboo-euphemism', 'Verbal Taboo, Name Avoidance & Euphemistic Circumlocution', 'sem-root-cultural-behaviors', 'Cultural Behaviors', 'Word_taboo', 'Prohibitions on uttering names of the deceased, sacred beings, or dangerous animals.'],
    ['sem-sacred-profane', 'Sacred vs. Profane Spatial & Temporal Partitioning', 'sem-root-cultural-behaviors', 'Cultural Behaviors', 'Sacred%E2%80%93profane_dichotomy', 'Ritual demarcation of consecrated sanctuaries and liturgical calendar cycles.'],
    ['sem-potlatch-feasting', 'Competitive Feasting, Potlatch & Redistributive Prestige', 'sem-root-cultural-behaviors', 'Cultural Behaviors', 'Potlatch', 'Ceremonial distribution or destruction of wealth to validate titles and rank.'],
    ['sem-pilgrimage-wayfinding', 'Ritual Pilgrimage, Songlines & Topographic Memory', 'sem-root-cultural-behaviors', 'Cultural Behaviors', 'Songline', 'Embodied traversal of sacred landscapes encoding mythological history and territory.']
  ];

  const ENTITIES = SOCIAL_SEMIOTIC_ENTITIES.map(([id, name, parentId, area, wiki, description]) => ({
    id, name, kind: 'Social Norm & Semiotics', parentId, area,
    wikipedia: `https://en.wikipedia.org/wiki/${wiki}`, description
  }));

  return { ENTITIES };
})();