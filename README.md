# Integrated R&M Management System

A web app for tracking repair & maintenance (R&M) costs for a theme park technical team.

Built around the **GSW R&M Tracker** workbook layout: cost centre 494, ride budgets with monthly phasing and work scope,
monthly actuals for each ride, plus the R&M 494 lines that have no budget.

**What it does**
- **Dashboard:** budget, YTD plan, YTD actual, balance and utilization for each ride, with the same status rules as the Excel
  sheet (Over budget = YTD actual > full-year budget, Above plan = YTD actual > YTD plan, otherwise On track). It also
  shows the R&M 494 table, the grand total, utilization against the share of the year elapsed, the top 10 rides, and monthly actual vs budget.
- **Monthly actuals:** the "yellow cells" key-in grid, plus the reporting month. A block copied from Excel can be pasted into any cell and fills across and down.
- **Ride page:** monthly budget, actual, variance and cumulative figures, the previous year for comparison, the work scope, and editable monthly commentary.
- **Budget & work scope:** each ride's budget with a check that the work scope reconciles to the monthly budget, compared against the previous year's budget and actual.
  **Start a new year** copies the previous year (budgets and work scope, work scope only, or blank) into a *Draft* that you
  edit ride by ride and then mark approved.
- **Cost breakdown:** revenue (PP vs actual), R&M by cost centre (494 is linked), R&M as a % of revenue, and R&M against CapEx.
- **Upload Excel:** reads your tracker workbook **in the browser**, checks every total against what Excel calculated,
  and loads that year. No company data is stored in this repository.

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

### 4. Put the app next to the database
In Vercel, open **Settings → Functions → Function Region** and choose **Singapore (sin1)**, the same region as the Neon database,
then redeploy. If the app and the database sit on different continents, every page is noticeably slower.

### 5. Load your workbook
Open the URL, sign in, then go to **Upload Excel** and choose your `GSW R&M Tracker` .xlsx. Check that the
totals show ✓, then import. To prepare next year, open **Budget & work scope**, pick the next year, and press **Create … draft**.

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
- The data lives in your own Neon database. Neon has built-in point-in-time restore, and keeping your Excel file is a second backup.
- `.xlsx` files are listed in `.gitignore`, so a workbook can't be committed to GitHub by accident.
- Check your company's IT/data policy before you store real cost or vendor data on an external cloud service.

## Project layout
```
app/(app)/
  page.tsx              dashboard
  actuals/              monthly key-in grid
  rides/[code]/         ride detail + commentary
  budget/               budget overview + "start new year"
  budget/[code]/        monthly phasing + work-scope editor
  breakdown/            revenue, cost centres, R&M vs revenue, CapEx
  upload/               Excel upload (parsed in the browser)
  settings/             rides / R&M lines, engineers, CapEx, delete a year
app/actions.ts          every write (each one checks the login)
lib/workbook.ts         reads the tracker layout by its labels (not fixed rows)
lib/data.ts             queries + the YTD / status rules
lib/db.ts               Postgres pool + tables created automatically
```

## Ideas for later
Parts send-out repair tracker · work orders / breakdown log with downtime · logins for each engineer, with each one keying in their own rides ·
export back to Excel · email alert when a ride goes "Above plan".
