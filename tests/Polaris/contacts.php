<?php
declare(strict_types=1);

// Only populate a logged-in, synthetic user in the isolated SQLite test site.
$file = $argv[1] ?? '';
if (PHP_SAPI !== 'cli' || !preg_match('/^polaris-accounts-[a-f0-9-]+\.db$/D', basename($file))
    || !is_file($file)
    || !str_starts_with((string) file_get_contents(dirname($file, 2) . '/config/config.inc.php'), '<?php // Polaris local test')) {
    throw new RuntimeException('Expected a Polaris test site');
}
$db = new PDO('sqlite:' . $file);
$prefix = $db->query("SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='north_contacts'")->fetchColumn() ? 'north_' : '';
$owner = $db->query("SELECT user_id FROM {$prefix}users WHERE username='lin@polaris.example'")->fetchColumn();
if (!$owner) {
    throw new RuntimeException('Log in to the synthetic account first');
}
$insert = $db->prepare("INSERT INTO {$prefix}contacts (user_id, name, email, vcard, del) VALUES (?,?,?,?,?)");
$add = static function (string $name, string $emails, string $city, int $deleted = 0) use ($insert, $owner): void {
    $addresses = explode(',', $emails);
    $mail = implode("\r\nEMAIL:", $addresses);
    $card = "BEGIN:VCARD\r\nVERSION:3.0\r\nFN:{$name}\r\nEMAIL:{$mail}\r\n"
        . "ADR;TYPE=HOME:;;Private street;Unknown;上海;;\r\nADR;TYPE=WORK:;;;{$city};;;\r\n"
        . "NOTE:郑州 private note\r\nEND:VCARD\r\n";
    $insert->execute([$owner, $name, $emails, $card, $deleted]);
};
$db->beginTransaction();
$add('郑晓星', 'zheng@polaris.example', '郑州市');
$add('陈航', 'chen@polaris.example', ' zHenGZhou ');
$add('林海', 'lin.hai@polaris.example', '上海');
$add('周清', 'zhou@polaris.example', '武汉');
$add('Alex Morgan', 'alex@polaris.example', 'New York City');
$add('Nadia', 'nadia@polaris.example', 'Dhaka');
$add('Sam Lee', 'sam@polaris.example', 'Los Angeles');
if (($argv[2] ?? '') === 'api') {
    $add('已删除', 'deleted@polaris.example', 'CGO', 1);
    $add('同名', 'other@polaris.example', 'West New York');
    $add('无效', 'invalid', '上海市');
    $add('长地址簿', 'one@polaris.example,two@polaris.example', 'london');
    for ($i = 0; $i < 50; $i++) {
        $add("Test {$i}", "test{$i}@polaris.example", 'Madrid');
    }
    $add('Lily', 'lily@polaris.example', 'Paris');
}
$db->commit();
