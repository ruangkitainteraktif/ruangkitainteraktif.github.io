<?php
/**
 * Relay terbatas untuk citra radar dan satelit BMKG.
 *
 * Pasang file ini di proxy.ruangkita.net sebagai /proxy-bmkg.php.
 * Target dibatasi ke endpoint BMKG yang dipakai aplikasi agar relay ini
 * tidak menjadi open proxy.
 */

$corsOrigin = isset($_SERVER['HTTP_ORIGIN']) ? $_SERVER['HTTP_ORIGIN'] : '';
$allowedOrigins = [
    'https://ruangkita.net',
    'https://www.ruangkita.net',
    'https://ruangkitainteraktif.github.io',
    'http://localhost:5500',
    'http://127.0.0.1:5500',
    'http://localhost:8080',
    'http://127.0.0.1:8080',
    'null'
];
header('Access-Control-Allow-Origin: ' . (in_array($corsOrigin, $allowedOrigins, true) ? $corsOrigin : 'https://ruangkita.net'));
header('Vary: Origin');
header('Access-Control-Allow-Methods: GET, HEAD, OPTIONS');
header('Access-Control-Allow-Headers: Accept, Content-Type');
header('Access-Control-Expose-Headers: Content-Type, X-BMKG-Upstream-Status');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}
if (!in_array($_SERVER['REQUEST_METHOD'], ['GET', 'HEAD'], true)) {
    http_response_code(405);
    header('Allow: GET, HEAD, OPTIONS');
    exit('Method not allowed');
}
if (!function_exists('curl_init')) {
    http_response_code(500);
    header('Content-Type: text/plain; charset=utf-8');
    exit('Ekstensi cURL tidak aktif di hosting proxy.');
}

$rawUrl = isset($_GET['url']) ? $_GET['url'] : '';
if ($rawUrl === '' || strlen($rawUrl) > 4096) {
    http_response_code(400);
    header('Content-Type: text/plain; charset=utf-8');
    exit('Invalid URL');
}
$target = parse_url($rawUrl);
if (!$target || !isset($target['scheme'], $target['host'], $target['path']) ||
    strtolower($target['scheme']) !== 'https' || isset($target['user']) || isset($target['pass']) ||
    (isset($target['port']) && (int)$target['port'] !== 443)) {
    http_response_code(400);
    header('Content-Type: text/plain; charset=utf-8');
    exit('Only public HTTPS BMKG URLs are allowed');
}

$host = strtolower($target['host']);
$path = $target['path'];
$allowedPaths = [
    'satellite.bmkg.go.id' => ['/api22/modelrun', '/api22/tile/'],
    'stamet-juanda.bmkg.go.id' => ['/wmts/tiles/cmax_png_isoband/'],
    'stamet-ahmadyani.bmkg.go.id' => ['/radar/data/data-update.json', '/data/radar/CMAX/'],
    'stamet-yogya.bmkg.go.id' => ['/cache/radar/YOG/CMAX/'],
    'stamet-soetta.bmkg.go.id' => ['/image/radarimage/'],
    'stamet-iskandar.bmkg.go.id' => ['/radar/PKN-latest.png'],
    'stamet-tanjungpinang.bmkg.go.id' => ['/cache/radar/BTH/CMAX/'],
    'stamet-samarinda.bmkg.go.id' => ['/api/radar/image'],
    'kalteng.bmkg.go.id' => ['/apps/api-center/v1/radar/image/data/raster/Muarateweh/CMAX/']
];
$pathAllowed = false;
if (isset($allowedPaths[$host])) {
    foreach ($allowedPaths[$host] as $prefix) {
        if (strncmp($path, $prefix, strlen($prefix)) === 0) {
            $pathAllowed = true;
            break;
        }
    }
}
if (!$pathAllowed) {
    http_response_code(403);
    header('Content-Type: text/plain; charset=utf-8');
    exit('BMKG host or path is not allowed');
}

$origin = 'https://' . $host;
$referer = $origin . '/';
if ($host === 'stamet-juanda.bmkg.go.id') $referer = $origin . '/radar/';

$ch = curl_init($rawUrl);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_FOLLOWLOCATION => false,
    CURLOPT_CONNECTTIMEOUT => 8,
    CURLOPT_TIMEOUT => 20,
    CURLOPT_ENCODING => '',
    CURLOPT_USERAGENT => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    CURLOPT_HTTPHEADER => [
        'Referer: ' . $referer,
        'Origin: ' . $origin,
        'Accept: application/json,image/avif,image/webp,image/apng,image/*,*/*;q=0.8'
    ]
]);
if ($_SERVER['REQUEST_METHOD'] === 'HEAD') curl_setopt($ch, CURLOPT_NOBODY, true);

$body = curl_exec($ch);
$status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
$contentType = curl_getinfo($ch, CURLINFO_CONTENT_TYPE);
$error = curl_error($ch);
curl_close($ch);

if ($body === false || $status === 0) {
    http_response_code(502);
    header('Content-Type: text/plain; charset=utf-8');
    exit('BMKG request failed: ' . ($error !== '' ? $error : 'upstream unavailable'));
}

http_response_code($status);
header('X-BMKG-Upstream-Status: ' . $status);
header('Content-Type: ' . ($contentType ? $contentType : 'application/octet-stream'));
header('Cache-Control: ' . ($status >= 200 && $status < 300 ? 'public, max-age=30' : 'no-store'));
if ($_SERVER['REQUEST_METHOD'] !== 'HEAD') echo $body;
