#!/bin/sh
# Audit Desk – put the latest GitHub version on Hostinger (audit.moreorderz.com).
# Touches ONLY ~/audit_desk and ~/domains/audit.moreorderz.com/public_html. Never MoreOrderz.
set -e
R="$HOME/audit_desk/repo"
W="$HOME/domains/audit.moreorderz.com/public_html"
[ -d "$R/.git" ] || git clone -q --depth 1 https://github.com/aemporio6/audit-desk.git "$R"
cd "$R"
if [ -z "${AD_REEXEC:-}" ]; then
  git fetch -q --depth 1 origin main
  git reset -q --hard origin/main
fi
# run the NEW copy of this script (a changed deploy script must take effect in the same run)
[ -z "${AD_REEXEC:-}" ] && AD_REEXEC=1 exec sh "$R/server/deploy.sh"
mkdir -p "$W/ocr"
cp -f index.html privacy.html manifest.webmanifest manifest-a.webmanifest sw.js "$W/"
mkdir -p "$W/icons" "$W/lib"; cp -rf icons/. "$W/icons/"; [ -d lib ] && cp -rf lib/. "$W/lib/"
cp -rf ocr/. "$W/ocr/"
if [ -d next ]; then rm -rf "$W/next"; mkdir -p "$W/next"; cp -rf next/. "$W/next/"; fi
if [ -d api ]; then mkdir -p "$W/api"; cp -rf api/. "$W/api/"; fi
cp -f server/htaccess "$W/.htaccess"
rm -f "$W/default.php"
php "$W/api/index.php" install >/dev/null 2>&1 || echo "note: install of new tables did not run"
# night audit (Node 22 on Hostinger): install its two packages when they changed; make its own key once
NODEBIN=/opt/alt/alt-nodejs22/root/usr/bin
if [ -x "$NODEBIN/node" ] && [ -f "$R/server/night/package-lock.json" ]; then
  L=$(sha1sum "$R/server/night/package-lock.json" | cut -c1-40)
  if [ ! -d "$R/server/night/node_modules" ] || [ "$(cat "$HOME/audit_desk/night.lock" 2>/dev/null)" != "$L" ]; then (cd "$R/server/night" && PATH="$NODEBIN:$PATH" npm ci --omit=dev --no-audit --no-fund >/dev/null 2>&1) && echo "$L" > "$HOME/audit_desk/night.lock" || echo "note: night audit packages not installed"; fi
  [ -f "$HOME/audit_desk/night.json" ] || php "$W/api/index.php" nightkey >/dev/null 2>&1 || echo "note: night key not made"
fi
echo "deployed $(git rev-parse --short HEAD) $(date -u +%FT%TZ)" | tee -a "$HOME/audit_desk/deploy.log"
