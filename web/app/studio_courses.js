// web/app/studio_courses.js
// Academic Course & Curriculum Studio: Persistent Auto-Save, Prefix/Number Course Filtering,
// Major/Minor/Certification Creator with Customizable Concentration Splits, Specific Required Courses,
// Abstract Prefix/Level Rules, and Curated Choice Pools ("Choose X from Listed Options"),
// Live Course Dropdown Sync, Credits & Prerequisites, Weekly Modules, Course Papers,
// Embedded In-App Video Player, Uniform Bidirectional Documents, Spreadsheets & Slides.
window.StudioCourses = (() => {
  const BACKUP_KEY = 'typology_studio_courses_programs_backup_v1';
  const UI_STATE_KEY = 'typology_studio_courses_ui_v1';

  const SUBJECT_PREFIXES = [
    { code: 'LIN', label: 'Linguistics' },
    { code: 'HIS', label: 'Sociology / Anthropology / History' },
    { code: 'PSY', label: 'Psychology / Neuroscience' },
    { code: 'PHY', label: 'Philosophy' },
    { code: 'CS',  label: 'Math & Computation' },
    { code: 'PSC', label: 'Political Science' },
    { code: 'ECO', label: 'Economics' }
  ];

  const LEVEL_FILTERS = [
    { id: 'ALL', label: 'All Levels', min: null, max: null },
    { id: '100', label: '100-Level (100–199)', min: 100, max: 199 },
    { id: '200', label: '200-Level (200–299)', min: 200, max: 299 },
    { id: '300', label: '300-Level (300–399)', min: 300, max: 399 },
    { id: '400', label: '400-Level (400–499)', min: 400, max: 499 },
    { id: '300-400', label: '300/400-Level (Upper Div)', min: 300, max: 499 },
    { id: '100-200', label: '100/200-Level (Lower Div)', min: 100, max: 299 },
    { id: '300+', label: '300+ Level', min: 300, max: 9999 },
    { id: '500+', label: '500+ Level (Graduate)', min: 500, max: 9999 }
  ];

  let activeCourseId = null;
  let activeProgramId = null;
  let activeTab = 'syllabus';
  let activeVideoId = null;

  // Course catalog filter state
  let filterPrefix = 'ALL';
  let filterLevel = 'ALL';
  let filterNumber = '';
  let filterQuery = '';

  // Persistence state
  let hydrated = false;
  let unloadHookAttached = false;
  let saveDebounceTimer = null;
  let lastSavedLabel = '';

  function escapeAttr(str) {
    return String(str || '')
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function getPrefixLabel(prefix) {
    const p = String(prefix || '').toUpperCase().trim();
    const found = SUBJECT_PREFIXES.find((x) => x.code === p);
    return found ? found.label : p || 'Other';
  }

  // Parses codes like "LIN 501", "LIN4XX", "CS-201A", "HIS 310"
  function parseCourseCode(rawCode) {
    const str = String(rawCode || '').trim().toUpperCase();
    const match = str.match(/^([A-Z]+)\s*[- ]?\s*(\d[0-9X]*)/);
    if (match) {
      const prefix = match[1];
      const numStr = match[2];
      const numeric = Number(numStr.replace(/X/g, '0'));
      const level = Number.isFinite(numeric) ? Math.floor(numeric / 100) * 100 : null;
      return { prefix, numStr, numValue: Number.isFinite(numeric) ? numeric : null, level };
    }
    const prefixOnly = str.match(/^([A-Z]+)/);
    const numOnly = str.match(/(\d[0-9X]*)/);
    const numStr = numOnly ? numOnly[1] : '';
    const numeric = numStr ? Number(numStr.replace(/X/g, '0')) : null;
    return {
      prefix: prefixOnly ? prefixOnly[1] : '',
      numStr,
      numValue: Number.isFinite(numeric) ? numeric : null,
      level: Number.isFinite(numeric) ? Math.floor(numeric / 100) * 100 : null
    };
  }

  function formatCourseDropdownLabel(c) {
    const code = (c.code || '').trim();
    const title = (c.title || c.name || 'Untitled Course').trim();
    const credits = c.credits !== undefined && c.credits !== '' ? ` (${c.credits} cr)` : '';
    return code ? `${code}: ${title}${credits}` : `${title}${credits}`;
  }

  function syncWeeksLength(course) {
    const target = Math.max(1, Math.min(52, Number(course.numWeeks) || 15));
    course.numWeeks = target;
    while (course.weeks.length < target) {
      const n = course.weeks.length + 1;
      course.weeks.push({
        weekNum: n,
        topic: `Week ${n} Topic`,
        readings: '',
        activities: ''
      });
    }
    if (course.weeks.length > target) {
      course.weeks.length = target;
    }
  }

  function ensureCourseShape(c) {
    if (!c || typeof c !== 'object') return c;
    if (!c.id) c.id = `course-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    if (!c.code) c.code = 'LIN 501';
    if (!c.title) c.title = c.name || 'Linguistic Typology';
    c.name = `${c.code}: ${c.title}`;
    if (c.credits === undefined || c.credits === null) c.credits = 3;
    if (c.prerequisites === undefined || c.prerequisites === null) c.prerequisites = 'None';
    if (!Array.isArray(c.prereqCourseIds)) c.prereqCourseIds = [];
    if (!c.description) c.description = '';
    if (!Number(c.numWeeks) || Number(c.numWeeks) < 1) c.numWeeks = 15;
    if (!Array.isArray(c.weeks)) c.weeks = [];
    syncWeeksLength(c);

    if (!Array.isArray(c.coursePapers)) {
      c.coursePapers = Array.isArray(c.paperIds)
        ? c.paperIds.map((pid) => ({
            paperId: pid,
            weekNum: 1,
            readingType: 'Required Reading',
            instructorNote: ''
          }))
        : [];
    }

    if (!Array.isArray(c.videos)) c.videos = [];
    if (!Array.isArray(c.documents)) c.documents = [];
    if (!Array.isArray(c.spreadsheets)) c.spreadsheets = [];
    if (!Array.isArray(c.presentations)) c.presentations = [];

    if (!c.binder || typeof c.binder !== 'object') {
      c.binder = { tags: [], itemTags: {} };
    }
    if (!Array.isArray(c.binder.tags)) c.binder.tags = [];
    if (!c.binder.itemTags || typeof c.binder.itemTags !== 'object') c.binder.itemTags = {};

    return c;
  }

  function ensureAbstractRuleShape(req) {
    if (!req || typeof req !== 'object') return req;
    if (!req.id) req.id = `req-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    if (!Array.isArray(req.prefixes)) req.prefixes = [];
    if (!req.unit) req.unit = 'courses';
    if (!Number(req.count) || Number(req.count) < 1) req.count = 1;
    if (!Array.isArray(req.assignedCourseIds)) req.assignedCourseIds = [];
    return req;
  }

  function ensureChoicePoolShape(pool) {
    if (!pool || typeof pool !== 'object') return pool;
    if (!pool.id) pool.id = `choice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    if (!pool.unit) pool.unit = 'courses'; // 'courses' | 'credits'
    if (!Number(pool.count) || Number(pool.count) < 1) pool.count = 1;
    if (!Array.isArray(pool.optionCourseIds)) pool.optionCourseIds = [];
    if (!Array.isArray(pool.selectedCourseIds)) pool.selectedCourseIds = [];
    // Keep selectedCourseIds a subset of optionCourseIds
    const optSet = new Set(pool.optionCourseIds);
    pool.selectedCourseIds = pool.selectedCourseIds.filter((id) => optSet.has(id));
    if (!pool.label) pool.label = summarizeChoicePool(pool);
    return pool;
  }

  function ensureConcentrationShape(conc, idx = 0) {
    if (!conc || typeof conc !== 'object') return conc;
    if (!conc.id) conc.id = `conc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    if (!conc.name) conc.name = `Concentration ${idx + 1}`;
    if (!conc.description) conc.description = '';
    if (conc.targetCredits === undefined || conc.targetCredits === null) conc.targetCredits = 15;
    if (!Array.isArray(conc.requiredCourses)) conc.requiredCourses = [];
    if (!Array.isArray(conc.abstractRequirements)) conc.abstractRequirements = [];
    if (!Array.isArray(conc.choiceRequirements)) conc.choiceRequirements = [];
    conc.abstractRequirements.forEach(ensureAbstractRuleShape);
    conc.choiceRequirements.forEach(ensureChoicePoolShape);
    return conc;
  }

  function ensureProgramShape(p) {
    if (!p || typeof p !== 'object') return p;
    if (!p.id) p.id = `prog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    if (!p.type || !['Major', 'Minor', 'Certification'].includes(p.type)) p.type = 'Major';
    if (!p.title) p.title = `Untitled ${p.type}`;
    if (p.departmentPrefix === undefined) p.departmentPrefix = 'LIN';
    if (p.targetCredits === undefined || p.targetCredits === null) {
      p.targetCredits = p.type === 'Major' ? 36 : p.type === 'Minor' ? 18 : 12;
    }
    if (!p.description) p.description = '';
    if (!Array.isArray(p.requiredCourses)) p.requiredCourses = [];
    if (!Array.isArray(p.abstractRequirements)) p.abstractRequirements = [];
    if (!Array.isArray(p.choiceRequirements)) p.choiceRequirements = [];
    p.abstractRequirements.forEach(ensureAbstractRuleShape);
    p.choiceRequirements.forEach(ensureChoicePoolShape);

    if (typeof p.requiresConcentration !== 'boolean') p.requiresConcentration = false;
    if (!Array.isArray(p.concentrations)) p.concentrations = [];
    p.concentrations.forEach((c, idx) => ensureConcentrationShape(c, idx));
    if (p.selectedConcentrationId === undefined) p.selectedConcentrationId = null;

    return p;
  }

  // ==================== PERSISTENCE & AUTO-RECOVERY ====================
  function writeLocalBackup(store) {
    const ts = Date.now();
    store.coursesUpdatedAt = ts;
    try {
      localStorage.setItem(
        BACKUP_KEY,
        JSON.stringify({
          updatedAt: ts,
          courses: store.courses || [],
          programs: store.programs || []
        })
      );
      localStorage.setItem(
        UI_STATE_KEY,
        JSON.stringify({
          activeCourseId,
          activeProgramId,
          activeTab
        })
      );
    } catch (err) {
      console.warn('StudioCourses localStorage backup warning:', err);
    }
    lastSavedLabel = new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  function updateSidebarBadge(store) {
    const badge = document.getElementById('badge-courses');
    if (badge) badge.textContent = (store.courses || []).length;
  }

  function persist(store, immediate = false, container = null) {
    writeLocalBackup(store);
    updateSidebarBadge(store);

    if (container) {
      const statusEl = container.querySelector('#crs-save-status');
      if (statusEl) statusEl.textContent = `Saved ${lastSavedLabel}`;
    }

    if (immediate) {
      if (saveDebounceTimer) {
        clearTimeout(saveDebounceTimer);
        saveDebounceTimer = null;
      }
      if (window.StudioStore?.saveNow) StudioStore.saveNow();
    } else {
      if (window.StudioStore?.commit) StudioStore.commit();
      if (saveDebounceTimer) clearTimeout(saveDebounceTimer);
      saveDebounceTimer = setTimeout(() => {
        saveDebounceTimer = null;
        if (window.StudioStore?.saveNow) StudioStore.saveNow();
      }, 450);
    }
  }

  function isFactoryDefaultOnly(courses) {
    if (!Array.isArray(courses) || courses.length !== 1) return false;
    const c = courses[0];
    return (
      c.code === 'LIN 501' &&
      c.title === 'Linguistic Typology' &&
      (!c.coursePapers || c.coursePapers.length === 0) &&
      (!c.videos || c.videos.length === 0) &&
      (!c.documents || c.documents.length === 0) &&
      (!c.spreadsheets || c.spreadsheets.length === 0) &&
      (!c.presentations || c.presentations.length === 0)
    );
  }

  function hydratePersistence(store) {
    if (!Array.isArray(store.courses)) store.courses = [];
    if (!Array.isArray(store.programs)) store.programs = [];

    if (!hydrated) {
      hydrated = true;

      try {
        const ui = JSON.parse(localStorage.getItem(UI_STATE_KEY) || 'null');
        if (ui) {
          if (ui.activeCourseId) activeCourseId = ui.activeCourseId;
          if (ui.activeProgramId) activeProgramId = ui.activeProgramId;
          if (ui.activeTab) activeTab = ui.activeTab;
        }
      } catch {}

      try {
        const backup = JSON.parse(localStorage.getItem(BACKUP_KEY) || 'null');
        if (backup && typeof backup === 'object') {
          const storeTs = Number(store.coursesUpdatedAt) || 0;
          const backupTs = Number(backup.updatedAt) || 0;

          const backupHasCourses = Array.isArray(backup.courses) && backup.courses.length > 0;
          const shouldRestoreCourses =
            backupHasCourses &&
            (store.courses.length === 0 ||
              (isFactoryDefaultOnly(store.courses) && !isFactoryDefaultOnly(backup.courses)) ||
              backupTs > storeTs);

          if (shouldRestoreCourses) {
            store.courses = backup.courses;
            store.coursesUpdatedAt = backupTs;
          }

          const backupHasPrograms = Array.isArray(backup.programs) && backup.programs.length > 0;
          const shouldRestorePrograms =
            backupHasPrograms && (store.programs.length === 0 || backupTs > storeTs);

          if (shouldRestorePrograms) {
            store.programs = backup.programs;
            store.coursesUpdatedAt = Math.max(Number(store.coursesUpdatedAt) || 0, backupTs);
          }

          if (shouldRestoreCourses || shouldRestorePrograms) {
            if (window.StudioStore?.saveNow) StudioStore.saveNow();
          }
        }
      } catch (err) {
        console.warn('StudioCourses backup recovery warning:', err);
      }
    }

    if (!unloadHookAttached) {
      unloadHookAttached = true;
      window.addEventListener('beforeunload', () => {
        const s = window.StudioStore?.get?.();
        if (s) {
          writeLocalBackup(s);
          if (window.StudioStore?.saveNow) StudioStore.saveNow();
        }
      });
    }

    if (!store.courses.length) {
      store.courses.push(
        ensureCourseShape({
          id: `course-${Date.now()}`,
          code: 'LIN 501',
          title: 'Linguistic Typology',
          credits: 3,
          prerequisites: 'LIN 101 (Introduction to Linguistics)',
          prereqCourseIds: [],
          description: 'Graduate seminar on cross-linguistic morphosyntactic, phonological, and semantic variation.',
          numWeeks: 15,
          weeks: [],
          coursePapers: [],
          videos: [],
          documents: [],
          spreadsheets: [],
          presentations: [],
          binder: { tags: [], itemTags: {} }
        })
      );
      persist(store, true);
    }

    store.courses.forEach(ensureCourseShape);
    store.programs.forEach(ensureProgramShape);
    updateSidebarBadge(store);
  }

  // ==================== FILTERING & REQUIREMENT CALCULATIONS ====================
  function courseMatchesFilter(course) {
    const parsed = parseCourseCode(course.code);

    if (filterPrefix !== 'ALL' && parsed.prefix !== filterPrefix) {
      return false;
    }

    if (filterLevel !== 'ALL') {
      const lf = LEVEL_FILTERS.find((x) => x.id === filterLevel);
      if (lf && (parsed.numValue === null || parsed.numValue < lf.min || parsed.numValue > lf.max)) {
        return false;
      }
    }

    if (filterNumber.trim()) {
      const needle = filterNumber.trim().toUpperCase();
      if (!parsed.numStr.includes(needle) && !String(course.code || '').toUpperCase().includes(needle)) {
        return false;
      }
    }

    if (filterQuery.trim()) {
      const q = filterQuery.trim().toLowerCase();
      const hay = `${course.code} ${course.title} ${course.description} ${getPrefixLabel(parsed.prefix)}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  }

  function courseMatchesAbstractRule(course, rule) {
    const parsed = parseCourseCode(course.code);
    if (Array.isArray(rule.prefixes) && rule.prefixes.length > 0) {
      if (!rule.prefixes.includes(parsed.prefix)) return false;
    }
    const minNum = rule.minNumber !== '' && rule.minNumber !== null && rule.minNumber !== undefined ? Number(rule.minNumber) : null;
    const maxNum = rule.maxNumber !== '' && rule.maxNumber !== null && rule.maxNumber !== undefined ? Number(rule.maxNumber) : null;
    if (minNum !== null && Number.isFinite(minNum)) {
      if (parsed.numValue === null || parsed.numValue < minNum) return false;
    }
    if (maxNum !== null && Number.isFinite(maxNum)) {
      if (parsed.numValue === null || parsed.numValue > maxNum) return false;
    }
    return true;
  }

  function summarizeAbstractRule(rule) {
    const unitWord = rule.unit === 'credits' ? 'credits' : Number(rule.count) === 1 ? 'course' : 'courses';
    const prefixPart =
      Array.isArray(rule.prefixes) && rule.prefixes.length > 0
        ? rule.prefixes.map((p) => `${p} (${getPrefixLabel(p)})`).join(' or ')
        : 'Any Subject';
    let levelPart = '';
    const min = rule.minNumber !== '' && rule.minNumber !== null && rule.minNumber !== undefined ? Number(rule.minNumber) : null;
    const max = rule.maxNumber !== '' && rule.maxNumber !== null && rule.maxNumber !== undefined ? Number(rule.maxNumber) : null;
    if (min !== null && max !== null) levelPart = ` [${min}–${max} level]`;
    else if (min !== null) levelPart = ` [${min}+ level]`;
    else if (max !== null) levelPart = ` [up to ${max} level]`;
    return `${rule.count} ${unitWord} of ${prefixPart}${levelPart}`;
  }

  function summarizeChoicePool(pool) {
    const unitWord = pool.unit === 'credits' ? 'credits' : Number(pool.count) === 1 ? 'course' : 'courses';
    const optCount = (pool.optionCourseIds || []).length;
    return `Choose ${pool.count} ${unitWord} from ${optCount} listed option${optCount === 1 ? '' : 's'}`;
  }

  function computeAbstractRuleProgress(rule, store) {
    const validCourses = (rule.assignedCourseIds || [])
      .map((cid) => store.courses.find((c) => c.id === cid))
      .filter((c) => c && courseMatchesAbstractRule(c, rule));

    const current =
      rule.unit === 'credits'
        ? validCourses.reduce((sum, c) => sum + (Number(c.credits) || 0), 0)
        : validCourses.length;
    const target = Number(rule.count) || 1;
    return {
      current,
      target,
      satisfied: current >= target,
      pct: Math.min(100, Math.round((current / target) * 100)),
      assignedCourses: validCourses
    };
  }

  function computeChoicePoolProgress(pool, store) {
    const optionCourses = (pool.optionCourseIds || [])
      .map((cid) => store.courses.find((c) => c.id === cid))
      .filter(Boolean);
    const optIdSet = new Set(optionCourses.map((c) => c.id));
    const selectedCourses = (pool.selectedCourseIds || [])
      .filter((cid) => optIdSet.has(cid))
      .map((cid) => store.courses.find((c) => c.id === cid))
      .filter(Boolean);

    const current =
      pool.unit === 'credits'
        ? selectedCourses.reduce((sum, c) => sum + (Number(c.credits) || 0), 0)
        : selectedCourses.length;
    const target = Number(pool.count) || 1;
    const totalAvailableCapacity =
      pool.unit === 'credits'
        ? optionCourses.reduce((sum, c) => sum + (Number(c.credits) || 0), 0)
        : optionCourses.length;

    return {
      current,
      target,
      satisfied: current >= target,
      pct: Math.min(100, Math.round((current / target) * 100)),
      optionCourses,
      selectedCourses,
      underPopulated: totalAvailableCapacity < target
    };
  }

  function collectRequirementSetCourseIds(targetObj) {
    const ids = new Set();
    (targetObj.requiredCourses || []).forEach((rc) => ids.add(rc.courseId));
    (targetObj.abstractRequirements || []).forEach((rule) => {
      (rule.assignedCourseIds || []).forEach((cid) => ids.add(cid));
    });
    (targetObj.choiceRequirements || []).forEach((pool) => {
      (pool.selectedCourseIds || []).forEach((cid) => ids.add(cid));
    });
    return ids;
  }

  function sumCreditsForCourseIds(idSet, store) {
    let total = 0;
    idSet.forEach((cid) => {
      const c = store.courses.find((x) => x.id === cid);
      if (c) total += Number(c.credits) || 0;
    });
    return total;
  }

  function computeProgramCredits(program, store, activeConc = null) {
    const sharedIds = collectRequirementSetCourseIds(program);
    const sharedCredits = sumCreditsForCourseIds(sharedIds, store);

    if (!program.requiresConcentration || !activeConc) {
      return {
        sharedCredits,
        concentrationCredits: 0,
        totalCredits: sharedCredits,
        uniqueCourseCount: sharedIds.size
      };
    }

    const concIds = collectRequirementSetCourseIds(activeConc);
    const concentrationCredits = sumCreditsForCourseIds(concIds, store);
    const combinedIds = new Set([...sharedIds, ...concIds]);
    const totalCredits = sumCreditsForCourseIds(combinedIds, store);

    return {
      sharedCredits,
      concentrationCredits,
      totalCredits,
      uniqueCourseCount: combinedIds.size
    };
  }

  // Converts YouTube, Vimeo, or local file URLs into an embeddable player configuration
  function resolvePlayableVideo(rawUrl) {
    const url = String(rawUrl || '').trim();
    if (!url) return { type: 'none', src: '' };

    const ytMatch = url.match(
      /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,})/
    );
    if (ytMatch) {
      return {
        type: 'iframe',
        src: `https://www.youtube-nocookie.com/embed/${ytMatch[1]}?rel=0`
      };
    }

    const vimeoMatch = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    if (vimeoMatch) {
      return {
        type: 'iframe',
        src: `https://player.vimeo.com/video/${vimeoMatch[1]}`
      };
    }

    if (/\.(mp4|webm|ogg|mov|m4v|mkv)(\?.*)?$/i.test(url) || url.includes('/user-files/')) {
      return { type: 'video', src: url };
    }

    return { type: 'iframe', src: url };
  }

  // ==================== MAIN RENDER ====================
  function render(container) {
    const store = StudioStore.get();
    hydratePersistence(store);

    const filteredCourses = store.courses.filter(courseMatchesFilter);

    const knownCodes = new Set(SUBJECT_PREFIXES.map((p) => p.code));
    const customPrefixes = [
      ...new Set(
        store.courses
          .map((c) => parseCourseCode(c.code).prefix)
          .filter((p) => p && !knownCodes.has(p))
      )
    ].sort();

    if (!activeCourseId || !store.courses.some((c) => c.id === activeCourseId)) {
      activeCourseId = (filteredCourses[0] || store.courses[0]).id;
    } else if (filteredCourses.length && !filteredCourses.some((c) => c.id === activeCourseId)) {
      activeCourseId = filteredCourses[0].id;
    }

    const course = ensureCourseShape(store.courses.find((c) => c.id === activeCourseId));
    const parsedActive = parseCourseCode(course.code);
    const hasActiveFilter = filterPrefix !== 'ALL' || filterLevel !== 'ALL' || filterNumber.trim() !== '' || filterQuery.trim() !== '';

    function updateDropdownOptionLabel() {
      course.name = `${course.code}: ${course.title}`;
      const opt = container.querySelector(`#crs-sel option[value="${course.id}"]`);
      if (opt) opt.textContent = formatCourseDropdownLabel(course);
    }

    const dropdownCourses = filteredCourses.length ? filteredCourses : store.courses;

    container.innerHTML = `
      <!-- Course Code Prefix & Number Filter Bar -->
      <div class="card" style="padding:10px 12px;margin-bottom:10px;border-left:4px solid #38bdf8;">
        <div class="row" style="gap:8px;flex-wrap:wrap;justify-content:space-between;align-items:center;">
          <div class="row" style="gap:8px;flex-wrap:wrap;flex:1;">
            <strong style="font-size:12.5px;">🔎 Filter Courses:</strong>
            <select id="crs-flt-prefix" style="min-width:210px;" title="Filter by Department / Course Prefix">
              <option value="ALL" ${filterPrefix === 'ALL' ? 'selected' : ''}>All Subjects / Prefixes (${store.courses.length})</option>
              ${SUBJECT_PREFIXES.map(
                (sp) =>
                  `<option value="${sp.code}" ${filterPrefix === sp.code ? 'selected' : ''}>${sp.code} — ${sp.label}</option>`
              ).join('')}
              ${customPrefixes
                .map((cp) => `<option value="${escapeAttr(cp)}" ${filterPrefix === cp ? 'selected' : ''}>${escapeAttr(cp)} — Custom</option>`)
                .join('')}
            </select>

            <select id="crs-flt-level" style="min-width:175px;" title="Filter by Course Level">
              ${LEVEL_FILTERS.map(
                (lf) => `<option value="${lf.id}" ${filterLevel === lf.id ? 'selected' : ''}>${lf.label}</option>`
              ).join('')}
            </select>

            <input id="crs-flt-num" value="${escapeAttr(filterNumber)}" placeholder="Number (e.g. 301, 4XX)" style="width:155px;" title="Filter by Course Number" />
            <input id="crs-flt-q" value="${escapeAttr(filterQuery)}" placeholder="Search title / keyword..." style="flex:1;min-width:160px;" />
            ${hasActiveFilter ? `<button type="button" class="btn ghost" id="crs-flt-clear" style="padding:4px 9px;font-size:12px;">Reset Filters</button>` : ''}
          </div>
          <div class="row" style="gap:6px;">
            <span class="pill">Showing ${filteredCourses.length} / ${store.courses.length}</span>
            <span class="pill" id="crs-save-status" style="opacity:0.85;">${lastSavedLabel ? `Saved ${lastSavedLabel}` : 'Auto-Save On ✓'}</span>
          </div>
        </div>
        ${
          hasActiveFilter && !filteredCourses.length
            ? `<div style="margin-top:6px;font-size:12px;color:#f59e0b;">No courses match the current prefix/number filter. Showing full catalog in selector below, or click <strong>Reset Filters</strong>.</div>`
            : ''
        }
      </div>

      <!-- Active Course Selector & Quick Actions -->
      <div class="row" style="margin-bottom:12px;justify-content:space-between;flex-wrap:wrap;gap:8px;">
        <div class="row" style="flex-wrap:wrap;gap:6px;">
          <select id="crs-sel" style="min-width:260px;font-weight:700;">
            ${dropdownCourses
              .map((c) => {
                ensureCourseShape(c);
                return `<option value="${c.id}" ${c.id === course.id ? 'selected' : ''}>${escapeAttr(formatCourseDropdownLabel(c))}</option>`;
              })
              .join('')}
          </select>
          <input id="crs-top-code" value="${escapeAttr(course.code)}" style="width:105px;font-weight:700;" title="Course Code" placeholder="Code" />
          <input id="crs-top-title" value="${escapeAttr(course.title)}" style="width:220px;font-weight:700;" title="Course Title" placeholder="Course Title" />
          <button type="button" class="btn" id="crs-new">+ New Course</button>
          <button type="button" class="btn secondary" id="crs-save">Save Now</button>
        </div>
        <div class="row" style="gap:6px;">
          <span class="pill">${escapeAttr(parsedActive.prefix || 'N/A')} • ${escapeAttr(getPrefixLabel(parsedActive.prefix))}</span>
          <span class="pill">${course.credits} Credits</span>
          <span class="pill">${course.numWeeks} Weeks</span>
          <span class="pill" id="crs-btag-count">🏷️ ${course.binder.tags.length} Tags</span>
          ${store.courses.length > 1 ? `<button type="button" class="btn danger" id="crs-del">Delete Course</button>` : ''}
        </div>
      </div>

      <div class="subtabs">
        ${[
          ['syllabus', 'Syllabus & Prerequisites'],
          ['weeks', `Weeks (${course.numWeeks})`],
          ['papers', `Papers (${course.coursePapers.length})`],
          ['videos', `Videos (${course.videos.length})`],
          ['presentations', `Presentations / Slides (${course.presentations.length || 1})`],
          ['documents', `Documents (${course.documents.length})`],
          ['spreadsheets', `Spreadsheets (${course.spreadsheets.length})`],
          ['find', 'Find Papers'],
          ['programs', `🎓 Majors / Minors / Certifications (${store.programs.length})`]
        ]
          .map(([k, lbl]) => `<button type="button" class="subtab-btn ${activeTab === k ? 'active' : ''}" data-ctab="${k}">${lbl}</button>`)
          .join('')}
      </div>

      <div id="crs-body"></div>
    `;

    // Filter events
    container.querySelector('#crs-flt-prefix').onchange = (e) => {
      filterPrefix = e.target.value;
      render(container);
    };
    container.querySelector('#crs-flt-level').onchange = (e) => {
      filterLevel = e.target.value;
      render(container);
    };
    container.querySelector('#crs-flt-num').oninput = (e) => {
      filterNumber = e.target.value;
      render(container);
      const el = container.querySelector('#crs-flt-num');
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    };
    container.querySelector('#crs-flt-q').oninput = (e) => {
      filterQuery = e.target.value;
      render(container);
      const el = container.querySelector('#crs-flt-q');
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    };
    const clearFltBtn = container.querySelector('#crs-flt-clear');
    if (clearFltBtn) {
      clearFltBtn.onclick = () => {
        filterPrefix = 'ALL';
        filterLevel = 'ALL';
        filterNumber = '';
        filterQuery = '';
        render(container);
      };
    }

    // Course selector & quick edit events
    container.querySelector('#crs-sel').onchange = (e) => {
      activeCourseId = e.target.value;
      activeVideoId = null;
      writeLocalBackup(store);
      render(container);
    };

    container.querySelector('#crs-top-code').oninput = (e) => {
      course.code = e.target.value;
      const sylCode = container.querySelector('#c-code');
      if (sylCode) sylCode.value = course.code;
      updateDropdownOptionLabel();
      persist(store, false, container);
    };

    container.querySelector('#crs-top-title').oninput = (e) => {
      course.title = e.target.value;
      const sylTitle = container.querySelector('#c-title');
      if (sylTitle) sylTitle.value = course.title;
      updateDropdownOptionLabel();
      persist(store, false, container);
    };

    container.querySelector('#crs-save').onclick = () => {
      updateDropdownOptionLabel();
      persist(store, true, container);
      render(container);
    };

    container.querySelector('#crs-new').onclick = () => {
      const defaultPrefix = filterPrefix !== 'ALL' ? filterPrefix : 'LIN';
      const defaultNum =
        filterLevel === '100' || filterLevel === '100-200'
          ? 101
          : filterLevel === '200'
          ? 201
          : filterLevel === '300' || filterLevel === '300-400' || filterLevel === '300+'
          ? 301
          : filterLevel === '400'
          ? 401
          : 501;

      const samePrefixCount = store.courses.filter((c) => parseCourseCode(c.code).prefix === defaultPrefix).length;
      const nc = ensureCourseShape({
        id: `course-${Date.now()}`,
        code: `${defaultPrefix} ${defaultNum + samePrefixCount}`,
        title: `New ${getPrefixLabel(defaultPrefix)} Course`,
        credits: 3,
        prerequisites: 'None',
        prereqCourseIds: [],
        description: '',
        numWeeks: 15,
        weeks: [],
        coursePapers: [],
        videos: [],
        documents: [],
        spreadsheets: [],
        presentations: [],
        binder: { tags: [], itemTags: {} }
      });
      store.courses.unshift(nc);
      activeCourseId = nc.id;
      activeVideoId = null;
      if (activeTab === 'programs') activeTab = 'syllabus';
      persist(store, true, container);
      render(container);
    };

    const delCourseBtn = container.querySelector('#crs-del');
    if (delCourseBtn) {
      delCourseBtn.onclick = () => {
        const deletedId = course.id;
        store.courses = store.courses.filter((c) => c.id !== deletedId);
        store.courses.forEach((c) => {
          if (Array.isArray(c.prereqCourseIds)) {
            c.prereqCourseIds = c.prereqCourseIds.filter((id) => id !== deletedId);
          }
        });
        const stripCourseFromReqSet = (obj) => {
          obj.requiredCourses = (obj.requiredCourses || []).filter((rc) => rc.courseId !== deletedId);
          (obj.abstractRequirements || []).forEach((r) => {
            r.assignedCourseIds = (r.assignedCourseIds || []).filter((id) => id !== deletedId);
          });
          (obj.choiceRequirements || []).forEach((pool) => {
            pool.optionCourseIds = (pool.optionCourseIds || []).filter((id) => id !== deletedId);
            pool.selectedCourseIds = (pool.selectedCourseIds || []).filter((id) => id !== deletedId);
          });
        };
        store.programs.forEach((p) => {
          stripCourseFromReqSet(p);
          (p.concentrations || []).forEach(stripCourseFromReqSet);
        });
        activeCourseId = store.courses[0].id;
        persist(store, true, container);
        render(container);
      };
    }

    container.querySelectorAll('[data-ctab]').forEach((b) => {
      b.onclick = () => {
        activeTab = b.dataset.ctab;
        writeLocalBackup(store);
        render(container);
      };
    });

    const body = container.querySelector('#crs-body');

    // ==================== 1. SYLLABUS, CREDITS & PREREQUISITES ====================
    if (activeTab === 'syllabus') {
      const otherCourses = store.courses.filter((c) => c.id !== course.id);

      const programBackLinks = [];
      const checkReqSetForCourse = (obj) => {
        const isFixedOrAbs =
          (obj.requiredCourses || []).some((rc) => rc.courseId === course.id) ||
          (obj.abstractRequirements || []).some((r) => (r.assignedCourseIds || []).includes(course.id));
        const isChoiceSelected = (obj.choiceRequirements || []).some((pool) =>
          (pool.selectedCourseIds || []).includes(course.id)
        );
        const isChoiceOption = (obj.choiceRequirements || []).some((pool) =>
          (pool.optionCourseIds || []).includes(course.id)
        );
        return { isFixedOrAbs, isChoiceSelected, isChoiceOption };
      };

      store.programs.forEach((p) => {
        const sh = checkReqSetForCourse(p);
        if (sh.isFixedOrAbs || sh.isChoiceSelected || sh.isChoiceOption) {
          const role = sh.isFixedOrAbs
            ? p.requiresConcentration ? 'Shared Core' : 'Required'
            : sh.isChoiceSelected
            ? 'Choice Selected'
            : 'Choice Option';
          programBackLinks.push({
            progId: p.id,
            concId: null,
            label: `${p.type}: ${p.title} (${role})`
          });
        }
        if (p.requiresConcentration && Array.isArray(p.concentrations)) {
          p.concentrations.forEach((conc) => {
            const ch = checkReqSetForCourse(conc);
            if (ch.isFixedOrAbs || ch.isChoiceSelected || ch.isChoiceOption) {
              const role = ch.isFixedOrAbs
                ? 'Required'
                : ch.isChoiceSelected
                ? 'Choice Selected'
                : 'Choice Option';
              programBackLinks.push({
                progId: p.id,
                concId: conc.id,
                label: `${p.type}: ${p.title} → ${conc.name} (${role})`
              });
            }
          });
        }
      });

      body.innerHTML = `
        <div class="card">
          <div style="display:grid;grid-template-columns:1.1fr 0.9fr 2fr 0.7fr 0.8fr;gap:10px;margin-bottom:12px;">
            <label>Department Prefix
              <select id="c-prefix-quick" style="width:100%;margin-top:3px;">
                ${SUBJECT_PREFIXES.map(
                  (sp) =>
                    `<option value="${sp.code}" ${parsedActive.prefix === sp.code ? 'selected' : ''}>${sp.code} — ${sp.label}</option>`
                ).join('')}
                ${
                  !knownCodes.has(parsedActive.prefix) && parsedActive.prefix
                    ? `<option value="${escapeAttr(parsedActive.prefix)}" selected>${escapeAttr(parsedActive.prefix)} — Custom</option>`
                    : ''
                }
              </select>
            </label>
            <label>Course Code
              <input id="c-code" value="${escapeAttr(course.code)}" style="width:100%;margin-top:3px;" />
            </label>
            <label>Course Title
              <input id="c-title" value="${escapeAttr(course.title)}" style="width:100%;margin-top:3px;" />
            </label>
            <label>Credits
              <input id="c-credits" type="number" step="0.5" min="0" max="24" value="${course.credits}" style="width:100%;margin-top:3px;" />
            </label>
            <label>Weeks
              <input id="c-weeks" type="number" min="1" max="52" value="${course.numWeeks}" style="width:100%;margin-top:3px;" />
            </label>
          </div>

          ${
            programBackLinks.length
              ? `<div class="row" style="margin-bottom:10px;gap:6px;flex-wrap:wrap;">
                  <span style="font-size:12px;color:var(--muted);">Assigned to Programs:</span>
                  ${programBackLinks
                    .map(
                      (bl) =>
                        `<button type="button" class="pill crs-jump-prog" data-prog="${bl.progId}" data-conc="${bl.concId || ''}" style="cursor:pointer;border-color:#0284c7;">🎓 ${escapeAttr(bl.label)}</button>`
                    )
                    .join('')}
                </div>`
              : ''
          }

          <div class="card" style="padding:12px;border-left:4px solid #38bdf8;margin-bottom:12px;">
            <h4 style="margin:0 0 8px 0;">Prerequisite Requirements</h4>
            <label style="display:block;font-size:12px;margin-bottom:8px;">
              Prerequisite Requirement Statement (Course codes, standing, or placement rules):
              <input id="c-prereq-text" value="${escapeAttr(course.prerequisites)}" style="width:100%;margin-top:4px;" placeholder="e.g., LIN 201 (Syntax I) and LIN 202 (Phonology I), or instructor permission" />
            </label>

            <div class="row" style="gap:8px;flex-wrap:wrap;">
              <select id="c-prereq-course-picker" style="min-width:260px;">
                ${
                  otherCourses.length
                    ? otherCourses
                        .map((oc) => `<option value="${oc.id}">${escapeAttr(oc.code)}: ${escapeAttr(oc.title)}</option>`)
                        .join('')
                    : '<option value="">No other courses created yet</option>'
                }
              </select>
              <button type="button" class="btn secondary" id="c-add-prereq-course" ${otherCourses.length ? '' : 'disabled'}>
                + Link Course as Prerequisite
              </button>
              <div class="row" style="gap:5px;flex-wrap:wrap;">
                ${course.prereqCourseIds
                  .map((pid) => {
                    const pc = store.courses.find((x) => x.id === pid);
                    if (!pc) return '';
                    return `<span class="pill">${escapeAttr(pc.code)}: ${escapeAttr(pc.title)} <button type="button" class="c-rem-prereq" data-pid="${pid}" style="background:none;border:none;color:inherit;font-weight:700;cursor:pointer;margin-left:4px;">×</button></span>`;
                  })
                  .join('')}
              </div>
            </div>
          </div>

          <label style="display:block;">Course Description & Syllabus Overview
            <textarea id="c-desc" rows="6" style="width:100%;margin-top:4px;">${course.description || ''}</textarea>
          </label>
        </div>
      `;

      body.querySelectorAll('.crs-jump-prog').forEach((btn) => {
        btn.onclick = () => {
          activeProgramId = btn.dataset.prog;
          const targetProg = store.programs.find((p) => p.id === activeProgramId);
          if (targetProg && btn.dataset.conc) {
            targetProg.selectedConcentrationId = btn.dataset.conc;
          }
          activeTab = 'programs';
          render(container);
        };
      });

      body.querySelector('#c-prefix-quick').onchange = (e) => {
        const newPrefix = e.target.value;
        const parsed = parseCourseCode(course.code);
        const numPart = parsed.numStr || '101';
        course.code = `${newPrefix} ${numPart}`;
        body.querySelector('#c-code').value = course.code;
        container.querySelector('#crs-top-code').value = course.code;
        updateDropdownOptionLabel();
        persist(store, true, container);
        render(container);
      };

      body.querySelector('#c-code').oninput = (e) => {
        course.code = e.target.value;
        container.querySelector('#crs-top-code').value = course.code;
        updateDropdownOptionLabel();
        persist(store, false, container);
      };
      body.querySelector('#c-title').oninput = (e) => {
        course.title = e.target.value;
        container.querySelector('#crs-top-title').value = course.title;
        updateDropdownOptionLabel();
        persist(store, false, container);
      };
      body.querySelector('#c-credits').oninput = (e) => {
        course.credits = Number(e.target.value) || 0;
        updateDropdownOptionLabel();
        persist(store, false, container);
      };
      body.querySelector('#c-weeks').onchange = (e) => {
        course.numWeeks = Number(e.target.value) || 15;
        syncWeeksLength(course);
        persist(store, true, container);
        render(container);
      };
      body.querySelector('#c-prereq-text').oninput = (e) => {
        course.prerequisites = e.target.value;
        persist(store, false, container);
      };
      body.querySelector('#c-add-prereq-course').onclick = () => {
        const pid = body.querySelector('#c-prereq-course-picker').value;
        if (!pid || course.prereqCourseIds.includes(pid)) return;
        course.prereqCourseIds.push(pid);
        const pc = store.courses.find((x) => x.id === pid);
        if (pc && (!course.prerequisites || course.prerequisites === 'None')) {
          course.prerequisites = `${pc.code} (${pc.title})`;
        } else if (pc && !course.prerequisites.includes(pc.code)) {
          course.prerequisites = `${course.prerequisites}; ${pc.code} (${pc.title})`;
        }
        persist(store, true, container);
        render(container);
      };
      body.querySelectorAll('.c-rem-prereq').forEach((btn) => {
        btn.onclick = () => {
          course.prereqCourseIds = course.prereqCourseIds.filter((id) => id !== btn.dataset.pid);
          persist(store, true, container);
          render(container);
        };
      });
      body.querySelector('#c-desc').oninput = (e) => {
        course.description = e.target.value;
        persist(store, false, container);
      };
    } else if (activeTab === 'weeks') {
      // ==================== 2. WEEKLY MODULES ====================
      syncWeeksLength(course);
      body.innerHTML = course.weeks
        .map(
          (w, idx) => `
        <div class="card">
          <div class="row" style="justify-content:space-between;margin-bottom:6px;">
            <strong>Week ${w.weekNum}</strong>
            <input class="wk-topic" data-i="${idx}" value="${escapeAttr(w.topic)}" style="flex:1;margin-left:10px;" />
          </div>
          <div class="grid-2">
            <label>Assigned Readings <textarea class="wk-read" data-i="${idx}" rows="2" style="width:100%;">${w.readings || ''}</textarea></label>
            <label>Activities / Problem Sets <textarea class="wk-act" data-i="${idx}" rows="2" style="width:100%;">${w.activities || ''}</textarea></label>
          </div>
        </div>`
        )
        .join('');

      body.querySelectorAll('.wk-topic').forEach((el) => (el.oninput = () => { course.weeks[Number(el.dataset.i)].topic = el.value; persist(store, false, container); }));
      body.querySelectorAll('.wk-read').forEach((el) => (el.oninput = () => { course.weeks[Number(el.dataset.i)].readings = el.value; persist(store, false, container); }));
      body.querySelectorAll('.wk-act').forEach((el) => (el.oninput = () => { course.weeks[Number(el.dataset.i)].activities = el.value; persist(store, false, container); }));
    } else if (activeTab === 'papers') {
      // ==================== 3. COURSE PAPERS & READINGS ====================
      const assignedIds = new Set(course.coursePapers.map((x) => x.paperId));
      const availablePapers = (store.papers || []).filter((p) => !assignedIds.has(p.id));

      body.innerHTML = `
        <div class="card" style="border-left:4px solid #38bdf8;">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;">
            <div>
              <h3 style="margin:0;">${escapeAttr(course.code)}: ${escapeAttr(course.title)} — Course Papers & Readings (${course.coursePapers.length})</h3>
              <div style="font-size:12px;color:var(--muted);">Assign papers from your Library or import new readings via the Find Papers tab.</div>
            </div>
            <button type="button" class="btn ghost" id="cp-goto-find">+ Find / Add New Paper</button>
          </div>

          <div class="row" style="margin-top:8px;padding-top:8px;border-top:1px solid var(--td-border);">
            <select id="cp-lib-picker" style="flex:1;min-width:250px;">
              ${
                availablePapers.length
                  ? availablePapers.map((p) => `<option value="${p.id}">${escapeAttr(p.title)} (${escapeAttr(p.authors || 'Unknown')})</option>`).join('')
                  : '<option value="">All Library papers are already assigned to this course</option>'
              }
            </select>
            <select id="cp-week-picker" style="width:125px;">
              ${course.weeks.map((w) => `<option value="${w.weekNum}">Week ${w.weekNum}</option>`).join('')}
            </select>
            <select id="cp-type-picker" style="width:175px;">
              <option value="Required Reading">Required Reading</option>
              <option value="Recommended Reading">Recommended Reading</option>
              <option value="Case Study / Data">Case Study / Data</option>
              <option value="Lecture Reference">Lecture Reference</option>
            </select>
            <button type="button" class="btn" id="cp-add-btn" ${availablePapers.length ? '' : 'disabled'}>+ Add Paper to Course</button>
          </div>
        </div>

        <div id="cp-list-host"></div>
      `;

      body.querySelector('#cp-goto-find').onclick = () => {
        activeTab = 'find';
        render(container);
      };

      body.querySelector('#cp-add-btn').onclick = () => {
        const pid = body.querySelector('#cp-lib-picker').value;
        if (!pid) return;
        course.coursePapers.unshift({
          paperId: pid,
          weekNum: Number(body.querySelector('#cp-week-picker').value) || 1,
          readingType: body.querySelector('#cp-type-picker').value,
          instructorNote: ''
        });
        persist(store, true, container);
        render(container);
      };

      const host = body.querySelector('#cp-list-host');
      if (!course.coursePapers.length) {
        host.innerHTML = `<div class="card" style="text-align:center;color:var(--muted);">No papers assigned to <strong>${escapeAttr(course.code)}</strong> yet.</div>`;
      } else {
        host.innerHTML = course.coursePapers
          .map((entry, idx) => {
            const p = (store.papers || []).find((x) => x.id === entry.paperId);
            if (!p) {
              return `<div class="card"><div class="row" style="justify-content:space-between;"><span>[Removed from Library]</span><button type="button" class="btn danger cp-rem" data-i="${idx}">Remove</button></div></div>`;
            }
            return `
              <div class="card" style="border-left:4px solid #0284c7;">
                <div class="row" style="justify-content:space-between;margin-bottom:4px;">
                  <div>
                    <strong style="font-size:14.5px;">${escapeAttr(p.title)}</strong>
                    <span class="pill">Week ${entry.weekNum || 1}</span>
                    <span class="pill">${escapeAttr(entry.readingType || 'Required Reading')}</span>
                  </div>
                  <div class="row">
                    <button type="button" class="btn secondary cp-open-pdf" data-pid="${p.id}">Open Scanned PDF & Quotes</button>
                    <button type="button" class="btn danger cp-rem" data-i="${idx}">Remove</button>
                  </div>
                </div>
                <div style="font-size:12px;color:var(--muted);margin-bottom:6px;">${escapeAttr(p.authors || 'Unknown Authors')} • ${escapeAttr(p.publication || '')}</div>
                <div class="grid-2" style="margin-top:8px;">
                  <label style="font-size:12px;">Assigned Week
                    <select class="cp-wk-sel" data-i="${idx}" style="width:100%;">
                      ${course.weeks.map((w) => `<option value="${w.weekNum}" ${Number(entry.weekNum) === w.weekNum ? 'selected' : ''}>Week ${w.weekNum}: ${escapeAttr(w.topic)}</option>`).join('')}
                    </select>
                  </label>
                  <label style="font-size:12px;">Reading Category
                    <select class="cp-tp-sel" data-i="${idx}" style="width:100%;">
                      ${['Required Reading', 'Recommended Reading', 'Case Study / Data', 'Lecture Reference']
                        .map((t) => `<option value="${t}" ${entry.readingType === t ? 'selected' : ''}>${t}</option>`)
                        .join('')}
                    </select>
                  </label>
                </div>
                <label style="display:block;font-size:12px;margin-top:6px;">Discussion Questions / Seminar Notes
                  <textarea class="cp-note-ta" data-i="${idx}" rows="2" style="width:100%;margin-top:3px;">${entry.instructorNote || ''}</textarea>
                </label>
              </div>`;
          })
          .join('');

        host.querySelectorAll('.cp-open-pdf').forEach((b) => (b.onclick = () => StudioPdfReader.openPaperModal(b.dataset.pid)));
        host.querySelectorAll('.cp-wk-sel').forEach((s) => (s.onchange = () => { course.coursePapers[Number(s.dataset.i)].weekNum = Number(s.value); persist(store, false, container); }));
        host.querySelectorAll('.cp-tp-sel').forEach((s) => (s.onchange = () => { course.coursePapers[Number(s.dataset.i)].readingType = s.value; persist(store, false, container); }));
        host.querySelectorAll('.cp-note-ta').forEach((ta) => (ta.oninput = () => { course.coursePapers[Number(ta.dataset.i)].instructorNote = ta.value; persist(store, false, container); }));
        host.querySelectorAll('.cp-rem').forEach((b) => (b.onclick = () => { course.coursePapers.splice(Number(b.dataset.i), 1); persist(store, true, container); render(container); }));
      }
    } else if (activeTab === 'videos') {
      // ==================== 4. COURSE VIDEOS & BUILT-IN IN-APP VIDEO PLAYER ====================
      if (!activeVideoId && course.videos.length) {
        activeVideoId = course.videos[0].id;
      }
      const currentVideo = course.videos.find((v) => v.id === activeVideoId) || course.videos[0] || null;
      const playable = currentVideo ? resolvePlayableVideo(currentVideo.url) : { type: 'none', src: '' };

      body.innerHTML = `
        <div class="card" style="border-left:4px solid #38bdf8;">
          <h3 style="margin:0 0 8px 0;">🎬 Course Lecture Videos & Media Player</h3>
          <div style="display:grid;grid-template-columns:1.5fr 2fr 0.9fr auto;gap:8px;align-items:end;">
            <label style="font-size:12px;">Video / Lecture Title *
              <input id="vid-new-title" placeholder="e.g., Lecture 3: Direct-Inverse Alignment" style="width:100%;margin-top:3px;" />
            </label>
            <label style="font-size:12px;">YouTube / Vimeo / Stream URL (or attach local video below)
              <input id="vid-new-url" placeholder="https://www.youtube.com/watch?v=..." style="width:100%;margin-top:3px;" />
            </label>
            <label style="font-size:12px;">Module / Week
              <select id="vid-new-week" style="width:100%;margin-top:3px;">
                ${course.weeks.map((w) => `<option value="${w.weekNum}">Week ${w.weekNum}</option>`).join('')}
              </select>
            </label>
            <button type="button" class="btn" id="vid-add-btn">+ Link Video</button>
          </div>
          <div class="row" style="margin-top:8px;">
            <label class="btn ghost" style="cursor:pointer;padding:5px 10px;font-size:12px;">
              📁 Attach Local Video File (MP4 / WEBM / MOV)
              <input type="file" id="vid-local-file" accept="video/*" style="display:none;" />
            </label>
            <span style="font-size:11.5px;color:var(--muted);">Linked YouTube, Vimeo, and local lecture videos play directly inside the embedded viewer below.</span>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1.65fr 1fr;gap:14px;align-items:start;">
          <div class="card">
            ${
              currentVideo
                ? `
              <div class="row" style="justify-content:space-between;margin-bottom:8px;">
                <div>
                  <strong style="font-size:15px;">${escapeAttr(currentVideo.title)}</strong>
                  <span class="pill">Week ${currentVideo.weekNum || 1}</span>
                </div>
                <a href="${escapeAttr(currentVideo.url)}" target="_blank" class="btn ghost" style="padding:4px 9px;font-size:11.5px;">Open External ↗</a>
              </div>

              <div style="aspect-ratio:16/9;width:100%;background:#000000;border-radius:6px;overflow:hidden;border:1px solid var(--card-border);margin-bottom:10px;">
                ${
                  playable.type === 'video'
                    ? `<video src="${escapeAttr(playable.src)}" controls style="width:100%;height:100%;background:#000;"></video>`
                    : `<iframe src="${escapeAttr(playable.src)}" style="width:100%;height:100%;border:none;" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen></iframe>`
                }
              </div>

              <div class="grid-2" style="margin-bottom:8px;">
                <label style="font-size:12px;">Edit Title
                  <input id="vid-ed-title" value="${escapeAttr(currentVideo.title)}" style="width:100%;margin-top:3px;" />
                </label>
                <label style="font-size:12px;">Edit Video URL
                  <input id="vid-ed-url" value="${escapeAttr(currentVideo.url)}" style="width:100%;margin-top:3px;" />
                </label>
              </div>
              <label style="display:block;font-size:12px;">Lecture Notes & Timestamped Study Guide
                <textarea id="vid-ed-notes" rows="4" style="width:100%;margin-top:4px;" placeholder="00:00 Introduction
12:45 Key typological examples...">${currentVideo.notes || ''}</textarea>
              </label>`
                : `<div style="padding:48px 20px;text-align:center;color:var(--muted);">
                    No video selected yet. Paste a YouTube/lecture URL or attach a local video file above to load it inside the built-in player.
                  </div>`
            }
          </div>

          <div class="card" style="max-height:70vh;overflow:auto;">
            <h4 style="margin:0 0 8px 0;">Course Video Playlist (${course.videos.length})</h4>
            ${
              course.videos.length
                ? course.videos
                    .map(
                      (v, idx) => `
                  <div class="card vid-item" data-vid="${v.id}"
                    style="padding:10px;margin-bottom:8px;cursor:pointer;border:${
                      currentVideo && v.id === currentVideo.id ? '2px solid #38bdf8' : '1px solid var(--card-border)'
                    };">
                    <div class="row" style="justify-content:space-between;margin-bottom:4px;">
                      <strong style="font-size:13px;">▶ ${escapeAttr(v.title)}</strong>
                      <span class="pill">Week ${v.weekNum || 1}</span>
                    </div>
                    <div style="font-size:11px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-bottom:6px;">${escapeAttr(v.url)}</div>
                    <div class="row" style="justify-content:space-between;">
                      <button type="button" class="btn ghost vid-play-btn" data-vid="${v.id}" style="padding:3px 9px;font-size:11px;">Load in Player</button>
                      <button type="button" class="btn danger vid-del-btn" data-i="${idx}" style="padding:3px 8px;font-size:11px;">Delete</button>
                    </div>
                  </div>`
                    )
                    .join('')
                : '<p style="font-size:12.5px;color:var(--muted);">Playlist is empty.</p>'
            }
          </div>
        </div>
      `;

      body.querySelector('#vid-add-btn').onclick = () => {
        const title = body.querySelector('#vid-new-title').value.trim();
        const url = body.querySelector('#vid-new-url').value.trim();
        if (!url) {
          body.querySelector('#vid-new-url').focus();
          return;
        }
        const nv = {
          id: `vid-${Date.now()}`,
          title: title || `Lecture Video ${course.videos.length + 1}`,
          url,
          weekNum: Number(body.querySelector('#vid-new-week').value) || 1,
          notes: ''
        };
        course.videos.unshift(nv);
        activeVideoId = nv.id;
        persist(store, true, container);
        render(container);
      };

      body.querySelector('#vid-local-file').onchange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        let videoUrl = URL.createObjectURL(file);
        if (window.typologyDesktop?.saveAttachment) {
          const buf = await file.arrayBuffer();
          const b64 = btoa(String.fromCharCode(...new Uint8Array(buf)));
          const saved = await window.typologyDesktop.saveAttachment({
            folder: 'course_videos',
            filename: file.name,
            base64: b64
          });
          if (saved?.ok && saved.url) videoUrl = saved.url;
        }
        const nv = {
          id: `vid-${Date.now()}`,
          title: body.querySelector('#vid-new-title').value.trim() || file.name,
          url: videoUrl,
          weekNum: Number(body.querySelector('#vid-new-week').value) || 1,
          notes: ''
        };
        course.videos.unshift(nv);
        activeVideoId = nv.id;
        persist(store, true, container);
        render(container);
      };

      if (currentVideo) {
        body.querySelector('#vid-ed-title').oninput = (e) => {
          currentVideo.title = e.target.value;
          persist(store, false, container);
        };
        body.querySelector('#vid-ed-url').onchange = (e) => {
          currentVideo.url = e.target.value.trim();
          persist(store, true, container);
          render(container);
        };
        body.querySelector('#vid-ed-notes').oninput = (e) => {
          currentVideo.notes = e.target.value;
          persist(store, false, container);
        };
      }

      body.querySelectorAll('.vid-play-btn').forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          activeVideoId = btn.dataset.vid;
          render(container);
        };
      });

      body.querySelectorAll('.vid-item').forEach((card) => {
        card.onclick = () => {
          activeVideoId = card.dataset.vid;
          render(container);
        };
      });

      body.querySelectorAll('.vid-del-btn').forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const idx = Number(btn.dataset.i);
          const removed = course.videos.splice(idx, 1)[0];
          if (removed && removed.id === activeVideoId) {
            activeVideoId = course.videos[0]?.id || null;
          }
          persist(store, true, container);
          render(container);
        };
      });
    } else if (activeTab === 'presentations') {
      // ==================== 5. PRESENTATIONS / SLIDES ====================
      StudioOffice.renderPowerPointEditor(body, course);
    } else if (activeTab === 'documents') {
      // ==================== 6. UNIFORM BIDIRECTIONAL DOCUMENTS TAB ====================
      StudioOffice.renderWordEditor(body, course, {
        workspaceLabel: `${course.code}: ${course.title}`,
        onBinderChanged: () => {
          const dTab = container.querySelector('[data-ctab="documents"]');
          if (dTab) dTab.textContent = `Documents (${course.documents.length})`;
          const tagPill = container.querySelector('#crs-btag-count');
          if (tagPill) tagPill.textContent = `🏷️ ${course.binder.tags.length} Tags`;
          persist(store, false, container);
        }
      });
    } else if (activeTab === 'spreadsheets') {
      StudioOffice.renderExcelEditor(body, course);
    } else if (activeTab === 'find') {
      StudioScholar.renderFindPapers(body);
    } else if (activeTab === 'programs') {
      // ==================== 7. MAJOR / MINOR / CERTIFICATION & CONCENTRATION CREATOR ====================
      renderProgramsStudio(body, container, store);
    }
  }

  // ==================== REUSABLE REQUIREMENTS WORKSPACE (FIXED + ABSTRACT + CHOICE POOLS) ====================
  function renderRequirementSet(host, targetObj, store, rootContainer, opts) {
    const {
      scope,
      accentColor,
      courseHeading,
      courseSubtext,
      abstractHeading,
      abstractSubtext,
      choiceHeading,
      choiceSubtext,
      defaultGroup
    } = opts;

    if (!Array.isArray(targetObj.requiredCourses)) targetObj.requiredCourses = [];
    if (!Array.isArray(targetObj.abstractRequirements)) targetObj.abstractRequirements = [];
    if (!Array.isArray(targetObj.choiceRequirements)) targetObj.choiceRequirements = [];

    const assignedReqIds = new Set(targetObj.requiredCourses.map((rc) => rc.courseId));
    const unassignedCourses = store.courses.filter((c) => !assignedReqIds.has(c.id));

    host.innerHTML = `
      <div class="grid-2" style="align-items:start;">
        <!-- LEFT: Specific Required Courses -->
        <div class="card">
          <h3 style="margin:0 0 6px 0;">${courseHeading} (${targetObj.requiredCourses.length})</h3>
          <div style="font-size:12px;color:var(--muted);margin-bottom:10px;">${courseSubtext}</div>

          <div style="display:grid;grid-template-columns:1.5fr 1fr auto;gap:6px;margin-bottom:12px;align-items:end;">
            <label style="font-size:12px;">Select Course
              <select id="${scope}-add-course-sel" style="width:100%;margin-top:3px;">
                ${
                  unassignedCourses.length
                    ? unassignedCourses
                        .map((c) => `<option value="${c.id}">${escapeAttr(formatCourseDropdownLabel(c))}</option>`)
                        .join('')
                    : '<option value="">All catalog courses already assigned here</option>'
                }
              </select>
            </label>
            <label style="font-size:12px;">Requirement Group
              <input id="${scope}-add-course-grp" value="${escapeAttr(defaultGroup)}" placeholder="Core / Methods / Capstone" style="width:100%;margin-top:3px;" />
            </label>
            <button type="button" class="btn" id="${scope}-add-course-btn" ${unassignedCourses.length ? '' : 'disabled'}>+ Assign</button>
          </div>

          <div>
            ${
              targetObj.requiredCourses.length
                ? targetObj.requiredCourses
                    .map((rc, idx) => {
                      const c = store.courses.find((x) => x.id === rc.courseId);
                      if (!c) return '';
                      const parsed = parseCourseCode(c.code);
                      return `
                        <div class="card" style="padding:9px 11px;margin-bottom:8px;border-left:3px solid ${accentColor};">
                          <div class="row" style="justify-content:space-between;align-items:center;gap:6px;">
                            <div>
                              <strong>${escapeAttr(c.code)}: ${escapeAttr(c.title)}</strong>
                              <div style="font-size:11.5px;color:var(--muted);margin-top:2px;">
                                <span class="pill">${escapeAttr(rc.group || defaultGroup)}</span>
                                <span class="pill">${c.credits} cr</span>
                                <span class="pill">${escapeAttr(parsed.prefix || 'N/A')}</span>
                              </div>
                            </div>
                            <div class="row" style="gap:5px;">
                              <button type="button" class="btn ghost ${scope}-open-crs" data-cid="${c.id}" style="padding:3px 8px;font-size:11px;">Open</button>
                              <button type="button" class="btn danger ${scope}-rem-req-crs" data-i="${idx}" style="padding:3px 8px;font-size:11px;">Remove</button>
                            </div>
                          </div>
                        </div>`;
                    })
                    .join('')
                : `<div style="padding:18px;text-align:center;color:var(--muted);font-size:12.5px;">No specific courses assigned yet.</div>`
            }
          </div>
        </div>

        <!-- RIGHT: Abstract Requirements Creator & Tracker -->
        <div class="card">
          <h3 style="margin:0 0 6px 0;">${abstractHeading} (${targetObj.abstractRequirements.length})</h3>
          <div style="font-size:12px;color:var(--muted);margin-bottom:10px;">${abstractSubtext}</div>

          <div class="card" style="padding:10px;background:rgba(56,189,248,0.06);border:1px solid var(--card-border);margin-bottom:12px;">
            <div style="display:grid;grid-template-columns:1.8fr 0.6fr 0.8fr;gap:8px;margin-bottom:8px;">
              <label style="font-size:12px;">Requirement Label (optional)
                <input id="${scope}-abs-label" placeholder="e.g., Upper-Division Sociology Electives" style="width:100%;margin-top:3px;" />
              </label>
              <label style="font-size:12px;">Amount
                <input id="${scope}-abs-count" type="number" min="1" max="60" value="3" style="width:100%;margin-top:3px;" />
              </label>
              <label style="font-size:12px;">Unit
                <select id="${scope}-abs-unit" style="width:100%;margin-top:3px;">
                  <option value="courses">Courses</option>
                  <option value="credits">Credits</option>
                </select>
              </label>
            </div>

            <div style="margin-bottom:8px;">
              <div style="font-size:12px;margin-bottom:4px;">Allowed Subject Prefixes <span style="color:var(--muted);">(leave all unchecked for Any Subject)</span>:</div>
              <div class="row" style="gap:8px;flex-wrap:wrap;">
                ${SUBJECT_PREFIXES.map(
                  (sp) => `
                  <label style="font-size:12px;display:inline-flex;align-items:center;gap:4px;cursor:pointer;">
                    <input type="checkbox" class="${scope}-abs-pfx-cb" value="${sp.code}" />
                    <strong>${sp.code}</strong> <span style="color:var(--muted);">(${sp.label.split(' / ')[0]})</span>
                  </label>`
                ).join('')}
              </div>
            </div>

            <div style="display:grid;grid-template-columns:1.2fr 0.9fr 0.9fr auto;gap:8px;align-items:end;">
              <label style="font-size:12px;">Level Preset
                <select id="${scope}-abs-level-preset" style="width:100%;margin-top:3px;">
                  <option value="ANY">Any Course Number</option>
                  <option value="100-299">100/200-Level (Lower Div)</option>
                  <option value="300-499">300/400-Level (Upper Div)</option>
                  <option value="300-9999">300+ Level</option>
                  <option value="400-9999">400+ Level</option>
                  <option value="500-9999">500+ Level (Graduate)</option>
                </select>
              </label>
              <label style="font-size:12px;">Min Number
                <input id="${scope}-abs-min-num" type="number" min="0" max="9999" placeholder="e.g. 300" style="width:100%;margin-top:3px;" />
              </label>
              <label style="font-size:12px;">Max Number
                <input id="${scope}-abs-max-num" type="number" min="0" max="9999" placeholder="e.g. 499" style="width:100%;margin-top:3px;" />
              </label>
              <button type="button" class="btn" id="${scope}-abs-add-btn">+ Add Rule</button>
            </div>
          </div>

          <div>
            ${
              targetObj.abstractRequirements.length
                ? targetObj.abstractRequirements
                    .map((rule, idx) => {
                      const prog = computeAbstractRuleProgress(rule, store);
                      const matchingCatalog = store.courses.filter((c) => courseMatchesAbstractRule(c, rule));
                      const unassignedMatching = matchingCatalog.filter((c) => !rule.assignedCourseIds.includes(c.id));

                      return `
                        <div class="card" style="padding:10px 12px;margin-bottom:10px;border-left:4px solid ${prog.satisfied ? '#22c55e' : '#f59e0b'};">
                          <div class="row" style="justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:4px;">
                            <div>
                              <strong>${escapeAttr(rule.label || summarizeAbstractRule(rule))}</strong>
                              <div style="font-size:11.5px;color:var(--muted);margin-top:2px;">
                                Rule: ${escapeAttr(summarizeAbstractRule(rule))} • ${matchingCatalog.length} catalog course(s) qualify
                              </div>
                            </div>
                            <div class="row" style="gap:6px;">
                              <span class="pill" style="border-color:${prog.satisfied ? '#22c55e' : '#f59e0b'};">
                                ${prog.current} / ${prog.target} ${rule.unit} ${prog.satisfied ? '✓' : ''}
                              </span>
                              <button type="button" class="btn danger ${scope}-abs-del-btn" data-i="${idx}" style="padding:3px 8px;font-size:11px;">Delete</button>
                            </div>
                          </div>

                          <div style="height:6px;width:100%;background:rgba(148,163,184,0.22);border-radius:999px;overflow:hidden;margin:6px 0 8px 0;">
                            <div style="height:100%;width:${prog.pct}%;background:${prog.satisfied ? '#22c55e' : accentColor};"></div>
                          </div>

                          <div class="row" style="gap:5px;flex-wrap:wrap;margin-bottom:8px;">
                            ${
                              prog.assignedCourses.length
                                ? prog.assignedCourses
                                    .map(
                                      (ac) =>
                                        `<span class="pill">${escapeAttr(ac.code)}: ${escapeAttr(ac.title)} (${ac.credits} cr) <button type="button" class="${scope}-abs-unassign-crs" data-i="${idx}" data-cid="${ac.id}" style="background:none;border:none;color:inherit;font-weight:700;cursor:pointer;margin-left:3px;">×</button></span>`
                                    )
                                    .join('')
                                : `<span style="font-size:11.5px;color:var(--muted);">No qualifying courses assigned to this slot yet.</span>`
                            }
                          </div>

                          <div class="row" style="gap:6px;">
                            <select class="${scope}-abs-assign-sel" data-i="${idx}" style="flex:1;min-width:200px;font-size:12px;">
                              ${
                                unassignedMatching.length
                                  ? unassignedMatching
                                      .map((mc) => `<option value="${mc.id}">${escapeAttr(formatCourseDropdownLabel(mc))}</option>`)
                                      .join('')
                                  : '<option value="">No additional matching courses in catalog</option>'
                              }
                            </select>
                            <button type="button" class="btn secondary ${scope}-abs-assign-btn" data-i="${idx}" ${unassignedMatching.length ? '' : 'disabled'} style="padding:4px 10px;font-size:12px;">
                              + Apply Course
                            </button>
                          </div>
                        </div>`;
                    })
                    .join('')
                : `<div style="padding:18px;text-align:center;color:var(--muted);font-size:12.5px;">No abstract requirements defined yet.</div>`
            }
          </div>
        </div>
      </div>

      <!-- FULL-WIDTH: Choice Pools ("Choose X from a Larger Curated Set of Courses") -->
      <div class="card" style="margin-top:12px;border-left:4px solid #14b8a6;">
        <h3 style="margin:0 0 4px 0;">${choiceHeading} (${targetObj.choiceRequirements.length})</h3>
        <div style="font-size:12px;color:var(--muted);margin-bottom:10px;">${choiceSubtext}</div>

        <!-- New Choice Pool Builder -->
        <div class="card" style="padding:10px;background:rgba(20,184,166,0.06);border:1px solid var(--card-border);margin-bottom:12px;">
          <div style="display:grid;grid-template-columns:2fr 0.7fr 0.8fr auto;gap:8px;align-items:end;margin-bottom:8px;">
            <label style="font-size:12px;">Choice Group Title (optional — auto-fills if blank)
              <input id="${scope}-ch-label" placeholder="e.g., Methods Menu (Choose 2 of 5)" style="width:100%;margin-top:3px;" />
            </label>
            <label style="font-size:12px;">Min Required
              <input id="${scope}-ch-count" type="number" min="1" max="60" value="2" style="width:100%;margin-top:3px;" />
            </label>
            <label style="font-size:12px;">Unit
              <select id="${scope}-ch-unit" style="width:100%;margin-top:3px;">
                <option value="courses">Courses</option>
                <option value="credits">Credits</option>
              </select>
            </label>
            <button type="button" class="btn" id="${scope}-ch-add-btn">+ Create Choice Pool</button>
          </div>

          <div style="font-size:12px;margin-bottom:4px;">
            Select Eligible Course Options for this Pool <span style="color:var(--muted);">(check more courses than the minimum so students have options to choose from; you can also add more later)</span>:
          </div>
          <div style="max-height:135px;overflow:auto;padding:8px;border-radius:6px;border:1px solid var(--card-border);display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:6px;">
            ${store.courses
              .map(
                (c) => `
              <label style="font-size:12px;display:flex;align-items:center;gap:6px;cursor:pointer;">
                <input type="checkbox" class="${scope}-ch-opt-cb" value="${c.id}" />
                <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${escapeAttr(formatCourseDropdownLabel(c))}">
                  <strong>${escapeAttr(c.code)}</strong>: ${escapeAttr(c.title)} <span style="color:var(--muted);">(${c.credits} cr)</span>
                </span>
              </label>`
              )
              .join('')}
          </div>
        </div>

        <!-- Existing Choice Pools -->
        <div>
          ${
            targetObj.choiceRequirements.length
              ? targetObj.choiceRequirements
                  .map((pool, idx) => {
                    const prog = computeChoicePoolProgress(pool, store);
                    const selectedSet = new Set(pool.selectedCourseIds || []);
                    const optSet = new Set(pool.optionCourseIds || []);
                    const addableCourses = store.courses.filter((c) => !optSet.has(c.id));

                    return `
                      <div class="card" style="padding:11px 13px;margin-bottom:10px;border-left:4px solid ${prog.satisfied ? '#22c55e' : '#14b8a6'};">
                        <div class="row" style="justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:4px;flex-wrap:wrap;">
                          <div>
                            <strong style="font-size:14px;">🎯 ${escapeAttr(pool.label || summarizeChoicePool(pool))}</strong>
                            <div style="font-size:11.5px;color:var(--muted);margin-top:2px;">
                              Minimum: <strong>${pool.count} ${pool.unit}</strong> •
                              <strong>${prog.optionCourses.length}</strong> listed course option${prog.optionCourses.length === 1 ? '' : 's'} available
                              ${
                                prog.underPopulated
                                  ? ` <span style="color:#f59e0b;">(Add more options below to exceed the bare minimum)</span>`
                                  : ''
                              }
                            </div>
                          </div>
                          <div class="row" style="gap:6px;align-items:center;">
                            <label style="font-size:11.5px;display:inline-flex;align-items:center;gap:4px;">Min:
                              <input type="number" min="1" max="60" value="${pool.count}" class="${scope}-ch-edit-min" data-i="${idx}" style="width:52px;padding:2px 5px;font-size:12px;" />
                            </label>
                            <span class="pill" style="border-color:${prog.satisfied ? '#22c55e' : '#14b8a6'};">
                              ${prog.current} / ${prog.target} ${pool.unit} ${prog.satisfied ? '✓' : ''}
                            </span>
                            <button type="button" class="btn danger ${scope}-ch-del-btn" data-i="${idx}" style="padding:3px 8px;font-size:11px;">Delete Pool</button>
                          </div>
                        </div>

                        <div style="height:6px;width:100%;background:rgba(148,163,184,0.22);border-radius:999px;overflow:hidden;margin:6px 0 9px 0;">
                          <div style="height:100%;width:${prog.pct}%;background:${prog.satisfied ? '#22c55e' : '#14b8a6'};"></div>
                        </div>

                        <!-- Clickable Option Pills (Toggle to Fulfill) -->
                        <div style="font-size:11.5px;color:var(--muted);margin-bottom:5px;">
                          Click any listed option to select/unselect it toward fulfilling this requirement:
                        </div>
                        <div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:9px;">
                          ${
                            prog.optionCourses.length
                              ? prog.optionCourses
                                  .map((oc) => {
                                    const isChosen = selectedSet.has(oc.id);
                                    return `
                                      <span class="pill" style="display:inline-flex;align-items:center;gap:6px;padding:4px 9px;border-color:${
                                        isChosen ? '#22c55e' : 'var(--card-border)'
                                      };background:${isChosen ? 'rgba(34,197,94,0.14)' : 'transparent'};">
                                        <button type="button" class="${scope}-ch-toggle-opt" data-i="${idx}" data-cid="${oc.id}"
                                          style="background:none;border:none;color:inherit;cursor:pointer;padding:0;font-size:12px;font-weight:${isChosen ? '700' : '500'};">
                                          ${isChosen ? '☑' : '☐'} ${escapeAttr(oc.code)}: ${escapeAttr(oc.title)} (${oc.credits} cr)
                                        </button>
                                        <button type="button" class="${scope}-ch-rem-opt" data-i="${idx}" data-cid="${oc.id}" title="Remove from option pool"
                                          style="background:none;border:none;color:inherit;opacity:0.75;font-weight:700;cursor:pointer;padding:0 2px;">×</button>
                                      </span>`;
                                  })
                                  .join('')
                              : `<span style="font-size:12px;color:var(--muted);">No options listed in this pool yet. Add courses below.</span>`
                          }
                        </div>

                        <!-- Add More Option Courses to This Pool -->
                        <div class="row" style="gap:6px;">
                          <select class="${scope}-ch-add-opt-sel" data-i="${idx}" style="flex:1;min-width:220px;font-size:12px;">
                            ${
                              addableCourses.length
                                ? addableCourses
                                    .map((c) => `<option value="${c.id}">${escapeAttr(formatCourseDropdownLabel(c))}</option>`)
                                    .join('')
                                : '<option value="">All catalog courses are already in this option pool</option>'
                            }
                          </select>
                          <button type="button" class="btn secondary ${scope}-ch-add-opt-btn" data-i="${idx}" ${addableCourses.length ? '' : 'disabled'} style="padding:4px 10px;font-size:12px;">
                            + Add Option to Pool
                          </button>
                        </div>
                      </div>`;
                  })
                  .join('')
              : `<div style="padding:14px;text-align:center;color:var(--muted);font-size:12.5px;">No choice pools created yet. Use the builder above to list a set of courses and require a smaller minimum from it.</div>`
          }
        </div>
      </div>
    `;

    // ---- Wire Specific Required Courses ----
    host.querySelector(`#${scope}-add-course-btn`).onclick = () => {
      const cid = host.querySelector(`#${scope}-add-course-sel`).value;
      if (!cid || targetObj.requiredCourses.some((rc) => rc.courseId === cid)) return;
      const grp = host.querySelector(`#${scope}-add-course-grp`).value.trim() || defaultGroup;
      targetObj.requiredCourses.push({ courseId: cid, group: grp });
      persist(store, true, rootContainer);
      render(rootContainer);
    };

    host.querySelectorAll(`.${scope}-open-crs`).forEach((btn) => {
      btn.onclick = () => {
        activeCourseId = btn.dataset.cid;
        activeTab = 'syllabus';
        render(rootContainer);
      };
    });

    host.querySelectorAll(`.${scope}-rem-req-crs`).forEach((btn) => {
      btn.onclick = () => {
        targetObj.requiredCourses.splice(Number(btn.dataset.i), 1);
        persist(store, true, rootContainer);
        render(rootContainer);
      };
    });

    // ---- Wire Abstract Requirements ----
    host.querySelector(`#${scope}-abs-level-preset`).onchange = (e) => {
      const val = e.target.value;
      const minEl = host.querySelector(`#${scope}-abs-min-num`);
      const maxEl = host.querySelector(`#${scope}-abs-max-num`);
      if (val === 'ANY') {
        minEl.value = '';
        maxEl.value = '';
      } else {
        const [mn, mx] = val.split('-');
        minEl.value = mn;
        maxEl.value = mx === '9999' ? '' : mx;
      }
    };

    host.querySelector(`#${scope}-abs-add-btn`).onclick = () => {
      const prefixes = [...host.querySelectorAll(`.${scope}-abs-pfx-cb:checked`)].map((cb) => cb.value);
      const count = Math.max(1, Number(host.querySelector(`#${scope}-abs-count`).value) || 1);
      const unit = host.querySelector(`#${scope}-abs-unit`).value;
      const minVal = host.querySelector(`#${scope}-abs-min-num`).value.trim();
      const maxVal = host.querySelector(`#${scope}-abs-max-num`).value.trim();

      const newRule = {
        id: `req-${Date.now()}`,
        label: host.querySelector(`#${scope}-abs-label`).value.trim(),
        count,
        unit,
        prefixes,
        minNumber: minVal === '' ? null : Number(minVal),
        maxNumber: maxVal === '' ? null : Number(maxVal),
        assignedCourseIds: []
      };
      if (!newRule.label) {
        newRule.label = summarizeAbstractRule(newRule);
      }

      targetObj.abstractRequirements.push(newRule);
      persist(store, true, rootContainer);
      render(rootContainer);
    };

    host.querySelectorAll(`.${scope}-abs-assign-btn`).forEach((btn) => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.i);
        const sel = host.querySelector(`.${scope}-abs-assign-sel[data-i="${idx}"]`);
        const cid = sel?.value;
        if (!cid) return;
        const rule = targetObj.abstractRequirements[idx];
        if (!rule.assignedCourseIds.includes(cid)) {
          rule.assignedCourseIds.push(cid);
          persist(store, true, rootContainer);
          render(rootContainer);
        }
      };
    });

    host.querySelectorAll(`.${scope}-abs-unassign-crs`).forEach((btn) => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.i);
        const cid = btn.dataset.cid;
        const rule = targetObj.abstractRequirements[idx];
        rule.assignedCourseIds = rule.assignedCourseIds.filter((id) => id !== cid);
        persist(store, true, rootContainer);
        render(rootContainer);
      };
    });

    host.querySelectorAll(`.${scope}-abs-del-btn`).forEach((btn) => {
      btn.onclick = () => {
        targetObj.abstractRequirements.splice(Number(btn.dataset.i), 1);
        persist(store, true, rootContainer);
        render(rootContainer);
      };
    });

    // ---- Wire Choice Pools ("Choose X from Listed Options") ----
    host.querySelector(`#${scope}-ch-add-btn`).onclick = () => {
      const optionCourseIds = [...host.querySelectorAll(`.${scope}-ch-opt-cb:checked`)].map((cb) => cb.value);
      const count = Math.max(1, Number(host.querySelector(`#${scope}-ch-count`).value) || 1);
      const unit = host.querySelector(`#${scope}-ch-unit`).value;
      const customLabel = host.querySelector(`#${scope}-ch-label`).value.trim();

      const newPool = ensureChoicePoolShape({
        id: `choice-${Date.now()}`,
        label: customLabel,
        count,
        unit,
        optionCourseIds,
        selectedCourseIds: []
      });
      if (!customLabel) {
        newPool.label = summarizeChoicePool(newPool);
      }

      targetObj.choiceRequirements.push(newPool);
      persist(store, true, rootContainer);
      render(rootContainer);
    };

    host.querySelectorAll(`.${scope}-ch-toggle-opt`).forEach((btn) => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.i);
        const cid = btn.dataset.cid;
        const pool = targetObj.choiceRequirements[idx];
        if (!pool) return;
        if (pool.selectedCourseIds.includes(cid)) {
          pool.selectedCourseIds = pool.selectedCourseIds.filter((id) => id !== cid);
        } else {
          pool.selectedCourseIds.push(cid);
        }
        persist(store, true, rootContainer);
        render(rootContainer);
      };
    });

    host.querySelectorAll(`.${scope}-ch-rem-opt`).forEach((btn) => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.i);
        const cid = btn.dataset.cid;
        const pool = targetObj.choiceRequirements[idx];
        if (!pool) return;
        pool.optionCourseIds = pool.optionCourseIds.filter((id) => id !== cid);
        pool.selectedCourseIds = pool.selectedCourseIds.filter((id) => id !== cid);
        persist(store, true, rootContainer);
        render(rootContainer);
      };
    });

    host.querySelectorAll(`.${scope}-ch-add-opt-btn`).forEach((btn) => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.i);
        const sel = host.querySelector(`.${scope}-ch-add-opt-sel[data-i="${idx}"]`);
        const cid = sel?.value;
        if (!cid) return;
        const pool = targetObj.choiceRequirements[idx];
        if (!pool.optionCourseIds.includes(cid)) {
          pool.optionCourseIds.push(cid);
          persist(store, true, rootContainer);
          render(rootContainer);
        }
      };
    });

    host.querySelectorAll(`.${scope}-ch-edit-min`).forEach((inp) => {
      inp.onchange = () => {
        const idx = Number(inp.dataset.i);
        const pool = targetObj.choiceRequirements[idx];
        if (!pool) return;
        pool.count = Math.max(1, Number(inp.value) || 1);
        persist(store, true, rootContainer);
        render(rootContainer);
      };
    });

    host.querySelectorAll(`.${scope}-ch-del-btn`).forEach((btn) => {
      btn.onclick = () => {
        targetObj.choiceRequirements.splice(Number(btn.dataset.i), 1);
        persist(store, true, rootContainer);
        render(rootContainer);
      };
    });
  }

  // ==================== MAJOR / MINOR / CERTIFICATION & CONCENTRATIONS STUDIO ====================
  function renderProgramsStudio(body, rootContainer, store) {
    if (!Array.isArray(store.programs)) store.programs = [];
    if (activeProgramId && !store.programs.some((p) => p.id === activeProgramId)) {
      activeProgramId = store.programs[0]?.id || null;
    }
    if (!activeProgramId && store.programs.length) {
      activeProgramId = store.programs[0].id;
    }
    const program = activeProgramId
      ? ensureProgramShape(store.programs.find((p) => p.id === activeProgramId))
      : null;

    const createProgram = (type) => {
      const np = ensureProgramShape({
        id: `prog-${Date.now()}`,
        type,
        title: `New ${type}`,
        departmentPrefix: filterPrefix !== 'ALL' ? filterPrefix : 'LIN',
        targetCredits: type === 'Major' ? 36 : type === 'Minor' ? 18 : 12,
        description: '',
        requiredCourses: [],
        abstractRequirements: [],
        choiceRequirements: [],
        requiresConcentration: false,
        concentrations: [],
        selectedConcentrationId: null
      });
      store.programs.unshift(np);
      activeProgramId = np.id;
      persist(store, true, rootContainer);
      render(rootContainer);
    };

    if (!program) {
      body.innerHTML = `
        <div class="card" style="text-align:center;padding:32px 20px;border-left:4px solid #38bdf8;">
          <h3 style="margin-top:0;">🎓 Major, Minor & Certification Creator</h3>
          <p style="color:var(--muted);max-width:660px;margin:0 auto 16px auto;">
            Design degree tracks, minors, and certificates with shared core requirements, customizable
            <strong>concentration splits</strong>, <strong>abstract rules</strong> (e.g., <em>"3 HIS classes"</em> or <em>"2 courses at 300/400-level"</em>),
            and <strong>choice pools</strong> (e.g., <em>"Choose 2 from 6 listed courses"</em>).
          </p>
          <div class="row" style="justify-content:center;gap:10px;">
            <button type="button" class="btn" id="prg-empty-major">+ Create Major</button>
            <button type="button" class="btn secondary" id="prg-empty-minor">+ Create Minor</button>
            <button type="button" class="btn ghost" id="prg-empty-cert">+ Create Certification</button>
          </div>
        </div>
      `;
      body.querySelector('#prg-empty-major').onclick = () => createProgram('Major');
      body.querySelector('#prg-empty-minor').onclick = () => createProgram('Minor');
      body.querySelector('#prg-empty-cert').onclick = () => createProgram('Certification');
      return;
    }

    let activeConc = null;
    if (program.requiresConcentration) {
      if (!program.concentrations.length) {
        program.concentrations.push(
          ensureConcentrationShape({
            id: `conc-${Date.now()}`,
            name: 'Concentration A',
            description: '',
            targetCredits: 15,
            requiredCourses: [],
            abstractRequirements: [],
            choiceRequirements: []
          })
        );
      }
      if (!program.selectedConcentrationId || !program.concentrations.some((c) => c.id === program.selectedConcentrationId)) {
        program.selectedConcentrationId = program.concentrations[0].id;
      }
      activeConc = ensureConcentrationShape(
        program.concentrations.find((c) => c.id === program.selectedConcentrationId)
      );
    }

    const creditSummary = computeProgramCredits(program, store, activeConc);
    const creditPct = program.targetCredits > 0
      ? Math.min(100, Math.round((creditSummary.totalCredits / program.targetCredits) * 100))
      : 100;

    const countRules = (obj) => {
      const absMet = (obj.abstractRequirements || []).filter((r) => computeAbstractRuleProgress(r, store).satisfied).length;
      const absTot = (obj.abstractRequirements || []).length;
      const chMet = (obj.choiceRequirements || []).filter((p) => computeChoicePoolProgress(p, store).satisfied).length;
      const chTot = (obj.choiceRequirements || []).length;
      return { absMet, absTot, chMet, chTot };
    };
    const shStats = countRules(program);
    const cnStats = activeConc ? countRules(activeConc) : { absMet: 0, absTot: 0, chMet: 0, chTot: 0 };

    body.innerHTML = `
      <!-- Program Selector & Metadata Card -->
      <div class="card" style="border-left:4px solid #0284c7;">
        <div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
          <div class="row" style="gap:8px;flex-wrap:wrap;">
            <select id="prg-sel" style="min-width:260px;font-weight:700;">
              ${store.programs
                .map((p) => {
                  ensureProgramShape(p);
                  return `<option value="${p.id}" ${p.id === program.id ? 'selected' : ''}>[${p.type}] ${escapeAttr(p.title)}${p.requiresConcentration ? ` (${p.concentrations.length} tracks)` : ''}</option>`;
                })
                .join('')}
            </select>
            <button type="button" class="btn" id="prg-new-major">+ Major</button>
            <button type="button" class="btn secondary" id="prg-new-minor">+ Minor</button>
            <button type="button" class="btn ghost" id="prg-new-cert">+ Certification</button>
          </div>
          <div class="row" style="gap:6px;flex-wrap:wrap;">
            <span class="pill" style="border-color:#0284c7;">${program.type}</span>
            <span class="pill">${creditSummary.totalCredits} / ${program.targetCredits} Total Credits (${creditPct}%)</span>
            ${
              program.requiresConcentration && activeConc
                ? `<span class="pill" style="border-color:#a855f7;">Core: ${creditSummary.sharedCredits} cr + ${escapeAttr(activeConc.name)}: ${creditSummary.concentrationCredits} cr</span>`
                : `<span class="pill">${program.requiredCourses.length} Core Courses</span>`
            }
            <span class="pill">${shStats.absMet + cnStats.absMet}/${shStats.absTot + cnStats.absTot} Abstract</span>
            <span class="pill" style="border-color:#14b8a6;">${shStats.chMet + cnStats.chMet}/${shStats.chTot + cnStats.chTot} Choice Pools</span>
            <button type="button" class="btn danger" id="prg-del">Delete Program</button>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 2fr 1.2fr 0.8fr;gap:10px;margin-bottom:10px;">
          <label style="font-size:12px;">Credential Type
            <select id="prg-type" style="width:100%;margin-top:3px;">
              ${['Major', 'Minor', 'Certification']
                .map((t) => `<option value="${t}" ${program.type === t ? 'selected' : ''}>${t}</option>`)
                .join('')}
            </select>
          </label>
          <label style="font-size:12px;">Program Name
            <input id="prg-title" value="${escapeAttr(program.title)}" style="width:100%;margin-top:3px;" placeholder="e.g., B.A. in Linguistics" />
          </label>
          <label style="font-size:12px;">Primary Department
            <select id="prg-dept" style="width:100%;margin-top:3px;">
              <option value="INTERDISCIPLINARY" ${program.departmentPrefix === 'INTERDISCIPLINARY' ? 'selected' : ''}>Interdisciplinary</option>
              ${SUBJECT_PREFIXES.map(
                (sp) =>
                  `<option value="${sp.code}" ${program.departmentPrefix === sp.code ? 'selected' : ''}>${sp.code} — ${sp.label}</option>`
              ).join('')}
            </select>
          </label>
          <label style="font-size:12px;">Target Credits
            <input id="prg-credits" type="number" min="0" max="200" step="1" value="${program.targetCredits}" style="width:100%;margin-top:3px;" />
          </label>
        </div>

        <label style="display:block;font-size:12px;margin-bottom:10px;">Program Overview & Graduation / Advising Notes
          <textarea id="prg-desc" rows="2" style="width:100%;margin-top:3px;" placeholder="Degree objectives, capstone requirements, GPA minimums...">${program.description || ''}</textarea>
        </label>

        <!-- Concentration Split Toggle -->
        <div class="row" style="justify-content:space-between;align-items:center;padding:8px 10px;border-radius:6px;background:rgba(168,85,247,0.08);border:1px solid rgba(168,85,247,0.3);margin-bottom:10px;">
          <label style="display:inline-flex;align-items:center;gap:8px;cursor:pointer;font-size:13px;">
            <input type="checkbox" id="prg-req-conc" ${program.requiresConcentration ? 'checked' : ''} />
            <strong>🔀 Requires Concentration (Split into Customizable Tracks)</strong>
          </label>
          <span style="font-size:11.5px;color:var(--muted);">
            ${
              program.requiresConcentration
                ? `Active: Shared Core splits into ${program.concentrations.length} concentration track(s) below.`
                : 'Enable to split this program into separate concentrations, each with its own required courses, abstract rules & choice pools.'
            }
          </span>
        </div>

        <!-- Overall Credit Progress Bar -->
        <div style="height:8px;width:100%;background:rgba(148,163,184,0.22);border-radius:999px;overflow:hidden;">
          <div style="height:100%;width:${creditPct}%;background:${creditPct >= 100 ? '#22c55e' : '#38bdf8'};transition:width 0.2s;"></div>
        </div>
      </div>

      <!-- SECTION A: Shared / Core Requirements -->
      ${
        program.requiresConcentration
          ? `<div class="row" style="margin:12px 0 6px 0;justify-content:space-between;">
               <strong style="font-size:14px;">🏛️ 1. Shared ${program.type} Core Requirements (Common to All Concentrations)</strong>
               <span class="pill">Shared Core: ${creditSummary.sharedCredits} Credits</span>
             </div>`
          : ''
      }
      <div id="prg-shared-reqs-host"></div>

      <!-- SECTION B: Concentration Split Workspace -->
      ${
        program.requiresConcentration && activeConc
          ? `
          <div class="card" style="margin-top:14px;border-left:4px solid #a855f7;">
            <div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
              <div>
                <h3 style="margin:0;">🔀 2. Concentration Tracks (${program.concentrations.length})</h3>
                <div style="font-size:12px;color:var(--muted);">
                  The ${program.type.toLowerCase()} branches here. Select a concentration to customize its dedicated required courses, abstract rules, and choice pools.
                </div>
              </div>
              <div class="row" style="gap:6px;">
                <button type="button" class="btn" id="conc-add-btn">+ Add Concentration</button>
                <button type="button" class="btn secondary" id="conc-dup-btn">Duplicate Track</button>
                ${
                  program.concentrations.length > 1
                    ? `<button type="button" class="btn danger" id="conc-del-btn">Delete Track</button>`
                    : ''
                }
              </div>
            </div>

            <div class="row" style="gap:8px;flex-wrap:wrap;margin-bottom:12px;padding-bottom:10px;border-bottom:1px solid var(--td-border);">
              ${program.concentrations
                .map((c) => {
                  const cIds = collectRequirementSetCourseIds(c);
                  const cCredits = sumCreditsForCourseIds(cIds, store);
                  const isSel = c.id === activeConc.id;
                  return `
                    <button type="button" class="btn ${isSel ? '' : 'ghost'} conc-tab-btn" data-cid="${c.id}"
                      style="border:${isSel ? '2px solid #a855f7' : '1px solid var(--card-border)'};padding:6px 12px;">
                      🌿 ${escapeAttr(c.name)}
                      <span class="pill" style="margin-left:6px;font-size:10.5px;">${cCredits}/${c.targetCredits} cr</span>
                    </button>`;
                })
                .join('')}
            </div>

            <div style="display:grid;grid-template-columns:2fr 0.8fr;gap:10px;margin-bottom:10px;">
              <label style="font-size:12px;">Concentration Name
                <input id="conc-name" value="${escapeAttr(activeConc.name)}" style="width:100%;margin-top:3px;font-weight:700;" placeholder="e.g., Computational Linguistics" />
              </label>
              <label style="font-size:12px;">Track Target Credits
                <input id="conc-credits" type="number" min="0" max="120" value="${activeConc.targetCredits}" style="width:100%;margin-top:3px;" />
              </label>
            </div>
            <label style="display:block;font-size:12px;margin-bottom:10px;">Concentration Description / Specialization Notes
              <textarea id="conc-desc" rows="2" style="width:100%;margin-top:3px;" placeholder="Focus areas, capstone or lab expectations for this concentration...">${activeConc.description || ''}</textarea>
            </label>

            <div id="prg-conc-reqs-host"></div>
          </div>`
          : ''
      }
    `;

    // Render Shared Requirements Workspace
    renderRequirementSet(body.querySelector('#prg-shared-reqs-host'), program, store, rootContainer, {
      scope: 'shared',
      accentColor: '#38bdf8',
      courseHeading: program.requiresConcentration ? '📋 Shared Core Courses' : '📋 Required Courses',
      courseSubtext: program.requiresConcentration
        ? `Courses required across every concentration in this ${program.type.toLowerCase()}.`
        : `Assign specific courses from your catalog to this ${program.type.toLowerCase()}.`,
      abstractHeading: program.requiresConcentration ? '🧩 Shared Abstract Requirements' : '🧩 Abstract Requirements',
      abstractSubtext: 'Create flexible prefix/level rules like "3 HIS classes" or "2 courses at 300/400-level".',
      choiceHeading: program.requiresConcentration
        ? '🎯 Shared Choice Pools ("Choose X from Listed Options")'
        : '🎯 Course Choice Pools ("Choose X from Listed Options")',
      choiceSubtext: 'List a curated set of courses with more options than the minimum required (e.g., "Choose 2 of these 6 courses").',
      defaultGroup: 'Core Requirement'
    });

    // Render Active Concentration Requirements Workspace
    if (program.requiresConcentration && activeConc) {
      renderRequirementSet(body.querySelector('#prg-conc-reqs-host'), activeConc, store, rootContainer, {
        scope: 'conc',
        accentColor: '#a855f7',
        courseHeading: `🌿 ${escapeAttr(activeConc.name)} — Required Courses`,
        courseSubtext: `Specific courses required only for students in the "${escapeAttr(activeConc.name)}" concentration.`,
        abstractHeading: `🧩 ${escapeAttr(activeConc.name)} — Abstract Requirements`,
        abstractSubtext: `Flexible prefix/level rules specific to the "${escapeAttr(activeConc.name)}" concentration.`,
        choiceHeading: `🎯 ${escapeAttr(activeConc.name)} — Choice Pools ("Choose X from Listed Options")`,
        choiceSubtext: `Curated option menus specific to the "${escapeAttr(activeConc.name)}" concentration.`,
        defaultGroup: `${activeConc.name} Track`
      });

      body.querySelectorAll('.conc-tab-btn').forEach((btn) => {
        btn.onclick = () => {
          program.selectedConcentrationId = btn.dataset.cid;
          persist(store, false, rootContainer);
          render(rootContainer);
        };
      });

      body.querySelector('#conc-add-btn').onclick = () => {
        const nextNum = program.concentrations.length + 1;
        const nc = ensureConcentrationShape({
          id: `conc-${Date.now()}`,
          name: `Concentration ${nextNum}`,
          description: '',
          targetCredits: 15,
          requiredCourses: [],
          abstractRequirements: [],
          choiceRequirements: []
        });
        program.concentrations.push(nc);
        program.selectedConcentrationId = nc.id;
        persist(store, true, rootContainer);
        render(rootContainer);
      };

      body.querySelector('#conc-dup-btn').onclick = () => {
        const copy = JSON.parse(JSON.stringify(activeConc));
        copy.id = `conc-${Date.now()}`;
        copy.name = `${activeConc.name} (Copy)`;
        copy.abstractRequirements = (copy.abstractRequirements || []).map((r, i) => ({
          ...r,
          id: `req-${Date.now()}-${i}`
        }));
        copy.choiceRequirements = (copy.choiceRequirements || []).map((p, i) => ({
          ...p,
          id: `choice-${Date.now()}-${i}`
        }));
        program.concentrations.push(ensureConcentrationShape(copy));
        program.selectedConcentrationId = copy.id;
        persist(store, true, rootContainer);
        render(rootContainer);
      };

      const delConcBtn = body.querySelector('#conc-del-btn');
      if (delConcBtn) {
        delConcBtn.onclick = () => {
          program.concentrations = program.concentrations.filter((c) => c.id !== activeConc.id);
          program.selectedConcentrationId = program.concentrations[0]?.id || null;
          persist(store, true, rootContainer);
          render(rootContainer);
        };
      }

      body.querySelector('#conc-name').oninput = (e) => {
        activeConc.name = e.target.value;
        const tabBtn = body.querySelector(`.conc-tab-btn[data-cid="${activeConc.id}"]`);
        if (tabBtn) {
          const pill = tabBtn.querySelector('.pill');
          tabBtn.childNodes[0].nodeValue = `🌿 ${activeConc.name} `;
          if (pill) tabBtn.appendChild(pill);
        }
        persist(store, false, rootContainer);
      };

      body.querySelector('#conc-credits').oninput = (e) => {
        activeConc.targetCredits = Number(e.target.value) || 0;
        persist(store, false, rootContainer);
      };

      body.querySelector('#conc-desc').oninput = (e) => {
        activeConc.description = e.target.value;
        persist(store, false, rootContainer);
      };
    }

    // Program bar & metadata events
    body.querySelector('#prg-sel').onchange = (e) => {
      activeProgramId = e.target.value;
      writeLocalBackup(store);
      render(rootContainer);
    };
    body.querySelector('#prg-new-major').onclick = () => createProgram('Major');
    body.querySelector('#prg-new-minor').onclick = () => createProgram('Minor');
    body.querySelector('#prg-new-cert').onclick = () => createProgram('Certification');
    body.querySelector('#prg-del').onclick = () => {
      store.programs = store.programs.filter((p) => p.id !== program.id);
      activeProgramId = store.programs[0]?.id || null;
      persist(store, true, rootContainer);
      render(rootContainer);
    };

    body.querySelector('#prg-type').onchange = (e) => {
      program.type = e.target.value;
      persist(store, true, rootContainer);
      render(rootContainer);
    };
    body.querySelector('#prg-title').oninput = (e) => {
      program.title = e.target.value;
      const opt = body.querySelector(`#prg-sel option[value="${program.id}"]`);
      if (opt) opt.textContent = `[${program.type}] ${program.title}${program.requiresConcentration ? ` (${program.concentrations.length} tracks)` : ''}`;
      persist(store, false, rootContainer);
    };
    body.querySelector('#prg-dept').onchange = (e) => {
      program.departmentPrefix = e.target.value;
      persist(store, true, rootContainer);
    };
    body.querySelector('#prg-credits').oninput = (e) => {
      program.targetCredits = Number(e.target.value) || 0;
      persist(store, false, rootContainer);
    };
    body.querySelector('#prg-desc').oninput = (e) => {
      program.description = e.target.value;
      persist(store, false, rootContainer);
    };

    body.querySelector('#prg-req-conc').onchange = (e) => {
      program.requiresConcentration = e.target.checked;
      if (program.requiresConcentration && !program.concentrations.length) {
        const starter = ensureConcentrationShape({
          id: `conc-${Date.now()}`,
          name: 'Concentration A',
          description: '',
          targetCredits: 15,
          requiredCourses: [],
          abstractRequirements: [],
          choiceRequirements: []
        });
        program.concentrations.push(starter);
        program.selectedConcentrationId = starter.id;
      }
      persist(store, true, rootContainer);
      render(rootContainer);
    };
  }

  return { render };
})();