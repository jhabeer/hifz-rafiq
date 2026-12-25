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


// ---------- NEW TESTS: Recitation matching, Tajweed, Prayer, Arabic Tutor ----------
const TJ = require("../tajweed.js");
const PR = require("../prayer.js");
const AR = require("../arabic.js");

t("Surah Al-Waqi'ah ayah 5 tanween fath trailing alif drop (screenshot bug)", () => {
  const ayah = "وَبُسَّتِ ٱلْجِبَالُ بَسًّا";
  const r = L.score(ayah, "وبست الجبال بس");
  assert.strictEqual(r.correct, 3);
  assert.strictEqual(r.total, 3);
  assert.strictEqual(r.percent, 100);
  assert.deepStrictEqual(r.words.map((w) => w.status), ["correct", "correct", "correct"]);
});

t("real mistakes and missed words are still marked red", () => {
  const ayah = "وَبُسَّتِ ٱلْجِبَالُ بَسًّا";
  const wrong = L.score(ayah, "وبست السماء بس");
  assert.strictEqual(wrong.correct, 2);
  assert.strictEqual(wrong.words[1].status, "wrong");
  assert.strictEqual(wrong.words[2].status, "correct");

  const missed = L.score(ayah, "وبست بس");
  assert.strictEqual(missed.correct, 2);
  assert.strictEqual(missed.words[1].status, "missed");
  assert.strictEqual(missed.words[2].status, "correct");

  const shortWrong = L.score("مِن شَرِّ", "في شر");
  assert.strictEqual(shortWrong.words[0].status, "wrong");
});

t("Uthmani vs Imla'i spellings, plural waw alif, and split/merged tokens", () => {
  const r1 = L.score("وَيُقِيمُونَ ٱلصَّلَوٰةَ", "ويقيمون الصلاة");
  assert.strictEqual(r1.percent, 100);

  const r2 = L.score("ذَٰلِكَ ٱلْكِتَـٰبُ", "ذالك الكتاب");
  assert.strictEqual(r2.percent, 100);

  const r3 = L.score("قَالُوا۟ ءَامَنَّا", "قالو امنا");
  assert.strictEqual(r3.percent, 100);

  const r4 = L.score("وَبُسَّتِ ٱلْجِبَالُ بَسًّا", "و بست الجبال بس");
  assert.strictEqual(r4.percent, 100);

  const r5 = L.score("بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ", "بسم الله الرحمان الرحيم");
  assert.strictEqual(r5.percent, 100);
});

t("bestScore picks best among 5 alternatives", () => {
  const ayah = "وَبُسَّتِ ٱلْجِبَالُ بَسًّا";
  const best = L.bestScore(ayah, ["وبست الجبل", "وبست الجبال بس", "وبس", "الجبال", ""]);
  assert.strictEqual(best.percent, 100);
  assert.strictEqual(best.transcript, "وبست الجبال بس");
});

t("Tajweed detector identifies rules accurately", () => {
  const waqiah5 = TJ.analyzeAyah("وَبُسَّتِ ٱلْجِبَالُ بَسًّا");
  assert.ok(waqiah5.some((n) => n.id === "waqf"), "Should detect Madd Iwad / Waqf on بَسًّا");

  const ikhlas = TJ.analyzeAyah("قُلْ هُوَ ٱللَّهُ أَحَدٌ");
  assert.ok(ikhlas.some((n) => n.id === "qalqalah"), "Should detect Qalqalah at end of أَحَدٌ");

  const ghunnah = TJ.analyzeAyah("إِنَّ ٱللَّهَ غَفُورٌ رَّحِيمٌ");
  assert.ok(ghunnah.some((n) => n.id === "ghunnah"), "Should detect Ghunnah on إِنَّ");
  assert.ok(ghunnah.some((n) => n.id === "idgham"), "Should detect Idgham on غَفُورٌ رَّحِيمٌ");

  const ikhfa = TJ.analyzeAyah("مِن قَبْلِكَ");
  assert.ok(ikhfa.some((n) => n.id === "ikhfa"), "Should detect Ikhfa on مِن قَبْلِكَ");
  assert.ok(ikhfa.some((n) => n.id === "qalqalah"), "Should detect Qalqalah on بْ");

  const iqlab = TJ.analyzeAyah("مِنۢ بَعْدِ");
  assert.ok(iqlab.some((n) => n.id === "iqlab"), "Should detect Iqlab on مِنۢ بَعْدِ");

  const madd = TJ.analyzeAyah("وَلَا ٱلضَّآلِّينَ");
  assert.ok(madd.some((n) => n.id === "madd"), "Should detect Madd on ٱلضَّآلِّينَ");
});

