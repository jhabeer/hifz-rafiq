# Mirqah: Build It Yourself Guide

## A beginner friendly guide to understanding, running, editing and growing your Quran memorisation app

Written for Jabir Abdulhamid

Live app: https://jhabeer.github.io/hifz-rafiq/

Code: https://github.com/jhabeer/hifz-rafiq

Android app (latest signed build, v1.1.2): https://github.com/jhabeer/hifz-rafiq/releases/download/android-latest/Mirqah.apk

# 1. What you have now

Mirqah is a web app, and the same code is also built into a real Android app. The web version is a website that behaves like an app. It runs in a browser on your iPhone, on an Android phone, or on your PC. You can also add it to the home screen so it opens like a normal app.

It is built with three simple languages:

1. HTML describes what is on the screen: headings, buttons, lists and text.
2. CSS describes how it looks: colours, sizes, spacing and fonts.
3. JavaScript makes it do things: load surahs, play audio, hide words, listen to recitation and save progress.

The web app has no build step. The files you see in the repository are exactly the files the browser uses. That makes it a friendly first project, because you can change a line, refresh the page, and see the result straight away.

This guide takes you through six things:

1. Installing the tools you need.
2. Getting a copy of your app on your PC.
3. Understanding how the files fit together.
4. Running the app on your own computer.
5. Understanding how each feature works.
6. Changing the app, publishing the change, and understanding the Android app.
7. The Android app as it is today in Mirqah v1.1.2: permanent signing, the native Adhan, the True North Qibla compass and GPS, and Arabic spacing.

This guide describes Mirqah v1.1.2 (Android versionCode 4).

# 2. Install your tools

You need three free tools on your PC.

## 2.1 Visual Studio Code

VS Code is a code editor. It colours your code, points out mistakes, and has a built in terminal for typing commands.

1. Go to https://code.visualstudio.com and download the installer for your operating system.
2. Run the installer and accept the default options.
3. Open VS Code. You will see an Explorer panel on the left where your files appear.

## 2.2 Git

Git is the tool that tracks changes to your code and moves code between your PC and GitHub.

1. Go to https://git-scm.com/downloads and download Git.
2. Install it with the default options.
3. Open a terminal (in VS Code, use the menu Terminal, then New Terminal) and type:

git --version

If you see a version number, Git is installed. Then tell Git who you are, so your commits carry your name:

git config --global user.name "Jabir Abdulhamid"

git config --global user.email "jabdulnews@gmail.com"

## 2.3 A browser

Use Google Chrome for development. It has good developer tools and it supports the voice feature used by the Recite tab. Chrome can be downloaded from https://www.google.com/chrome/

## 2.4 Node.js (optional)

Node.js lets you run the small test file that checks the app logic. Download the LTS version from https://nodejs.org if you want to run the tests. It is not needed to use or edit the app.

# 3. Get a copy of your app

Getting a copy of a GitHub repository onto your computer is called cloning.

1. Create a folder for your projects, for example Documents.
2. In the VS Code terminal, go into that folder:

cd Documents

3. Clone your repository:

git clone https://github.com/jhabeer/hifz-rafiq.git

4. Open it in VS Code:

cd hifz-rafiq

code .

You will now see these files in the Explorer:

1. index.html
2. style.css
3. app.js
4. lib.js
5. surahs.js
6. sw.js
7. manifest.webmanifest
8. README.md
9. GUIDE.md
10. icons (a folder with the app icons)
11. test (a folder with the test file)
12. prayer.js, arabic.js, tajweed.js (prayer times, the kids Arabic tutor, and Tajweed rules)
13. native.js (connects the Android app to the native Adhan, compass and GPS features)
14. backend.js, config.js and supabase (optional cloud account and backup)
15. assets (the four full Adhan recordings)
16. android (the Android app project)
17. ANDROID_AND_BACKEND_GUIDE.md (the Android app and backend owner guide)

# 4. How the files fit together

Think of the app as a small team where each file has one job.

