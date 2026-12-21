(function () {
  "use strict";
  var L = window.HifzLib;
  var TJ = window.HifzTajweed;
  var PR = window.HifzPrayer;
  var AR = window.HifzArabic;
  var SURAHS = window.SURAHS;
  var API = "https://api.alquran.cloud/v1/surah/";
  var AUDIO = "https://cdn.islamic.network/quran/audio/128/ar.alafasy/";
  var ADHAN_URL = "https://cdn.aladhan.com/audio/adhans/a1.mp3";
  var KEY = "hifzrafiq.v1";

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function today() { return L.dateStr(new Date()); }
  function arNum(n) { return String(n).replace(/\d/g, function (d) { return "٠١٢٣٤٥٦٧٨٩"[d]; }); }
  function surahOf(n) { return SURAHS[n - 1]; }
  function globalNo(s, a) { return surahOf(s).s + a - 1; }
  function key(s, a) { return s + ":" + a; }
  function ref(s, a) { return surahOf(s).en + ", ayah " + a; }

  // ---------- storage ----------
  var state = load();
  function defaults() {
    return {
      v: 2,
      settings: {
        daily: 5,
        repeat: 3,
        tajweed: true,
        recLang: "ar-SA",
        prayerCity: "abuja",
        prayerGeo: null,
        prayerMethod: "MWL",
        prayerAsr: "standard",
        adhan: true,
        adhanVoice: "adhan_makkah",
        fajrAdhan: true,
        notifications: false,
        reciter: "ar.alafasy"
      },
      planSaved: false,
      plan: { surah: 1, ayah: 1 },
      memorised: {},
      days: [],
      current: { surah: 1, ayah: 1 },
      arabicStars: 0
    };
  }
  function load() {
    var d = defaults();
    try {
      var raw = JSON.parse(localStorage.getItem(KEY) || "null");
      if (raw && typeof raw === "object") {
        d.settings = Object.assign(d.settings, raw.settings || {});
        d.plan = Object.assign(d.plan, raw.plan || {});
        d.memorised = raw.memorised || {};
        d.days = Array.isArray(raw.days) ? raw.days : [];
        d.current = Object.assign(d.current, raw.current || {});
        if (typeof raw.arabicStars === "number") d.arabicStars = raw.arabicStars;
        if (typeof raw.planSaved === "boolean") d.planSaved = raw.planSaved;
        else if (raw.plan && (raw.plan.surah !== 1 || raw.plan.ayah !== 1 || (raw.settings && raw.settings.daily && raw.settings.daily !== 5))) d.planSaved = true;
      }
    } catch (e) { /* ignore */ }
    return d;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { toast("Could not save your progress on this device."); } }
  function markStudied() { var t = today(); if (state.days.indexOf(t) < 0) { state.days.push(t); state.days = state.days.slice(-400); } }

  var toastTimer;
  function toast(msg) {
    var t = $("toast"); t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, 2800);
  }

  // ---------- surah text (cached) ----------
  var memCache = {};
  function getSurah(n) {
    if (memCache[n]) return Promise.resolve(memCache[n]);
    try {
      var c = JSON.parse(localStorage.getItem("hr.s." + n) || "null");
      if (c && c.ar && c.ar.length === surahOf(n).c) { memCache[n] = c; return Promise.resolve(c); }
    } catch (e) { /* ignore */ }
    return fetch(API + n + "/editions/quran-uthmani,en.sahih").then(function (r) {
      if (!r.ok) throw new Error("http " + r.status);
      return r.json();
    }).then(function (j) {
      var ar = j.data[0].ayahs.map(function (a) { return a.text; });
      var en = j.data[1].ayahs.map(function (a) { return a.text.replace(/\s*[–—]+\s*/g, ", ").replace(/\s+-+\s+/g, ", ").replace(/[\s,]*-+\s*$/, ".").replace(/,\s*,/g, ","); });
      ar = ar.map(function (t, i) { return L.stripBismillah(t, n, i + 1); });
      var out = { ar: ar, en: en };
      memCache[n] = out;
      try { localStorage.setItem("hr.s." + n, JSON.stringify(out)); } catch (e) { /* quota */ }
      return out;
    });
  }
  function offlineMsg() { return "Could not load this surah. Please check your internet connection and try again."; }

  // ---------- audio ----------
  // Inside the Android app, recitation runs in MirqahRecitationService (native foreground MediaPlayer)
  // so it keeps playing smoothly when the screen closes, auto-advances ayahs with a natural 1.2s pause,
  // auto-resumes after transient interruptions, and continues from the exact ayah and position.
  // On the web/PWA, two HTML5 audio players take turns with the same 1.2s pause and bookmark resume.
  var SURAH_STARTS = SURAHS.map(function (x) { return x.s; });
  var VERSE_GAP_MS = 1200;
  var BOOKMARK_KEY = "hifzrafiq.audioBookmark.v1";

  function reciterId() { return L.reciterById(state.settings.reciter || L.DEFAULT_RECITER).id; }
  function reciterName() { return L.reciterById(state.settings.reciter || L.DEFAULT_RECITER).name; }
  function ayahUrl(s, a) { return L.audioUrl(reciterId(), s, a, SURAH_STARTS); }
  function bismillahUrl() { return L.audioUrl(reciterId(), 1, 1, SURAH_STARTS); }
  function itemUrl(it) { return it.bismillah ? bismillahUrl() : ayahUrl(it.s, it.a); }

  function loadAudioBookmark() {
    try {
      var raw = JSON.parse(localStorage.getItem(BOOKMARK_KEY) || "null");
      return raw && typeof raw === "object" ? raw : null;
    } catch (e) { return null; }
  }
  function saveAudioBookmark(bm) {
    if (!bm) return;
    try { localStorage.setItem(BOOKMARK_KEY, JSON.stringify(bm)); } catch (e) { /* ignore */ }
  }
  function clearAudioBookmark() {
    try { localStorage.removeItem(BOOKMARK_KEY); } catch (e) { /* ignore */ }
  }

  function makeQueueId(items, opts) {
    opts = opts || {};
    if (!items || !items.length) return "";
    if (opts.kind === "surah") return "surah:" + items[0].s;
    if (opts.kind === "range") return "range:" + items[0].s + ":" + items[0].a + "-" + items[items.length - 1].a + ":r" + Math.max(1, opts.repeatEach || 1);
    if (items.length === 1) return "single:" + items[0].s + ":" + items[0].a;
    return "list:" + items[0].s + ":" + items[0].a + ":" + items.length;
  }

  function buildTracks(items, opts) {
    opts = opts || {};
    var N = window.HifzNative || window.MirqahNative;
    var qOpts = {
      bismillah: !!opts.bismillah,
      kind: opts.kind || "",
      reciterName: reciterName(),
      bismillahUrl: bismillahUrl(),
      startsWithBismillah: L.startsWithBismillah,
      surahNameFor: function (n) { return surahOf(n) ? surahOf(n).en : ("Surah " + n); },
      urlFor: itemUrl
    };
    if (N && typeof N.buildRecitationQueue === "function") {
      return N.buildRecitationQueue(items, qOpts);
    }
    var out = [];
    if (qOpts.bismillah && items.length && L.startsWithBismillah(items[0].s, items[0].a)) {
      out.push({ url: bismillahUrl(), surah: items[0].s, ayah: 0, bismillah: true, title: "Bismillah", subtitle: qOpts.reciterName, kind: qOpts.kind });
    }
    items.forEach(function (it) {
      out.push({ url: itemUrl(it), surah: it.s, ayah: it.a, bismillah: !!it.bismillah, title: ref(it.s, it.a), subtitle: qOpts.reciterName, kind: opts.kind || "" });
    });
    return out;
  }

  function resolveResume(tracks, queueId, repeatEach) {
    var N = window.HifzNative || window.MirqahNative;
    var bm = loadAudioBookmark();
    if (N && typeof N.resolveResumeStart === "function") {
      return N.resolveResumeStart(tracks, bm, { queueId: queueId, reciter: reciterId(), repeatEach: repeatEach });
    }
    return { resumed: false, startIndex: 0, startRepeat: 1, startPositionMs: 0 };
  }

  var players = [new Audio(), new Audio()];
  players.forEach(function (p) { p.preload = "auto"; });
  var audio = players[0];
  var queue = [], qi = 0, curRepeat = 1, curRepeatEach = 1, activeQueueId = "";
  var playingCb = null, playToken = 0, isPaused = false, currentItem = null;
  var gapTimer = null;
  var nativeAudioActive = false;

  function useNativeAudio() {
    var N = window.HifzNative || window.MirqahNative;
    return !!(N && typeof N.canUseNativeAudio === "function" && N.canUseNativeAudio());
  }

  function clearGapTimer() {
    if (gapTimer) { clearTimeout(gapTimer); gapTimer = null; }
  }

  function clearHighlights() {
    document.querySelectorAll(".item.playing").forEach(function (n) { n.classList.remove("playing"); });
    document.querySelectorAll(".bismillah.playing").forEach(function (n) { n.classList.remove("playing"); });
  }

  function stopAudio(opts) {
    opts = opts || {};
    playToken++;
    clearGapTimer();
    queue = [];
    qi = 0;
    isPaused = false;
    currentItem = null;
    if (!opts.keepBookmark) clearAudioBookmark();
    players.forEach(function (p) { try { p.pause(); } catch (e) { /* ignore */ } });
    if (nativeAudioActive || (useNativeAudio() && !opts.skipNative)) {
      nativeAudioActive = false;
      var N = window.HifzNative || window.MirqahNative;
      if (N && N.stopNativeAudio) N.stopNativeAudio();
    }
    if (playingCb) playingCb(null);
    playingCb = null;
    clearHighlights();
    updatePlayButtons();
  }

  function pauseAudio() {
    if (!currentItem || isPaused) return;
    isPaused = true;
    clearGapTimer();
    if (nativeAudioActive && useNativeAudio()) {
      var N = window.HifzNative || window.MirqahNative;
      if (N && N.pauseNativeAudio) N.pauseNativeAudio();
      updatePlayButtons();
      return;
    }
    try { audio.pause(); } catch (e) { /* ignore */ }
    var posMs = Math.max(0, Math.floor((audio.currentTime || 0) * 1000));
    if (activeQueueId) {
      saveAudioBookmark({
        queueId: activeQueueId,
        surah: currentItem.s,
        ayah: currentItem.a,
        bismillah: !!currentItem.bismillah,
        index: Math.max(0, qi),
        repeat: curRepeat,
        repeatEach: curRepeatEach,
        repeatQueue: false,
        positionMs: posMs,
        reciter: reciterId(),
        speed: 1,
        updatedAt: Date.now()
      });
    }
    updatePlayButtons();
  }

  function resumeAudio() {
    if (!isPaused) return;
    isPaused = false;
    if (nativeAudioActive && useNativeAudio()) {
      var N = window.HifzNative || window.MirqahNative;
      if (N && N.resumeNativeAudio) N.resumeNativeAudio();
      updatePlayButtons();
      return;
    }
    var token = playToken;
    var p = audio.play();
    if (p && p.catch) p.catch(function () { if (token === playToken) { toast("Audio could not play. Audio needs an internet connection."); stopAudio({ keepBookmark: true }); } });
    updatePlayButtons();
  }

  function isPlaying() { return !!currentItem && !isPaused; }

  function playerHolding(url) {
    for (var i = 0; i < players.length; i++) {
      if (players[i]._url === url) return i;
    }
    return -1;
  }
  function prefetchNextWeb() {
    if (qi + 1 >= queue.length) return;
    var url = queue[qi + 1].url;
    if (audio._url === url) return;
    var other = players[1 - players.indexOf(audio)];
    if (other._url === url) return;
    try { other._url = url; other.src = url; other.load(); } catch (e) { /* ignore */ }
  }

  function applyNativeAudioState(ev) {
    if (!ev || typeof ev !== "object") return;
    var st = ev.state || "idle";
    if (ev.reason === "ayah_skipped") {
      toast("One ayah could not load. Continuing with the next one.");
    }
    if (st === "playing" || st === "loading" || st === "paused") {
      nativeAudioActive = true;
      isPaused = st === "paused";
      if (ev.queueId) activeQueueId = ev.queueId;
      if (ev.item && typeof ev.item === "object") {
        currentItem = {
          s: ev.item.surah,
          a: ev.item.ayah,
          bismillah: !!ev.item.bismillah,
          kind: ev.item.kind || ""
        };
        if (playingCb) playingCb(currentItem);
        else markPlaying(currentItem);
        highlightBismillah(currentItem);
        if (activeQueueId) {
          saveAudioBookmark({
            queueId: activeQueueId,
            surah: currentItem.s,
            ayah: currentItem.a,
            bismillah: !!currentItem.bismillah,
            index: typeof ev.index === "number" ? ev.index : 0,
            repeat: typeof ev.repeat === "number" ? ev.repeat : 1,
            repeatEach: typeof ev.repeatEach === "number" ? ev.repeatEach : 1,
            repeatQueue: !!ev.repeatQueue,
            positionMs: typeof ev.positionMs === "number" ? ev.positionMs : 0,
            reciter: reciterId(),
            speed: typeof ev.speed === "number" ? ev.speed : 1,
            updatedAt: Date.now()
          });
        }
      }
      updatePlayButtons();
      return;
    }
    if (st === "ended" || st === "idle" || st === "error") {
      nativeAudioActive = false;
      isPaused = false;
      currentItem = null;
      if (st === "ended" || ev.reason === "stopped") clearAudioBookmark();
      if (st === "error") toast(ev.reason || "Audio could not load. Audio needs an internet connection.");
      if (playingCb) playingCb(null);
      clearHighlights();
      updatePlayButtons();
    }
  }

  function syncNativeAudioFromService() {
    if (!useNativeAudio()) return;
    var N = window.HifzNative || window.MirqahNative;
    if (!N || !N.getNativeAudioState) return;
    N.getNativeAudioState().then(function (st) {
      if (st && (st.state === "playing" || st.state === "loading" || st.state === "paused" || nativeAudioActive)) {
        applyNativeAudioState(st);
      }
    }, function () { /* ignore */ });
  }

  // items: [{s, a}], repeat: times each ayah repeats.
  // opts.bismillah: play Bismillah first (used when starting a surah from ayah 1).
  function playList(items, repeat, onChange, opts) {
    stopAudio({ keepBookmark: true, skipNative: true });
    stopAdhanSafe();
    opts = opts || {};
    var rep = Math.max(1, repeat || 1);
    var tracks = buildTracks(items, opts);
    if (!tracks.length) return;
    var qid = makeQueueId(items, { kind: opts.kind, repeatEach: rep });
    var start = opts.fromStart ? { resumed: false, startIndex: 0, startRepeat: 1, startPositionMs: 0 } : resolveResume(tracks, qid, rep);

    activeQueueId = qid;
    playingCb = onChange || null;
    curRepeatEach = rep;

    if (useNativeAudio()) {
      var N = window.HifzNative || window.MirqahNative;
      nativeAudioActive = true;
      isPaused = false;
      var firstTrack = tracks[start.startIndex] || tracks[0];
      currentItem = { s: firstTrack.surah, a: firstTrack.ayah, bismillah: !!firstTrack.bismillah, kind: firstTrack.kind || opts.kind || "" };
      if (playingCb) playingCb(currentItem);
      highlightBismillah(currentItem);
      updatePlayButtons();
      if (start.resumed) {
        toast("Continuing " + (firstTrack.bismillah ? "Bismillah" : ref(firstTrack.surah, firstTrack.ayah)));
      }
      N.playNativeQueue({
        items: tracks,
        startIndex: start.startIndex,
        startRepeat: start.startRepeat,
        startPositionMs: start.startPositionMs,
        speed: opts.speed || 1.0,
        repeatEach: rep,
        repeatQueue: !!opts.repeatQueue,
        queueId: qid
      }).catch(function () {
        nativeAudioActive = false;
        toast("Audio could not play. Audio needs an internet connection.");
        stopAudio({ keepBookmark: true });
      });
      return;
    }

    // Web / PWA fallback with dual-player preloading, 1.2s verse gap, and bookmark resume.
    var token = playToken;
    queue = tracks;
    qi = start.startIndex;
    curRepeat = start.startRepeat;
    var pendingSeekSec = start.startPositionMs > 0 ? start.startPositionMs / 1000 : 0;
    var errorsInRow = 0;

    if (start.resumed && tracks[qi]) {
      toast("Continuing " + (tracks[qi].bismillah ? "Bismillah" : ref(tracks[qi].surah, tracks[qi].ayah)));
    }

    function finish() {
      clearGapTimer();
      clearAudioBookmark();
      if (playingCb) playingCb(null);
      playingCb = null; currentItem = null;
      clearHighlights();
      updatePlayButtons();
    }

    function playCurrent(seekSec) {
      if (token !== playToken) return;
      if (qi >= queue.length) { finish(); return; }
      var tr = queue[qi];
      var it = { s: tr.surah, a: tr.ayah, bismillah: !!tr.bismillah, kind: tr.kind || opts.kind || "" };
      var url = tr.url;
      var idx = playerHolding(url);
      if (idx < 0) {
        idx = 1 - players.indexOf(audio);
        players[idx]._url = url;
        players[idx].src = url;
      }
      audio = players[idx];
      currentItem = it;
      if (playingCb) playingCb(it);
      highlightBismillah(it);
      saveAudioBookmark({
        queueId: qid,
        surah: it.s,
        ayah: it.a,
        bismillah: !!it.bismillah,
        index: qi,
        repeat: curRepeat,
        repeatEach: rep,
        repeatQueue: !!opts.repeatQueue,
        positionMs: Math.max(0, Math.floor((seekSec || 0) * 1000)),
        reciter: reciterId(),
        speed: 1,
        updatedAt: Date.now()
      });

      var appliedSeek = false;
      function applySeek() {
        if (appliedSeek) return;
        appliedSeek = true;
        try { audio.currentTime = seekSec > 0 ? seekSec : 0; } catch (e) { /* ignore */ }
      }
      if (audio.readyState >= 1) applySeek();
      else audio.onloadedmetadata = applySeek;

      audio.onended = function () {
        if (token !== playToken || isPaused) return;
        errorsInRow = 0;
        clearGapTimer();
        var shouldRepeat = !tr.bismillah && curRepeat < rep;
        if (!shouldRepeat) prefetchNextWeb();
        gapTimer = setTimeout(function () {
          gapTimer = null;
          if (token !== playToken || isPaused) return;
          if (shouldRepeat) {
            curRepeat++;
            playCurrent(0);
          } else if (qi + 1 < queue.length) {
            qi++;
            curRepeat = 1;
            playCurrent(0);
          } else if (opts.repeatQueue && queue.length) {
            qi = 0;
            curRepeat = 1;
            playCurrent(0);
          } else {
            finish();
          }
        }, VERSE_GAP_MS);
      };
      audio.onerror = function () {
        if (token !== playToken) return;
        errorsInRow++;
        audio._url = null;
        if (errorsInRow >= 3 || qi + 1 >= queue.length) {
          toast("Audio could not load. Audio needs an internet connection.");
          stopAudio({ keepBookmark: true });
          return;
        }
        toast("One ayah could not load. Continuing with the next one.");
        qi++;
        curRepeat = 1;
        playCurrent(0);
      };
      var p = audio.play();
      if (p && p.catch) p.catch(function (err) {
        if (token !== playToken || isPaused) return;
        if (err && err.name === "AbortError") return;
        toast("Audio could not play. Audio needs an internet connection.");
        stopAudio({ keepBookmark: true });
      });
      prefetchNextWeb();
      updatePlayButtons();
    }

    playCurrent(pendingSeekSec);
  }

  function highlightBismillah(it) {
    document.querySelectorAll(".bismillah.playing").forEach(function (n) { n.classList.remove("playing"); });
    if (!it || !it.bismillah) return;
    ["bismillah", "recBismillah", "studyBismillah"].forEach(function (id) {
      var n = $(id); if (n && !n.hidden) n.classList.add("playing");
    });
  }
  function playBismillahOnly() {
    playList([{ s: 1, a: 1, bismillah: true }], 1, null, { bismillah: false, fromStart: true });
  }
  function stopAdhanSafe() { try { if (typeof stopAdhan === "function") stopAdhan(); } catch (e) { /* ignore */ } }

  // Play surah / Play range buttons turn into Pause while playing, Resume while paused,
  // or Continue (ayah X) when a saved bookmark is ready to pick up where it stopped.
  function updatePlayButtons() {
    var surahBtn = $("playSurah"), rangeBtn = $("playRange");
    if (!surahBtn || !rangeBtn) return;
    var active = !!currentItem && currentItem.kind;
    var bm = loadAudioBookmark();
    var sameRec = bm && bm.reciter === reciterId();
    var hasSurahBm = sameRec && bm.queueId === ("surah:" + curSurah) && (bm.index > 0 || (bm.positionMs || 0) >= 800);
    var rf = $("rangeFrom") ? +$("rangeFrom").value : 1;
    var rt = $("rangeTo") ? +$("rangeTo").value : 1;
    var rp = $("repeatSel") ? Math.max(1, +$("repeatSel").value || 1) : 1;
    var hasRangeBm = sameRec && bm.queueId === ("range:" + curSurah + ":" + rf + "-" + rt + ":r" + rp) && (bm.index > 0 || (bm.positionMs || 0) >= 800 || (bm.repeat || 1) > 1);

    if (active === "surah") surahBtn.textContent = isPaused ? "Resume surah" : "Pause surah";
    else if (hasSurahBm) surahBtn.textContent = "Continue surah (ayah " + (bm.ayah || 1) + ")";
    else surahBtn.textContent = "Play surah from the start";

    if (active === "range") rangeBtn.textContent = isPaused ? "Resume range" : "Pause range";
    else if (hasRangeBm) rangeBtn.textContent = "Continue range (ayah " + (bm.ayah || rf) + ")";
    else rangeBtn.textContent = "Play range";
  }

  // ---------- Tajweed helpers ----------
  var TJ_COLORS = {
    ghunnah: "#8e24aa",
    qalqalah: "#0277bd",
    idgham: "#2e7d32",
    ikhfa: "#d84315",
    iqlab: "#00897b",
    madd: "#c62828",
    waqf: "#b45309"
  };

  function renderTajweedLegend(box) {
    if (!box) return;
    box.textContent = "";
    var order = ["ghunnah", "qalqalah", "idgham", "ikhfa", "iqlab", "madd", "waqf"];
    order.forEach(function (id) {
      var pill = el("span", "tj-pill");
      var dot = el("span", "tj-dot");
      dot.style.background = TJ_COLORS[id];
      pill.appendChild(dot);
      pill.appendChild(document.createTextNode(TJ.RULES[id].name));
      box.appendChild(pill);
    });
  }

  function appendTajweedWord(container, segWord) {
    segWord.segments.forEach(function (seg) {
      if (seg.rule) container.appendChild(el("span", "tj-" + seg.rule, seg.text));
      else container.appendChild(document.createTextNode(seg.text));
    });
  }

  function renderTajweedNotes(box, text, showCaveat) {
    if (!box) return;
    var notes = TJ.analyzeAyah(text);
    box.textContent = "";
    if (!notes.length && !showCaveat) { box.hidden = true; return; }
    box.hidden = false;
    box.appendChild(el("div", "tj-box-title", "Tajweed notes for this ayah"));
    if (!notes.length) {
      box.appendChild(el("div", "muted", "Focus on clear letter pronunciation and natural vowel length in this ayah."));
    } else {
      notes.forEach(function (n) {
        var row = el("div", "tj-note");
        var lbl = el("span", "tj-" + n.id, n.name + ": ");
        row.appendChild(lbl);
        row.appendChild(document.createTextNode(n.tip + " "));
        if (n.words && n.words.length) {
          var ar = el("span", "tj-note-ar", "(" + n.words.slice(0, 3).join(" , ") + ")");
          ar.lang = "ar"; ar.dir = "rtl";
          row.appendChild(ar);
        }
        box.appendChild(row);
      });
    }
    if (showCaveat) {
      box.appendChild(el("div", "tj-caveat", "Voice checking listens for your words and pacing. Use the Tajweed colours, ayah tips and Listen first to practise pronunciation rules."));
    }
  }

  // ---------- word rendering with hiding + optional Tajweed ----------
  function seeded(seed) { var x = seed >>> 0; return function () { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; }; }
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function hiddenSet(n, level, seed) {
    var idx = []; for (var i = 0; i < n; i++) idx.push(i);
    var rnd = seeded(seed);
    for (var j = n - 1; j > 0; j--) { var k = Math.floor(rnd() * (j + 1)); var t = idx[j]; idx[j] = idx[k]; idx[k] = t; }
    var count = level >= 1 ? n : Math.round(n * level);
    if (level > 0 && count < 1) count = 1;
    var set = {}; for (var m = 0; m < count; m++) set[idx[m]] = true;
    return set;
  }
  function renderWords(box, text, level, seedStr, endNo, useTajweed) {
    box.textContent = "";
    if (useTajweed && level === 0) {
      var ann = TJ.annotateWords(text);
      ann.words.forEach(function (w) {
        var sp = el("span", "w");
        appendTajweedWord(sp, w);
        box.appendChild(sp); box.appendChild(document.createTextNode(" "));
      });
      if (endNo) box.appendChild(el("span", "w", "﴿" + arNum(endNo) + "﴾"));
      return;
    }
    var ws = L.words(text);
    var hid = hiddenSet(ws.length, level, hash(seedStr));
    ws.forEach(function (w, i) {
      var sp = el("span", "w" + (hid[i] ? " hid" : ""), w.text);
      if (hid[i]) sp.addEventListener("click", function () { sp.classList.remove("hid"); });
      box.appendChild(sp); box.appendChild(document.createTextNode(" "));
    });
    if (endNo) box.appendChild(el("span", "w", "﴿" + arNum(endNo) + "﴾"));
  }

  // ---------- tabs ----------
  var TABS = ["today", "memorise", "recite", "revise", "prayer", "arabic", "about"];
  function showTab(name) {
    if (TABS.indexOf(name) < 0) name = "today";
    TABS.forEach(function (t) { $("tab-" + t).hidden = t !== name; });
    document.querySelectorAll(".tabbar button, .top-about").forEach(function (b) { b.classList.toggle("active", b.dataset.tab === name); });
    if (location.hash !== "#" + name) history.replaceState(null, "", "#" + name);
    window.scrollTo(0, 0);
    if (name === "today") renderToday();
    if (name === "memorise") renderMemorise();
    if (name === "recite") renderRecite();
    if (name === "revise") renderRevise();
    if (name === "prayer") renderPrayer(); else stopQiblaCompass();
    if (name === "arabic") renderArabic();
    if (name === "about") renderAbout();
  }
  document.querySelectorAll(".tabbar button, .top-about").forEach(function (b) {
    b.addEventListener("click", function () { showTab(b.dataset.tab); });
  });

  // ---------- selects ----------
  function fillSurahSelect(sel, value) {
    if (!sel.options.length) SURAHS.forEach(function (s) { var o = el("option", null, s.n + ". " + s.en + " (" + s.tr + ")"); o.value = s.n; sel.appendChild(o); });
    sel.value = value;
  }
  function fillAyahSelect(sel, surah, value) {
    sel.textContent = "";
    for (var a = 1; a <= surahOf(surah).c; a++) { var o = el("option", null, String(a)); o.value = a; sel.appendChild(o); }
    sel.value = value || 1;
  }
  function fillNumbers(sel, from, to, value) {
    sel.textContent = "";
    for (var i = from; i <= to; i++) { var o = el("option", null, String(i)); o.value = i; sel.appendChild(o); }
    sel.value = value;
  }

  // ---------- progress helpers ----------
  function memCount() { return Object.keys(state.memorised).length; }
  function dueItems() {
    var t = today();
    return Object.keys(state.memorised).filter(function (k) { return L.isDue(state.memorised[k], t); })
      .sort(function (a, b) { return state.memorised[a].due < state.memorised[b].due ? -1 : state.memorised[a].due > state.memorised[b].due ? 1 : 0; })
      .map(function (k) { var p = k.split(":"); return { s: +p[0], a: +p[1], k: k }; });
  }
  function memorisedToday() {
    var t = today();
    return Object.keys(state.memorised).filter(function (k) { return state.memorised[k].added === t; }).length;
  }
  function nextNew(count) {
    var out = [], s = state.plan.surah, a = state.plan.ayah;
    a = Math.max(1, Math.min(a, surahOf(s).c));
    while (out.length < count && s <= 114) {
      if (!state.memorised[key(s, a)]) out.push({ s: s, a: a });
      a++;
      if (a > surahOf(s).c) { s++; a = 1; }
    }
    return out;
  }
  function updateStreak() {
    var n = L.streak(state.days, today());
    $("streakPill").textContent = n + " day streak";
    $("todayStreak").textContent = n;
    return n;
  }

  // ---------- TODAY ----------
  function renderToday() {
    var target = state.settings.daily, done = memorisedToday();
    $("todayNew").textContent = done + " of " + target;
    $("todayBar").style.width = Math.min(100, Math.round(done / target * 100)) + "%";
    var due = dueItems();
    $("todayDue").textContent = due.length;
    updateStreak();
    fillNumbers($("dailyTarget"), 1, 30, target);
    fillSurahSelect($("planSurah"), state.plan.surah);
    $("planAyah").value = state.plan.ayah;
    paintPlan();

    var list = $("todayList"); list.textContent = "";
    var left = Math.max(0, target - done);
    if (left === 0) list.appendChild(el("div", "card empty", "You reached your target for today. Well done! You can raise it with Edit plan below."));
    nextNew(left).forEach(function (it) {
      var row = el("div", "item");
      var head = el("div", "item-head");
      head.appendChild(el("span", "badge", surahOf(it.s).n + ":" + it.a));
      var acts = el("div", "item-actions");
      var play = el("button", "btn small ghost", "Listen"); play.onclick = function () { playList([it], 1); };
      var studyBtn = el("button", "btn small", "Study"); studyBtn.onclick = function () { openStudy(it.s, it.a); };
      acts.appendChild(play); acts.appendChild(studyBtn); head.appendChild(acts);
      row.appendChild(head);
      row.appendChild(el("div", "muted", surahOf(it.s).en + ", ayah " + it.a));
      list.appendChild(row);
    });

    var rv = $("todayRevise"); rv.textContent = "";
    if (due.length) {
      rv.appendChild(el("div", null, due.length + (due.length === 1 ? " ayah is" : " ayahs are") + " ready for revision."));
      var b = el("button", "btn", "Start revision"); b.style.marginTop = "10px"; b.onclick = function () { showTab("revise"); };
      rv.appendChild(b);
    } else {
      rv.appendChild(el("div", "muted", memCount() ? "Nothing is due right now. Come back tomorrow." : "Once you memorise an ayah, it will come back here for revision."));
    }
  }
  var planEditing = false;
  function paintPlan() {
    var showForm = L.planFormVisible(!!state.planSaved, planEditing);
    $("planForm").hidden = !showForm;
    $("planSummary").hidden = showForm;
    $("cancelPlan").hidden = !state.planSaved;
    var p = state.plan, daily = state.settings.daily;
    $("planSummaryText").textContent = daily + (daily === 1 ? " ayah" : " ayahs") + " a day, starting at " + surahOf(p.surah).en + ", ayah " + p.ayah;
  }
  $("savePlan").onclick = function () {
    var s = +$("planSurah").value, a = Math.max(1, Math.min(+$("planAyah").value || 1, surahOf(s).c));
    state.plan = { surah: s, ayah: a };
    state.settings.daily = +$("dailyTarget").value;
    state.planSaved = true;
    planEditing = false;
    save(); toast("Plan saved."); renderToday();
  };
  $("editPlanBtn").onclick = function () { planEditing = true; renderToday(); };
  $("cancelPlan").onclick = function () { planEditing = false; renderToday(); };
  $("planSurah").onchange = function () { $("planAyah").value = 1; };

  // ---------- MEMORISE ----------
  var curSurah = state.current.surah, memToken = 0;
  function renderMemorise() {
    fillReciterSelects();
    fillSurahSelect($("surahSelect"), curSurah);
    fillNumbers($("repeatSel"), 1, 10, state.settings.repeat);
    $("showTajweed").checked = !!state.settings.tajweed;
    renderTajweedLegend($("memTajweedLegend"));
    $("memTajweedLegend").hidden = !$("showTajweed").checked;
    loadSurahList();
  }
  function loadSurahList() {
    var s = surahOf(curSurah), token = ++memToken;
    $("surahMeta").textContent = s.tr + ", " + s.c + " ayahs";
    fillAyahSelect($("rangeFrom"), curSurah, 1);
    fillAyahSelect($("rangeTo"), curSurah, s.c);
    var list = $("ayahList"); list.textContent = "";
    list.appendChild(el("div", "empty", "Loading..."));
    getSurah(curSurah).then(function (data) {
      if (token !== memToken) return;
      list.textContent = "";
      $("bismillah").hidden = !L.showBismillahHeader(curSurah);
      var useTj = $("showTajweed").checked;
      data.ar.forEach(function (txt, i) {
        var a = i + 1, k = key(curSurah, a), isMem = !!state.memorised[k];
        var row = el("div", "item" + (isMem ? " mem" : "")); row.id = "ay-" + a;
        var head = el("div", "item-head");
        head.appendChild(el("span", "badge" + (isMem ? " done" : ""), String(a)));
        var acts = el("div", "item-actions");
        var play = el("button", "btn small ghost", "Listen"); play.onclick = function () { playList([{ s: curSurah, a: a }], state.settings.repeat, markPlaying, { bismillah: a === 1 }); };
        var studyBtn = el("button", "btn small", "Study"); studyBtn.onclick = function () { openStudy(curSurah, a); };
        acts.appendChild(play); acts.appendChild(studyBtn); head.appendChild(acts);
        row.appendChild(head);
        var ar = el("div", "arabic"); ar.lang = "ar"; ar.dir = "rtl";
        renderWords(ar, txt, 0, "m" + a, a, useTj);
        row.appendChild(ar);
        if (useTj) {
          var notes = TJ.analyzeAyah(txt);
          if (notes.length) {
            var tjRow = el("div", "item-tj");
            notes.forEach(function (n) {
              var tag = el("span", "tj-pill");
              var dot = el("span", "tj-dot"); dot.style.background = TJ_COLORS[n.id];
              tag.appendChild(dot);
              tag.appendChild(document.createTextNode(n.name));
              tag.title = n.tip;
              tjRow.appendChild(tag);
            });
            row.appendChild(tjRow);
          }
        }
        var en = el("div", "en en-line", data.en[i]); en.hidden = !$("showEnglish").checked;
        row.appendChild(en);
        list.appendChild(row);
      });
    }).catch(function () {
      if (token !== memToken) return;
      list.textContent = ""; $("bismillah").hidden = true;
      var box = el("div", "card empty", offlineMsg());
      var b = el("button", "btn", "Try again"); b.style.marginTop = "10px"; b.onclick = loadSurahList; box.appendChild(b);
      list.appendChild(box);
    });
  }
  function markPlaying(it) {
    document.querySelectorAll(".item.playing").forEach(function (n) { n.classList.remove("playing"); });
    if (it && it.s === curSurah) { var n = $("ay-" + it.a); if (n) { n.classList.add("playing"); n.scrollIntoView({ block: "center", behavior: "smooth" }); } }
  }
  $("surahSelect").onchange = function () { stopAudio(); curSurah = +$("surahSelect").value; state.current = { surah: curSurah, ayah: 1 }; save(); loadSurahList(); };
  $("repeatSel").onchange = function () { state.settings.repeat = +$("repeatSel").value; save(); updatePlayButtons(); };
  $("rangeFrom").onchange = updatePlayButtons;
  $("rangeTo").onchange = updatePlayButtons;
  $("showEnglish").onchange = function () { document.querySelectorAll(".en-line").forEach(function (n) { n.hidden = !$("showEnglish").checked; }); };
  $("showTajweed").onchange = function () {
    state.settings.tajweed = $("showTajweed").checked; save();
    $("memTajweedLegend").hidden = !state.settings.tajweed;
    loadSurahList();
  };
  $("playRange").onclick = function () {
    if (currentItem && currentItem.kind === "range") { if (isPaused) resumeAudio(); else pauseAudio(); return; }
    var f = +$("rangeFrom").value, t = +$("rangeTo").value;
    if (t < f) { toast("The last ayah must come after the first ayah."); return; }
    var items = []; for (var a = f; a <= t; a++) items.push({ s: curSurah, a: a });
    playList(items, +$("repeatSel").value, markPlaying, { bismillah: f === 1, kind: "range" });
  };
  $("playSurah").onclick = function () {
    if (currentItem && currentItem.kind === "surah") { if (isPaused) resumeAudio(); else pauseAudio(); return; }
    var items = [];
    for (var a = 1; a <= surahOf(curSurah).c; a++) items.push({ s: curSurah, a: a });
    $("rangeFrom").value = 1; $("rangeTo").value = surahOf(curSurah).c;
    playList(items, 1, markPlaying, { bismillah: true, kind: "surah" });
  };
  $("bismillah").onclick = playBismillahOnly;
  $("recBismillah").onclick = playBismillahOnly;
  $("studyBismillah").onclick = playBismillahOnly;

  function fillReciterSelects() {
    document.querySelectorAll("select.reciterSel").forEach(function (sel) {
      if (!sel.options.length) {
        L.RECITERS.forEach(function (r) { var o = el("option", null, r.name); o.value = r.id; sel.appendChild(o); });
      }
      sel.value = reciterId();
      sel.onchange = function () {
        state.settings.reciter = L.reciterById(sel.value).id;
        save(); stopAudio();
        document.querySelectorAll("select.reciterSel").forEach(function (o) { o.value = state.settings.reciter; });
        toast("Reciter: " + L.reciterById(state.settings.reciter).name);
      };
    });
  }
  $("stopAudio").onclick = stopAudio;

  // ---------- STUDY overlay ----------
  var study = { s: 1, a: 1, level: 0, seed: 1, text: "", en: "" };
  function openStudy(s, a) {
    stopAudio();
    study.s = s; study.a = a; study.level = 0; study.seed = 1;
    $("study").hidden = false; document.body.style.overflow = "hidden";
    fillNumbers($("studyRepeat"), 1, 10, state.settings.repeat);
    loadStudy();
  }
  function loadStudy() {
    $("studyTitle").textContent = ref(study.s, study.a);
    $("studyBismillah").hidden = !(study.a === 1 && L.showBismillahHeader(study.s));
    $("studyText").textContent = "Loading..."; $("studyEn").textContent = "";
    var s = study.s, a = study.a;
    getSurah(s).then(function (d) {
      if (s !== study.s || a !== study.a) return;
      study.text = d.ar[a - 1]; study.en = d.en[a - 1];
      $("studyEn").textContent = study.en;
      paintStudy(); paintStudyMem();
    }).catch(function () { $("studyText").textContent = offlineMsg(); });
    document.querySelectorAll("#studyLevels .chip[data-level]").forEach(function (c) { c.classList.toggle("active", +c.dataset.level === study.level); });
    state.current = { surah: s, ayah: a }; save();
  }
  function paintStudy() { renderWords($("studyText"), study.text, study.level, study.s + ":" + study.a + ":" + study.seed, study.a, !!state.settings.tajweed); }
  function paintStudyMem() {
    var m = !!state.memorised[key(study.s, study.a)];
    $("studyMem").textContent = m ? "Memorised. Tap to undo" : "Mark as memorised";
    $("studyMem").className = m ? "btn good" : "btn";
  }
  function closeStudy() { stopAudio(); $("study").hidden = true; document.body.style.overflow = ""; refreshCurrent(); }
  function refreshCurrent() {
    TABS.forEach(function (t) { if (!$("tab-" + t).hidden) showTabRefresh(t); });
  }
  function showTabRefresh(t) {
    if (t === "today") renderToday();
    if (t === "memorise") { var y = window.scrollY; renderMemorise(); setTimeout(function () { window.scrollTo(0, y); }, 150); }
    if (t === "recite") renderRecite();
    if (t === "revise") renderRevise();
  }
  document.querySelectorAll("#studyLevels .chip[data-level]").forEach(function (c) {
    c.onclick = function () {
      study.level = +c.dataset.level;
      document.querySelectorAll("#studyLevels .chip[data-level]").forEach(function (x) { x.classList.toggle("active", x === c); });
      paintStudy();
    };
  });
  $("studyShuffle").onclick = function () { study.seed++; if (study.level === 0) { study.level = 0.5; document.querySelectorAll("#studyLevels .chip[data-level]").forEach(function (x) { x.classList.toggle("active", +x.dataset.level === 0.5); }); } paintStudy(); };
  $("studyClose").onclick = closeStudy;
  $("studyPlay").onclick = function () { playList([{ s: study.s, a: study.a }], +$("studyRepeat").value, null, { bismillah: study.a === 1 }); };
  $("studyStop").onclick = stopAudio;
  $("studyRepeat").onchange = function () { state.settings.repeat = +$("studyRepeat").value; save(); };
  function stepStudy(d) {
    var s = study.s, a = study.a + d;
    if (a < 1) { if (s === 1) return; s--; a = surahOf(s).c; }
    else if (a > surahOf(s).c) { if (s === 114) return; s++; a = 1; }
    stopAudio(); study.s = s; study.a = a; study.seed = 1; loadStudy();
  }
  $("studyPrev").onclick = function () { stepStudy(-1); };
  $("studyNext").onclick = function () { stepStudy(1); };
  $("studyRecite").onclick = function () { state.current = { surah: study.s, ayah: study.a }; save(); closeStudy(); showTab("recite"); };
  $("studyMem").onclick = function () {
    var k = key(study.s, study.a);
    if (state.memorised[k]) { delete state.memorised[k]; toast("Removed from memorised."); }
    else { state.memorised[k] = L.newItem(today()); markStudied(); toast("Marked as memorised. It will come back for revision tomorrow."); }
    save(); paintStudyMem(); updateStreak();
  };
  $("study").addEventListener("click", function (e) { if (e.target === $("study")) closeStudy(); });

  // ---------- RECITE ----------
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var IS_IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent || "");
  var rec = null, recText = "", recBusy = false;
  function renderRecite() {
    fillReciterSelects();
    var c = state.current;
    fillSurahSelect($("recSurah"), c.surah);
    fillAyahSelect($("recAyah"), c.surah, c.ayah);
    $("recLang").value = state.settings.recLang || "ar-SA";
    $("recTajweed").checked = !!state.settings.tajweed;
    loadRecite();
  }
  function loadRecite() {
    stopRecognition(true);
    var s = +$("recSurah").value, a = +$("recAyah").value;
    state.current = { surah: s, ayah: a }; save();
    $("recBismillah").hidden = !(a === 1 && L.showBismillahHeader(s));
    $("recResult").hidden = true; $("recStatus").textContent = ""; $("selfCheck").hidden = true;
    $("recText").textContent = "Loading..."; $("recEn").textContent = "";
    $("recTajweedBox").hidden = true;
    getSurah(s).then(function (d) {
      if (+$("recSurah").value !== s || +$("recAyah").value !== a) return;
      recText = d.ar[a - 1];
      $("recEn").textContent = d.en[a - 1]; $("recEn").hidden = $("recHide").checked;
      paintRecText();
    }).catch(function () { $("recText").textContent = offlineMsg(); recText = ""; });
    var un = $("recUnsupported");
    if (!SR) {
      un.hidden = false;
      un.textContent = "Voice checking is not available in this browser. For the best experience please open Mirqah in Chrome on Android or Safari on iPhone. You can still check yourself below: recite out loud, then show the text and decide how you did.";
      $("recMic").disabled = true; $("selfCheck").hidden = false;
    } else { un.hidden = true; $("recMic").disabled = false; }
  }
  function paintRecText() {
    var useTj = $("recTajweed").checked;
    if ($("recHide").checked) {
      $("recText").textContent = "﴿ " + arNum(+$("recAyah").value) + " ﴾  Recite from memory";
      $("recText").style.fontSize = "1.3rem";
      $("recText").style.textAlign = "center";
      if (useTj && recText) renderTajweedNotes($("recTajweedBox"), recText, true);
      else $("recTajweedBox").hidden = true;
    } else {
      $("recText").style.fontSize = "";
      $("recText").style.textAlign = "";
      renderWords($("recText"), recText, 0, "r", +$("recAyah").value, useTj);
      if (useTj && recText) renderTajweedNotes($("recTajweedBox"), recText, true);
      else $("recTajweedBox").hidden = true;
    }
  }
  $("recSurah").onchange = function () { fillAyahSelect($("recAyah"), +$("recSurah").value, 1); loadRecite(); };
  $("recAyah").onchange = loadRecite;
  $("recHide").onchange = function () { $("recEn").hidden = $("recHide").checked; paintRecText(); };
  $("recTajweed").onchange = function () { state.settings.tajweed = $("recTajweed").checked; save(); paintRecText(); };
  $("recLang").onchange = function () { state.settings.recLang = $("recLang").value; save(); };
  function recStep(d) {
    var s = +$("recSurah").value, a = +$("recAyah").value + d;
    if (a < 1) { if (s === 1) return; s--; a = surahOf(s).c; } else if (a > surahOf(s).c) { if (s === 114) return; s++; a = 1; }
    fillSurahSelect($("recSurah"), s); fillAyahSelect($("recAyah"), s, a); loadRecite();
  }
  $("recPrev").onclick = function () { recStep(-1); };
  $("recNext").onclick = function () { recStep(1); };
  $("recListen").onclick = function () { var a = +$("recAyah").value; playList([{ s: +$("recSurah").value, a: a }], 1, null, { bismillah: a === 1 }); };
  $("selfShow").onclick = function () { $("recHide").checked = false; $("recEn").hidden = false; paintRecText(); };
  $("selfGood").onclick = function () { markStudied(); save(); updateStreak(); toast("Well done. Keep going."); };

  var session = 0, userStopped = false, stopTimer = null, maxTimer = null;
  function setMicIdle() {
    recBusy = false; $("recMic").classList.remove("live"); $("recMic").textContent = "Start reciting";
  }
  function stopRecognition(silent) {
    session++;
    clearTimeout(stopTimer); clearTimeout(maxTimer);
    if (rec) { try { rec.onend = null; rec.onerror = null; rec.onresult = null; rec.abort(); } catch (e) { /* ignore */ } rec = null; }
    setMicIdle();
    if (!silent) $("recStatus").textContent = "";
  }

  // Gather every alternative returned by Web Speech API (up to 5 per segment) so bestScore can pick the closest Arabic match.
  function collectAlts(results) {
    var finals = [], interim = [];
    for (var i = 0; i < results.length; i++) {
      var r = results[i], list = [];
      for (var j = 0; j < r.length; j++) { var t = (r[j] && r[j].transcript || "").trim(); if (t && list.indexOf(t) < 0) list.push(t); }
      if (r.isFinal) finals.push(list); else interim.push(list);
    }
    function combine(groups) {
      var out = [""];
      groups.forEach(function (list) {
        if (!list.length) return;
        var next = [];
        out.forEach(function (base) {
          list.slice(0, 5).forEach(function (t) { next.push((base + " " + t).trim()); });
        });
        out = next.slice(0, 25);
      });
      return out.filter(Boolean);
    }
    var combinedAll = [];
    var f = combine(finals);
    if (f.length) combinedAll = combinedAll.concat(f);
    if (interim.length) {
      var tail = combine([interim[interim.length - 1]]);
      if (f.length) {
        f.slice(0, 5).forEach(function (base) {
          tail.slice(0, 5).forEach(function (t) { combinedAll.push((base + " " + t).trim()); });
        });
      } else {
        combinedAll = combinedAll.concat(tail);
      }
    }
    return combinedAll.filter(Boolean);
  }

  function finishSession(alts, code, attempt, mySession) {
    if (mySession !== session) return;
    clearTimeout(stopTimer); clearTimeout(maxTimer);
    rec = null;
    var retryable = !alts.length && !userStopped && (code ? L.isRetryableSpeechError(code) : true);
    if (retryable && attempt === 1) {
      $("recStatus").textContent = "Listening... please recite clearly.";
      setTimeout(function () { if (mySession === session && !userStopped) runAttempt(2, mySession); }, 450);
      return;
    }
    setMicIdle();
    $("selfCheck").hidden = false;
    if (alts.length) showResult(alts);
    else $("recStatus").textContent = L.speechErrorMessage(code || "no-speech");
  }

  function runAttempt(attempt, mySession) {
    if (mySession !== session) return;
    var r;
    try { r = new SR(); } catch (e) { setMicIdle(); $("recStatus").textContent = L.speechErrorMessage("start-failed"); $("selfCheck").hidden = false; return; }
    rec = r;
    var results = null, errCode = null, finished = false;
    var wordCount = L.words(recText).length;
    r.lang = state.settings.recLang || "ar-SA";
    r.continuous = !IS_IOS && wordCount > 5;
    r.interimResults = true;
    r.maxAlternatives = 5;
    function done() {
      if (finished) return;
      finished = true;
      var alts = results ? collectAlts(results) : [];
      finishSession(alts, errCode, attempt, mySession);
    }
    r.onstart = function () {
      if (mySession !== session) return;
      recBusy = true; $("recMic").classList.add("live"); $("recMic").textContent = "Stop";
      $("recStatus").textContent = "Listening now, recite...";
    };
    r.onresult = function (ev) {
      if (finished) return;
      results = ev.results;
      var preview = [];
      for (var i = 0; i < results.length; i++) {
        if (results[i] && results[i][0] && results[i][0].transcript) preview.push(results[i][0].transcript.trim());
      }
      if (preview.length) $("recStatus").textContent = "Listening... Heard: " + preview.join(" ");
    };
    r.onerror = function (ev) { if (!finished) errCode = (ev && ev.error) || "unknown"; };
    r.onend = done;
    recBusy = true; $("recMic").classList.add("live"); $("recMic").textContent = "Stop";
    $("recStatus").textContent = "Listening now, recite..."; $("recResult").hidden = true;
    try { r.start(); } catch (e) { errCode = "aborted"; done(); return; }
    clearTimeout(maxTimer);
    maxTimer = setTimeout(function () { if (rec === r) { try { r.stop(); } catch (e) { done(); } } }, 35000);
  }

  $("recMic").onclick = function () {
    if (!SR) return;
    if (recBusy) {
      userStopped = true;
      var r = rec;
      $("recStatus").textContent = "Checking your recitation...";
      if (r) {
        try { r.stop(); } catch (e) { try { r.abort(); } catch (e2) { /* ignore */ } }
        var my = session;
        clearTimeout(stopTimer);
        stopTimer = setTimeout(function () { if (my === session && rec === r) { try { r.abort(); } catch (e) { /* ignore */ } finishSession([], "aborted", 2, my); } }, 3000);
      } else {
        stopRecognition(true); $("recStatus").textContent = "";
      }
      return;
    }
    if (!recText) { toast("The ayah is still loading."); return; }
    stopAudio();
    stopAdhanSafe();
    stopRecognition(true);
    userStopped = false;
    // A short ready click tells the user exactly when to start reciting.
    var my = session;
    recBusy = true; $("recMic").classList.add("live"); $("recMic").textContent = "Stop";
    $("recStatus").textContent = "Get ready..."; $("recResult").hidden = true;
    playReadyClick();
    setTimeout(function () {
      if (my !== session || userStopped) return;
      runAttempt(1, my);
    }, 160);
  };

  // Soft two tone ready chime, about 90 ms, made with the Web Audio API.
  var readyCtx = null;
  function playReadyClick() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!readyCtx || readyCtx.state === "closed") readyCtx = new AC();
      if (readyCtx.state === "suspended" && readyCtx.resume) readyCtx.resume();
      var t0 = readyCtx.currentTime + 0.01;
      [[880, 0, 0.07], [1318.5, 0.06, 0.09]].forEach(function (n) {
        var osc = readyCtx.createOscillator();
        var gain = readyCtx.createGain();
        osc.type = "sine";
        osc.frequency.value = n[0];
        gain.gain.setValueAtTime(0.0001, t0 + n[1]);
        gain.gain.exponentialRampToValueAtTime(0.35, t0 + n[1] + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + n[1] + n[2]);
        osc.connect(gain); gain.connect(readyCtx.destination);
        osc.start(t0 + n[1]); osc.stop(t0 + n[1] + n[2] + 0.02);
      });
    } catch (e) { /* sound is optional */ }
  }

  if (L.inAppBrowser(navigator.userAgent) && !isNativeApp()) $("inAppBanner").hidden = false;
  $("copyLinkBtn").onclick = function () {
    var url = location.origin + location.pathname;
    function fallback() {
      var ta = document.createElement("textarea"); ta.value = url; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      ta.remove();
      toast(ok ? "Link copied. Paste it in Safari or Chrome." : "Copy this link: " + url);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(function () { toast("Link copied. Paste it in Safari or Chrome."); }, fallback);
    else fallback();
  };

  function showResult(alts) {
    var res = L.bestScore(recText, alts);
    var box = $("recResult"); box.textContent = ""; box.hidden = false;
    var head = el("div", "score");
    head.appendChild(el("div", "muted", res.correct + " of " + res.total + " words correct"));
    head.appendChild(el("div", "pct " + (res.percent >= 80 ? "hi" : res.percent >= 50 ? "mid" : "lo"), res.percent + "%"));
    box.appendChild(head);
    var wordsEl = el("div", "arabic"); wordsEl.lang = "ar"; wordsEl.dir = "rtl";
    res.words.forEach(function (w) {
      wordsEl.appendChild(el("span", "w " + (w.status === "correct" ? "ok" : w.status === "missed" ? "miss" : "wrong"), w.text));
      wordsEl.appendChild(document.createTextNode(" "));
    });
    box.appendChild(wordsEl);
    box.appendChild(el("div", "muted", "Green means correct. Red means missed or different."));
    var h = el("div", "heard", res.transcript || ""); box.appendChild(h);
    var msg = res.percent >= 90 ? "Excellent recitation. Masha Allah." : res.percent >= 60 ? "Good effort. Listen again and try the red words." : "Keep practising. Listen to the ayah first, then try again.";
    $("recStatus").textContent = msg;
    markStudied(); save(); updateStreak();
    $("recHide").checked = false; $("recEn").hidden = false;
    paintRecText();
  }

  // ---------- REVISE ----------
  var revQueue = [];
  function renderRevise() {
    revQueue = dueItems();
    drawRevise();
    var st = $("reviseStats"); st.textContent = "";
    var keys = Object.keys(state.memorised);
    st.appendChild(el("div", null, keys.length + (keys.length === 1 ? " ayah memorised" : " ayahs memorised")));
    var upcoming = keys.map(function (k) { return state.memorised[k].due; }).filter(function (d) { return d > today(); }).sort();
    if (upcoming.length) st.appendChild(el("div", "muted", "Next revision: " + upcoming[0]));
    st.appendChild(el("div", "muted", "Schedule: after 1, 3, 7, 14 and then every 30 days. Forgetting an ayah starts it again from day 1."));
  }
  function drawRevise() {
    var card = $("reviseCard"); card.textContent = "";
    if (!revQueue.length) {
      card.appendChild(el("div", "empty", memCount() ? "All caught up. Nothing is due for revision right now." : "You have not memorised any ayahs yet. Mark an ayah as memorised in the Memorise tab and it will appear here."));
      return;
    }
    var it = revQueue[0];
    var top = el("div", "rev-ref");
    top.appendChild(el("span", null, ref(it.s, it.a)));
    top.appendChild(el("span", "muted", revQueue.length + " left"));
    card.appendChild(top);
    var box = el("div", "arabic"); box.lang = "ar"; box.dir = "rtl"; box.textContent = "Loading..."; card.appendChild(box);
    var enBox = el("div", "en"); card.appendChild(enBox);
    var listen = el("button", "btn ghost"); listen.textContent = "Listen"; listen.style.margin = "10px 0 0"; listen.style.width = "100%";
    listen.onclick = function () { playList([{ s: it.s, a: it.a }], 1); };
    card.appendChild(listen);
    var actions = el("div", "row2"); actions.style.marginTop = "10px";
    var show = el("button", "btn gold", "Show the ayah");
    var good = el("button", "btn good", "I remembered");
    var bad = el("button", "btn bad", "I forgot");
    actions.appendChild(bad); actions.appendChild(good); card.appendChild(show); show.style.cssText = "width:100%;margin-top:10px"; card.appendChild(actions);
    var data = null;
    getSurah(it.s).then(function (d) {
      data = d;
      renderWords(box, d.ar[it.a - 1], 1, "rev" + it.k + state.memorised[it.k].reviews, it.a, false);
      enBox.textContent = d.en[it.a - 1]; enBox.hidden = true;
    }).catch(function () { box.textContent = offlineMsg(); });
    show.onclick = function () { if (!data) return; renderWords(box, data.ar[it.a - 1], 0, "x", it.a, !!state.settings.tajweed); enBox.hidden = false; show.hidden = true; };
    function answer(ok) {
      stopAudio();
      var t = today();
      state.memorised[it.k] = L.review(state.memorised[it.k], ok, t);
      markStudied(); save(); updateStreak();
      toast(ok ? "Great. Next review in " + L.daysBetween(t, state.memorised[it.k].due) + " days." : "No problem. You will see it again tomorrow.");
      revQueue.shift(); drawRevise();
    }
    good.onclick = function () { answer(true); };
    bad.onclick = function () { answer(false); };
  }

  // ---------- PRAYER TIMES, ADHAN & QIBLA ----------
  var prayerTimer = null;
  var adhanAudio = new Audio();
  var ADHAN_FILES = {
    adhan_makkah: "assets/adhan_makkah.mp3",
    adhan_madinah: "assets/adhan_madinah.mp3",
    adhan_mishary: "assets/adhan_mishary.mp3",
    adhan_fajr: "assets/adhan_fajr.mp3"
  };
  var ADHAN_LOCAL = ADHAN_FILES.adhan_makkah;
  adhanAudio.preload = "auto";
  adhanAudio.src = ADHAN_FILES[state.settings.adhanVoice] || ADHAN_LOCAL;
  try { adhanAudio.load(); } catch (e) { /* ignore */ }
  var adhanUsingRemote = false;
  var adhanCtx = null;
  var playedAdhanKey = "";

  function selectedAdhanSound(prayerKey) {
    if (prayerKey === "fajr" && state.settings.fajrAdhan !== false) return "adhan_fajr";
    var v = state.settings.adhanVoice;
    return ADHAN_FILES[v] ? v : "adhan_makkah";
  }

  function getActiveLocation() {
    if (state.settings.prayerGeo && typeof state.settings.prayerGeo.lat === "number") {
      return state.settings.prayerGeo;
    }
    var cid = state.settings.prayerCity || "abuja";
    for (var i = 0; i < PR.CITIES.length; i++) {
      if (PR.CITIES[i].id === cid) return PR.CITIES[i];
    }
    return PR.CITIES[0];
  }

  function playFallbackChime() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      if (adhanCtx) { try { adhanCtx.close(); } catch (e) { /* ignore */ } }
      adhanCtx = new AC();
      var notes = [392.0, 440.0, 493.88, 523.25, 493.88, 440.0, 392.0, 329.63];
      var now = adhanCtx.currentTime;
      notes.forEach(function (freq, idx) {
        var osc = adhanCtx.createOscillator();
        var gain = adhanCtx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.001, now + idx * 0.45);
        gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.45 + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.45 + 0.42);
        osc.connect(gain);
        gain.connect(adhanCtx.destination);
        osc.start(now + idx * 0.45);
        osc.stop(now + idx * 0.45 + 0.44);
      });
      $("stopAdhanBtn").hidden = false;
      setTimeout(function () { $("stopAdhanBtn").hidden = true; }, notes.length * 460);
      return true;
    } catch (e) {
      return false;
    }
  }

  function playAdhan(prayerKey) {
    stopAudio();
    stopAdhan();
    $("stopAdhanBtn").hidden = false;
    var soundId = selectedAdhanSound(typeof prayerKey === "string" ? prayerKey : "");
    var localFile = ADHAN_FILES[soundId] || ADHAN_LOCAL;
    adhanUsingRemote = false;
    if (!adhanAudio.src || adhanAudio.src.indexOf(localFile) < 0) adhanAudio.src = localFile;
    try { adhanAudio.currentTime = 0; } catch (e) { /* ignore */ }
    var p = adhanAudio.play();
    adhanAudio.onended = function () { $("stopAdhanBtn").hidden = true; };
    adhanAudio.onerror = function () {
      if (!adhanUsingRemote) {
        adhanUsingRemote = true;
        adhanAudio.src = ADHAN_URL;
        var rp = adhanAudio.play();
        if (rp && rp.catch) rp.catch(function () { /* ignore */ });
        return;
      }
      if (playFallbackChime()) toast("Playing offline Adhan chime.");
      else { $("stopAdhanBtn").hidden = true; toast("Could not play Adhan audio."); }
    };
    if (p && p.catch) {
      p.catch(function () {
        if (playFallbackChime()) toast("Playing offline Adhan chime.");
        else { $("stopAdhanBtn").hidden = true; toast("Tap Test Adhan to allow audio playback."); }
      });
    }
  }

  function stopAdhan() {
    try { adhanAudio.pause(); adhanAudio.currentTime = 0; } catch (e) { /* ignore */ }
    if (adhanCtx) { try { adhanCtx.close(); } catch (e) { /* ignore */ } adhanCtx = null; }
    if (isNativeApp() && window.HifzNative && window.HifzNative.stopAdhanNow) {
      window.HifzNative.stopAdhanNow();
    }
    $("stopAdhanBtn").hidden = true;
  }

  // ---------- QIBLA COMPASS (Native True North + Web Fallback) ----------
  var qiblaListening = false;
  var qiblaHeading = null;
  var qiblaSmoothRot = 0;
  var qiblaCurrentBearing = 65;
  var qiblaFallbackTimer = null;
  var qiblaUsingNative = false;
  var qiblaAbsoluteOnly = false;

  function updateQiblaUI() {
    var loc = getActiveLocation();
    var deg = PR.qiblaBearing(loc.lat, loc.lng);
    var dist = PR.qiblaDistanceKm(loc.lat, loc.lng);
    var card = PR.cardinalDirection(deg);
    qiblaCurrentBearing = deg;

    var angleEl = $("qiblaAngle");
    var distEl = $("qiblaDistance");
    var arrowEl = $("qiblaArrow");
    var locEl = $("qiblaLocLabel");
    if (angleEl) angleEl.textContent = deg.toFixed(1) + "° " + card;
    if (distEl) distEl.textContent = Math.round(dist).toLocaleString() + " km";
    if (arrowEl) arrowEl.setAttribute("transform", "rotate(" + deg.toFixed(1) + " 110 110)");
    if (locEl) locEl.textContent = loc.name || (loc.lat.toFixed(4) + ", " + loc.lng.toFixed(4));
    if (qiblaUsingNative && isNativeApp() && window.HifzNative && window.HifzNative.setNativeCompassLocation) {
      window.HifzNative.setNativeCompassLocation(loc.lat, loc.lng);
    }
    applyQiblaHeading(qiblaHeading, null);
  }

  function updateQiblaAccuracyUI(accuracy, isTrueNorth, pitch) {
    var accEl = $("qiblaAccuracy");
    var warnEl = $("qiblaCalWarn");
    if (!accEl) return;
    accEl.classList.remove("high", "med", "low");
    if (typeof accuracy !== "number") {
      accEl.textContent = isTrueNorth ? "True North" : "Web compass";
      accEl.classList.add("med");
      if (warnEl) warnEl.hidden = true;
      return;
    }
    var tilted = typeof pitch === "number" && Math.abs(pitch) > 60;
    if (accuracy >= 3) {
      accEl.textContent = (isTrueNorth ? "True North · " : "") + "High accuracy";
      accEl.classList.add("high");
      if (warnEl) {
        warnEl.hidden = !tilted;
        if (tilted) warnEl.textContent = "Hold your phone flat (screen facing up) for the most accurate Qibla reading.";
      }
    } else if (accuracy === 2) {
      accEl.textContent = (isTrueNorth ? "True North · " : "") + "Medium accuracy";
      accEl.classList.add("med");
      if (warnEl) {
        warnEl.hidden = !tilted;
        if (tilted) warnEl.textContent = "Hold your phone flat (screen facing up) for the most accurate Qibla reading.";
      }
    } else {
      accEl.textContent = accuracy === 1 ? "Low accuracy — calibrate" : "Needs calibration";
      accEl.classList.add("low");
      if (warnEl) {
        warnEl.textContent = "Compass accuracy is low. Move your phone in a figure 8 away from magnets or metal cases.";
        warnEl.hidden = false;
      }
    }
  }

  function applyQiblaHeading(heading, meta) {
    var rose = $("qiblaRose");
    var card = $("qiblaCard");
    var badge = $("qiblaStatus");
    var headEl = $("qiblaHeadingVal");
    if (!rose || !card || !badge) return;
    if (typeof heading !== "number" || isNaN(heading)) {
      rose.setAttribute("transform", "rotate(0 110 110)");
      card.classList.remove("aligned");
      if (headEl) headEl.textContent = "--°";
      return;
    }
    var target = -heading;
    qiblaSmoothRot = PR.unwrapAngle(qiblaSmoothRot, target);
    rose.setAttribute("transform", "rotate(" + qiblaSmoothRot.toFixed(1) + " 110 110)");

    if (headEl) headEl.textContent = Math.round(heading) + "° " + PR.cardinalDirection(heading);

    var diff = Math.abs(PR.relativeQiblaAngle(qiblaCurrentBearing, heading));
    if (diff <= 5) {
      card.classList.add("aligned");
      badge.textContent = "Aligned with Qibla";
    } else {
      card.classList.remove("aligned");
      badge.textContent = (meta && meta.isTrueNorth) ? "True North live" : "Live compass";
    }
    if (meta) updateQiblaAccuracyUI(meta.accuracy, meta.isTrueNorth, meta.pitch);
  }

  function onDeviceOrientation(e) {
    var heading = null;
    if (typeof e.webkitCompassHeading === "number" && !isNaN(e.webkitCompassHeading)) {
      heading = e.webkitCompassHeading;
    } else if (e.absolute === true && typeof e.alpha === "number" && !isNaN(e.alpha)) {
      heading = (360 - e.alpha) % 360;
    }
    if (heading === null) return;
    clearTimeout(qiblaFallbackTimer);
    qiblaHeading = ((heading % 360) + 360) % 360;
    applyQiblaHeading(qiblaHeading, { isTrueNorth: typeof e.webkitCompassHeading === "number" });
  }

  function startQiblaCompass() {
    if (qiblaListening) return;
    var btn = $("qiblaEnableBtn");
    var badge = $("qiblaStatus");
    var loc = getActiveLocation();

    if (isNativeApp() && window.HifzNative && window.HifzNative.startNativeCompass) {
      if (btn) btn.hidden = true;
      qiblaListening = true;
      qiblaUsingNative = true;
      window.HifzNative.startNativeCompass(loc.lat, loc.lng, function (data) {
        if (!data || typeof data.heading !== "number" || isNaN(data.heading)) return;
        clearTimeout(qiblaFallbackTimer);
        qiblaHeading = ((data.heading % 360) + 360) % 360;
        applyQiblaHeading(qiblaHeading, data);
      }).then(function (started) {
        if (!started && badge) badge.textContent = "Static bearing";
      });
      return;
    }

    if (typeof window.DeviceOrientationEvent === "undefined") {
      if (badge) badge.textContent = "Static bearing";
      if (btn) btn.hidden = true;
      return;
    }
    if (typeof window.DeviceOrientationEvent.requestPermission === "function") {
      if (btn) btn.hidden = false;
      if (badge) badge.textContent = "Tap to enable";
      return;
    }
    if (btn) btn.hidden = true;
    qiblaListening = true;
    qiblaUsingNative = false;
    qiblaAbsoluteOnly = "ondeviceorientationabsolute" in window;
    if (qiblaAbsoluteOnly) {
      window.addEventListener("deviceorientationabsolute", onDeviceOrientation, true);
    } else {
      window.addEventListener("deviceorientation", onDeviceOrientation, true);
    }
    clearTimeout(qiblaFallbackTimer);
    qiblaFallbackTimer = setTimeout(function () {
      if (qiblaHeading === null && badge) badge.textContent = "Static bearing";
    }, 1800);
  }

  function stopQiblaCompass() {
    clearTimeout(qiblaFallbackTimer);
    if (!qiblaListening) return;
    qiblaListening = false;
    if (qiblaUsingNative && isNativeApp() && window.HifzNative && window.HifzNative.stopNativeCompass) {
      qiblaUsingNative = false;
      window.HifzNative.stopNativeCompass();
      return;
    }
    window.removeEventListener("deviceorientationabsolute", onDeviceOrientation, true);
    window.removeEventListener("deviceorientation", onDeviceOrientation, true);
  }

  $("qiblaEnableBtn").onclick = function () {
    if (typeof window.DeviceOrientationEvent !== "undefined" && typeof window.DeviceOrientationEvent.requestPermission === "function") {
      window.DeviceOrientationEvent.requestPermission().then(function (res) {
        if (res === "granted") {
          $("qiblaEnableBtn").hidden = true;
          qiblaListening = true;
          window.addEventListener("deviceorientation", onDeviceOrientation, true);
          toast("Live Qibla compass enabled.");
        } else {
          toast("Compass permission was not granted.");
        }
      }).catch(function () {
        toast("Could not enable compass sensor.");
      });
    } else {
      startQiblaCompass();
    }
  };

  function sendPrayerNotification(title, body) {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    try { new Notification(title, { body: body, icon: "icons/icon-192.png" }); } catch (e) { /* ignore */ }
  }

  function initPrayerSelects() {
    var citySel = $("prayerCity");
    if (!citySel.options.length) {
      PR.CITIES.forEach(function (c) {
        var o = el("option", null, c.name); o.value = c.id; citySel.appendChild(o);
      });
    }
    var methSel = $("prayerMethod");
    if (!methSel.options.length) {
      Object.keys(PR.METHODS).forEach(function (id) {
        var o = el("option", null, PR.METHODS[id].name); o.value = id; methSel.appendChild(o);
      });
    }
  }

  function updatePrayerUI() {
    var loc = getActiveLocation();
    var now = new Date();
    var tz = (typeof loc.tz === "number") ? loc.tz : (-now.getTimezoneOffset() / 60);
    var times = PR.calculate(now, loc.lat, loc.lng, tz, state.settings.prayerMethod || "MWL", state.settings.prayerAsr || "standard");
    var nxt = PR.nextPrayer(times, now);

    $("prayerLocationLabel").textContent = loc.name + " (" + (PR.METHODS[state.settings.prayerMethod || "MWL"].name) + ")";
    $("nextPrayerName").textContent = nxt.label + (nxt.tomorrow ? " (Tomorrow)" : "");
    $("nextPrayerTime").textContent = PR.formatTime(nxt.hours);
    $("prayerCountdown").textContent = PR.formatCountdown(nxt.secondsLeft);

    var list = $("prayerList");
    list.textContent = "";
    var rows = [
      { key: "fajr", label: "Fajr" },
      { key: "sunrise", label: "Sunrise", sunrise: true },
      { key: "dhuhr", label: "Dhuhr" },
      { key: "asr", label: "Asr" },
      { key: "maghrib", label: "Maghrib" },
      { key: "isha", label: "Isha" }
    ];
    rows.forEach(function (r) {
      var isNext = !nxt.tomorrow && nxt.key === r.key;
      var row = el("div", "prayer-row" + (isNext ? " next" : "") + (r.sunrise ? " sunrise" : ""));
      row.appendChild(el("span", null, r.label + (isNext ? " (Next)" : "")));
      row.appendChild(el("span", "p-time", PR.formatTime(times[r.key])));
      list.appendChild(row);
    });

    updateQiblaUI();

    // Check if a prayer time just started (within 5 seconds)
    if (nxt.secondsLeft <= 2 && !nxt.tomorrow) {
      var triggerKey = today() + ":" + nxt.key;
      if (playedAdhanKey !== triggerKey) {
        playedAdhanKey = triggerKey;
        if (state.settings.adhan && !isNativeApp()) playAdhan(nxt.key);
        if (state.settings.notifications && !isNativeApp()) sendPrayerNotification("Time for " + nxt.label, "It is time for " + nxt.label + " prayer (" + PR.formatTime(nxt.hours) + ").");
      }
    }
  }

  function renderPrayer() {
    initPrayerSelects();
    $("prayerCity").value = state.settings.prayerCity || "abuja";
    $("prayerMethod").value = state.settings.prayerMethod || "MWL";
    $("prayerAsr").value = state.settings.prayerAsr || "standard";
    $("adhanToggle").checked = !!state.settings.adhan;
    $("adhanVoice").value = ADHAN_FILES[state.settings.adhanVoice] ? state.settings.adhanVoice : "adhan_makkah";
    $("fajrAdhanToggle").checked = state.settings.fajrAdhan !== false;
    $("notifToggle").checked = !!state.settings.notifications;
    updatePrayerUI();
    startQiblaCompass();
    if (!prayerTimer) prayerTimer = setInterval(function () { if (!$("tab-prayer").hidden) updatePrayerUI(); }, 1000);
  }

  $("prayerCity").onchange = function () {
    state.settings.prayerCity = $("prayerCity").value;
    state.settings.prayerGeo = null;
    save(); updatePrayerUI(); syncNativeAdhan(false);
  };
  $("prayerMethod").onchange = function () { state.settings.prayerMethod = $("prayerMethod").value; save(); updatePrayerUI(); syncNativeAdhan(false); };
  $("prayerAsr").onchange = function () { state.settings.prayerAsr = $("prayerAsr").value; save(); updatePrayerUI(); syncNativeAdhan(false); };
  function applyGpsCoordinates(lat, lng, accuracyM, isCached) {
    var rLat = Math.round(lat * 10000) / 10000;
    var rLng = Math.round(lng * 10000) / 10000;
    var accText = (typeof accuracyM === "number" && accuracyM > 0) ? " (±" + Math.round(accuracyM) + " m)" : "";
    var baseName = "GPS " + rLat.toFixed(4) + ", " + rLng.toFixed(4) + accText;
    state.settings.prayerGeo = { name: baseName, lat: rLat, lng: rLng, accuracy: accuracyM || null };
    save();
    updatePrayerUI();
    syncNativeAdhan(false);
    toast(isCached ? "Location updated from last GPS fix." : "GPS locked! Prayer times and Qibla updated.");

    // Optional non-blocking reverse geocode to add city/area name when online
    if (typeof fetch === "function") {
      try {
        fetch("https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=" + encodeURIComponent(rLat) + "&longitude=" + encodeURIComponent(rLng) + "&localityLanguage=en")
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (j) {
            if (!j || !state.settings.prayerGeo || state.settings.prayerGeo.lat !== rLat || state.settings.prayerGeo.lng !== rLng) return;
            var place = [j.locality || j.city, j.principalSubdivision || j.countryName].filter(Boolean).join(", ");
            if (place) {
              state.settings.prayerGeo.name = place + accText;
              save();
              updatePrayerUI();
            }
          }).catch(function () { /* offline is fine */ });
      } catch (e) { /* ignore */ }
    }
  }

  function grabGpsLocation(btn) {
    var origText = btn ? btn.textContent : "";
    if (btn) { btn.disabled = true; btn.textContent = "Getting GPS location..."; }
    function done() {
      if (btn) { btn.disabled = false; btn.textContent = origText; }
    }

    if (isNativeApp() && window.HifzNative && window.HifzNative.getNativeLocation) {
      window.HifzNative.getNativeLocation().then(function (res) {
        done();
        if (res && typeof res.lat === "number" && typeof res.lng === "number") {
          applyGpsCoordinates(res.lat, res.lng, res.accuracy, !!res.isCached);
        } else {
          toast("Could not read GPS coordinates. Please try again.");
        }
      }, function (err) {
        done();
        var msg = (err && (err.message || err.errorMessage)) || "Could not get GPS location. Turn on Location and try again.";
        toast(msg);
      });
      return;
    }

    if (!navigator.geolocation) {
      done();
      toast("Location is not available in this browser. Pick your city above.");
      return;
    }
    navigator.geolocation.getCurrentPosition(function (pos) {
      done();
      applyGpsCoordinates(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy, false);
    }, function (err) {
      done();
      var msg = (err && err.code === 1)
        ? "Location permission was denied. Allow location access in your browser settings."
        : "Could not get GPS location. Turn on Location and try again.";
      toast(msg);
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
  }

  $("prayerGeoBtn").onclick = function () { grabGpsLocation($("prayerGeoBtn")); };
  if ($("qiblaGpsBtn")) $("qiblaGpsBtn").onclick = function () { grabGpsLocation($("qiblaGpsBtn")); };
  $("adhanToggle").onchange = function () { state.settings.adhan = $("adhanToggle").checked; save(); syncNativeAdhan(true); };
  $("adhanVoice").onchange = function () {
    state.settings.adhanVoice = $("adhanVoice").value;
    adhanAudio.src = ADHAN_FILES[state.settings.adhanVoice] || ADHAN_LOCAL;
    try { adhanAudio.load(); } catch (e) { /* ignore */ }
    save();
    syncNativeAdhan(false);
  };
  $("fajrAdhanToggle").onchange = function () {
    state.settings.fajrAdhan = $("fajrAdhanToggle").checked;
    save();
    syncNativeAdhan(false);
  };
  $("testAdhanBtn").onclick = function () { playAdhan(); };
  $("stopAdhanBtn").onclick = stopAdhan;
  $("testBgAdhanBtn").onclick = function () {
    if (isNativeApp() && window.HifzNative && window.HifzNative.scheduleTestAdhan) {
      var voice = selectedAdhanSound();
      window.HifzNative.scheduleTestAdhan(5000, voice, "Mirqah Adhan Test").then(function (ok) {
        if (ok) {
          $("stopAdhanBtn").hidden = false;
          toast("Full Adhan will start in 5 seconds. You can lock your phone now.");
        } else {
          toast("Please allow notifications for Mirqah in your phone settings.");
        }
      }, function () { toast("Could not schedule background Adhan test."); });
    }
  };
  $("notifToggle").onchange = function () {
    var want = $("notifToggle").checked;
    if (!want) { state.settings.notifications = false; save(); syncNativeAdhan(false); return; }
    if (isNativeApp() && window.HifzNative.requestNotificationPermission) {
      window.HifzNative.requestNotificationPermission().then(function (ok) {
        if (ok) {
          state.settings.notifications = true; save(); syncNativeAdhan(false); toast("Prayer notifications enabled.");
        } else {
          $("notifToggle").checked = false; state.settings.notifications = false; save(); syncNativeAdhan(false);
          toast("Please allow notifications for Mirqah in your phone settings.");
        }
      });
      return;
    }
    if (!("Notification" in window)) { $("notifToggle").checked = false; toast("Notifications are not supported in this browser."); return; }
    Notification.requestPermission().then(function (perm) {
      if (perm === "granted") {
        state.settings.notifications = true; save(); syncNativeAdhan(false); toast("Prayer notifications enabled.");
      } else {
        $("notifToggle").checked = false; state.settings.notifications = false; save();
        toast("Notification permission was not granted.");
      }
    });
  };
  $("testNotifBtn").onclick = function () {
    if (isNativeApp() && window.HifzNative.sendTestNotification) {
      window.HifzNative.sendTestNotification(2000).then(function (ok) {
        if (ok) toast("Test notification sent! Check your notification bar in 2 seconds.");
        else toast("Please allow notifications for Mirqah in your phone settings.");
      }, function () { toast("Please allow notifications for Mirqah in your phone settings."); });
      return;
    }
    if (!("Notification" in window)) { toast("Notifications are not supported in this browser."); return; }
    if (Notification.permission === "granted") {
      sendPrayerNotification("Mirqah Prayer Reminder", "Notifications are working on this device.");
      toast("Test notification sent.");
    } else {
      Notification.requestPermission().then(function (perm) {
        if (perm === "granted") {
          state.settings.notifications = true; $("notifToggle").checked = true; save();
          sendPrayerNotification("Mirqah Prayer Reminder", "Notifications are working on this device.");
          toast("Test notification sent.");
        } else {
          toast("Please allow notifications in your browser settings first.");
        }
      });
    }
  };

  // ---------- BASIC ARABIC TUTOR ----------
  var arMode = "letters";
  var arSelectedLetter = 0;
  var arVowelConsonant = 0;
  var arQuizType = "letters";
  var arCurQuestion = null;
  var arQuizStreak = 0;

  // Arabic pronunciation for the Arabic Tutor (Hear letter, Hear word, vowels, joining, quiz).
  // Order: native Android text to speech inside the app, then the browser voice on the web,
  // then an online Arabic pronunciation clip, then a clear helpful message.
  var arSpeakToken = 0;
  var arClipAudio = null;

  function arabicOnlineClipUrl(text) {
    return "https://translate.googleapis.com/translate_tts?client=gtx&ie=UTF-8&tl=ar&q=" + encodeURIComponent(text);
  }

  function stopArabicClip() {
    if (arClipAudio) { try { arClipAudio.pause(); } catch (e) { /* ignore */ } arClipAudio = null; }
  }

  function playArabicClip(text, token) {
    return new Promise(function (resolve) {
      if (navigator.onLine === false) { resolve(false); return; }
      var done = false;
      function finish(ok) { if (!done) { done = true; resolve(ok); } }
      try {
        stopArabicClip();
        var a = new Audio(arabicOnlineClipUrl(text));
        arClipAudio = a;
        a.onplaying = function () { finish(true); };
        a.onerror = function () { finish(false); };
        var p = a.play();
        if (p && p.then) p.then(function () { finish(true); }, function () { finish(false); });
        setTimeout(function () { finish(!a.paused && !a.error); }, 6000);
      } catch (e) { finish(false); }
    }).then(function (ok) { return token === arSpeakToken && ok; });
  }

  function arabicSpeechProblemMessage(nativeApp, reason) {
    if (navigator.onLine === false) {
      return nativeApp
        ? "No Arabic voice yet. Connect to the internet, or install Arabic in Android Settings > Text-to-speech."
        : "Could not play pronunciation. Connect to the internet and try again.";
    }
    if (nativeApp && reason === "missing_arabic_voice") {
      return "Could not play pronunciation. Install the Arabic voice in Android Settings > Text-to-speech.";
    }
    return "Could not play pronunciation right now. Please try again.";
  }

  function arabicFallback(text, token, nativeApp, reason) {
    if (token !== arSpeakToken) return;
    playArabicClip(text, token).then(function (ok) {
      if (ok || token !== arSpeakToken) return;
      toast(arabicSpeechProblemMessage(nativeApp, reason));
    });
  }

  function speakArabicWeb(text, token) {
    if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
      arabicFallback(text, token, false, "no_speech_synthesis");
      return;
    }
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = "ar-SA";
      u.rate = 0.85;
      var voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
      var hasArabic = false;
      for (var i = 0; i < voices.length; i++) {
        if (/^ar/i.test(voices[i].lang)) { u.voice = voices[i]; hasArabic = true; break; }
      }
      var started = false;
      u.onstart = function () { started = true; };
      u.onerror = function (ev) {
        if (token !== arSpeakToken) return;
        if (ev && (ev.error === "interrupted" || ev.error === "canceled")) return;
        arabicFallback(text, token, false, "web_error");
      };
      window.speechSynthesis.speak(u);
      // Some browsers accept the request but never speak when no voice exists.
      setTimeout(function () {
        if (token !== arSpeakToken || started) return;
        var busy = window.speechSynthesis.speaking || window.speechSynthesis.pending;
        if (!busy && !hasArabic) arabicFallback(text, token, false, "web_silent");
      }, 1500);
    } catch (e) {
      arabicFallback(text, token, false, "web_error");
    }
  }

  function speakArabic(text) {
    text = String(text || "");
    if (!text) return;
    var token = ++arSpeakToken;
    stopArabicClip();
    var N = window.HifzNative || window.MirqahNative;
    if (N && N.canSpeakArabicNatively && N.canSpeakArabicNatively()) {
      try { if ("speechSynthesis" in window) window.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
      N.speakArabic(text, 0.82).then(function (res) {
        if (token !== arSpeakToken) return;
        if (res && res.spoken) return;
        var reason = res && res.reason;
        if (reason === "stopped") return; // replaced by a newer tap or stopped on purpose
        arabicFallback(text, token, true, reason);
      }, function () {
        arabicFallback(text, token, true, "error");
      });
      return;
    }
    if (N && N.isNative && N.isNative()) {
      // Inside the Android app, never fall back to browser speech (WebView has none).
      arabicFallback(text, token, true, "plugin_unavailable");
      return;
    }
    speakArabicWeb(text, token);
  }

  function renderArabic() {
    $("arViewLetters").hidden = arMode !== "letters";
    $("arViewVowels").hidden = arMode !== "vowels";
    $("arViewJoining").hidden = arMode !== "joining";
    $("arViewQuiz").hidden = arMode !== "quiz";
    document.querySelectorAll("#arabicModes .chip").forEach(function (c) { c.classList.toggle("active", c.dataset.mode === arMode); });
    if (arMode === "letters") renderLettersView();
    if (arMode === "vowels") renderVowelsView();
    if (arMode === "joining") renderJoiningView();
    if (arMode === "quiz") renderQuizView();
  }

  function renderLettersView() {
    var lt = AR.LETTERS[arSelectedLetter];
    var det = $("letterDetail"); det.textContent = "";
    var head = el("div", "letter-head");
    var titleBox = el("div");
    titleBox.appendChild(el("strong", null, lt.name + " (" + lt.tr + ")"));
    if (lt.nonConnect) titleBox.appendChild(el("div", "muted", "Does not connect to the letter after it."));
    head.appendChild(titleBox);
    var hearBtn = el("button", "btn small", "Hear letter");
    hearBtn.onclick = function () { speakArabic(lt.ch); };
    head.appendChild(hearBtn);
    det.appendChild(head);

    var forms = el("div", "letter-forms");
    forms.dir = "rtl";
    var labels = ["Isolated", "Beginning", "Middle", "End"];
    lt.forms.forEach(function (f, idx) {
      var fb = el("div", "form-box");
      fb.appendChild(el("div", "fb-ar", f));
      fb.appendChild(el("div", "fb-lbl", labels[idx]));
      forms.appendChild(fb);
    });
    det.appendChild(forms);

    var ex = el("div", "letter-ex");
    var exTxt = el("div");
    exTxt.appendChild(el("div", null, "Example: " + lt.exTr + " (" + lt.exEn + ")"));
    var exAr = el("div", "arabic", lt.ex); exAr.style.fontSize = "1.7rem"; exAr.style.lineHeight = "1.4"; exAr.lang = "ar"; exAr.dir = "rtl";
    ex.appendChild(exTxt);
    ex.appendChild(exAr);
    var hearWord = el("button", "btn small ghost", "Hear");
    hearWord.onclick = function () { speakArabic(lt.ex); };
    ex.appendChild(hearWord);
    det.appendChild(ex);

    var grid = $("letterGrid"); grid.textContent = "";
    AR.LETTERS.forEach(function (item, idx) {
      var tile = el("button", "ar-tile" + (idx === arSelectedLetter ? " active" : ""));
      tile.appendChild(el("span", "ar-ch", item.ch));
      tile.appendChild(el("span", "ar-nm", item.name));
      tile.onclick = function () { arSelectedLetter = idx; renderLettersView(); speakArabic(item.ch); };
      grid.appendChild(tile);
    });
  }

  function renderVowelsView() {
    var chips = $("vowelLetterChips"); chips.textContent = "";
    AR.SAMPLE_CONSONANTS.forEach(function (c, idx) {
      var b = el("button", "chip" + (idx === arVowelConsonant ? " active" : ""), c.ch + " " + c.name);
      b.onclick = function () { arVowelConsonant = idx; renderVowelsView(); };
      chips.appendChild(b);
    });

    var c = AR.SAMPLE_CONSONANTS[arVowelConsonant];
    var list = $("vowelList"); list.textContent = "";
    AR.HARAKAT.forEach(function (h) {
      var row = el("div", "item vowel-row");
      var sample = (h.id === "sukun" || h.id === "shadda" ? "أَ" : "") + c.ch + h.mark + (h.id === "tanween_fath" ? "ا" : "");
      var big = el("div", "vowel-big", sample); big.lang = "ar"; big.dir = "rtl";
      var info = el("div"); info.style.flex = "1";
      info.appendChild(el("strong", null, h.name + " (" + h.ar + ")"));
      info.appendChild(el("div", "muted", "Sound: " + h.exSound(c.tr) + ", " + h.sound));
      var btn = el("button", "btn small ghost", "Hear");
      btn.onclick = function () { speakArabic(sample); };
      row.appendChild(big);
      row.appendChild(info);
      row.appendChild(btn);
      list.appendChild(row);
    });
  }

  function renderJoiningView() {
    var list = $("joiningList"); list.textContent = "";
    AR.JOINING_WORDS.forEach(function (w) {
      var row = el("div", "item join-row");
      var left = el("div");
      var parts = el("div", "join-parts", w.parts.join(" + ")); parts.lang = "ar"; parts.dir = "rtl";
      left.appendChild(parts);
      left.appendChild(el("div", "muted", w.tr + " (" + w.en + ")"));
      var right = el("div", "item-actions");
      right.style.alignItems = "center";
      var wordEl = el("div", "join-word", w.word); wordEl.lang = "ar"; wordEl.dir = "rtl";
      var btn = el("button", "btn small ghost", "Hear");
      btn.onclick = function () { speakArabic(w.word); };
      right.appendChild(wordEl);
      right.appendChild(btn);
      row.appendChild(left);
      row.appendChild(right);
      list.appendChild(row);
    });
  }

  function nextQuizQuestion() {
    arCurQuestion = AR.makeQuizQuestion(arQuizType);
    $("quizPrompt").textContent = arCurQuestion.prompt;
    $("quizArabic").textContent = arCurQuestion.arabic;
    $("quizFeedback").textContent = ""; $("quizFeedback").classList.remove("quiz-good", "quiz-try");
    $("quizNextBtn").hidden = true;
    $("quizScorePill").textContent = (state.arabicStars || 0) + " stars" + (arQuizStreak >= 2 ? " (" + arQuizStreak + " streak)" : "");

    var optsBox = $("quizOptions"); optsBox.textContent = "";
    var answered = false;
    arCurQuestion.options.forEach(function (opt) {
      var btn = el("button", "quiz-opt", opt.label);
      btn.onclick = function () {
        if (answered) return;
        answered = true;
        if (opt.correct) {
          btn.classList.add("ok");
          state.arabicStars = (state.arabicStars || 0) + 1;
          arQuizStreak++;
          save();
          $("quizFeedback").textContent = "Correct! Great job."; $("quizFeedback").classList.remove("quiz-try"); $("quizFeedback").classList.add("quiz-good");
        } else {
          btn.classList.add("bad");
          arQuizStreak = 0;
          Array.prototype.forEach.call(optsBox.children, function (child, idx) {
            if (arCurQuestion.options[idx].correct) child.classList.add("ok");
          });
          $("quizFeedback").textContent = "Good try. Look at the green answer above."; $("quizFeedback").classList.remove("quiz-good"); $("quizFeedback").classList.add("quiz-try");
        }
        $("quizScorePill").textContent = (state.arabicStars || 0) + " stars" + (arQuizStreak >= 2 ? " (" + arQuizStreak + " streak)" : "");
        $("quizNextBtn").hidden = false;
      };
      optsBox.appendChild(btn);
    });
  }

  function renderQuizView() {
    document.querySelectorAll("#quizTypeChips .chip").forEach(function (c) { c.classList.toggle("active", c.dataset.qtype === arQuizType); });
    if (!arCurQuestion) nextQuizQuestion();
  }

  document.querySelectorAll("#arabicModes .chip").forEach(function (c) {
    c.onclick = function () { arMode = c.dataset.mode; renderArabic(); };
  });
  document.querySelectorAll("#quizTypeChips .chip").forEach(function (c) {
    c.onclick = function () { arQuizType = c.dataset.qtype; arCurQuestion = null; renderQuizView(); };
  });
  $("quizHearBtn").onclick = function () { if (arCurQuestion) speakArabic(arCurQuestion.speak); };
  $("quizNextBtn").onclick = nextQuizQuestion;

  // ---------- ABOUT ----------
  function renderAbout() {
    $("aboutStats").textContent = memCount() + " ayahs memorised, " + L.streak(state.days, today()) + " day streak, " + state.days.length + " study days in total.";
    var cached = 0; for (var n = 1; n <= 114; n++) if (localStorage.getItem("hr.s." + n)) cached++;
    $("offlineMsg").textContent = cached + " of 114 surahs saved on this phone.";
    $("offlineBar").style.width = Math.round(cached / 114 * 100) + "%";
  }
  $("exportBtn").onclick = function () {
    var blob = new Blob([JSON.stringify({ app: "hifz-rafiq", exported: new Date().toISOString(), data: state }, null, 2)], { type: "application/json" });
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "hifz-rafiq-progress-" + today() + ".json";
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    toast("Progress file saved.");
  };
  $("importBtn").onclick = function () { $("importFile").click(); };
  $("importFile").onchange = function () {
    var f = $("importFile").files[0]; if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      try {
        var j = JSON.parse(r.result), d = j.data || j;
        if (!d || typeof d.memorised !== "object") throw new Error("bad");
        var n = defaults();
        n.settings = Object.assign(n.settings, d.settings || {}); n.plan = Object.assign(n.plan, d.plan || {});
        n.memorised = d.memorised; n.days = Array.isArray(d.days) ? d.days : []; n.current = Object.assign(n.current, d.current || {});
        if (typeof d.arabicStars === "number") n.arabicStars = d.arabicStars;
        state = n; save(); toast("Progress imported."); renderAbout(); updateStreak();
      } catch (e) { toast("That file is not a Mirqah progress file."); }
      $("importFile").value = "";
    };
    r.readAsText(f);
  };
  $("offlineBtn").onclick = function () {
    var btn = $("offlineBtn"), n = 0, failed = 0;
    btn.disabled = true;
    function next() {
      if (n >= 114) { btn.disabled = false; $("offlineMsg").textContent = failed ? failed + " surahs could not be saved. Try again later." : "All surahs are saved on this phone."; return; }
      n++;
      $("offlineMsg").textContent = "Saving surah " + n + " of 114...";
      $("offlineBar").style.width = Math.round(n / 114 * 100) + "%";
      getSurah(n).then(next, function () { failed++; next(); });
    }
    next();
  };
  var deferredInstall = null;
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); deferredInstall = e; $("installBtn").hidden = false; });
  $("installBtn").onclick = function () { if (deferredInstall) { deferredInstall.prompt(); deferredInstall = null; $("installBtn").hidden = true; } };

  // ---------- ANDROID APP (native Adhan notifications) ----------
  var NAT = window.HifzNative;
  function isNativeApp() { var n = window.HifzNative; return !!(n && n.isNative && n.isNative()); }
  var nativeSyncTimer = null;

  function showNativeAdhanStatus(st) {
    var box = $("nativeAdhanStatus");
    if (!box) return;
    box.hidden = false;
    if (!st) { box.textContent = ""; box.hidden = true; return; }
    if (st.off) { box.textContent = "Adhan alerts are off. Turn on Adhan or prayer notifications to get alerts when the app is closed."; return; }
    if (st.permission && st.permission !== "granted") { box.textContent = "Please allow notifications for Mirqah in your phone settings so the Adhan can alert you."; return; }
    if (st.scheduled) {
      var nx = st.next;
      var when = nx ? nx.label + " at " + nx.at.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) + (nx.at.toDateString() !== new Date().toDateString() ? " tomorrow" : "") : "";
      box.textContent = "Adhan alerts are scheduled on this phone, even when the app is closed" + (when ? ". Next: " + when : "") + "." +
        (st.exact === "denied" ? " For alerts exactly on time, allow Alarms and reminders for Mirqah in Android settings." : "");
    } else {
      box.textContent = st.error ? "Could not schedule Adhan alerts: " + st.error : "";
      if (!box.textContent) box.hidden = true;
    }
  }

  function syncNativeAdhan(ask) {
    if (!isNativeApp()) return;
    clearTimeout(nativeSyncTimer);
    nativeSyncTimer = setTimeout(function () {
      NAT.syncPrayerAlerts(state.settings, getActiveLocation, { ask: !!ask }).then(showNativeAdhanStatus, function () { /* ignore */ });
    }, 300);
  }

  function setupNativeApp() {
    if (!isNativeApp()) return;
    document.body.classList.add("native-app");
    var notice = $("adhanNotice");
    if (notice) notice.textContent = "In the Android app, the full Adhan plays to the end even when the app is closed or the screen is locked, with a Stop Adhan button on your lock screen.";
    var bgBtn = $("testBgAdhanBtn");
    if (bgBtn) bgBtn.hidden = false;
    // Ask for notification permission once, then schedule the coming week of prayers.
    syncNativeAdhan(!state.settings.nativeAskedNotifications);
    if (!state.settings.nativeAskedNotifications) { state.settings.nativeAskedNotifications = true; save(); }
    if (NAT && NAT.onNativeAudioChange) {
      NAT.onNativeAudioChange(applyNativeAudioState, applyNativeAudioState);
    }
    syncNativeAudioFromService();
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) {
        syncNativeAdhan(false);
        syncNativeAudioFromService();
      }
    });
    var AppPlugin = NAT && NAT.plugin ? NAT.plugin("App") : null;
    if (AppPlugin && AppPlugin.addListener) {
      AppPlugin.addListener("appStateChange", function (st) {
        if (st && st.isActive) syncNativeAudioFromService();
      });
    }
    // Refresh the schedule every few hours while the app stays open, so the week ahead stays filled.
    setInterval(function () { syncNativeAdhan(false); }, 6 * 3600 * 1000);
  }

  // ---------- start ----------
  if ("serviceWorker" in navigator) window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () { /* ignore */ }); });
  window.addEventListener("hashchange", function () { showTab(location.hash.replace("#", "")); });
  window.__hifz = {
    state: function () { return state; }, getSurah: getSurah,
    saveAndRefresh: function () { save(); updateStreak(); showTab(location.hash.replace("#", "") || "today"); }
  };
  setupNativeApp();
  updateStreak();
  showTab(location.hash.replace("#", "") || "today");
})();
