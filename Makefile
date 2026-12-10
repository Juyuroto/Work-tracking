export GOTOOLCHAIN := auto

GO_PKGS := ./api/... ./cli/... ./scripts/...

.PHONY: gen lint test build dev-db dev-db-down up down logs

COMPOSE := docker compose -f deploy/compose.yml --env-file deploy/.env

web/node_modules: web/package-lock.json
	npm --prefix web ci
	@touch $@

gen: web/node_modules
	go generate $(GO_PKGS)
	npm --prefix web run gen

lint: web/node_modules
	golangci-lint run $(GO_PKGS)
	npm --prefix web run lint
	npm --prefix web run typecheck

test: export TESTCONTAINERS_RYUK_CONTAINER_PRIVILEGED := true
test: web/node_modules
	go test $(GO_PKGS)
	npm --prefix web test

build: web/node_modules
	CGO_ENABLED=0 go build -o bin/ ./api/cmd/api ./cli/wt
	CGO_ENABLED=0 go build -o bin/import-v1 ./scripts
	npm --prefix web run build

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
