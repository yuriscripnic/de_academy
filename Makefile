.PHONY: install dev-backend test check

install:
	cd backend && uv sync

dev-backend:
	cd backend && .venv/bin/uvicorn app.main:app --reload --port 8010 --host 127.0.0.1

test:
	cd backend && .venv/bin/pytest -q

check:
	cd backend && .venv/bin/ruff check .
	cd backend && .venv/bin/mypy app
	cd backend && .venv/bin/pytest -q
