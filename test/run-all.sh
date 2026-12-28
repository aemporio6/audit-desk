#!/usr/bin/env bash
# Release gate: every check must pass before a new version goes out.
# Optional: AD_PRIVATE=/folder/with/real/files+expected.json (kept outside the repo; may be several, separated by :)
set -u; cd "$(dirname "$0")/.."; export NODE_PATH="${NODE_PATH:-$(npm root -g)}"; F=0
step() { echo "== $1"; shift; if "$@"; then echo "   ok"; else echo "   FAILED"; F=1; fi; }
step "script syntax" node -e "const s=require('fs').readFileSync('index.html','utf8');let b=0;[...s.matchAll(/<script>([\s\S]*?)<\/script>/g)].forEach(x=>{try{new Function(x[1])}catch(e){console.log(e.message);b=1}});process.exit(b)"
step "engine on its own (lib/engine.js)" node test/engine.test.js
step "golden data is current" bash -c 'python3 test/golden/gen.py >/dev/null && git diff --quiet -- test/golden/expected.json'
step "screens and readers" node test/review.test.js
step "phone app files" node -e "require('vm').createScript(require('fs').readFileSync('sw.js','utf8'));const m=JSON.parse(require('fs').readFileSync('manifest.webmanifest','utf8'));if(!m.icons.every(i=>require('fs').existsSync(i.src)))throw 1"
step "Cloudflare helper" node test/helper.test.mjs
step "Night audit on the server = the tool's numbers" node test/night.test.js
step "Server API (Hostinger)" test/api.test.sh
step "Backup keep rule" php test/backup-keep.test.php
step "Server copy and connections in the tool" node test/server-ui.test.js
step "New audit page" node test/ws.test.js
step "two tabs: only one saves" node test/tabs.test.js
step "every new screen fits a phone (412 px)" node test/phone.test.js
step "new screens build (TypeScript check)" bash -c "cd app && npx tsc -b && npx vite build --logLevel error"
step "new screens show the engine's numbers" node test/next.test.js
step "hisab of every account: tiles = accounts = Excel = audit" node test/hisab.test.js
step "Google Drive in the tool and Start audit (pretend Google)" node test/drive.test.js
step "importer takes anything (zip, Word, picture, unknown) = same audit" node test/import.test.js
step "golden test (fake data)" node test/golden.test.js
step "VA cost higher than AliExpress is caught" node test/golden.test.js test/golden-va
for d in $(echo "${AD_PRIVATE:-}" | tr ':' ' '); do step "golden test ($d)" node test/golden.test.js "$d"; done
[ -n "${AD_PRIVATE:-}" ] && step "golden test, all accounts together" node test/golden.test.js "test/golden:${AD_PRIVATE}"
[ $F = 0 ] && echo "RELEASE GATE: ALL PASS" || { echo "RELEASE GATE: FAILED – do not release"; exit 1; }
