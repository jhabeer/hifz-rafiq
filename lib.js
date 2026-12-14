/* Hifz Rafiq core logic. Works in the browser (window.HifzLib) and in node (module.exports). */
(function (root) {
  "use strict";

  var MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DD\u06DE\u06DF-\u06E8\u06E9\u06EA-\u06ED\u08D3-\u08FF\u0640]/g;

  function normalise(text) {
    if (!text) return "";
    var t = String(text).normalize("NFC");
    t = t.replace(MARKS, "");
    t = t.replace(/[\u0622\u0623\u0625\u0671\u0672\u0673\u0675]/g, "\u0627"); // alif forms
    t = t.replace(/\u0629/g, "\u0647"); // ta marbuta to ha
    t = t.replace(/[\u0649\u06CC\u06D2]/g, "\u064A"); // alif maqsura, farsi yeh to ya
    t = t.replace(/\u06A9/g, "\u0643"); // keheh to kaf
    t = t.replace(/\u0624/g, "\u0648"); // hamza on waw
    t = t.replace(/\u0626/g, "\u064A"); // hamza on ya
    t = t.replace(/\u0621/g, ""); // lone hamza
    t = t.replace(/[^\u0621-\u063A\u0641-\u064A\u0660-\u0669\s]/g, " "); // keep arabic letters
    t = t.replace(/\s+/g, " ").trim();
    return t;
  }

  // Split Uthmani text into display words. Stop marks and lone symbols join the word before them.
  function words(text) {
    var raw = String(text || "").split(/\s+/).filter(Boolean);
    var out = [];
    raw.forEach(function (tok) {
      var n = normalise(tok);
      if (!n && out.length) {
        out[out.length - 1].text += " " + tok;
      } else if (n) {
        out.push({ text: tok, norm: n });
      }
    });
    return out;
  }

  var BISMILLAH = "\u0628\u0633\u0645 \u0627\u0644\u0644\u0647 \u0627\u0644\u0631\u062D\u0645\u0646 \u0627\u0644\u0631\u062D\u064A\u0645";

  // The API puts the Bismillah at the start of ayah 1 for most surahs. Remove it for display.
  function stripBismillah(text, surah, ayah) {
    if (ayah !== 1 || surah === 1 || surah === 9) return text;
    var w = words(text);
    if (w.length > 4 && w.slice(0, 4).map(function (x) { return x.norm; }).join(" ") === BISMILLAH) {
      return w.slice(4).map(function (x) { return x.text; }).join(" ");
    }
    return text;
  }

  function levenshtein(a, b) {
    var m = a.length, n = b.length;
    if (!m) return n;
    if (!n) return m;
    var prev = [], cur = [], i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) {
        var cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      }
      var tmp = prev; prev = cur; cur = tmp;
    }
    return prev[n];
  }

  function similarity(a, b) {
    if (a === b) return 1;
    var len = Math.max(a.length, b.length);
    if (!len) return 1;
    return 1 - levenshtein(a, b) / len;
  }

  var MATCH_AT = 0.75;

  // Align expected words with heard words. Returns one entry per expected word.
  // status: "correct", "wrong" (heard something different) or "missed".
  function align(expectedNorms, heardNorms) {
    var n = expectedNorms.length, m = heardNorms.length;
    var GAP = -0.6;
    var S = [], P = [], i, j;
    for (i = 0; i <= n; i++) { S[i] = []; P[i] = []; for (j = 0; j <= m; j++) { S[i][j] = 0; P[i][j] = 0; } }
    for (i = 1; i <= n; i++) { S[i][0] = i * GAP; P[i][0] = 1; }
    for (j = 1; j <= m; j++) { S[0][j] = j * GAP; P[0][j] = 2; }
    for (i = 1; i <= n; i++) {
      for (j = 1; j <= m; j++) {
        var sim = similarity(expectedNorms[i - 1], heardNorms[j - 1]);
        var diag = S[i - 1][j - 1] + (sim >= MATCH_AT ? 1 + sim : -1 + sim);
        var up = S[i - 1][j] + GAP;
        var left = S[i][j - 1] + GAP;
        if (diag >= up && diag >= left) { S[i][j] = diag; P[i][j] = 0; }
        else if (up >= left) { S[i][j] = up; P[i][j] = 1; }
        else { S[i][j] = left; P[i][j] = 2; }
      }
    }
    var res = new Array(n);
    i = n; j = m;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && P[i][j] === 0) {
        var s2 = similarity(expectedNorms[i - 1], heardNorms[j - 1]);
        res[i - 1] = { status: s2 >= MATCH_AT ? "correct" : "wrong", heard: heardNorms[j - 1] };
        i--; j--;
      } else if (i > 0 && (j === 0 || P[i][j] === 1)) {
        res[i - 1] = { status: "missed", heard: "" };
        i--;
      } else {
        j--; // extra heard word, ignored
      }
    }
    return res;
  }

  // Compare expected Uthmani text with a transcript.
  function score(expectedText, transcript) {
    var exp = words(expectedText);
    var heard = normalise(transcript).split(" ").filter(Boolean);
    var al = align(exp.map(function (w) { return w.norm; }), heard);
    var correct = al.filter(function (a) { return a.status === "correct"; }).length;
    return {
      words: exp.map(function (w, k) { return { text: w.text, status: al[k].status, heard: al[k].heard }; }),
      correct: correct,
      total: exp.length,
      percent: exp.length ? Math.round((correct / exp.length) * 100) : 0
    };
  }

  // Pick the best of several recogniser alternatives.
  function bestScore(expectedText, alternatives) {
    var best = null;
    (alternatives || []).forEach(function (alt) {
      var s = score(expectedText, alt);
      s.transcript = alt;
      if (!best || s.percent > best.percent) best = s;
    });
    return best || score(expectedText, "");
  }

  // Dates and spaced repetition
  var INTERVALS = [1, 3, 7, 14, 30];

  function pad(x) { return x < 10 ? "0" + x : "" + x; }
  function dateStr(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parseDate(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2], 12, 0, 0); }
  function addDays(s, n) { var d = parseDate(s); d.setDate(d.getDate() + n); return dateStr(d); }
  function daysBetween(a, b) { return Math.round((parseDate(b) - parseDate(a)) / 86400000); }

  function newItem(today) {
    return { added: today, stage: 0, due: addDays(today, INTERVALS[0]), reviews: 0, last: today };
  }

  function review(item, remembered, today) {
    var it = {};
    for (var k in item) it[k] = item[k];
    it.reviews = (item.reviews || 0) + 1;
    it.last = today;
    if (remembered) it.stage = Math.min((item.stage || 0) + 1, INTERVALS.length - 1);
    else it.stage = 0;
    it.due = addDays(today, INTERVALS[it.stage]);
    return it;
  }

  function isDue(item, today) { return item.due <= today; }

  // Consecutive study days ending today (or yesterday if today is not studied yet).
  function streak(days, today) {
    var set = {};
    (days || []).forEach(function (d) { set[d] = true; });
    var cursor = set[today] ? today : addDays(today, -1);
    var count = 0;
    while (set[cursor]) { count++; cursor = addDays(cursor, -1); }
    return count;
  }


  var IS_IOS_HINT = "On iPhone, open this page in Safari, allow the microphone when asked, and turn on Dictation in Settings, General, Keyboard.";
  var ERR_MESSAGES = {
    "not-allowed": "The microphone or voice checking was blocked. " + IS_IOS_HINT + " On Android, allow the microphone for this site in Chrome.",
    "service-not-allowed": "Voice checking is not allowed in this browser. " + IS_IOS_HINT,
    "no-speech": "I did not hear anything. Tap Start reciting and recite a bit louder, in a quiet place.",
    "audio-capture": "No microphone was found on this device. Check that your microphone is connected and not used by another app.",
    "network": "Voice checking needs an internet connection. Please check your connection and try again.",
    "aborted": "Voice checking stopped before it finished. Tap Start reciting and try again.",
    "language-not-supported": "Arabic voice checking is not available on this device. On iPhone, add an Arabic keyboard in Settings, General, Keyboard, Keyboards, then try again."
  };
  function speechErrorMessage(code) {
    if (code && ERR_MESSAGES[code]) return ERR_MESSAGES[code];
    var c = code ? String(code) : "unknown";
    return "Voice checking could not finish. Please try again. If it keeps happening, open Hifz Rafiq in Safari or Chrome. Error code: " + c;
  }
  function isRetryableSpeechError(code) {
    return code === "no-speech" || code === "network" || code === "aborted";
  }
  function inAppBrowser(ua) {
    ua = String(ua || "");
    if (/Twitter|Instagram|FBAN|FBAV|FB_IAB|FBIOS|FB4A|TikTok|musical_ly|BytedanceWebview|Snapchat|LinkedInApp|Line\/|MicroMessenger|Pinterest|GSA\//i.test(ua)) return true;
    // iPhone or iPad web views inside other apps usually leave out the word Safari.
    if (/iPhone|iPad|iPod/i.test(ua) && !/Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua)) return true;
    // Android web views carry "; wv)".
    if (/Android/i.test(ua) && /; wv\)/i.test(ua)) return true;
    return false;
  }

  var api = {
    normalise: normalise, words: words, stripBismillah: stripBismillah, similarity: similarity,
    align: align, score: score, bestScore: bestScore,
    speechErrorMessage: speechErrorMessage, isRetryableSpeechError: isRetryableSpeechError, inAppBrowser: inAppBrowser,
    INTERVALS: INTERVALS, dateStr: dateStr, addDays: addDays, daysBetween: daysBetween,
    newItem: newItem, review: review, isDue: isDue, streak: streak
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.HifzLib = api;
})(typeof window !== "undefined" ? window : this);
