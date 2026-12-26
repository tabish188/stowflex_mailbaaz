# StowFlex MailBaaz
**Your Campaigns. Your Reach. Your Control.**

Multi-user email campaign manager. Frontend on GitHub Pages, backend on Google Apps Script, database in Google Sheets, sending through one central Gmail / Google Workspace account. No paid services.

```
stowflex_mailbaaz/
├── backend/                 → paste into Google Apps Script
│   ├── appsscript.json      (manifest: scopes, timezone, web app access)
│   ├── Db.gs                (Sheets database layer, settings, activity log)
│   ├── Auth.gs              (login, password hashing, sessions, users)
│   ├── Api.gs               (API router + campaigns, contacts, templates, reports…)
│   ├── Sending.gs           (manual batch sending, quota, locking, unsubscribe)
│   ├── Sync.gs              (reply + bounce sync from the central mailbox)
│   └── Setup.gs             (Sheet menu: setup database, create admin)
├── index.html               (login)  ← served by GitHub Pages from the repo root
├── app.html                 (the application)
├── assets/                  css, js (config.js holds your API URL), img
└── sample-contacts.csv
```

---

## Local Mode (try it on your PC - no Google setup)

Download this repo and double-click **`index.html`**.
While `API_URL` in `config.js` is not set, MailBaaz runs in **Local Mode**: the same backend code runs inside your browser, data is stored in that browser only, quota is simulated, and **no emails are actually sent** (see “View simulated outbox”). Login: `admin` / `Admin1234`. Use “Reset local data” in the yellow bar to start fresh.
As soon as you paste your Apps Script `/exec` URL into `config.js`, the app switches to the real backend.

`assets/js/local-backend.js` is generated from `backend/*.gs`. If you change the backend, local mode keeps the old copy unless it's regenerated.

---

## Updating the backend (after any change to the .gs files)

1. Open the Apps Script project, select all code in `Code.gs` and paste the new `backend/Code_ALL_IN_ONE.gs`. Save.
2. **Deploy > Manage deployments > Edit (pencil) > Version: New version > Deploy.** The Web App URL stays the same.

## Writing emails

- **Simple editor:** build the email from blocks (Logo, Heading, Text, Button, Image, Divider, Spacer, Footer text). Use `**word**` for bold.
- **HTML code:** paste your own HTML if you prefer.
- **Merge fields:** `{{first_name}}`, `{{name}}`, `{{company}}`, `{{email}}`, `{{phone}}`, any extra CSV column, and `{{unsubscribe_url}}`. Add a fallback with `|`, e.g. `Hi {{first_name|there}}` sends "Hi there" when a contact has no name.
- **UTM tracking:** button, logo and image links get `utm_source`, `utm_medium`, `utm_campaign` (from the campaign name) and `utm_content` (from the button text). Change them under "UTM tracking and colours".
- **Logo:** `assets/img/stowflex-logo.png`. Emails load it from your GitHub Pages URL, so it shows once the site is live.
- The preview uses your first uploaded contact, or a sample contact (Ravi Sharma, ABC Logistics) if none is uploaded yet.

## Adding contacts

- **Upload file:** CSV, XLSX or XLS, up to 50,000 rows per file (upload more files for more).
- **Type / paste:** up to 100 lines at a time, one contact per line: `email` or `email, name, company, phone`.

---

## Part A - Backend (Google Apps Script) · ~15 minutes

Do this while signed in to the **central sending account** (e.g. `marketing@stownest.com`). Every campaign email is sent from the account that deploys the script, and replies are read from its inbox.

1. **Create the database.** Go to <https://sheets.new>, name the sheet `MailBaaz Database`.
2. **Open Apps Script.** In the sheet: **Extensions → Apps Script**. Rename the project to `MailBaaz Backend`.
3. **Show the manifest.** Click ⚙️ **Project Settings** → tick **“Show 'appsscript.json' manifest file in editor”**.
4. **Add the code.** Back in **Editor**:
   - Open `appsscript.json` and replace its content with `backend/appsscript.json`.
   - Rename `Code.gs` to `Db.gs` and paste `backend/Db.gs`.
   - Click **+ → Script** to add `Auth`, `Api`, `Sending`, `Sync`, `Setup`, and paste each file. (Apps Script adds `.gs` itself.)
   - Click 💾 **Save**.
5. **Run setup.** Go back to the Google Sheet tab and **reload** it. A **MailBaaz** menu appears (give it ~10 s).
   - **MailBaaz → 1. Setup / Repair Database** → Google asks for permission → choose the central account → *Advanced → Go to MailBaaz Backend (unsafe)* → **Allow**. (This warning is normal for your own unpublished scripts.)
   - Run **1. Setup / Repair Database** again if it stopped at the permission screen. It creates all 12 tabs: Users, Campaigns, Contacts, EmailLogs, Replies, Bounces, Settings, DailyUsage, ActivityLogs, Templates, Unsubscribes, Batches.
   - **MailBaaz → 2. Create Admin User** → enter username, name, email, password (min 8 chars, letters + numbers).
6. **Deploy the API.** In Apps Script: **Deploy → New deployment** → ⚙️ type **Web app**
   - Description: `MailBaaz API v1`
   - **Execute as: Me** (the central account)
   - **Who has access: Anyone** (required so GitHub Pages can call it; every request still needs a MailBaaz login)
   - **Deploy** → copy the **Web app URL** (ends with `/exec`).
