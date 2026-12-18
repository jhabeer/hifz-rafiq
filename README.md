# Mirqah

Mirqah is a calm web app that helps you memorise the Quran. It is plain HTML, CSS and JavaScript with no build step, and it installs on your phone like an app.

## What it does

1. Surah picker for all 114 surahs, with Uthmani Arabic and the Saheeh International English translation.
2. Listen to Sheikh Mishary Alafasy ayah by ayah, repeat an ayah several times, or play a whole range.
3. Memorise by hiding 25%, 50% or all of the words and tapping to reveal them, then mark the ayah as memorised.
4. Recite into the microphone. The app checks your words and shows each one green (correct) or red (missed or different), with a score.
5. Revise on a gentle schedule of 1, 3, 7, 14 and 30 days, with a daily target and a study streak.
6. Everything you do is saved on your own device. You can export and import your progress as a JSON file.

## Voice checking

Recitation checking uses the browser Web Speech API with the Arabic (ar-SA) language. It works best in Chrome on Android. Firefox and some iPhone browsers do not support it, and the app then offers a simple self check instead.

## Run it

Because it uses a service worker, open it over http, not by double clicking the file.

    cd hifz-rafiq
    python3 -m http.server 8080

Then open http://localhost:8080 in Chrome.

## Test the logic

    node test/test.js

The tests cover text normalisation, word alignment and scoring, the spaced repetition schedule and the streak counter.

## Files

1. index.html, style.css: the screens and the look.
2. app.js: the app itself.
3. lib.js: the logic that is tested (normalise, align, score, schedule, streak).
4. surahs.js: the list of the 114 surahs.
5. sw.js and manifest.webmanifest: offline use and installing.

## Credits

Quran text and translation from alquran.cloud. Audio by Mishary Alafasy from cdn.islamic.network. Fonts: Amiri Quran and Scheherazade New from Google Fonts.

Voice checking is a study aid and can make mistakes. Please keep reciting to a qualified teacher too.

## Android app and backend

Mirqah also builds as an Android app. Every change on the main branch builds a new APK automatically, available at https://github.com/jhabeer/hifz-rafiq/releases/tag/android-latest. See ANDROID_AND_BACKEND_GUIDE.md for installing the APK, editing the app, and setting up your own free Supabase backend.
