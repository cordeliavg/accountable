"""Errors the API turns into {"error": {"code", "message", "fields"}}."""


class AppError(Exception):
    status = 400
    code = "bad_request"

    def __init__(self, message: str, fields: dict[str, str] | None = None):
        super().__init__(message)
        self.message = message
        self.fields = fields or {}


class NotFound(AppError):
    status = 404
    code = "not_found"


class ValidationFailed(AppError):
    status = 422
    code = "validation_error"

    def __init__(self, fields: dict[str, str], message: str | None = None):
        super().__init__(message or next(iter(fields.values()), "Check the highlighted fields"), fields)
