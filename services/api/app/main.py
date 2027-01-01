"""Main FastAPI application entry point for VayuBhoomi."""

from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1 import auth, city, community, intelligence, reports
from app.core.config import get_settings
from app.db.seed import seed_database
from app.db.session import AsyncSessionLocal, init_db
from app.ws.manager import telemetry_hub

settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    await init_db()
    async with AsyncSessionLocal() as session:
        await seed_database(session)
    telemetry_hub.start()
    yield
    await telemetry_hub.stop()


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description=(
        "Bengaluru Carbon × Waste Digital Twin API — combines BBMP zone emission mix, "
        "municipal waste-to-methane flows, real-time WebSocket telemetry, What-If policy simulation, "
        "30-day forecasting, anomaly detection, and 2-opt garbage truck route optimization."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_origin_regex=settings.CORS_ORIGIN_REGEX or None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount v1 routers
app.include_router(auth.router, prefix=settings.API_V1_PREFIX)
app.include_router(city.router, prefix=settings.API_V1_PREFIX)
app.include_router(intelligence.router, prefix=settings.API_V1_PREFIX)
app.include_router(community.router, prefix=settings.API_V1_PREFIX)
app.include_router(reports.router, prefix=settings.API_V1_PREFIX)


@app.get("/", tags=["Health"])
async def root():
    return {
        "name": "VayuBhoomi API",
        "city": "Bengaluru",
        "version": settings.VERSION,
        "docs": "/docs",
        "websocket": "/ws/live",
        "status": "online",
    }


@app.get("/health", tags=["Health"])
async def health():
    return {"status": "healthy", "active_ws_clients": len(telemetry_hub.active_connections)}


@app.websocket("/ws/live")
async def websocket_live(websocket: WebSocket):
    await telemetry_hub.connect(websocket)
    try:
        # Immediately push an initial telemetry snapshot on connect
        initial = await telemetry_hub.generate_tick()
        await websocket.send_json(initial)
        while True:
            # Keep socket alive; ignore client heartbeats cleanly
            await websocket.receive_text()
    except WebSocketDisconnect:
        telemetry_hub.disconnect(websocket)
    except Exception:
        telemetry_hub.disconnect(websocket)
