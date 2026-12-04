BEGIN;

CREATE TABLE IF NOT EXISTS repair_work_orders (
  work_order_id uuid PRIMARY KEY,
  revision integer NOT NULL CHECK (revision > 0),
  state_code text NOT NULL,
  technician_id uuid NULL,
  summary text NULL,
  updated_at_utc timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS outbox_messages (
  message_id uuid PRIMARY KEY,
  message_json jsonb NOT NULL,
  sent boolean NOT NULL DEFAULT false,
  created_at_utc timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_outbox_messages_pending
  ON outbox_messages (sent, created_at_utc);

CREATE TABLE IF NOT EXISTS maintenance_work_reports (
  message_id uuid PRIMARY KEY,
  correlation_id uuid NOT NULL,
  repair_request_id uuid NOT NULL,
  work_order_id uuid NOT NULL,
  report_id uuid NOT NULL,
  technician_id uuid NOT NULL,
  revision integer NOT NULL CHECK (revision > 0),
  contract_version integer NOT NULL DEFAULT 1,
  state_code text NOT NULL,
  summary text NOT NULL,
  occurred_at_utc timestamptz NOT NULL,
  reported_at_utc timestamptz NOT NULL,
  registered_at_utc timestamptz NOT NULL,
  CONSTRAINT ux_maintenance_work_reports_order_revision UNIQUE (work_order_id, revision)
);

CREATE TABLE IF NOT EXISTS inbox_messages (
  message_id uuid PRIMARY KEY,
  canonical text NOT NULL,
  work_order_id uuid NOT NULL,
  revision integer NOT NULL,
  received_at_utc timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS maintenance_work_queue_read_model (
  work_order_id uuid PRIMARY KEY,
  revision integer NOT NULL CHECK (revision > 0),
  status text NOT NULL,
  technician_id uuid NOT NULL,
  summary text NOT NULL,
  updated_at_utc timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_work_queue_status
  ON maintenance_work_queue_read_model (status, updated_at_utc DESC);

COMMIT;
