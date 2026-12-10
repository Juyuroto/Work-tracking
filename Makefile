export GOTOOLCHAIN := auto

GO_PKGS := ./api/... ./cli/... ./scripts/...

.PHONY: gen lint test build dev-db dev-db-down up down logs

COMPOSE := docker compose -f deploy/compose.yml --env-file deploy/.env

frontend/node_modules: frontend/package-lock.json
	npm --prefix frontend ci
	@touch $@

gen: frontend/node_modules
	go -C backend generate $(GO_PKGS)
	npm --prefix frontend run gen

lint: frontend/node_modules
	cd backend && golangci-lint run ./...
	npm --prefix frontend run lint
	npm --prefix frontend run typecheck

test: export TESTCONTAINERS_RYUK_CONTAINER_PRIVILEGED := true
test: frontend/node_modules
	go -C backend test $(GO_PKGS)
	npm --prefix frontend test

build: frontend/node_modules
	CGO_ENABLED=0 go -C backend build -o ../bin/ ./api/cmd/api ./cli/wt
	CGO_ENABLED=0 go -C backend build -o ../bin/import-v1 ./scripts
	npm --prefix frontend run build

dev-db:
	docker compose -f deploy/compose.dev.yml up -d --wait

dev-db-down:
	docker compose -f deploy/compose.dev.yml down

up:
	$(COMPOSE) up -d --build --remove-orphans

down:
	$(COMPOSE) down

logs:
	$(COMPOSE) logs -f
