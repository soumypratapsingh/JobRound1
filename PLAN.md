# Build Plan — Northwind HRMS (Antino Assessment Round 1)
**Timebox: 8–10 hours.** Companion docs: [ProblemStatement.md](./ProblemStatement.md) · [README.md](./README.md) (stack + rationale)

Scope guard (from the brief): *"A smaller scope done correctly beats a large scope that is half working."*
Priority order when time runs short: **Rule engine (M2) > Server-side RBAC (M1) > Leave workflow (M2) > Employees (M1) > Attendance/Dashboard (M3) > AI (M4) > polish (M5)**.

---

## 1. Milestones (each ends with a commit — required: "commit as you work")

### M0 — Scaffold & foundations (0.5 h) → commit `chore: scaffold`
- [ ] `npx create-next-app` (TS + App Router + Tailwind) in `northwind-hrms/`
- [ ] Add `better-sqlite3`, `zod`, `jose`, `bcryptjs`, `vitest`, `pdf-parse`, `xlsx`; `npm run setup` script (creates `data/`, runs `schema.sql`, seeds)
- [ ] `.env.example` (SESSION_SECRET, AI_API_KEY, AI_BASE_URL, AI_MODEL); `.gitignore` (`.env`, `data/`)
- [ ] Write `schema.sql` (§4 below) — nothing else
- **DoD:** 3-command quickstart boots an empty-but-valid app; db file created.

### M1 — Auth + Employees + seed (1.5–2 h) → commit `feat: auth + employees`
- [ ] `src/server/auth/`: `login.ts` (bcryptjs verify → JWT via jose → httpOnly cookie), `session.ts` (read/verify), `guards.ts` (`requireRole('hr')`, `requireSelfOrRole(...)`, `requireManagerOf(...)`) — **every guard runs inside the Route Handler = server-side enforcement**
- [ ] Employees service + routes: create, edit, deactivate (soft), search (`?q=`), assign manager
- [ ] Deactivation: login check rejects inactive users everywhere guards run; all history tables untouched
- [ ] Login page + minimal employees page (list/search/add/edit/deactivate/assign)
- [ ] Seed script: demo logins (3 roles) + placeholder 40-employee roster until the real employee file is loaded in M5
- **DoD:** An employee hitting another employee's edit endpoint via curl gets 403 **from the server**; deactivated user cannot log in.

### M2 — Rule engine + Leave workflow (2.5–3 h) → commit `feat: leave rules + workflow` (the highest-value milestone)
- [ ] `src/server/rules/leave.ts` — pure functions, no DB (§5 of README): `workingDays`, `hasOverlap`, `availableBalance`, `proRatedCredits`, `validateApplication`, `applyLifecycle`
- [ ] Tests first or immediately after (`tests/leave-rules.test.ts`, §3 below — ≥8 tests, brief needs ≥5)
- [ ] Leave service with a DB transaction around: validate → overlap check → balance check → insert
- [ ] Routes: `POST /api/leave` (self only), `GET /api/leave` (role-scoped list), `PATCH /api/leave/:id` (approve/reject — manager-of or HR), `POST /api/leave/:id/cancel`
- [ ] Leave page: apply form (with live day-count preview excluding weekends/holidays), balance card, requests table, approve/reject/cancel actions per role
- **DoD:** Applying across a holiday weekend counts only working days; overlapping/over-balance requests are rejected with clear messages; pending request reduces available balance; cancel/reject returns days. All proven by tests.

### M3 — Attendance + Dashboard (1–1.5 h) → commit `feat: attendance + dashboard`
- [ ] Mark present/absent/half-day (HR: anyone; manager: own team); unique (employee_id, date)
- [ ] Monthly view: one calendar per employee (role-scoped)
- [ ] Dashboard (role-scoped): headcount (active), today's attendance split (present/absent/half-day), pending approvals count
- **DoD:** Dashboard numbers correct against seeded data.

### M4 — AI features (1.5 h) → commit `feat: ai policy assistant + resume screening`
- [ ] `setup` extension: if policy PDF present → `pdf-parse` → split by section headings → `data/policy-index.json`
- [ ] `llm.ts` adapter: `fetch` to OpenAI-compatible endpoint; `isAiEnabled()` reads env — **single no-key chokepoint**
- [ ] Policy assistant route: retrieve top-3 sections (keyword scoring, plain rules) → LLM prompt: answer ONLY from chunks, cite section id, else verbatim **"I don't know"** → UI shows answer + cited section chip
- [ ] Resume screening route: parse JD + 5 resumes (`pdf-parse`/`mammoth`) → LLM extracts requirements (JSON) → per resume × requirement verdict with verbatim quote → **server verifies each quote literally exists in the resume text** (plain-rules anti-hallucination guard) → matrix UI
- [ ] No-key mode: routes return `AI_DISABLED`; both pages show a visible "AI disabled — no API key" banner; app otherwise unaffected
- **DoD:** With a key: 7 of 10 policy questions answered with sections, 3 unanswerable ones refused. Without a key: app runs, AI visibly disabled.

### M5 — Real seed files + polish + submission package (1–1.5 h) → commit `docs: decision log + submission`
- [ ] Load the actual attached employee + holiday files (`xlsx` package handles .xlsx/.csv); re-run seed; fix any format surprises
- [ ] Fill README §6 Decision Log (D1–D12) — the brief grades this
- [ ] Polish validation error messages (Zod messages surfaced in UI toasts)
- [ ] Record the 5-minute screen recording (login per role → add employee → mark attendance → apply leave across weekend → approve → dashboard → policy Q&A incl. a refusal → resume matrix)
- [ ] Write the one-page note: decisions made, AI tools used and for what, **two things the AI got wrong + how caught them** (collect these during M4), one-more-week list
- **DoD:** Submission checklist (§6) fully green.

