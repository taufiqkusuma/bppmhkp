<?php
/**
 * Opsional Cache-Sync Endpoint (PHP) untuk Hosting InfinityFree / Apache PHP.
 * Mengembalikan data profil KKP & KNMP NTT dengan pembaruan latar belakang maksimal 1x per 24 jam
 * apabila server hosting mengizinkan koneksi outbound HTTPS. Jika diblokir atau gagal, otomatis
 * menggunakan fallback JSON statis yang telah disinkronkan di folder data/.
 */

declare(strict_types=1);

header("Content-Type: application/json; charset=utf-8");
header("Cache-Control: public, max-age=300");

$dataDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . "data";
$profilePath = $dataDir . DIRECTORY_SEPARATOR . "profile.json";
$knmpPath = $dataDir . DIRECTORY_SEPARATOR . "knmp-ntt.json";
$cacheTtlSeconds = 86400; // 24 jam

$target = isset($_GET["target"]) ? (string) $_GET["target"] : "status";
$force = isset($_GET["force"]) && $_GET["force"] === "1";

function fetchRemote(string $url): ?string
{
    if (!function_exists("curl_init")) {
        return null;
    }
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_TIMEOUT => 12,
        CURLOPT_CONNECTTIMEOUT => 6,
        CURLOPT_USERAGENT => "SPPMHKP-Kupang-Portal-Sync/2.0",
        CURLOPT_SSL_VERIFYPEER => true,
    ]);
    $body = curl_exec($ch);
    $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($body === false || $httpCode < 200 || $httpCode >= 300) {
        return null;
    }
    return $body;
}

function isStale(string $filePath, int $ttl): bool
{
    if (!file_exists($filePath)) {
        return true;
    }
    return (time() - (int) filemtime($filePath)) > $ttl;
}

