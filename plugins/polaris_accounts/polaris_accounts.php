<?php
declare(strict_types=1);

use Polaris\Accounts\{CityContacts, Codec, Configuration, GmailInbox, Google, InboxPage, Mail, OrganizationInbox, Problem, Store};

require_once __DIR__ . '/lib/Core.php';
require_once __DIR__ . '/lib/Google.php';
require_once __DIR__ . '/lib/Inbox.php';
require_once __DIR__ . '/lib/CityContacts.php';
require_once __DIR__ . '/lib/Mail.php';

/** Authenticated, tab-local account switching. Roundcube's IMAP session is never replaced. */
class polaris_accounts extends rcube_plugin
{
    public $task = '?(?!login|logout).*';
    private rcmail $app;

    public function init()
    {
        $this->app = rcmail::get_instance();
        $this->load_config();
        $this->add_texts('localization/', false);
        $this->register_task('polaris');
        foreach (['index', 'authorize', 'callback', 'api'] as $action) {
            $this->register_action($action, [$this, 'dispatch']);
        }
        $this->add_hook('startup', [$this, 'startup']);
    }

    private function taskUrl(string $action): string
    {
        return $this->app->url(['_task' => 'polaris', '_action' => $action], false, false,
            (bool) $this->app->get_secure_url_token());
    }

    public function startup($args)
    {
        $rc = $this->app;
        if (empty($rc->user->ID)) {
            return $args;
        }
        if ($args['task'] === 'polaris' && $args['action'] === 'callback') {
            $this->privateHeaders();
            $this->secureCallback();
        }
        if (!($rc->output instanceof rcmail_output_html) || $rc->output->framed || $args['action'] === 'print') {
            return $args;
        }
        $this->add_button([
            'command' => 'polaris', 'class' => 'button-polaris',
            'classsel' => 'button-polaris button-selected', 'innerclass' => 'button-inner',
            'label' => 'polaris_accounts.accounts', 'type' => 'link',
        ], 'taskbar');
        $this->include_stylesheet('accounts.css');
        $this->include_script('accounts.js');
        if ($args['task'] === 'polaris') {
            $this->include_script('mailbox.js');
        }
        $rc->output->set_env('polaris_accounts', [
            'api' => $this->taskUrl('api'), 'authorize' => $this->taskUrl('authorize'), 'center' => $this->taskUrl('index'),
            'primary' => $rc->url(['_task' => 'mail', '_mbox' => 'INBOX'], false, false, (bool) $rc->get_secure_url_token()),
        ]);
        return $args;
    }

    /**
     * Google needs one fixed callback URI. On sites with per-session URL
     * prefixes forward only a state this session just initiated. The actual
     * exchange still runs after Roundcube's normal auth and CSRF checks.
     */
    private function secureCallback(): void
    {
        $token = $this->app->get_secure_url_token();
        if (!$token || $_SERVER['REQUEST_METHOD'] !== 'GET'
            || in_array($token, explode('/', (string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH)), true)) {
            return;
        }
        $state = $_GET['state'] ?? '';
        if (!is_string($state) || ($_SESSION['pa_states'][hash('sha256', $state)] ?? 0) < time()
            || !$this->app->session->check_auth()) {
            return;
        }
        $params = ['state' => $state];
        foreach (['code', 'error'] as $key) {
            if (isset($_GET[$key]) && is_string($_GET[$key]) && strlen($_GET[$key]) <= 4096) {
                $params[$key] = $_GET[$key];
            }
        }
        $this->redirect($this->taskUrl('callback') . '&' . http_build_query($params, '', '&', PHP_QUERY_RFC3986));
    }

    private function privateHeaders(): void
    {
        header('Cache-Control: private, no-store, max-age=0');
        header('Referrer-Policy: no-referrer');
        header('X-Content-Type-Options: nosniff');
    }

    private function redirect(string $location): never
    {
        header('Location: ' . $location, true, 303);
        exit;
    }

    private function json(array $data, int $status = 200): never
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=UTF-8');
        echo json_encode($data, JSON_INVALID_UTF8_SUBSTITUTE | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
        exit;
    }

    private function input(string $key, bool $get = false): string
    {
        $value = ($get ? $_GET : $_POST)[$key] ?? '';
        if (!is_string($value)) {
            throw new Problem('bad_request');
        }
        return $value;
    }

    private function dependencies(): array
    {
        $config = new Configuration((array) $this->app->config->get('polaris_accounts', []));
        $store = new Store($this->app->get_dbh(), (int) $this->app->user->ID, $config);
        $client = $this->app->get_http_client([
            'http_errors' => false, 'allow_redirects' => false, 'verify' => true, 'debug' => false,
            'cookies' => false, 'timeout' => 20, 'connect_timeout' => 5,
        ]);
        return [$store, new Google($client, $config, $store)];
    }

