PY := .venv/bin/python
SAM ?= $(if $(wildcard .aws-sam/cli/bin/sam),.aws-sam/cli/bin/sam,sam)
COMPOSE := docker compose --project-directory . -f infrastructure/docker-compose.yml
.PHONY: setup infra init backend frontend test smoke stop dev lambda
FLOCI ?= $(if $(wildcard .floci/floci-aws),.floci/floci-aws,floci-aws)
.PHONY: native services emulator package
native:
	$(MAKE) -j3 emulator services
emulator:
	QUARKUS_HTTP_HOST=127.0.0.1 FLOCI_STORAGE_PERSISTENT_PATH="$(CURDIR)/.floci/data" FLOCI_STORAGE_MODE=hybrid $(FLOCI)
setup:
	if command -v uv >/dev/null; then uv venv --allow-existing .venv && uv pip install --python $(PY) -r backend/dev.txt; else python3 -m venv .venv && $(PY) -m pip install -r backend/dev.txt; fi
	cd frontend && npm ci
infra:
	$(COMPOSE) up -d
init:
	$(PY) infrastructure/init-local.py
backend:
	$(PY) -m uvicorn app.main:app --app-dir backend --reload --reload-dir backend/app
frontend:
	cd frontend && npm run dev -- --strictPort
test:
	$(PY) -m pytest backend/tests -q
	cd frontend && npm run build
	cd frontend && node adventure-test.mjs
smoke:
	cd frontend && node adventure-smoke.mjs
stop:
	$(COMPOSE) down
dev: infra
	$(MAKE) services
services:
	$(MAKE) init
	$(MAKE) -j2 backend frontend
lambda:
	$(COMPOSE) -f infrastructure/lambda.yml up -d
	$(MAKE) init
	$(MAKE) package
	$(PY) infrastructure/lambda-check.py
package:
	mkdir -p .aws-sam/source/app
	cp backend/app/*.py .aws-sam/source/app/
	cp backend/requirements.txt .aws-sam/source/
	sed 's|CodeUri: ../backend/|CodeUri: source/|' infrastructure/sam-template.yaml > .aws-sam/staged.yaml
	$(SAM) build --use-container -t .aws-sam/staged.yaml
