# Handshake Chain

**Handshake Chain** is a mobile-first daily connection puzzle where every player starts with the same two famous figures (**Person A** and **Person B**) and connects them one real documented handshake or meeting at a time.

## Features

- **Daily IST Puzzle & Custom Reset Time**: Resets at `00:00 IST` by default (configurable in `/admin` under **Schedule & Time**), with a live countdown timer and optional **Play Tomorrow Now** / date override for testing or early unlocks.
- **One Game a Day (Single-Player Focus)**: Styled with a warm vintage paper & velvet cinema marquee aesthetic (`Bebas Neue`, `Libre Franklin`, `Courier Prime`) with dark and light themes.
- **Server-Side Validation**: Puzzle selection and guess verification happen in Next.js server routes (`GET /api/puzzle/today`, `POST /api/puzzle/guess`), and Supabase RLS keeps `links` private to the service role so the link graph is never exposed to the client.
- **Wikimedia Commons Portraits**: Portraits, authors, licenses, and Commons source pages are stored per person, cached by the Service Worker, and paired with an initials fallback avatar.
- **Reveal Moments & Photo Strip**: Valid picks show a side-by-side reveal modal with the connection note, nature, year, and source link. Winning triggers a chain-completion animation, stopwatch elapsed time scorecard, weekly title progress, and clean emoji-free trace sharing.
- **Fuzzy Search & Aliases**: Instant search with prefix, token, alias, and Levenshtein typo matching.
- **Installable PWA**: Web App Manifest + Service Worker caching the app shell, current daily puzzle, and portraits for offline viewing.
- **Admin Console (`/admin`)**: Passcode-protected dashboard to add/edit people (with Wikimedia auto-fetch), create/edit/break/verify links, change the daily IST reset time, jump to tomorrow's puzzle early, approve/reject the 20 future pairing proposals, import CSVs, and run the graph validator.

---

## Local Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment** (optional for local demo — works out of the box with local JSON fallback):
   ```bash
   cp .env.example .env.local
   ```
   - Without Supabase credentials, the app automatically initializes `src/data/local-store.json` from the 20 people and 23 unverified seed links in `src/data/`.
   - In development, the `/admin` passcode defaults to `dev-handshake-admin` unless `ADMIN_SECRET` is set.

3. **Run unit tests**:
   ```bash
   npm test
   ```

4. **Start the dev server**:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) to play, or [http://localhost:3000/admin](http://localhost:3000/admin) for admin tools.

---

## Supabase (Postgres) Setup

1. Create a new project at [supabase.com](https://supabase.com).
2. Open the **SQL Editor** and run [`supabase/schema.sql`](./supabase/schema.sql).
   - This creates `people`, `links`, `daily_puzzles`, and `app_settings`, adds a unique undirected pair index on `links`, and enables RLS so `links` cannot be queried from the browser.
3. Add your project keys to `.env.local`:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
   ADMIN_SECRET=choose-a-strong-passcode
   HIDE_UNVERIFIED_LINKS=false
   ```
4. **Seed the database** (20 people with Wikimedia portraits, 23 unverified seed links, and 7 days of initial puzzles):
   ```bash
   npm run seed
   ```
   *(To refresh Wikimedia portrait URLs/attributions from Wikipedia/Commons APIs at any time, run `npx tsx scripts/fetch-seed-images.ts`.)*

---

## Deploying to Vercel

1. Push this repository to GitHub/GitLab/Bitbucket and import it in [Vercel](https://vercel.com).
2. Add the environment variables in **Vercel → Project Settings → Environment Variables**:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `ADMIN_SECRET`
   - `HIDE_UNVERIFIED_LINKS` (`false` while reviewing the 23 seed links, or `true` once you have verified links in `/admin`)
3. Deploy! Vercel builds the Next.js App Router bundle and serves `/manifest.webmanifest` and `/sw.js` over HTTPS so mobile users can install the PWA immediately.

---

## What We Need From You Before Public Launch

1. **Supabase project & keys**: Create a Supabase project, run `supabase/schema.sql`, and set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.
2. **Production secrets**: Set a strong `ADMIN_SECRET` for `/admin`.
3. **Verify seed links**: Review the 23 seed links in `/admin` (check notes/years/sources and mark them `Verified`), then flip `HIDE_UNVERIFIED_LINKS=true` before launching publicly.
4. **Custom domain (optional)**: Point your domain in Vercel and update any canonical share links if desired.
