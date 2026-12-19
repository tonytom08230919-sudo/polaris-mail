<?php
declare(strict_types=1);

namespace Polaris\Accounts;

final class Mail
{
    public const FILE_LIMIT = 12582912;
    private const TEXT_LIMIT = 2097152;

    public function __construct(
        private readonly Store $store,
        private readonly Google $google,
        private readonly string $id,
        private readonly GmailInbox $inbox,
    ) {}

    private static function filename(string $value): string
    {
        $text = preg_replace('/[\x00-\x1F\x7F\/\\\\:"<>|?*\x{202A}-\x{202E}\x{2066}-\x{2069}]/u', '_', $value);
        return mb_strcut(trim((string) $text, " ."), 0, 200, 'UTF-8') ?: 'attachment.bin';
    }

    /** Pick the text variant of multipart/alternative. Never render sender HTML. */
    private static function parts(array $part, array &$files, int $depth = 0): array
    {
        if ($depth > 24) {
            throw new Problem('malformed_message', 502);
        }
        $type = strtolower($part['mimeType'] ?? 'application/octet-stream');
        $headers = GmailInbox::headers(['payload' => $part]);
        $attachment = !empty($part['filename']) || stripos($headers['content-disposition'] ?? '', 'attachment') === 0;
        if (!$attachment && str_starts_with($type, 'multipart/')) {
            $texts = [];
            foreach ($part['parts'] ?? [] as $child) {
                $result = self::parts($child, $files, $depth + 1);
                if ($type === 'multipart/alternative') {
                    if ($result && (!$texts || $result[0]['mimeType'] === 'text/plain')) {
                        $texts = $result;
                    }
                } else {
                    array_push($texts, ...$result);
                }
            }
            return $texts;
        }
        if (!$attachment && in_array($type, ['text/plain', 'text/html'], true)) {
            $part['mimeType'] = $type;
            return [$part];
        }
        if (isset($part['body']['data']) || !empty($part['body']['attachmentId'])) {
            $files[] = [
                'index' => count($files), 'name' => self::filename((string) ($part['filename'] ?? '')),
                'size' => (int) ($part['body']['size'] ?? 0), 'body' => $part['body'],
            ];
        }
        return [];
    }

    private function bytes(string $message, array $body, int $limit): string
    {
        if (($body['size'] ?? 0) > $limit) {
            throw new Problem('too_large', 413);
        }
        if (!empty($body['attachmentId'])) {
            $token = $body['attachmentId'];
            if (!is_string($token) || !preg_match('/^[a-zA-Z0-9_-]{1,4096}={0,2}$/D', $token)) {
                throw new Problem('malformed_message', 502);
            }
            $body = $this->google->get($this->id, 'messages/' . $message . '/attachments/' . rawurlencode($token));
        }
        $bytes = Codec::decode($body['data'] ?? '');
        if (strlen($bytes) > $limit) {
            throw new Problem('too_large', 413);
        }
        return $bytes;
    }

    private function fetch(string $message, string $format = 'full'): array
    {
        return $this->google->get($this->id, 'messages/' . Codec::messageId($message), ['format' => $format]);
    }

    public function read(string $message): array
    {
        $data = $this->fetch($message);
        $files = [];
        $parts = self::parts($data['payload'] ?? [], $files);
        $text = '';
        $truncated = false;
        foreach ($parts as $part) {
            $remaining = self::TEXT_LIMIT - strlen($text);
            if ($remaining < 1 || ($part['body']['size'] ?? 0) > $remaining) {
                $truncated = true;
                break;
            }
            $partText = $this->bytes($message, $part['body'] ?? [], $remaining);
            $headers = GmailInbox::headers(['payload' => $part]);
            if (preg_match('/charset\s*=\s*["\x27]?([\w.-]+)/i', $headers['content-type'] ?? '', $match)) {
                $partText = \rcube_charset::convert($partText, $match[1], 'UTF-8');
            }
            if ($part['mimeType'] === 'text/html') {
                $partText = (new \rcube_html2text($partText, false, \rcube_html2text::LINKS_END, 0, 'UTF-8'))->get_text();
            }
            $text .= ($text === '' ? '' : "\n\n") . trim($partText);
        }
        $headers = GmailInbox::headers($data);
        $reply = \rcube_mime::decode_address_list($headers['reply-to'] ?? $headers['from'] ?? '', 1, true, null, true);
        $result = $this->inbox->summary($data);
        $result['hasAttachments'] = (bool) $files;
        return $result + [
            'cc' => InboxPage::header($headers['cc'] ?? ''),
            'replyTo' => filter_var(reset($reply), FILTER_VALIDATE_EMAIL) ?: '',
            'text' => $text, 'truncated' => $truncated,
            'files' => array_map(fn($file) => array_diff_key($file, ['body' => true]), $files),
        ];
    }

    public function download(string $message, string $index): array
    {
        $data = $this->fetch($message);
        $files = [];
        self::parts($data['payload'] ?? [], $files);
        if (!ctype_digit($index) || !isset($files[$index])) {
            throw new Problem('message_missing', 404);
        }
        $file = $files[$index];
        return ['name' => $file['name'], 'bytes' => $this->bytes($message, $file['body'], self::FILE_LIMIT)];
    }

