<?php
// Audit Desk API (Hostinger, audit.moreorderz.com/api/...)
// - keeps a second, versioned copy of the tool's data in the Audit Desk database (MySQL)
// - change log (who, when, what) and history (every saved version can be brought back)
// - API keys for connections (made by the owner in the tool, can be switched off)
// - MoreOrderz connector (send / bring data) – only when the owner sets it up
// Secrets never live here: the database password etc. are in ~/audit_desk/config.php (outside public_html).
declare(strict_types=1);

const AD_API_VERSION = '1.5.0';
const AD_MAX_BODY = 60 * 1024 * 1024; // 60 MB
const AD_KEEP_HISTORY = 300;
const AD_J = JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION;
// The data is kept exactly as the tool sent it: decoded as objects (never as PHP arrays), so {} stays {} and [] stays [].

function ad_config(): array {
  static $c = null; if ($c !== null) return $c;
  $f = getenv('AD_CONFIG') ?: dirname(__DIR__, 4) . '/audit_desk/config.php';
  if (!is_file($f)) { ad_out(503, ['ok' => false, 'error' => 'not_set_up', 'message' => 'The server is not set up yet.']); }
  $c = require $f; return $c;
}
function ad_out(int $code, array $body): void {
  http_response_code($code); header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store');
  echo json_encode($body, AD_J); exit;
}
function ad_fail(int $code, string $err, string $msg): void { ad_out($code, ['ok' => false, 'error' => $err, 'message' => $msg]); }
function ad_db(): PDO {
  static $db = null; if ($db) return $db; $c = ad_config();
  $db = new PDO($c['dsn'], $c['db_user'] ?? null, $c['db_pass'] ?? null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
  return $db;
}
function ad_is_mysql(): bool { return ad_db()->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql'; }
function ad_install(): array {
  $db = ad_db(); $ai = ad_is_mysql() ? 'BIGINT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
  $big = ad_is_mysql() ? 'LONGTEXT' : 'TEXT'; $eng = ad_is_mysql() ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' : '';
  $sql = [
    "CREATE TABLE IF NOT EXISTS ad_state (id INT PRIMARY KEY, version INT NOT NULL, data $big NOT NULL, encrypted TINYINT NOT NULL DEFAULT 0, counts TEXT, sha256 CHAR(64), saved_at VARCHAR(30) NOT NULL, saved_by VARCHAR(190))$eng",
    "CREATE TABLE IF NOT EXISTS ad_history (id $ai, version INT NOT NULL, data $big NOT NULL, encrypted TINYINT NOT NULL DEFAULT 0, counts TEXT, sha256 CHAR(64), saved_at VARCHAR(30) NOT NULL, saved_by VARCHAR(190), note VARCHAR(255))$eng",
    "CREATE TABLE IF NOT EXISTS ad_change_log (id $ai, at VARCHAR(30) NOT NULL, who VARCHAR(190), action VARCHAR(40) NOT NULL, detail TEXT)$eng",
    "CREATE TABLE IF NOT EXISTS ad_api_keys (id $ai, name VARCHAR(120) NOT NULL, key_hash CHAR(64) NOT NULL, key_tail VARCHAR(8) NOT NULL, can_write TINYINT NOT NULL DEFAULT 0, active TINYINT NOT NULL DEFAULT 1, created_at VARCHAR(30) NOT NULL, created_by VARCHAR(190), last_used VARCHAR(30))$eng",
    "CREATE TABLE IF NOT EXISTS ad_settings (k VARCHAR(80) PRIMARY KEY, v TEXT)$eng",
    "CREATE TABLE IF NOT EXISTS ad_users (email VARCHAR(190) PRIMARY KEY, name VARCHAR(120), role VARCHAR(20) NOT NULL, accounts TEXT, active TINYINT NOT NULL DEFAULT 1, added_at VARCHAR(30) NOT NULL, added_by VARCHAR(190), last_seen VARCHAR(30))$eng",
    "CREATE TABLE IF NOT EXISTS ad_errors (id $ai, day VARCHAR(10) NOT NULL, hash CHAR(40) NOT NULL, first_at VARCHAR(30) NOT NULL, last_at VARCHAR(30) NOT NULL, n INT NOT NULL DEFAULT 1, who VARCHAR(190), ver VARCHAR(20), place VARCHAR(80), msg TEXT)$eng",
    "CREATE TABLE IF NOT EXISTS ad_access (id $ai, at VARCHAR(30) NOT NULL, who VARCHAR(190), role VARCHAR(20), ip VARCHAR(64), method VARCHAR(8), route VARCHAR(80), status INT)$eng",
    "CREATE TABLE IF NOT EXISTS ad_journal (id $ai, at VARCHAR(30) NOT NULL, who VARCHAR(190), kind VARCHAR(40) NOT NULL, ref VARCHAR(255), old_v TEXT, new_v TEXT, why TEXT, client_id VARCHAR(64), prev_hash CHAR(64) NOT NULL, hash CHAR(64) NOT NULL)$eng",
  ];
  // v1.6: the hisab book – one sheet per account and month, every change a new version, a locked sheet is never replaced
  $sql[] = "CREATE TABLE IF NOT EXISTS ad_hisab (id $ai, acct VARCHAR(120) NOT NULL, month CHAR(7) NOT NULL, ver INT NOT NULL, fp VARCHAR(40) NOT NULL, app VARCHAR(20), profit BIGINT NOT NULL DEFAULT 0, sales BIGINT NOT NULL DEFAULT 0, state VARCHAR(10), final TINYINT NOT NULL DEFAULT 0, locked TINYINT NOT NULL DEFAULT 0, info $big, book $big, n_lines INT NOT NULL DEFAULT 0, reason TEXT, made_at VARCHAR(30) NOT NULL, made_by VARCHAR(190), seen_at VARCHAR(30), night_fp VARCHAR(40), night_profit BIGINT, night_at VARCHAR(30), drift TEXT, night_files TEXT)$eng";
  foreach ($sql as $q) $db->exec($q);
  try { $db->exec('ALTER TABLE ad_hisab ADD COLUMN night_files TEXT'); } catch (Throwable $e) { } // already there
  try { $db->exec('CREATE UNIQUE INDEX ad_hisab_key ON ad_hisab (acct, month, ver)'); } catch (Throwable $e) { } // already there
  if (ad_is_mysql()) $db->exec('ALTER TABLE ad_settings MODIFY v MEDIUMTEXT'); // the night result can be bigger than 64 KB
  try { $db->exec('CREATE INDEX ad_access_ip_at ON ad_access (ip, at)'); } catch (Throwable $e) { } // already there
  return ['ok' => true, 'tables' => ['ad_state', 'ad_history', 'ad_change_log', 'ad_api_keys', 'ad_settings', 'ad_users', 'ad_access', 'ad_errors', 'ad_journal', 'ad_hisab']];
}
function ad_now(): string { return gmdate('Y-m-d\TH:i:s\Z'); }
function ad_log(string $who, string $action, $detail): void {
  ad_db()->prepare('INSERT INTO ad_change_log (at, who, action, detail) VALUES (?,?,?,?)')->execute([ad_now(), $who, $action, is_string($detail) ? $detail : json_encode($detail, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)]);
}
function ad_setting(string $k, $v = null) {
  if (func_num_args() === 1) { $s = ad_db()->prepare('SELECT v FROM ad_settings WHERE k = ?'); $s->execute([$k]); $r = $s->fetch(); return $r ? $r['v'] : null; }
  ad_db()->prepare('DELETE FROM ad_settings WHERE k = ?')->execute([$k]);
  if ($v !== null) ad_db()->prepare('INSERT INTO ad_settings (k, v) VALUES (?, ?)')->execute([$k, $v]);
  return $v;
}

// ---------- who is calling ----------
function ad_header(string $name): string { $k = 'HTTP_' . strtoupper(str_replace('-', '_', $name)); return (string)($_SERVER[$k] ?? ($_SERVER['REDIRECT_' . $k] ?? '')); }
function ad_google_email(string $token): ?string {
  $c = ad_config(); $cacheKey = 'tok:' . hash('sha256', $token);
  if (function_exists('apcu_fetch')) { $hit = apcu_fetch($cacheKey); if ($hit) return $hit; }
  $fetch = $c['google_tokeninfo'] ?? null; // tests can replace the Google check
  if (is_callable($fetch)) $info = $fetch($token);
  else {
    $ch = curl_init('https://oauth2.googleapis.com/tokeninfo?access_token=' . rawurlencode($token));
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10]);
    $raw = curl_exec($ch); $code = curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
    $info = $code === 200 ? json_decode((string)$raw, true) : null;
  }
  if (!$info || empty($info['email']) || (($info['email_verified'] ?? 'true') === 'false')) return null;
  $aud = $info['aud'] ?? ($info['azp'] ?? ''); if (!empty($c['google_client_id']) && $aud !== $c['google_client_id']) return null;
  $email = strtolower($info['email']);
  if (function_exists('apcu_store')) apcu_store($cacheKey, $email, 300);
  return $email;
}
// returns ['who' => ..., 'owner' => bool, 'write' => bool, 'key' => id|null]
function ad_caller(bool $required = true): ?array {
  $c = ad_config(); $auth = ad_header('Authorization');
  if (preg_match('/^Bearer\s+(.+)$/i', $auth, $m)) {
    $email = ad_google_email(trim($m[1]));
    $owners = array_map('strtolower', $c['owners'] ?? []);
    if ($email && in_array($email, $owners, true)) return $GLOBALS['ad_who'] = ['who' => $email, 'owner' => true, 'write' => true, 'key' => null, 'role' => 'owner', 'read' => true, 'accounts' => []];
    if ($email) { $u = ad_user($email); if ($u && (int)$u['active']) { ad_db()->prepare('UPDATE ad_users SET last_seen = ? WHERE email = ?')->execute([ad_now(), $email]); return $GLOBALS['ad_who'] = ['who' => $email, 'owner' => false, 'write' => false, 'key' => null, 'role' => $u['role'], 'read' => in_array($u['role'], AD_READ_ROLES, true), 'accounts' => json_decode((string)$u['accounts'], true) ?: []]; } }
    $GLOBALS['ad_who'] = ['who' => $email ?: 'unknown Google account', 'role' => 'refused'];
    if ($required) { ad_rate_refused(); ad_fail(403, 'not_allowed', 'This Google account may not use the Audit Desk server.'); }
    return null;
  }
  $key = ad_header('X-Api-Key');
  if ($key !== '') {
    $s = ad_db()->prepare('SELECT * FROM ad_api_keys WHERE key_hash = ? AND active = 1'); $s->execute([hash('sha256', $key)]); $r = $s->fetch();
    if ($r) { ad_db()->prepare('UPDATE ad_api_keys SET last_used = ? WHERE id = ?')->execute([ad_now(), $r['id']]); return $GLOBALS['ad_who'] = ['who' => 'key:' . $r['name'], 'owner' => false, 'write' => (bool)$r['can_write'], 'key' => (int)$r['id'], 'role' => 'key', 'read' => true, 'accounts' => []]; }
    $GLOBALS['ad_who'] = ['who' => 'wrong key …' . substr($key, -4), 'role' => 'refused'];
    if ($required) { ad_rate_refused(); ad_fail(403, 'bad_key', 'This API key is wrong or switched off.'); }
    return null;
  }
  if ($required) { ad_rate_refused(); ad_fail(401, 'sign_in', 'Sign in with Google (or send an API key).'); }
  return null;
}
function ad_need_owner(array $who): void { if (!$who['owner']) ad_fail(403, 'owner_only', 'Only the owner can do this.'); }
// team on the server: the owner adds people by Google email; the server decides what each role may do
const AD_ROLES = ['partner', 'va', 'investor', 'handler'];
const AD_READ_ROLES = ['partner']; // may read all the data (it holds every account); others only see their own role
function ad_user(string $email): ?array { try { $s = ad_db()->prepare('SELECT * FROM ad_users WHERE email = ?'); $s->execute([strtolower($email)]); $r = $s->fetch(); return $r ?: null; } catch (Throwable $e) { return null; } }
function ad_need_read(array $who): void { if (empty($who['read'])) ad_fail(403, 'role_cannot_read', 'Your role may not open all the data. Ask the owner.'); }
// access log: every call (not /health), who, from where, and the answer
function ad_access_log(string $method, string $path): void {
  register_shutdown_function(function () use ($method, $path) { try {
    $w = $GLOBALS['ad_who'] ?? ['who' => 'not signed in', 'role' => 'none']; $code = http_response_code() ?: 200;
    ad_db()->prepare('INSERT INTO ad_access (at, who, role, ip, method, route, status) VALUES (?,?,?,?,?,?,?)')->execute([ad_now(), substr((string)$w['who'], 0, 190), (string)($w['role'] ?? ''), substr((string)($_SERVER['REMOTE_ADDR'] ?? ''), 0, 64), $method, substr($path, 0, 80), (int)$code]);
    if (random_int(1, 50) === 1) ad_db()->prepare('DELETE FROM ad_access WHERE at < ?')->execute([gmdate('Y-m-d\TH:i:s\Z', time() - 90 * 86400)]);
  } catch (Throwable $e) { } });
}
function ad_access_summary(): array {
  $since = gmdate('Y-m-d\TH:i:s\Z', time() - 86400); $db = ad_db();
  $q = function (string $sql, array $a) use ($db) { $s = $db->prepare($sql); $s->execute($a); return $s->fetchAll(); };
  $fails = $q('SELECT who, ip, route, status, at FROM ad_access WHERE at >= ? AND status IN (401, 403) ORDER BY id DESC LIMIT 50', [$since]);
  $people = $q('SELECT who, role, COUNT(*) AS n, MAX(at) AS last FROM ad_access WHERE at >= ? AND status < 400 GROUP BY who, role ORDER BY last DESC', [$since]);
  $ips = $q('SELECT DISTINCT ip FROM ad_access WHERE at >= ? AND status < 400', [$since]);
  $alerts = []; if (count($fails) >= 5) $alerts[] = count($fails) . ' refused sign-ins in the last 24 hours';
  $owners = array_map('strtolower', ad_config()['owners'] ?? []); $oldIps = array_column($q('SELECT DISTINCT ip FROM ad_access WHERE at < ? AND at >= ? AND who IN (' . implode(',', array_fill(0, max(1, count($owners)), '?')) . ') AND status < 400', array_merge([$since, gmdate('Y-m-d\TH:i:s\Z', time() - 30 * 86400)], $owners ?: ['-'])), 'ip');
  $newOwnerIps = array_column($q('SELECT DISTINCT ip FROM ad_access WHERE at >= ? AND who IN (' . implode(',', array_fill(0, max(1, count($owners)), '?')) . ') AND status < 400', array_merge([$since], $owners ?: ['-'])), 'ip');
  $fresh = $oldIps ? array_values(array_diff($newOwnerIps, $oldIps)) : [];
  if ($fresh) $alerts[] = 'The owner account was used from a new place (' . implode(', ', $fresh) . ')';
  $errs = 0; try { $e = $q('SELECT COALESCE(SUM(n),0) AS n FROM ad_errors WHERE last_at >= ?', [$since]); $errs = (int)($e[0]['n'] ?? 0); } catch (Throwable $x) { }
  if ($errs >= 3) $alerts[] = $errs . ' errors inside the tool in the last 24 hours';
  return ['errors' => $errs, 'fails' => count($fails), 'failList' => $fails, 'people' => $people, 'places' => count($ips), 'alerts' => $alerts];
}

