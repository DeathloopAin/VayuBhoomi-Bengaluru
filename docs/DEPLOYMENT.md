# Deploying VayuBhoomi Online (100% Free Tier)

This guide puts your entire **Bengaluru Carbon × Waste Digital Twin** online with two live HTTPS URLs:
- **Backend API + WebSockets:** **Render** (`https://vayubhoomi-api.onrender.com`)
- **Frontend Web App:** **Vercel** (`https://your-project.vercel.app`)

*(No credit card required on either platform!)*

---

## Step 1 — Deploy the Backend on Render

1. Go to [render.com](https://render.com) and click **Get Started for Free** → **Sign in with GitHub**.
2. Click **New +** → **Blueprint**.
3. Select your GitHub repository **`DeathloopAin/V`** and click **Connect**.
4. Render automatically detects **`render.yaml`** at the root of your repo and pre-fills everything:
   - **Service:** `vayubhoomi-api`
   - **Root Directory:** `services/api`
   - **Python Version:** `3.12.7`
   - **Region:** Singapore (lowest latency for Bengaluru!)
   - **Auto-generated:** `SECRET_KEY`
5. Click **Apply** / **Create Blueprint**.
6. Wait ~2–4 minutes until the status turns **Live**.
7. Copy your new backend URL (e.g., `https://vayubhoomi-api.onrender.com`).
8. Test it in your browser:
   - Open `https://YOUR-RENDER-URL.onrender.com/health` → should show `{"status":"healthy",...}`
   - Open `https://YOUR-RENDER-URL.onrender.com/docs` → shows your live Swagger API docs!

> **Note:** On Render's free tier, the server sleeps after ~15 min of inactivity and wakes up in ~30–50s on the first click. On startup it automatically recreates & seeds the full 90-day Bengaluru dataset! (For hackathon demos, open `/health` 1 minute before presenting.)

---

## Step 2 — Deploy the Frontend on Vercel

1. Go to [vercel.com](https://vercel.com) and click **Sign Up** → **Continue with GitHub**.
2. Click **Add New...** → **Project**.
3. Import your GitHub repository **`DeathloopAin/V`**.
4. **CRITICAL SETTING:** Next to **Root Directory**, click **Edit** → choose **`apps/web`**!
5. Expand **Environment Variables** and add:
   - **Name:** `NEXT_PUBLIC_API_URL`
   - **Value:** `https://YOUR-RENDER-URL.onrender.com` *(exact URL from Step 1, no trailing slash)*
   - *(Optional — auto-derived as `wss://` automatically!)* `NEXT_PUBLIC_WS_URL` = `wss://YOUR-RENDER-URL.onrender.com`
6. Click **Deploy**.
7. Wait ~1–2 minutes → click your shiny new live URL (`https://your-project.vercel.app`)!

---

## Step 3 — Verify Live Features

- Open your Vercel URL:
  - Top sidebar badge should turn green: **"City Pulse Live"** (live WebSocket over `wss://`!)
  - Visit `/map`, `/simulator`, `/waste`, `/forecast`, `/routes`, `/citizen`
- If you buy a custom domain later, add it to `CORS_ORIGINS` in Render → Environment (`https://your-custom-domain.com`). All `*.vercel.app` URLs are already allowed automatically via `CORS_ORIGIN_REGEX`!

---

## Optional: Permanent Database (Supabase / Neon PostgreSQL)

Want citizen reports and saved scenarios to persist forever across Render free-tier restarts?
1. Create a free PostgreSQL database on [neon.tech](https://neon.tech) or [supabase.com](https://supabase.com).
2. Copy its connection URL, replace `postgresql://` with `postgresql+asyncpg://`.
3. Add `asyncpg>=0.30.0` to `services/api/requirements.txt`.
4. Set `DATABASE_URL` in Render → Environment → Save & redeploy!
