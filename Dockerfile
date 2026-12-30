FROM node:24-bookworm-slim AS web
WORKDIR /web
COPY apps/web/package*.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY apps/web/ ./
RUN npm run build

FROM python:3.12-slim-bookworm
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 STATIC_DIR=/dashboard
WORKDIR /api
COPY apps/api/requirements.txt .
RUN --mount=type=cache,target=/root/.cache/pip pip install -r requirements.txt && useradd --create-home pilot
COPY apps/api/ ./
COPY --from=web /web/dist /dashboard
USER pilot
CMD ["uvicorn","app.main:app","--host","0.0.0.0","--port","3000"]
