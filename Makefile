# As variáveis do .env viram variáveis do make; sem o arquivo (no CI), nada é lido
-include .env

# Fora do Docker o banco é acessado pela porta publicada no localhost. Com ?=, uma
# DATABASE_URL já definida no ambiente (a do CI) tem prioridade
DB_PORT ?= 5432
DATABASE_URL ?= postgresql+psycopg://$(POSTGRES_USER):$(POSTGRES_PASSWORD)@localhost:$(DB_PORT)/$(POSTGRES_DB)
export DATABASE_URL

# Os testes locais usam um banco separado no mesmo PostgreSQL, para não esbarrar nos dados
# do make seed. No CI a DATABASE_URL do workflow já aponta para um banco descartável
TEST_DB := $(POSTGRES_DB)_teste
ifeq ($(origin DATABASE_URL),environment)
TEST_DATABASE_URL ?= $(DATABASE_URL)
else
TEST_DATABASE_URL ?= postgresql+psycopg://$(POSTGRES_USER):$(POSTGRES_PASSWORD)@localhost:$(DB_PORT)/$(TEST_DB)
endif

# O E2E acessa a stack pelas portas publicadas no host, as mesmas do .env
API_PORT ?= 8000
FRONTEND_PORT ?= 5173
E2E_BASE_URL ?= http://localhost:$(FRONTEND_PORT)
E2E_API_URL ?= http://localhost:$(API_PORT)
# No CI: make front-e2e-install PLAYWRIGHT_DEPS=--with-deps (instala também as bibliotecas do sistema)
PLAYWRIGHT_DEPS ?=

BACKEND_DIR := backend
FRONTEND_DIR := frontend
NPM := npm
POETRY := poetry
PYTEST := $(POETRY) run pytest
ALEMBIC := $(POETRY) run alembic
APP := app.main:app
HOST := 127.0.0.1
PORT := 8000
COMPOSE := docker compose
SERVICE ?=

.DEFAULT_GOAL := help

.PHONY: help install run lint format format-check check test test-unit test-integration clean \
	env up down build restart ps logs db-shell api-shell reset \
	db-up db-teste migrate migrate-down migration seed \
	front-install front-dev front-lint front-format front-check front-test front-build \
	front-e2e-install e2e

help: ## Lista os comandos disponíveis
	@grep -E '^[a-zA-Z0-9_-]+:.*## ' "$(firstword $(MAKEFILE_LIST))" | \
		awk 'BEGIN {FS = ":.*## "}; {printf "  %-18s %s\n", $$1, $$2}'

install: ## Instala as dependências do backend
	cd "$(BACKEND_DIR)" && $(POETRY) install

run: ## Sobe a API com reload na porta PORT
	cd "$(BACKEND_DIR)" && $(POETRY) run uvicorn $(APP) --reload --host $(HOST) --port $(PORT)

lint: ## Verifica o código com ruff check
	cd "$(BACKEND_DIR)" && $(POETRY) run ruff check .

format: ## Formata o código com ruff format
	cd "$(BACKEND_DIR)" && $(POETRY) run ruff format .

format-check: ## Verifica a formatação sem alterar os arquivos
	cd "$(BACKEND_DIR)" && $(POETRY) run ruff format --check .

check: lint format-check ## Roda lint e verificação de formatação

test: db-teste ## Roda tudo: Pytest, Vitest e o E2E com a stack do compose no ar
	cd "$(BACKEND_DIR)" && DATABASE_URL="$(TEST_DATABASE_URL)" $(PYTEST)
	cd "$(FRONTEND_DIR)" && $(NPM) test
	$(MAKE) e2e

test-unit: ## Roda só os testes unitários do backend
	cd "$(BACKEND_DIR)" && DATABASE_URL="$(TEST_DATABASE_URL)" $(PYTEST) tests/unit

# Não sobe o banco: no CI ele vem do service do GitHub Actions. Localmente, rode make db-teste antes
test-integration: ## Roda só os testes de integração do backend (precisam do banco no ar)
	cd "$(BACKEND_DIR)" && DATABASE_URL="$(TEST_DATABASE_URL)" $(PYTEST) tests/integration

clean: ## Remove caches do Python, do ruff e do pytest
	find "$(BACKEND_DIR)" -path "$(BACKEND_DIR)/.venv" -prune -o -type d -name __pycache__ -exec rm -rf {} +
	rm -rf "$(BACKEND_DIR)/.ruff_cache" "$(BACKEND_DIR)/.pytest_cache"

