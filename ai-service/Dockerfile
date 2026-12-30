FROM python:3.13-slim AS base
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 MODEL_DIR=/models
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
# The search model is part of the image, so nothing has to be downloaded when the service starts.
RUN python -c "from fastembed import TextEmbedding; TextEmbedding('sentence-transformers/all-MiniLM-L6-v2', cache_dir='/models')" && chmod -R a+rwX /models
ENV HF_HUB_OFFLINE=1
COPY *.py ./

# docker build --target test ai-service
FROM base AS test
RUN pip install --no-cache-dir pytest==9.*
COPY tests tests
RUN python -m pytest -q

FROM base
RUN useradd --create-home app
USER app
# One process with threads: the work is mostly waiting for the AI, and the search model is in memory only once.
CMD ["sh", "-c", "exec gunicorn --bind 0.0.0.0:${PORT:-5000} --threads 8 --timeout 100 app:app"]
