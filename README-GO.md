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

Open http://localhost:8080. The backend creates `data/instrumental.db` on first run and seeds product rows from `backend/data/products.json`. Database schema upgrades are applied automatically on startup.

## APIs
- `GET /api/products` — products/catalog
- `GET /api/reviews?product=...` — product reviews with reply records
- `POST /api/reviews` — add review; if signed in, it is attached to the account
- `POST /api/reviews/reply` — authenticated reply to a review
- `POST /api/review-replies/read` — mark a reply read for the review owner
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET /api/profile` — account details, bonuses, favorites, own reviews and unread reply notifications
- `POST /api/wheel/spin` — random wheel prize; one spin per 24 hours
- `GET/POST /api/favorites`, `DELETE /api/favorites/<product>` — favorites for guest visitors or signed-in accounts
- `GET/POST /api/cart`, `PUT/DELETE /api/cart/<product>`, `POST /api/cart/checkout` — persistent cart and multi-item order
- `GET/POST /api/viewed` — recently viewed products
- `GET /api/notifications/count`, `POST /api/profile/seen` — notification count and mark-as-seen
- `POST /api/orders` — save order request; apply account discount and optionally redeem bonuses

Accounts are password-hashed with PBKDF2-HMAC-SHA256 and use HttpOnly session cookies. Signing in or registering merges guest favorites into the account. Bonus rewards add to the account balance; discount rewards are stored as an active account discount and applied to the next order. Bonus points are deducted at order submission.

Anonymous favorites are associated with a server-issued HttpOnly cookie. Products, reviews, favorites, accounts, rewards, replies, read markers and order requests are stored in SQLite. Theme choice remains in localStorage as a UI preference.
