"""Signing in: checking Supabase tokens, the people they name, and the test stand-in (R46-R48, R55).

`CurrentUser` is the name the books areas' routes, copied from the course, take the signed-in
person's id by.
"""

from accountable.auth.person import CurrentUser

__all__ = ["CurrentUser"]
