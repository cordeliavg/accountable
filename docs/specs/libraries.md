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
- Radix UI primitives for dialogs, switches, popovers and the range picker.
- Sonner for toasts.
- `@fontsource` for the fonts.

**Backend:**
- FastAPI and Pydantic, with `email-validator` for emails.
- SQLAlchemy Core.
- Alembic.

**Tests:**
- Vitest and Testing Library.
- pytest with FastAPI's test client.
- Playwright Test, using the installed Google Chrome.