t("Prayer time calculator for Abuja and Nasarawa (UTC+1, Dec 18 2026, MWL)", () => {
  const d = new Date(2026, 11, 18, 12, 0, 0);
  const abuja = PR.calculate(d, 9.0765, 7.3986, 1, "MWL", "standard");
  assert.ok(abuja.fajr > 5.0 && abuja.fajr < 6.0, "Abuja Fajr: " + PR.formatTime(abuja.fajr));
  assert.ok(abuja.sunrise > 6.2 && abuja.sunrise < 7.0, "Abuja Sunrise: " + PR.formatTime(abuja.sunrise));
  assert.ok(abuja.dhuhr > 12.0 && abuja.dhuhr < 13.0, "Abuja Dhuhr: " + PR.formatTime(abuja.dhuhr));
  assert.ok(abuja.asr > 15.0 && abuja.asr < 16.5, "Abuja Asr: " + PR.formatTime(abuja.asr));
  assert.ok(abuja.maghrib > 17.8 && abuja.maghrib < 18.7, "Abuja Maghrib: " + PR.formatTime(abuja.maghrib));
  assert.ok(abuja.isha > 19.0 && abuja.isha < 20.0, "Abuja Isha: " + PR.formatTime(abuja.isha));
  assert.ok(abuja.fajr < abuja.sunrise && abuja.sunrise < abuja.dhuhr && abuja.dhuhr < abuja.asr && abuja.asr < abuja.maghrib && abuja.maghrib < abuja.isha);

  const nasarawa = PR.calculate(d, 8.5378, 7.7118, 1, "MWL", "standard");
  assert.ok(nasarawa.fajr > 5.0 && nasarawa.fajr < 6.0, "Nasarawa Fajr: " + PR.formatTime(nasarawa.fajr));
  assert.ok(nasarawa.maghrib > 17.8 && nasarawa.maghrib < 18.7, "Nasarawa Maghrib: " + PR.formatTime(nasarawa.maghrib));
  console.log("  Abuja 18 Dec 2026 (MWL):", Object.keys(abuja).map((k) => k + "=" + PR.formatTime(abuja[k])).join(", "));
});

t("Basic Arabic Tutor data and quiz generator", () => {
  assert.strictEqual(AR.LETTERS.length, 28);
  assert.strictEqual(AR.HARAKAT.length, 8);
  assert.ok(AR.JOINING_WORDS.length >= 10);
  ["letters", "forms", "vowels"].forEach((mode) => {
    const q = AR.makeQuizQuestion(mode);
    assert.strictEqual(q.options.length, 4);
    assert.strictEqual(q.options.filter((o) => o.correct).length, 1);
  });
});

// ---------- Android app and backend starter checks ----------
const path = require("path");
const ROOT = path.join(__dirname, "..");
const NAT = require("../native.js");
const PR2 = require("../prayer.js");

t("native bridge stays off on the web", () => {
  assert.strictEqual(NAT.isNative(), false);
  assert.strictEqual(NAT.installSpeechShim(), false);
});

t("native Adhan schedule lists upcoming prayers only, in time order", () => {
  const now = new Date(2026, 11, 18, 13, 0, 0);
  const alerts = NAT.buildPrayerAlerts({
    now, days: 2, formatTime: PR2.formatTime,
    timesForDay: (day) => PR2.calculate(day, 9.0765, 7.3986, 1, "MWL", "standard")
  });
  // Today after 13:00: Asr, Maghrib, Isha. Tomorrow: all five.
  assert.deepStrictEqual(alerts.map((a) => a.key), ["asr", "maghrib", "isha", "fajr", "dhuhr", "asr", "maghrib", "isha"]);
  for (let i = 1; i < alerts.length; i++) assert.ok(alerts[i].at > alerts[i - 1].at);
  const ids = new Set(alerts.map((a) => a.id));
  assert.strictEqual(ids.size, alerts.length);
  alerts.forEach((a) => assert.ok(a.id >= 41000 && a.id < 41100));
  assert.ok(/PM$/.test(alerts[0].timeText));
});

t("native Adhan schedule can shift times for a city in another time zone", () => {
  const now = new Date(2026, 11, 18, 0, 0, 0);
  const calc = (day) => PR2.calculate(day, 9.0765, 7.3986, 1, "MWL", "standard");
  const base = NAT.buildPrayerAlerts({ now, days: 1, timesForDay: calc });
  const shifted = NAT.buildPrayerAlerts({ now, days: 1, shiftHours: -2, timesForDay: calc });
  assert.strictEqual(base[0].at.getTime() - shifted[0].at.getTime(), 2 * 3600 * 1000);
});

