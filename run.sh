#!/usr/bin/env bash
set -euo pipefail

# One-command build, JUnit 5 test, and CLI execution script for Personal Finance Tracker (Java 21 + Maven).
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

if ! command -v java >/dev/null 2>&1; then
  echo "[ERROR] Java 21 is required but 'java' was not found on PATH." >&2
  exit 1
fi

if ! command -v mvn >/dev/null 2>&1; then
  echo "[ERROR] Maven is required but 'mvn' was not found on PATH." >&2
  exit 1
fi

JAVA_MAJOR="$(java -version 2>&1 | awk -F'["\\.]' '/version/ {print ($2 == "1" ? $3 : $2); exit}')"
if [[ -n "$JAVA_MAJOR" && "$JAVA_MAJOR" -lt 21 ]]; then
  echo "[ERROR] Java 21+ is required (detected Java $JAVA_MAJOR)." >&2
  exit 1
fi

echo "==> Running JUnit 5 test suite (including 65,000-entry timing budget checks)..."
mvn -B -ntp test

echo ""
echo "==> Running Personal Finance Tracker CLI..."
CLI_ARGS="${*:-"--category UTILITIES --sample 5"}"
mvn -B -ntp exec:java -Dexec.args="$CLI_ARGS"
