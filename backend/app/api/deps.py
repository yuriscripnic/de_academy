"""FastAPI dependencies reading app state."""

from fastapi import Request

from app.config import Settings
from app.content.registry import ContentRegistry
from app.services.progress import ProgressService
from app.services.tutor_providers import TutorProvider


def get_settings(request: Request) -> Settings:
    return request.app.state.settings


def get_content(request: Request) -> ContentRegistry:
    return request.app.state.content


def get_progress_service(request: Request) -> ProgressService:
    return request.app.state.progress


def get_tutor_provider(request: Request) -> TutorProvider:
    return request.app.state.tutor_provider