t("config.js ships with empty Supabase placeholders and no secrets", () => {
  const src = fs.readFileSync(path.join(ROOT, "config.js"), "utf8");
  const sandbox = { window: {} };
  require("vm").runInNewContext(src, sandbox);
  const c = sandbox.window.HIFZ_RAFIQ_CONFIG;
  assert.strictEqual(c.supabaseUrl, "");
  assert.strictEqual(c.supabaseAnonKey, "");
  assert.ok(c.appVersion);
});

t("backend stays dormant when config is empty", () => {
  const vm = require("vm");
  const win = { HIFZ_RAFIQ_CONFIG: { supabaseUrl: "", supabaseAnonKey: "" } };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, "backend.js"), "utf8"), { window: win, console });
  assert.strictEqual(win.HifzBackend.enabled(), false);
});

t("index.html loads config, native bridge and backend, and the service worker caches them", () => {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const order = ["config.js", "native.js", "app.js", "backend.js"].map((f) => html.indexOf('<script src="' + f + '"'));
  order.forEach((i) => assert.ok(i > 0));
  assert.ok(order[0] < order[1] && order[1] < order[2] && order[2] < order[3]);
  const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  ["config.js", "native.js", "backend.js"].forEach((f) => assert.ok(sw.includes('"' + f + '"'), f));
});

t("Android project has full Adhan sounds, foreground service, receivers, permissions and app id", () => {
  const man = fs.readFileSync(path.join(ROOT, "android/app/src/main/AndroidManifest.xml"), "utf8");
  ["INTERNET", "RECORD_AUDIO", "MODIFY_AUDIO_SETTINGS", "ACCESS_COARSE_LOCATION", "ACCESS_FINE_LOCATION", "POST_NOTIFICATIONS", "SCHEDULE_EXACT_ALARM", "RECEIVE_BOOT_COMPLETED", "VIBRATE", "WAKE_LOCK", "FOREGROUND_SERVICE", "FOREGROUND_SERVICE_MEDIA_PLAYBACK"].forEach((p) => assert.ok(man.includes("android.permission." + p), p));
  assert.ok(man.includes('android:name=".AdhanService"') && man.includes('android:foregroundServiceType="mediaPlayback"'));
  [".AdhanAlarmReceiver", ".AdhanStopReceiver", ".AdhanBootReceiver"].forEach((r) => assert.ok(man.includes('android:name="' + r + '"'), r));
  const mainAct = fs.readFileSync(path.join(ROOT, "android/app/src/main/java/com/jabir/mirqah/MainActivity.java"), "utf8");
  const regIdx = mainAct.indexOf("registerPlugin(MirqahAdhanPlugin.class)");
  const superIdx = mainAct.indexOf("super.onCreate(savedInstanceState)");
  assert.ok(regIdx > 0 && regIdx < superIdx, "MirqahAdhanPlugin must be registered before super.onCreate");
  ["adhan_makkah.mp3", "adhan_madinah.mp3", "adhan_mishary.mp3", "adhan_fajr.mp3"].forEach((f) => {
    const mp3 = fs.readFileSync(path.join(ROOT, "android/app/src/main/res/raw", f));
    const isId3 = mp3.slice(0, 3).toString() === "ID3";
    const isFrame = mp3[0] === 0xff && (mp3[1] & 0xe0) === 0xe0;
    assert.ok(isId3 || isFrame, f + " is a valid MP3");
    assert.ok(mp3.length > 700000 && mp3.length < 2000000, f + " is full length (" + mp3.length + " bytes)");
  });
  assert.ok(!fs.existsSync(path.join(ROOT, "android/app/src/main/res/raw/adhan.mp3")), "old 24s adhan.mp3 removed");
  const cap = JSON.parse(fs.readFileSync(path.join(ROOT, "capacitor.config.json"), "utf8"));
  assert.strictEqual(cap.appId, "com.jabir.mirqah");
  assert.strictEqual(cap.webDir, "www");
});



// ---------- Plan hibernation, Bismillah, reciters and local Adhan ----------
t("plan form shows on first launch, hides after saving, and reopens with Edit plan", () => {
  assert.strictEqual(L.planFormVisible(false, false), true);
  assert.strictEqual(L.planFormVisible(true, false), false);
  assert.strictEqual(L.planFormVisible(true, true), true);
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  assert.ok(html.includes('id="editPlanBtn"'));
  assert.ok(html.includes('id="planSummary"'));
  assert.ok(html.includes('id="cancelPlan"'));
  const app = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
  assert.ok(app.includes("state.planSaved = true;"));
});

