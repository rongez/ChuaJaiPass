#!/bin/sh
# Prints docs/spec/technical-specification.html to a PDF with headless Chrome.
# Usage: docs/spec/build.sh [output.pdf]
set -e
dir=$(cd "$(dirname "$0")" && pwd)
out=${1:-"$dir/ChuaJai-Pass-Technical-Specification.pdf"}
chrome=${CHROME:-"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"}
"$chrome" --headless=new --disable-gpu --no-pdf-header-footer --allow-file-access-from-files \
 --print-to-pdf="$out" "file://$dir/technical-specification.html" 2>/dev/null
echo "$out"
