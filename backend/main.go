package main

import (
	"database/sql"
	"encoding/json"
	"errors"
	"io"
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
	db, err = sql.Open("sqlite3", dbPath+"?_foreign_keys=on&_journal_mode=WAL&_busy_timeout=5000&_txlock=immediate")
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
	registerAdminRoutes(mux)
	mux.HandleFunc("GET /api/support", supportHandler)
	mux.HandleFunc("POST /api/support", supportHandler)
	mux.Handle("/", staticHandler(filepath.Join(webDir, "dist")))

	addr := os.Getenv("INSTRUMENTAL_ADDR")
	if addr == "" {
		addr = ":8080"
	}
	log.Printf("Instrumental server listening on %s; serving %s", addr, webDir)
	log.Fatal(http.ListenAndServe(addr, mux))
}

func staticHandler(root string) http.Handler {
	files := http.FileServer(http.Dir(root))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		cleanPath := path.Clean("/" + r.URL.Path)
		for _, part := range strings.Split(cleanPath, "/") {
			if strings.HasPrefix(part, ".") {
				http.NotFound(w, r)
				return
			}
		}
		switch cleanPath {
		case "/", "/index.html", "/about.html", "/catalog.html", "/contacts.html", "/product.html",
			"/favorites.html", "/profile.html", "/cart.html", "/admin.html":
			if r.Method != http.MethodGet && r.Method != http.MethodHead {
				w.Header().Set("Allow", "GET, HEAD")
				http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
				return
			}
			entry := filepath.Join(root, "index.html")
			if _, err := os.Stat(entry); errors.Is(err, os.ErrNotExist) {
				http.Error(w, "Build the frontend with npm run build or start the Vite development server.", http.StatusServiceUnavailable)
				return
			}
			if cleanPath == "/favorites.html" || cleanPath == "/profile.html" || cleanPath == "/admin.html" {
				w.Header().Set("X-Robots-Tag", "noindex")
			}
			w.Header().Set("Cache-Control", "no-cache")
			http.ServeFile(w, r, entry)
			return
		case "/robots.txt", "/sitemap.xml":
		default:
			publicFile := strings.HasPrefix(cleanPath, "/assets/") || strings.HasPrefix(cleanPath, "/bundle/")
			if !publicFile || path.Ext(cleanPath) == "" {
				http.NotFound(w, r)
				return
			}
		}
		files.ServeHTTP(w, r)
	})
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
	if err := dec.Decode(dst); err != nil {
		return err
	}
	if err := dec.Decode(new(any)); err != io.EOF {
		return errors.New("expected a single JSON value")
	}
	return nil
}
func productsHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		w.Header().Set("Allow", "GET")
		http.Error(w, "method not allowed", 405)
		return
	}
	rows, err := db.Query(`SELECT name,popular,is_new,category,description,COALESCE(alt,''),price,image FROM products ORDER BY sort_order`)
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
	http.SetCookie(w, &http.Cookie{Name: "instrumental_visitor", Value: id, Path: "/", HttpOnly: true, SameSite: http.SameSiteLaxMode, Secure: r.TLS != nil, MaxAge: 60 * 60 * 24 * 365})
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
		account, _ := currentAccount(r)
		reviews, err := productReviews(r, name, account.ID)
		if err != nil {
			databaseError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, reviews)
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
func productReviews(r *http.Request, productName string, accountID int64) ([]Review, error) {
	rows, err := db.QueryContext(r.Context(), `
		SELECT v.id,v.product_name,v.author,v.text,v.rating,v.created_at,
			r.id,r.author,r.text,r.created_at,rd.reply_id IS NOT NULL
		FROM reviews v
		LEFT JOIN review_replies r ON r.review_id=v.id AND r.hidden=0
		LEFT JOIN reply_reads rd ON rd.reply_id=r.id AND rd.user_id=?
		WHERE v.product_name=? AND v.hidden=0
		ORDER BY v.id DESC,r.id`, accountID, productName)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	reviews := []Review{}
	for rows.Next() {
		var review Review
		var replyID sql.NullInt64
		var author, body, date sql.NullString
		var read bool
		err := rows.Scan(&review.ID, &review.ProductName, &review.Author, &review.Text, &review.Rating, &review.Date,
			&replyID, &author, &body, &date, &read)
		if err != nil {
			return nil, err
		}
		if len(reviews) == 0 || reviews[len(reviews)-1].ID != review.ID {
			reviews = append(reviews, review)
		}
		if replyID.Valid {
			last := &reviews[len(reviews)-1]
			last.Replies = append(last.Replies, ReviewReply{ID: replyID.Int64, Author: author.String, Text: body.String, Date: date.String, Read: read})
		}
	}
	return reviews, rows.Err()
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
			rows, err = db.Query(`SELECT p.name,p.popular,p.is_new,p.category,p.description,COALESCE(p.alt,''),p.price,p.image FROM user_favorites f JOIN products p ON p.name=f.product_name WHERE f.user_id=? ORDER BY f.created_at DESC`, account.ID)
		} else {
			rows, err = db.Query(`SELECT p.name,p.popular,p.is_new,p.category,p.description,COALESCE(p.alt,''),p.price,p.image FROM favorites f JOIN products p ON p.name=f.product_name WHERE f.visitor_id=? ORDER BY f.created_at DESC`, visitor)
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
