package main

import (
	"bufio"
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"net/mail"
	"os"
	"strings"

	"golang.org/x/term"

	"github.com/Juyuroto/Work-tracking/api/internal/auth"
	"github.com/Juyuroto/Work-tracking/api/internal/store"
)

var errUserExists = errors.New("un utilisateur existe déjà")

func createUser(ctx context.Context, st *store.Store, args []string, stdin io.Reader, stderr io.Writer) error {
	fs := flag.NewFlagSet("create-user", flag.ContinueOnError)
	fs.SetOutput(stderr)
	email := fs.String("email", "", "adresse e-mail de l'utilisateur")
	if err := fs.Parse(args); err != nil {
		return err
	}
	addr, err := mail.ParseAddress(*email)
	if err != nil || addr.Address != *email {
		return errors.New("-email doit être une adresse e-mail valide")
	}

	n, err := st.CountUsers(ctx)
	if err != nil {
		return fmt.Errorf("comptage des utilisateurs: %w", err)
	}
	if n > 0 {
		return errUserExists
	}

	password, err := readPassword(stdin, stderr)
	if err != nil {
		return err
	}
	hash, err := auth.HashPassword(password)
	if err != nil {
		return fmt.Errorf("mot de passe: %w (minimum %d caractères)", err, auth.MinPasswordLength)
	}
	if _, err := st.CreateUser(ctx, store.CreateUserParams{Email: addr.Address, PasswordHash: hash}); err != nil {
		if store.IsUniqueViolation(err) {
			return errUserExists
		}
		return fmt.Errorf("création de l'utilisateur: %w", err)
	}
	return nil
}

func readPassword(stdin io.Reader, stderr io.Writer) (string, error) {
	if f, ok := stdin.(*os.File); ok && term.IsTerminal(int(f.Fd())) {
		_, _ = fmt.Fprint(stderr, "Mot de passe : ")
		raw, err := term.ReadPassword(int(f.Fd()))
		_, _ = fmt.Fprintln(stderr)
		if err != nil {
			return "", fmt.Errorf("lecture du mot de passe: %w", err)
		}
		return string(raw), nil
	}
	line, err := bufio.NewReader(stdin).ReadString('\n')
	if err != nil && !errors.Is(err, io.EOF) {
		return "", fmt.Errorf("lecture du mot de passe: %w", err)
	}
	return strings.TrimRight(line, "\r\n"), nil
}
