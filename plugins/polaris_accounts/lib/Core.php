<?php
declare(strict_types=1);

namespace Polaris\Accounts;

final class Problem extends \RuntimeException
{
    public function __construct(public readonly string $reason, public readonly int $status = 400)
    {
        parent::__construct($reason);
    }
}

final class Codec
{
    public static function encode(string $value): string
    {
        return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
    }

    public static function decode(string $value): string
    {
        $decoded = base64_decode(strtr($value, '-_', '+/'), true);
        if ($decoded === false) {
            throw new Problem('malformed_message', 502);
        }

        return $decoded;
    }

    public static function id(string $value): string
    {
        if (!preg_match('/^[a-f0-9]{32}$/D', $value)) {
            throw new Problem('account_missing', 404);
        }

        return $value;
    }

    public static function messageId(string $value): string
    {
        if (!preg_match('/^[a-zA-Z0-9_-]{1,128}$/D', $value)) {
            throw new Problem('bad_message');
        }

        return $value;
    }
}

/** Fixed OAuth endpoints. Never derive the redirect URI from a Host header. */
final class Configuration
{
    public readonly string $key;
    public readonly string $client;
    public readonly string $secret;
    public readonly string $redirect;

    public function __construct(array $settings)
    {
        if (!function_exists('sodium_crypto_aead_xchacha20poly1305_ietf_encrypt')) {
            throw new Problem('configuration', 503);
        }
        $key = base64_decode(trim((string) ($settings['key'] ?? getenv('POLARIS_MAIL_KEY'))), true);
        $this->client = trim((string) ($settings['client_id'] ?? getenv('POLARIS_GOOGLE_CLIENT_ID')));
        $this->secret = trim((string) ($settings['client_secret'] ?? getenv('POLARIS_GOOGLE_CLIENT_SECRET')));
        $this->redirect = trim((string) ($settings['redirect_uri'] ?? getenv('POLARIS_GOOGLE_REDIRECT_URI')));
        $url = parse_url($this->redirect);
        $local = in_array($url['host'] ?? '', ['localhost', '127.0.0.1', '[::1]'], true);
        if (!is_string($key) || strlen($key) !== 32 || !$this->client || !$this->secret
            || empty($url['host']) || isset($url['user']) || isset($url['pass']) || isset($url['fragment'])
            || !filter_var($this->redirect, FILTER_VALIDATE_URL)
            || (($url['scheme'] ?? '') !== 'https' && !($local && ($url['scheme'] ?? '') === 'http'))
            || ($url['query'] ?? '') !== '_task=polaris&_action=callback') {
            throw new Problem('configuration', 503);
        }

        $this->key = $key;
    }
}

/**
 * A store is bound to the authenticated Roundcube user for its entire lifetime.
 * The AEAD associated data binds ciphertext to its owner, row, provider and subject.
 * Revisions prevent a late refresh from recreating an unlinked or replaced grant.
 */
final class Store
{
    private string $accounts;
    private string $requests;

    public function __construct(
        private readonly \rcube_db $db,
        private readonly int $owner,
        private readonly Configuration $config,
    ) {
        if ($owner < 1) {
            throw new Problem('not_authenticated', 401);
        }
        $this->accounts = $db->table_name('polaris_accounts', true);
        $this->requests = $db->table_name('polaris_requests', true);
    }

    private function query(string $sql, ...$args)
    {
        $res = $this->db->query($sql, ...$args);
        if (!$res || $this->db->is_error($res)) {
            throw new Problem('database', 503);
        }
        return $res;
    }

    public function digest(string $purpose, string $data): string
    {
        return hash_hmac('sha256', $purpose . "\0" . $data, $this->config->key);
    }

    private function associated(string $id, string $subject, int $revision): string
    {
        return "polaris-v1|{$this->owner}|gmail|{$id}|{$subject}|{$revision}|{$this->config->client}";
    }

    private function seal(array $item): string
    {
        $nonce = random_bytes(SODIUM_CRYPTO_AEAD_XCHACHA20POLY1305_IETF_NPUBBYTES);
        $encrypted = sodium_crypto_aead_xchacha20poly1305_ietf_encrypt(
            json_encode($item['grant'], JSON_THROW_ON_ERROR),
            $this->associated($item['id'], $item['hash'], $item['revision']),
            $nonce, $this->config->key
        );
        return base64_encode($nonce . $encrypted);
    }

