# Kabeer Packaging SPC — Production Board

A production control board for **Kabeer Packaging SPC** (`كبير للتعبئة والتغليف ش.ش.و`) designed for **multi-user cloud sync (real company software)** with automatic fallback to **local PC disk storage**.

---

## Mode 1: Multi-User Cloud Software (Recommended for 2+ Staff)

Uses **Supabase** (Postgres + Auth + Realtime + Row Level Security) and **Vercel** (HTTPS hosting + installable PWA).

### 1. Set Up Supabase (5 minutes, free tier)
1. Create a new project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New Query**, paste the full contents of [`supabase/schema.sql`](supabase/schema.sql), and click **Run**.
   - Creates `public.jobs` (one row per job — prevents simultaneous edits from overwriting each other)
   - Creates `public.board_meta` (shared board date)
   - Enables **Row Level Security** (signed-in staff only — no anonymous access)
   - Adds audit triggers (`updated_at`, `created_by`, `updated_by`)
   - Enables **soft delete** (`deleted_at`) so deletions can be undone/audited
   - Enables **Supabase Realtime** live updates across all devices
3. Open **Authentication → Sign In / Providers → Email** and make sure **Allow new users to sign up** is **OFF** (prevents outsiders from registering).
4. Open **Authentication → Users → Add User** and create login accounts for your company staff (email + password).
5. Copy your **Project URL** and **anon public key** from **Settings → API** (never use the `service_role` key in the browser!).

### 2. Configure Locally or Deploy to Vercel
- **Local testing with Cloud Sync:** Copy `.env.example` to `.env`, paste `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (legacy `VITE_SUPABASE_ANON_KEY` also works), then run `npm run dev` or `npm run build`.
- **Deploy to Vercel (for all laptops & phones):**
  1. Push this project to a private GitHub repository (`.env` and `data/` are already ignored in `.gitignore`).
  2. Import the repo in [vercel.com](https://vercel.com).
  3. Add environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
  4. Deploy. Share the HTTPS link with staff.
- **Install like a real app (PWA):** On Chrome/Edge (Windows/Mac/Android) or Safari Share → Add to Home Screen (iPhone), install the **Kabeer Board** icon once. Updates deploy automatically to every device.

### Built-in Reliability Safeguards
- Real-time row-level sync (`Live • HH:MM` indicator)
- Automatic re-fetch when a laptop wakes from sleep, switches back to the tab, or reconnects to Wi-Fi
- Honest status badge (`Syncing…`, `Offline — reconnecting`, `Sync error`)
- Optimistic updates with rollback/error toast on failure
- Undo button on delete (restores soft-deleted row)
- Confirmation dialog on **Reset** + JSON **Backup / Restore**
- Hover tooltip on jobs showing who last updated them and when

---

## Mode 2: Single-Laptop Local Software (When `.env` Is Not Set)

If Supabase keys are not configured, the app automatically runs in local PC mode:
1. *(One-time)* Double-click **`Create Desktop Shortcut.bat`** to place **Kabeer Production Board** on your Desktop.
2. Double-click **Kabeer Production Board** (or **`Start Kabeer Board.bat`**).
3. Changes auto-save atomically to `data/production-board.json` with a safety backup (`data/production-board.bak.json`) and 30 days of daily snapshots (`data/backups/`).

---

## Project Structure

```
src/
  types/board.ts          # Shared types, UUID generator, validation helpers
  lib/supabase.ts         # Supabase client init (graceful offline fallback)
  hooks/useBoardSync.ts   # Cloud Realtime + per-row CRUD + local file/browser sync
  components/KLogo.tsx    # Official cropped blue K mark badge
  components/LoginScreen.tsx
  components/PrintBoard.tsx
  components/Modals.tsx
  App.tsx                 # Main board UI
supabase/schema.sql       # Idempotent Postgres schema, RLS, triggers, Realtime
public/sw.js              # Network-first PWA app-shell service worker
server.mjs                # Local zero-dependency persistence server (Mode 2)
vercel.json               # Vercel SPA routing + security headers
```

## Logo Assets
Generated from `kabeer packaging Logo.png` (original preserved untouched):
- `src/assets/kabeer-mark.png` — cropped high-res blue K mark (inlined into screen & print headers)
- `public/favicon.png`, `public/app-icon.png`, `public/app-icon.ico`
