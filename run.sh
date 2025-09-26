#!/usr/bin/env bash
cd "$(dirname "$0")/src"
exec ../venv/bin/python -m uvicorn server:app --reload --host 0.0.0.0 --port 8000
