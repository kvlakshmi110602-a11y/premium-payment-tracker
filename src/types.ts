export type PaymentStatus =
  | "paid" | "due-soon" | "due-today" | "partial-due-today"
  | "overdue-in-grace" | "partial-overdue" | "past-grace" | "scheduled" | "upcoming";

export interface PolicyView {
  id: string;
  holder: string;
  product: string;
  premiumCents: number;
  premium: string;
  balanceCents: number;
  balance: string;
  frequency: "monthly" | "quarterly" | "semiannual" | "annual";
  nextDueDate: string;
  graceEndDate: string;
  daysUntilDue: number;
  daysLeftInGrace: number;
  autopay: boolean;
  method: "bank-account" | "debit-card" | "credit-card";
  methodLast4: string;
  status: PaymentStatus;
}

export interface Payment {
  id: string;
  policyId: string;
  amountCents: number;
  amount: string;
  date: string;
  dueDate: string;
  method: string;
  status: "paid" | "scheduled" | "failed" | "cancelled";
  confirmation: string | null;
  onTime: boolean | null;
}
