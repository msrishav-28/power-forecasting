from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.core.auth import require_operator
from app.core.middleware import BodyLimitMiddleware, RequestMiddleware
from app.core.rate_limit import reserve_rag_quota
from app.routes.auth import router as auth_router
from app.routes.assets import router as asset_router
from app.routes.corridors import router as corridor_router
from app.routes.grid import router as grid_router
from app.routes.llm import router as llm_router
from app.services.model_registry import ModelRegistry


settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    registry = ModelRegistry(settings)
    registry.load_all()
    app.state.model_registry = registry
    yield


app = FastAPI(title=settings.app_name, lifespan=lifespan)
app.add_middleware(BodyLimitMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.frontend_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-Request-ID"],
    expose_headers=["X-Request-ID", "Retry-After"],
)
app.add_middleware(RequestMiddleware, api_prefix=settings.api_prefix)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "environment": settings.environment}


@app.get(f"{settings.api_prefix}/capabilities")
def capabilities() -> dict[str, object]:
    return {
        **app.state.model_registry.get_capabilities(),
        "rag_corpus_enabled": settings.rag_corpus_enabled,
        "auth_required": True,
    }


app.include_router(auth_router, prefix=settings.api_prefix)
# Charge only after the chat route's per-minute and per-hour checks.
for route in llm_router.routes:
    if route.path == "/chat/rag":
        route.dependencies.append(Depends(reserve_rag_quota))

for router in (asset_router, grid_router, corridor_router, llm_router):
    app.include_router(
        router, prefix=settings.api_prefix,
        dependencies=[Depends(require_operator)],
    )
