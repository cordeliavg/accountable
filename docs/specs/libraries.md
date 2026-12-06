# Libraries

Part of the [Accountable spec](../spec.md). The libraries the frontend, backend and tests use.

The libraries are popular and well maintained. None of them is hand-rolled.

**Frontend:**
- React Router for pages.
- TanStack Query for data and caching, including the board's optimistic moves.
- TanStack Table for the tables.
- dnd-kit (`@dnd-kit/core` and `@dnd-kit/sortable`) for the pipeline, including keyboard dragging.
- Recharts for the charts.
- React Hook Form with Zod for forms.
- Radix UI primitives for dialogs, switches, popovers, the range picker and the user menu.
- Sonner for toasts.
- `@fontsource` for the fonts.
- `@supabase/supabase-js`, only to sign in, renew and end sessions with Supabase Auth.

**Backend:**
- FastAPI and Pydantic, with `email-validator` for emails.
- SQLAlchemy Core, with psycopg (version 3) as its Postgres driver.
- Alembic.
- PyJWT with `cryptography`, to check Supabase's tokens against the project's public keys, and for the test stand-in to sign its own (R55).

**Tests:**
- Vitest and Testing Library.
- pytest with FastAPI's test client.
- Playwright Test, using the installed Google Chrome.
