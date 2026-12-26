# Build from the project folder:  docker compose -f deploy/compose.yml up -d --build
FROM node:22-slim AS web
WORKDIR /app/web
COPY web/package.json web/package-lock.json web/.npmrc ./
RUN npm ci --ignore-scripts
COPY web/ ./
RUN npm run build

FROM python:3.12-slim
WORKDIR /app
COPY server/requirements.txt server/
RUN pip install --no-cache-dir --require-hashes -r server/requirements.txt
COPY run.py ./
COPY server/unscriptia server/unscriptia
COPY --from=web /app/web/dist web/dist
RUN useradd -r -u 10001 town && mkdir /data && chown town /data
USER town
ENV UNSCRIPTIA_DOCKER=1 UNSCRIPTIA_MODE=public UNSCRIPTIA_DATA=/data PYTHONUNBUFFERED=1
VOLUME /data
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=4s --start-period=40s CMD python -c "import urllib.request as u;u.urlopen('http://127.0.0.1:8000/api/health',timeout=3)"
CMD ["python", "run.py"]
