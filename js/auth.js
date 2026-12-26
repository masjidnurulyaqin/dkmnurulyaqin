function normalizePhone(input) {
  let digits = String(input || "").replace(/\D/g, "");
  if (digits.startsWith("0")) {
    digits = "62" + digits.slice(1);
  }
  return digits;
}

function isPhoneNumberInput(value) {
  const clean = String(value || "").trim();
  return /^(\+62|62|0)[0-9\s-]{8,15}$/.test(clean);
}

async function resolveLoginEmail(identifier) {
  const clean = String(identifier || "").trim();
  if (!clean) {
    throw new Error("Silakan masukkan email, no. HP, atau username.");
  }

  // Jika input berupa email
  if (clean.includes("@")) return clean;

  // Jika input berupa nomor HP
  if (isPhoneNumberInput(clean)) {
    return `${normalizePhone(clean)}@hp.dkm.local`;
  }

  // Jika input berupa username
  const { data, error } = await supabaseClient.rpc("get_email_by_username", {
    p_username: clean.toLowerCase()
  });

  if (error || !data) {
    throw new Error("Username tidak ditemukan.");
  }
  return data;
}

function switchLoginTab(tab) {
  const jamaahTab = document.getElementById("tab-jamaah");
  const adminTab = document.getElementById("tab-admin");
  const jamaahPanel = document.getElementById("jamaah-login-panel");
  const registerPanel = document.getElementById("jamaah-register-panel");
  const resetPanel = document.getElementById("jamaah-reset-panel");
  const adminPanel = document.getElementById("admin-login-panel");

  const isJamaah = tab === "jamaah";

  if (jamaahTab) {
    jamaahTab.className = isJamaah
      ? "py-2.5 text-sm font-semibold rounded-lg bg-emerald-700 text-white shadow transition"
      : "py-2.5 text-sm font-semibold rounded-lg text-slate-600 hover:text-slate-900 transition";
  }

  if (adminTab) {
    adminTab.className = !isJamaah
      ? "py-2.5 text-sm font-semibold rounded-lg bg-slate-900 text-white shadow transition"
      : "py-2.5 text-sm font-semibold rounded-lg text-slate-600 hover:text-slate-900 transition";
  }

  setElementVisible(jamaahPanel, isJamaah);
  setElementVisible(registerPanel, false);
  setElementVisible(resetPanel, false);
  setElementVisible(adminPanel, !isJamaah);

  resetPasswordVisibility();
}

