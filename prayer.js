/* Mirqah offline Prayer Times calculator (solar position algorithm). Works in browser and Node. */
(function (root) {
  "use strict";

  var METHODS = {
    MWL: { name: "Muslim World League", fajr: 18, isha: 17 },
    ISNA: { name: "ISNA (North America)", fajr: 15, isha: 15 },
    Egypt: { name: "Egyptian General Authority", fajr: 19.5, isha: 17.5 },
    Makkah: { name: "Umm al Qura (Makkah)", fajr: 18.5, ishaMin: 90 },
    Karachi: { name: "University of Islamic Sciences", fajr: 18, isha: 18 }
  };

  var CITIES = [
    { id: "abuja", name: "Abuja, Nigeria", lat: 9.0765, lng: 7.3986, tz: 1 },
    { id: "nasarawa", name: "Nasarawa, Nigeria", lat: 8.5378, lng: 7.7118, tz: 1 },
    { id: "lagos", name: "Lagos, Nigeria", lat: 6.5244, lng: 3.3792, tz: 1 },
    { id: "kano", name: "Kano, Nigeria", lat: 12.0022, lng: 8.5920, tz: 1 },
    { id: "london", name: "London, UK", lat: 51.5074, lng: -0.1278, tz: 0 },
    { id: "makkah", name: "Makkah, Saudi Arabia", lat: 21.4225, lng: 39.8262, tz: 3 },
    { id: "madinah", name: "Madinah, Saudi Arabia", lat: 24.4672, lng: 39.6112, tz: 3 }
  ];

  var D2R = Math.PI / 180;
  var R2D = 180 / Math.PI;
  function sin(d) { return Math.sin(d * D2R); }
  function cos(d) { return Math.cos(d * D2R); }
  function tan(d) { return Math.tan(d * D2R); }
  function asin(x) { return Math.asin(Math.max(-1, Math.min(1, x))) * R2D; }
  function acos(x) { return Math.acos(Math.max(-1, Math.min(1, x))) * R2D; }
  function atan2(y, x) { return Math.atan2(y, x) * R2D; }
  function acot(x) { return Math.atan(1 / x) * R2D; }
  function fixAngle(a) { return a - 360 * Math.floor(a / 360); }
  function fixHour(h) { return h - 24 * Math.floor(h / 24); }

  function julianDate(year, month, day) {
    if (month <= 2) { year -= 1; month += 12; }
    var A = Math.floor(year / 100);
    var B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (year + 4716)) + Math.floor(30.6001 * (month + 1)) + day + B - 1524.5;
  }

  function sunPosition(jd) {
    var D = jd - 2451545.0;
    var g = fixAngle(357.529 + 0.98560028 * D);
    var q = fixAngle(280.459 + 0.98564736 * D);
    var L = fixAngle(q + 1.915 * sin(g) + 0.020 * sin(2 * g));
    var e = 23.439 - 0.00000036 * D;
    var RA = atan2(cos(e) * sin(L), cos(L)) / 15;
    var decl = asin(sin(e) * sin(L));
    var eqt = q / 15 - fixHour(RA);
    return { decl: decl, eqt: eqt };
  }

  function midDay(jd, t) {
    var eqt = sunPosition(jd + t).eqt;
    return fixHour(12 - eqt);
  }

  function sunAngleTime(jd, lat, angle, t, ccw) {
    var decl = sunPosition(jd + t).decl;
    var noon = midDay(jd, t);
    var cosH = (-sin(angle) - sin(decl) * sin(lat)) / (cos(decl) * cos(lat));
    if (cosH > 1 || cosH < -1) return NaN;
    var h = acos(cosH) / 15;
    return noon + (ccw ? -h : h);
  }

  function asrTime(jd, lat, factor, t) {
    var decl = sunPosition(jd + t).decl;
    var angle = -acot(factor + tan(Math.abs(lat - decl)));
    return sunAngleTime(jd, lat, angle, t, false);
  }

  // Calculate prayer times in decimal hours (local time) for a Date, lat, lng, tzOffsetHours, methodId, asrSchool ("standard"|"hanafi").
  function calculate(date, lat, lng, tzOffset, methodId, asrSchool) {
    var m = METHODS[methodId] || METHODS.MWL;
    var factor = asrSchool === "hanafi" ? 2 : 1;
    var jd = julianDate(date.getFullYear(), date.getMonth() + 1, date.getDate()) - lng / (15 * 24);

    // 2 iterations for accuracy
    var t = { fajr: 5 / 24, sunrise: 6 / 24, dhuhr: 12 / 24, asr: 13 / 24, maghrib: 18 / 24, isha: 18 / 24 };
    var out = {};
    for (var pass = 0; pass < 2; pass++) {
      out.fajr = sunAngleTime(jd, lat, m.fajr, t.fajr, true);
      out.sunrise = sunAngleTime(jd, lat, 0.833, t.sunrise, true);
      out.dhuhr = midDay(jd, t.dhuhr);
      out.asr = asrTime(jd, lat, factor, t.asr);
      out.maghrib = sunAngleTime(jd, lat, 0.833, t.maghrib, false);
      out.isha = m.ishaMin ? (out.maghrib + m.ishaMin / 60) : sunAngleTime(jd, lat, m.isha, t.isha, false);
      t = {
        fajr: out.fajr / 24, sunrise: out.sunrise / 24, dhuhr: out.dhuhr / 24,
        asr: out.asr / 24, maghrib: out.maghrib / 24, isha: out.isha / 24
      };
    }

    var shift = tzOffset - lng / 15;
    var keys = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"];
    var res = {};
    keys.forEach(function (k) {
      res[k] = isNaN(out[k]) ? NaN : fixHour(out[k] + shift);
    });
    return res;
  }

  function formatTime(hours) {
    if (isNaN(hours)) return "N/A";
    var totalMin = Math.round(hours * 60) % (24 * 60);
    if (totalMin < 0) totalMin += 24 * 60;
    var h24 = Math.floor(totalMin / 60);
    var min = totalMin % 60;
    var ampm = h24 >= 12 ? "PM" : "AM";
    var h12 = h24 % 12 || 12;
    return h12 + ":" + (min < 10 ? "0" + min : min) + " " + ampm;
  }

  function nextPrayer(times, nowDate) {
    var nowH = nowDate.getHours() + nowDate.getMinutes() / 60 + nowDate.getSeconds() / 3600;
    var order = [
      { key: "fajr", label: "Fajr" },
      { key: "dhuhr", label: "Dhuhr" },
      { key: "asr", label: "Asr" },
      { key: "maghrib", label: "Maghrib" },
      { key: "isha", label: "Isha" }
    ];
    for (var i = 0; i < order.length; i++) {
      if (times[order[i].key] > nowH) {
        return { key: order[i].key, label: order[i].label, hours: times[order[i].key], secondsLeft: Math.max(0, Math.round((times[order[i].key] - nowH) * 3600)) };
      }
    }
    var tomorrowFajr = times.fajr + 24;
    return { key: "fajr", label: "Fajr", hours: times.fajr, secondsLeft: Math.max(0, Math.round((tomorrowFajr - nowH) * 3600)), tomorrow: true };
  }

  function formatCountdown(secs) {
    secs = Math.max(0, Math.floor(secs));
    var h = Math.floor(secs / 3600);
    var m = Math.floor((secs % 3600) / 60);
    var s = secs % 60;
    function p(x) { return x < 10 ? "0" + x : "" + x; }
    return p(h) + ":" + p(m) + ":" + p(s);
  }


  var KAABA = { lat: 21.422487, lng: 39.826206 };
  var CARDINALS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];

  function qiblaBearing(lat, lng) {
    var phi1 = lat * Math.PI / 180;
    var phi2 = KAABA.lat * Math.PI / 180;
    var dLam = (KAABA.lng - lng) * Math.PI / 180;
    var y = Math.sin(dLam);
    var x = Math.cos(phi1) * Math.tan(phi2) - Math.sin(phi1) * Math.cos(dLam);
    var deg = Math.atan2(y, x) * 180 / Math.PI;
    return ((deg % 360) + 360) % 360;
  }

  function qiblaDistanceKm(lat, lng) {
    var R = 6371;
    var dLat = (KAABA.lat - lat) * Math.PI / 180;
    var dLng = (KAABA.lng - lng) * Math.PI / 180;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat * Math.PI / 180) * Math.cos(KAABA.lat * Math.PI / 180) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function cardinalDirection(deg) {
    var norm = ((deg % 360) + 360) % 360;
    return CARDINALS[Math.round(norm / 22.5) % 16];
  }


  function relativeQiblaAngle(qiblaDeg, headingDeg) {
    return ((qiblaDeg - headingDeg + 540) % 360) - 180;
  }

  function unwrapAngle(prevAngle, targetAngle) {
    if (typeof prevAngle !== "number" || isNaN(prevAngle)) return targetAngle;
    var delta = ((targetAngle - prevAngle + 540) % 360) - 180;
    return prevAngle + delta;
  }

  var api = {
    METHODS: METHODS,
    CITIES: CITIES,
    KAABA: KAABA,
    calculate: calculate,
    formatTime: formatTime,
    nextPrayer: nextPrayer,
    formatCountdown: formatCountdown,
    qiblaBearing: qiblaBearing,
    qiblaDistanceKm: qiblaDistanceKm,
    cardinalDirection: cardinalDirection,
    relativeQiblaAngle: relativeQiblaAngle,
    unwrapAngle: unwrapAngle
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.HifzPrayer = api;
})(typeof window !== "undefined" ? window : this);