env: ## Cria o .env a partir do .env.example, se ainda não existir
	@if [ -f .env ]; then echo ".env encontrado, nada foi alterado"; \
	else cp .env.example .env && echo ".env criado a partir do .env.example"; fi

# --wait só devolve o terminal com db, backend e frontend saudáveis (ou falha)
up: ## Faz o build, sobe os serviços e espera todos ficarem saudáveis
	$(COMPOSE) up --build -d --wait

down: ## Derruba os serviços (os dados do banco ficam no volume)
	$(COMPOSE) down

build: ## Faz só o build das imagens
	$(COMPOSE) build

restart: ## Derruba e sobe os serviços de novo
	$(COMPOSE) down
	$(COMPOSE) up --build -d --wait

ps: ## Mostra o estado e a saúde dos serviços
	$(COMPOSE) ps

logs: ## Acompanha os logs (SERVICE=backend ou SERVICE=db para um só)
	$(COMPOSE) logs -f $(SERVICE)

db-shell: ## Abre o psql no container do banco
	$(COMPOSE) exec db sh -c 'psql -U "$$POSTGRES_USER" -d "$$POSTGRES_DB"'

api-shell: ## Abre um shell no container do backend
	$(COMPOSE) exec backend sh

reset: ## Derruba os serviços e APAGA o volume com todos os dados do banco
	$(COMPOSE) down -v

db-up: ## Sobe só o banco e espera ele ficar saudável
	$(COMPOSE) up -d --wait db

db-teste: db-up ## Cria o banco dos testes locais no PostgreSQL do compose, se ainda não existir
	$(COMPOSE) exec -T db sh -c 'psql -U "$$POSTGRES_USER" -d postgres -lqt | cut -d "|" -f 1 | grep -qw "$(TEST_DB)" || createdb -U "$$POSTGRES_USER" "$(TEST_DB)"'

seed: ## Cadastra livros e leitores de exemplo no container (só se o banco estiver vazio)
	$(COMPOSE) exec backend python -m app.seed

# npm ci instala exatamente o que está no package-lock.json, igual ao CI
front-install: ## Instala as dependências do frontend (npm ci)
	cd "$(FRONTEND_DIR)" && $(NPM) ci

front-dev: ## Sobe o frontend em desenvolvimento em http://localhost:5173
	cd "$(FRONTEND_DIR)" && $(NPM) run dev

front-lint: ## Verifica o código do frontend com o Biome
	cd "$(FRONTEND_DIR)" && $(NPM) run lint

front-format: ## Formata o código do frontend com o Biome
	cd "$(FRONTEND_DIR)" && $(NPM) run format

front-check: ## Roda lint, formatação e ordem dos imports do frontend sem alterar arquivos
	cd "$(FRONTEND_DIR)" && $(NPM) run check

front-test: ## Roda os testes do frontend (Vitest)
	cd "$(FRONTEND_DIR)" && $(NPM) test

front-build: ## Gera o build de produção do frontend em frontend/dist
	cd "$(FRONTEND_DIR)" && $(NPM) run build

front-e2e-install: ## Instala o Chromium usado pelo Playwright
	cd "$(FRONTEND_DIR)" && npx playwright install $(PLAYWRIGHT_DEPS) chromium

e2e: up ## Sobe a stack do compose e roda o E2E do Playwright contra ela
	cd "$(FRONTEND_DIR)" && E2E_BASE_URL="$(E2E_BASE_URL)" E2E_API_URL="$(E2E_API_URL)" $(NPM) run e2e

migrate: db-up ## Aplica as migrations pendentes no banco do compose
	cd "$(BACKEND_DIR)" && $(ALEMBIC) upgrade head

migrate-down: db-up ## Desfaz a última migration aplicada
	cd "$(BACKEND_DIR)" && $(ALEMBIC) downgrade -1

# A descrição é conferida antes de subir o banco, para o erro aparecer na hora
migration: ## Gera uma migration por autogenerate (MSG="descricao")
	@if [ -z "$(MSG)" ]; then echo 'Faltou a descricao: make migration MSG="descricao"'; exit 1; fi
	$(COMPOSE) up -d --wait db
	cd "$(BACKEND_DIR)" && $(ALEMBIC) revision --autogenerate -m "$(MSG)"
