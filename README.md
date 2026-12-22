# Hostel Manager

A web app for working people's hostel (PG) owners to manage rooms, residents, monthly rent and hostel rules.

- Many owners can sign up. Each owner manages **one hostel** and can only ever see their own data.
- A **superadmin** has full access: they manage owners and hostels, and can open any hostel and do everything the owner can do there.

**Tech:** React (Vite) · Express · Supabase Postgres (`pg`) · Supabase Auth

---

## How login works

1. An owner **signs up** (name, phone, email, password) and **verifies their email**.
2. The account starts as **pending**. The superadmin **approves** it.
3. The owner logs in, **creates their hostel** (default rules are added automatically) and uses the app.
4. Blocked owners cannot use the app.

The frontend uses Supabase Auth only for login. All data goes through the Express backend, which checks the Supabase token, the user's role and status, and always uses the logged-in owner's own hostel.

---

## What you need

- **Node.js 18 or newer**: https://nodejs.org
- A free **Supabase** account: https://supabase.com

---

## Setup on Windows

### 1. Create a Supabase project

1. Log in to https://supabase.com and click **New project**.
2. Enter a project name and a **database password**. Save it, because you need it in step 4.
3. Choose a region close to you (for example **Mumbai / ap-south-1**) and click **Create new project**.

### 2. Create the tables

1. In Supabase, open **SQL Editor** and click **New query**.
2. Open `backend\database\schema.sql` in Notepad or VS Code, copy everything, paste it and click **Run**.
   - This is a **clean setup**: it deletes the old app tables (and their data) and creates everything fresh.
   - If Supabase warns about "destructive operations", confirm to run it.
3. Click **New query** again. Copy everything from `backend\database\seed.sql`, paste it and click **Run**.
   - This adds the function that inserts the default hostel rules when an owner creates a hostel. No users are created.

**Already have a database from an older version?** Do not run `schema.sql` again (it deletes data). Instead run the files in `backend\database\migrations\` in number order, the same way (SQL Editor → New query → paste → Run):

- `001_remove_company.sql` – removes the old "company" column from residents. Safe to run more than once.
- `002_add_language.sql` – adds the `language` column (`en` / `te`) to profiles, so each user's language is saved. Safe to run more than once.
- `003_receipts.sql` – adds payment receipts:
  - a new `payment_receipts` table, with Row Level Security on
  - `receipt_prefix` and `receipt_counter` columns on hostels; the prefix defaults to the hostel name's initials, e.g. *Sri Vyuha Womens PG* → `SVWP`
  - one receipt for every payment that already has money paid, numbered by paid date (`SVWP-0001`, `SVWP-0002`, ...)
- `004_remove_resident_email.sql` – removes the "email" column from residents (residents have no email in the app any more). Resident emails already saved are deleted. Owner login emails are not touched. Safe to run more than once.
- `005_notifications.sql` – adds notifications:
  - `rent_due_day` on hostels (1–28, default 5) and `notify_push` on profiles (default on)
  - new `notifications` and `push_subscriptions` tables, with Row Level Security on (only the backend reads them)
  - Safe to run more than once.

  Safe to run more than once.

### 3. Set up Supabase Auth

1. Go to **Authentication → Sign In / Providers → Email** and make sure **Confirm email** is **ON** (it is on by default).
2. Go to **Authentication → URL Configuration**:
   - **Site URL:** `http://localhost:5173`
   - **Redirect URLs:** click **Add URL** and add:
     - `http://localhost:5173/reset-password`
     - `http://localhost:5173/login`
3. Click **Save**.

> **Emails to other people:** Supabase's built-in email service only sends to members of your Supabase team, and only a few emails per hour. That is enough for testing with your own email. Before real owners sign up, set up your own email provider in **Project Settings → Authentication → SMTP Settings**.

### 4. Copy your keys

You need four values. Supabase sometimes moves these pages, so if a menu name is different, look for the same words.

| Value | Where to find it | Goes in |
| --- | --- | --- |
| **Project URL** (`https://xxxx.supabase.co`) | **Project Settings → Data API** (or the **Connect** button) | both `.env` files |
| **anon / publishable key** | **Project Settings → API Keys** (`anon` `public` key, or the **Publishable key**) | `frontend\.env` only |
| **service_role / secret key** | **Project Settings → API Keys** (`service_role` key, or a **Secret key**) | `backend\.env` only |
| **Session pooler connection string** | **Connect** button (top of the project page) → **Session pooler** | `backend\.env` only |

