from pathlib import Path

import pytest
from asgi_lifespan import LifespanManager
from httpx import ASGITransport, AsyncClient

from app.config import Settings
from app.main import create_app
from content_fixtures import write_fixture_content

ROOT = Path(__file__).resolve().parents[2]
real_content_dir = ROOT / "content"


@pytest.fixture
async def app(tmp_path):
    content_dir = tmp_path / "content"
    write_fixture_content(content_dir)
    app = create_app(
        Settings(
            db_path=tmp_path / "db.sqlite",
            content_dir=content_dir,
            timezone="UTC",
            tutor_provider="none",
            runner_timeout_s=0.5,
        )
    )
    async with LifespanManager(app):
        yield app


@pytest.fixture
async def client(app):
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        yield client