// ---------- the data ----------
function ad_counts($data): array {
  // counts of the main parts of the tool's data (for "before / after" checks); encrypted data is counted by size only
  if (!is_array($data)) return [];
  // the tool keeps each part as {data: ..., at, by}: count what is inside "data"
  $inner = fn($v) => (is_array($v) && array_key_exists('data', $v) && count($v) <= 4) ? $v['data'] : $v;
  $n = fn($v) => is_array($v) ? count($v) : ($v === null ? 0 : 1);
  $out = [];
  foreach ($data as $k => $v) $out[$k] = $n($inner($v));
  if (isset($data['acc'])) $out['accounts'] = $n($inner($data['acc']));
  if (isset($data['locks'])) $out['locked_months'] = $n($inner($data['locks']));
  return $out;
}
function ad_state(): ?array { $r = ad_db()->query('SELECT * FROM ad_state WHERE id = 1')->fetch(); return $r ?: null; }
function ad_body(): array {
  $raw = file_get_contents('php://input', false, null, 0, AD_MAX_BODY + 1);
  if ($raw === false || strlen($raw) > AD_MAX_BODY) ad_fail(413, 'too_big', 'The data is too big.');
  $j = json_decode($raw ?: '{}', true); if (!is_array($j)) ad_fail(400, 'bad_json', 'The data could not be read.');
  $GLOBALS['ad_raw_body'] = $raw ?: '{}';
  return $j;
}
function ad_body_obj(): object { if (!isset($GLOBALS['ad_raw_body'])) ad_body(); $o = json_decode($GLOBALS['ad_raw_body']); return is_object($o) ? $o : new stdClass(); }
function ad_obj(?string $json): object { $o = $json ? json_decode($json) : null; return is_object($o) ? $o : new stdClass(); }
function ad_assoc($x): array { $a = json_decode(is_string($x) ? $x : json_encode($x, AD_J), true); return is_array($a) ? $a : []; }
function ad_save_state(array $who, $data, bool $encrypted, ?int $baseVersion, string $note = ''): array {
  $db = ad_db(); $db->beginTransaction();
  try {
    $cur = ad_state(); $ver = $cur ? (int)$cur['version'] : 0;
    if ($baseVersion !== null && $cur && $baseVersion !== $ver) { $db->rollBack(); ad_out(409, ['ok' => false, 'error' => 'newer_on_server', 'message' => 'The server has a newer version. Load it first.', 'version' => $ver]); }
    $json = is_string($data) ? $data : json_encode($data, AD_J);
    $sha = hash('sha256', $json);
    if ($cur && $cur['sha256'] === $sha) { $db->commit(); return ['ok' => true, 'version' => $ver, 'same' => true]; }
    $counts = json_encode($encrypted ? ['bytes' => strlen($json)] : ad_counts(ad_assoc($json)));
    $new = $ver + 1; $at = ad_now();
    if ($cur) $db->prepare('UPDATE ad_state SET version=?, data=?, encrypted=?, counts=?, sha256=?, saved_at=?, saved_by=? WHERE id=1')->execute([$new, $json, $encrypted ? 1 : 0, $counts, $sha, $at, $who['who']]);
    else $db->prepare('INSERT INTO ad_state (id, version, data, encrypted, counts, sha256, saved_at, saved_by) VALUES (1,?,?,?,?,?,?,?)')->execute([$new, $json, $encrypted ? 1 : 0, $counts, $sha, $at, $who['who']]);
    $db->prepare('INSERT INTO ad_history (version, data, encrypted, counts, sha256, saved_at, saved_by, note) VALUES (?,?,?,?,?,?,?,?)')->execute([$new, $json, $encrypted ? 1 : 0, $counts, $sha, $at, $who['who'], substr($note, 0, 250)]);
    $old = $db->query('SELECT id FROM ad_history ORDER BY id DESC LIMIT 1 OFFSET ' . AD_KEEP_HISTORY)->fetch();
    if ($old) $db->prepare('DELETE FROM ad_history WHERE id <= ?')->execute([$old['id']]);
    $before = $cur ? json_decode((string)$cur['counts'], true) : [];
    ad_log($who['who'], 'save', ['version' => $new, 'note' => $note, 'before' => $before, 'after' => json_decode($counts, true)]);
    $db->commit();
    return ['ok' => true, 'version' => $new, 'counts' => json_decode($counts, true)];
  } catch (Throwable $e) { if ($db->inTransaction()) $db->rollBack(); throw $e; }
}

