// web/app/catalog_features.js
// Modular Knowledge Catalog Domain 3: Linguistic Typology Features (Phonetics–Semantics, WALS & APiCS)
// Includes non-breaking metadata hooks for FLEx Semantic Domain (DDP-4) & mOWL/BFO cross-walking.

window.CatalogFeatures = (() => {
  const FEATURES = [
    ['feat-phonet-vot', 'Voice Onset Time (VOT) Categories & Laryngeal Contrasts', null, '4A', null, 'Phonetics', 'Voice_onset_time', 'Timing between oral stop release and vocal fold vibration onset: Prevoiced, Short-lag, Long-lag aspirated, and 3-way/4-way laryngeal contrasts.'],
    ['feat-phonet-vowel-intensity', 'Intrinsic Vowel Intensity & Sonority Correlates', null, null, null, 'Phonetics', 'Sonority_hierarchy', 'Acoustic amplitude differences conditioned by vocal tract opening (low vowels exhibit higher intrinsic RMS intensity than high vowels).'],
    ['feat-phonet-sibilant-noise', 'Sibilant vs. Non-Sibilant Fricative Noise Amplitude', null, null, null, 'Phonetics', 'Sibilant', 'Acoustic spectral energy contrast between obstacle-turbulence sibilants and channel-turbulence non-sibilants.'],
    ['feat-phonet-whistled-sibilants', 'Whistled Sibilants (Labialized / Sublaminal)', 'feat-phonet-sibilant-noise', null, null, 'Phonetics', 'Whistled_sibilant', 'High-intensity narrow-band whistled fricatives produced with simultaneous lip rounding and tongue grooving.'],
    ['feat-phonet-phonation', 'Non-Modal Phonation Types (Breathy, Creaky, Stiff, Slack)', null, null, null, 'Phonetics', 'Phonation', 'Contrastive glottal aperture states beyond modal voice.'],
    ['feat-phonet-ejectives', 'Ejective Consonants (Glottalic Egressive)', null, '7A', null, 'Phonetics', 'Ejective_consonant', 'Stops, affricates, or fricatives produced with upward closure of the closed glottis.'],
    ['feat-phonet-implosives', 'Implosive Consonants (Glottalic Ingressive)', null, '7A', null, 'Phonetics', 'Implosive_consonant', 'Voiced stops produced with downward larynx lowering causing brief ingressive airflow.'],
    ['feat-phonet-clicks', 'Click Consonants (Lingual / Velaric Ingressive)', null, '8A', null, 'Phonetics', 'Click_consonant', 'Double-closure consonants with velar/uvular back closure and anterior influx (ʘ, ǀ, ǃ, ǂ, ǁ).'],
    ['feat-phonet-uvulars', 'Uvular Consonants (Stops, Fricatives & Trills)', null, '6A', null, 'Phonetics', 'Uvular_consonant', 'Consonants articulated with the tongue dorsum against the uvula.'],
    ['feat-phonet-pharyngeals', 'Pharyngeal & Epiglottal Consonants', null, '9A', null, 'Phonetics', 'Pharyngeal_consonant', 'Radicopharyngeal and aryepiglottal constrictions (/ħ, ʕ, ʡ, ʜ, ʢ/).'],
    ['feat-phonet-retroflexes', 'Retroflex Consonants', null, '10A', null, 'Phonetics', 'Retroflex_consonant', 'Consonants produced with curled or subapical tongue tip behind the alveolar ridge.'],
    ['feat-phonet-labiovelars', 'Labial-Velar Doubly Articulated Stops (/k͡p, ɡ͡b, ŋ͡m/)', null, '10B', null, 'Phonetics', 'Labial%E2%80%93velar_consonant', 'Co-articulated stops with simultaneous bilabial and velar closures.'],
    ['feat-phonet-prenasalized', 'Prenasalized & Postnasalized Consonants', null, null, null, 'Phonetics', 'Prenasalized_consonant', 'Single-segment contour consonants transitioning between nasal and oral gestures.'],
    ['feat-phonet-vowel-nasalization', 'Contrastive Vowel Nasalization (WALS 10A)', null, '10A', null, 'Phonetics', 'Nasal_vowel', 'Phonemic contrast between oral and nasalized vowels.'],
    ['feat-wals-1A', 'WALS 1A: Consonant Inventories', null, '1A', null, 'Phonology', 'Consonant', 'Size of contrastive consonant phoneme inventory (Small <15 to Large 34+).'],
    ['feat-wals-2A', 'WALS 2A: Vowel Quality Inventories', null, '2A', null, 'Phonology', 'Vowel', 'Number of contrastive vowel qualities (Small 2-4, Average 5-6, Large 7-14).'],
    ['feat-wals-12A', 'WALS 12A: Syllable Structure', null, '12A', null, 'Phonology', 'Syllable', 'Maximal syllable complexity: Simple (CV), Moderately complex (CVC/CCV), Complex (CCVCC+).'],
    ['feat-phon-sesquisyllable', 'Sesquisyllabic ("Minor + Major Syllable") Word Structure', 'feat-wals-12A', null, null, 'Phonology', 'Sesquisyllable', 'Iambic prosodic word template consisting of an unstressed minor syllable plus stressed major syllable.'],
    ['feat-wals-13A', 'WALS 13A: Tone (Register vs. Contour Systems)', null, '13A', null, 'Phonology', 'Tone_(linguistics)', 'Contrastive pitch systems: No tones, Simple tone system, Complex tone system.'],
    ['feat-phon-tonal-sandhi', 'Tone Sandhi, Downstep & Grammatical/Melodic Tone', 'feat-wals-13A', null, null, 'Phonology', 'Tone_sandhi', 'Contextual tonal alternations, downstep, floating tones, and grammatical tone.'],
    ['feat-phon-vowel-harmony', 'Vowel Harmony Systems (Palatal, Labial, ATR/RTR, Nasal)', 'feat-wals-2A', null, null, 'Phonology', 'Vowel_harmony', 'Long-distance phonological agreement requiring vowels within a domain to share features.'],
    ['feat-phon-consonant-harmony', 'Consonant Harmony (Sibilant, Nasal, Dorsal, Laryngeal)', 'feat-wals-1A', null, null, 'Phonology', 'Consonant_harmony', 'Long-distance agreement between non-adjacent consonants.'],
    ['feat-wals-20A', 'WALS 20A: Fusion of Selected Inflectional Formatives', null, '20A', null, 'Morphology', 'Fusional_language', 'Degree of phonological boundary fusion between stems and inflectional formatives.'],
    ['feat-wals-22A', 'WALS 22A: Inflectional Synthesis of the Verb', null, '22A', null, 'Morphology', 'Polysynthetic_language', 'Number of grammatical categories synthesized onto a single maximally inflected verb form.'],
    ['feat-wals-23A', 'WALS 23A: Locus of Marking in the Clause', 'feat-wals-22A', '23A', null, 'Morphology', 'Head-marking_language', 'Head-marking vs. dependent-marking vs. double-marking vs. zero-marking.'],
    ['feat-morph-conjoint-disjoint', 'Conjoint vs. Disjoint Verb Stem Alternations', 'feat-wals-22A', null, null, 'Morphology', 'Conjoint/disjoint_alternation', 'Morphological verb stem/tonal alternation conditioned by following focal/integrated constituents.'],
    ['feat-morph-noun-incorporation', 'Morphological Noun Incorporation (Mithun Types I–IV)', 'feat-wals-22A', null, null, 'Morphology', 'Incorporation_(linguistics)', 'Compounding of a nominal stem into a verb stem.'],
    ['feat-wals-30A', 'WALS 30A: Number of Genders / Noun Classes', null, '30A', null, 'Nominal Categories', 'Grammatical_gender', 'Number of grammatical gender or noun class agreement categories.'],
    ['feat-wals-39A', 'WALS 39A: Inclusive/Exclusive Distinction in Pronouns', null, '39A', null, 'Nominal Categories', 'Clusivity', 'Grammatical distinction between 1st-person plural inclusive and exclusive.'],
    ['feat-wals-49A', 'WALS 49A: Number of Cases', null, '49A', null, 'Nominal Categories', 'Grammatical_case', 'Size of morphological case paradigm.'],
    ['feat-wals-65A', 'WALS 65A: Perfective / Imperfective Aspect', null, '65A', null, 'Verbal Categories', 'Grammatical_aspect', 'Grammaticalized distinction between bounded and unbounded events.'],
    ['feat-wals-81A', 'WALS 81A: Order of Subject, Object and Verb', null, '81A', null, 'Word Order', 'Word_order', 'Dominant declarative transitive word order (SOV, SVO, VSO, VOS, OVS, OSV).'],
    ['feat-syn-v2-vau', 'Verb-Second (V2) & Verb-Initial (VSO/VOS/VAU) Clause Structure', 'feat-wals-81A', null, null, 'Word Order', 'V2_word_order', 'Syntactic movement of finite verbs to C/left-periphery or predicate-initial architectures.'],
    ['feat-wals-98A', 'WALS 98A: Alignment of Case Marking of Full Noun Phrases', null, '98A', null, 'Simple Clauses', 'Morphosyntactic_alignment', 'Nominative-accusative, ergative-absolutive, active-stative, tripartite, or marked-nominative alignment.'],
    ['feat-syn-split-ergativity', 'Split Ergativity (Aspect, Tense, Person/Animacy)', 'feat-wals-98A', null, null, 'Simple Clauses', 'Split_ergativity', 'Conditioned shifts between ergative-absolutive and nominative-accusative alignment.'],
    ['feat-syn-direct-inverse', 'Direct-Inverse & Hierarchical Alignment', 'feat-wals-98A', null, null, 'Simple Clauses', 'Direct%E2%80%93inverse_alignment', 'Verbal morphology tracking whether A outranks P (Direct) or P outranks A (Inverse).'],
    ['feat-syn-symmetrical-voice', 'Symmetrical Voice (Philippine / Indonesian Type)', 'feat-wals-98A', null, null, 'Simple Clauses', 'Symmetrical_voice', 'Multiple syntactically transitive voice alternations selecting a privileged pivot.'],
    ['feat-syn-serial-verbs', 'Serial Verb Constructions (Dispositional, Directional, Causative)', null, null, '84', 'Complex Sentences', 'Serial_verb_construction', 'Monoclausal sequences of two or more finite verbs sharing tense/aspect/polarity and arguments.'],
    ['feat-sem-spatial-for', 'Semantic Typology: Spatial Frames of Reference (FoR)', null, null, null, 'Semantic Typology', 'Spatial_reference_system', 'Coordinate systems used to project spatial regions: Intrinsic, Relative, and Absolute.'],
    ['feat-sem-motion-framing', 'Lexicalization of Motion Events (Talmy Typology)', null, null, null, 'Semantic Typology', 'Verb-framed_and_satellite-framed_languages', 'Typological split in how Figure, Ground, Path, and Manner are packaged.'],
    ['feat-sem-posture-verbs', 'Basic Locative Constructions & Posture/Dispositional Verbs', 'feat-sem-spatial-for', null, null, 'Semantic Typology', 'Positional_verb', 'Encoding of static figure-ground location via contrastive posture or dispositional roots.'],
    ['feat-sem-evidentiality', 'Evidentiality Systems (Aikhenvald / WALS 77A)', null, '77A', null, 'Semantic Typology', 'Evidentiality', 'Grammaticalized encoding of information source (Visual, Non-visual, Inferred, Reported).'],
    ['feat-sem-obviation', 'Proximate vs. Obviative Discourse Reference (4th Person)', null, null, null, 'Semantic Typology', 'Obviative', 'Grammaticalized discourse-prominence tracking distinguishing Proximate from Obviative participants.'],
    ['feat-sem-switch-reference', 'Switch-Reference Systems (Same-Subject vs. Different-Subject)', null, null, null, 'Semantic Typology', 'Switch-reference', 'Clause-chaining morphology indicating whether the next clause subject is identical (SS) or different (DS).'],
    ['feat-apics-1', 'APiCS 1: Order of Subject, Object, and Verb (Creoles)', 'feat-wals-81A', null, '1', 'Word Order (APiCS)', 'Atlas_of_Pidgin_and_Creole_Language_Structures', 'Multi-valued clausal word order distribution in pidgin and creole languages.'],
    ['feat-apics-48', 'APiCS 48: Internal Order of TMA Markers', 'feat-wals-22A', null, '48', 'Verbal Categories (APiCS)', 'Tense%E2%80%93aspect%E2%80%93mood', 'Ordering of Tense, Mood, and Aspect particles in creole verb complexes.'],
    ['feat-apics-92', 'APiCS 92: Predicate Clefting / Fronting for Focus', null, null, '92', 'Simple Clauses (APiCS)', 'Predicate_cleft_construction', 'Copying a verb root to clause-initial focus position while leaving an in-situ copy.']
  ];

  const AREA_CROSSWALK = {
    Phonetics: {
      flexDomainCodes: ['2', '3'],
      flexDomainNames: ['Person & Body', 'Language & Thought'],
      owlClass: 'bfo:MaterialEntity',
      semioticLinks: ['sem-multimodal-kinesics', 'sem-orders-indexicality']
    },
    Phonology: {
      flexDomainCodes: ['3'],
      flexDomainNames: ['Language & Thought'],
      owlClass: 'cco:InformationContentEntity',
      semioticLinks: ['sem-script-orthography', 'sem-orders-indexicality']
    },
    Morphology: {
      flexDomainCodes: ['3', '9'],
      flexDomainNames: ['Language & Thought', 'Grammar, Deixis & Discourse'],
      owlClass: 'cco:Lexicon',
      semioticLinks: ['sem-honorific-registers', 'sem-avoidance-speech']
    },
    'Nominal Categories': {
      flexDomainCodes: ['2', '4', '9'],
      flexDomainNames: ['Person & Body', 'Social Behavior & Kinship', 'Grammar, Deixis & Discourse'],
      owlClass: 'bfo:Role',
      semioticLinks: ['sem-tv-pronouns', 'sem-unilineal-descent']
    },
    'Verbal Categories': {
      flexDomainCodes: ['6', '7', '9'],
      flexDomainNames: ['Work, Agriculture & Craft', 'Physical Actions & Motion', 'Grammar, Deixis & Discourse'],
      owlClass: 'bfo:Process',
      semioticLinks: ['sem-speech-acts', 'sem-rites-of-passage']
    },
    'Word Order': {
      flexDomainCodes: ['9'],
      flexDomainNames: ['Grammar, Deixis & Discourse'],
      owlClass: 'cco:Grammar',
      semioticLinks: ['sem-cooperative-principle']
    },
    'Simple Clauses': {
      flexDomainCodes: ['4', '9'],
      flexDomainNames: ['Social Behavior & Kinship', 'Grammar, Deixis & Discourse'],
      owlClass: 'dul:Description',
      semioticLinks: ['sem-speech-acts', 'sem-politeness-face']
    },
    'Complex Sentences': {
      flexDomainCodes: ['3', '9'],
      flexDomainNames: ['Language & Thought', 'Grammar, Deixis & Discourse'],
      owlClass: 'dul:Situation',
      semioticLinks: ['sem-code-switching']
    },
    'Semantic Typology': {
      flexDomainCodes: ['1', '2', '4', '7', '8', '9'],
      flexDomainNames: ['Universe, Creation', 'Person & Body', 'Social Behavior & Kinship', 'Physical Actions & Motion', 'States, Qualities & Quantity', 'Grammar, Deixis & Discourse'],
      owlClass: 'dul:Concept',
      semioticLinks: ['sem-peircean-triad', 'sem-index', 'sem-icon', 'sem-symbol']
    },
    'Word Order (APiCS)': {
      flexDomainCodes: ['4', '9'],
      flexDomainNames: ['Social Behavior & Kinship', 'Grammar, Deixis & Discourse'],
      owlClass: 'cco:Grammar',
      semioticLinks: ['sem-code-switching', 'sem-diglossia']
    },
    'Verbal Categories (APiCS)': {
      flexDomainCodes: ['7', '9'],
      flexDomainNames: ['Physical Actions & Motion', 'Grammar, Deixis & Discourse'],
      owlClass: 'bfo:Process',
      semioticLinks: ['sem-speech-acts']
    },
    'Simple Clauses (APiCS)': {
      flexDomainCodes: ['4', '9'],
      flexDomainNames: ['Social Behavior & Kinship', 'Grammar, Deixis & Discourse'],
      owlClass: 'dul:Description',
      semioticLinks: ['sem-politeness-face']
    }
  };

  const FEATURE_OVERRIDES = {
    'feat-sem-kinship': {
      flexDomainCodes: ['4'],
      flexDomainNames: ['Social Behavior & Kinship'],
      owlClass: 'bfo:Role',
      semioticLinks: ['sem-unilineal-descent', 'sem-exogamy-endogamy', 'sem-joking-avoidance-kin']
    },
    'feat-sem-evidentiality': {
      flexDomainCodes: ['3', '9'],
      flexDomainNames: ['Language & Thought', 'Grammar, Deixis & Discourse'],
      owlClass: 'cco:DescriptiveInformationContentEntity',
      semioticLinks: ['sem-index', 'sem-semiotic-ideology']
    },
    'feat-sem-obviation': {
      flexDomainCodes: ['4', '9'],
      flexDomainNames: ['Social Behavior & Kinship', 'Grammar, Deixis & Discourse'],
      owlClass: 'dul:Role',
      semioticLinks: ['sem-tv-pronouns', 'sem-orders-indexicality']
    },
    'feat-wals-39A': {
      flexDomainCodes: ['4', '9'],
      flexDomainNames: ['Social Behavior & Kinship', 'Grammar, Deixis & Discourse'],
      owlClass: 'dul:Collection',
      semioticLinks: ['sem-tv-pronouns', 'sem-politeness-face']
    }
  };

  function getCrosswalkMeta(featureId, area) {
    const base = AREA_CROSSWALK[area] || {
      flexDomainCodes: ['3'],
      flexDomainNames: ['Language & Thought'],
      owlClass: 'cco:InformationContentEntity',
      semioticLinks: []
    };
    const override = FEATURE_OVERRIDES[featureId] || {};
    return {
      flexDomainCodes: [...(override.flexDomainCodes || base.flexDomainCodes)],
      flexDomainNames: [...(override.flexDomainNames || base.flexDomainNames)],
      owlClass: override.owlClass || base.owlClass,
      semioticLinks: [...(override.semioticLinks || base.semioticLinks)]
    };
  }

  const ENTITIES = FEATURES.map(([id, name, parentId, walsId, apicsId, area, wiki, description]) => {
    const crosswalk = getCrosswalkMeta(id, area);
    return {
      id,
      name,
      kind: 'Linguistic Feature',
      parentId,
      walsId,
      apicsId,
      area,
      wikipedia: `https://en.wikipedia.org/wiki/${wiki}`,
      description,
      // Non-breaking optional metadata hooks for FLEx DDP semantic domains, mOWL classes & semiotics
      flexSemanticDomains: crosswalk.flexDomainCodes.map((code, idx) => ({
        code,
        name: crosswalk.flexDomainNames[idx] || ''
      })),
      mowlOwlClass: crosswalk.owlClass,
      semioticCrosswalkIds: crosswalk.semioticLinks
    };
  });

  function getFeaturesForSemanticDomain(domainCode) {
    const code = String(domainCode || '').trim();
    if (!code) return [];
    return ENTITIES.filter((e) => (e.flexSemanticDomains || []).some((d) => d.code === code));
  }

  return {
    ENTITIES,
    AREA_CROSSWALK,
    getCrosswalkMeta,
    getFeaturesForSemanticDomain
  };
})();
