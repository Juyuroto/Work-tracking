#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$(readlink -f "$0")")/formulaire"

[[ -x .venv/bin/python ]] || { echo "venv absent : python3 -m venv .venv && .venv/bin/pip install -r requirements.txt" >&2; exit 1; }

exec .venv/bin/python formulaire.py
