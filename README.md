# My Money

A simple phone app for expenses, income, lending and borrowing, with reports and charts.
All data stays on the phone. There is no login and no server.

## Try it on the PC

    node serve.mjs

Open http://localhost:8123. Data you enter here stays in this PC's browser and does not go to the phone.

## Put it on the phone (free, with GitHub Pages)

1. On github.com, create a new **public** repository, for example `money-tracker`.
   Only the app code goes there, never your money data.
2. Choose **uploading an existing file**, drag in all the files from this folder, and commit.
3. Open **Settings > Pages**, set the branch to `main` and the folder to `/ (root)`, and save.
4. After a minute or two, open `https://YOUR-USERNAME.github.io/money-tracker/` on the phone.
5. Android (Chrome): menu > **Add to Home screen** > **Install**.
   iPhone (Safari): Share > **Add to Home Screen**.

Start entering data only after installing. On iPhone, the installed app and Safari keep separate data.

## Fast entry

- **+** or a category on Home opens the add form. **Save + next** keeps it open with the same date, to add several missed entries in a row.
- Hold the app icon for **Add expense**, **Add income**, **I lent** and **I borrowed** (Android).
- **Widget:** comes with the Android app below.

## Android app

`android/` puts the same app in an Android app (Android 11 or newer). It works without internet and has no internet permission.
It also never asks for SMS, notification or accessibility access: Play Protect blocks downloaded apps that do, and bank apps may refuse to run beside them.

- **Get it:** in the web app on the phone, Settings > Android app. It installs over the older widget app.
- **Move the data:** Settings > Android app > **Move my data**, then choose My Money. The web app keeps its own copy, so remove it when all is well.
- **Widget:** tap Food, type the amount, save. The entry is in My Money the next time it opens, with nothing more to tap.
  The last button shows what you spent today (Settings can hide it).
- **Auto backup:** copies in Download > My Money after every change, and Android's own Google backup if it is on in the phone settings.
- **Daily reminder** and **App lock** (fingerprint or phone PIN) are in Settings, both off at first.
- **New version:** Settings > Look for a new version. Install it over the old one and the data stays.

Build it with `node android/build.mjs` after every change to the app files, and raise `versionCode` first.
Keep `android/signing` safe and never upload it: updates need the same key.

## Forecast

Counts monthly payments and income on their dates, everyday spending as a daily average (after 7 days of entries), and rent
or bills once a month. Money people owe you is not counted, because it may come late.

## Monthly payments

Home > Monthly payments: add a chitty, SIP, EMI or rent once. **Add by itself** adds a fixed amount on its date.
**Ask me first** lets you check the amount each month. A web app cannot run while closed, so due payments are
added, with their correct dates, the next time you open it.

With **Payments left** filled in, an EMI or chitty shows how far it is, like "3 of 20 paid, till Aug 2028". Payments made before
this app go in **Paid before this app**. On the first days of a month, Home shows a summary of the month before.

## Keeping it correct

- Home > **Does this match?** compares the app with your real money and records the difference.
- Settings > **Spending limit** shows on Home how much is left for the month.
- Lent and borrowed entries can have a **Return by** date. Home shows it from 3 days before.
- **Old loan** switch: for loans from before you started the app. The person owes you, but your balance does not change.
- Tap **+ New** beside the categories to make your own.

## Savings

Chitty, SIP, fixed deposit and gold are **savings**. They lower the balance but are not counted as spending.
When the money comes back, add the full amount as **From savings**. It is not counted as income.

Home > Savings shows the total of each one. **+ New savings** makes your own, like "Axis SIP". For each you can set:

- **Saved before this app**: counted in savings, the balance stays the same.
- **Worth today**: for SIP or gold, type the value your fund app shows. Later payments are added on top, and the profit or loss is shown.
- **Goal**: shows how much is left to save.

## Share for AI

Reports > **Share for AI** makes one text with a question, totals, savings, monthly payments, loans and entries, and opens the share list.
Names of people can be switched off, and notes are off at first. The app itself sends nothing: the data goes only to the app you choose.

## Backup

**Auto backup** (Settings, needs a current Chrome): choose a folder once, then a copy is written there after every change.
It keeps one file for each day of the week and one for each month. Nothing is written when the app is empty or its data is damaged.
These copies are on the same phone, so also send one to Google Drive about once a month:

Settings > **Back up now** makes a file with everything in it. Save it to Drive or send it to yourself.
The file is not encrypted, so keep it private. Never upload it to the GitHub repository.
Settings > **Restore from a file** brings it back, also on a new phone.

## Files

| File | What it does |
|---|---|
| `logic.js` | Money rules: balance, people, monthly payments, forecast, periods, backup |
| `app.js` | Screens and buttons |
| `charts.js` | Charts and tooltips |
| `style.css` | Look, dark mode, print layout |
| `sw.js` | Makes the app open without internet. If you add a new file, list it here |
| `android/` | The Android app: widget, backup, reminder and lock around the same app files |
| `logic.test.mjs` | Tests for the money rules. Run `node --test` |

**After changing any file, raise the number in `CACHE` at the top of `sw.js`** (for example `v4` to `v5`) before uploading.
Phones then fetch the new version and Home shows **Update now**. Without this, phones keep the old version.