    public function dispatch(): void
    {
        $this->privateHeaders();
        $rc = $this->app;
        $action = $rc->action ?: 'index';
        try {
            if (empty($rc->user->ID)) {
                throw new Problem('not_authenticated', 401);
            }
            if ($action === 'index') {
                $rc->output->set_pagetitle($this->gettext('title'));
                $rc->output->set_env('pa_notice', $_SESSION['pa_notice'] ?? null);
                $rc->session->remove('pa_notice');
                $rc->output->send('polaris_accounts.accounts');
                return;
            }
            if ($action === 'callback') {
                if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
                    throw new Problem('bad_request', 405);
                }
                [, $google] = $this->dependencies();
                $state = $this->input('state', true);
                unset($_SESSION['pa_states'][hash('sha256', $state)]);
                $id = $google->callback($state, $this->input('code', true), $this->input('error', true));
                $_SESSION['pa_notice'] = 'linked';
                $this->redirect($this->taskUrl('index') . '#' . $id);
            }
            if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !hash_equals($rc->get_request_token(), $this->input('_token'))) {
                throw new Problem('csrf', 403);
            }
            if ($action === 'authorize') {
                [, $google] = $this->dependencies();
                $url = $google->authorization($this->input('account'));
                if ($rc->get_secure_url_token()) {
                    parse_str(parse_url($url, PHP_URL_QUERY), $query);
                    $_SESSION['pa_states'] = array_filter($_SESSION['pa_states'] ?? [], fn($expiry) => $expiry >= time());
                    $_SESSION['pa_states'][hash('sha256', $query['state'])] = time() + 600;
                }
                $this->redirect($url);
            }
            $this->json(['ok' => true, 'data' => $this->api()]);
        } catch (Throwable $e) {
            // Never put OAuth parameters, addresses, mail bodies or Guzzle exceptions in a redirect or error.
            $problem = $e instanceof Problem ? $e : new Problem('internal', 500);
            if ($action === 'api') {
                $this->json(['ok' => false, 'error' => $problem->reason], $problem->status);
            }
            $_SESSION['pa_notice'] = $problem->reason;
            $this->redirect($this->taskUrl('index'));
        }
    }

    private function api(): array
    {
        $op = $this->input('op');
        if ($op === 'accounts') {
            $user = $this->app->user;
            $primary = ['id' => 'primary', 'provider' => 'imap', 'status' => 'connected',
                'email' => $user->get_identity()['email'] ?? $user->get_username()];
            try {
                [$store] = $this->dependencies();
                return ['accounts' => array_merge([$primary], $store->listing()), 'error' => null];
            } catch (Problem $problem) {
                return ['accounts' => [$primary], 'error' => $problem->reason];
            }
        }
        $account = $this->input('account');
        $cursor = $this->input('cursor');
        $limit = max(1, min(25, (int) ($this->input('limit') ?: 15)));
        // The local address book and organization inbox work without a Google client.
        $key = hash_hmac('sha256', "polaris-page-v1\0" . $this->app->user->ID . "\0" . session_id(),
            (string) $this->app->config->get('des_key'), true);
        if ($op === 'contacts') {
            $book = new CityContacts($this->app, new InboxPage($key, 'primary', 'contacts'));
            return $book->listing($this->input('city'), $cursor, $limit);
        }
        if ($op === 'inbox' && $account === 'primary') {
            $source = new OrganizationInbox($this->app->get_storage(), new InboxPage($key, 'primary', 'imap'));
            return $source->inbox($cursor, $limit);
        }
        Codec::id($account);
        [$store, $google] = $this->dependencies();
        $inbox = new GmailInbox($google, $account, new InboxPage($key, $account, 'gmail'));
        $mail = new Mail($store, $google, $account, $inbox);
        $message = $this->input('message');
        switch ($op) {
            case 'inbox':
                return $inbox->inbox($cursor, $limit);
            case 'list':
                return $inbox->listing($this->input('folder'), trim($this->input('q')), $cursor, $limit);
            case 'labels':
                return ['accountId' => $account, 'labels' => $inbox->labels()];
            case 'read':
                return $mail->read($message);
            case 'change':
                return $mail->change($message, $this->input('action'));
            case 'unlink':
                return ['accountId' => $account, 'result' => $google->unlink($account)];
            case 'download':
                $file = $mail->download($message, $this->input('index'));
                header('Content-Type: application/octet-stream');
                header("Content-Disposition: attachment; filename=\"attachment.bin\"; filename*=UTF-8''" . rawurlencode($file['name']));
                header("Content-Security-Policy: default-src 'none'; sandbox");
                echo $file['bytes'];
                exit;
            case 'send':
                $form = [];
                foreach (['from', 'to', 'cc', 'bcc', 'subject', 'text', 'sendKey', 'replyId', 'fileCount'] as $key) {
                    $form[$key] = $this->input($key);
                }
                return $mail->send($form, $_FILES['files'] ?? []);
            default:
                throw new Problem('bad_action');
        }
    }
}
