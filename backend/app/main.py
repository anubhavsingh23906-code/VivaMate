from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routes import speech, viva


app = FastAPI(title=settings.app_name, version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(viva.router)
app.include_router(speech.router)


@app.get("/health")
async def health():
    return {
        "status": "ok",
        "service": settings.app_name,
        "gradium": "configured" if speech.gradium.configured else "not_configured",
        "llm": "configured" if settings.llm_api_key else "heuristic_fallback",
    }
