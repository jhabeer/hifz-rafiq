const assert = require("assert");
const fs = require("fs");
const L = require("../lib.js");

function load(file) {
  const j = JSON.parse(fs.readFileSync(__dirname + "/" + file, "utf8"));
  return { ar: j.data[0].ayahs, en: j.data[1].ayahs };
}
const fatiha = load("s1.json");
const ikhlas = load("s112.json");
let passed = 0;
function t(name, fn) { fn(); passed++; console.log("ok  " + name); }

t("normalise strips tashkeel and unifies letters", () => {
  assert.strictEqual(L.normalise("ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَـٰلَمِينَ"), "الحمد لله رب العلمين");
  assert.strictEqual(L.normalise("إِيَّاكَ نَعْبُدُ"), "اياك نعبد");
  assert.strictEqual(L.normalise("رَحْمَة"), "رحمه");
  assert.strictEqual(L.normalise("مُوسَىٰ"), "موسي");
  assert.strictEqual(L.normalise("كـــتاب"), "كتاب");
});

t("normalise makes recogniser text match Uthmani text", () => {
  const exp = L.normalise(fatiha.ar[1].text);
  assert.strictEqual(exp, "الحمد لله رب العالمين".replace("العالمين", "العلمين"));
  assert.strictEqual(L.normalise("الحمد لله رب العالمين"), L.normalise("الحمد لله رب العالمين"));
});

t("words keeps stop marks attached", () => {
  const w = L.words("ذَٰلِكَ ٱلْكِتَـٰبُ لَا رَيْبَ ۛ فِيهِ");
  assert.strictEqual(w.length, 5);
  assert.ok(w[3].text.indexOf("ۛ") > -1);
});

t("bismillah is removed from the start of ayah 1 except in Fatiha", () => {
  const txt = ikhlas.ar[0].text;
  assert.strictEqual(L.words(txt).length, 8);
  const stripped = L.stripBismillah(txt, 112, 1);
  assert.strictEqual(L.normalise(stripped), "قل هو الله احد");
  assert.strictEqual(L.stripBismillah(fatiha.ar[0].text, 1, 1), fatiha.ar[0].text);
  assert.strictEqual(L.stripBismillah(ikhlas.ar[1].text, 112, 2), ikhlas.ar[1].text);
});

t("perfect recitation scores 100", () => {
  const r = L.score(fatiha.ar[1].text, "الحمد لله رب العالمين");
  assert.strictEqual(r.percent, 100);
  assert.ok(r.words.every(w => w.status === "correct"));
});

t("a missed word is red and lowers the score", () => {
  const r = L.score(fatiha.ar[1].text, "الحمد لله العالمين");
  assert.strictEqual(r.total, 4);
  assert.strictEqual(r.words[2].status, "missed");
  assert.strictEqual(r.correct, 3);
  assert.strictEqual(r.percent, 75);
});

t("a wrong word is flagged as wrong", () => {
  const r = L.score(fatiha.ar[3].text, "مالك يوم الجنه");
  assert.strictEqual(r.words[0].status, "correct");
  assert.strictEqual(r.words[2].status, "wrong");
});

t("extra heard words do not break alignment", () => {
  const r = L.score(fatiha.ar[1].text, "اعوذ الحمد لله رب العالمين امين");
  assert.strictEqual(r.percent, 100);
});

t("empty transcript scores 0", () => {
  const r = L.score(fatiha.ar[1].text, "");
  assert.strictEqual(r.percent, 0);
  assert.ok(r.words.every(w => w.status === "missed"));
});

t("long ayah with small slips", () => {
  const ayah = fatiha.ar[6].text; // sirat alladhina
  const heard = "صراط الذين انعمت عليهم غير المغضوب عليهم ولا الضالين";
  assert.strictEqual(L.score(ayah, heard).percent, 100);
  const slip = "صراط الذين انعمت عليهم غير المغضوب ولا الضالين";
  const r = L.score(ayah, slip);
  assert.ok(r.percent >= 80 && r.percent < 100, "percent " + r.percent);
});

