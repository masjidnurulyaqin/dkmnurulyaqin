// Batas Pencatat Login
function switchLoginTab(tab) {
  const jamaahTab = document.getElementById("tab-jamaah");
  const adminTab = document.getElementById("tab-admin");
  const jamaahPanel = document.getElementById("jamaah-login-panel");
  const adminPanel = document.getElementById("admin-login-panel");

  if (tab === "jamaah") {
    jamaahTab.className = "py-2.5 text-sm font-semibold rounded-lg bg-emerald-700 text-white shadow transition";
    adminTab.className = "py-2.5 text-sm font-semibold rounded-lg text-slate-600 hover:text-slate-900 transition";
    jamaahPanel.classList.remove("hidden");
    adminPanel.classList.add("hidden");
  } else {
    adminTab.className = "py-2.5 text-sm font-semibold rounded-lg bg-slate-900 text-white shadow transition";
    jamaahTab.className = "py-2.5 text-sm font-semibold rounded-lg text-slate-600 hover:text-slate-900 transition";
    adminPanel.classList.remove("hidden");
    jamaahPanel.classList.add("hidden");
  }
}

const JAMAAH_ACCOUNT = {
  username: "jamaah",
  password: "step"
};

function handleJamaahLogin(e) {
  e.preventDefault();
  const username = document.getElementById("jamaah-username").value.trim();
  const password = document.getElementById("jamaah-password").value;
  const errEl = document.getElementById("jamaah-login-error");

  if (username === JAMAAH_ACCOUNT.username && password === JAMAAH_ACCOUNT.password) {
    if (errEl) errEl.classList.add("hidden");
    state.role = "jamaah";
    state.adminUsername = null;
    recordLoginAudit(JAMAAH_ACCOUNT.username, "jamaah");

    saveState();
    showApp();
  } else if (errEl) {
    errEl.textContent = "Username atau password jama'ah tidak sesuai.";
    errEl.classList.remove("hidden");
  }
}

const ADMIN_ACCOUNTS = [
  { username: "yandi", password: "takmir" },
  { username: "superadmin", password: "takmirny" }
];

function handleAdminLogin(e) {
  e.preventDefault();
  const username = document.getElementById("admin-username").value.trim();
  const password = document.getElementById("admin-password").value;
  const errEl = document.getElementById("login-error");

  const matchedAdmin = ADMIN_ACCOUNTS.find(
    (acc) => acc.username === username && acc.password === password
  );

  if (matchedAdmin) {
    errEl.classList.add("hidden");
    state.role = "admin";
    state.adminUsername = matchedAdmin.username;
    recordLoginAudit(matchedAdmin.username, "admin");
    saveState();
    showApp();
  } else {
    errEl.textContent = "Username atau password admin tidak sesuai.";
    errEl.classList.remove("hidden");
  }
}




// =========================================================================
// OTOMATIS ADMIN LOGOUT
// =========================================================================

const ADMIN_IDLE_TIMEOUT_MS = 2 * 60 * 1000;
let adminIdleTimer = null;
let adminActivityBound = false;

function stopAdminAutoLogout() {
  if (adminIdleTimer) {
    clearTimeout(adminIdleTimer);
    adminIdleTimer = null;
  }
}

function resetAdminIdleTimer() {
  stopAdminAutoLogout();

  if (state.role !== "admin") return;

  adminIdleTimer = setTimeout(() => {
    if (state.role === "admin") {
      alert("Sesi admin berakhir otomatis karena tidak ada aktivitas selama 2 menit.");
      logout();
    }
  }, ADMIN_IDLE_TIMEOUT_MS);
}

function bindAdminActivityListeners() {
  if (adminActivityBound) return;

  adminActivityBound = true;

  const events = ["pointerdown", "keydown", "scroll", "touchstart"];

  const onActivity = () => {
    if (state.role === "admin") {
      resetAdminIdleTimer();
    }
  };

  events.forEach((evt) => {
    document.addEventListener(evt, onActivity, { passive: true });
  });
}

// =========================================================================
// LOGOUT
// =========================================================================

