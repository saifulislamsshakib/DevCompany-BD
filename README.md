# DevCompany BD

**Bangladesh Software Company Directory & Automated Job Monitoring System**

A personal MERN-stack web application to organize Bangladeshi software and IT companies, monitor publicly available career pages and authorized LinkedIn job sources on a 24-hour schedule, detect new job openings without duplicates, and surface in-app dashboard notifications.

## Tech Stack

- **Frontend:** React 19, Vite, Tailwind CSS v4, React Router, Lucide Icons
- **Backend:** Node.js, Express.js, Mongoose (MongoDB), JWT + HttpOnly cookies, bcryptjs
- **Extraction & Monitoring:** Axios, Cheerio, `node-cron` (`Asia/Dhaka`), custom SSRF & `robots.txt` guards
- **Excel Export:** SheetJS (`xlsx`)

## Features Implemented

- **Authentication & Privacy:** Sign up, login, logout, HttpOnly JWT cookie sessions, bcrypt password hashing, rate-limited auth/extraction/manual-check routes, and strict per-user record ownership.
- **Company Directory:** Table and card views, search by name, filter by category/location/favourites/check status, sorting, pagination, duplicate detection, manual check-date tracking, and `.xlsx` export of all or filtered companies.
- **URL Extraction:** Extract metadata and career/LinkedIn links from public websites (respecting `robots.txt` and SSRF rules), or derive tentative names from LinkedIn company URLs without unauthorized scraping.
- **Automated 24-Hour Job Monitoring:**
  - Per-company monitoring toggle, configurable sources (`website`, `linkedin`), manual "Check Now" trigger, and 24-hour `node-cron` scheduler with overlap locking and bounded concurrency/retries.
  - Per-source availability & status tracking (`website` and `linkedin` reported separately), next scheduled run time, and full execution logs.
  - Job normalization and deduplication via canonical URLs, source job IDs, SHA-256 fingerprints, and cross-source matching.
- **Dashboard Notifications & Jobs:** Navbar notification bell with unread count, dropdown preview, full notification history, mark-one/mark-all read, deep links to in-app job details (`/jobs?jobId=...`) and original job URLs, plus job search/filtering/archiving.

## Setup

### 1. Backend

```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

Key environment variables in `backend/.env`:
- `PORT` (default `5000`)
- `MONGODB_URI` (default `mongodb://127.0.0.1:27017/devcompany_bd`)
- `JWT_SECRET` (required in non-test environments)
- `CLIENT_ORIGIN` (default `http://localhost:5173`)
- `MONITORING_ENABLED`, `MONITORING_CRON` (`0 9 * * *`), `MONITORING_TIMEZONE` (`Asia/Dhaka`), `MONITORING_CONCURRENCY`, `MONITORING_RETRIES`
- `LINKEDIN_JOBS_FEED_URL`, `LINKEDIN_API_TOKEN` (optional authorized LinkedIn feed; when blank, LinkedIn is reported as unavailable without scraping)

### 2. Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

## Verification

- Backend automated tests: `cd backend && npm test`
- Frontend production build: `cd frontend && npm run build`

## Deploying to Vercel

### Option A: Single Unified Project (Recommended — same domain, zero cross-origin cookie issues)
1. Import the repository root in Vercel (leave **Root Directory** blank).
2. `vercel.json` at the root automatically builds `frontend/dist`, routes `/api/*` to `api/index.mjs`, and schedules a daily Vercel Cron job (`0 3 * * *` UTC = 09:00 AM `Asia/Dhaka`) to `/api/monitoring/cron`.
3. Set these **Environment Variables** in Vercel Project Settings:
   - `MONGODB_URI` (make sure MongoDB Atlas Network Access allows `0.0.0.0/0` for Vercel serverless IPs)
   - `JWT_SECRET` (long random secret, 32+ chars)
   - `CRON_SECRET` (random secret used by Vercel Cron to authenticate `/api/monitoring/cron`)
   - `NODE_ENV=production`
   - `MONITORING_ENABLED=true`
   - `MONITORING_TIMEZONE=Asia/Dhaka`
   - Optional: `LINKEDIN_JOBS_FEED_URL`, `LINKEDIN_API_TOKEN`

### Option B: Separate Backend & Frontend Projects
- **Backend project** (Root Directory: `backend`): uses `backend/vercel.json` and `backend/src/app.js` (`export default app`). Set `CLIENT_ORIGIN=https://<your-frontend>.vercel.app`, `COOKIE_SAME_SITE=none`, `COOKIE_SECURE=true`, plus `MONGODB_URI`, `JWT_SECRET`, and `CRON_SECRET`.
- **Frontend project** (Root Directory: `frontend`): uses `frontend/vercel.json`. Set `VITE_API_BASE_URL=https://<your-backend>.vercel.app`.
