CREATE SCHEMA IF NOT EXISTS erp_finance;

CREATE TABLE erp_finance.fiscal_period (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id uuid NOT NULL REFERENCES erp_identity.campus(id),
  period_month text NOT NULL, -- YYYY-MM
  status text NOT NULL CHECK (status IN ('Open','SoftClosed','Locked')),
  closed_by uuid REFERENCES erp_identity.account(id),
  closed_at timestamptz,
  UNIQUE (campus_id, period_month)
);

CREATE TABLE erp_finance.fee_structure (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id uuid NOT NULL REFERENCES erp_identity.campus(id),
  program_id uuid NOT NULL REFERENCES erp_academics.program(id),
  batch_id uuid NOT NULL REFERENCES erp_academics.batch(id),
  semester int NOT NULL,
  name text NOT NULL,
  lines jsonb NOT NULL, -- [{"head":"Tuition Fee","amount_paise":4500000},{"head":"Lab Fee","amount_paise":500000}]
  late_fee_per_day_paise bigint NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true
);

CREATE TABLE erp_finance.invoice (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id uuid NOT NULL REFERENCES erp_identity.campus(id),
  invoice_no text NOT NULL,
  student_id uuid NOT NULL REFERENCES erp_students.student(id),
  term_id uuid NOT NULL REFERENCES erp_academics.academic_term(id),
  due_date date NOT NULL,
  total_charges_paise bigint NOT NULL CHECK (total_charges_paise > 0),
  total_credits_paise bigint NOT NULL DEFAULT 0 CHECK (total_credits_paise >= 0),
  total_paid_paise bigint NOT NULL DEFAULT 0 CHECK (total_paid_paise >= 0),
  balance_paise bigint GENERATED ALWAYS AS (total_charges_paise - total_credits_paise - total_paid_paise) STORED,
  status text NOT NULL CHECK (status IN ('Issued','PartPaid','Settled','Overdue','Cancelled')),
  revision int NOT NULL DEFAULT 1,
  UNIQUE (campus_id, invoice_no),
  CHECK (total_credits_paise + total_paid_paise <= total_charges_paise)
);

CREATE TABLE erp_finance.receipt (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id uuid NOT NULL REFERENCES erp_identity.campus(id),
  receipt_no text NOT NULL,
  invoice_id uuid NOT NULL REFERENCES erp_finance.invoice(id),
  student_id uuid NOT NULL REFERENCES erp_students.student(id),
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  method text NOT NULL CHECK (method IN ('UPI','Gateway','NEFT','DD','Cash','Cheque')),
  reference_no text NOT NULL,
  gateway_event_id text UNIQUE, -- Prevents duplicate webhook credit
  paid_on date NOT NULL,
  status text NOT NULL CHECK (status IN ('Posted','Reversed','Refunded')),
  reversal_reason text,
  UNIQUE (campus_id, method, reference_no)
);

CREATE TABLE erp_finance.scholarship_award (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES erp_finance.invoice(id),
  student_id uuid NOT NULL REFERENCES erp_students.student(id),
  scheme_name text NOT NULL,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  status text NOT NULL CHECK (status IN ('Requested','Reviewed','Granted','Revoked')),
  requested_by uuid NOT NULL REFERENCES erp_identity.account(id),
  approved_by uuid REFERENCES erp_identity.account(id),
  CHECK (approved_by IS NULL OR approved_by <> requested_by) -- Maker-Checker Enforcement
);

-- Persisted Double-Entry General Ledger (Replaces read-only journal projection)
CREATE TABLE erp_finance.journal_entry (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id uuid NOT NULL REFERENCES erp_identity.campus(id),
  fiscal_period_id uuid NOT NULL REFERENCES erp_finance.fiscal_period(id),
  entry_date date NOT NULL,
  source_module text NOT NULL,
  source_id uuid NOT NULL,
  narration text NOT NULL,
  posted_by uuid NOT NULL REFERENCES erp_identity.account(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE erp_finance.journal_line (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_entry_id uuid NOT NULL REFERENCES erp_finance.journal_entry(id),
  account_code text NOT NULL, -- e.g. 1010-BANK, 1200-STUDENT-AR, 4010-TUITION-REV, 5020-SCHOLARSHIP-EXP
  debit_paise bigint NOT NULL DEFAULT 0 CHECK (debit_paise >= 0),
  credit_paise bigint NOT NULL DEFAULT 0 CHECK (credit_paise >= 0),
  CHECK ((debit_paise > 0 AND credit_paise = 0) OR (credit_paise > 0 AND debit_paise = 0))
);