function logout() {
  stopAdminAutoLogout();
  stopJamaahSlideshow();

  state.role = null;
  state.adminUsername = null;
  saveState();

  if (countdownInterval) clearInterval(countdownInterval);

  const loginView = document.getElementById("login-view");
  const appView = document.getElementById("app-view");
  const superadminPanel = document.getElementById("superadmin-display-panel");

  if (superadminPanel) {
    superadminPanel.innerHTML = "";
    setElementVisible(superadminPanel, false);
  }

  updateTakmirTickerVisibility();

  if (appView) {
    setElementVisible(appView, false);
  }

  if (loginView) {
    loginView.classList.remove("hidden");
    loginView.style.display = "flex";
  }

  if (slideshowResumeTimeout) {
    clearTimeout(slideshowResumeTimeout);
    slideshowResumeTimeout = null;
  }

  applyBackgroundStyles();
  closeBackgroundPanel();
}

// =========================================================================
// TAMPILKAN APLIKASI SETELAH LOGIN
// =========================================================================

function showApp() {
  const loginView = document.getElementById("login-view");
  const appView = document.getElementById("app-view");

  if (loginView) {
    setElementVisible(loginView, false);
  }

  if (appView) {
    appView.classList.remove("hidden");
    appView.style.display = "flex";
  }

  const isAdmin = state.role === "admin";

  if (isAdmin) {
    bindAdminActivityListeners();
    resetAdminIdleTimer();
  } else {
    stopAdminAutoLogout();
  }

  const badge = document.getElementById("role-badge");

  if (badge) {
    badge.textContent = isSuperadmin()
      ? "Superadmin"
      : isAdmin
        ? "Admin Takmir"
        : "Jama'ah";

    badge.className = isAdmin
      ? "text-xs px-2.5 py-0.5 rounded-full font-semibold bg-amber-400 text-slate-950"
      : "text-xs px-2.5 py-0.5 rounded-full font-semibold bg-emerald-700 text-emerald-100";
  }

  document.querySelectorAll("[data-admin-only]").forEach((el) => {
    if (el.tagName === "FORM") {
      setElementVisible(el, false);
    } else {
      setElementVisible(el, isAdmin);
    }
  });

  updateTakmirTickerVisibility();
  closeBackgroundPanel();

  document.getElementById("header-masjid-name").textContent = state.masjidName;

  document.getElementById("header-date").textContent =
    new Date().toLocaleDateString("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    });

  document.getElementById("input-city").value = state.city;
  document.getElementById("input-country").value = state.country;
  document.getElementById("input-offset").value = state.prayerOffsetMin;

  const dariEl = document.getElementById("kas-filter-dari");
  const sampaiEl = document.getElementById("kas-filter-sampai");

  if (dariEl) dariEl.value = state.kasFilterDari || "";
  if (sampaiEl) sampaiEl.value = state.kasFilterSampai || "";

  const kasTgl = document.getElementById("kas-tanggal");
  if (kasTgl) kasTgl.value = getTodayLocalISO();

  updateLocationModeButtons();
  renderInlineQris();
  renderKas();
  renderJumat();
  renderPengumuman();
  updateSuperadminDisplayControls();

  if (isSuperadmin()) {
    renderLoginLogsPanel();
  }

  applyBackgroundStyles();
  applyJamaahDisplayMode();
  fetchPrayerTimes();
  syncOnlineData();
}


// =========================================================================
// AUTENTIKASI, PERAN & PENGATURAN TAMPILAN JAMAAH
// =========================================================================
function detectDeviceSummary() {
  const ua = navigator.userAgent || "";
  const isAndroid = /Android/i.test(ua);
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  const isTablet = /iPad|Tablet/i.test(ua) || (isAndroid && !/Mobile/i.test(ua));
  const isMobileByData = navigator.userAgentData?.mobile;

  let deviceType = "Laptop / PC";
  if (isMobileByData === true || isAndroid || /iPhone|iPod|Mobile|Opera Mini|IEMobile/i.test(ua)) {
    deviceType = "HP / Mobile";
  } else if (isTablet) {
    deviceType = "Tablet";
  }

  let osLabel = "Perangkat Lain";
  if (isAndroid) osLabel = "Android";
  else if (isIOS) osLabel = "iOS";
  else if (/Windows/i.test(ua)) osLabel = "Windows";
  else if (/Mac OS X|Macintosh/i.test(ua)) osLabel = "macOS";
  else if (/CrOS/i.test(ua)) osLabel = "ChromeOS";
  else if (/Linux/i.test(ua) && !/X11; Linux x86_64/i.test(ua)) osLabel = "Linux";

  return {
    deviceType,
    deviceInfo: `${osLabel} • ${window.innerWidth || 0}x${window.innerHeight || 0}`
  };
}

async function fetchApproxIpLocation() {
  try {
    const res = await fetch("https://ipwho.is/");
    const data = await res.json();
    if (data && data.success) {
      const loc = [data.city, data.region, data.country].filter(Boolean).join(", ");
      return {
        ipAddress: data.ip || "-",
        locationLabel: loc || "Lokasi tidak diketahui"
      };
    }
  } catch {
    // Abaikan jika gagal mengambil lokasi IP
  }
  return {
    ipAddress: "-",
    locationLabel: "Lokasi tidak diketahui"
  };
}

async function recordLoginAudit(username, role) {
  const device = detectDeviceSummary();
  const geo = await fetchApproxIpLocation();

  const logEntry = {
    username,
    role,
    device_type: device.deviceType,
    device_info: device.deviceInfo,
    ip_address: geo.ipAddress,
    location_label: geo.locationLabel,
    logged_in_at: new Date().toISOString()
  };

  if (!isCloudReady()) return;

  try {
    await supabaseClient.from("login_logs").insert([logEntry]);
  } catch (err) {
    console.warn("Gagal mencatat log login:", err);
  }
}

async function loadLoginLogsOnline(limit = 50) {
  if (!isCloudReady()) return [];

  try {
    const { data, error } = await supabaseClient
      .from("login_logs")
      .select("*")
      .order("logged_in_at", { ascending: false })
      .limit(limit);

    if (error) {
      console.warn("Gagal mengambil riwayat login:", error.message);
      return [];
    }

    return Array.isArray(data) ? data : [];
  } catch (err) {
    console.warn("Gagal memuat riwayat login:", err);
    return [];
  }
}

async function deleteLoginLog(id) {
  if (!isSuperadmin()) return false;
  if (!confirm("Hapus riwayat login ini?")) return false;

  if (isCloudReady()) {
    const { error } = await supabaseClient
      .from("login_logs")
      .delete()
      .eq("id", id);

    if (error) {
      alert("Gagal menghapus riwayat login: " + error.message);
      return false;
    }
  }

  return true;
}

async function clearAllLoginLogs() {
  if (!isSuperadmin()) return false;
  if (!confirm("Yakin hapus SEMUA riwayat login?")) return false;

  if (isCloudReady()) {
    const { error } = await supabaseClient
      .from("login_logs")
      .delete()
      .not("id", "is", null);

    if (error) {
      alert("Gagal menghapus semua riwayat login: " + error.message);
      return false;
    }
  }

  return true;
}

function formatLoginTimestamp(isoStr) {
  if (!isoStr) return "-";
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return String(isoStr);
  return d.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

async function renderLoginLogsPanel() {
  const listEl = document.getElementById("login-logs-list");
  if (!listEl) return;

  if (!isSuperadmin()) {
    listEl.innerHTML = "";
    return;
  }

  listEl.innerHTML = `<p class="text-emerald-200/80 py-2">Memuat riwayat login...</p>`;
  const logs = await loadLoginLogsOnline(40);

  if (!logs.length) {
    listEl.innerHTML = `<p class="text-emerald-200/80 py-2">Belum ada riwayat login tersimpan.</p>`;
    return;
  }

  listEl.innerHTML = logs
    .map(
      (log) => `
      <div class="bg-white/95 rounded-lg p-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border border-emerald-200/60">
        <div class="space-y-0.5">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="font-bold text-slate-900">${log.username || "-"}</span>
            <span class="text-[11px] px-2 py-0.5 rounded-full font-semibold bg-emerald-100 text-emerald-800">${log.role || "-"}</span>
            <span class="text-[11px] px-2 py-0.5 rounded-full font-semibold bg-amber-100 text-amber-900">${log.device_type || "Perangkat"}</span>
          </div>
          <p class="text-[11px] text-slate-600">
            📍 ${log.location_label || "-"} • 🌐 IP: ${log.ip_address || "-"} • 💻 ${log.device_info || "-"}
          </p>
          <p class="text-[10px] text-slate-400">🕒 ${formatLoginTimestamp(log.logged_in_at)}</p>
        </div>
        <button type="button" onclick="handleDeleteLoginLog('${log.id}')"
          class="text-xs bg-rose-100 hover:bg-rose-200 text-rose-700 font-semibold px-2.5 py-1 rounded-lg shrink-0 self-start sm:self-center">
          🗑️ Hapus
        </button>
      </div>
    `
    )
    .join("");
}

async function handleDeleteLoginLog(id) {
  const ok = await deleteLoginLog(id);
  if (ok) {
    await renderLoginLogsPanel();
  }
}

async function handleClearAllLoginLogs() {
  const ok = await clearAllLoginLogs();
  if (ok) {
    await renderLoginLogsPanel();
  }
}
//SUPERADMIN
function isSuperadmin() {
  return state.role === "admin" && state.adminUsername === "superadmin";
}

function renderSuperadminPanelSkeleton() {
  const panel = document.getElementById("superadmin-display-panel");
  if (!panel) return;

  const mode = state.jamaahDisplayMode || "normal";
  const statusText =
    mode === "slideshow"
      ? "Mode aktif: Slideshow 5 detik (QRIS → Kas → Jumat → Pengumuman)"
      : "Mode aktif: Normal (Semua bagian tampil sekaligus)";

  panel.innerHTML = `
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-emerald-950/50 border border-emerald-400/30 rounded-xl p-3.5">
      <div>
        <p class="text-xs font-bold uppercase tracking-wider text-amber-300">
          🎛️ Pengaturan Tampilan Jama'ah (Superadmin)
        </p>
        <p id="jamaah-display-status" class="text-xs text-emerald-100 mt-0.5">
          ${statusText}
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" id="btn-jamaah-mode-normal" onclick="setJamaahDisplayMode('normal')"
          class="text-xs px-3 py-1.5 rounded-lg font-bold bg-emerald-400 text-slate-950 shadow transition">
          📄 Tampilan Normal
        </button>
        <button type="button" id="btn-jamaah-mode-slideshow" onclick="setJamaahDisplayMode('slideshow')"
          class="text-xs px-3 py-1.5 rounded-lg font-semibold bg-white/15 hover:bg-white/25 text-white border border-white/20 transition">
          🔁 Slideshow 5 detik
        </button>
      </div>
    </div>

    <div id="superadmin-login-logs-box" class="bg-emerald-950/50 border border-emerald-400/30 rounded-xl p-3.5 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p class="text-xs font-bold uppercase tracking-wider text-amber-300">
            🕵️ Riwayat Login Pengguna
          </p>
          <p class="text-xs text-emerald-100 mt-0.5">
            Menampilkan akun, jenis perangkat (HP/Laptop), IP, dan perkiraan lokasi login
          </p>
        </div>
        <div class="flex items-center gap-2">
          <button type="button" onclick="renderLoginLogsPanel()"
            class="text-xs px-2.5 py-1.5 rounded-lg font-semibold bg-white/15 hover:bg-white/25 text-white border border-white/20 transition">
            🔄 Muat Ulang
          </button>
          <button type="button" onclick="handleClearAllLoginLogs()"
            class="text-xs px-2.5 py-1.5 rounded-lg font-semibold bg-rose-600 hover:bg-rose-700 text-white transition">
            🗑️ Hapus Semua
          </button>
        </div>
      </div>

      <div id="login-logs-list" class="space-y-2 max-h-64 overflow-y-auto pr-1 text-xs text-slate-900">
        <p class="text-emerald-200/80 py-2">Memuat riwayat login...</p>
      </div>
    </div>
  `;
}
