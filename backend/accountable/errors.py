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


class NotSignedIn(AppError):
    """No valid Supabase token on the request (R47)."""

    status = 401
    code = "not_signed_in"

    def __init__(self, message: str = "Sign in to use Accountable."):
        super().__init__(message)


class SignInUnavailable(AppError):
    """Supabase's public keys couldn't be fetched, so no token can be checked just now."""

    status = 503
    code = "sign_in_unavailable"

    def __init__(self, message: str = "Couldn't check your sign-in with Supabase. Try again in a moment."):
        super().__init__(message)
