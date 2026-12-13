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
  created_at TEXT NOT NULL,
  account_id INTEGER REFERENCES users(id),
  hidden INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS favorites (
  visitor_id TEXT NOT NULL,
  product_name TEXT NOT NULL REFERENCES products(name) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY(visitor_id, product_name)
);
CREATE INDEX IF NOT EXISTS idx_reviews_product ON reviews(product_name);

-- Account system and bonus mechanics
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  bonus_balance INTEGER NOT NULL DEFAULT 0,
  active_discount INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS user_favorites (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_name TEXT NOT NULL REFERENCES products(name) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY(user_id, product_name)
);
CREATE TABLE IF NOT EXISTS wheel_spins (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  last_spin_at TEXT NOT NULL,
  prize_kind TEXT NOT NULL,
  prize_value INTEGER NOT NULL,
  prize_label TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS review_replies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  review_id INTEGER NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
  account_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  author TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at TEXT NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS reply_reads (
  reply_id INTEGER NOT NULL REFERENCES review_replies(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  read_at TEXT NOT NULL,
  PRIMARY KEY(reply_id, user_id)
);
CREATE TABLE IF NOT EXISTS cart_checkouts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  delivery_method TEXT NOT NULL CHECK(delivery_method IN ('pickup', 'standard', 'priority')),
  delivery_fee INTEGER NOT NULL CHECK(delivery_fee >= 0),
  delivery_address TEXT NOT NULL,
  total INTEGER NOT NULL CHECK(total >= 0),
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  comment TEXT,
  price INTEGER NOT NULL,
  discount INTEGER NOT NULL,
  bonus_spent INTEGER NOT NULL,
  total INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  checkout_id INTEGER REFERENCES cart_checkouts(id)
);

-- Cart, recently viewed products and persistent favorite-price notifications
CREATE TABLE IF NOT EXISTS carts (
  owner_key TEXT NOT NULL,
  product_name TEXT NOT NULL REFERENCES products(name) ON DELETE CASCADE,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK(quantity BETWEEN 1 AND 99),
  updated_at TEXT NOT NULL,
  PRIMARY KEY(owner_key, product_name)
);
CREATE INDEX IF NOT EXISTS idx_cart_owner ON carts(owner_key);

CREATE TABLE IF NOT EXISTS recently_viewed (
  owner_key TEXT NOT NULL,
  product_name TEXT NOT NULL REFERENCES products(name) ON DELETE CASCADE,
  viewed_at TEXT NOT NULL,
  PRIMARY KEY(owner_key, product_name)
);
CREATE INDEX IF NOT EXISTS idx_viewed_owner ON recently_viewed(owner_key, viewed_at DESC);

CREATE TABLE IF NOT EXISTS profile_notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_name TEXT NOT NULL REFERENCES products(name) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL,
  read_at TEXT,
  UNIQUE(user_id, product_name, kind)
);
CREATE TABLE IF NOT EXISTS product_price_snapshots (
  product_name TEXT PRIMARY KEY REFERENCES products(name) ON DELETE CASCADE,
  price INTEGER NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shop_migrations (
  name TEXT PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS support_tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS support_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id INTEGER NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  sender TEXT NOT NULL CHECK(sender IN ('visitor', 'staff')),
  text TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_support_ticket ON support_messages(ticket_id, id);