function refreshProfile(string $profilePath): array
{
    $existing = file_exists($profilePath)
        ? json_decode((string) file_get_contents($profilePath), true)
        : [];
    if (!is_array($existing)) {
        $existing = [];
    }

    $html = fetchRemote("https://kkp.go.id/unit-kerja/bppmhkp/upt/stasiun-ppmhkp-kupang.html");
    if ($html === null) {
        return ["updated" => false, "mode" => "cached_fallback"];
    }

    $text = strip_tags(preg_replace("/<(script|style)\b[^>]*>.*?<\/\1>/is", " ", $html));
    if (preg_match("/([A-Za-z.,'\s]{5,80})\s+KEPALA STASIUN PENGENDALIAN/i", $text, $m)) {
        $name = trim(preg_replace("/\s+/", " ", $m[1]));
        if ($name !== "" && stripos($name, "DETAIL") === false) {
            $existing["pimpinan"]["nama"] = ucwords(strtolower($name));
        }
    }
    if (preg_match("/\(0\d{2,3}\)\s*\d{6,8}/", $html, $pm)) {
        $existing["kontak"]["telepon"] = preg_replace("/\)\s*/", ") ", $pm[0]);
    }
    if (preg_match("/[a-zA-Z0-9._%+-]+@kkp\.go\.id/", $html, $em)) {
        $existing["kontak"]["email"] = $em[0];
    }
    if (preg_match("/src=[\"']([^\"']*storage\/profil\/[^\"']+)[\"']/i", $html, $imgm)) {
        $src = $imgm[1];
        if (strpos($src, "http") !== 0) {
            $src = "https://kkp.go.id/" . ltrim(str_replace("../", "", $src), "/");
        }
        $existing["pimpinan"]["foto_resmi_url"] = $src;
    }
    if (preg_match("/maps\.google\.com\/maps\?q=([-0-9.]+),([-0-9.]+)/i", $html, $mm)) {
        $existing["kontak"]["lat"] = (float) $mm[1];
        $existing["kontak"]["lng"] = (float) $mm[2];
    }

    $tz = new DateTimeZone("Asia/Makassar");
    $now = new DateTimeImmutable("now", $tz);
    $existing["meta"]["synced_at"] = $now->format(DateTimeInterface::ATOM);
    $existing["meta"]["synced_label"] = $now->format("d M Y, H:i") . " WITA";
    $existing["meta"]["sync_status"] = "synced_php_live";

    @file_put_contents($profilePath, json_encode($existing, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n");
    return ["updated" => true, "mode" => "live_php_sync"];
}

function refreshKnmp(string $knmpPath): array
{
    $existing = file_exists($knmpPath)
        ? json_decode((string) file_get_contents($knmpPath), true)
        : [];
    if (!is_array($existing)) {
        $existing = ["meta" => [], "locations" => []];
    }

    $jsonRaw = fetchRemote("https://eknmp.kkp.go.id/api/knmp/list-data-public?limit=5000");
    if ($jsonRaw === null) {
        return ["updated" => false, "mode" => "cached_fallback"];
    }

    $decoded = json_decode($jsonRaw, true);
    if (!is_array($decoded) || !isset($decoded["data"]) || !is_array($decoded["data"])) {
        return ["updated" => false, "mode" => "cached_fallback"];
    }

    $oldLocations = $existing["locations"] ?? [];
    $byId = [];
    foreach ($oldLocations as $loc) {
        if (isset($loc["id_knmp"])) {
            $byId[(string) $loc["id_knmp"]] = $loc;
        }
    }

    $nttLocations = [];
    foreach ($decoded["data"] as $row) {
        $prov = strtolower((string) ($row["provinsi"] ?? ""));
        if (strpos($prov, "nusa tenggara timur") === false) {
            continue;
        }
        $id = (string) ($row["id_knmp"] ?? "");
        if ($id !== "" && isset($byId[$id])) {
            $nttLocations[] = $byId[$id];
            continue;
        }
        $kampung = trim((string) ($row["nama_kampung"] ?? ""));
        $kab = trim((string) ($row["kabupaten"] ?? ""));
        $kabDisplay = stripos($kab, "kota ") === 0 || stripos($kab, "kabupaten ") === 0 ? $kab : "Kabupaten " . $kab;
        $nttLocations[] = [
            "id" => "knmp-" . $id,
            "id_knmp" => (int) $id,
            "nama" => "KNMP " . $kampung,
            "nama_kampung" => $kampung,
            "kabupaten" => $kabDisplay,
            "kecamatan" => "-",
            "provinsi" => "Nusa Tenggara Timur",
            "status" => "Terdaftar e-KNMP",
            "lat" => -9.45,
            "lng" => 122.0,
            "sumber_koordinat" => "Referensi Wilayah Kabupaten",
            "keterangan" => "Lokasi Kampung Nelayan Merah Putih (KNMP) resmi terdaftar di e-KNMP KKP (" . $kabDisplay . ").",
        ];
    }

    if (count($nttLocations) > 0) {
        $tz = new DateTimeZone("Asia/Makassar");
        $now = new DateTimeImmutable("now", $tz);
        $existing["meta"]["synced_at"] = $now->format(DateTimeInterface::ATOM);
        $existing["meta"]["synced_label"] = $now->format("d M Y, H:i") . " WITA";
        $existing["meta"]["total_nasional"] = count($decoded["data"]);
        $existing["meta"]["total_ntt"] = count($nttLocations);
        $existing["locations"] = $nttLocations;
        @file_put_contents($knmpPath, json_encode($existing, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n");
        return ["updated" => true, "mode" => "live_php_sync"];
    }

    return ["updated" => false, "mode" => "cached_fallback"];
}

$profileSync = ($force || isStale($profilePath, $cacheTtlSeconds)) && ($target === "all" || $target === "profile" || $target === "check")
    ? refreshProfile($profilePath)
    : ["updated" => false, "mode" => "fresh_cache"];

$knmpSync = ($force || isStale($knmpPath, $cacheTtlSeconds)) && ($target === "all" || $target === "knmp" || $target === "check")
    ? refreshKnmp($knmpPath)
    : ["updated" => false, "mode" => "fresh_cache"];

echo json_encode([
    "ok" => true,
    "profile" => $profileSync,
    "knmp" => $knmpSync,
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
