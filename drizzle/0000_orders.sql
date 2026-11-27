CREATE TABLE orders (
  request_key TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  customer TEXT NOT NULL,
  items TEXT NOT NULL,
  total INTEGER NOT NULL,
  method TEXT NOT NULL,
  created TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX orders_by_customer ON orders(customer, created);