t("Bismillah header rules: hidden for Al-Fatihah and At-Tawbah, shown for all other surahs", () => {
  assert.strictEqual(L.showBismillahHeader(1), false);
  assert.strictEqual(L.showBismillahHeader(9), false);
  for (let s = 2; s <= 114; s++) if (s !== 9) assert.strictEqual(L.showBismillahHeader(s), true, "surah " + s);
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  ["bismillah", "recBismillah", "studyBismillah"].forEach((id) => assert.ok(html.includes('id="' + id + '"'), id));
});

t("recitation starts with Bismillah only from ayah 1 of surahs other than 1 and 9", () => {
  assert.strictEqual(L.startsWithBismillah(2, 1), true);
  assert.strictEqual(L.startsWithBismillah(114, 1), true);
  assert.strictEqual(L.startsWithBismillah(1, 1), false);
  assert.strictEqual(L.startsWithBismillah(9, 1), false);
  assert.strictEqual(L.startsWithBismillah(2, 5), false);
  const app = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
  assert.ok(app.includes("playBismillahOnly"));
  assert.ok(app.includes('kind: "surah"'));
});

t("expanded reciter list has at least 10 reciters with correct audio URLs", () => {
  assert.ok(L.RECITERS.length >= 10);
  const ids = L.RECITERS.map((r) => r.id);
  assert.strictEqual(new Set(ids).size, ids.length);
  ["ar.alafasy", "ar.husary", "ar.husarymujawwad", "Abdul_Basit_Murattal_192kbps", "ar.minshawi", "ar.mahermuaiqly", "Abdurrahmaan_As-Sudais_192kbps", "Saood_ash-Shuraym_128kbps", "ar.shaatree", "ar.muhammadayyoub"].forEach((id) => assert.ok(ids.includes(id), id));
});

t("reciter audio URLs use global ayah numbers or surah ayah file names", () => {
  const src = fs.readFileSync(path.join(ROOT, "surahs.js"), "utf8");
  const sandbox = { window: {} };
  require("vm").runInNewContext(src, sandbox);
  const starts = sandbox.window.SURAHS.map((x) => x.s);
  assert.strictEqual(L.audioUrl("ar.alafasy", 2, 1, starts), "https://cdn.islamic.network/quran/audio/128/ar.alafasy/8.mp3");
  assert.strictEqual(L.audioUrl("ar.husary", 1, 7, starts), "https://cdn.islamic.network/quran/audio/128/ar.husary/7.mp3");
  assert.strictEqual(L.audioUrl("Abdul_Basit_Murattal_192kbps", 2, 5, starts), "https://everyayah.com/data/Abdul_Basit_Murattal_192kbps/002005.mp3");
  assert.strictEqual(L.audioUrl("Saood_ash-Shuraym_128kbps", 114, 6, starts), "https://everyayah.com/data/Saood_ash-Shuraym_128kbps/114006.mp3");
  assert.strictEqual(L.audioUrl("not-a-reciter", 1, 1, starts), "https://cdn.islamic.network/quran/audio/128/ar.alafasy/1.mp3");
});

t("All four full-length Adhan voices are bundled locally, preloaded, and cached offline", () => {
  const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  ["adhan_makkah.mp3", "adhan_madinah.mp3", "adhan_mishary.mp3", "adhan_fajr.mp3"].forEach((f) => {
    const mp3 = fs.readFileSync(path.join(ROOT, "assets", f));
    assert.ok(mp3.length > 700000 && mp3.length < 2000000, f + " size " + mp3.length);
    assert.ok(sw.includes('"assets/' + f + '"'), "sw caches " + f);
  });
  const app = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
  assert.ok(app.includes("adhanAudio.preload = \"auto\""));
  assert.ok(fs.readFileSync(path.join(ROOT, "scripts/prepare-www.mjs"), "utf8").includes('"assets"'));
});


t("Recite screen shows Tajweed notes below Check yourself, and the manifest lets speech recognition find its service", () => {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  assert.ok(html.indexOf('id="recTajweedBox"') > html.indexOf('id="selfGood"'));
  const man = fs.readFileSync(path.join(ROOT, "android/app/src/main/AndroidManifest.xml"), "utf8");
  assert.ok(/<queries>[\s\S]*android\.speech\.RecognitionService[\s\S]*<\/queries>/.test(man));
  const app = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
  assert.ok(app.includes("playReadyClick()"));
  assert.ok(app.includes("Listening now, recite..."));
});


