# Mirqah: Android App and Backend Owner Guide

Mirqah (formerly called Hifz Rafiq) is your Quran memorisation companion, with prayer times and Adhan, and a basic Arabic tutor for children. You own all of it: the web app, the Android app and the backend. This guide explains what every file does, how to get the Android app onto your phone, and how to switch on your own free backend.

The web app stays live at https://jhabeer.github.io/hifz-rafiq/ and works exactly as before, now with the new Mirqah name, logo and colours.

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

1. `native.js`: only active inside the Android app. It schedules the Adhan notifications and lets the Recite screen use the phone's speech recognition.
2. `capacitor.config.json`: the Android app id (`com.jabir.mirqah`), the app name (`Mirqah`) and the folder the app is built from (`www`).
3. `scripts/prepare-www.mjs`: copies the web app files into `www/` for the Android build. You do not need to edit it unless you add a new web file.
4. `scripts/make-logo-svg.py`: draws the Mirqah logo SVG.
5. `scripts/make-adhan-chime.py`: the script that made the earlier chime sound.
6. `android/app/src/main/AndroidManifest.xml`: the Android permissions (microphone, location, notifications, exact alarms).
7. `android/app/src/main/java/com/jabir/mirqah/MainActivity.java`: the Android screen that holds the app, and the microphone and location permission handling.
8. `android/app/src/main/res/values/strings.xml`: the app name shown under the icon on the phone.
9. `android/app/src/main/res/values/colors.xml`: the Android brand colours.
10. `android/app/src/main/res/mipmap-*/`: the Android home screen icons in every size.
11. `android/app/src/main/res/raw/adhan.mp3`: a short opening clip of the real Adhan, played by prayer notifications. Replace this file with your own recording if you like, keeping the same file name in lowercase.
12. `assets/adhan.mp3`: the full Adhan recording bundled inside the app, so Test Adhan starts straight away.
12. `android/app/build.gradle`: the Android package id and version numbers.
14. `.github/workflows/build-android-apk.yml`: the automatic APK builder on GitHub.

### Backend files

1. `config.js`: paste your Supabase URL and anon public key here to turn on the backend.
2. `backend.js`: sign in, cloud backup and restore, announcements and extra Arabic lessons. It does nothing while `config.js` is empty.
3. `supabase/schema.sql`: the database tables and security rules for your Supabase project.

### Guides and tests

1. `README.md`: short overview.
2. `GUIDE.md`: the original guide for building the web app yourself.
3. `ANDROID_AND_BACKEND_GUIDE.md`: this guide.
4. `test/test.js`: automatic tests. Run them with `node test/test.js`.

The repo is still named `hifz-rafiq`, so the web address stays the same. If you want the repo to be called `mirqah`, you can rename it anytime in GitHub under Settings, then General, then Repository name. After a rename the web address becomes https://jhabeer.github.io/mirqah/.

## 2. Download and install the Android app

1. On your Samsung Galaxy S9 (or any Android phone), open https://github.com/jhabeer/hifz-rafiq/releases/tag/android-latest
2. Under Assets, tap `Mirqah-debug.apk` to download it.
3. Open the downloaded file. If Android says your browser or Files app is not allowed to install unknown apps, tap Settings, turn on Allow from this source, then go back.
4. Tap Install. If Google Play Protect asks, choose to install anyway. This is normal for an app installed outside the Play Store.
5. Open Mirqah from your home screen. The icon is the new indigo and gold Mirqah logo.
6. When asked, allow notifications so the Adhan alerts can appear, and allow the microphone when you first use Recite.

When you install a newer APK later, just open it and tap Update. Your progress stays on the phone.

### Adhan when the app is closed

In the Android app, Mirqah schedules Adhan alerts for the five daily prayers for the coming week, and refreshes them every time you open the app. They fire even when the app is closed or the screen is locked. On newer Android versions, if alerts arrive a little late, open Android Settings, then Apps, then Mirqah, and allow Alarms and reminders.

On Samsung phones, battery saving can stop background alerts. If an alert does not arrive, open Settings, then Apps, then Mirqah, then Battery, and choose Unrestricted.

The web version at the GitHub Pages link still plays the Adhan only while the page is open, as before.

## 3. Every GitHub edit builds a new APK

Whenever you change an app file on GitHub (for example editing `index.html` or `config.js` in the browser and pressing Commit changes), GitHub automatically runs Build Android APK. After a few minutes the new `Mirqah-debug.apk` replaces the old one on the android-latest release page.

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

## 5. Later: a signed Play Store release

The debug APK is perfect for installing on your own phones and testing. To publish on Google Play you need a signed release file (`.aab`).

1. Install Android Studio and Java on your PC, and open the `android` folder.
2. Create a signing key once and keep it safe. If you lose it you cannot update the app on Google Play. For example, in a terminal:

```
keytool -genkey -v -keystore mirqah-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias mirqah
```

3. Keep the key file outside the repo. Never commit it to GitHub.
4. In Android Studio choose Build, then Generate Signed Bundle or APK, choose Android App Bundle, select your key, choose release, and finish. The `.aab` file is saved under `android/app/release/`.
5. Create a Google Play developer account, create the Mirqah app, and upload the `.aab`.
6. Before each new Play upload, raise `versionCode` by 1 in `android/app/build.gradle`.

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

You never need this, because GitHub builds the APK for you. If you want to try:

1. Install Node.js 20 or newer, Java 21 and Android Studio.
2. In the repo folder run `npm install`, then `npm run build:web`, then `npx cap copy android`.
3. Run `cd android` and then `./gradlew assembleDebug`.
4. The APK is at `android/app/build/outputs/apk/debug/app-debug.apk`.
