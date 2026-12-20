<?php
declare(strict_types=1);

namespace Polaris\Accounts;

/**
 * A provider returns exactly one account's page. A future merged inbox can
 * keep a cursor per source without changing the selected Roundcube mailbox.
 */
interface InboxSource
{
    public function inbox(?string $cursor, int $limit): array;
}

final class InboxPage
{
    public function __construct(
        private readonly string $cursorKey,
        private readonly string $account,
        private readonly string $provider,
    ) {}

    private function signature(string $context, string $token): string
    {
        return hash_hmac('sha256', implode("\0", [$this->account, $this->provider, $context, $token]), $this->cursorKey);
    }

    public function resume(string $context, ?string $cursor): ?string
    {
        if ($cursor === null || $cursor === '') {
            return null;
        }
        [$sig, $token] = array_pad(explode('.', $cursor, 2), 2, '');
        if (strlen($cursor) > 4096 || !$token || !hash_equals($this->signature($context, $token), $sig)) {
            throw new Problem('bad_cursor', 409);
        }
        return Codec::decode($token);
    }

    public function cursor(string $context, ?string $next): ?string
    {
        if ($next === null || $next === '') {
            return null;
        }
        $token = Codec::encode($next);
        return $this->signature($context, $token) . '.' . $token;
    }

    public function page(string $context, array $messages, ?string $next): array
    {
        return [
            'schema' => 1, 'accountId' => $this->account, 'provider' => $this->provider,
            'messages' => $messages, 'nextCursor' => $this->cursor($context, $next),
        ];
    }

    public function row(string $id, string $key, array $fields): array
    {
        return [
            'key' => $this->provider . ':' . $this->account . ':' . $key,
            'accountId' => $this->account, 'provider' => $this->provider, 'id' => $id,
        ] + $fields + [
            'threadId' => null, 'from' => '', 'to' => '', 'subject' => '', 'receivedAt' => 0,
            'snippet' => '', 'unread' => false, 'starred' => false, 'hasAttachments' => null,
        ];
    }

    public static function header(?string $value): string
    {
        return trim(preg_replace('/[\x00-\x1F\x7F]+/', ' ', (string) \rcube_mime::decode_header($value ?? '', 'UTF-8')));
    }
}

final class OrganizationInbox implements InboxSource
{
    public function __construct(private readonly \rcube_storage $imap, private readonly InboxPage $page) {}

    public function inbox(?string $cursor, int $limit): array
    {
        $old = [$this->imap->get_pagesize(), $this->imap->get_threading(), $this->imap->get_search_set()];
        try {
            $this->imap->set_search_set(null);
            $this->imap->set_threading(false);
            $this->imap->set_pagesize($limit);
            $data = $this->imap->folder_data('INBOX');
            $validity = (int) ($data['UIDVALIDITY'] ?? 0);
            if (!$validity) {
                throw new Problem('imap', 502);
            }
            $context = "INBOX:{$validity}:{$limit}";
            $number = (int) ($this->page->resume($context, $cursor) ?? 1);
            $count = $this->imap->count('INBOX');
            $rows = [];
            foreach ($this->imap->list_messages('INBOX', $number, 'date', 'DESC') as $message) {
                $uid = (string) $message->uid;
                $rows[] = $this->page->row($uid, "INBOX:{$validity}:{$uid}", [
                    'from' => InboxPage::header($message->from),
                    'to' => InboxPage::header($message->to),
                    'subject' => InboxPage::header($message->subject),
                    'receivedAt' => (int) $message->timestamp,
                    'unread' => empty($message->flags['SEEN']),
                    'starred' => !empty($message->flags['FLAGGED']),
                ]);
            }
            return $this->page->page($context, $rows, $number * $limit < $count ? (string) ($number + 1) : null);
        } finally {
            $this->imap->set_pagesize($old[0]);
            $this->imap->set_threading($old[1]);
            $this->imap->set_search_set($old[2]);
        }
    }
}

final class GmailInbox implements InboxSource
{
    public function __construct(
        private readonly Google $google,
        private readonly string $id,
        private readonly InboxPage $page,
    ) {}

    public function inbox(?string $cursor, int $limit): array
    {
        return $this->listing('INBOX', '', $cursor, $limit);
    }

    public function listing(string $folder, string $query, ?string $cursor, int $limit): array
    {
        if (!preg_match('/^(INBOX|STARRED|SENT|ALL|SPAM|TRASH|Label_[0-9]+)$/D', $folder)
            || strlen($query) > 1024 || preg_match('/[\x00-\x1F\x7F]/', $query)) {
            throw new Problem('bad_search');
        }
        $context = json_encode([$folder, $query, $limit], JSON_THROW_ON_ERROR);
        $params = array_filter([
            'labelIds' => $folder === 'ALL' ? null : $folder,
            'maxResults' => $limit, 'q' => $query,
            'includeSpamTrash' => in_array($folder, ['SPAM', 'TRASH'], true) ? 'true' : null,
            'pageToken' => $this->page->resume($context, $cursor),
        ], fn($value) => $value !== null && $value !== '');
        $list = $this->google->get($this->id, 'messages', $params);
        $data = $this->google->details($this->id, $list['messages'] ?? []);
        $rows = array_map([$this, 'summary'], $data);
        return $this->page->page($context, $rows, $list['nextPageToken'] ?? null);
    }

    public function labels(): array
    {
        $labels = [];
        foreach ($this->google->get($this->id, 'labels')['labels'] ?? [] as $label) {
            if (($label['type'] ?? null) === 'user' && preg_match('/^Label_[0-9]+$/D', $label['id'])) {
                $labels[] = ['id' => $label['id'], 'name' => $label['name']];
            }
        }
        return $labels;
    }

    public static function headers(array $message): array
    {
        $headers = [];
        foreach ($message['payload']['headers'] ?? [] as $field) {
            $headers[strtolower($field['name'])] ??= (string) $field['value'];
        }
        return $headers;
    }

    public function summary(array $message): array
    {
        $headers = self::headers($message);
        $labels = $message['labelIds'] ?? [];
        $id = Codec::messageId($message['id']);
        return $this->page->row($id, $id, [
            'threadId' => $message['threadId'] ?? null,
            'from' => InboxPage::header($headers['from'] ?? ''),
            'to' => InboxPage::header($headers['to'] ?? ''),
            'subject' => InboxPage::header($headers['subject'] ?? ''),
            'receivedAt' => (int) floor((int) ($message['internalDate'] ?? 0) / 1000),
            'snippet' => html_entity_decode($message['snippet'] ?? '', ENT_QUOTES | ENT_HTML5, 'UTF-8'),
            'unread' => in_array('UNREAD', $labels, true), 'starred' => in_array('STARRED', $labels, true),
            'inInbox' => in_array('INBOX', $labels, true), 'inTrash' => in_array('TRASH', $labels, true),
            'isDraft' => in_array('DRAFT', $labels, true),
        ]);
    }
}
