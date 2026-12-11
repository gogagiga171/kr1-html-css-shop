package main

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"
	"time"

	_ "github.com/mattn/go-sqlite3"
)

type Product struct {
	Name        string `json:"name"`
	Popular     bool   `json:"popular,omitempty"`
	IsNew       bool   `json:"isNew,omitempty"`
	Category    string `json:"category"`
	Description string `json:"description"`
	Alt         string `json:"alt,omitempty"`
	Price       int    `json:"price"`
	Image       string `json:"image"`
}
type ReviewReply struct {
	ID     int64  `json:"id"`
	Author string `json:"author"`
	Text   string `json:"text"`
	Date   string `json:"date"`
	Read   bool   `json:"read"`
}
type Review struct {
	ID          int64         `json:"id"`
	ProductName string        `json:"product_name"`
	Author      string        `json:"author"`
	Text        string        `json:"text"`
	Rating      int           `json:"rating"`
	Date        string        `json:"date"`
	Replies     []ReviewReply `json:"replies,omitempty"`
}
type ReviewInput struct {
	ProductName string `json:"product_name"`
	Author      string `json:"author"`
	Text        string `json:"text"`
	Rating      int    `json:"rating"`
}
type FavoriteInput struct {
	ProductName string `json:"product_name"`
}

var db *sql.DB
var productFile string

func main() {
	webDir, err := os.Getwd()
	if err != nil {
		log.Fatal(err)
	}
	if len(os.Args) > 1 {
		webDir = os.Args[1]
	} else if _, err := os.Stat(filepath.Join(webDir, "index.html")); err != nil {
		parent := filepath.Dir(webDir)
		if _, parentErr := os.Stat(filepath.Join(parent, "index.html")); parentErr == nil {
			webDir = parent
		}
	}
	dbPath := filepath.Join(webDir, "data", "instrumental.db")
	productFile = filepath.Join(webDir, "backend", "data", "products.json")
	if err := os.MkdirAll(filepath.Dir(dbPath), 0755); err != nil {
		log.Fatal(err)
	}
	db, err = sql.Open("sqlite3", dbPath+"?_foreign_keys=on&_journal_mode=WAL&_busy_timeout=5000")
	if err != nil {
		log.Fatal(err)
	}
	// Allow concurrent HTTP handlers and nested read queries. With one connection,
	// a handler holding rows open while issuing another query deadlocks forever.
	db.SetMaxOpenConns(8)
	db.SetMaxIdleConns(4)
	defer db.Close()
	if err := migrateAndSeed(); err != nil {
		log.Fatal(err)
	}

	mux := http.NewServeMux()
	mux.HandleFunc("/api/products", productsHandler)
	mux.HandleFunc("/api/reviews", reviewsHandler)
	mux.HandleFunc("/api/favorites", favoritesHandler)
	mux.HandleFunc("/api/favorites/", favoriteDeleteHandler)
	mux.HandleFunc("/api/cart", cartHandler)
	mux.HandleFunc("/api/cart/checkout", cartCheckoutHandler)
	mux.HandleFunc("/api/cart/", cartItemHandler)
	mux.HandleFunc("/api/viewed", viewedHandler)
	mux.HandleFunc("/api/profile/seen", markProfileSeenHandler)
	mux.HandleFunc("/api/notifications/count", notificationCountHandler)
	registerAuthRoutes(mux)
	mux.Handle("/", staticHandler(webDir))

	addr := ":8080"
	log.Printf("Instrumental server listening on %s; serving %s", addr, webDir)
	log.Fatal(http.ListenAndServe(addr, mux))
}

func staticHandler(root string) http.Handler {
	files := http.FileServer(http.Dir(root))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		cleanPath := path.Clean("/" + r.URL.Path)
		if cleanPath == "/data" || strings.HasPrefix(cleanPath, "/data/") || cleanPath == "/backend" || strings.HasPrefix(cleanPath, "/backend/") || strings.Contains(cleanPath, "/.git/") {
			http.NotFound(w, r)
			return
		}
		files.ServeHTTP(w, r)
	})
}

