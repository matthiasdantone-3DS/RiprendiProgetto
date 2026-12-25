// projects.js - modello progetto, passi e scelta del prossimo passo
(function () {
  "use strict";

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  const SIZE_RANK = { piccolo: 0, medio: 1, grande: 2 };
  const SIZE_LABEL = { piccolo: "piccolo", medio: "medio", grande: "grande" };

  function createProject(name, whereLeftOff) {
    return {
      id: uid(),
      name: (name || "").trim(),
      whereLeftOff: (whereLeftOff || "").trim(),
      sfogo: "",
      steps: [],
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
  }

  function createStep(text, size, unlocks) {
    return {
      id: uid(),
      text: (text || "").trim(),
      size: size || "piccolo",
      unlocks: Array.isArray(unlocks) ? unlocks.slice() : [],
      done: false,
      createdAt: Date.now()
    };
  }

  function notDoneSteps(project) {
    return project.steps.filter(function (s) { return !s.done; });
  }

  function doneCount(project) {
    return project.steps.filter(function (s) { return s.done; }).length;
  }

  function progress(project) {
    if (!project.steps.length) return 0;
    return doneCount(project) / project.steps.length;
  }

  // numero di passi non fatti che dipendono da questo passo (lo "sbloccano")
  function unblocksCount(step, project) {
    return project.steps.filter(function (s) {
      return !s.done && Array.isArray(s.dependsOn) && s.dependsOn.indexOf(step.id) !== -1;
    }).length;
  }

  // anche i passi marcati esplicitamente come "sblocca altri" contano
  function unlocksCount(step, project) {
    // passi che questo passo sblocca tramite campo unlocks
    var fromUnlocks = (step.unlocks || []).filter(function (id) {
      var target = project.steps.find(function (s) { return s.id === id; });
      return target && !target.done;
    }).length;
    return fromUnlocks + unblocksCount(step, project);
  }

  function chooseNextStep(project) {
    var candidates = notDoneSteps(project);
    if (!candidates.length) return null;

    // ordinamento: prima il più piccolo; a parità quello che sblocca di più; poi il più vecchio
    var sorted = candidates.slice().sort(function (a, b) {
      var sa = SIZE_RANK[a.size] != null ? SIZE_RANK[a.size] : 1;
      var sb = SIZE_RANK[b.size] != null ? SIZE_RANK[b.size] : 1;
      if (sa !== sb) return sa - sb;
      var ua = unlocksCount(a, project);
      var ub = unlocksCount(b, project);
      if (ua !== ub) return ub - ua;
      return (a.createdAt || 0) - (b.createdAt || 0);
    });

    var chosen = sorted[0];
    var reasons = [];
    var minSize = Math.min.apply(null, candidates.map(function (c) {
      return SIZE_RANK[c.size] != null ? SIZE_RANK[c.size] : 1;
    }));
    var chosenSizeRank = SIZE_RANK[chosen.size] != null ? SIZE_RANK[chosen.size] : 1;
    if (chosenSizeRank === minSize) {
      var smallestCount = candidates.filter(function (c) {
        return (SIZE_RANK[c.size] != null ? SIZE_RANK[c.size] : 1) === minSize;
      }).length;
      if (smallestCount === 1) {
        reasons.push("è il passo più piccolo rimasto");
      } else {
        reasons.push("è tra i passi più piccoli rimasti");
      }
    }
    var uc = unlocksCount(chosen, project);
    if (uc > 0) {
      reasons.push("sblocca " + uc + " altro" + (uc === 1 ? "" : "i") + " passo" + (uc === 1 ? "" : "i"));
    }
    // tie-break check
    var tied = candidates.filter(function (c) {
      var sc = SIZE_RANK[c.size] != null ? SIZE_RANK[c.size] : 1;
      return sc === chosenSizeRank && unlocksCount(c, project) === uc;
    });
    if (tied.length > 1) {
      reasons.push("tra quelli con le stesse caratteristiche è il più vecchio");
    }
    if (reasons.length === 0) reasons.push("è il primo passo disponibile");

    return {
      step: chosen,
      reason: reasons.join("; ") + "."
    };
  }

  function topSteps(project, n) {
    n = n || 3;
    var candidates = notDoneSteps(project).slice().sort(function (a, b) {
      var sa = SIZE_RANK[a.size] != null ? SIZE_RANK[a.size] : 1;
      var sb = SIZE_RANK[b.size] != null ? SIZE_RANK[b.size] : 1;
      if (sa !== sb) return sa - sb;
      var ua = unlocksCount(a, project);
      var ub = unlocksCount(b, project);
      if (ua !== ub) return ub - ua;
      return (a.createdAt || 0) - (b.createdAt || 0);
    });
    return candidates.slice(0, n);
  }

  function allStepsCount(state) {
    var total = 0, done = 0;
    state.projects.forEach(function (p) {
      total += p.steps.length;
      done += p.steps.filter(function (s) { return s.done; }).length;
    });
    return { total: total, done: done };
  }

  window.RPProjects = {
    uid: uid,
    createProject: createProject,
    createStep: createStep,
    notDoneSteps: notDoneSteps,
    doneCount: doneCount,
    progress: progress,
    SIZE_RANK: SIZE_RANK,
    SIZE_LABEL: SIZE_LABEL,
    chooseNextStep: chooseNextStep,
    topSteps: topSteps,
    allStepsCount: allStepsCount,
    unblocksCount: unblocksCount,
    unlocksCount: unlocksCount
  };
})();
