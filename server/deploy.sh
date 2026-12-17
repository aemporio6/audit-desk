#!/bin/sh
# Audit Desk – put the latest GitHub version on Hostinger (audit.moreorderz.com).
# Touches ONLY ~/audit_desk and ~/domains/audit.moreorderz.com/public_html. Never MoreOrderz.
set -e
R="$HOME/audit_desk/repo"
W="$HOME/domains/audit.moreorderz.com/public_html"
[ -d "$R/.git" ] || git clone -q --depth 1 https://github.com/aemporio6/audit-desk.git "$R"
cd "$R"
git fetch -q --depth 1 origin main
git reset -q --hard origin/main
# run the NEW copy of this script (a changed deploy script must take effect in the same run)
[ -z "${AD_REEXEC:-}" ] && AD_REEXEC=1 exec sh "$R/server/deploy.sh"
mkdir -p "$W/ocr"
cp -f index.html privacy.html manifest.webmanifest sw.js "$W/"
mkdir -p "$W/icons" "$W/lib"; cp -rf icons/. "$W/icons/"; [ -d lib ] && cp -rf lib/. "$W/lib/"
cp -rf ocr/. "$W/ocr/"
if [ -d api ]; then mkdir -p "$W/api"; cp -rf api/. "$W/api/"; fi
cp -f server/htaccess "$W/.htaccess"
rm -f "$W/default.php"
php "$W/api/index.php" install >/dev/null 2>&1 || echo "note: install of new tables did not run"
echo "deployed $(git rev-parse --short HEAD) $(date -u +%FT%TZ)" | tee -a "$HOME/audit_desk/deploy.log"
