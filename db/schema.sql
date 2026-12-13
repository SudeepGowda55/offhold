-- Off Hold schema. Two halves that never read each other's tables:
--   zid_*   the mock of Zid's Merchant API (stands in for api.zid.sa)
--   app_*   Off Hold itself, which only reaches store data through the Zid API

CREATE TABLE IF NOT EXISTS zid_stores (
  id             serial PRIMARY KEY,
  name           text NOT NULL,
  manager_token  text NOT NULL UNIQUE,
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS zid_customers (
  id         integer NOT NULL,
  store_id   integer NOT NULL REFERENCES zid_stores(id) ON DELETE CASCADE,
  name       text NOT NULL,
  mobile     text NOT NULL,
  email      text NOT NULL,
  language   text NOT NULL,
  created_at timestamptz NOT NULL,
  PRIMARY KEY (store_id, id)
);

CREATE TABLE IF NOT EXISTS zid_products (
  id          uuid NOT NULL,
  store_id    integer NOT NULL REFERENCES zid_stores(id) ON DELETE CASCADE,
  sku         text NOT NULL,
  name_en     text NOT NULL,
  name_ar     text NOT NULL,
  price       numeric(10,2) NOT NULL,
  sale_price  numeric(10,2),
  quantity    integer NOT NULL,
  is_infinite boolean NOT NULL DEFAULT false,
  category    text NOT NULL,
  PRIMARY KEY (store_id, id)
);

CREATE TABLE IF NOT EXISTS zid_orders (
  id              integer NOT NULL,
  store_id        integer NOT NULL REFERENCES zid_stores(id) ON DELETE CASCADE,
  code            text NOT NULL,
  customer_id     integer NOT NULL,
  status          text NOT NULL,
  payment_method  text NOT NULL,
  payment_status  text NOT NULL,
  shipping        jsonb NOT NULL,
  products        jsonb NOT NULL,
  order_total     numeric(10,2) NOT NULL,
  histories       jsonb NOT NULL DEFAULT '[]',
  created_at      timestamptz NOT NULL,
  updated_at      timestamptz NOT NULL,
  PRIMARY KEY (store_id, id)
);

CREATE TABLE IF NOT EXISTS zid_webhooks (
  id          uuid PRIMARY KEY,
  store_id    integer NOT NULL REFERENCES zid_stores(id) ON DELETE CASCADE,
  event       text NOT NULL,
  target_url  text NOT NULL,
  original_id text NOT NULL,
  conditions  jsonb NOT NULL DEFAULT '{}',
  username    text,
  password    text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS zid_webhook_deliveries (
  id           bigserial PRIMARY KEY,
  store_id     integer NOT NULL REFERENCES zid_stores(id) ON DELETE CASCADE,
  webhook_id   uuid NOT NULL,
  event        text NOT NULL,
  body         jsonb NOT NULL,
  http_status  integer,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app_sandboxes (
  id              uuid PRIMARY KEY,
  zid_store_id    integer NOT NULL,
  manager_token   text NOT NULL,
  webhook_user    text NOT NULL,
  webhook_pass    text NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app_calls (
  id             uuid PRIMARY KEY,
  sandbox_id     uuid NOT NULL REFERENCES app_sandboxes(id) ON DELETE CASCADE,
  caller_phone   text NOT NULL,
  customer_id    integer,
  customer_name  text,
  language       text,
  turns          integer NOT NULL DEFAULT 0,
  pending_cancel jsonb,
  history        jsonb NOT NULL DEFAULT '[]',
  started_at     timestamptz NOT NULL DEFAULT now(),
  last_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app_tool_calls (
  id          bigserial PRIMARY KEY,
  call_id     uuid NOT NULL REFERENCES app_calls(id) ON DELETE CASCADE,
  turn        integer NOT NULL,
  tool        text NOT NULL,
  args        jsonb NOT NULL,
  outcome     text NOT NULL,
  detail      jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app_transcript (
  id          bigserial PRIMARY KEY,
  call_id     uuid NOT NULL REFERENCES app_calls(id) ON DELETE CASCADE,
  role        text NOT NULL,
  text        text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app_status_events (
  id           bigserial PRIMARY KEY,
  sandbox_id   uuid NOT NULL REFERENCES app_sandboxes(id) ON DELETE CASCADE,
  dedupe_key   text NOT NULL,
  event        text NOT NULL,
  order_id     integer NOT NULL,
  customer_id  integer NOT NULL,
  status       text NOT NULL,
  payload      jsonb NOT NULL,
  received_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (sandbox_id, dedupe_key)
);

CREATE TABLE IF NOT EXISTS app_webhook_log (
  id          bigserial PRIMARY KEY,
  sandbox_id  uuid,
  event       text NOT NULL,
  verdict     text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app_handoffs (
  id          bigserial PRIMARY KEY,
  call_id     uuid NOT NULL REFERENCES app_calls(id) ON DELETE CASCADE,
  reason      text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app_rate_hits (
  bucket      text NOT NULL,
  window_start timestamptz NOT NULL,
  hits        integer NOT NULL,
  PRIMARY KEY (bucket, window_start)
);