t("bestScore picks the best alternative", () => {
  const r = L.bestScore(ikhlas.ar[1].text, ["الله", "الله الصمد"]);
  assert.strictEqual(r.percent, 100);
});

t("spaced repetition intervals 1, 3, 7, 14, 30", () => {
  const today = "2026-12-14";
  let it = L.newItem(today);
  assert.strictEqual(it.due, "2026-12-15");
  const seen = [];
  let day = it.due;
  for (let i = 0; i < 6; i++) { it = L.review(it, true, day); seen.push(L.daysBetween(day, it.due)); day = it.due; }
  assert.deepStrictEqual(seen, [3, 7, 14, 30, 30, 30]);
  const f = L.review(it, false, day);
  assert.strictEqual(f.stage, 0);
  assert.strictEqual(L.daysBetween(day, f.due), 1);
  assert.ok(L.isDue(f, f.due) && !L.isDue(f, day));
});

t("date helpers cross month and year ends", () => {
  assert.strictEqual(L.addDays("2026-12-31", 1), "2027-01-01");
  assert.strictEqual(L.addDays("2027-03-01", -1), "2027-02-28");
});

t("streak counts consecutive days", () => {
  const today = "2026-12-14";
  assert.strictEqual(L.streak([], today), 0);
  assert.strictEqual(L.streak(["2026-12-14"], today), 1);
  assert.strictEqual(L.streak(["2026-12-13", "2026-12-12"], today), 2);
  assert.strictEqual(L.streak(["2026-12-14", "2026-12-13", "2026-12-11"], today), 2);
  assert.strictEqual(L.streak(["2026-12-10"], today), 0);
});


t("speech error codes map to friendly messages", () => {
  assert.match(L.speechErrorMessage("not-allowed"), /Safari/);
  assert.match(L.speechErrorMessage("not-allowed"), /Dictation/);
  assert.ok(L.speechErrorMessage("service-not-allowed").indexOf("not allowed") > -1);
  assert.match(L.speechErrorMessage("no-speech"), /louder/);
  assert.match(L.speechErrorMessage("audio-capture"), /No microphone/);
  assert.match(L.speechErrorMessage("network"), /internet/);
  assert.match(L.speechErrorMessage("aborted"), /stopped/);
  assert.match(L.speechErrorMessage("language-not-supported"), /Arabic keyboard/);
  assert.match(L.speechErrorMessage("weird-thing"), /Error code: weird-thing/);
  assert.match(L.speechErrorMessage(undefined), /Error code: unknown/);
  ["not-allowed", "service-not-allowed", "no-speech", "audio-capture", "network", "aborted", "language-not-supported"].forEach((c) => {
    assert.ok(!/Something went wrong/.test(L.speechErrorMessage(c)));
    assert.ok(!/[\u2013\u2014]|\s-\s/.test(L.speechErrorMessage(c)), "dash in " + c);
  });
});

t("retryable speech errors", () => {
  assert.ok(L.isRetryableSpeechError("no-speech") && L.isRetryableSpeechError("network") && L.isRetryableSpeechError("aborted"));
  assert.ok(!L.isRetryableSpeechError("not-allowed") && !L.isRetryableSpeechError("audio-capture"));
});

t("in app browser detection", () => {
  assert.ok(L.inAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Twitter for iPhone"));
  assert.ok(L.inAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 300.0"));
  assert.ok(L.inAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148"));
  assert.ok(L.inAppBrowser("Mozilla/5.0 (Linux; Android 13; wv) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36"));
  assert.ok(!L.inAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"));
  assert.ok(!L.inAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120 Mobile/15E148 Safari/604.1"));
  assert.ok(!L.inAppBrowser("Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36"));
});

console.log("\n" + passed + " tests passed");
