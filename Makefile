.PHONY: install setup-jre convert-quizzes fetch-leetcode start dev-backend dev-frontend test validate-content build check

setup-jre:
	@mkdir -p backend/.tools
	@if ls backend/.tools/jdk-*/bin/java >/dev/null 2>&1; then \
	  echo "JRE already present in backend/.tools"; \
	elif ls ../study_DE_interviews/.tools/jdk-*/bin/java >/dev/null 2>&1; then \
	  cp -a ../study_DE_interviews/.tools/jdk-* backend/.tools/; \
	  echo "Copied local JRE into backend/.tools"; \
	else \
	  tmp=$$(mktemp -d); \
	  curl -fsSL "https://api.adoptium.net/v3/binary/latest/17/ga/linux/x64/jre/hotspot/normal/eclipse" -o $$tmp/jre.tar.gz; \
	  tar -xzf $$tmp/jre.tar.gz -C backend/.tools; \
	  rm -rf $$tmp; \
	  echo "Downloaded JRE into backend/.tools"; \
	fi

install:
	cd backend && uv sync
	cd frontend && npm install

start:
	./scripts/start.sh

dev-backend:
	cd backend && .venv/bin/uvicorn app.main:app --reload --port 8010 --host 127.0.0.1

dev-frontend:
	cd frontend && npm run dev

test:
	cd backend && .venv/bin/pytest -q
	cd frontend && npm run test

validate-content:
	cd backend && .venv/bin/python -m app.content.validate

convert-quizzes:
	cd backend && .venv/bin/python ../scripts/convert_databricks_quizzes.py

fetch-leetcode:
	cd backend && .venv/bin/python -m app.services.leetcode_sync

build:
	cd frontend && npm run build

check:
	cd backend && .venv/bin/ruff check .
	cd backend && .venv/bin/mypy app
	cd backend && .venv/bin/pytest -q
	cd frontend && npm run lint
	cd frontend && npm run typecheck
	cd frontend && npm run test
