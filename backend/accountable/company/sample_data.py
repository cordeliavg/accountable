"""The made-up company whose settings a new database starts with (B12, here R79).

Its email uses the reserved .example domain and its phone number is in the 555-0100
to 555-0199 range kept for fiction, so nothing points at a real company (M5).

Copied from the course, less its opening balance, which comes with the books, and with no
one as having saved it: this app's sample data is put down to nobody (R49).
"""

from datetime import datetime
from pathlib import Path

from sqlalchemy import Connection, delete, insert, update

from accountable import who
from accountable.company import logo
from accountable.company.tables import company_logo, company_settings

SAMPLE_COMPANY = {
    "company_name": "Plainsong Systems",
    "address": "48 Orchard Row, Suite 210\nBrooklyn, NY 11201",
    "email": "accounts@plainsong.example",
    "phone": "(718) 555-0142",
    "tax_label": "Sales tax",
    "tax_rate": 8875,
    "payment_terms_days": 30,
    "quote_prefix": "QT-",
    "invoice_prefix": "INV-",
    "invoice_design": "banner",
    "accent_color": "#0E6B6B",
}

# A made-up logo for the made-up company, drawn once and kept with the sample data.
SAMPLE_LOGO = Path(__file__).with_name("sample-logo.png")


def fill(conn: Connection, now: datetime) -> None:
    """Writes the sample company and its logo over the settings, saved by nobody (R49, R79).

    Only a new database and the tests' reset call it, never npm run seed, so the team's
    database never gets the made-up company.
    """
    conn.execute(
        update(company_settings).where(company_settings.c.id == 1).values(**SAMPLE_COMPANY, **who.changed(None, now))
    )
    image = SAMPLE_LOGO.read_bytes()
    checked = logo.check(image)
    conn.execute(delete(company_logo))
    conn.execute(
        insert(company_logo).values(
            id=1,
            image=image,
            media_type=checked.media_type,
            width=checked.width,
            height=checked.height,
            created_at=now,
            updated_at=now,
        )
    )
