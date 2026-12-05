"""Sözleşme testleri: `TEPSI_DEMO_MODEL=1 pytest backend-contract` (pytest + httpx gerekir)."""
import io
import os

os.environ["TEPSI_DEMO_MODEL"] = "1"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from PIL import Image  # noqa: E402
from pydantic import ValidationError  # noqa: E402

import fastapi_stub as stub  # noqa: E402


def jpeg_bytes() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (64, 48), (120, 80, 40)).save(buf, "JPEG")
    return buf.getvalue()


@pytest.fixture()
def client():
    with TestClient(stub.app) as c:
        yield c


def test_health(client):
    r = client.get("/v1/health")
    assert r.status_code == 200
    assert r.json()["modelLoaded"] is True and r.json()["schemaVersion"] == "1.0.0"


def test_model_info(client):
    j = client.get("/v1/model-info").json()
    assert j["supportedCategories"] == stub.SUPPORTED_CATEGORIES
    assert j["recommendedThresholds"]["categoryMin"] == 0.65


def test_analyze_tray_demo(client):
    r = client.post("/v1/analyze-tray", files={"image": ("t.jpg", jpeg_bytes(), "image/jpeg")})
    assert r.status_code == 200
    j = r.json()
    assert j["imageDimensions"] == {"width": 64, "height": 48}
    assert len(j["regions"]) == 5
    stub.assert_no_allergen_fields(j)


def test_invalid_image(client):
    r = client.post("/v1/analyze-tray", files={"image": ("x.jpg", b"not an image", "image/jpeg")})
    assert r.status_code == 400 and r.json()["error"]["code"] == "INVALID_IMAGE"


def test_missing_image(client):
    r = client.post("/v1/analyze-tray")
    assert r.status_code == 400 and r.json()["error"]["code"] == "INVALID_IMAGE"


def test_allergen_field_rejected():
    region = stub.DemoTrayModel().predict(None)[0].model_dump()  # type: ignore[arg-type]
    region["allergens"] = ["gluten"]
    with pytest.raises(ValidationError):
        stub.RawDetectedRegion(**region)
    with pytest.raises(ValueError):
        stub.assert_no_allergen_fields({"regions": [{"alerjenler": []}]})


def test_bbox_out_of_range():
    with pytest.raises(ValidationError):
        stub.NormalizedBoundingBox(x=0.8, y=0.1, width=0.4, height=0.2)


def test_model_not_ready():
    class Broken(stub.TrayModel):
        def load(self):
            self.loaded = False

        def predict(self, image):
            return []

    old = stub.app.state.model
    stub.app.state.model = Broken()
    try:
        with TestClient(stub.app) as c:
            stub.app.state.model = Broken()
            r = c.post("/v1/analyze-tray", files={"image": ("t.jpg", jpeg_bytes(), "image/jpeg")})
            assert r.status_code == 503 and r.json()["error"]["code"] == "MODEL_NOT_READY"
    finally:
        stub.app.state.model = old
