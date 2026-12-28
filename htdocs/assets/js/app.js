/**
 * Portal Terpadu SPPMHKP Kupang - Clean Marquee App Scroller, Search/Filter,
 * Official Profile Sync, Theme Toggle, Navigation, and Reveal Animations.
 */

(() => {
  const APPS_DATA_URL = "data/apps.json";
  const PROFILE_DATA_URL = "data/profile.json";
  const PHP_SYNC_URL = "api/sync-kkp.php?target=check";

  const elements = {
    marqueeWrap: document.getElementById("apps-marquee-wrap"),
    marqueeTrack: document.getElementById("apps-marquee-track"),
    filteredGrid: document.getElementById("apps-filtered-grid"),
    searchInput: document.getElementById("app-search"),
    clearSearchBtn: document.getElementById("clear-search"),
    filterContainer: document.getElementById("category-filters"),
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

  const HOVER_GRADIENTS = {
    "Kepegawaian": { from: "#1669B9", via: "#0F5A9E", to: "#083169" },
    "Persuratan": { from: "#1D78CE", via: "#0D4A8B", to: "#072A5E" },
    "Analisis & Data": { from: "#0F5A9E", via: "#0B4684", to: "#083169" },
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

  function renderCategoryFilters(apps) {
    if (!elements.filterContainer) return;
    const categories = ["Semua", ...new Set(apps.map((item) => item.kategori))];

    elements.filterContainer.innerHTML = categories
      .map((category) => {
        const isActive = category === activeCategory;
        const activeClasses = isActive
          ? "bg-[#0F5A9E] text-white border-[#0F5A9E] dark:bg-[#D8DF5A] dark:text-[#083169] dark:border-[#D8DF5A]"
          : "bg-white text-[#083169] border-[#D3E0EE] hover:border-[#0F5A9E] dark:bg-[#0B2547] dark:text-slate-200 dark:border-[#1B3D6B] dark:hover:border-[#C9DE5D]";

        return `
          <button
            type="button"
            data-category="${escapeHtml(category)}"
            aria-pressed="${isActive ? "true" : "false"}"
            class="btn-tactile cursor-pointer px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg border whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9DE5D] ${activeClasses}"
          >
            ${escapeHtml(category)}
          </button>
        `;
      })
      .join("");
  }

  function shortSubtitle(app) {
    const map = {
      skp: "Otomatisasi & Inspeksi SKP",
      analisis: "Pemantauan Data & Capaian Mutu",
      sosl: "Otomasi Bukti Kerja Lembur",
      "surat-tugas": "Pengajuan Surat Tugas Dinas",
      ekgb: "Otomasi Kenaikan Gaji Berkala",
      siarsip: "Arsip Digital Persuratan Stasiun",
    };
    return map[app.id] || app.kategori;
  }

  function buildMarqueeTile(app, isClone = false, tileClass = "w-72 sm:w-[344px]") {
    const grad = HOVER_GRADIENTS[app.kategori] || HOVER_GRADIENTS["Kepegawaian"];

    return `
      <a
        href="${escapeHtml(app.url)}"
        target="_blank"
        rel="noopener noreferrer"
        ${isClone ? 'data-marquee-clone="true" aria-hidden="true" tabindex="-1"' : ""}
        class="group relative ${tileClass} shrink-0 rounded-xl border border-[#D3E0EE] dark:border-[#1B3D6B] bg-white dark:bg-[#0B2547] px-5 py-4 flex items-center gap-4 shadow-[0_2px_12px_-4px_rgba(8,49,105,0.08)] overflow-hidden transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9DE5D]"
      >
        <!-- Gradient background revealed on hover (MarqueeLogoScroller) -->
        <div
          aria-hidden="true"
          style="background-image: linear-gradient(135deg, ${grad.from}, ${grad.via}, ${grad.to});"
          class="absolute inset-0 scale-150 opacity-0 transition-all duration-500 ease-out group-hover:opacity-100 group-hover:scale-100 pointer-events-none"
        ></div>

        <div class="relative z-10 w-12 h-12 rounded-xl bg-[#EAF2FB] dark:bg-[#103361] group-hover:bg-[#D8DF5A] text-[#0F5A9E] dark:text-[#C9DE5D] group-hover:text-[#083169] flex items-center justify-center shrink-0 transition-colors duration-300">
          <i data-lucide="${escapeHtml(app.icon || "app-window")}" class="w-5 h-5" aria-hidden="true"></i>
        </div>

        <div class="relative z-10 min-w-0">
          <h3 class="text-sm sm:text-base font-bold text-[#083169] dark:text-slate-100 group-hover:text-white tracking-tight truncate transition-colors">
            ${escapeHtml(app.nama)}
          </h3>
          <p class="text-xs text-slate-500 dark:text-slate-300 group-hover:text-[#EAF2FB] truncate mt-0.5 transition-colors">
            ${escapeHtml(shortSubtitle(app))}
          </p>
        </div>
      </a>
    `;
  }

  function renderApps() {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    const isFiltered = activeCategory !== "Semua" || normalizedQuery.length > 0;

    const filtered = allApps.filter((app) => {
      const matchesCategory =
        activeCategory === "Semua" || app.kategori === activeCategory;
      const matchesSearch =
        !normalizedQuery ||
        app.nama.toLowerCase().includes(normalizedQuery) ||
        app.deskripsi.toLowerCase().includes(normalizedQuery) ||
        app.kategori.toLowerCase().includes(normalizedQuery);
      return matchesCategory && matchesSearch;
    });

    if (elements.clearSearchBtn) {
      elements.clearSearchBtn.classList.toggle("hidden", normalizedQuery.length === 0);
    }

    if (filtered.length === 0) {
      elements.marqueeWrap?.classList.add("hidden");
      elements.filteredGrid?.classList.add("hidden");
      elements.emptyState?.classList.remove("hidden");
      renderIcons();
      return;
    }

    elements.emptyState?.classList.add("hidden");

    if (!isFiltered && elements.marqueeTrack && elements.marqueeWrap) {
      elements.filteredGrid?.classList.add("hidden");
      elements.marqueeWrap.classList.remove("hidden");

      const firstPass = filtered.map((app) => buildMarqueeTile(app, false, "w-72 sm:w-[344px]")).join("");
      const secondPass = filtered.map((app) => buildMarqueeTile(app, true, "w-72 sm:w-[344px]")).join("");
      elements.marqueeTrack.innerHTML = firstPass + secondPass;
    } else if (elements.filteredGrid) {
      elements.marqueeWrap?.classList.add("hidden");
      elements.filteredGrid.classList.remove("hidden");
      elements.filteredGrid.innerHTML = filtered
        .map((app) => buildMarqueeTile(app, false, "w-full"))
        .join("");
    }

    renderIcons();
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
      renderCategoryFilters(allApps);
      renderApps();
    } catch (error) {
      console.error("Gagal memuat data aplikasi:", error);
      elements.marqueeWrap?.classList.add("hidden");
      elements.filteredGrid?.classList.add("hidden");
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
    renderApps();
  }

  function setupAppEvents() {
    elements.filterContainer?.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-category]");
      if (!button) return;
      activeCategory = button.dataset.category || "Semua";
      renderCategoryFilters(allApps);
      renderApps();
    });

    elements.searchInput?.addEventListener("input", (event) => {
      searchQuery = event.target.value || "";
      renderApps();
    });

    elements.clearSearchBtn?.addEventListener("click", () => {
      searchQuery = "";
      if (elements.searchInput) {
        elements.searchInput.value = "";
        elements.searchInput.focus();
      }
      renderApps();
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
              link.classList.toggle("text-[#0F5A9E]", active);
              link.classList.toggle("dark:text-[#C9DE5D]", active);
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
