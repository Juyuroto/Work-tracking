package store

import (
	"context"
	"errors"
	"fmt"
	"io/fs"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"

	"github.com/Juyuroto/Work-tracking/api/db"
)

var (
	ErrNotFound   = pgx.ErrNoRows
	ErrConflict   = errors.New("conflit avec l'état courant")
	ErrInvalidURL = errors.New("url invalide")
)

type Store struct {
	*Queries
	pool *pgxpool.Pool
}

func NewStore(pool *pgxpool.Pool) *Store {
	return &Store{Queries: New(pool), pool: pool}
}

func Migrate(ctx context.Context, pool *pgxpool.Pool) error {
	sqlDB := stdlib.OpenDBFromPool(pool)
	defer func() { _ = sqlDB.Close() }()
	fsys, err := fs.Sub(db.FS, "migrations")
	if err != nil {
		return fmt.Errorf("migrations embarquées: %w", err)
	}
	p, err := goose.NewProvider(goose.DialectPostgres, sqlDB, fsys)
	if err != nil {
		return fmt.Errorf("goose: %w", err)
	}
	if _, err := p.Up(ctx); err != nil {
		return fmt.Errorf("migrations: %w", err)
	}
	return nil
}

func (s *Store) Ping(ctx context.Context) error { return s.pool.Ping(ctx) }

func (s *Store) inTx(ctx context.Context, fn func(q *Queries) error) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := fn(s.WithTx(tx)); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit: %w", err)
	}
	return nil
}

func IsUniqueViolation(err error) bool { return pgCode(err) == "23505" }

func IsForeignKeyViolation(err error) bool { return pgCode(err) == "23503" }

func pgCode(err error) string {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		return pgErr.Code
	}
	return ""
}

func (s *Store) ReplaceNamedAPIToken(ctx context.Context, name string, hash []byte, scopes []string) error {
	return s.inTx(ctx, func(q *Queries) error {
		if err := q.DeleteAPITokensByNameExceptHash(ctx, DeleteAPITokensByNameExceptHashParams{Name: name, TokenHash: hash}); err != nil {
			return fmt.Errorf("suppression des anciens jetons: %w", err)
		}
		if err := q.UpsertAPIToken(ctx, UpsertAPITokenParams{Name: name, TokenHash: hash, Scopes: scopes}); err != nil {
			return fmt.Errorf("enregistrement du jeton: %w", err)
		}
		return nil
	})
}

func (s *Store) ResetUserPassword(ctx context.Context, userID int64, hash string) error {
	return s.inTx(ctx, func(q *Queries) error {
		if err := q.UpdateUserPasswordHash(ctx, UpdateUserPasswordHashParams{ID: userID, PasswordHash: hash}); err != nil {
			return fmt.Errorf("mise à jour du mot de passe: %w", err)
		}
		if err := q.DeleteSessionsByUser(ctx, userID); err != nil {
			return fmt.Errorf("suppression des sessions: %w", err)
		}
		return nil
	})
}