// ---------- MoreOrderz connector (server to server; the key stays on the server) ----------
function ad_mo_call(string $method, string $path, $body = null): array {
  $url = rtrim((string)ad_setting('mo_url'), '/'); $key = (string)ad_setting('mo_key');
  if ($url === '' || $key === '') ad_fail(400, 'mo_not_set', 'Add the MoreOrderz address and key first.');
  $c = ad_config(); if (is_callable($c['mo_http'] ?? null)) { $r = ($c['mo_http'])($method, $url . $path, $key, $body); $r['obj'] = json_decode(json_encode($r['json'] ?? null)); return $r; }
  $ch = curl_init($url . $path);
  $h = ['Accept: application/json', 'X-Api-Key: ' . $key]; if ($body !== null) $h[] = 'Content-Type: application/json';
  curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 60, CURLOPT_CUSTOMREQUEST => $method, CURLOPT_HTTPHEADER => $h]);
  if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body, AD_J));
  $raw = curl_exec($ch); $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE); $err = curl_error($ch); curl_close($ch);
  return ['code' => $code, 'json' => json_decode((string)$raw, true), 'obj' => json_decode((string)$raw), 'error' => $err];
}

// ---------- backups: one dated, compressed, checked file per day; kept by the "daily / weekly / monthly / yearly" rule ----------
// Keep: every day of the last 30 days, the Sunday of the last 12 weeks, the 1st backup of each of the last 24 months, the 1st backup of every year (for ever).
const AD_KEEP = ['daily' => 30, 'weekly' => 12, 'monthly' => 24];
function ad_backup_dir(): string { $c = ad_config(); $d = $c['backup_dir'] ?? (dirname(getenv('AD_CONFIG') ?: dirname(__DIR__, 4) . '/audit_desk/config.php') . '/backups'); if (!is_dir($d)) @mkdir($d, 0700, true); return $d; }
function ad_backup_list(): array {
  $out = []; foreach (glob(ad_backup_dir() . '/ad-????-??-??.json.gz') ?: [] as $f) { $d = substr(basename($f), 3, 10); $m = @json_decode((string)@file_get_contents(substr($f, 0, -8) . '.meta.json'), true) ?: []; $out[$d] = ['date' => $d, 'bytes' => filesize($f), 'sha256' => $m['sha256'] ?? null, 'version' => $m['version'] ?? null, 'counts' => $m['counts'] ?? null, 'made_at' => $m['made_at'] ?? null, 'checked' => $m['checked'] ?? null, 'kind' => null]; }
  ksort($out); $keep = ad_backup_keep(array_keys($out), gmdate('Y-m-d'));
  foreach ($out as $d => &$b) $b['kind'] = $keep[$d] ?? 'old';
  return array_values($out);
}
// which dates to keep, and why (daily / weekly / monthly / yearly). Pure function – tested.
function ad_backup_keep(array $dates, string $today): array {
  sort($dates); $keep = []; $t = strtotime($today . ' 00:00:00 UTC');
  $first = function (callable $key) use ($dates) { $seen = []; foreach ($dates as $d) { $k = $key($d); if (!isset($seen[$k])) $seen[$k] = $d; } return $seen; };
  // the label is the longest reason to keep it (yearly > monthly > weekly > daily)
  foreach ($dates as $d) if ((int)round(($t - strtotime($d . ' 00:00:00 UTC')) / 86400) < AD_KEEP['daily']) $keep[$d] = 'daily';
  $weeks = $first(fn($d) => gmdate('o-W', strtotime($d . ' UTC'))); krsort($weeks); foreach (array_slice($weeks, 0, AD_KEEP['weekly'], true) as $d) $keep[$d] = 'weekly';
  $months = $first(fn($d) => substr($d, 0, 7)); krsort($months); foreach (array_slice($months, 0, AD_KEEP['monthly'], true) as $d) $keep[$d] = 'monthly';
  foreach ($first(fn($d) => substr($d, 0, 4)) as $d) $keep[$d] = 'yearly';
  return $keep;
}
function ad_backup_make(string $who = 'night job', ?string $date = null): array {
  $date = $date ?: gmdate('Y-m-d'); $dir = ad_backup_dir(); $f = "$dir/ad-$date.json.gz";
  $db = ad_db(); $s = ad_state();
  $set = []; foreach ($db->query('SELECT k, v FROM ad_settings')->fetchAll() as $r) if (!preg_match('/key|pass|secret|token/i', $r['k'])) $set[$r['k']] = $r['v']; // never put secrets in a backup
  $payload = ['backup_of' => 'Audit Desk', 'date' => $date, 'made_at' => ad_now(), 'api' => AD_API_VERSION,
    'state' => $s ? ['version' => (int)$s['version'], 'encrypted' => (bool)$s['encrypted'], 'saved_at' => $s['saved_at'], 'saved_by' => $s['saved_by'], 'sha256' => $s['sha256'], 'data' => $s['data']] : null,
    'change_log' => $db->query('SELECT at, who, action, detail FROM ad_change_log ORDER BY id')->fetchAll(),
    'journal' => $db->query('SELECT id, at, who, kind, ref, old_v, new_v, why, prev_hash, hash FROM ad_journal ORDER BY id')->fetchAll(), 'journal_seal' => ad_journal_seal($date),
    'api_keys' => $db->query('SELECT name, key_tail, can_write, active, created_at, created_by, last_used FROM ad_api_keys ORDER BY id')->fetchAll(),
    'settings' => $set];
  $json = json_encode($payload, AD_J); $gz = gzencode($json, 9); $tmp = "$f.tmp";
  if (file_put_contents($tmp, $gz) === false) throw new RuntimeException('Backup could not be written');
  // check it before it counts: read it back, unpack, compare
  $back = gzdecode((string)file_get_contents($tmp)); if ($back === false || hash('sha256', $back) !== hash('sha256', $json)) { @unlink($tmp); throw new RuntimeException('Backup check failed'); }
  rename($tmp, $f); chmod($f, 0600);
  $counts = $s && !$s['encrypted'] ? ad_counts(ad_assoc($s['data'])) : ($s ? ['bytes' => strlen($s['data'])] : []);
  $meta = ['date' => $date, 'made_at' => $payload['made_at'], 'sha256' => hash('sha256', $gz), 'data_sha256' => $s['sha256'] ?? null, 'version' => $s ? (int)$s['version'] : 0, 'counts' => $counts, 'bytes' => strlen($gz), 'checked' => ad_now()];
  file_put_contents("$dir/ad-$date.meta.json", json_encode($meta, AD_J)); chmod("$dir/ad-$date.meta.json", 0600);
  $removed = ad_backup_prune();
  ad_log($who, 'backup', ['date' => $date, 'bytes' => strlen($gz), 'version' => $meta['version'], 'removed' => $removed]);
  return ['ok' => true, 'backup' => $meta, 'removed' => $removed];
}
function ad_backup_prune(): array {
  $dir = ad_backup_dir(); $dates = array_map(fn($f) => substr(basename($f), 3, 10), glob("$dir/ad-????-??-??.json.gz") ?: []);
  $keep = ad_backup_keep($dates, gmdate('Y-m-d')); $removed = [];
  foreach ($dates as $d) if (!isset($keep[$d])) { @unlink("$dir/ad-$d.json.gz"); @unlink("$dir/ad-$d.meta.json"); $removed[] = $d; }
  return $removed;
}
function ad_backup_read(string $date): array {
  if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) ad_fail(400, 'bad_date', 'Give the date as YYYY-MM-DD.');
  $f = ad_backup_dir() . "/ad-$date.json.gz"; if (!is_file($f)) ad_fail(404, 'no_backup', 'There is no backup for that day.');
  $j = gzdecode((string)file_get_contents($f)); $p = $j !== false ? json_decode($j) : null; if (!is_object($p)) ad_fail(500, 'broken', 'That backup could not be opened.');
  return ['file' => $f, 'payload' => $p];
}
// monthly drill: open the newest backup and check it equals what it says
function ad_backup_drill(): array {
  $L = ad_backup_list(); if (!$L) return ['ok' => false, 'message' => 'No backup yet']; $b = end($L); $r = ad_backup_read($b['date']); $st = $r['payload']->state ?? null;
  $ok = $st ? hash('sha256', (string)$st->data) === (string)$st->sha256 : true;
  ad_setting('backup_drill', json_encode(['at' => ad_now(), 'date' => $b['date'], 'ok' => $ok])); ad_log('night job', 'backup_drill', ['date' => $b['date'], 'ok' => $ok]);
  return ['ok' => $ok, 'date' => $b['date']];
}

