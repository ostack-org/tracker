.PHONY: env up down reset demo generate test lint build cli web web-check vendor
HTTP_PORT ?= $(or $(shell sed -n 's/^HTTP_PORT=//p' .env 2>/dev/null),8080)
SQLC = go run github.com/sqlc-dev/sqlc/cmd/sqlc@v1.31.1

env: ## create .env with random secrets (never overwrites)
	@test -e .env && echo ".env already exists" || (umask 077; while IFS= read -r l; do case "$$l" in \
	  *=) echo "$$l$$(openssl rand -hex 32)";; *) echo "$$l";; esac; done < .env.example > .env)

up: ## build and start everything; keeps the database and files
	docker compose up -d --build

down:
	docker compose down

reset: ## delete the containers, database and files, then start a fresh install
	@printf 'This deletes the database and every uploaded file. Type "reset" to continue: '; \
	  read answer; [ "$$answer" = reset ] || { echo "Cancelled."; exit 1; }
	docker compose down --volumes --remove-orphans
	$(MAKE) up

demo: ## start everything and fill a fresh install with demo data to explore or screenshot
	@test -e .env || $(MAKE) env
	$(MAKE) up
	cd backend && go run ./cmd/demo -url http://127.0.0.1:$(HTTP_PORT)

generate:
	cd backend && $(SQLC) generate

build:
	cd backend && go build -o bin/server ./cmd/server

cli: ## command line and MCP server for agents
	cd backend && go build -o bin/tm ./cmd/tm

lint:
	@test -z "$$(gofmt -l backend)" || (gofmt -l backend; exit 1)
	cd backend && go vet ./...

test: ## integration tests in a throwaway Postgres
	@set -e; c=$$(docker run -d --rm -e POSTGRES_PASSWORD=test -p 127.0.0.1::5432 pgvector/pgvector:pg16); \
	trap "docker rm -f $$c >/dev/null" EXIT; \
	until docker exec $$c pg_isready -q -h 127.0.0.1 -U postgres; do sleep 0.5; done; \
	cd backend && TEST_DATABASE_URL=postgres://postgres:test@$$(docker port $$c 5432/tcp | head -1)/postgres go test -race -count=1 -p 1 ./...

web: ## serve web/ from the working tree: edit, reload, no build
	docker compose -f docker-compose.yml -f deploy/compose.web-dev.yml up -d --build server

vendor: ## copy the committed ostack core and ui into web/vendor
	./deploy/vendor.sh

web-check: ## architecture, whitespace and accessibility checks, unit tests, and types if tsc is installed
	node web/scripts/check-architecture.mjs
	node web/scripts/check-a11y.mjs
	node --import ./web/scripts/resolve.mjs --test 'web/src/**/*.test.js'
	@if command -v tsc >/dev/null; then tsc -p web/jsconfig.json; else echo "tsc not found: skipping the web app's type check"; fi
