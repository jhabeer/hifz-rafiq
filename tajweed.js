/* Hifz Rafiq Tajweed rule detector and colouriser. Works in browser (window.HifzTajweed) and Node. */
(function (root) {
  "use strict";

  var RULES = {
    ghunnah: {
      id: "ghunnah",
      name: "Ghunnah",
      tip: "Hold the nasal sound on Noon or Meem with Shadda for 2 counts."
    },
    qalqalah: {
      id: "qalqalah",
      name: "Qalqalah",
      tip: "Give a light bouncing echo on Qaf, Taa, Baa, Jeem or Daal when it has Sukun or at a stop."
    },
    idgham: {
      id: "idgham",
      name: "Idgham",
      tip: "Merge Noon Sakinah or Tanween smoothly into the next letter (Ya, Ra, Meem, Lam, Waw, Noon)."
    },
    ikhfa: {
      id: "ikhfa",
      name: "Ikhfa",
      tip: "Softly hide Noon Sakinah or Tanween with a 2 count nasal sound before the next letter."
    },
    iqlab: {
      id: "iqlab",
      name: "Iqlab",
      tip: "Turn Noon Sakinah or Tanween into a light Meem sound with Ghunnah before Baa."
    },
    madd: {
      id: "madd",
      name: "Madd",
      tip: "Stretch the vowel smoothly for 2 to 6 counts where marked."
    },
    waqf: {
      id: "waqf",
      name: "Madd Iwad / Waqf",
      tip: "When pausing at the end of the ayah on Tanween Fath, pronounce it as a 2 count aa sound."
    }
  };

  var QALQALAH = { "ق": 1, "ط": 1, "ب": 1, "ج": 1, "د": 1 };
  var IDGHAM = { "ي": 1, "ر": 1, "م": 1, "ل": 1, "و": 1, "ن": 1 };
  var IKHFA = { "ت": 1, "ث": 1, "ج": 1, "د": 1, "ذ": 1, "ز": 1, "س": 1, "ش": 1, "ص": 1, "ض": 1, "ط": 1, "ظ": 1, "ف": 1, "ق": 1, "ك": 1 };
  var SUKUN_RE = /[\u0652\u06E1]/;
  var SHADDA_RE = /\u0651/;
  var TANWEEN_RE = /[\u064B\u064C\u064D]/;
  var VOWEL_RE = /[\u064B-\u0652\u06E1]/;
  var MADD_MARK_RE = /[\u0653\u0670\u06E4]/;
  var COMBINING_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF]/;

  // Group text into base-letter clusters (letter + following combining marks).
  function clusterWord(word) {
    var s = String(word || "").normalize("NFC");
    var clusters = [];
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (COMBINING_RE.test(ch) && clusters.length) {
        clusters[clusters.length - 1].marks += ch;
        clusters[clusters.length - 1].raw += ch;
      } else {
        clusters.push({ base: ch, marks: "", raw: ch });
      }
    }
    return clusters;
  }

  function nextArabicLetter(wordsArr, wi, ci) {
    var cur = wordsArr[wi];
    for (var k = ci + 1; k < cur.length; k++) {
      if (/[\u0621-\u064A\u0671]/.test(cur[k].base) && cur[k].base !== "\u0640") return cur[k].base;
    }
    for (var w = wi + 1; w < wordsArr.length; w++) {
      var nxt = wordsArr[w];
      for (var m = 0; m < nxt.length; m++) {
        if (/[\u0621-\u064A\u0671]/.test(nxt[m].base) && nxt[m].base !== "\u0640") return nxt[m].base;
      }
    }
    return "";
  }

  // Classify each cluster in an ayah and collect word-level rule detections.
  function annotateWords(text) {
    var rawWords = String(text || "").split(/\s+/).filter(Boolean);
    var clustered = rawWords.map(clusterWord);
    var detected = {};

    function record(ruleId, wordText) {
      if (!detected[ruleId]) detected[ruleId] = [];
      if (detected[ruleId].indexOf(wordText) < 0) detected[ruleId].push(wordText);
    }

    var annotated = clustered.map(function (clusters, wi) {
      var isLastWord = wi === clustered.length - 1;
      var wordText = rawWords[wi];
      var lastLetterIdx = -1;
      for (var z = clusters.length - 1; z >= 0; z--) {
        if (/[\u0621-\u064A\u0671]/.test(clusters[z].base)) { lastLetterIdx = z; break; }
      }

      var segs = clusters.map(function (cl, ci) {
        var rule = null;
        var b = cl.base;
        var mk = cl.marks;

        // 1. Ghunnah: Noon or Meem with Shadda
        if ((b === "ن" || b === "م") && SHADDA_RE.test(mk)) {
          rule = "ghunnah";
        }
        // 2. Madd Iwad at end of ayah: Tanween Fath on final word
        else if (isLastWord && /\u064B/.test(mk)) {
          rule = "waqf";
        }
        // 3. Explicit Madd mark (maddah ~ or dagger alif)
        else if (b === "\u0622" || MADD_MARK_RE.test(mk)) {
          rule = "madd";
        }
        // 4. Noon Sakinah or Tanween rules (Iqlab, Idgham, Ikhfa)
        else if (
          (b === "ن" && (SUKUN_RE.test(mk) || (!VOWEL_RE.test(mk) && !SHADDA_RE.test(mk)))) ||
          (TANWEEN_RE.test(mk) && !isLastWord)
        ) {
          var nxt = nextArabicLetter(clustered, wi, ci);
          // Skip trailing silent alif right after tanween fath
          if (TANWEEN_RE.test(mk) && nxt === "ا" && ci + 1 === lastLetterIdx) {
            nxt = nextArabicLetter(clustered, wi, ci + 1);
          }
          if (nxt === "ب" || /[\u06E2\u06ED]/.test(mk)) rule = "iqlab";
          else if (IDGHAM[nxt]) rule = "idgham";
          else if (IKHFA[nxt]) rule = "ikhfa";
        }
        // 5. Qalqalah: ق ط ب ج د with sukun or at the very end of the ayah
        else if (QALQALAH[b] && (SUKUN_RE.test(mk) || (isLastWord && ci === lastLetterIdx))) {
          rule = "qalqalah";
        }

        if (rule) record(rule, wordText);
        return { text: cl.raw, rule: rule };
      });

      return { text: wordText, segments: segs };
    });

    var notes = Object.keys(detected).map(function (id) {
      return {
        id: id,
        name: RULES[id].name,
        tip: RULES[id].tip,
        words: detected[id]
      };
    });

    return { words: annotated, notes: notes };
  }

  function analyzeAyah(text) {
    return annotateWords(text).notes;
  }

  var api = {
    RULES: RULES,
    annotateWords: annotateWords,
    analyzeAyah: analyzeAyah
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.HifzTajweed = api;
})(typeof window !== "undefined" ? window : this);
