// =========================================================================
// PENGATURAN TAMPILAN SUPERADMIN & SLIDESHOW TV
// =========================================================================

const LANDSCAPE_HINT_KEY = "dkm_landscape_hint_dismissed";

function syncLandscapeHintBanner() {
  const el = document.getElementById("landscape-hint-banner");
  if (!el) return;

  const isAdmin = typeof state !== "undefined" && state.role === "admin";
  const isPortrait = window.matchMedia("(orientation: portrait)").matches;
  const dismissed = sessionStorage.getItem(LANDSCAPE_HINT_KEY) === "1";

  const show = !isAdmin && isPortrait && !dismissed;
  el.classList.toggle("hidden", !show);
}

function dismissLandscapeHint() {
  sessionStorage.setItem(LANDSCAPE_HINT_KEY, "1");
  syncLandscapeHintBanner();
}

function isAutoTvSlideshow() {
  const isNonAdmin = state.role !== "admin";
  const isTvLandscape =
    window.matchMedia("(min-width: 1024px) and (orientation: landscape)").matches;
  return isNonAdmin && isTvLandscape;
}

function isSlideshowForViewer() {
  const isNonAdmin = state.role !== "admin";
  if (!isNonAdmin) return false;
  return (state.jamaahDisplayMode || "normal") === "slideshow" || isAutoTvSlideshow();
}

