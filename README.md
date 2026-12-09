# RescueNet AI

**When Every Second Matters, AI Coordinates Every Move.**

Hackathon Theme: **PS 02 – Autonomous Emergency Response & Supply Chain Logistics Swarm**

RescueNet AI is a full-stack, multi-agent Emergency Operations Centre web application built with React, TypeScript, Tailwind CSS, Leaflet (OpenStreetMap), Recharts, and a Node.js + Express backend with persistent local storage.

---

## Core Capabilities

- **Command Dashboard & Dedicated Full-Page Satellite Map (`/map`)**: Real-time KPIs, Esri World Imagery **Satellite / Street / Hybrid** views, **12 switchable GIS layers** (Emergencies, Critical Alerts, Flood Zones, Cyclone Watch, Relief Camps, Hospitals, Shelters, Warehouses, Vehicles, Supply Distribution, Active Routes, Weather), marker clustering, location search, live cursor coordinates, and full-screen mode.
- **Weather Monitoring & AI Risk Analysis (`/risk`)**: Integrates verified live & 48h historical telemetry from **Open-Meteo** alongside clearly labeled simulated river/cyclone advisories and probabilistic regional risk scores.
- **Isolated Disaster Simulation (`/simulation`)**: Run Flood, Cyclone, Heavy Rainfall, Supply Shortage, or Multi-Emergency simulations with Start/Pause/Reset/Compare Scenarios without mutating live operational records.
- **Public SOS Portal (`/sos`)**: Map-click coordinate picker, automatic duplicate detection, masked contact privacy, and role-gated operator verification (`Submitted -> Under Review -> Verified -> Assigned -> Resolved`).
- **Smart Route Planner & GPS Fleet (`/fleet`)**: Closure-aware routing avoiding blocked/hazardous roads, plus `All / Available / Assigned / In Transit / Maintenance` fleet filters.
- **Incident Timelines, Multilingual Alerts (EN/TE/HI), Supabase Auth + Server RBAC, Offline Cache, Analytics (CSV/PDF), & 3D Digital Twin (`/twin`)**.
- **User & Role Management (`/users`)**: Supabase **Mobile Number (+91) + SMS OTP** authentication (`LoginPage`), persistent sessions, server-enforced JWT + Postgres RLS role permissions (`Administrator`, `Emergency Operator`, `Logistics Manager`, `Viewer`), OTP rate-limiting, and PII masking for Viewer accounts.
  - **Phone Auth Setup**: Enable **Phone** provider and configure an SMS provider (Twilio, MessageBird, Vonage, or Textlocal) in **Supabase Dashboard → Authentication → Providers → Phone**.
- **7-Agent AI Swarm Control Centre**:
  1. **Emergency Detection Agent** — Classifies incident type, severity, affected population, and supply needs.
  2. **Weather Intelligence Agent** — Evaluates simulated rainfall, wind, and flood advisories.
  3. **Supply Chain Agent** — Matches warehouse SKUs and regional suppliers while flagging shortages.
  4. **Route Optimisation Agent** — Estimates simulated corridor distances/ETAs and suggests bypasses while explicitly flagging unverified live road status.
  5. **Resource Allocation Agent** — Prioritizes Tier-1 critical supplies and prevents duplicate dispatches.
  6. **Delivery Coordination Agent** — Assigns standby fleet units and creates delivery waves.
  7. **Master Orchestrator Agent** — Coordinates all agents, resolves conflicts, and generates an auditable response plan & timeline.
- **AI Mission Planner**: Accepts natural-language emergency scenarios (with one-click Vijayawada 500-person flood demo preset), runs the deterministic rule-based swarm engine (no external paid API key required), and outputs an 8-section structured plan.
- **Emergency Management**: Report new emergencies, trigger automatic swarm planning, update statuses, and delete records.
- **Supply Inventory & Suppliers**: Search/filter SKUs, add products, update stock with automatic low-stock alerts, register suppliers, and replenish partner stock.
- **Vehicle & Fleet Tracking**: Filter vehicles (`Available`, `Assigned`, `Delivering`), advance simulated GPS telemetry along delivery waypoints, and update delivery order progress.
- **Relief Request Management**: Camp coordinators submit supply requests; admins approve, reject, or assign vehicles to dispatch convoys.
- **Analytics & Reports**: 6 Recharts visualizations plus downloadable `.txt` Emergency Operations Summary generation.
- **Notification Centre**: Toast alerts and filterable alert history.

> **Simulation Notice**: All incidents, weather advisories, GPS vehicle coordinates, road conditions, and delivery telemetry in this prototype are fictional demonstration data and are clearly labeled as simulated.

---

## Tech Stack

- **Frontend**: React 18, Vite, TypeScript, Tailwind CSS v4, Lucide React, Recharts, Leaflet
- **Backend**: Node.js, Express, TypeScript (`tsx`)
- **Database & Persistence**: Supabase Postgres (`@supabase/supabase-js`) with Row-Level Security + local JSON cache (`server/data/store.json`)

---

## Setup & Run Instructions

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env` and fill in your Supabase credentials (never expose `SUPABASE_SERVICE_ROLE_KEY` in frontend code):
   - `SUPABASE_URL`: Your Supabase project API URL
   - `SUPABASE_PUBLISHABLE_KEY`: Publishable key for read hydration
   - `SUPABASE_SERVICE_ROLE_KEY` *(optional for full cloud write sync)*: Service role / secret key from **Supabase Dashboard → Project Settings → API Keys**
   - **Map Provider & Security**: Never place map keys in `VITE_*` variables or frontend code. When `MAPTILER_API_KEY` is set in `.env`, the Express backend proxies MapTiler Satellite Hybrid tiles through `/api/map/tiles/:z/:x/:y` so secrets stay on the server. When omitted, RescueNet AI automatically uses the **free keyless Esri World Imagery (Satellite) + World Boundaries & Places** tile layers.
   The platform works out of the box even without external AI or map keys using its deterministic multi-agent engine and local JSON mirror.

3. **Run in development mode (Frontend + Backend)**:
   ```bash
   npm run dev
   ```
   - Frontend UI: `http://localhost:5173`
   - Backend API: `http://localhost:3001`

4. **Type-check and build for production**:
   ```bash
   npm run build
   ```

5. **Run production server (serves both built UI and API on port 3001)**:
   ```bash
   npm start
   ```
   Open `http://localhost:3001`.