// ---------- routes ----------
// v1.4 — rate limits: a flood from one address is slowed down; many refused sign-ins from one address are slowed and then
// told to wait. A valid owner sign-in is never refused by these limits (it is checked first).
const AD_RATE_PER_MIN = 300, AD_REFUSED_15MIN = 20;
function ad_ip(): string { return substr((string)($_SERVER['REMOTE_ADDR'] ?? ''), 0, 64); }
function ad_count_ip(int $sec, bool $refusedOnly): int { try {
  $q = 'SELECT COUNT(*) AS n FROM ad_access WHERE ip = ? AND at >= ?' . ($refusedOnly ? ' AND status IN (401, 403, 429)' : '');
  $s = ad_db()->prepare($q); $s->execute([ad_ip(), gmdate('Y-m-d\TH:i:s\Z', time() - $sec)]); return (int)($s->fetch()['n'] ?? 0); } catch (Throwable $e) { return 0; } }
function ad_rate_flood(): void { if (ad_count_ip(60, false) > AD_RATE_PER_MIN) { header('Retry-After: 30'); ad_fail(429, 'slow_down', 'Too many calls from this address in one minute. Wait 30 seconds.'); } }
function ad_rate_refused(): void { $n = ad_count_ip(900, true); if ($n >= AD_REFUSED_15MIN) { usleep(min(3000000, 150000 * ($n - AD_REFUSED_15MIN + 1))); header('Retry-After: 300'); ad_fail(429, 'too_many_refused', 'Too many refused sign-ins from this address. Wait 5 minutes and try again.'); } }

// v1.5 — journal: every change the tool makes (cost set, lock, rule, case, import choice …) as one line that is never changed.
// Each line carries the fingerprint of the line before it (hash chain), so a changed or deleted old line is found at once.
// Every day the last fingerprint is sealed (kept in settings and in the backup).
function ad_journal_hash(string $prev, array $l): string { return hash('sha256', $prev . '|' . json_encode([$l['at'], $l['who'], $l['kind'], $l['ref'], $l['old_v'], $l['new_v'], $l['why']], AD_J)); }
function ad_journal_add(string $who, array $lines): array { $db = ad_db(); $n = 0; $skip = 0;
  $db->beginTransaction(); try {
    $last = $db->query('SELECT hash FROM ad_journal ORDER BY id DESC LIMIT 1')->fetch(); $prev = $last ? $last['hash'] : str_repeat('0', 64);
    $seen = $db->prepare('SELECT 1 FROM ad_journal WHERE client_id = ?'); $ins = $db->prepare('INSERT INTO ad_journal (at, who, kind, ref, old_v, new_v, why, client_id, prev_hash, hash) VALUES (?,?,?,?,?,?,?,?,?,?)');
    foreach (array_slice($lines, 0, 500) as $x) { $cid = substr((string)($x['id'] ?? ''), 0, 64); if ($cid !== '') { $seen->execute([$cid]); if ($seen->fetch()) { $skip++; continue; } }
      $l = ['at' => substr((string)($x['at'] ?? ad_now()), 0, 30), 'who' => substr((string)($x['who'] ?? $who), 0, 190), 'kind' => substr((string)($x['kind'] ?? 'change'), 0, 40), 'ref' => substr((string)($x['ref'] ?? ''), 0, 255), 'old_v' => substr((string)($x['old'] ?? ''), 0, 4000), 'new_v' => substr((string)($x['new'] ?? ''), 0, 4000), 'why' => substr((string)($x['why'] ?? ''), 0, 2000)];
      $h = ad_journal_hash($prev, $l); $ins->execute([$l['at'], $l['who'], $l['kind'], $l['ref'], $l['old_v'], $l['new_v'], $l['why'], $cid, $prev, $h]); $prev = $h; $n++; }
    $db->commit(); } catch (Throwable $e) { $db->rollBack(); throw $e; }
  return ['added' => $n, 'already' => $skip]; }
function ad_journal_verify(): array { $prev = str_repeat('0', 64); $n = 0;
  foreach (ad_db()->query('SELECT * FROM ad_journal ORDER BY id') as $r) { $n++; if ($r['prev_hash'] !== $prev || ad_journal_hash($prev, $r) !== $r['hash']) return ['ok' => false, 'lines' => $n, 'broken_at' => (int)$r['id'], 'at' => $r['at']]; $prev = $r['hash']; }
  return ['ok' => true, 'lines' => $n, 'last' => $prev]; }
