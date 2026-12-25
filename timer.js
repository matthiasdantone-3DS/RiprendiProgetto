// timer.js - timer di sessione da 15 minuti, robusto a tab in background
(function () {
  "use strict";
  const DURATION = 15 * 60; // secondi

  function Timer(onTick, onComplete) {
    this.onTick = onTick;
    this.onComplete = onComplete;
    this.interval = null;
    this.startTs = null;
    this.duration = DURATION;
    this.sessionMeta = null;
    this.wakeLock = null;
    this.completed = false;
  }

  Timer.prototype.requestWakeLock = async function () {
    try {
      if ("wakeLock" in navigator) {
        this.wakeLock = await navigator.wakeLock.request("screen");
      }
    } catch (e) {
      this.wakeLock = null;
    }
  };

  Timer.prototype.releaseWakeLock = function () {
    try {
      if (this.wakeLock) this.wakeLock.release();
    } catch (e) {}
    this.wakeLock = null;
  };

  Timer.prototype.start = function (sessionMeta) {
    this.stop();
    this.completed = false;
    this.sessionMeta = sessionMeta || null;
    this.startTs = Date.now();
    this.duration = DURATION;
    this.requestWakeLock();
    this.tick();
    this.interval = setInterval(this.tick.bind(this), 1000);
  };

  Timer.prototype.resume = function (startTs, duration, sessionMeta) {
    this.stop();
    this.completed = false;
    this.sessionMeta = sessionMeta || null;
    this.startTs = startTs;
    this.duration = duration || DURATION;
    this.requestWakeLock();
    this.tick();
    this.interval = setInterval(this.tick.bind(this), 1000);
  };

  Timer.prototype.tick = function () {
    if (this.completed) return;
    var elapsed = (Date.now() - this.startTs) / 1000;
    var remaining = this.duration - elapsed;
    if (remaining <= 0) {
      remaining = 0;
      this.completed = true;
      this.stopInterval();
      this.releaseWakeLock();
      if (this.onTick) this.onTick(remaining, this.duration);
      if (this.onComplete) this.onComplete(this.sessionMeta, this.startTs);
      return;
    }
    if (this.onTick) this.onTick(remaining, elapsed);
  };

  Timer.prototype.stopInterval = function () {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  };

  Timer.prototype.stop = function () {
    this.stopInterval();
    this.releaseWakeLock();
    this.completed = false;
  };

  Timer.prototype.elapsed = function () {
    if (!this.startTs) return 0;
    return (Date.now() - this.startTs) / 1000;
  };

  Timer.prototype.remaining = function () {
    if (!this.startTs) return this.duration;
    return Math.max(0, this.duration - (Date.now() - this.startTs) / 1000);
  };

  window.RPTimer = { Timer: Timer, DURATION: DURATION };
})();
