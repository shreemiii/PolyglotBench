FROM python:3.11-slim

WORKDIR /app

# Keep tokenizer files inside the image so they are not downloaded at run time.
ENV PYTHONUNBUFFERED=1 \
    HF_HOME=/app/.tokenizers/huggingface \
    TIKTOKEN_CACHE_DIR=/app/.tokenizers/tiktoken

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app
RUN python -m app.services.tokenizer_service

EXPOSE 8000

# Hosts such as Render choose the port through $PORT.
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