function ad_journal_seal(?string $day = null): array { $day = $day ?: gmdate('Y-m-d'); $v = ad_journal_verify(); ad_setting('seal:' . $day, json_encode(['at' => ad_now()] + $v, AD_J)); return ['day' => $day] + $v; }
// ---------- the hisab book ----------
const AD_HISAB_COLS = 'acct, month, ver, fp, app, profit, sales, state, final, locked, info, n_lines, reason, made_at, made_by, seen_at, night_fp, night_profit, night_at, drift, night_files';
function ad_hisab_row(array $r): array { foreach (['ver', 'profit', 'sales', 'n_lines'] as $k) $r[$k] = (int)$r[$k]; foreach (['final', 'locked'] as $k) $r[$k] = (bool)$r[$k]; $r['night_profit'] = $r['night_profit'] === null ? null : (int)$r['night_profit']; $r['info'] = json_decode((string)$r['info']) ?: new stdClass(); $r['night_files'] = !empty($r['night_files']) ? json_decode((string)$r['night_files']) : null; $r['drift'] = $r['drift'] ? json_decode((string)$r['drift']) : null; unset($r['book']); return $r; }
function ad_hisab_last(string $a, string $m): ?array { $s = ad_db()->prepare('SELECT * FROM ad_hisab WHERE acct = ? AND month = ? ORDER BY ver DESC LIMIT 1'); $s->execute([$a, $m]); $r = $s->fetch(); return $r ?: null; }
function ad_hisab_save(array $who, array $sheets, bool $night): array { $db = ad_db(); $o = ['new' => 0, 'same' => 0, 'changed' => 0, 'kept_locked' => 0, 'bad' => 0]; $now = ad_now();
  $db->beginTransaction(); try { foreach (array_slice($sheets, 0, 200) as $x) { $x = (array)$x; $a = substr((string)($x['acct'] ?? ''), 0, 120); $m = (string)($x['month'] ?? ''); $fp = substr((string)($x['fp'] ?? ''), 0, 40);
    if ($a === '' || $fp === '' || !preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $m)) { $o['bad']++; continue; }
    $p = (int)($x['profit'] ?? 0); $sl = (int)($x['sales'] ?? 0); $lock = !empty($x['locked']) ? 1 : 0; $cur = ad_hisab_last($a, $m);
    if ($night && $cur) { $db->prepare('UPDATE ad_hisab SET night_fp = ?, night_profit = ?, night_at = ?, night_files = ? WHERE id = ?')->execute([$fp, $p, $now, json_encode(array_map(fn($f) => (string)(((array)$f)[0] ?? ''), array_slice((array)(((array)($x['info'] ?? []))['files'] ?? []), 0, 60)), AD_J), $cur['id']]); $o[$cur['fp'] === $fp ? 'same' : 'changed']++; continue; } // the second, independent sum: it is compared, it never replaces
    $info = json_encode($x['info'] ?? new stdClass(), AD_J); $st = substr((string)($x['state'] ?? ''), 0, 10); $fin = !empty($x['final']) ? 1 : 0;
    if ($cur && $cur['fp'] === $fp) { $db->prepare('UPDATE ad_hisab SET state = ?, final = ?, locked = ?, info = ?, app = ?, seen_at = ?, drift = NULL WHERE id = ?')->execute([$st, $fin, $lock, $info, substr((string)($x['app'] ?? ''), 0, 20), $now, $cur['id']]); if (!$cur['book'] && is_array($x['lines'] ?? null)) $db->prepare('UPDATE ad_hisab SET book = ?, n_lines = ? WHERE id = ?')->execute([base64_encode(gzdeflate(json_encode($x['lines'], AD_J), 6)), count($x['lines']), $cur['id']]); $o['same']++; continue; }
    if ($cur && (int)$cur['locked'] && $lock) { $db->prepare('UPDATE ad_hisab SET drift = ?, seen_at = ? WHERE id = ?')->execute([json_encode(['at' => $now, 'profit' => $p, 'sales' => $sl, 'fp' => $fp, 'why' => substr((string)($x['reason'] ?? ''), 0, 1000)], AD_J), $now, $cur['id']]); $o['kept_locked']++; continue; } // a locked sheet stays as it was; the difference is written beside it
    $lines = $x['lines'] ?? null; $book = is_array($lines) ? base64_encode(gzdeflate(json_encode($lines, AD_J), 6)) : null; $v = $cur ? (int)$cur['ver'] + 1 : 1;
    $db->prepare('INSERT INTO ad_hisab (acct, month, ver, fp, app, profit, sales, state, final, locked, info, book, n_lines, reason, made_at, made_by, seen_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')->execute([$a, $m, $v, $fp, substr((string)($x['app'] ?? ''), 0, 20), $p, $sl, $st, $fin, $lock, $info, $book, is_array($lines) ? count($lines) : 0, substr((string)($x['reason'] ?? ''), 0, 2000), $now, $who['who'], $now]);
    if ($v > 6) $db->prepare('UPDATE ad_hisab SET book = NULL WHERE acct = ? AND month = ? AND ver <= ? AND locked = 0')->execute([$a, $m, $v - 6]); // old versions keep their figures and reason; the lines of the last six are kept
    $o[$cur ? 'changed' : 'new']++; }
    $db->commit(); } catch (Throwable $e) { $db->rollBack(); throw $e; }
  return $o; }
