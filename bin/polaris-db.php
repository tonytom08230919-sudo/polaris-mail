<?php
/**
 * Add Polaris account storage to an existing Roundcube database.
 * No changes to users, identities, preferences or the upstream schema version.
 */
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

define('INSTALL_PATH', dirname(__DIR__) . '/');
require_once INSTALL_PATH . 'program/include/clisetup.php';

function polaris_db_error(string $message): never
{
    fwrite(STDERR, $message . PHP_EOL);
    exit(1);
}

$mode = $argv[1] ?? '--check';
if (count($argv) > 2 || !in_array($mode, ['--check', '--install'], true)) {
    polaris_db_error('Usage: php bin/polaris-db.php [--check|--install]');
}

$db = rcmail_utils::db();
$tables = $db->list_tables();
if (!in_array($db->table_name('users'), $tables, true)) {
    polaris_db_error('No Roundcube users table. Check db_dsnw and db_prefix. Use bin/initdb.sh for an empty database.');
}
$expected = [
    'polaris_accounts' => ['account_id', 'user_id', 'provider', 'subject_hash', 'revision', 'payload'],
    'polaris_requests' => ['request_hash', 'user_id', 'target_id', 'expires_at'],
];
$present = array_filter(array_keys($expected), fn($name) => in_array($db->table_name($name), $tables, true));

if (!$present) {
    if ($mode !== '--install') {
        polaris_db_error('Account tables are absent. Back up the database and run php bin/polaris-db.php --install.');
    }
    rcmail_utils::db_init(INSTALL_PATH . 'plugins/polaris_accounts/SQL');
} elseif (count($present) !== count($expected)) {
    polaris_db_error('Incomplete account schema. No changes made. Check the database before continuing.');
}

foreach ($expected as $name => $fields) {
    $columns = $db->list_cols($db->table_name($name));
    if (!$columns || array_diff($fields, $columns)) {
        polaris_db_error("Unexpected schema in {$name}. Check the installed version.");
    }
}
echo "Polaris account tables OK.\n";
