# Mirqah: Android App and Backend Owner Guide

Mirqah (formerly called Hifz Rafiq) is your Quran memorisation companion, with prayer times and Adhan, and a basic Arabic tutor for children. You own all of it: the web app, the Android app and the backend. This guide explains what every file does, how to get the Android app onto your phone, and how to switch on your own free backend.

The web app stays live at https://jhabeer.github.io/hifz-rafiq/ and works exactly as before, now with the new Mirqah name, logo and colours.

This guide describes Mirqah v1.1.2 (Android `versionCode 4`, `versionName "1.1.2"`). The latest signed Android app is always at https://github.com/jhabeer/hifz-rafiq/releases/download/android-latest/Mirqah.apk

## 1. Every file in the repo and what you can edit

### The app screens and logic (used by both the web app and the Android app)

1. `index.html`: all the screens (Today, Memorise, Recite, Revise, Prayer, Arabic, About) and the Mirqah logo in the header. Edit headings, labels and text here.
2. `style.css`: the look of the app. The Mirqah colours are at the very top in the `:root` block. See section 6.
3. `app.js`: the main app logic that connects the screens, saves progress, plays audio and runs the recitation check.
4. `lib.js`: text checking and scoring for recitation, plus the revision schedule and streak.
5. `surahs.js`: the list of the 114 surahs with names and ayah counts.
6. `tajweed.js`: the Tajweed rule detector and its colour tips.
7. `prayer.js`: offline prayer time calculation, the list of cities and calculation methods.
8. `arabic.js`: the letters, vowels, joining words and quiz questions for the kids Arabic tutor.
9. `sw.js`: lets the web app work offline.
10. `manifest.webmanifest`: the name, colours and icons used when the web app is installed from the browser.
11. `icons/`: the Mirqah logo (`mirqah-logo.svg`) and the app icons as PNG files.

### Android app files

1. `native.js`: only active inside the Android app. It schedules the full Adhan through the native Adhan service, connects the Qibla card to the native True North compass and GPS, and lets the Recite screen use the phone's speech recognition.
2. `capacitor.config.json`: the Android app id (`com.jabir.mirqah`), the app name (`Mirqah`) and the folder the app is built from (`www`).
3. `scripts/prepare-www.mjs`: copies the web app files into `www/` for the Android build. You do not need to edit it unless you add a new web file.
4. `scripts/make-logo-svg.py`: draws the Mirqah logo SVG.
5. `scripts/make-adhan-chime.py`: the script that made the earlier chime sound.
6. `android/app/src/main/AndroidManifest.xml`: the Android permissions (microphone, location, notifications, exact alarms, foreground media playback, restart) and the declarations for the Adhan service and receivers.
7. `android/app/src/main/java/com/jabir/mirqah/MainActivity.java`: the Android screen that holds the app, registers `MirqahAdhanPlugin` and `MirqahCompassPlugin`, and handles the microphone and location permission prompts.
8. `android/app/src/main/res/values/strings.xml`: the app name shown under the icon on the phone.
9. `android/app/src/main/res/values/colors.xml`: the Android brand colours.
10. `android/app/src/main/res/mipmap-*/`: the Android home screen icons in every size.
11. `android/app/src/main/res/raw/`: the four full Adhan recordings played by the native Adhan service: `adhan_makkah.mp3`, `adhan_madinah.mp3`, `adhan_mishary.mp3` and `adhan_fajr.mp3`.
12. `assets/`: the same four recordings for the web app and for Test Adhan inside the app: `adhan_makkah.mp3`, `adhan_madinah.mp3`, `adhan_mishary.mp3` and `adhan_fajr.mp3`.
13. `android/app/src/main/java/com/jabir/mirqah/MirqahAdhanPlugin.java`: connects the app screens to the native Adhan alarms and playback.
14. `android/app/src/main/java/com/jabir/mirqah/AdhanScheduler.java`: saves the coming prayer alarms and sets them with Android AlarmManager.
15. `android/app/src/main/java/com/jabir/mirqah/AdhanAlarmReceiver.java`: starts the Adhan service when a prayer alarm fires.
16. `android/app/src/main/java/com/jabir/mirqah/AdhanService.java`: the foreground service that plays the full Adhan with a Stop Adhan button on the lock screen.
17. `android/app/src/main/java/com/jabir/mirqah/AdhanStopReceiver.java`: stops the Adhan when Stop Adhan is tapped.
18. `android/app/src/main/java/com/jabir/mirqah/AdhanBootReceiver.java`: sets the alarms again after a restart, an app update, or a time zone or clock change.
19. `android/app/src/main/java/com/jabir/mirqah/MirqahCompassPlugin.java`: the native True North compass and native GPS location.
20. `android/app/build.gradle`: the Android package id, version numbers, and release signing from the permanent keystore.
21. `.github/workflows/build-android-apk.yml`: the automatic signed APK builder on GitHub.

