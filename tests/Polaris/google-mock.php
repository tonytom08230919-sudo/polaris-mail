<?php
// Local test handler only. There is no network fallback, even on unexpected requests.
use GuzzleHttp\Promise\FulfilledPromise;
use GuzzleHttp\Psr7\Response;
use Psr\Http\Message\RequestInterface;

if (PHP_SAPI !== 'cli-server' && PHP_SAPI !== 'cli') {
    exit;
}

return static function (RequestInterface $request, array $options) {
    $stateFile = getenv('POLARIS_MOCK');
    $db = json_decode(file_get_contents($stateFile), true);
    $u = $request->getUri();
    $method = $request->getMethod();
    parse_str($u->getQuery(), $query);
    $path = $u->getPath();
    $body = (string) $request->getBody();
    $encode = fn($str) => rtrim(strtr(base64_encode($str), '+/', '-_'), '=');
    $reply = function ($status, $data = []) use (&$db, $stateFile) {
        file_put_contents($stateFile, json_encode($db, JSON_UNESCAPED_UNICODE), LOCK_EX);
        return new FulfilledPromise(new Response($status, ['Content-Type' => 'application/json'], json_encode($data)));
    };
    if ($u->getScheme() !== 'https' || !empty($options['allow_redirects']) || empty($options['verify'])) {
        $db['unsafe'] = true;
        return $reply(500);
    }
    if ($u->getHost() === 'oauth2.googleapis.com' && $method === 'POST') {
        parse_str($body, $params);
        if ($path === '/revoke') {
            $db['revokes'][] = $params['token'];
            return $reply(($db['failRevoke'] ?? false) ? 503 : 200);
        }
        if ($path !== '/token' || ($params['client_secret'] ?? '') !== 'test-only') {
            return $reply(403);
        }
        $tokens = ['token_type' => 'Bearer', 'expires_in' => 3600, 'scope' => 'openid email https://www.googleapis.com/auth/gmail.modify'];
        if (($params['grant_type'] ?? '') === 'authorization_code') {
            $who = $params['code'];
            $db['pkce'] = $encode(hash('sha256', $params['code_verifier'], true));
            if ($params['redirect_uri'] !== getenv('POLARIS_GOOGLE_REDIRECT_URI')) {
                return $reply(400);
            }
            if ($who === 'scope') { $tokens['scope'] = 'email'; }
            if ($who !== 'missing') { $tokens['refresh_token'] = 'test-refresh-' . $who; }
            if ($who === 'short') { $tokens['expires_in'] = 5; }
        } else {
            $who = substr($params['refresh_token'], strlen('test-refresh-'));
            $db['refreshes'][] = $who;
            if (($db['invalid'] ?? null) === $who) { return $reply(400, ['error' => 'invalid_grant']); }
        }
        $tokens['access_token'] = 'test-access-' . $who;
        return $reply(200, $tokens);
    }

    if (!preg_match('/^Bearer test-access-([a-z]+)$/D', $request->getHeaderLine('Authorization'), $match)) {
        return $reply(401);
    }
    $who = $match[1];
    $email = ['north' => 'lin.field@gmail.example', 'south' => 'bei.archive@gmail.example'][$who] ?? ($who . '@gmail.example');
    if ($u->getHost() === 'openidconnect.googleapis.com' && $path === '/v1/userinfo') {
        return $reply(200, ['email' => $email, 'email_verified' => $who !== 'unverified', 'sub' => 'subject-' . $who]);
    }
    if ($u->getHost() !== 'gmail.googleapis.com' || !str_starts_with($path, '/gmail/v1/users/me/')) {
        $db['unexpected'] = true;
        return $reply(404);
    }
    $endpoint = substr($path, strlen('/gmail/v1/users/me/'));
    if ($endpoint === 'profile') { return $reply(200, ['emailAddress' => $who === 'mismatch' ? 'other@gmail.example' : $email]); }
    if (($db['challenge'] ?? '') === $who) {
        unset($db['challenge']);
        return $reply(401);
    }
    if (($db['quota'] ?? '') === $who) { return $reply(429); }
    if ($endpoint === 'labels') {
        return $reply(200, ['labels' => [
            ['type' => 'user', 'name' => '北方观测', 'id' => 'Label_1'],
            ['type' => 'user', 'name' => '资料交接', 'id' => 'Label_2'],
        ]]);
    }
    if ($endpoint === 'messages/send' && $method === 'POST') {
        $data = json_decode($body, true);
        $db['sent'][] = ['who' => $who, 'thread' => $data['threadId'] ?? '', 'raw' => $data['raw']];
        return $reply(!empty($db['failSend']) ? 503 : 200, ['id' => 'sent' . count($db['sent'])]);
    }
    $messages = json_decode(file_get_contents(__DIR__ . '/../../demo/accounts-fixture.json'), true);
    $all = [];
    $base = strtotime('2026-12-16 14:52:00');
    foreach ($messages as $i => $row) {
        $id = 'letter' . ($i + 1); // deliberately identical IDs in both accounts
        $labels = !empty($row['archived']) ? [] : ['INBOX'];
        if (!empty($row['unread'])) { $labels[] = 'UNREAD'; }
        if (!empty($row['starred'])) { $labels[] = 'STARRED'; }
        if (!empty($row['label'])) { $labels[] = $row['label']; }
        $row['labels'] = $db['changes'][$who][$id] ?? $labels;
        if ($who === 'south') {
            $row['subject'] = '文库 · ' . $row['subject'];
            $row['text'] = '第二邮箱的记录。' . $row['text'];
        }
        $all[$id] = $row + ['date' => ($base - $i * 11000) * 1000];
    }
    if ($endpoint === 'messages') {
        $items = [];
        foreach ($all as $id => $row) {
            if (!empty($query['labelIds']) && !in_array($query['labelIds'], $row['labels'])) { continue; }
            if (empty($query['includeSpamTrash']) && array_intersect(['SPAM', 'TRASH'], $row['labels'])) { continue; }
            foreach (explode(' ', $query['q'] ?? '') as $term) {
                $keep = match ($term) {
                    'is:unread' => in_array('UNREAD', $row['labels']), 'is:starred' => in_array('STARRED', $row['labels']),
                    'has:attachment' => isset($row['file']),
                    default => str_contains($row['subject'] . $row['text'] . $row['from'], $term),
                };
                if (!$keep) { continue 2; }
            }
            $items[] = ['id' => $id];
        }
        $start = (int) ($query['pageToken'] ?? 0);
        $limit = (int) $query['maxResults'];
        $res = ['messages' => array_slice($items, $start, $limit)];
        if (($start + $limit) < count($items)) { $res['nextPageToken'] = (string) ($start + $limit); }
        return $reply(200, $res);
    }
    [, $id, $op] = array_pad(explode('/', $endpoint), 3, '');
    if (!isset($all[$id])) { return $reply(404); }
    $row = $all[$id];
    if ($method === 'POST' && in_array($op, ['modify', 'trash', 'untrash'])) {
        $input = json_decode($body, true);
        $add = $op === 'trash' ? ['TRASH'] : ($input['addLabelIds'] ?? []);
        $remove = $op === 'untrash' ? ['TRASH'] : ($input['removeLabelIds'] ?? []);
        $db['changes'][$who][$id] = array_values(array_unique(array_diff(array_merge($row['labels'], $add), $remove)));
        return $reply(200, ['id' => $id]);
    }
    if ($op === 'attachments' && isset($row['file'])) {
        return $reply(200, ['data' => $encode($row['content'])]);
    }
    $payload = ['headers' => [
        ['name' => 'From', 'value' => $row['from']], ['name' => 'To', 'value' => $email],
        ['name' => 'Subject', 'value' => $row['subject']], ['name' => 'Message-Id', 'value' => '<' . $id . '@field.example>'],
    ]];
    if (($query['format'] ?? '') === 'full') {
        $payload['mimeType'] = 'multipart/mixed';
        $html = '<h2>安全的纯文本</h2><script>alert(1)</script><img src="https://invalid.example/pixel">';
        $payload['parts'] = [[
            'mimeType' => 'multipart/alternative', 'parts' => [
                ['mimeType' => 'text/html', 'body' => ['data' => $encode($html)]],
            ],
        ]];
        if (empty($row['html'])) {
            $payload['parts'][0]['parts'][] = ['mimeType' => 'text/plain', 'body' => ['data' => $encode($row['text'])]];
        }
        if (isset($row['file'])) {
            $payload['parts'][] = ['mimeType' => 'text/csv', 'filename' => $row['file'],
                'body' => ['size' => strlen($row['content']), 'attachmentId' => 'f_1']];
        }
    }
    return $reply(200, [
        'id' => $id, 'threadId' => 'thread-' . $id, 'labelIds' => $row['labels'], 'payload' => $payload,
        'internalDate' => (string) $row['date'], 'snippet' => mb_substr($row['text'], 0, 95),
    ]);
};
