/* Mirqah native bridge.
   Does nothing on the web (GitHub Pages). Inside the Android app (Capacitor) it:
   1. lets the Recite screen use the phone's own speech recognition,
   2. schedules Adhan notifications for the daily prayers so they fire even when the app is closed,
   3. hides the "inside another app" notice, which does not apply to the installed app,
   4. refreshes the prayer schedule every time the app is opened or brought back to the front. */
(function (root) {
  "use strict";

  var CHANNEL_ID = "mirqah_reminder_v1";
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

  var VALID_VOICES = { adhan_makkah: true, adhan_madinah: true, adhan_mishary: true };

  function soundForPrayer(prayerKey, settings) {
    settings = settings || {};
    if (prayerKey === "fajr" && settings.fajrAdhan !== false) return "adhan_fajr";
    return VALID_VOICES[settings.adhanVoice] ? settings.adhanVoice : "adhan_makkah";
  }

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
          timeText: opts.formatTime ? opts.formatTime(h) : "",
          sound: soundForPrayer(PRAYERS[p].key, opts.settings)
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
      this._handles = []; this._startedAt = 0; this._heardStart = false; this._attempts = 0;
      this._starting = false; this._stopRequested = false; this._popup = false;
    }
    function better(oldList, newList) {
      // Keep the richest set of alternatives heard so far, so a short later partial never
      // throws away a longer recitation captured earlier.
      if (!newList || !newList.length) return oldList;
      if (!oldList || !oldList.length) return newList.slice();
      var oldBest = String(oldList[0] || "").trim().split(/\s+/).length;
      var newBest = String(newList[0] || "").trim().split(/\s+/).length;
      if (newBest > oldBest) return newList.slice();
      if (newBest === oldBest && newList.length > oldList.length) return newList.slice();
      var merged = oldList.slice();
      newList.forEach(function (t) { if (merged.indexOf(t) < 0) merged.push(t); });
      return merged.slice(0, 5);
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
      this._handles.forEach(function (h) { try { h && h.remove && h.remove(); } catch (e) { /* ignore */ } });
      this._handles = [];
      if (active === this) active = null;
      // If words were captured, deliver them as a normal result, never as an error.
      if (this._matches.length) this._err = null;
      if (this._err && this.onerror) { try { this.onerror({ error: this._err }); } catch (e) { /* ignore */ } }
      if (this._matches.length) this._emitResult(true);
      if (this.onend) { try { this.onend({}); } catch (e) { /* ignore */ } }
    };
    NativeSpeechRecognition.prototype._doStop = function () {
      var self = this;
      try {
        Promise.resolve(SR.stop()).then(function () {
          setTimeout(function () { if (!self._ended) self._finish(); }, 1500);
        }, function () { if (!self._ended) self._finish(); });
      } catch (e) { this._finish(); }
    };
    NativeSpeechRecognition.prototype._listen = function () {
      var self = this;
      this._attempts++;
      this._starting = true;
      this._startedAt = Date.now();
      return Promise.resolve(SR.start({
        language: this.lang || "ar-SA",
        maxResults: 5,
        partialResults: !this._popup,
        popup: this._popup
      })).then(function (res) {
        self._starting = false;
        if (res && res.matches && res.matches.length) self._matches = better(self._matches, res.matches);
        if (self._popup) {
          // With the popup the call resolves when the dialog closes with the final matches.
          self._finish();
          return;
        }
        if (self._stopRequested && !self._ended) self._doStop();
      }, function (err) {
        self._starting = false;
        var msg = err && (err.message || err.errorMessage) || String(err || "");
        var quick = Date.now() - self._startedAt < 900;
        if (self._matches.length) { self._finish(); return; }
        if (self._stopped) { self._finish(); return; }
        // Immediate failure with no words: try once more, then try the Google voice popup.
        if (quick && self._attempts < 2 && !self._popup) {
          setTimeout(function () { if (!self._ended && !self._stopped) self._listen(); }, 350);
          return;
        }
        if (quick && !self._popup && mapError(msg) !== "not-allowed") {
          self._popup = true;
          setTimeout(function () { if (!self._ended && !self._stopped) self._listen(); }, 200);
          return;
        }
        self._err = mapError(msg);
        self._finish();
      });
    };
    NativeSpeechRecognition.prototype.start = function () {
      var self = this;
      if (active && active !== this) { try { active.abort(); } catch (e) { /* ignore */ } }
      active = this;
      var check = SR.checkPermissions ? Promise.resolve().then(function () { return SR.checkPermissions(); }) : Promise.resolve(null);
      check.catch(function () { return null; }).then(function (cur) {
        var st = cur && (cur.speechRecognition || cur.permission);
        if (st === "granted") return cur;
        return SR.requestPermissions ? SR.requestPermissions() : { speechRecognition: "granted" };
      }).then(function (perm) {
        if (self._stopped) { self._finish(); return null; }
        var st = perm && (perm.speechRecognition || perm.permission);
        if (st && st !== "granted" && st !== "prompt" && st !== "prompt-with-rationale") { self._err = "not-allowed"; self._finish(); return null; }
        return Promise.all([
          SR.addListener("partialResults", function (data) {
            if (self._ended || !data || !data.matches) return;
            self._matches = better(self._matches, data.matches);
            self._emitResult(false);
          }),
          SR.addListener("listeningState", function (data) {
            if (!data || self._ended) return;
            if (data.status === "started") {
              self._heardStart = true;
              if (self.onstart) { try { self.onstart({}); } catch (e) { /* ignore */ } }
            }
            if (data.status === "stopped") {
              // Ignore a stopped event that arrives before listening really began,
              // for example while the recogniser is still starting up.
              if (!self._heardStart && Date.now() - self._startedAt < 800) return;
              // Give the final result a moment to arrive before ending.
              setTimeout(function () { if (!self._ended) self._finish(); }, 900);
            }
          })
        ]).then(function (handles) {
          self._handles = handles;
          return self._listen();
        });
      }).catch(function (err) {
        var msg = err && (err.message || err.errorMessage) || String(err || "");
        if (!self._matches.length) self._err = mapError(msg);
        self._finish();
      });
    };
    NativeSpeechRecognition.prototype.stop = function () {
      this._stopped = true;
      this._stopRequested = true;
      // Never call stop while start is still initialising; do it as soon as start settles.
      if (this._starting) return;
      if (this._popup) return; // popup closes by itself
      this._doStop();
    };
    NativeSpeechRecognition.prototype.abort = function () {
      this._stopped = true;
      if (!this._starting) { try { SR.stop(); } catch (e) { /* ignore */ } }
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

  // ---------- Full Background Adhan + Reminder notifications ----------
  var channelReady = false;
  var lastStatus = { scheduled: 0, next: null, permission: "unknown", exact: "unknown", mode: "none" };

  function ensureReminderChannel(LN) {
    if (channelReady) return Promise.resolve();
    return Promise.resolve(LN.createChannel({
      id: CHANNEL_ID,
      name: "Mirqah Prayer Reminders",
      description: "Silent or standard reminders when a prayer time begins.",
      importance: 4,
      visibility: 1,
      vibration: true,
      lights: true,
      lightColor: "#D4A24C"
    })).then(function () { channelReady = true; }, function () { channelReady = true; });
  }

  function ensurePermission(LN, ask) {
    if (!LN) return Promise.resolve("unknown");
    return Promise.resolve(LN.checkPermissions()).then(function (p) {
      if (p && p.display === "granted") return "granted";
      if (!ask) return (p && p.display) || "prompt";
      return Promise.resolve(LN.requestPermissions()).then(function (r) { return (r && r.display) || "denied"; });
    }).catch(function () { return "unknown"; });
  }

  function cancelPrayerAlerts(LN) {
    var tasks = [];
    var MA = plugin("MirqahAdhan");
    if (MA && MA.cancelAll) {
      tasks.push(Promise.resolve(MA.cancelAll()).catch(function () { return null; }));
    }
    if (LN && LN.getPending) {
      tasks.push(Promise.resolve(LN.getPending()).then(function (res) {
        var list = (res && res.notifications) || [];
        var mine = list.filter(function (n) { return n.id >= ID_BASE && n.id < ID_BASE + 100; }).map(function (n) { return { id: n.id }; });
        if (!mine.length) return null;
        return LN.cancel({ notifications: mine });
      }).catch(function () { return null; }));
    }
    return Promise.all(tasks);
  }

  // settings: the app settings object. getLocation: function returning the active location.
  function syncPrayerAlerts(settings, getLocation, options) {
    if (!isNative()) return Promise.resolve(null);
    var LN = plugin("LocalNotifications");
    var MA = plugin("MirqahAdhan");
    var PR = root.HifzPrayer;
    if ((!LN && !MA) || !PR || !settings) return Promise.resolve(null);
    options = options || {};
    var wantAdhan = !!settings.adhan;
    var wantReminders = !!settings.notifications;
    return cancelPrayerAlerts(LN).then(function () {
      if (!wantAdhan && !wantReminders) {
        lastStatus = { scheduled: 0, next: null, permission: lastStatus.permission, exact: lastStatus.exact, off: true, mode: "off" };
        return lastStatus;
      }
      return ensurePermission(LN, !!options.ask).then(function (perm) {
        lastStatus.permission = perm;
        if (perm !== "granted") {
          lastStatus.scheduled = 0; lastStatus.next = null;
          return lastStatus;
        }
        var loc = getLocation();
        var now = new Date();
        var deviceTz = -now.getTimezoneOffset() / 60;
        var locTz = (typeof loc.tz === "number") ? loc.tz : deviceTz;
        var alerts = buildPrayerAlerts({
          now: now,
          days: DAYS_AHEAD,
          shiftHours: deviceTz - locTz,
          settings: settings,
          formatTime: PR.formatTime,
          timesForDay: function (day) {
            return PR.calculate(day, loc.lat, loc.lng, locTz, settings.prayerMethod || "MWL", settings.prayerAsr || "standard");
          }
        });
        if (!alerts.length) { lastStatus.scheduled = 0; lastStatus.next = null; return lastStatus; }

        if (wantAdhan && MA && MA.schedule) {
          var alarms = alerts.map(function (a) {
            return {
              id: a.id,
              prayer: a.key,
              label: a.label,
              timeText: a.timeText,
              triggerAtMs: a.at.getTime(),
              sound: a.sound
            };
          });
          return Promise.resolve(MA.schedule({ alarms: alarms })).then(function (res) {
            lastStatus.scheduled = (res && typeof res.scheduled === "number") ? res.scheduled : alarms.length;
            lastStatus.next = alerts[0];
            lastStatus.exact = (res && res.exact) || "unknown";
            lastStatus.mode = "full_adhan";
            lastStatus.off = false;
            return lastStatus;
          });
        }

        // Adhan OFF, plain reminders ON: use LocalNotifications
        if (!LN) return lastStatus;
        return ensureReminderChannel(LN).then(function () {
          var notifications = alerts.map(function (a) {
            return {
              id: a.id,
              channelId: CHANNEL_ID,
              title: "Time for " + a.label,
              body: "It is time for " + a.label + " prayer" + (a.timeText ? " (" + a.timeText + ")" : "") + ".",
              schedule: { at: a.at, allowWhileIdle: true },
              smallIcon: "ic_stat_hifz",
              autoCancel: true,
              extra: { prayer: a.key }
            };
          });
          return Promise.resolve(LN.schedule({ notifications: notifications })).then(function () {
            lastStatus.scheduled = notifications.length;
            lastStatus.next = alerts[0];
            lastStatus.mode = "reminder";
            lastStatus.off = false;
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

  function playAdhanNow(sound, label) {
    if (!isNative()) return Promise.resolve(false);
    var MA = plugin("MirqahAdhan");
    if (!MA || !MA.playNow) return Promise.resolve(false);
    return Promise.resolve(MA.playNow({
      prayer: "manual",
      label: label || "Mirqah Adhan",
      sound: sound || "adhan_makkah"
    })).then(function () { return true; }, function () { return false; });
  }

  function stopAdhanNow() {
    if (!isNative()) return Promise.resolve(false);
    var MA = plugin("MirqahAdhan");
    if (!MA || !MA.stop) return Promise.resolve(false);
    return Promise.resolve(MA.stop()).then(function () { return true; }, function () { return false; });
  }

  function scheduleTestAdhan(delayMs, sound, label) {
    if (!isNative()) return Promise.resolve(false);
    var MA = plugin("MirqahAdhan");
    if (!MA || !MA.scheduleTest) return Promise.resolve(false);
    return requestNotificationPermission().then(function (ok) {
      if (!ok) return false;
      return Promise.resolve(MA.scheduleTest({
        delayMs: delayMs || 5000,
        prayer: "test",
        label: label || "Mirqah Adhan Test",
        sound: sound || "adhan_makkah"
      })).then(function () { return true; });
    }).catch(function () { return false; });
  }

  function testAdhanNotification(sound) {
    return scheduleTestAdhan(5000, sound, "Mirqah Adhan Test");
  }

  // Ask for (or confirm) Android notification permission. Resolves to true when granted.
  function requestNotificationPermission() {
    if (!isNative()) return Promise.resolve(false);
    var LN = plugin("LocalNotifications");
    if (!LN) return Promise.resolve(false);
    return ensurePermission(LN, true).then(function (perm) { return perm === "granted"; }, function () { return false; });
  }

  // Send a real Android notification a couple of seconds from now, for the Test notification button.
  function sendTestNotification(delayMs) {
    if (!isNative()) return Promise.resolve(false);
    var LN = plugin("LocalNotifications");
    if (!LN) return Promise.resolve(false);
    return requestNotificationPermission().then(function (ok) {
      if (!ok) return false;
      return ensureReminderChannel(LN).then(function () {
        return LN.schedule({ notifications: [{
          id: ID_BASE + 98,
          channelId: CHANNEL_ID,
          title: "Mirqah Prayer Reminder",
          body: "Test notification working! Prayer alerts are active on this phone.",
          schedule: { at: new Date(Date.now() + (delayMs || 2000)), allowWhileIdle: true },
          smallIcon: "ic_stat_hifz",
          autoCancel: true
        }] });
      }).then(function () { return true; });
    }).catch(function () { return false; });
  }


  // ---------- Native Compass (True North) & GPS Location ----------
  var compassHandle = null;

  function startNativeCompass(lat, lng, onHeading) {
    if (!isNative()) return Promise.resolve(false);
    var MC = plugin("MirqahCompass");
    if (!MC || !MC.startCompass) return Promise.resolve(false);
    return stopNativeCompass().then(function () {
      var addP = MC.addListener
        ? Promise.resolve(MC.addListener("compassHeading", function (data) { if (onHeading) onHeading(data); }))
        : Promise.resolve(null);
      return addP.then(function (handle) {
        compassHandle = handle;
        return Promise.resolve(MC.startCompass({ lat: lat, lng: lng })).then(function (res) {
          return !!(res && res.started);
        });
      });
    }).catch(function () { return false; });
  }

  function stopNativeCompass() {
    if (!isNative()) return Promise.resolve();
    var MC = plugin("MirqahCompass");
    var tasks = [];
    if (compassHandle && compassHandle.remove) {
      tasks.push(Promise.resolve(compassHandle.remove()).catch(function () {}));
    }
    compassHandle = null;
    if (MC && MC.stopCompass) {
      tasks.push(Promise.resolve(MC.stopCompass()).catch(function () {}));
    }
    return Promise.all(tasks);
  }

  function setNativeCompassLocation(lat, lng) {
    if (!isNative()) return Promise.resolve();
    var MC = plugin("MirqahCompass");
    if (!MC || !MC.setLocation) return Promise.resolve();
    return Promise.resolve(MC.setLocation({ lat: lat, lng: lng })).catch(function () {});
  }

  function getNativeLocation() {
    if (!isNative()) return Promise.reject(new Error("Not running in native app"));
    var MC = plugin("MirqahCompass");
    if (!MC || !MC.getCurrentLocation) return Promise.reject(new Error("Native location plugin unavailable"));
    return Promise.resolve(MC.getCurrentLocation());
  }

  // ---------- native Arabic text to speech (Arabic Tutor: Hear letter, Hear, Hear sound) ----------
  // Android WebView has no window.speechSynthesis, so inside the app the Arabic Tutor speaks
  // through the phone's own text to speech engine via MirqahSpeechPlugin.
  function canSpeakArabicNatively() {
    if (!isNative()) return false;
    var SP = plugin("MirqahSpeech");
    return !!(SP && SP.speakArabic);
  }

  // Resolves { spoken: boolean, reason?: string }. Never rejects.
  function speakArabicNative(text, rate) {
    var SP = plugin("MirqahSpeech");
    if (!isNative() || !SP || !SP.speakArabic) return Promise.resolve({ spoken: false, reason: "not_native" });
    var opts = { text: String(text || "") };
    if (typeof rate === "number" && rate > 0) opts.rate = rate;
    try {
      return Promise.resolve(SP.speakArabic(opts)).then(function (res) {
        return res || { spoken: false, reason: "empty_result" };
      }, function (err) {
        return { spoken: false, reason: "error", message: String((err && (err.message || err.errorMessage)) || err || "") };
      });
    } catch (e) {
      return Promise.resolve({ spoken: false, reason: "error" });
    }
  }

  function stopArabicSpeech() {
    var SP = plugin("MirqahSpeech");
    if (!isNative() || !SP || !SP.stopSpeech) return Promise.resolve();
    return Promise.resolve(SP.stopSpeech()).catch(function () {});
  }

  // ---------- native background Quran recitation (MirqahAudioPlugin + MirqahRecitationService) ----------
  // Keeps recitation playing with the screen off, auto-advances ayahs and repeats natively,
  // handles audio focus / calls / Adhan, and resumes from the exact ayah and millisecond position.
  function canUseNativeAudio() {
    if (!isNative()) return false;
    var MA = plugin("MirqahAudio");
    return !!(MA && MA.playQueue);
  }

  function buildRecitationQueue(items, opts) {
    opts = opts || {};
    var out = [];
    if (!Array.isArray(items) || !items.length) return out;
    var reciterName = opts.reciterName || "Mirqah Recitation";
    var kind = opts.kind || "";
    var startsWithBism = typeof opts.startsWithBismillah === "function" ? opts.startsWithBismillah : function () { return false; };
    if (opts.bismillah && startsWithBism(items[0].s, items[0].a) && opts.bismillahUrl) {
      out.push({
        url: opts.bismillahUrl,
        surah: items[0].s,
        ayah: 0,
        bismillah: true,
        title: "Bismillah",
        subtitle: reciterName,
        kind: kind
      });
    }
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var sName = typeof opts.surahNameFor === "function" ? opts.surahNameFor(it.s) : ("Surah " + it.s);
      var url = it.url || (typeof opts.urlFor === "function" ? opts.urlFor(it) : "");
      if (!url) continue;
      out.push({
        url: url,
        surah: it.s,
        ayah: it.a,
        bismillah: !!it.bismillah,
        title: it.bismillah ? "Bismillah" : (sName + ", Ayah " + it.a),
        subtitle: reciterName,
        kind: it.kind || kind
      });
    }
    return out;
  }

  function resolveResumeStart(queue, bookmark, opts) {
    opts = opts || {};
    var fresh = { resumed: false, startIndex: 0, startRepeat: 1, startPositionMs: 0 };
    if (!Array.isArray(queue) || !queue.length || !bookmark) return fresh;
    if (opts.queueId && bookmark.queueId !== opts.queueId) return fresh;
    if (opts.reciter && bookmark.reciter && bookmark.reciter !== opts.reciter) return fresh;

    var idx = -1;
    if (typeof bookmark.index === "number" && bookmark.index >= 0 && bookmark.index < queue.length) {
      var cand = queue[bookmark.index];
      if (cand.surah === bookmark.surah && cand.ayah === bookmark.ayah && !!cand.bismillah === !!bookmark.bismillah) {
        idx = bookmark.index;
      }
    }
    if (idx < 0) {
      for (var i = 0; i < queue.length; i++) {
        if (queue[i].surah === bookmark.surah && queue[i].ayah === bookmark.ayah && !!queue[i].bismillah === !!bookmark.bismillah) {
          idx = i;
          break;
        }
      }
    }
    if (idx < 0) return fresh;

    var pos = typeof bookmark.positionMs === "number" && bookmark.positionMs > 0 ? Math.floor(bookmark.positionMs) : 0;
    var maxRep = Math.max(1, opts.repeatEach || 1);
    var rep = typeof bookmark.repeat === "number" ? Math.max(1, Math.min(maxRep, Math.floor(bookmark.repeat))) : 1;
    if (idx === 0 && rep === 1 && pos < 800) return fresh;
    return { resumed: true, startIndex: idx, startRepeat: rep, startPositionMs: pos };
  }

  function playNativeQueue(opts) {
    var MA = plugin("MirqahAudio");
    if (!isNative() || !MA || !MA.playQueue) return Promise.reject(new Error("Native audio unavailable"));
    return Promise.resolve(MA.playQueue(opts || {}));
  }

  function pauseNativeAudio() {
    var MA = plugin("MirqahAudio");
    if (!isNative() || !MA || !MA.pause) return Promise.resolve();
    return Promise.resolve(MA.pause()).catch(function () {});
  }

  function resumeNativeAudio() {
    var MA = plugin("MirqahAudio");
    if (!isNative() || !MA || !MA.resume) return Promise.resolve();
    return Promise.resolve(MA.resume()).catch(function () {});
  }

  function stopNativeAudio() {
    var MA = plugin("MirqahAudio");
    if (!isNative() || !MA || !MA.stop) return Promise.resolve();
    return Promise.resolve(MA.stop()).catch(function () {});
  }

  function nextNativeAudio() {
    var MA = plugin("MirqahAudio");
    if (!isNative() || !MA || !MA.next) return Promise.resolve();
    return Promise.resolve(MA.next()).catch(function () {});
  }

  function prevNativeAudio() {
    var MA = plugin("MirqahAudio");
    if (!isNative() || !MA || !MA.previous) return Promise.resolve();
    return Promise.resolve(MA.previous()).catch(function () {});
  }

  function setNativeAudioSpeed(speed) {
    var MA = plugin("MirqahAudio");
    if (!isNative() || !MA || !MA.setSpeed) return Promise.resolve();
    return Promise.resolve(MA.setSpeed({ speed: speed })).catch(function () {});
  }

  function seekNativeAudio(positionMs) {
    var MA = plugin("MirqahAudio");
    if (!isNative() || !MA || !MA.seekTo) return Promise.resolve();
    return Promise.resolve(MA.seekTo({ positionMs: Math.max(0, Math.floor(positionMs || 0)) })).catch(function () {});
  }

  function getNativeAudioState() {
    var MA = plugin("MirqahAudio");
    if (!isNative() || !MA || !MA.getState) return Promise.resolve(null);
    return Promise.resolve(MA.getState()).catch(function () { return null; });
  }

  function onNativeAudioChange(onState, onTrack) {
    var MA = plugin("MirqahAudio");
    if (!isNative() || !MA || !MA.addListener) return function () {};
    var handles = [];
    if (onState) {
      Promise.resolve(MA.addListener("playbackState", onState)).then(function (h) { if (h) handles.push(h); }, function () {});
    }
    if (onTrack) {
      Promise.resolve(MA.addListener("trackChanged", onTrack)).then(function (h) { if (h) handles.push(h); }, function () {});
    }
    return function () {
      handles.forEach(function (h) { try { h && h.remove && h.remove(); } catch (e) { /* ignore */ } });
      handles = [];
    };
  }

  function getStatus() { return lastStatus; }

  var api = {
    isNative: isNative,
    plugin: plugin,
    soundForPrayer: soundForPrayer,
    buildPrayerAlerts: buildPrayerAlerts,
    installSpeechShim: installSpeechShim,
    syncPrayerAlerts: syncPrayerAlerts,
    playAdhanNow: playAdhanNow,
    stopAdhanNow: stopAdhanNow,
    scheduleTestAdhan: scheduleTestAdhan,
    testAdhanNotification: testAdhanNotification,
    requestNotificationPermission: requestNotificationPermission,
    sendTestNotification: sendTestNotification,
    startNativeCompass: startNativeCompass,
    stopNativeCompass: stopNativeCompass,
    setNativeCompassLocation: setNativeCompassLocation,
    getNativeLocation: getNativeLocation,
    canSpeakArabicNatively: canSpeakArabicNatively,
    speakArabic: speakArabicNative,
    stopArabicSpeech: stopArabicSpeech,
    canUseNativeAudio: canUseNativeAudio,
    buildRecitationQueue: buildRecitationQueue,
    resolveResumeStart: resolveResumeStart,
    playNativeQueue: playNativeQueue,
    pauseNativeAudio: pauseNativeAudio,
    resumeNativeAudio: resumeNativeAudio,
    stopNativeAudio: stopNativeAudio,
    nextNativeAudio: nextNativeAudio,
    prevNativeAudio: prevNativeAudio,
    setNativeAudioSpeed: setNativeAudioSpeed,
    seekNativeAudio: seekNativeAudio,
    getNativeAudioState: getNativeAudioState,
    onNativeAudioChange: onNativeAudioChange,
    getStatus: getStatus,
    mapError: mapError,
    CHANNEL_ID: CHANNEL_ID
  };
  root.HifzNative = api;
  if (!root.MirqahNative) root.MirqahNative = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;

  // Run as early as possible so app.js sees the speech shim.
  installSpeechShim();
})(typeof window !== "undefined" ? window : globalThis);
