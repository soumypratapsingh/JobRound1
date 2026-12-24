# Problem Statement — AI-Powered HRMS Portal
**Source:** `Antino_Technical_Assessment_Round_1.pdf` (Antino Technical Assessment, Round 1)
**Purpose of this file:** Permanent reference — full understanding of what must be built, broken into segments, with dependencies correlated and every constraint captured. Read this before writing any code.

---

## 1. Scenario (the "who" and "why")

**Northwind Labs** — a *fictional 40-person company* currently running HR on spreadsheets.
We build the portal its **HR manager** and **employees** would use.

Key implications of the scenario:
- Scale is small (40 employees) — but the engineering must be correct, not "startup-hacky".
- Real users: one HR admin (power user), a few managers (team-scoped), many employees (self-scoped).
- Replacement for spreadsheets ⇒ data integrity (balances, history) is the whole point.

## 2. Hard Constraints (non-negotiable)

| # | Constraint | Detail |
|---|-----------|--------|
| 1 | Time | Submit within given time frame. Expected effort **8–10 hours**. |
| 2 | Scope trade-off | *"A smaller scope done correctly beats a large scope that is half working."* |
| 3 | AI tools allowed | ChatGPT / Claude / Gemini etc. permitted. Must disclose usage in the one-page note. |
| 4 | Assessment criteria | (a) Does it work? (b) Are the rules right? (c) Do I understand what I shipped? |
| 5 | Real LLM | The AI feature **must call a real LLM**. |
| 6 | Graceful degradation | App **must still run without an API key**, AI parts clearly disabled. Must state which parts use an LLM and which are plain rules. |
| 7 | Git hygiene | Commit as you work — a single final commit is marked down. |
| 8 | Secrets | No secrets in the repo. |

---

## 3. Segment Breakdown

### Segment A — Roles & Access Control (foundation for everything)
Three roles:
1. **HR admin** — full access.
2. **Manager** — sees and approves leave **for their own team only**.
3. **Employee** — sees and edits **only their own data**.