---

## 2. API surface (each handler: Zod validate → guard → service)

| Method & path | Guard | Notes |
|---|---|---|
| `POST /api/auth/login` | public | bcrypt verify; rejects deactivated users |
| `POST /api/auth/logout` / `GET /api/auth/me` | session | |
| `GET /api/employees?q=` | session (scoped) | HR: all · Manager: team · Employee: self |
| `POST /api/employees` | hr | |
| `PATCH /api/employees/:id` | hr | edit, deactivate, assign manager |
| `GET /api/attendance?employeeId&month` | self-or-manager-or-hr | |
| `POST /api/attendance` | hr or manager-of | upsert by (employee, date) |
| `POST /api/leave` | self | full rule-engine validation inside a transaction |
| `GET /api/leave` | scoped | own / team / all |
| `PATCH /api/leave/:id` | manager-of or hr | approve/reject |
| `POST /api/leave/:id/cancel` | self (pending/future) or hr | returns days |
| `GET /api/dashboard` | session (scoped) | headcount, today, pending |
| `POST /api/ai/policy` | any active session | `AI_DISABLED` without key |
| `POST /api/ai/screen` | hr | `AI_DISABLED` without key |

## 3. Test plan (Vitest — targets exceed the "≥5 tests" bar)

| # | Test | Brief rule proven |
|---|---|---|
| 1 | Leave Fri→Mon over a listed holiday + weekend = 2 days | Weekends/holidays don't count |
| 2 | Overlap with **pending** request rejected; with **approved** request rejected | No-overlap rule |
| 3 | Pending request reduces available balance for a second application | Pending reserves balance |
| 4 | Request exceeding balance rejected with clear message | Cannot exceed available |
| 5 | Mid-year joiner (e.g. joined 1 Jul) gets pro-rated CL | Pro-rating |
| 6 | Cancel of pending request restores available balance | Cancel returns days |
| 7 | Reject of pending request restores available balance | Reject returns days |
| 8 | SL credited 8 on 1 Jan for the year | Sick leave grant |

Plus 2 auth-guard tests: employee calling another's record → 403; manager approving outside team → 403.

## 4. Data model (`schema.sql`)

```sql
employees(id PK, employee_code UNIQUE, name, email UNIQUE, password_hash,
          role CHECK(role IN ('hr','manager','employee')),
          manager_id FK->employees NULL,        -- feeds RBAC scoping
          join_date,                             -- feeds pro-rating
          status CHECK(status IN ('active','inactive')),  -- deactivation, history kept
          created_at)
holidays(date PK, name)                          -- feeds workingDays()
attendance(id, employee_id FK, date, status CHECK(status IN ('present','absent','half_day')),
           marked_by FK, UNIQUE(employee_id, date))
leave_requests(id, employee_id FK, type CHECK(type IN ('casual','sick')),
               start_date, end_date, days,       -- days = workingDays() result, frozen at apply
               reason, status CHECK(status IN ('pending','approved','rejected','cancelled')),
               decided_by FK NULL, decided_at NULL, applied_at,
               CHECK(days > 0))
leave_credits(employee_id FK, year, type, days, UNIQUE(employee_id, year, type))
             -- seeded by accrual logic incl. pro-rating; balance = credits − Σ(approved+pending days)
```
`days` is **frozen on the request row** at apply time (holidays added later can't silently rewrite history) — the cancel/return-days math stays exact.

## 5. Rule-engine signatures (pure, testable)

```ts
workingDays(start: Date, end: Date, holidays: Set<string>, weekend?: number[]): number
hasOverlap(candidate: Range, existing: Range[]): boolean
availableBalance(credits: number, approvedDays: number, pendingDays: number): number
proRatedCredits(joinDate: Date, year: number, type: 'casual'|'sick'): number
validateApplication(input): { ok: true; days: number } | { ok: false; error: string }
```

## 6. Submission checklist (Section 7 of the brief)

- [ ] GitHub repo link (incremental commits, no secrets)
- [ ] 3-command setup verified on the target platform(s) — or a live URL
- [ ] Demo logins for all three roles in README
- [ ] 5-minute screen recording of main flows
- [ ] One-page note: decisions / AI tools used / two AI mistakes caught / one-more-week list

## 7. Risks & mitigations

| Risk | Mitigation |
|---|---|
| `better-sqlite3` native build issue on Windows CI | Prebuilt binaries cover mainstream Node; fallback swap to `@libsql/client` (drop-in) |
| Attachment files missing / odd formats (the policy PDF, JD, resumes, employee & holiday files are **not yet received**) | Seed with a faithful placeholder roster so every milestone is testable; real files load in M5; `xlsx` covers csv+xlsx, `mammoth` covers docx |
| Time overrun | Scope-guard priority order at top; AI (M4) is the shrinkable block — both features stay but with minimal UI |
| Quote hallucination in resume screening | Server-side verbatim-quote existence check (plain rules) before displaying any quote |
| Policy retrieval misses the right section | Failure mode is "I don't know" — the safe answer the brief rewards; tune chunking if the real PDF demands it |