7. Test it: open the URL in a browser. You should see `{"ok":true,"app":"StowFlex MailBaaz API",…}`.

### Updating backend code later (keeps the same URL)
**Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy.**
Do **not** create a new deployment each time - that changes the URL.

---

## Part B - Frontend (GitHub Pages)

This repo is laid out for GitHub Pages: `index.html` is at the root.

1. Put your Apps Script Web App URL in `assets/js/config.js` (`API_URL`).
2. **Settings > Pages > Build and deployment > Source: Deploy from a branch > Branch: `main` / `(root)` > Save.**
3. After a minute the app is live at `https://<username>.github.io/stowflex_mailbaaz/`.

`config.js` holds only the public API address. No passwords, tokens or keys are in this repo.

---

## Part C - First login & team setup

1. Open the GitHub Pages URL → log in with the admin you created.
2. **Settings:** check the quota numbers (Gmail quota 1,500 for Workspace; MailBaaz cap 1,200), default sender name, reply-to, company address for the footer. Optional: turn on **auto-sync** (reads replies/bounces every 15 min - it never sends).
3. **Users & Access → Add User** for each employee with role **Campaign Manager** or **Viewer**.

| Role | Can do |
|---|---|
| Admin | Everything: users, approvals, **sending**, settings, all analytics, employee activity |
| Campaign Manager | Create campaigns, upload contacts, design emails/templates, save drafts, submit for approval, see reports for their own/assigned campaigns. **Cannot send.** |
| Viewer | Read-only dashboard, reports, campaigns, replies |

---

## How a campaign runs

1. Manager → **Create Campaign**: details, CSV upload (`email` column required; `name`, `company`, `phone` optional; extra columns become merge fields like `{{city}}`), HTML + live preview → **Save & Submit for Approval**.
2. Admin → campaign page → **Approve** (optional **Send Test** first).
3. Admin → **SEND NEXT BATCH**. Nothing is ever sent automatically. Batch size = the smallest of: your batch size (default 1,200), live `MailApp.getRemainingDailyQuota()`, MailBaaz daily cap left, campaign daily target left.
4. When the quota is used up, MailBaaz shows **“Daily Sending Limit Reached”**. Come back after the quota refills and click again - it resumes from the next pending contact.
5. **Replies → Sync Inbox** (or auto-sync) pulls replies and bounces from the central mailbox.

Merge fields: `{{name}} {{first_name}} {{company}} {{email}} {{phone}} {{unsubscribe_url}}` + any extra CSV column. If the email has no `{{unsubscribe_url}}`, an unsubscribe footer is added automatically (can be turned off in Settings).

---

## Important limits & behaviour (please read)

- **Quota depends on the account type.** Google Workspace ≈ 1,500 recipients/day; a free @gmail.com account ≈ 100/day for scripts. MailBaaz always reads the live number, never assumes 1,500.
- **6-minute script limit.** Apps Script stops any run at 6 minutes. Each run stops safely at ~270 s (Settings → “Max seconds per batch run”) after a few hundred emails, and MailBaaz starts the next run by itself until the batch you confirmed is done. Keep the tab open; the rest stay Pending if you close it.
- **No duplicates.** Each contact is saved as *Sending* before the email goes out and *Sent* right after. If Google kills a run in between, that contact stays **Unconfirmed** and is never resent automatically; the admin chooses *Mark as Sent* (recommended) or *Move back to Pending* on the campaign page. Only one batch can run at a time (send lock). If a lock is ever stuck after a crash, **MailBaaz → Clear stuck send lock** in the Sheet (only when nothing is running).
- **Bounces vs failures.** Only real delivery-failure notices (mailer-daemon / postmaster) for addresses you actually emailed count as bounces. 5.x.x / “address not found” = **Hard** → excluded from all future campaigns. Others = **Soft**. Errors during sending are shown as **Failed**, never as bounces.
- **Replies** are matched to the campaign by the sender's address (latest campaign that emailed them) and only counted if received after your email.
- **Scale.** Google Sheets is comfortable up to roughly 50–100k contact rows. Beyond that, archive old campaigns into a second spreadsheet.
- **Security.** Passwords are salted + peppered SHA-256 (1,000 rounds), pepper and token secret live in Script Properties (not in the sheet). Sessions expire (default 8 h). 5 wrong logins lock a username for 15 min. Logout and password reset end all sessions. Every API call is permission-checked on the server. Keep the Google Sheet itself shared with nobody but admins - it holds the data.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| Login page says “Setup needed” | `API_URL` in `config.js` not set. |
| “Unexpected server response” | Deployment access isn't **Anyone**, or you pasted the `/dev` URL instead of `/exec`. |
| “Database not initialised” | Run **MailBaaz → 1. Setup / Repair Database** in the Sheet. |
| Changes to `.gs` not live | Deploy → Manage deployments → Edit → **New version**. |
| “A batch is already being sent” | Wait up to 7 min, or use **Clear stuck send lock** if you're sure nothing is running. |
| Unsubscribe link shows Google sign-in | Deployment access must be **Anyone**. |
| GitHub Pages shows 404 | `index.html` must be at the repo root; wait 1–2 min after enabling Pages. |
