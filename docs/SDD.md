# Software Design Document (SDD)

**Team name:** TriCore  
**Version:** ☐ First version (Week 6) ☒ Final (Week 10)  
**Last updated:** 2026-12-06

---

## 1. Architecture Overview

The system is a three-tier web application: a React single-page frontend, a layered Node.js + Express REST API, and a SQLite database. The backend is split into routes and services; the services read and write the database through `db.js`. Authentication (JWT), role checks, the child-link check and file uploads run as middleware so that access rules are enforced in the API, not in the frontend. All AI calls go through one backend module that can switch between the real provider and a mock.

```mermaid
flowchart LR
    User --> Frontend["Frontend (React + Vite)"]
    Frontend -->|REST + JWT| Backend["Backend / API (Express)"]
    Backend --> DB[(SQLite)]
    Backend --> Files[("Uploaded files")]
    Backend --> AI["AI module"]
    AI --> LLM["LLM API (real mode)"]
    AI --> Mock["Mock (tests / CI)"]
```

### Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React (Vite) |
| Backend | Node.js + Express, JWT authentication |
| Database | SQLite |
| File uploads | multer; files are stored on disk in `UPLOAD_DIR` (default `backend/uploads/`, not in Git) |
| Testing | Jest + Supertest (API), Vitest (frontend), Playwright (end-to-end) |
| CI | GitHub Actions |

---

## 2. Module Design

