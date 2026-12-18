/* Mirqah core logic. Works in the browser (window.HifzLib) and in node (module.exports). */
(function (root) {
  "use strict";

  var MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DD\u06DE\u06DF-\u06E8\u06E9\u06EA-\u06ED\u08D3-\u08FF\u0640]/g;

  function normalise(text) {
    if (!text) return "";
    var t = String(text).normalize("NFC");
    t = t.replace(MARKS, "");
    t = t.replace(/[\u0622\u0623\u0625\u0671\u0672\u0673\u0675]/g, "\u0627"); // alif forms + hamzat wasl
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

  // Common Uthmani vs Imla'i orthographic normalisations (after normalise()).
  var SPELLING_MAP = {
    "الرحمان": "الرحمن",
    "السماوات": "السموات",
    "السموت": "السموات",
    "سماوات": "سموات",
    "سموت": "سموات",
    "الصلوه": "الصلاه",
    "صلوه": "صلاه",
    "الزكوه": "الزكاه",
    "زكوه": "زكاه",
    "الحيوه": "الحياه",
    "حيوه": "حياه",
    "الربوا": "الربا",
    "ربوا": "ربا",
    "الغدوه": "الغداه",
    "مشكوه": "مشكاه",
    "نجوه": "نجاه",
    "هاذا": "هذا",
    "هاذه": "هذه",
    "ذالك": "ذلك",
    "لاكن": "لكن",
    "الاه": "اله",
    "هاولاء": "هولاء",
    "هاولا": "هولاء",
    "هولاء": "هولاء",
    "هولا": "هولاء",
    "اولائك": "اوليك",
    "اولئك": "اوليك",
    "اوليك": "اوليك",
    "الشيطن": "الشيطان",
    "العلمين": "العالمين",
    "القيامه": "القيمه",
    "الملئكه": "الملايكه",
    "الملائكه": "الملايكه",
    "ابرهيم": "ابراهيم",
    "اسمعيل": "اسماعيل",
    "اسحق": "اسحاق",
    "سليمن": "سليمان",
    "هرون": "هارون",
    "داوود": "داود",
    "توراه": "توريه",
    "التوراه": "التوريه",
    "يايها": "ياايها"
  };

  function canonical(normWord) {
    if (!normWord) return "";
    if (SPELLING_MAP[normWord]) return SPELLING_MAP[normWord];
    // Handle prefixed wa / fa / bi / li on mapped words (e.g. والصلوه, بالصلوه, وللحيوه)
    if (normWord.length > 3) {
      var first = normWord.charAt(0);
      if (first === "و" || first === "ف" || first === "ب" || first === "ل" || first === "ك") {
        var rest = normWord.slice(1);
        if (SPELLING_MAP[rest]) return first + SPELLING_MAP[rest];
      }
    }
    return normWord;
  }

  // Generate acceptable ASR spelling variants for a word (tanween fath alif drop, silent plural alif, alif maqsura).
  function wordVariants(rawText, normWord) {
    var base = canonical(normWord);
    var out = [base];
    function add(v) { if (v && out.indexOf(v) < 0) out.push(v); }
    var raw = String(rawText || "").normalize("NFC");

    // 1. Tanween fath (\u064B) trailing alif drop (e.g. بَسًّا -> بسا or بس or بسن)
    var hasTanweenFath = /\u064B/.test(raw);
    if (hasTanweenFath && base.length >= 2 && base.charAt(base.length - 1) === "ا") {
      add(base.slice(0, -1));
      add(base.slice(0, -1) + "ن");
    }
    // Even without diacritics, an ASR transcript or unvowelled word ending in alif after a consonant
    // can match tanween-fath form when raw has tanween fath on alif maqsura (e.g. هُدًى -> هدي / هدا / هدن)
    if (hasTanweenFath && base.length >= 2 && base.charAt(base.length - 1) === "ي") {
      add(base.slice(0, -1) + "ا");
      add(base.slice(0, -1) + "ن");
    }

    // 2. Silent alif after plural waw (e.g. قالوا -> قالو, امنوا -> امنو)
    if (base.length >= 3 && base.slice(-2) === "وا") {
      add(base.slice(0, -1));
    }

    // 3. Alif maqsura at end of raw word (e.g. موسى -> موسي or موسا, على -> علي or علا)
    if (/\u0649[\u0610-\u065F\u0670\u06D6-\u06ED]*$/.test(raw) && base.charAt(base.length - 1) === "ي") {
      add(base.slice(0, -1) + "ا");
    }

    // 4. Uthmani dagger alif (\u0670): ASR often writes an explicit alif where Uthmani uses dagger alif
    if (/\u0670/.test(raw)) {
      var withExplicitAlif = normalise(raw.replace(/\u0670/g, "\u0627"));
      add(canonical(withExplicitAlif));
    }

    return out;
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
        out.push({ text: tok, norm: n, variants: wordVariants(tok, n) });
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

  // Close Arabic phonetic pairs for mild ASR tolerance on longer words.
  var CLOSE_PAIRS = {
    "تط": 1, "طت": 1,
    "سص": 1, "صس": 1, "سث": 1, "ثس": 1,
    "دض": 1, "ضد": 1, "دذ": 1, "ذد": 1,
    "ذز": 1, "زذ": 1, "ذظ": 1, "ظذ": 1, "زظ": 1, "ظز": 1, "ضظ": 1, "ظض": 1,
    "هح": 1, "حه": 1,
    "قك": 1, "كق": 1,
    "اي": 1, "يا": 1
  };

  function charCost(a, b) {
    if (a === b) return 0;
    if (CLOSE_PAIRS[a + b]) return 0.45;
    return 1;
  }

  function levenshtein(a, b, phonetic) {
    var m = a.length, n = b.length;
    if (!m) return n;
    if (!n) return m;
    var prev = [], cur = [], i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) {
        var cost = phonetic ? charCost(a.charAt(i - 1), b.charAt(j - 1)) : (a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1);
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
    return 1 - levenshtein(a, b, false) / len;
  }

  function wordMatchScore(expItem, heardNorm) {
    var hCan = canonical(heardNorm);
    var hVariants = [hCan];
    if (hCan.length >= 3 && hCan.slice(-2) === "وا") hVariants.push(hCan.slice(0, -1));

    var expVars = (typeof expItem === "string") ? [canonical(expItem)] : (expItem.variants || [canonical(expItem.norm)]);
    var best = 0;
    for (var i = 0; i < expVars.length; i++) {
      var ev = expVars[i];
      for (var j = 0; j < hVariants.length; j++) {
        var hv = hVariants[j];
        if (ev === hv) return 1;
        var maxLen = Math.max(ev.length, hv.length);
        if (!maxLen) continue;
        // For very short words (1-2 chars), do not use fuzzy phonetic matching to avoid false positives.
        var usePhonetic = maxLen >= 3;
        var dist = levenshtein(ev, hv, usePhonetic);
        var s = 1 - dist / maxLen;
        if (s > best) best = s;
      }
    }
    return best;
  }

  var MATCH_AT = 0.72;

  function isMatch(expItem, heardNorm) {
    var s = wordMatchScore(expItem, heardNorm);
    var expLen = (typeof expItem === "string" ? expItem : expItem.norm).length;
    if (expLen <= 2) return s >= 0.95;
    return s >= MATCH_AT;
  }

  // Merge/split-aware Needleman-Wunsch alignment.
  // expectedItems can be array of strings (norms) OR array of word objects {text, norm, variants}.
  // Returns one entry per expected word: { status: "correct" | "wrong" | "missed", heard: string }
  function align(expectedItems, heardNorms) {
    var n = expectedItems.length, m = heardNorms.length;
    var GAP = -0.65;
    var S = [], P = [], i, j;
    for (i = 0; i <= n; i++) {
      S[i] = []; P[i] = [];
      for (j = 0; j <= m; j++) { S[i][j] = 0; P[i][j] = 0; }
    }
    for (i = 1; i <= n; i++) { S[i][0] = i * GAP; P[i][0] = 1; }
    for (j = 1; j <= m; j++) { S[0][j] = j * GAP; P[0][j] = 2; }

    function normOf(item) { return typeof item === "string" ? item : item.norm; }

    // Op codes in P: 0 = 1:1 diag, 1 = 1:0 miss, 2 = 0:1 extra, 3 = 2:1 (ASR merged 2 exp into 1 heard), 4 = 1:2 (ASR split 1 exp into 2 heard)
    for (i = 1; i <= n; i++) {
      for (j = 1; j <= m; j++) {
        var sim = wordMatchScore(expectedItems[i - 1], heardNorms[j - 1]);
        var ok = isMatch(expectedItems[i - 1], heardNorms[j - 1]);
        var bestScore = S[i - 1][j - 1] + (ok ? 1.1 + sim : -0.9 + sim);
        var bestOp = 0;

        var up = S[i - 1][j] + GAP;
        if (up > bestScore) { bestScore = up; bestOp = 1; }

        var left = S[i][j - 1] + GAP;
        if (left > bestScore) { bestScore = left; bestOp = 2; }

        // 2 expected words merged into 1 heard token (e.g. يا ايها -> يايها)
        if (i >= 2) {
          var mergedExp = canonical(normOf(expectedItems[i - 2]) + normOf(expectedItems[i - 1]));
          var sim21 = wordMatchScore(mergedExp, heardNorms[j - 1]);
          if (sim21 >= 0.8) {
            var sc21 = S[i - 2][j - 1] + 2.0 + sim21;
            if (sc21 > bestScore) { bestScore = sc21; bestOp = 3; }
          }
        }

        // 1 expected word split into 2 heard tokens (e.g. وبست -> و بست)
        if (j >= 2) {
          var mergedHeard = heardNorms[j - 2] + heardNorms[j - 1];
          var sim12 = wordMatchScore(expectedItems[i - 1], mergedHeard);
          if (sim12 >= 0.8) {
            var sc12 = S[i - 1][j - 2] + 1.1 + sim12;
            if (sc12 > bestScore) { bestScore = sc12; bestOp = 4; }
          }
        }

        S[i][j] = bestScore;
        P[i][j] = bestOp;
      }
    }

    var res = new Array(n);
    i = n; j = m;
    while (i > 0 || j > 0) {
      var op = (i > 0 && j > 0) ? P[i][j] : (i > 0 ? 1 : 2);
      if (op === 0 && i > 0 && j > 0) {
        var matched = isMatch(expectedItems[i - 1], heardNorms[j - 1]);
        res[i - 1] = { status: matched ? "correct" : "wrong", heard: heardNorms[j - 1] };
        i--; j--;
      } else if (op === 3 && i >= 2 && j > 0) {
        res[i - 1] = { status: "correct", heard: heardNorms[j - 1] };
        res[i - 2] = { status: "correct", heard: heardNorms[j - 1] };
        i -= 2; j--;
      } else if (op === 4 && i > 0 && j >= 2) {
        res[i - 1] = { status: "correct", heard: heardNorms[j - 2] + " " + heardNorms[j - 1] };
        i--; j -= 2;
      } else if (op === 1 && i > 0) {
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
    var al = align(exp, heard);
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
      if (!best || s.percent > best.percent || (s.percent === best.percent && s.correct > best.correct)) best = s;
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
    return "Voice checking could not finish. Please try again. If it keeps happening, open Mirqah in Safari or Chrome. Error code: " + c;
  }
  function isRetryableSpeechError(code) {
    return code === "no-speech" || code === "network" || code === "aborted";
  }
  function inAppBrowser(ua) {
    ua = String(ua || "");
    if (/Twitter|Instagram|FBAN|FBAV|FB_IAB|FBIOS|FB4A|TikTok|musical_ly|BytedanceWebview|Snapchat|LinkedInApp|Line\/|MicroMessenger|Pinterest|GSA\//i.test(ua)) return true;
    if (/iPhone|iPad|iPod/i.test(ua) && !/Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua)) return true;
    if (/Android/i.test(ua) && /; wv\)/i.test(ua)) return true;
    return false;
  }


  // ---------- Bismillah, reciters and plan helpers ----------
  var BISMILLAH_TEXT = "\u0628\u0650\u0633\u0652\u0645\u0650 \u0671\u0644\u0644\u064E\u0651\u0647\u0650 \u0671\u0644\u0631\u064E\u0651\u062D\u0652\u0645\u064E\u0670\u0646\u0650 \u0671\u0644\u0631\u064E\u0651\u062D\u0650\u064A\u0645\u0650";

  // Show a separate Bismillah header above ayah 1 for every surah except
  // Al-Fatihah (1), where Bismillah is ayah 1 itself, and At-Tawbah (9), which has none.
  function showBismillahHeader(surah) {
    surah = +surah;
    return surah !== 1 && surah !== 9;
  }

  // Recite Bismillah aloud before ayah 1 when playback starts a surah from its beginning.
  function startsWithBismillah(surah, ayah) {
    return showBismillahHeader(surah) && +ayah === 1;
  }

  // Reciters with ayah by ayah audio. cdn: islamic.network uses the global ayah number (1 to 6236).
  // everyayah uses surah and ayah numbers like 002005. Every entry was checked to return HTTP 200.
  var RECITERS = [
    { id: "ar.alafasy", name: "Mishary Rashid Alafasy", cdn: "islamic" },
    { id: "ar.husary", name: "Mahmoud Khalil Al Husary", cdn: "islamic" },
    { id: "ar.husarymujawwad", name: "Mahmoud Khalil Al Husary (Mujawwad)", cdn: "islamic" },
    { id: "Abdul_Basit_Murattal_192kbps", name: "Abdul Basit Abdus Samad (Murattal)", cdn: "everyayah" },
    { id: "ar.minshawi", name: "Muhammad Siddiq Al Minshawi", cdn: "islamic" },
    { id: "ar.mahermuaiqly", name: "Maher Al Muaiqly", cdn: "islamic" },
    { id: "Abdurrahmaan_As-Sudais_192kbps", name: "Abdur Rahman As Sudais", cdn: "everyayah" },
    { id: "Saood_ash-Shuraym_128kbps", name: "Saud Ash Shuraim", cdn: "everyayah" },
    { id: "ar.shaatree", name: "Abu Bakr Ash Shatri", cdn: "islamic" },
    { id: "ar.muhammadayyoub", name: "Muhammad Ayyub", cdn: "islamic" },
    { id: "ar.hudhaify", name: "Ali Al Hudhaify", cdn: "islamic" },
    { id: "ar.ahmedajamy", name: "Ahmed Al Ajamy", cdn: "islamic" },
    { id: "ar.muhammadjibreel", name: "Muhammad Jibreel", cdn: "islamic" }
  ];
  var DEFAULT_RECITER = "ar.alafasy";

  function reciterById(id) {
    for (var i = 0; i < RECITERS.length; i++) if (RECITERS[i].id === id) return RECITERS[i];
    return RECITERS[0];
  }

  function pad3(n) { n = String(n); while (n.length < 3) n = "0" + n; return n; }

  // surahStarts: array where surahStarts[s - 1] is the global number of ayah 1 of surah s.
  function audioUrl(reciterId, surah, ayah, surahStarts) {
    var r = reciterById(reciterId);
    if (r.cdn === "everyayah") return "https://everyayah.com/data/" + r.id + "/" + pad3(surah) + pad3(ayah) + ".mp3";
    var g = surahStarts[+surah - 1] + (+ayah) - 1;
    return "https://cdn.islamic.network/quran/audio/128/" + r.id + "/" + g + ".mp3";
  }

  // The plan form is shown on first launch (no saved plan yet) or while the user is editing.
  function planFormVisible(planSaved, editing) {
    return !planSaved || !!editing;
  }

  var api = {
    normalise: normalise, canonical: canonical, wordVariants: wordVariants,
    words: words, stripBismillah: stripBismillah, similarity: similarity,
    wordMatchScore: wordMatchScore, align: align, score: score, bestScore: bestScore,
    speechErrorMessage: speechErrorMessage, isRetryableSpeechError: isRetryableSpeechError, inAppBrowser: inAppBrowser,
    INTERVALS: INTERVALS, dateStr: dateStr, addDays: addDays, daysBetween: daysBetween,
    newItem: newItem, review: review, isDue: isDue, streak: streak,
    BISMILLAH_TEXT: BISMILLAH_TEXT, showBismillahHeader: showBismillahHeader, startsWithBismillah: startsWithBismillah,
    RECITERS: RECITERS, DEFAULT_RECITER: DEFAULT_RECITER, reciterById: reciterById, audioUrl: audioUrl, planFormVisible: planFormVisible
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.HifzLib = api;
})(typeof window !== "undefined" ? window : this);
