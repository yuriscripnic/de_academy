from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import catalog, interview, leetcode, meta, profile, questions, quiz, tutor
from app.config import Settings
from app.content.registry import ContentRegistry, load_content
from app.db.session import create_engine, init_db, session_factory
from app.services.leetcode_bank import LeetCodeBank
from app.services.progress import ProgressService
from app.services.tutor_providers import build_provider


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        engine = create_engine(settings.db_path)
        await init_db(settings.db_path, engine=engine)
        app.state.settings = settings
        app.state.engine = engine
        content_registry = ContentRegistry(load_content(settings.content_dir))
        app.state.content = content_registry
        app.state.timezone = settings.tz
        app.state.session_factory = session_factory(settings.db_path, engine=engine)
        app.state.progress = ProgressService(
            content_registry, app.state.session_factory, settings.tz
        )
        app.state.leetcode_bank = LeetCodeBank(app.state.session_factory)
        app.state.tutor_provider = build_provider(settings)
        try:
            yield
        finally:
            await engine.dispose()

    app = FastAPI(
        title="DE Academy",
        version=settings.app_version,
        lifespan=lifespan,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.cors_origin],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/api/health")
    async def health() -> dict[str, str]:
        return {"status": "ok"}

    app.include_router(meta.router)
    app.include_router(catalog.router)
    app.include_router(profile.router)
    app.include_router(quiz.router)
    app.include_router(questions.router)
    app.include_router(tutor.router)
    app.include_router(leetcode.router)
    app.include_router(interview.router)

    return app


app = create_app()
