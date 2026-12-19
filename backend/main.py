"""FastAPI application entry point for SentinelX."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from config import get_settings
from database.seed import init_and_seed
from routes import (
    approval_routes,
    auth_routes,
    event_routes,
    incident_routes,
    memory_routes,
    report_routes,
    system_routes,
    user_routes,
)

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    if settings.SEED_DEMO_DATA:
        init_and_seed()
    yield


app = FastAPI(
    title="SentinelX API",
    description="Agentic AI-Powered Cybersecurity Investigation and Response Platform",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_routes.router)
app.include_router(user_routes.router)
app.include_router(event_routes.router)
app.include_router(incident_routes.router)
app.include_router(memory_routes.router)
app.include_router(approval_routes.router)
app.include_router(report_routes.router)
app.include_router(system_routes.router)


@app.get("/api/health")
def health_check():
    return {
        "status": "healthy",
        "service": settings.APP_NAME,
        "environment": settings.APP_ENV,
    }
