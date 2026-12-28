"""Quiz bank endpoints (read-only, no DB writes)."""

from fastapi import APIRouter, Depends, HTTPException

from app.api.deps import get_content
from app.content.registry import ContentRegistry
from app.schemas.common import SourceRefOut
from app.schemas.quiz import (
    QuizBankOut,
    QuizBankSummaryOut,
    QuizItemOut,
    QuizOptionOut,
)

router = APIRouter(prefix="/api", tags=["quiz"])


@router.get("/quizzes", response_model=list[QuizBankSummaryOut])
def list_quizzes(
    content: ContentRegistry = Depends(get_content),
) -> list[QuizBankSummaryOut]:
    return [
        QuizBankSummaryOut(
            slug=bank.slug,
            title=bank.title,
            track=bank.track,
            description=bank.description,
            item_count=len(bank.items),
        )
        for bank in content.quiz_banks()
    ]


@router.get("/quizzes/{slug}", response_model=QuizBankOut)
def get_quiz(
    slug: str,
    content: ContentRegistry = Depends(get_content),
) -> QuizBankOut:
    try:
        bank = content.quiz_bank(slug)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="quiz bank not found") from exc
    return QuizBankOut(
        slug=bank.slug,
        title=bank.title,
        track=bank.track,
        description=bank.description,
        items=[
            QuizItemOut(
                id=item.id,
                prompt=item.prompt,
                options=[
                    QuizOptionOut(text=option.text, correct=option.correct)
                    for option in item.options
                ],
                explanation=item.explanation,
                multi=item.multi,
                community_recall=item.community_recall,
                source=(
                    SourceRefOut(**item.source.model_dump())
                    if item.source is not None
                    else None
                ),
            )
            for item in bank.items
        ],
    )
