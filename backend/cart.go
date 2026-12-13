package main

import (
	"database/sql"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"
)

func ownerKey(w http.ResponseWriter, r *http.Request) string {
	if a, ok := currentAccount(r); ok {
		return "u:" + strconv.FormatInt(a.ID, 10)
	}
	return "v:" + ensureVisitor(w, r)
}

type deliveryOption struct {
	Method string `json:"method"`
	Label  string `json:"label"`
	Fee    int    `json:"fee"`
}

var deliveryOptions = []deliveryOption{
	{Method: "pickup", Label: "Самовывоз", Fee: 0},
	{Method: "standard", Label: "Обычная доставка", Fee: 490},
	{Method: "priority", Label: "Приоритетная доставка", Fee: 990},
}

func cartCheckoutHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", "POST")
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	var in struct {
		Name            string `json:"name"`
		Email           string `json:"email"`
		Phone           string `json:"phone"`
		Comment         string `json:"comment"`
		UseBonuses      bool   `json:"use_bonuses"`
		DeliveryMethod  string `json:"delivery_method"`
		DeliveryAddress string `json:"delivery_address"`
	}
	if decodeJSON(w, r, &in) != nil {
		apiError(w, http.StatusBadRequest, "Проверьте данные заказа.")
		return
	}
	in.Name = strings.TrimSpace(in.Name)
	in.Email = strings.TrimSpace(in.Email)
	in.Phone = strings.TrimSpace(in.Phone)
	in.DeliveryAddress = strings.TrimSpace(in.DeliveryAddress)
	if in.Name == "" || in.Email == "" || in.Phone == "" {
		apiError(w, http.StatusBadRequest, "Заполните имя, электронную почту и телефон.")
		return
	}
	if in.DeliveryMethod == "" {
		in.DeliveryMethod = "pickup"
	}
	var delivery deliveryOption
	for _, option := range deliveryOptions {
		if option.Method == in.DeliveryMethod {
			delivery = option
			break
		}
	}
	if delivery.Method == "" {
		apiError(w, http.StatusBadRequest, "Выберите способ получения заказа.")
		return
	}
	if delivery.Method == "pickup" {
		in.DeliveryAddress = ""
	} else if in.DeliveryAddress == "" || utf8.RuneCountInString(in.DeliveryAddress) > 400 {
		apiError(w, http.StatusBadRequest, "Укажите адрес доставки длиной до 400 символов.")
		return
	}

	key := ownerKey(w, r)
	if key == "v:" {
		apiError(w, http.StatusInternalServerError, "Не удалось открыть корзину.")
		return
	}
	tx, err := db.BeginTx(r.Context(), nil)
	if err != nil {
		databaseError(w, err)
		return
	}
	defer tx.Rollback()

	items, err := checkoutItems(tx, key)
	if err != nil {
		databaseError(w, err)
		return
	}
	if len(items) == 0 {
		apiError(w, http.StatusBadRequest, "Корзина пуста.")
		return
	}
	var userID any
	var balance, discount int
	if id, err := strconv.ParseInt(strings.TrimPrefix(key, "u:"), 10, 64); err == nil {
		userID = id
		if err := tx.QueryRow(`SELECT bonus_balance,active_discount FROM users WHERE id=?`, id).Scan(&balance, &discount); err != nil {
			databaseError(w, err)
			return
		}
	}

	grandTotal := delivery.Fee
	totalSpent := 0
	for i := range items {
		item := &items[i]
		subtotal := item.price - item.price*discount/100
		if in.UseBonuses {
			item.bonusSpent = min(max(0, balance-totalSpent), subtotal)
		}
		item.total = subtotal - item.bonusSpent
		totalSpent += item.bonusSpent
		grandTotal += item.total
	}
	now := time.Now().UTC().Format(time.RFC3339)
	result, err := tx.Exec(`INSERT INTO cart_checkouts(delivery_method,delivery_fee,delivery_address,total,created_at) VALUES(?,?,?,?,?)`,
		delivery.Method, delivery.Fee, in.DeliveryAddress, grandTotal, now)
	if err != nil {
		databaseError(w, err)
		return
	}
	checkoutID, err := result.LastInsertId()
	if err != nil {
		databaseError(w, err)
		return
	}
	for _, item := range items {
		_, err := tx.Exec(`INSERT INTO orders(user_id,product_name,customer_name,email,phone,comment,price,discount,bonus_spent,total,created_at,checkout_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
			userID, item.name, in.Name, in.Email, in.Phone, in.Comment, item.price, discount, item.bonusSpent, item.total, now, checkoutID)
		if err != nil {
			databaseError(w, err)
			return
		}
	}
	if userID != nil && (totalSpent > 0 || discount > 0) {
		if _, err := tx.Exec(`UPDATE users SET bonus_balance=bonus_balance-?,active_discount=0 WHERE id=?`, totalSpent, userID); err != nil {
			databaseError(w, err)
			return
		}
	}
	if _, err := tx.Exec(`DELETE FROM carts WHERE owner_key=?`, key); err != nil {
		databaseError(w, err)
		return
	}
	if err := tx.Commit(); err != nil {
		databaseError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{
		"created": true, "checkout_id": checkoutID, "total": grandTotal,
		"bonus_spent": totalSpent, "delivery_method": delivery.Method, "delivery_fee": delivery.Fee,
	})
}

type checkoutItem struct {
	name                     string
	price, bonusSpent, total int
}

func checkoutItems(tx *sql.Tx, owner string) ([]checkoutItem, error) {
	rows, err := tx.Query(`SELECT p.name,p.price*c.quantity FROM carts c JOIN products p ON p.name=c.product_name
		WHERE c.owner_key=? ORDER BY c.updated_at DESC,p.name`, owner)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var items []checkoutItem
	for rows.Next() {
		var item checkoutItem
		if err := rows.Scan(&item.name, &item.price); err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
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
		writeJSON(w, 200, map[string]any{"items": items, "total": total, "delivery_options": deliveryOptions})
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
func viewedHandler(w http.ResponseWriter, r *http.Request) {
	key := ownerKey(w, r)
	switch r.Method {
	case http.MethodGet:
		rows, e := db.Query(`SELECT p.name,p.description,p.price,p.image,p.category,COALESCE(p.alt,'') FROM recently_viewed v JOIN products p ON p.name=v.product_name WHERE v.owner_key=? ORDER BY v.viewed_at DESC LIMIT 12`, key)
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
	_, e := db.Exec(`INSERT OR IGNORE INTO reply_reads(reply_id,user_id,read_at) SELECT rr.id,?,? FROM review_replies rr JOIN reviews rv ON rv.id=rr.review_id WHERE rv.account_id=? AND rv.hidden=0 AND rr.hidden=0`, a.ID, now, a.ID)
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
	_ = db.QueryRow(`SELECT COUNT(*) FROM review_replies rr JOIN reviews rv ON rv.id=rr.review_id LEFT JOIN reply_reads rd ON rd.reply_id=rr.id AND rd.user_id=? WHERE rv.account_id=? AND rv.hidden=0 AND rr.hidden=0 AND rd.reply_id IS NULL`, a.ID, a.ID).Scan(&replies)
	_ = db.QueryRow(`SELECT COUNT(*) FROM profile_notifications WHERE user_id=? AND read_at IS NULL`, a.ID).Scan(&discounts)
	writeJSON(w, 200, map[string]int{"unread_count": replies + discounts})
}
