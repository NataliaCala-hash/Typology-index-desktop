// web/app/corpus_data_doc_archives.js
// Written, Audio, and Gloss Corpus Entries for:
// Pangloss, TalkBank, ORTOLANG, CLARIN, and ELAR.
(() => {
  if (!window.CorpusCatalogCore) return;

  window.CorpusCatalogCore.registerEntries([
    {
      id: 'corp-pangloss-01',
      repository: 'pangloss',
      repositoryLabel: 'Pangloss',
      language: 'Amdo Tibetan / Kakabe / Ubykh',
      langCode: 'bo',
      medium: 'Audio + XML/PDF Annotation + Morpheme Gloss',
      sourceUrl: 'https://pangloss.cnrs.fr/?lang=en',
      tags: ['pangloss', 'endangered-docs', 'interlinear-gloss', 'audio'],
      writtenText: 'Time-aligned transcriptions, word/morpheme glosses, and multi-level translations synchronized with archival audio/video.',
      glosses: [
        {
          surface: 'sŋa-dro la-s lang-s',
          morphemes: 'sŋa-dro la-s lang-s',
          gloss: 'morning-work DAT-ERG do-PST',
          translation: 'Completed the morning work.'
        }
      ]
    },
    {
      id: 'corp-talkbank-01',
      repository: 'talkbank',
      repositoryLabel: 'TalkBank',
      language: 'Multilingual Spoken Discourse (CHILDES / PhonBank / FluencyBank)',
      langCode: 'fr',
      medium: 'Time-Aligned Audio/Video + CHAT Transcripts + Glosses',
      sourceUrl: 'https://talkbank.org/',
      tags: ['talkbank', 'spoken-discourse', 'acquisition', 'phonology'],
      writtenText: 'Structured CHAT discourse transcripts linked to audio and video recordings for syntax, acquisition, and fluency study.',
      glosses: [
        {
          surface: 'Elle a fini ses devoirs avant le dîner.',
          morphemes: 'Elle a fini ses devoirs avant le dîner',
          gloss: '3SG.F AUX.PRS finish.PTCP 3PL.POSS homework.PL before DEF.SG.M dinner',
          translation: 'She finished her homework before dinner.'
        }
      ]
    },
    {
      id: 'corp-ortolang-01',
      repository: 'ortolang',
      repositoryLabel: 'ORTOLANG',
      language: 'Français & Multilingual Resources',
      langCode: 'fr',
      medium: 'Written Corpora + Lexicons + Speech & Annotation Tools',
      sourceUrl: 'https://www.ortolang.fr/en/home/',
      tags: ['ortolang', 'french', 'lexicon', 'corpus'],
      writtenText: 'Curated corpora, lexicons, dictionaries, and language processing tools hosted by French public research laboratories.',
      glosses: [
        {
          surface: 'Nous avons comparé les constructions verbales.',
          morphemes: 'Nous avons comparé les constructions verbales',
          gloss: '1PL AUX.PRS.1PL compare.PTCP DEF.PL construction.PL verbal.PL',
          translation: 'We compared the verbal constructions.'
        }
      ]
    },
    {
      id: 'corp-clarin-01',
      repository: 'clarin',
      repositoryLabel: 'CLARIN',
      language: 'European Languages (Spoken & Written Corpora)',
      langCode: 'de',
      medium: 'Federated Spoken/Written Corpora + Morphosyntactic Annotations',
      sourceUrl: 'https://www.clarin.eu/',
      tags: ['clarin', 'european-corpora', 'spoken', 'morphosyntax'],
      writtenText: 'Distributed language resource infrastructure providing searchable spoken and written corpora with linguistic metadata.',
      glosses: [
        {
          surface: 'Die Sprecher verwenden komplexe Nebensätze.',
          morphemes: 'Die Sprecher verwenden komplexe Nebensätze',
          gloss: 'DEF.PL speaker.PL use.PRS.3PL complex.ATTR subordinate.clause.PL',
          translation: 'The speakers use complex subordinate clauses.'
        }
      ]
    },
    {
      id: 'corp-elar-01',
      repository: 'elar',
      repositoryLabel: 'ELAR',
      language: 'Endangered Languages Archive (Narratives, Lexica & ELAN Tiers)',
      langCode: 'es',
      medium: 'Audio/Video + ELAN/Toolbox/FLEx Glosses & Translations',
      sourceUrl: 'https://www.elararchive.org/',
      tags: ['elar', 'endangered-languages', 'elan', 'gloss'],
      writtenText: 'Endangered language documentation archives featuring narrative/conversation recordings, multi-tier glosses, and lexica.',
      glosses: [
        {
          surface: 'Kunanqa ñawpaq willakuyta willasunchik.',
          morphemes: 'Kunan-qa ñawpaq willakuy-ta willa-sun-chik',
          gloss: 'now-TOP ancient story-ACC tell-FUT.1PL.INCL-PL',
          translation: 'Now we will tell the ancient story.'
        }
      ]
    }
  ]);
})();