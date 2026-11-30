# Instrumental — Go backend + SQLite

## Requirements
- Go 1.23+
- GCC (needed by SQLite driver)

## Run locally
From the project root (where `index.html` is):

```bash
cd backend
go mod tidy
go run .
```

Open http://localhost:8080. The backend creates `data/instrumental.db` on first run and seeds product rows from `backend/data/products.json`.

## API
- `GET /api/products` — catalog list
- `GET /api/reviews?product=<product name>` — reviews for product
- `POST /api/reviews` — JSON `{ "product_name": "...", "author": "...", "text": "...", "rating": 1..5 }`
- `GET /api/favorites` — favorites for anonymous browser visitor
- `POST /api/favorites` — toggle favorite with JSON `{ "product_name": "..." }`
- `DELETE /api/favorites/<product name>` — remove favorite

Anonymous favorites are associated with a server-issued HttpOnly cookie. Products, reviews, and favorites are stored in SQLite. Theme choice remains in localStorage because it is a UI preference, not site data.

## Database
`backend/schema.sql` contains the schema. `backend/data/products.json` is the seed data source. Product records are seeded once when the products table is empty.
