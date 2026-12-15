# Project Management Plan (PMP)

> The purpose of this PMP is to practice planning and tracking work in Jira. Keep it short: most of the content is a summary of what you set up in Jira.
> Keep this file at `docs/PMP.md`. Each section is one Jira epic (PMP-1 … PMP-6); mark the epic Done when the section is complete.
> Save screenshots in `docs/img/`.

| Section | Content | Required by |
|---|---|---|
| PMP-1 | Project, Jira setup, team and roles | Week 6 |
| PMP-2 | Work packages (epics) and sprint plan | Week 6 |
| PMP-3 | Progress review: mid-term (v0.1) | Mid-term evaluation (Week 8 / 9) |
| PMP-4 | Progress review: v0.2 | Week 10 |
| PMP-5 | Progress review: final (v1.0) | Final evaluation |
| PMP-6 | Retrospective | Final evaluation |

**Mapping to the course schedule.** The course schedule of 29 November 2026 numbers the PMP submissions by week, one ahead of the sections in this template. Each submission is covered by the section below:

| Course schedule | Week | Section in this file |
|---|---|---|
| PMP-1 | 4–5 | PMP-1 – Project and team |
| PMP-2 | 6 | PMP-2 – Plan |
| PMP-3 | 7 | PMP-3, draft of 14 November (progress during Sprint 2) |
| PMP-4 | 8 | PMP-3 – Progress review: mid-term (v0.1), final of 15 November |
| PMP-5 | 10 | PMP-4 – Progress review: v0.2 |
| PMP-6 | 11 | PMP-5 – Progress review: final (v1.0), first version; PMP-6 – Retrospective follows at the final evaluation |

---

## PMP-1. Project and Team

### Project and Jira Setup

**Project in one sentence:** A web-based decision support platform where parents, specialists and children share one schedule, task list and record of observations, with a role-based AI summary that supports, but never replaces, human decisions.  
**Jira project key:** TRI  
**Jira board link:** https://tricore-seng383.atlassian.net/jira/software/projects/TRI/boards/3  

### Team and Roles

| Name | Jira / GitHub username | Role |
|---|---|---|
| Çağrı Anuk (contact person) | cagrianukk | Developer |
| Cem Çiftçi | cmcftc157 | Developer |
| Furkan Akyol | 2002Furkan | Developer |

The planned collaboration with SENG 440 test students was cancelled by the instructor; the three developers also do testing and quality work.

---

## PMP-2. Plan

### Work Packages (Epics)

| Epic | Jira key | Owner | Number of tasks (now) | Planned sprint(s) |
|---|---|---|---|---|
| PMP-1 – Project and team | TRI-1 | Çağrı Anuk | 1 | Sprint 1 |
| PMP-2 – Plan | TRI-2 | Çağrı Anuk | 1 | Sprint 1 |
| PMP-3 – Progress review: mid-term | TRI-3 | Çağrı Anuk | 0 | Sprint 2 |
| PMP-4 – Progress review: v0.2 | TRI-4 | Çağrı Anuk | 0 | Sprint 3 |
| PMP-5 – Progress review: final | TRI-5 | Çağrı Anuk | 0 | Sprint 4 |
| PMP-6 – Retrospective | TRI-6 | Çağrı Anuk | 0 | Sprint 4 |
| M1 – Login and roles | TRI-7 | Çağrı Anuk | 4 | Sprint 1–2 |
| M2 – Linking specialists | TRI-8 | Çağrı Anuk | 1 | Sprint 2 |
| M3 – Weekly schedule | TRI-9 | Cem Çiftçi | 1 | Sprint 2 |
| M4 – Tasks | TRI-10 | Cem Çiftçi | 0 | Sprint 2 |
| M5 – Specialist entries | TRI-11 | Furkan Akyol | 1 | Sprint 3 |
| M6 – Documents | TRI-12 | Cem Çiftçi | 0 | Sprint 3 |
| M7 – Weekly statistics | TRI-13 | Çağrı Anuk | 0 | Sprint 3 |
| M8 – Role-based AI summary | TRI-14 | Furkan Akyol | 0 | Sprint 3 |

The epic owner is responsible for the epic and reviews its pull requests; individual tasks are assigned to all three developers so that everyone works on both frontend and backend. Epic ownership follows the SRS review split (TRI-19, TRI-20, TRI-21). Task counts are taken from Jira at the end of Sprint 1; tasks for each sprint are created at sprint planning.

### Sprint Plan

