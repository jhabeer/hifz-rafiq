/* Mirqah optional cloud backend (Supabase).
   Stays completely dormant while supabaseUrl and supabaseAnonKey in config.js are empty.
   Once they are filled in, it adds a "Cloud account" card to the About screen with sign in,
   cloud backup and restore, shows announcements, and loads extra Arabic lessons.
   Uses the Supabase REST API directly, so no extra library is needed. */
(function (root) {
  "use strict";

  var SESSION_KEY = "hifzrafiq.cloud.session";
  var cfg = root.HIFZ_RAFIQ_CONFIG || {};
  var url = String(cfg.supabaseUrl || "").replace(/\/+$/, "");
  var anon = String(cfg.supabaseAnonKey || "");

  function enabled() { return !!(url && anon && /^https?:\/\//.test(url)); }

  function session() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch (e) { return null; }
  }
  function setSession(s) {
    try { if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s)); else localStorage.removeItem(SESSION_KEY); } catch (e) { /* ignore */ }
  }

  function headers(auth) {
    var h = { "apikey": anon, "Content-Type": "application/json" };
    h.Authorization = "Bearer " + (auth && auth.access_token ? auth.access_token : anon);
    return h;
  }

  function request(path, opts) {
    opts = opts || {};
    return fetch(url + path, { method: opts.method || "GET", headers: Object.assign(headers(opts.auth), opts.headers || {}), body: opts.body ? JSON.stringify(opts.body) : undefined })
      .then(function (res) {
        return res.text().then(function (txt) {
          var data = null;
          try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = txt; }
          if (!res.ok) {
            var msg = (data && (data.msg || data.message || data.error_description || data.error)) || ("Request failed (" + res.status + ")");
            var err = new Error(msg); err.status = res.status; throw err;
          }
          return data;
        });
      });
  }

  function refreshIfNeeded(s) {
    if (!s || !s.refresh_token) return Promise.resolve(s);
    var expiresAt = (s.expires_at || 0) * 1000;
    if (expiresAt && expiresAt - Date.now() > 60000) return Promise.resolve(s);
    return request("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: { refresh_token: s.refresh_token } })
      .then(function (n) { setSession(n); return n; })
      .catch(function () { setSession(null); return null; });
  }

  function signUp(email, password) {
    return request("/auth/v1/signup", { method: "POST", body: { email: email, password: password } }).then(function (d) {
      if (d && d.access_token) setSession(d);
      return d;
    });
  }
  function signIn(email, password) {
    return request("/auth/v1/token?grant_type=password", { method: "POST", body: { email: email, password: password } }).then(function (d) {
      setSession(d); return d;
    });
  }
  function signOut() {
    var s = session();
    setSession(null);
    if (!s) return Promise.resolve();
    return request("/auth/v1/logout", { method: "POST", auth: s }).catch(function () { /* ignore */ });
  }

  function userId(s) { return s && s.user && s.user.id; }

  // Save local progress to the cloud.
  function backup(state) {
    return refreshIfNeeded(session()).then(function (s) {
      var uid = userId(s);
      if (!uid) throw new Error("Please sign in first.");
      var st = state.settings || {};
      var profile = {
        id: uid,
        daily_goal: st.daily || 5,
        city: st.prayerCity || null,
        prayer_method: st.prayerMethod || "MWL",
        asr_school: st.prayerAsr || "standard",
        plan_surah: state.plan && state.plan.surah || 1,
        plan_ayah: state.plan && state.plan.ayah || 1,
        updated_at: new Date().toISOString()
      };
      var rows = Object.keys(state.memorised || {}).map(function (k) {
        var p = k.split(":");
        var m = state.memorised[k] || {};
        return {
          user_id: uid,
          surah: +p[0],
          ayah: +p[1],
          status: "memorised",
          mastery_score: typeof m.stage === "number" ? m.stage : 0,
          last_revised: m.last || m.added || null,
          due_date: m.due || null,
          review_count: m.reviews || 0,
          review_streak: m.stage || 0,
          details: m
        };
      });
      var arabic = { user_id: uid, stars: state.arabicStars || 0, updated_at: new Date().toISOString() };
      return request("/rest/v1/profiles?on_conflict=id", { method: "POST", auth: s, body: profile, headers: { Prefer: "resolution=merge-duplicates" } })
        .then(function () {
          return request("/rest/v1/hifz_progress?user_id=eq." + uid, { method: "DELETE", auth: s });
        })
        .then(function () {
          if (!rows.length) return null;
          return request("/rest/v1/hifz_progress?on_conflict=user_id,surah,ayah", { method: "POST", auth: s, body: rows, headers: { Prefer: "resolution=merge-duplicates" } });
        })
        .then(function () {
          return request("/rest/v1/arabic_tutor_progress?on_conflict=user_id", { method: "POST", auth: s, body: arabic, headers: { Prefer: "resolution=merge-duplicates" } });
        })
        .then(function () { return { ayahs: rows.length }; });
    });
  }

  // Load cloud progress. Returns { memorised, arabicStars, profile }.
  function restore() {
    return refreshIfNeeded(session()).then(function (s) {
      var uid = userId(s);
      if (!uid) throw new Error("Please sign in first.");
      return Promise.all([
        request("/rest/v1/hifz_progress?user_id=eq." + uid + "&select=*", { auth: s }),
        request("/rest/v1/arabic_tutor_progress?user_id=eq." + uid + "&select=*", { auth: s }),
        request("/rest/v1/profiles?id=eq." + uid + "&select=*", { auth: s })
      ]).then(function (r) {
        var memorised = {};
        (r[0] || []).forEach(function (row) {
          var k = row.surah + ":" + row.ayah;
          memorised[k] = row.details && typeof row.details === "object" ? row.details : { added: row.last_revised, due: row.due_date, reviews: row.review_count || 0 };
        });
        return { memorised: memorised, arabicStars: r[1] && r[1][0] ? r[1][0].stars : null, profile: r[2] && r[2][0] || null };
      });
    });
  }

  function announcements() {
    return request("/rest/v1/app_announcements?select=*&active=eq.true&order=created_at.desc&limit=5");
  }
  function customLessons() {
    return request("/rest/v1/custom_arabic_lessons?select=*&published=eq.true&order=sort_order.asc");
  }

  var api = {
    enabled: enabled,
    session: session,
    signUp: signUp,
    signIn: signIn,
    signOut: signOut,
    backup: backup,
    restore: restore,
    announcements: announcements,
    customLessons: customLessons
  };
  root.HifzBackend = api;

  // ---------- About screen card (only built when the backend is configured) ----------
  function start() {
    if (!enabled() || !root.document) return;
    var about = document.querySelector("#tab-about");
    if (!about) return;

    function mk(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

    var annBox = mk("div", "card backend-announcements");
    annBox.id = "backendAnnouncements";
    annBox.hidden = true;
    about.insertBefore(annBox, about.firstChild.nextSibling);

    var card = mk("div", "card form");
    card.id = "backendCard";
    card.appendChild(mk("h3", "inner", "Cloud account"));
    var status = mk("div", "muted", "");
    card.appendChild(status);
    var email = mk("input"); email.type = "email"; email.placeholder = "Email"; email.autocomplete = "username";
    var pass = mk("input"); pass.type = "password"; pass.placeholder = "Password"; pass.autocomplete = "current-password";
    var l1 = mk("label", null, "Email"); l1.appendChild(email);
    var l2 = mk("label", null, "Password"); l2.appendChild(pass);
    var authRow = mk("div", "row2");
    var bIn = mk("button", "btn", "Sign in");
    var bUp = mk("button", "btn ghost", "Create account");
    authRow.appendChild(bIn); authRow.appendChild(bUp);
    var signedRow = mk("div", "row2");
    var bBack = mk("button", "btn", "Back up to cloud");
    var bRestore = mk("button", "btn ghost", "Restore from cloud");
    signedRow.appendChild(bBack); signedRow.appendChild(bRestore);
    var bOut = mk("button", "btn ghost small", "Sign out");
    card.appendChild(l1); card.appendChild(l2); card.appendChild(authRow); card.appendChild(signedRow); card.appendChild(bOut);
    about.appendChild(card);

    var lessonBox = mk("div", "list");
    lessonBox.id = "backendLessons";

    function appState() { return root.__hifz && root.__hifz.state ? root.__hifz.state() : null; }
    function say(t) { status.textContent = t; }

    function paint() {
      var s = session();
      var signed = !!(s && s.user);
      l1.hidden = signed; l2.hidden = signed; authRow.hidden = signed;
      signedRow.hidden = !signed; bOut.hidden = !signed;
      say(signed ? "Signed in as " + (s.user.email || "your account") + "." : "Sign in to back up your memorisation progress to your own cloud.");
    }

    bIn.onclick = function () {
      if (!email.value || !pass.value) { say("Please enter your email and password."); return; }
      say("Signing in...");
      signIn(email.value.trim(), pass.value).then(paint, function (e) { say("Could not sign in: " + e.message); });
    };
    bUp.onclick = function () {
      if (!email.value || pass.value.length < 6) { say("Please enter your email and a password of at least 6 characters."); return; }
      say("Creating account...");
      signUp(email.value.trim(), pass.value).then(function (d) {
        if (d && d.access_token) paint(); else say("Account created. If asked, confirm your email, then sign in.");
      }, function (e) { say("Could not create account: " + e.message); });
    };
    bOut.onclick = function () { signOut().then(paint); };
    bBack.onclick = function () {
      var st = appState(); if (!st) return;
      say("Backing up...");
      backup(st).then(function (r) { say("Backed up " + r.ayahs + " memorised ayahs to the cloud."); }, function (e) { say("Backup failed: " + e.message); });
    };
    bRestore.onclick = function () {
      var st = appState(); if (!st) return;
      if (!root.confirm("Restore progress from the cloud? Ayahs saved in the cloud will be added to this phone.")) return;
      say("Restoring...");
      restore().then(function (r) {
        Object.keys(r.memorised).forEach(function (k) { if (!st.memorised[k]) st.memorised[k] = r.memorised[k]; });
        if (typeof r.arabicStars === "number" && r.arabicStars > (st.arabicStars || 0)) st.arabicStars = r.arabicStars;
        if (root.__hifz && root.__hifz.saveAndRefresh) root.__hifz.saveAndRefresh();
        say("Restored " + Object.keys(r.memorised).length + " ayahs from the cloud.");
      }, function (e) { say("Restore failed: " + e.message); });
    };
    paint();

    announcements().then(function (list) {
      if (!list || !list.length) return;
      annBox.textContent = "";
      list.forEach(function (a) {
        if (a.title) annBox.appendChild(mk("strong", null, a.title));
        if (a.body) annBox.appendChild(mk("p", null, a.body));
      });
      annBox.hidden = false;
    }).catch(function () { /* offline or not set up yet */ });

    customLessons().then(function (list) {
      if (!list || !list.length) return;
      var arabicTab = document.querySelector("#tab-arabic");
      if (!arabicTab) return;
      var head = mk("h3", null, "More lessons");
      arabicTab.appendChild(head);
      arabicTab.appendChild(lessonBox);
      list.forEach(function (ls) {
        var c = mk("div", "card");
        if (ls.title) c.appendChild(mk("strong", null, ls.title));
        if (ls.arabic_text) { var ar = mk("div", "arabic", ls.arabic_text); ar.lang = "ar"; ar.dir = "rtl"; c.appendChild(ar); }
        if (ls.transliteration) c.appendChild(mk("div", "muted", ls.transliteration));
        if (ls.english) c.appendChild(mk("div", "en", ls.english));
        lessonBox.appendChild(c);
      });
    }).catch(function () { /* offline or not set up yet */ });
  }

  if (root.document) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
    else start();
  }
})(typeof window !== "undefined" ? window : globalThis);
