"""The English sample data (spec section 7). Every company and person is made up.

Dates are relative to the day of seeding, so the data looks current whenever it is
loaded, and late deals and overdue follow-ups stay late and overdue:

- open deals and activities use offsets in days from today;
- won and lost deals use "months ago" plus a day of that month (clamped to today in
  this month), because plain day offsets can skip a calendar month, and every one of
  the last 12 months must have won and lost deals.

What it guarantees (checked by test_seed.py): 3 late deals, 5 overdue follow-ups,
6 due in the next two weeks, won and lost deals in each of the last 12 months, and a
stage history for every deal.
"""

from calendar import monthrange
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta

# (key, name, industry, website)
ORGANIZATIONS = [
    ("bluefin", "Bluefin Freight", "Logistics", "bluefinfreight.example"),
    ("oakridge", "Oakridge Schools", "Education", "oakridgeschools.example"),
    ("sundial", "Sundial Analytics", "Software", "sundialanalytics.example"),
    ("copperline", "Copperline Foods", "Retail", "copperlinefoods.example"),
    ("brightwater", "Brightwater Clinics", "Healthcare", "brightwaterclinics.example"),
    ("alder", "Alder & Finch Advisory", "Professional services", "alderfinch.example"),
    ("halden", "Halden Logistics", "Logistics", "haldenlogistics.example"),
    ("marlow", "Marlow Dental Group", "Healthcare", "marlowdental.example"),
    ("ferrous", "Ferrous Works", "Manufacturing", "ferrousworks.example"),
    ("pinecrest", "Pinecrest Hotels", "Hospitality", "pinecresthotels.example"),
    ("northgate", "Northgate Outfitters", "Retail", "northgateoutfitters.example"),
    ("tidewell", "Tidewell Software", "Software", "tidewell.example"),
    ("kestrel", "Kestrel Components", "Manufacturing", "kestrelcomponents.example"),
    ("larkspur", "Larkspur Academy", "Education", "larkspuracademy.example"),
    ("granite", "Granite & Vale Legal", "Professional services", "granitevale.example"),
    ("solana", "Casa Solana México", "Hospitality", "casasolana.example"),
]

ORG_NOTES = {
    "halden": "Two depots. Renewal talks start each autumn.",
    "pinecrest": "Six hotels; decisions go through the general managers' meeting.",
    "solana": "Boutique hotels in Oaxaca and Mérida.",
    "ferrous": "Plant runs three shifts; visits only on Tuesdays.",
}

