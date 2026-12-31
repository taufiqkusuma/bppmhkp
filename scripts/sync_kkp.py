#!/usr/bin/env python3
"""
Sinkronisasi Otomatis Data Resmi KKP & e-KNMP untuk Portal SPPMHKP Kupang.
- Mengambil profil resmi UPT dari https://kkp.go.id/unit-kerja/bppmhkp/upt/stasiun-ppmhkp-kupang.html
- Mengambil daftar resmi KNMP Provinsi NTT dari https://eknmp.kkp.go.id/api/knmp/list-data-public
- Memperbarui htdocs/data/profile.json dan htdocs/data/knmp-ntt.json secara aman tanpa menimpa koordinat terkurasi.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import re
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "htdocs" / "data"
IMG_DIR = ROOT_DIR / "htdocs" / "assets" / "img"

KKP_UPT_URL = "https://kkp.go.id/unit-kerja/bppmhkp/upt/stasiun-ppmhkp-kupang.html"
EKNMP_PUBLIC_URL = "https://eknmp.kkp.go.id/api/knmp/list-data-public?limit=5000"
NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"

# Fallback koordinat pesisir/ibu kota tiap kabupaten di NTT bila desa belum terindeks di OSM
NTT_KABUPATEN_CENTERS: dict[str, tuple[float, float]] = {
    "Alor": (-8.2191, 124.5174),
    "Belu": (-9.1066, 124.8925),
    "Ende": (-8.8432, 121.6623),
    "Flores Timur": (-8.3426, 122.9814),
    "Kota Kupang": (-10.1558, 123.5885),
    "Kupang": (-10.0423, 123.6085),
    "Lembata": (-8.3716, 123.4184),
    "Malaka": (-9.5668, 124.8947),
    "Manggarai": (-8.6134, 120.4644),
    "Manggarai Barat": (-8.4945, 119.8768),
    "Manggarai Timur": (-8.8139, 120.6778),
    "Nagekeo": (-8.8211, 121.2133),
    "Ngada": (-8.8034, 120.9718),
    "Rote Ndao": (-10.6922, 123.1642),
    "Sabu Raijua": (-10.4892, 121.8414),
    "Sikka": (-8.6194, 122.2121),
    "Sumba Barat": (-9.6331, 119.4126),
    "Sumba Barat Daya": (-9.4316, 119.2225),
    "Sumba Tengah": (-9.6024, 119.6542),
    "Sumba Timur": (-9.6428, 120.2642),
    "Timor Tengah Selatan": (-9.8654, 124.2817),
    "Timor Tengah Utara": (-9.1765, 124.4823),
}


def now_wita_iso() -> tuple[str, str]:
    wita = timezone(timedelta(hours=8))
    dt = datetime.now(wita)
    return dt.isoformat(timespec="seconds"), dt.strftime("%d %b %Y, %H:%M WITA")


def http_get(url: str, timeout: int = 25, accept: str = "*/*", retries: int = 2) -> bytes:
    last_err: Exception | None = None
    for attempt in range(retries + 1):
        try:
            req = urllib.request.Request(
                url,
                headers={
                    "User-Agent": "SPPMHKP-Kupang-Portal-Sync/2.0 (sppmhkp.kupang@kkp.go.id)",
                    "Accept": accept,
                },
            )
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read()
        except Exception as exc:
            last_err = exc
            if attempt < retries:
                time.sleep(2.0)
    raise RuntimeError(f"Gagal mengakses {url}: {last_err}")


def sync_profile(download_assets: bool = False) -> dict:
    raw_html = http_get(KKP_UPT_URL, accept="text/html").decode("utf-8", errors="ignore")
    clean_text = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", raw_html, flags=re.S | re.I)
    clean_text = re.sub(r"<[^>]+>", "\n", clean_text)
    lines = [re.sub(r"\s+", " ", ln).strip() for ln in clean_text.splitlines()]
    lines = [ln for ln in lines if ln]

    # Ekstrak nama Kepala Stasiun dari blok profil
    kepala_nama = "Tumpak Benny Sari Alam Haro"
    for idx, line in enumerate(lines):
        if "KEPALA STASIUN PENGENDALIAN DAN PENGAWASAN MUTU" in line.upper() and idx > 0:
            candidate = lines[idx - 1].strip()
            if len(candidate) >= 5 and candidate.upper() != "DETAIL":
                kepala_nama = candidate.title()
            break

    # Ekstrak foto profil resmi
    photo_match = re.search(r'src=["\']([^"\']*storage/profil/[^"\']+)["\']', raw_html, re.I)
    kepala_foto_url = (
        urllib.parse.urljoin(KKP_UPT_URL, photo_match.group(1))
        if photo_match
        else "https://kkp.go.id/storage/profil/Tumpak.png"
    )

    # Ekstrak alamat lokasi
    lokasi = "Jl. Ade Irma No. 06 Walikota, Kec. Kelapa Lima, Kota Kupang, Provinsi NTT"
    for idx, line in enumerate(lines):
        if line.strip().lower() == "lokasi" and idx + 1 < len(lines):
            lokasi = lines[idx + 1].strip()
            break

    # Ekstrak koordinat kantor dari embed Google Maps resmi KKP
    map_match = re.search(r"maps\.google\.com/maps\?q=([-0-9.]+),([-0-9.]+)", raw_html, re.I)
    office_lat = float(map_match.group(1)) if map_match else -10.157821
    office_lng = float(map_match.group(2)) if map_match else 123.615863

    # Ekstrak telepon dan email
    phone_match = re.search(r"\(0\d{2,3}\)\s*\d{6,8}", raw_html)
    telepon = re.sub(r"\)\s*", ") ", phone_match.group(0)) if phone_match else "(0380) 8479044"

    email_match = re.search(r"[a-zA-Z0-9._%+-]+@kkp\.go\.id", raw_html)
    email = email_match.group(0) if email_match else "sppmhkp.kupang@kkp.go.id"

    # Ekstrak link sosial media resmi UPT
    social = {}
    for platform, pattern in {
        "youtube": r"https://www\.youtube\.com/[^\s\"'<>]+",
        "tiktok": r"https://www\.tiktok\.com/[^\s\"'<>]+",
        "instagram": r"https://www\.instagram\.com/[^\s\"'<>]+",
    }.items():
        m = re.search(pattern, raw_html, re.I)
        if m:
            social[platform] = m.group(0).replace("&amp;", "&")

    if download_assets:
        try:
            from PIL import Image
            import io

            img_bytes = http_get(kepala_foto_url)
            with Image.open(io.BytesIO(img_bytes)) as im:
                im = im.convert("RGB")
                w, h = im.size
                target_h = int(w * 1.2)
                if h > target_h:
                    im = im.crop((0, 0, w, target_h))
                im = im.resize((480, int(480 * im.height / im.width)), Image.Resampling.LANCZOS)
                im.save(IMG_DIR / "kepala-stasiun.webp", "WEBP", quality=82, method=6)
        except Exception as exc:
            print(f"[WARN] Gagal memperbarui foto kepala stasiun: {exc}")

    synced_iso, synced_label = now_wita_iso()
    profile_data = {
        "meta": {
            "synced_at": synced_iso,
            "synced_label": synced_label,
            "source_url": KKP_UPT_URL,
            "sync_status": "synced",
        },
        "instansi": {
            "nama": "Stasiun Pengendalian dan Pengawasan Mutu Hasil Kelautan dan Perikanan Kupang",
            "nama_singkat": "Stasiun PPMHKP Kupang",
            "unit_eselon_1": "Badan Pengendalian dan Pengawasan Mutu Hasil Kelautan dan Perikanan (BPPMHKP)",
            "kementerian": "Kementerian Kelautan dan Perikanan Republik Indonesia",
            "tugas_pokok": "Melaksanakan pengendalian dan pengawasan penjaminan mutu serta keamanan hasil kelautan dan perikanan mulai dari hulu hingga hilir di seluruh wilayah Provinsi Nusa Tenggara Timur.",
            "wilayah_kerja": "Provinsi Nusa Tenggara Timur",
        },
        "pimpinan": {
            "nama": kepala_nama,
            "jabatan": "Kepala Stasiun PPMHKP Kupang",
            "foto_lokal": "assets/img/kepala-stasiun.webp",
            "foto_resmi_url": kepala_foto_url,
        },
        "kontak": {
            "alamat": lokasi,
            "telepon": telepon,
            "email": email,
            "lat": office_lat,
            "lng": office_lng,
            "sosial": social,
        },
        "layanan": [
            {
                "nama": "SIAPMUTU BPPMHKP",
                "url": "https://siapmutu.kkp.go.id/",
            },
            {
                "nama": "Informasi Publik PPID",
                "url": "https://ppid.kkp.go.id/upt/stasiun-ppmhkp-kupang/",
            },
            {
                "nama": "Profil Resmi KKP",
                "url": KKP_UPT_URL,
            },
        ],
    }

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    (DATA_DIR / "profile.json").write_text(
        json.dumps(profile_data, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    return profile_data


def load_existing_knmp() -> dict[str, dict]:
    path = DATA_DIR / "knmp-ntt.json"
    if not path.exists():
        return {}
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
        items = raw.get("locations", []) if isinstance(raw, dict) else raw
        index: dict[str, dict] = {}
        for item in items:
            if item.get("id_knmp"):
                index[f"id:{item['id_knmp']}"] = item
            key = f"name:{(item.get('nama') or '').lower().strip()}|{(item.get('kabupaten') or '').lower().strip()}"
            index[key] = item
        return index
    except Exception:
        return {}


def deterministic_offset(seed_text: str) -> tuple[float, float]:
    digest = hashlib.sha256(seed_text.encode("utf-8")).hexdigest()
    angle = (int(digest[:8], 16) % 360) * math.pi / 180.0
    radius = 0.015 + ((int(digest[8:16], 16) % 100) / 100.0) * 0.045
    return round(math.sin(angle) * radius, 5), round(math.cos(angle) * radius, 5)


def geocode_nominatim(nama_kampung: str, kabupaten: str) -> tuple[float, float, str] | None:
    clean_kab = re.sub(r"^Kabupaten\s+", "", kabupaten, flags=re.I).strip()
    queries = [
        f"{nama_kampung}, {clean_kab}, Nusa Tenggara Timur, Indonesia",
        f"Desa {nama_kampung}, {clean_kab}, Nusa Tenggara Timur, Indonesia",
    ]
    for query in queries:
        try:
            url = f"{NOMINATIM_URL}?q={urllib.parse.quote(query)}&format=json&limit=1&countrycodes=id"
            raw = http_get(url, timeout=12, accept="application/json")
            results = json.loads(raw.decode("utf-8"))
            time.sleep(1.05)
            if results:
                lat = float(results[0]["lat"])
                lng = float(results[0]["lon"])
                # Validasi bounding box Provinsi NTT: lat -11.2 s.d -7.8, lng 118.5 s.d 125.5
                if -11.2 <= lat <= -7.8 and 118.5 <= lng <= 125.5:
                    return round(lat, 6), round(lng, 6), "Geocoding OSM Nominatim"
        except Exception:
            time.sleep(1.05)
    return None


def sync_knmp(use_nominatim: bool = True) -> dict:
    raw_json = json.loads(http_get(EKNMP_PUBLIC_URL, timeout=25, accept="application/json").decode("utf-8"))
    all_rows = raw_json.get("data", [])
    ntt_rows = [
        row for row in all_rows
        if "nusa tenggara timur" in (row.get("provinsi") or "").lower()
    ]
    ntt_rows.sort(key=lambda r: ((r.get("kabupaten") or ""), (r.get("nama_kampung") or "")))

    existing = load_existing_knmp()
    locations = []
    osm_hits = 0

    for row in ntt_rows:
        id_knmp = row.get("id_knmp")
        nama_kampung = (row.get("nama_kampung") or "").strip()
        kab_raw = (row.get("kabupaten") or "").strip()
        kab_display = kab_raw if kab_raw.lower().startswith(("kota ", "kabupaten ")) else f"Kabupaten {kab_raw}"

        prev = existing.get(f"id:{id_knmp}") or existing.get(
            f"name:{nama_kampung.lower()}|{kab_display.lower()}"
        ) or existing.get(
            f"name:knmp {nama_kampung.lower()}|{kab_display.lower()}"
        )

        if prev and prev.get("lat") is not None and prev.get("lng") is not None and prev.get("sumber_koordinat") != "Fallback":
            lat = float(prev["lat"])
            lng = float(prev["lng"])
            sumber_koordinat = prev.get("sumber_koordinat", "Terkurasi")
            status = prev.get("status", "Terdaftar e-KNMP")
            kecamatan = prev.get("kecamatan", "-")
            keterangan = prev.get(
                "keterangan",
                f"Lokasi Kampung Nelayan Merah Putih (KNMP) tercatat pada portal resmi e-KNMP KKP di {kab_display}.",
            )
        else:
            geo = geocode_nominatim(nama_kampung, kab_raw) if use_nominatim else None
            if geo:
                lat, lng, sumber_koordinat = geo
                osm_hits += 1
            else:
                base_lat, base_lng = NTT_KABUPATEN_CENTERS.get(kab_raw, (-9.45, 122.0))
                dlat, dlng = deterministic_offset(f"{id_knmp}-{nama_kampung}")
                lat = round(base_lat + dlat, 6)
                lng = round(base_lng + dlng, 6)
                sumber_koordinat = "Referensi Wilayah Kabupaten"

            status = "Terdaftar e-KNMP"
            kecamatan = "-"
            keterangan = (
                f"Lokasi Kampung Nelayan Merah Putih (KNMP) resmi terdaftar di e-KNMP KKP ({kab_display})."
            )

        locations.append(
            {
                "id": f"knmp-{id_knmp}",
                "id_knmp": id_knmp,
                "nama": f"KNMP {nama_kampung}",
                "nama_kampung": nama_kampung,
                "kabupaten": kab_display,
                "kecamatan": kecamatan,
                "provinsi": "Nusa Tenggara Timur",
                "status": status,
                "lat": lat,
                "lng": lng,
                "sumber_koordinat": sumber_koordinat,
                "keterangan": keterangan,
            }
        )

    synced_iso, synced_label = now_wita_iso()
    payload = {
        "meta": {
            "synced_at": synced_iso,
            "synced_label": synced_label,
            "source_url": "https://eknmp.kkp.go.id/api/knmp/list-data-public",
            "total_nasional": len(all_rows),
            "total_ntt": len(locations),
            "osm_geocoded_new": osm_hits,
            "catatan": "Daftar kampung dan kabupaten disinkronkan otomatis dari API publik e-KNMP KKP. Titik koordinat disempurnakan via Nominatim OSM atau dapat disesuaikan manual pada file JSON ini.",
        },
        "locations": locations,
    }

    (DATA_DIR / "knmp-ntt.json").write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    return payload


def main() -> None:
    parser = argparse.ArgumentParser(description="Sinkronisasi data KKP dan e-KNMP ke JSON statis.")
    parser.add_argument("--no-nominatim", action="store_true", help="Lewati geocoding Nominatim OSM.")
    parser.add_argument("--download-assets", action="store_true", help="Perbarui foto Kepala Stasiun WebP.")
    args = parser.parse_args()

    try:
        profile = sync_profile(download_assets=args.download_assets)
        print(f"[OK] profile.json disinkronkan: {profile['pimpinan']['nama']} ({profile['meta']['synced_label']})")
    except Exception as exc:
        print(f"[WARN] Sinkronisasi profile.json dilewati (pakai cache lokal): {exc}")

    try:
        knmp = sync_knmp(use_nominatim=not args.no_nominatim)
        print(
            f"[OK] knmp-ntt.json disinkronkan: {knmp['meta']['total_ntt']} titik NTT "
            f"(dari {knmp['meta']['total_nasional']} titik nasional)"
        )
    except Exception as exc:
        print(f"[WARN] Sinkronisasi knmp-ntt.json dilewati (pakai cache lokal): {exc}")


if __name__ == "__main__":
    main()
