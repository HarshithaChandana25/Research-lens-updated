
import os
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

load_dotenv(dotenv_path=Path(__file__).resolve().parent / ".env", override=False)

from pdf_routes import router as pdf_router
from analysis_routes import router as analysis_router
from analysis_crud_routes import router as analysis_crud_router
from auth_routes import router as auth_router
from collection_routes import router as collection_router
from comparison_routes import router as comparison_router
from note_routes import router as note_router
from paper_routes import router as paper_router
from relationship_routes import router as relationship_router
from trends_routes import router as trends_router

# Create the FastAPI application FIRST
app = FastAPI(
    title="ResearchLens API",
    description="AI-powered Research Paper Analysis Platform",
    version="1.0.0"
)

DEFAULT_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5174",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
]


def _get_cors_origins() -> list[str]:
    extra = os.getenv("CORS_ORIGINS", "")
    origins = list(DEFAULT_CORS_ORIGINS)
    for item in extra.split(","):
        cleaned = item.strip().rstrip("/")
        if cleaned and cleaned != "*" and cleaned not in origins:
            origins.append(cleaned)
    return origins


# Configure CORS without wildcard origins so credentials remain safe
app.add_middleware(
    CORSMiddleware,
    allow_origins=_get_cors_origins(),
    allow_origin_regex=r"^http://(localhost|127\.0\.0\.1|\[::1\]):(517[0-9]|4173)$",
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=[
        "Authorization",
        "Content-Type",
        "Accept",
        "Origin",
        "X-Requested-With",
    ],
    allow_private_network=True,
)

# Register routers AFTER creating app
app.include_router(auth_router)
app.include_router(pdf_router)
app.include_router(analysis_router)
app.include_router(analysis_crud_router)
app.include_router(paper_router)
app.include_router(collection_router)
app.include_router(note_router)
app.include_router(comparison_router)
app.include_router(relationship_router)
app.include_router(trends_router)


@app.get("/")
def home():
    return {
        "message": "Welcome to ResearchLens!",
        "status": "Backend is running"
    }


@app.get("/api/health")
def health():
    return {
        "status": "healthy",
        "project": "ResearchLens"
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
