"""`npm run seed`: replaces every organization, contact, deal, activity, product, quote, invoice,
payment and bill, and the books, with the sample data, for everyone using that database, after a confirmation (R4).

On Supabase the confirmation is the project's ref, typed out, since it replaces the team's
data. On a SQLite file it's `yes`. `--yes` skips the question, for the tests, and works
only on SQLite. People and their settings are kept, and so are the company settings, the
business's own details (R79).
"""

import argparse
import sys

from accountable import clock
from accountable.config import Settings, SettingsError, get_settings, sqlite_path
from accountable.db import make_engine, write_transaction
from accountable.migrate import upgrade
from accountable.seed.load import load_sample_data


def database_name(settings: Settings) -> str:
    if settings.is_sqlite:
        return str(sqlite_path(settings.database_url))
    return f"the Supabase project {settings.project_ref}"


def confirmation_word(settings: Settings) -> str:
    return "yes" if settings.is_sqlite else settings.project_ref


def confirmed(settings: Settings) -> bool:
    word = confirmation_word(settings)
    prompt = "Type yes to continue: " if word == "yes" else f"Type the project's ref, {word}, to continue: "
    try:
        answer = input(prompt)
    except EOFError:
        answer = ""
    return answer.strip().lower() == word.lower()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="npm run seed", description="Reset the database to the sample data.")
    parser.add_argument("--yes", action="store_true", help="don't ask first (SQLite only)")
    args = parser.parse_args(argv)

    try:
        settings = get_settings()
    except SettingsError as error:
        print(error, file=sys.stderr)
        return 1
    if args.yes and not settings.is_sqlite:
        print("--yes works only on a SQLite database. Run npm run seed and type the project's ref.", file=sys.stderr)
        return 2

    print(
        "This replaces every organization, contact, deal, activity, product, quote, invoice, payment and bill, "
        f"and the books, in {database_name(settings)} with the sample data, for everyone using it. "
        "People, their settings and the company settings are kept."
    )
    if not args.yes and not confirmed(settings):
        print("Nothing changed.")
        return 0

    engine = make_engine(settings.database_url)
    upgrade(engine)
    # The sample data's dates count from today, here the computer's own.
    with write_transaction(engine) as conn, clock.zone(clock.computer_zone()):
        counts = load_sample_data(conn)
    engine.dispose()
    print(
        f"Done: {counts['organizations']} organizations, {counts['contacts']} contacts, {counts['deals']} deals, "
        f"{counts['activities']} activities, {counts['products']} products, {counts['quotes']} quotes, "
        f"{counts['invoices']} invoices, {counts['payments']} payments and {counts['bills']} bills."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
