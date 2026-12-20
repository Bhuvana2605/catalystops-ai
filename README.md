# CatalystOps AI — Internal Event, Project, Outreach & Calendar Operations Platform

CatalystOps AI is an internal event management, team coordination, template library, partnership outreach, and unified calendar platform inspired by DevCatalyst's publicly documented events and operational workflows.

> **Portfolio & Privacy Notice:** CatalystOps AI is an independent portfolio prototype. It is not claimed to be officially deployed by DevCatalyst. Public historical event records are sourced from `devcatalyst.in`, while demo operational records are clearly labelled `(Simulated)` and isolated from real workspaces.

---

## Application Structure

The navigation sidebar focuses on five primary operational workspaces plus two administration views:

1. **Overview (`/`)** — Historical DevCatalyst event portfolio, verified metrics (with attendance coverage tracking), warm-palette Recharts analytics (rendered only when underlying data exists), chronological community milestone timeline, searchable event directory with **Missing Event Details** filter, and Admin-editable event detail pages (`/events/[id]`).
2. **Task Tracker (`/tasks`)** — Collaborative project & task workspace with **All Projects**, **All Tasks**, **My Tasks**, **Table View**, and drag-and-drop **Kanban View** across 7 statuses (`Not Started`, `In Progress`, `Awaiting Approval`, `Blocked`, `Under Review`, `Completed`, `Not Applicable`). Includes subtasks, blocking dependencies, deliverable/approval completion gates, task detail drawer (comments & attachment links), and **AI Task Extractor** with an editable review screen.
3. **Templates (`/templates`)** — Protected lossless imports of all four DevCatalyst reference Word documents (**294 total task definitions**), a 6-step **Use Template** wizard (event association, anchor-date resolution, placeholder owner mapping, duplicate task detection, dependency wiring), **Custom Template Builder**, **Save Project as Template**, and an **AI Template Generator** requiring review before saving.
4. **Outreach (`/outreach`)** — Centralised partnership & email outreach tracker with Table and 12-stage Pipeline views, duplicate detection across normalised organisation names, domains, and emails, Admin approval workflow (`Awaiting Approval` -> `Approved` / `Changes Requested` without auto-sending), manual `Record Sent` tracking, draft/approval history, and an integrated **AI Outreach Assistant**.
5. **Calendar (`/calendar`)** — Unified `Asia/Kolkata` calendar in Month, Week, and Agenda views combining dated events, task deadlines (live-linked), registration windows, outreach follow-ups, internal meetings, and custom entries. Undated historical events remain out of the calendar grid. Includes `.ics` export and optional Google Calendar OAuth sync.
6. **Team Members (`/team`)** & **Settings (`/settings`)** — Shared workspace membership (`Admin`, `Project Lead`, `Team Member`) with server-side and Supabase RLS enforcement, configurable teams, email invitations, workspace outreach defaults, and JSON export.

---

## Quick Start (Local Development)

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` and configure as needed:

- **Gemini AI (optional for live AI extraction/drafting/template generation):** `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-2.5-flash`
- **Supabase Cloud Auth & RLS (optional — Demo Mode works out of the box without DB keys):** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- **Google Calendar OAuth (optional — `.ics` export always works):** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` (see [docs/GOOGLE_CALENDAR_SETUP.md](docs/GOOGLE_CALENDAR_SETUP.md))

### 3. Apply Database Migrations & Public Seed (Supabase)

Run in order in the Supabase SQL Editor or CLI:

1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_restructure_operations_platform.sql`
3. Seed verified public records:

```bash
npm run seed
```

### 4. Run Development Server & Verification

```bash
npm run dev
npm run lint
npm run typecheck
npm test
npm run build
```

---

## Additional Documentation

- [Template Import, Public Event Extraction, Missing Fields, Testing & Limitations Report](docs/OPERATIONS_PLATFORM_REPORTS.md)
- [Google Calendar OAuth Setup Instructions](docs/GOOGLE_CALENDAR_SETUP.md)
