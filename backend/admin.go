package main

import (
	"crypto/subtle"
	"database/sql"
	"errors"
	"log"
	"mime"
	"net/http"
	"os"
	"sync"
	"time"
)

const adminLogin = "Васян"
const adminCookie = "instrumental_admin"
const adminSessionLifetime = 8 * time.Hour

type adminAuth struct {
	passwordHash string
	mu           sync.Mutex
	sessions     map[string]time.Time
}

func registerAdminRoutes(mux *http.ServeMux) {
	auth := &adminAuth{sessions: make(map[string]time.Time)}
	if password := os.Getenv("INSTRUMENTAL_ADMIN_PASSWORD"); password != "" {
		if len(password) < 12 || len(password) > 256 {
			log.Fatal("INSTRUMENTAL_ADMIN_PASSWORD must be between 12 and 256 bytes")
		}
		var err error
		auth.passwordHash, err = passwordHash(password)
		if err != nil {
			log.Fatal(err)
		}
	}
	mux.HandleFunc("POST /api/admin/login", auth.login)
	mux.HandleFunc("POST /api/admin/logout", auth.protect(auth.logout))
	mux.HandleFunc("GET /api/admin/session", auth.protect(func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"login": adminLogin})
	}))
	mux.HandleFunc("POST /api/admin/products", auth.protect(adminProducts))
	mux.HandleFunc("PUT /api/admin/products", auth.protect(adminProducts))
	mux.HandleFunc("DELETE /api/admin/products", auth.protect(adminProducts))
	mux.HandleFunc("GET /api/admin/comments", auth.protect(adminComments))
	mux.HandleFunc("PATCH /api/admin/comments/{kind}/{id}", auth.protect(adminModerateComment))
	mux.HandleFunc("DELETE /api/admin/comments/{kind}/{id}", auth.protect(adminModerateComment))
	mux.HandleFunc("GET /api/admin/tickets", auth.protect(adminTickets))
	mux.HandleFunc("GET /api/admin/tickets/{id}", auth.protect(adminTicket))
	mux.HandleFunc("POST /api/admin/tickets/{id}", auth.protect(adminTicket))
}

func apiError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, map[string]string{"error": message})
}

func databaseError(w http.ResponseWriter, err error) {
	log.Printf("database: %v", err)
	apiError(w, http.StatusInternalServerError, "Ошибка при работе с базой данных.")
}

func requireJSON(w http.ResponseWriter, r *http.Request) bool {
	mediaType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil || mediaType != "application/json" {
		apiError(w, http.StatusUnsupportedMediaType, "Ожидается запрос в формате JSON.")
		return false
	}
	return true
}

func (a *adminAuth) login(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if !requireJSON(w, r) {
		return
	}
	if a.passwordHash == "" {
		apiError(w, http.StatusServiceUnavailable, "Задайте INSTRUMENTAL_ADMIN_PASSWORD на сервере.")
		return
	}
	var in struct{ Login, Password string }
	if decodeJSON(w, r, &in) != nil {
		apiError(w, http.StatusBadRequest, "Проверьте данные для входа.")
		return
	}
	if len(in.Password) > 256 || subtle.ConstantTimeCompare([]byte(in.Login), []byte(adminLogin)) != 1 || !verifyPassword(a.passwordHash, in.Password) {
		apiError(w, http.StatusUnauthorized, "Неверный логин или пароль.")
		return
	}
	token, err := randomHex(32)
	if err != nil {
		databaseError(w, err)
		return
	}
	now := time.Now()
	expires := now.Add(adminSessionLifetime)
	a.mu.Lock()
	for key, expiration := range a.sessions {
		if !expiration.After(now) {
			delete(a.sessions, key)
		}
	}
	if previous, err := r.Cookie(adminCookie); err == nil {
		delete(a.sessions, previous.Value)
	}
	a.sessions[token] = expires
	a.mu.Unlock()
	setAdminCookie(w, r, token, int(adminSessionLifetime.Seconds()))
	writeJSON(w, http.StatusOK, map[string]string{"login": adminLogin})
}

func (a *adminAuth) protect(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		if r.Method != http.MethodGet && r.Method != http.MethodDelete && !requireJSON(w, r) {
			return
		}
		if cookie, err := r.Cookie(adminCookie); err == nil {
			a.mu.Lock()
			valid := a.sessions[cookie.Value].After(time.Now())
			a.mu.Unlock()
			if valid {
				next(w, r)
				return
			}
		}
		apiError(w, http.StatusUnauthorized, "Войдите в панель администратора.")
	}
}

func (a *adminAuth) logout(w http.ResponseWriter, r *http.Request) {
	cookie, _ := r.Cookie(adminCookie)
	a.mu.Lock()
	delete(a.sessions, cookie.Value)
	a.mu.Unlock()
	setAdminCookie(w, r, "", -1)
	w.WriteHeader(http.StatusNoContent)
}

func setAdminCookie(w http.ResponseWriter, r *http.Request, token string, maxAge int) {
	http.SetCookie(w, &http.Cookie{
		Name: adminCookie, Value: token, Path: "/api/admin", HttpOnly: true,
		SameSite: http.SameSiteStrictMode, Secure: r.TLS != nil, MaxAge: maxAge,
	})
}

func sendMutationResult(w http.ResponseWriter, result sql.Result, err error, missing string) {
	if err != nil {
		databaseError(w, err)
		return
	}
	count, err := result.RowsAffected()
	if err != nil {
		databaseError(w, err)
		return
	}
	if count == 0 {
		apiError(w, http.StatusNotFound, missing)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

var errProductExists = errors.New("product already exists")
