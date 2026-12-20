<?php
declare(strict_types=1);

namespace Polaris\Accounts;

/** Read only the current Roundcube user's own, visible SQL address book. */
final class CityContacts
{
    // Limit the number of vCards (which may include photos) parsed per request.
    private const BATCH = 50;

    // Keep the communication desk's codes and labels in sync with skins/polaris/time.js.
    private const CITIES = [
        'CGO' => ['郑州', 'Zhengzhou', '鄭州'],
        'BJS' => ['北京', 'Beijing'],
        'SHA' => ['上海', 'Shanghai'],
        'WUH' => ['武汉', 'Wuhan', '武漢'],
        'HKG' => ['香港', 'Hong Kong'],
        'TPE' => ['台北', 'Taipei', '臺北'],
        'SIN' => ['新加坡', 'Singapore'],
        'TYO' => ['东京', 'Tokyo', '東京'],
        'SEL' => ['首尔', 'Seoul', '서울'],
        'BKK' => ['曼谷', 'Bangkok'],
        'JKT' => ['雅加达', 'Jakarta'],
        'MNL' => ['马尼拉', 'Manila'],
        'DAC' => ['达卡', 'Dhaka', '達卡', 'Dacca', 'ঢাকা'],
        'KTM' => ['加德满都', 'Kathmandu'],
        'DEL' => ['新德里', 'New Delhi'],
        'DXB' => ['迪拜', 'Dubai'],
        'IST' => ['伊斯坦布尔', 'Istanbul'],
        'MOW' => ['莫斯科', 'Moscow'],
        'HEL' => ['赫尔辛基', 'Helsinki'],
        'BER' => ['柏林', 'Berlin'],
        'PAR' => ['巴黎', 'Paris'],
        'ROM' => ['罗马', 'Rome'],
        'ZRH' => ['苏黎世', 'Zurich', 'Zürich'],
        'LON' => ['伦敦', 'London'],
        'REK' => ['雷克雅未克', 'Reykjavík', 'Reykjavik'],
        'CAI' => ['开罗', 'Cairo'],
        'NBO' => ['内罗毕', 'Nairobi'],
        'JNB' => ['约翰内斯堡', 'Johannesburg'],
        'LOS' => ['拉各斯', 'Lagos'],
        'SYD' => ['悉尼', 'Sydney'],
        'ADL' => ['阿德莱德', 'Adelaide'],
        'PER' => ['珀斯', 'Perth'],
        'AKL' => ['奥克兰', 'Auckland'],
        'HNL' => ['檀香山', 'Honolulu'],
        'ANC' => ['安克雷奇', 'Anchorage'],
        'YVR' => ['温哥华', 'Vancouver'],
        'SEA' => ['西雅图', 'Seattle'],
        'SFO' => ['旧金山', 'San Francisco', 'San Fran', 'SF'],
        'LAX' => ['洛杉矶', 'Los Angeles', '洛杉磯', 'LA', 'L.A.'],
        'DEN' => ['丹佛', 'Denver'],
        'CHI' => ['芝加哥', 'Chicago'],
        'MEX' => ['墨西哥城', 'Mexico City', 'Ciudad de México'],
        'TOR' => ['多伦多', 'Toronto'],
        'NYC' => ['纽约', 'New York', '紐約', 'New York City'],
        'WAS' => ['华盛顿', 'Washington', 'Washington DC', 'Washington D.C.'],
        'BOG' => ['波哥大', 'Bogotá', 'Bogota'],
        'SCL' => ['圣地亚哥', 'Santiago'],
        'SAO' => ['圣保罗', 'São Paulo', 'Sao Paulo'],
        'BUE' => ['布宜诺斯艾利斯', 'Buenos Aires'],
    ];

    public function __construct(private readonly \rcmail $app, private readonly InboxPage $page) {}

    private static function normalize(string $value): string
    {
        // Match a locality, including forms like "郑州市" or "New York, NY".
        $name = preg_split('/[,，]/u', $value, 2)[0] ?? '';
        $name = trim(preg_replace('/\s+/u', ' ', $name) ?? '');
        return mb_strtolower(preg_replace('/市$/u', '', $name) ?? '');
    }

    private static function matches(\rcube_vcard $card, array $names): bool
    {
        $groups = \rcube_addressbook::get_col_values('address', $card->get_assoc());
        foreach ($groups as $addresses) {
            foreach ($addresses as $address) {
                $city = $address['locality'] ?? null;
                if (is_string($city) && in_array(self::normalize($city), $names, true)) {
                    return true;
                }
            }
        }
        return false;
    }

    public function listing(string $city, string $cursor, int $limit): array
    {
        if (!isset(self::CITIES[$city])) {
            throw new Problem('bad_request');
        }
        $owner = (int) $this->app->user->ID;
        if ($owner < 1) {
            throw new Problem('not_authenticated', 401);
        }
        $personal = \rcube_addressbook::TYPE_CONTACT;
        $source = $this->app->get_address_sources(false, true)[$personal] ?? [];
        if (strtolower((string) $this->app->config->get('address_book_type', 'sql')) !== 'sql'
            || (string) ($source['id'] ?? '') !== (string) $personal
            || $this->app->is_action_disabled('contacts', 'index')
            || $this->app->is_action_disabled('contacts', 'list')
            || $this->app->is_action_disabled('contacts', 'search')) {
            throw new Problem('contacts_unavailable', 403);
        }

        $names = array_map(self::normalize(...), [$city, ...self::CITIES[$city]]);
        $context = "{$city}:{$limit}";
        // A page can end between email addresses on the same card.
        $position = $this->page->resume($context, $cursor) ?? '0:0';
        [$offset, $skip] = array_map('intval', explode(':', $position));

        // Searching the full-text index would also match names, notes and street names.
        // Use Roundcube's vCard decoder and only inspect the structured ADR locality.
        $db = $this->app->get_dbh();
        $table = $db->table_name('contacts', true);
        $result = $db->limitquery(
            "SELECT name, vcard FROM {$table} WHERE user_id = ? AND del <> 1 AND email <> ''"
                . ' AND ' . $db->ilike('vcard', '%ADR%') . ' ORDER BY contact_id',
            $offset, self::BATCH + 1, $owner
        );
        if (!$result || $db->is_error($result)) {
            throw new Problem('database', 503);
        }

        $contacts = [];
        $next = null;
        for ($row = 0; $record = $db->fetch_assoc($result); $row++) {
            if ($row === self::BATCH) {
                $next = ($offset + $row) . ':0';
                break;
            }
            $card = new \rcube_vcard($record['vcard']);
            if (!self::matches($card, $names)) {
                continue;
            }
            $name = trim(preg_replace('/[\x00-\x1F\x7F]+/', ' ', $record['name']) ?? '');
            foreach ($card->email as $i => $email) {
                if (($row === 0 && $i < $skip) || !is_string($email)) {
                    continue;
                }
                $email = trim($email);
                if (!filter_var($email, FILTER_VALIDATE_EMAIL) || preg_match('/[\x00-\x20\x7F<>"]/', $email)
                    || isset($contacts[strtolower($email)])) {
                    continue;
                }
                if (count($contacts) >= $limit) {
                    $next = ($offset + $row) . ":{$i}";
                    break 2;
                }
                $contacts[strtolower($email)] = ['name' => $name ?: $email, 'email' => $email];
            }
        }

        return ['city' => $city, 'contacts' => array_values($contacts), 'nextCursor' => $this->page->cursor($context, $next)];
    }
}
