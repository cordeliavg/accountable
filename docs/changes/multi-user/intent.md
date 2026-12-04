# Intent: sign-in, search and a user menu

## Problem

Accountable runs on one computer for one person. A team can't share it, nobody signs in, and there's no quick way to find a record.

## Proposed outcome

A small team shares one Accountable on the web. Everyone signs in and works on the same organizations, contacts and deals, and each record shows who added it. A search box in the top bar finds any organization, contact or deal. A menu under your initials holds the theme, light, dark or system, and signing out.

## Constraints

- The data lives in Postgres on Supabase, still through SQLAlchemy Core. The tests keep their own SQLite databases.
- Sign-in uses Supabase Auth with an email and password. The browser holds only the publishable key. The backend checks the token on every request and takes the user from it, never from the request.
- There's no sign-up page. People are added in Supabase's dashboard.
- The settings live in .env as DATABASE_URL, SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY.
- Each organization, contact, deal and activity records who added it and who last changed it. Records show both: "Added by Ana · Last changed by Luis".
- A person is shown by the display name in their Supabase metadata, or their email when there's none, and their initials come from the same. Records from the sample data show "Sample data".
- The theme and the dashboard range belong to each person, saved in the database under their user, so they follow them to any browser. A new user starts on System and Last 6 months. The browser still keeps a copy of the theme, so a page opens with no flash.
- npm run dev and Render share the one Supabase project. npm run seed against Supabase asks for the project's name to be typed instead of yes. Each migration works with the code from before it and after it, since a branch run with npm run dev migrates the database that Render's older code is still using.
- The end-to-end tests and ui-check sign in without anyone's real password and never touch Supabase. CI needs no secrets.
- Search ignores case and works the same on SQLite and Postgres.
- The theme moves from the dark mode button into the menu. System follows the device's setting.
- Accountable now needs an internet connection, for Supabase. The tests still run without one.
- The app deploys to Render's free plan as one web service: FastAPI serves the built frontend and the API, migrations run when it starts, and it answers at its onrender.com address. A render.yaml describes it, with the Supabase settings entered in Render, not written in the file.
- Every unit test, old and new, runs in under a second on this computer, because CI runs on a much slower machine.
- No new dependencies unless the plan makes the case for one.

## Not in this change

- Roles and permissions: everyone can do everything.
- Moving the data in the local SQLite file to Supabase. Supabase starts with the sample data.
- Signing in with Google, magic links or a password reset.

## Success criteria

1. npm run check passes and never touches Supabase, with or without the settings in .env.
2. Signed out, every page shows the sign-in screen and every API route refuses. Signed in, everything works as before.
3. Every record and activity shows who added it, and every record who last changed it.
4. Search finds an organization, a contact and a deal by part of a name, in any case.
5. The menu's theme choice and the dashboard range are remembered for each person, one person's choice never changes another's, and System follows the device's setting.
6. The built app runs on this computer the way Render runs it, signed in against Supabase.
