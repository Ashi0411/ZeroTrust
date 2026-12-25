"""ZeroTrust FastAPI application factory."""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import inspect

from app.api.health import router as health_router
from app.api.routers import access, auth, iam, mfa, policies, resources
from app.core.config import get_settings
from app.core.exceptions import register_exception_handlers
from app.core.logging import configure_logging
from app.database.session import SessionLocal, engine
from app.middleware.request_context import RequestContextMiddleware
from app.services.iam_service import IAMService
from app.services.policy_engine import PolicyEngineService

logger = logging.getLogger("zerotrust.startup")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Idempotently seed baseline IAM and ABC Technologies resources when schema exists."""
    try:
        table_names = set(inspect(engine).get_table_names())
        if {"roles", "permissions", "role_permissions", "resources"}.issubset(table_names):
            with SessionLocal() as db:
                IAMService.seed_baseline_iam(db)
                PolicyEngineService.seed_baseline_resources(db)
    except Exception:
        logger.debug("startup_seed_skipped_db_not_ready")
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    configure_logging(debug=settings.debug)

    application = FastAPI(
        title=settings.app_name,
        version="0.1.0",
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )

    application.add_middleware(RequestContextMiddleware)
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    register_exception_handlers(application)

    application.include_router(health_router)
    api_prefix = settings.api_prefix
    application.include_router(auth.router, prefix=api_prefix)
    application.include_router(mfa.router, prefix=api_prefix)
    application.include_router(iam.router, prefix=api_prefix)
    application.include_router(policies.router, prefix=api_prefix)
    application.include_router(resources.router, prefix=api_prefix)
    application.include_router(access.router, prefix=api_prefix)

    return application


app = create_app()
