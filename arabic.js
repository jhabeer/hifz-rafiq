/* Hifz Rafiq Basic Arabic Tutor data for children (ages 5+) and teenagers. Works in browser and Node. */
(function (root) {
  "use strict";

  var LETTERS = [
    { ch: "ا", name: "Alif", tr: "a", forms: ["ا", "ا", "ـا", "ـا"], nonConnect: true, ex: "أَسَد", exTr: "Asad", exEn: "Lion" },
    { ch: "ب", name: "Baa", tr: "b", forms: ["ب", "بـ", "ـبـ", "ـب"], ex: "بَيْت", exTr: "Bayt", exEn: "House" },
    { ch: "ت", name: "Taa", tr: "t", forms: ["ت", "تـ", "ـتـ", "ـت"], ex: "تَمْر", exTr: "Tamr", exEn: "Dates" },
    { ch: "ث", name: "Thaa", tr: "th", forms: ["ث", "ثـ", "ـثـ", "ـث"], ex: "ثَوْب", exTr: "Thawb", exEn: "Garment" },
    { ch: "ج", name: "Jeem", tr: "j", forms: ["ج", "جـ", "ـجـ", "ـج"], ex: "جَبَل", exTr: "Jabal", exEn: "Mountain" },
    { ch: "ح", name: "Haa", tr: "h", forms: ["ح", "حـ", "ـحـ", "ـح"], ex: "حَمْد", exTr: "Hamd", exEn: "Praise" },
    { ch: "خ", name: "Khaa", tr: "kh", forms: ["خ", "خـ", "ـخـ", "ـخ"], ex: "خَيْر", exTr: "Khayr", exEn: "Goodness" },
    { ch: "د", name: "Daal", tr: "d", forms: ["د", "د", "ـد", "ـد"], nonConnect: true, ex: "دِين", exTr: "Deen", exEn: "Faith" },
    { ch: "ذ", name: "Dhaal", tr: "dh", forms: ["ذ", "ذ", "ـذ", "ـذ"], nonConnect: true, ex: "ذِكْر", exTr: "Dhikr", exEn: "Remembrance" },
    { ch: "ر", name: "Raa", tr: "r", forms: ["ر", "ر", "ـر", "ـر"], nonConnect: true, ex: "رَبّ", exTr: "Rabb", exEn: "Lord" },
    { ch: "ز", name: "Zaay", tr: "z", forms: ["ز", "ز", "ـز", "ـز"], nonConnect: true, ex: "زَيْت", exTr: "Zayt", exEn: "Olive oil" },
    { ch: "س", name: "Seen", tr: "s", forms: ["س", "سـ", "ـسـ", "ـس"], ex: "سَلَام", exTr: "Salaam", exEn: "Peace" },
    { ch: "ش", name: "Sheen", tr: "sh", forms: ["ش", "شـ", "ـشـ", "ـش"], ex: "شَمْس", exTr: "Shams", exEn: "Sun" },
    { ch: "ص", name: "Saad", tr: "s (heavy)", forms: ["ص", "صـ", "ـصـ", "ـص"], ex: "صَبْر", exTr: "Sabr", exEn: "Patience" },
    { ch: "ض", name: "Daad", tr: "d (heavy)", forms: ["ض", "ضـ", "ـضـ", "ـض"], ex: "ضِيَاء", exTr: "Diyaa", exEn: "Light" },
    { ch: "ط", name: "Taa (heavy)", tr: "t (heavy)", forms: ["ط", "طـ", "ـطـ", "ـط"], ex: "طَيِّب", exTr: "Tayyib", exEn: "Pure" },
    { ch: "ظ", name: "Dhaa (heavy)", tr: "dh (heavy)", forms: ["ظ", "ظـ", "ـظـ", "ـظ"], ex: "ظِلّ", exTr: "Dhill", exEn: "Shade" },
    { ch: "ع", name: "Ayn", tr: "a (deep)", forms: ["ع", "عـ", "ـعـ", "ـع"], ex: "عِلْم", exTr: "Ilm", exEn: "Knowledge" },
    { ch: "غ", name: "Ghayn", tr: "gh", forms: ["غ", "غـ", "ـغـ", "ـغ"], ex: "غَفُور", exTr: "Ghafoor", exEn: "Forgiving" },
    { ch: "ف", name: "Faa", tr: "f", forms: ["ف", "فـ", "ـفـ", "ـف"], ex: "فَجْر", exTr: "Fajr", exEn: "Dawn" },
    { ch: "ق", name: "Qaaf", tr: "q", forms: ["ق", "قـ", "ـقـ", "ـق"], ex: "قَلَم", exTr: "Qalam", exEn: "Pen" },
    { ch: "ك", name: "Kaaf", tr: "k", forms: ["ك", "كـ", "ـكـ", "ـك"], ex: "كِتَاب", exTr: "Kitaab", exEn: "Book" },
    { ch: "ل", name: "Laam", tr: "l", forms: ["ل", "لـ", "ـلـ", "ـل"], ex: "لَيْل", exTr: "Layl", exEn: "Night" },
    { ch: "م", name: "Meem", tr: "m", forms: ["م", "مـ", "ـمـ", "ـم"], ex: "مَسْجِد", exTr: "Masjid", exEn: "Mosque" },
    { ch: "ن", name: "Noon", tr: "n", forms: ["ن", "نـ", "ـنـ", "ـن"], ex: "نُور", exTr: "Noor", exEn: "Light" },
    { ch: "ه", name: "Haa (soft)", tr: "h", forms: ["ه", "هـ", "ـهـ", "ـه"], ex: "هُدًى", exTr: "Hudan", exEn: "Guidance" },
    { ch: "و", name: "Waaw", tr: "w / oo", forms: ["و", "و", "ـو", "ـو"], nonConnect: true, ex: "وَقْت", exTr: "Waqt", exEn: "Time" },
    { ch: "ي", name: "Yaa", tr: "y / ee", forms: ["ي", "يـ", "ـيـ", "ـي"], ex: "يَوْم", exTr: "Yawm", exEn: "Day" }
  ];

  var HARAKAT = [
    { id: "fatha", name: "Fatha", ar: "فَتْحَة", mark: "\u064E", sound: "short a (as in cat)", exSound: function (tr) { return tr + "a"; } },
    { id: "kasra", name: "Kasra", ar: "كَسْرَة", mark: "\u0650", sound: "short i (as in sit)", exSound: function (tr) { return tr + "i"; } },
    { id: "damma", name: "Damma", ar: "ضَمَّة", mark: "\u064F", sound: "short u (as in put)", exSound: function (tr) { return tr + "u"; } },
    { id: "sukun", name: "Sukun", ar: "سُكُون", mark: "\u0652", sound: "silent stop on the letter", exSound: function (tr) { return "a" + tr; } },
    { id: "shadda", name: "Shadda", ar: "شَدَّة", mark: "\u0651\u064E", sound: "double the letter with stress", exSound: function (tr) { return "a" + tr + tr + "a"; } },
    { id: "tanween_fath", name: "Tanween Fath", ar: "تَنْوِين فَتْح", mark: "\u064B", sound: "an sound at the end of a word", exSound: function (tr) { return tr + "an"; } },
    { id: "tanween_kasr", name: "Tanween Kasr", ar: "تَنْوِين كَسْر", mark: "\u064D", sound: "in sound at the end of a word", exSound: function (tr) { return tr + "in"; } },
    { id: "tanween_damm", name: "Tanween Damm", ar: "تَنْوِين ضَمّ", mark: "\u064C", sound: "un sound at the end of a word", exSound: function (tr) { return tr + "un"; } }
  ];

  var SAMPLE_CONSONANTS = [
    { ch: "ب", tr: "b", name: "Baa" },
    { ch: "ت", tr: "t", name: "Taa" },
    { ch: "س", tr: "s", name: "Seen" },
    { ch: "م", tr: "m", name: "Meem" },
    { ch: "ر", tr: "r", name: "Raa" }
  ];

  var JOINING_WORDS = [
    { parts: ["كَ", "تَ", "بَ"], word: "كَتَبَ", tr: "Ka ta ba", en: "He wrote" },
    { parts: ["قَ", "لَ", "مٌ"], word: "قَلَمٌ", tr: "Qa la mun", en: "A pen" },
    { parts: ["بِ", "سْ", "مِ"], word: "بِسْمِ", tr: "Bis mi", en: "In the name of" },
    { parts: ["حَ", "مْ", "دُ"], word: "حَمْدُ", tr: "Ham du", en: "Praise" },
    { parts: ["رَ", "بِّ"], word: "رَبِّ", tr: "Rab bi", en: "Lord" },
    { parts: ["مَ", "لِ", "كِ"], word: "مَلِكِ", tr: "Ma li ki", en: "King" },
    { parts: ["قُ", "لْ"], word: "قُلْ", tr: "Qul", en: "Say" },
    { parts: ["أَ", "حَ", "دٌ"], word: "أَحَدٌ", tr: "A ha dun", en: "One" },
    { parts: ["نُ", "و", "رٌ"], word: "نُورٌ", tr: "Noo run", en: "Light" },
    { parts: ["صَ", "بَ", "رَ"], word: "صَبَرَ", tr: "Sa ba ra", en: "He was patient" },
    { parts: ["عِ", "لْ", "مٌ"], word: "عِلْمٌ", tr: "Il mun", en: "Knowledge" },
    { parts: ["سَ", "لَ", "ا", "مٌ"], word: "سَلَامٌ", tr: "Sa laa mun", en: "Peace" }
  ];

  function pickRandom(arr, count, excludeIdx) {
    var pool = [];
    for (var i = 0; i < arr.length; i++) if (i !== excludeIdx) pool.push(i);
    for (var j = pool.length - 1; j > 0; j--) {
      var k = Math.floor(Math.random() * (j + 1));
      var tmp = pool[j]; pool[j] = pool[k]; pool[k] = tmp;
    }
    return pool.slice(0, count).map(function (idx) { return arr[idx]; });
  }

  function makeQuizQuestion(mode) {
    if (mode === "vowels") {
      var hIdx = Math.floor(Math.random() * HARAKAT.length);
      var h = HARAKAT[hIdx];
      var c = SAMPLE_CONSONANTS[Math.floor(Math.random() * SAMPLE_CONSONANTS.length)];
      var display = (h.id === "sukun" || h.id === "shadda" ? "أَ" : "") + c.ch + h.mark + (h.id === "tanween_fath" ? "ا" : "");
      var wrongs = pickRandom(HARAKAT, 3, hIdx);
      var opts = [h].concat(wrongs).map(function (item) { return { label: item.name + " (" + item.exSound(c.tr) + ")", correct: item.id === h.id }; });
      opts.sort(function () { return Math.random() - 0.5; });
      return { prompt: "Which vowel mark is shown here?", arabic: display, speak: display, options: opts };
    }
    if (mode === "forms") {
      var fIdx = Math.floor(Math.random() * LETTERS.length);
      var letItem = LETTERS[fIdx];
      var pos = Math.floor(Math.random() * 3) + 1; // 1=initial, 2=medial, 3=final
      var posName = pos === 1 ? "beginning" : pos === 2 ? "middle" : "end";
      var wrongsF = pickRandom(LETTERS, 3, fIdx);
      var optsF = [letItem].concat(wrongsF).map(function (item) { return { label: item.name + " (" + item.ch + ")", correct: item.ch === letItem.ch }; });
      optsF.sort(function () { return Math.random() - 0.5; });
      return { prompt: "Which letter is this (" + posName + " form)?", arabic: letItem.forms[pos], speak: letItem.ch, options: optsF };
    }
    // default: letters
    var idx = Math.floor(Math.random() * LETTERS.length);
    var target = LETTERS[idx];
    var wrongsL = pickRandom(LETTERS, 3, idx);
    var optsL = [target].concat(wrongsL).map(function (item) { return { label: item.name + " (" + item.tr + ")", correct: item.ch === target.ch }; });
    optsL.sort(function () { return Math.random() - 0.5; });
    return { prompt: "Which Arabic letter is this?", arabic: target.ch, speak: target.ch, options: optsL };
  }

  var api = {
    LETTERS: LETTERS,
    HARAKAT: HARAKAT,
    SAMPLE_CONSONANTS: SAMPLE_CONSONANTS,
    JOINING_WORDS: JOINING_WORDS,
    makeQuizQuestion: makeQuizQuestion
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.HifzArabic = api;
})(typeof window !== "undefined" ? window : this);
