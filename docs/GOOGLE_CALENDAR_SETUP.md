# Google Calendar OAuth Setup Instructions

CatalystOps AI includes an optional **one-way Google Calendar synchronisation** (`Calendar` -> `Google Calendar Sync`) alongside an always-available **`.ics` iCalendar export** (`/api/calendar/ics`).

When Google OAuth credentials are **not** configured, the internal calendar and `.ics` export remain 100% functional and the UI honestly reports `Google OAuth Credentials Not Configured`.

---

## 1. Prerequisites

1. A Google Cloud Project in [Google Cloud Console](https://console.cloud.google.com/).
2. Enable the **Google Calendar API** (`APIs & Services` -> `Library` -> `Google Calendar API`).

## 2. Configure OAuth Consent Screen

1. Go to `APIs & Services` -> `OAuth consent screen`.
2. Choose **External** (or **Internal** if using Google Workspace).
3. Add only the minimal scopes required by CatalystOps AI:
   - `https://www.googleapis.com/auth/calendar.events`
   - `https://www.googleapis.com/auth/calendar.readonly`
   - `https://www.googleapis.com/auth/userinfo.email`
4. Add test users if your OAuth app is in **Testing** mode.

## 3. Create OAuth 2.0 Client Credentials

1. Go to `APIs & Services` -> `Credentials` -> `Create Credentials` -> `OAuth client ID`.
2. Application type: **Web application**.
3. Authorised redirect URIs:
   - Local development: `http://localhost:3000/api/calendar/google/callback`
   - Production: `https://<your-domain>/api/calendar/google/callback`

## 4. Environment Variables (`.env.local`)

Add the following server-only variables to `.env.local` (never prefix with `NEXT_PUBLIC_`):

```env
GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-google-client-secret
GOOGLE_REDIRECT_URI=http://localhost:3000/api/calendar/google/callback
```

Also ensure `NEXT_PUBLIC_APP_URL` matches your app origin (e.g. `http://localhost:3000`), and ensure Supabase (`calendar_connections` and `calendar_external_links` tables from `supabase/migrations/002_restructure_operations_platform.sql`) is configured for persistent token storage.

## 5. Usage Flow

1. Navigate to **Calendar** (`/calendar`).
2. Click **Connect Google Calendar** and grant consent.
3. Switch to **Agenda** view, select the events or task deadlines you wish to export, tick the explicit confirmation checkbox, and click **Export Selected to Google Calendar**.
4. CatalystOps stores the returned `external_event_id` in `calendar_external_links` to update existing entries without creating duplicates, using `Asia/Kolkata` as the default timezone.
