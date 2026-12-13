"""JSON API, mounted under /api."""

from fastapi import APIRouter, HTTPException


def build_api_router() -> APIRouter:
    router = APIRouter(prefix="/api")

    @router.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    # Keep last: unknown /api paths get a JSON 404 instead of falling through
    # to the static site's HTML 404 page.
    @router.api_route(
        "/{path:path}",
        methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        include_in_schema=False,
    )
    def not_found(path: str) -> None:
        raise HTTPException(status_code=404, detail="Not Found")

    return router
