"""Pro Cinema Studio API routes (/api/pro/*)."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Literal

from fastapi import APIRouter, File, HTTPException, UploadFile
from pydantic import BaseModel, Field

from backend.config import (
    ALLOWED_IMAGE_EXTS,
    MAX_UPLOAD_BYTES,
    make_unique_filename,
    resolve_confined_path,
    uploads_dir,
)
from backend.inference_engine import inference_engine
from backend.job_queue import ProgressReporter, job_queue
from backend.state_store import store

router = APIRouter(prefix="/api/pro", tags=["pro"])

ELEMENTS_KEY = "pro_elements"
PALETTES_KEY = "pro_palettes"
LIGHTING_KEY = "pro_lighting"
PROJECTS_KEY = "pro_projects"
GENERATIONS_KEY = "pro_generations"


class FilmSetupPayload(BaseModel):
    genre: str = "General"
    era: str = "Auto"
    tempo: str = "Auto"


class CameraPayload(BaseModel):
    camera: str = "Auto"
    lens: str = "Auto"
    aperture: str = "Auto"
    movements: list[str] = Field(default_factory=list)


class ElementPayload(BaseModel):
    id: str | None = None
    name: str = Field(..., min_length=1, max_length=80)
    tag: str = Field(..., min_length=1, max_length=80)
    category: Literal["characters", "locations", "props"] = "characters"
    thumbnail: str = ""
    description: str = ""
    source: Literal["preset", "custom", "upload"] = "custom"
    traits: dict[str, str] | None = None
    isLiked: bool = False


class ColorPalettePayload(BaseModel):
    id: str | None = None
    name: str = Field(..., min_length=1, max_length=80)
    description: str = ""
    swatches: list[str] = Field(default_factory=list, max_length=12)
    thumbnail: str = ""
    isCustom: bool = True


class LightingPresetPayload(BaseModel):
    id: str | None = None
    name: str = Field(..., min_length=1, max_length=80)
    description: str = ""
    thumbnail: str = ""
    isCustom: bool = True


class ProjectCreatePayload(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)


class ProCompileRequest(BaseModel):
    mode: Literal["image", "video"] = "video"
    prompt: str = Field(default="", max_length=4000)
    model: str = Field(..., min_length=1, max_length=120)
    aspectRatio: str = "16:9"
    resolution: str = "1080p"
    duration: str | None = "5s"
    audioOn: bool | None = True
    batchCount: int = Field(default=1, ge=1, le=4)
    projectId: str | None = None
    filmSetup: FilmSetupPayload = Field(default_factory=FilmSetupPayload)
    camera: CameraPayload = Field(default_factory=CameraPayload)
    colorPalette: ColorPalettePayload | None = None
    lighting: LightingPresetPayload | None = None
    activeElements: list[ElementPayload] = Field(default_factory=list, max_length=50)


class CharacterSheetRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    model: str = Field(default="sdxl-lightning-fp16", max_length=120)
    prompt: str = Field(default="", max_length=2000)
    category: Literal["characters", "locations", "props"] = "characters"
    referenceUploadName: str | None = None


def compile_cinema_prompt(req: ProCompileRequest) -> tuple[str, dict[str, Any]]:
    """Compile structured Pro Cinema payload into unified prompt & inference config."""
    segments: list[str] = []
    base = req.prompt.strip()
    if base:
        segments.append(base)
    else:
        segments.append(
            "Cinematic wide establishing shot in moody overcast light"
            if req.mode == "video"
            else "Editorial matte studio still photograph with crisp natural contrast"
        )

    if req.activeElements:
        el_summary = "; ".join(
            (
                f"@{el.tag} ({el.traits.get('emotion','')}, {el.traits.get('hair','')}, "
                f"{el.traits.get('build','')}, {el.traits.get('outfit','')})"
                if el.traits
                else f"@{el.tag}"
            )
            for el in req.activeElements
        )
        segments.append(f"[Refs: {el_summary}]")

    if req.mode == "video":
        film_bits = [
            f"genre:{req.filmSetup.genre}" if req.filmSetup.genre != "General" else "",
            f"era:{req.filmSetup.era}" if req.filmSetup.era != "Auto" else "",
            f"tempo:{req.filmSetup.tempo}" if req.filmSetup.tempo != "Auto" else "",
        ]
        film_bits = [b for b in film_bits if b]
        if film_bits:
            segments.append(f"[Film: {', '.join(film_bits)}]")

    cam_bits = [
        req.camera.camera if req.camera.camera != "Auto" else "",
        f"{req.camera.lens} lens" if req.camera.lens != "Auto" else "",
        req.camera.aperture if req.camera.aperture != "Auto" else "",
    ]
    cam_bits = [b for b in cam_bits if b]
    if cam_bits:
        segments.append(f"[Camera: {', '.join(cam_bits)}]")

    if req.mode == "video" and req.camera.movements:
        tags = " ".join(f"#{m.replace(' ', '')}" for m in req.camera.movements)
        segments.append(f"[Move: {tags}]")

    if req.mode == "video" and req.colorPalette:
        swatches = ", ".join(req.colorPalette.swatches[:4])
        suffix = f" ({swatches})" if swatches else ""
        segments.append(f"[Grade: {req.colorPalette.name} palette{suffix}]")

    if req.mode == "video" and req.lighting and (req.lighting.id or "auto") != "auto":
        segments.append(f"[Light: {req.lighting.name}]")

    out_bits = [
        f"model:{req.model}",
        f"ar:{req.aspectRatio}",
        f"res:{req.resolution}",
    ]
    if req.mode == "video" and req.duration:
        out_bits.append(f"dur:{req.duration}")
    if req.mode == "video":
        out_bits.append(f"audio:{'on' if req.audioOn else 'off'}")

    segments.append("{" + " | ".join(out_bits) + "}")
    compiled = " · ".join(segments)

    inference_config = {
        "mode": req.mode,
        "model": req.model,
        "aspect_ratio": req.aspectRatio,
        "resolution": req.resolution,
        "duration_seconds": int((req.duration or "5s").rstrip("s") or 5),
        "audio_on": bool(req.audioOn),
        "batch_count": req.batchCount,
        "movement_order": req.camera.movements,
        "color_swatches": req.colorPalette.swatches if req.colorPalette else [],
        "lighting_summary": req.lighting.description if req.lighting else "Auto",
    }
    return compiled, inference_config


@router.post("/compile")
async def compile_prompt_endpoint(payload: ProCompileRequest) -> dict:
    compiled, config = compile_cinema_prompt(payload)
    return {"compiled_prompt": compiled, "inference_config": config}


@router.post("/generate")
async def generate_pro(payload: ProCompileRequest) -> dict:
    compiled, cfg = compile_cinema_prompt(payload)
    resolution = payload.resolution
    if payload.mode == "video" and resolution not in {"480p", "720p", "1080p"}:
        resolution = "1080p"

    async def _job(report: ProgressReporter) -> dict:
        gen_result = await inference_engine.run_generation(
            mode=payload.mode,
            model_id_or_name=payload.model,
            prompt=compiled,
            aspect_ratio=payload.aspectRatio,
            resolution=resolution,
            duration_seconds=cfg["duration_seconds"],
            audio_on=cfg["audio_on"],
            report=report,
        )

        cam_label = " • ".join(
            [p for p in (payload.camera.camera, payload.camera.lens) if p and p != "Auto"]
        ) or "Auto"

        result_item = {
            "id": f"gen-{uuid.uuid4().hex[:10]}",
            "createdAt": datetime.now(timezone.utc).isoformat(),
            "mode": payload.mode,
            "model": payload.model,
            "rawPrompt": payload.prompt.strip(),
            "compiledPrompt": compiled,
            "aspectRatio": payload.aspectRatio,
            "resolution": resolution,
            "duration": payload.duration if payload.mode == "video" else None,
            "audioOn": payload.audioOn if payload.mode == "video" else None,
            "batchCount": payload.batchCount,
            "visualSrc": gen_result["output_url"],
            "visualTitle": f"{payload.filmSetup.genre} Shot" if payload.filmSetup.genre != "General" else "Studio Frame",
            "isFavorite": False,
            "projectId": payload.projectId,
            "summary": {
                "references": len(payload.activeElements),
                "filmSetup": (
                    "Auto"
                    if payload.filmSetup.genre == "General"
                    and payload.filmSetup.era == "Auto"
                    and payload.filmSetup.tempo == "Auto"
                    else payload.filmSetup.genre
                ),
                "camera": cam_label,
                "colorPalette": payload.colorPalette.name if payload.colorPalette else "Auto",
                "lighting": (
                    payload.lighting.name
                    if payload.lighting and (payload.lighting.id or "auto") != "auto"
                    else "Auto"
                ),
            },
        }

        items = store.read(GENERATIONS_KEY, [])
        items = [result_item, *items][:100]
        store.write(GENERATIONS_KEY, items)

        return {**gen_result, "generation": result_item, "compiled_prompt": compiled}

    job = await job_queue.enqueue("generation", _job)
    return {"job_id": job.job_id, "compiled_prompt": compiled, "status": job.status}


@router.get("/generations")
async def list_generations() -> list[dict]:
    return store.read(GENERATIONS_KEY, [])


@router.patch("/generations/{gen_id}/favorite")
async def toggle_favorite_generation(gen_id: str) -> dict:
    items = store.read(GENERATIONS_KEY, [])
    updated = None
    for item in items:
        if item.get("id") == gen_id:
            item["isFavorite"] = not bool(item.get("isFavorite", False))
            updated = item
            break
    if updated is None:
        raise HTTPException(status_code=404, detail="Generation not found.")
    store.write(GENERATIONS_KEY, items)
    return updated


@router.delete("/generations/{gen_id}")
async def delete_generation(gen_id: str) -> dict:
    items = [item for item in store.read(GENERATIONS_KEY, []) if item.get("id") != gen_id]
    store.write(GENERATIONS_KEY, items)
    return {"deleted": gen_id}


# ==================== ELEMENTS CRUD & CHARACTER SHEET ====================

@router.get("/elements")
async def list_elements() -> list[dict]:
    return store.read(ELEMENTS_KEY, [])


@router.post("/elements")
async def create_element(payload: ElementPayload) -> dict:
    items = store.read(ELEMENTS_KEY, [])
    record = payload.model_dump()
    record["id"] = record.get("id") or f"el-{uuid.uuid4().hex[:10]}"
    items = [record, *items]
    store.write(ELEMENTS_KEY, items)
    return record


@router.put("/elements/{element_id}")
async def update_element(element_id: str, payload: ElementPayload) -> dict:
    items = store.read(ELEMENTS_KEY, [])
    for idx, item in enumerate(items):
        if item.get("id") == element_id:
            updated = payload.model_dump()
            updated["id"] = element_id
            items[idx] = updated
            store.write(ELEMENTS_KEY, items)
            return updated
    raise HTTPException(status_code=404, detail="Element not found.")


@router.patch("/elements/{element_id}/like")
async def toggle_like_element(element_id: str) -> dict:
    items = store.read(ELEMENTS_KEY, [])
    for item in items:
        if item.get("id") == element_id:
            item["isLiked"] = not bool(item.get("isLiked", False))
            store.write(ELEMENTS_KEY, items)
            return item
    raise HTTPException(status_code=404, detail="Element not found.")


@router.delete("/elements/{element_id}")
async def delete_element(element_id: str) -> dict:
    items = [item for item in store.read(ELEMENTS_KEY, []) if item.get("id") != element_id]
    store.write(ELEMENTS_KEY, items)
    return {"deleted": element_id}


@router.post("/elements/upload")
async def upload_element_reference(file: UploadFile = File(...)) -> dict:
    orig = file.filename or "reference.png"
    ext = Path(orig).suffix.lower()
    if ext not in ALLOWED_IMAGE_EXTS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported image format. Allowed: JPG, JPEG, PNG, WEBP.",
        )
    data = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Reference image exceeds max size.")
    unique_name = make_unique_filename(orig, fallback_ext=ext)
    dest = resolve_confined_path(uploads_dir(), unique_name)
    dest.write_bytes(data)

    clean_name = Path(orig).stem.replace(" ", "") or "UploadRef"
    element = {
        "id": f"upload-{uuid.uuid4().hex[:8]}",
        "name": clean_name,
        "tag": clean_name,
        "category": "characters",
        "thumbnail": f"/storage/uploads/{unique_name}",
        "description": f"Uploaded reference ({orig})",
        "source": "upload",
        "isLiked": False,
    }
    items = store.read(ELEMENTS_KEY, [])
    items = [element, *items]
    store.write(ELEMENTS_KEY, items)
    return {"asset_id": unique_name, "url": f"/storage/uploads/{unique_name}", "element": element}


@router.post("/elements/character-sheet")
async def generate_character_sheet(payload: CharacterSheetRequest) -> dict:
    ref_paths: list[Path] = []
    if payload.referenceUploadName:
        try:
            ref = resolve_confined_path(uploads_dir(), Path(payload.referenceUploadName).name)
            if ref.exists():
                ref_paths.append(ref)
        except ValueError:
            pass

    async def _job(report: ProgressReporter) -> dict:
        prompt = f"Character turnaround sheet, front/side/3-quarter view, {payload.name}. {payload.prompt}".strip()
        gen_result = await inference_engine.run_generation(
            mode="image",
            model_id_or_name=payload.model,
            prompt=prompt,
            aspect_ratio="1:1",
            resolution="1K",
            reference_paths=ref_paths,
            report=report,
        )
        clean_tag = "".join(c for c in payload.name if c.isalnum() or c == "_") or "Character"
        element = {
            "id": f"el-{uuid.uuid4().hex[:8]}",
            "name": clean_tag,
            "tag": clean_tag,
            "category": payload.category,
            "thumbnail": gen_result["output_url"],
            "description": payload.prompt.strip() or f"Generated with {payload.model}",
            "source": "custom",
            "isLiked": False,
        }
        items = store.read(ELEMENTS_KEY, [])
        items = [element, *items]
        store.write(ELEMENTS_KEY, items)
        return {**gen_result, "element": element}

    job = await job_queue.enqueue("character_sheet", _job)
    return {"job_id": job.job_id, "status": job.status}


# ==================== PALETTES, LIGHTING & PROJECTS ====================

@router.get("/palettes")
async def list_palettes() -> list[dict]:
    return store.read(PALETTES_KEY, [])


@router.post("/palettes")
async def create_palette(payload: ColorPalettePayload) -> dict:
    record = payload.model_dump()
    record["id"] = record.get("id") or f"pal-{uuid.uuid4().hex[:8]}"
    record["isCustom"] = True
    items = [record, *store.read(PALETTES_KEY, [])]
    store.write(PALETTES_KEY, items)
    return record


@router.get("/lighting")
async def list_lighting() -> list[dict]:
    return store.read(LIGHTING_KEY, [])


@router.post("/lighting")
async def create_lighting(payload: LightingPresetPayload) -> dict:
    record = payload.model_dump()
    record["id"] = record.get("id") or f"light-{uuid.uuid4().hex[:8]}"
    record["isCustom"] = True
    items = [record, *store.read(LIGHTING_KEY, [])]
    store.write(LIGHTING_KEY, items)
    return record


@router.get("/projects")
async def list_projects() -> list[dict]:
    return store.read(PROJECTS_KEY, [])


@router.post("/projects")
async def create_project(payload: ProjectCreatePayload) -> dict:
    record = {
        "id": f"proj-{uuid.uuid4().hex[:8]}",
        "name": payload.name.strip(),
        "createdAt": datetime.now(timezone.utc).isoformat(),
    }
    items = [record, *store.read(PROJECTS_KEY, [])]
    store.write(PROJECTS_KEY, items)
    return record
