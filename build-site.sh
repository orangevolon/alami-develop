#!/usr/bin/env bash
set -euo pipefail

project_dir="$(cd "$(dirname "$0")" && pwd)"
cv_dir="$project_dir/cv"
pdf_name="Amir-Alami-CV.pdf"

if [[ ! -f "$cv_dir/cv.json" ]]; then
  echo 'Initialize the CV submodule with: git submodule update --init' >&2
  exit 1
fi

"$cv_dir/build-pdf.sh"
node "$project_dir/render-site.mjs"
cp "$cv_dir/out/$pdf_name" "$project_dir/public/$pdf_name"
