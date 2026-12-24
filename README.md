# Northwind HRMS — AI-Powered HR Portal
**Antino Technical Assessment · Round 1** · Companion docs: [ProblemStatement.md](./ProblemStatement.md) (requirement breakdown) · [PLAN.md](./PLAN.md) (build plan)

One-line: a three-role HR portal (employees / attendance / leave with an exact rule engine / dashboard) plus two grounded AI features, built to run in **3 commands** on Mac/Windows/Linux.

---

## 1. Quickstart (exactly 3 commands)

```bash
cd northwind-hrms
npm install          # 1. install dependencies
npm run setup        # 2. create SQLite db, apply schema, seed employees + holidays + demo logins
npm run dev          # 3. start on http://localhost:3000
```

Optional environment variables (copy `.env.example` → `.env`; the app runs fine without AI keys):

| Var | Required | Purpose |
|---|---|---|
| `SESSION_SECRET` | Yes (setup generates one into `.env` automatically if missing) | Signs the session cookie |
| `AI_API_KEY` | No | Enables the two AI features; without it they show as **clearly disabled** |
| `AI_BASE_URL` | No | OpenAI-compatible endpoint (defaults to OpenAI) |
| `AI_MODEL` | No | Model name (default: `gpt-4o-mini` or equivalent) |

**Demo logins** (created by seed; confirm after real seed files are loaded):

| Role | Email | Password |
|---|---|---|
| HR admin | `hr@northwind.test` | `Passw0rd!` |
| Manager | `manager1@northwind.test` | `Passw0rd!` |
| Employee | `employee1@northwind.test` | `Passw0rd!` |

---

## 2. Tech Stack & Why — mapped to the requirement each choice serves

This is the core of the README: every technology exists because of a specific line in the assessment brief.

