FROM python:3.12-alpine

ENV PYTHONUNBUFFERED=1 \
    UV_LINK_MODE=copy \
    UV_COMPILE_BYTECODE=1

RUN apk update && apk upgrade --no-cache

COPY --from=ghcr.io/astral-sh/uv:0.11.8 /uv /usr/local/bin/uv

WORKDIR /app
COPY pyproject.toml uv.lock /app/
RUN uv sync --locked

# bootstrap
COPY alembic.ini entrypoint.sh main.py /app/
COPY alembic /app/alembic
COPY app /app/app
COPY data /app/data
WORKDIR /app
RUN adduser -D -u 1000 appuser && chown -R 1000:1000 /app
USER 1000
CMD ["./entrypoint.sh"]