### Backend files

1. `config.js`: paste your Supabase URL and anon public key here to turn on the backend.
2. `backend.js`: sign in, cloud backup and restore, announcements and extra Arabic lessons. It does nothing while `config.js` is empty.
3. `supabase/schema.sql`: the database tables and security rules for your Supabase project.

### Guides and tests

1. `README.md`: short overview.
2. `GUIDE.md`: the original guide for building the web app yourself.
3. `ANDROID_AND_BACKEND_GUIDE.md`: this guide.
4. `test/test.js`: automatic tests, 44 in total. Run them with `node test/test.js`.

The repo is still named `hifz-rafiq`, so the web address stays the same. If you want the repo to be called `mirqah`, you can rename it anytime in GitHub under Settings, then General, then Repository name. After a rename the web address becomes https://jhabeer.github.io/mirqah/.

## 2. Download and install the Android app

1. On your Samsung Galaxy A54 (or any Android phone), open the direct download link https://github.com/jhabeer/hifz-rafiq/releases/download/android-latest/Mirqah.apk in Chrome. You can also open https://github.com/jhabeer/hifz-rafiq/releases/tag/android-latest and tap `Mirqah.apk` under Assets.
2. Open the downloaded file from your downloads or from My Files.
3. If Android says your browser or Files app is not allowed to install unknown apps, tap Settings, turn on Allow from this source, then go back.
4. Tap Install, or tap Update if Mirqah is already installed. Your progress stays on the phone.
5. Open Mirqah from your home screen. The icon is the indigo and gold Mirqah logo.
6. When asked, allow notifications so the Adhan can play, allow location for prayer times, GPS and the Qibla compass, and allow the microphone when you first use Recite.

### Samsung Galaxy A54 and One UI notes

1. If the install does not start, open Settings, then Security and privacy, then Auto Blocker, and turn Auto Blocker off while you install the APK. Auto Blocker blocks apps installed from outside the Play Store.
2. If Google Play Protect shows a warning, tap More details, then Install anyway. This is normal for an app installed outside the Play Store.
3. If an older copy of Mirqah is still on the phone, check Settings, then Apps, and Secure Folder if you use it.
4. If the Adhan does not play when the app is closed, open Settings, then Apps, then Mirqah, then Battery, and choose Unrestricted. Also allow Alarms and reminders for Mirqah.

When you install a newer `Mirqah.apk` later, just open it and tap Update. Since v1.1.1 every build is signed with the same permanent key, so updates install straight over the existing app without uninstalling.

### Adhan when the app is closed

In the Android app, Mirqah schedules the full Adhan for the five daily prayers for the coming week, and refreshes the schedule every time you open the app. At prayer time a native Android foreground service plays the whole Adhan recording, even when the app is closed or the screen is locked, and shows a Stop Adhan button on the lock screen. After a phone restart, an app update, or a time zone or clock change, the alarms are set again automatically. See section 8 for details.

The web version at the GitHub Pages link still plays the Adhan only while the page is open, as before.

