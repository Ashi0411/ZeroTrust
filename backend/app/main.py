"""ZeroTrust FastAPI application factory."""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import inspect

from app.api.health import router as health_router
from app.api.routers import (
    access,
    analytics,
    auth,
    dashboard,
    devices,
    iam,
    mfa,
    policies,
    resources,
    risk,
    security,
    users,
)
from app.core.config import get_settings
from app.core.exceptions import register_exception_handlers
from app.core.logging import configure_logging
from app.database.session import SessionLocal, engine
from app.middleware.request_context import RequestContextMiddleware
from app.services.analytics_service import analytics_service
from app.services.auth_service import AuthService
from app.services.device_service import device_service
from app.services.iam_service import IAMService
from app.services.integrations import register_integration_services
from app.services.mfa_service import MFAService
from app.services.monitoring_service import monitoring_service
from app.services.policy_engine import PolicyEngineService
from app.services.risk_service import risk_service
from app.services.user_service import user_service

logger = logging.getLogger("zerotrust.startup")


def _wire_internal_services() -> None:
    """Connect in-process modular monolith services per INTEGRATION_CONTRACT.md."""
    user_service.set_monitoring_service(monitoring_service)
    device_service.set_monitoring_service(monitoring_service)
    analytics_service.set_monitoring_service(monitoring_service)
    risk_service.set_analytics_service(analytics_service)
    risk_service.set_monitoring_service(monitoring_service)
    register_integration_services(
        device_trust=device_service,
        risk_assessment=risk_service,
        security_monitoring=monitoring_service,
    )
    AuthService.configure_services(
        device_service=device_service,
        analytics_service=analytics_service,
        monitoring_service=monitoring_service,
    )
    MFAService.configure_services(
        device_service=device_service,
        analytics_service=analytics_service,
        monitoring_service=monitoring_service,
    )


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
    _wire_internal_services()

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
    application.include_router(users.router, prefix=api_prefix)
    application.include_router(devices.router, prefix=api_prefix)
    application.include_router(risk.router, prefix=api_prefix)
    application.include_router(analytics.router, prefix=api_prefix)
    application.include_router(security.router, prefix=api_prefix)
    application.include_router(dashboard.router, prefix=api_prefix)

    return application


app = create_app()
