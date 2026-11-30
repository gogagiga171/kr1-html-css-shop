PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS products (
  name TEXT PRIMARY KEY,
  sort_order INTEGER NOT NULL DEFAULT 0,
  popular INTEGER NOT NULL DEFAULT 0,
  is_new INTEGER NOT NULL DEFAULT 0,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  alt TEXT,
  price INTEGER NOT NULL CHECK(price >= 0),
  image TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_name TEXT NOT NULL REFERENCES products(name) ON DELETE CASCADE,
  author TEXT NOT NULL,
  text TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS favorites (
  visitor_id TEXT NOT NULL,
  product_name TEXT NOT NULL REFERENCES products(name) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY(visitor_id, product_name)
);
CREATE INDEX IF NOT EXISTS idx_reviews_product ON reviews(product_name);