# (key, name, organization key or None, job title, status)
CONTACTS = [
    ("rosa", "Rosa Iglesias", "bluefin", "Operations Director", "customer"),
    ("jamal", "Jamal Reid", "bluefin", "Fleet Manager", "lead"),
    ("tariq", "Tariq Haddad", "bluefin", "Customs Specialist", "qualified"),
    ("owen", "Owen Carter", "oakridge", "IT Director", "lead"),
    ("grace", "Grace Nwosu", "oakridge", "Business Manager", "customer"),
    ("helen", "Helen Brandt", "oakridge", "Principal", "lead"),
    ("leah", "Leah Park", "sundial", "Head of Data", "customer"),
    ("victor", "Victor Hale", "sundial", "CTO", "qualified"),
    ("chloe", "Chloe Dubois", "sundial", "Data Engineer", "lead"),
    ("sam", "Sam Okafor", "copperline", "Supply Chain Lead", "lead"),
    ("nadia", "Nadia Petrov", "copperline", "Procurement Manager", "customer"),
    ("luis", "Luis Ferreira", "copperline", "Store Operations Manager", "qualified"),
    ("priya", "Priya Raman", "brightwater", "Chief Medical Officer", "qualified"),
    ("ethan", "Ethan Moss", "brightwater", "IT Manager", "lead"),
    ("lena", "Lena Hoffmann", "brightwater", "Practice Administrator", "lead"),
    ("clara", "Clara Finch", "alder", "Managing Partner", "customer"),
    ("jonah", "Jonah Alder", "alder", "Partner", "qualified"),
    ("marcus", "Marcus Lee", "halden", "Logistics Director", "customer"),
    ("ines", "Inés Vidal", "halden", "Planning Lead", "lead"),
    ("dana", "Dana Whitfield", "marlow", "Practice Manager", "customer"),
    ("kofi", "Kofi Mensah", "marlow", "Finance Lead", "qualified"),
    ("tom", "Tom Becker", "ferrous", "Plant Manager", "customer"),
    ("aisha", "Aisha Karim", "ferrous", "Maintenance Lead", "qualified"),
    ("greg", "Greg Novak", "ferrous", "Purchasing Manager", "lead"),
    ("ana", "Ana Duarte", "pinecrest", "Guest Experience Director", "qualified"),
    ("will", "Will Thornton", "pinecrest", "General Manager", "customer"),
    ("marco", "Marco Rossi", "pinecrest", "Revenue Manager", "lead"),
    ("maya", "Maya Collins", "northgate", "E-commerce Lead", "qualified"),
    ("ravi", "Ravi Shah", "northgate", "Store Systems Manager", "customer"),
    ("jade", "Jade Morgan", "northgate", "Buyer", "lead"),
    ("erin", "Erin Walsh", "tidewell", "VP Engineering", "lead"),
    ("noah", "Noah Fischer", "tidewell", "Product Manager", "lead"),
    ("isaac", "Isaac Brooks", "tidewell", "CFO", "lead"),
    ("hugo", "Hugo Lindqvist", "kestrel", "Operations Manager", "lead"),
    ("beth", "Beth Carver", "kestrel", "Quality Lead", "customer"),
    ("ruth", "Ruth Ellison", "kestrel", "Plant Director", "lead"),
    ("olivia", "Olivia Grant", "larkspur", "Head of School", "customer"),
    ("daniel", "Daniel Kim", "larkspur", "IT Coordinator", "lead"),
    ("sofia", "Sofia Marchetti", "granite", "Office Manager", "customer"),
    ("peter", "Peter Vale", "granite", "Senior Partner", "qualified"),
    ("alvaro", "Álvaro Méndez", "solana", "Director General", "customer"),
    ("lucia", "Lucía Herrera", "solana", "Revenue Manager", "qualified"),
    ("frank", "Frank Osei", None, "Independent consultant", "lead"),
    ("mei", "Mei Tanaka", None, "Freelance designer", "lead"),
    ("zoe", "Zoe Adler", None, "Event planner", "lead"),
]


@dataclass(frozen=True)
class OpenDeal:
    name: str
    org: str
    contact: str | None
    stage: str
    dollars: int
    created_days_ago: int
    close_in_days: int  # negative: the expected date has passed (a late deal)
    start: str = "new"


@dataclass(frozen=True)
class ClosedDeal:
    name: str
    org: str
    contact: str | None
    stage: str  # won or lost
    dollars: int
    months_ago: int
    day: int
    from_stage: str = "negotiation"  # the last open stage before closing
    start: str = "new"
    length_days: int = 60  # from creation to close


OPEN_DEALS = [
    OpenDeal("Fleet tracking pilot", "bluefin", "rosa", "new", 24_000, 20, 58),
    OpenDeal("Campus Wi-Fi refresh", "oakridge", "owen", "new", 42_000, 12, 72),
    OpenDeal("Data warehouse audit", "sundial", "chloe", "new", 12_000, 30, 44),
    OpenDeal("Kitchen inventory system", "copperline", "sam", "new", 31_500, 8, 91),
    OpenDeal("Patient portal phase 1", "brightwater", "ethan", "new", 38_000, 15, 86),
    OpenDeal("Cold chain sensors", "halden", "ines", "new", 21_000, 5, 106),
    OpenDeal("Front desk tablets", "pinecrest", None, "new", 8_000, 3, 37),
    OpenDeal("Clinic scheduling", "marlow", "dana", "qualified", 18_500, 60, -2),
    OpenDeal("Route planning, year 2", "halden", "marcus", "qualified", 46_000, 40, 38),
    OpenDeal("Machine uptime dashboard", "ferrous", "aisha", "qualified", 52_000, 35, 64),
    OpenDeal("Supplier portal", "copperline", "nadia", "qualified", 33_000, 50, 50, start="qualified"),
    OpenDeal("Learning platform pilot", "larkspur", "daniel", "qualified", 27_000, 28, 59),
    OpenDeal("Storefront analytics", "northgate", "maya", "qualified", 15_000, 22, 79),
    OpenDeal("Warehouse racking upgrade", "ferrous", "tom", "proposal", 58_000, 95, -12),
    OpenDeal("Telehealth rollout", "brightwater", "priya", "proposal", 74_000, 80, 20),
    OpenDeal("Loyalty program build", "pinecrest", "will", "proposal", 61_000, 70, 43, start="qualified"),
    OpenDeal("Customs paperwork module", "bluefin", "tariq", "proposal", 43_000, 55, 28, start="proposal"),
    OpenDeal("Brand refresh retainer", "alder", "jonah", "proposal", 32_000, 45, 35),
    OpenDeal("Booking site redesign", "solana", "lucia", "proposal", 28_500, 38, 52),
    OpenDeal("Guest app rollout", "pinecrest", "ana", "negotiation", 66_000, 110, -4),
    OpenDeal("Multi-site licence", "marlow", "kofi", "negotiation", 48_000, 100, 9),
    OpenDeal("Analytics enterprise tier", "sundial", "victor", "negotiation", 59_000, 90, 17),
    OpenDeal("Food safety audit tool", "copperline", "luis", "negotiation", 24_000, 75, 7, start="qualified"),
    OpenDeal("Case management system", "granite", "peter", "negotiation", 87_000, 120, 30),
]

