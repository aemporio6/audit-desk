#!/bin/bash
# Audit Desk API: runs index.php on PHP's own server with SQLite and a fake Google check. No network, no MySQL needed.
set -u; cd "$(dirname "$0")/.."; T=$(mktemp -d); fails=0
cat > "$T/config.php" <<PHP
<?php return ['dsn' => 'sqlite:$T/ad.db', 'owners' => ['owner@example.com'], 'google_client_id' => 'cid',
  'google_tokeninfo' => function (\$t) { return \$t === 'good' ? ['email' => 'owner@example.com', 'aud' => 'cid'] : (\$t === 'other' ? ['email' => 'x@example.com', 'aud' => 'cid'] : (\$t === 'va' ? ['email' => 'va@example.com', 'aud' => 'cid'] : (\$t === 'partner' ? ['email' => 'p@example.com', 'aud' => 'cid'] : null))); },
  'mo_http' => function (\$m, \$u, \$k, \$b) { if (str_ends_with(\$u, '/ping')) return ['code' => 200, 'json' => ['ok' => true], 'error' => '']; if (str_ends_with(\$u, '/export')) return ['code' => 200, 'json' => ['ok' => true, 'data' => ['orders' => [1,2,3]]], 'error' => '']; return ['code' => 200, 'json' => ['ok' => true, 'got' => count((array)(\$b['data'] ?? []))], 'error' => '']; },
  'origins' => ['https://audit.moreorderz.com'], 'backup_dir' => '$T/backups', ];
