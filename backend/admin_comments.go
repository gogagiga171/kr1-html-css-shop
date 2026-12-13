package main

import (
	"net/http"
	"strconv"
)

type moderatedComment struct {
	ID      int64  `json:"id"`
	Kind    string `json:"kind"`
	Product string `json:"product"`
	Author  string `json:"author"`
	Text    string `json:"text"`
	Date    string `json:"date"`
	Hidden  bool   `json:"hidden"`
}

func adminComments(w http.ResponseWriter, r *http.Request) {
	comments := []moderatedComment{}
	rows, err := db.QueryContext(r.Context(), `
		SELECT r.id,'review',r.product_name,r.author,r.text,r.created_at,r.hidden FROM reviews r
		UNION ALL
		SELECT rr.id,'reply',r.product_name,rr.author,rr.text,rr.created_at,rr.hidden
		FROM review_replies rr JOIN reviews r ON r.id=rr.review_id
		ORDER BY 6 DESC, 1 DESC`)
	if err != nil {
		databaseError(w, err)
		return
	}
	defer rows.Close()
	for rows.Next() {
		var c moderatedComment
		if err := rows.Scan(&c.ID, &c.Kind, &c.Product, &c.Author, &c.Text, &c.Date, &c.Hidden); err != nil {
			databaseError(w, err)
			return
		}
		comments = append(comments, c)
	}
	if err := rows.Err(); err != nil {
		databaseError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, comments)
}

func adminModerateComment(w http.ResponseWriter, r *http.Request) {
	var table string
	switch r.PathValue("kind") {
	case "review":
		table = "reviews"
	case "reply":
		table = "review_replies"
	default:
		apiError(w, http.StatusNotFound, "Комментарий не найден.")
		return
	}
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil || id < 1 {
		apiError(w, http.StatusBadRequest, "Некорректный номер комментария.")
		return
	}
	if r.Method == http.MethodDelete {
		result, err := db.ExecContext(r.Context(), "DELETE FROM "+table+" WHERE id=?", id)
		sendMutationResult(w, result, err, "Комментарий не найден.")
		return
	}
	var in struct {
		Hidden *bool `json:"hidden"`
	}
	if decodeJSON(w, r, &in) != nil || in.Hidden == nil {
		apiError(w, http.StatusBadRequest, "Укажите видимость комментария.")
		return
	}
	result, err := db.ExecContext(r.Context(), "UPDATE "+table+" SET hidden=? WHERE id=?", *in.Hidden, id)
	sendMutationResult(w, result, err, "Комментарий не найден.")
}
