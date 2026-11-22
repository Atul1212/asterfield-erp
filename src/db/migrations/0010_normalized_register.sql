-- A campus becomes eligible for normalized reads after a complete import.
ALTER TABLE erp_cutover.import_batch ADD UNIQUE (campus_id,id);
CREATE TABLE erp_students.normalized_register (
  campus_id uuid PRIMARY KEY,
  batch_id uuid NOT NULL,
  converted_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(campus_id,batch_id) REFERENCES erp_cutover.import_batch(campus_id,id)
);
ALTER TABLE erp_finance.receipt DROP CONSTRAINT receipt_method_check,
  ADD CHECK (method IN ('UPI','Gateway','NEFT','DD','Cash','Cheque','Bank transfer','Card','Not recorded'));
ALTER TABLE erp_finance.invoice ADD COLUMN title text;
ALTER TABLE erp_finance.receipt ADD COLUMN title text;
