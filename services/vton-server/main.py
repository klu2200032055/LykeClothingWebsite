"""
Self-hosted FastAPI GPU Inference Server for FASHN VTON v1.5
Repository: https://github.com/fashn-AI/fashn-vton-1.5
Model card: https://huggingface.co/fashn-ai/fashn-vton-1.5
License: Apache 2.0 (commercial use permitted)
Hardware: NVIDIA GPU with >= 8 GB VRAM recommended (bfloat16 on Ampere+)
"""

from __future__ import annotations

import io
import os
from typing import Literal, Optional

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.responses import Response
from PIL import Image
from pydantic import BaseModel

app = FastAPI(title="LORE FASHN VTON 1.5 Inference Server", version="1.0.0")

SHARED_SECRET = os.getenv("VTON_SHARED_SECRET", "")
WEIGHTS_DIR = os.getenv("FASHN_WEIGHTS_DIR", "./weights")

# Lazy-loaded singleton pipeline (loads ~2 GB weights onto GPU on first call)
_pipeline = None


def get_pipeline():
    global _pipeline
    if _pipeline is not None:
        return _pipeline
    try:
        from fashn_vton import TryOnPipeline  # type: ignore
    except ImportError as exc:
        raise RuntimeError(
            "fashn_vton package not installed. Install from "
            "https://github.com/fashn-AI/fashn-vton-1.5 inside a CUDA Python environment."
        ) from exc

    _pipeline = TryOnPipeline(weights_dir=WEIGHTS_DIR)
    return _pipeline


class TryOnRequest(BaseModel):
    model_image_url: str
    garment_image_url: str
    category: Literal["tops", "bottoms", "one-pieces"] = "tops"
    segmentation_free: bool = True
    seed: int = 42
    num_timesteps: int = 30
    guidance_scale: float = 1.5


def verify_bearer(authorization: Optional[str] = Header(default=None)):
    if not SHARED_SECRET:
        return
    if not authorization or authorization != f"Bearer {SHARED_SECRET}":
        raise HTTPException(status_code=401, detail="Invalid inference bearer token.")


async def fetch_image(url: str) -> Image.Image:
    async with httpx.AsyncClient(timeout=30.0) as client:
        res = await client.get(url)
        res.raise_for_status()
    return Image.open(io.BytesIO(res.content)).convert("RGB")


@app.get("/health")
async def health():
    return {
        "status": "ok",
        "model": "fashn-ai/fashn-vton-1.5",
        "license": "Apache-2.0",
        "weights_dir": WEIGHTS_DIR,
    }


@app.post("/v1/try-on", dependencies=[Depends(verify_bearer)])
async def run_try_on(payload: TryOnRequest):
    person_img = await fetch_image(payload.model_image_url)
    garment_img = await fetch_image(payload.garment_image_url)

    pipeline = get_pipeline()
    output = pipeline(
        person_image=person_img,
        garment_image=garment_img,
        category=payload.category,
        segmentation_free=payload.segmentation_free,
        num_timesteps=payload.num_timesteps,
        guidance_scale=payload.guidance_scale,
        seed=payload.seed,
    )

    result_image = output.images[0]
    buf = io.BytesIO()
    result_image.save(buf, format="PNG")
    return Response(content=buf.getvalue(), media_type="image/png")
