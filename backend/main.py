import logging
import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware

# Existing routers
from pdf_routes import router as pdf_router
from analysis_routes import router as analysis_router

# Authentication and database routers
from auth_routes import router as auth_router
from paper_routes import router as paper_router
from analysis_crud_routes import router as analyses_router
from collection_routes import router as collection_router
from note_routes import router as note_router
from comparison_routes import router as comparison_router
from relationship_routes import router as relationship_router
from trends_routes import router as trends_router
from intelligence_routes import router as intelligence_router
from supabase_client import SupabaseConfigurationError, get_supabase_credentials

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO"),
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)

app = FastAPI(
    title="ResearchLens API",
    description="AI-powered Research Paper Analysis Platform",
    version="2.1.0",
)

_DEFAULT_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
]
_ENV_ORIGINS = [
    origin.strip().rstrip("/")
    for origin in os.getenv("CORS_ORIGINS", "").split(",")
    if origin.strip()
]
_ALLOWED_ORIGINS = list(dict.fromkeys(_DEFAULT_ORIGINS + _ENV_ORIGINS))

app.add_middleware(GZipMiddleware, minimum_size=500)
app.add_middleware(
    CORSMiddleware,
    allow_origins=_ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register all routers
app.include_router(pdf_router)
app.include_router(analysis_router)

app.include_router(auth_router)
app.include_router(paper_router)
app.include_router(analyses_router)
app.include_router(collection_router)
app.include_router(note_router)
app.include_router(comparison_router)
app.include_router(relationship_router)
app.include_router(trends_router)
app.include_router(intelligence_router)


@app.get("/")
def home():
    return {
        "message": "Welcome to ResearchLens!",
        "status": "Backend is running"
    }


@app.get("/api/health")
def health():
    try:
        get_supabase_credentials()
        supabase_ready = True
    except SupabaseConfigurationError:
        supabase_ready = False

    gemini_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    gemini_ready = bool(gemini_key) and gemini_key != "your_gemini_api_key_here"

    return {
        "status": "healthy",
        "project": "ResearchLens",
        "version": "2.1.0",
        "services": {
            "supabase_configured": supabase_ready,
            "gemini_configured": gemini_ready,
            "pymupdf_available": True,
        },
    }