function ad_route(): void {
  $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
  $path = '/' . trim((string)($_GET['r'] ?? ($_SERVER['PATH_INFO'] ?? '')), '/');
  // the tool may also run from the GitHub address: allow it to call this server
  $c = ad_config(); $origin = ad_header('Origin'); $allowed = $c['origins'] ?? ['https://audit.moreorderz.com', 'https://aemporio6.github.io'];
  if ($origin && in_array($origin, $allowed, true)) { header('Access-Control-Allow-Origin: ' . $origin); header('Vary: Origin'); header('Access-Control-Allow-Headers: Authorization, Content-Type, X-Api-Key'); header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS'); }
  if ($method === 'OPTIONS') { http_response_code(204); exit; }
  if ($path !== '/health') { ad_access_log($method, $path); ad_rate_flood(); }

  if ($path === '/health') { $s = null; try { $s = ad_state(); } catch (Throwable $e) { ad_fail(503, 'db', 'The database is not reachable.'); } ad_out(200, ['ok' => true, 'api' => AD_API_VERSION, 'has_data' => (bool)$s, 'version' => $s ? (int)$s['version'] : 0, 'saved_at' => $s['saved_at'] ?? null]); }

  if ($path === '/state' && $method === 'GET') {
    $who = ad_caller(); ad_need_read($who); $s = ad_state();
    if (!$s) ad_out(200, ['ok' => true, 'version' => 0, 'data' => null]);
    ad_out(200, ['ok' => true, 'version' => (int)$s['version'], 'encrypted' => (bool)$s['encrypted'], 'saved_at' => $s['saved_at'], 'saved_by' => $s['saved_by'], 'counts' => json_decode((string)$s['counts'], true), 'data' => $s['encrypted'] ? $s['data'] : ad_obj($s['data'])]);
  }
  if ($path === '/state' && $method === 'PUT') {
    $who = ad_caller(); if (!$who['write']) ad_fail(403, 'read_only', 'This key may only read.');
    $b = ad_body(); if (!array_key_exists('data', $b)) ad_fail(400, 'no_data', 'Nothing to save.');
    $enc = !empty($b['encrypted']); if ($enc && !is_string($b['data'])) ad_fail(400, 'bad_data', 'Locked data must be text.');
    $o = ad_body_obj(); $json = $enc ? (string)$o->data : json_encode($o->data, AD_J);
    ad_out(200, ad_save_state($who, $json, $enc, isset($b['base_version']) ? (int)$b['base_version'] : null, (string)($b['note'] ?? '')));
  }
  if ($path === '/history' && $method === 'GET') {
    $who = ad_caller(); ad_need_owner($who);
    $rows = ad_db()->query('SELECT id, version, encrypted, counts, saved_at, saved_by, note FROM ad_history ORDER BY id DESC LIMIT 100')->fetchAll();
    foreach ($rows as &$r) $r['counts'] = json_decode((string)$r['counts'], true);
    ad_out(200, ['ok' => true, 'history' => $rows]);
  }
  if ($path === '/restore' && $method === 'POST') {
    $who = ad_caller(); ad_need_owner($who); $b = ad_body(); $v = (int)($b['version'] ?? 0);
    $s = ad_db()->prepare('SELECT * FROM ad_history WHERE version = ? ORDER BY id DESC LIMIT 1'); $s->execute([$v]); $h = $s->fetch();
    if (!$h) ad_fail(404, 'no_version', 'That version is not kept.');
    ad_out(200, ad_save_state($who, (string)$h['data'], (bool)$h['encrypted'], null, 'brought back version ' . $v));
  }
  // ---- journal (v1.5): append-only change lines with a hash chain ----
  if ($path === '/journal' && $method === 'POST') { $who = ad_caller(); if (empty($who['write'])) ad_fail(403, 'cannot_write', 'Your role may not write.'); $b = ad_body(); ad_out(200, ['ok' => true] + ad_journal_add($who['who'], (array)($b['lines'] ?? []))); }
  if ($path === '/journal' && $method === 'GET') { $who = ad_caller(); ad_need_owner($who); $rows = ad_db()->query('SELECT id, at, who, kind, ref, old_v, new_v, why FROM ad_journal ORDER BY id DESC LIMIT 300')->fetchAll(); ad_out(200, ['ok' => true, 'verify' => ad_journal_verify(), 'lines' => $rows]); }
  if ($path === '/log' && $method === 'GET') {
    $who = ad_caller(); ad_need_owner($who);
    $rows = ad_db()->query('SELECT at, who, action, detail FROM ad_change_log ORDER BY id DESC LIMIT 200')->fetchAll();
    ad_out(200, ['ok' => true, 'log' => $rows]);
  }
  // ---- who am I, the team, the access log ----
  if ($path === '/me' && $method === 'GET') { $who = ad_caller(); ad_out(200, ['ok' => true, 'who' => $who['who'], 'role' => $who['role'], 'owner' => $who['owner'], 'can_read' => !empty($who['read']), 'can_write' => !empty($who['write']), 'accounts' => $who['accounts'] ?? []]); }
  if ($path === '/users' && $method === 'GET') { $who = ad_caller(); ad_need_owner($who); ad_out(200, ['ok' => true, 'roles' => AD_ROLES, 'users' => ad_db()->query('SELECT email, name, role, accounts, active, added_at, added_by, last_seen FROM ad_users ORDER BY active DESC, email')->fetchAll()]); }
  if ($path === '/users' && $method === 'POST') {
    $who = ad_caller(); ad_need_owner($who); $b = ad_body(); $email = strtolower(trim((string)($b['email'] ?? ''))); $role = strtolower((string)($b['role'] ?? ''));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) ad_fail(400, 'bad_email', 'Type a full Google email address.');
    if (!in_array($role, AD_ROLES, true)) ad_fail(400, 'bad_role', 'Choose a role: ' . implode(', ', AD_ROLES) . '.');
    if (in_array($email, array_map('strtolower', ad_config()['owners'] ?? []), true)) ad_fail(400, 'is_owner', 'This is the owner account.');
    $acc = json_encode(array_values(array_map('strval', (array)($b['accounts'] ?? []))), AD_J); $name = substr(trim((string)($b['name'] ?? '')), 0, 120);
    ad_db()->prepare('DELETE FROM ad_users WHERE email = ?')->execute([$email]);
    ad_db()->prepare('INSERT INTO ad_users (email, name, role, accounts, active, added_at, added_by) VALUES (?,?,?,?,1,?,?)')->execute([$email, $name, $role, $acc, ad_now(), $who['who']]);
    ad_log($who['who'], 'user_set', ['email' => $email, 'role' => $role]); ad_out(200, ['ok' => true]);
  }
  if (preg_match('#^/users/([^/]+)$#', $path, $m) && $method === 'DELETE') {
    $who = ad_caller(); ad_need_owner($who); $email = strtolower(rawurldecode($m[1]));
    ad_db()->prepare('UPDATE ad_users SET active = 0 WHERE email = ?')->execute([$email]); ad_log($who['who'], 'user_off', ['email' => $email]); ad_out(200, ['ok' => true]);
  }
  if ($path === '/access' && $method === 'GET') {
    $who = ad_caller(); $sum = ad_access_summary();
    if (!$who['owner']) { if (empty($who['key'])) ad_fail(403, 'owner_only', 'Only the owner can do this.'); ad_out(200, ['ok' => true, 'fails' => $sum['fails'], 'places' => $sum['places'], 'alerts' => $sum['alerts'], 'people' => count($sum['people'])]); }
    ad_out(200, ['ok' => true] + $sum + ['last' => ad_db()->query('SELECT at, who, role, ip, method, route, status FROM ad_access ORDER BY id DESC LIMIT 200')->fetchAll()]);
  }
  // ---- error monitoring: the tool sends its errors here (same error counted once a day) ----
  if ($path === '/errors' && $method === 'POST') {
    $who = ad_caller(); $b = ad_body(); $L = array_slice((array)($b['errors'] ?? []), 0, 20); $day = gmdate('Y-m-d'); $n = 0;
    foreach ($L as $e) { $e = (array)$e; $msg = substr((string)($e['m'] ?? ''), 0, 1500); if ($msg === '') continue; $place = substr((string)($e['where'] ?? ''), 0, 80); $h = sha1($place . '|' . preg_replace('/\d+/', '#', substr($msg, 0, 300)));
      $s = ad_db()->prepare('SELECT id FROM ad_errors WHERE day = ? AND hash = ?'); $s->execute([$day, $h]); $r = $s->fetch();
      if ($r) ad_db()->prepare('UPDATE ad_errors SET n = n + 1, last_at = ? WHERE id = ?')->execute([ad_now(), $r['id']]);
      else ad_db()->prepare('INSERT INTO ad_errors (day, hash, first_at, last_at, n, who, ver, place, msg) VALUES (?,?,?,?,1,?,?,?,?)')->execute([$day, $h, ad_now(), ad_now(), $who['who'], substr((string)($b['ver'] ?? ''), 0, 20), $place, $msg]);
      $n++; }
    ad_out(200, ['ok' => true, 'kept' => $n]);
  }
  if ($path === '/errors' && $method === 'GET') { $who = ad_caller(); ad_need_owner($who); ad_out(200, ['ok' => true, 'errors' => ad_db()->query('SELECT day, first_at, last_at, n, who, ver, place, msg FROM ad_errors ORDER BY last_at DESC LIMIT 100')->fetchAll()]); }
  // ---- night audit: the helper hands over a short Google Drive pass, the server's night job (Node) reads Drive and audits, the result is kept here ----
  if ($path === '/night/token' && $method === 'POST') {
    $who = ad_caller(); if (empty($who['key']) || strpos($who['who'], 'key:Cloudflare helper') !== 0) ad_fail(403, 'helper_only', 'Only the Cloudflare helper may do this.');
    $b = ad_body(); $t = (string)($b['access_token'] ?? ''); $email = $t !== '' ? ad_google_email($t) : null;
    if (!$email || !in_array($email, array_map('strtolower', ad_config()['owners'] ?? []), true)) ad_fail(400, 'bad_token', 'This is not a Google pass of the owner.');
    ad_setting('night_token', json_encode(['t' => $t, 'exp' => time() + 50 * 60, 'email' => $email])); ad_log($who['who'], 'night_pass_given', ['email' => $email]);
    ad_out(200, ['ok' => true]);
  }
  if ($path === '/night/job' && $method === 'GET') {
    $who = ad_caller(); if ($who['who'] !== 'key:Night audit (server)' || empty($who['write'])) ad_fail(403, 'night_only', 'Only the night job may do this.');
    $tk = json_decode((string)ad_setting('night_token'), true); $s = ad_state();
    ad_out(200, ['ok' => true, 'token' => ($tk && $tk['exp'] > time() + 60) ? $tk['t'] : null, 'email' => $tk['email'] ?? null, 'version' => $s ? (int)$s['version'] : 0, 'encrypted' => $s ? (bool)$s['encrypted'] : false, 'state' => $s && !$s['encrypted'] ? ad_obj($s['data']) : new stdClass()]);
  }
  if ($path === '/night/result' && $method === 'POST') {
    $who = ad_caller(); if ($who['who'] !== 'key:Night audit (server)' || empty($who['write'])) ad_fail(403, 'night_only', 'Only the night job may do this.');
    ad_body(); $raw = (string)$GLOBALS['ad_raw_body'];
    if (strlen($raw) > 3 * 1024 * 1024) ad_fail(413, 'too_big', 'The night result is too big.');
    ad_setting('night_last', $raw); ad_setting('night_token', null); $b = ad_body();
    ad_log($who['who'], 'night_result', ['ok' => !empty($b['ok']), 'files' => $b['files'] ?? null, 'mistakes' => $b['mistakes'] ?? null, 'why' => $b['why'] ?? null]);
    ad_out(200, ['ok' => true]);
  }
  // ---- the hisab book: what was worked out is kept, so it is never worked out from zero again and every change can be seen ----
  if ($path === '/hisab' && $method === 'POST') { $who = ad_caller(); $night = $who['who'] === 'key:Night audit (server)'; if (!$night) ad_need_owner($who); if (empty($who['write'])) ad_fail(403, 'read_only', 'This key may only read.'); $b = ad_body(); $r = ad_hisab_save($who, (array)($b['sheets'] ?? []), $night); if ($r['new'] + $r['changed'] + $r['kept_locked'] > 0 && !$night) ad_log($who['who'], 'hisab', $r); ad_out(200, ['ok' => true] + $r); }
  if ($path === '/hisab' && $method === 'GET') { $who = ad_caller(); ad_need_owner($who); $L = ad_db()->query('SELECT ' . implode(', ', array_map(fn($c) => 'h.' . trim($c), explode(',', AD_HISAB_COLS))) . ' FROM ad_hisab h JOIN (SELECT acct a2, month m2, MAX(ver) v2 FROM ad_hisab GROUP BY acct, month) t ON h.acct = t.a2 AND h.month = t.m2 AND h.ver = t.v2 ORDER BY h.acct, h.month')->fetchAll(); ad_out(200, ['ok' => true, 'sheets' => array_map('ad_hisab_row', $L)]); }
  if (preg_match('#^/hisab/([^/]+)/(\d{4}-\d\d)(?:/(\d+))?$#', $path, $m) && $method === 'GET') { $who = ad_caller(); ad_need_owner($who); $a = rawurldecode($m[1]);
    if (empty($m[3])) { $s = ad_db()->prepare('SELECT ' . AD_HISAB_COLS . ' FROM ad_hisab WHERE acct = ? AND month = ? ORDER BY ver DESC LIMIT 60'); $s->execute([$a, $m[2]]); ad_out(200, ['ok' => true, 'versions' => array_map('ad_hisab_row', $s->fetchAll())]); }
    $s = ad_db()->prepare('SELECT * FROM ad_hisab WHERE acct = ? AND month = ? AND ver = ?'); $s->execute([$a, $m[2], (int)$m[3]]); $r = $s->fetch(); if (!$r) ad_fail(404, 'no_version', 'That version is not kept.'); $lines = $r['book'] ? json_decode((string)gzinflate((string)base64_decode((string)$r['book']))) : null; ad_out(200, ['ok' => true, 'sheet' => ad_hisab_row($r), 'lines' => $lines]); }
  if ($path === '/night/run' && $method === 'POST') {
    $who = ad_caller(); ad_need_owner($who);
    $tk = json_decode((string)ad_setting('night_token'), true); if (!$tk || $tk['exp'] <= time() + 60) ad_fail(409, 'no_pass', 'No Google Drive pass yet – the helper gives one first.');
    ad_log($who['who'], 'night_run', ['by_hand' => true]);
    // the server's job looks every 15 minutes: a fresh Drive pass means "audit now"
    ad_out(200, ['ok' => true, 'message' => 'The night audit starts on the server within 15 minutes. It takes a few minutes; then press “Show last night”.']);
  }
  if ($path === '/night' && $method === 'GET') {
    $who = ad_caller(); if (!$who['owner'] && empty($who['key'])) ad_fail(403, 'owner_only', 'Only the owner can do this.');
    $r = ad_setting('night_last'); ad_out(200, ['ok' => true, 'night' => $r ? json_decode($r) : null]);
  }
  // ---- API keys (connections) ----
  if ($path === '/keys' && $method === 'GET') { $who = ad_caller(); ad_need_owner($who); ad_out(200, ['ok' => true, 'keys' => ad_db()->query('SELECT id, name, key_tail, can_write, active, created_at, created_by, last_used FROM ad_api_keys ORDER BY id DESC')->fetchAll()]); }
  if ($path === '/keys' && $method === 'POST') {
    $who = ad_caller(); ad_need_owner($who); $b = ad_body(); $name = trim((string)($b['name'] ?? '')) ?: 'Connection';
    $key = 'adk_' . bin2hex(random_bytes(24));
    ad_db()->prepare('INSERT INTO ad_api_keys (name, key_hash, key_tail, can_write, active, created_at, created_by) VALUES (?,?,?,?,1,?,?)')->execute([substr($name, 0, 120), hash('sha256', $key), substr($key, -6), !empty($b['can_write']) ? 1 : 0, ad_now(), $who['who']]);
    ad_log($who['who'], 'key_made', ['name' => $name, 'tail' => substr($key, -6), 'can_write' => !empty($b['can_write'])]);
    ad_out(200, ['ok' => true, 'key' => $key, 'message' => 'Copy the key now. It is shown only once.']);
  }
  if (preg_match('#^/keys/(\d+)$#', $path, $m) && $method === 'DELETE') {
    $who = ad_caller(); ad_need_owner($who);
    ad_db()->prepare('UPDATE ad_api_keys SET active = 0 WHERE id = ?')->execute([(int)$m[1]]); ad_log($who['who'], 'key_off', ['id' => (int)$m[1]]);
    ad_out(200, ['ok' => true]);
  }
  // ---- export / import (for any connection, incl. MoreOrderz calling us) ----
  if ($path === '/export' && $method === 'GET') {
    $who = ad_caller(); ad_need_read($who); $s = ad_state(); ad_log($who['who'], 'export', ['version' => $s ? (int)$s['version'] : 0]);
    ad_out(200, ['ok' => true, 'source' => 'Audit Desk', 'api' => AD_API_VERSION, 'version' => $s ? (int)$s['version'] : 0, 'encrypted' => $s ? (bool)$s['encrypted'] : false, 'counts' => $s ? json_decode((string)$s['counts'], true) : [], 'data' => $s ? ($s['encrypted'] ? $s['data'] : ad_obj($s['data'])) : null]);
  }
  if ($path === '/import' && $method === 'POST') {
    $who = ad_caller(); if (!$who['write']) ad_fail(403, 'read_only', 'This key may only read.'); $b = ad_body();
    if (!isset($b['data']) || !is_array($b['data'])) ad_fail(400, 'no_data', 'Nothing to bring in.');
    $s = ad_state(); $before = $s && !$s['encrypted'] ? ad_counts(ad_assoc($s['data'])) : [];
    if (!empty($b['preview'])) ad_out(200, ['ok' => true, 'preview' => true, 'before' => $before, 'after' => ad_counts($b['data'])]);
    // nothing is deleted: the incoming parts are added on top of what is there, under the key "connections/<source>"
    if ($s && $s['encrypted']) ad_fail(409, 'locked', 'The data on the server is locked with a passphrase. Bring the data in from the tool.');
    $cur = $s ? ad_obj($s['data']) : new stdClass();
    $src = preg_replace('/[^a-z0-9_-]/i', '', (string)($b['source'] ?? 'import')) ?: 'import';
    if (!isset($cur->connections) || !is_object($cur->connections)) $cur->connections = new stdClass();
    $cur->connections->{$src} = (object)['at' => ad_now(), 'by' => $who['who'], 'data' => ad_body_obj()->data];
    ad_out(200, ad_save_state($who, $cur, false, null, 'brought in from ' . $src));
  }
  // ---- MoreOrderz connector ----
  if ($path === '/connect/moreorderz' && $method === 'GET') { $who = ad_caller(); ad_need_owner($who); $u = (string)ad_setting('mo_url'); $k = (string)ad_setting('mo_key'); ad_out(200, ['ok' => true, 'url' => $u, 'has_key' => $k !== '', 'key_tail' => $k !== '' ? substr($k, -4) : '', 'last' => json_decode((string)ad_setting('mo_last'), true)]); }
  if ($path === '/connect/moreorderz' && $method === 'POST') {
    $who = ad_caller(); ad_need_owner($who); $b = ad_body(); $url = trim((string)($b['url'] ?? ''));
    if ($url !== '' && !preg_match('#^https://[a-z0-9.-]+(/[^\s]*)?$#i', $url)) ad_fail(400, 'bad_url', 'The address must start with https://');
    ad_setting('mo_url', $url !== '' ? rtrim($url, '/') : null); if (isset($b['key'])) ad_setting('mo_key', trim((string)$b['key']) !== '' ? trim((string)$b['key']) : null);
    ad_log($who['who'], 'mo_settings', ['url' => $url]); ad_out(200, ['ok' => true]);
  }
  if ($path === '/connect/moreorderz/test' && $method === 'POST') {
    $who = ad_caller(); ad_need_owner($who); $r = ad_mo_call('GET', '/api/audit-desk/ping');
    $ok = $r['code'] === 200 && !empty($r['json']['ok']);
    ad_out(200, ['ok' => $ok, 'code' => $r['code'], 'message' => $ok ? 'MoreOrderz answered.' : ($r['code'] === 404 ? 'MoreOrderz is reachable, but its Audit Desk connection is not switched on yet.' : 'MoreOrderz did not answer (' . ($r['error'] ?: $r['code']) . ').')]);
  }
  if ($path === '/connect/moreorderz/send' && $method === 'POST') {
    $who = ad_caller(); ad_need_owner($who); $b = ad_body(); $s = ad_state();
    if (!$s) ad_fail(400, 'empty', 'There is no data on the server yet.'); if ($s['encrypted']) ad_fail(409, 'locked', 'The data is locked with a passphrase; it cannot be sent.');
    $data = ad_obj($s['data']); $counts = ad_counts(ad_assoc($s['data']));
    if (!empty($b['preview'])) ad_out(200, ['ok' => true, 'preview' => true, 'counts' => $counts]);
    $r = ad_mo_call('POST', '/api/audit-desk/import', ['source' => 'audit-desk', 'version' => (int)$s['version'], 'counts' => $counts, 'data' => $data]);
    $ok = $r['code'] === 200 && !empty($r['json']['ok']); ad_setting('mo_last', json_encode(['at' => ad_now(), 'what' => 'send', 'ok' => $ok, 'counts' => $counts]));
    ad_log($who['who'], 'mo_send', ['ok' => $ok, 'code' => $r['code'], 'counts' => $counts]);
    ad_out($ok ? 200 : 502, ['ok' => $ok, 'counts' => $counts, 'answer' => $r['json'], 'message' => $ok ? 'Sent to MoreOrderz.' : 'MoreOrderz did not take the data (' . ($r['error'] ?: $r['code']) . ').']);
  }
  if ($path === '/connect/moreorderz/bring' && $method === 'POST') {
    $who = ad_caller(); ad_need_owner($who); $b = ad_body(); $r = ad_mo_call('GET', '/api/audit-desk/export');
    if ($r['code'] !== 200 || empty($r['json']['ok'])) ad_out(502, ['ok' => false, 'message' => 'MoreOrderz did not give the data (' . ($r['error'] ?: $r['code']) . ').']);
    $incoming = $r['obj']->data ?? new stdClass(); $counts = ad_counts(ad_assoc($incoming));
    if (!empty($b['preview'])) ad_out(200, ['ok' => true, 'preview' => true, 'counts' => $counts]);
    $s = ad_state(); if ($s && $s['encrypted']) ad_fail(409, 'locked', 'The data here is locked with a passphrase.');
    $cur = $s ? ad_obj($s['data']) : new stdClass(); if (!isset($cur->connections) || !is_object($cur->connections)) $cur->connections = new stdClass();
    $cur->connections->moreorderz = (object)['at' => ad_now(), 'by' => $who['who'], 'data' => $incoming];
    $res = ad_save_state($who, $cur, false, null, 'brought in from MoreOrderz'); ad_setting('mo_last', json_encode(['at' => ad_now(), 'what' => 'bring', 'ok' => true, 'counts' => $counts]));
    ad_out(200, $res + ['counts' => $counts, 'message' => 'MoreOrderz data brought in (kept apart, nothing replaced).']);
  }
  // ---- backups ----
  if ($path === '/backups' && $method === 'GET') { $who = ad_caller(); if (!$who['owner'] && empty($who['key'])) ad_fail(403, 'owner_only', 'Only the owner can do this.'); /* owner, or a key (the helper copies backups into Drive) */ ad_out(200, ['ok' => true, 'keep' => AD_KEEP + ['yearly' => 'for ever'], 'drill' => json_decode((string)ad_setting('backup_drill'), true), 'backups' => ad_backup_list()]); }
  if ($path === '/backups/now' && $method === 'POST') { $who = ad_caller(); ad_need_owner($who); ad_out(200, ad_backup_make($who['who'])); }
  if (preg_match('#^/backups/(\d{4}-\d{2}-\d{2})/file$#', $path, $m) && $method === 'GET') {
    $who = ad_caller(); if (!$who['owner'] && empty($who['key'])) ad_fail(403, 'owner_only', 'Only the owner can do this.'); ad_log($who['who'], 'backup_read', ['date' => $m[1]]); $r = ad_backup_read($m[1]);
    header('Content-Type: application/gzip'); header('Content-Disposition: attachment; filename="Audit Desk backup ' . $m[1] . '.json.gz"'); header('Cache-Control: no-store'); readfile($r['file']); exit;
  }
  if (preg_match('#^/backups/(\d{4}-\d{2}-\d{2})/restore$#', $path, $m) && $method === 'POST') {
    $who = ad_caller(); ad_need_owner($who); $b = ad_body(); $r = ad_backup_read($m[1]); $st = $r['payload']->state ?? null;
    if (!$st) ad_fail(400, 'empty', 'That backup has no data.');
    $counts = $st->encrypted ? ['bytes' => strlen((string)$st->data)] : ad_counts(ad_assoc((string)$st->data)); $cur = ad_state();
    if (!empty($b['preview'])) ad_out(200, ['ok' => true, 'preview' => true, 'date' => $m[1], 'version' => (int)$st->version, 'counts' => $counts, 'now' => $cur ? json_decode((string)$cur['counts'], true) : []]);
    ad_out(200, ad_save_state($who, (string)$st->data, (bool)$st->encrypted, null, 'brought back the backup of ' . $m[1]) + ['data' => $st->encrypted ? (string)$st->data : json_decode((string)$st->data), 'encrypted' => (bool)$st->encrypted]);
  }
  ad_fail(404, 'not_found', 'No such address.');
}

