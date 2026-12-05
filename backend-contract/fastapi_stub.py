"""Tepsi model sunucusu için FastAPI sözleşme iskeleti (ARCHITECTURE_CONTRACT.md §4-§5).

Çalıştırma:
    pip install -r requirements.txt
    TEPSI_DEMO_MODEL=1 uvicorn fastapi_stub:app --host 0.0.0.0 --port 8000
    (veya: python fastapi_stub.py --demo)

KURALLAR (sözleşme §1):
  * LLM / Vision LLM KULLANILAMAZ.
  * Yanıtta ALERJEN ALANI OLAMAZ (§1.3). Alerjenler yalnızca mobil uygulamadaki reçete
    veritabanından (src/data) türetilir. Mobil Zod şeması "allergen|alerjen" içeren herhangi
    bir anahtarı olan yanıtı reddeder. Bu modülde tüm modeller extra='forbid' kullanır ve
    import anında alan adları taranır (assert_no_allergen_fields).
  * Karar eşikleri (tau_cat, tau_dish, delta_ambig) SUNUCUDA UYGULANMAZ; sunucu ham olasılık
    döndürür. Deterministik karar mobil DecisionPolicyEngine'dedir. /v1/model-info yalnızca
    önerilen eşikleri bildirir.
"""
from __future__ import annotations

import io
import logging
import os
import re
import sys
import time
from abc import ABC, abstractmethod
from contextlib import asynccontextmanager
from typing import Any, List, Literal, Optional

from fastapi import FastAPI, File, Form, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from PIL import Image, ImageOps, UnidentifiedImageError
from pydantic import BaseModel, ConfigDict, Field, model_validator
from starlette.exceptions import HTTPException as StarletteHTTPException

log = logging.getLogger("tepsi")

SCHEMA_VERSION = "1.0.0"
CategoryId = Literal["corba", "ana_yemek", "yardimci_yemek", "tatli", "yan_urun"]
SUPPORTED_CATEGORIES: List[str] = ["corba", "ana_yemek", "yardimci_yemek", "tatli", "yan_urun"]
# src/data/dishes.json ile BİREBİR aynı id'ler olmalıdır ('diger' hariç listelenir).
SUPPORTED_DISH_IDS: List[str] = [
    "mercimek_corbasi", "ezogelin_corbasi", "yayla_corbasi",
    "etli_nohut", "kuru_fasulye", "tavuk_sote",
    "pirinc_pilavi", "sehriyeli_pilav", "bulgur_pilavi",
    "sutlac", "kazandibi", "baklava",
]
ALLERGEN_KEY_PATTERN = re.compile(r"allergen|alerjen", re.IGNORECASE)
MAX_UPLOAD_BYTES = 15 * 1024 * 1024


class Strict(BaseModel):
    """Tüm sözleşme modelleri: bilinmeyen alan YASAK (alerjen alanı sızmasını da engeller)."""

    model_config = ConfigDict(extra="forbid")


# --------------------------------------------------------------------------- Modeller (§4)
class NormalizedBoundingBox(Strict):
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)
    width: float = Field(gt=0, le=1)
    height: float = Field(gt=0, le=1)

    @model_validator(mode="after")
    def _inside_image(self) -> "NormalizedBoundingBox":
        if self.x + self.width > 1 + 1e-6:
            raise ValueError("bbox x + width değeri 1'i aşamaz")
        if self.y + self.height > 1 + 1e-6:
            raise ValueError("bbox y + height değeri 1'i aşamaz")
        return self


class CategoryPrediction(Strict):
    categoryId: CategoryId
    confidence: float = Field(ge=0, le=1)


class DishPrediction(Strict):
    dishId: str = Field(min_length=1)  # dishes.json id'si veya 'diger'
    confidence: float = Field(ge=0, le=1)


class RawDetectedRegion(Strict):
    regionId: str = Field(min_length=1)
    bbox: NormalizedBoundingBox
    detectionConfidence: float = Field(ge=0, le=1)
    categoryPredictions: List[CategoryPrediction] = Field(min_length=2)  # azalan, en az top-2
    dishPredictions: List[DishPrediction] = Field(min_length=3)  # azalan, en az top-3 ('diger' dahil olabilir)

    @model_validator(mode="after")
    def _no_duplicates(self) -> "RawDetectedRegion":
        cats = [c.categoryId for c in self.categoryPredictions]
        dishes = [d.dishId for d in self.dishPredictions]
        if len(set(cats)) != len(cats):
            raise ValueError("categoryPredictions içinde categoryId tekrar edemez")
        if len(set(dishes)) != len(dishes):
            raise ValueError("dishPredictions içinde dishId tekrar edemez")
        return self


