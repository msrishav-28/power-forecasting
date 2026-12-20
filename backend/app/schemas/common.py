from __future__ import annotations

import json
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator


class Citation(BaseModel):
    title: str
    source: str | None = None
    page: int | None = None
    chunk: int | None = None


class InsightRequest(BaseModel):
    scope: Literal["asset", "grid", "corridor"]
    context: dict[str, Any]
    prompt: str | None = Field(default=None, max_length=500)

    @field_validator("context")
    @classmethod
    def validate_context(cls, value: dict[str, Any]) -> dict[str, Any]:
        def check_depth(node: Any, depth: int) -> None:
            if isinstance(node, (list, dict)):
                if depth > 4:
                    raise ValueError("Context exceeds four levels")
                for child in node.values() if isinstance(node, dict) else node:
                    check_depth(child, depth + 1)

        check_depth(value, 1)
        if len(json.dumps(value, allow_nan=False).encode()) > 16384:
            raise ValueError("Context exceeds 16384 bytes")
        return value


class InsightResponse(BaseModel):
    text: str
    cached: bool
    expires_at: str | None = None
    degraded: bool = False


class RagChatRequest(BaseModel):
    question: str = Field(min_length=3, max_length=500)


class RagChatResponse(BaseModel):
    answer: str
    citations: list[Citation]
    corpus_loaded: bool = True


class AuthLoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_at: str
    username: str
