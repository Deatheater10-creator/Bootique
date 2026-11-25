# DEVLOG

## 2026-11-25 — ai-pipeline task 1.1: `.env.example`

- **Built:** `.env.example` listing every environment variable of the pipeline (mock mode, Gemini, Vertex AI, Tripo, token secret, Upstash/KV, per-visitor, per-IP and global limits, mock delays), all empty except `MOCK_AI=1`, `TRIPO_MODEL_VERSION=v3.1-20260211`, `GOOGLE_CLOUD_LOCATION=global`. Confirmed `.gitignore` already excludes `.env.local`.
- **Mocked / not done:** nothing is wired up yet. No code reads these variables; limit defaults will live in code.
- **How Kiro helped:** Kiro read the requirements and design, chose the six per-visitor/per-IP limit names, and wrote the file and this entry.