⚠️ **Critical rule:** Access must be enforced **on the server**, not only hidden in the UI.
(Evaluators will log in as an employee and try to request another employee's record via the app/API.)

Design implications:
- Every API endpoint needs server-side authorization checks, not just route guards in the SPA.
- "Own team" = employees whose assigned manager == this manager. Needs the manager assignment (Segment B) to exist first.
- Managers are themselves employees (they have their own leave, attendance, profile) — need to decide who approves a manager's leave (see Ambiguities).

### Segment B — Employees Module
Operations required:
- Add employee
- Edit employee
- **Deactivate** employee (soft delete)
- Search employees
- Assign a manager to an employee

Business rule:
- Deactivated employees **cannot log in**, but **their history stays** (attendance records, leave requests, balances must survive and remain viewable).

Correlations:
- "Assign a manager" feeds Segment A (manager scoping) and Segment D (who approves whose leave).
- "Deactivate" interacts with login/auth (Segment A) and with pending leave requests of the deactivated person (Ambiguity).

### Segment C — Attendance Module
- Mark **present / absent / half-day** per employee per day.
- **Monthly view** per employee (a calendar or table of one employee's month).

Correlations:
- Half-day attendance ↔ leave (Ambiguity: does a half-day consume 0.5 casual leave? Must decide).
- Dashboard "today's attendance" is derived from this module (Segment F).

### Segment D — Leave Management (workflow layer)
Operations: **Apply → Approve / Reject → Cancel**, with balances driven by the rule engine (Segment E).

Correlations:
- Approvals: only the correct manager (or HR admin) may act — server-enforced.
- Cancelling or rejecting must **return the days** to the balance.
- Pending requests **reserve** balance (so available balance = credited − approved − pending).

### Segment E — Leave Rule Engine (the heart of the assessment — "implement exactly")
| Rule | Exact statement from brief | Implementation notes |
|------|---------------------------|---------------------|
| E1 | Casual leave: **12 days/year**, credited **1 per month**, **no carry-forward** | Monthly accrual model. No carry-forward ⇒ at year end unused CL lapses. Decide: does "1 per month" accrue on the 1st, pro-rata daily, or at month end? |
| E2 | Sick leave: **8 days/year**, credited **on 1 January** | Lump-sum annual grant. |
| E3 | Weekends **and the supplied holiday list** do **not** count as leave days | Duration calc must exclude Sat/Sun (decide which days are the weekend) and every date in the holiday file. A leave "across a holiday weekend" is one of the fixed checks. |
| E4 | A request **cannot overlap** another **pending or approved** request | Overlap check against that employee's own pending+approved date ranges. |
| E5 | A request **cannot exceed available balance**; **pending requests reserve balance** | Available = credited − (approved + pending). Rejection/cancellation releases the reservation. |
| E6 | Mid-year joiner gets a **pro-rated balance** | Based on join date. Decide formula (see Ambiguities) and apply consistently to CL (monthly accrual) and SL (annual grant). |
| E7 | Cancelling or rejecting a request **returns the days** | State machine: pending → approved → cancelled/rejected; balance must be recomputed consistently at every transition. |
| E8 | Unclear rule ⇒ **decide it and write the decision in the README** | Explicitly mandated. Every judgment call below in §5 must be documented. |

### Segment F — Dashboard
Three numbers/widgets (at minimum):
1. **Headcount** (probably active vs total — decide; deactivated employees count?)
2. **Today's attendance** (present / absent / half-day counts for today)
3. **Pending approvals** (leave requests awaiting action — scoped per role? HR sees all, manager sees own team)

### Segment G — AI Features (must call a real LLM) — two features, both built from attached files

**G1. Policy Assistant (chat/Q&A)**
- Answers employee questions from the **attached policy PDF only**.
- Must **show which section it used** (citation of the source section).
- If the answer is not in the document ⇒ must say **"I don't know"**.
- Evaluators will ask **10 questions, 3 of which are NOT answerable** from the policy — the assistant must refuse the unanswerable ones, not hallucinate.

**G2. Resume Screening**
- Input: **attached job description + 5 resumes**.
- Output: for **each requirement** in the JD, whether each resume **supports it**, with the **supporting line quoted** from the resume.
- Per-requirement × per-resume matrix with verbatim evidence quotes.

**Degradation & honesty requirements:**
- Without an API key the app still runs; AI parts **clearly disabled** (not broken, not silently fake).
- Document which parts use an LLM vs. plain rules. (E.g., leave-balance logic must be plain rules — only G1/G2 are LLM.)

### Segment H — Seed Data
- Load the **attached employee file** and **attached holiday file** as starting data.
- (File not yet in `upload/` — see §7. Must be obtained before building.)

### Segment I — Engineering Expectations (quality bar)
1. **Data persists** across refresh *and* restart ⇒ real database or durable file storage, not in-memory.
2. **Input validation** with **clear error messages** (e.g., "Insufficient balance: requested 5 days, available 3").
3. **At least 5 automated tests on the leave rules** (best targets: E3 holiday-weekend exclusion, E4 overlap, E5 balance/reservation, E6 pro-rating, E7 return-of-days).
4. **No secrets in repo** (API key via env var / `.env` git-ignored).
5. **Commit as you work** (incremental commits, meaningful messages).

### Segment J — Submission Package (5 items)
1. **GitHub repo link.**
2. **Live URL**, OR setup that runs in **≤ 3 commands** on Mac, Windows *and* Linux.
3. **Demo logins for all three roles** (HR admin, manager, employee).
4. **5-minute screen recording** of the main flows.
5. **One-page note** covering exactly:
   - Decisions made where the brief was unclear;
   - Which AI tools were used and for what;
   - **Two things the AI got wrong and how you caught them** (requires actually catching AI mistakes during development — keep notes as I go);
   - What I would do with one more week.

---

## 4. Dependency / Correlation Map (what feeds what)

```
Roles (A) ─────────────────────────────────────────────┐
   │ uses                                              │ enforces on every endpoint
   ▼                                                   ▼
Employees (B) ── manager assignment ──► Manager team scope (A)
   │        └─ join date ──► Pro-rating (E6)
   │        └─ deactivation ─► Login block (A) + history retained
   ▼
Attendance (C) ── today's data ──► Dashboard (F)
   │
Leave workflow (D) ── approvals scoped by (A)+(B) ──► Dashboard pending count (F)
   │        depends on holiday list (H) ──► day counting (E3)
   │        depends on balances (E1/E2/E5/E6/E7)
   ▼
Rule Engine (E)  ◄── holiday file (H), join dates (B)
   ▼
Dashboard (F)  ◄── employees + attendance + leave
   ▼
AI (G)  ◄── policy PDF / JD / resumes (attachments) — independent of A–F except auth (employees ask assistant)
   ▼
Tests (I)  ◄── rule engine (E) is the primary test target
   ▼
Submission (J)  ◄── everything above
```

**Critical path:** B (employees + join dates) → H (holiday list) → E (rule engine) → D (leave workflow) → A enforcement on every endpoint → F dashboard → G AI → I tests → J package.
Build the rule engine and server-side auth early — they are where most evaluation points live.

---

## 5. Ambiguities that must be DECIDED and logged in the README (per rule E8)

1. **Weekend definition** — Sat+Sun? Confirm against the holiday file / policy.
2. **Pro-rating formula** — CL: accrue 1/month starting from join month (or next full month)? SL: pro-rate 8 × (remaining months/12) or full grant? Boundary: joining on the 1st vs. mid-month.
3. **Does "1 per month" of CL accrue in the join month itself** for mid-year joiners?
4. **Half-day leave vs half-day attendance** — does a half-day leave request deduct 0.5 from balance? Does marking a half-day attendance relate to leave at all?
5. **Leave year basis** — calendar year (Jan–Dec) or financial year? SL credited "on 1 January" implies calendar year, but confirm.
6. **Can employees apply for past dates / backdated leave?** Any cut-off window?
7. **Cancellation rules** — who can cancel (applicant only? HR too?), until when (only future-dated? only pending, or approved too?)?
8. **Who approves a manager's leave / HR's leave?** (Self-approval must be prevented or explained.)
9. **Can HR admin apply/approve as anyone**, or only via the employee's own manager?
10. **Deactivated employee with pending requests** — auto-cancel (returns days) or leave pending forever?
11. **Headcount on dashboard** — active only, or includes deactivated?
12. **Monthly accrual timing** — credited on the 1st of each month, or earned at month end?
13. **Negative balance protection** — pending reservation can make available 0; can a request exactly equal to available pass? (Yes — "cannot exceed" ⇒ equal is fine.)
14. **Does rejected past-request also return days?** (Trivially yes — rejected never deducted.)
15. **Search scope** — who can search all employees vs. own team (role-based result filtering?).

Each decision ⇒ one line in the README ("Decision Log").

## 6. Fixed Evaluation Checks (what they will run against the app)

Known/announced examples (prepare explicitly for these):
1. **Apply for leave across a holiday weekend** ⇒ day count must exclude Sat/Sun + listed holidays (E3).
2. **Log in as an employee and request another employee's record** ⇒ must be blocked server-side (A).
3. **Ask the assistant 10 questions, 3 unanswerable from the policy** ⇒ 7 answered with section citations, 3 answered "I don't know" (G1).
4. (Implied by "fixed list") — the leave rules E1–E7 will be probed: overlap rejection, over-balance rejection, pending-reservation arithmetic, pro-rated mid-year joiner, cancel-returns-days.
5. Persistence: data survives refresh and restart (I1).
6. App runs without API key (2).

## 7. Input Files Tracker

| Attachment (referenced in brief) | Status | Needed for |
|---|---|---|
| Policy PDF | ❌ Not yet provided | G1 policy assistant |
| Job description | ❌ Not yet provided | G2 resume screening |
| 5 resumes | ❌ Not yet provided | G2 resume screening |
| Employee file (seed) | ❌ Not yet provided | H seed data, ~40 employees, join dates, managers |
| Holiday file (seed) | ❌ Not yet provided | E3 day counting, H seed data |
| This assessment PDF | ✅ `upload/Antino_Technical_Assessment_Round_1.pdf` | — |

## 8. Suggested Effort Plan (8–10 h budget)

| Phase | Work | Hours |
|---|---|---|
| 0 | Read attachments, write Decision Log (§5), pick stack, scaffold repo + first commit | 1.0 |
| 1 | Auth + roles + server-side enforcement, Employees CRUD + deactivate + manager assignment | 2.0 |
| 2 | Rule engine (E1–E7) + leave apply/approve/reject/cancel workflow + 5+ tests | 2.5–3.0 |
| 3 | Attendance (mark + monthly view) + dashboard (3 widgets) | 1.0–1.5 |
| 4 | AI: policy assistant (with section citation + "I don't know") + resume screening (requirement×resume matrix with quotes); no-key degradation | 1.5 |
| 5 | Seed data load, polish validation/error messages, README decision log, screen recording, one-page note | 1.0 |

**Scope-guard:** If time runs out, priority order = E (rules) > A (server auth) > D > B > C/F > G. A perfect rule engine beats a fancy AI demo.

## 9. One-line Summary

Build a three-role HRMS (employees / attendance / leave-with-exact-accrual-rules / dashboard) with **server-enforced RBAC**, an **exact leave-rule engine** with documented edge-case decisions, **two real-LLM features** (grounded policy assistant with citations + requirement-level resume screener) that degrade cleanly without an API key — seeded from provided files, covered by ≥5 rule tests, persisted, and delivered with repo + run instructions + demo logins + 5-min video + one-page note.
