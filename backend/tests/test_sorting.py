"""R7, Risk 7: names sort ignoring case and accents."""

from test_api import make_contact, make_deal, make_org


def names(client, path, **params):
    return [r["name"] for r in client.get(path, params={"page_size": 100, **params}).json()["items"]]


def test_names_sort_ignoring_case_and_accents(client):
    for name in ("Zulu", "beta", "Álvaro", "alpha", "Ómega"):
        make_org(client, name)
    assert names(client, "/api/organizations") == ["alpha", "Álvaro", "beta", "Ómega", "Zulu"]
    assert names(client, "/api/organizations", order="desc") == ["Zulu", "Ómega", "beta", "Álvaro", "alpha"]


def test_contacts_and_deals_sort_by_organization(client):
    zulu = make_org(client, "Zulu")
    alvaro = make_org(client, "Álvaro")
    beta = make_org(client, "beta")
    make_contact(client, "C1", organization_id=zulu["id"])
    make_contact(client, "C2", organization_id=alvaro["id"])
    make_contact(client, "C3", organization_id=beta["id"])
    make_deal(client, "D1", organization_id=beta["id"])
    make_deal(client, "D2", organization_id=zulu["id"])
    make_deal(client, "D3", organization_id=alvaro["id"])
    assert names(client, "/api/contacts", sort="organization") == ["C2", "C3", "C1"]
    assert names(client, "/api/contacts", sort="organization", order="desc") == ["C1", "C3", "C2"]
    assert names(client, "/api/deals", sort="organization") == ["D3", "D1", "D2"]
    assert names(client, "/api/deals", sort="organization", order="desc") == ["D2", "D1", "D3"]


def test_deals_sort_by_stage_in_stage_order(client):
    org = make_org(client)
    for stage in ("lost", "new", "won", "proposal"):
        make_deal(client, stage, organization_id=org["id"], stage=stage)
    assert names(client, "/api/deals", sort="stage") == ["new", "proposal", "won", "lost"]
