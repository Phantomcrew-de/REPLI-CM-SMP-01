#!/bin/sh
# REPLI CM SMP-01 lokal starten – sicherer Server nur auf 127.0.0.1
cd "$(dirname "$0")"
if command -v python3 >/dev/null 2>&1; then exec python3 serve.py "$@"
elif command -v python >/dev/null 2>&1; then exec python serve.py "$@"
else echo "Python 3 wird benötigt (https://www.python.org)"; exit 1; fi
