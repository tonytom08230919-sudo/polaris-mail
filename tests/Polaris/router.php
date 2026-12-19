<?php
// Only used by PHP's loopback server. Emulates the documented URL prefix rewrite.
if (PHP_SAPI !== 'cli-server') { exit; }
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if ($path === '/' || $path === '/index.php') { return false; }
// Emulate Roundcube's documented web-server rewrite for use_secure_urls=16.
$path = preg_replace('~^/[A-Za-z0-9]{16}/~', '/', $path);
if (is_file(getcwd() . '/public_html/static.php')) {
    // Preserve the original REQUEST_URI so Roundcube can check the session prefix.
    $static = !in_array($path, ['/', '/index.php'], true);
    $_SERVER['PHP_SELF'] = $_SERVER['SCRIPT_NAME'] = $static ? '/static.php' : '/index.php';
    $_SERVER['SCRIPT_FILENAME'] = getcwd() . '/public_html' . $_SERVER['SCRIPT_NAME'];
    $_SERVER['PATH_INFO'] = $static ? preg_replace('~^/static\.php/~', '/', $path) : '';
    require $_SERVER['SCRIPT_FILENAME'];
    return true;
}
if (in_array($path, ['/', '/index.php'], true)) {
    $_SERVER['SCRIPT_NAME'] = '/index.php';
    $_SERVER['SCRIPT_FILENAME'] = getcwd() . '/index.php';
    require $_SERVER['SCRIPT_FILENAME'];
    return true;
}
$kind = [
    'css'=>'text/css', 'js'=>'text/javascript', 'html'=>'text/html',
    'svg'=>'image/svg+xml', 'png'=>'image/png', 'jpg'=>'image/jpeg', 'gif'=>'image/gif',
    'webp'=>'image/webp', 'ico'=>'image/x-icon', 'woff'=>'font/woff', 'woff2'=>'font/woff2', 'ttf'=>'font/ttf', 'tiff'=>'image/tiff',
];
$ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
if (preg_match('~^/(skins|program|plugins)/[a-zA-Z0-9_.\-/]+$~D', $path)
    && !str_contains($path, '..') && isset($kind[$ext]) && is_file(getcwd() . $path)) {
    header('Content-Type: ' . $kind[$ext]);
    readfile(getcwd() . $path);
    return true;
}
http_response_code(404);
return true;
