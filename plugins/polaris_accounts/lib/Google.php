<?php
declare(strict_types=1);

namespace Polaris\Accounts;

use GuzzleHttp\ClientInterface;
use GuzzleHttp\Promise\Utils;
use Psr\Http\Message\ResponseInterface;

/** Do not include provider responses, bearer headers or grant codes in errors. */
final class Google
{
    public const MAIL = 'https://gmail.googleapis.com/gmail/v1/users/me/';
    public const SCOPE = 'https://www.googleapis.com/auth/gmail.modify';
    private const AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
    private const TOKEN = 'https://oauth2.googleapis.com/token';
    private const REVOKE = 'https://oauth2.googleapis.com/revoke';
    private const INFO = 'https://openidconnect.googleapis.com/v1/userinfo';

    public function __construct(
        private readonly ClientInterface $http,
        private readonly Configuration $config,
        private readonly Store $store,
    ) {}

    private function verifier(string $state): string
    {
        // A PKCE verifier requires the server key as well as the public state.
        return $this->store->digest('pkce', session_id() . "\0" . $state);
    }

    private function stateKey(string $state): string
    {
        return $this->store->digest('oauth-state', session_id() . "\0" . $state);
    }

    public function authorization(string $target): string
    {
        $hint = $target === '' ? null : $this->store->find($target)['grant']['email'];
        $state = Codec::encode(random_bytes(32));
        $this->store->reserve($this->stateKey($state), $target, 600);
        return self::AUTH . '?' . http_build_query([
            'response_type' => 'code',
            'client_id' => $this->config->client,
            'redirect_uri' => $this->config->redirect,
            'scope' => 'openid email ' . self::SCOPE,
            'access_type' => 'offline',
            'prompt' => $hint ? 'consent' : 'select_account consent',
            'login_hint' => $hint,
            'state' => $state,
            'code_challenge_method' => 'S256',
            'code_challenge' => Codec::encode(hash('sha256', $this->verifier($state), true)),
        ], '', '&', PHP_QUERY_RFC3986);
    }

    private function response(ResponseInterface $response): array
    {
        $status = $response->getStatusCode();
        $raw = (string) $response->getBody();
        $data = json_decode($raw, true, 128);
        if ($status === 401 || ($data['error'] ?? null) === 'invalid_grant') {
            throw new Problem('authorization', 401);
        }
        if ($status === 403) {
            throw new Problem('permission', 403);
        }
        if ($status === 404) {
            throw new Problem('message_missing', 404);
        }
        if ($status === 429) {
            throw new Problem('rate_limit', 429);
        }
        if ($status >= 400 && $status < 500) {
            throw new Problem('google_rejected', 422);
        }
        if ($status < 200 || $status >= 300 || !is_array($data)) {
            throw new Problem('upstream', 502);
        }
        return $data;
    }

    private function request(string $method, string $url, array $options): array
    {
        try {
            return $this->response($this->http->request($method, $url, $options));
        } catch (Problem $e) {
            throw $e;
        } catch (\Throwable $e) {
            throw new Problem('upstream', 502);
        }
    }

    private function bearer(string $token): array
    {
        if ($token === '' || preg_match('/[\x00-\x20\x7f]/', $token)) {
            throw new Problem('authorization', 401);
        }
        return ['Authorization' => 'Bearer ' . $token, 'Accept' => 'application/json'];
    }

    private function exchange(array $fields): array
    {
        $res = $this->request('POST', self::TOKEN, [
            'form_params' => $fields + [
                'client_id' => $this->config->client,
                'client_secret' => $this->config->secret,
            ],
        ]);
        if (empty($res['access_token']) || !is_string($res['access_token'])
            || strcasecmp((string) ($res['token_type'] ?? ''), 'Bearer') !== 0
            || (int) ($res['expires_in'] ?? 0) <= 0) {
            throw new Problem('upstream', 502);
        }
        if (isset($res['scope']) && !in_array(self::SCOPE, explode(' ', $res['scope']), true)) {
            throw new Problem('permission', 403);
        }
        return $res;
    }

    public function callback(string $state, string $code, string $error): string
    {
        if (!preg_match('/^[a-zA-Z0-9_-]{43}$/D', $state)) {
            throw new Problem('bad_state');
        }
        $target = $this->store->consume($this->stateKey($state));
        if ($error !== '' || $code === '' || strlen($code) > 4096) {
            throw new Problem($error === 'access_denied' ? 'cancelled' : 'google_rejected');
        }
        $token = $this->exchange([
            'grant_type' => 'authorization_code',
            'redirect_uri' => $this->config->redirect,
            'code' => $code,
            'code_verifier' => $this->verifier($state),
        ]);
        // Use the bearer token only at Google's fixed HTTPS endpoints. No
        // identity claim is taken from the query string or an unverified JWT.
        $headers = ['headers' => $this->bearer($token['access_token'])];
        $identity = $this->request('GET', self::INFO, $headers);
        $profile = $this->request('GET', self::MAIL . 'profile', $headers);
        $email = (string) ($profile['emailAddress'] ?? '');
        $sub = (string) ($identity['sub'] ?? '');
        if (!$sub || !filter_var($email, FILTER_VALIDATE_EMAIL)
            || !in_array($identity['email_verified'] ?? false, [true, 'true'], true)
            || strcasecmp($email, (string) ($identity['email'] ?? '')) !== 0) {
            throw new Problem('identity', 403);
        }
        $prior = $this->store->bySubject($sub);
        if ($target !== '' && (!$prior || !hash_equals($target, $prior['id']))) {
            throw new Problem('wrong_account', 409);
        }
        $refresh = $token['refresh_token'] ?? $prior['grant']['refresh'] ?? '';
        if (!is_string($refresh) || !$refresh || (!isset($token['refresh_token']) && !empty($prior['grant']['reauth']))) {
            throw new Problem('missing_refresh', 403);
        }
        $grant = [
            'sub' => $sub, 'email' => $email, 'access' => $token['access_token'], 'refresh' => $refresh,
            'expires' => time() + (int) $token['expires_in'], 'linkedAt' => $prior['grant']['linkedAt'] ?? time(),
            'reauth' => false,
        ];
        $saved = $prior ? $this->store->replace($prior, $grant) : $this->store->create($grant);
        return $saved['id'];
    }

