#!/usr/bin/env bash
# Builds the Prelegal image and runs it at http://localhost:8000.
set -euo pipefail
cd "$(dirname "$0")/.."

docker build -t prelegal .
docker rm -f prelegal >/dev/null 2>&1 || true

env_args=()
if [ -f .env ]; then
  env_args=(--env-file .env)
else
  echo "warning: no .env file, so OPENROUTER_API_KEY is not set" >&2
fi

docker run -d --name prelegal -p 8000:8000 ${env_args[@]+"${env_args[@]}"} prelegal >/dev/null
echo "Prelegal is running at http://localhost:8000"
