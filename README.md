# RescueNet AI

**When Every Second Matters, AI Coordinates Every Move.**

**Problem Statement:** PS 02 – Autonomous Emergency Response & Supply Chain Logistics Swarm  
**Live App (Vercel):** https://rescuenet-ai-six.vercel.app  
**Backup App (Render):** https://rescuenet-ai-zsrp.onrender.com  
**Repository:** https://github.com/JellaRakesh18/hackathon

---

## 1. Project Overview
**RescueNet AI** is a full-stack Emergency Operations Centre (EOC) and multi-agent disaster logistics coordination platform built for Indian emergency corridors (Vijayawada, Hyderabad, Chennai, Bengaluru, and Anantapur). It connects emergency intake, warehouse inventory, regional suppliers, GPS fleet telemetry, relief shelters, and citizen SOS verification under role-based access control.

> **Simulation Notice:** Incident datasets, supply stock levels, vehicle coordinates, road closure advisories, and swarm simulations are demonstration data and are explicitly labeled as simulated. Weather forecasts integrate live Open-Meteo APIs with labeled simulated fallbacks.

---

## 2. Problem Statement & Proposed Solution

### Problem Statement (PS 02)
During floods, cyclones, and regional medical crises, emergency coordination stalls across fragmented spreadsheets, siloed warehouses, unverified road closures, and unprioritized relief dispatches.

### Proposed Solution
RescueNet AI unifies:
1. A **7-Agent AI Swarm Pipeline** with explicit per-agent contracts, conflict resolution, and **mandatory human confirmation** before dispatching resources.
2. A **Satellite GIS Operations Map (`/map`)** powered by Leaflet + Esri World Imagery (Satellite, Street, and Hybrid modes), 12 toggleable operational layers, category/status filtering, and OpenStreetMap Nominatim location search.
3. **Supabase Postgres + Row-Level Security (RLS)** persistent storage synced on both authenticated operator actions and public Citizen SOS submissions.

---

## 3. Seven-Agent Architecture