    public function unlink(string $id): string
    {
        $item = $this->store->find($id);
        if (!$this->store->remove($item)) {
            return 'local';
        }
        try {
            $response = $this->http->request('POST', self::REVOKE, [
                'form_params' => ['token' => $item['grant']['refresh']],
            ]);
            return $response->getStatusCode() === 200 ? 'revoked' : 'manual';
        } catch (\Throwable $e) {
            return 'manual';
        }
    }

    private function invalidate(array $item): void
    {
        $grant = $item['grant'];
        $grant['reauth'] = true;
        $grant['access'] = '';
        $this->store->replace($item, $grant);
        throw new Problem('reauth', 409);
    }

    private function refresh(array $item): array
    {
        $grant = $item['grant'];
        try {
            $data = $this->exchange(['grant_type' => 'refresh_token', 'refresh_token' => $grant['refresh']]);
        } catch (Problem $e) {
            if ($e->reason === 'authorization') {
                $this->invalidate($item);
            }
            throw $e;
        }
        $grant['access'] = $data['access_token'];
        $grant['expires'] = time() + (int) $data['expires_in'];
        if (!empty($data['refresh_token'])) {
            $grant['refresh'] = $data['refresh_token'];
        }
        // Recheck the active address on refresh. Changed Workspace addresses
        // must be confirmed by reconnecting before another message is sent.
        $profile = $this->request('GET', self::MAIL . 'profile', ['headers' => $this->bearer($grant['access'])]);
        if (strcasecmp($grant['email'], $profile['emailAddress'] ?? '') !== 0) {
            $this->invalidate($item);
        }
        try {
            return $this->store->replace($item, $grant);
        } catch (Problem $e) {
            if ($e->reason !== 'changed') {
                throw $e;
            }
            // Another request has refreshed, removed or relinked this row.
            $current = $this->store->find($item['id']);
            if (!empty($current['grant']['reauth']) || $current['grant']['expires'] <= time()
                || $current['grant']['email'] !== $grant['email']) {
                throw $e;
            }
            return $current;
        }
    }

    private function authorized(string $id, callable $operation): array
    {
        $item = $this->store->find($id);
        if (!empty($item['grant']['reauth'])) {
            throw new Problem('reauth', 409);
        }
        $refreshed = $item['grant']['expires'] <= time() + 90;
        if ($refreshed) {
            $item = $this->refresh($item);
        }
        // Retry only an explicit authentication rejection, never a timeout.
        while (true) {
            try {
                return $operation($this->bearer($item['grant']['access']), $item['grant']['email']);
            } catch (Problem $e) {
                if ($e->reason !== 'authorization') {
                    throw $e;
                }
                if ($refreshed) {
                    $this->invalidate($item);
                }
                $item = $this->refresh($item);
                $refreshed = true;
            }
        }
    }

    public function get(string $id, string $path, array $query = []): array
    {
        return $this->authorized($id, fn($headers) =>
            $this->request('GET', self::MAIL . $path, ['headers' => $headers, 'query' => $query]));
    }

    /** Metadata fetches are independent; bound concurrency to avoid quota spikes. */
    public function details(string $id, array $messages): array
    {
        return $this->authorized($id, function ($headers) use ($messages) {
            $items = [];
            foreach (array_chunk($messages, 5) as $group) {
                $jobs = [];
                foreach ($group as $key => $message) {
                    $path = 'messages/' . Codec::messageId($message['id']);
                    $jobs[$key] = $this->http->requestAsync('GET', self::MAIL . $path, [
                        'headers' => $headers, 'query' => ['format' => 'metadata'],
                    ]);
                }
                foreach (Utils::settle($jobs)->wait() as $result) {
                    if ($result['state'] !== 'fulfilled') {
                        throw new Problem('upstream', 502);
                    }
                    if ($result['value']->getStatusCode() === 404) {
                        continue; // disappeared after the list was fetched
                    }
                    $items[] = $this->response($result['value']);
                }
            }
            return $items;
        });
    }

    public function post(string $id, string $path, array $body, ?string $sender = null): array
    {
        return $this->authorized($id, function ($headers, $email) use ($path, $body, $sender) {
            if ($sender !== null && $sender !== $email) {
                throw new Problem('changed', 409);
            }
            return $this->request('POST', self::MAIL . $path, ['headers' => $headers, 'json' => (object) $body]);
        });
    }
}