1. **index.html** is the skeleton. It contains every screen and button: Today, Memorise, Recite, Revise, Prayer, Arabic, About, and the Study sheet that pops up when you study an ayah. Each important element has an id, such as id="recMic" for the Start reciting button. JavaScript finds elements by these ids.
2. **style.css** is the look. At the top it defines colour variables like --indigo (deep midnight indigo) and --gold. Changing one of those values changes that colour everywhere it is used.
3. **app.js** is the brain. It handles the tabs, loads surahs, plays audio, hides words, runs the microphone check, draws the Today and Revise screens, and saves progress.
4. **lib.js** is the logic library. It contains the pure rules: cleaning Arabic text (normalise), splitting an ayah into words, matching recited words to the ayah (align and score), and the revision schedule and streak. It is kept separate so it can be tested on its own.
5. **surahs.js** is the list of all 114 surahs. For each one it stores the number, the Arabic name, the English name, the meaning, the number of ayahs, and the global number of its first ayah (used for audio).
6. **sw.js** is the service worker. It is a small script that runs in the background of the browser and keeps a copy of the app files, so the app can open even without internet after the first visit.
7. **manifest.webmanifest** tells the phone the app name, colours and icons when the app is installed on the home screen.
8. **icons** holds the app icons in different sizes.
9. **test/test.js** checks the logic in lib.js and prints which tests passed.

The chain is simple. The browser opens index.html. index.html loads style.css and the script files surahs.js, lib.js and app.js. app.js then fills the screens with content and reacts to taps. Inside the Android app, native.js also talks to the native Android code for the Adhan, the Qibla compass and GPS.

In index.html, near the bottom, you can see the three script lines:

<script src="surahs.js"><\/script>

<script src="lib.js"><\/script>

<script src="app.js"><\/script>

The order matters. app.js uses the list from surahs.js and the functions from lib.js, so those two must load first.

# 5. Run the app on your computer

You could double click index.html, but the service worker and some browser features only work when the page is served by a small web server. So run a tiny local server instead. You have two easy choices.

## Option A: the Live Server extension in VS Code

1. In VS Code, open the Extensions panel on the left.
2. Search for Live Server and install it.
3. Right click index.html in the Explorer and choose Open with Live Server.
4. Chrome opens the app at an address like http://127.0.0.1:5500/

## Option B: Python

If Python is installed on your PC, open a terminal in the `hifz-rafiq` folder and type:

python -m http.server 8080

Then open http://localhost:8080 in Chrome.

## Using the phone view on your PC

In Chrome, press F12 to open the developer tools, then press Ctrl+Shift+M to switch to the device view. Choose a phone from the list at the top. This shows the app at phone size while you work.

## The developer console

In the developer tools, the Console tab shows errors in red. If something stops working after a change, the console usually tells you which file and line caused it.

## Open it on your phone

Because your PC and phone are on the same WiFi, you can open the local server on your phone:

1. On your PC, find its local IP address. On Windows, type ipconfig in the terminal and look for IPv4 Address, for example 192.168.1.20.
2. On your iPhone, open Safari and type http://192.168.1.20:8080 (use your own address).

Keep in mind that Safari on iPhone does not support the voice feature the same way Chrome on Android does. More on that in section 6.4.

# 6. How each feature works

This section explains the ideas in simple terms, with the key lines of code. You do not need to memorise any code. Just follow the story.

## 6.1 Loading surahs from alquran.cloud

The Quran text is not stored inside the app. The app asks an online service called alquran.cloud for it. The address for one surah looks like this:

https://api.alquran.cloud/v1/surah/1/editions/quran-uthmani,en.sahih

Change the 1 to any number from 1 to 114 to get that surah. The part quran-uthmani asks for the Arabic text in the Uthmani script, and en.sahih asks for the Saheeh International English translation.

In app.js, the function getSurah does the work, in this order:

1. If the surah is already in memory, use it.
2. If the surah was saved earlier in localStorage (the browser's small storage space on the device), use that saved copy.
3. Otherwise, fetch it from alquran.cloud, save it in localStorage under a name like hr.s.1, and use it.

That is why a surah opens instantly the second time and works offline once it has been loaded. The About tab also has a button that saves all 114 surahs at once.

localStorage can only store text, so objects are turned into text with JSON.stringify when saving and turned back with JSON.parse when reading.

One small detail: the service puts the Bismillah at the start of ayah 1 for most surahs. The function stripBismillah in lib.js removes it, and the app shows the Bismillah once as a heading above the surah instead.

## 6.2 Listen: ayah audio

Every ayah in the Quran has a global number from 1 to 6236. Al Fatiha is 1 to 7, and An Nas ends at 6236. surahs.js stores where each surah starts, so the app can work out the global number of any surah and ayah:

function globalNo(s, a) { return surahOf(s).s + a - 1; }

The audio for one ayah is then a file like:

https://cdn.islamic.network/quran/audio/128/ar.alafasy/2.mp3

(This one is the second ayah of the whole Quran, which is Al Fatiha ayah 2.)

The app uses one audio player. When you press Play range, it builds a list of ayahs, repeating each one as many times as you chose, and plays them one after another. When one file ends, the browser fires an ended event and the app plays the next item in the list. The ayah that is playing gets a gold outline so you can follow along.

## 6.3 Memorise: hiding words

In the Study sheet, the app splits an ayah into words with the words function in lib.js. Then it decides which words to hide based on the level you picked: 25%, 50% or 100%.

Each hidden word gets a CSS class called hid. In style.css that class makes the letters transparent and puts a light box with a gold line under the word. When you tap a hidden word, the app removes the class, and the word appears again.

The hidden words are chosen in a shuffled order, but the shuffle is seeded, which means the same ayah at the same level hides the same words each time. The Shuffle button changes the seed so different words are hidden.

## 6.4 Recite: speech recognition and word matching

This is the most interesting part. It has three stages.

**Stage 1: listen.** The browser has a built in speech recognition tool. In app.js the app sets it up like this:

var SR = window.SpeechRecognition || window.webkitSpeechRecognition;

rec = new SR();

rec.lang = "ar-SA";

The line lang = "ar-SA" asks it to listen for Arabic. When it finishes, it returns the words it heard as text.

**Stage 2: clean both texts.** The Quran text has vowel marks and special symbols, and the recogniser may write letters slightly differently. So both texts are cleaned by normalise in lib.js:

1. Remove vowel marks (tashkeel) and Quranic symbols.
2. Remove the stretching character called tatweel.
3. Turn all forms of alif into one plain alif.
4. Turn ta marbuta into ha.
5. Turn alif maqsura into ya.

After cleaning, ٱلْحَمْدُ and الحمد both become الحمد, so they can be compared fairly.

**Stage 3: match the words.** The align function compares the list of expected words with the list of heard words, in order. It uses a method called edit distance to find the best match, the same family of ideas used by spell checkers. For each expected word it decides:

1. Correct: the heard word is the same or very close (at least 75% similar).
2. Wrong: a different word was heard in that place.
3. Missed: the word was not heard at all.

The app then colours each word green or red and works out the score as the number of correct words divided by the total number of words.

You can test this logic without a browser:

node test/test.js

It should print 44 tests passed.

**Limits to know.** Speech recognition in the browser works best in Chrome on Android and needs internet. Firefox and Safari on iPhone do not support it reliably, so the app shows a friendly message and offers a self check instead. It is also a general Arabic recogniser, not one trained on Quran recitation, so it can make mistakes.

## 6.5 Revise: spaced repetition in localStorage

Spaced repetition means reviewing something just before you are likely to forget it, with longer gaps each time you remember it.

In lib.js the gaps are:

var INTERVALS = [1, 3, 7, 14, 30];

Here is what happens:

1. When you mark an ayah as memorised, it is due for revision tomorrow (1 day).
2. Each time you revise it and tap I remembered, it moves to the next gap: 3 days, then 7, 14, and then 30 days.
3. If you tap I forgot, it goes back to the start and is due again tomorrow.

All progress is saved in localStorage under the name hifzrafiq.v1. The saved data includes:

1. settings: your daily target and repeat count.
2. plan: the surah and ayah where your plan starts.
3. memorised: each memorised ayah, with the date you added it, its stage, its due date and how many times you revised it.
4. days: the list of days you studied, used to count your streak.

The Today screen uses this data. It picks the next ayahs in your plan that you have not memorised yet, up to your daily target, and counts how many memorised ayahs are due today.

The streak counts how many days in a row you studied. If you have not studied yet today, it still counts up to yesterday, so your streak does not break during the day.

Because progress lives only in the browser, clearing browser data would erase it. That is why the About tab can export progress to a file and import it again.

## 6.6 Offline use and installing

The service worker sw.js saves the app files the first time the app is opened. On later visits it serves the saved copies, so the app opens quickly and works offline. Surah text that was already loaded is saved in localStorage, so it is available offline too. Audio and voice checking still need internet.

The manifest tells the phone how to show the app when it is installed: the name Mirqah, the indigo theme colour and the icons.

To install on Android, open the app in Chrome, open the menu and choose Add to Home screen or Install app. The About tab also shows an Install button when the browser allows it. On iPhone, open the app in Safari, tap Share, then Add to Home Screen.

# 7. Make a small change and publish it

This is the everyday workflow: edit, check locally, save to Git, send to GitHub, and the live site updates.

## 7.1 Edit

Open style.css in VS Code and find this line near the top:

--gold:#D4A24C;

Change the colour, for example to a brighter gold:

--gold:#E2B766;

Save the file with Ctrl+S and refresh the browser. You will see the new colour.

## 7.2 See what changed

In the terminal, type:

git status

Git lists the files you changed. To see the exact lines:

git diff

## 7.3 Save the change in Git

git add .

git commit -m "Make the gold colour brighter"

A commit is a saved snapshot with a short message describing what you did.

## 7.4 Send it to GitHub

git push

The first time you push from your PC, a browser window may open asking you to sign in to GitHub. Sign in with your account jhabeer and allow access.

## 7.5 Wait for the live site

GitHub Pages rebuilds the site after each push, usually within a minute or two. Then refresh https://jhabeer.github.io/hifz-rafiq/

One thing to know: because the service worker keeps a saved copy, your phone may show the old version for a little while. Close the app fully and open it again, or refresh twice. If you changed sw.js itself, you can also rename the cache version at the top of sw.js, for example from `mirqah-v8` to `mirqah-v9`, so old saved files are cleared.

## 7.6 If something breaks

1. Open the Console in the developer tools and read the red error.
2. Undo your last change, or use git checkout to go back to the last commit of one file:

git checkout -- style.css

3. If a bad change was already pushed, you can look at older versions on GitHub under the Commits list and restore a file from there.

# 8. Practice exercises

Try these one at a time. Check each one locally before pushing.

## Exercise 1: change the background colour

In style.css, find:

--cream:#f8f4e8;

Change it to a soft light green, for example:

--cream:#f1f7f2;

## Exercise 2: change the main green

In style.css, find:

--g8:#0b3d2e;

Pick a new deep colour you like. A colour picker website can give you the code. The top bar and the main buttons will change.

## Exercise 3: add a new daily target option

Right now the daily target goes from 1 to 30 ayahs. In app.js, find:

fillNumbers($("dailyTarget"), 1, 30, target);

Change 30 to 40:

fillNumbers($("dailyTarget"), 1, 40, target);

Open the Today tab and check that the list now goes up to 40.

## Exercise 4: repeat an ayah more times

In app.js, find:

fillNumbers($("repeatSel"), 1, 10, state.settings.repeat);

Change 10 to 20, so a learner can repeat one ayah up to 20 times.

## Exercise 5: change the revision gaps

In lib.js, find:

var INTERVALS = [1, 3, 7, 14, 30];

Try a slower schedule:

var INTERVALS = [1, 2, 5, 10, 21, 45];

Then run node test/test.js. One test checks the old schedule, so it will fail. Read the test in test/test.js, update the expected numbers to match your new schedule, and run it again until it passes. This is a good way to learn how tests protect your app.

## Exercise 6: change the welcome wording

In index.html, find the heading:

<h2 id="h-today">Today</h2>

Change the word Today to something like Today's plan, then refresh.

## Exercise 7: add a tap sound or a new About line

In index.html, inside the About card, add a short sentence about why you built Mirqah. This practises editing HTML text.

# 9. How Mirqah became a real Android app

The web app is installable on its own, and Mirqah is now also a real Android app that you install from an APK file. It was built with Path A below, so this section explains how that works and what the other path would look like.

## Path A: wrap the web app with Capacitor (the path Mirqah uses)

Capacitor takes your existing web app and puts it inside a native Android shell. Your HTML, CSS and JavaScript stay almost the same. Mirqah already has this set up in the android folder, so you do not need to run these commands again. They are here so you understand how the Android app was made.

1. Install Node.js if you have not already.
2. In the project folder, run:

npm install @capacitor/core @capacitor/cli @capacitor/android

npx cap init "Mirqah" com.hifzrafiq.app --web-dir .

npx cap add android

npx cap sync

3. Open the Android project in Android Studio:

npx cap open android

4. In Android Studio, build the app and run it on an emulator or a connected phone.

Things to keep in mind:

1. Android Studio and its emulator use a fair amount of memory. With 8 GB of RAM, close other programs, and prefer testing on a real Android phone connected by USB.
2. Voice checking uses the browser speech recognition, which may not be available inside the Android shell. You may need a native speech plugin, or use the on device model in the next section.
3. Keep the web files working on their own, so the website and the Android app share the same code.

## Path B: rebuild in Flutter

Flutter is a framework for building native apps for Android and iPhone from one codebase, written in a language called Dart. It gives smoother native screens but means rewriting the app. Your current app is still useful, because it shows exactly which screens and features you need. You could reuse the same logic: the surah list, the audio numbering, the text cleaning rules and the revision schedule.

## Better recitation checking on the device

The current voice check depends on the browser. A stronger option is an on device speech model trained on Quran recitation, such as tarteel-ai/whisper-base-ar-quran. It turns recitation audio into Arabic text, and then your existing matching logic in lib.js can compare that text with the ayah.

Possible ways to use it:

1. Convert the model to a format that runs in the browser or on the phone, so it works offline and keeps audio on the device.
2. Run it on a small server that receives the audio and returns the text. This is easier to start with, but it needs hosting and internet.

Start with the browser version you have, improve the screens and the learning flow, and move to on device checking when you are ready.

## Ideas to grow the app

1. Add a progress page that shows how many ayahs you have memorised in each juz.
2. Add reminders to revise at a set time each day.
3. Add more reciters for the audio.
4. Let the learner choose to start from the end of the Quran, as many hifz students do.
5. Add a teacher or parent view that shows a learner's progress.

# 10. A simple learning path

1. Week 1: install the tools, run the app locally, and do exercises 1 to 3.
2. Week 2: read index.html and style.css from top to bottom, and change the layout a little.
3. Week 3: read app.js section by section, using the comments as a map, and do exercises 4 to 6.
4. Week 4: read lib.js and the tests, then change the revision schedule.
5. After that: install the Android app, read section 11, and explore the native Android code in the android folder.

Small steps and frequent checks work best. Change one thing, refresh, and make sure it still works before moving on. You can do this.

# 11. The Android app in Mirqah v1.1.2

This section explains what the Android app does today and where each part lives, so you can understand it and change it safely.

## 11.1 Download and install the signed Android app

1. On your phone, open the direct download link: https://github.com/jhabeer/hifz-rafiq/releases/download/android-latest/Mirqah.apk
2. Or open the release page https://github.com/jhabeer/hifz-rafiq/releases/tag/android-latest and tap `Mirqah.apk` under Assets.
3. Open the downloaded file. If Android says your browser or Files app is not allowed to install unknown apps, tap Settings, turn on Allow from this source, then go back.
4. Tap Install, or tap Update if Mirqah is already installed. Your progress stays on the phone.
5. When asked, allow notifications, location and the microphone when you use the features that need them.

On your Samsung Galaxy A54 with One UI:

1. If the install does not start, open Settings, then Security and privacy, then Auto Blocker, and turn Auto Blocker off while you install the APK. Auto Blocker blocks apps installed from outside the Play Store.
2. If Google Play Protect shows a warning, tap More details, then Install anyway. This is normal for an app installed outside the Play Store.
3. If an older copy of Mirqah is still on the phone, check Settings, then Apps, and Secure Folder if you use it.

## 11.2 Permanent release signing

Every Android app is signed with a certificate, which works like a digital stamp. Android only lets a new version install over an existing app when both versions carry the same stamp and the new version number is higher.

Early builds were debug builds. The build computer made a new random debug key every time, so Android refused to install an update over the old app. Since v1.1.1, Mirqah is built as a release app and signed with one permanent RSA 2048 bit key. That is why v1.1.2 installs straight over v1.1.1, and every future build will install straight over the app already on your phone.

How it works:

1. The permanent key is a PKCS12 keystore file. It is never stored in the repository. A copy is kept safely outside GitHub, and `.gitignore` blocks keystore files such as `*.p12`, `*.jks` and `*.keystore` from being committed.
2. GitHub holds four encrypted repository secrets: `MIRQAH_KEYSTORE_BASE64` (the keystore file turned into text), `MIRQAH_KEYSTORE_PASSWORD`, `MIRQAH_KEY_ALIAS` and `MIRQAH_KEY_PASSWORD`.
3. During a build, `.github/workflows/build-android-apk.yml` decodes the keystore into a temporary file, and `android/app/build.gradle` signs the release APK with it using signature schemes v1, v2 and v3.
4. The temporary keystore file is deleted at the end of the build.

Never write the keystore passwords, the alias or the keystore text into any file in the repository or into any guide. If the permanent key were ever lost, future updates could no longer install over the installed app, so keep the backup safe.

Version numbers live in `android/app/build.gradle`. In v1.1.2 they are `versionCode 4` and `versionName "1.1.2"`. Before each new release, raise `versionCode` by 1 and update `versionName`.

## 11.3 Native full background Adhan

In the Android app, the Adhan is played by native Android code, so the whole recording plays even when the app is closed or the screen is locked.

The four bundled voices work offline:

1. Makkah, about 3 minutes 25 seconds.
2. Madinah, about 3 minutes 10 seconds.
3. Mishary Rashid Alafasy, about 2 minutes 34 seconds.
4. Dedicated Fajr Adhan, about 3 minutes 43 seconds. It plays at Fajr while Use dedicated Fajr Adhan is turned on.

How the parts work together:

1. `native.js` works out the coming prayer times and sends them to the native plugin `MirqahAdhanPlugin.java`, which passes them to `AdhanScheduler.java`. The scheduler saves them and sets exact alarms with Android AlarmManager.
2. At prayer time, `AdhanAlarmReceiver.java` starts `AdhanService.java`.
3. `AdhanService.java` is a foreground service for media playback. It shows an ongoing notification with a Stop Adhan button that is visible on the lock screen, plays the full MP3, and stops by itself when the recording ends.
4. `AdhanStopReceiver.java` handles the Stop Adhan button.
5. `AdhanBootReceiver.java` sets the alarms again after the phone restarts, after the app is updated, and when the time zone or clock changes.
6. In the Prayer tab, Test lock screen Adhan (5s) schedules a test five seconds ahead, so you can lock the screen and hear the full Adhan.

The Java files are in `android/app/src/main/java/com/jabir/mirqah/`. The service and receivers are declared in `android/app/src/main/AndroidManifest.xml`.

To swap a Muezzin recording, keep the same file name and replace the file in both places:

1. `assets/adhan_makkah.mp3`, `assets/adhan_madinah.mp3`, `assets/adhan_mishary.mp3` and `assets/adhan_fajr.mp3`, used by the web app and copied into the Android app by `npm run build:web`.
2. `android/app/src/main/res/raw/adhan_makkah.mp3`, `android/app/src/main/res/raw/adhan_madinah.mp3`, `android/app/src/main/res/raw/adhan_mishary.mp3` and `android/app/src/main/res/raw/adhan_fajr.mp3`, played by the native Adhan service.

Android resource names in `res/raw` must be lowercase letters, numbers and underscores only, and must end in `.mp3`.

To add a new Muezzin voice:

1. Add the MP3 to `assets/` and to `android/app/src/main/res/raw/` with the same new lowercase name, for example `adhan_newvoice.mp3`.
2. Add the name to the allowed list in `sanitizeSound` and a display name in `voiceLabel` in `AdhanService.java`.
3. Add the name to `VALID_VOICES` in `native.js` and to `ADHAN_FILES` in `app.js`.
4. Add an option for it in the Adhan voice list (`id="adhanVoice"`) in `index.html`.
5. Run `node test/test.js`, then commit and push.

## 11.4 Native True North Qibla compass and GPS

The Qibla card in the Prayer tab shows the Qibla bearing from True North, the distance to Makkah, your phone heading, and a live compass accuracy badge.

Inside the Android app, the compass and GPS come from `MirqahCompassPlugin.java` in `android/app/src/main/java/com/jabir/mirqah/`. It is registered in `MainActivity.java`, and `native.js` connects it to the Qibla card in `app.js`.

How the compass stays accurate:

1. It uses the phone rotation vector sensor (`TYPE_ROTATION_VECTOR`), which combines the hardware sensors. If the phone has no rotation vector sensor, it falls back to the accelerometer and the magnetometer together.
2. It corrects the reading from magnetic north to True North with Android `GeomagneticField`, using your latitude, longitude and the current date. The Qibla bearing is also measured from True North, so the two match.
3. It adjusts for the screen rotation, so the heading stays right if the phone is turned sideways.
4. It smooths the heading with a circular filter, so the needle moves steadily and does not jump when the heading passes between 359 and 0 degrees. The smoothing strength is `SMOOTH_ALPHA`, and updates are sent about 25 times a second.
5. It reports the sensor accuracy. The badge shows High accuracy, Medium accuracy, Low accuracy with a calibrate hint, or Needs calibration. When accuracy is low, it asks you to move the phone in a figure 8 away from magnets or metal cases. If the phone is tilted more than 60 degrees, it asks you to hold the phone flat.

How GPS location works:

1. Use my phone location and Update GPS location both call `getCurrentLocation` in `MirqahCompassPlugin.java` inside the Android app.
2. It asks for location permission if needed, and tells you clearly if Location is turned off on the phone.
3. It asks Android `LocationManager` for a fresh fix, preferring the fused provider on Android 12 and newer, then GPS, then network location.
4. If no fresh fix arrives within 12 seconds, it uses the most recent saved fix and marks it as a last GPS fix. If there is none, it asks you to step near a window or outdoors and try again.
5. The new coordinates update the prayer times, the Qibla bearing and the True North correction, and the card shows the accuracy in metres.
6. In a normal browser, the same buttons use the browser location instead.

For Salah, hold the phone flat, keep it away from magnets, metal and chargers, calibrate with a figure 8 when the badge asks, and use a fresh GPS location.

## 11.5 Arabic typography and spacing rules

Arabic letters in the Amiri Quran font have tall marks above and deep strokes below, such as the tails of Meem, Yaa, Jeem, Haa, Khaa, Ayn and Ghayn. If a line is too short, these strokes can overlap the English label under the letter. In v1.1.2 the spacing was widened everywhere Arabic appears. The rules are in `style.css`:

1. `.arabic` uses `line-height:2.3` for Quran text.
2. `.ar-tile .ar-ch` (alphabet tiles) uses `display:block`, `line-height:2.1`, `min-height:58px` and `padding:2px 0 10px`, and `.ar-tile .ar-nm` puts the English name below with `margin-top:2px`.
3. `.form-box .fb-ar` (letter forms) uses `line-height:2.1` with `padding:2px 0 8px`.
4. `.vowel-big` (vowel cards) uses `line-height:2.1` with `padding:6px 0`.
5. `.join-parts` and `.join-word` (joining words) use `line-height:2.0`.
6. `.quiz-arabic` (quiz prompts) uses `line-height:2.0` with `padding:8px 0 12px`.
7. `.bismillah` and `button.bismillah` use `line-height:2.0`.
8. `.heard` (what the microphone heard in Recite) uses `line-height:1.9`.
9. `.tj-note-ar` (Tajweed notes) uses `line-height:1.9`.

When you add a new Arabic card or tab:

1. Use the Amiri Quran font stack, as the rules above do.
2. Give the Arabic element `display:block`, a `line-height` of about 2.0 or more, and some padding below it.
3. Never set a fixed height with overflow hidden on an Arabic element, because that cuts off tall marks and descenders.
4. Check the new screen on your phone with deep letters such as Meem, Yaa, Jeem, Haa and Ayn.
5. Run `node test/test.js`. One test checks that the alphabet tiles keep their descender spacing.

## 11.6 Tests and the automatic build

1. Run the tests with `node test/test.js`. All 44 tests should pass.
2. `npm run build:web` copies the web files and the `assets` folder into `www`.
3. `npx cap copy android` copies `www` into the Android project.
4. GitHub Actions then builds the signed release APK with `./gradlew assembleRelease`.
5. The workflow checks the APK with `apksigner verify`, which confirms the signature, and with `aapt2 dump badging`, which shows the package name, `versionCode` and `versionName`. It also checks that the app is not marked debuggable.
6. The signed `Mirqah.apk` is published on the `android-latest` release.

The workflow only runs when app files change, such as HTML, CSS, JavaScript, assets, the android folder or the workflow file. Editing only the guide files (`.md`) does not start a new build.

To build on your own computer, follow the same steps, then run `cd android` and `./gradlew assembleRelease`. The APK is at `android/app/build/outputs/apk/release/app-release.apk`. It is signed only if the keystore is available through `MIRQAH_KEYSTORE_PATH`, `MIRQAH_KEYSTORE_PASSWORD`, `MIRQAH_KEY_ALIAS` and `MIRQAH_KEY_PASSWORD`. Without it, the release APK is not signed and will not install, so for everyday use simply download the signed `Mirqah.apk` that GitHub builds.