class ImageDimensions(Strict):
    width: int = Field(gt=0)
    height: int = Field(gt=0)


class RawTrayInferenceResponse(Strict):
    schemaVersion: Literal["1.0.0"] = "1.0.0"
    modelName: str = Field(min_length=1)
    modelVersion: str = Field(min_length=1)
    inferenceTimeMs: float = Field(ge=0)
    imageDimensions: ImageDimensions
    regions: List[RawDetectedRegion]

    @model_validator(mode="after")
    def _unique_region_ids(self) -> "RawTrayInferenceResponse":
        ids = [r.regionId for r in self.regions]
        if len(set(ids)) != len(ids):
            raise ValueError("regionId benzersiz olmalı")
        return self


class HealthResponse(Strict):
    status: str
    modelLoaded: bool
    modelName: str
    modelVersion: str
    schemaVersion: str = SCHEMA_VERSION


class RecommendedThresholds(Strict):
    detectionMin: float = 0.45
    categoryMin: float = 0.65
    dishConfidentMin: float = 0.72
    ambiguityMinTop1: float = 0.38
    ambiguityMinTop2: float = 0.25
    ambiguityMaxMargin: float = 0.15


class ModelInfoResponse(Strict):
    modelName: str
    modelVersion: str
    supportedCategories: List[CategoryId]
    supportedDishIds: List[str]
    recommendedThresholds: RecommendedThresholds


class ErrorBody(Strict):
    code: Literal["IMAGE_TOO_BLURRY", "INVALID_IMAGE", "MODEL_NOT_READY", "INTERNAL_ERROR"]
    message: str


class ErrorResponse(Strict):
    error: ErrorBody


def assert_no_allergen_fields(value: Any, path: str = "") -> None:
    """Sözleşme §1.3: sözlük/liste ağacında 'allergen|alerjen' anahtarı varsa ValueError."""
    if isinstance(value, dict):
        for key, child in value.items():
            child_path = f"{path}.{key}" if path else str(key)
            if ALLERGEN_KEY_PATTERN.search(str(key)):
                raise ValueError(f"Yanıtta alerjen alanı olamaz: '{child_path}' (sözleşme §1.3)")
            assert_no_allergen_fields(child, child_path)
    elif isinstance(value, list):
        for i, item in enumerate(value):
            assert_no_allergen_fields(item, f"{path}[{i}]")


def _assert_models_allergen_free() -> None:
    for model in (
        NormalizedBoundingBox, CategoryPrediction, DishPrediction, RawDetectedRegion,
        ImageDimensions, RawTrayInferenceResponse, HealthResponse, ModelInfoResponse,
    ):
        for field_name in model.model_fields:
            if ALLERGEN_KEY_PATTERN.search(field_name):
                raise RuntimeError(f"{model.__name__}.{field_name}: modellerde alerjen alanı tanımlanamaz")


_assert_models_allergen_free()