| Sprint | Weeks | Sprint goal | Ends with |
|---|---|---|---|
| Sprint 1 | 4–6 (until 8 Nov) | Set up repository, Jira, CI and project skeleton; SRS and SDD first version; basic login path from frontend to database | Walking skeleton (v0.0), Week 6 |
| Sprint 2 | 7–8 | Implement M1–M4 with API access control; first end-to-end test in CI | Release v0.1, mid-term (Week 8) |
| Sprint 3 | 9–10 | Implement M5–M8 including AI mock mode; end-to-end tests for the 3 critical flows; SRS and SDD final | Release v0.2, Week 10 |
| Sprint 4 | 11–13 | Fix defects, end-to-end test for each of M1–M8, final report with demo video | Release v1.0, final (Week 13) |

---

## PMP-3. Progress Review: Mid-term (v0.1)

Status on 2026-11-15, the day before the mid-term evaluation (Monday 16 November, Week 8). Release `v0.1` is tagged on `main`.

**Jira board screenshot:** Sprint 2 on 2026-11-15 (Sprint 1 completed, Sprint 2 started)  
![Jira board, Sprint 2](img/pmp3-board.png)

| Epic | Planned for this point | Status (Done / In progress / Not started) |
|---|---|---|
| PMP-1 – Project and team | Jira project, team and roles | Done |
| PMP-2 – Plan | Epics and sprint plan | Done |
| M1 – Login and roles | Login, JWT, role-based navigation, `requireRole` (403), log out on expired token (TRI-25, TRI-35) | Done |
| M2 – Linking specialists | Link and unlink specialists, `requireChildAccess`, Flow 1 end-to-end test in CI (TRI-26, TRI-27) | Done |
| M3 – Weekly schedule | SRS review, events API and weekly view (TRI-20, TRI-28, TRI-29) | Done |
| M4 – Tasks | Demo data, tasks API, task form, child's tasks page (TRI-34, TRI-30, TRI-31, TRI-33) | Done for v0.1; the Flow 2 end-to-end test (TRI-36) moves to Sprint 3 |

**Changes to the plan (if any):**
- The `EVENT` and `TASK` tables and the demo data were moved forward into TRI-34 so that M3 and M4 could be built in parallel on the same schema.
- The Flow 2 end-to-end test (TRI-36) moves from Sprint 2 to Sprint 3. v0.1 needs one end-to-end test in CI, which Flow 1 covers; the end-to-end tests for all three critical flows are due with v0.2 (Week 10).
- The child's task page uses `/my-tasks`, since `/tasks` is the assignment page for parents and specialists.
- Most of M3 and M4 was merged in the last two days of the sprint. For Sprint 3 we open pull requests earlier and review them as they come in, so that work does not pile up before the deadline.

---

## PMP-4. Progress Review: v0.2

Status on 2026-12-02 (Week 10), when `v0.2` was tagged on `main`. SRS and SDD get their final review and the "Final" mark in TRI-47 by the end of Week 10.

**Jira board screenshot:** Sprint 3 on 2026-12-02, after v0.2 (11 stories done; SRS/SDD final check and this review still open)  
![Jira board, Sprint 3](img/pmp4-board.png)

| Epic | Planned for this point | Status (Done / In progress / Not started) |
|---|---|---|
| M4 – Tasks | Flow 2 end-to-end test (TRI-36) | Done |
| M5 – Specialist entries | Entries API and page (TRI-37, TRI-38) | Done |
| M6 – Documents | Documents API and page (TRI-39, TRI-40) | Done |
| M7 – Weekly statistics | Stats API and panel (TRI-41, TRI-42) | Done |
| M8 – Role-based AI summary | aiClient with mock mode (TRI-43), summary API (TRI-44), summary card (TRI-45), Flow 3 end-to-end test (TRI-46) | Done |
| PMP-4 | SRS and SDD final (TRI-47), this review and release v0.2 (TRI-48) | In progress (SRS and SDD final review open) |

End-to-end tests in CI: Flow 1 (linking specialists), Flow 2 (task assignment, completion and weekly rate) and Flow 3 (AI summary), two tests each.

**Changes to the plan (if any):**
- Sprint 2 was closed two days late and Sprint 3 started one day late, both on 2026-11-24; Sprint 3 still ends on 2026-12-06.
- The AI summary card (TRI-45) moved from Furkan to Cem, so that M8's backend (Furkan) and frontend (Cem) were built in parallel. The Flow 3 end-to-end test (TRI-46) was done by Çağrı, who set up the Playwright tests.
- The Summary API response shape was fixed in TRI-44 up front, so the card and the Flow 3 test could start before the API was merged.
- The AI summary card sits under the weekly statistics page (`/stats`) instead of a page of its own, so it uses the child and week already selected there.
- The final SRS and SDD check (TRI-47) moved to Cem, the retrospective (TRI-55) to Furkan and the peer review follow-up (TRI-56) to Cem, so that the coordination work is shared.

