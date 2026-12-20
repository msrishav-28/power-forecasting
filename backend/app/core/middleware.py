import re
from time import perf_counter
from uuid import uuid4

from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.logging import logger

MAX_BODY = 64 * 1024


class BodyLimitMiddleware:
    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        length = Headers(scope=scope).get("content-length")
        rejected = JSONResponse({"detail": "Payload too large"}, status_code=413)
        if length and (len(length) > 20 or not length.isdecimal() or int(length) > MAX_BODY):
            return await rejected(scope, receive, send)

        # Bound the buffer before FastAPI parses JSON or catches receive errors as 400.
        body = bytearray()
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            chunk = message.get("body", b"")
            if len(body) + len(chunk) > MAX_BODY:
                return await rejected(scope, receive, send)
            body.extend(chunk)
            if not message.get("more_body"):
                break

        delivered = False

        async def replay() -> Message:
            nonlocal delivered
            if delivered:
                return await receive()
            delivered = True
            return {"type": "http.request", "body": bytes(body), "more_body": False}

        await self.app(scope, replay, send)


class RequestMiddleware:
    def __init__(self, app: ASGIApp, api_prefix: str):
        self.app = app
        self.prefix = api_prefix.rstrip("/") + "/"

    async def __call__(self, scope: Scope, receive: Receive, send: Send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        started = perf_counter()
        request_id = Headers(scope=scope).get("x-request-id", "")
        if not re.fullmatch(r"[A-Za-z0-9._:-]{1,128}", request_id):
            request_id = str(uuid4())
        scope.setdefault("state", {})["request_id"] = request_id
        status = None

        async def respond(message: Message):
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
                headers = MutableHeaders(scope=message)
                headers["X-Request-ID"] = request_id
                headers["X-Content-Type-Options"] = "nosniff"
                if scope["path"].startswith(self.prefix):
                    headers["Cache-Control"] = "no-store"
            await send(message)

        try:
            await self.app(scope, receive, respond)
        except Exception:
            if status is None:
                await JSONResponse({"detail": "Internal Server Error"}, 500)(scope, receive, respond)
            raise
        finally:
            logger.info({
                "request_id": request_id, "method": scope["method"], "path": scope["path"],
                "status_code": status or 500, "duration_ms": round((perf_counter() - started) * 1000, 2),
            })