# --------------------------------------------------------------------------- Hatalar (§5.3)
class ApiError(Exception):
    def __init__(self, status_code: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message


def _error_response(status_code: int, code: str, message: str) -> JSONResponse:
    body = ErrorResponse(error=ErrorBody(code=code, message=message))  # type: ignore[arg-type]
    return JSONResponse(status_code=status_code, content=body.model_dump())


# --------------------------------------------------------------------------- Model katmanı
class TrayModel(ABC):
    """ML ekibinin dolduracağı arayüz. Sunucunun geri kalanı değişmez."""

    name: str = "tepsi-model"
    version: str = "0.0.0"
    loaded: bool = False

    @abstractmethod
    def load(self) -> None:
        """Ağırlıkları belleğe yükler; bitince self.loaded = True yapın."""

    @abstractmethod
    def predict(self, image: Image.Image) -> List[RawDetectedRegion]:
        """EXIF düzeltilmiş RGB PIL görselinden ham bölge tahminleri üretir.

        TODO (ML ekibi) — gerçek model bağlama:
          1. Tespit: Ultralytics YOLO ile tepsi bölgelerini bulun
             (ör. `results = self.detector(image, conf=0.05)[0]`; düşük conf kullanın, eşikleme
             mobil DecisionPolicyEngine'de yapılır). detectionConfidence = kutu skoru.
          2. Piksel -> normalize: kutu xyxy (x1, y1, x2, y2) piksel ise
                 x = x1 / W; y = y1 / H; width = (x2 - x1) / W; height = (y2 - y1) / H
             ve [0, 1] aralığına kırpın (W, H = image.size). results.boxes.xyxyn zaten normalize verir.
          3. Hiyerarşik sınıflandırma: her kutuyu kırpıp sınıflandırıcıdan softmax alın.
             - categoryPredictions: üst kategori olasılıkları, azalan sırada, EN AZ top-2.
             - dishPredictions: alt sınıf olasılıkları, azalan sırada, EN AZ top-3,
               'diger' sınıfı dahil olabilir. dishId'ler src/data/dishes.json ile birebir eşleşmeli.
             - Olasılıkları kalibre/ham softmax olarak verin; eşik uygulamayın, sınıfı zorla atamayın.
          4. ASLA alerjen alanı eklemeyin ve LLM/Vision LLM çağırmayın.
          5. EXIF: görsel bu fonksiyona gelmeden önce ImageOps.exif_transpose ile döndürülür;
             koordinatlar bu döndürülmüş görsele göre normalize edilmelidir.
        """


class DemoTrayModel(TrayModel):
    """Model olmadan uçtan uca test: mobil MOCK standard_tray ile aynı bölgeler."""

    name = "demo-standard-v1"
    version = "1.0.0-demo"

    def load(self) -> None:
        self.loaded = True

    def predict(self, image: Image.Image) -> List[RawDetectedRegion]:
        def reg(rid: str, bbox: tuple, det: float, cats: list, dishes: list) -> RawDetectedRegion:
            return RawDetectedRegion(
                regionId=rid,
                bbox=NormalizedBoundingBox(x=bbox[0], y=bbox[1], width=bbox[2], height=bbox[3]),
                detectionConfidence=det,
                categoryPredictions=[CategoryPrediction(categoryId=c, confidence=p) for c, p in cats],
                dishPredictions=[DishPrediction(dishId=d, confidence=p) for d, p in dishes],
            )

        return [
            reg("reg_1", (0.05, 0.06, 0.40, 0.42), 0.93, [("corba", 0.97), ("ana_yemek", 0.02)],
                [("mercimek_corbasi", 0.96), ("ezogelin_corbasi", 0.025), ("yayla_corbasi", 0.01)]),
            reg("reg_2", (0.52, 0.06, 0.43, 0.42), 0.92, [("ana_yemek", 0.95), ("yardimci_yemek", 0.03)],
                [("etli_nohut", 0.94), ("kuru_fasulye", 0.035), ("tavuk_sote", 0.015)]),
            reg("reg_3", (0.05, 0.54, 0.43, 0.40), 0.95, [("yardimci_yemek", 0.98), ("ana_yemek", 0.01)],
                [("bulgur_pilavi", 0.97), ("pirinc_pilavi", 0.015), ("sehriyeli_pilav", 0.01)]),
            reg("reg_4", (0.56, 0.56, 0.34, 0.34), 0.96, [("tatli", 0.99), ("yan_urun", 0.005)],
                [("sutlac", 0.98), ("kazandibi", 0.012), ("baklava", 0.004)]),
            reg("reg_5", (0.46, 0.49, 0.06, 0.045), 0.22, [("yan_urun", 0.40), ("tatli", 0.30)],
                [("baklava", 0.30), ("kazandibi", 0.25), ("sutlac", 0.20)]),
        ]


class _NotConfiguredModel(TrayModel):
    """Gerçek model bağlanmadıysa MODEL_NOT_READY (503) döndürür."""

    name = "not-configured"
    version = "0.0.0"

    def load(self) -> None:
        self.loaded = False

    def predict(self, image: Image.Image) -> List[RawDetectedRegion]:
        raise ApiError(503, "MODEL_NOT_READY", "Model henüz yüklenmedi.")


def _create_default_model() -> TrayModel:
    # TODO (ML ekibi): gerçek modelinizi burada döndürün, örn. `return YoloHierModel("weights/best.pt")`.
    if os.environ.get("TEPSI_DEMO_MODEL") == "1" or "--demo" in sys.argv:
        return DemoTrayModel()
    return _NotConfiguredModel()


@asynccontextmanager
async def _lifespan(application: FastAPI):
    try:
        application.state.model.load()
    except Exception:  # noqa: BLE001 - yükleme hatası /v1/health'te modelLoaded=false görünür
        log.exception("Model yüklenemedi")
    yield


app = FastAPI(title="Tepsi Model Sunucusu", version=SCHEMA_VERSION, lifespan=_lifespan)
app.state.model = _create_default_model()


# --------------------------------------------------------------------------- Hata işleyicileri
@app.exception_handler(ApiError)
async def _api_error_handler(_: Request, exc: ApiError) -> JSONResponse:
    return _error_response(exc.status_code, exc.code, exc.message)


@app.exception_handler(RequestValidationError)
async def _validation_handler(_: Request, __: RequestValidationError) -> JSONResponse:
    return _error_response(400, "INVALID_IMAGE", "İstek geçersiz: 'image' alanında JPEG veya PNG dosyası gönderin.")


@app.exception_handler(StarletteHTTPException)
async def _http_handler(_: Request, exc: StarletteHTTPException) -> JSONResponse:
    return _error_response(exc.status_code, "INTERNAL_ERROR", "İstek işlenemedi: uç nokta bulunamadı veya yöntem desteklenmiyor.")


@app.exception_handler(Exception)
async def _unhandled_handler(_: Request, exc: Exception) -> JSONResponse:
    log.exception("Beklenmeyen hata", exc_info=exc)
    return _error_response(500, "INTERNAL_ERROR", "Sunucuda beklenmeyen bir hata oluştu.")


# --------------------------------------------------------------------------- Endpoint'ler (§5)
@app.get("/v1/health", response_model=HealthResponse)
def health() -> HealthResponse:
    m: TrayModel = app.state.model
    return HealthResponse(
        status="ok" if m.loaded else "model_not_ready",
        modelLoaded=m.loaded, modelName=m.name, modelVersion=m.version,
    )


@app.get("/v1/model-info", response_model=ModelInfoResponse)
def model_info() -> ModelInfoResponse:
    m: TrayModel = app.state.model
    return ModelInfoResponse(
        modelName=m.name, modelVersion=m.version,
        supportedCategories=SUPPORTED_CATEGORIES,  # type: ignore[arg-type]
        supportedDishIds=SUPPORTED_DISH_IDS,
        recommendedThresholds=RecommendedThresholds(),
    )


@app.post("/v1/analyze-tray", response_model=RawTrayInferenceResponse)
async def analyze_tray(image: UploadFile = File(...), include_debug: bool = Form(False)) -> RawTrayInferenceResponse:
    m: TrayModel = app.state.model
    if not m.loaded:
        raise ApiError(503, "MODEL_NOT_READY", "Model henüz yüklenmedi; birkaç saniye sonra tekrar deneyin.")

    data = await image.read()
    if not data or len(data) > MAX_UPLOAD_BYTES:
        raise ApiError(400, "INVALID_IMAGE", "Görsel boş veya çok büyük (en fazla 15 MB).")
    try:
        pil = Image.open(io.BytesIO(data))
        if pil.format not in ("JPEG", "PNG"):
            raise ApiError(400, "INVALID_IMAGE", "Yalnızca JPEG veya PNG görseller desteklenir.")
        pil = ImageOps.exif_transpose(pil).convert("RGB")
    except ApiError:
        raise
    except (UnidentifiedImageError, OSError, ValueError):
        raise ApiError(400, "INVALID_IMAGE", "Görsel okunamadı; dosya bozuk veya geçerli bir JPEG/PNG değil.")

    started = time.perf_counter()
    regions = m.predict(pil)
    elapsed_ms = (time.perf_counter() - started) * 1000.0
    if include_debug:
        log.info("analyze-tray: %d bölge, %.1f ms", len(regions), elapsed_ms)

    response = RawTrayInferenceResponse(
        modelName=m.name, modelVersion=m.version, inferenceTimeMs=round(elapsed_ms, 1),
        imageDimensions=ImageDimensions(width=pil.width, height=pil.height), regions=regions,
    )
    assert_no_allergen_fields(response.model_dump())  # sözleşme §1.3 son savunma hattı
    return response


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=int(os.environ.get("PORT", "8000")))
