package main

import (
	"database/sql"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"path"
	"strings"
	"time"
	"unicode/utf8"
)

func adminProducts(w http.ResponseWriter, r *http.Request) {
	original := r.URL.Query().Get("name")
	if r.Method == http.MethodDelete {
		result, err := db.Exec(`DELETE FROM products WHERE name=?`, original)
		sendMutationResult(w, result, err, "Товар не найден.")
		return
	}
	var p Product
	if decodeJSON(w, r, &p) != nil || !validateAdminProduct(&p) {
		apiError(w, http.StatusBadRequest, "Проверьте название, категорию, описание, цену и ссылку на изображение.")
		return
	}
	err := saveProduct(r.Method, original, p)
	switch {
	case errors.Is(err, errProductExists):
		apiError(w, http.StatusConflict, "Товар с таким названием уже есть.")
	case errors.Is(err, sql.ErrNoRows):
		apiError(w, http.StatusNotFound, "Товар не найден.")
	case err != nil:
		databaseError(w, err)
	case r.Method == http.MethodPost:
		writeJSON(w, http.StatusCreated, p)
	default:
		writeJSON(w, http.StatusOK, p)
	}
}

func validateAdminProduct(p *Product) bool {
	p.Name = strings.TrimSpace(p.Name)
	p.Description = strings.TrimSpace(p.Description)
	p.Alt = strings.TrimSpace(p.Alt)
	p.Image = strings.TrimSpace(p.Image)
	if p.Image == "" {
		p.Image = "/assets/screw.svg"
	}
	switch p.Category {
	case "power", "hand", "equipment", "accessories":
	default:
		return false
	}
	image, err := url.Parse(p.Image)
	if err != nil {
		return false
	}
	local := image.Host == "" && image.Scheme == "" && strings.HasPrefix(path.Clean(image.Path), "/assets/")
	remote := image.Scheme == "https" && image.Hostname() != "" && image.User == nil
	return (local || remote) && len(p.Image) <= 2048 &&
		p.Name != "" && p.Name != "." && p.Name != ".." && utf8.RuneCountInString(p.Name) <= 120 && !strings.ContainsAny(p.Name, "\r\n\x00") &&
		p.Description != "" && utf8.RuneCountInString(p.Description) <= 2000 &&
		utf8.RuneCountInString(p.Alt) <= 150 && p.Price >= 0 && p.Price <= 100000000
}

func saveProduct(method, original string, p Product) error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	if method == http.MethodPost || original != p.Name {
		var exists int
		err := tx.QueryRow(`SELECT 1 FROM products WHERE name=?`, p.Name).Scan(&exists)
		if err == nil {
			return errProductExists
		}
		if !errors.Is(err, sql.ErrNoRows) {
			return err
		}
	}

	if method == http.MethodPost {
		_, err := tx.Exec(`INSERT INTO products(name,sort_order,popular,is_new,category,description,alt,price,image)
			VALUES (?, (SELECT COALESCE(MAX(sort_order)+1,0) FROM products), ?,?,?,?,?,?,?)`,
			p.Name, p.Popular, p.IsNew, p.Category, p.Description, p.Alt, p.Price, p.Image)
		if err != nil {
			return err
		}
		return tx.Commit()
	}

	var oldPrice, sortOrder int
	if err := tx.QueryRow(`SELECT price,sort_order FROM products WHERE name=?`, original).Scan(&oldPrice, &sortOrder); err != nil {
		return err
	}
	if original == p.Name {
		_, err = tx.Exec(`UPDATE products SET popular=?,is_new=?,category=?,description=?,alt=?,price=?,image=? WHERE name=?`,
			p.Popular, p.IsNew, p.Category, p.Description, p.Alt, p.Price, p.Image, p.Name)
	} else {
		_, err = tx.Exec(`INSERT INTO products(name,sort_order,popular,is_new,category,description,alt,price,image) VALUES(?,?,?,?,?,?,?,?,?)`,
			p.Name, sortOrder, p.Popular, p.IsNew, p.Category, p.Description, p.Alt, p.Price, p.Image)
	}
	if err != nil {
		return err
	}
	if original != p.Name {
		// Product names are the existing catalog keys. Move active references together.
		for _, table := range []string{"reviews", "favorites", "user_favorites", "carts", "recently_viewed", "profile_notifications", "product_price_snapshots"} {
			if _, err := tx.Exec("UPDATE "+table+" SET product_name=? WHERE product_name=?", p.Name, original); err != nil {
				return err
			}
		}
		if _, err := tx.Exec(`DELETE FROM products WHERE name=?`, original); err != nil {
			return err
		}
	}
	now := time.Now().UTC().Format(time.RFC3339)
	if p.Price < oldPrice {
		message := fmt.Sprintf("Цена снизилась с %d ₽ до %d ₽.", oldPrice, p.Price)
		kind := fmt.Sprintf("price-drop-%d", p.Price)
		if _, err := tx.Exec(`INSERT OR IGNORE INTO profile_notifications(user_id,product_name,kind,message,created_at)
			SELECT user_id,product_name,?,?,? FROM user_favorites WHERE product_name=?`, kind, message, now, p.Name); err != nil {
			return err
		}
	}
	if _, err := tx.Exec(`INSERT INTO product_price_snapshots(product_name,price,updated_at) VALUES(?,?,?)
		ON CONFLICT(product_name) DO UPDATE SET price=excluded.price,updated_at=excluded.updated_at`, p.Name, p.Price, now); err != nil {
		return err
	}
	return tx.Commit()
}
