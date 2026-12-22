import { useEffect, useState } from "react";
import type { Payment, PolicyView } from "../types";

// React/TypeScript version of the same tracker the zero-install demo serves.
// Status is always derived server-side from due date + grace + payments,
// so the badge can never drift from the underlying ledger.
export function PaymentTracker() {
  const [policies, setPolicies] = useState<PolicyView[]>([]);
  const [history, setHistory] = useState<Payment[]>([]);
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    const params = new URLSearchParams({ q: query });
    const p = await (await fetch(`/api/policies?${params}`)).json();
    setPolicies(p.policies);
    const h = await (await fetch("/api/payments")).json();
    setHistory(h.payments);
  }
  useEffect(() => { load(); }, [query]);

  async function pay(policy: PolicyView) {
    const res = await fetch("/api/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ policyId: policy.id, amountCents: policy.balanceCents }),
    });
    const r = await res.json();
    setMessage(r.ok ? `Paid ${policy.balance} for ${policy.id}. Confirmation ${r.payment.confirmation}.` : r.error);
    load();
  }

  return (
    <main>
      <h1>Premium Payment Tracker</h1>
      <label>
        Search policies
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <p role="status" aria-live="polite">{message}</p>
      <table aria-label="Policies and premium status">
        <thead>
          <tr><th>Policy</th><th>Holder</th><th>Balance</th><th>Next due</th><th>Status</th><th>Action</th></tr>
        </thead>
        <tbody>
          {policies.map((p) => (
            <tr key={p.id}>
              <td>{p.id}</td><td>{p.holder}</td><td>{p.balance}</td><td>{p.nextDueDate}</td>
              <td><span className={`badge ${p.status}`}>{p.status.replaceAll("-", " ")}</span></td>
              <td>{p.balanceCents > 0 && <button onClick={() => pay(p)}>Pay {p.balance}</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>Payment history</h2>
      <ul>
        {history.map((p) => (
          <li key={p.id}>{p.date} — {p.policyId}: {p.amount} ({p.status})</li>
        ))}
      </ul>
    </main>
  );
}
