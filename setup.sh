#!/usr/bin/env bash
set -e

echo "Setting up recall..."

# 1. Create venv if it doesn't exist or is broken
if [ ! -d "venv" ] || [ ! -f "venv/bin/python" ]; then
  echo "Creating virtual environment..."
  rm -rf venv
  python3 -m venv venv
fi

# 2. Install dependencies
echo "Installing dependencies..."
venv/bin/python -m pip install -q -r requirements.txt

# 3. Pull Ollama model (skip if already present)
MODEL="llama3.2:3b"
if command -v ollama &> /dev/null; then
  if ! ollama list | grep -q "$MODEL"; then
    echo "Pulling $MODEL..."
    ollama pull "$MODEL"
  else
    echo "$MODEL already available."
  fi
else
  echo "WARNING: Ollama not found. Install from https://ollama.com"
fi

echo "Done. Run: ./run.sh"