func migrateAndSeed() error {
	schema := []string{
		`CREATE TABLE IF NOT EXISTS products (name TEXT PRIMARY KEY, sort_order INTEGER NOT NULL DEFAULT 0, popular INTEGER NOT NULL DEFAULT 0, is_new INTEGER NOT NULL DEFAULT 0, category TEXT NOT NULL, description TEXT NOT NULL, alt TEXT, price INTEGER NOT NULL CHECK(price>=0), image TEXT NOT NULL)`,
		`CREATE TABLE IF NOT EXISTS reviews (id INTEGER PRIMARY KEY AUTOINCREMENT, product_name TEXT NOT NULL REFERENCES products(name) ON DELETE CASCADE, author TEXT NOT NULL, text TEXT NOT NULL, rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5), created_at TEXT NOT NULL)`,
		`CREATE TABLE IF NOT EXISTS favorites (visitor_id TEXT NOT NULL, product_name TEXT NOT NULL REFERENCES products(name) ON DELETE CASCADE, created_at TEXT NOT NULL, PRIMARY KEY(visitor_id, product_name))`,
		`CREATE INDEX IF NOT EXISTS idx_reviews_product ON reviews(product_name)`,
		`CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, bonus_balance INTEGER NOT NULL DEFAULT 0, active_discount INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL)`,
		`CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at TEXT NOT NULL)`,
		`CREATE TABLE IF NOT EXISTS user_favorites (user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, product_name TEXT NOT NULL REFERENCES products(name) ON DELETE CASCADE, created_at TEXT NOT NULL, PRIMARY KEY(user_id,product_name))`,
		`CREATE TABLE IF NOT EXISTS wheel_spins (user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, last_spin_at TEXT NOT NULL, prize_kind TEXT NOT NULL, prize_value INTEGER NOT NULL, prize_label TEXT NOT NULL)`,
		`CREATE TABLE IF NOT EXISTS review_replies (id INTEGER PRIMARY KEY AUTOINCREMENT, review_id INTEGER NOT NULL REFERENCES reviews(id) ON DELETE CASCADE, account_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, author TEXT NOT NULL, text TEXT NOT NULL, created_at TEXT NOT NULL)`,
		`CREATE TABLE IF NOT EXISTS reply_reads (reply_id INTEGER NOT NULL REFERENCES review_replies(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, read_at TEXT NOT NULL, PRIMARY KEY(reply_id,user_id))`,
		`CREATE TABLE IF NOT EXISTS orders (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER REFERENCES users(id) ON DELETE SET NULL, product_name TEXT NOT NULL, customer_name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL, comment TEXT, price INTEGER NOT NULL, discount INTEGER NOT NULL, bonus_spent INTEGER NOT NULL, total INTEGER NOT NULL, created_at TEXT NOT NULL)`,
		`CREATE TABLE IF NOT EXISTS carts (owner_key TEXT NOT NULL, product_name TEXT NOT NULL REFERENCES products(name) ON DELETE CASCADE, quantity INTEGER NOT NULL DEFAULT 1 CHECK(quantity BETWEEN 1 AND 99), updated_at TEXT NOT NULL, PRIMARY KEY(owner_key,product_name))`,
		`CREATE TABLE IF NOT EXISTS recently_viewed (owner_key TEXT NOT NULL, product_name TEXT NOT NULL REFERENCES products(name) ON DELETE CASCADE, viewed_at TEXT NOT NULL, PRIMARY KEY(owner_key,product_name))`,
		`CREATE TABLE IF NOT EXISTS profile_notifications (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, product_name TEXT NOT NULL REFERENCES products(name) ON DELETE CASCADE, kind TEXT NOT NULL, message TEXT NOT NULL, created_at TEXT NOT NULL, read_at TEXT, UNIQUE(user_id,product_name,kind))`,
		`CREATE TABLE IF NOT EXISTS product_price_snapshots (product_name TEXT PRIMARY KEY REFERENCES products(name) ON DELETE CASCADE, price INTEGER NOT NULL, updated_at TEXT NOT NULL)`,
		`CREATE INDEX IF NOT EXISTS idx_cart_owner ON carts(owner_key)`,
		`CREATE INDEX IF NOT EXISTS idx_viewed_owner ON recently_viewed(owner_key,viewed_at DESC)`,
	}
	for _, q := range schema {
		if _, err := db.Exec(q); err != nil {
			return err
		}
	}
	if _, err := db.Exec(`ALTER TABLE reviews ADD COLUMN account_id INTEGER REFERENCES users(id)`); err != nil && !strings.Contains(strings.ToLower(err.Error()), "duplicate column") {
		return err
	}
	var count int
	if err := db.QueryRow(`SELECT COUNT(*) FROM products`).Scan(&count); err != nil {
		return err
	}
	if count > 0 {
		return nil
	}
	raw, err := os.ReadFile(productFile)
	if err != nil {
		return fmt.Errorf("read product seed file: %w", err)
	}
	var products []Product
	raw = []byte(strings.TrimSpace(string(raw)))
	if len(raw) == 0 {
		return fmt.Errorf("products.json is empty")
	}
	if raw[0] == '[' {
		if err := json.Unmarshal(raw, &products); err != nil {
			return fmt.Errorf("decode products array: %w", err)
		}
	} else if raw[0] == '{' {
		var wrapper struct {
			Products []Product `json:"products"`
		}
		if err := json.Unmarshal(raw, &wrapper); err != nil {
			return fmt.Errorf("decode products object: %w", err)
		}
		products = wrapper.Products
	} else {
		return fmt.Errorf("unexpected products.json format")
	}
	if len(products) == 0 {
		return fmt.Errorf("no products found in products.json")
	}
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	stmt, err := tx.Prepare(`INSERT INTO products(name,sort_order,popular,is_new,category,description,alt,price,image) VALUES(?,?,?,?,?,?,?,?,?)`)
	if err != nil {
		tx.Rollback()
		return err
	}
	defer stmt.Close()
	for index, p := range products {
		_, err = stmt.Exec(p.Name, index, boolInt(p.Popular), boolInt(p.IsNew), p.Category, p.Description, p.Alt, p.Price, p.Image)
		if err != nil {
			tx.Rollback()
			return err
		}
	}
	return tx.Commit()
}
func boolInt(v bool) int {
	if v {
		return 1
	}
	return 0
}
func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}
func decodeJSON(w http.ResponseWriter, r *http.Request, dst any) error {
	r.Body = http.MaxBytesReader(w, r.Body, 32*1024)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	return dec.Decode(dst)
}
func productsHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		w.Header().Set("Allow", "GET")
		http.Error(w, "method not allowed", 405)
		return
	}
	rows, err := db.Query(`SELECT name,popular,is_new,category,description,alt,price,image FROM products ORDER BY sort_order`)
	if err != nil {
		writeJSON(w, 500, map[string]string{"error": "database error"})
		return
	}
	defer rows.Close()
	out := []Product{}
	for rows.Next() {
		var p Product
		var popular, isNew int
		if err := rows.Scan(&p.Name, &popular, &isNew, &p.Category, &p.Description, &p.Alt, &p.Price, &p.Image); err != nil {
			writeJSON(w, 500, map[string]string{"error": "database error"})
			return
		}
		p.Popular = popular != 0
		p.IsNew = isNew != 0
		out = append(out, p)
	}
	if err := rows.Err(); err != nil {
		writeJSON(w, 500, map[string]string{"error": "database error"})
		return
	}
	for _, p := range out {
		syncProductPrice(p)
	}
	writeJSON(w, 200, out)
}
func ensureVisitor(w http.ResponseWriter, r *http.Request) string {
	c, err := r.Cookie("instrumental_visitor")
	if err == nil && len(c.Value) >= 32 {
		return c.Value
	}
	id, err := sqliteUUID()
	if err != nil {
		return ""
	}
	http.SetCookie(w, &http.Cookie{Name: "instrumental_visitor", Value: id, Path: "/", HttpOnly: true, SameSite: http.SameSiteLaxMode, MaxAge: 60 * 60 * 24 * 365})
	return id
}
func sqliteUUID() (string, error) {
	var s string // use SQLite's randomblob to avoid extra dependencies
	if err := db.QueryRow(`SELECT lower(hex(randomblob(16)))`).Scan(&s); err != nil {
		return "", err
	}
	return s, nil
}
func validProduct(name string) bool {
	var exists int
	err := db.QueryRow(`SELECT 1 FROM products WHERE name=?`, name).Scan(&exists)
	return err == nil
}
func reviewsHandler(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case http.MethodGet:
		name := strings.TrimSpace(r.URL.Query().Get("product"))
		if name == "" {
			writeJSON(w, 400, map[string]string{"error": "product is required"})
			return
		}
		rows, err := db.Query(`SELECT id,product_name,author,text,rating,created_at FROM reviews WHERE product_name=? ORDER BY id DESC`, name)
		if err != nil {
			writeJSON(w, 500, map[string]string{"error": "database error"})
			return
		}
		defer rows.Close()
		out := []Review{}
		for rows.Next() {
			var v Review
			if err := rows.Scan(&v.ID, &v.ProductName, &v.Author, &v.Text, &v.Rating, &v.Date); err != nil {
				writeJSON(w, 500, map[string]string{"error": "database error"})
				return
			}
			v.Replies = []ReviewReply{}
			rr, qerr := db.Query(`SELECT rr.id,rr.author,rr.text,rr.created_at,CASE WHEN rd.reply_id IS NULL THEN 0 ELSE 1 END FROM review_replies rr LEFT JOIN reply_reads rd ON rd.reply_id=rr.id AND rd.user_id=? WHERE rr.review_id=? ORDER BY rr.id`, func() int64 {
				if a, ok := currentAccount(r); ok {
					return a.ID
				}
				return -1
			}(), v.ID)
			if qerr == nil {
				for rr.Next() {
					var rep ReviewReply
					var read int
					rr.Scan(&rep.ID, &rep.Author, &rep.Text, &rep.Date, &read)
					rep.Read = read != 0
					v.Replies = append(v.Replies, rep)
				}
				rr.Close()
			}
			out = append(out, v)
		}
		writeJSON(w, 200, out)
	case http.MethodPost:
		var in ReviewInput
		if err := decodeJSON(w, r, &in); err != nil {
			writeJSON(w, 400, map[string]string{"error": "invalid JSON"})
			return
		}
		in.ProductName = strings.TrimSpace(in.ProductName)
		in.Author = strings.TrimSpace(in.Author)
		in.Text = strings.TrimSpace(in.Text)
		if !validProduct(in.ProductName) || in.Author == "" || len(in.Author) > 80 || in.Text == "" || len(in.Text) > 2000 || in.Rating < 1 || in.Rating > 5 {
			writeJSON(w, 400, map[string]string{"error": "invalid review data"})
			return
		}
		now := time.Now().UTC().Format(time.RFC3339)
		account, logged := currentAccount(r)
		var res sql.Result
		var err error
		if logged {
			in.Author = account.Name
			res, err = db.Exec(`INSERT INTO reviews(product_name,author,text,rating,created_at,account_id) VALUES(?,?,?,?,?,?)`, in.ProductName, in.Author, in.Text, in.Rating, now, account.ID)
		} else {
			res, err = db.Exec(`INSERT INTO reviews(product_name,author,text,rating,created_at) VALUES(?,?,?,?,?)`, in.ProductName, in.Author, in.Text, in.Rating, now)
		}
		if err != nil {
			writeJSON(w, 500, map[string]string{"error": "could not save review"})
			return
		}
		id, _ := res.LastInsertId()
		writeJSON(w, 201, Review{ID: id, ProductName: in.ProductName, Author: in.Author, Text: in.Text, Rating: in.Rating, Date: now})
	default:
		w.Header().Set("Allow", "GET, POST")
		http.Error(w, "method not allowed", 405)
	}
}
func favoritesHandler(w http.ResponseWriter, r *http.Request) {
	visitor := ensureVisitor(w, r)
	account, logged := currentAccount(r)
	if visitor == "" && !logged {
		writeJSON(w, 500, map[string]string{"error": "could not establish visitor session"})
		return
	}
	switch r.Method {
	case http.MethodGet:
		var rows *sql.Rows
		var err error
		if logged {
			rows, err = db.Query(`SELECT p.name,p.popular,p.is_new,p.category,p.description,p.alt,p.price,p.image FROM user_favorites f JOIN products p ON p.name=f.product_name WHERE f.user_id=? ORDER BY f.created_at DESC`, account.ID)
		} else {
			rows, err = db.Query(`SELECT p.name,p.popular,p.is_new,p.category,p.description,p.alt,p.price,p.image FROM favorites f JOIN products p ON p.name=f.product_name WHERE f.visitor_id=? ORDER BY f.created_at DESC`, visitor)
		}
		if err != nil {
			writeJSON(w, 500, map[string]string{"error": "database error"})
			return
		}
		defer rows.Close()
		out := []Product{}
		for rows.Next() {
			var p Product
			var popular, newv int
			if rows.Scan(&p.Name, &popular, &newv, &p.Category, &p.Description, &p.Alt, &p.Price, &p.Image) != nil {
				writeJSON(w, 500, map[string]string{"error": "database error"})
				return
			}
			p.Popular = popular != 0
			p.IsNew = newv != 0
			out = append(out, p)
		}
		writeJSON(w, 200, out)
	case http.MethodPost:
		var in FavoriteInput
		if decodeJSON(w, r, &in) != nil {
			writeJSON(w, 400, map[string]string{"error": "invalid JSON"})
			return
		}
		in.ProductName = strings.TrimSpace(in.ProductName)
		if !validProduct(in.ProductName) {
			writeJSON(w, 404, map[string]string{"error": "product not found"})
			return
		}
		if logged {
			var exists int
			err := db.QueryRow(`SELECT 1 FROM user_favorites WHERE user_id=? AND product_name=?`, account.ID, in.ProductName).Scan(&exists)
			if err == nil {
				db.Exec(`DELETE FROM user_favorites WHERE user_id=? AND product_name=?`, account.ID, in.ProductName)
				writeJSON(w, 200, map[string]bool{"favorited": false})
			} else if errors.Is(err, sql.ErrNoRows) {
				db.Exec(`INSERT INTO user_favorites(user_id,product_name,created_at) VALUES(?,?,?)`, account.ID, in.ProductName, time.Now().UTC().Format(time.RFC3339))
				writeJSON(w, 200, map[string]bool{"favorited": true})
			} else {
				writeJSON(w, 500, map[string]string{"error": "database error"})
			}
		} else {
			var exists int
			err := db.QueryRow(`SELECT 1 FROM favorites WHERE visitor_id=? AND product_name=?`, visitor, in.ProductName).Scan(&exists)
			if err == nil {
				db.Exec(`DELETE FROM favorites WHERE visitor_id=? AND product_name=?`, visitor, in.ProductName)
				writeJSON(w, 200, map[string]bool{"favorited": false})
			} else if errors.Is(err, sql.ErrNoRows) {
				db.Exec(`INSERT INTO favorites(visitor_id,product_name,created_at) VALUES(?,?,?)`, visitor, in.ProductName, time.Now().UTC().Format(time.RFC3339))
				writeJSON(w, 200, map[string]bool{"favorited": true})
			} else {
				writeJSON(w, 500, map[string]string{"error": "database error"})
			}
		}
	default:
		w.Header().Set("Allow", "GET, POST")
		http.Error(w, "method not allowed", 405)
	}
}
func favoriteDeleteHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodDelete {
		w.Header().Set("Allow", "DELETE")
		http.Error(w, "method not allowed", 405)
		return
	}
	visitor := ensureVisitor(w, r)
	account, logged := currentAccount(r)
	name := strings.TrimPrefix(r.URL.Path, "/api/favorites/")
	if name == "" {
		writeJSON(w, 400, map[string]string{"error": "product is required"})
		return
	}
	var err error
	if logged {
		_, err = db.Exec(`DELETE FROM user_favorites WHERE user_id=? AND product_name=?`, account.ID, name)
	} else {
		_, err = db.Exec(`DELETE FROM favorites WHERE visitor_id=? AND product_name=?`, visitor, name)
	}
	if err != nil {
		writeJSON(w, 500, map[string]string{"error": "database error"})
		return
	}
	writeJSON(w, 200, map[string]bool{"removed": true})
}

func syncProductPrice(p Product) {
	var old int
	err := db.QueryRow(`SELECT price FROM product_price_snapshots WHERE product_name=?`, p.Name).Scan(&old)
	now := time.Now().UTC().Format(time.RFC3339)
	if errors.Is(err, sql.ErrNoRows) {
		_, _ = db.Exec(`INSERT OR IGNORE INTO product_price_snapshots(product_name,price,updated_at) VALUES(?,?,?)`, p.Name, p.Price, now)
		return
	}
	if err != nil || old == p.Price {
		return
	}
	if p.Price < old {
		message := fmt.Sprintf("Цена снизилась с %s до %s.", formatRub(old), formatRub(p.Price))
		kind := fmt.Sprintf("price-drop-%d", p.Price)
		_, _ = db.Exec(`INSERT OR IGNORE INTO profile_notifications(user_id,product_name,kind,message,created_at) SELECT f.user_id,?,?,?,? FROM user_favorites f WHERE f.product_name=?`, p.Name, kind, message, now, p.Name)
	}
	_, _ = db.Exec(`UPDATE product_price_snapshots SET price=?,updated_at=? WHERE product_name=?`, p.Price, now, p.Name)
}
func formatRub(v int) string { return fmt.Sprintf("%d ₽", v) }
