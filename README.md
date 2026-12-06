# HostelFlow

A lightweight hostel management web app built with React, TypeScript, Vite, and Supabase. It covers three core workflows: mess attendance, complaint lodging & tracking, and staff complaint management.

---

## Features

**Student**
- Log in with roll number and password
- Set tomorrow's mess attendance (breakfast / lunch / dinner) before the daily cut-off
- Lodge a complaint with category, description, and repair flag
- Track complaint status in real time (Pending → In Progress → Resolved)
- Withdraw a complaint while it is still Pending

**Staff (Warden / Supervisor)**
- Dashboard showing all open complaints
- Update complaint status and add a resolution note
- Resolved status requires a note of at least 10 characters (enforced server-side)

**General**
- Route-guarded navigation — students and staff each stay in their own section
- Offline banner and session-expiry handling
- Works without a Supabase connection using local mock data

---

## Tech Stack

| Layer | Technology |
|---|---|
| UI | React 18, TypeScript |
| Build | Vite 5 |
| Backend | Supabase (Auth + PostgreSQL + RLS) |
| Styling | Plain CSS (no framework) |

---

## Getting Started

### Prerequisites

- Node.js 18 or later
- A Supabase project (free tier works fine), **or** run without one to use mock data

### 1. Clone and install

```bash
git clone https://github.com/Hamza07-debug/hostelflow.git
cd hostelflow
npm install
```

### 2. Configure environment variables

```bash
cp .env.example .env
```

Open `.env` and fill in your Supabase project values:

```env
VITE_SUPABASE_URL=https://<your-project>.supabase.co
VITE_SUPABASE_ANON_KEY=<your-anon-key>
VITE_MESS_CUTOFF=22:00
```

Both values are in **Supabase → Project Settings → API**. Leave them empty to run with mock data (no backend needed).

> **Never** commit `.env` — it is in `.gitignore` already.

### 3. Set up the database

In **Supabase → SQL Editor**, run the full contents of [`supabase/schema.sql`](supabase/schema.sql). This creates all tables, Row Level Security policies, and server-side functions.

Then create three demo users in **Supabase → Authentication → Users** (tick *Auto Confirm User*):

| Email | Role | Password |
|---|---|---|
| `24f-0698@hostelflow.demo` | Student | _your choice_ |
| `24f-0641@hostelflow.demo` | Student | _your choice_ |
| `w-001@hostelflow.demo` | Warden | _your choice_ |

Re-run the `insert into public.profiles …` block at the bottom of `schema.sql` to create their profiles and seed sample data.

### 4. Run the dev server

```bash
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

---

## Project Structure

```
hostelflow-app/
├── src/
│   ├── screens/
│   │   ├── student.tsx      # Login, Home, Mess, Requests, Tracker
│   │   └── staff.tsx        # StaffHome, PendingActions, ComplaintManagement
│   ├── App.tsx              # Routing and session handling
│   ├── api.ts               # Abstraction layer (Supabase or mock)
│   ├── supabaseApi.ts       # Supabase implementation
│   ├── data.ts              # Types, constants, validators
│   ├── ui.tsx               # Shared UI components
│   └── styles.css           # Global styles
├── supabase/
│   └── schema.sql           # Full DB schema, RLS policies, functions
├── docs/
│   └── demo-script.md       # Demo walkthrough
├── .env.example
└── vite.config.ts
```

---

## Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Type-check and build for production |
| `npm run preview` | Preview the production build locally |
| `npm test` | Run the end-to-end test suite (requires Python 3) |

---

## Database Design Highlights

- **Row Level Security** on every table — students see only their own rows; staff see all
- Mess attendance writes go through a `save_mess_attendance()` server function that enforces the daily cut-off on the server clock (Asia/Karachi timezone)
- Complaint status changes go through `update_complaint_status()` — only wardens and supervisors can call it, and resolving a complaint requires a non-empty note
- The anon key is safe to expose; no service-role key is used client-side

---

## License

MIT
