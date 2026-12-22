# Premium Payment Tracker

An accessible, full-stack sample project by **Venkata Lakshmi Kothapalli** (Full Stack Developer) — track insurance-style premium payments across policies: payment history, due dates, a 15-day grace period, partial payments, scheduling, failed-payment retry, autopay, and status badges that are always **derived** from the ledger, never stored. **Fictional sample data only**: invented policyholders, premiums and payment methods — no real customers, accounts, or proprietary details, and no real payments are processed.

![Architecture diagram](docs/architecture.svg)

```mermaid
flowchart LR
  A[Policy + payment ledger<br/>React + TypeScript] --> B{REST API derives status}
  B -->|balance = 0| C[Paid]
  B -->|due within 7 days| D[Due soon]
  B -->|due date = today| E[Due today]
  B -->|past due, within 15-day grace| F[Overdue in grace<br/>or partial-overdue]
  B -->|past grace end| G[Past grace<br/>needs attention]
  B -->|future payment booked| H[Scheduled]
  D --> I[Pay full / partial<br/>schedule · retry failed]
  E --> I
  F --> I
  G --> I
  I -->|premium settled| J[Advance next due date<br/>by billing frequency]
```

## Features
- **6 sample policies** covering every state that matters at the sample "today" (2026-12-22): due soon (Ava, Dec 27), **due today** (Ben), **partial-overdue** (Cara paid $40 of $96.50, 3 days of grace left), **past grace** (Dev, failed bank payment), upcoming annual (Elena), and **scheduled** (Farid)
- **Derived status badges**: `paid`, `due-soon`, `due-today`, `partial-due-today`, `overdue-in-grace`, `partial-overdue`, `past-grace`, `scheduled`, `upcoming` — computed server-side from due date + grace days + payments toward that due date, so the badge can never drift from the ledger
- **Integer-cents money** end to end (no float rounding); balances, overdue totals and due-next-30-days are exact
- **Pay full or partial**: a partial payment reduces the balance without advancing the due date; settling the premium advances the next due date by billing frequency (monthly / quarterly / semiannual / annual, with month-end clamping — Jan 31 + 1 month = Feb 28)
- **Schedule a payment** for the current due date (past dates and duplicate schedules are refused with 400/409), cancel a scheduled payment, and **retry a failed payment**
- **Autopay toggle** per policy, payment-method display with last-4 only
- **Summary cards**: due in next 30 days, overdue balance, paid this year, on-time rate, autopay coverage, and a needs-attention list
- **Search / status filter / sort** (due date, balance, holder) and a newest-first **payment history** with confirmation numbers and on-time flags
- **Accessible UI** (WCAG-minded): labelled controls, status badges with text (not colour alone), `aria-live` payment confirmation, visible focus outlines

## Tech stack
React.js, TypeScript, JavaScript, HTML5, CSS3, Node.js (REST APIs), Jest/React Testing Library/Playwright-ready structure, WCAG accessibility, Git/GitHub. The runnable demo uses zero-install Node (built-in `http` + test runner) so it works with no `npm install`; `src/` holds the React/TypeScript version of the same tracker. In production the store would move to MySQL/SQL Server and payments to a real payment processor with webhooks — this sample records payments instantly and never touches a real bank or card.

## Run it
```bash
node server/server.js   # http://localhost:3017
npm test                # 12 tests, zero install needed
```

## API
- `GET /api/summary` → totals, on-time rate, status counts, needs-attention policy IDs
- `GET /api/policies?q=&status=&product=&sort=dueDate|balanceDesc|premiumDesc|holder`
- `GET /api/payments?policyId=` → payment history, newest first
- `GET /api/upcoming?days=45` → due-date calendar
- `POST /api/payments` `{policyId, amountCents, method?}` → records payment; 201 with confirmation, `advanced` when the premium is settled
- `POST /api/payments/schedule` `{policyId, date}` → 201, or 409 if already scheduled
- `POST /api/payments/:id/cancel` · `POST /api/payments/:id/retry`
- `POST /api/policies/:id/autopay` `{enabled}`
- `GET /api/health`

## Honest limits
In-memory store (resets on restart), fixed sample date (2026-12-22) for deterministic statuses, no real payment processing, refunds, late fees, or notifications. Grace-period and lapse rules vary by product and jurisdiction in real life; the 15-day window here is a sample rule, stated plainly. Those limits are stated, not hidden.

## Author
Venkata Lakshmi Kothapalli — Full Stack Developer, United States. Contact: vlakshmik1106@gmail.com · Portfolio: https://venkata-lakshmi-kothapalli.netlify.app/
