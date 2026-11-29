#!/usr/bin/env bash
# SEEDFALL — shoot all shots in shots.json (or a filtered subset as args) with
# system chromium-browser headless. Uses ?shot= staging + __shotReady, retrying
# until the staged frame is live. Output goes to game/screenshots/.
set -u
cd "$(dirname "$0")" || exit 1   # repo root (script lives there)
mkdir -p game/screenshots

PORT="${PORT:-8123}"
BASE="http://127.0.0.1:${PORT}"
OUT="game/screenshots"

# emit "name<TAB>query" lines; optional args filter by shot name
node -e '
  const fs = require("fs");
  const want = process.argv.slice(1);
  for (const s of JSON.parse(fs.readFileSync("shots.json", "utf8")))
    if (!want.length || want.includes(s.name)) console.log(s.name + "\t" + s.query);
' "$@" > /tmp/seedfall-shots.txt

CHROME="${CHROME:-$HOME/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome}"

any_fail=0
while IFS=$'\t' read -r name query; do
  [ -z "${name:-}" ] && continue
  target="$OUT/$name"
  echo "SHOOT $name  $query"
  rm -f "$target"
  attempt=1
  while :; do
    timeout 25 "$CHROME" --headless=new --no-sandbox --enable-unsafe-swiftshader --use-angle=swiftshader \
      --window-size=1600,900 --hide-scrollbars \
      --virtual-time-budget=8000 \
      --screenshot="$PWD/$target" \
      "${BASE}/index.html${query}" >/dev/null 2>&1
    rc=$?
    if [ $rc -eq 0 ] && [ -s "$target" ]; then
      echo "  ok (attempt $attempt) -> $target"
      break
    elif [ "$attempt" -ge 3 ]; then
      echo "  FAIL rc=$rc after $attempt attempts"
      any_fail=1
      break
    fi
    attempt=$((attempt + 1))
  done
done < /tmp/seedfall-shots.txt
exit $any_fail
