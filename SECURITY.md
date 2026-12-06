# Security Policy — CineTicket

## Security Architecture

- **Parameterized SQL:** All PostgreSQL queries use parameterized placeholders (`$1, $2, ...`) via `pg`.
- **Password & Token Hygiene:** Passwords are hashed with `bcrypt`; password-reset tokens are hashed with SHA-256 before storage; sessions use signed JWTs.
- **Environment Isolation:** Secrets (`DATABASE_URL`, `JWT_SECRET`, `RAZORPAY_KEY_SECRET`, `BREVO_API_KEY`) are loaded via environment variables and excluded via `.gitignore`.
- **Test Route Guard:** Internal authorization test endpoints (`/test/*`) are mounted only when `NODE_ENV !== 'production'`.
- **Demo Credentials Scope:** `demo-credentials.txt` lists dedicated sandbox/evaluator credentials for the hosted demo only and does not expose production infrastructure secrets.

## Reporting a Vulnerability

If you discover a security vulnerability, please do not open a public issue with exploit details. Contact the maintainer directly at [karthiknamasani@gmail.com](mailto:karthiknamasani@gmail.com) with reproduction steps and impact details.
