# Integrated R&M Management System

A web app for tracking repair & maintenance (R&M) costs for a theme park technical team.

**What v1 does**
- Dashboard: yearly spend, budget used, monthly spend vs budget, spend by ride, category and vendor, and open (unpaid) items
- Cost entries: add, edit, delete, filter, search and export to CSV (opens in Excel)
- Budget: a monthly budget per year, with variance
- Rides & assets: the master list used in the dropdowns
- Import from Excel: copy rows in Excel and paste them in, with a check before anything is saved
- Demo data: load or remove fictional sample data
- A single password login

**Stack:** Next.js 16 (App Router) · Postgres (Neon on Vercel) · `pg` driver · no other services.
Tables are created automatically the first time the app connects to an empty database.

---

## Deploy: GitHub → Vercel (about 15 minutes)

### 1. Put the code on GitHub
1. On github.com, click **New repository**. Name it `integrated-rm-system`, choose **Private**, and leave every "Add README/.gitignore" box unticked.
2. Upload the code using either option:
   - **No tools:** on the new repo page, click **uploading an existing file**, drag in everything from this folder **except** `node_modules` and `.next`, then click **Commit**.
   - **Git:** in this folder, run:
     ```bash
     git remote add origin https://github.com/<your-username>/integrated-rm-system.git
     git push -u origin main
     ```

### 2. Import the repo into Vercel
1. Go to vercel.com → **Add New… → Project**, and import `integrated-rm-system`.
2. Leave the framework (Next.js) and build settings at their defaults. **Don't deploy yet.** First open **Environment Variables** and add:
   | Name | Value |
   |---|---|
   | `APP_PASSWORD` | the password you'll log in with |
   | `SESSION_SECRET` | a long random string (mash the keyboard for 40+ characters) |
   | `APP_ORG_NAME` | optional, e.g. `Theme Park Technical` |
3. Click **Deploy**. The first deploy shows "Database not connected", which is expected at this point.

### 3. Add the database
1. In the Vercel project, open **Storage → Create Database → Neon (Serverless Postgres)**, choose the **free** plan, and pick a region close to you (e.g. **Singapore**).
2. Connect it to the project. Vercel adds `DATABASE_URL` for you.
3. Open **Deployments**, click **⋯** on the latest deployment, then **Redeploy**.

### 4. Use it
Open the URL, sign in, then go to **Settings → Load demo data** to try it out. When you're ready to use it for real,
click **Remove demo data** and start entering costs, or paste last year from Excel on **Import from Excel**.

Each `git push` to `main` redeploys automatically.

---

## Run on your own computer (optional)
```bash
cp .env.example .env.local   # then fill in the values
npm install
npm run dev                  # http://localhost:3000
```

## Data & security notes
- Everything is behind the password. The login cookie lasts 14 days, and changing `APP_PASSWORD` signs everyone out.
- Search engines are told not to index the site.
- The data lives in your own Neon database. Back it up with **Cost entries → Export CSV** (clear all filters first), or use Neon's built-in point-in-time restore.
- Check your company's IT/data policy before you store real cost or vendor data on an external cloud service.

## Project layout
```
app/
  (app)/            pages behind the login (dashboard, entries, budget, rides, import, settings)
  login/            login page
  actions.ts        all server actions (every one checks the login)
components/         charts, forms, nav
lib/
  db.ts             Postgres pool + auto-created schema
  auth.ts           single-password session cookie
  queries.ts        read queries
  parse.ts          date/amount parsing for Excel paste
  demo.ts           fictional demo data
```

## Ideas for v2
Parts send-out repair tracker · work orders / breakdown log with downtime · preventive maintenance schedule ·
multiple users with roles · attachments (quotations, invoices) · email alerts when a month goes over budget.
