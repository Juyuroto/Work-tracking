FROM python:3.14-slim

WORKDIR /app

ENV PYTHONUNBUFFERED=1 DATA_DIR=/app/data

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

RUN useradd --system --uid 1000 app && mkdir -p /app/data && chown app /app/data

COPY . .

USER app

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
