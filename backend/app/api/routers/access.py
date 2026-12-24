"""Zero Trust PDP/PEP Access Requests router skeleton (implemented in Prompt 07)."""

from fastapi import APIRouter

router = APIRouter(prefix="/access", tags=["Access Decisions (PDP/PEP)"])
