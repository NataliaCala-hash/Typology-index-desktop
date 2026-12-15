// web/app/workspace_v2.js
window.WorkspaceV2 = (() => {
  let activeCourseSubtab = 'syllabus';

  function ensureWeeksArray(course) {
    const count = Math.max(1, Math.min(52, Number(course.weekCount) || 15));
    course.weekCount = count;
    if (!Array.isArray(course.weeks)) course.weeks = [];
    while (course.weeks.length < count) {
      const idx = course.weeks.length + 1;
      course.weeks.push({
        weekNumber: idx,
        title: `Week ${idx}`,
        instructions: '',
        assignments: [],
        papers: [],
        slides: [],
        attachments: []
      });
    }
    if (course.weeks.length > count) {
      course.weeks = course.weeks.slice(0, count);
    }
  }

  function saveProject(project) {
    const store = window.TypologyStore.get();
    if (!project.id) project.id = `project-${Date.now()}`;
    const idx = store.projects.findIndex((p) => p.id === project.id);
    if (idx >= 0) store.projects[idx] = project;
    else store.projects.unshift(project);
    window.TypologyStore.persistNow();
    return project;
  }

  function saveCourse(course) {
    const store = window.TypologyStore.get();
    if (!course.id) course.id = `course-${Date.now()}`;
    ensureWeeksArray(course);
    const idx = store.courses.findIndex((c) => c.id === course.id);
    if (idx >= 0) store.courses[idx] = course;
    else store.courses.unshift(course);
    window.TypologyStore.persistNow();
    return course;
  }

  function saveConlang(conlang) {
    const store = window.TypologyStore.get();
    if (!conlang.id) conlang.id = `conlang-${Date.now()}`;
    const idx = store.conlangs.findIndex((c) => c.id === conlang.id);
    if (idx >= 0) store.conlangs[idx] = conlang;
    else store.conlangs.unshift(conlang);
    window.TypologyStore.persistNow();
    return conlang;
  }

  function saveConstructedOntology(ontology) {
    const store = window.TypologyStore.get();
    if (!ontology.id) ontology.id = `ont-${Date.now()}`;
    if (ontology.bodyTurtle && window.TurtleExtensionLoader) {
      ontology.compiledTurtle = window.TurtleExtensionLoader.buildStandaloneTurtle({
        name: ontology.name,
        namespaceIri: ontology.namespaceIri || `http://typologyindex.org/ont/${ontology.id}#`,
        extendsOntology: ontology.extendsOntology || 'BFO',
        bodyTurtle: ontology.bodyTurtle
      });
    }
    const idx = store.customOntologies.findIndex((o) => o.id === ontology.id);
    if (idx >= 0) store.customOntologies[idx] = ontology;
    else store.customOntologies.unshift(ontology);
    window.TypologyStore.persistNow();
    return ontology;
  }

  function renderCourseView(container, course) {
    ensureWeeksArray(course);
    container.innerHTML = `
      <div class="v2-subtabs" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <div>
          <button class="v2-tab ${activeCourseSubtab === 'syllabus' ? 'active' : ''}" data-csub="syllabus">Syllabus</button>
          <button class="v2-tab ${activeCourseSubtab === 'weeks' ? 'active' : ''}" data-csub="weeks">Week-to-Week (${course.weekCount} Weeks)</button>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <label style="font-size:13px;">Weeks:
            <input id="c-week-count-top" type="number" min="1" max="52" value="${course.weekCount}" style="width:64px;padding:4px;" />
          </label>
          <button id="c-add-week-btn" class="v2-btn-sm">+ Week</button>
          <button id="c-rem-week-btn" class="v2-btn-sm">- Week</button>
          <button id="c-save-now-btn" class="v2-btn v2-btn-primary">Save Course</button>
        </div>
      </div>
      <div id="course-sub-body"></div>
    `;

    container.querySelector('#c-week-count-top').addEventListener('change', (e) => {
      course.weekCount = Number(e.target.value);
      saveCourse(course);
      renderCourseView(container, course);
    });
    container.querySelector('#c-add-week-btn').addEventListener('click', () => {
      course.weekCount += 1;
      saveCourse(course);
      renderCourseView(container, course);
    });
    container.querySelector('#c-rem-week-btn').addEventListener('click', () => {
      if (course.weekCount > 1) {
        course.weekCount -= 1;
        saveCourse(course);
        renderCourseView(container, course);
      }
    });
    container.querySelector('#c-save-now-btn').addEventListener('click', () => {
      saveCourse(course);
    });

    container.querySelectorAll('[data-csub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCourseSubtab = btn.dataset.csub;
        renderCourseView(container, course);
      });
    });

    const body = container.querySelector('#course-sub-body');
    if (activeCourseSubtab === 'syllabus') {
      body.innerHTML = `
        <div class="v2-card">
          <label>Course Title <input id="c-title" value="${course.title}" /></label>
          <label>Number of Weeks <input id="c-weeks" type="number" min="1" max="52" value="${course.weekCount}" /></label>
          <label>Course Description & Objectives <textarea id="c-desc" rows="5">${course.syllabus.description || ''}</textarea></label>
          <label>Grading & Policies <textarea id="c-grade" rows="4">${course.syllabus.gradingPolicy || ''}</textarea></label>
          <button id="c-edit-latex" class="v2-btn">Edit Syllabus in LaTeX</button>
        </div>
      `;
      body.querySelector('#c-title').addEventListener('input', (e) => { course.title = e.target.value; window.TypologyStore.commit(); });
      body.querySelector('#c-weeks').addEventListener('change', (e) => {
        course.weekCount = Number(e.target.value);
        saveCourse(course);
        renderCourseView(container, course);
      });
      body.querySelector('#c-desc').addEventListener('input', (e) => { course.syllabus.description = e.target.value; window.TypologyStore.commit(); });
      body.querySelector('#c-grade').addEventListener('input', (e) => { course.syllabus.gradingPolicy = e.target.value; window.TypologyStore.commit(); });
      body.querySelector('#c-edit-latex').addEventListener('click', () => {
        window.LatexStudio.openLatexEditor({
          title: `${course.code || 'Course'}: ${course.title} — Syllabus`,
          sections: [
            { heading: 'Course Description', body: course.syllabus.description },
            { heading: 'Grading Policy', body: course.syllabus.gradingPolicy },
            ...course.weeks.map((w) => ({ heading: `Week ${w.weekNumber}: ${w.title}`, body: w.instructions }))
          ]
        }, 'document');
      });
    } else {
      body.innerHTML = course.weeks
        .map(
          (w, idx) => `
        <div class="v2-card week-card" data-widx="${idx}">
          <h4>Week ${w.weekNumber}: <input class="w-title" value="${w.title}" /></h4>
          <label>Instructions & Lecture Notes
            <textarea class="w-inst" rows="3">${w.instructions || ''}</textarea>
          </label>
          <div class="week-grid">
            <div><strong>Assignments (${w.assignments.length})</strong> <button class="v2-btn-sm add-assign">+ Add</button>
              <ul>${w.assignments.map((a) => `<li>${a}</li>`).join('')}</ul>
            </div>
            <div><strong>Papers (${w.papers.length})</strong> <button class="v2-btn-sm add-paper">+ Link Paper</button>
              <ul>${w.papers.map((p) => `<li>${p.title}</li>`).join('')}</ul>
            </div>
            <div><strong>Slides (${w.slides.length})</strong> <button class="v2-btn-sm add-slide">+ Add Slide Deck</button>
              <ul>${w.slides.map((s, sIdx) => `<li>${s.title} <button class="v2-btn-xs edit-slide-tex" data-sidx="${sIdx}">Edit LaTeX</button></li>`).join('')}</ul>
            </div>
            <div><strong>Attachments (${w.attachments.length})</strong> <input type="file" class="add-file" />
              <ul>${w.attachments.map((f) => `<li><a href="${f.url}" target="_blank">${f.name}</a></li>`).join('')}</ul>
            </div>
          </div>
        </div>`
        )
        .join('');

      body.querySelectorAll('.week-card').forEach((card) => {
        const w = course.weeks[Number(card.dataset.widx)];
        card.querySelector('.w-title').addEventListener('input', (e) => { w.title = e.target.value; window.TypologyStore.commit(); });
        card.querySelector('.w-inst').addEventListener('input', (e) => { w.instructions = e.target.value; window.TypologyStore.commit(); });
        card.querySelector('.add-assign').addEventListener('click', () => {
          const text = prompt('Assignment title / prompt:');
          if (text) { w.assignments.push(text); saveCourse(course); renderCourseView(container, course); }
        });
        card.querySelector('.add-paper').addEventListener('click', () => {
          const papers = window.TypologyStore.get().papers;
          const choice = papers[0] ? papers[0].title : prompt('Paper title:');
          if (choice) { w.papers.push({ title: choice }); saveCourse(course); renderCourseView(container, course); }
        });
        card.querySelector('.add-slide').addEventListener('click', () => {
          const title = prompt('Slide deck title:');
          if (title) {
            const slideObj = { id: `slide-${Date.now()}`, title, frames: [{ title, bullets: ['Key concept 1', 'Key concept 2'] }] };
            w.slides.push(slideObj);
            saveCourse(course);
            renderCourseView(container, course);
          }
        });
        card.querySelectorAll('.edit-slide-tex').forEach((btn) => {
          btn.addEventListener('click', () => {
            const slide = w.slides[Number(btn.dataset.sidx)];
            window.LatexStudio.openLatexEditor(slide, 'presentation');
          });
        });
        card.querySelector('.add-file').addEventListener('change', async (e) => {
          const file = e.target.files?.[0];
          if (!file || !window.typologyDesktop?.saveAttachment) return;
          const buf = await file.arrayBuffer();
          const b64 = btoa(String.fromCharCode(...new Uint8Array(buf)));
          const saved = await window.typologyDesktop.saveAttachment({ folder: 'course_attachments', filename: file.name, base64: b64 });
          if (saved.ok) {
            w.attachments.push({ name: file.name, url: saved.url });
            saveCourse(course);
            renderCourseView(container, course);
          }
        });
      });
    }
  }

  return {
    ensureWeeksArray,
    saveProject,
    saveCourse,
    saveConlang,
    saveConstructedOntology,
    renderCourseView
  };
})();