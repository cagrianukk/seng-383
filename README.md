# seng-383 – Child Development Platform

Team **TriCore** – SENG 383 Software Project III, Fall 2026.

A web-based decision support platform where parents, specialists and children share one weekly schedule, task list and record of observations. A role-based AI summary supports, but never replaces, human decisions.

- Requirements: [docs/SRS.md](docs/SRS.md)
- Design: [docs/SDD.md](docs/SDD.md)
- Project management plan: [docs/PMP.md](docs/PMP.md)
- Jira board: https://tricore-seng383.atlassian.net/jira/software/projects/TRI/boards/3

## Repository Structure

```
seng-383/
├── backend/            Node.js + Express REST API, SQLite, JWT   (port 3001)
├── frontend/           React + Vite single-page app               (port 5173)
├── e2e/                Playwright end-to-end tests (start backend + frontend themselves)
├── docs/               SRS, SDD, PMP, screenshots (docs/img/)
└── .github/workflows/  CI (GitHub Actions)
```

## Prerequisites

- Node.js 22 (see `.nvmrc`)
- npm 10

**Windows:** the backend uses `better-sqlite3`, a native module. `npm install` downloads a prebuilt binary for Node 22; if none matches your Node version or CPU, it compiles from source and fails unless these are installed:

- Python 3 (https://www.python.org/downloads/, tick "Add python.exe to PATH")
- Visual Studio Build Tools with the **Desktop development with C++** workload (https://visualstudio.microsoft.com/visual-cpp-build-tools/)

Check `node -v` first: on Node 22 the prebuilt binary is normally used and the build tools are not needed.

## Running Locally

**1. Backend**

```bash
cd backend
npm install
cp .env.example .env
npm run seed
npm run dev
```

The API runs at http://localhost:3001.

**AI summary mode:** `AI_MODE=mock` (the default in `.env.example`) returns a deterministic text and makes no network call, so you need no API key. To try the real AI, set `AI_MODE=real` and add `ANTHROPIC_API_KEY` (optionally `AI_MODEL`) to `backend/.env`. Tests and CI always use mock mode, even if `AI_MODE=real` is set.

**2. Frontend** (in a second terminal)

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. Requests to `/api` are proxied to the backend.

### Demo Accounts (synthetic seed data)

| Role | Email | Password |
|---|---|---|
| Parent | parent@example.com | Parent123! |
| Specialist | specialist@example.com | Specialist123! |
| Child | child@example.com | Child123! |
| Specialist (not linked) | teacher@example.com | Teacher123! |

The seed creates one child ("Demo Çocuk") whose parent is the demo parent. The demo specialist is linked to the child as a psychologist; the teacher account is not linked, so you can try linking and unlinking a specialist from the parent's **Uzmanlar** page.

The child also gets three events, three tasks and three specialist entries (written by the demo specialist) in the week the seed runs (Monday to Sunday): one task is done and two are open, in the development areas `language`, `social` and `motor`. Events, tasks and entries are only added if the child has none yet, so running the seed again does not duplicate them. To get demo data for a new week, delete `backend/data.sqlite` and run `npm run seed` again.

If you seeded the database before this change, delete `backend/data.sqlite` and run `npm run seed` again.

## Tests

| Folder | Command | Tools |
|---|---|---|
| `backend/` | `npm test` | Jest + Supertest |
| `frontend/` | `npm test` | Vitest |
| `e2e/` | `npm test` | Playwright (first time: `npx playwright install chromium`) |

The end-to-end tests start the backend and frontend themselves with a separate test database, so stop any dev servers on ports 3001 and 5173 before running them.

CI runs these on every pull request and on every push to `main`. The AI module always runs in mock mode in tests and CI (`AI_MODE=mock`).

### End-to-end coverage of M1–M8

Each module has an end-to-end test in `e2e/tests/` that runs in CI. Rows marked *in progress* are added in Sprint 4 by the story named there.

| Module | End-to-end test | What it checks |
|---|---|---|
| M1 – Login and roles | `m1-login-roles.spec.js` | Wrong password, menu per role, log out, session ends on 401 |
| M2 – Linking specialists | `flow1-link-specialist.spec.js` (Flow 1) | Parent links and unlinks a specialist; access ends after unlinking |
| M3 – Weekly schedule | `m3-weekly-schedule.spec.js` | Event on the right day and time, previous/next week, jump to the week of a new event, read-only for the child (no form, 403 from the API) |
| M4 – Tasks | `flow2-task-assignment.spec.js` (Flow 2) | Specialist assigns, child marks done, specialist sees "Tamamlandı" |
| M5 – Specialist entries | `m5-entries.spec.js` (*in progress*, TRI-50) | Specialist adds and edits an entry, parent reads it, child has no access |
| M6 – Documents | `m6-documents.spec.js` | Upload, list, download, wrong type rejected, child has no access |
| M7 – Weekly statistics | `flow2-task-assignment.spec.js` (Flow 2) | The weekly completion rate counts the new task |
| M8 – Role-based AI summary | `flow3-ai-summary.spec.js` (Flow 3) | "AI-generated" label, source records, feedback, 403 for child and unlinked specialist |

## Workflow

1. Pick a task on the Jira board and move it to **In Progress**.
2. Create a branch named after the Jira key: `TRI-17-backend-login`.
3. Start every commit message with the key: `TRI-17 Add login endpoint`.
4. Open a pull request to `main`; a teammate reviews it and CI must be green.
5. After the merge, move the task to **Done**.
