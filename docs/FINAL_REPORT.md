# Final Report – TriCore

**Course:** SENG 383 Software Project III, Fall 2026  
**Team:** TriCore (Section 1, Group 2) – Çağrı Anuk (contact person), Cem Çiftçi, Furkan Akyol  
**Repository:** https://github.com/cagrianukk/seng-383  
**Jira:** https://tricore-seng383.atlassian.net/jira/software/projects/TRI/boards/3  
**Demo video:** https://youtu.be/Npd55mXB7r8  
**Release:** [`v1.0`](https://github.com/cagrianukk/seng-383/releases/tag/v1.0) (15 December 2026)

---

## 1. Introduction

TriCore is a web-based decision support platform that brings parents, specialists and children together around one shared weekly schedule, task list and record of observations. A role-based AI summary reads the week's records and gives the parent or the specialist a short overview. The AI only supports decisions: every summary is labelled "AI-generated", lists the records it is based on and is shown as a suggestion; a person always decides.

Three roles use the system:

| Role | What they do |
|---|---|
| Parent | Links specialists to their child, manages the schedule, assigns tasks, uploads documents, reads statistics and the AI summary |
| Specialist | Sees the children linked to them, assigns tasks, writes observation entries, reads statistics and the AI summary |
| Child | Sees their own schedule and tasks and marks tasks as done |

The work was split into eight modules (M1–M8) and delivered in four releases: the walking skeleton `v0.0` (Week 6), `v0.1` with M1–M4 at the mid-term (Week 8), `v0.2` with M1–M8 (Week 10) and `v1.0` (Week 12).

## 2. Requirements

The full requirements are in [SRS.md](SRS.md). In short:

| Module | Summary |
|---|---|
| M1 – Login and roles | JWT login, a menu per role, access rules enforced in the API, automatic log out on an expired token |
| M2 – Linking specialists | The parent links a registered specialist by e-mail and type and can unlink them; a specialist sees only linked children |
| M3 – Weekly schedule | Events by week, Monday to Sunday; read-only for the child |
| M4 – Tasks | Parent and linked specialists assign tasks with a development area and due date; the child marks them done |
| M5 – Specialist entries | Dated observation entries by linked specialists, marked "edited" after a change; not visible to the child |
| M6 – Documents | Upload of PDF, PNG and JPEG files up to 5 MB, list and download; not visible to the child |
| M7 – Weekly statistics | Task completion rate for a selected week, in total and by development area |
| M8 – Role-based AI summary | Weekly summary per role, labelled and linked to its sources, with a mock mode for tests and CI |

Three critical flows have acceptance criteria and end-to-end tests: Flow 1 (linking and unlinking a specialist), Flow 2 (task assignment and completion) and Flow 3 (role-based AI summary).

## 3. Architecture and design

The design is in [SDD.md](SDD.md), with screenshots of every screen.

- **Three tiers:** React single-page frontend (Vite), Node.js + Express REST API, SQLite database.
- **Access control in the API, not only in the menu.** Every request passes `authMiddleware` (valid JWT, else 401), `requireRole` (allowed role, else 403) and `requireChildAccess` (the parent's own child, a linked specialist or the child itself, else 403). A request that skips the frontend gets the same answer (NFR-02).
- **Routes and services.** Each module has a route file and a service file in the backend and a page in the frontend; the services hold the business rules and the SQL.
- **Security details.** Passwords are hashed with bcrypt and never returned; uploaded files are stored under random names and checked by their first bytes; the AI receives no record IDs and only records the requesting role may see.
- **Data.** Only synthetic seed data (NFR-03): four demo users, one child, and events, tasks and entries for the current week.

## 4. Modules

### 4.1 M1 – Login and roles (Çağrı)

The backend login endpoint (`POST /api/auth/login`) checks the password with bcrypt and returns a JWT with the user's role; `GET /api/auth/me` restores the session after a reload. The frontend keeps the token in `localStorage` and sends it with every request. `requireRole` returns 403 when a role is not allowed for an endpoint. Each role sees only its own menu (`NAV_ITEMS`), and `ProtectedRoute` sends other roles to the home page, which lists the role's pages with a short description. When any request returns 401, `api.js` removes the token and the app returns to the login page with "Oturumunuzun süresi doldu"; "Çıkış" logs out at any time.

*Tests:* `requireRole` unit tests, App and Layout tests in Vitest, and the M1 end-to-end test (wrong password, menu per role, log out, session ending on 401).

### 4.2 M2 – Linking specialists (Çağrı)

The parent enters a specialist's e-mail and type (teacher, psychologist, doctor, special education teacher, coach) on **Uzmanlar**. The API answers 404 for an e-mail that is not a registered specialist, 409 if the specialist is already linked and 400 for an unknown type. Unlinking asks for confirmation. `requireChildAccess` reads the links on every request, so a specialist loses access to the child the moment the link is removed. Specialists see their linked children on **Çocuklarım**.

*Tests:* API tests for every rule above and Flow 1 end to end (link, see the child, unlink, lose access).

### 4.3 M3 – Weekly schedule (Cem)

`GET /api/children/:childId/events?week=` returns the child's events for the week that starts on the given Monday, sorted by start time; without `week` the current week is used (FR-M3-02). `POST /api/children/:childId/events` adds an event with a title of at most 120 characters and a start in the form `YYYY-MM-DDTHH:MM`. A missing title or an invalid date or time gets 400 (FR-M3-06). The parent and linked specialists can add events; the child can only read them and gets 403 from the API (FR-M3-01, FR-M3-05). A week runs from Monday to Sunday. The backend function `weekRange` computes the week and is shared with the statistics and the AI summary, so all three count the same days. Dates are calculated in UTC, so a daylight saving change does not move an event to another day.

The **Takvim** page opens on the current week and lists the seven days with their dates. Each event appears under its day with its time. "← Önceki hafta" and "Sonraki hafta →" change the week. "Bu haftaya dön" brings the user back to the current week, and today's day is marked "Bugün". An empty week shows "Bu hafta etkinlik yok." instead of an error (FR-M3-07). The parent and the specialist see the "Etkinlik ekle" form under the list. When an event is added to another week, the page moves to that week so the new event is visible at once. The child sees the same list without the form (FR-M3-03).

*Tests:* API tests for listing by week, week boundaries, sorting, validation and access for every role; Vitest tests for the weekly view (right day and time, week buttons, today's mark, form only for the parent and the specialist); and the M3 end-to-end test (event on the right day, previous/next week, moving to the week of a new event, read-only view for the child and 403 from the API).

### 4.4 M4 – Tasks (Furkan; child's task page by Çağrı)

The Tasks API is scoped to a child. `GET /api/children/:childId/tasks` lists that child's tasks by due date; `POST /api/children/:childId/tasks` lets a parent or linked specialist assign one; and `PATCH /api/children/:childId/tasks/:taskId/done` lets the child mark their own task complete (FR-M4-01–05). The API checks child access on every request. A task has a required title (maximum 120 characters), optional description (maximum 1,000 characters), one of three development areas (`language`, `social`, `motor`) and a valid `YYYY-MM-DD` due date. New tasks always start as `open`; completion changes the status to `done` and is idempotent. Invalid input returns 400, an unauthorized role returns 403, and a missing or other child's task returns 404.

The parent and specialist **Görevler** form collects the title, description, development area and due date. The list shows only tasks assigned by the current user, with the current status. The child's **Görevlerim** page (`/my-tasks`) lists only the child's own tasks with area and due date, open ones first, and "Tamamladım" marks a task as done (FR-M4-02, FR-M4-03). Dates are displayed as `DD.MM.YYYY` in the UI while API and database dates remain ISO.

*Tests:* Jest/Supertest tests cover validation, child scoping, role permissions, task creation and idempotent completion; Vitest tests cover the task form and assigned-task list; Flow 2 covers assignment and completion end to end.

### 4.5 M5 – Specialist entries (Furkan)

The Entries API stores dated observations written by a specialist. `GET /api/children/:childId/entries` is available to the parent and linked specialists and returns the newest entries first. `POST /api/children/:childId/entries` and `PUT /api/children/:childId/entries/:entryId` are restricted to a linked specialist (FR-M5-01, FR-M5-02). The API checks child access and verifies that the specialist editing an entry is its author. Children cannot access entries; parents have read-only access (FR-M5-03, FR-M5-04).

An entry contains its date and observation text. If no date is supplied, the backend uses the local current date. Dates must be real calendar dates in `YYYY-MM-DD` format; the note text is required and limited to 2,000 characters. After a successful edit, the backend sets `edited=true`, which the UI displays as **Düzenlendi**. This flag indicates that an entry was changed; it is not a full version-by-version audit history.

On **Uzman notları**, a linked specialist can add entries and edit only their own entries. The parent can read the shared list but does not see the add/edit controls. The child has no menu entry and is blocked by the API.

*Tests:* Jest/Supertest tests cover date/text validation, sorting, permissions, author-only editing and the edited flag; Vitest tests cover the specialist form and parent read-only view; the M5 end-to-end test checks add, edit and role restrictions.

### 4.6 M6 – Documents (Cem)

The parent and linked specialists upload files on **Dokümanlar** (`POST /api/children/:childId/documents`). Only PDF, PNG and JPEG files of at most 5 MB are accepted (FR-M6-01). The backend checks the type in two ways: the declared type of the file and its first bytes (the file signature). A text file renamed to `.pdf` is therefore also rejected with 400 (FR-M6-02), and a file over 5 MB gets 413 (FR-M6-06). Each file is stored on disk under a random UUID name, outside the database, so a user-chosen name cannot overwrite another file. The original name, type, size, uploader and date go into the `DOCUMENT` table. Turkish characters in file names are kept.

The list (`GET /api/children/:childId/documents`) shows the name, type, size, uploader and date of each document, newest first (FR-M6-03). "İndir" downloads a document through `GET /api/children/:childId/documents/:documentId/download` (FR-M6-04). A plain link cannot send the JWT, so the frontend fetches the file with the token and saves it from the browser. All document endpoints are limited to the parent and linked specialists. The child has no menu item and gets 403 from the API (FR-M6-05).

*Tests:* API tests for allowed and rejected types, the file signature check, the size limit (a rejected file is not left on disk), Turkish file names, sorting, downloads and access for every role; Vitest tests for the page (list, checks in the browser before upload, error messages, download); and the M6 end-to-end test (upload, list, download by a linked specialist, wrong type rejected, child without access).

### 4.7 M7 – Weekly statistics (Çağrı)

`GET /api/children/:childId/stats?week=` returns the number of assigned and done tasks and the completion rate for the selected week, in total and for each development area (language, social, motor). A week runs from Monday to Sunday and a task counts in the week of its due date (FR-M7-01); the week logic is shared with the weekly schedule. A week without tasks returns zeros, not an error (FR-M7-03). The **İstatistik** page shows the total rate and one bar per area, with previous/next week buttons; it is open to the parent and linked specialists, and the AI summary card sits below it.

*Tests:* API tests for totals, areas, week boundaries and roles; Vitest tests for the panel; Flow 2 checks that the weekly rate counts a newly completed task.

### 4.8 M8 – Role-based AI summary (Furkan, card by Cem)

**Backend – AI client and summary API (Furkan).** The `aiClient` module is the single point of contact with the AI provider. `AI_MODE=mock` is the default, and tests always force mock mode even if `AI_MODE=real` is set. The mock response is deterministic, uses only record counts and does not make a network request. Real mode uses the configured provider key and model; missing configuration returns 503, while provider/network failures or an empty response return 502.

The client builds different system prompts for parents and specialists. Both prompts require Turkish plain text, limit the summary length, restrict it to supplied records, ignore instructions embedded in records and explicitly prohibit decisions, diagnoses and treatment recommendations (FR-M8-02, FR-M8-06, FR-M8-07). The summary service selects only the requested child's records for the selected Monday–Sunday week. It sends the AI the record type, date, title and relevant descriptive fields, but not database record IDs. The source IDs are stored separately in `SUMMARY_SOURCE` and returned with the summary, so the UI can show which events, tasks and specialist notes were used (FR-M8-04, FR-M8-05).

The API response contains `id`, `text`, `readerRole`, `weekStart` and `sources`; `weekStart` and persisted dates remain ISO (`YYYY-MM-DD`). Only dates presented in the AI prompt/output and specialist-note source titles are formatted as `DD.MM.YYYY`. A week with no records returns a fixed empty-week message without calling the AI. The feedback endpoint lets the requesting user mark their own summary as `helpful` or `incorrect` (FR-M8-08).

The AI summary card has no page of its own. It sits under the statistics on **İstatistik**, so it is open to the parent and linked specialists and uses the child and week selected there. When either changes, the card starts empty again, so a summary of one week is never shown under another week. "Özet oluştur" asks the API for a summary of the selected week. The card then shows the text with an "AI-generated" badge and the note that the text is only a suggestion and the decision belongs to the reader (FR-M8-03). Under it, "Kaynak kayıtlar" lists the events, tasks and specialist entries the summary is based on, each with its type (FR-M8-04). "Faydalı" and "Hatalı" send the reader's feedback, and the chosen button stays marked (FR-M8-08). "Yeniden oluştur" asks for a new summary.

*Tests:* Vitest tests for the card (badge, sources, empty sources, feedback, a new summary resetting the feedback, error messages), a statistics page test checking that the card resets when the week changes, and Flow 3 end to end.

## 5. Testing and continuous integration

| Level | Tool | Tests (`v1.0`) | Branch coverage |
|---|---|---|---|
| Backend API | Jest + Supertest | 231 | 87.7% |
| Frontend | Vitest + Testing Library | 98 | 82.3% |
| End to end | Playwright | 19 (Flow 1, Flow 2, Flow 3, M1, M3, M5, M6) | not measured |

Branch coverage was measured locally on 1 January 2027 over all files in `src/`; the target for `v1.0` is 60%. CI runs the tests but does not check coverage.

GitHub Actions runs all three levels on every pull request and on every push to `main`; the AI runs in mock mode, so CI never calls a real AI service. The end-to-end tests start the backend and frontend themselves with a fresh database and the seed data. The README maps every module M1–M8 to its end-to-end test.

## 6. Project management

- **Jira:** one epic per module (M1–M8) and per PMP section, stories per task, four sprints (Sprint 1: walking skeleton; Sprint 2: M1–M4 and `v0.1`; Sprint 3: M5–M8 and `v0.2`; Sprint 4: tests, fixes and `v1.0`, extended to 3 January for the demo video and this report).
- **GitHub:** one branch per story named after its Jira key (`TRI-41-stats-api`), merged through pull requests with green CI, 20 of the first 51 with an approving review from a teammate; releases tagged on `main`.
- **PMP:** [PMP.md](PMP.md) holds the plan and a progress review per release, with Jira board screenshots.

## 7. Team contributions

| Member | Main work |
|---|---|
| Çağrı Anuk | Repository, CI and README; SRS, SDD and PMP; M1 roles and session handling; M2 linking specialists; M7 statistics; child's task page; demo data; end-to-end tests (Flow 1–3, M1, M6); releases and Jira |
| Cem Çiftçi | Frontend skeleton and login page; M3 weekly schedule; M6 documents; AI summary card; SRS/SDD final review |
| Furkan Akyol | Backend skeleton and login; M4 tasks API and form; M5 specialist entries; M8 AI client and summary API; PMP-6 retrospective |

## 8. Use of AI tools

- **Çağrı Anuk** used Claude Code (Anthropic) throughout the project: writing and testing code, reviewing and merging pull requests, writing the project documents and this report, keeping Jira up to date, and preparing the demo script.
- **Furkan Akyol** used Claude Code for the modules in their part (M4, M5, M8), as noted in their pull requests.
- **Cem Çiftçi** used Claude (Anthropic) as an assistant during the project.

AI-assisted code went through the same pull requests and CI checks as all other code. Each member is responsible for the modules listed under their name in section 7.

## 9. Conclusion

TriCore `v1.0` covers all eight planned modules. A parent, a linked specialist and a child can work on the same week: events, tasks, observation entries and documents are kept in one place, the statistics show how the week went, and the AI summary gives a short overview with its source records. Access rules are enforced in the API for every role, and every module has an end-to-end test that runs in CI.

**What worked well.** The walking skeleton gave all three of us the same base early. Agreeing on the API contracts before coding let backend and frontend work go on in parallel. One Jira story, branch and pull request per task made it clear who was doing what, and running the tests on every pull request caught conflicts and defects before they reached `main`.

**What we would do differently.** Work piled up before the mid-term and again in the last week of Sprint 4; we would open smaller pull requests earlier and spread the work over the sprint. We would also set up the project on every computer in the first week, because a `better-sqlite3` problem on Windows appeared only when coding started, and mark dependencies between Jira tasks. The full retrospective is in [PMP.md](PMP.md).

**Limits and next steps.** The demo, the tests and CI use the mock mode of the AI module, which writes a fixed text from record counts; the real mode calls the Claude API and needs an API key. This differs from the assignment, which names the Gemini API or GitHub Models; the provider is used only in `aiClient`, so changing it affects that one module and its tests. Before real use, the quality of real summaries should be evaluated together with specialists. The project uses only synthetic data and runs locally with SQLite; real children's data would require a hosted deployment, a data protection review and an account registration flow.
