// web/app/studio_courses.js
// Academic Course & Curriculum Studio: Live Course Dropdown Sync, Credits & Prerequisites,
// Weekly Modules, Course Papers, Embedded In-App Video Player, Documents, Spreadsheets & Slides.
window.StudioCourses = (() => {
  let activeCourseId = null;
  let activeTab = 'syllabus';
  let activeVideoId = null;

  function formatCourseDropdownLabel(c) {
    const code = (c.code || '').trim();
    const title = (c.title || c.name || 'Untitled Course').trim();
    const credits = c.credits !== undefined && c.credits !== '' ? ` (${c.credits} cr)` : '';
    return code ? `${code}: ${title}${credits}` : `${title}${credits}`;
  }

  function ensureCourseShape(c) {
    if (!c || typeof c !== 'object') return c;
    if (!c.code) c.code = 'LIN 501';
    if (!c.title) c.title = c.name || 'Linguistic Typology';
    c.name = `${c.code}: ${c.title}`;
    if (c.credits === undefined || c.credits === null) c.credits = 3;
    if (c.prerequisites === undefined || c.prerequisites === null) c.prerequisites = 'LIN 101 (Introduction to Linguistics) or equivalent';
    if (!Array.isArray(c.prereqCourseIds)) c.prereqCourseIds = [];
    if (!c.description) c.description = '';
    if (!Number(c.numWeeks) || Number(c.numWeeks) < 1) c.numWeeks = 15;
    if (!Array.isArray(c.weeks)) c.weeks = [];
    syncWeeksLength(c);

    // Migrate legacy paperIds into structured coursePapers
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
    return c;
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

  // Converts YouTube, Vimeo, or local file URLs into an embeddable player configuration
  function resolvePlayableVideo(rawUrl) {
    const url = String(rawUrl || '').trim();
    if (!url) return { type: 'none', src: '' };

    // YouTube watch, short, shorts, or embed URLs
    const ytMatch = url.match(
      /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,})/
    );
    if (ytMatch) {
      return {
        type: 'iframe',
        src: `https://www.youtube-nocookie.com/embed/${ytMatch[1]}?rel=0`
      };
    }

    // Vimeo URLs
    const vimeoMatch = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    if (vimeoMatch) {
      return {
        type: 'iframe',
        src: `https://player.vimeo.com/video/${vimeoMatch[1]}`
      };
    }

    // Direct local file / HTTP video stream (.mp4, .webm, .ogg, .mov, .mkv, or /user-files/)
    if (/\.(mp4|webm|ogg|mov|m4v|mkv)(\?.*)?$/i.test(url) || url.includes('/user-files/')) {
      return { type: 'video', src: url };
    }

    // Fallback iframe for university media servers / Panopto / Kaltura / Drive preview links
    return { type: 'iframe', src: url };
  }

  function render(container) {
    const store = StudioStore.get();
    if (!Array.isArray(store.courses)) store.courses = [];
    if (!store.courses.length) {
      store.courses.push({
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
        presentations: []
      });
      StudioStore.saveNow();
    }

    if (!activeCourseId || !store.courses.some((c) => c.id === activeCourseId)) {
      activeCourseId = store.courses[0].id;
    }
    const course = ensureCourseShape(store.courses.find((c) => c.id === activeCourseId));

    function updateDropdownOptionLabel() {
      course.name = `${course.code}: ${course.title}`;
      const opt = container.querySelector(`#crs-sel option[value="${course.id}"]`);
      if (opt) opt.textContent = formatCourseDropdownLabel(course);
    }

    container.innerHTML = `
      <div class="row" style="margin-bottom:12px;justify-content:space-between;">
        <div class="row">
          <select id="crs-sel" style="min-width:250px;font-weight:700;">
            ${store.courses
              .map((c) => {
                ensureCourseShape(c);
                return `<option value="${c.id}" ${c.id === course.id ? 'selected' : ''}>${formatCourseDropdownLabel(c)}</option>`;
              })
              .join('')}
          </select>
          <input id="crs-top-code" value="${(course.code || '').replace(/"/g, '"')}" style="width:105px;font-weight:700;" title="Course Code" placeholder="Code" />
          <input id="crs-top-title" value="${(course.title || '').replace(/"/g, '"')}" style="width:220px;font-weight:700;" title="Course Title" placeholder="Course Title" />
          <button type="button" class="btn" id="crs-new">+ New Course</button>
          <button type="button" class="btn secondary" id="crs-save">Save Course</button>
        </div>
        <div class="row">
          <span class="pill">${course.credits} Credits</span>
          <span class="pill">${course.numWeeks} Weeks</span>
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
          ['documents', 'Documents'],
          ['spreadsheets', 'Spreadsheets'],
          ['find', 'Find Papers']
        ]
          .map(([k, lbl]) => `<button type="button" class="subtab-btn ${activeTab === k ? 'active' : ''}" data-ctab="${k}">${lbl}</button>`)
          .join('')}
      </div>

      <div id="crs-body"></div>
    `;

    container.querySelector('#crs-sel').onchange = (e) => {
      activeCourseId = e.target.value;
      activeVideoId = null;
      render(container);
    };

    container.querySelector('#crs-top-code').oninput = (e) => {
      course.code = e.target.value;
      const sylCode = container.querySelector('#c-code');
      if (sylCode) sylCode.value = course.code;
      updateDropdownOptionLabel();
      StudioStore.commit();
    };

    container.querySelector('#crs-top-title').oninput = (e) => {
      course.title = e.target.value;
      const sylTitle = container.querySelector('#c-title');
      if (sylTitle) sylTitle.value = course.title;
      updateDropdownOptionLabel();
      StudioStore.commit();
    };

    container.querySelector('#crs-save').onclick = () => {
      updateDropdownOptionLabel();
      StudioStore.saveNow();
      render(container);
    };

    container.querySelector('#crs-new').onclick = () => {
      const nc = ensureCourseShape({
        id: `course-${Date.now()}`,
        code: `LIN ${501 + store.courses.length}`,
        title: `New Seminar ${store.courses.length + 1}`,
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
        presentations: []
      });
      store.courses.unshift(nc);
      activeCourseId = nc.id;
      activeVideoId = null;
      StudioStore.saveNow();
      render(container);
    };

    const delCourseBtn = container.querySelector('#crs-del');
    if (delCourseBtn) {
      delCourseBtn.onclick = () => {
        store.courses = store.courses.filter((c) => c.id !== course.id);
        activeCourseId = store.courses[0].id;
        StudioStore.saveNow();
        render(container);
      };
    }

    container.querySelectorAll('[data-ctab]').forEach((b) => {
      b.onclick = () => {
        activeTab = b.dataset.ctab;
        render(container);
      };
    });

    const body = container.querySelector('#crs-body');

    // ==================== 1. SYLLABUS, CREDITS & PREREQUISITES ====================
    if (activeTab === 'syllabus') {
      const otherCourses = store.courses.filter((c) => c.id !== course.id);

      body.innerHTML = `
        <div class="card">
          <div style="display:grid;grid-template-columns:1fr 2fr 0.8fr 0.9fr;gap:12px;margin-bottom:12px;">
            <label>Course Code
              <input id="c-code" value="${(course.code || '').replace(/"/g, '"')}" style="width:100%;margin-top:3px;" />
            </label>
            <label>Course Title
              <input id="c-title" value="${(course.title || '').replace(/"/g, '"')}" style="width:100%;margin-top:3px;" />
            </label>
            <label>Credits
              <input id="c-credits" type="number" step="0.5" min="0" max="24" value="${course.credits}" style="width:100%;margin-top:3px;" />
            </label>
            <label>Weeks (Configurable)
              <input id="c-weeks" type="number" min="1" max="52" value="${course.numWeeks}" style="width:100%;margin-top:3px;" />
            </label>
          </div>

          <div class="card" style="padding:12px;border-left:4px solid #38bdf8;margin-bottom:12px;">
            <h4 style="margin:0 0 8px 0;">Prerequisite Requirements</h4>
            <label style="display:block;font-size:12px;margin-bottom:8px;">
              Prerequisite Requirement Statement (Course codes, standing, or placement rules):
              <input id="c-prereq-text" value="${(course.prerequisites || '').replace(/"/g, '"')}" style="width:100%;margin-top:4px;" placeholder="e.g., LIN 201 (Syntax I) and LIN 202 (Phonology I), or instructor permission" />
            </label>

            <div class="row" style="gap:8px;">
              <select id="c-prereq-course-picker" style="min-width:260px;">
                ${
                  otherCourses.length
                    ? otherCourses
                        .map((oc) => `<option value="${oc.id}">${oc.code}: ${oc.title}</option>`)
                        .join('')
                    : '<option value="">No other courses created yet</option>'
                }
              </select>
              <button type="button" class="btn secondary" id="c-add-prereq-course" ${otherCourses.length ? '' : 'disabled'}>
                + Link Course as Prerequisite
              </button>
              <div class="row" style="gap:5px;">
                ${course.prereqCourseIds
                  .map((pid) => {
                    const pc = store.courses.find((x) => x.id === pid);
                    if (!pc) return '';
                    return `<span class="pill">${pc.code}: ${pc.title} <button type="button" class="c-rem-prereq" data-pid="${pid}" style="background:none;border:none;color:inherit;font-weight:700;cursor:pointer;margin-left:4px;">×</button></span>`;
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

      body.querySelector('#c-code').oninput = (e) => {
        course.code = e.target.value;
        container.querySelector('#crs-top-code').value = course.code;
        updateDropdownOptionLabel();
        StudioStore.commit();
      };
      body.querySelector('#c-title').oninput = (e) => {
        course.title = e.target.value;
        container.querySelector('#crs-top-title').value = course.title;
        updateDropdownOptionLabel();
        StudioStore.commit();
      };
      body.querySelector('#c-credits').oninput = (e) => {
        course.credits = Number(e.target.value) || 0;
        updateDropdownOptionLabel();
        StudioStore.commit();
      };
      body.querySelector('#c-weeks').onchange = (e) => {
        course.numWeeks = Number(e.target.value) || 15;
        syncWeeksLength(course);
        StudioStore.saveNow();
        render(container);
      };
      body.querySelector('#c-prereq-text').oninput = (e) => {
        course.prerequisites = e.target.value;
        StudioStore.commit();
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
        StudioStore.saveNow();
        render(container);
      };
      body.querySelectorAll('.c-rem-prereq').forEach((btn) => {
        btn.onclick = () => {
          course.prereqCourseIds = course.prereqCourseIds.filter((id) => id !== btn.dataset.pid);
          StudioStore.saveNow();
          render(container);
        };
      });
      body.querySelector('#c-desc').oninput = (e) => {
        course.description = e.target.value;
        StudioStore.commit();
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
            <input class="wk-topic" data-i="${idx}" value="${(w.topic || '').replace(/"/g, '"')}" style="flex:1;margin-left:10px;" />
          </div>
          <div class="grid-2">
            <label>Assigned Readings <textarea class="wk-read" data-i="${idx}" rows="2" style="width:100%;">${w.readings || ''}</textarea></label>
            <label>Activities / Problem Sets <textarea class="wk-act" data-i="${idx}" rows="2" style="width:100%;">${w.activities || ''}</textarea></label>
          </div>
        </div>`
        )
        .join('');

      body.querySelectorAll('.wk-topic').forEach((el) => (el.oninput = () => { course.weeks[Number(el.dataset.i)].topic = el.value; StudioStore.commit(); }));
      body.querySelectorAll('.wk-read').forEach((el) => (el.oninput = () => { course.weeks[Number(el.dataset.i)].readings = el.value; StudioStore.commit(); }));
      body.querySelectorAll('.wk-act').forEach((el) => (el.oninput = () => { course.weeks[Number(el.dataset.i)].activities = el.value; StudioStore.commit(); }));
    } else if (activeTab === 'papers') {
      // ==================== 3. COURSE PAPERS & READINGS ====================
      const assignedIds = new Set(course.coursePapers.map((x) => x.paperId));
      const availablePapers = (store.papers || []).filter((p) => !assignedIds.has(p.id));

      body.innerHTML = `
        <div class="card" style="border-left:4px solid #38bdf8;">
          <div class="row" style="justify-content:space-between;margin-bottom:8px;">
            <div>
              <h3 style="margin:0;">${course.code}: ${course.title} — Course Papers & Readings (${course.coursePapers.length})</h3>
              <div style="font-size:12px;color:var(--muted);">Assign papers from your Library or import new readings via the Find Papers tab.</div>
            </div>
            <button type="button" class="btn ghost" id="cp-goto-find">+ Find / Add New Paper</button>
          </div>

          <div class="row" style="margin-top:8px;padding-top:8px;border-top:1px solid var(--td-border);">
            <select id="cp-lib-picker" style="flex:1;min-width:250px;">
              ${
                availablePapers.length
                  ? availablePapers.map((p) => `<option value="${p.id}">${p.title} (${p.authors || 'Unknown'})</option>`).join('')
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
        StudioStore.saveNow();
        render(container);
      };

      const host = body.querySelector('#cp-list-host');
      if (!course.coursePapers.length) {
        host.innerHTML = `<div class="card" style="text-align:center;color:var(--muted);">No papers assigned to <strong>${course.code}</strong> yet.</div>`;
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
                    <strong style="font-size:14.5px;">${p.title}</strong>
                    <span class="pill">Week ${entry.weekNum || 1}</span>
                    <span class="pill">${entry.readingType || 'Required Reading'}</span>
                  </div>
                  <div class="row">
                    <button type="button" class="btn secondary cp-open-pdf" data-pid="${p.id}">Open Scanned PDF & Quotes</button>
                    <button type="button" class="btn danger cp-rem" data-i="${idx}">Remove</button>
                  </div>
                </div>
                <div style="font-size:12px;color:var(--muted);margin-bottom:6px;">${p.authors || 'Unknown Authors'} • ${p.publication || ''}</div>
                <div class="grid-2" style="margin-top:8px;">
                  <label style="font-size:12px;">Assigned Week
                    <select class="cp-wk-sel" data-i="${idx}" style="width:100%;">
                      ${course.weeks.map((w) => `<option value="${w.weekNum}" ${Number(entry.weekNum) === w.weekNum ? 'selected' : ''}>Week ${w.weekNum}: ${w.topic}</option>`).join('')}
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
        host.querySelectorAll('.cp-wk-sel').forEach((s) => (s.onchange = () => { course.coursePapers[Number(s.dataset.i)].weekNum = Number(s.value); StudioStore.commit(); }));
        host.querySelectorAll('.cp-tp-sel').forEach((s) => (s.onchange = () => { course.coursePapers[Number(s.dataset.i)].readingType = s.value; StudioStore.commit(); }));
        host.querySelectorAll('.cp-note-ta').forEach((ta) => (ta.oninput = () => { course.coursePapers[Number(ta.dataset.i)].instructorNote = ta.value; StudioStore.commit(); }));
        host.querySelectorAll('.cp-rem').forEach((b) => (b.onclick = () => { course.coursePapers.splice(Number(b.dataset.i), 1); StudioStore.saveNow(); render(container); }));
      }
    } else if (activeTab === 'videos') {
      // ==================== 4. COURSE VIDEOS & BUILT-IN IN-APP VIDEO PLAYER ====================
      if (!activeVideoId && course.videos.length) {
        activeVideoId = course.videos[0].id;
      }
      const currentVideo = course.videos.find((v) => v.id === activeVideoId) || course.videos[0] || null;
      const playable = currentVideo ? resolvePlayableVideo(currentVideo.url) : { type: 'none', src: '' };

      body.innerHTML = `
        <!-- Add / Link Video Bar -->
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
          <!-- Left: Embedded In-App Video Player & Timestamped Notes -->
          <div class="card">
            ${
              currentVideo
                ? `
              <div class="row" style="justify-content:space-between;margin-bottom:8px;">
                <div>
                  <strong style="font-size:15px;">${currentVideo.title}</strong>
                  <span class="pill">Week ${currentVideo.weekNum || 1}</span>
                </div>
                <a href="${currentVideo.url}" target="_blank" class="btn ghost" style="padding:4px 9px;font-size:11.5px;">Open External ↗</a>
              </div>

              <div style="aspect-ratio:16/9;width:100%;background:#000000;border-radius:6px;overflow:hidden;border:1px solid var(--card-border);margin-bottom:10px;">
                ${
                  playable.type === 'video'
                    ? `<video src="${playable.src}" controls style="width:100%;height:100%;background:#000;"></video>`
                    : `<iframe src="${playable.src}" style="width:100%;height:100%;border:none;" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen></iframe>`
                }
              </div>

              <div class="grid-2" style="margin-bottom:8px;">
                <label style="font-size:12px;">Edit Title
                  <input id="vid-ed-title" value="${(currentVideo.title || '').replace(/"/g, '"')}" style="width:100%;margin-top:3px;" />
                </label>
                <label style="font-size:12px;">Edit Video URL
                  <input id="vid-ed-url" value="${(currentVideo.url || '').replace(/"/g, '"')}" style="width:100%;margin-top:3px;" />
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

          <!-- Right: Course Video Playlist -->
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
                      <strong style="font-size:13px;">▶ ${v.title}</strong>
                      <span class="pill">Week ${v.weekNum || 1}</span>
                    </div>
                    <div style="font-size:11px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-bottom:6px;">${v.url}</div>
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
        StudioStore.saveNow();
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
        StudioStore.saveNow();
        render(container);
      };

      if (currentVideo) {
        body.querySelector('#vid-ed-title').oninput = (e) => {
          currentVideo.title = e.target.value;
          StudioStore.commit();
        };
        body.querySelector('#vid-ed-url').onchange = (e) => {
          currentVideo.url = e.target.value.trim();
          StudioStore.saveNow();
          render(container);
        };
        body.querySelector('#vid-ed-notes').oninput = (e) => {
          currentVideo.notes = e.target.value;
          StudioStore.commit();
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
          StudioStore.saveNow();
          render(container);
        };
      });
    } else if (activeTab === 'presentations') {
      // ==================== 5. PRESENTATIONS / SLIDES ====================
      StudioOffice.renderPowerPointEditor(body, course);
    } else if (activeTab === 'documents') {
      StudioOffice.renderWordEditor(body, course);
    } else if (activeTab === 'spreadsheets') {
      StudioOffice.renderExcelEditor(body, course);
    } else if (activeTab === 'find') {
      StudioScholar.renderFindPapers(body);
    }
  }

  return { render };
})();