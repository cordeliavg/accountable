"""R53, R55: the settings, what's missing, and test mode refusing anything but SQLite."""

import pytest
from conftest import SUPABASE_URL

from accountable.config import ROOT, Settings, SettingsError, get_settings, sqlite_path
from accountable.db import postgres_driver_url
from accountable.serve import listen_host

POOLER = "postgresql://postgres.abcdefghij:pw@aws-0-us-east-1.pooler.supabase.com:5432/postgres"


@pytest.fixture
def env(monkeypatch):
    for name in ("ACCOUNTABLE_TEST", "ACCOUNTABLE_API_PORT", "PORT", "RENDER_EXTERNAL_HOSTNAME", "RENDER"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("DATABASE_URL", POOLER)
    monkeypatch.setenv("SUPABASE_URL", "https://abcdefghij.supabase.co/")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test")
    return monkeypatch


@pytest.mark.parametrize("name", ["DATABASE_URL", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY"])
def test_each_missing_setting_is_named(env, name):
    env.setenv(name, "  ")
    with pytest.raises(SettingsError, match=f"^Accountable needs {name} in .env. See .env.example.$"):
        get_settings()


def test_the_settings_are_read(env):
    settings = get_settings()
    assert settings.database_url == POOLER
    assert settings.supabase_url == "https://abcdefghij.supabase.co"
    assert settings.project_ref == "abcdefghij"
    assert (settings.api_port, settings.test_mode, settings.render_host, settings.is_sqlite) == (
        8000,
        False,
        None,
        False,
    )


def test_render_gives_the_port_and_the_host_name(env):
    env.setenv("PORT", "10000")
    env.setenv("RENDER_EXTERNAL_HOSTNAME", "accountable.onrender.com")
    settings = get_settings()
    assert (settings.api_port, settings.render_host) == (10000, "accountable.onrender.com")


def test_it_listens_on_every_address_only_on_render(env):
    assert listen_host() == "127.0.0.1"
    env.setenv("RENDER", "true")
    assert listen_host() == "0.0.0.0"


def test_test_mode_refuses_a_database_that_isnt_sqlite(env):
    env.setenv("ACCOUNTABLE_TEST", "1")
    with pytest.raises(SettingsError, match="only runs on a SQLite DATABASE_URL"):
        get_settings()
    with pytest.raises(SettingsError):
        Settings(database_url=POOLER, supabase_url=SUPABASE_URL, supabase_publishable_key="k", test_mode=True)


def test_test_mode_runs_on_sqlite(env, tmp_path):
    env.setenv("ACCOUNTABLE_TEST", "1")
    env.setenv("DATABASE_URL", f"sqlite:///{tmp_path}/a.db")
    assert get_settings().test_mode is True


def test_supabases_address_gets_the_psycopg_driver():
    assert postgres_driver_url(POOLER).startswith("postgresql+psycopg://postgres.abcdefghij:")
    assert postgres_driver_url("postgres://u@h/db") == "postgresql+psycopg://u@h/db"


def test_a_relative_sqlite_path_is_taken_from_the_project_folder(tmp_path):
    assert sqlite_path("sqlite:///data/offline.db") == ROOT / "data" / "offline.db"
    assert sqlite_path(f"sqlite:///{tmp_path}/a.db") == tmp_path / "a.db"


FAKE_KEY = "sk-or-v1-fake-key-for-the-tests"


def test_the_openrouter_settings_are_read_with_the_default_model(env):
    env.setenv("OPENROUTER_API_KEY", f" {FAKE_KEY} ")
    settings = get_settings()
    assert (settings.openrouter_api_key, settings.openrouter_model) == (FAKE_KEY, "openrouter/free")
    env.setenv("OPENROUTER_MODEL", "anthropic/claude-haiku")
    assert get_settings().openrouter_model == "anthropic/claude-haiku"


def test_a_missing_openrouter_key_doesnt_stop_the_app(env):
    env.delenv("OPENROUTER_API_KEY", raising=False)
    env.delenv("OPENROUTER_MODEL", raising=False)
    settings = get_settings()
    assert (settings.openrouter_api_key, settings.openrouter_model) == (None, "openrouter/free")


def test_test_mode_leaves_the_environments_key_and_model_out(env, tmp_path):
    env.setenv("ACCOUNTABLE_TEST", "1")
    env.setenv("DATABASE_URL", f"sqlite:///{tmp_path}/a.db")
    env.setenv("OPENROUTER_API_KEY", FAKE_KEY)
    env.setenv("OPENROUTER_MODEL", "anthropic/claude-haiku")
    settings = get_settings()
    assert (settings.openrouter_api_key, settings.openrouter_model) == (None, "openrouter/free")


def test_the_key_is_never_in_the_settings_repr(env):
    env.setenv("OPENROUTER_API_KEY", FAKE_KEY)
    assert FAKE_KEY not in repr(get_settings())