CLOSED_DEALS = [
    ClosedDeal("Route planning licence", "halden", "marcus", "won", 36_400, 0, 1, length_days=75),
    ClosedDeal("Student records migration", "oakridge", "grace", "won", 18_400, 1, 26, length_days=50),
    ClosedDeal("Production line sensors", "ferrous", "tom", "won", 64_000, 1, 19, length_days=90),
    ClosedDeal("Booking engine", "pinecrest", "will", "won", 41_000, 1, 12, start="qualified"),
    ClosedDeal("Payroll integration", "tidewell", None, "won", 22_000, 2, 21, length_days=45),
    ClosedDeal("Quality tracking system", "kestrel", "beth", "won", 54_000, 2, 6, length_days=80),
    ClosedDeal("Dental records cloud", "marlow", "dana", "won", 29_500, 3, 17, start="proposal", length_days=40),
    ClosedDeal("Depot routing add-on", "halden", "marcus", "won", 19_000, 3, 2, length_days=35),
    ClosedDeal("Data platform onboarding", "sundial", "leah", "won", 47_000, 4, 9, length_days=70),
    ClosedDeal("Point of sale upgrade", "northgate", "ravi", "won", 38_000, 5, 23),
    ClosedDeal("Client portal", "granite", "sofia", "won", 16_000, 6, 14, length_days=55),
    ClosedDeal("Inventory forecasting", "copperline", "nadia", "won", 52_500, 7, 4, length_days=95),
    ClosedDeal("Smart classroom kits", "larkspur", "olivia", "won", 31_000, 8, 18),
    ClosedDeal("Reservation system", "solana", "alvaro", "won", 44_500, 9, 11, length_days=85),
    ClosedDeal("Shipment tracking", "bluefin", "rosa", "won", 27_000, 10, 25),
    ClosedDeal("Practice analytics", "alder", "clara", "won", 12_500, 11, 8, start="qualified", length_days=40),
    ClosedDeal("POS replacement", "copperline", "luis", "lost", 29_000, 0, 1, from_stage="proposal"),
    ClosedDeal("Dental imaging archive", "marlow", "kofi", "lost", 22_500, 1, 30, from_stage="negotiation"),
    ClosedDeal("Freight marketplace", "bluefin", "jamal", "lost", 35_000, 2, 8, from_stage="qualified"),
    ClosedDeal("Hotel energy audit", "pinecrest", "marco", "lost", 12_000, 3, 15, from_stage="new", length_days=20),
    ClosedDeal("ERP connector", "kestrel", "hugo", "lost", 41_000, 4, 20, from_stage="proposal"),
    ClosedDeal("Parent app", "oakridge", "helen", "lost", 9_000, 5, 3, from_stage="qualified", length_days=30),
    ClosedDeal("Compliance training", "granite", None, "lost", 14_000, 6, 27, from_stage="new", length_days=25),
    ClosedDeal("Warehouse robotics study", "halden", "ines", "lost", 65_000, 7, 12, from_stage="negotiation"),
    ClosedDeal("Lab results portal", "brightwater", "lena", "lost", 26_000, 8, 5, from_stage="proposal"),
    ClosedDeal("Mobile ordering app", "northgate", "jade", "lost", 33_000, 9, 19, from_stage="qualified"),
    ClosedDeal("Developer seats expansion", "tidewell", "erin", "lost", 18_000, 10, 9, from_stage="negotiation"),
    ClosedDeal("Audit document vault", "alder", "jonah", "lost", 11_000, 11, 22, from_stage="proposal"),
]

