"""Structured logging setup with sensitive-field redaction."""

import json
import logging
import sys
from datetime import UTC, datetime
from typing import Any

REDACTED_KEYS = {
    "password",
    "password_hash",
    "token",
    "access_token",
    "refresh_token",
    "refresh_token_hash",
    "step_up_token",
    "authorization",
    "otp",
    "otp_code",
    "secret",
    "secret_encrypted",
    "recovery_code",
    "api_key",
}


class StructuredJsonFormatter(logging.Formatter):
    """Formats log records as single-line JSON while redacting sensitive keys."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "timestamp": datetime.now(UTC).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        extra_fields = getattr(record, "extra_fields", None)
        if isinstance(extra_fields, dict):
            for key, value in extra_fields.items():
                if key.lower() in REDACTED_KEYS:
                    payload[key] = "[REDACTED]"
                else:
                    payload[key] = value
        if record.exc_info:
            payload["exception"] = self.formatException(record.exc_info)
        return json.dumps(payload, default=str)


def configure_logging(debug: bool = False) -> None:
    """Configure root logger for structured output."""
    root = logging.getLogger()
    root.setLevel(logging.DEBUG if debug else logging.INFO)

    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(StructuredJsonFormatter())

    root.handlers.clear()
    root.addHandler(handler)
