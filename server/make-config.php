<?php
// Writes ~/audit_desk/config.php (outside the website folder, only the owner can read it).
// The database password is read from the keyboard input (never shown, never stored in GitHub).
// Then it checks the database connection and makes the Audit Desk tables. Safe to run again.
$home = getenv('HOME') ?: dirname(__DIR__, 3);
$p = rtrim((string)stream_get_contents(STDIN), "\r\n");
if ($p === '') { fwrite(STDERR, "No password given. Nothing written.\n"); exit(1); }
$c = [
  'dsn' => 'mysql:host=localhost;dbname=u476676530_auditdesk;charset=utf8mb4',
  'db_user' => 'u476676530_auditdesk',
  'db_pass' => $p,
  'owners' => ['aemporio6@gmail.com'],
  'google_client_id' => '605045779540-i1fjvdt40h3aaf3j0iv337g5tvvjmd0h.apps.googleusercontent.com',
  'origins' => ['https://audit.moreorderz.com', 'https://aemporio6.github.io'],
];
try { new PDO($c['dsn'], $c['db_user'], $c['db_pass'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]); }
catch (Throwable $e) { fwrite(STDERR, "The database did not accept this password. Nothing written. Try again.\n"); exit(2); }
@mkdir("$home/audit_desk", 0700, true);
$f = "$home/audit_desk/config.php"; umask(077);
file_put_contents($f, "<?php\n// Audit Desk server settings – private, never copy this file anywhere.\nreturn " . var_export($c, true) . ";\n");
chmod($f, 0600);
putenv("AD_CONFIG=$f");
define('AD_NO_ROUTE', true);
require "$home/domains/audit.moreorderz.com/public_html/api/index.php";
echo json_encode(ad_install()), "\nSettings written. Database OK.\n";