# Two notes, calls or emails on every deal: (kind, text). {deal} and {first} are filled in.
DEAL_ACTIVITY_TEMPLATES = [
    [("call", "Discovery call about {deal}"), ("email", "Sent the overview for {deal}")],
    [("email", "Shared pricing options for {deal}"), ("note", "{first} wants a phased rollout")],
    [("call", "Walked {first} through the demo"), ("note", "Budget for {deal} is approved in principle")],
    [("note", "{first} asked for two references"), ("call", "Call about timelines for {deal}")],
    [("email", "Sent the draft statement of work"), ("call", "Checked the open questions with {first}")],
]

# Deal activities kept off the contact's timeline (the box unticked): deal names.
OFF_CONTACT_TIMELINE = {"Telehealth rollout", "Case management system", "Booking engine", "Freight marketplace"}

CONTACT_ACTIVITY_TEMPLATES = [
    ("call", "Intro call with {first}"),
    ("email", "Sent {first} our product overview"),
    ("note", "Met {first} at the regional trade show"),
    ("note", "{first} prefers email to calls"),
    ("call", "Catch-up call with {first}"),
]

# Follow-ups: (kind, text, deal name or None, contact key or None, occurred days ago,
#              follow-up in days (negative: overdue), done)
FOLLOW_UPS = [
    ("call", "Call Dana Whitfield about renewal terms", "Clinic scheduling", None, 12, -5, False),
    ("email", "Send revised proposal", "Warehouse racking upgrade", None, 9, -2, False),
    ("call", "Chase the signed order form", "Guest app rollout", None, 6, -1, False),
    ("email", "Answer the security questionnaire", "Analytics enterprise tier", None, 10, -3, False),
    ("note", "Check in after the trade show", None, "frank", 15, -8, False),
    ("call", "Demo for the IT team", "Campus Wi-Fi refresh", None, 2, 1, False),
    ("call", "Check budget sign-off with Priya Raman", "Telehealth rollout", None, 3, 2, False),
    ("email", "Email the contract draft", "Multi-site licence", None, 1, 6, False),
    ("email", "Send pricing for year 2", "Route planning, year 2", None, 2, 4, False),
    ("note", "Book a site visit", "Machine uptime dashboard", None, 4, 9, False),
    ("call", "Follow up on the reference call", "Case management system", None, 5, 13, False),
    ("email", "Send case studies", "Brand refresh retainer", None, 30, -20, True),
    ("call", "Confirm the workshop date", "Loyalty program build", None, 25, -15, True),
    ("email", "Introduce our finance team", None, "kofi", 18, -10, True),
    ("email", "Send the onboarding checklist", "Route planning licence", None, 8, -3, True),
    ("call", "Quarterly check-in", None, "grace", 14, -6, True),
    ("note", "Return the signed NDA", "Storefront analytics", None, 10, -4, True),
]

OPEN_ORDER = ("new", "qualified", "proposal", "negotiation")


def closed_date(today: date, months_ago: int, day: int) -> date:
    index = today.year * 12 + today.month - 1 - months_ago
    year, month = index // 12, index % 12 + 1
    day = min(day, monthrange(year, month)[1])
    result = date(year, month, day)
    return min(result, today)


def stage_path(start: str, last_open: str) -> list[str]:
    """The open stages a deal moved through, from where it was created."""
    return list(OPEN_ORDER[OPEN_ORDER.index(start) : OPEN_ORDER.index(last_open) + 1])


def at(day: date, hour: int, now: datetime) -> datetime:
    """A time on `day`, never later than now (a little before it, if it would be)."""
    moment = datetime.combine(day, time(hour, 0))
    return min(moment, now - timedelta(minutes=30))
