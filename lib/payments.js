// Premium Payment Tracker — domain logic over fictional sample data.
// Money is integer cents everywhere; dates are ISO yyyy-mm-dd strings.
// A fixed sample "today" keeps statuses deterministic for tests and demos.
const SAMPLE_TODAY = "2026-12-22";
const GRACE_DAYS = 15;
const DUE_SOON_DAYS = 7;
const FREQUENCY_MONTHS = { monthly: 1, quarterly: 3, semiannual: 6, annual: 12 };
const METHODS = ["bank-account", "debit-card", "credit-card"];

function parseDate(s) { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); }
function fmtDate(ms) { return new Date(ms).toISOString().slice(0, 10); }
function addDays(s, n) { return fmtDate(parseDate(s) + n * 86400000); }
function diffDays(a, b) { return Math.round((parseDate(a) - parseDate(b)) / 86400000); } // a - b
function addMonths(s, n) {
  const [y, m, d] = s.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + n, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  return fmtDate(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), Math.min(d, lastDay)));
}
function money(cents) { return "$" + (cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

// Sample policies: invented people/products, no real customer data.
function seedPolicies() {
  return [
    { id: "POL-1001", holder: "Ava Sample", product: "Term Life", premiumCents: 4825, frequency: "monthly", nextDueDate: "2026-12-27", autopay: true, method: "bank-account", methodLast4: "6789", graceDays: GRACE_DAYS },
    { id: "POL-1002", holder: "Ben Example", product: "Whole Life", premiumCents: 31240, frequency: "monthly", nextDueDate: "2026-12-22", autopay: false, method: "debit-card", methodLast4: "4242", graceDays: GRACE_DAYS },
    { id: "POL-1003", holder: "Cara Demo", product: "Disability Income", premiumCents: 9650, frequency: "monthly", nextDueDate: "2026-12-10", autopay: false, method: "credit-card", methodLast4: "1005", graceDays: GRACE_DAYS },
    { id: "POL-1004", holder: "Dev Fictional", product: "Long-Term Care", premiumCents: 54100, frequency: "quarterly", nextDueDate: "2026-11-20", autopay: true, method: "bank-account", methodLast4: "2211", graceDays: GRACE_DAYS },
    { id: "POL-1005", holder: "Elena Sample", product: "Annuity Rider", premiumCents: 120000, frequency: "annual", nextDueDate: "2027-02-01", autopay: false, method: "bank-account", methodLast4: "8890", graceDays: GRACE_DAYS },
    { id: "POL-1006", holder: "Farid Example", product: "Term Life", premiumCents: 7315, frequency: "monthly", nextDueDate: "2027-01-05", autopay: true, method: "debit-card", methodLast4: "7777", graceDays: GRACE_DAYS },
  ];
}
function seedPayments() {
  // status: paid | scheduled | failed | partial-paid amounts tracked via amountCents vs premium
  return [
    { id: "PAY-9001", policyId: "POL-1001", amountCents: 4825, date: "2026-11-27", dueDate: "2026-11-27", method: "bank-account", status: "paid", confirmation: "CONF-A1001" },
    { id: "PAY-9002", policyId: "POL-1001", amountCents: 4825, date: "2026-10-27", dueDate: "2026-10-27", method: "bank-account", status: "paid", confirmation: "CONF-A1002" },
    { id: "PAY-9003", policyId: "POL-1002", amountCents: 31240, date: "2026-11-22", dueDate: "2026-11-22", method: "debit-card", status: "paid", confirmation: "CONF-B1003" },
    { id: "PAY-9004", policyId: "POL-1003", amountCents: 4000, date: "2026-12-12", dueDate: "2026-12-10", method: "credit-card", status: "paid", confirmation: "CONF-C1004", note: "Partial payment" },
    { id: "PAY-9005", policyId: "POL-1004", amountCents: 54100, date: "2026-11-20", dueDate: "2026-11-20", method: "bank-account", status: "failed", confirmation: null, note: "Bank returned: insufficient funds (sample)" },
    { id: "PAY-9006", policyId: "POL-1006", amountCents: 7315, date: "2026-12-05", dueDate: "2026-12-05", method: "debit-card", status: "paid", confirmation: "CONF-F1006" },
    { id: "PAY-9007", policyId: "POL-1006", amountCents: 7315, date: "2027-01-05", dueDate: "2027-01-05", method: "debit-card", status: "scheduled", confirmation: null },
    { id: "PAY-9008", policyId: "POL-1005", amountCents: 120000, date: "2026-02-01", dueDate: "2026-02-01", method: "bank-account", status: "paid", confirmation: "CONF-E1008" },
    { id: "PAY-9009", policyId: "POL-1003", amountCents: 9650, date: "2026-11-10", dueDate: "2026-11-10", method: "credit-card", status: "paid", confirmation: "CONF-C1009" },
  ];
}
function createStore(today = SAMPLE_TODAY) {
  return { today, policies: seedPolicies(), payments: seedPayments(), seq: 9010 };
}

// Amount already paid toward the policy's current due date.
function paidTowardCurrentDue(store, policy) {
  return store.payments
    .filter((p) => p.policyId === policy.id && p.dueDate === policy.nextDueDate && p.status === "paid")
    .reduce((sum, p) => sum + p.amountCents, 0);
}
function scheduledForCurrentDue(store, policy) {
  return store.payments.find((p) => p.policyId === policy.id && p.dueDate === policy.nextDueDate && p.status === "scheduled") || null;
}

// Derived status badge — never stored, always computed from dates + payments.
function deriveStatus(store, policy) {
  const paid = paidTowardCurrentDue(store, policy);
  const balance = policy.premiumCents - paid;
  const daysUntilDue = diffDays(policy.nextDueDate, store.today);
  const graceEnd = addDays(policy.nextDueDate, policy.graceDays);
  const scheduled = scheduledForCurrentDue(store, policy);
  let status;
  if (balance <= 0) status = "paid";
  else if (daysUntilDue < -policy.graceDays) status = "past-grace"; // beyond grace: at risk / lapsed in real life
  else if (daysUntilDue < 0) status = paid > 0 ? "partial-overdue" : "overdue-in-grace";
  else if (daysUntilDue === 0) status = paid > 0 ? "partial-due-today" : "due-today";
  else if (scheduled) status = "scheduled";
  else if (daysUntilDue <= DUE_SOON_DAYS) status = "due-soon";
  else status = "upcoming";
  return {
    status, balanceCents: Math.max(balance, 0), paidCents: paid,
    daysUntilDue, graceEndDate: graceEnd,
    daysLeftInGrace: Math.max(diffDays(graceEnd, store.today), 0),
    scheduledPaymentId: scheduled ? scheduled.id : null,
  };
}
function policyView(store, policy) {
  return { ...policy, premium: money(policy.premiumCents), ...deriveStatus(store, policy), balance: money(Math.max(policy.premiumCents - paidTowardCurrentDue(store, policy), 0)) };
}
function listPolicies(store, { q = "", status = "", product = "", sort = "dueDate" } = {}) {
  let rows = store.policies.map((p) => policyView(store, p));
  const needle = q.trim().toLowerCase();
  if (needle) rows = rows.filter((r) => [r.id, r.holder, r.product].join(" ").toLowerCase().includes(needle));
  if (status) rows = rows.filter((r) => r.status === status);
  if (product) rows = rows.filter((r) => r.product === product);
  const sorters = {
    dueDate: (a, b) => a.nextDueDate.localeCompare(b.nextDueDate),
    balanceDesc: (a, b) => b.balanceCents - a.balanceCents,
    premiumDesc: (a, b) => b.premiumCents - a.premiumCents,
    holder: (a, b) => a.holder.localeCompare(b.holder),
  };
  return rows.sort(sorters[sort] || sorters.dueDate);
}
function summary(store) {
  const views = store.policies.map((p) => policyView(store, p));
  const dueNext30 = views.filter((v) => v.daysUntilDue >= 0 && v.daysUntilDue <= 30).reduce((s, v) => s + v.balanceCents, 0);
  const overdue = views.filter((v) => v.daysUntilDue < 0).reduce((s, v) => s + v.balanceCents, 0);
  const paidThisYear = store.payments.filter((p) => p.status === "paid" && p.date.startsWith(store.today.slice(0, 4))).reduce((s, p) => s + p.amountCents, 0);
  const settled = store.payments.filter((p) => p.status === "paid" && p.amountCents > 0);
  const onTime = settled.filter((p) => diffDays(p.date, p.dueDate) <= 0).length;
  const byStatus = {};
  for (const v of views) byStatus[v.status] = (byStatus[v.status] || 0) + 1;
  return {
    today: store.today, policyCount: views.length,
    dueNext30Cents: dueNext30, dueNext30: money(dueNext30),
    overdueCents: overdue, overdue: money(overdue),
    paidThisYearCents: paidThisYear, paidThisYear: money(paidThisYear),
    autopayCount: views.filter((v) => v.autopay).length,
    onTimeRate: settled.length ? Math.round((onTime / settled.length) * 100) : null,
    byStatus,
    needsAttention: views.filter((v) => ["overdue-in-grace", "partial-overdue", "past-grace", "due-today", "partial-due-today"].includes(v.status)).map((v) => v.id),
  };
}
function paymentHistory(store, policyId) {
  return store.payments.filter((p) => !policyId || p.policyId === policyId)
    .slice().sort((a, b) => b.date.localeCompare(a.date))
    .map((p) => ({ ...p, amount: money(p.amountCents), onTime: p.status === "paid" ? diffDays(p.date, p.dueDate) <= 0 : null }));
}

// Pay (full or partial) toward current due. Overpaying rolls the due date forward.
function recordPayment(store, { policyId, amountCents, method, date } = {}) {
  const policy = store.policies.find((p) => p.id === policyId);
  if (!policy) return { ok: false, status: 404, error: "Policy not found." };
  if (!Number.isInteger(amountCents) || amountCents <= 0) return { ok: false, status: 400, error: "Amount must be a positive amount in cents." };
  if (method && !METHODS.includes(method)) return { ok: false, status: 400, error: "Unsupported payment method." };
  const payDate = date || store.today;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(payDate)) return { ok: false, status: 400, error: "Date must be yyyy-mm-dd." };
  const dueDate = policy.nextDueDate;
  const payment = {
    id: "PAY-" + store.seq++, policyId, amountCents, date: payDate, dueDate,
    method: method || policy.method, status: "paid",
    confirmation: "CONF-" + policy.id.slice(4) + "-" + (store.seq - 1),
  };
  store.payments.push(payment);
  // If this settles the current premium, advance to the next billing period.
  let advanced = false;
  if (paidTowardCurrentDue(store, policy) >= policy.premiumCents) {
    policy.nextDueDate = addMonths(policy.nextDueDate, FREQUENCY_MONTHS[policy.frequency]);
    advanced = true;
  }
  return { ok: true, payment: { ...payment, amount: money(amountCents) }, advanced, policy: policyView(store, policy) };
}
function schedulePayment(store, { policyId, date, method } = {}) {
  const policy = store.policies.find((p) => p.id === policyId);
  if (!policy) return { ok: false, status: 404, error: "Policy not found." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) return { ok: false, status: 400, error: "Date must be yyyy-mm-dd." };
  if (diffDays(date, store.today) < 0) return { ok: false, status: 400, error: "Scheduled date cannot be in the past." };
  if (scheduledForCurrentDue(store, policy)) return { ok: false, status: 409, error: "A payment is already scheduled for this due date." };
  const view = deriveStatus(store, policy);
  if (view.balanceCents <= 0) return { ok: false, status: 409, error: "Nothing is due for the current period." };
  const payment = { id: "PAY-" + store.seq++, policyId, amountCents: view.balanceCents, date, dueDate: policy.nextDueDate, method: method || policy.method, status: "scheduled", confirmation: null };
  store.payments.push(payment);
  return { ok: true, payment: { ...payment, amount: money(payment.amountCents) }, policy: policyView(store, policy) };
}
function cancelScheduled(store, paymentId) {
  const payment = store.payments.find((p) => p.id === paymentId);
  if (!payment) return { ok: false, status: 404, error: "Payment not found." };
  if (payment.status !== "scheduled") return { ok: false, status: 409, error: "Only a scheduled payment can be cancelled." };
  payment.status = "cancelled";
  return { ok: true, payment };
}
function retryFailed(store, paymentId) {
  const failed = store.payments.find((p) => p.id === paymentId);
  if (!failed) return { ok: false, status: 404, error: "Payment not found." };
  if (failed.status !== "failed") return { ok: false, status: 409, error: "Only a failed payment can be retried." };
  // Sample retry succeeds and settles that due date.
  return recordPayment(store, { policyId: failed.policyId, amountCents: failed.amountCents, method: failed.method });
}
function setAutopay(store, policyId, enabled) {
  const policy = store.policies.find((p) => p.id === policyId);
  if (!policy) return { ok: false, status: 404, error: "Policy not found." };
  policy.autopay = Boolean(enabled);
  return { ok: true, policy: policyView(store, policy) };
}
// Upcoming due-date calendar for the next N days.
function upcoming(store, days = 45) {
  return store.policies.map((p) => policyView(store, p))
    .filter((v) => v.daysUntilDue >= -v.graceDays && v.daysUntilDue <= days)
    .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate))
    .map((v) => ({ policyId: v.id, holder: v.holder, product: v.product, dueDate: v.nextDueDate, balance: v.balance, balanceCents: v.balanceCents, status: v.status, autopay: v.autopay }));
}

module.exports = { SAMPLE_TODAY, GRACE_DAYS, DUE_SOON_DAYS, FREQUENCY_MONTHS, METHODS, createStore, deriveStatus, policyView, listPolicies, summary, paymentHistory, recordPayment, schedulePayment, cancelScheduled, retryFailed, setAutopay, upcoming, addMonths, addDays, diffDays, money };
