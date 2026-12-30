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
- **Widget (Android):** Settings > Home screen widget. A tiny extra app with no permissions. Tap Food, type the amount, save: My Money
  does not open. Amounts used before are one tap. Lent and borrowed need a person, so they open the app.
  The widget cannot write into My Money while it is closed, so new entries wait ("3 new") until you tap **Open** on the widget.
  They travel in the link after `#in=`. That part is never sent to a website, but Chrome may keep the link in its history on the phone (and in your Google account if history sync is on).
  Uninstalling the widget app deletes entries that were not brought in yet.

## Forecast

Counts monthly payments and income on their dates, everyday spending as a daily average (after 7 days of entries), and rent
or bills once a month. Money people owe you is not counted, because it may come late.

## Monthly payments

Home > Monthly payments: add a chitty, SIP, EMI or rent once. **Add by itself** adds a fixed amount on its date.
**Ask me first** lets you check the amount each month. A web app cannot run while closed, so due payments are
added, with their correct dates, the next time you open it.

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
| `widget/` | The Android widget. Build with `node widget/build.mjs`. Keep `widget/signing` safe and never upload it: updates need the same key |
| `logic.test.mjs` | Tests for the money rules. Run `node --test` |

**After changing any file, raise the number in `CACHE` at the top of `sw.js`** (for example `v4` to `v5`) before uploading.
Phones then fetch the new version and Home shows **Update now**. Without this, phones keep the old version.