For the connection string, replace `[YOUR-PASSWORD]` with the database password from step 1 and remove the square brackets.

> ⚠️ The **service role / secret key** can read and change everything. Put it **only** in `backend\.env`. Never put it in the frontend and never share it.

### 5. Fill in the backend `.env`

Open a terminal (Command Prompt or PowerShell) in the project folder (`hostel-management`):

```
cd backend
copy .env.example .env
```

If you already have a `backend\.env` from an older version, open it instead, add the new lines and delete the old `JWT_SECRET` line.

Open `backend\.env` and fill in:

```
DATABASE_URL=postgresql://postgres.xxxx:your-db-password@aws-0-ap-south-1.pooler.supabase.com:5432/postgres
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
PORT=5000
CRON_SECRET=a-long-random-text
VAPID_PUBLIC_KEY=your-vapid-public-key
VAPID_PRIVATE_KEY=your-vapid-private-key
VAPID_SUBJECT=mailto:you@example.com
```

The last four lines are for notifications (see **Notifications** below). The app works without them: in-app notifications still work, but phone notifications are off and the daily job refuses to run.

### 6. Fill in the frontend `.env`

```
cd ..\frontend
copy .env.example .env
```

Open `frontend\.env` and fill in:

```
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-or-publishable-key
VITE_API_URL=http://localhost:5000/api
```

### 7. Start the backend

```
cd ..\backend
npm install
npm run dev
```

You should see `Server running on http://localhost:5000`. Keep this terminal open.

### 8. Start the frontend

Open a **second** terminal in the project folder:

```
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173**.

> If you are updating an existing copy, run `npm install` in `frontend` again. New packages:
> - `recharts` – dashboard chart
> - `jspdf` and `html2canvas` – receipt PDFs
> - `vite-plugin-pwa` – install as an app
> - `sharp` – only for making the icons

### 9. Make yourself the superadmin

1. In the app, click **Create an account** and sign up with **your own email**.
2. Open the verification email and click the link.
3. In Supabase **SQL Editor**, run (use your email):
   ```sql
   UPDATE profiles SET role='superadmin', status='approved' WHERE email='my-email@example.com';
   ```
4. Refresh the app (or log in again). You will see the **Admin Dashboard**.

The superadmin cannot be created from the sign-up page. It can only be set with this SQL.

---

## Using the app

### Owners
1. **Sign up** → verify your email → wait for approval.
2. After approval, log in and **create your hostel** (name, address, city, phone).
3. **Rooms**: add rooms (room number, floor, sharing type, rent per bed).
4. **Residents**: add residents and pick a room. Rent is filled in from the room and can be changed.
5. **Dashboard** (hostel name and month picker at the top). For the chosen month:
   - collection card: collected, % collected, rent still due (or a **Generate rent** button)
   - occupancy ring and quick actions: Add resident, Record payment, Generate rent, Add room
   - who still has to pay (top 5, **View all**), the last 5 payments, vacant beds and a chart of the last 6 months
6. **Payments**: pick a month → **Generate rent**. Tabs: **Rent due | Partial | Paid | All**.
   - Search by name, room or receipt number.
   - Tap a card to see its details, receipts and the last 6 months.
   - **Generate for new residents** is in the ⋮ menu.
7. **Receipts**:
   - **Record payment** adds the money received now. It cannot be more than the balance.
   - Each payment gets a receipt number like `SVWP-0001`. It is filled in for you; change it only to match a paper receipt book.
   - Numbers are unique in your hostel and never reused.
   - The receipt opens after saving, with **Share** (sends a PDF, e.g. on WhatsApp), **Download PDF** and **Print**.
   - A wrong receipt can be **cancelled** (⋮ menu, a reason is required). It stays in the list crossed out and is no longer counted. Receipts are never deleted.
8. **Profile**: your name, phone and password; hostel details, the **receipt prefix** and the **rent due day**; **Notifications** (phone notifications on / off); language; **Theme** (light / dark); **Install app**; app version; logout. Tap a row to change it.

The Rules page is hidden for now. To show it again, set `rules: true` in `frontend\src\config\features.js`. The backend rules API and table are unchanged.

### Use it like an app (phone / install)
- On phones the menu is a bar at the bottom: **Home, Rooms, Residents, Payments, Profile**. The superadmin's bar has **Dashboard, Hostels, Owners, Profile**.
- **Install**:
  - Android / Chrome / Edge: use the **Install app** banner on the dashboard (shown until you close it) or **Profile → Install app**.
  - iPhone: in Safari tap **Share → Add to Home Screen**.
- It only saves the app's screens (so it opens fast). Your data is **never** stored offline: rooms, residents and payments always come live from the server. With no internet you see a "You are offline" bar with **Try again**.
- After a new version is deployed, a **New version available → Update** message appears.
- Installing needs HTTPS (or `localhost`). Over `http://<PC IP>` on Wi-Fi you can use the app in the phone browser, but you can't install it.
- Icons: the source is `frontend\assets\icon.svg` (and `icon-maskable.svg`). After changing it, run `npm run icons` in `frontend`.

