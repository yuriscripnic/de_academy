from typing import Any

from pydantic import BaseModel


class CaseOut(BaseModel):
    name: str
    visible: bool
    passed: bool
    duration_ms: int
    error_type: str | None = None
    error_message: str | None = None
    expected: Any | None = None
    actual: Any | None = None
    traceback: str | None = None


class RunErrorOut(BaseModel):
    type: str
    message: str
    traceback: str | None = None
