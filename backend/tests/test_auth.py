import pytest

from asha.auth import current_user
from asha.main import app


@pytest.mark.parametrize(
    ("claims", "status"),
    [
        ({"uid": "worker-a", "firebase": {"sign_in_provider": "phone"}}, 200),
        ({"uid": "unprovisioned", "firebase": {"sign_in_provider": "phone"}}, 403),
        ({"uid": "worker-a", "firebase": {"sign_in_provider": "password"}}, 403),
    ],
)
def test_real_auth_dependency_requires_phone_and_provisioning(context, monkeypatch, claims, status):
    client, _, _ = context
    app.dependency_overrides.pop(current_user)
    monkeypatch.setattr("asha.auth.firebase_app", lambda: None)

    def verify(token, app, check_revoked):
        assert token == "test-token"
        assert check_revoked is True
        return claims

    monkeypatch.setattr("asha.auth.auth.verify_id_token", verify)
    assert client.get("/me", headers={"Authorization": "Bearer test-token"}).status_code == status


def test_invalid_or_missing_token_is_rejected(context, monkeypatch):
    client, _, _ = context
    app.dependency_overrides.pop(current_user)
    monkeypatch.setattr("asha.auth.firebase_app", lambda: None)

    def verify(*args, **kwargs):
        raise ValueError("Invalid token")

    monkeypatch.setattr("asha.auth.auth.verify_id_token", verify)
    assert client.get("/me", headers={"Authorization": "Bearer invalid"}).status_code == 401
    assert client.get("/me").status_code in {401, 403}