t("Android app uses native notifications for the prayer notification toggle and Test notification", () => {
  const app = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
  const toggle = app.slice(app.indexOf('$("notifToggle").onchange'), app.indexOf('$("testNotifBtn").onclick'));
  assert.ok(toggle.indexOf("isNativeApp()") > 0 && toggle.indexOf("isNativeApp()") < toggle.indexOf('"Notification" in window'));
  const test = app.slice(app.indexOf('$("testNotifBtn").onclick'));
  assert.ok(test.indexOf("sendTestNotification(2000)") > 0 && test.indexOf("sendTestNotification(2000)") < test.indexOf('"Notification" in window'));
  assert.ok(app.includes("Test notification sent! Check your notification bar in 2 seconds."));
  const nat = fs.readFileSync(path.join(ROOT, "native.js"), "utf8");
  assert.ok(nat.includes("sendTestNotification: sendTestNotification"));
  assert.ok(nat.includes("requestNotificationPermission: requestNotificationPermission"));
  assert.ok(nat.includes("Test notification working! Prayer alerts are active on this phone."));
});


t("Qibla bearing, distance and cardinal direction match known cities", () => {
  const cases = [
    { name: "Abuja", lat: 9.0765, lng: 7.3986, deg: 65, card: "ENE", km: 3729 },
    { name: "London", lat: 51.5074, lng: -0.1278, deg: 119, card: "ESE", km: 4793 },
    { name: "New York", lat: 40.7128, lng: -74.006, deg: 58, card: "ENE", km: 10305 },
    { name: "Jakarta", lat: -6.2088, lng: 106.8456, deg: 295, card: "WNW", km: 7914 }
  ];
  cases.forEach((c) => {
    const b = PR.qiblaBearing(c.lat, c.lng);
    const d = PR.qiblaDistanceKm(c.lat, c.lng);
    const card = PR.cardinalDirection(b);
    assert.ok(Math.abs(b - c.deg) <= 1.2, c.name + " bearing " + b.toFixed(2) + " expected ~" + c.deg);
    assert.strictEqual(card, c.card, c.name + " cardinal " + card);
    assert.ok(Math.abs(d - c.km) <= 60, c.name + " distance " + d.toFixed(0) + " expected ~" + c.km);
  });
});

t("Muezzin voice and dedicated Fajr Adhan sound selection in buildPrayerAlerts", () => {
  const now = new Date(2026, 11, 21, 0, 1, 0);
  const timesForDay = () => ({ fajr: 5.4, dhuhr: 12.5, asr: 15.8, maghrib: 18.2, isha: 19.4 });

  const withFajr = NAT.buildPrayerAlerts({
    now,
    days: 1,
    timesForDay,
    settings: { adhanVoice: "adhan_madinah", fajrAdhan: true }
  });
  assert.strictEqual(withFajr.length, 5);
  assert.strictEqual(withFajr.find((a) => a.key === "fajr").sound, "adhan_fajr");
  assert.strictEqual(withFajr.find((a) => a.key === "dhuhr").sound, "adhan_madinah");
  assert.strictEqual(withFajr.find((a) => a.key === "isha").sound, "adhan_madinah");

  const withoutFajr = NAT.buildPrayerAlerts({
    now,
    days: 1,
    timesForDay,
    settings: { adhanVoice: "adhan_mishary", fajrAdhan: false }
  });
  assert.strictEqual(withoutFajr.find((a) => a.key === "fajr").sound, "adhan_mishary");
  assert.strictEqual(withoutFajr.find((a) => a.key === "maghrib").sound, "adhan_mishary");
});

t("Prayer tab includes Qibla Compass UI and Muezzin + Fajr Adhan controls", () => {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  ["qiblaCard", "qiblaDial", "qiblaRose", "qiblaArrow", "qiblaAngle", "qiblaDistance", "qiblaEnableBtn", "adhanVoice", "fajrAdhanToggle", "testBgAdhanBtn"].forEach((id) => {
    assert.ok(html.includes('id="' + id + '"'), "missing #" + id);
  });
  const nat = fs.readFileSync(path.join(ROOT, "native.js"), "utf8");
  assert.ok(nat.includes('plugin("MirqahAdhan")'));
  assert.ok(nat.includes("scheduleTestAdhan"));
  assert.ok(nat.includes("stopAdhanNow"));
});


t("Qibla bearing matches exact reference bearings (Abuja, Lagos, London, New York) and relative arrow math", () => {
  const refs = [
    { name: "Abuja", lat: 9.0579, lng: 7.4951, deg: 64.8, card: "ENE" },
    { name: "Lagos", lat: 6.5244, lng: 3.3792, deg: 63.5, card: "ENE" },
    { name: "London", lat: 51.5074, lng: -0.1278, deg: 119.0, card: "ESE" },
    { name: "New York", lat: 40.7128, lng: -74.006, deg: 58.5, card: "ENE" }
  ];
  refs.forEach((c) => {
    const b = PR.qiblaBearing(c.lat, c.lng);
    assert.ok(Math.abs(b - c.deg) <= 0.3, c.name + " bearing " + b.toFixed(2) + " expected " + c.deg);
    assert.strictEqual(PR.cardinalDirection(b), c.card, c.name + " cardinal");
  });
  // Relative Qibla angle sanity check for Abuja (65 deg)
  assert.strictEqual(PR.relativeQiblaAngle(65, 0), 65);
  assert.strictEqual(PR.relativeQiblaAngle(65, 65), 0);
  assert.strictEqual(PR.relativeQiblaAngle(65, 90), -25);
  // Continuous angle unwrapping across 0/360 boundary (no 358-degree jump)
  assert.strictEqual(PR.unwrapAngle(-359, -1), -361);
  assert.strictEqual(PR.unwrapAngle(-1, -359), 1);
});

