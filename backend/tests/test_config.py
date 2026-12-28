from app.config import Settings


def test_settings_use_de_env_prefix_and_local_defaults(monkeypatch, tmp_path):
    monkeypatch.setenv("DE_DB_PATH", str(tmp_path / "x.db"))
    settings = Settings(_env_file=None)
    assert settings.db_path == tmp_path / "x.db"
    assert settings.cors_origin == "http://localhost:5180"
    assert settings.pyspark_timeout_s == 120.0
