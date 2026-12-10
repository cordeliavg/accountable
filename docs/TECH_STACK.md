This project will use the following high level technical stack:

1. Node.js 26, the current LTS (24 or later works) / TypeScript for the frontend, using React and Vite, in `frontend/`
2. Python 3.12 for the backend using uv, with FastAPI, in `backend/`, with `pyproject.toml` and `uv.lock` at the repo root

The frontend gets its data from the backend's JSON API. The backend keeps the data in Postgres on Supabase, using SQLAlchemy Core with no raw SQL, and fills it with the sample data when the database is new. The tests and `npm run dev:offline` use SQLite files of their own instead. People sign in with Supabase Auth (email and password); the browser uses supabase-js with the publishable key only, and the backend checks each request's token against the project's public keys.

Prefer popular, well-supported libraries to custom code, such as for the data tables, the charts and the drag-and-drop pipeline. Don't hand-roll what a mature library does well.

It runs on Render's free plan as one web service (`render.yaml`): FastAPI serves the API and the built frontend. The settings are `DATABASE_URL`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, in `.env` on this computer and in Render's dashboard there, plus the Copilot's optional `OPENROUTER_API_KEY` and `OPENROUTER_MODEL`. The Copilot's model comes from OpenRouter, called by the backend over plain HTTP; the tests use a stand-in for it.

Commands are npm scripts in a `package.json` at the repo root, with `frontend/` as an npm workspace, so they work the same on Mac, Linux and Windows:

- `npm run dev` starts the backend and the frontend together, on the Supabase project in `.env`
- `npm run dev:offline` starts them with no Supabase and no internet, on a SQLite file of its own
- `npm run build` then `npm start` run the app the way Render runs it
- `npm test` runs all the tests and fails if any test fails
- `npm run seed` resets the database to the sample data

`docs/STATUS.md` says how to run the app. `README.md` is the course's own guide, so leave it as it is.

Testing will cover:

1. Unit tests for the frontend, using Vitest
2. Unit tests for the backend, using pytest
3. End-to-end tests of the whole app in a browser, in `e2e/`, using Playwright Test (`@playwright/test`) with the installed Google Chrome. They start the app themselves, so `npm test` needs nothing else running.

The tests use SQLite databases of their own and a stand-in for Supabase Auth, so running them never reaches Supabase or changes the team's data.
