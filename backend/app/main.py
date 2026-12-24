"""ZeroTrust FastAPI application factory."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.health import router as health_router
from app.api.routers import access, auth, devices, iam, mfa, policies, resources, risk, users
from app.core.config import get_settings
from app.core.exceptions import register_exception_handlers
from app.core.logging import configure_logging
from app.middleware.request_context import RequestContextMiddleware


def create_app() -> FastAPI:
    settings = get_settings()
    configure_logging(debug=settings.debug)

    application = FastAPI(
        title=settings.app_name,
        version="0.1.0",
        docs_url="/docs",
        redoc_url="/redoc",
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

    return application


app = create_app()