| Layer | Choice | Assessment requirement it serves | Why this and not something else |
|---|---|---|---|
| Language | **TypeScript** | *"Whether the rules are right"* + *"you understand what you shipped"* | Leave-rule arithmetic (balances, pro-rating) is exactly where silent type bugs (string vs number dates) break correctness. TS makes the rule engine's inputs/outputs explicit and lets the same types flow from DB to UI. |
| Full-stack framework | **Next.js (App Router) + API Route Handlers** | *"A live URL, or setup that runs in three commands or fewer on Mac, Windows and Linux"* + *"Access must be enforced on the server, not only hidden in the screen"* | ONE repo, ONE runtime, ONE command to run — the 3-command constraint is satisfied with zero deployment work. Route Handlers are real server endpoints, so RBAC is enforced where the brief demands it (not in React props). React on the front gives the monthly attendance view and dashboard cheaply. |
| Database | **SQLite via `better-sqlite3`** (file: `data/northwind.db`) | *"Data persists across refresh and restart"* | A single file on disk survives refresh AND restart with no server to install — works identically on Mac/Win/Linux. 40 users = no concurrency problem. `better-sqlite3` is synchronous and tiny, so the rule engine can wrap balance checks in a real DB transaction (critical for *"pending requests reserve balance"*). |
| Schema/migrations | **Plain `schema.sql` applied by `npm run setup`** | *"runs in three commands"* + *"understand what you shipped"* | One readable SQL file = the whole data model is inspectable in 30 seconds and there is no migration tool to fight under an 8–10 h budget. |
| Auth | **Custom session: `bcryptjs` password hash + signed JWT in an httpOnly cookie (`jose`) + a `requireRole()` guard on every Route Handler** | *"Access must be enforced on the server"* + *"demo logins for all three roles"* | ~50 lines of fully auditable code. Deliberately NOT NextAuth: it hides enforcement behind config magic; a hand-written guard makes the server-side check visible in every endpoint, which is literally what is being assessed. |
| Validation | **Zod schemas on every API route + forms** | *"Input validation with clear error messages"* | One schema per endpoint produces consistent, human-readable errors ("Insufficient balance: requested 5 days, 3 available") for free — both on client forms and server routes from the same definition. |
| Rule engine | **Pure TypeScript functions in `src/server/rules/leave.ts` — no DB, no framework imports** | *"At least 5 automated tests on the leave rules"* + *"implement exactly"* (Section 3) | Pure functions (in: dates/credits/holidays; out: days/errors) are trivially unit-testable without mocks — the 5+ tests become fast and unambiguous. DB layer calls these inside transactions. |
| Tests | **Vitest** | *"At least 5 automated tests on the leave rules"* | Zero-config with TypeScript, runs in seconds, no jsdom needed for pure rule tests. |
| Styling | **Tailwind CSS, no component library** | *"A smaller scope done correctly beats a large scope half working"* | The brief grades correctness, not visuals. Tailwind keeps UI work to hours, not days. shadcn/ui is a drop-in later if time allows. |
| LLM access | **One adapter `src/server/ai/llm.ts` — plain `fetch` to an OpenAI-compatible endpoint, driven by env vars** | *"Must call a real LLM"* + *"app must still run without an API key, with AI parts clearly disabled"* | One 30-line adapter means swapping providers (OpenAI / Gemini / local) is one env change, and the no-key check lives in exactly one place. No SDK lock-in, no key ever committed (Section 6: no secrets). |
| Policy ingestion | **`pdf-parse` at setup: extract text → split by section headings → `data/policy-index.json`** | *"answers from the attached policy PDF only, shows which section it used"* | Chunking BY SECTION is what makes "which section it used" possible — the citation is a direct pointer to a chunk, not an LLM guess. Splitting is a **plain-rules** step (no LLM), which also satisfies *"state which parts use an LLM and which are plain rules"*. |
| Retrieval (policy Q&A) | **Keyword/TF-IDF scoring over section chunks (plain rules)** → top chunks → **LLM writes the answer with the section id** | *"says 'I don't know' for anything not in the document"* | Retrieval without an LLM keeps costs zero and is deterministic; the LLM is instructed to answer ONLY from supplied chunks and to reply "I don't know" otherwise — the refusal behavior is testable against the 3 unanswerable questions. |
| Resume parsing | **`pdf-parse` (PDF) / `mammoth` (docx)** | *"for the attached job description and 5 resumes"* | Handles whatever format the attachments arrive in. |
| Resume screening | **LLM extracts requirements list (JSON) → per-resume verdict per requirement with a verbatim quoted line (JSON mode)** | *"show for each requirement whether the resume supports it, with the supporting line quoted"* | Structured JSON output forces the matrix shape the brief demands and makes quoting auditable. |
| Seed loading | **`npm run setup` reads the attached employee + holiday files via the `xlsx` package (handles .xlsx and .csv)** | *"Load the attached employee and holiday files as starting data"* | One parser covers both likely formats; the same script also seeds demo logins so step 2 of quickstart produces a fully usable app. |
| Git | **Commit per milestone** | *"Commit as you work; a single final commit will be marked down"* | Plan.md defines a commit checkpoint at the end of every milestone. |
| Secrets | **`.env` git-ignored; `.env.example` committed; `SESSION_SECRET`/`AI_API_KEY` only in env** | *"No secrets in the repo"* | Standard, auditable pattern. |
| Deployment | **Local 3-command setup is the official submission path; optional live URL on Render/Railway with a persistent disk** | *"A live URL, or setup that runs in three commands or fewer"* | The brief allows either — 3-command local setup is the risk-free path. Caveat noted honestly: SQLite does NOT persist on Vercel serverless, so if a live URL is wanted, use Render/Railway with a volume (or swap to Turso/Postgres — see below). |

### Rejected alternatives (so any piece can be swapped deliberately)

