package main

import (
	"database/sql"
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"strings"
)

//go:embed schema.sql
var schema string

type seedProduct struct {
	Product
	SourceImage string `json:"sourceImage"`
}

func migrateAndSeed() error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.Exec(schema); err != nil {
		return err
	}
	for _, query := range []string{
		`ALTER TABLE reviews ADD COLUMN account_id INTEGER REFERENCES users(id)`,
		`ALTER TABLE reviews ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0`,
		`ALTER TABLE review_replies ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0`,
		`ALTER TABLE orders ADD COLUMN checkout_id INTEGER REFERENCES cart_checkouts(id)`,
	} {
		if _, err := tx.Exec(query); err != nil && !strings.Contains(err.Error(), "duplicate column name") {
			return err
		}
	}

	var initialized int
	err = tx.QueryRow(`SELECT 1 FROM shop_migrations WHERE name='local_catalog'`).Scan(&initialized)
	if err == nil {
		return tx.Commit()
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return err
	}

	products, err := readSeedProducts()
	if err != nil {
		return err
	}
	var count int
	if err := tx.QueryRow(`SELECT COUNT(*) FROM products`).Scan(&count); err != nil {
		return err
	}
	for index, p := range products {
		if count == 0 {
			_, err = tx.Exec(`INSERT INTO products(name,sort_order,popular,is_new,category,description,alt,price,image) VALUES(?,?,?,?,?,?,?,?,?)`,
				p.Name, index, p.Popular, p.IsNew, p.Category, p.Description, p.Alt, p.Price, p.Image)
		} else if p.SourceImage != "" {
			_, err = tx.Exec(`UPDATE products SET image=? WHERE name=? AND image=?`, p.Image, p.Name, p.SourceImage)
		}
		if err != nil {
			return err
		}
	}
	if _, err := tx.Exec(`INSERT INTO shop_migrations(name) VALUES('local_catalog')`); err != nil {
		return err
	}
	return tx.Commit()
}

func readSeedProducts() ([]seedProduct, error) {
	raw, err := os.ReadFile(productFile)
	if err != nil {
		return nil, fmt.Errorf("read product seed file: %w", err)
	}
	var products []seedProduct
	if strings.HasPrefix(strings.TrimSpace(string(raw)), "[") {
		err = json.Unmarshal(raw, &products)
	} else {
		var wrapped struct {
			Products []seedProduct
		}
		err = json.Unmarshal(raw, &wrapped)
		products = wrapped.Products
	}
	if err != nil {
		return nil, fmt.Errorf("decode product seed file: %w", err)
	}
	if len(products) == 0 {
		return nil, errors.New("no products found in products.json")
	}
	return products, nil
}
