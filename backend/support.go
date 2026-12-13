package main

import (
	"database/sql"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"
)

type supportMessage struct {
	ID     int64  `json:"id"`
	Sender string `json:"sender"`
	Text   string `json:"text"`
	Date   string `json:"date"`
}

type supportTicket struct {
	ID       int64            `json:"id"`
	Messages []supportMessage `json:"messages"`
}

func supportHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if r.Method == http.MethodPost && !requireJSON(w, r) {
		return
	}
	owner := ownerKey(w, r)
	if owner == "v:" {
		apiError(w, http.StatusInternalServerError, "Не удалось открыть чат.")
		return
	}
	var id int64
	if r.Method == http.MethodGet {
		err := db.QueryRowContext(r.Context(), `SELECT id FROM support_tickets WHERE owner_key=?`, owner).Scan(&id)
		if errors.Is(err, sql.ErrNoRows) {
			writeJSON(w, http.StatusOK, supportTicket{Messages: []supportMessage{}})
		} else if err != nil {
			databaseError(w, err)
		} else {
			writeSupportTicket(w, r, id, http.StatusOK)
		}
		return
	}

	message, ok := readSupportMessage(w, r)
	if !ok {
		return
	}
	tx, err := db.BeginTx(r.Context(), nil)
	if err != nil {
		databaseError(w, err)
		return
	}
	defer tx.Rollback()
	now := time.Now().UTC().Format(time.RFC3339)
	if _, err := tx.ExecContext(r.Context(), `INSERT INTO support_tickets(owner_key,created_at) VALUES(?,?) ON CONFLICT(owner_key) DO NOTHING`, owner, now); err != nil {
		databaseError(w, err)
		return
	}
	if err := tx.QueryRowContext(r.Context(), `SELECT id FROM support_tickets WHERE owner_key=?`, owner).Scan(&id); err != nil {
		databaseError(w, err)
		return
	}
	if _, err := tx.ExecContext(r.Context(), `INSERT INTO support_messages(ticket_id,sender,text,created_at) VALUES(?,'visitor',?,?)`, id, message, now); err != nil {
		databaseError(w, err)
		return
	}
	if err := tx.Commit(); err != nil {
		databaseError(w, err)
		return
	}
	writeSupportTicket(w, r, id, http.StatusCreated)
}

func readSupportMessage(w http.ResponseWriter, r *http.Request) (string, bool) {
	var in struct {
		Text string `json:"text"`
	}
	err := decodeJSON(w, r, &in)
	message := strings.TrimSpace(in.Text)
	if err != nil || message == "" || utf8.RuneCountInString(message) > 2000 {
		apiError(w, http.StatusBadRequest, "Введите сообщение длиной до 2000 символов.")
		return "", false
	}
	return message, true
}

func writeSupportTicket(w http.ResponseWriter, r *http.Request, id int64, status int) {
	ticket := supportTicket{ID: id, Messages: []supportMessage{}}
	rows, err := db.QueryContext(r.Context(), `SELECT id,sender,text,created_at FROM support_messages WHERE ticket_id=? ORDER BY id`, id)
	if err != nil {
		databaseError(w, err)
		return
	}
	defer rows.Close()
	for rows.Next() {
		var m supportMessage
		if err := rows.Scan(&m.ID, &m.Sender, &m.Text, &m.Date); err != nil {
			databaseError(w, err)
			return
		}
		ticket.Messages = append(ticket.Messages, m)
	}
	if err := rows.Err(); err != nil {
		databaseError(w, err)
		return
	}
	if len(ticket.Messages) == 0 {
		apiError(w, http.StatusNotFound, "Заявка не найдена.")
		return
	}
	writeJSON(w, status, ticket)
}

func adminTickets(w http.ResponseWriter, r *http.Request) {
	type summary struct {
		ID int64 `json:"id"`
		supportMessage
	}
	tickets := []summary{}
	rows, err := db.QueryContext(r.Context(), `SELECT t.id,m.sender,m.text,m.created_at
		FROM support_tickets t JOIN support_messages m ON m.id=(
			SELECT id FROM support_messages WHERE ticket_id=t.id ORDER BY id DESC LIMIT 1
		) ORDER BY m.id DESC`)
	if err != nil {
		databaseError(w, err)
		return
	}
	defer rows.Close()
	for rows.Next() {
		var t summary
		if err := rows.Scan(&t.ID, &t.Sender, &t.Text, &t.Date); err != nil {
			databaseError(w, err)
			return
		}
		tickets = append(tickets, t)
	}
	if err := rows.Err(); err != nil {
		databaseError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, tickets)
}

func adminTicket(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil || id < 1 {
		apiError(w, http.StatusBadRequest, "Некорректный номер заявки.")
		return
	}
	if r.Method == http.MethodGet {
		writeSupportTicket(w, r, id, http.StatusOK)
		return
	}
	message, ok := readSupportMessage(w, r)
	if !ok {
		return
	}
	result, err := db.ExecContext(r.Context(), `INSERT INTO support_messages(ticket_id,sender,text,created_at)
		SELECT id,'staff',?,? FROM support_tickets WHERE id=?`, message, time.Now().UTC().Format(time.RFC3339), id)
	sendMutationResult(w, result, err, "Заявка не найдена.")
}