function escapeSlideHtml(value) {
  if (typeof escapeHtml === "function") {
    return escapeHtml(value);
  }
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeSlideImageUrl(url) {
  if (typeof safeImageUrl === "function") {
    return safeImageUrl(url);
  }
  if (!url) return "";
  try {
    const parsed = new URL(url, window.location.origin);
    return parsed.protocol === "https:" || parsed.protocol === "http:"
      ? parsed.href
      : "";
  } catch {
    return "";
  }
}

function syncTvViewerLayoutClass() {
  const isViewer = state.role !== "admin";
  document.body.dataset.role = state.role || "guest";
  document.body.classList.toggle("tv-viewer-layout", isViewer);
  document.body.classList.toggle("slideshow-active", isSlideshowForViewer());
  syncLandscapeHintBanner();
}

function syncSlideIndicator(queue, index) {
  const rightCol = document.getElementById("tv-right-column");
  if (!rightCol) return;

  let badge = document.getElementById("tv-slide-indicator");
  if (!isSlideshowForViewer()) {
    badge?.remove();
    return;
  }

  if (!badge) {
    badge = document.createElement("div");
    badge.id = "tv-slide-indicator";
    badge.className =
      "self-end text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-emerald-900/90 text-amber-300 border border-emerald-500/30 shrink-0";
    rightCol.prepend(badge);
  }

  const current = queue[index % queue.length];
  const labelMap = {
    qris: "QRIS Infaq",
    kas: "Kas Masjid",
    jumat: "Jadwal Jumat",
    pengumuman: "Pengumuman Takmir"
  };
  const label = labelMap[current.type] || current.type;
  badge.textContent = `Slide ${(index % queue.length) + 1}/${queue.length} • ${label}`;
}

function updateSuperadminDisplayControls() {
  const panel = document.getElementById("superadmin-display-panel");
  if (!panel) return;

  const showPanel = isSuperadmin();

  if (!showPanel) {
    panel.innerHTML = "";
    setElementVisible(panel, false);
    return;
  }

  if (!document.getElementById("jamaah-display-status")) {
    renderSuperadminPanelSkeleton();
  }

  setElementVisible(panel, true);

  const statusEl = document.getElementById("jamaah-display-status");
  const normalBtn = document.getElementById("btn-jamaah-mode-normal");
  const slideBtn = document.getElementById("btn-jamaah-mode-slideshow");
  const mode = state.jamaahDisplayMode || "normal";

  if (normalBtn) {
    normalBtn.className =
      mode === "normal"
        ? "text-xs px-3 py-1.5 rounded-lg font-bold bg-emerald-400 text-slate-950 shadow transition"
        : "text-xs px-3 py-1.5 rounded-lg font-semibold bg-white/15 hover:bg-white/25 text-white border border-white/20 transition";
  }

  if (slideBtn) {
    slideBtn.className =
      mode === "slideshow"
        ? "text-xs px-3 py-1.5 rounded-lg font-bold bg-amber-400 text-slate-950 shadow transition"
        : "text-xs px-3 py-1.5 rounded-lg font-semibold bg-white/15 hover:bg-white/25 text-white border border-white/20 transition";
  }

  if (statusEl) {
    statusEl.textContent =
      mode === "slideshow"
        ? "Mode aktif: Slideshow 5 detik (QRIS → Kas → Jumat → Pengumuman)"
        : "Mode aktif: Normal (Semua bagian tampil sekaligus)";
  }
}

async function setJamaahDisplayMode(mode) {
  if (!isSuperadmin()) return;

  const normalizedMode = mode === "slideshow" ? "slideshow" : "normal";
  state.jamaahDisplayMode = normalizedMode;
  saveState();
  updateSuperadminDisplayControls();
  applyJamaahDisplayMode();

  await saveJamaahDisplayModeToDB(normalizedMode);
}

// =========================================================================
// JEDA SLIDESHOW & NAVIGASI
// =========================================================================

let slideshowResumeTimeout = null;
const SLIDESHOW_PAUSE_MS = 10000;

function pauseJamaahSlideshowTemporarily(ms = SLIDESHOW_PAUSE_MS) {
  stopJamaahSlideshow();

  if (slideshowResumeTimeout) {
    clearTimeout(slideshowResumeTimeout);
    slideshowResumeTimeout = null;
  }

  const appView = document.getElementById("app-view");
  const isAppVisible =
    appView &&
    !appView.classList.contains("hidden") &&
    appView.style.display !== "none";

  if (state.role !== "admin" && isAppVisible) {
    slideshowResumeTimeout = setTimeout(() => {
      if (isSlideshowForViewer()) {
        applyJamaahDisplayMode();
      }
    }, ms);
  }
}

function handleMobileNavClick(event, selector) {
  if (event) event.preventDefault();

  pauseJamaahSlideshowTemporarily();

  if (isSlideshowForViewer()) {
    const qrisCard = document.getElementById("qris-card-wrapper");
    const kasSec = document.getElementById("sec-kas");
    const jumatSec = document.getElementById("sec-jumat");
    const kasJumatGrid = kasSec?.parentElement || jumatSec?.parentElement;
    const pengumumanSec = document.getElementById("sec-pengumuman");

    const showQris = selector === "#qris-card-wrapper";
    const showKas = selector === "#sec-kas";
    const showJumat = selector === "#sec-jumat";
    const showPengumuman = selector === "#sec-pengumuman";

    setElementVisible(qrisCard, showQris);
    setElementVisible(kasJumatGrid, showKas || showJumat);
    setElementVisible(kasSec, showKas);
    setElementVisible(jumatSec, showJumat);
    setElementVisible(pengumumanSec, showPengumuman);

    if (showPengumuman) {
      setPengumumanFullLayout(false);
      renderPengumuman();
    }
  }

  const target = document.querySelector(selector);
  if (target) {
    target.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}

function stopJamaahSlideshow() {
  if (jamaahSlideInterval) {
    clearInterval(jamaahSlideInterval);
    jamaahSlideInterval = null;
  }

  const headerEl = document.getElementById("top-navbar") || document.querySelector("header");
  setElementVisible(headerEl, true);
}

// =========================================================================
// TAMPILAN PENGUMUMAN SLIDESHOW
// =========================================================================

function setPengumumanFullLayout(isFullSlide) {
  const listEl = document.getElementById("pengumuman-list");
  if (!listEl) return;

  listEl.classList.remove("grid-cols-1", "md:grid-cols-3");

  if (isFullSlide) {
    listEl.classList.add("grid-cols-1");
  } else {
    listEl.classList.add("grid-cols-1", "md:grid-cols-3");
  }
}

function getJamaahSlideQueue() {
  const queue = [
    { type: "qris" },
    { type: "kas" },
    { type: "jumat" }
  ];

  if (Array.isArray(state.pengumuman) && state.pengumuman.length > 0) {
    state.pengumuman.forEach((item, idx) => {
      const hasImage = Boolean(safeSlideImageUrl(item?.gambar_url));
      const hasText = Boolean((item?.judul || "").trim() || (item?.isi || "").trim());

      if (hasImage && hasText) {
        queue.push({ type: "pengumuman", pengumumanIndex: idx, part: "image" });
        queue.push({ type: "pengumuman", pengumumanIndex: idx, part: "text" });
      } else if (hasImage) {
        queue.push({ type: "pengumuman", pengumumanIndex: idx, part: "image" });
      } else {
        queue.push({ type: "pengumuman", pengumumanIndex: idx, part: "text" });
      }
    });
  } else {
    queue.push({ type: "pengumuman", pengumumanIndex: 0, part: "text" });
  }

  return queue;
}

function renderPengumumanSlideByIndex(idx, part = "text") {
  const listEl = document.getElementById("pengumuman-list");
  if (!listEl) return;

  setPengumumanFullLayout(true);

  if (!state.pengumuman || !state.pengumuman.length) {
    listEl.innerHTML = `<p class="text-sm text-slate-400 py-8 text-center">Belum ada pengumuman takmir.</p>`;
    return;
  }

  const item = state.pengumuman[idx] || state.pengumuman[0];
  const judulText = (item.judul || "").trim();
  const isiText = (item.isi || "").trim();
  const safeImg = safeSlideImageUrl(item.gambar_url);
  const showImageOnly = part === "image" && Boolean(safeImg);

  listEl.innerHTML = `
    <article class="border-2 border-emerald-200 rounded-2xl p-5 sm:p-8 bg-emerald-50/40 shadow-sm space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-xs sm:text-sm font-bold px-3 py-1 rounded-full bg-emerald-700 text-white">
          ${escapeSlideHtml(item.kategori || "Info")}
        </span>
        <span class="text-xs sm:text-sm text-slate-500 font-medium">
          ${escapeSlideHtml(formatTanggalIndo(item.tanggal))} (${idx + 1}/${state.pengumuman.length})
        </span>
      </div>
      ${
        showImageOnly
          ? `
            ${judulText ? `<h3 class="font-extrabold text-slate-900 text-xl sm:text-2xl leading-snug">${escapeSlideHtml(judulText)}</h3>` : ""}
            <img src="${escapeSlideHtml(safeImg)}" alt="${escapeSlideHtml(judulText || "Gambar Pengumuman")}" class="w-full max-h-[60vh] object-contain rounded-xl border border-emerald-200 bg-white" />
          `
          : `
            ${judulText ? `<h3 class="font-extrabold text-slate-900 text-xl sm:text-2xl leading-snug">${escapeSlideHtml(judulText)}</h3>` : ""}
            ${isiText ? `<p class="text-sm sm:text-base text-slate-700 leading-relaxed whitespace-pre-line">${escapeSlideHtml(isiText)}</p>` : ""}
          `
      }
    </article>
  `;
}

// =========================================================================
// RENDER SLIDE AKTIF (KOLOM KANAN TETAP BERPUTAR, KIRI & HEADER TETAP)
// =========================================================================

function renderActiveJamaahSlide() {
  const sholatSec = document.getElementById("sec-sholat");
  const qrisCard = document.getElementById("qris-card-wrapper");
  const kasSec = document.getElementById("sec-kas");
  const jumatSec = document.getElementById("sec-jumat");
  const kasJumatGrid = kasSec?.parentElement || jumatSec?.parentElement;
  const pengumumanSec = document.getElementById("sec-pengumuman");

  setElementVisible(sholatSec, true);

  const queue = getJamaahSlideQueue();
  const currentSlide = queue[jamaahSlideIndex % queue.length];
  const activeType = currentSlide.type;

  setElementVisible(qrisCard, activeType === "qris");
  setElementVisible(kasJumatGrid, activeType === "kas" || activeType === "jumat");
  setElementVisible(kasSec, activeType === "kas");
  setElementVisible(jumatSec, activeType === "jumat");
  setElementVisible(pengumumanSec, activeType === "pengumuman");

  if (activeType === "pengumuman") {
    renderPengumumanSlideByIndex(currentSlide.pengumumanIndex, currentSlide.part);
  } else {
    setPengumumanFullLayout(false);
    renderPengumuman();
  }

  syncSlideIndicator(queue, jamaahSlideIndex);
}

// =========================================================================
// AKTIFKAN MODE TAMPILAN
// =========================================================================

function applyJamaahDisplayMode() {
  stopJamaahSlideshow();
  syncTvViewerLayoutClass();

  const sholatSec = document.getElementById("sec-sholat");
  const qrisCard = document.getElementById("qris-card-wrapper");
  const kasSec = document.getElementById("sec-kas");
  const jumatSec = document.getElementById("sec-jumat");
  const kasJumatGrid = kasSec?.parentElement || jumatSec?.parentElement;
  const pengumumanSec = document.getElementById("sec-pengumuman");
  const headerEl = document.getElementById("top-navbar") || document.querySelector("header");

  setElementVisible(sholatSec, true);
  setElementVisible(headerEl, true);

  if (!isSlideshowForViewer()) {
    document.getElementById("tv-slide-indicator")?.remove();
    setPengumumanFullLayout(false);
    renderPengumuman();

    [qrisCard, kasJumatGrid, kasSec, jumatSec, pengumumanSec].forEach((el) => {
      setElementVisible(el, true);
    });
    return;
  }

  jamaahSlideIndex = 0;
  renderActiveJamaahSlide();

  jamaahSlideInterval = setInterval(() => {
    const queue = getJamaahSlideQueue();
    jamaahSlideIndex = (jamaahSlideIndex + 1) % queue.length;
    renderActiveJamaahSlide();
  }, 5000);
}

function handleTvViewportChange() {
  syncLandscapeHintBanner();
  if (state.role !== "admin") {
    applyJamaahDisplayMode();
  }
}

window.addEventListener("resize", handleTvViewportChange);
window.addEventListener("orientationchange", handleTvViewportChange);