All 7 specialist agents run inside modular, error-bounded execution stages ([server/agentEngine.ts](file:///c:/Users/SMILES/hacathon1/server/agentEngine.ts)) emitting structured `AgentExecutionTrace` records (responsibility, input, output, reasoning, supporting data, latency, and engine mode):

| Step | Agent | Responsibility | Key Inputs | Structured Output | Communicates With |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **1** | **Emergency Detection Agent** | Classify disaster type, severity, affected population, and baseline SKU needs | Prompt / intake payload, city coordinates | Triaged summary, coordinates, supply demand list | Weather, Supply Chain, Orchestrator |
| **2** | **Weather Intelligence Agent** | Assess rainfall rate, wind speed, and flood risk along target zone | Target city & coordinates | Weather advisory & risk level | Route Optimisation, Orchestrator |
| **3** | **Supply Chain Agent** | Locate nearest stocked hubs and flag shortfalls | Demand SKUs, warehouse inventory, suppliers | Matched suppliers & shortfall metrics | Resource Allocation, Route Optimisation, Orchestrator |
| **4** | **Route Optimisation Agent** | Check closures/flood cautions and estimate bypass corridors without claiming live road clearance | Origin hubs, target zone, road closures | Simulated distance, ETA, risk & bypass route | Delivery Coordination, Orchestrator |
| **5** | **Resource Allocation Agent** | Rank Tier-1 medical/water supplies and detect duplicate active convoys | Demand list, active deliveries, recent plans | Tiered allocation + deduplication note | Delivery Coordination, Orchestrator |
| **6** | **Delivery Coordination Agent** | Assign standby vehicles and generate wave schedule (`autoDispatch=true` only on authorized approval) | Available fleet, supplier origins, authorization flag | Vehicle wave plan (`DEL-*` only when authorized) | Master Orchestrator |
| **7** | **Master Orchestrator Agent** | Combine all 6 agent outputs, resolve conflicts, and preserve human oversight | All 6 specialist traces | Unified 5-point response plan & decision timeline | Command Operator |

**Graceful Fallback & Transparency:** When `OPENAI_API_KEY` is not set, all agents run deterministically in **Rule-Based Fallback (Simulated)** mode and clearly label every output accordingly.

---

## 4. Technology Stack
- **Frontend:** React 18, TypeScript, Vite 6 (route code-splitting + vendor chunking), Tailwind CSS v4, Lucide React, Recharts, Leaflet
- **Backend:** Node.js, Express 4, TypeScript (`tsx`)
- **Database & Auth:** Supabase Postgres (`@supabase/supabase-js` v2), Row-Level Security (RLS), Supabase Phone Auth (`+91` SMS OTP) + JWT verification
- **Hosting:** Vercel (Vite static CDN + Express serverless function at `/api/index`) & Render (Node web service via `render.yaml`)

---

## 5. Database Architecture (Supabase Postgres + RLS)
Project ID: `dfwulrjuaovprwseyfzw` (`ap-south-1`, Postgres 17).  
All tables have RLS enabled (`public.user_profiles`, `emergencies`, `suppliers`, `inventory_items`, `vehicles`, `relief_requests`, `deliveries`, `agent_states`, `agent_timeline`, `weather_reports`, `notifications`, `facilities`, `road_closures`, `sos_reports`, `distribution_history`, `audit_logs`, `app_state_meta`):
- **Public Reads:** Non-PII operational tables allow read hydration (`SELECT`) cleanly on startup.
- **Role-Gated Writes (`INSERT`, `UPDATE`, `DELETE`):** Verified via `private.has_role(allowed_roles)` (`SECURITY DEFINER`, `set search_path = ''`) matching `Administrator`, `Emergency Operator`, and `Logistics Manager` permissions.
- **Self-Profile Safety:** `public.user_profiles` includes `phone` and restricts self-updates strictly to `full_name` (`role = private.current_user_role()` prevents privilege escalation).
- **Unverified Public SOS Safety:** `sos_reports` allows `anon` inserts **only** when `status = 'Submitted' AND verified_by IS NULL AND assigned_emergency_id IS NULL`.

---

## 6. Key API Endpoints
- **Health & Config:** `GET /api/health`, `GET /api/auth/config`, `GET /api/auth/phone-status`, `GET /api/map/config`, `GET /api/map/geocode`
- **Auth & Users:** `POST /api/auth/otp-preflight`, `POST /api/auth/otp-release`, `GET /api/auth/me`, `POST /api/auth/profile`, `GET /api/users` *(Admin)*, `PATCH /api/users/:id/role` *(Admin)*
- **Operations (JWT + Role-Gated):**
  - `GET /api/state`, `POST /api/reset` *(Admin)*
  - `GET/POST /api/emergencies`, `POST /api/emergencies/:id/authorize-dispatch` *(Admin / Logistics Manager)*, `PATCH/DELETE /api/emergencies/:id`
  - `GET/POST/PATCH/DELETE /api/inventory`, `GET/POST/PATCH /api/suppliers`
  - `GET/POST/PATCH /api/vehicles`, `POST /api/vehicles/tick`
  - `GET/POST/PATCH /api/relief-requests`, `PATCH /api/deliveries/:id`
  - `POST /api/agents/simulate`, `POST /api/routes/plan`, `POST /api/routes/dispatch`
  - `POST /api/sos` *(Public, rate-limited)*, `PATCH /api/sos/:id` *(Admin / Emergency Operator)*
  - `GET /api/weather/live`, `GET /api/analytics`, `POST /api/audit`

---

## 7. Setup Instructions (Local)
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and set:
   - `SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY`
   - Optional: `SUPABASE_SERVICE_ROLE_KEY`, `OPENAI_API_KEY`, `MAPTILER_API_KEY` *(never expose secret keys in frontend code or `VITE_*` variables)*.
3. Run development servers:
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:3001`
4. Run automated verification tests & production build:
   ```bash
   npm test
   npm run build
   npm start
   ```

---

## 8. Deployment Instructions
- **Vercel:** Configured via [vercel.json](file:///c:/Users/SMILES/hacathon1/vercel.json) and [api/index.ts](file:///c:/Users/SMILES/hacathon1/api/index.ts) (auto-deploys from `main`). Uses `os.tmpdir()` scratch storage + awaited Supabase Postgres cloud sync on every mutation.
- **Render:** Configured via [render.yaml](file:///c:/Users/SMILES/hacathon1/render.yaml) (`npm install --include=dev && npm run build`, `npm start`, `/api/health`).
- **Supabase Dashboard Auth Setup:**
  1. Enable **Phone** and add your SMS provider credentials (Twilio/etc.) under **Authentication → Providers → Phone**.
  2. Add `https://rescuenet-ai-six.vercel.app` and `https://rescuenet-ai-zsrp.onrender.com` under **Authentication → URL Configuration**.

---

## 9. Demonstration Workflow (Synthetic Data)
1. Sign in via Mobile OTP (or test public SOS from `/sos` / login card).
2. Click **Trigger Vijayawada Flood Demo** on Dashboard or open **AI Mission Planner** (`/planner`).
3. Click **Run AI Emergency Simulation** for Vijayawada (`500` people, food, water, first-aid, blankets).
4. Inspect all **7 Agent Execution Contracts**, **Recommended Suppliers**, **Unverified Simulated Route Caution**, and **Human Approval Gate**.
5. As **Administrator** or **Logistics Manager**, click **Authorize & Dispatch Fleet** and observe live fleet movement on **MAP** (`/map`) and updated KPIs in **Analytics** (`/analytics`).

---

## 10. Known Limitations & Future Improvements
- **Real SMS OTP Delivery:** Supabase Phone Authentication currently reports `phoneEnabled: false` until an active SMS provider (Twilio + DLT-approved Indian sender) is enabled in the Supabase Dashboard.
- **Role-Scoped Sync vs Service-Role Key:** Without `SUPABASE_SERVICE_ROLE_KEY`, authenticated operators persist changes via RLS JWT policies; public anonymous SOS inserts persist via dedicated `anon` insert policy, while unauthenticated edits remain blocked.
- **Future Improvements:** Live IMD/CWC hydrological feeds, WebSocket push updates, Mapbox/Cesium 3D terrain elevation modeling, and Twilio/WhatsApp emergency dispatch webhooks.