### Open the app on your phone (same Wi-Fi)
1. Find your PC's IP: run `ipconfig` and look for **IPv4 Address** (for example `192.168.1.20`).
2. In `frontend\.env` set `VITE_API_URL=http://192.168.1.20:5000/api` (use your IP).
3. In `backend\.env` set `CORS_ORIGINS=http://localhost:5173,http://192.168.1.20:5173` (comma separated; empty = allow all).
4. In Supabase **Authentication → URL Configuration**, add `http://192.168.1.20:5173/reset-password` and `http://192.168.1.20:5173/login` to **Redirect URLs**.
5. Restart both servers. On the phone open `http://192.168.1.20:5173`. If it doesn't open, allow Node.js through **Windows Defender Firewall** (Private networks).

### Demo data
For trying the app with realistic data:
- `backend\database\demo\demo_data.sql` adds the following to an owner's hostel:
  - 10 rooms; some are full, some half full, and 2 are empty
  - 22 active residents and 2 who have left
  - 4 months of rent with receipts (some paid in 2 parts, 1 cancelled receipt)
- Before running it, set your owner's email at the top (`v_email TEXT := 'owner@example.com';`), then paste it in **SQL Editor** → **Run**.
- If the email or hostel is not found, you get a clear error.
- If the hostel already has residents, nothing is added. Running it twice adds nothing new.
- `backend\database\demo\clear_demo_data.sql` ⚠️ **deletes ALL payments, receipts, residents and rooms of that hostel** (not only demo ones) and resets the receipt counter to 0. Set the email at the top first.

### Superadmin
The superadmin has full access: they can work inside any hostel and manage every owner and hostel.

- **Dashboard**:
  - totals (hostels, owners, pending approvals, beds, filled beds, active residents)
  - this month's money across all hostels
  - each hostel's collected % and pending amount (click one to manage it)
  - pending approvals, with **Approve / Block**
