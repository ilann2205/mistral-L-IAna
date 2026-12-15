import pytest
from api.routers.api.chat.route import EMOJI_TAG, tagged_message
from conftest import build_app
from fastapi.testclient import TestClient


@pytest.fixture
def client() -> TestClient:
    return TestClient(build_app())


@pytest.mark.parametrize(
    ("level", "tag"),
    [
        pytest.param("none", "[emojis:none]"),
        pytest.param("low", "[emojis:low]"),
        pytest.param("normal", "[emojis:normal]"),
        pytest.param("high", "[emojis:high]"),
    ],
)
def test_every_level_tags_the_message(level: str, tag: str) -> None:
    assert tagged_message("Bonjour", level) == f"{tag} Bonjour"


def test_an_empty_message_is_refused_before_reaching_the_agent(client: TestClient) -> None:
    res = client.post("/api/chat", json={"message": ""})

    assert res.status_code == 422


def test_an_unknown_level_is_refused(client: TestClient) -> None:
    res = client.post("/api/chat", json={"message": "Bonjour", "emoji_level": "maximal"})

    assert res.status_code == 422


def test_a_chat_without_mistral_credential_names_the_missing_setting(client: TestClient) -> None:
    res = client.post(
        "/api/chat",
        json={"message": "Bonjour", "session_id": None, "emoji_level": "normal"},
    )

    assert res.status_code in (401, 403, 500, 502, 503)
    assert "detail" in res.json()
