FROM python:3.13-slim

WORKDIR /app

RUN useradd --create-home --shell /bin/bash appuser \
    && mkdir -p /var/data \
    && chown -R appuser:appuser /var/data /app

COPY --chown=appuser:appuser requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY --chown=appuser:appuser server.py vocab_quiz.html admin.html admin_support.html ./
COPY --chown=appuser:appuser backend ./backend
COPY --chown=appuser:appuser static ./static

USER appuser

ENV HOST=0.0.0.0 \
    PORT=8080 \
    DATA_DIR=/var/data \
    PYTHONUNBUFFERED=1

EXPOSE 8080

CMD ["python", "server.py"]
