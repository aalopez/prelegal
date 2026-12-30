"""All JSON API routes live under ``/api``."""

from fastapi import APIRouter

from app.api import auth, chat, documents, health

api_router = APIRouter(prefix="/api")
api_router.include_router(health.router)
api_router.include_router(chat.router)
api_router.include_router(auth.router)
api_router.include_router(documents.router)