- **Hostels**:
  - search, and a card for each hostel (owner, beds, residents, this month's money)
  - three-dot menu: **Manage**, **Edit**, **Delete**
  - **Add hostel** for an owner who has none
- **Manage a hostel**:
  - opens the same Dashboard, Rooms, Residents, Payments and Rules pages the owner uses, at `/admin/hostels/<id>/...`
  - a coloured banner shows *Managing: hostel · Owner: name*, with **Exit**
  - the menu switches to the hostel's pages, plus **Back to Admin**
- **Owners**:
  - search, filter by status, **Add owner** (they can log in right away, no email verification)
  - open an owner to **Edit details**, **Approve / Block / Unblock**, **Set new password**, **Make superadmin / Make owner**, **Delete owner**, and **Manage hostel** or **Create hostel**
  - actions that are not allowed on your own account are hidden
- **Dangerous actions ask first**:
  - deleting a hostel or an owner explains what will be removed and asks you to type the hostel name or the owner's email
  - block and role changes ask for a simple confirmation

### Notifications

**What you get**

| When | Who | Notification |
| --- | --- | --- |
| 1st of the month, if rent for the month is not generated yet (and the hostel has active residents) | owner | *Rent for December 2026 is not generated yet* → opens Payments for that month |
| On the hostel's **rent due day** and again 3 days later, if anyone still owes rent for this month | owner | *5 residents have not paid rent for December 2026 (₹21,500 due)* → opens Payments → Rent due |
| A superadmin approves or blocks the account | owner | *Your account is approved* / *Your account has been blocked* |
| A superadmin adds, edits or deletes rooms, residents, payments or receipts in the owner's hostel | owner | *The admin added new details in Rooms* (or changed / deleted) |
| A new owner signs up (after verifying the email) | every superadmin | *New owner … is waiting for approval* → opens Owners → Pending |

- **Bell** with the number of unread notifications: in the top bar on a phone (opens the Notifications page), at the top of the side menu on a computer (opens a list). The number updates every minute and when you come back to the app.
- Tap a notification to open it (it is marked as read). **Mark all as read** and **Delete** (⋮) are in the list.
- **Rent due day**: **Profile → Hostel → Rent due day** (1–28, default 5). Each notification is sent only once (the same reminder is never repeated on the same day).
- **Phone notifications (push)**: shown even when the app is closed. Turn them on with the card on the dashboard or **Profile → Notifications**. The browser asks for permission only after you tap. Turning them off in Profile stops them on this device.
- Messages in the app follow the app's language. Phone notifications use the language saved in your profile.

**1. Make the push keys (once)**

In the `backend` folder run:

```
npx web-push generate-vapid-keys
```

It prints a **Public Key** and a **Private Key**. Put them in `backend\.env` as `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`, and set `VAPID_SUBJECT=mailto:you@example.com` (use your own contact address). Keep the private key secret: backend only. Use the **same** keys locally and on Vercel; if you change them, every device has to turn notifications on again. The frontend gets the public key from the backend, so nothing is added to `frontend\.env`.

**2. Daily job secret**

Set `CRON_SECRET` in `backend\.env` to a long random text (for example 40 letters and numbers). You can make one in PowerShell:

```
-join ((48..57) + (65..90) + (97..122) | Get-Random -Count 40 | ForEach-Object { [char]$_ })
```

The daily job is `GET /api/cron/daily` with the header `Authorization: Bearer <CRON_SECRET>`. On Vercel it runs by itself every day at 03:30 UTC (9:00 AM India time), set in `backend\vercel.json`. Dates use India time. To run it by hand locally (backend running), in PowerShell:

```
Invoke-RestMethod http://localhost:5000/api/cron/daily -Headers @{ Authorization = "Bearer your-cron-secret" }
```

Add `?date=2026-12-05` to the address to test a certain day (for example a rent due day or the 1st). It answers with the date and how many notifications were created.

**3. Run migration 005** (existing databases): `backend\database\migrations\005_notifications.sql` in the Supabase SQL Editor (see step 2 above). A new database made with `schema.sql` already has everything.

**4. Test phone notifications**

Push needs HTTPS, so test on the Vercel address (`http://<PC IP>` on Wi-Fi does not work; `http://localhost` on the PC does).

- **Android (Chrome)**: open the app → log in → tap **Turn on** on the dashboard card (or **Profile → Notifications**) → **Allow**. Installing the app is optional.
- **iPhone (iOS 16.4 or newer)**: open the app in Safari → **Share → Add to Home Screen** → open the app **from the home screen icon** → log in → **Profile → Notifications** → turn on → **Allow**. In Safari itself (not installed) iPhones cannot get web notifications.
- To get one right away: as superadmin, manage that owner's hostel and add a room → the owner's phone gets *The admin added new details in Rooms*. Or run the daily job by hand with `?date=` set to the hostel's rent due day.
- Nothing arrives? Check that the phone allows notifications for the app/browser (phone **Settings → Notifications**), that Focus / Do Not Disturb is off, and that `VAPID_*` are set on the Vercel backend (redeploy after adding them). If permission was blocked, allow it again in the browser's site settings.

### Light and dark theme
- Switch with **Light | Dark** at the bottom of the side menu (computer / tablet) or **Profile → Theme** (phone).
- The choice is remembered on this device (default: light). It is applied before the page is drawn, so there is no white flash when opening the app in dark mode.
- The phone's status bar follows the theme. Receipts (screen, PDF and print) always stay black on white paper.
- Colours for both themes are the CSS variables at the top of `frontend\src\index.css` (`:root` = light, `:root[data-theme='dark']` = dark).

### Language (English | తెలుగు)
- The app is in **English** and **Telugu**. Switch with the **English | తెలుగు** buttons:
  - on the login and sign-up pages: top right
  - inside the app: bottom of the side menu (on a phone: **Profile → Language**)
- The choice is remembered on this device. After login it is also saved to your profile, so it follows you to other devices. A language picked on the login page is kept after you log in.
- Telugu uses the **Noto Sans Telugu** font. Dates use Telugu month names (for example *డిసెంబర్ 2026*). Numbers and money stay as normal digits (₹8,500).
- All screen text lives in `frontend\src\locales\en.json` and `frontend\src\locales\te.json`. To change a word, edit it in both files. Keep the `{{...}}` parts exactly as they are.
- Backend errors carry a `code` (for example `ROOM_FULL`). The app shows the translated message for that code, or the English message if the code is unknown.

---

## Deploy on Vercel

The app is deployed as **two Vercel projects** from the same GitHub repository:

| Vercel project | Root Directory | What it is |
| --- | --- | --- |
| `hostel-management-api` | `backend` | The Express API (Vercel's built-in Express support) |
| `hostel-management` | `frontend` | The React app (Vite), also installable as an app (PWA) |

Deploy the **backend first**, because the frontend needs its address.

### A. Backend project (`backend`)

Vercel finds `src/app.js`, which exports the Express app. All `/api/*` routes work as they do locally. On Vercel `app.listen()` is not called. Locally, `npm run dev` works the same as before. `backend\vercel.json` only adds the daily job (Vercel Cron: `/api/cron/daily` every day at 03:30 UTC). When `CRON_SECRET` is set in the project, Vercel sends it with the job automatically. Once a day is allowed on the free (Hobby) plan; Vercel may run it at any minute within that hour.

1. Push the project to GitHub.
2. In Vercel: **Add New → Project** → import the repository.
3. **Project Name:** `hostel-management-api`. **Root Directory:** `backend`. Leave the framework preset, build command and output directory at their defaults.
4. Under **Environment Variables**, add:

| Name | Value |
| --- | --- |
| `DATABASE_URL` | Supabase **Transaction pooler** string (port **6543**). See below. |
| `SUPABASE_URL` | Same as in `backend\.env` |
| `SUPABASE_SERVICE_ROLE_KEY` | Same as in `backend\.env`. Secret: never put it in the frontend project. |
| `CORS_ORIGINS` | Your frontend address and localhost, comma separated, e.g. `https://hostel-management.vercel.app,http://localhost:5173`. You can fill it in after step B. |
| `PG_POOL_MAX` | Optional. Database connections per server instance. Default is `1` on Vercel and `10` locally. |
| `CRON_SECRET` | Long random text for the daily job (see **Notifications**). |
| `VAPID_PUBLIC_KEY` | Push public key (same as in `backend\.env`). |
| `VAPID_PRIVATE_KEY` | Push private key. Secret: backend only. |
| `VAPID_SUBJECT` | `mailto:` + your contact address, e.g. `mailto:you@example.com` |

5. Click **Deploy**. Your API is at `https://<your-backend>.vercel.app/api`.
6. Check it: open `https://<your-backend>.vercel.app/api/me` in the browser. It must answer `401` with a JSON message (not logged in). That means the API and its settings work.

**Use the Transaction pooler on Vercel.** Find it in Supabase → **Connect** → **Transaction pooler**. It is the same as your Session pooler string, with port **6543** instead of 5432:

```
postgresql://postgres.xxxx:your-db-password@aws-0-ap-south-1.pooler.supabase.com:6543/postgres
```

- Vercel starts many short-lived server instances. The transaction pooler (port 6543) shares a few database connections between all of them, so Supabase does not run out of connections.
- The transaction pooler does **not** support prepared statements. The backend only sends plain parameterized queries (`$1`, `$2` values) and never named prepared statements, so it works there.
- Locally, keep the **Session pooler** string (port 5432) in `backend\.env`.

If a required variable is missing, the Vercel logs say which one, and every API call answers `500` with code `SERVER_NOT_CONFIGURED`. Locally, the backend prints the missing names and stops.

### B. Frontend project (`frontend`)

`frontend\vercel.json` makes every page address (for example `/rooms`, `/residents/5`, `/admin/hostels/2/payments`, `/receipts/10`, `/reset-password`) open the app, also on refresh or from a link. Real files (`/assets/...`, `manifest.webmanifest`, `sw.js`, icons) are served as they are. It also sets the cache rules: `index.html` and `sw.js` are always checked for a new version, and `/assets/*` (file names change on every build) are cached for a year.

1. In Vercel: **Add New → Project** → import the **same** repository again.
2. **Project Name:** `hostel-management`. **Root Directory:** `frontend`. **Framework Preset:** Vite (build command `npm run build`, output `dist`).
3. Under **Environment Variables**, add:

| Name | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | Same as in `frontend\.env` |
| `VITE_SUPABASE_ANON_KEY` | Same as in `frontend\.env` (the anon / publishable key only) |
| `VITE_API_URL` | `https://<your-backend>.vercel.app/api` |

4. Click **Deploy**. The app is at `https://<your-frontend>.vercel.app`.
5. Go back to the **backend** project → **Settings → Environment Variables** → set `CORS_ORIGINS` to `https://<your-frontend>.vercel.app,http://localhost:5173` → **Deployments** → **Redeploy** the latest one.

`VITE_...` values are built into the app. After you change one in Vercel, **redeploy** the frontend. If one is missing, the app shows a clear "The app is not set up" screen listing the missing names, instead of a blank page.

### C. Supabase settings for the live app

In Supabase → **Authentication → URL Configuration** (keep the `localhost` ones so local testing still works):

- **Site URL:** `https://<your-frontend>.vercel.app`
- **Redirect URLs:** add `https://<your-frontend>.vercel.app/login` and `https://<your-frontend>.vercel.app/reset-password`

The sign-up and password reset emails link back to the address the app was opened from (`window.location.origin`), so they work on both localhost and Vercel as long as both are in this list.

### D. Automatic deploys

When both projects are connected to the GitHub repository (they are when you import the repository as above), every push to `main` deploys both. In each project: **Settings → Git** shows the connected repository; **Root Directory** is under **Settings → Build and Deployment**.

### E. Install on a phone

Open the frontend address in Chrome (Android) or Safari (iPhone) and use **Install app** / **Add to Home Screen**. The app works from `/` and its service worker is `/sw.js` (it also loads `/push-sw.js`, which shows phone notifications), so it installs from the Vercel address. After a new deploy, the app shows **New version available** with an **Update** button.

---

## Common problems

| Problem | Fix |
| --- | --- |
| Blank page or "VITE_SUPABASE_URL ... missing" | Create `frontend\.env` (step 6) and restart `npm run dev`. |
| `Missing environment variables: ...` when starting the backend | Fill in the values listed in `backend\.env` (step 5). |
| Vercel backend answers `SERVER_NOT_CONFIGURED` | Add the listed variables in Vercel → **Settings → Environment Variables**, then redeploy. |
| `Could not connect to the database` | Check `DATABASE_URL`. Use the **Session pooler** string, with your real password and no `[ ]`. |
| Password has `@`, `#` or `/` | URL-encode it in `DATABASE_URL` (`@` → `%40`, `#` → `%23`, `/` → `%2F`), or reset the DB password to letters and numbers. |
| "Session expired" right after logging in | `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` in `backend\.env` are wrong or from a different project. |
| "Profile not found" | Run `schema.sql` again. It also creates profiles for users who signed up before it was run. |
| Creating a hostel fails with a server error | You did not run `seed.sql` (it adds the default rules function). |
| Verification / reset email never arrives | Check spam. Supabase's built-in email only sends to your team members and a few per hour (see step 3). |
| Reset link opens the login page instead | Add `http://localhost:5173/reset-password` to **Redirect URLs** (step 3). |
| "Email link is invalid or has expired" | Links work once and expire. Request a new one. |
| `Cannot reach the server` | The backend is not running. Start it with `npm run dev` in `backend`. |
| Phone shows "Cannot reach the server" | `VITE_API_URL` must use the PC's IP, not `localhost`. Check `CORS_ORIGINS` and the Windows firewall. |
| "Receipt number ... is already used" | Each receipt number can be used once per hostel. Use another number or keep the suggested one. |
| "Push notifications are not set up on the server yet" | Add `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` to the backend (`.env` or Vercel) and restart / redeploy. |
| Daily job answers `CRON_NOT_CONFIGURED` / `401` | Set `CRON_SECRET` in the backend, and send it as `Authorization: Bearer <secret>`. |
| Notifications page fails with a server error | Run migration `005_notifications.sql`. |

---

## Project structure

```
hostel-management/
  backend/
    database/
      schema.sql              All tables, sign-up trigger, Row Level Security (clean setup)
      seed.sql                add_default_rules() function (no users)
      migrations/             Changes for existing databases (001_remove_company, 002_add_language, 003_receipts,
                              004_remove_resident_email, 005_notifications)
      demo/                   demo_data.sql / clear_demo_data.sql (optional test data)
    src/
      app.js                  Express app, route protection; exported for Vercel, listens only locally
      config/db.js            Postgres pool (pg)
      config/supabase.js      Supabase admin client (service role, backend only)
      middleware/auth.js      requireAuth, requireApproved, requireRole, requireHostel
                              (owner: own hostel; superadmin: X-Hostel-Id header)
      middleware/adminChange.js  Tells the owner when a superadmin changes their hostel's data
      routes/                 me, hostel, admin, dashboard, rooms, residents, payments, receipts, rules,
                              notifications, push, cron
      controllers/            Request handling and SQL (always scoped to req.hostelId)
      controllers/admin*.js   Superadmin: accounts, hostels, stats
      controllers/cronController.js  Daily job: rent not generated / rent due reminders
      utils/helpers.js        Validation, error codes, password rule, transaction helper
      utils/notify.js         Save a notification (once) + send it as a phone notification
      utils/push.js           Web push (VAPID), removes dead subscriptions
      utils/notificationText.js  Phone notification text (English / Telugu)
    tests/api.test.js         API tests (npm test)
    vercel.json               Vercel Cron: daily job at 03:30 UTC
    .env.example
  frontend/
    src/
      api/supabase.js         Supabase client (auth only, anon key)
      api/axios.js            API client, sends the Supabase token (+ X-Hostel-Id when managing)
      context/AuthContext.jsx Login session + profile + hostel
      context/HostelContext.jsx  Which hostel the hostel pages work on + path() for links
      context/InstallContext.jsx "Install app" prompt (PWA)
      context/NotificationContext.jsx  Unread count for the bell (every 60 s + when the app comes back)
      context/ThemeContext.jsx  Light / dark theme (saved on this device)
      config/features.js      Feature switches (rules: false hides the Rules page)
      components/admin/       Superadmin modals: owner form, hostel form, password, delete
      components/ui/          Shared UI: Button, Card, Badge, Avatar, StatCard, FilterChips,
                              SearchInput, MonthPicker, Modal, EmptyState, Skeleton, Toast, ...
      components/             Layout, Sidebar, TopBar, BottomNav, RouteGuards, forms, modals,
                              receipt/payment sheets, offline / update / install banners,
                              NotificationBell, NotificationList, PushCard
      index.css               Design system (colours, spacing, all styles)
      pages/                  Auth pages, owner pages, Profile
      pages/admin/            Superadmin pages
      utils/                  Formatting, auth, amount in words (EN/TE), receipt PDF, push, device
      i18n.js                 Language setup (English / Telugu), saved choice
      locales/en.json         All English text
      locales/te.json         All Telugu text
      App.jsx                 Routes (every page is loaded only when opened)
    assets/icon.svg           App icon source (npm run icons makes the PNGs in public/icons)
    scripts/generate-icons.mjs
    vite.config.js            Vite + PWA (manifest, service worker: app shell only, never /api)
    public/push-sw.js         Shows phone notifications and opens the app on tap (loaded by sw.js)
    vercel.json               Vercel: page addresses open the app, cache rules
    .env.example
```

## API endpoints

All endpoints need `Authorization: Bearer <Supabase access token>`.

| Method | URL | Who | Purpose |
| --- | --- | --- | --- |
| GET | /api/me | any logged-in user | Profile (with `language`) + hostel |
| PUT | /api/me | approved user | Update name, phone, and/or `language` (`en` \| `te`) |
| POST | /api/hostel | approved owner | Create hostel (+ default rules) |
| PUT | /api/hostel | approved owner | Update hostel (optional `rent_due_day` 1–28) |
| GET | /api/notifications?limit=20&before= | approved owner / superadmin | Own notifications, newest first: `{ notifications, has_more }`; `before` = last id for the next page |
| GET | /api/notifications/unread-count | approved owner / superadmin | `{ count }` |
| PATCH | /api/notifications/:id/read | approved owner / superadmin | Mark one as read |
| PATCH | /api/notifications/read-all | approved owner / superadmin | Mark all as read |
| DELETE | /api/notifications/:id | approved owner / superadmin | Delete one |
| GET | /api/push/public-key | approved owner / superadmin | VAPID public key (`503` if push is not set up) |
| POST | /api/push/subscribe | approved owner / superadmin | Save this device's push subscription; turns phone notifications on |
| DELETE | /api/push/subscribe | approved owner / superadmin | Remove `{ endpoint }`; turns phone notifications off |
| GET | /api/cron/daily?date= | Vercel Cron (`Authorization: Bearer CRON_SECRET`) | Daily job: rent reminders |
| GET | /api/dashboard?month=YYYY-MM | owner / superadmin* | Everything for the dashboard in one request: `collection`, `occupancy`, `rent_due` (top 5) + `rent_due_count`, `recent_payments` (5), `vacant_rooms`, `last_6_months` |
| GET / POST | /api/rooms | owner / superadmin* | List / add rooms |
| PUT / DELETE | /api/rooms/:id | owner / superadmin* | Edit / delete room |
| GET | /api/residents?search=&status= | owner / superadmin* | List residents |
| GET | /api/residents/:id | owner / superadmin* | Resident + payment history |
| POST | /api/residents | owner / superadmin* | Add resident |
| PUT | /api/residents/:id | owner / superadmin* | Edit resident |
| PATCH | /api/residents/:id/leave | owner / superadmin* | Mark resident as left |
| GET | /api/payments?month=YYYY-MM&status= | owner / superadmin* | Payments for a month (each with its `receipts`) |
| POST | /api/payments/generate | owner / superadmin* | Generate rent for a month |
| GET | /api/payments/:id/receipts | owner / superadmin* | Receipts of one payment |
| POST | /api/payments/:id/receipts | owner / superadmin* | Record money received `{ amount, paid_date, mode, reference?, note?, receipt_no? }`; empty `receipt_no` = next number |
| GET | /api/receipts/next-number | owner / superadmin* | Suggested next receipt number |
| GET | /api/receipts/:id | owner / superadmin* | Receipt + hostel + resident + month totals (for the receipt page) |
| PATCH | /api/receipts/:id/cancel | owner / superadmin* | Cancel a receipt `{ reason }` (never deleted) |
| GET / POST | /api/rules | owner / superadmin* | List / add rules |
| PUT / DELETE | /api/rules/:id | owner / superadmin* | Edit / delete rule |
| GET | /api/admin/stats | superadmin | Totals across all hostels + this month's money |
| GET | /api/admin/owners?status=&search= | superadmin | List all accounts (owners and superadmins) |
| POST | /api/admin/owners | superadmin | Create owner `{ full_name, phone, email, password, status }` |
| GET | /api/admin/owners/:id | superadmin | Account + hostel + counts |
| PUT | /api/admin/owners/:id | superadmin | Edit name, phone, email (email also changes in Supabase Auth) |
| PATCH | /api/admin/owners/:id/status | superadmin | `{ status: 'approved' \| 'blocked' }` |
| PATCH | /api/admin/owners/:id/role | superadmin | `{ role: 'superadmin' \| 'owner' }` |
| POST | /api/admin/owners/:id/password | superadmin | Set a new password `{ password }` |
| DELETE | /api/admin/owners/:id | superadmin | Delete account, hostel and all its data |
| GET | /api/admin/hostels | superadmin | All hostels with owner, counts and this month's money |
| GET | /api/admin/hostels/:id | superadmin | One hostel with the same details |
| POST | /api/admin/hostels | superadmin | Create hostel for an owner without one (+ default rules) |
| PUT | /api/admin/hostels/:id | superadmin | Edit hostel details |
| DELETE | /api/admin/hostels/:id | superadmin | Delete hostel + its rooms, residents, payments, rules |

The old `PATCH /api/payments/:id` (set the total paid) is removed. Money is only added through receipts. A payment's `amount_paid`, status, last paid date and mode are recalculated from its valid receipts whenever a receipt is added or cancelled. Receipt numbers are made while holding a lock on the hostel row (`SELECT ... FOR UPDATE`), so two people saving at the same time never get the same number.

**Errors** come back as `{ "message": "...", "code": "ROOM_FULL" }`, sometimes with `params` (for example `{ "room_no": "101" }`) and, for form errors, `codes` (all problems found).

\* **Which hostel?** For an owner it is always their own hostel, taken from the database. Any `X-Hostel-Id` header is ignored. For a superadmin it is the hostel in the `X-Hostel-Id: <hostel id>` header: missing → `400 Select a hostel`, unknown → `404`. The frontend adds this header automatically on pages under `/admin/hostels/:hostelId/...`.

**Safety rules for superadmins:**
- You cannot block, delete or change the role of your own account.
- There is always at least one approved superadmin. Superadmin rows are locked during a change, so two superadmins cannot remove each other at the same time.
- A superadmin account must be made an owner before it can be deleted.
- Only approved accounts can be made superadmin.
- Changes that touch more than one table run in a database transaction.

---

## Tests

The backend has end-to-end API tests: the real Express app, `schema.sql` and `seed.sql` running on PGlite, which is Postgres in memory. Supabase Auth is replaced by a stand-in, so **no Supabase project and no real data are touched**.

```
cd backend
npm install
npm test
```

They also cover receipts:
- numbers run in order per hostel, and two hostels each start at their own `0001`
- 5 receipts saved at the same moment get 5 different numbers
- an amount above the balance or a receipt number already used is refused
- cancelling updates the totals, and cancelled numbers are never reused
- one hostel cannot see another hostel's receipts

They cover owner data isolation, "an owner cannot use `X-Hostel-Id` to reach another hostel", "a superadmin can work in any hostel with the header", self-protection (no self block, delete or demote), the last-superadmin rule, and that deleting a hostel or owner removes all its data.