    private function open(array $row): array
    {
        $raw = base64_decode($row['payload'], true);
        $n = SODIUM_CRYPTO_AEAD_XCHACHA20POLY1305_IETF_NPUBBYTES;
        if ($raw === false || strlen($raw) <= $n) {
            throw new Problem('locked', 503);
        }
        $json = sodium_crypto_aead_xchacha20poly1305_ietf_decrypt(
            substr($raw, $n),
            $this->associated($row['account_id'], $row['subject_hash'], (int) $row['revision']),
            substr($raw, 0, $n), $this->config->key
        );
        if ($json === false) {
            throw new Problem('locked', 503);
        }
        return [
            'id' => $row['account_id'], 'hash' => $row['subject_hash'], 'revision' => (int) $row['revision'],
            'grant' => json_decode($json, true, 16, JSON_THROW_ON_ERROR),
        ];
    }

    public function find(string $id): array
    {
        $res = $this->query("SELECT * FROM {$this->accounts} WHERE user_id=? AND account_id=? AND provider=?",
            $this->owner, Codec::id($id), 'gmail');
        $row = $this->db->fetch_assoc($res);
        if (!$row) {
            throw new Problem('account_missing', 404);
        }
        return $this->open($row);
    }

    public function bySubject(string $subject): ?array
    {
        $hash = $this->digest('gmail-sub', $subject);
        $res = $this->query("SELECT * FROM {$this->accounts} WHERE user_id=? AND provider=? AND subject_hash=?",
            $this->owner, 'gmail', $hash);
        $row = $this->db->fetch_assoc($res);
        return $row ? $this->open($row) : null;
    }

    public function listing(): array
    {
        $res = $this->query("SELECT * FROM {$this->accounts} WHERE user_id=? AND provider=?",
            $this->owner, 'gmail');
        $list = [];
        while ($row = $this->db->fetch_assoc($res)) {
            $item = $this->open($row);
            $list[] = [
                'id' => $item['id'], 'provider' => 'gmail', 'email' => $item['grant']['email'],
                'status' => !empty($item['grant']['reauth']) ? 'reauth' : 'connected',
                'linkedAt' => $item['grant']['linkedAt'],
            ];
        }
        usort($list, fn($a, $b) => [$a['linkedAt'], $a['email']] <=> [$b['linkedAt'], $b['email']]);
        return $list;
    }

    public function create(array $grant): array
    {
        $item = ['id' => bin2hex(random_bytes(16)), 'hash' => $this->digest('gmail-sub', $grant['sub']),
            'revision' => 1, 'grant' => $grant];
        $this->query("INSERT INTO {$this->accounts} (account_id,user_id,provider,subject_hash,revision,payload)
            VALUES (?,?,?,?,?,?)", $item['id'], $this->owner, 'gmail', $item['hash'], 1, $this->seal($item));
        return $item;
    }

    public function replace(array $item, array $grant): array
    {
        $prior = $item['revision'];
        $item['revision']++;
        $item['grant'] = $grant;
        $res = $this->query("UPDATE {$this->accounts} SET payload=?, revision=?
            WHERE user_id=? AND account_id=? AND provider=? AND revision=?",
            $this->seal($item), $item['revision'], $this->owner, $item['id'], 'gmail', $prior);
        if ($this->db->affected_rows($res) !== 1) {
            throw new Problem('changed', 409);
        }
        return $item;
    }

    /** Remove local access first. One Google grant may be shared across logins. */
    public function remove(array $item): bool
    {
        $res = $this->query("DELETE FROM {$this->accounts} WHERE user_id=? AND account_id=? AND revision=?",
            $this->owner, $item['id'], $item['revision']);
        if ($this->db->affected_rows($res) !== 1) {
            throw new Problem('changed', 409);
        }
        $res = $this->query("SELECT account_id FROM {$this->accounts} WHERE subject_hash=? AND provider=?",
            $item['hash'], 'gmail');
        return !$this->db->fetch_assoc($res);
    }

    public function reserve(string $hash, string $target, int $ttl): void
    {
        $this->query("DELETE FROM {$this->requests} WHERE expires_at<?", time());
        $res = $this->query("SELECT request_hash FROM {$this->requests} WHERE request_hash=?", $hash);
        if ($this->db->fetch_assoc($res)) {
            throw new Problem('duplicate', 409);
        }
        $this->query("INSERT INTO {$this->requests} (request_hash,user_id,target_id,expires_at) VALUES (?,?,?,?)",
            $hash, $this->owner, $target, time() + $ttl);
    }

    /** The conditional DELETE is the actual one-use gate even on concurrent callbacks. */
    public function consume(string $hash): string
    {
        $res = $this->query("SELECT target_id FROM {$this->requests} WHERE request_hash=? AND user_id=? AND expires_at>=?",
            $hash, $this->owner, time());
        $row = $this->db->fetch_assoc($res);
        if (!$row) {
            throw new Problem('bad_state');
        }
        $res = $this->query("DELETE FROM {$this->requests} WHERE request_hash=? AND user_id=? AND expires_at>=?",
            $hash, $this->owner, time());
        if ($this->db->affected_rows($res) !== 1) {
            throw new Problem('bad_state');
        }
        return trim($row['target_id']);
    }
}
