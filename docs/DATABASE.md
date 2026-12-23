# Database Guide

## Current Local Default

PolyglotBench uses SQLite by default for local development:

`DATABASE_URL=sqlite:///./polyglotbench.db`

This keeps onboarding simple and does not require a separate database service.

## Why SQLite for Development

- Zero setup for local contributors
- Works well for MVP and lightweight workflows
- Easy local file-based debugging

## PostgreSQL in Production

The backend is PostgreSQL-ready through `DATABASE_URL`. To use PostgreSQL, set:

`DATABASE_URL=postgresql+psycopg2://user:password@host:5432/polyglotbench`

The backend accepts either format:
- `postgresql://...`
- `postgresql+psycopg2://...`

The older `postgres://...` form also works. The backend converts it.

## Docker Compose PostgreSQL Notes

The root `docker-compose.yml` includes an optional `postgres` service:
- Image: `postgres:16-alpine`
- DB: `polyglotbench`
- User: `polyglotbench`
- Password: `polyglotbench`
- Volume: `postgres_data:/var/lib/postgresql/data`

The backend uses SQLite in compose unless you set `DATABASE_URL`. To run it with PostgreSQL:

```bash
docker compose --profile postgres up -d --wait postgres
DATABASE_URL=postgresql+psycopg2://polyglotbench:polyglotbench@postgres:5432/polyglotbench docker compose up --build backend frontend
```

The default password is for local testing only. Set `POSTGRES_PASSWORD` to use your own.

## Current Migration Limitation

The app currently creates tables with SQLAlchemy `Base.metadata.create_all(...)`.
It does not yet use Alembic-managed schema migrations.

## Recommended Future Improvement

Before serious production rollout, add Alembic migrations for versioned schema changes, safer rollbacks, and predictable release workflows.