function escapeAuthHtml(value) {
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

function escapeJsAttr(value) {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/"/g, "&quot;");
}

// =========================================================================
// TAMPILKAN FORM LOGIN DAN PENDAFTARAN JAMAAH
// =========================================================================

function showJamaahRegister() {
  const loginPanel = document.getElementById("jamaah-login-panel");
  const registerPanel = document.getElementById("jamaah-register-panel");

  if (loginPanel) {
    loginPanel.classList.add("hidden");
    loginPanel.style.display = "none";
  }

  if (registerPanel) {
    registerPanel.classList.remove("hidden");
    registerPanel.style.display = "block";
  }

  resetPasswordVisibility();
}

function showJamaahLogin() {
  const loginPanel = document.getElementById("jamaah-login-panel");
  const registerPanel = document.getElementById("jamaah-register-panel");

  if (registerPanel) {
    registerPanel.classList.add("hidden");
    registerPanel.style.display = "none";
  }

  if (loginPanel) {
    loginPanel.classList.remove("hidden");
    loginPanel.style.display = "block";
  }

  resetPasswordVisibility();
}

// =========================================================================
// TAMPILKAN HALAMAN LOGIN JAMAAH
// =========================================================================

function showJamaahLoginView() {
  const loginView = document.getElementById("login-view");
  const appView = document.getElementById("app-view");

  if (loginView) {
    loginView.classList.remove("hidden");
    loginView.style.display = "flex";
  }

  if (appView) {
    appView.classList.add("hidden");
    appView.style.display = "none";
  }

  showJamaahLogin();
}

// =========================================================================
// PENDAFTARAN AKUN JAMAAH MELALUI SUPABASE
// =========================================================================

async function handleJamaahRegister(e) {
  e.preventDefault();

  const form = e.currentTarget || document.getElementById("jamaah-register-panel");
  const submitBtn = form?.querySelector('button[type="submit"]');
  const nama = document.getElementById("register-nama").value.trim();
  const username = document.getElementById("register-username").value.trim().toLowerCase();
  const contact = document.getElementById("register-email").value.trim();
  const password = document.getElementById("register-password").value;
  const errEl = document.getElementById("jamaah-register-error");

  if (!isCloudReady()) {
    alert("Koneksi Supabase belum tersedia.");
    return;
  }

  if (errEl) {
    errEl.classList.add("hidden");
    errEl.textContent = "";
  }

  if (!/^[a-z0-9_.-]{3,24}$/.test(username)) {
    if (errEl) {
      errEl.textContent = "Username 3–24 karakter, hanya huruf kecil, angka, titik, atau underscore.";
      errEl.classList.remove("hidden");
    }
    return;
  }

  const isPhone = isPhoneNumberInput(contact);
  const isEmail = contact.includes("@");

  if (!isPhone && !isEmail) {
    if (errEl) {
      errEl.textContent = "Masukkan email yang valid atau nomor HP (misal 08123456789).";
      errEl.classList.remove("hidden");
    }
    return;
  }

  const phoneClean = isPhone ? normalizePhone(contact) : "";
  const authEmail = isPhone ? `${phoneClean}@hp.dkm.local` : contact.toLowerCase();

  try {
    if (submitBtn) submitBtn.disabled = true;

    const { error } = await supabaseClient.auth.signUp({
      email: authEmail,
      password: password,
      options: {
        data: {
          nama: nama,
          full_name: nama,
          display_name: nama,
          username: username,
          no_hp: phoneClean
        }
      }
    });

    if (error) throw error;

    alert(
      isPhone
        ? "Pendaftaran berhasil! Anda sekarang bisa login menggunakan username atau nomor HP tersebut."
        : "Pendaftaran berhasil dikirim. Silakan periksa email Anda untuk konfirmasi akun (atau langsung login jika konfirmasi email dimatikan)."
    );

    form?.reset();
    showJamaahLogin();
  } catch (error) {
    if (errEl) {
      errEl.textContent = formatRegisterErrorMessage(error);
      errEl.classList.remove("hidden");
    }
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
}

// =========================================================================
// LOGIN JAMAAH & ADMIN MELALUI SUPABASE
// =========================================================================

async function handleJamaahLogin(e) {
  e.preventDefault();

  const identifier = document.getElementById("jamaah-email").value.trim();
  const password = document.getElementById("jamaah-password").value;
  const errEl = document.getElementById("jamaah-login-error");

  if (errEl) {
    errEl.classList.add("hidden");
    errEl.textContent = "";
  }

  if (!isCloudReady()) {
    if (errEl) {
      errEl.textContent = "Koneksi Supabase belum tersedia.";
      errEl.classList.remove("hidden");
    }
    return;
  }

  try {
    const loginEmail = await resolveLoginEmail(identifier);

    const { data, error } = await supabaseClient.auth.signInWithPassword({
      email: loginEmail,
      password
    });
    if (error) throw error;

    const { data: profile, error: profileError } = await supabaseClient
      .from("profiles")
      .select("nama, role")
      .eq("id", data.user.id)
      .maybeSingle();
    if (profileError) throw profileError;

    if (!profile) {
      await supabaseClient.auth.signOut();
      throw new Error("Profil akun belum terdaftar di tabel profiles.");
    }

    state.role = "jamaah";
    state.adminUsername = null;

    const actorLabel = profile.nama || data.user.email || identifier;
    await recordLoginAudit(actorLabel, profile.role || "jamaah");

    const greetingName = profile?.nama || profile?.username || data.user.email || "";
    state.userGreetingName = greetingName;
    updateUserGreeting(greetingName);

    saveState();
    showApp();
  } catch (error) {
    if (errEl) {
      errEl.textContent = error.message || "Login jama'ah gagal.";
      errEl.classList.remove("hidden");
    }
  }
}

async function handleAdminLogin(e) {
  e.preventDefault();

  const identifier = document.getElementById("admin-username").value.trim();
  const password = document.getElementById("admin-password").value;
  const errEl = document.getElementById("login-error");

  if (errEl) {
    errEl.classList.add("hidden");
    errEl.textContent = "";
  }

  if (!isCloudReady()) {
    if (errEl) {
      errEl.textContent = "Koneksi Supabase belum tersedia.";
      errEl.classList.remove("hidden");
    }
    return;
  }

  try {
    const loginEmail = await resolveLoginEmail(identifier);

    const { data, error } = await supabaseClient.auth.signInWithPassword({
      email: loginEmail,
      password
    });
    if (error) throw error;

    const { data: profile, error: profileError } = await supabaseClient
      .from("profiles")
      .select("nama, role")
      .eq("id", data.user.id)
      .maybeSingle();
    if (profileError) throw profileError;

    if (!profile) {
      await supabaseClient.auth.signOut();
      throw new Error("Profil akun admin belum terdaftar di tabel profiles.");
    }

    if (profile.role !== "admin" && profile.role !== "superadmin") {
      await supabaseClient.auth.signOut();
      throw new Error("Akun ini tidak memiliki akses admin.");
    }

    state.role = "admin";
    state.adminUsername =
      profile.role === "superadmin"
        ? "superadmin"
        : (profile.nama || data.user.email);

    await recordLoginAudit(data.user.email, profile.role);

    const greetingName = profile?.nama || profile?.username || data.user.email || "";
    state.userGreetingName = greetingName;
    updateUserGreeting(greetingName);

    saveState();
    showApp();
  } catch (error) {
    if (errEl) {
      errEl.textContent = error.message || "Login admin gagal.";
      errEl.classList.remove("hidden");
    }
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
      state.userGreetingName = null;
      updateUserGreeting(null);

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

async function logout() {
  stopAdminAutoLogout();
  stopJamaahSlideshow();

  if (isCloudReady()) {
    try {
      await supabaseClient.auth.signOut();
    } catch {
      // Abaikan error jaringan saat signOut
    }
  }

  state.role = null;
  state.adminUsername = null;
  state.userGreetingName = null;
  updateUserGreeting(null);
  saveState();

  if (countdownInterval) clearInterval(countdownInterval);

  const loginView = document.getElementById("login-view");
  const appView = document.getElementById("app-view");
  const superadminPanel = document.getElementById("superadmin-display-panel");
  const logoutBtn = document.getElementById("btn-logout");
  const badge = document.getElementById("role-badge");

  if (superadminPanel) {
    superadminPanel.innerHTML = "";
    setElementVisible(superadminPanel, false);
  }

  if (typeof closeSuperadminUserModal === "function") {
    closeSuperadminUserModal();
  }

  if (appView) {
    setElementVisible(appView, true);
    appView.classList.remove("hidden");
    appView.style.display = "flex";
  }

  if (loginView) {
    setElementVisible(loginView, false);
  }

  if (logoutBtn) {
    setElementVisible(logoutBtn, false);
  }

  const loginBtn = document.getElementById("btn-login-jamaah");
  if (loginBtn) {
    setElementVisible(loginBtn, true);
  }

  if (badge) {
    badge.textContent = "Pengunjung";
    badge.className =
      "text-xs px-2.5 py-0.5 rounded-full font-semibold bg-slate-500 text-white";
  }

  updateTakmirTickerVisibility();

  if (slideshowResumeTimeout) {
    clearTimeout(slideshowResumeTimeout);
    slideshowResumeTimeout = null;
  }

  applyBackgroundStyles();
  closeBackgroundPanel();

  renderKas();
  applyJamaahDisplayMode();
  resetPasswordVisibility();
  updateTakmirTickerVisibility();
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

  const logoutBtn = document.getElementById("btn-logout");
  if (logoutBtn) {
    setElementVisible(logoutBtn, Boolean(state.role));
  }

  const loginBtn = document.getElementById("btn-login-jamaah");
  if (loginBtn) {
    setElementVisible(loginBtn, !state.role);
  }

  const badge = document.getElementById("role-badge");
  if (badge) {
    badge.textContent = !state.role
      ? "Pengunjung"
      : isSuperadmin()
      ? "Superadmin"
      : isAdmin
      ? "Admin Takmir"
      : "Jama'ah";

    badge.className = !state.role
      ? "text-xs px-2.5 py-0.5 rounded-full font-semibold bg-slate-500 text-white"
      : isAdmin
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
  if (typeof syncSuperadminUserPanel === "function") {
    syncSuperadminUserPanel();
  }

  applyBackgroundStyles();
  applyJamaahDisplayMode();
  fetchPrayerTimes();
  syncOnlineData();
  updateUserGreeting(state.role ? state.userGreetingName : null);
  updateTakmirTickerVisibility();
}

// =========================================================================
// AUDIT / RIWAYAT LOGIN (JAMAAH, ADMIN, SUPERADMIN)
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
    const { error } = await supabaseClient.from("login_logs").insert([logEntry]);
    if (error) {
      console.warn("Gagal mencatat log login ke Supabase:", error.message);
    }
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
            <span class="font-bold text-slate-900">${escapeAuthHtml(log.username || "-")}</span>
            <span class="text-[11px] px-2 py-0.5 rounded-full font-semibold bg-emerald-100 text-emerald-800">${escapeAuthHtml(log.role || "-")}</span>
            <span class="text-[11px] px-2 py-0.5 rounded-full font-semibold bg-amber-100 text-amber-900">${escapeAuthHtml(log.device_type || "Perangkat")}</span>
          </div>
          <p class="text-[11px] text-slate-600">
            📍 ${escapeAuthHtml(log.location_label || "-")} • 🌐 IP: ${escapeAuthHtml(log.ip_address || "-")} • 💻 ${escapeAuthHtml(log.device_info || "-")}
          </p>
          <p class="text-[10px] text-slate-400">🕒 ${escapeAuthHtml(formatLoginTimestamp(log.logged_in_at))}</p>
        </div>
        <button type="button" onclick="handleDeleteLoginLog('${escapeJsAttr(log.id)}')"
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

// =========================================================================
// SUPERADMIN PANEL & KELOLA USER (MODAL OVERLAY + EDGE FUNCTION)
// =========================================================================

function isSuperadmin() {
  return state.role === "admin" && state.adminUsername === "superadmin";
}

function isSuperadminRole() {
  return typeof isSuperadmin === "function" && isSuperadmin();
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


// =========================================================================
// PEMULIHAN PASSWORD JAMAAH
// =========================================================================

async function resetJamaahPassword() {
  const identifier = document.getElementById("jamaah-email").value.trim();

  if (!identifier) {
    alert("Silakan masukkan email, username, atau nomor HP yang digunakan saat mendaftar.");
    return;
  }

  if (!isCloudReady()) {
    alert("Koneksi Supabase belum tersedia.");
    return;
  }

  try {
    const email = await resolveLoginEmail(identifier);

    // 👇 Letakkan pengecekan di sini
    if (email && email.toLowerCase().endsWith("@hp.dkm.local")) {
      alert(
        "Akun yang terdaftar menggunakan nomor HP tidak dapat menerima email reset sandi. " +
        "Silakan hubungi Admin DKM Masjid Nurul Yaqin untuk reset kata sandi."
      );
      return;
    }

    const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + window.location.pathname
    });
    if (error) throw error;

    alert(
      "Jika akun terdaftar, tautan pemulihan password akan dikirim ke email Anda."
    );
  } catch (error) {
    alert("Gagal mengirim tautan pemulihan: " + error.message);
  }
}


// =========================================================================
// SIMPAN PASSWORD BARU JAMAAH
// =========================================================================

async function handleJamaahNewPassword(e) {
  e.preventDefault();

  const password = document.getElementById("new-jamaah-password").value;
  const errEl = document.getElementById("jamaah-reset-error");

  if (errEl) {
    errEl.classList.add("hidden");
    errEl.textContent = "";
  }

  if (!isCloudReady()) {
    alert("Koneksi Supabase belum tersedia.");
    return;
  }

  try {
    const { error } = await supabaseClient.auth.updateUser({
      password: password
    });

    if (error) {
      throw error;
    }

    alert("Password berhasil diperbarui. Silakan login menggunakan password baru.");

    await supabaseClient.auth.signOut();

    state.role = null;
    state.adminUsername = null;
    saveState();

    document.getElementById("jamaah-reset-panel").reset();

    showJamaahLoginView();
  } catch (error) {
    if (errEl) {
      errEl.textContent = error.message;
      errEl.classList.remove("hidden");
    }
  }
}

// =========================================================================
// TAMPILKAN / SEMBUNYIKAN PASSWORD (TOMBOL MATA)
// =========================================================================

function resetPasswordVisibility() {
  document.querySelectorAll("[data-toggle-password]").forEach((btn) => {
    const input = document.getElementById(btn.dataset.togglePassword);
    if (input) input.type = "password";
    btn.setAttribute("aria-pressed", "false");
    btn.setAttribute("aria-label", "Tampilkan password");
    btn.querySelector("[data-eye-open]")?.classList.remove("hidden");
    btn.querySelector("[data-eye-closed]")?.classList.add("hidden");
  });
}

document.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-toggle-password]");
  if (!btn) return;

  const input = document.getElementById(btn.dataset.togglePassword);
  if (!input) return;

  const show = input.type === "password";
  input.type = show ? "text" : "password";
  btn.setAttribute("aria-pressed", String(show));
  btn.setAttribute("aria-label", show ? "Sembunyikan password" : "Tampilkan password");
  btn.querySelector("[data-eye-open]")?.classList.toggle("hidden", show);
  btn.querySelector("[data-eye-closed]")?.classList.toggle("hidden", !show);
});

function updateUserGreeting(nama) {
  const greetingEl = document.getElementById("user-greeting");
  const nameEl = document.getElementById("user-greeting-name");
  if (!greetingEl || !nameEl) return;

  if (nama && String(nama).trim()) {
    nameEl.textContent = String(nama).trim();
    greetingEl.classList.remove("hidden");
  } else {
    nameEl.textContent = "";
    greetingEl.classList.add("hidden");
  }
}

function formatRegisterErrorMessage(error) {
  const rawMessage = String(error?.message || "").trim();

  if (/user already registered/i.test(rawMessage)) {
    return "Email atau nomor HP sudah terdaftar. Silakan gunakan email/nomor HP lain atau masuk ke akun Anda.";
  }

  if (/database error saving new user/i.test(rawMessage)) {
    return "Username atau nomor HP kemungkinan sudah terdaftar. Silakan coba username lain.";
  }

  return rawMessage || "Pendaftaran gagal.";
}