## 3. Every GitHub edit builds a new signed APK

Whenever you change an app file on GitHub (for example editing `index.html` or `config.js` in the browser and pressing Commit changes), GitHub automatically runs Build Android APK. After a few minutes the new signed `Mirqah.apk` replaces the old one on the `android-latest` release page.

The workflow only starts for app files: `index.html`, CSS and JavaScript files, `manifest.webmanifest`, `icons/`, `assets/`, `scripts/`, `android/`, `supabase/`, `capacitor.config.json`, `package.json`, `package-lock.json` and the workflow file itself. Editing only guide files such as `README.md` or this guide does not start a build.

Each build runs these steps:

1. Runs the tests with `node test/test.js` (44 tests).
2. Installs dependencies with `npm ci`.
3. Copies the web app into `www` with `npm run build:web`.
4. Copies `www` into the Android project with `npx cap copy android`.
5. Decodes the permanent release keystore from the repository secrets.
6. Builds the signed release APK with `./gradlew assembleRelease`.
7. Checks the APK with `apksigner verify` and `aapt2 dump badging`, and checks that it is not debuggable.
8. Publishes `Mirqah.apk` to the `android-latest` release.

To watch or start a build yourself:

1. Open the repo on GitHub and click the Actions tab.
2. Click Build Android APK to see each run. A green tick means success.
3. To start a build by hand, click Build Android APK, then Run workflow.

If a build shows a red cross, open it to see the error, or ask your assistant to fix it.

## 4. Set up your own free Supabase backend in 5 minutes

Until you do this, Mirqah works fully offline and saves everything on the phone, exactly as before.

1. Go to https://supabase.com and sign up or sign in with your own account.
2. Click New project, give it a name such as `mirqah`, set a database password and choose a region close to you. Wait a minute for it to finish.
3. In the left menu open SQL Editor, click New query, paste the whole contents of `supabase/schema.sql` from this repo, and click Run.
4. Open Project Settings, then API (on newer dashboards it is under API Keys). Copy the Project URL and the anon public key.
5. In this repo open `config.js` and paste them between the quotes:

```
window.HIFZ_RAFIQ_CONFIG = {
  supabaseUrl: "https://your-project.supabase.co",
  supabaseAnonKey: "your anon public key",
  appVersion: "1.0.0"
};
```

6. Commit the change. The web app updates, and a new APK is built automatically.

Only use the anon public key. Never put the service role key or your database password in the repo.

After this, the About screen shows a Cloud account card where users can create an account, sign in, back up their progress and restore it on another phone.

### Editing content without rebuilding the app

In Supabase open Table Editor:

1. `app_announcements`: add a row with a title and body and set `active` to true. It appears at the top of the About screen for everyone. Set `active` to false to hide it.
2. `custom_arabic_lessons`: add a row with a title, Arabic text, transliteration and English, and set `published` to true. It appears under More lessons on the Arabic Tutor screen.
3. `profiles`, `hifz_progress` and `arabic_tutor_progress`: user data. Each user can only see their own rows, thanks to the Row Level Security rules in `schema.sql`.

## 5. Permanent release signing, and later a Play Store release

### How the permanent signing key works

Every Android app is signed with a certificate, which works like a digital stamp. Android only installs a new version over an existing app when both versions carry the same stamp and the new `versionCode` is higher.

Earlier builds were debug APKs named `Mirqah-debug.apk`, made with `assembleDebug`. The build computer created a new random debug key on every build, so Android refused to install an update over the old app with an App not installed error. Since v1.1.1, the build makes a release APK named `Mirqah.apk` with `assembleRelease`, signed with one permanent RSA 2048 bit key that is valid until May 2054.