PHP
AD_CONFIG="$T/config.php" php api/index.php install >/dev/null || { echo "FAIL install"; exit 1; }
AD_CONFIG="$T/config.php" php -S 127.0.0.1:8907 -t api api/index.php >/dev/null 2>&1 & PID=$!; sleep 0.7
B=http://127.0.0.1:8907/index.php?r=
c() { curl -s "$@"; }
ok() { if echo "$2" | grep -q "$3"; then echo "PASS $1"; else echo "FAIL $1: $2"; fails=$((fails+1)); fi; }
ok "health without data" "$(c ${B}health)" '"has_data":false'
ok "no sign-in is refused" "$(c ${B}state)" 'sign_in'
ok "other Google account refused" "$(c -H 'Authorization: Bearer other' ${B}state)" 'not_allowed'
ok "bad token refused" "$(c -H 'Authorization: Bearer bad' ${B}state)" 'not_allowed'
ok "first save" "$(c -X PUT -H 'Authorization: Bearer good' -d '{"data":{"acc":[{"id":"a"},{"id":"b"}],"locks":{"a|2026-11":{}}},"note":"first"}' ${B}state)" '"version":1'
ok "same data again is not a new version" "$(c -X PUT -H 'Authorization: Bearer good' -d '{"data":{"acc":[{"id":"a"},{"id":"b"}],"locks":{"a|2026-11":{}}}}' ${B}state)" '"same":true'
ok "old base version refused" "$(c -X PUT -H 'Authorization: Bearer good' -d '{"data":{"acc":[]},"base_version":0}' ${B}state)" 'newer_on_server'
ok "second save" "$(c -X PUT -H 'Authorization: Bearer good' -d '{"data":{"acc":[{"id":"a"}]},"base_version":1}' ${B}state)" '"version":2'
ok "read back" "$(c -H 'Authorization: Bearer good' ${B}state)" '"accounts":1'
ok "history kept" "$(c -H 'Authorization: Bearer good' ${B}history)" '"version":1'
ok "bring back version 1" "$(c -X POST -H 'Authorization: Bearer good' -d '{"version":1}' ${B}restore)" '"version":3'
ok "change log" "$(c -H 'Authorization: Bearer good' ${B}log)" 'brought back version 1'
ok "locked data kept as text" "$(c -X PUT -H 'Authorization: Bearer good' -d '{"data":"{\"enc\":1}","encrypted":true}' ${B}state)" '"version":4'
c -X POST -H 'Authorization: Bearer good' -d '{"version":3}' ${B}restore >/dev/null
K=$(c -X POST -H 'Authorization: Bearer good' -d '{"name":"Test read"}' ${B}keys | php -r 'echo json_decode(stream_get_contents(STDIN),true)["key"];')
ok "key made" "$K" 'adk_'
ok "read key can export" "$(c -H "X-Api-Key: $K" ${B}export)" '"source":"Audit Desk"'
ok "read key cannot write" "$(c -X PUT -H "X-Api-Key: $K" -d '{"data":{}}' ${B}state)" 'read_only'
ok "read key cannot make keys" "$(c -X POST -H "X-Api-Key: $K" -d '{}' ${B}keys)" 'owner_only'
ID=$(c -H 'Authorization: Bearer good' ${B}keys | php -r 'echo json_decode(stream_get_contents(STDIN),true)["keys"][0]["id"];')
c -X DELETE -H 'Authorization: Bearer good' ${B}keys/$ID >/dev/null
ok "switched-off key refused" "$(c -H "X-Api-Key: $K" ${B}export)" 'bad_key'
W=$(c -X POST -H 'Authorization: Bearer good' -d '{"name":"Writer","can_write":true}' ${B}keys | php -r 'echo json_decode(stream_get_contents(STDIN),true)["key"];')
ok "import preview" "$(c -X POST -H "X-Api-Key: $W" -d '{"preview":true,"data":{"orders":[1,2]}}' ${B}import)" '"preview":true'
ok "import keeps data apart" "$(c -X POST -H "X-Api-Key: $W" -d '{"source":"test","data":{"orders":[1,2]}}' ${B}import)" '"connections":1'
ok "import did not remove accounts" "$(c -H 'Authorization: Bearer good' ${B}state)" '"accounts":2'
ok "MoreOrderz needs settings first" "$(c -X POST -H 'Authorization: Bearer good' -d '{}' ${B}connect/moreorderz/test)" 'mo_not_set'
ok "MoreOrderz http only refused" "$(c -X POST -H 'Authorization: Bearer good' -d '{"url":"http://x.com","key":"k"}' ${B}connect/moreorderz)" 'bad_url'
c -X POST -H 'Authorization: Bearer good' -d '{"url":"https://app.moreorderz.com","key":"mokey123"}' ${B}connect/moreorderz >/dev/null
ok "MoreOrderz settings hide the key" "$(c -H 'Authorization: Bearer good' ${B}connect/moreorderz)" '"key_tail":"y123"'
ok "MoreOrderz test" "$(c -X POST -H 'Authorization: Bearer good' -d '{}' ${B}connect/moreorderz/test)" 'MoreOrderz answered'
ok "MoreOrderz send preview" "$(c -X POST -H 'Authorization: Bearer good' -d '{"preview":true}' ${B}connect/moreorderz/send)" '"preview":true'
ok "MoreOrderz send" "$(c -X POST -H 'Authorization: Bearer good' -d '{}' ${B}connect/moreorderz/send)" 'Sent to MoreOrderz'
ok "MoreOrderz bring" "$(c -X POST -H 'Authorization: Bearer good' -d '{}' ${B}connect/moreorderz/bring)" 'nothing replaced'
ok "CORS for the tool's address" "$(c -i -H 'Origin: https://audit.moreorderz.com' ${B}health)" 'Access-Control-Allow-Origin: https://audit.moreorderz.com'
ok "no CORS for others" "$(c -i -H 'Origin: https://evil.example' ${B}health | grep -c Access-Control || true)" '^0'
ok "save keeps {} and [] exactly" "$(c -X PUT -H 'Authorization: Bearer good' -d '{"data":{"a":{},"b":[],"c":1.0,"d":"é/x","acc":{"data":[1,2,3],"at":"t"}}}' ${B}state)" '"accounts":3'
ok "read back exactly as sent" "$(c -H 'Authorization: Bearer good' ${B}state)" '"data":{"a":{},"b":\[\],"c":1.0,"d":"é/x","acc":{"data":\[1,2,3\],"at":"t"}}'
ok "backup now" "$(c -X POST -H 'Authorization: Bearer good' -d '{}' ${B}backups/now)" '"sha256"'
AD_CONFIG="$T/config.php" php api/index.php backup 2025-01-01 >/dev/null
ok "backup list (today + a yearly one)" "$(c -H 'Authorization: Bearer good' ${B}backups)" '"kind":"yearly"'
ok "a key can list backups (for the helper)" "$(c -H "X-Api-Key: $W" ${B}backups)" '"backups"'
ok "a key cannot make or bring back backups" "$(c -X POST -H "X-Api-Key: $W" -d '{}' ${B}backups/now)" 'owner_only'
ok "no secrets in a backup" "$(gzip -dc $T/backups/ad-$(date -u +%F).json.gz | grep -c mokey123 || true)" '^0'
D=$(date -u +%F)
ok "backup download" "$(c -s -o $T/dl.gz -w '%{http_code}' -H 'Authorization: Bearer good' ${B}backups/$D/file; gzip -dc $T/dl.gz | head -c 40)" '200{"backup_of":"Audit Desk"'
c -X PUT -H 'Authorization: Bearer good' -d '{"data":{"acc":{"data":[1],"at":"t"}}}' ${B}state >/dev/null
ok "restore preview shows numbers first" "$(c -X POST -H 'Authorization: Bearer good' -d '{"preview":true}' ${B}backups/$D/restore)" '"preview":true'
ok "restore brings the day back" "$(c -X POST -H 'Authorization: Bearer good' -d '{}' ${B}backups/$D/restore)" '"accounts":3'
ok "restore is logged" "$(c -H 'Authorization: Bearer good' ${B}log)" 'brought back the backup of'
ok "no backup for a missing day" "$(c -X POST -H 'Authorization: Bearer good' -d '{}' ${B}backups/2001-01-01/restore)" 'no_backup'
ok "owner: who am I" "$(c -H 'Authorization: Bearer good' ${B}me)" '"role":"owner"'
ok "unknown Google account still refused" "$(c -H 'Authorization: Bearer va' ${B}me)" 'not_allowed'
ok "add a VA" "$(c -X POST -H 'Authorization: Bearer good' -d '{"email":"VA@example.com","role":"va","accounts":["biz"],"name":"Waqas"}' ${B}users)" '"ok":true'
ok "add a partner" "$(c -X POST -H 'Authorization: Bearer good' -d '{"email":"p@example.com","role":"partner"}' ${B}users)" '"ok":true'
ok "wrong role refused" "$(c -X POST -H 'Authorization: Bearer good' -d '{"email":"z@example.com","role":"boss"}' ${B}users)" 'bad_role'
ok "VA: who am I" "$(c -H 'Authorization: Bearer va' ${B}me)" '"role":"va"'
ok "VA cannot read all the data" "$(c -H 'Authorization: Bearer va' ${B}state)" 'role_cannot_read'
ok "VA cannot export" "$(c -H 'Authorization: Bearer va' ${B}export)" 'role_cannot_read'
ok "VA cannot save" "$(c -X PUT -H 'Authorization: Bearer va' -d '{"data":{}}' ${B}state)" 'read_only'
ok "VA cannot see backups" "$(c -H 'Authorization: Bearer va' ${B}backups)" 'owner_only'
ok "VA cannot add people" "$(c -X POST -H 'Authorization: Bearer va' -d '{"email":"q@example.com","role":"va"}' ${B}users)" 'owner_only'
ok "partner can read" "$(c -H 'Authorization: Bearer partner' ${B}state)" '"ok":true'
ok "partner cannot save" "$(c -X PUT -H 'Authorization: Bearer partner' -d '{"data":{}}' ${B}state)" 'read_only'
ok "team list" "$(c -H 'Authorization: Bearer good' ${B}users)" 'va@example.com'
c -X DELETE -H 'Authorization: Bearer good' ${B}users/va%40example.com >/dev/null
ok "switched-off VA refused" "$(c -H 'Authorization: Bearer va' ${B}me)" 'not_allowed'
for i in 1 2 3 4 5; do c -H 'Authorization: Bearer bad' ${B}state >/dev/null; done
ok "access log: refused sign-ins counted and alerted" "$(c -H 'Authorization: Bearer good' ${B}access)" 'refused sign-ins in the last 24 hours'
ok "access log lists calls with who and answer" "$(c -H 'Authorization: Bearer good' ${B}access)" '"route":"/state","status":403'
ok "a key sees only the access summary" "$(c -H "X-Api-Key: $W" ${B}access | grep -c '"last"' || true)" '^0'
ok "partner cannot see the access log" "$(c -H 'Authorization: Bearer partner' ${B}access)" 'owner_only'
ok "tool errors are kept" "$(c -X POST -H 'Authorization: Bearer good' -d '{"ver":"3.16.0","errors":[{"where":"glass","m":"x is 12"},{"where":"glass","m":"x is 13"}]}' ${B}errors)" '"kept":2'
ok "same error counted once a day" "$(c -H 'Authorization: Bearer good' ${B}errors)" '"n":2'
ok "a key cannot read errors" "$(c -H "X-Api-Key: $W" ${B}errors)" 'owner_only'
H=$(c -X POST -H 'Authorization: Bearer good' -d '{"name":"Cloudflare helper (test)"}' ${B}keys | php -r 'echo json_decode(stream_get_contents(STDIN),true)["key"];')
ok "night: helper hands over the Drive pass" "$(c -X POST -H "X-Api-Key: $H" -d '{"access_token":"good"}' ${B}night/token)" '"ok":true'
ok "night: another key may not" "$(c -X POST -H "X-Api-Key: $W" -d '{"access_token":"good"}' ${B}night/token)" 'helper_only'
ok "night: a pass of another Google account refused" "$(c -X POST -H "X-Api-Key: $H" -d '{"access_token":"other"}' ${B}night/token)" 'bad_token'
AD_CONFIG="$T/config.php" php api/index.php nightkey http://127.0.0.1:8907 >/dev/null
ok "night: key file made, only for the owner of the server account" "$(stat -c %a $T/night.json)" '^600$'
ok "night: other keys cannot take the job" "$(c -H "X-Api-Key: $W" ${B}night/job)" 'night_only'
NK=$(php -r 'echo json_decode(file_get_contents($argv[1]),true)["key"];' $T/night.json)
c -X PUT -H 'Authorization: Bearer good' -d '{"data":{"acc":{"data":[],"at":"t"},"locks":{"data":{},"at":"t"}}}' ${B}state >/dev/null
ok "night: the job gets the data and the pass" "$(c -H "X-Api-Key: $NK" ${B}night/job)" '"token":"good"'
AD_NIGHT_CONFIG=$T/night.json node server/night/night.js --fake-drive test/golden/data > $T/night.log 2>&1
ok "night: the tool's own audit ran on the server (golden profits)" "$(c -H 'Authorization: Bearer good' ${B}night)" '"month":"2026-10","sales":24944,"profit":7625'
ok "night: ledger proven in the night run" "$(c -H 'Authorization: Bearer good' ${B}night)" '"ledgerAllOk":true'
ok "night: the pass is thrown away after the run" "$(c -H "X-Api-Key: $NK" ${B}night/job)" '"token":null'
ok "night: run by hand needs a Drive pass first" "$(c -X POST -H 'Authorization: Bearer good' -d '{}' ${B}night/run)" 'no_pass'
c -X POST -H "X-Api-Key: $H" -d '{"access_token":"good"}' ${B}night/token >/dev/null
ok "night: owner can start it by hand" "$(c -X POST -H 'Authorization: Bearer good' -d '{}' ${B}night/run)" 'starts on the server within 15 minutes'
ok "night: a key cannot start it" "$(c -X POST -H "X-Api-Key: $H" -d '{}' ${B}night/run)" 'owner_only'
ok "night: the helper (a key) can read the result for the morning email" "$(c -H "X-Api-Key: $H" ${B}night)" '"files":3'
ok "night: no Drive pass in backups" "$(c -X POST -H 'Authorization: Bearer good' -d '{}' ${B}backups/now >/dev/null; gzip -dc $T/backups/ad-$(date -u +%F).json.gz | grep -c night_token || true)" '^0'
ok "unknown address" "$(c ${B}nothing)" 'not_found'
# the hisab book
ok "hisab: a stranger may not read it" "$(c -H 'Authorization: Bearer other' ${B}hisab)" '"ok":false'
ok "hisab: first version kept" "$(c -X POST -H 'Authorization: Bearer good' -d '{"sheets":[{"acct":"a","month":"2026-10","fp":"f1","profit":100,"sales":500,"lines":[["sale","sales","2026-10-01",500]]},{"acct":"","month":"x","fp":""}]}' ${B}hisab)" '"new":1,"same":0,"changed":0,"kept_locked":0,"bad":1'
ok "hisab: a change is a new version with the reason" "$(c -X POST -H 'Authorization: Bearer good' -d '{"sheets":[{"acct":"a","month":"2026-10","fp":"f2","profit":90,"sales":500,"reason":"changed file","locked":true}]}' ${B}hisab)" '"changed":1'
ok "hisab: a locked month is not replaced" "$(c -X POST -H 'Authorization: Bearer good' -d '{"sheets":[{"acct":"a","month":"2026-10","fp":"f3","profit":1,"locked":true}]}' ${B}hisab)" '"kept_locked":1'
ok "hisab: both versions are there, the old one with its lines" "$(c -H 'Authorization: Bearer good' ${B}hisab/a/2026-10/1)" '"profit":100.*"lines":\[\["sale"'
ok "hisab: a key of another program may not write it" "$(c -X POST -H "X-Api-Key: $W" -d '{"sheets":[]}' ${B}hisab)" 'owner_only'
ok "hisab: the night job wrote its own sums" "$(c -H 'Authorization: Bearer good' ${B}hisab)" '"month":"2026-10","ver":1.*"profit":7625'
# journal: lines with a hash chain; the same line twice is kept once; a changed old line is found
ok "journal: lines added" "$(c -X POST -H 'Authorization: Bearer good' -d '{"lines":[{"id":"x1","kind":"cost","ref":"12-34567-89012","old":"","new":"4.20","why":"AliExpress order"},{"id":"x2","kind":"lock","ref":"a 2026-10","new":"locked"}]}' ${B}journal)" '"added":2'
ok "journal: same line again not added" "$(c -X POST -H 'Authorization: Bearer good' -d '{"lines":[{"id":"x1","kind":"cost","ref":"12-34567-89012","new":"4.20"}]}' ${B}journal)" '"already":1'
ok "journal: chain is whole" "$(c -H 'Authorization: Bearer good' ${B}journal)" '"ok":true,"lines":2'
php -r '$d=new PDO("sqlite:'"$T"'/ad.db"); $d->exec("UPDATE ad_journal SET new_v=\"9.99\" WHERE client_id=\"x1\"");'
ok "journal: a changed old line is found" "$(c -H 'Authorization: Bearer good' ${B}journal)" '"broken_at":1'
# rate limits: many refused sign-ins from one address are told to wait; the owner is never refused by them
for i in $(seq 1 22); do c -H 'Authorization: Bearer bad' ${B}state >/dev/null; done
ok "many refused sign-ins: told to wait" "$(c -H 'Authorization: Bearer bad' ${B}state)" 'too_many_refused'
ok "owner still gets in after the refusals" "$(c -H 'Authorization: Bearer good' ${B}state)" '"ok":true'
kill $PID; rm -rf "$T"
[ $fails = 0 ] && echo "ALL API TESTS PASS" || { echo "$fails API TESTS FAILED"; exit 1; }
