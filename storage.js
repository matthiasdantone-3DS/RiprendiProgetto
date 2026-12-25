// storage.js - salvataggio locale per RiprendiProgetto
(function () {
  "use strict";
  const KEY = "riprendi.v1";

  function defaultState() {
    return {
      projects: [],
      activeProjectId: null,
      dailyPlan: null,
      activeSession: null,
      workDays: {}
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return defaultState();
      return Object.assign(defaultState(), parsed);
    } catch (e) {
      return defaultState();
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      console.error("Salvataggio fallito", e);
    }
  }

  function todayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  window.RPStorage = { loadState, saveState, defaultState, todayISO, KEY };
})();
