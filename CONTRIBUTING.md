# Contributing to CineTicket

Thank you for your interest in contributing to **CineTicket** (`ticket-booking-system`).

## Development Workflow

1. Fork the repository and create a feature or fix branch from `main`:
   ```bash
   git checkout -b feat/your-feature-name
   ```
2. Install dependencies in the workspace root (`npm install`) or per package (`backend/`, `frontend/`).
3. Copy `.env.example` to `.env` in `backend/` (and root if needed) and configure local PostgreSQL credentials.
4. Keep changes scoped, preserve TypeScript strictness, and maintain parameterized SQL queries (`$1, $2, ...`) for all database access.
5. Run both test suites before opening a pull request:
   ```bash
   npm run test:backend
   npm run test:frontend
   ```
6. Open a pull request with a clear summary of changes, motivation, and test results.
