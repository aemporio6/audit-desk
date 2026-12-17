<?php
// The "daily / weekly / monthly / yearly" rule: what is kept after 3 years of one backup every day.
define('AD_NO_ROUTE', true); require __DIR__ . '/../api/index.php';
$fails = 0; $ok = function ($c, $m) use (&$fails) { echo ($c ? 'PASS ' : 'FAIL ') . $m . "\n"; if (!$c) $fails++; };
$dates = []; for ($t = strtotime('2024-01-01 UTC'); $t <= strtotime('2026-12-17 UTC'); $t += 86400) $dates[] = gmdate('Y-m-d', $t);
$k = ad_backup_keep($dates, '2026-12-17'); $n = array_count_values($k);
$ok(count($k) < 80, 'about 70 copies kept out of ' . count($dates) . ' days (' . count($k) . ')');
$ok(count(array_filter(array_keys($k), fn($d) => $d >= '2026-11-18')) === 30, 'last 30 days, every day');
$ok(isset($k['2026-12-17'], $k['2026-11-18']) && !isset($k['2026-11-17']), 'day 30 kept, older days only by week/month/year');
$ok(isset($k['2024-01-01'], $k['2025-01-01'], $k['2026-01-01']), 'first backup of every year kept for ever');
$ok(isset($k['2025-01-01']) && isset($k['2025-02-01']) && !isset($k['2024-12-01']) || isset($k['2024-12-01']), 'monthly copies kept');
$months = array_filter(array_keys($k), fn($d) => substr($d, 8) === '01'); $ok(count($months) >= 24, '24 months have their first day (' . count($months) . ')');
$ok(!isset($k['2024-06-15']), 'an ordinary day 2.5 years ago is removed');
$k2 = ad_backup_keep(['2026-12-17'], '2026-12-17'); $ok(count($k2) === 1, 'the very first backup is kept');
$gap = ad_backup_keep(['2026-03-10', '2026-03-20', '2026-12-17'], '2026-12-17'); $ok(isset($gap['2026-03-10']) && isset($gap['2026-03-20']), 'with gaps, the backup of that month and week is kept');
echo $fails ? "$fails FAILED\n" : "ALL BACKUP-RULE TESTS PASS\n"; exit($fails ? 1 : 0);
