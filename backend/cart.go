package main

import (
	"database/sql"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

func ownerKey(w http.ResponseWriter, r *http.Request) string {
	if a, ok := currentAccount(r); ok {
		return "u:" + strconv.FormatInt(a.ID, 10)
	}
	return "v:" + ensureVisitor(w, r)
}
func cartCheckoutHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", 405)
		return
	}
	key := ownerKey(w, r)
	var in struct {
		Name       string `json:"name"`
		Email      string `json:"email"`
		Phone      string `json:"phone"`
		Comment    string `json:"comment"`
		UseBonuses bool   `json:"use_bonuses"`
	}
	if decodeJSON(w, r, &in) != nil {
		writeJSON(w, 400, map[string]string{"error": "invalid JSON"})
		return
	}
	in.Name = strings.TrimSpace(in.Name)
	in.Email = strings.TrimSpace(in.Email)
	in.Phone = strings.TrimSpace(in.Phone)
	if in.Name == "" || in.Email == "" || in.Phone == "" {
		writeJSON(w, 400, map[string]string{"error": "Заполните имя, email и телефон"})
		return
	}
	rows, e := db.Query(`SELECT p.name,p.price,c.quantity FROM carts c JOIN products p ON p.name=c.product_name WHERE c.owner_key=?`, key)
	if e != nil {
		writeJSON(w, 500, map[string]string{"error": "database error"})
		return
	}
	type item struct {
		name       string
		price, qty int
	}
	items := []item{}
	for rows.Next() {
		var v item
		if rows.Scan(&v.name, &v.price, &v.qty) == nil {
			items = append(items, v)
		}
	}
	rows.Close()
	if len(items) == 0 {
		writeJSON(w, 400, map[string]string{"error": "Корзина пуста"})
		return
	}
	a, logged := currentAccount(r)
	discount := 0
	if logged {
		discount = a.ActiveDiscount
	}
	tx, e := db.Begin()
	if e != nil {
		writeJSON(w, 500, map[string]string{"error": "database error"})
		return
	}
	totalSpent := 0
	grand := 0
	for _, it := range items {
		sub := it.price * it.qty
		sub -= sub * discount / 100
		spent := 0
		if logged && in.UseBonuses {
			remaining := a.BonusBalance - totalSpent
			if remaining > sub {
				remaining = sub
			}
			if remaining > 0 {
				spent = remaining
			}
		}
		totalSpent += spent
		total := sub - spent
		grand += total
		var userID any
		if logged {
			userID = a.ID
		}
		_, e = tx.Exec(`INSERT INTO orders(user_id,product_name,customer_name,email,phone,comment,price,discount,bonus_spent,total,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)`, userID, it.name, in.Name, in.Email, in.Phone, in.Comment, it.price*it.qty, discount, spent, total, time.Now().UTC().Format(time.RFC3339))
		if e != nil {
			tx.Rollback()
			writeJSON(w, 500, map[string]string{"error": "Не удалось сохранить заказ"})
			return
		}
	}
	if logged && totalSpent > 0 {
		_, e = tx.Exec(`UPDATE users SET bonus_balance=bonus_balance-? WHERE id=?`, totalSpent, a.ID)
		if e != nil {
			tx.Rollback()
			writeJSON(w, 500, map[string]string{"error": "Не удалось списать бонусы"})
			return
		}
	}
	if _, e = tx.Exec(`DELETE FROM carts WHERE owner_key=?`, key); e != nil {
		tx.Rollback()
		writeJSON(w, 500, map[string]string{"error": "Не удалось очистить корзину"})
		return
	}
	if e = tx.Commit(); e != nil {
		writeJSON(w, 500, map[string]string{"error": "Не удалось завершить заказ"})
		return
	}
	writeJSON(w, 201, map[string]any{"created": true, "total": grand, "bonus_spent": totalSpent})
}
func cartHandler(w http.ResponseWriter, r *http.Request) {
	key := ownerKey(w, r)
	if key == "v:" {
		writeJSON(w, 500, map[string]string{"error": "visitor session error"})
		return
	}
	switch r.Method {
	case http.MethodGet:
		rows, err := db.Query(`SELECT p.name,p.description,p.price,p.image,c.quantity FROM carts c JOIN products p ON p.name=c.product_name WHERE c.owner_key=? ORDER BY c.updated_at DESC`, key)
		if err != nil {
			writeJSON(w, 500, map[string]string{"error": "database error"})
			return
		}
		defer rows.Close()
		items := []map[string]any{}
		total := 0
		for rows.Next() {
			var name, desc, img string
			var price, qty int
			if rows.Scan(&name, &desc, &price, &img, &qty) != nil {
				continue
			}
			total += price * qty
			items = append(items, map[string]any{"name": name, "description": desc, "price": price, "image": img, "quantity": qty, "line_total": price * qty})
		}
		writeJSON(w, 200, map[string]any{"items": items, "total": total})
	case http.MethodPost:
		var in struct {
			ProductName string `json:"product_name"`
			Quantity    int    `json:"quantity"`
		}
		if decodeJSON(w, r, &in) != nil {
			writeJSON(w, 400, map[string]string{"error": "invalid JSON"})
			return
		}
		in.ProductName = strings.TrimSpace(in.ProductName)
		if !validProduct(in.ProductName) {
			writeJSON(w, 404, map[string]string{"error": "Товар не найден"})
			return
		}
		if in.Quantity < 1 {
			in.Quantity = 1
		}
		if in.Quantity > 99 {
			in.Quantity = 99
		}
		_, err := db.Exec(`INSERT INTO carts(owner_key,product_name,quantity,updated_at) VALUES(?,?,?,?) ON CONFLICT(owner_key,product_name) DO UPDATE SET quantity=MIN(99,quantity+excluded.quantity),updated_at=excluded.updated_at`, key, in.ProductName, in.Quantity, time.Now().UTC().Format(time.RFC3339))
		if err != nil {
			writeJSON(w, 500, map[string]string{"error": "Не удалось добавить товар"})
			return
		}
		writeJSON(w, 200, map[string]bool{"added": true})
	default:
		w.Header().Set("Allow", "GET, POST")
		http.Error(w, "method not allowed", 405)
	}
}
func cartItemHandler(w http.ResponseWriter, r *http.Request) {
	key := ownerKey(w, r)
	name := strings.TrimPrefix(r.URL.Path, "/api/cart/")
	name, _ = urlPathUnescape(name)
	if name == "" {
		writeJSON(w, 400, map[string]string{"error": "product required"})
		return
	}
	switch r.Method {
	case http.MethodPut:
		var in struct {
			Quantity int `json:"quantity"`
		}
		if decodeJSON(w, r, &in) != nil || in.Quantity < 1 || in.Quantity > 99 {
			writeJSON(w, 400, map[string]string{"error": "quantity must be 1..99"})
			return
		}
		res, e := db.Exec(`UPDATE carts SET quantity=?,updated_at=? WHERE owner_key=? AND product_name=?`, in.Quantity, time.Now().UTC().Format(time.RFC3339), key, name)
		if e != nil {
			writeJSON(w, 500, map[string]string{"error": "database error"})
			return
		}
		n, _ := res.RowsAffected()
		if n == 0 {
			writeJSON(w, 404, map[string]string{"error": "item not found"})
			return
		}
		writeJSON(w, 200, map[string]bool{"updated": true})
	case http.MethodDelete:
		_, e := db.Exec(`DELETE FROM carts WHERE owner_key=? AND product_name=?`, key, name)
		if e != nil {
			writeJSON(w, 500, map[string]string{"error": "database error"})
			return
		}
		writeJSON(w, 200, map[string]bool{"removed": true})
	default:
		w.Header().Set("Allow", "PUT, DELETE")
		http.Error(w, "method not allowed", 405)
	}
}
func urlPathUnescape(s string) (string, error) { return url.QueryUnescape(s) }
func viewedHandler(w http.ResponseWriter, r *http.Request) {
	key := ownerKey(w, r)
	switch r.Method {
	case http.MethodGet:
		rows, e := db.Query(`SELECT p.name,p.description,p.price,p.image,p.category,p.alt FROM recently_viewed v JOIN products p ON p.name=v.product_name WHERE v.owner_key=? ORDER BY v.viewed_at DESC LIMIT 12`, key)
		if e != nil {
			writeJSON(w, 500, map[string]string{"error": "database error"})
			return
		}
		defer rows.Close()
		out := []Product{}
		for rows.Next() {
			var p Product
			if rows.Scan(&p.Name, &p.Description, &p.Price, &p.Image, &p.Category, &p.Alt) == nil {
				out = append(out, p)
			}
		}
		writeJSON(w, 200, out)
	case http.MethodPost:
		var in struct {
			ProductName string `json:"product_name"`
		}
		if decodeJSON(w, r, &in) != nil || !validProduct(in.ProductName) {
			writeJSON(w, 400, map[string]string{"error": "invalid product"})
			return
		}
		now := time.Now().UTC().Format(time.RFC3339)
		_, e := db.Exec(`INSERT INTO recently_viewed(owner_key,product_name,viewed_at) VALUES(?,?,?) ON CONFLICT(owner_key,product_name) DO UPDATE SET viewed_at=excluded.viewed_at`, key, in.ProductName, now)
		if e != nil {
			writeJSON(w, 500, map[string]string{"error": "database error"})
			return
		}
		_, _ = db.Exec(`DELETE FROM recently_viewed WHERE owner_key=? AND product_name NOT IN (SELECT product_name FROM recently_viewed WHERE owner_key=? ORDER BY viewed_at DESC LIMIT 12)`, key, key)
		writeJSON(w, 200, map[string]bool{"saved": true})
	default:
		http.Error(w, "method not allowed", 405)
	}
}
func markProfileSeenHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", 405)
		return
	}
	a, ok := authRequired(w, r)
	if !ok {
		return
	}
	now := time.Now().UTC().Format(time.RFC3339)
	_, e := db.Exec(`INSERT OR IGNORE INTO reply_reads(reply_id,user_id,read_at) SELECT rr.id,?,? FROM review_replies rr JOIN reviews rv ON rv.id=rr.review_id WHERE rv.account_id=?`, a.ID, now, a.ID)
	if e != nil {
		writeJSON(w, 500, map[string]string{"error": "database error"})
		return
	}
	_, e = db.Exec(`UPDATE profile_notifications SET read_at=? WHERE user_id=? AND read_at IS NULL`, now, a.ID)
	if e != nil {
		writeJSON(w, 500, map[string]string{"error": "database error"})
		return
	}
	writeJSON(w, 200, map[string]bool{"seen": true})
}
func notificationCountHandler(w http.ResponseWriter, r *http.Request) {
	a, ok := currentAccount(r)
	if !ok {
		writeJSON(w, 200, map[string]int{"unread_count": 0})
		return
	}
	var replies, discounts int
	_ = db.QueryRow(`SELECT COUNT(*) FROM review_replies rr JOIN reviews rv ON rv.id=rr.review_id LEFT JOIN reply_reads rd ON rd.reply_id=rr.id AND rd.user_id=? WHERE rv.account_id=? AND rd.reply_id IS NULL`, a.ID, a.ID).Scan(&replies)
	_ = db.QueryRow(`SELECT COUNT(*) FROM profile_notifications WHERE user_id=? AND read_at IS NULL`, a.ID).Scan(&discounts)
	writeJSON(w, 200, map[string]int{"unread_count": replies + discounts})
}

var _ = sql.ErrNoRows
