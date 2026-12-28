"""App metadata endpoint."""

from fastapi import APIRouter, Depends, Request

from app.api.deps import get_settings
from app.config import Settings
from app.schemas.common import MetaOut
from app.services.tutor_providers import DisabledProvider

router = APIRouter(prefix="/api", tags=["meta"])


@router.get("/meta", response_model=MetaOut)
def get_meta(request: Request, settings: Settings = Depends(get_settings)) -> MetaOut:
    provider = request.app.state.tutor_provider
    model = (
        settings.openai_model
        if settings.tutor_provider == "openai"
        else settings.tutor_model
    )
    return MetaOut(
        app_version=settings.app_version,
        tutor_enabled=not isinstance(provider, DisabledProvider),
        tutor_provider=settings.tutor_provider,
        tutor_model=model,
    )