1. The permanent key is a PKCS12 keystore file. It is kept outside the repository, and `.gitignore` blocks `*.p12`, `*.jks`, `*.keystore` and `keystore.properties` from being committed.
2. GitHub stores four encrypted repository secrets, under Settings, then Secrets and variables, then Actions: `MIRQAH_KEYSTORE_BASE64` (the keystore file turned into text), `MIRQAH_KEYSTORE_PASSWORD`, `MIRQAH_KEY_ALIAS` and `MIRQAH_KEY_PASSWORD`.
3. During each build, the workflow decodes `MIRQAH_KEYSTORE_BASE64` into a temporary keystore file and checks it with `keytool`.
4. `android/app/build.gradle` reads the temporary file path from `MIRQAH_KEYSTORE_PATH` and signs the release build with the other three values, using signature schemes v1, v2 and v3. The release build is not debuggable.
5. The temporary keystore file is deleted at the end of the build.
6. Because every build uses the same key, each new `Mirqah.apk` installs straight over the existing Mirqah app without uninstalling.

Never write the keystore passwords, the alias or the keystore text into the repository, a guide, or a chat. Keep the backup of the keystore safe. If the key were lost, future updates could not install over the installed app.

Before each new release, raise `versionCode` by 1 and update `versionName` in `android/app/build.gradle`. In v1.1.2 they are `versionCode 4` and `versionName "1.1.2"`.

### Later: publishing on Google Play

The signed `Mirqah.apk` is ready for installing on your own phones, sharing, and testing. To publish on Google Play you upload a signed release bundle (`.aab`).

1. Install Android Studio and Java 21 on your PC, and open the `android` folder.
2. Use the same permanent keystore, kept outside the repo, so the Play Store app and the direct APK share one identity.
3. In Android Studio choose Build, then Generate Signed Bundle or APK, choose Android App Bundle, select your key, choose release, and finish. The `.aab` file is saved under `android/app/release/`.
4. Create a Google Play developer account, create the Mirqah app, and upload the `.aab`.
5. Before each new Play upload, raise `versionCode` by 1 in `android/app/build.gradle`.

## 6. Changing the colours and logo

### Colours

Open `style.css`. The first block is:

```
:root{
  --indigo:#16213E;
  --gold:#D4A24C;
  --parchment:#FAF7F0;
  ...
}
```

Change any colour code there and the whole app follows. The Mirqah palette is:

1. Deep midnight indigo `#16213E` for the header, buttons and bottom bar, with `#1D2D50` and `#24365C` as richer indigo shades.
2. Warm gold `#D4A24C` as the signature accent, with bright gold `#E2B766` and soft gold tint `#F6ECD8`.
3. Warm parchment `#FAF7F0` for the page, white `#FFFFFF` cards, `#E8E1D3` borders, `#1A2233` text and `#5B6476` muted text.

The Tajweed colours are listed further down in `style.css` under Tajweed helpers, and in `TJ_COLORS` in `app.js`. Keep them different from each other so each rule stays easy to tell apart.

If you change the main indigo, also update:

1. `theme_color` in `manifest.webmanifest` and the `theme-color` tag in `index.html`.
2. `colorPrimary` and `colorPrimaryDark` in `android/app/src/main/res/values/colors.xml`, and `ic_launcher_background` in `android/app/src/main/res/values/ic_launcher_background.xml`.

### Logo

The logo is `icons/mirqah-logo.svg`: an indigo badge with an arch, three gold ascending steps, an open book, and a crescent and star at the top. The same logo is drawn inline in the header of `index.html`. If you change the logo, replace the PNG icons too:

1. `icons/icon-512.png`, `icons/icon-192.png`, `icons/apple-touch-icon.png`, `icons/icon-maskable-512.png`.
2. The Android icons in `android/app/src/main/res/mipmap-mdpi`, `mipmap-hdpi`, `mipmap-xhdpi`, `mipmap-xxhdpi` and `mipmap-xxxhdpi`.

## 7. Building on your own computer (optional)

You never need this, because GitHub builds the signed APK for you. If you want to try:

1. Install Node.js 20 or newer, Java 21 and Android Studio.
2. In the repo folder run `node test/test.js` (44 tests should pass), then `npm install`, then `npm run build:web`, then `npx cap copy android`.
3. Run `cd android` and then `./gradlew assembleRelease`.
4. The APK is at `android/app/build/outputs/apk/release/app-release.apk`.
5. The release APK is signed only when the permanent keystore is available through the environment variables `MIRQAH_KEYSTORE_PATH`, `MIRQAH_KEYSTORE_PASSWORD`, `MIRQAH_KEY_ALIAS` and `MIRQAH_KEY_PASSWORD`. Without them the release APK is not signed and will not install on your phone. For everyday use, download the signed `Mirqah.apk` built by GitHub.

## 8. Native full background Adhan

Since v1.1, the Android app plays the full Adhan with native Android code instead of a short alert.

### The four bundled voices

1. Makkah, about 3 minutes 25 seconds.
2. Madinah, about 3 minutes 10 seconds.
3. Mishary Rashid Alafasy, about 2 minutes 34 seconds.
4. Dedicated Fajr Adhan, about 3 minutes 43 seconds.

In the Prayer tab, choose the voice under Adhan voice. While Use dedicated Fajr Adhan is turned on, Fajr plays the dedicated Fajr Adhan.

### How it works

1. `native.js` calculates the coming prayer times and sends them to `MirqahAdhanPlugin.java`, which passes them to `AdhanScheduler.java`.
2. `AdhanScheduler.java` saves the alarms on the phone and sets exact alarms with Android AlarmManager, so they fire on time even when the phone is idle.
3. At prayer time `AdhanAlarmReceiver.java` starts `AdhanService.java`.
4. `AdhanService.java` is a foreground service of type media playback. It shows an ongoing notification that is visible on the lock screen, with a Stop Adhan button, plays the full MP3 from `android/app/src/main/res/raw/`, and stops when the recording ends.
5. `AdhanStopReceiver.java` stops playback when Stop Adhan is tapped.
6. `AdhanBootReceiver.java` sets the saved alarms again after `BOOT_COMPLETED`, `MY_PACKAGE_REPLACED`, `TIMEZONE_CHANGED` and `TIME_SET`.
7. Test lock screen Adhan (5s) in the Prayer tab schedules a test five seconds ahead. Tap it, lock the screen, and the full Adhan plays with the Stop Adhan button on the lock screen.

### Swap a Muezzin recording

Keep the same file name and replace the recording in both folders:

1. `assets/`: `adhan_makkah.mp3`, `adhan_madinah.mp3`, `adhan_mishary.mp3`, `adhan_fajr.mp3`.
2. `android/app/src/main/res/raw/`: the same four file names.

File names in `res/raw` must use only lowercase letters, numbers and underscores, and end in `.mp3`.

### Add a new Muezzin voice

1. Add the MP3 to `assets/` and to `android/app/src/main/res/raw/` with the same new lowercase name, for example `adhan_newvoice.mp3`.
2. In `AdhanService.java`, add the name to the allowed list in `sanitizeSound` and a display name in `voiceLabel`.
3. Add the name to `VALID_VOICES` in `native.js` and to `ADHAN_FILES` in `app.js`.
4. Add an `<option>` for it inside the Adhan voice list (`id="adhanVoice"`) in `index.html`.
5. Run `node test/test.js`, then commit and push. GitHub builds the new signed APK.

## 9. Native True North Qibla compass and native GPS

Since v1.1.2, the Qibla compass in the Prayer tab uses native Android sensors inside the Android app. The Qibla card shows the Qibla bearing from True North, the distance to Makkah, your live phone heading, a compass accuracy badge, your location, and the Update GPS location button.

The native code is `android/app/src/main/java/com/jabir/mirqah/MirqahCompassPlugin.java`, registered in `MainActivity.java`. `native.js` connects it to the Qibla card drawn by `app.js`.

### How the compass works