| Module | Main components (as implemented) | Implements requirements | Status |
|---|---|---|---|
| M1 – Login and roles | `authRoutes`, `authService`, `authMiddleware`, `requireRole`; `LoginPage`, `ProtectedRoute`, `Layout` (menu per role), session expiry in `api.js` | FR-M1-01 … FR-M1-07 | Done (v0.1) |
| M2 – Linking specialists | `childRoutes`, `linkService`, `requireChildAccess` middleware; `LinkedSpecialistsPage`, `ChildListPage` | FR-M2-01 … FR-M2-07 | Done (v0.1) |
| M3 – Weekly schedule | `eventRoutes`, `eventService` (shared `weekRange`); `WeeklyView`, `EventForm`, `week.js` | FR-M3-01 … FR-M3-07 | Done (v0.1) |
| M4 – Tasks | `taskRoutes`, `taskService`; `TasksPage` (assign + assigner's list), `ChildTasksPage` | FR-M4-01 … FR-M4-07 | Done (v0.1) |
| M5 – Specialist entries | `entryRoutes`, `entryService`; `EntriesPage` (entry form, list and inline edit in one page) | FR-M5-01 … FR-M5-05 | Done (Sprint 3) |
| M6 – Documents | `documentRoutes`, `documentService`, `uploadDocument` middleware (multer); `DocumentsPage` | FR-M6-01 … FR-M6-06 | Done (v0.2) |
| M7 – Weekly statistics | `statsRoutes`, `statsService` (reuses `weekRange` and `AREAS`); `StatsPanel` | FR-M7-01 … FR-M7-03 | Sprint 3 (in review) |
| M8 – Role-based AI summary | `summaryRoutes`, `summaryService`, `aiClient` (real + mock, with the prompt templates for parent and specialist); `AiSummaryCard` (no page of its own, shown under the statistics on `/stats`) | FR-M8-01 … FR-M8-08 | Sprint 3 (backend in review, card in progress) |

### Frontend pages and access

The menu shows each role only its own pages (FR-M1-03); `ProtectedRoute` sends other roles to the home page. The API enforces the same rules (NFR-02).

| Path | Page | Parent | Specialist | Child |
|---|---|---|---|---|
| `/` | Welcome | ✓ | ✓ | ✓ |
| `/specialists` | Linked specialists | ✓ | | |
| `/children` | My children | | ✓ | |
| `/tasks` | Assign tasks, assigner's task list | ✓ | ✓ | |
| `/my-tasks` | Child's own tasks, mark as done | | | ✓ |
| `/schedule` | Weekly schedule (read-only for the child) | ✓ | ✓ | ✓ |
| `/entries` | Specialist entries (specialist adds and edits, parent reads only) | ✓ | ✓ | |
| `/stats` | Weekly statistics and, below them, the AI summary card for the same child and week | ✓ | ✓ | |
| `/documents` | Upload, list and download documents | ✓ | ✓ | |

The AI summary card (`AiSummaryCard`) has no page or menu item of its own. It uses the child and the week selected on the statistics page: "Özet oluştur" requests the summary, and the card shows the "AI-generated" badge with a note that it is only a suggestion, the source records with their type, and the "Faydalı" / "Hatalı" feedback buttons. The card is reset when the child or the week changes, so an old summary is never shown for another week.

### AI module (`aiClient`) and summary generation

`aiClient` is the only code that reaches the AI; no other module calls the provider directly (FR-M8-07). `summaryService` loads the records, `aiClient` turns them into text.

- **Modes.** `AI_MODE=mock` is the default and returns a fixed text built from the record counts, without any network request. `AI_MODE=real` calls the LLM API with `ANTHROPIC_API_KEY` from `.env` (model from `AI_MODEL`, 20-second timeout). When `NODE_ENV=test` the mock is always used, so tests and CI never send a real request. A failed real call returns 502; a missing key returns 503.
- **Prompts.** The parent and the specialist have separate prompt templates (FR-M8-02). Both contain the instruction "Karar verme, teşhis veya tedavi önerme." (do not make a decision, do not suggest a diagnosis or treatment) (FR-M8-06). The records are marked as data, so an instruction written inside a note is not followed.
- **Records sent to the AI.** `summaryService` selects the records of the chosen week (Monday to Sunday, same rule as M7) that the requesting role may see (FR-M8-05): events, tasks and entries for a parent and for a linked specialist. A child cannot request a summary. Record ids are not sent to the AI. A week without records gets a fixed "no records" text and no AI call.
- **Sources.** Each summary stores the records it is based on in `SUMMARY_SOURCE` (type, id and the title at that time), and the API returns them with the summary (FR-M8-04).
- **Feedback.** The user who requested a summary marks it `helpful` or `incorrect` and can change the mark later (FR-M8-08).

---

## 3. Data Model

```mermaid
erDiagram
    USER ||--o{ CHILD : "parent of"
    USER ||--o| CHILD : "is child account of"
    CHILD ||--o{ SPECIALIST_LINK : has
    USER ||--o{ SPECIALIST_LINK : "linked as specialist"
    CHILD ||--o{ EVENT : has
    CHILD ||--o{ TASK : has
    CHILD ||--o{ ENTRY : has
    CHILD ||--o{ DOCUMENT : has
    CHILD ||--o{ AI_SUMMARY : has
    AI_SUMMARY ||--o{ SUMMARY_SOURCE : "based on"
    USER {
        int id
        string name
        string email
        string password_hash
        string role
    }
    CHILD {
        int id
        string name
        int parent_id
        int user_id
    }
    SPECIALIST_LINK {
        int id
        int child_id
        int specialist_id
        string specialist_type
    }
    EVENT {
        int id
        int child_id
        string title
        datetime starts_at
        int created_by
    }
    TASK {
        int id
        int child_id
        string title
        string description
        string area
        date due_date
        string status
        int assigned_by
    }
    ENTRY {
        int id
        int child_id
        int specialist_id
        date entry_date
        string text
        boolean edited
    }
    DOCUMENT {
        int id
        int child_id
        string file_name
        string file_type
        string stored_name
        int size
        int uploaded_by
        datetime uploaded_at
    }
    AI_SUMMARY {
        int id
        int child_id
        int requested_by
        string reader_role
        date week_start
        string text
        string feedback
    }
    SUMMARY_SOURCE {
        int id
        int summary_id
        string record_type
        int record_id
        string title
    }
```

---

## 4. API / Interfaces

All endpoints except login require a JWT. `:childId` endpoints return 403 for a specialist who is not linked to the child and for a child who is not that child.

| Method | Endpoint | Description | Module |
|---|---|---|---|
| POST | `/api/auth/login` | Log in with email and password, returns JWT and role | M1 |
| GET | `/api/auth/me` | Current user and role | M1 |
| GET | `/api/children` | Children visible to the current user | M2 |
| GET | `/api/children/:childId/specialists` | List linked specialists | M2 |
| POST | `/api/children/:childId/specialists` | Link a specialist by email and type (parent) | M2 |
| DELETE | `/api/children/:childId/specialists/:specialistId` | Unlink a specialist (parent) | M2 |
| GET | `/api/children/:childId/events?week=` | Events of one week (Monday to Sunday), sorted by start time: `{ week, events: [{ id, title, startsAt, createdBy }] }`. `week` is any date in the week as `YYYY-MM-DD` (default this week) and the response's `week` is its Monday; `startsAt` is local time as `YYYY-MM-DDTHH:MM`. Parent, linked specialist and the child; 400 for an invalid week | M3 |
| POST | `/api/children/:childId/events` | Add an event. Body `{ title, startsAt }`: `title` 1–120 characters, `startsAt` as `YYYY-MM-DDTHH:MM`. Returns 201 `{ event }`; parent and linked specialist only (child gets 403), invalid input gets 400 | M3 |
| GET | `/api/children/:childId/tasks` | List tasks sorted by due date: `{ tasks: [{ id, title, description, area, dueDate, status, assignedBy }] }`. Parent and linked specialist see all tasks of the child, the child sees only their own | M4 |
| POST | `/api/children/:childId/tasks` | Assign a task. Body `{ title, description?, area, dueDate }`: `title` 1–120 characters, `description` up to 1000, `area` one of `language`, `social`, `motor`, `dueDate` as `YYYY-MM-DD`. The task starts as `open`. Returns 201 `{ task }`; parent and linked specialist only (child gets 403), invalid input gets 400 | M4 |
| PATCH | `/api/children/:childId/tasks/:taskId/done` | Mark a task as done and return `{ task }`; a task that is already done is returned unchanged. Child only (other roles get 403); 404 if the task does not belong to this child | M4 |
| GET | `/api/children/:childId/entries` | List entries, newest first: `{ entries: [{ id, entryDate, text, edited, specialistId, specialistName }] }`; parent and linked specialist see all entries, child gets 403 | M5 |
| POST | `/api/children/:childId/entries` | Add an entry. Body `{ text, entryDate? }`: `text` 1–2000 characters, `entryDate` as `YYYY-MM-DD` (default today). Returns 201 `{ entry }`; linked specialist only (parent and child get 403), invalid input gets 400 | M5 |
| PUT | `/api/children/:childId/entries/:entryId` | Edit an entry with the same body; sets `edited` to true and returns `{ entry }`. Only the specialist who wrote it (another specialist gets 403); 404 if the entry does not belong to this child | M5 |
| GET | `/api/children/:childId/documents` | List documents, newest first: `{ documents: [{ id, fileName, fileType, size, uploadedBy, uploaderName, uploadedAt }] }`. Parent and linked specialist only (child gets 403) | M6 |
| POST | `/api/children/:childId/documents` | Upload one file as `multipart/form-data` in the field `file`. PDF, PNG and JPEG are accepted, checked by the first bytes of the file and not only by the reported type; at most 5 MB. The file is stored under a random name and the original name is kept in the database. Returns 201 `{ document }`; parent and linked specialist only (child gets 403, nothing is written to disk), no file or another type gets 400, a larger file gets 413 | M6 |
| GET | `/api/children/:childId/documents/:documentId/download` | Download the file as an attachment under its original name. Parent and linked specialist only (child gets 403); 404 if the document does not belong to this child or the file is missing | M6 |
| GET | `/api/children/:childId/stats?week=` | Completion rate in total and by area: `{ week, total: { assigned, done, rate }, byArea: [{ area, assigned, done, rate }] }`, rate in whole percent; parent and linked specialist only | M7 |
| POST | `/api/children/:childId/summaries` | Generate the weekly AI summary for the current role. Body `{ week? }` (any date in the week as `YYYY-MM-DD`, default this week). Returns 201 `{ summary: { id, text, readerRole, weekStart, sources: [{ recordType, recordId, title }] } }`, where `weekStart` is the Monday of the week. Parent and linked specialist only (child gets 403); 400 for an invalid week, 502 if the AI request fails, 503 if the AI is not configured. This response shape is fixed because the summary card and the Flow 3 test depend on it | M8 |
| POST | `/api/summaries/:summaryId/feedback` | Mark a summary as helpful or incorrect. Body `{ feedback: "helpful" \| "incorrect" }`, returns `{ summary, feedback }`. Only the user who requested the summary; 404 for any other summary, 400 for another value, 403 if the user no longer has access to the child | M8 |

---

## 5. Critical Flows

### Flow 1: Parent links and unlinks a specialist

```mermaid
sequenceDiagram
    actor Parent
    actor Specialist
    Parent->>Frontend: enter specialist email and type
    Frontend->>Backend: POST /children/:id/specialists
    Backend->>Database: find specialist by email
    Database-->>Backend: specialist or none
    Backend->>Database: insert SPECIALIST_LINK
    Backend-->>Frontend: 201 (or 404 for unregistered email)
    Frontend-->>Parent: specialist listed
    Parent->>Frontend: unlink and confirm
    Frontend->>Backend: DELETE /children/:id/specialists/:sid
    Backend->>Database: delete SPECIALIST_LINK
    Specialist->>Backend: GET /children/:id/tasks
    Backend-->>Specialist: 403 (no link)
```

### Flow 2: Task assignment and completion

```mermaid
sequenceDiagram
    actor Specialist
    actor Child
    Specialist->>Frontend: fill task form
    Frontend->>Backend: POST /children/:id/tasks
    Backend->>Database: check link, insert TASK (open)
    Backend-->>Frontend: 201
    Child->>Frontend: mark task as done
    Frontend->>Backend: PATCH /children/:id/tasks/:tid/done
    Backend->>Database: check own task, set status done
    Backend-->>Frontend: 200
    Specialist->>Frontend: open task list
    Frontend->>Backend: GET /children/:id/tasks
    Backend-->>Frontend: tasks with status done
```

### Flow 3: Role-based AI summary

```mermaid
sequenceDiagram
    actor Parent
    Parent->>Frontend: request weekly summary
    Frontend->>Backend: POST /children/:id/summaries
    Backend->>Database: load records the role may see
    Database-->>Backend: entries, tasks, events
    Backend->>AI module: prompt for role + records
    AI module-->>Backend: summary text (real or mock)
    Backend->>Database: save AI_SUMMARY + SUMMARY_SOURCE
    Backend-->>Frontend: summary with its sources (record type, id, title)
    Frontend-->>Parent: card labelled "AI-generated" with its source records and feedback buttons
```

---

## 6. User Interface

| Screen | Image | Module |
|---|---|---|
| Login | ![Login screen](img/login.png) | M1 |
| Parent – weekly statistics with the AI summary card (`/stats`) | ![Parent weekly statistics with AI summary](img/parent-dashboard.png) | M7, M8 |
| Weekly schedule (`/schedule`, read-only for the child) | ![Weekly schedule](img/weekly-schedule.png) | M3 |
| Parent – linked specialists (`/specialists`) | ![Parent linked specialists](img/parent-specialists.png) | M2 |
| Parent – documents (`/documents`) | ![Parent documents](img/parent-documents.png) | M6 |
| Specialist – entries (`/entries`): add and edit observation notes | ![Specialist entries](img/specialist-entry.png) | M5 |
| Specialist – assigning and tracking tasks (`/tasks`) | ![Specialist tasks](img/specialist-tasks.png) | M4 |
| Child – my tasks (`/my-tasks`) | ![Child my tasks](img/child-tasks.png) | M1, M4 |

---

## 7. Change Log

| Date | Change | By |
|---|---|---|
| 2026-10-18 | First version | TriCore |
| 2026-11-24 | Module table updated to the implemented components with status; frontend pages and access table added; stats response documented (TRI-47) | Çağrı Anuk |
| 2026-11-29 | M5 and M8 documented as implemented: `/entries` page, entries and summary API request and response details, AI module section (modes, prompts, record filtering, sources, feedback), `SUMMARY_SOURCE.title` (TRI-47) | Furkan Akyol |
| 2026-12-06 | Final version (TRI-47): M3, M4 and M6 API rows with request and response details; M6 marked done with `/documents` in the pages table; place of the AI summary card on `/stats`; `DOCUMENT.stored_name` and `DOCUMENT.size`; file uploads in the technology stack; architecture text matches the code (no repository layer); UI table matches the real pages | Cem Çiftçi |
| 2026-12-06 | User interface screenshots added for all eight screens, taken from the running app with the seed data (TRI-47) | Çağrı Anuk |
| 2026-12-14 | Weekly schedule screenshot updated with the "Bugün" mark of TRI-59; the top menu wraps on phone-width screens | Çağrı Anuk |
