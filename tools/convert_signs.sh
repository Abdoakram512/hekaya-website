#!/usr/bin/env bash
# Converts recorded transparent VP9 WebM Egyptian Sign Language clips to Safari-compatible HEVC-alpha .mov.
# Usage: bash tools/convert_signs.sh public/assets/signs
set -euo pipefail
DIR="${1:-public/assets/signs}"
if [ ! -d "$DIR" ]; then
  echo "Directory not found: $DIR"
  exit 1
fi
find "$DIR" -type f -name '*.webm' | while read -r src; do
  dst="${src%.webm}.mov"
  echo "Converting $src -> $dst"
  ffmpeg -v error -y -c:v libvpx-vp9 -i "$src" -c:v prores_ks -profile:v 4444 -pix_fmt yuva444p10le -an "$dst"
done
echo "Done! Tip: on macOS you can re-encode .mov with 'avconvert --preset PresetHEVC1920x1080WithAlpha' for smaller size."
