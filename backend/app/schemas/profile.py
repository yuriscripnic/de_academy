from datetime import datetime

from pydantic import BaseModel

from app.schemas.catalog import TrackSummaryOut


class ProfileOut(BaseModel):
    total_xp: int
    level: int
    xp_into_level: int
    xp_for_next: int
    current_streak: int
    longest_streak: int
    solved_count: int
    mastered_count: int


class ContinueQuestionOut(BaseModel):
    slug: str
    title: str
    track: str
    type: str
    last_attempt_at: datetime


class RecentActivityOut(BaseModel):
    id: int
    question_slug: str
    question_title: str
    mode: str
    status: str
    passed: int
    total: int
    created_at: datetime


class ConceptReviewsOut(BaseModel):
    total: int
    got_it: int
    needs_review: int


class DashboardOut(BaseModel):
    profile: ProfileOut
    tracks: list[TrackSummaryOut]
    continue_question: ContinueQuestionOut | None
    recent_activity: list[RecentActivityOut]
    concept_reviews: ConceptReviewsOut
