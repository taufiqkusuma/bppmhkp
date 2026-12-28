/**
 * Portal Terpadu SPPMHKP Kupang - Peta Interaktif Sebaran KNMP NTT
 * Initializes Leaflet map centered on East Nusa Tenggara (-8.65, 121.08, zoom 7),
 * plots SPPMHKP Kupang official office marker + synced KNMP points from data/knmp-ntt.json,
 * and handles Kabupaten, Status, and keyword search filtering with flyTo navigation.
 */

(() => {
  const KNMP_DATA_URL = "data/knmp-ntt.json";
  const NTT_CENTER = [-8.65, 121.08];
  const NTT_ZOOM = 7;

  const OFFICE_LOCATION = {
    nama: "Kantor Stasiun PPMHKP Kupang",
    instansi: "BPPMHKP - Kementerian Kelautan dan Perikanan",
    alamat: "Jl. Ade Irma No. 06 Walikota, Kec. Kelapa Lima, Kota Kupang, Provinsi NTT",
    telepon: "(0380) 8479044",
    email: "sppmhkp.kupang@kkp.go.id",
    lat: -10.157821,
    lng: 123.615863,
  };

  const elements = {
    mapContainer: document.getElementById("knmp-map"),
    searchInput: document.getElementById("knmp-search"),
    kabupatenFilter: document.getElementById("knmp-kabupaten-filter"),
    statusFilter: document.getElementById("knmp-status-filter"),
    listContainer: document.getElementById("knmp-location-list"),
    countLabel: document.getElementById("knmp-count"),
    resetViewBtn: document.getElementById("knmp-reset-view"),
    errorBanner: document.getElementById("knmp-error"),
    retryBtn: document.getElementById("retry-knmp-load"),
    statTotal: document.getElementById("stat-knmp-total"),
    statKabupaten: document.getElementById("stat-knmp-kabupaten"),
    statOsm: document.getElementById("stat-knmp-osm"),
    statSyncDate: document.getElementById("stat-knmp-sync"),
    syncBannerText: document.getElementById("knmp-sync-label"),
  };

  const STATUS_CONFIG = {
    "Eksisting": {
      color: "#0F5A9E",
      badgeClass:
        "bg-[#EAF2FB] text-[#083169] border-[#BFD7F2] dark:bg-[#0D4A8B]/50 dark:text-[#D5E7FC] dark:border-[#1E5AA3]",
      dotColor: "#0F5A9E",
    },
    "Terdaftar e-KNMP": {
      color: "#0F5A9E",
      badgeClass:
        "bg-[#EAF2FB] text-[#083169] border-[#BFD7F2] dark:bg-[#0D4A8B]/50 dark:text-[#D5E7FC] dark:border-[#1E5AA3]",
      dotColor: "#0F5A9E",
    },
    "Pembangunan": {
      color: "#7F9B10",
      badgeClass:
        "bg-[#F5F8D6] text-[#3F570E] border-[#D8DF5A] dark:bg-[#C9DE5D]/15 dark:text-[#DBDF6E] dark:border-[#C9DE5D]/45",
      dotColor: "#9DB816",
    },
    "Usulan": {
      color: "#475569",
      badgeClass:
        "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700",
      dotColor: "#64748B",
    },
  };

  let map = null;
  let knmpLayerGroup = null;
  let officeMarker = null;
  let allLocations = [];
  let knmpMeta = null;
  let markerById = new Map();
  let selectedId = null;

  function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = String(text ?? "");
    return div.innerHTML;
  }

  function createPinIcon(fillColor, isOffice = false) {
    const size = isOffice ? 30 : 20;
    const stroke = isOffice ? "#D8DF5A" : "#FFFFFF";
    const innerDot = isOffice
      ? `<circle cx="15" cy="14" r="5" fill="#D8DF5A"/>`
      : `<circle cx="10" cy="10" r="3.2" fill="#FFFFFF"/>`;

    const svg = isOffice
      ? `<svg width="30" height="36" viewBox="0 0 30 36" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
           <path d="M15 1C7.82 1 2 6.82 2 14C2 23.25 15 35 15 35C15 35 28 23.25 28 14C28 6.82 22.18 1 15 1Z" fill="${fillColor}" stroke="${stroke}" stroke-width="2.5"/>
           ${innerDot}
         </svg>`
      : `<svg width="20" height="26" viewBox="0 0 20 26" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
           <path d="M10 1C5.03 1 1 5.03 1 10C1 16.55 10 25 10 25C10 25 19 16.55 19 10C19 5.03 14.97 1 10 1Z" fill="${fillColor}" stroke="${stroke}" stroke-width="1.8"/>
           ${innerDot}
         </svg>`;

    return L.divIcon({
      className: "kkp-marker-pin",
      html: svg,
      iconSize: [size, isOffice ? 36 : 26],
      iconAnchor: [size / 2, isOffice ? 35 : 25],
      popupAnchor: [0, isOffice ? -32 : -22],
    });
  }

  function renderOfficeMarker() {
    if (!map) return;
    if (officeMarker) {
      map.removeLayer(officeMarker);
    }
    officeMarker = L.marker([OFFICE_LOCATION.lat, OFFICE_LOCATION.lng], {
      icon: createPinIcon("#083169", true),
      zIndexOffset: 500,
    }).addTo(map);

    officeMarker.bindPopup(`
      <div class="space-y-1.5">
        <div class="text-xs font-bold uppercase tracking-wider text-[#0F5A9E] dark:text-[#C9DE5D]">
          Kantor UPT BPPMHKP
        </div>
        <div class="text-sm font-bold text-slate-900 dark:text-slate-100">
          ${escapeHtml(OFFICE_LOCATION.nama)}
        </div>
        <div class="text-xs text-slate-600 dark:text-slate-300">
          ${escapeHtml(OFFICE_LOCATION.alamat)}
        </div>
        <div class="text-xs font-mono text-slate-500 dark:text-slate-400">
          ${Number(OFFICE_LOCATION.lat).toFixed(6)}, ${Number(OFFICE_LOCATION.lng).toFixed(6)}
        </div>
        <div class="pt-1 border-t border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
          Telp: ${escapeHtml(OFFICE_LOCATION.telepon)}<br/>
          Email: ${escapeHtml(OFFICE_LOCATION.email)}
        </div>
      </div>
    `);
  }

  function initMap() {
    if (!elements.mapContainer || typeof L === "undefined") return;

    map = L.map(elements.mapContainer, {
      center: NTT_CENTER,
      zoom: NTT_ZOOM,
      scrollWheelZoom: false,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 18,
    }).addTo(map);

    knmpLayerGroup = L.layerGroup().addTo(map);
    renderOfficeMarker();
  }

  function updateSummaryStats(locations, meta) {
    const kabCount = new Set(locations.map((l) => l.kabupaten).filter(Boolean)).size;
    const osmCount = locations.filter((l) =>
      String(l.sumber_koordinat || "").toLowerCase().includes("osm") ||
      String(l.sumber_koordinat || "").toLowerCase().includes("terkurasi")
    ).length;

    if (elements.statTotal) elements.statTotal.textContent = String(locations.length);
    if (elements.statKabupaten) elements.statKabupaten.textContent = String(kabCount);
    if (elements.statOsm) elements.statOsm.textContent = String(osmCount);

    const syncLabel = meta?.synced_label || "Data Statis";
    if (elements.statSyncDate) {
      elements.statSyncDate.textContent = syncLabel;
    }
    if (elements.syncBannerText) {
      elements.syncBannerText.textContent = meta?.synced_label
        ? `Tersinkron dari eknmp.kkp.go.id (${meta.synced_label})`
        : "Sumber data statis: data/knmp-ntt.json";
    }
  }

  function populateFilters(locations) {
    if (elements.kabupatenFilter) {
      const kabCounts = new Map();
      locations.forEach((item) => {
        const k = item.kabupaten || "Lainnya";
        kabCounts.set(k, (kabCounts.get(k) || 0) + 1);
      });
      const kabupatens = [...kabCounts.keys()].sort((a, b) => a.localeCompare(b, "id"));
      elements.kabupatenFilter.innerHTML =
        `<option value="Semua">Semua Kabupaten / Kota (${locations.length})</option>` +
        kabupatens
          .map(
            (kab) =>
              `<option value="${escapeHtml(kab)}">${escapeHtml(kab)} (${kabCounts.get(kab)})</option>`
          )
          .join("");
    }

    if (elements.statusFilter) {
      const statuses = [...new Set(locations.map((item) => item.status).filter(Boolean))];
      elements.statusFilter.innerHTML =
        `<option value="Semua">Semua Status (${locations.length})</option>` +
        statuses
          .map((st) => `<option value="${escapeHtml(st)}">${escapeHtml(st)}</option>`)
          .join("");
    }
  }

  function buildPopupHtml(loc) {
    const statusInfo = STATUS_CONFIG[loc.status] || STATUS_CONFIG["Terdaftar e-KNMP"];
    const kecLine =
      loc.kecamatan && loc.kecamatan !== "-"
        ? `${escapeHtml(loc.kabupaten)}, Kec. ${escapeHtml(loc.kecamatan)}`
        : escapeHtml(loc.kabupaten);

    return `
      <div class="space-y-1.5">
        <span class="inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded border ${statusInfo.badgeClass}">
          ${escapeHtml(loc.status || "Terdaftar e-KNMP")}
        </span>
        <div class="text-sm font-bold text-slate-900 dark:text-slate-100">
          ${escapeHtml(loc.nama)}
        </div>
        <div class="text-xs font-medium text-slate-700 dark:text-slate-300">
          ${kecLine}
        </div>
        <div class="text-xs font-mono text-slate-500 dark:text-slate-400">
          ${Number(loc.lat).toFixed(5)}, ${Number(loc.lng).toFixed(5)}
        </div>
        ${
          loc.sumber_koordinat
            ? `<div class="text-[11px] text-[#0F5A9E] dark:text-[#C9DE5D] font-medium">Koordinat: ${escapeHtml(loc.sumber_koordinat)}</div>`
            : ""
        }
        <p class="text-xs text-slate-600 dark:text-slate-300 pt-1 border-t border-slate-200 dark:border-slate-700 leading-relaxed">
          ${escapeHtml(loc.keterangan)}
        </p>
      </div>
    `;
  }

  function renderMarkersAndList() {
    if (!elements.listContainer) return;

    const selectedKab = elements.kabupatenFilter?.value || "Semua";
    const selectedStatus = elements.statusFilter?.value || "Semua";
    const keyword = (elements.searchInput?.value || "").trim().toLowerCase();

    const filtered = allLocations.filter((loc) => {
      const matchKab = selectedKab === "Semua" || loc.kabupaten === selectedKab;
      const matchStatus = selectedStatus === "Semua" || loc.status === selectedStatus;
      const matchKeyword =
        !keyword ||
        (loc.nama || "").toLowerCase().includes(keyword) ||
        (loc.kabupaten || "").toLowerCase().includes(keyword) ||
        (loc.kecamatan || "").toLowerCase().includes(keyword);
      return matchKab && matchStatus && matchKeyword;
    });

    if (elements.countLabel) {
      elements.countLabel.textContent = `${filtered.length} titik lokasi KNMP`;
    }

    if (knmpLayerGroup) {
      knmpLayerGroup.clearLayers();
    }
    markerById.clear();

    filtered.forEach((loc) => {
      if (!knmpLayerGroup) return;
      const cfg = STATUS_CONFIG[loc.status] || STATUS_CONFIG["Terdaftar e-KNMP"];
      const marker = L.marker([loc.lat, loc.lng], {
        icon: createPinIcon(cfg.color, false),
      });
      marker.bindPopup(buildPopupHtml(loc));
      marker.on("click", () => {
        selectedId = loc.id;
        highlightSelectedListItem();
      });
      marker.addTo(knmpLayerGroup);
      markerById.set(loc.id, { marker, loc });
    });

    if (filtered.length === 0) {
      elements.listContainer.innerHTML = `
        <div class="p-6 text-center rounded-lg border border-dashed border-slate-300 dark:border-slate-700">
          <p class="text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
            Tidak ada lokasi KNMP yang cocok dengan filter saat ini.
          </p>
          <button
            type="button"
            id="knmp-clear-filters-inline"
            class="cursor-pointer text-xs font-semibold text-[#0F5A9E] dark:text-[#C9DE5D] hover:underline"
          >
            Tampilkan semua wilayah NTT
          </button>
        </div>
      `;
      document
        .getElementById("knmp-clear-filters-inline")
        ?.addEventListener("click", resetFiltersAndMap);
      return;
    }

    elements.listContainer.innerHTML = filtered
      .map((loc) => {
        const cfg = STATUS_CONFIG[loc.status] || STATUS_CONFIG["Terdaftar e-KNMP"];
        const isSelected = loc.id === selectedId;
        const selectedClass = isSelected
          ? "border-[#0F5A9E] bg-[#EAF2FB] dark:border-[#C9DE5D] dark:bg-[#12325F]"
          : "border-slate-200 dark:border-[#1C4273] bg-white dark:bg-[#0B2547] hover:border-[#1669B9] dark:hover:border-[#C9DE5D]/70";

        const subtitle =
          loc.kecamatan && loc.kecamatan !== "-"
            ? `${loc.kabupaten} - Kec. ${loc.kecamatan}`
            : loc.kabupaten;

        return `
          <button
            type="button"
            data-knmp-id="${escapeHtml(loc.id)}"
            class="w-full text-left cursor-pointer rounded-lg border p-3.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9DE5D] ${selectedClass}"
          >
            <div class="flex items-start justify-between gap-2 mb-1">
              <span class="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                ${escapeHtml(loc.nama)}
              </span>
              <span class="inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-semibold rounded border shrink-0 ${cfg.badgeClass}">
                <span class="w-1.5 h-1.5 rounded-full" style="background-color: ${cfg.dotColor}" aria-hidden="true"></span>
                ${escapeHtml(loc.status || "Terdaftar")}
              </span>
            </div>
            <div class="text-xs font-medium text-slate-600 dark:text-slate-300">
              ${escapeHtml(subtitle)}
            </div>
            <div class="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1">
              ${Number(loc.lat).toFixed(4)}, ${Number(loc.lng).toFixed(4)}
            </div>
          </button>
        `;
      })
      .join("");
  }

  function highlightSelectedListItem() {
    if (!elements.listContainer) return;
    elements.listContainer.querySelectorAll("button[data-knmp-id]").forEach((btn) => {
      const isSelected = btn.dataset.knmpId === selectedId;
      btn.classList.toggle("border-[#0F5A9E]", isSelected);
      btn.classList.toggle("bg-[#EAF2FB]", isSelected);
      btn.classList.toggle("dark:border-[#C9DE5D]", isSelected);
      btn.classList.toggle("dark:bg-[#12325F]", isSelected);
    });
  }

  function flyToLocation(id) {
    const entry = markerById.get(id);
    if (!entry || !map) return;

    selectedId = id;
    highlightSelectedListItem();

    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      map.setView([entry.loc.lat, entry.loc.lng], 12);
    } else {
      map.flyTo([entry.loc.lat, entry.loc.lng], 12, {
        duration: 0.9,
      });
    }

    entry.marker.openPopup();
  }

  function resetFiltersAndMap() {
    selectedId = null;
    if (elements.searchInput) elements.searchInput.value = "";
    if (elements.kabupatenFilter) elements.kabupatenFilter.value = "Semua";
    if (elements.statusFilter) elements.statusFilter.value = "Semua";
    renderMarkersAndList();
    if (map) {
      map.closePopup();
      map.flyTo(NTT_CENTER, NTT_ZOOM, { duration: 0.7 });
    }
  }

  async function loadKnmpData() {
    elements.errorBanner?.classList.add("hidden");
    try {
      const response = await fetch(KNMP_DATA_URL, { cache: "no-cache" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const raw = await response.json();
      if (Array.isArray(raw)) {
        allLocations = raw;
        knmpMeta = null;
      } else if (raw && Array.isArray(raw.locations)) {
        allLocations = raw.locations;
        knmpMeta = raw.meta || null;
      } else {
        throw new Error("Format data KNMP tidak valid.");
      }

      updateSummaryStats(allLocations, knmpMeta);
      populateFilters(allLocations);
      renderMarkersAndList();
    } catch (error) {
      console.error("Gagal memuat data KNMP NTT:", error);
      elements.errorBanner?.classList.remove("hidden");
    }
  }

  function setupEvents() {
    elements.searchInput?.addEventListener("input", () => {
      selectedId = null;
      renderMarkersAndList();
    });

    elements.kabupatenFilter?.addEventListener("change", () => {
      selectedId = null;
      renderMarkersAndList();
      const selectedKab = elements.kabupatenFilter?.value;
      if (selectedKab && selectedKab !== "Semua" && map) {
        const matches = allLocations.filter((l) => l.kabupaten === selectedKab);
        if (matches.length > 0) {
          const bounds = L.latLngBounds(matches.map((m) => [m.lat, m.lng]));
          map.fitBounds(bounds, { padding: [36, 36], maxZoom: 11 });
        }
      }
    });

    elements.statusFilter?.addEventListener("change", () => {
      selectedId = null;
      renderMarkersAndList();
    });

    elements.listContainer?.addEventListener("click", (event) => {
      const btn = event.target.closest("button[data-knmp-id]");
      if (!btn) return;
      flyToLocation(btn.dataset.knmpId);
    });

    elements.resetViewBtn?.addEventListener("click", resetFiltersAndMap);
    elements.retryBtn?.addEventListener("click", loadKnmpData);

    document.getElementById("knmp-focus-office")?.addEventListener("click", () => {
      if (!map || !officeMarker) return;
      map.flyTo([OFFICE_LOCATION.lat, OFFICE_LOCATION.lng], 13, { duration: 0.8 });
      officeMarker.openPopup();
    });

    window.addEventListener("sppmhkp:profile-loaded", (event) => {
      const profile = event.detail;
      if (profile?.kontak?.lat && profile?.kontak?.lng) {
        OFFICE_LOCATION.lat = Number(profile.kontak.lat);
        OFFICE_LOCATION.lng = Number(profile.kontak.lng);
        OFFICE_LOCATION.alamat = profile.kontak.alamat || OFFICE_LOCATION.alamat;
        OFFICE_LOCATION.telepon = profile.kontak.telepon || OFFICE_LOCATION.telepon;
        OFFICE_LOCATION.email = profile.kontak.email || OFFICE_LOCATION.email;
        renderOfficeMarker();
      }
    });

    window.addEventListener("sppmhkp:knmp-updated", () => {
      loadKnmpData();
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initMap();
    setupEvents();
    loadKnmpData();
  });
})();
