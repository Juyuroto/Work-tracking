# Fedora livre Go 1.26 en GOTOOLCHAIN=local : auto télécharge la version de go.mod.
export GOTOOLCHAIN := auto

# Pas ./... : node_modules contient un paquet Go (flatted) que go compilerait.
GO_PKGS := ./api/... ./cli/...

.PHONY: gen lint test build dev-db dev-db-down

# Réinstalle les dépendances web quand le lockfile change (machine vierge comprise).
web/node_modules: web/package-lock.json
	npm --prefix web ci
	@touch $@

# Régénère le serveur et le client Go (oapi-codegen via go tool) et les types TS (openapi-typescript).
gen: web/node_modules
	go generate $(GO_PKGS)
	npm --prefix web run gen

lint: web/node_modules
	golangci-lint run $(GO_PKGS)
	npm --prefix web run lint
	npm --prefix web run typecheck

test: web/node_modules
	go test $(GO_PKGS)
	npm --prefix web test

build: web/node_modules
	go build -o bin/ ./api/cmd/api
	npm --prefix web run build

dev-db:
	docker compose -f deploy/compose.dev.yml up -d --wait

dev-db-down:
	docker compose -f deploy/compose.dev.yml down
