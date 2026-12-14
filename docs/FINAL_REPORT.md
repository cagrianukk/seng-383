# Final Report – TriCore

**Course:** SENG 383 Software Project III, Fall 2026  
**Team:** TriCore (Section 1, Group 2) – Çağrı Anuk (contact person), Cem Çiftçi, Furkan Akyol  
**Repository:** https://github.com/cagrianukk/seng-383  
**Jira:** https://tricore-seng383.atlassian.net/jira/software/projects/TRI/boards/3  
**Demo video:** *(link added by TRI-62)*  
**Release:** `v1.0` *(tagged in Week 12)*

> Status: draft. Sections marked *To be written* are filled by the person named there; Çağrı puts the report together.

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

*Tasks API and task form to be written by Furkan (TRI-60).*

The child's **Görevlerim** page (`/my-tasks`) lists only the child's own tasks with area and due date, open ones first, and "Tamamladım" marks a task as done (FR-M4-02, FR-M4-03). Flow 2 tests assignment and completion end to end.

### 4.5 M5 – Specialist entries (Furkan)

*To be written by Furkan (TRI-60).*

### 4.6 M6 – Documents (Cem)

The parent and linked specialists upload files on **Dokümanlar** (`POST /api/children/:childId/documents`). Only PDF, PNG and JPEG files of at most 5 MB are accepted (FR-M6-01). The backend checks the type in two ways: the declared type of the file and its first bytes (the file signature). A text file renamed to `.pdf` is therefore also rejected with 400 (FR-M6-02), and a file over 5 MB gets 413 (FR-M6-06). Each file is stored on disk under a random UUID name, outside the database, so a user-chosen name cannot overwrite another file. The original name, type, size, uploader and date go into the `DOCUMENT` table. Turkish characters in file names are kept.

The list (`GET /api/children/:childId/documents`) shows the name, type, size, uploader and date of each document, newest first (FR-M6-03). "İndir" downloads a document through `GET /api/children/:childId/documents/:documentId/download` (FR-M6-04). A plain link cannot send the JWT, so the frontend fetches the file with the token and saves it from the browser. All document endpoints are limited to the parent and linked specialists. The child has no menu item and gets 403 from the API (FR-M6-05).

*Tests:* API tests for allowed and rejected types, the file signature check, the size limit (a rejected file is not left on disk), Turkish file names, sorting, downloads and access for every role; Vitest tests for the page (list, checks in the browser before upload, error messages, download); and the M6 end-to-end test (upload, list, download by a linked specialist, wrong type rejected, child without access).

### 4.7 M7 – Weekly statistics (Çağrı)

`GET /api/children/:childId/stats?week=` returns the number of assigned and done tasks and the completion rate for the selected week, in total and for each development area (language, social, motor). A week runs from Monday to Sunday and a task counts in the week of its due date (FR-M7-01); the week logic is shared with the weekly schedule. A week without tasks returns zeros, not an error (FR-M7-03). The **İstatistik** page shows the total rate and one bar per area, with previous/next week buttons; it is open to the parent and linked specialists, and the AI summary card sits below it.

*Tests:* API tests for totals, areas, week boundaries and roles; Vitest tests for the panel; Flow 2 checks that the weekly rate counts a newly completed task.

### 4.8 M8 – Role-based AI summary (Furkan, card by Cem)

*AI client and summary API to be written by Furkan (TRI-60).*

The AI summary card has no page of its own. It sits under the statistics on **İstatistik**, so it is open to the parent and linked specialists and uses the child and week selected there. When either changes, the card starts empty again, so a summary of one week is never shown under another week. "Özet oluştur" asks the API for a summary of the selected week. The card then shows the text with an "AI-generated" badge and the note that the text is only a suggestion and the decision belongs to the reader (FR-M8-03). Under it, "Kaynak kayıtlar" lists the events, tasks and specialist entries the summary is based on, each with its type (FR-M8-04). "Faydalı" and "Hatalı" send the reader's feedback, and the chosen button stays marked (FR-M8-08). "Yeniden oluştur" asks for a new summary.

*Tests:* Vitest tests for the card (badge, sources, empty sources, feedback, a new summary resetting the feedback, error messages), a statistics page test checking that the card resets when the week changes, and Flow 3 end to end.

## 5. Testing and continuous integration

| Level | Tool | Tests (14 December) |
|---|---|---|
| Backend API | Jest + Supertest | 231 |
| Frontend | Vitest + Testing Library | 94 |
| End to end | Playwright | 13 (Flow 1, Flow 2, Flow 3, M1, M6; M3 and M5 in Sprint 4) |

GitHub Actions runs all three levels on every pull request and on every push to `main`; the AI runs in mock mode, so CI never calls a real AI service. The end-to-end tests start the backend and frontend themselves with a fresh database and the seed data. The README maps every module M1–M8 to its end-to-end test.

## 6. Project management

- **Jira:** one epic per module (M1–M8) and per PMP section, stories per task, four two-week sprints (Sprint 1: walking skeleton; Sprint 2: M1–M4 and `v0.1`; Sprint 3: M5–M8 and `v0.2`; Sprint 4: tests, fixes and `v1.0`).
- **GitHub:** one branch per story named after its Jira key (`TRI-41-stats-api`), pull requests reviewed by a teammate and merged only with green CI; releases tagged on `main`.
- **PMP:** [PMP.md](PMP.md) holds the plan and a progress review per release, with Jira board screenshots.

## 7. Team contributions

| Member | Main work |
|---|---|
| Çağrı Anuk | Repository, CI and README; SRS, SDD and PMP; M1 roles and session handling; M2 linking specialists; M7 statistics; child's task page; demo data; end-to-end tests (Flow 1–3, M1, M6); releases and Jira |
| Cem Çiftçi | Frontend skeleton and login page; M3 weekly schedule; M6 documents; AI summary card; SRS/SDD final review |
| Furkan Akyol | Backend skeleton and login; M4 tasks API and form; M5 specialist entries; M8 AI client and summary API; PMP-6 retrospective |

## 8. Conclusion

*To be completed after the final evaluation, with the main points of the PMP-6 retrospective.*