| Rejected | Why |
|---|---|
| Flask/Django + separate React app | Two runtimes, CORS config, two installs — risks breaking the 3-command promise and eats hours from the 8–10 h budget. |
| PostgreSQL / MySQL | Requires installing a DB server on the evaluator's machine — platform friction on Mac/Win/Linux for zero benefit at 40-user scale. |
| Prisma | Good DX, but adds engine binaries + migration machinery under time pressure; `schema.sql` keeps the data model transparent. Swap-in is trivial if you prefer it. |
| NextAuth / Clerk | Convenience at the cost of opaque enforcement; the assessment explicitly inspects server-side authorization, so hand-rolled guards are an asset, not a liability. |
| MongoDB | Leave balances and overlap rules demand transactions and relational integrity (approved+pending sums must be exact); SQL makes the rule engine's job honest. |
| Client-side-only auth or hiding menu items | Explicitly disallowed by the brief. |
| LangChain / heavy AI frameworks | For two features, a single `fetch` adapter + a prompt is easier to explain in the one-page note and easier to make "clearly disabled" without a key. |

---

## 3. Architecture

```
┌────────────────────────── Next.js app (one process) ──────────────────────────┐
│                                                                               │
│  React pages (Tailwind)            API Route Handlers (server — the trust     │
│  /login /dashboard /employees      boundary; EVERY handler ends with          │
│  /attendance /leave /ai            requireRole(...) or requireSelf(...) )     │
│        │                                    │                                 │
│        └── fetch JSON ─────────────► Zod validation                                │
│                                             │                                 │
│                    ┌────────────────────────┼──────────────────────────┐      │
│                    ▼                        ▼                          ▼      │
│        src/server/rules/leave.ts   src/server/services/*        src/server/ai/*│
│        PURE functions:             employees / attendance /     llm.ts (fetch)│
│        workingDays(), overlap(),   leave / dashboard            policyIndex   │
│        availableBalance(),         (DB access, transactions)   (plain rules) │
│        proRatedCredits(),                                      assistant.ts  │
│        validateApplication()                                   screening.ts  │
│                    │                                                      │    │
│                    └───────────────► SQLite (data/northwind.db) ◄─────────┘    │
│                                      schema.sql · seeded by setup              │
└───────────────────────────────────────────────────────────────────────────────┘
No AI_API_KEY? → /ai routes return a typed "AI_DISABLED" response; UI shows a
visible "AI features disabled" banner. Everything else runs untouched.
```

**Server-enforced permission matrix** (each cell is checked in the Route Handler, not the UI):

| Endpoint | HR admin | Manager | Employee |
|---|---|---|---|
| Employees: create / edit / deactivate / assign manager | ✔ | ✘ | ✘ |
| Employees: list & search | ✔ (all) | own team only | self only |
| Attendance: mark | ✔ (anyone) | own team | ✘ (self view only) |
| Attendance: monthly view | ✔ (anyone) | own team | self only |
| Leave: apply | ✔ (self) | ✔ (self) | ✔ (self) |
| Leave: approve / reject | ✔ (any request) | own team's requests only | ✘ |
| Leave: cancel | ✔ (any) | own team | own pending/future only |
| Dashboard | ✔ (company-wide) | team-scoped | self-scoped |
| AI policy assistant | ✔ | ✔ | ✔ |
| AI resume screening | ✔ | ✘ | ✘ |

---

## 4. Leave rule engine — contract (exact per brief Section 3)

Pure functions, each with a unit test:

| Function | Encodes brief rule |
|---|---|
| `workingDays(start, end, holidays, weekend=[Sat,Sun])` | Weekends + holiday list never count as leave days |
| `hasOverlap(request, existing pending+approved)` | A request cannot overlap another pending or approved request |
| `availableBalance(employee, year, type)` = credited − (approved + pending days) | Pending requests reserve balance; cannot exceed available |
| `proRatedCredits(joinDate, year)` | Mid-year joiner gets pro-rated balance (CL 1/month; SL grant per decision log) |
| `applyLifecycle(request, action)` | Cancel/reject returns the days |