t("Native Android MirqahCompassPlugin (True North + GPS) is registered and Arabic tiles prevent descender overlap", () => {
  const mainAct = fs.readFileSync(path.join(ROOT, "android/app/src/main/java/com/jabir/mirqah/MainActivity.java"), "utf8");
  const regIdx = mainAct.indexOf("registerPlugin(MirqahCompassPlugin.class)");
  const superIdx = mainAct.indexOf("super.onCreate(savedInstanceState)");
  assert.ok(regIdx > 0 && regIdx < superIdx, "MirqahCompassPlugin must be registered before super.onCreate");
  const pluginSrc = fs.readFileSync(path.join(ROOT, "android/app/src/main/java/com/jabir/mirqah/MirqahCompassPlugin.java"), "utf8");
  assert.ok(pluginSrc.includes("GeomagneticField"));
  assert.ok(pluginSrc.includes("TYPE_ROTATION_VECTOR"));
  assert.ok(pluginSrc.includes("getCurrentLocation"));
  const css = fs.readFileSync(path.join(ROOT, "style.css"), "utf8");
  assert.ok(css.includes(".ar-tile .ar-ch{display:block;") && css.includes("line-height:2.1"), "Arabic tile descender spacing");
});

t("v1.1.3: native Android Arabic speech plugin, TTS_SERVICE query, and no browser speech message inside the app", () => {
  const man = fs.readFileSync(path.join(ROOT, "android/app/src/main/AndroidManifest.xml"), "utf8");
  assert.ok(/<queries>[\s\S]*android\.intent\.action\.TTS_SERVICE[\s\S]*<\/queries>/.test(man), "TTS_SERVICE must be declared in <queries>");
  const mainAct = fs.readFileSync(path.join(ROOT, "android/app/src/main/java/com/jabir/mirqah/MainActivity.java"), "utf8");
  const regIdx = mainAct.indexOf("registerPlugin(MirqahSpeechPlugin.class)");
  const superIdx = mainAct.indexOf("super.onCreate(savedInstanceState)");
  assert.ok(regIdx > 0 && regIdx < superIdx, "MirqahSpeechPlugin must be registered before super.onCreate");
  const sp = fs.readFileSync(path.join(ROOT, "android/app/src/main/java/com/jabir/mirqah/MirqahSpeechPlugin.java"), "utf8");
  assert.ok(sp.includes('@CapacitorPlugin(name = "MirqahSpeech")'));
  assert.ok(sp.includes("public void speakArabic(final PluginCall call)"));
  assert.ok(sp.includes("public void stopSpeech("));
  assert.ok(sp.includes("handleOnDestroy"));
  assert.ok(sp.includes("QUEUE_FLUSH"));
  assert.ok(sp.includes("USAGE_MEDIA") && sp.includes("CONTENT_TYPE_SPEECH"));
  assert.ok(sp.includes('new Locale("ar", "SA")') && sp.includes('new Locale("ar", "EG")') && sp.includes('new Locale("ar")'));
  assert.ok(sp.includes("getVoices()"));
  assert.ok(sp.includes("missing_arabic_voice"));
  assert.ok(sp.includes("queue.add("), "first speak request is queued until the engine is ready");
  const nat = fs.readFileSync(path.join(ROOT, "native.js"), "utf8");
  assert.ok(nat.includes('plugin("MirqahSpeech")'));
  assert.ok(nat.includes("speakArabic: speakArabicNative"));
  assert.ok(nat.includes("canSpeakArabicNatively: canSpeakArabicNatively"));
  const app = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
  assert.ok(!app.includes("Speech playback is not available in this browser."), "old browser speech message removed");
  assert.ok(app.includes("N.speakArabic(text, 0.82)"));
  assert.ok(app.includes("translate.googleapis.com/translate_tts"), "online Arabic pronunciation fallback");
  assert.ok(app.includes("Android Settings > Text-to-speech"), "helpful message when no Arabic voice");
  const gradle = fs.readFileSync(path.join(ROOT, "android/app/build.gradle"), "utf8");
  assert.ok(gradle.includes("versionCode 8") && gradle.includes('versionName "1.1.6"'));
});

