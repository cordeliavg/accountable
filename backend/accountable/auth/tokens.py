"""Checking an access token from Supabase Auth (R47).

A token is accepted only when it's signed with one of the project's public keys, hasn't
expired, was issued by `<SUPABASE_URL>/auth/v1`, and is for a signed-in person: audience and
role `authenticated`. The project must use asymmetric signing keys, since `.env` holds no secret.
"""

from typing import Any, Protocol

import jwt

ALGORITHMS = ["ES256", "RS256"]
AUDIENCE = "authenticated"
REQUIRED_CLAIMS = ["exp", "iat", "sub", "iss", "aud"]

# The PyJWKClient error raised when the JWKS can't be fetched, as opposed to a bad token.
KeyFetchFailed = jwt.PyJWKClientConnectionError


class KeySource(Protocol):
    def signing_key(self, token: str) -> Any:
        """The public key the token says it was signed with. Raises jwt.PyJWTError if there's none."""
        ...


def issuer_for(supabase_url: str) -> str:
    return f"{supabase_url.rstrip('/')}/auth/v1"


def verify(token: str, keys: KeySource, issuer: str) -> dict[str, Any]:
    """The token's claims, or jwt.PyJWTError (KeyFetchFailed when the keys can't be reached)."""
    claims = jwt.decode(
        token,
        keys.signing_key(token),
        algorithms=ALGORITHMS,
        audience=AUDIENCE,
        issuer=issuer,
        options={"require": REQUIRED_CLAIMS},
    )
    if claims.get("role") != AUDIENCE:
        raise jwt.InvalidTokenError("Not a signed-in person's token")
    if not isinstance(claims.get("sub"), str) or not claims["sub"]:
        raise jwt.InvalidTokenError("No subject")
    return claims
