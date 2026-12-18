#!/usr/bin/env bash
# Renders docs/images/demo.png and docs/images/demo.gif from the demo report (needs ImageMagick and a monospace font).
set -euo pipefail
cd "$(dirname "$0")/.."
FONT="${FONT:-/usr/share/fonts/TTF/JetBrainsMonoNerdFontMono-Regular.ttf}"
TMP="$(mktemp -d)"
{ echo '$ node src/cli.js --demo'; node src/cli.js --demo; } > "$TMP/out.txt"
render() { convert -size 1180x -background '#0f1419' -fill '#d6deeb' -font "$FONT" -pointsize 17 -interline-spacing 3 caption:@"$1" -bordercolor '#0f1419' -border 26 "$2"; }
render "$TMP/out.txt" docs/images/demo.png
TOTAL=$(wc -l < "$TMP/out.txt"); N=0; FRAMES=()
for END in $(seq 6 6 "$TOTAL") "$TOTAL"; do
  head -n "$END" "$TMP/out.txt" > "$TMP/f$N.txt"; render "$TMP/f$N.txt" "$TMP/f$N.png"; FRAMES+=("$TMP/f$N.png"); N=$((N+1))
done
H=$(identify -format %h "$TMP/f$((N-1)).png")
for f in "${FRAMES[@]}"; do convert "$f" -background '#0f1419' -gravity north -extent "1232x${H}" "$f"; done
convert -delay 70 "${FRAMES[@]:0:$((N-1))}" -delay 400 "${FRAMES[$((N-1))]}" -loop 0 -layers Optimize docs/images/demo.gif
rm -rf "$TMP"
echo "wrote docs/images/demo.png and docs/images/demo.gif"
