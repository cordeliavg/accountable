"""Where the public keys that sign tokens come from: the Supabase project's JWKS (R47)."""

from typing import Any

import jwt

# The keys are kept for up to 10 minutes, so most requests don't wait on Supabase.
KEEP_KEYS_SECONDS = 600


class JwksKeys:
    """The project's public keys, from `<SUPABASE_URL>/auth/v1/.well-known/jwks.json`.

    PyJWKClient fetches them on first use, keeps them, and fetches again when a token
    names a key it doesn't have yet, as after Supabase rotates its keys.
    """

    def __init__(self, supabase_url: str):
        self.url = f"{supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json"
        self.client = jwt.PyJWKClient(self.url, cache_jwk_set=True, lifespan=KEEP_KEYS_SECONDS, timeout=10)

    def signing_key(self, token: str) -> Any:
        return self.client.get_signing_key_from_jwt(token).key
