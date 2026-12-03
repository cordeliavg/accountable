"""`npm run seed`: replaces all data with the sample data, after the user types yes (R4).

`--yes` skips the question, for tests.
"""

import argparse
import sys

from accountable.config import get_settings
from accountable.db import make_engine
from accountable.migrate import upgrade
from accountable.seed.load import load_sample_data


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="npm run seed", description="Reset the database to the sample data.")
    parser.add_argument("--yes", action="store_true", help="don't ask first")
    args = parser.parse_args(argv)

    db_path = get_settings().db_path
    print(f"This replaces every organization, contact, deal and activity in {db_path} with the sample data.")
    if not args.yes:
        try:
            answer = input("Type yes to continue: ")
        except EOFError:
            answer = ""
        if answer.strip().lower() != "yes":
            print("Nothing changed.")
            return 0

    engine = make_engine(db_path)
    upgrade(engine)
    with engine.begin() as conn:
        counts = load_sample_data(conn)
    engine.dispose()
    print(
        f"Done: {counts['organizations']} organizations, {counts['contacts']} contacts, "
        f"{counts['deals']} deals and {counts['activities']} activities."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
