const test = require("node:test");
const assert = require("node:assert/strict");
const P = require("../lib/payments");

test("status badges derive from due date, grace and partial payments", () => {
  const s = P.createStore(); // today 2026-12-22
  const byId = Object.fromEntries(P.listPolicies(s).map((p) => [p.id, p]));
  assert.equal(byId["POL-1001"].status, "due-soon");        // due Dec 27, within 7 days
  assert.equal(byId["POL-1002"].status, "due-today");       // due Dec 22
  assert.equal(byId["POL-1003"].status, "partial-overdue"); // due Dec 10, $40 of $96.50 paid
  assert.equal(byId["POL-1003"].balanceCents, 5650);
  assert.equal(byId["POL-1004"].status, "past-grace");      // due Nov 20, grace ended Dec 5
  assert.equal(byId["POL-1005"].status, "upcoming");        // due Feb 1
  assert.equal(byId["POL-1006"].status, "scheduled");       // scheduled for Jan 5
});

test("grace window math", () => {
  const s = P.createStore();
  const cara = P.listPolicies(s).find((p) => p.id === "POL-1003");
  assert.equal(cara.graceEndDate, "2026-12-25");
  assert.equal(cara.daysLeftInGrace, 3);
});

test("summary totals in integer cents", () => {
  const sum = P.summary(P.createStore());
  assert.equal(sum.policyCount, 6);
  assert.equal(sum.overdueCents, 5650 + 54100);
  assert.equal(sum.dueNext30Cents, 4825 + 31240 + 7315);
  assert.equal(sum.autopayCount, 3);
  assert.ok(sum.needsAttention.includes("POL-1004"));
});

test("full payment settles premium and advances due date by frequency", () => {
  const s = P.createStore();
  const r = P.recordPayment(s, { policyId: "POL-1002", amountCents: 31240 });
  assert.equal(r.ok, true); assert.equal(r.advanced, true);
  assert.equal(r.policy.nextDueDate, "2027-01-22"); // monthly
  assert.ok(r.payment.confirmation);
});

test("partial payment reduces balance without advancing", () => {
  const s = P.createStore();
  const r = P.recordPayment(s, { policyId: "POL-1003", amountCents: 2000 });
  assert.equal(r.advanced, false);
  assert.equal(r.policy.balanceCents, 3650);
  assert.equal(r.policy.status, "partial-overdue");
});

test("paying remaining balance after partial advances quarterly correctly", () => {
  const s = P.createStore();
  const r = P.recordPayment(s, { policyId: "POL-1004", amountCents: 54100 });
  assert.equal(r.policy.nextDueDate, "2027-02-20"); // quarterly from Nov 20
});

test("addMonths clamps month-end (Jan 31 + 1 month)", () => {
  assert.equal(P.addMonths("2027-01-31", 1), "2027-02-28");
  assert.equal(P.addMonths("2026-12-22", 12), "2027-12-22");
});

test("schedule, duplicate-schedule conflict, and cancel", () => {
  const s = P.createStore();
  const r = P.schedulePayment(s, { policyId: "POL-1001", date: "2026-12-27" });
  assert.equal(r.ok, true); assert.equal(r.policy.status, "scheduled");
  assert.equal(P.schedulePayment(s, { policyId: "POL-1001", date: "2026-12-27" }).status, 409);
  assert.equal(P.schedulePayment(s, { policyId: "POL-1002", date: "2026-12-01" }).status, 400); // past
  assert.equal(P.cancelScheduled(s, r.payment.id).ok, true);
  assert.equal(P.cancelScheduled(s, r.payment.id).status, 409); // already cancelled
});

test("retrying a failed payment settles it; retrying paid is refused", () => {
  const s = P.createStore();
  const r = P.retryFailed(s, "PAY-9005");
  assert.equal(r.ok, true); assert.equal(r.advanced, true);
  assert.equal(P.retryFailed(s, "PAY-9001").status, 409);
});

test("validation: bad amount, method, unknown policy", () => {
  const s = P.createStore();
  assert.equal(P.recordPayment(s, { policyId: "POL-1001", amountCents: 0 }).status, 400);
  assert.equal(P.recordPayment(s, { policyId: "POL-1001", amountCents: 10.5 }).status, 400);
  assert.equal(P.recordPayment(s, { policyId: "POL-1001", amountCents: 100, method: "cash" }).status, 400);
  assert.equal(P.recordPayment(s, { policyId: "NOPE", amountCents: 100 }).status, 404);
});

test("search, status filter and sorting", () => {
  const s = P.createStore();
  assert.equal(P.listPolicies(s, { q: "term life" }).length, 2);
  assert.equal(P.listPolicies(s, { status: "past-grace" }).length, 1);
  const sorted = P.listPolicies(s, { sort: "balanceDesc" });
  assert.equal(sorted[0].id, "POL-1005"); // $1,200 annual balance is largest
});

test("payment history is newest-first with on-time flags; autopay toggle", () => {
  const s = P.createStore();
  const hist = P.paymentHistory(s, "POL-1003");
  assert.equal(hist[0].id, "PAY-9004");
  assert.equal(hist[0].onTime, false); // paid Dec 12 for Dec 10 due date
  assert.equal(P.setAutopay(s, "POL-1002", true).policy.autopay, true);
  assert.equal(P.upcoming(s, 10).some((u) => u.policyId === "POL-1002"), true);
});
