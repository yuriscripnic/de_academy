"""FastAPI dependencies reading app state."""

from fastapi import Depends, Request

from app.config import Settings
from app.content.registry import ContentRegistry
from app.services.interview import InterviewService
from app.services.leetcode_bank import LeetCodeBank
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


def get_interview_service(
    request: Request,
    settings: Settings = Depends(get_settings),
    provider: TutorProvider = Depends(get_tutor_provider),
) -> InterviewService:
    return InterviewService(
        request.app.state.content,
        request.app.state.progress,
        provider,
        request.app.state.timezone,
        max_context_tokens=settings.tutor_max_context_tokens,
    )


def get_leetcode_bank(request: Request) -> LeetCodeBank:
    return request.app.state.leetcode_bank