if (PHP_SAPI === 'cli' && realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) {
  // php api/index.php install   → creates the tables (safe to run again)
  if (($argv[1] ?? '') === 'install') { echo json_encode(ad_install()), "\n"; exit(0); }
  // php index.php backup   → today's backup + clean-up (+ check of the newest backup on the 1st of the month)
  if (($argv[1] ?? '') === 'backup') { $r = ad_backup_make('night job', $argv[2] ?? null); if (gmdate('d') === '01') $r['drill'] = ad_backup_drill(); echo json_encode($r, AD_J), "\n"; exit(0); }
  // php index.php nightkey [https://audit.moreorderz.com/api]  → makes the night job's own key and writes ~/audit_desk/night.json (0600)
  if (($argv[1] ?? '') === 'nightkey') {
    $f = dirname(getenv('AD_CONFIG') ?: dirname(__DIR__, 4) . '/audit_desk/config.php') . '/night.json';
    if (is_file($f) && ($argv[3] ?? '') !== 'force') { echo "night.json is already there\n"; exit(0); }
    ad_db()->prepare("UPDATE ad_api_keys SET active = 0 WHERE name = 'Night audit (server)'")->execute();
    $key = 'adk_' . bin2hex(random_bytes(24));
    ad_db()->prepare('INSERT INTO ad_api_keys (name, key_hash, key_tail, can_write, active, created_at, created_by) VALUES (?,?,?,1,1,?,?)')->execute(['Night audit (server)', hash('sha256', $key), substr($key, -6), ad_now(), 'server set-up']);
    $old = umask(0077); file_put_contents($f, json_encode(['api' => $argv[2] ?? 'https://audit.moreorderz.com/api', 'key' => $key], AD_J)); umask($old); chmod($f, 0600);
    ad_log('server set-up', 'key_made', ['name' => 'Night audit (server)', 'tail' => substr($key, -6)]); echo "night key made\n"; exit(0);
  }
  fwrite(STDERR, "usage: php index.php install | backup | nightkey\n"); exit(1);
}
if (!defined('AD_NO_ROUTE')) {
  try { ad_route(); } catch (Throwable $e) { error_log('audit-desk api: ' . $e->getMessage()); ad_fail(500, 'server', 'Something went wrong on the server. Nothing was changed.'); }
}