Every judgment call the brief leaves open gets a numbered entry in **§6 Decision Log** — the brief explicitly requires this ("If a rule is unclear, decide, and write the decision in your README").

---

## 5. AI features — what is LLM and what is plain rules

| Component | Mechanism | Uses LLM? |
|---|---|---|
| Policy PDF → section chunks | `pdf-parse` + heading regex at setup | **No — plain rules** |
| Retrieval of relevant sections | Keyword/TF-IDF scoring | **No — plain rules** |
| Policy answer + citation | LLM instructed to answer ONLY from supplied chunks, cite section id, or say **"I don't know"** | **Yes** |
| JD requirement extraction | LLM, JSON output | **Yes** |
| Per-resume verdict + supporting quote | LLM, JSON output, quote must be verbatim from resume text (server verifies quote exists in the parsed text — plain-rules guard) | **Yes** |
| No-key behavior | `/api/ai/*` return `AI_DISABLED`; UI shows disabled banner | **No** |

---

## 6. Decision Log (filled as implemented — required by the brief)

| # | Ambiguity | Decision | Rationale |
|---|---|---|---|
| D1 | Weekend definition | Saturday (`6`) and Sunday (`0`) | Standard 5-day workweek; parameterized in `workingDays()` |
| D2 | CL pro-rating formula for mid-year joiner | `12 - effectiveStartMonth + 1` (joining on/before 15th counts joining month; after 15th starts next month) | Matches 1 day/month credit without fractional partial-month ambiguity |
| D3 | SL pro-rating for mid-year joiner | `Math.round((8 * remainingMonths) / 12)` | Gives exact whole-day balance (e.g. Jul 1 joiner gets 4 of 8 days) |
| D4 | Half-day leave vs Attendance | Attendance supports `half_day`; leave requests are full working-day ranges | Keeps leave balance math deterministic; can add 0.5-day toggle later |
| D5 | Leave year basis | Calendar year (Jan 1 – Dec 31) | Brief specifies Sick Leave is credited on 1 January |
| D6 | Backdated leave applications | Allowed if within available balance and non-overlapping | Allows HR/employees to regularize missed entries without artificial blocks |
| D7 | Who can cancel, until when? | Owner can cancel `pending` anytime, or `approved` if `start_date >= today`; HR can cancel any | Prevents retroactively rewriting past approved leave while allowing future cancellations |
| D8 | Self-approval ban | Managers cannot approve/reject their own leave (`403`); HR or their manager must approve | Prevents self-approval bypass |
| D9 | Deactivated employee with history | Login and all authenticated APIs reject `status !== 'active'` (`401`/`403`); attendance & leave rows stay | Satisfies "cannot log in, but their history stays" |
| D10 | Dashboard headcount | Counts `status = 'active'` employees only (scoped by role) | Deactivated employees are not active headcount |
| D11 | CL monthly accrual timing | Credited 1/month on 1st of month, no carry-forward (`asOfMonth` supported in `proRatedCredits`) | Clean, auditable monthly accrual |
| D12 | Search & self-edit scope | Employees see/edit only own safe fields (`name`, `department`, `designation`); Managers see team; HR sees all | Enforced server-side in Route Handlers |

## 7. Repository hygiene

- `.env` and `data/*.db` are git-ignored; `.env.example` is committed.
- One commit per milestone (see PLAN.md), meaningful messages.
- No API keys anywhere in code, seed files, or history.

## 8. Known trade-offs (honesty section)

- SQLite on a serverless host (Vercel) does not persist — the official submission path is the 3-command local setup; a live URL would use Render/Railway with a persistent disk.
- UI is intentionally minimal; effort is weighted toward the rule engine, server-side RBAC, and tests, because those are what the brief grades.
- Keyword retrieval for the policy assistant is simple but deterministic; if it misses, the model must answer "I don't know" — which is the safe failure mode the brief rewards.