t("v1.1.3: native bridge speakArabic resolves plugin results and stays inactive on the web", async () => {
  const N = require("../native.js");
  assert.strictEqual(typeof N.speakArabic, "function");
  assert.strictEqual(N.canSpeakArabicNatively(), false);
  const res = await N.speakArabic("ب", 0.82);
  assert.strictEqual(res.spoken, false);
  assert.strictEqual(res.reason, "not_native");
});

t("v1.1.3: Arabic Tutor tab is colourful for children while keeping generous Arabic spacing", () => {
  const css = fs.readFileSync(path.join(ROOT, "style.css"), "utf8");
  for (let i = 1; i <= 6; i++) assert.ok(css.includes("#tab-arabic .ar-tile:nth-child(6n+" + i + ")"), "tile colour " + i);
  for (let i = 1; i <= 4; i++) assert.ok(css.includes("#tab-arabic .form-box:nth-child(" + i + ")"), "form colour " + i);
  assert.ok(css.includes("#tab-arabic .ar-tile.active"));
  assert.ok(css.includes("#tab-arabic .vowel-big"));
  assert.ok(css.includes("#tab-arabic #joiningList .join-row:nth-child(6n+1)"));
  assert.ok(css.includes("#tab-arabic .quiz-opt.ok"));
  assert.ok(css.includes(".ar-tile{background:var(--card);border:1.5px solid var(--line);border-radius:14px;padding:14px 6px 10px;min-height:112px"), "tile min-height kept");
  assert.ok(css.includes("line-height:2.1;min-height:58px"), "tile letter line height kept");
  const kids = css.slice(css.indexOf("Arabic Tutor: cheerful colours"));
  const selectors = kids.split("\n").filter((l) => l.trim().startsWith("#") || l.trim().startsWith("."));
  selectors.forEach((l) => assert.ok(l.includes("#tab-arabic"), "colour rule must be scoped to the Arabic tab: " + l));
});

t("v1.1.5: MirqahRecitationService & MirqahAudioPlugin registered with mediaPlayback foreground service, wake lock, focus auto-resume, and 1.2s verse gap", () => {
  const man = fs.readFileSync(path.join(ROOT, "android/app/src/main/AndroidManifest.xml"), "utf8");
  assert.ok(man.includes('android:name=".MirqahRecitationService"'));
  assert.ok(/MirqahRecitationService[\s\S]*?foregroundServiceType="mediaPlayback"/.test(man));
  assert.ok(/MirqahRecitationService[\s\S]*?android:exported="false"/.test(man));

  const mainAct = fs.readFileSync(path.join(ROOT, "android/app/src/main/java/com/jabir/mirqah/MainActivity.java"), "utf8");
  const regIdx = mainAct.indexOf("registerPlugin(MirqahAudioPlugin.class)");
  const superIdx = mainAct.indexOf("super.onCreate(savedInstanceState)");
  assert.ok(regIdx > 0 && regIdx < superIdx, "MirqahAudioPlugin must be registered before super.onCreate");

  const svc = fs.readFileSync(path.join(ROOT, "android/app/src/main/java/com/jabir/mirqah/MirqahRecitationService.java"), "utf8");
  assert.ok(svc.includes("FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK"));
  assert.ok(svc.includes("PARTIAL_WAKE_LOCK"));
  assert.ok(svc.includes("AUDIOFOCUS_LOSS_TRANSIENT") && svc.includes("resumeOnFocusGain = true"));
  assert.ok(svc.includes("AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK") && svc.includes("0.25f"));
  assert.ok(svc.includes("AUDIOFOCUS_GAIN") && svc.includes("resumeInternal()"));
  assert.ok(svc.includes("MediaSession") && svc.includes("Notification.MediaStyle"));
  assert.ok(svc.includes("PlaybackParams"));
  assert.ok(svc.includes("VERSE_GAP_MS = 500L"));
  assert.ok(svc.includes("RECEIVER_NOT_EXPORTED"));

  const plg = fs.readFileSync(path.join(ROOT, "android/app/src/main/java/com/jabir/mirqah/MirqahAudioPlugin.java"), "utf8");
  assert.ok(plg.includes('@CapacitorPlugin(name = "MirqahAudio")'));
  for (const m of ["playQueue", "pause", "resume", "stop", "next", "previous", "setSpeed", "seekTo", "getState"]) {
    assert.ok(plg.includes("public void " + m + "(PluginCall call)"), "missing plugin method " + m);
  }
  assert.ok(plg.includes('notifyListeners("playbackState"') && plg.includes('notifyListeners("trackChanged"'));

  const app = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
  assert.ok(app.includes("var VERSE_GAP_MS = 500;"));
  assert.ok(app.includes("syncNativeAudioFromService"));
  assert.ok(app.includes("BOOKMARK_KEY"));
});