1. Sensor fusion: it uses the rotation vector sensor (`TYPE_ROTATION_VECTOR`). If the phone does not have one, it uses the accelerometer and magnetometer together.
2. True North: phone sensors point to magnetic north. The plugin uses Android `GeomagneticField` with your latitude, longitude and the current date to find the magnetic declination, and adds it to the heading. The Qibla bearing is also measured from True North, so they match.
3. Screen rotation: it adjusts the reading when the phone is turned sideways.
4. Smoothing: a circular filter averages the heading, so the needle moves steadily and does not jump between 359 and 0 degrees. The smoothing strength is `SMOOTH_ALPHA`, and updates are sent about 25 times a second.
5. Accuracy badge: the sensor accuracy is shown as High accuracy, Medium accuracy, Low accuracy with a calibrate hint, or Needs calibration. When accuracy is low, the card asks you to move the phone in a figure 8 away from magnets or metal cases. If the phone is tilted more than 60 degrees, it asks you to hold the phone flat.
6. In a normal browser, the Qibla card uses the browser compass as a fallback.

### How native GPS works

1. Use my phone location and Update GPS location both call `getCurrentLocation` in `MirqahCompassPlugin.java` inside the Android app.
2. It asks for location permission if needed, and tells you if Location is turned off on the phone.
3. It asks Android `LocationManager` for a fresh fix: the fused provider on Android 12 and newer when available, then GPS, then network location.
4. If no fresh fix arrives within 12 seconds, it uses the most recent saved fix and says the location came from the last GPS fix. If there is none, it asks you to step near a window or outdoors and try again.
5. The coordinates update the prayer times, the Qibla bearing and the True North correction, and the card shows the accuracy in metres.
6. In a normal browser, the same buttons use the browser location instead.

For Salah, hold the phone flat, keep away from magnets, metal and chargers, calibrate with a figure 8 when asked, and use a fresh GPS location.

### Where to edit

1. Sensor choice, smoothing, update rate, True North correction and GPS timeout: `MirqahCompassPlugin.java`.
2. Accuracy badge text, tilt warning and needle drawing: the Qibla compass section of `app.js`.
3. Bridge between the screens and the native plugin: the native compass and GPS section of `native.js`.
4. Qibla card layout and text: the Qibla card in `index.html`, styled in `style.css`.

## 10. Arabic typography and spacing rules

Arabic letters in the Amiri Quran font have tall marks above and deep strokes below, such as the tails of Meem, Yaa, Jeem, Haa, Khaa, Ayn and Ghayn. In v1.1.2 the spacing was widened so these strokes no longer overlap the English labels. The rules are in `style.css`:

1. `.arabic`: Quran text, `line-height:2.3`.
2. `.ar-tile .ar-ch`: alphabet tiles, `display:block`, `line-height:2.1`, `min-height:58px`, `padding:2px 0 10px`. The English name `.ar-tile .ar-nm` sits below with `margin-top:2px`.
3. `.form-box .fb-ar`: letter forms, `line-height:2.1`, `padding:2px 0 8px`.
4. `.vowel-big`: vowel cards, `line-height:2.1`, `padding:6px 0`.
5. `.join-parts` and `.join-word`: joining words, `line-height:2.0`.
6. `.quiz-arabic`: quiz prompts, `line-height:2.0`, `padding:8px 0 12px`.
7. `.bismillah` and `button.bismillah`: Bismillah banner, `line-height:2.0`.
8. `.heard`: the recognised words in Recite, `line-height:1.9`.
9. `.tj-note-ar`: Arabic in Tajweed notes, `line-height:1.9`.

When you add a new Arabic card or tab:

1. Use the same Amiri Quran font stack.
2. Give the Arabic element `display:block`, a `line-height` of about 2.0 or more, and padding below it.
3. Never give an Arabic element a fixed height with hidden overflow, because that cuts off tall marks and descenders.
4. Check the screen on your phone with deep letters such as Meem, Yaa, Jeem, Haa and Ayn.
5. Run `node test/test.js`. One test checks that the alphabet tiles keep their descender spacing.
