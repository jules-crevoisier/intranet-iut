FROM python:3.13-slim
WORKDIR /app
COPY pyproject.toml ./
COPY src ./src
RUN pip install --no-cache-dir .
ENV SOLVEUR_JOBS_PARALLELES=2
EXPOSE 8000
CMD ["uvicorn", "solveur_edt.api:app", "--host", "0.0.0.0", "--port", "8000"]
