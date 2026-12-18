/* Mirqah native bridge.
   Does nothing on the web (GitHub Pages). Inside the Android app (Capacitor) it:
   1. lets the Recite screen use the phone's own speech recognition,
   2. schedules Adhan notifications for the daily prayers so they fire even when the app is closed,
   3. hides the "inside another app" notice, which does not apply to the installed app,
   4. refreshes the prayer schedule every time the app is opened or brought back to the front. */
(function (root) {
  "use strict";

  var CHANNEL_ID = "mirqah_adhan";
  var ID_BASE = 41000; // notification ids 41000 to 41069 belong to prayer alerts
  var DAYS_AHEAD = 7;
  var PRAYERS = [
    { key: "fajr", label: "Fajr" },
    { key: "dhuhr", label: "Dhuhr" },
    { key: "asr", label: "Asr" },
    { key: "maghrib", label: "Maghrib" },
    { key: "isha", label: "Isha" }
  ];

  function cap() { return root.Capacitor || null; }
  function isNative() {
    var c = cap();
    try { return !!(c && typeof c.isNativePlatform === "function" && c.isNativePlatform()); } catch (e) { return false; }
  }
  function plugin(name) { var c = cap(); return (c && c.Plugins && c.Plugins[name]) || null; }

  // ---------- pure helper: list of upcoming prayer alerts (also used by the tests) ----------
  // opts: { now: Date, days: n, timesForDay: function (date) { return { fajr: hours, ... } }, deviceOffsetFor: optional }
  function buildPrayerAlerts(opts) {
    var now = opts.now || new Date();
    var days = opts.days || DAYS_AHEAD;
    var out = [];
    for (var d = 0; d < days; d++) {
      var day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, 0, 0, 0, 0);
      var times = opts.timesForDay(day) || {};
      for (var p = 0; p < PRAYERS.length; p++) {
        var h = times[PRAYERS[p].key];
        if (typeof h !== "number" || isNaN(h)) continue;
        var minutes = Math.round(h * 60) % (24 * 60);
        var at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes, 0, 0);
        if (typeof opts.shiftHours === "number" && opts.shiftHours !== 0) {
          at = new Date(at.getTime() + Math.round(opts.shiftHours * 3600 * 1000));
        }
        if (at.getTime() <= now.getTime() + 5000) continue;
        out.push({
          id: ID_BASE + d * 10 + p,
          key: PRAYERS[p].key,
          label: PRAYERS[p].label,
          at: at,
          timeText: opts.formatTime ? opts.formatTime(h) : ""
        });
      }
    }
    return out;
  }

  // ---------- native speech recognition shim ----------
  // Wraps the Capacitor SpeechRecognition plugin in the same shape as the browser Web Speech API,
  // so the existing Recite code in app.js works unchanged inside the Android app.
  function mapError(msg) {
    msg = String(msg || "").toLowerCase();
    if (msg.indexOf("permission") >= 0) return "not-allowed";
    if (msg.indexOf("no match") >= 0 || msg.indexOf("no speech") >= 0) return "no-speech";
    if (msg.indexOf("network") >= 0) return "network";
    if (msg.indexOf("busy") >= 0) return "aborted";
    if (msg.indexOf("not available") >= 0) return "service-not-allowed";
    if (msg.indexOf("audio") >= 0) return "audio-capture";
    return "unknown";
  }

  function makeNativeSpeechRecognition(SR) {
    var active = null;
    function NativeSpeechRecognition() {
      this.lang = "ar-SA";
      this.continuous = false;
      this.interimResults = true;
      this.maxAlternatives = 5;
      this.onstart = null; this.onresult = null; this.onerror = null; this.onend = null;
      this._stopped = false; this._ended = false; this._matches = []; this._err = null;
      this._handles = [];
    }
    NativeSpeechRecognition.prototype._emitResult = function (isFinal) {
      if (!this.onresult || !this._matches.length) return;
      var alts = this._matches.slice(0, 5).map(function (t) { return { transcript: String(t), confidence: 0.9 }; });
      alts.isFinal = !!isFinal;
      var results = [alts];
      try { this.onresult({ results: results, resultIndex: 0 }); } catch (e) { /* ignore */ }
    };
    NativeSpeechRecognition.prototype._finish = function () {
      if (this._ended) return;
      this._ended = true;
      var self = this;
      this._handles.forEach(function (h) { try { h && h.remove && h.remove(); } catch (e) { /* ignore */ } });
      this._handles = [];
      if (active === this) active = null;
      if (this._err && this.onerror) { try { this.onerror({ error: this._err }); } catch (e) { /* ignore */ } }
      if (this.onend) { try { this.onend({}); } catch (e) { /* ignore */ } }
      void self;
    };
    NativeSpeechRecognition.prototype.start = function () {
      var self = this;
      if (active && active !== this) { try { active.abort(); } catch (e) { /* ignore */ } }
      active = this;
      Promise.resolve().then(function () { return SR.requestPermissions ? SR.requestPermissions() : { speechRecognition: "granted" }; }).then(function (perm) {
        if (self._stopped) { self._finish(); return null; }
        var st = perm && (perm.speechRecognition || perm.permission);
        if (st && st !== "granted") { self._err = "not-allowed"; self._finish(); return null; }
        return Promise.all([
          SR.addListener("partialResults", function (data) {
            if (self._ended || !data || !data.matches) return;
            self._matches = data.matches.slice();
            self._emitResult(false);
          }),
          SR.addListener("listeningState", function (data) {
            if (!data) return;
            if (data.status === "started" && self.onstart) { try { self.onstart({}); } catch (e) { /* ignore */ } }
            if (data.status === "stopped") {
              // Give the final result a moment to arrive before ending.
              setTimeout(function () { if (!self._ended) { self._emitResult(true); self._finish(); } }, 700);
            }
          })
        ]).then(function (handles) {
          self._handles = handles;
          if (self._stopped) { try { SR.stop(); } catch (e) { /* ignore */ } }
          return SR.start({
            language: self.lang || "ar-SA",
            maxResults: 5,
            partialResults: true,
            popup: false
          });
        }).then(function (res) {
          // With partialResults true the call resolves straight away on Android.
          if (res && res.matches && res.matches.length) { self._matches = res.matches.slice(); }
        });
      }).catch(function (err) {
        var msg = err && (err.message || err.errorMessage) || String(err || "");
        if (!self._matches.length) self._err = mapError(msg);
        self._emitResult(true);
        self._finish();
      });
    };
    NativeSpeechRecognition.prototype.stop = function () {
      var self = this;
      this._stopped = true;
      try {
        Promise.resolve(SR.stop()).then(function () {
          setTimeout(function () { if (!self._ended) { self._emitResult(true); self._finish(); } }, 1500);
        }, function () { self._emitResult(true); self._finish(); });
      } catch (e) { this._finish(); }
    };
    NativeSpeechRecognition.prototype.abort = function () {
      this._stopped = true;
      try { SR.stop(); } catch (e) { /* ignore */ }
      this.onend = null;
      this._finish();
    };
    return NativeSpeechRecognition;
  }

  function installSpeechShim() {
    if (!isNative()) return false;
    var SR = plugin("SpeechRecognition");
    if (!SR) return false;
    // Inside the Android app always use the phone's own speech recognition.
    root.SpeechRecognition = makeNativeSpeechRecognition(SR);
    try { root.webkitSpeechRecognition = root.SpeechRecognition; } catch (e) { /* ignore */ }
    return true;
  }

  // ---------- Adhan notifications ----------
  var channelReady = false;
  var lastStatus = { scheduled: 0, next: null, permission: "unknown", exact: "unknown" };

  function ensureChannel(LN) {
    if (channelReady) return Promise.resolve();
    return Promise.resolve(LN.createChannel({
      id: CHANNEL_ID,
      name: "Mirqah Adhan",
      description: "Plays the Adhan chime when a prayer time begins.",
      sound: "adhan.wav",
      importance: 5,
      visibility: 1,
      vibration: true,
      lights: true,
      lightColor: "#D4A24C"
    })).then(function () { channelReady = true; }, function () { channelReady = true; });
  }

  function ensurePermission(LN, ask) {
    return Promise.resolve(LN.checkPermissions()).then(function (p) {
      if (p && p.display === "granted") return "granted";
      if (!ask) return (p && p.display) || "prompt";
      return Promise.resolve(LN.requestPermissions()).then(function (r) { return (r && r.display) || "denied"; });
    }).catch(function () { return "unknown"; });
  }

  function cancelPrayerAlerts(LN) {
    return Promise.resolve(LN.getPending()).then(function (res) {
      var list = (res && res.notifications) || [];
      var mine = list.filter(function (n) { return n.id >= ID_BASE && n.id < ID_BASE + 100; }).map(function (n) { return { id: n.id }; });
      if (!mine.length) return null;
      return LN.cancel({ notifications: mine });
    }).catch(function () { return null; });
  }

  // settings: the app settings object. getLocation: function returning the active location.
  function syncPrayerAlerts(settings, getLocation, options) {
    if (!isNative()) return Promise.resolve(null);
    var LN = plugin("LocalNotifications");
    var PR = root.HifzPrayer;
    if (!LN || !PR || !settings) return Promise.resolve(null);
    options = options || {};
    var wantAdhan = !!settings.adhan || !!settings.notifications;
    return cancelPrayerAlerts(LN).then(function () {
      if (!wantAdhan) { lastStatus = { scheduled: 0, next: null, permission: lastStatus.permission, exact: lastStatus.exact, off: true }; return lastStatus; }
      return ensurePermission(LN, !!options.ask).then(function (perm) {
        lastStatus.permission = perm;
        if (perm !== "granted") { lastStatus.scheduled = 0; lastStatus.next = null; return lastStatus; }
        return ensureChannel(LN).then(function () {
          var loc = getLocation();
          var now = new Date();
          var deviceTz = -now.getTimezoneOffset() / 60;
          var locTz = (typeof loc.tz === "number") ? loc.tz : deviceTz;
          var alerts = buildPrayerAlerts({
            now: now,
            days: DAYS_AHEAD,
            shiftHours: deviceTz - locTz,
            formatTime: PR.formatTime,
            timesForDay: function (day) {
              return PR.calculate(day, loc.lat, loc.lng, locTz, settings.prayerMethod || "MWL", settings.prayerAsr || "standard");
            }
          });
          var silent = !settings.adhan; // reminders only, no Adhan chime
          var notifications = alerts.map(function (a) {
            return {
              id: a.id,
              channelId: silent ? undefined : CHANNEL_ID,
              title: "Time for " + a.label,
              body: "It is time for " + a.label + " prayer" + (a.timeText ? " (" + a.timeText + ")" : "") + ".",
              schedule: { at: a.at, allowWhileIdle: true },
              smallIcon: "ic_stat_hifz",
              autoCancel: true,
              extra: { prayer: a.key }
            };
          });
          if (!notifications.length) { lastStatus.scheduled = 0; lastStatus.next = null; return lastStatus; }
          return Promise.resolve(LN.schedule({ notifications: notifications })).then(function () {
            lastStatus.scheduled = notifications.length;
            lastStatus.next = alerts[0];
            if (LN.checkExactNotificationSetting) {
              return Promise.resolve(LN.checkExactNotificationSetting()).then(function (s) { lastStatus.exact = (s && s.exact_alarm) || "unknown"; return lastStatus; }, function () { return lastStatus; });
            }
            return lastStatus;
          });
        });
      });
    }).catch(function (e) {
      lastStatus.error = String(e && e.message || e);
      return lastStatus;
    });
  }


  function testAdhanNotification() {
    if (!isNative()) return Promise.resolve(false);
    var LN = plugin("LocalNotifications");
    if (!LN) return Promise.resolve(false);
    return ensurePermission(LN, true).then(function (perm) {
      if (perm !== "granted") return false;
      return ensureChannel(LN).then(function () {
        return LN.schedule({ notifications: [{
          id: ID_BASE + 99,
          channelId: CHANNEL_ID,
          title: "Mirqah Adhan test",
          body: "Adhan notifications are working on this phone.",
          schedule: { at: new Date(Date.now() + 5000), allowWhileIdle: true },
          smallIcon: "ic_stat_hifz",
          autoCancel: true
        }] });
      }).then(function () { return true; });
    }).catch(function () { return false; });
  }

  function getStatus() { return lastStatus; }

  var api = {
    isNative: isNative,
    plugin: plugin,
    buildPrayerAlerts: buildPrayerAlerts,
    installSpeechShim: installSpeechShim,
    syncPrayerAlerts: syncPrayerAlerts,
    testAdhanNotification: testAdhanNotification,
    getStatus: getStatus,
    mapError: mapError,
    CHANNEL_ID: CHANNEL_ID
  };
  root.HifzNative = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;

  // Run as early as possible so app.js sees the speech shim.
  installSpeechShim();
})(typeof window !== "undefined" ? window : globalThis);
