# Problem Statement — AI-Powered HRMS Portal (Round 1)

**Source:** `Antino_Technical_Assessment_Round_1.pdf` (Antino Labs Private Limited, 3 pages)  
**Scenario:** Northwind Labs is a fictional 40-person company currently running HR on spreadsheets. Build the HRMS portal its HR manager, managers, and employees would use.  
**Expected Effort:** 8–10 hours. *A smaller scope done correctly beats a large scope that is half working.*  
**Assessment Criteria:** Whether it works, whether the rules are right, and whether you understand what you shipped.  
**AI Tool Usage:** Allowed (ChatGPT, Claude, Gemini, etc.) — must document how they were used and two mistakes AI made that you caught.

---

## 1. Roles & Server-Side Access Control (RBAC)

> **Critical Rule:** Access must be enforced **on the server** (API/backend), not just hidden in the UI. Evaluators will explicitly test this (e.g., logging in as an employee and requesting another employee's record).

| Role | Access Scope |
| :--- | :--- |
| **HR Admin** | Full access across all employees, attendance, leave, dashboard, and AI features. |
| **Manager** | Sees and approves/rejects leave for **their own team (direct reports) only**. |
| **Employee** | Sees and edits **only their own data**. Cannot view or mutate other employees' records. |

### Correlations & Edge Cases
- **Deactivated employees** cannot log in (must be rejected at authentication/token-validation level on the server), while their historical data (attendance, leave records, audit trail) stays preserved.
- **Manager assignment** in the Employees module directly defines what a Manager can see and approve in the Leave and Dashboard modules.
- Every API endpoint touching employee data, attendance, leave, or approvals must derive identity from the authenticated session/token and enforce role + ownership/team checks server-side.

---

## 2. Required Core Modules

### 2.1 Employees
- **Capabilities:** Add, edit, deactivate, search, and assign a manager.
- **Rules:**
  - Deactivated employees **cannot log in**, but their history remains intact.
  - Supports manager assignment (self-referential hierarchy: `manager_id` -> `employee_id`).
  - Seeded from the attached employee file.
- **Correlations:**
  - Feeds **Headcount** on Dashboard (decide & document whether headcount counts active employees only).
  - Feeds **Manager's team scope** for RBAC and Leave approvals.
  - Feeds **Join date** used for mid-year pro-rated leave balance calculations.

### 2.2 Attendance
- **Capabilities:** Mark `present`, `absent`, or `half-day` per day, with a **monthly view per employee**.
- **Correlations:**
  - Feeds **Today's attendance** summary on the Dashboard.
  - Check whether approved leave or weekends/holidays interact with attendance marking (if unspecified, make a clear decision and document it in `README.md`).

### 2.3 Leave
- **Capabilities:** Apply, approve, reject, cancel, with balances following the exact rules in Section 3.
- **Correlations:**
  - Depends on **Employees** (join date for pro-rating, manager assignment for approval routing).
  - Depends on **Holidays** seed file (to exclude holidays and weekends from leave day count).
  - Feeds **Pending approvals** on the Dashboard (scoped by role: HR Admin sees all, Manager sees own team's pending requests).
  - Must enforce **server-side RBAC** (only HR Admin or the employee's Manager can approve/reject; Employee can apply and cancel their own).

### 2.4 Dashboard
- **Metrics required:**
  1. **Headcount**
  2. **Today's attendance**
  3. **Pending approvals**
- **Correlations:** Aggregates live persisted data from Employees, Attendance, and Leave modules, respecting role-based visibility where applicable.

---

## 3. Leave Rules (Implement Exactly)

Every rule below must be implemented precisely and covered by automated tests:

1. **Casual Leave (CL):** 12 days/year, credited **1 day per month**, **no carry-forward**.
2. **Sick Leave (SL):** 8 days/year, credited on **1 January**.
3. **Working-Day Exclusion:** Weekends (Saturday & Sunday) and the **supplied holiday list** do **not** count as leave days.
4. **No Overlap:** A leave request **cannot overlap** another `pending` or `approved` request for the same employee.
5. **Balance Check & Reservation:** A request **cannot exceed** the available balance; `pending` requests **reserve** balance immediately.
6. **Mid-Year Joiner Pro-Rating:** Someone who joins mid-year gets a **pro-rated balance**.
7. **Refund on Reject/Cancel:** Cancelling or rejecting a request **returns** the reserved/used days to the available balance.

> **Rule for Ambiguities:** If any rule is unclear, make a sensible, consistent decision and **document it in your `README.md`** (and in the one-page note).

### Ambiguities to Decide & Document Early
- **CL monthly credit timing:** Is CL credited on the 1st of each month (so by month `m`, a full-year employee has `m` days available), and how does pro-rating work if an employee joins mid-month?
- **SL mid-year pro-rating:** Exact rounding rule (e.g., `floor`, `round`, or nearest 0.5 day) for `8 * (remaining_months / 12)`.
- **Cancellation of already-approved leave:** Can an employee cancel an approved future request, or only pending requests? (And can past leave be cancelled?)
- **Zero-day request:** Reject leave requests whose date range contains only weekends/holidays (0 chargeable days).
- **Half-day leave:** Support or explicitly disallow if out of scope (document choice).
- **Employee editing own data:** Which fields an Employee can edit (e.g., contact/personal details) vs. HR-only fields (e.g., role, manager, join date, active status, leave balances).
- **Dashboard headcount & today's attendance:** Active employees only; how unmarked employees are counted.

---

## 4. AI Features (Must Call a Real LLM)

Both features must be built using the attached files, and **must gracefully degrade** when no API key is configured.

### 4.1 Policy Assistant
- **Input:** Employee questions + attached **policy PDF**.
- **Requirements:**
  - Answers employee questions **from the attached policy PDF only** (grounded RAG / context-injected retrieval).
  - **Shows which section** of the policy it used (citation/section attribution).
  - Explicitly responds **"I don't know"** for anything **not in the document**.
- **Evaluation Check:** Evaluators will ask **10 questions**, **3 of which are not answerable** from the policy.

### 4.2 Resume Screening
- **Input:** Attached **job description (JD)** and **5 resumes**.
- **Requirements:**
  - For **each requirement** in the JD, show whether each resume **supports it** (e.g., Supported / Not Supported / Partial — clearly defined).
  - Include the **supporting line quoted verbatim** from the resume when supported.

### 4.3 Graceful Degradation & Transparency
- **No-API-Key Mode:** The entire app **must still run without an API key**, with the AI parts **clearly disabled** (no crashes, clear UI/API message).
- **Documentation:** Explicitly state **which parts use an LLM** and **which parts are plain rules** (e.g., deterministic leave calculations, holiday/weekend filtering, RBAC, quote verification, keyword/section retrieval vs. LLM synthesis/evaluation).

---

## 5. Seed Data & Expected Evaluation Checks

### 5.1 Seed Data
- Load the attached **employee** file and **holiday** file as starting data.
- *(Note: Confirm these attached files — employee list, holiday list, policy PDF, JD, and 5 resumes — are present in the workspace before implementation.)*

### 5.2 Known Fixed Evaluation Checks
Evaluators will run a fixed suite of checks, including:
1. Applying for leave **across a holiday weekend** (verifying weekends + holidays are excluded from counted days).
2. Logging in as an **employee** and **requesting another employee's record** (verifying server-side 403/404 enforcement).
3. Asking the **Policy Assistant 10 questions** (7 answerable from the policy PDF, **3 unanswerable** expecting `"I don't know"`).

---

## 6. Engineering Expectations

- **Persistence:** Data must persist across browser refreshes and server restarts (real database, e.g., SQLite / Postgres — not in-memory only).
- **Validation:** Input validation with clear, user-friendly error messages (both client and server).
- **Automated Tests:** At least **5 automated tests** covering the leave rules.
- **Security:** **No secrets in the repo** (use `.env` / `.env.example`, add `.env` to `.gitignore`).
- **Git Discipline:** **Commit as you work** — a single final commit will be marked down.

---

## 7. Submission Deliverables

1. **GitHub repository link** (with clean incremental commit history and no secrets).
2. **Live URL**, or local setup that runs in **3 commands or fewer** on Mac, Windows, and Linux.
3. **Demo logins** for all three roles (`HR admin`, `Manager`, `Employee`).
4. **5-minute screen recording** demonstrating the main flows.
5. **A one-page note** covering:
   - Decisions made where the brief was unclear.
   - Which AI tools you used and for what.
   - Two things the AI got wrong and how you caught them.
   - What you would do with one more week.

---

## 8. Requirement Correlation Map (How Segments Fit Together)

```text
Seed Data (Employees + Holidays)
   │
   ├──► Auth & Server-Side RBAC (Blocks deactivated users; enforces Admin/Manager/Employee scope)
   │         │
   │         ├──► Employees Module (CRUD, deactivate, search, assign manager)
   │         │         ├──► Manager Hierarchy ──► Leave Approval Routing & Team Visibility
   │         │         └──► Join Date ──────────► Mid-Year Pro-Rated Leave Balances
   │         │
   │         ├──► Attendance Module (Present / Absent / Half-day, monthly view)
   │         │         └──► Today's Attendance ───► Dashboard
   │         │
   │         └──► Leave Module (Apply / Approve / Reject / Cancel + Exact Section 3 Rules)
   │                   ├──► Holiday List ───────► Exclude Weekends & Holidays
   │                   ├──► Pending Requests ───► Reserve Balance & Dashboard Pending Approvals
   │                   └──► Reject / Cancel ────► Return Days to Balance
   │
   └──► AI Modules (Real LLM + Graceful Disable Without API Key)
             ├──► Policy Assistant (Attached Policy PDF -> Answer + Section Cited / "I don't know")
             └──► Resume Screening (Attached JD + 5 Resumes -> Per-Requirement Support + Quoted Line)
```
