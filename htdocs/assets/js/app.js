/**
 * Portal Terpadu SPPMHKP Kupang - App Launcher (Tool Wheel + Search/Filter),
 * Official Profile Sync, Theme Toggle, Navigation, and Reveal Animations.
 */

(() => {
  const APPS_DATA_URL = "data/apps.json";
  const PROFILE_DATA_URL = "data/profile.json";
  const PHP_SYNC_URL = "api/sync-kkp.php?target=check";

  const elements = {
    wheelCanvasWrap: document.getElementById("tool-wheel-stage"),
    wheelPrevBtn: document.getElementById("wheel-prev-btn"),
    wheelNextBtn: document.getElementById("wheel-next-btn"),
    wheelAutoplayBtn: document.getElementById("wheel-autoplay-btn"),
    spotlightCard: document.getElementById("app-spotlight"),
    grid: document.getElementById("apps-grid"),
    searchInput: document.getElementById("app-search"),
    clearSearchBtn: document.getElementById("clear-search"),
    filterContainer: document.getElementById("category-filters"),
    resultCount: document.getElementById("apps-count"),
    emptyState: document.getElementById("apps-empty"),
    resetEmptyBtn: document.getElementById("reset-apps-filter"),
    errorState: document.getElementById("apps-error"),
    retryBtn: document.getElementById("retry-apps-load"),
    themeToggle: document.getElementById("theme-toggle"),
    themeToggleMobile: document.getElementById("theme-toggle-mobile"),
    mobileMenuBtn: document.getElementById("mobile-menu-btn"),
    mobileMenu: document.getElementById("mobile-menu"),
    // Profile elements synced from data/profile.json
    profileTugas: document.getElementById("profile-tugas"),
    profileKepalaNama: document.getElementById("profile-kepala-nama"),
    profileKepalaJabatan: document.getElementById("profile-kepala-jabatan"),
    profileKepalaFoto: document.getElementById("profile-kepala-foto"),
    profileWilayah: document.getElementById("profile-wilayah"),
    profileTelepon: document.getElementById("profile-telepon"),
    profileEmail: document.getElementById("profile-email"),
    profileAlamat: document.getElementById("profile-alamat"),
    profileSyncLabel: document.getElementById("profile-sync-label"),
    footerAlamat: document.getElementById("footer-alamat"),
    footerTelepon: document.getElementById("footer-telepon"),
    footerEmail: document.getElementById("footer-email"),
  };

  let allApps = [];
  let activeCategory = "Semua";
  let searchQuery = "";
  let activeAppIndex = 0;
  let toolWheel = null;

  // Solid 24x24 SVG paths (even-odd) matching each internal app icon for ToolWheel canvas
  const WHEEL_ICON_PATHS = {
    "clipboard-check":
      "M9 2h6a2 2 0 0 1 2 2h2.5A1.5 1.5 0 0 1 21 5.5v15A1.5 1.5 0 0 1 19.5 22h-15A1.5 1.5 0 0 1 3 20.5v-15A1.5 1.5 0 0 1 4.5 4H7a2 2 0 0 1 2-2Zm0 2v1.5h6V4H9Zm7.2 7.3-4.9 4.9-2.8-2.8-1.4 1.4 4.2 4.2 6.3-6.3-1.4-1.4Z",
    "bar-chart-3":
      "M4 3h2v16h15v2H4V3Zm4 10h2.5v4H8v-4Zm4.5-4H15v8h-2.5V9Zm4.5-4h2.5v12H17V5Z",
    "clock":
      "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm1 5v5.4l3.8 2.2-1 1.7-4.8-2.8V7h2Z",
    "file-text":
      "M6 2.5h8.2l5.3 5.3V20a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 20V4A1.5 1.5 0 0 1 6 2.5Zm7.4 1.9v4.5h4.5ZM8 12.2V14h8v-1.8Zm0 3.9v1.8h5.6v-1.8Z",
    "trending-up":
      "M14.5 5h6.5v6.5h-2V8.4l-5.6 5.6-3.8-3.8L4.4 15.4 3 14l6.6-6.6 3.8 3.8 4.2-4.2h-3.1V5Z",
    "archive":
      "M3 4h18v4H3V4Zm1.5 5.5h15V20a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1V9.5Zm4.5 3v2h6v-2H9Z",
  };

  const CATEGORY_BADGE_MAP = {
    "Kepegawaian":
      "bg-sky-50 text-[#0B2C5F] border-sky-200 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-800",
    "Persuratan":
      "bg-teal-50 text-[#0E7490] border-teal-200 dark:bg-teal-950/60 dark:text-teal-200 dark:border-teal-800",
    "Analisis & Data":
      "bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800",
  };

  function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = String(text ?? "");
    return div.innerHTML;
  }

  function renderIcons() {
    if (window.lucide && typeof window.lucide.createIcons === "function") {
      window.lucide.createIcons();
    }
  }

  function getWheelColors(isDark) {
    return isDark
      ? {
          background: "#091322",
          surface: "#0F1D32",
          color: "#F1F5F9",
          mutedColor: "#94A3B8",
          accent: "#38BDF8",
          signal: "#F59E0B",
          lineColor: "#1E3557",
        }
      : {
          background: "#F8FAFC",
          surface: "#FFFFFF",
          color: "#0B2C5F",
          mutedColor: "#475569",
          accent: "#0B2C5F",
          signal: "#D97706",
          lineColor: "#CBD5E1",
        };
  }

  function applyProfileData(profile) {
    if (!profile || typeof profile !== "object") return;
    const instansi = profile.instansi || {};
    const pimpinan = profile.pimpinan || {};
    const kontak = profile.kontak || {};
    const meta = profile.meta || {};

    if (elements.profileTugas && instansi.tugas_pokok) {
      elements.profileTugas.textContent = instansi.tugas_pokok;
    }
    if (elements.profileWilayah && instansi.wilayah_kerja) {
      elements.profileWilayah.textContent = instansi.wilayah_kerja;
    }
    if (elements.profileKepalaNama && pimpinan.nama) {
      elements.profileKepalaNama.textContent = pimpinan.nama;
    }
    if (elements.profileKepalaJabatan && pimpinan.jabatan) {
      elements.profileKepalaJabatan.textContent = pimpinan.jabatan;
    }
    if (elements.profileKepalaFoto) {
      if (pimpinan.foto_lokal) {
        elements.profileKepalaFoto.src = pimpinan.foto_lokal;
      }
      if (pimpinan.nama) {
        elements.profileKepalaFoto.alt = `Foto resmi ${pimpinan.nama}, Kepala Stasiun PPMHKP Kupang`;
      }
    }
    if (elements.profileAlamat && kontak.alamat) {
      elements.profileAlamat.textContent = kontak.alamat;
    }
    if (elements.footerAlamat && kontak.alamat) {
      elements.footerAlamat.textContent = kontak.alamat;
    }
    if (kontak.telepon) {
      const telHref = `tel:${kontak.telepon.replace(/[^0-9+]/g, "")}`;
      if (elements.profileTelepon) {
        elements.profileTelepon.textContent = kontak.telepon;
        elements.profileTelepon.href = telHref;
      }
      if (elements.footerTelepon) {
        elements.footerTelepon.textContent = kontak.telepon;
        elements.footerTelepon.href = telHref;
      }
    }
    if (kontak.email) {
      const mailHref = `mailto:${kontak.email}`;
      if (elements.profileEmail) {
        elements.profileEmail.textContent = kontak.email;
        elements.profileEmail.href = mailHref;
      }
      if (elements.footerEmail) {
        elements.footerEmail.textContent = kontak.email;
        elements.footerEmail.href = mailHref;
      }
    }
    if (elements.profileSyncLabel && meta.synced_label) {
      elements.profileSyncLabel.textContent = `Tersinkron dari kkp.go.id: ${meta.synced_label}`;
    }

    if (kontak.lat && kontak.lng) {
      window.dispatchEvent(
        new CustomEvent("sppmhkp:profile-loaded", { detail: profile })
      );
    }
  }

  async function loadProfile() {
    try {
      const response = await fetch(PROFILE_DATA_URL, { cache: "no-cache" });
      if (!response.ok) return;
      const profile = await response.json();
      applyProfileData(profile);
    } catch (error) {
      console.warn("Menggunakan data profil bawaan halaman:", error);
    }
  }

  async function tryBackgroundPhpSync() {
    if (!window.location.protocol.startsWith("http")) return;
    try {
      const response = await fetch(PHP_SYNC_URL, { cache: "no-store" });
      if (!response.ok) return;
      const contentType = response.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) return;
      const result = await response.json();
      if (result?.profile?.updated) {
        await loadProfile();
      }
      if (result?.knmp?.updated) {
        window.dispatchEvent(new CustomEvent("sppmhkp:knmp-updated"));
      }
    } catch (_) {}
  }

  function getFilteredAppsWithIndex() {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    return allApps
      .map((app, index) => ({ app, index }))
      .filter(({ app }) => {
        const matchesCategory =
          activeCategory === "Semua" || app.kategori === activeCategory;
        const matchesSearch =
          !normalizedQuery ||
          app.nama.toLowerCase().includes(normalizedQuery) ||
          app.deskripsi.toLowerCase().includes(normalizedQuery) ||
          app.kategori.toLowerCase().includes(normalizedQuery);
        return matchesCategory && matchesSearch;
      });
  }

  function renderSpotlight(app, index) {
    if (!elements.spotlightCard || !app) return;
    const badgeStyle =
      CATEGORY_BADGE_MAP[app.kategori] ||
      "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700";

    elements.spotlightCard.innerHTML = `
      <div class="flex items-start justify-between gap-3 mb-2.5">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-11 h-11 rounded-lg bg-[#D97706]/15 text-[#B45309] dark:text-amber-400 flex items-center justify-center shrink-0">
            <i data-lucide="${escapeHtml(app.icon || "app-window")}" class="w-5 h-5" aria-hidden="true"></i>
          </div>
          <div class="min-w-0">
            <span class="inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded border mb-1 ${badgeStyle}">
              ${escapeHtml(app.kategori)}
            </span>
            <h3 class="text-base sm:text-lg font-extrabold text-[#0B2C5F] dark:text-slate-100 tracking-tight truncate">
              ${escapeHtml(app.nama)}
            </h3>
          </div>
        </div>
        <span class="text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 shrink-0">
          0${index + 1}/0${allApps.length}
        </span>
      </div>
      <p class="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-4">
        ${escapeHtml(app.deskripsi)}
      </p>
      <div class="flex items-center justify-between gap-3">
        <a
          href="${escapeHtml(app.url)}"
          target="_blank"
          rel="noopener noreferrer"
          class="btn-tactile inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#D97706] hover:bg-[#F59E0B] text-[#091322] text-sm font-bold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2C5F] dark:focus-visible:ring-white"
        >
          <span>Buka Sistem</span>
          <i data-lucide="external-link" class="w-4 h-4" aria-hidden="true"></i>
        </a>
        <span class="text-xs text-slate-500 dark:text-slate-400">
          Aktif di roda aplikasi
        </span>
      </div>
    `;
    renderIcons();
  }

  function renderCategoryFilters(apps) {
    if (!elements.filterContainer) return;
    const categories = ["Semua", ...new Set(apps.map((item) => item.kategori))];

    elements.filterContainer.innerHTML = categories
      .map((category) => {
        const isActive = category === activeCategory;
        const activeClasses = isActive
          ? "bg-[#0B2C5F] text-white border-[#0B2C5F] dark:bg-[#D97706] dark:text-[#091322] dark:border-[#D97706]"
          : "bg-white text-slate-700 border-slate-200 hover:border-[#0E7490] hover:text-[#0B2C5F] dark:bg-[#0F1D32] dark:text-slate-200 dark:border-slate-700 dark:hover:border-teal-400";

        return `
          <button
            type="button"
            data-category="${escapeHtml(category)}"
            aria-pressed="${isActive ? "true" : "false"}"
            class="btn-tactile cursor-pointer px-4 py-2 text-sm font-semibold rounded-lg border whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D97706] ${activeClasses}"
          >
            ${escapeHtml(category)}
          </button>
        `;
      })
      .join("");
  }

  function renderApps(syncWheelToMatch = false) {
    if (!elements.grid) return;
    const normalizedQuery = searchQuery.trim().toLowerCase();
    const filtered = getFilteredAppsWithIndex();

    if (elements.resultCount) {
      elements.resultCount.textContent = `Menampilkan ${filtered.length} dari ${allApps.length} sistem internal`;
    }

    if (elements.clearSearchBtn) {
      elements.clearSearchBtn.classList.toggle("hidden", normalizedQuery.length === 0);
    }

    if (toolWheel) {
      const hasActiveFilter = activeCategory !== "Semua" || normalizedQuery.length > 0;
      const matchSet = hasActiveFilter ? new Set(filtered.map((item) => item.index)) : null;
      toolWheel.setMatchedIndices(matchSet);
      if (syncWheelToMatch && filtered.length > 0) {
        const stillVisible = filtered.some((item) => item.index === activeAppIndex);
        if (!stillVisible) {
          toolWheel.goTo(filtered[0].index);
        }
      }
    }

    if (filtered.length === 0) {
      elements.grid.innerHTML = "";
      elements.grid.classList.add("hidden");
      elements.emptyState?.classList.remove("hidden");
      renderIcons();
      return;
    }

    elements.emptyState?.classList.add("hidden");
    elements.grid.classList.remove("hidden");

    // 2-column compact direct-launch links matching left wheel height
    elements.grid.innerHTML = filtered
      .map(({ app, index }) => {
        const isActive = index === activeAppIndex;
        const badgeStyle =
          CATEGORY_BADGE_MAP[app.kategori] ||
          "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700";

        const activeCardClasses = isActive
          ? "border-[#D97706] bg-amber-50/55 dark:border-[#D97706] dark:bg-amber-950/20"
          : "border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1D32] hover:border-[#0E7490] dark:hover:border-teal-500";

        return `
          <a
            href="${escapeHtml(app.url)}"
            target="_blank"
            rel="noopener noreferrer"
            data-app-index="${index}"
            class="card-surface group rounded-xl border p-3.5 transition-colors flex flex-col justify-between gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D97706] ${activeCardClasses}"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="w-9 h-9 rounded-lg ${isActive ? "bg-[#D97706] text-[#091322]" : "bg-[#0B2C5F]/10 dark:bg-teal-500/15 text-[#0B2C5F] dark:text-teal-300"} flex items-center justify-center shrink-0">
                <i data-lucide="${escapeHtml(app.icon || "app-window")}" class="w-4 h-4" aria-hidden="true"></i>
              </div>
              <i data-lucide="external-link" class="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0B2C5F] dark:group-hover:text-amber-400 transition-colors shrink-0 mt-1" aria-hidden="true"></i>
            </div>
            <div>
              <div class="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug mb-1">
                ${escapeHtml(app.nama)}
              </div>
              <span class="inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded border ${badgeStyle}">
                ${escapeHtml(app.kategori)}
              </span>
            </div>
          </a>
        `;
      })
      .join("");

    renderIcons();
  }

  function initToolWheel(apps) {
    if (!elements.wheelCanvasWrap || typeof window.ToolWheel !== "function") return;

    const shortName = (nama) => {
      if (nama.includes("SKP")) return "Inspeksi SKP";
      if (nama.includes("Analisis")) return "Analisis";
      if (nama.startsWith("SOSL")) return "SOSL Lembur";
      if (nama.includes("Surat")) return "E-Surat Tugas";
      if (nama.startsWith("E-KGB")) return "E-KGB";
      if (nama.startsWith("SI-ARSIP")) return "SI-ARSIP";
      return nama;
    };

    const wheelItems = apps.map((app) => ({
      label: app.nama,
      shortLabel: shortName(app.nama),
      path: WHEEL_ICON_PATHS[app.icon] || WHEEL_ICON_PATHS["file-text"],
    }));

    const isDark = document.documentElement.classList.contains("dark");
    toolWheel = new window.ToolWheel(elements.wheelCanvasWrap, {
      items: wheelItems,
      defaultActive: 0,
      autoplay: true,
      interval: 2.3,
      pauseOnHover: true,
      hubImageSrc: "assets/img/logo-kkp.webp",
      colors: getWheelColors(isDark),
      onActiveChange: (idx) => {
        activeAppIndex = idx;
        if (allApps[idx]) {
          renderSpotlight(allApps[idx], idx);
          renderApps(false);
        }
      },
      // Clicking ANY icon on the wheel immediately navigates to its system URL in a new tab
      onItemClick: (idx) => {
        const app = allApps[idx];
        if (app?.url) {
          window.open(app.url, "_blank", "noopener,noreferrer");
        }
      },
    });
  }

  async function loadApps() {
    elements.errorState?.classList.add("hidden");
    elements.emptyState?.classList.add("hidden");
    try {
      const response = await fetch(APPS_DATA_URL, { cache: "no-cache" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();
      if (!Array.isArray(data) || data.length === 0) {
        throw new Error("Format data aplikasi tidak valid.");
      }
      allApps = data;
      activeAppIndex = 0;
      initToolWheel(allApps);
      renderCategoryFilters(allApps);
      renderSpotlight(allApps[0], 0);
      renderApps(false);
    } catch (error) {
      console.error("Gagal memuat data aplikasi:", error);
      elements.grid?.classList.add("hidden");
      elements.emptyState?.classList.add("hidden");
      elements.errorState?.classList.remove("hidden");
      renderIcons();
    }
  }

  function resetFilters() {
    activeCategory = "Semua";
    searchQuery = "";
    if (elements.searchInput) {
      elements.searchInput.value = "";
    }
    renderCategoryFilters(allApps);
    renderApps(true);
  }

  function setupAppEvents() {
    elements.filterContainer?.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-category]");
      if (!button) return;
      activeCategory = button.dataset.category || "Semua";
      renderCategoryFilters(allApps);
      renderApps(true);
    });

    elements.searchInput?.addEventListener("input", (event) => {
      searchQuery = event.target.value || "";
      renderApps(true);
    });

    elements.clearSearchBtn?.addEventListener("click", () => {
      searchQuery = "";
      if (elements.searchInput) {
        elements.searchInput.value = "";
        elements.searchInput.focus();
      }
      renderApps(true);
    });

    // Hovering a card on the right smoothly focuses that app on the wheel
    elements.grid?.addEventListener("mouseenter", (event) => {
      const card = event.target.closest("a[data-app-index]");
      if (!card) return;
      const idx = Number(card.dataset.appIndex);
      if (!Number.isNaN(idx) && idx !== activeAppIndex) {
        toolWheel?.goTo(idx);
      }
    }, true);

    elements.wheelPrevBtn?.addEventListener("click", () => {
      toolWheel?.step(-1);
    });

    elements.wheelNextBtn?.addEventListener("click", () => {
      toolWheel?.step(1);
    });

    elements.wheelAutoplayBtn?.addEventListener("click", () => {
      if (!toolWheel) return;
      toolWheel.autoplay = !toolWheel.autoplay;
      const isAuto = toolWheel.autoplay;
      elements.wheelAutoplayBtn.setAttribute("aria-pressed", isAuto ? "true" : "false");
      elements.wheelAutoplayBtn.innerHTML = isAuto
        ? `<i data-lucide="pause" class="w-3.5 h-3.5" aria-hidden="true"></i><span>Jeda Putar</span>`
        : `<i data-lucide="play" class="w-3.5 h-3.5" aria-hidden="true"></i><span>Putar Otomatis</span>`;
      renderIcons();
    });

    elements.resetEmptyBtn?.addEventListener("click", resetFilters);
    elements.retryBtn?.addEventListener("click", loadApps);

    document.addEventListener("keydown", (event) => {
      if (
        event.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA" &&
        document.activeElement?.tagName !== "SELECT"
      ) {
        event.preventDefault();
        elements.searchInput?.focus();
      }
    });

    window.addEventListener("themechange", (event) => {
      const isDark = !!event.detail?.isDark;
      toolWheel?.setColors(getWheelColors(isDark));
    });
  }

  function updateThemeButtonIcons(isDark) {
    const iconName = isDark ? "sun" : "moon";
    const labelText = isDark ? "Aktifkan mode terang" : "Aktifkan mode gelap";
    [elements.themeToggle, elements.themeToggleMobile].forEach((btn) => {
      if (!btn) return;
      btn.setAttribute("aria-label", labelText);
      btn.setAttribute("title", labelText);
      btn.innerHTML = `<i data-lucide="${iconName}" class="w-5 h-5" aria-hidden="true"></i>`;
    });
    renderIcons();
  }

  function setupThemeToggle() {
    const isCurrentlyDark = document.documentElement.classList.contains("dark");
    updateThemeButtonIcons(isCurrentlyDark);

    const toggleHandler = () => {
      const nextIsDark = !document.documentElement.classList.contains("dark");
      document.documentElement.classList.toggle("dark", nextIsDark);
      try {
        localStorage.setItem("sppmhkp-theme", nextIsDark ? "dark" : "light");
      } catch (_) {}
      updateThemeButtonIcons(nextIsDark);
      window.dispatchEvent(new CustomEvent("themechange", { detail: { isDark: nextIsDark } }));
    };

    elements.themeToggle?.addEventListener("click", toggleHandler);
    elements.themeToggleMobile?.addEventListener("click", toggleHandler);
  }

  function setupMobileMenu() {
    if (!elements.mobileMenuBtn || !elements.mobileMenu) return;

    const toggleMenu = (forceClose = false) => {
      const isOpen = !elements.mobileMenu.classList.contains("hidden");
      const shouldOpen = forceClose ? false : !isOpen;
      elements.mobileMenu.classList.toggle("hidden", !shouldOpen);
      elements.mobileMenuBtn.setAttribute("aria-expanded", shouldOpen ? "true" : "false");
    };

    elements.mobileMenuBtn.addEventListener("click", () => toggleMenu());
    elements.mobileMenu.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => toggleMenu(true));
    });
  }

  function setupIntersectionObservers() {
    const revealTargets = document.querySelectorAll(".reveal-block");
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced || !("IntersectionObserver" in window)) {
      revealTargets.forEach((el) => el.classList.add("is-visible"));
    } else {
      const revealObserver = new IntersectionObserver(
        (entries, observer) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              observer.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.1, rootMargin: "0px 0px -24px 0px" }
      );
      revealTargets.forEach((el) => revealObserver.observe(el));
    }

    const navLinks = Array.from(document.querySelectorAll("header nav a[href^='#']"));
    const sections = navLinks
      .map((link) => document.querySelector(link.getAttribute("href")))
      .filter(Boolean);

    if ("IntersectionObserver" in window && sections.length > 0) {
      const navObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            const id = `#${entry.target.id}`;
            navLinks.forEach((link) => {
              const active = link.getAttribute("href") === id;
              link.classList.toggle("text-[#0B2C5F]", active);
              link.classList.toggle("dark:text-amber-400", active);
              link.classList.toggle("font-bold", active);
            });
          });
        },
        { rootMargin: "-35% 0px -55% 0px", threshold: 0 }
      );
      sections.forEach((section) => navObserver.observe(section));
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    renderIcons();
    setupThemeToggle();
    setupMobileMenu();
    setupAppEvents();
    setupIntersectionObservers();
    loadProfile();
    loadApps();
    tryBackgroundPhpSync();
  });
})();
