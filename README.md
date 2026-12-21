# Mirqah

Mirqah is a calm app that helps you memorise the Quran, with prayer times and a full Adhan, a True North Qibla compass, and a basic Arabic tutor for children. It is plain HTML, CSS and JavaScript, and it runs both as a web app and as an Android app.

1. Web app: https://jhabeer.github.io/hifz-rafiq/
2. Android app (latest signed build, v1.1.2): https://github.com/jhabeer/hifz-rafiq/releases/download/android-latest/Mirqah.apk
3. Android release page: https://github.com/jhabeer/hifz-rafiq/releases/tag/android-latest

## What it does

1. Surah picker for all 114 surahs, with Uthmani Arabic and the Saheeh International English translation.
2. Listen to Sheikh Mishary Alafasy ayah by ayah, repeat an ayah several times, or play a whole range.
3. Memorise by hiding 25%, 50% or all of the words and tapping to reveal them, then mark the ayah as memorised.
4. Recite into the microphone. The app checks your words and shows each one green (correct) or red (missed or different), with a score.
5. Revise on a gentle schedule of 1, 3, 7, 14 and 30 days, with a daily target and a study streak.
6. Prayer tab with offline prayer times, a choice of calculation method and Asr rule, and your GPS location.
7. Full Adhan at prayer times in the Android app, even when the app is closed or the screen is locked, with four bundled offline voices: Makkah, Madinah, Mishary Rashid Alafasy, and a dedicated Fajr Adhan.
8. Qibla compass in the Prayer tab. In the Android app it uses the phone sensors with True North correction, shows a live compass accuracy badge, and can grab your location with native GPS.
9. Kids Arabic tutor with the alphabet, letter forms, vowels, joining words, a quiz and Tajweed notes.
10. Everything you do is saved on your own device. You can export and import your progress as a JSON file, and optionally back it up to your own free Supabase backend.

## Voice checking

Recitation checking uses the browser Web Speech API with the Arabic (ar-SA) language, or the phone speech recognition inside the Android app. It works best in Chrome on Android. Firefox and some iPhone browsers do not support it, and the app then offers a simple self check instead.

## Run it

Because it uses a service worker, open it over http, not by double clicking the file.

    cd hifz-rafiq
    python3 -m http.server 8080

Then open http://localhost:8080 in Chrome.

## Test the logic

    node test/test.js

There are 44 tests. They cover text normalisation, word alignment and scoring, the spaced repetition schedule, the streak counter, prayer times, the Arabic tutor content, the Adhan alert schedule and voices, the native True North compass and GPS plugin, and the Arabic tile spacing that keeps letter descenders clear of their labels.

## Build the Android app

GitHub builds the signed Android app for you after every change to an app file on the main branch. To prepare the same files by hand:

    npm ci
    npm run build:web
    npx cap copy android
    cd android && ./gradlew assembleRelease

The signed release APK is at `android/app/build/outputs/apk/release/app-release.apk`. A local release build is only signed when the permanent keystore is available through the environment variables `MIRQAH_KEYSTORE_PATH`, `MIRQAH_KEYSTORE_PASSWORD`, `MIRQAH_KEY_ALIAS` and `MIRQAH_KEY_PASSWORD`. Never commit the keystore or its passwords.

## Files

1. `index.html`, `style.css`: the screens and the look, including the Arabic typography spacing.
2. `app.js`: the app itself, including the Prayer tab, Adhan voices, Qibla compass and GPS buttons.
3. `lib.js`: the logic that is tested (normalise, align, score, schedule, streak).
4. `surahs.js`, `tajweed.js`, `prayer.js`, `arabic.js`: surah list, Tajweed rules, prayer time calculation, and Arabic tutor content.
5. `native.js`: the bridge to the native Android Adhan, compass and GPS features.
6. `backend.js`, `config.js`, `supabase/`: optional cloud account and backup.
7. `assets/`: the four full length Adhan recordings used by the web app.
8. `android/`: the Android project, including the native Adhan service, the compass and GPS plugin, and the Adhan recordings in `android/app/src/main/res/raw/`.
9. `.github/workflows/build-android-apk.yml`: the automatic signed APK builder.
10. `sw.js` and `manifest.webmanifest`: offline use and installing the web app.

## Credits

Quran text and translation from alquran.cloud. Audio by Mishary Alafasy from cdn.islamic.network. Fonts: Amiri Quran and Scheherazade New from Google Fonts.

Voice checking is a study aid and can make mistakes. Please keep reciting to a qualified teacher too.

## Guides

1. `GUIDE.md`: a beginner friendly guide to understanding, running, editing and publishing the app, updated for Mirqah v1.1.2.
2. `ANDROID_AND_BACKEND_GUIDE.md`: installing the signed APK, permanent release signing, the native Adhan service, the True North Qibla compass and GPS, Arabic spacing rules, editing the app, and setting up your own free Supabase backend.
