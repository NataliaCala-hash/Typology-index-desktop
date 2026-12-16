// web/app/corpus_data_web_speech.js
// Written, Speech, and Metadata Corpus Entries for:
// GloWbE, Sketch Engine, OpenSLR, Mozilla Common Voice, Linguistic Data Consortium (LDC), and OLAC.
(() => {
  if (!window.CorpusCatalogCore) return;

  window.CorpusCatalogCore.registerEntries([
    {
      id: 'corp-glowbe-01',
      repository: 'glowbe',
      repositoryLabel: 'GloWbE',
      language: 'Global Varieties of English (20 Countries)',
      langCode: 'en',
      medium: 'Large Web Text Corpus (Regional & Genre Variation)',
      sourceUrl: 'https://www.english-corpora.org/glowbe/',
      tags: ['glowbe', 'english-varieties', 'web-corpus', 'collocations'],
      writtenText: '1.9-billion-word corpus of web pages across 20 English-speaking countries for comparing regional lexis and grammar.',
      glosses: [
        {
          surface: 'The committee reckons the rollout will take two weeks.',
          morphemes: 'The committee reckon-s the rollout will take two week-s',
          gloss: 'DEF committee reckon-PRS.3SG DEF rollout MOD take two week-PL',
          translation: 'The committee estimates the rollout will take two weeks.'
        }
      ]
    },
    {
      id: 'corp-sketchengine-01',
      repository: 'sketchengine',
      repositoryLabel: 'Sketch Engine',
      language: 'Multi-Language Corpora (Concordances & Word Sketches)',
      langCode: 'en',
      medium: 'POS-Tagged Corpora + Collocation & Grammar Patterns',
      sourceUrl: 'https://www.sketchengine.eu/',
      tags: ['sketch-engine', 'concordance', 'collocations', 'pos'],
      writtenText: 'Corpus query system providing concordances, grammatical relations (Word Sketches), and frequency profiles across dozens of languages.',
      glosses: [
        {
          surface: 'draw a distinction between X and Y',
          morphemes: 'draw a distinction between X and Y',
          gloss: 'V.make INDEF.ART N between X CONJ Y',
          translation: 'Differentiate X from Y in discourse.'
        }
      ]
    },
    {
      id: 'corp-openslr-01',
      repository: 'openslr',
      repositoryLabel: 'OpenSLR',
      language: 'Open Speech & Language Corpora (Multi-Language)',
      langCode: 'en',
      medium: 'Open Audio Recordings + Transcripts & Lexicons',
      sourceUrl: 'https://www.openslr.org/',
      tags: ['openslr', 'speech-audio', 'transcripts', 'open-data'],
      writtenText: 'Open repository of speech datasets, pronunciation lexicons, and acoustic/language modeling resources.',
      glosses: [
        {
          surface: 'Read speech utterance with aligned orthographic transcript',
          morphemes: 'Read speech utterance with align-ed orthographic transcript',
          gloss: 'ADJ N N PREP V-PTCP ADJ N',
          translation: 'Spoken prompt paired with written transcription for listening/dictation drills.'
        }
      ]
    },
    {
      id: 'corp-commonvoice-01',
      repository: 'commonvoice',
      repositoryLabel: 'Mozilla Common Voice',
      language: 'Crowdsourced Multi-Language Speech Dataset',
      langCode: 'fr',
      medium: 'Validated Speaker Audio Clips + Sentence Prompts',
      sourceUrl: 'https://commonvoice.mozilla.org/',
      tags: ['common-voice', 'mozilla', 'speech', 'pronunciation'],
      writtenText: 'Open, multi-language voice dataset of spoken sentences contributed and validated by speakers worldwide.',
      glosses: [
        {
          surface: 'Les voyelles nasales changent le sens du mot.',
          morphemes: 'Les voyelle-s nasal-es change-nt le sens de+le mot',
          gloss: 'DEF.PL vowel-PL nasal-PL.F change-PRS.3PL DEF.SG.M meaning PREP+DEF.SG.M word',
          translation: 'Nasal vowels change the meaning of the word.'
        }
      ]
    },
    {
      id: 'corp-ldc-01',
      repository: 'ldc',
      repositoryLabel: 'Linguistic Data Consortium',
      language: 'LDC Annotated Speech, Treebank & Multilingual Corpora',
      langCode: 'en',
      medium: 'Annotated Speech, Syntactic Treebanks & Parallel Text',
      sourceUrl: 'https://www.ldc.upenn.edu/',
      tags: ['ldc', 'treebank', 'speech', 'annotated'],
      writtenText: 'Consortium catalog of speech corpora, syntactic treebanks, lexicons, and multimodal language resources.',
      glosses: [
        {
          surface: '[S [NP The linguist] [VP analyzed [NP the glossed corpus]]]',
          morphemes: 'The linguist analyze-ed the gloss-ed corpus',
          gloss: 'DET N V-PST DET PART-gloss N',
          translation: 'The linguist analyzed the glossed corpus.'
        }
      ]
    },
    {
      id: 'corp-olac-01',
      repository: 'olac',
      repositoryLabel: 'OLAC',
      language: 'Open Language Archives Community (Worldwide Languages)',
      langCode: 'en',
      medium: 'Interoperable Metadata Catalog of Language Archives',
      sourceUrl: 'http://www.language-archives.org/',
      tags: ['olac', 'metadata', 'archives', 'world-languages'],
      writtenText: 'Open metadata network indexing language resources, lexicons, and speech/text archives across participating institutions.',
      glosses: [
        {
          surface: 'OLAC ISO-639-3 & Dublin Core / OLAC linguistic role metadata',
          morphemes: 'OLAC ISO-639-3 metadata record',
          gloss: 'PROP.N LANG.CODE N N',
          translation: 'Standardized archive discovery record linking language code, genre, and source archive.'
        }
      ]
    }
  ]);
})();