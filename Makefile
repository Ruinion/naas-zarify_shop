.PHONY: up down logs restart build seed migrate studio reset clean test lint help sync

# ─── Colors ───
GREEN  := \033[0;32m
YELLOW := \033[0;33m
CYAN   := \033[0;36m
NC     := \033[0m

# ─── Default: show help ───
help: ## Show this help
	@echo ""
	@echo "$(CYAN)Zarify Shop — Development Commands$(NC)"
	@echo "──────────────────────────────────────"
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | \
		awk 'BEGIN {FS = ":.*?## "}; {printf "  $(GREEN)%-15s$(NC) %s\n", $$1, $$2}'
	@echo ""

# ─── Docker ───
up: ## Start all services (core + dev tools)
	docker compose --profile dev up -d
	@echo "$(GREEN)✓ Stack is up$(NC)"
	@echo "  API:     http://localhost:3000/health"
	@echo "  MinIO:   http://localhost:9001"
	@echo "  Adminer: http://localhost:8080"
	@echo "  MailHog: http://localhost:8025"

up-core: ## Start core services only (no Adminer/MailHog)
	docker compose up -d
	@echo "$(GREEN)✓ Core stack is up$(NC)"

sync: ## Pull latest main, refresh deps, rebuild + restart the stack on it
	git pull --ff-only
	npm ci --no-audit --no-fund
	docker compose --profile dev up -d --build

down: ## Stop all services
	docker compose --profile dev down
	@echo "$(YELLOW)✓ Stack stopped$(NC)"

restart: ## Restart all services
	docker compose --profile dev restart

logs: ## Follow logs for all services
	docker compose --profile dev logs -f

logs-api: ## Follow API logs only
	docker compose logs -f api

build: ## Rebuild API Docker image (no cache)
	docker compose build --no-cache api

# ─── Database ───
migrate: ## Run Prisma migrations
	docker compose exec api npx prisma migrate dev
	@echo "$(GREEN)✓ Migrations applied$(NC)"

migrate-create: ## Create a new migration (usage: make migrate-create name=init)
	docker compose exec api npx prisma migrate dev --name $(name)

seed: ## Run seed script
	docker compose exec api npx prisma db seed
	@echo "$(GREEN)✓ Database seeded$(NC)"

studio: ## Open Prisma Studio (DB GUI)
	docker compose exec api npx prisma studio

generate: ## Regenerate Prisma client
	docker compose exec api npx prisma generate

reset: ## Reset DB (drop + migrate + seed) ⚠️  Destructive!
	@echo "$(YELLOW)⚠️  This will wipe the database!$(NC)"
	docker compose exec api npx prisma migrate reset --force
	@echo "$(GREEN)✓ Database reset complete$(NC)"

# ─── Development ───
test: ## Run API unit tests
	docker compose exec api npm run test

test-e2e: ## Run API e2e tests
	docker compose exec api npm run test:e2e

lint: ## Run linter
	docker compose exec api npm run lint

# ─── Cleanup ───
clean: ## Stop containers & remove volumes ⚠️  Destructive!
	@echo "$(YELLOW)⚠️  This will remove all data volumes!$(NC)"
	docker compose --profile dev down -v --remove-orphans
	@echo "$(GREEN)✓ Clean complete$(NC)"