    public function change(string $message, string $action): array
    {
        $path = 'messages/' . Codec::messageId($message);
        if (in_array($action, ['trash', 'untrash'], true)) {
            $this->google->post($this->id, "{$path}/{$action}", []);
        } else {
            [$property, $label] = match ($action) {
                'read' => ['removeLabelIds', 'UNREAD'], 'unread' => ['addLabelIds', 'UNREAD'],
                'star' => ['addLabelIds', 'STARRED'], 'unstar' => ['removeLabelIds', 'STARRED'],
                'archive' => ['removeLabelIds', 'INBOX'], 'inbox' => ['addLabelIds', 'INBOX'],
                default => throw new Problem('bad_action'),
            };
            $this->google->post($this->id, "{$path}/modify", [$property => [$label]]);
        }
        return ['accountId' => $this->id, 'id' => $message, 'action' => $action];
    }

    private function recipients(string $text): array
    {
        if (preg_match('/[\r\n\x00]/', $text)) {
            throw new Problem('bad_address');
        }
        $addresses = preg_split('/[,;，；]/u', $text);
        $result = [];
        foreach ($addresses as $address) {
            $address = trim($address);
            if ($address === '') {
                continue;
            }
            if (!filter_var($address, FILTER_VALIDATE_EMAIL) || preg_match('/[\x00-\x20\x7F<>"]/', $address)) {
                throw new Problem('bad_address');
            }
            $result[] = $address;
        }
        return array_unique($result);
    }

    /** Use only server-verified upload paths; never accept paths or MIME headers from the form. */
    private function attach(\Mail_mime $mime, array $files, int $expected): void
    {
        $paths = $files['tmp_name'] ?? [];
        if (!is_array($paths) || count($paths) !== $expected || $expected > 10) {
            throw new Problem('upload', 413);
        }
        $total = 0;
        foreach ($paths as $i => $path) {
            if (!is_string($path) || ($files['error'][$i] ?? null) !== UPLOAD_ERR_OK || !is_uploaded_file($path)) {
                throw new Problem('upload', 413);
            }
            $total += filesize($path);
            if ($total > self::FILE_LIMIT) {
                throw new Problem('too_large', 413);
            }
            $ok = $mime->addAttachment($path, 'application/octet-stream', self::filename($files['name'][$i]), true);
            if ($ok !== true) {
                throw new Problem('upload');
            }
        }
    }

    public function send(array $form, array $files): array
    {
        $sender = $this->store->find($this->id)['grant']['email'];
        if (!hash_equals($sender, $form['from'])) {
            throw new Problem('changed', 409);
        }
        if (!preg_match('/^[0-9a-f]{32}$/D', $form['sendKey']) || strlen($form['subject']) > 900
            || preg_match('/[\x00-\x1F\x7F]/', $form['subject']) || strlen($form['text']) > self::TEXT_LIMIT) {
            throw new Problem('bad_message');
        }
        $to = $this->recipients($form['to']);
        $cc = $this->recipients($form['cc']);
        $bcc = $this->recipients($form['bcc']);
        if (!$to || count($to) + count($cc) + count($bcc) > 50) {
            throw new Problem('bad_address');
        }
        $mime = new \Mail_mime([
            'eol' => "\r\n", 'head_charset' => 'UTF-8', 'text_charset' => 'UTF-8',
            'head_encoding' => 'base64', 'text_encoding' => 'base64',
        ]);
        $mime->setFrom($sender);
        foreach ($to as $address) { $mime->addTo($address); }
        foreach ($cc as $address) { $mime->addCc($address); }
        foreach ($bcc as $address) { $mime->addBcc($address); }
        $mime->setSubject($form['subject']);
        $mime->setTXTBody(preg_replace('/\r\n?|\n/', "\r\n", $form['text']));
        $this->attach($mime, $files, (int) $form['fileCount']);
        $fields = [];
        $headers = [
            'Date' => date(DATE_RFC2822),
            'Message-ID' => '<' . bin2hex(random_bytes(16)) . '@' . substr(strrchr($sender, '@'), 1) . '>',
        ];
        if ($form['replyId'] !== '') {
            $parent = $this->fetch($form['replyId'], 'metadata');
            $original = GmailInbox::headers($parent);
            $mid = trim($original['message-id'] ?? '');
            if (preg_match('/^<[^<>\s\x00-\x1F]{1,240}>$/D', $mid)) {
                $headers['In-Reply-To'] = $mid;
                preg_match_all('/<[^<>\s\x00-\x1F]{1,240}>/', $original['references'] ?? '', $refs);
                $headers['References'] = implode(' ', array_merge(array_slice($refs[0], -10), [$mid]));
                $fields['threadId'] = Codec::messageId($parent['threadId']);
            }
        }
        $body = $mime->get();
        if (!is_string($body)) {
            throw new Problem('bad_message');
        }
        $fields['raw'] = Codec::encode($mime->txtHeaders($headers) . "\r\n" . $body);
        // Reserve before the network call. Even ambiguous timeouts cannot be
        // replayed by refreshing the page or clicking the same send button.
        $this->store->reserve($this->store->digest('send', $this->id . $form['sendKey']), $this->id, 86400);
        $sent = $this->google->post($this->id, 'messages/send', $fields, $sender);
        return ['accountId' => $this->id, 'id' => Codec::messageId($sent['id'])];
    }
}
