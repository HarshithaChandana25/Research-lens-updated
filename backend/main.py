from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

# Existing routers
from pdf_routes import router as pdf_router
from analysis_routes import router as analysis_router

# New authentication and database routers
from auth_routes import router as auth_router
from paper_routes import router as paper_router
from analysis_crud_routes import router as analyses_router
from collection_routes import router as collection_router
from note_routes import router as note_router
from comparison_routes import router as comparison_router
from relationship_routes import router as relationship_router
from trends_routes import router as trends_router


app = FastAPI(
    title="ResearchLens API",
    description="AI-powered Research Paper Analysis Platform",
    version="2.0.0"
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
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