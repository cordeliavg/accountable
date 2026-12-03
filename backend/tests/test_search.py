"""R7, Risk 15: searching ignores case and accents."""

from accountable.search import fold, search_text


def test_fold_removes_case_and_accents():
    assert fold("México") == "mexico"
    assert fold("Álvaro  NÚÑEZ") == "alvaro nunez"
    assert fold(None) == ""


def test_search_text_joins_the_fields():
    assert search_text("Café Olé", None, "Retail") == "cafe ole retail"


# Through the API

from test_api import make_contact, make_deal, make_org  # noqa: E402


def found(client, path, q):
    return [r["name"] for r in client.get(path, params={"q": q}).json()["items"]]


def test_mexico_finds_mexico_everywhere(client):
    org = make_org(client, "Casa Solana México", industry="Hospitality")
    person = make_contact(client, "Lucía Herrera", organization_id=org["id"])
    other = make_org(client, "Elsewhere")
    make_contact(client, "Someone else", organization_id=other["id"])
    make_deal(client, "Booking site", organization_id=org["id"], main_contact_id=person["id"])
    make_deal(client, "Other deal", organization_id=other["id"])
    assert found(client, "/api/organizations", "mexico") == ["Casa Solana México"]
    assert found(client, "/api/organizations", "MÉXICO") == ["Casa Solana México"]
    assert found(client, "/api/contacts", "mexico") == ["Lucía Herrera"]  # through its organization
    assert found(client, "/api/deals", "mexico") == ["Booking site"]  # through its organization
    assert found(client, "/api/deals", "lucia") == ["Booking site"]  # through its main contact
    assert found(client, "/api/contacts", "lucia herrera") == ["Lucía Herrera"]
    assert found(client, "/api/organizations", "hospitality") == ["Casa Solana México"]


def test_renaming_an_organization_changes_what_finds_its_deals(client):
    org = make_org(client, "Old Name")
    make_deal(client, "Rollout", organization_id=org["id"])
    assert found(client, "/api/deals", "old name") == ["Rollout"]
    client.patch(f"/api/organizations/{org['id']}", json={"name": "Nueva Compañía"})
    assert found(client, "/api/deals", "old name") == []
    assert found(client, "/api/deals", "compania") == ["Rollout"]


def test_search_treats_wildcards_as_text(client):
    make_org(client, "100% Organic")
    make_org(client, "Plain")
    assert found(client, "/api/organizations", "100%") == ["100% Organic"]
    assert found(client, "/api/organizations", "%") == ["100% Organic"]
    assert found(client, "/api/organizations", "_") == []


def test_search_matches_the_stage_and_status_columns(client):
    """R7: the search matches any text column, including Stage on Deals and Status on Contacts."""
    org = make_org(client, "Acme")
    make_deal(client, "Rollout", organization_id=org["id"], stage="won")
    make_deal(client, "Pilot", organization_id=org["id"], stage="negotiation")
    make_contact(client, "Ana Lopez", status="customer")
    make_contact(client, "Ben Ortiz", status="lead")
    assert found(client, "/api/deals", "won") == ["Rollout"]
    assert found(client, "/api/deals", "NEGOTIATION") == ["Pilot"]
    assert found(client, "/api/deals", "acme won") == ["Rollout"]  # every word, across columns
    assert found(client, "/api/contacts", "customer") == ["Ana Lopez"]
    assert found(client, "/api/contacts", "lead") == ["Ben Ortiz"]
