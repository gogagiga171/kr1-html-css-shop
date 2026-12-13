package main

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"fmt"
	"math/big"
	"net/http"
	"strconv"
	"strings"
	"time"
)

const sessionCookie = "instrumental_session"

type Account struct {
	ID             int64  `json:"id"`
	Name           string `json:"name"`
	Email          string `json:"email"`
	BonusBalance   int    `json:"bonus_balance"`
	ActiveDiscount int    `json:"active_discount"`
	LastWheelAt    string `json:"last_wheel_at,omitempty"`
}

func randomHex(n int) (string, error) {
	b := make([]byte, n)
	if _, e := rand.Read(b); e != nil {
		return "", e
	}
	return hex.EncodeToString(b), nil
}
func passwordHash(password string) (string, error) {
	salt, e := randomHex(16)
	if e != nil {
		return "", e
	}
	const rounds = 120000
	key := pbkdf2([]byte(password), []byte(salt), rounds, 32)
	return fmt.Sprintf("%s$%d$%s", salt, rounds, hex.EncodeToString(key)), nil
}
func pbkdf2(password, salt []byte, iterations, length int) []byte {
	out := make([]byte, 0, length)
	for block := 1; len(out) < length; block++ {
		msg := append(append([]byte{}, salt...), byte(block>>24), byte(block>>16), byte(block>>8), byte(block))
		u := hmacSHA(password, msg)
		t := append([]byte{}, u...)
		for i := 1; i < iterations; i++ {
			u = hmacSHA(password, u)
			for j := range t {
				t[j] ^= u[j]
			}
		}
		out = append(out, t...)
	}
	return out[:length]
}
func hmacSHA(key, msg []byte) []byte { h := hmac.New(sha256.New, key); h.Write(msg); return h.Sum(nil) }
func verifyPassword(stored, password string) bool {
	parts := strings.Split(stored, "$")
	if len(parts) != 3 {
		return false
	}
	rounds := 120000
	fmt.Sscanf(parts[1], "%d", &rounds)
	expected, e := hex.DecodeString(parts[2])
	if e != nil {
		return false
	}
	actual := pbkdf2([]byte(password), []byte(parts[0]), rounds, len(expected))
	return hmac.Equal(actual, expected)
}
func currentAccount(r *http.Request) (Account, bool) {
	c, e := r.Cookie(sessionCookie)
	if e != nil {
		return Account{}, false
	}
	var a Account
	e = db.QueryRow(`SELECT u.id,u.name,u.email,u.bonus_balance,u.active_discount FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires_at>?`, c.Value, time.Now().UTC().Format(time.RFC3339)).Scan(&a.ID, &a.Name, &a.Email, &a.BonusBalance, &a.ActiveDiscount)
	return a, e == nil
}
func authRequired(w http.ResponseWriter, r *http.Request) (Account, bool) {
	a, ok := currentAccount(r)
	if !ok {
		writeJSON(w, 401, map[string]string{"error": "authentication required"})
		return a, false
	}
	return a, true
}
func registerAuthRoutes(m *http.ServeMux) {
	m.HandleFunc("/api/auth/register", registerHandler)
	m.HandleFunc("/api/auth/login", loginHandler)
	m.HandleFunc("/api/auth/logout", logoutHandler)
	m.HandleFunc("/api/auth/me", meHandler)
	m.HandleFunc("/api/profile", profileHandler)
	m.HandleFunc("/api/wheel/spin", spinHandler)
	m.HandleFunc("/api/reviews/reply", replyHandler)
	m.HandleFunc("/api/review-replies/read", readReplyHandler)
	m.HandleFunc("/api/orders", ordersHandler)
}
func registerHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", 405)
		return
	}
	var in struct{ Name, Email, Password string }
	if decodeJSON(w, r, &in) != nil {
		writeJSON(w, 400, map[string]string{"error": "invalid JSON"})
		return
	}
	in.Name = strings.TrimSpace(in.Name)
	in.Email = strings.ToLower(strings.TrimSpace(in.Email))
	if len(in.Name) < 2 || len(in.Name) > 80 || !strings.Contains(in.Email, "@") || len(in.Email) > 180 || len(in.Password) < 8 || len(in.Password) > 128 {
		writeJSON(w, 400, map[string]string{"error": "Введите корректные данные; пароль — минимум 8 символов"})
		return
	}
	hash, e := passwordHash(in.Password)
	if e != nil {
		writeJSON(w, 500, map[string]string{"error": "password hashing error"})
		return
	}
	res, e := db.Exec(`INSERT INTO users(name,email,password_hash,created_at) VALUES(?,?,?,?)`, in.Name, in.Email, hash, time.Now().UTC().Format(time.RFC3339))
	if e != nil {
		writeJSON(w, 409, map[string]string{"error": "email already registered"})
		return
	}
	id, _ := res.LastInsertId()
	createSession(w, id)
	mergeVisitorFavorites(r, id)
	writeJSON(w, 201, map[string]any{"account": Account{id, in.Name, in.Email, 0, 0, ""}})
}
func loginHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", 405)
		return
	}
	var in struct{ Email, Password string }
	if decodeJSON(w, r, &in) != nil {
		writeJSON(w, 400, map[string]string{"error": "invalid JSON"})
		return
	}
	var a Account
	var hash string
	e := db.QueryRow(`SELECT id,name,email,bonus_balance,active_discount,password_hash FROM users WHERE email=?`, strings.ToLower(strings.TrimSpace(in.Email))).Scan(&a.ID, &a.Name, &a.Email, &a.BonusBalance, &a.ActiveDiscount, &hash)
	if e != nil || !verifyPassword(hash, in.Password) {
		writeJSON(w, 401, map[string]string{"error": "неверный email или пароль"})
		return
	}
	createSession(w, a.ID)
	mergeVisitorFavorites(r, a.ID)
	writeJSON(w, 200, map[string]any{"account": a})
}
func createSession(w http.ResponseWriter, userID int64) {
	token, e := randomHex(32)
	if e != nil {
		return
	}
	expires := time.Now().UTC().Add(30 * 24 * time.Hour)
	db.Exec(`INSERT INTO sessions(token,user_id,expires_at) VALUES(?,?,?)`, token, userID, expires.Format(time.RFC3339))
	http.SetCookie(w, &http.Cookie{Name: sessionCookie, Value: token, Path: "/", HttpOnly: true, SameSite: http.SameSiteLaxMode, Expires: expires, MaxAge: 30 * 24 * 3600})
}
func logoutHandler(w http.ResponseWriter, r *http.Request) {
	if c, e := r.Cookie(sessionCookie); e == nil {
		db.Exec(`DELETE FROM sessions WHERE token=?`, c.Value)
	}
	http.SetCookie(w, &http.Cookie{Name: sessionCookie, Value: "", Path: "/", HttpOnly: true, SameSite: http.SameSiteLaxMode, MaxAge: -1})
	writeJSON(w, 200, map[string]bool{"logged_out": true})
}
func meHandler(w http.ResponseWriter, r *http.Request) {
	if a, ok := currentAccount(r); ok {
		writeJSON(w, 200, map[string]any{"authenticated": true, "account": a})
	} else {
		writeJSON(w, 200, map[string]any{"authenticated": false})
	}
}
func mergeVisitorFavorites(r *http.Request, userID int64) {
	c, e := r.Cookie("instrumental_visitor")
	if e != nil {
		return
	}
	if _, err := db.Exec(`INSERT OR IGNORE INTO user_favorites(user_id,product_name,created_at) SELECT ?,product_name,created_at FROM favorites WHERE visitor_id=?`, userID, c.Value); err == nil {
		db.Exec(`DELETE FROM favorites WHERE visitor_id=?`, c.Value)
	}
	db.Exec(`INSERT INTO carts(owner_key,product_name,quantity,updated_at) SELECT ?,product_name,quantity,updated_at FROM carts WHERE owner_key=? ON CONFLICT(owner_key,product_name) DO UPDATE SET quantity=MIN(99,carts.quantity+excluded.quantity)`, "u:"+strconv.FormatInt(userID, 10), "v:"+c.Value)
	db.Exec(`DELETE FROM carts WHERE owner_key=?`, "v:"+c.Value)
	db.Exec(`INSERT OR IGNORE INTO recently_viewed(owner_key,product_name,viewed_at) SELECT ?,product_name,viewed_at FROM recently_viewed WHERE owner_key=?`, "u:"+strconv.FormatInt(userID, 10), "v:"+c.Value)
	db.Exec(`DELETE FROM recently_viewed WHERE owner_key=?`, "v:"+c.Value)
}
func profileHandler(w http.ResponseWriter, r *http.Request) {
	a, ok := authRequired(w, r)
	if !ok {
		return
	}
	var last sql.NullString
	db.QueryRow(`SELECT last_spin_at FROM wheel_spins WHERE user_id=?`, a.ID).Scan(&last)
	if last.Valid {
		a.LastWheelAt = last.String
	}
	type ownReviewRow struct {
		id                  int64
		product, text, date string
		rating              int
	}
	reviews, err := db.Query(`SELECT id,product_name,text,rating,created_at FROM reviews WHERE account_id=? AND hidden=0 ORDER BY id DESC`, a.ID)
	if err != nil {
		writeJSON(w, 500, map[string]string{"error": "db"})
		return
	}
	collected := make([]ownReviewRow, 0)
	for reviews.Next() {
		var row ownReviewRow
		if err := reviews.Scan(&row.id, &row.product, &row.text, &row.rating, &row.date); err != nil {
			reviews.Close()
			writeJSON(w, 500, map[string]string{"error": "db"})
			return
		}
		collected = append(collected, row)
	}
	if err := reviews.Err(); err != nil {
		reviews.Close()
		writeJSON(w, 500, map[string]string{"error": "db"})
		return
	}
	reviews.Close() // release the SQLite connection before querying reply counts
	own := []map[string]any{}
	for _, row := range collected {
		var unreadCount int
		var firstUnread sql.NullInt64
		if err := db.QueryRow(`SELECT COUNT(*),MIN(rr.id) FROM review_replies rr LEFT JOIN reply_reads rd ON rd.reply_id=rr.id AND rd.user_id=? WHERE rr.review_id=? AND rr.hidden=0 AND rd.reply_id IS NULL`, a.ID, row.id).Scan(&unreadCount, &firstUnread); err != nil {
			unreadCount = 0
		}
		ownReview := map[string]any{"id": row.id, "product_name": row.product, "text": row.text, "rating": row.rating, "date": row.date, "unread_count": unreadCount}
		if firstUnread.Valid {
			ownReview["unread_reply_id"] = firstUnread.Int64
		}
		own = append(own, ownReview)
	}
	notifications, err := db.Query(`SELECT rr.id,rr.review_id,rr.text,rr.author,rr.created_at,r.product_name,r.text,rd.read_at FROM review_replies rr JOIN reviews r ON r.id=rr.review_id LEFT JOIN reply_reads rd ON rd.reply_id=rr.id AND rd.user_id=? WHERE r.account_id=? AND r.hidden=0 AND rr.hidden=0 ORDER BY rr.id DESC`, a.ID, a.ID)
	if err != nil {
		writeJSON(w, 500, map[string]string{"error": "db"})
		return
	}
	defer notifications.Close()
	notes := []map[string]any{}
	for notifications.Next() {
		var id, reviewID int64
		var text, author, date, product, reviewText string
		var readAt sql.NullString
		notifications.Scan(&id, &reviewID, &text, &author, &date, &product, &reviewText, &readAt)
		notes = append(notes, map[string]any{"reply_id": id, "review_id": reviewID, "reply": text, "author": author, "date": date, "product_name": product, "review_text": reviewText, "read": readAt.Valid})
	}
	favNotesRows, _ := db.Query(`SELECT id,product_name,kind,message,created_at,read_at FROM profile_notifications WHERE user_id=? ORDER BY created_at DESC`, a.ID)
	favNotes := []map[string]any{}
	if favNotesRows != nil {
		for favNotesRows.Next() {
			var id int64
			var product, kind, message, date string
			var readAt sql.NullString
			if favNotesRows.Scan(&id, &product, &kind, &message, &date, &readAt) == nil {
				favNotes = append(favNotes, map[string]any{"id": id, "product_name": product, "kind": kind, "message": message, "date": date, "read": readAt.Valid})
			}
		}
		favNotesRows.Close()
	}
	unreadReplies := 0
	for _, note := range notes {
		if read, ok := note["read"].(bool); ok && !read {
			unreadReplies++
		}
	}
	var unreadFavorites int
	_ = db.QueryRow(`SELECT COUNT(*) FROM profile_notifications WHERE user_id=? AND read_at IS NULL`, a.ID).Scan(&unreadFavorites)
	writeJSON(w, 200, map[string]any{"account": a, "reviews": own, "notifications": notes, "favorite_notifications": favNotes, "unread_count": unreadReplies + unreadFavorites})
}
func spinHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", 405)
		return
	}
	a, ok := authRequired(w, r)
	if !ok {
		return
	}
	var last sql.NullString
	db.QueryRow(`SELECT last_spin_at FROM wheel_spins WHERE user_id=?`, a.ID).Scan(&last)
	if last.Valid {
		t, e := time.Parse(time.RFC3339, last.String)
		if e == nil && time.Now().Before(t.Add(24*time.Hour)) {
			writeJSON(w, 429, map[string]any{"error": "wheel cooldown", "available_at": t.Add(24 * time.Hour).Format(time.RFC3339)})
			return
		}
	}
	prizes := []struct {
		kind  string
		value int
		label string
	}{{"discount", 10, "Скидка 10%"}, {"discount", 20, "Скидка 20%"}, {"discount", 25, "Скидка 25%"}, {"bonus", 500, "500 бонусов"}, {"bonus", 1000, "1000 бонусов"}, {"bonus", 2000, "2000 бонусов"}}
	n, e := rand.Int(rand.Reader, big.NewInt(int64(len(prizes))))
	if e != nil {
		writeJSON(w, 500, map[string]string{"error": "random error"})
		return
	}
	p := prizes[n.Int64()]
	now := time.Now().UTC().Format(time.RFC3339)
	tx, e := db.Begin()
	if e != nil {
		writeJSON(w, 500, map[string]string{"error": "db"})
		return
	}
	if p.kind == "bonus" {
		_, e = tx.Exec(`UPDATE users SET bonus_balance=bonus_balance+? WHERE id=?`, p.value, a.ID)
	} else {
		_, e = tx.Exec(`UPDATE users SET active_discount=? WHERE id=?`, p.value, a.ID)
	}
	if e == nil {
		_, e = tx.Exec(`INSERT INTO wheel_spins(user_id,last_spin_at,prize_kind,prize_value,prize_label) VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET last_spin_at=excluded.last_spin_at,prize_kind=excluded.prize_kind,prize_value=excluded.prize_value,prize_label=excluded.prize_label`, a.ID, now, p.kind, p.value, p.label)
	}
	if e != nil {
		tx.Rollback()
		writeJSON(w, 500, map[string]string{"error": "db"})
		return
	}
	tx.Commit()
	a.BonusBalance += func() int {
		if p.kind == "bonus" {
			return p.value
		}
		return 0
	}()
	if p.kind == "discount" {
		a.ActiveDiscount = p.value
	}
	writeJSON(w, 200, map[string]any{"prize": p.label, "prize_index": int(n.Int64()), "kind": p.kind, "value": p.value, "account": a, "available_at": time.Now().UTC().Add(24 * time.Hour).Format(time.RFC3339)})
}
func replyHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", 405)
		return
	}
	a, ok := authRequired(w, r)
	if !ok {
		return
	}
	var in struct {
		ReviewID int64  `json:"review_id"`
		Text     string `json:"text"`
	}
	if decodeJSON(w, r, &in) != nil || in.ReviewID <= 0 {
		writeJSON(w, 400, map[string]string{"error": "invalid input"})
		return
	}
	in.Text = strings.TrimSpace(in.Text)
	if in.Text == "" || len(in.Text) > 2000 {
		writeJSON(w, 400, map[string]string{"error": "reply length invalid"})
		return
	}
	now := time.Now().UTC().Format(time.RFC3339)
	res, e := db.Exec(`INSERT INTO review_replies(review_id,account_id,author,text,created_at) SELECT id,?,?,?,? FROM reviews WHERE id=? AND hidden=0`, a.ID, a.Name, in.Text, now, in.ReviewID)
	if e != nil {
		writeJSON(w, 404, map[string]string{"error": "review not found"})
		return
	}
	if count, _ := res.RowsAffected(); count == 0 {
		apiError(w, http.StatusNotFound, "Отзыв не найден.")
		return
	}
	id, _ := res.LastInsertId()
	writeJSON(w, 201, map[string]any{"id": id, "review_id": in.ReviewID, "author": a.Name, "text": in.Text, "date": now})
}
func readReplyHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", 405)
		return
	}
	a, ok := authRequired(w, r)
	if !ok {
		return
	}
	var in struct {
		ReplyID int64 `json:"reply_id"`
	}
	if decodeJSON(w, r, &in) != nil || in.ReplyID <= 0 {
		writeJSON(w, 400, map[string]string{"error": "invalid reply_id"})
		return
	}
	_, e := db.Exec(`INSERT OR IGNORE INTO reply_reads(reply_id,user_id,read_at) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM review_replies rr JOIN reviews rv ON rv.id=rr.review_id WHERE rr.id=? AND rv.account_id=? AND rv.hidden=0 AND rr.hidden=0)`, in.ReplyID, a.ID, time.Now().UTC().Format(time.RFC3339), in.ReplyID, a.ID)
	if e != nil {
		writeJSON(w, 500, map[string]string{"error": "db"})
		return
	}
	writeJSON(w, 200, map[string]bool{"read": true})
}
func ordersHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", "POST")
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	var in struct {
		ProductName string `json:"product_name"`
		Name        string `json:"name"`
		Email       string `json:"email"`
		Phone       string `json:"phone"`
		Comment     string `json:"comment"`
		UseBonuses  bool   `json:"use_bonuses"`
	}
	if decodeJSON(w, r, &in) != nil {
		apiError(w, http.StatusBadRequest, "Проверьте данные заказа.")
		return
	}
	in.ProductName = strings.TrimSpace(in.ProductName)
	in.Name = strings.TrimSpace(in.Name)
	in.Email = strings.TrimSpace(in.Email)
	in.Phone = strings.TrimSpace(in.Phone)
	if in.Name == "" || in.Email == "" || in.Phone == "" {
		apiError(w, http.StatusBadRequest, "Заполните имя, электронную почту и телефон.")
		return
	}

	a, logged := currentAccount(r)
	tx, err := db.BeginTx(r.Context(), nil)
	if err != nil {
		databaseError(w, err)
		return
	}
	defer tx.Rollback()

	var price int
	err = tx.QueryRow(`SELECT price FROM products WHERE name=?`, in.ProductName).Scan(&price)
	if err == sql.ErrNoRows {
		apiError(w, http.StatusBadRequest, "Товар не найден.")
		return
	}
	if err != nil {
		databaseError(w, err)
		return
	}
	var userID any
	var balance, discount int
	if logged {
		userID = a.ID
		if err := tx.QueryRow(`SELECT bonus_balance,active_discount FROM users WHERE id=?`, a.ID).Scan(&balance, &discount); err != nil {
			databaseError(w, err)
			return
		}
	}
	subtotal := price - price*discount/100
	spent := 0
	if in.UseBonuses {
		spent = min(max(0, balance), subtotal)
	}
	total := subtotal - spent
	if logged && (spent > 0 || discount > 0) {
		if _, err := tx.Exec(`UPDATE users SET bonus_balance=bonus_balance-?,active_discount=0 WHERE id=?`, spent, a.ID); err != nil {
			databaseError(w, err)
			return
		}
	}
	_, err = tx.Exec(`INSERT INTO orders(user_id,product_name,customer_name,email,phone,comment,price,discount,bonus_spent,total,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
		userID, in.ProductName, in.Name, in.Email, in.Phone, in.Comment, price, discount, spent, total, time.Now().UTC().Format(time.RFC3339))
	if err != nil {
		databaseError(w, err)
		return
	}
	if err := tx.Commit(); err != nil {
		databaseError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"accepted": true, "price": price, "discount": discount, "bonus_spent": spent,
		"total": total, "bonus_balance": balance - spent})
}
