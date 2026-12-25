// app.js - interfaccia e logica principale
(function () {
  "use strict";

  var S = window.RPStorage;
  var P = window.RPProjects;
  var T = window.RPTimer;

  var state = S.loadState();
  var timer = null;
  var currentProjectId = null;

  // ---------- helpers ----------
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); }
  function fmtTime(sec) {
    sec = Math.max(0, Math.ceil(sec));
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return m + ":" + String(s).padStart(2, "0");
  }
  function save() { S.saveState(state); }

  function projectById(id) { return state.projects.find(function (p) { return p.id === id; }); }

  // ---------- view switching ----------
  function showView(name) {
    $$(".view").forEach(function (v) { v.classList.remove("active"); });
    var v = $("#view-" + name);
    if (v) v.classList.add("active");
    $$(".tabs button").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-view") === name);
    });
    if (name === "projects") renderProjects();
    if (name === "plan") renderPlan();
    if (name === "session") renderSession();
    if (name === "report") renderReport();
  }

  // ---------- projects list ----------
  function renderProjects() {
    var list = $("#projects-list");
    if (!state.projects.length) {
      list.innerHTML = '<p class="empty">Nessun progetto ancora. Creane uno per ricominciare.</p>';
      return;
    }
    list.innerHTML = state.projects.map(function (p) {
      var pr = Math.round(P.progress(p) * 100);
      return '<article class="card project-card" data-id="' + p.id + '">' +
        '<h3>' + esc(p.name) + '</h3>' +
        '<p class="muted small">' + esc(p.whereLeftOff || "—") + '</p>' +
        '<div class="progress-bar"><div class="progress-fill" style="width:' + pr + '%"></div></div>' +
        '<p class="small">' + P.doneCount(p) + '/' + p.steps.length + ' passi · ' + pr + '%</p>' +
        '<div class="row">' +
          '<button class="btn primary" data-action="open" data-id="' + p.id + '">Apri</button>' +
          '<button class="btn danger" data-action="delete" data-id="' + p.id + '">Elimina</button>' +
        '</div>' +
      '</article>';
    }).join("");
  }

  function openProject(id) {
    currentProjectId = id;
    state.activeProjectId = id;
    save();
    renderProjectDetail(id);
    $("#project-modal").classList.add("open");
  }

  function closeProject() {
    $("#project-modal").classList.remove("open");
    currentProjectId = null;
    renderProjects();
  }

  function renderProjectDetail(id) {
    var p = projectById(id);
    if (!p) return;
    $("#pm-title").textContent = p.name;
    $("#pm-where").value = p.whereLeftOff;
    $("#pm-sfogo").value = p.sfogo || "";
    renderSteps(p);
    renderNextStep(p);
    updateProjectProgress(p);
    populateStepSelects(p);
  }

  function updateProjectProgress(p) {
    var pr = Math.round(P.progress(p) * 100);
    $("#pm-progress-fill").style.width = pr + "%";
    $("#pm-progress-text").textContent = P.doneCount(p) + " di " + p.steps.length + " passi (" + pr + "%)";
  }

  function renderSteps(p) {
    var ul = $("#steps-list");
    if (!p.steps.length) {
      ul.innerHTML = '<li class="empty">Nessun passo ancora. Aggiungine uno piccolo.</li>';
      return;
    }
    ul.innerHTML = p.steps.map(function (s) {
      var depOpts = p.steps.filter(function (o) { return o.id !== s.id; }).map(function (o) {
        var sel = (s.dependsOn || []).indexOf(o.id) !== -1 ? "selected" : "";
        return '<option value="' + o.id + '" ' + sel + '>' + esc(o.text) + '</option>';
      }).join("");
      return '<li class="step-item ' + (s.done ? "done" : "") + '" data-id="' + s.id + '">' +
        '<label class="step-check"><input type="checkbox" data-action="toggle-step" data-id="' + s.id + '" ' + (s.done ? "checked" : "") + '><span>' + esc(s.text) + '</span></label>' +
        '<span class="badge">' + P.SIZE_LABEL[s.size] + '</span>' +
        '<div class="step-meta small muted">Sblocca: ' + ((s.unlocks || []).length) + ' · Dipende da: ' + ((s.dependsOn || []).length) + '</div>' +
        '<details class="step-edit"><summary>modifica</summary>' +
          '<input type="text" class="step-text" value="' + esc(s.text) + '" data-id="' + s.id + '">' +
          '<select class="step-size" data-id="' + s.id + '">' +
            ['piccolo','medio','grande'].map(function (sz) { return '<option value="' + sz + '" ' + (s.size === sz ? "selected" : "") + '>' + sz + '</option>'; }).join("") +
          '</select>' +
          '<label class="small">Questo passo sblocca:</label>' +
          '<select multiple class="step-unlocks" data-id="' + s.id + '" size="3">' + depOpts + '</select>' +
          '<label class="small">Dipende da:</label>' +
          '<select multiple class="step-depends" data-id="' + s.id + '" size="3">' +
            p.steps.filter(function (o) { return o.id !== s.id; }).map(function (o) {
              var sel = (s.dependsOn || []).indexOf(o.id) !== -1 ? "selected" : "";
              return '<option value="' + o.id + '" ' + sel + '>' + esc(o.text) + '</option>';
            }).join("") +
          '</select>' +
          '<button class="btn" data-action="save-step" data-id="' + s.id + '">Salva</button>' +
          '<button class="btn danger" data-action="delete-step" data-id="' + s.id + '">Elimina</button>' +
        '</details>' +
      '</li>';
    }).join("");
  }

  function renderNextStep(p) {
    var box = $("#next-step-box");
    var res = P.chooseNextStep(p);
    if (!res) {
      box.innerHTML = '<p class="empty">Tutti i passi sono fatti. Aggiungine di nuovi.</p>';
      return;
    }
    box.innerHTML = '<div class="next-step">' +
      '<p class="label">Prossimo passo consigliato</p>' +
      '<p class="step-text-big">' + esc(res.step.text) + '</p>' +
      '<p class="reason small">' + esc(res.reason) + '</p>' +
      '<div class="row">' +
        '<button class="btn primary" data-action="start-session" data-step="' + res.step.id + '">Inizia sessione 15 min</button>' +
        '<button class="btn" data-action="add-to-plan" data-step="' + res.step.id + '">Aggiungi al piano di oggi</button>' +
      '</div>' +
    '</div>';
  }

  function populateStepSelects(p) {
    var opts = p.steps.map(function (s) { return '<option value="' + s.id + '">' + esc(s.text) + '</option>'; }).join("");
    var u = $("#new-step-unlocks");
    var d = $("#new-step-depends");
    if (u) u.innerHTML = opts;
    if (d) d.innerHTML = opts;
  }

  // ---------- new project ----------
  function bindNewProject() {
    $("#btn-new-project").addEventListener("click", function () {
      $("#new-project-form").classList.toggle("hidden");
    });
    $("#np-save").addEventListener("click", function () {
      var name = $("#np-name").value.trim();
      if (!name) { alert("Inserisci un nome per il progetto."); return; }
      var where = $("#np-where").value.trim();
      var p = P.createProject(name, where);
      state.projects.unshift(p);
      state.activeProjectId = p.id;
      save();
      $("#np-name").value = "";
      $("#np-where").value = "";
      $("#new-project-form").classList.add("hidden");
      openProject(p.id);
    });
    $("#np-cancel").addEventListener("click", function () {
      $("#new-project-form").classList.add("hidden");
    });
  }

  // ---------- project modal events ----------
  function bindProjectModal() {
    $("#pm-close").addEventListener("click", closeProject);
    $("#pm-where").addEventListener("change", function () {
      var p = projectById(currentProjectId);
      if (!p) return;
      p.whereLeftOff = this.value.trim();
      p.updatedAt = Date.now();
      save();
    });
    $("#pm-sfogo").addEventListener("change", function () {
      var p = projectById(currentProjectId);
      if (!p) return;
      p.sfogo = this.value;
      p.updatedAt = Date.now();
      save();
    });
    // add step
    $("#btn-add-step").addEventListener("click", function () {
      var text = $("#new-step-text").value.trim();
      if (!text) { alert("Scrivi il passo."); return; }
      var size = $("#new-step-size").value;
      var p = projectById(currentProjectId);
      if (!p) return;
      var unlocks = Array.prototype.slice.call($("#new-step-unlocks").selectedOptions).map(function (o) { return o.value; });
      var depends = Array.prototype.slice.call($("#new-step-depends").selectedOptions).map(function (o) { return o.value; });
      var s = P.createStep(text, size, unlocks);
      s.dependsOn = depends;
      p.steps.push(s);
      // sync unlocks arrays: if this step depends on X, add this to X.unlocks? keep manual
      p.updatedAt = Date.now();
      save();
      $("#new-step-text").value = "";
      renderProjectDetail(currentProjectId);
    });
    // delegate
    $("#steps-list").addEventListener("click", function (e) {
      var t = e.target;
      var action = t.getAttribute("data-action");
      var id = t.getAttribute("data-id");
      var p = projectById(currentProjectId);
      if (!p) return;
      if (action === "toggle-step") {
        var step = p.steps.find(function (s) { return s.id === id; });
        if (step) {
          step.done = t.checked;
          p.updatedAt = Date.now();
          if (step.done) recordWorkDay();
          save();
          renderSteps(p);
          renderNextStep(p);
          updateProjectProgress(p);
        }
      } else if (action === "save-step") {
        var step = p.steps.find(function (s) { return s.id === id; });
        if (step) {
          var li = t.closest("li");
          var textInput = li.querySelector(".step-text");
          var sizeSel = li.querySelector(".step-size");
          var unlocksSel = li.querySelector(".step-unlocks");
          var dependsSel = li.querySelector(".step-depends");
          step.text = textInput.value.trim() || step.text;
          step.size = sizeSel.value;
          step.unlocks = Array.prototype.slice.call(unlocksSel.selectedOptions).map(function (o) { return o.value; });
          step.dependsOn = Array.prototype.slice.call(dependsSel.selectedOptions).map(function (o) { return o.value; });
          p.updatedAt = Date.now();
          save();
          renderSteps(p);
          renderNextStep(p);
        }
      } else if (action === "delete-step") {
        if (!confirm("Eliminare questo passo?")) return;
        p.steps = p.steps.filter(function (s) { return s.id !== id; });
        // remove references
        p.steps.forEach(function (s) {
          s.unlocks = (s.unlocks || []).filter(function (x) { return x !== id; });
          s.dependsOn = (s.dependsOn || []).filter(function (x) { return x !== id; });
        });
        p.updatedAt = Date.now();
        save();
        renderSteps(p);
        renderNextStep(p);
        updateProjectProgress(p);
      }
    });
    $("#steps-list").addEventListener("change", function (e) {
      if (e.target.getAttribute("data-action") === "toggle-step") {
        // handled in click? checkbox change; do nothing extra
      }
    });

    // next step actions
    $("#next-step-box").addEventListener("click", function (e) {
      var t = e.target;
      var action = t.getAttribute("data-action");
      if (action === "start-session") {
        startSession(currentProjectId, t.getAttribute("data-step"));
      } else if (action === "add-to-plan") {
        addToPlan(currentProjectId, t.getAttribute("data-step"));
      }
    });

    // project delete from list handled separately
  }

  // ---------- work day recording ----------
  function recordWorkDay() {
    var d = S.todayISO();
    if (!state.workDays[d]) state.workDays[d] = 0;
    state.workDays[d] += 1;
  }

  // ---------- daily plan ----------
  function generatePlan() {
    // top 3 across? per project active. Use active project if set else first project with steps.
    var pid = state.activeProjectId || (state.projects[0] && state.projects[0].id);
    var p = pid ? projectById(pid) : null;
    if (!p) { alert("Crea prima un progetto."); return; }
    var steps = P.topSteps(p, 3);
    state.dailyPlan = {
      date: S.todayISO(),
      projectId: p.id,
      steps: steps.map(function (s) { return s.id; })
    };
    save();
    renderPlan();
  }

  function addToPlan(pid, stepId) {
    var today = S.todayISO();
    if (!state.dailyPlan || state.dailyPlan.date !== today) {
      state.dailyPlan = { date: today, projectId: pid, steps: [] };
    }
    if (state.dailyPlan.steps.indexOf(stepId) === -1 && state.dailyPlan.steps.length < 3) {
      state.dailyPlan.steps.push(stepId);
      if (!state.dailyPlan.projectId) state.dailyPlan.projectId = pid;
      save();
    }
    renderPlan();
    alert("Aggiunto al piano di oggi.");
  }

  function renderPlan() {
    var box = $("#plan-box");
    var today = S.todayISO();
    if (!state.dailyPlan || state.dailyPlan.date !== today) {
      box.innerHTML = '<p class="empty">Nessun piano per oggi.</p>' +
        '<button class="btn primary" id="btn-gen-plan">Genera piano (max 3 passi)</button>';
      var b = $("#btn-gen-plan");
      if (b) b.addEventListener("click", generatePlan);
      return;
    }
    var p = projectById(state.dailyPlan.projectId);
    box.innerHTML = '<h3>Piano di oggi (' + state.dailyPlan.steps.length + '/3)</h3>' +
      '<ul class="plan-list">' + state.dailyPlan.steps.map(function (sid) {
        var step = p ? p.steps.find(function (s) { return s.id === sid; }) : null;
        var done = step ? step.done : false;
        return '<li class="' + (done ? "done" : "") + '">' +
          '<span>' + esc(step ? step.text : "(passo rimosso)") + '</span>' +
          (done ? ' <span class="badge">fatto</span>' : ' <button class="btn small" data-action="start-plan-step" data-step="' + sid + '" data-project="' + state.dailyPlan.projectId + '">Inizia</button>') +
        '</li>';
      }).join("") + '</ul>' +
      '<div class="row">' +
        '<button class="btn" id="btn-gen-plan">Rigenera</button>' +
        '<button class="btn danger" id="btn-clear-plan">Svuota</button>' +
      '</div>';
    var b = $("#btn-gen-plan");
    if (b) b.addEventListener("click", generatePlan);
    var c = $("#btn-clear-plan");
    if (c) c.addEventListener("click", function () { state.dailyPlan = null; save(); renderPlan(); });
    box.addEventListener("click", function (e) {
      var t = e.target;
      if (t.getAttribute("data-action") === "start-plan-step") {
        startSession(t.getAttribute("data-project"), t.getAttribute("data-step"));
      }
    });
  }

  // ---------- session ----------
  function startSession(pid, stepId) {
    var p = projectById(pid);
    var step = p ? p.steps.find(function (s) { return s.id === stepId; }) : null;
    if (!step) { alert("Passo non trovato."); return; }
    state.activeSession = {
      projectId: pid,
      stepId: stepId,
      startTs: Date.now(),
      duration: 15 * 60,
      completed: false
    };
    save();
    showView("session");
    renderSession();
    ensureTimer();
  }

  function ensureTimer() {
    if (!state.activeSession) return;
    if (timer) timer.stop();
    var s = state.activeSession;
    var elapsed = (Date.now() - s.startTs) / 1000;
    if (elapsed >= s.duration) {
      // already finished, show completion
      renderSessionFinished();
      return;
    }
    timer = new T.Timer(onTick, onComplete);
    timer.resume(s.startTs, s.duration, s);
  }

  function onTick(remaining, elapsed) {
    var el = $("#session-timer");
    if (el) el.textContent = fmtTime(remaining);
    var bar = $("#session-progress");
    if (bar) bar.style.width = Math.min(100, (elapsed / (15 * 60)) * 100) + "%";
  }

  function onComplete(meta, startTs) {
    recordWorkDay();
    // record session minutes
    var d = S.todayISO();
    if (!state.workDays[d]) state.workDays[d] = 0;
    state.workDays[d] += 15;
    save();
    renderSessionFinished();
  }

  function renderSession() {
    var box = $("#session-box");
    if (!state.activeSession) {
      box.innerHTML = '<p class="empty">Nessuna sessione attiva. Scegli un passo e premi "Inizia sessione".</p>';
      return;
    }
    var s = state.activeSession;
    var p = projectById(s.projectId);
    var step = p ? p.steps.find(function (x) { return x.id === s.stepId; }) : null;
    var elapsed = (Date.now() - s.startTs) / 1000;
    if (elapsed >= s.duration) {
      renderSessionFinished();
      return;
    }
    box.innerHTML = '<h3>Sessione in corso</h3>' +
      '<p class="muted small">' + esc(p ? p.name : "") + '</p>' +
      '<p class="step-text-big">' + esc(step ? step.text : "(passo rimosso)") + '</p>' +
      '<div class="timer" id="session-timer">' + fmtTime(s.duration - elapsed) + '</div>' +
      '<div class="progress-bar"><div class="progress-fill" id="session-progress" style="width:' + Math.min(100, (elapsed / s.duration) * 100) + '%"></div></div>' +
      '<p class="small muted">Il timer continua anche se cambi scheda. Tenendo lo schermo acceso aiuta.</p>' +
      '<div class="row">' +
        '<button class="btn" id="btn-stop-session">Interrompi</button>' +
      '</div>';
    ensureTimer();
    var stopBtn = $("#btn-stop-session");
    if (stopBtn) stopBtn.addEventListener("click", function () {
      if (!confirm("Interrompere la sessione?")) return;
      if (timer) timer.stop();
      state.activeSession = null;
      save();
      renderSession();
    });
  }

  function renderSessionFinished() {
    var box = $("#session-box");
    var s = state.activeSession;
    if (!s) { renderSession(); return; }
    var p = projectById(s.projectId);
    var step = p ? p.steps.find(function (x) { return x.id === s.stepId; }) : null;
    box.innerHTML = '<h3>Tempo finito!</h3>' +
      '<p class="step-text-big">' + esc(step ? step.text : "(passo rimosso)") + '</p>' +
      '<p>Hai finito il passo?</p>' +
      '<div class="row">' +
        '<button class="btn primary" id="btn-done-yes">Sì, fatto</button>' +
        '<button class="btn" id="btn-done-no">No, continua dopo</button>' +
      '</div>';
    var yes = $("#btn-done-yes");
    if (yes) yes.addEventListener("click", function () {
      if (step) {
        step.done = true;
        recordWorkDay();
        var d = S.todayISO();
        if (!state.workDays[d]) state.workDays[d] = 0;
        state.workDays[d] += 15;
      }
      state.activeSession = null;
      save();
      // update project detail if open
      if (currentProjectId) renderProjectDetail(currentProjectId);
      renderSession();
      alert("Bravo! Passo segnato come fatto.");
    });
    var no = $("#btn-done-no");
    if (no) no.addEventListener("click", function () {
      state.activeSession = null;
      save();
      renderSession();
    });
  }

  // ---------- report ----------
  function renderReport() {
    var box = $("#report-box");
    var days = Object.keys(state.workDays).sort().reverse();
    var totalMin = 0;
    Object.keys(state.workDays).forEach(function (d) { totalMin += state.workDays[d] || 0; });
    var ac = P.allStepsCount(state);
    var html = '<h3>Resoconto</h3>' +
      '<p>Passi fatti: ' + ac.done + ' di ' + ac.total + '</p>' +
      '<p>Minuti lavorati (registrati): ' + totalMin + '</p>' +
      '<p>Giorni in cui hai lavorato: ' + days.length + '</p>' +
      '<h4>Giorni</h4>';
    if (!days.length) {
      html += '<p class="empty">Nessun lavoro registrato ancora.</p>';
    } else {
      html += '<ul class="days-list">' + days.map(function (d) {
        return '<li><strong>' + d + '</strong> — ' + (state.workDays[d] || 0) + ' min</li>';
      }).join("") + '</ul>';
    }
    // per project progress
    html += '<h4>Progresso per progetto</h4>';
    if (!state.projects.length) {
      html += '<p class="empty">Nessun progetto.</p>';
    } else {
      html += state.projects.map(function (p) {
        var pr = Math.round(P.progress(p) * 100);
        return '<div class="project-progress">' +
          '<p><strong>' + esc(p.name) + '</strong> — ' + P.doneCount(p) + '/' + p.steps.length + ' (' + pr + '%)</p>' +
          '<div class="progress-bar"><div class="progress-fill" style="width:' + pr + '%"></div></div>' +
        '</div>';
      }).join("");
    }
    box.innerHTML = html;
  }

  // ---------- project list events ----------
  function bindProjectsList() {
    $("#projects-list").addEventListener("click", function (e) {
      var t = e.target;
      var action = t.getAttribute("data-action");
      var id = t.getAttribute("data-id");
      if (action === "open") openProject(id);
      else if (action === "delete") {
        if (!confirm("Eliminare il progetto e tutti i suoi passi?")) return;
        state.projects = state.projects.filter(function (p) { return p.id !== id; });
        if (state.activeProjectId === id) state.activeProjectId = null;
        save();
        renderProjects();
      }
    });
  }

  // ---------- init ----------
  function init() {
    bindNewProject();
    bindProjectModal();
    bindProjectsList();
    $$(".tabs button").forEach(function (b) {
      b.addEventListener("click", function () { showView(b.getAttribute("data-view")); });
    });
    // resume active session if present
    if (state.activeSession) {
      var s = state.activeSession;
      var elapsed = (Date.now() - s.startTs) / 1000;
      if (elapsed < s.duration) {
        showView("session");
      }
    }
    showView("projects");
    // visibility handling
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible" && timer && state.activeSession) {
        timer.tick();
      }
    });
    // wake lock re-request on visibility
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible" && state.activeSession && timer) {
        timer.requestWakeLock();
      }
    });
  }

  // wait for DOM
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