---

## PMP-5. Progress Review: Final (v1.0)

> Final version, 2026-12-15 (Week 12), written when `v1.0` was tagged. First version 2026-12-14.

![Jira board, Sprint 4](img/pmp5-board.png)

| Epic | Planned for this point (Sprint 4) | Status (Done / In progress / Not started) |
|---|---|---|
| M1 – Login and roles | End-to-end test (TRI-52), defect fixes and home page overview (TRI-53) | Done |
| M3 – Weekly schedule | End-to-end test (TRI-49), defect fixes (TRI-59) | Done |
| M5 – Specialist entries | End-to-end test (TRI-50), defect fixes (TRI-58) | Done |
| M6 – Documents | End-to-end test (TRI-51) | Done |
| PMP-5 | This review and release v1.0 (TRI-54) | Done (`v1.0` tagged on 2026-12-15) |
| PMP-6 | Retrospective (TRI-55) | Done |
| Final report and demo | Report sections (TRI-57, TRI-60, TRI-61), demo video recorded by all three (TRI-62), final peer review (TRI-56) | In progress: all report sections written; the conclusion, demo video and peer review remain |

End-to-end tests in CI at `v1.0` (2026-12-15): Flow 1 (M2), Flow 2 (M4, M7), Flow 3 (M8), M1, M3, M5 and M6, 19 tests in all. Every module M1–M8 has an end-to-end test.

**Changes to the plan (if any):**
- Sprint 4 started on 2026-12-07 as planned. No pull requests were opened in Week 11 (7–13 December), so the M3 and M5 end-to-end tests and the defect fixes for M3–M6 and M8 move into Week 12, before `v1.0`.
- The home page now lists each role's pages with a short description (TRI-53); the end-to-end tests click menu links inside the main navigation because of it.
- The M3 and M5 end-to-end tests, the defect fixes (TRI-58, TRI-59) and the report sections were merged on 14–15 December, so `v1.0` was tagged on 2026-12-15, one day earlier than planned.
- The final peer review has no form from the instructor yet; Cem (TRI-56) follows it up and it is completed when the instructor shares it.
- AI summaries now show dates as `DD.MM.YYYY`; API and database dates stay ISO (TRI-58).
- The demo video (TRI-62) is recorded after the final evaluation, so that feedback from 21 December can be included. Sprint 4 was extended from 20 December to 3 January 2027 to cover the video and the final report.

---

## PMP-6. Retrospective

The team collected feedback from all three developers for the final evaluation. The points below summarize the practices to keep and the changes to make in a future project.

### Furkan Akyol

**What worked well**
- Defining the API contract in advance, distributing tasks based on it, and progressing step by step helped the team work in a coordinated way.

**What we would do differently**
- Avoid leaving tasks until the last day. Work should be completed and reviewed continuously throughout each sprint.

### Çağrı Anuk

**What worked well**
- Giving every task its own Jira story, Git branch, and pull request using the `TRI-xx` naming convention made ownership and progress transparent in both Jira and GitHub.
- Running backend, frontend, and end-to-end tests in CI for every pull request helped catch conflicts and defects before merging and kept the main branch stable.
- Agreeing on API contracts in advance, including response shapes for the Tasks and Summary APIs, allowed frontend and backend work to proceed in parallel.

**What we would do differently**
- Avoid leaving work until the last day. M3/M4 work accumulated near the mid-term deadline and Sprint 4 work accumulated in the final week; smaller pull requests should be opened and reviewed more frequently.
- Close and start sprints in Jira on time so the board always shows the correct active sprint.

### Cem Çiftçi

**What worked well**
- Having each epic owner review the SRS requirements for their module before coding began clarified details such as the Monday week start, task development areas and the 5 MB document limit early.
- Setting up a walking skeleton first gave everyone the same foundation and allowed all team members to contribute to backend and frontend work.

**What we would do differently**
- Everyone should set up and run the project locally during the first week by following the README; the Windows `better-sqlite3` setup issue was discovered only when implementation began.
- Mark dependencies between Jira tasks using the **Blocked by** relationship and prioritize prerequisite work. M3 could not start until specialist linking and the database tables were ready.
