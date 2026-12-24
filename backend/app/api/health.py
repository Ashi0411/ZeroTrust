"""Health check endpoint verifying application and database connectivity."""

import logging

from fastapi import APIRouter, Depends, status
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.database.session import get_db
from app.schemas.common import HealthResponse

router = APIRouter(tags=["Health"])
logger = logging.getLogger("zerotrust.health")


@router.get("/health", response_model=HealthResponse)
def health_check(db: Session = Depends(get_db)):
    settings = get_settings()
    try:
        db.execute(text("SELECT 1"))
        return HealthResponse(
            status="ok",
            database="connected",
            app=settings.app_name,
            environment=settings.app_env,
        )
    except Exception:
        logger.warning("health_check_database_unavailable")
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content=HealthResponse(
                status="degraded",
                database="unavailable",
                app=settings.app_name,
                environment=settings.app_env,
            ).model_dump(),
        )