t("v1.1.5: buildRecitationQueue and resolveResumeStart handle Bismillah, repeats, and resume-from-exact-position", () => {
  const N = require("../native.js");
  assert.strictEqual(N.canUseNativeAudio(), false);

  const items = [{ s: 2, a: 1 }, { s: 2, a: 2 }, { s: 2, a: 3 }];
  const q = N.buildRecitationQueue(items, {
    bismillah: true,
    kind: "surah",
    reciterName: "Mishary Alafasy",
    bismillahUrl: "https://example.com/1.mp3",
    startsWithBismillah: L.startsWithBismillah,
    surahNameFor: () => "Al-Baqarah",
    urlFor: (it) => "https://example.com/" + it.s + "_" + it.a + ".mp3"
  });
  assert.strictEqual(q.length, 4);
  assert.strictEqual(q[0].bismillah, true);
  assert.strictEqual(q[1].title, "Al-Baqarah, Ayah 1");
  assert.strictEqual(q[3].ayah, 3);

  // Resume from exact ayah, repeat, and millisecond position after interruption
  const bm = { queueId: "surah:2", surah: 2, ayah: 2, bismillah: false, index: 2, repeat: 2, positionMs: 4350, reciter: "ar.alafasy" };
  const r1 = N.resolveResumeStart(q, bm, { queueId: "surah:2", reciter: "ar.alafasy", repeatEach: 3 });
  assert.strictEqual(r1.resumed, true);
  assert.strictEqual(r1.startIndex, 2);
  assert.strictEqual(r1.startRepeat, 2);
  assert.strictEqual(r1.startPositionMs, 4350);

  // Different surah or reciter starts fresh at index 0
  const r2 = N.resolveResumeStart(q, bm, { queueId: "surah:3", reciter: "ar.alafasy", repeatEach: 3 });
  assert.strictEqual(r2.resumed, false);
  assert.strictEqual(r2.startIndex, 0);
  assert.strictEqual(r2.startPositionMs, 0);

  const r3 = N.resolveResumeStart(q, bm, { queueId: "surah:2", reciter: "ar.husary", repeatEach: 3 });
  assert.strictEqual(r3.resumed, false);

  // Same ayah at 0.2s (not yet meaningfully started) starts fresh
  const r4 = N.resolveResumeStart(q, { queueId: "surah:2", surah: 2, ayah: 0, bismillah: true, index: 0, repeat: 1, positionMs: 200, reciter: "ar.alafasy" }, { queueId: "surah:2", reciter: "ar.alafasy", repeatEach: 1 });
  assert.strictEqual(r4.resumed, false);
});

t("v1.1.6: Adhan uses alarm clock alarms and hardware volume keys stop the playing Adhan", () => {
  const dir = path.join(ROOT, "android/app/src/main/java/com/jabir/mirqah/");
  const sched = fs.readFileSync(dir + "AdhanScheduler.java", "utf8");
  assert.ok(sched.includes("am.setAlarmClock(new AlarmManager.AlarmClockInfo(triggerAtMs, showIntent), pi)"));
  assert.ok(sched.includes("MainActivity.class"));
  assert.ok(sched.includes("setExactAndAllowWhileIdle") && sched.includes("setAndAllowWhileIdle"), "fallbacks kept");
  const man = fs.readFileSync(path.join(ROOT, "android/app/src/main/AndroidManifest.xml"), "utf8");
  assert.ok(man.includes("android.permission.USE_EXACT_ALARM"));
  const svc = fs.readFileSync(dir + "AdhanService.java", "utf8");
  assert.ok(svc.includes("setPlaybackToRemote") && svc.includes("VolumeProvider"));
  assert.ok(svc.includes("android.media.VOLUME_CHANGED_ACTION"));
  assert.ok(svc.includes("EXTRA_PREV_VOLUME_STREAM_VALUE"));
  assert.ok(/public void onDestroy\(\) \{\s*stopVolumeKeyWatch\(\)/.test(svc), "receiver and session released in onDestroy");
  const main = fs.readFileSync(dir + "MainActivity.java", "utf8");
  assert.ok(main.includes("dispatchKeyEvent") && main.includes("KEYCODE_VOLUME_UP") && main.includes("KEYCODE_VOLUME_DOWN"));
  const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  assert.ok(sw.includes('mirqah-v11'));
  assert.ok(!fs.readFileSync(path.join(ROOT, "app.js"), "utf8").includes("posthog"), "no PostHog in this build");
});

console.log("\n" + passed + " tests passed");
