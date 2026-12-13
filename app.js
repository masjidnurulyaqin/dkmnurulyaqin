// =========================================================================
// KONFIGURASI AWAL & STATE APLIKASI
// =========================================================================
const STORAGE_KEY = "dkm_app_state_v2";

const DEFAULT_STATE = {
  role: null, // 'admin' | 'jamaah' | null
  adminUsername: null, // 'yandi' | 'superadmin' | null
  jamaahDisplayMode: "normal", // 'normal' | 'slideshow'
  masjidName: "Masjid Nurul Yaqin PT STEP",
  city: "Bekasi",
  country: "Indonesia",
  locationMode: "gps", // 'gps' | 'city'
  gpsCoords: null, // { lat, lon, label }
  prayerOffsetMin: 0,
  prayerTimings: null,
  kasFilterDari: "",
  kasFilterSampai: "",
  kas: [
    { id: 1, tanggal: "2026-11-20", jenis: "pemasukan", keterangan: "Infak Sholat Jumat", nominal: 3400000 },
    { id: 2, tanggal: "2026-11-18", jenis: "pengeluaran", keterangan: "Pembayaran Listrik & Air", nominal: 850000 },
    { id: 3, tanggal: "2026-11-15", jenis: "pemasukan", keterangan: "Donasi Operasional Jama'ah", nominal: 2100000 }
  ],
  jumat: [
    { id: 1, tanggal: "2026-11-27", khotib: "Ust. Ahmad Fauzi", imam: "Ust. Ahmad Fauzi", muadzin: "Bpk. Ridwan Kamil" },
    { id: 2, tanggal: "2026-12-04", khotib: "Ust. Hasan Basri", imam: "Ust. Hasan Basri", muadzin: "Sdr. Dimas Pratama" }
  ],
  pengumuman: [
    {
      id: 1,
      judul: "Kerja Bakti Persiapan Area Masjid",
      kategori: "Penting",
      tanggal: "2026-11-22",
      isi: "Diharapkan seluruh jama'ah dan pemuda masjid dapat hadir pada hari Ahad pukul 07.30 WIB untuk membersihkan halaman, tempat wudhu, dan selasar masjid."
    },
    {
      id: 2,
      judul: "Kajian Rutin Ba'da Maghrib",
      kategori: "Kajian",
      tanggal: "2026-11-21",
      isi: "Kajian kitab Riyadhus Shalihin bersama Ustadz pembina dilaksanakan setiap Kamis malam ba'da Maghrib di ruang utama masjid. Terbuka untuk umum."
    },
    {
      id: 3,
      judul: "Pendataan Penerima Santunan Sosial",
      kategori: "Sosial",
      tanggal: "2026-11-19",
      isi: "Bagi warga sekitar yang mengetahui keluarga dhuafa atau yatim piatu di lingkungan RW setempat, silakan melapor ke sekretariat DKM."
    }
  ]
};

const QRIS_CONFIG = {
  imageUrl: "Qris DKM.jpg",
  merchantName: "DKM MASJID NURUL YAQIN PT STEP",
  nmid: "NMID: ID1025428114140"
};

let state = loadState();
let todayTimings = null;
let countdownInterval = null;
let jamaahSlideInterval = null;
let jamaahSlideIndex = 0;
let slideshowPengumumanCursor = 0;
let editingJumatId = null;
let editingPengumumanId = null;

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...DEFAULT_STATE, ...JSON.parse(raw) } : structuredClone(DEFAULT_STATE);
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function setElementVisible(el, visible) {
  if (!el) return;
  el.classList.toggle("hidden", !visible);
  el.style.display = visible ? "" : "none";
}

function updateTakmirTickerVisibility() {
  const ticker = document.getElementById("pesan-takmir-ticker");
  if (!ticker) return;
  const isLoggedIn = Boolean(state.role);
  setElementVisible(ticker, isLoggedIn);
}

function getTodayLocalISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatRupiah(num) {
  return "Rp " + Number(num || 0).toLocaleString("id-ID");
}

function formatTanggalIndo(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "short", year: "numeric" });
}

function dedupeById(list) {
  const seen = new Set();
  return (list || []).filter((item) => {
    const key = String(item.id);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function renderInlineQris() {
  const imgEl = document.getElementById("qris-image");
  const merchantEl = document.getElementById("qris-merchant");
  const nmidEl = document.getElementById("qris-nmid");

  if (imgEl && QRIS_CONFIG.imageUrl) {
    imgEl.src = QRIS_CONFIG.imageUrl;
    imgEl.alt = `Kode QRIS Infaq ${state.masjidName || "Masjid"}`;
  }
  if (merchantEl) merchantEl.textContent = QRIS_CONFIG.merchantName;
  if (nmidEl) nmidEl.textContent = QRIS_CONFIG.nmid;
}

// =========================================================================
// KONEKSI SUPABASE ONLINE
// =========================================================================
const SUPABASE_URL = "https://apdauutifcvjoxthxbob.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_wMCJtEYOrCHipDDbCets2w_-sYEdztu";

const supabaseClient =
  window.supabase &&
  SUPABASE_URL.startsWith("https://") &&
  !SUPABASE_URL.includes("YOUR-PROJECT-REF")
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

function isCloudReady() {
  return Boolean(supabaseClient);
}

// Supabase slideshow
async function fetchJamaahDisplayModeFromDB() {
  if (!supabaseClient) return null;

  const { data, error } = await supabaseClient
    .from("app_settings")
    .select("value")
    .eq("key", "jamaah_display_mode")
    .maybeSingle();

  if (error || !data) return null;
  return data.value === "slideshow" ? "slideshow" : "normal";
}

async function saveJamaahDisplayModeToDB(mode) {
  if (!supabaseClient) return;

  const normalizedMode = mode === "slideshow" ? "slideshow" : "normal";
  const { error } = await supabaseClient
    .from("app_settings")
    .upsert(
      {
        key: "jamaah_display_mode",
        value: normalizedMode,
        updated_at: new Date().toISOString()
      },
      { onConflict: "key" }
    );

  if (error) {
    console.warn("Gagal menyimpan mode slideshow ke app_settings:", error.message);
    alert("Gagal menyimpan mode ke Supabase: " + error.message);
  }
}

async function syncOnlineData() {
  if (!isCloudReady()) {
    state.jumat = dedupeById(state.jumat);
    state.pengumuman = dedupeById(state.pengumuman);
    renderKas();
    renderJumat();
    renderPengumuman();
    return;
  }

  try {
    const [kasRes, jumatRes, pengumumanRes] = await Promise.all([
      supabaseClient.from("kas_masjid").select("*").order("tanggal", { ascending: false }).order("id", { ascending: false }),
      supabaseClient.from("jadwal_jumat").select("*").order("tanggal", { ascending: true }),
      supabaseClient.from("pengumuman_takmir").select("*").order("tanggal", { ascending: false }).order("id", { ascending: false })
    ]);

    if (!kasRes.error && Array.isArray(kasRes.data)) {
      state.kas = dedupeById(kasRes.data);
    }
    if (!jumatRes.error && Array.isArray(jumatRes.data)) {
      state.jumat = dedupeById(jumatRes.data);
    }
    if (!pengumumanRes.error && Array.isArray(pengumumanRes.data)) {
      state.pengumuman = dedupeById(pengumumanRes.data);
    }
    const dbMode = await fetchJamaahDisplayModeFromDB();
    if (dbMode && dbMode !== state.jamaahDisplayMode) {
      state.jamaahDisplayMode = dbMode;
      updateSuperadminDisplayControls();
      applyJamaahDisplayMode();
    }

    saveState();
  } catch (err) {
    console.warn("Gagal sinkronisasi Supabase, memakai cache lokal:", err);
  }

  renderKas();
  renderJumat();
  renderPengumuman();
}

// --- OPERASI SUPABASE: KAS MASJID ---
async function addKasOnline(payload) {
  if (!isCloudReady()) {
    state.kas.unshift({ id: Date.now(), ...payload });
    return true;
  }

  const { data, error } = await supabaseClient
    .from("kas_masjid")
    .insert([payload])
    .select()
    .single();

  if (error) {
    alert("Gagal menyimpan transaksi kas ke server: " + error.message);
    return false;
  }

  state.kas.unshift(data);
  return true;
}

// --- OPERASI SUPABASE: JADWAL JUMAT ---
async function addJumatOnline(payload) {
  if (!isCloudReady()) {
    state.jumat.push({ id: Date.now(), ...payload });
    state.jumat = dedupeById(state.jumat).sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)));
    saveState();
    renderJumat();
    return true;
  }

  const { data, error } = await supabaseClient
    .from("jadwal_jumat")
    .insert([payload])
    .select()
    .single();

  if (error) {
    alert("Gagal menyimpan jadwal Jumat ke server: " + error.message);
    return false;
  }

  state.jumat.push(data);
  state.jumat = dedupeById(state.jumat).sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)));
  saveState();
  renderJumat();
  return true;
}

async function updateJumatOnline(id, payload) {
  if (!isCloudReady()) {
    state.jumat = dedupeById(
      state.jumat.map((j) => (String(j.id) === String(id) ? { ...j, ...payload } : j))
    ).sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)));
    saveState();
    renderJumat();
    return true;
  }

  const { data, error } = await supabaseClient
    .from("jadwal_jumat")
    .update(payload)
    .eq("id", id)
    .select()
    .single();

  if (error) {
    alert("Gagal memperbarui jadwal Jumat di server: " + error.message);
    return false;
  }

  const updatedItem = data || { id, ...payload };
  state.jumat = dedupeById(
    state.jumat.map((j) => (String(j.id) === String(id) ? { ...j, ...payload, ...updatedItem } : j))
  ).sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)));
  saveState();
  renderJumat();
  return true;
}

// --- OPERASI SUPABASE: PENGUMUMAN TAKMIR ---
async function addPengumumanOnline(payload) {
  if (!isCloudReady()) {
    state.pengumuman.unshift({ id: Date.now(), ...payload });
    saveState();
    renderPengumuman();
    return true;
  }

  const { data, error } = await supabaseClient
    .from("pengumuman_takmir")
    .insert([payload])
    .select()
    .single();

  if (error) {
    alert("Gagal menerbitkan pengumuman ke server: " + error.message);
    return false;
  }

  state.pengumuman.unshift(data);
  saveState();
  renderPengumuman();
  return true;
}

async function updatePengumumanOnline(id, payload) {
  if (!isCloudReady()) {
    state.pengumuman = dedupeById(
      state.pengumuman.map((p) => (String(p.id) === String(id) ? { ...p, ...payload } : p))
    );
    saveState();
    renderPengumuman();
    return true;
  }

  const { data, error } = await supabaseClient
    .from("pengumuman_takmir")
    .update(payload)
    .eq("id", id)
    .select()
    .single();

  if (error) {
    alert("Gagal memperbarui pengumuman di server: " + error.message);
    return false;
  }

  const updatedItem = data || { id, ...payload };
  state.pengumuman = dedupeById(
    state.pengumuman.map((p) => (String(p.id) === String(id) ? { ...p, ...payload, ...updatedItem } : p))
  );
  saveState();
  renderPengumuman();
  return true;
}

async function deletePengumumanOnline(id) {
  if (isCloudReady()) {
    const { error } = await supabaseClient.from("pengumuman_takmir").delete().eq("id", id);
    if (error) {
      alert("Gagal menghapus pengumuman di server: " + error.message);
      return false;
    }
  }

  state.pengumuman = state.pengumuman.filter((p) => String(p.id) !== String(id));
  saveState();
  renderPengumuman();
  return true;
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

let navbarHideTimeout = null;
let slideshowInteractionBound = false;

function showNavbarTemporarilyInSlideshow() {
  const headerEl = document.getElementById("top-navbar") || document.querySelector("header");
  if (!headerEl) return;

  setElementVisible(headerEl, true);

  if (navbarHideTimeout) {
    clearTimeout(navbarHideTimeout);
  }

  const isSlideshowForJamaah =
    state.role === "jamaah" && (state.jamaahDisplayMode || "normal") === "slideshow";

  if (isSlideshowForJamaah) {
    navbarHideTimeout = setTimeout(() => {
      const stillSlideshow =
        state.role === "jamaah" && (state.jamaahDisplayMode || "normal") === "slideshow";
      if (stillSlideshow && headerEl) {
        setElementVisible(headerEl, false);
      }
    }, 4000);
  }
}

function bindSlideshowTouchNavbar() {
  if (slideshowInteractionBound) return;
  slideshowInteractionBound = true;

  const revealOnTouch = () => {
    const isSlideshowForJamaah =
      state.role === "jamaah" && (state.jamaahDisplayMode || "normal") === "slideshow";
    if (isSlideshowForJamaah) {
      showNavbarTemporarilyInSlideshow();
    }
  };

  document.addEventListener("touchstart", revealOnTouch, { passive: true });
  document.addEventListener("pointerdown", revealOnTouch, { passive: true });
  document.addEventListener("mousemove", revealOnTouch, { passive: true });
}

// JEDA SLIDESHOW
let slideshowResumeTimeout = null;
const SLIDESHOW_PAUSE_MS = 10000;

function pauseJamaahSlideshowTemporarily(ms = SLIDESHOW_PAUSE_MS) {
  stopJamaahSlideshow();
  if (slideshowResumeTimeout) {
    clearTimeout(slideshowResumeTimeout);
    slideshowResumeTimeout = null;
  }

  const appView = document.getElementById("app-view");
  const isAppVisible = appView && !appView.classList.contains("hidden") && appView.style.display !== "none";
  if (state.role === "jamaah" && isAppVisible) {
    slideshowResumeTimeout = setTimeout(() => {
      if (state.role === "jamaah") {
        applyJamaahDisplayMode();
      }
    }, ms);
  }
}

function handleMobileNavClick(event, selector) {
  if (event) event.preventDefault();
  pauseJamaahSlideshowTemporarily();

  const isSlideshowForJamaah =
    state.role === "jamaah" && (state.jamaahDisplayMode || "normal") === "slideshow";

  if (isSlideshowForJamaah) {
    const qrisCard =
      document.getElementById("qris-card-wrapper") ||
      document.getElementById("qris-image")?.closest("div.mt-4.pt-4.border-t");
    const kasSec = document.getElementById("sec-kas");
    const jumatSec = document.getElementById("sec-jumat");
    const kasJumatGrid = kasSec?.parentElement || jumatSec?.parentElement;
    const pengumumanSec = document.getElementById("sec-pengumuman");

    const showQris = selector === "#qris-card-wrapper";
    const showKas = selector === "#sec-kas";
    const showJumat = selector === "#sec-jumat";
    const showPengumuman = selector === "#sec-pengumuman";
    const showKasOrJumat = showKas || showJumat;

    setElementVisible(qrisCard, showQris);
    setElementVisible(kasJumatGrid, showKasOrJumat);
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
  if (navbarHideTimeout) {
    clearTimeout(navbarHideTimeout);
    navbarHideTimeout = null;
  }

  const headerEl = document.getElementById("top-navbar") || document.querySelector("header");
  setElementVisible(headerEl, true);
}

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

// Urutan Slideshow
function getJamaahSlideQueue() {
  const queue = [
    { type: "qris" },
    { type: "kas" },
    { type: "jumat" }
  ];

  if (Array.isArray(state.pengumuman) && state.pengumuman.length > 0) {
    state.pengumuman.forEach((item, idx) => {
      const hasImage = Boolean(item?.gambar_url);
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
  const showImageOnly = part === "image" && Boolean(item.gambar_url);

  listEl.innerHTML = `
    <article class="border-2 border-emerald-200 rounded-2xl p-5 sm:p-8 bg-emerald-50/40 shadow-sm space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-xs sm:text-sm font-bold px-3 py-1 rounded-full bg-emerald-700 text-white">
          ${item.kategori || "Info"}
        </span>
        <span class="text-xs sm:text-sm text-slate-500 font-medium">
          ${formatTanggalIndo(item.tanggal)} (${idx + 1}/${state.pengumuman.length})
        </span>
      </div>
      ${
        showImageOnly
          ? `
            ${judulText ? `<h3 class="font-extrabold text-slate-900 text-xl sm:text-2xl leading-snug">${judulText}</h3>` : ""}
            <img src="${item.gambar_url}" alt="${judulText || "Gambar Pengumuman"}" class="w-full max-h-[70vh] object-contain rounded-xl border border-emerald-200 bg-white" />
          `
          : `
            ${judulText ? `<h3 class="font-extrabold text-slate-900 text-xl sm:text-2xl leading-snug">${judulText}</h3>` : ""}
            ${isiText ? `<p class="text-sm sm:text-base text-slate-700 leading-relaxed whitespace-pre-line">${isiText}</p>` : ""}
          `
      }
    </article>
  `;
}

function renderActiveJamaahSlide() {
  const qrisCard =
    document.getElementById("qris-card-wrapper") ||
    document.getElementById("qris-image")?.closest("div.mt-4.pt-4.border-t");
  const kasSec = document.getElementById("sec-kas");
  const jumatSec = document.getElementById("sec-jumat");
  const kasJumatGrid = kasSec?.parentElement || jumatSec?.parentElement;
  const pengumumanSec = document.getElementById("sec-pengumuman");

  const queue = getJamaahSlideQueue();
  const currentSlide = queue[jamaahSlideIndex % queue.length];
  const activeType = currentSlide.type;

  const showKasOrJumat = activeType === "kas" || activeType === "jumat";
  const showPengumuman = activeType === "pengumuman";

  setElementVisible(qrisCard, activeType === "qris");
  setElementVisible(kasJumatGrid, showKasOrJumat);
  setElementVisible(kasSec, activeType === "kas");
  setElementVisible(jumatSec, activeType === "jumat");
  setElementVisible(pengumumanSec, showPengumuman);

  if (showPengumuman) {
    renderPengumumanSlideByIndex(currentSlide.pengumumanIndex, currentSlide.part);
  } else {
    setPengumumanFullLayout(false);
    renderPengumuman();
  }
}

function applyJamaahDisplayMode() {
  stopJamaahSlideshow();
  bindSlideshowTouchNavbar();

  const qrisCard =
    document.getElementById("qris-card-wrapper") ||
    document.getElementById("qris-image")?.closest("div.mt-4.pt-4.border-t");
  const kasSec = document.getElementById("sec-kas");
  const jumatSec = document.getElementById("sec-jumat");
  const kasJumatGrid = kasSec?.parentElement || jumatSec?.parentElement;
  const pengumumanSec = document.getElementById("sec-pengumuman");
  const headerEl = document.getElementById("top-navbar") || document.querySelector("header");

  const isSlideshowForJamaah =
    state.role === "jamaah" && (state.jamaahDisplayMode || "normal") === "slideshow";

  if (!isSlideshowForJamaah) {
    setPengumumanFullLayout(false);
    renderPengumuman();
    [headerEl, qrisCard, kasJumatGrid, kasSec, jumatSec, pengumumanSec].forEach((el) => {
      setElementVisible(el, true);
    });
    return;
  }

  setElementVisible(headerEl, false);

  jamaahSlideIndex = 0;
  renderActiveJamaahSlide();
  jamaahSlideInterval = setInterval(() => {
    const queue = getJamaahSlideQueue();
    jamaahSlideIndex = (jamaahSlideIndex + 1) % queue.length;
    renderActiveJamaahSlide();
  }, 5000);
}

// Otomatis Admin Logout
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
    badge.textContent = isSuperadmin() ? "Superadmin" : isAdmin ? "Admin Takmir" : "Jama'ah";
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
  document.getElementById("header-date").textContent = new Date().toLocaleDateString("id-ID", {
    weekday: "long", day: "numeric", month: "long", year: "numeric"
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

function toggleForm(formId) {
  if (state.role !== "admin") return;
  const form = document.getElementById(formId);
  if (!form) return;

  if (formId === "form-jumat") {
    editingJumatId = null;
    form.reset();
    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.textContent = "Simpan Jadwal Jumat";
  }
  if (formId === "form-pengumuman") {
    editingPengumumanId = null;
    pendingPengumumanFile = null;
    existingPengumumanImageUrl = "";
    removeExistingImageRequested = false;
    setPengumumanImagePreview("");
    setEditDeleteImageButtonVisible(false);
    form.reset();
    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.textContent = "Terbitkan Pengumuman";
  }

  const willShow = form.classList.contains("hidden") || form.style.display === "none";
  setElementVisible(form, willShow);
}

function cancelForm(formId) {
  const form = document.getElementById(formId);
  if (!form) return;

  if (formId === "form-jumat") {
    resetJumatForm(form);
    return;
  }

  if (formId === "form-pengumuman") {
    resetPengumumanForm(form);
    return;
  }

  form.reset();
  if (formId === "form-kas") {
    const kasTgl = document.getElementById("kas-tanggal");
    if (kasTgl) kasTgl.value = getTodayLocalISO();
  }
  setElementVisible(form, false);
}

// =========================================================================
// 1. JADWAL SHOLAT OTOMATIS & HITUNG MUNDUR
// =========================================================================
function applyOffsetToTime(hhmm, offsetMin) {
  const clean = (hhmm || "00:00").split(" ")[0];
  const [h, m] = clean.split(":").map(Number);
  const totalMins = (((h * 60 + m + Number(offsetMin || 0)) % 1440) + 1440) % 1440;
  const nh = String(Math.floor(totalMins / 60)).padStart(2, "0");
  const nm = String(totalMins % 60).padStart(2, "0");
  return `${nh}:${nm}`;
}

function updateLocationModeButtons() {
  const gpsBtn = document.getElementById("btn-mode-gps");
  const cityBtn = document.getElementById("btn-mode-city");
  const isGps = (state.locationMode || "gps") === "gps";

  if (gpsBtn) {
    gpsBtn.classList.toggle("text-amber-300", isGps);
    gpsBtn.classList.toggle("font-bold", isGps);
    gpsBtn.classList.toggle("text-emerald-100", !isGps);
  }

  if (cityBtn) {
    cityBtn.classList.toggle("text-amber-300", !isGps);
    cityBtn.classList.toggle("font-bold", !isGps);
    cityBtn.classList.toggle("text-emerald-100", isGps);
  }
}

async function setLocationMode(mode) {
  if (mode === "city") {
    state.locationMode = "city";
    saveState();
    updateLocationModeButtons();
    await fetchPrayerTimes();
    return;
  }

  state.locationMode = "gps";
  saveState();
  updateLocationModeButtons();
  await fetchPrayerTimes({ forceGpsPrompt: true });
}

async function getLocationNameFromCoords(lat, lon) {
  const fallbackCoordLabel = `GPS (${Number(lat).toFixed(2)}, ${Number(lon).toFixed(2)})`;
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&zoom=14&addressdetails=1`;
    const res = await fetch(url, {
      headers: {
        Accept: "application/json"
      }
    });
    if (!res.ok) return fallbackCoordLabel;

    const data = await res.json();
    const addr = data?.address || {};

    const kec =
      addr.subdistrict ||
      addr.city_district ||
      addr.district ||
      addr.suburb ||
      "";
    const kabKota =
      addr.city ||
      addr.regency ||
      addr.county ||
      addr.municipality ||
      "";

    if (kec && kabKota) return `Kec. ${kec.replace(/^Kec\.?\s*/i, "")}, ${kabKota}`;
    if (kec) return `Kec. ${kec.replace(/^Kec\.?\s*/i, "")}`;
    if (kabKota) return kabKota;

    return fallbackCoordLabel;
  } catch {
    return fallbackCoordLabel;
  }
}


function getCurrentGpsPosition(timeoutMs = 8000, ignoreCache = false) {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new Error("GPS tidak didukung di browser ini."));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude
        });
      },
      (err) => reject(err),
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: ignoreCache ? 0 : 5 * 60 * 1000
      }
    );
  });
}

async function refreshGpsLocation() {
  state.locationMode = "gps";
  saveState();
  updateLocationModeButtons();

  const btn = document.getElementById("btn-refresh-gps");
  const labelEl = btn?.querySelector("span:last-child");
  const originalLabel = labelEl ? labelEl.textContent : "Perbarui GPS";

  if (btn) btn.disabled = true;
  if (labelEl) labelEl.textContent = "Memuat...";

  try {
    await fetchPrayerTimes({ forceGpsPrompt: true, ignoreCache: true });
  } finally {
    if (btn) btn.disabled = false;
    if (labelEl) labelEl.textContent = originalLabel;
  }
}

async function fetchPrayerTimes(options = {}) {
  const { forceGpsPrompt = false, ignoreCache = false } = options;
  const cityLabelEl = document.getElementById("sholat-city-label");
  const fallback = {
    Imsak: "03:58",
    Fajr: "04:08",
    Sunrise: "05:25",
    Dhuhr: "11:45",
    Asr: "15:08",
    Maghrib: "17:55",
    Isha: "19:08"
  };

  const isGpsMode = (state.locationMode || "gps") === "gps";

  if (cityLabelEl) {
    cityLabelEl.textContent =
      isGpsMode && state.gpsCoords?.label
        ? state.gpsCoords.label
        : `${state.city}, ${state.country}`;
  }

  if (!todayTimings) {
    todayTimings = state.prayerTimings || fallback;
  }

  renderPrayerCards();
  startCountdown();

  try {
    let apiUrl = `https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(state.city)}&country=${encodeURIComponent(state.country)}&method=20`;
    let activeLabel = `${state.city}, ${state.country}`;

    if (isGpsMode) {
      try {
        const coords = await getCurrentGpsPosition(8000, ignoreCache);
        const areaLabel = await getLocationNameFromCoords(coords.lat, coords.lon);
        const label = areaLabel || `GPS (${coords.lat.toFixed(2)}, ${coords.lon.toFixed(2)})`;
        state.gpsCoords = { lat: coords.lat, lon: coords.lon, label };
        activeLabel = label;
        apiUrl = `https://api.aladhan.com/v1/timings?latitude=${encodeURIComponent(coords.lat)}&longitude=${encodeURIComponent(coords.lon)}&method=20`;
      } catch {
        if (forceGpsPrompt) {
          alert("Akses lokasi GPS gagal atau belum diizinkan. Kembali memakai Kota Acuan.");
          state.locationMode = "city";
          saveState();
          updateLocationModeButtons();
        } else if (state.gpsCoords?.lat && state.gpsCoords?.lon) {
          activeLabel =
            state.gpsCoords.label ||
            `GPS (${Number(state.gpsCoords.lat).toFixed(2)}, ${Number(state.gpsCoords.lon).toFixed(2)})`;
          apiUrl = `https://api.aladhan.com/v1/timings?latitude=${encodeURIComponent(state.gpsCoords.lat)}&longitude=${encodeURIComponent(state.gpsCoords.lon)}&method=20`;
        }
      }
    }

    if (cityLabelEl) {
      cityLabelEl.textContent = activeLabel;
    }

    const res = await fetch(apiUrl);
    const data = await res.json();
    if (data?.data?.timings) {
      todayTimings = data.data.timings;
      state.prayerTimings = data.data.timings;
      saveState();
      renderPrayerCards();
      startCountdown();
    }
  } catch {
    // Tetap gunakan jadwal yang sudah dirender sebelumnya
  }
}

function renderPrayerCards() {
  const list = [
    { key: "Imsak", label: "IMSAK" },
    { key: "Fajr", label: "SUBUH" },
    { key: "Sunrise", label: "SYURUQ" },
    { key: "Dhuhr", label: "DZUHUR" },
    { key: "Asr", label: "ASHAR" },
    { key: "Maghrib", label: "MAGHRIB" },
    { key: "Isha", label: "ISYA" }
  ];

  const container = document.getElementById("prayer-cards");
  if (!container) return;

  container.className = "grid grid-cols-7 gap-0.5 sm:gap-2";
  container.innerHTML = list
    .map((p) => {
      const timeStr = applyOffsetToTime(todayTimings[p.key], state.prayerOffsetMin);
      return `
        <div id="card-${p.key}" class="bg-emerald-950/45 border border-emerald-300/20 rounded-md sm:rounded-xl px-0.5 py-1.5 sm:px-2 sm:py-2 text-center transition min-w-0">
          <div class="prayer-label text-[7px] sm:text-[10px] font-bold tracking-tighter sm:tracking-wider text-emerald-200 truncate">${p.label}</div>
          <div class="text-[10px] sm:text-base font-extrabold mt-0.5 font-mono tracking-tighter sm:tracking-normal leading-none sm:leading-tight text-white">${timeStr}</div>
        </div>
      `;
    })
    .join("");
}

function startCountdown() {
  if (countdownInterval) clearInterval(countdownInterval);

  const prayers = [
    { key: "Fajr", name: "Subuh" },
    { key: "Dhuhr", name: "Dzuhur" },
    { key: "Asr", name: "Ashar" },
    { key: "Maghrib", name: "Maghrib" },
    { key: "Isha", name: "Isya" }
  ];

  const tick = () => {
    if (!todayTimings) return;
    const now = new Date();
    const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

    let targetPrayer = null;
    let targetSec = null;

    for (const p of prayers) {
      const [h, m] = applyOffsetToTime(todayTimings[p.key], state.prayerOffsetMin).split(":").map(Number);
      const pSec = h * 3600 + m * 60;
      if (pSec > nowSec) {
        targetPrayer = p;
        targetSec = pSec;
        break;
      }
    }

    if (!targetPrayer) {
      targetPrayer = prayers[0];
      const [h, m] = applyOffsetToTime(todayTimings.Fajr, state.prayerOffsetMin).split(":").map(Number);
      targetSec = h * 3600 + m * 60 + 86400;
    }

    document.querySelectorAll("#prayer-cards > div").forEach((el) => el.classList.remove("prayer-active"));
    const activeCard = document.getElementById(`card-${targetPrayer.key}`);
    if (activeCard) activeCard.classList.add("prayer-active");

    const diff = Math.max(0, targetSec - nowSec);
    const hh = String(Math.floor(diff / 3600)).padStart(2, "0");
    const mm = String(Math.floor((diff % 3600) / 60)).padStart(2, "0");
    const ss = String(diff % 60).padStart(2, "0");

    document.getElementById("next-prayer-name").textContent = targetPrayer.name;
    document.getElementById("countdown-timer").textContent = `${hh}:${mm}:${ss}`;
  };

  tick();
  countdownInterval = setInterval(tick, 1000);
}

function savePrayerSettings(e) {
  e.preventDefault();
  if (state.role !== "admin") return;
  state.city = document.getElementById("input-city").value.trim() || "Bekasi";
  state.country = document.getElementById("input-country").value.trim() || "Indonesia";
  state.prayerOffsetMin = Number(document.getElementById("input-offset").value || 0);
  saveState();
  fetchPrayerTimes();
}

// =========================================================================
// 2. INFORMASI KAS MASJID
// =========================================================================
function onKasFilterChange() {
  if (state.role !== "admin") return;

  const dari = document.getElementById("kas-filter-dari")?.value || "";
  const sampai = document.getElementById("kas-filter-sampai")?.value || "";

  if (dari && sampai && dari > sampai) {
    alert("Tanggal 'Dari' tidak boleh lebih besar dari tanggal 'Sampai'.");
    return;
  }

  state.kasFilterDari = dari;
  state.kasFilterSampai = sampai;
  saveState();
  renderKas();
}

function getFilteredKas() {
  const dari = state.kasFilterDari || "";
  const sampai = state.kasFilterSampai || "";

  if (dari && sampai && dari > sampai) {
    return { list: state.kas, dari: "", sampai: "" };
  }

  const list = state.kas.filter((t) => {
    const tgl = String(t.tanggal || "").slice(0, 10);
    if (!tgl) return false;
    if (dari && tgl < dari) return false;
    if (sampai && tgl > sampai) return false;
    return true;
  });

  return { list, dari, sampai };
}

function resetFilterKas() {
  if (state.role !== "admin") return;

  state.kasFilterDari = "";
  state.kasFilterSampai = "";

  const dariEl = document.getElementById("kas-filter-dari");
  const sampaiEl = document.getElementById("kas-filter-sampai");
  if (dariEl) dariEl.value = "";
  if (sampaiEl) sampaiEl.value = "";

  saveState();
  renderKas();
}

function renderKas() {
  const { list: filteredKas, dari, sampai } = getFilteredKas();

  const pemasukan = filteredKas
    .filter((t) => t.jenis === "pemasukan")
    .reduce((acc, t) => acc + Number(t.nominal), 0);
  const pengeluaran = filteredKas
    .filter((t) => t.jenis === "pengeluaran")
    .reduce((acc, t) => acc + Number(t.nominal), 0);
    
    
 
const transaksiSebelum = state.kas.filter((t) => {
  const tgl = String(t.tanggal || "").slice(0, 10);
  return dari && tgl < dari;
});

const pemasukanAwal = transaksiSebelum
  .filter((t) => t.jenis === "pemasukan")
  .reduce((acc, t) => acc + Number(t.nominal), 0);

const pengeluaranAwal = transaksiSebelum
  .filter((t) => t.jenis === "pengeluaran")
  .reduce((acc, t) => acc + Number(t.nominal), 0);

const saldoAwal = pemasukanAwal - pengeluaranAwal;
let tanggalSaldoAwal = "";

if (dari) {
  const tanggal = new Date(dari + "T00:00:00");
  tanggal.setDate(tanggal.getDate() - 1);

  const tahun = tanggal.getFullYear();
  const bulan = String(tanggal.getMonth() + 1).padStart(2, "0");
  const hari = String(tanggal.getDate()).padStart(2, "0");

  tanggalSaldoAwal = `${tahun}-${bulan}-${hari}`;
}

const saldoAkhir = saldoAwal + pemasukan - pengeluaran;



document.getElementById("kas-saldo-awal").textContent = formatRupiah(saldoAwal);
document.getElementById("kas-saldo-awal-tanggal").textContent =
  tanggalSaldoAwal
    ? "Per " + formatTanggalIndo(tanggalSaldoAwal)
    : "";
document.getElementById("kas-saldo").textContent = formatRupiah(saldoAkhir);
document.getElementById("kas-pemasukan").textContent = formatRupiah(pemasukan);
document.getElementById("kas-pengeluaran").textContent = formatRupiah(pengeluaran);

  const listEl = document.getElementById("kas-list");
  if (!filteredKas.length) {
    const emptyMsg =
      dari || sampai
        ? "Tidak ada transaksi kas pada rentang tanggal yang dipilih."
        : "Belum ada transaksi kas.";
    listEl.innerHTML = `<li class="py-4 text-center text-sm text-slate-400">${emptyMsg}</li>`;
    return;
  }

  const isAdmin = state.role === "admin";
  listEl.innerHTML = filteredKas
    .map((t) => {
      const isIn = t.jenis === "pemasukan";
      return `
        <li class="py-2.5 flex items-center justify-between gap-2 text-sm">
          <div>
            <p class="font-semibold text-slate-800">${t.keterangan}</p>
            <p class="text-xs text-slate-400">${t.tanggal}</p>
          </div>
          <div class="flex items-center gap-2">
            <span class="font-bold whitespace-nowrap ${isIn ? "text-emerald-600" : "text-rose-600"}">
              ${isIn ? "+" : "-"} ${formatRupiah(t.nominal)}
            </span>
            ${isAdmin ? `<button type="button" onclick="deleteKas('${t.id}')" class="text-xs bg-rose-100 hover:bg-rose-200 text-rose-700 font-semibold px-2 py-1 rounded-lg shrink-0">🗑️ Hapus</button>` : ""}
          </div>
        </li>
      `;
    })
    .join("");
}
// DOWNLOAD KAS PDF
function downloadKasPDF() {
  const { list: filteredKas, dari, sampai } = getFilteredKas();

  // 1. Hitung saldo awal sebelum tanggal mulai
  const transaksiSebelum = state.kas.filter((t) => {
    const tgl = String(t.tanggal || "").slice(0, 10);
    return dari && tgl < dari;
  });

  const pemasukanAwal = transaksiSebelum
    .filter((t) => t.jenis === "pemasukan")
    .reduce((a, t) => a + Number(t.nominal), 0);

  const pengeluaranAwal = transaksiSebelum
    .filter((t) => t.jenis === "pengeluaran")
    .reduce((a, t) => a + Number(t.nominal), 0);

  const saldoAwal = pemasukanAwal - pengeluaranAwal;
  // Tentukan tanggal sebelum periode filter
let tanggalSaldoAwal = "";

if (dari) {
  const tanggal = new Date(dari + "T00:00:00");
  tanggal.setDate(tanggal.getDate() - 1);

  const tahun = tanggal.getFullYear();
  const bulan = String(tanggal.getMonth() + 1).padStart(2, "0");
  const hari = String(tanggal.getDate()).padStart(2, "0");

  tanggalSaldoAwal = `${tahun}-${bulan}-${hari}`;
}

  // 2. Hitung transaksi dalam periode
  const pemasukan = filteredKas
    .filter((t) => t.jenis === "pemasukan")
    .reduce((a, t) => a + Number(t.nominal), 0);

  const pengeluaran = filteredKas
    .filter((t) => t.jenis === "pengeluaran")
    .reduce((a, t) => a + Number(t.nominal), 0);

  const saldoAkhir = saldoAwal + pemasukan - pengeluaran;

  // 3. Hitung total keseluruhan
  const totalPemasukan = state.kas
    .filter((t) => t.jenis === "pemasukan")
    .reduce((a, t) => a + Number(t.nominal), 0);

  const totalPengeluaran = state.kas
    .filter((t) => t.jenis === "pengeluaran")
    .reduce((a, t) => a + Number(t.nominal), 0);

  const periodeLabel =
    dari || sampai
      ? `${dari ? formatTanggalIndo(dari) : "Awal"} s/d ${sampai ? formatTanggalIndo(sampai) : "Akhir"}`
      : "Semua Periode";

  // 4. Susun daftar transaksi
  const rows = filteredKas
    .map((t) => `
      <tr style="border-bottom:1px solid #eee">
        <td style="padding:8px">${formatTanggalIndo(t.tanggal)}</td>
        <td style="padding:8px">${t.keterangan}</td>
        <td style="padding:8px;text-align:right;color:${t.jenis === "pemasukan" ? "green" : "red"}">
          ${t.jenis === "pemasukan" ? "+" : "-"} ${formatRupiah(t.nominal)}
        </td>
      </tr>
    `)
    .join("");

  // 5. Tanggal cetak
  document.getElementById("laporanKasTanggal").textContent =
    "Periode: " + periodeLabel +
    " • Dicetak: " +
    new Date().toLocaleDateString("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    });

  // 6. Isi laporan
  document.getElementById("laporanKasIsi").innerHTML = `
    <p><b>Periode Laporan:</b> ${periodeLabel}</p>

    <br>

    <p>
  <b>Saldo Awal:</b> ${formatRupiah(saldoAwal)}
  ${tanggalSaldoAwal
    ? `<br><span style="font-size:12px;color:#64748b">
        Per ${formatTanggalIndo(tanggalSaldoAwal)}
      </span>`
    : ""}
</p>
    <br>

    <table style="width:100%;border-collapse:collapse;font-size:13px">
      <tr style="background:#f1f5f9">
        <th style="padding:8px;text-align:left">Tanggal</th>
        <th style="padding:8px;text-align:left">Keterangan</th>
        <th style="padding:8px;text-align:right">Nominal</th>
      </tr>
      ${rows || '<tr><td colspan="3" style="padding:10px;text-align:center">Tidak ada transaksi pada rentang tanggal ini</td></tr>'}
    </table>

    <br>

    <p><b>Pemasukan Periode:</b> ${formatRupiah(pemasukan)}</p>
    <p><b>Pengeluaran Periode:</b> ${formatRupiah(pengeluaran)}</p>

    <p style="font-size:18px;margin:12px 0">
      <b>Saldo Akhir: ${formatRupiah(saldoAkhir)}</b>
    </p>

  

    <br><br>

    <p>Mengetahui, Ketua Takmir Masjid Nurul Yaqin</p>
    <br><br><br>
    <p>___________________</p>
  `;

  setElementVisible(
    document.getElementById("laporanKasBox"),
    true
  );
}
/*
function downloadKasPDF() {
  const { list: filteredKas, dari, sampai } = getFilteredKas();

  const pemasukan = filteredKas
    .filter((t) => t.jenis === "pemasukan")
    .reduce((a, t) => a + Number(t.nominal), 0);
  const pengeluaran = filteredKas
    .filter((t) => t.jenis === "pengeluaran")
    .reduce((a, t) => a + Number(t.nominal), 0);
  const saldo = pemasukan - pengeluaran;

  const periodeLabel =
    dari || sampai
      ? `${dari ? formatTanggalIndo(dari) : "Awal"} s/d ${sampai ? formatTanggalIndo(sampai) : "Akhir"}`
      : "Semua Periode";

  const rows = filteredKas
    .map(
      (t) => `
    <tr style="border-bottom:1px solid #eee">
      <td style="padding:8px">${formatTanggalIndo(t.tanggal)}</td>
      <td style="padding:8px">${t.keterangan}</td>
      <td style="padding:8px;text-align:right;color:${t.jenis === "pemasukan" ? "green" : "red"}">${t.jenis === "pemasukan" ? "+" : "-"} ${formatRupiah(t.nominal)}</td>
    </tr>
  `
    )
    .join("");

  document.getElementById("laporanKasTanggal").textContent =
    "Periode: " +
    periodeLabel +
    " • Dicetak: " +
    new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  document.getElementById("laporanKasIsi").innerHTML = `
    <p><b>Periode Laporan:</b> ${periodeLabel}</p>
    <p><b>Total Pemasukan:</b> ${formatRupiah(pemasukan)}</p>
    <p><b>Total Pengeluaran:</b> ${formatRupiah(pengeluaran)}</p>
    <p style="font-size:18px;margin:10px 0"><b>Saldo Periode Ini: ${formatRupiah(saldo)}</b></p>
    <table style="width:100%;border-collapse:collapse;font-size:13px">
      <tr style="background:#f1f5f9"><th style="padding:8px;text-align:left">Tanggal</th><th style="padding:8px;text-align:left">Keterangan</th><th style="padding:8px;text-align:right">Nominal</th></tr>
      ${rows || '<tr><td colspan="3" style="padding:10px;text-align:center">Tidak ada transaksi pada rentang tanggal ini</td></tr>'}
    </table>
    <br><br><p>Mengetahui, Ketua Takmir Masjid Nurul Yaqin</p><br><br><br><p>___________________</p>
  `;
 setElementVisible(
  document.getElementById("laporanKasBox"),
  true
);
}
*/
async function addKasTransaction(e) {
  e.preventDefault();
  if (state.role !== "admin") return;

  const jenis = document.getElementById("kas-jenis").value;
  const nominal = Number(document.getElementById("kas-nominal").value);
  const keterangan = document.getElementById("kas-keterangan").value.trim();
  const tanggalInput = document.getElementById("kas-tanggal")?.value || getTodayLocalISO();

  if (!nominal || nominal <= 0 || !keterangan || !tanggalInput) {
    return alert("Lengkapi tanggal, nominal & keterangan!");
  }

  const ok = await addKasOnline({
    tanggal: tanggalInput,
    jenis,
    keterangan,
    nominal
  });

  if (!ok) return;

  state.kas.sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  saveState();
  renderKas();

  e.target.reset();
  const kasTgl = document.getElementById("kas-tanggal");
  if (kasTgl) kasTgl.value = getTodayLocalISO();
  setElementVisible(e.target, false);
}

async function deleteKas(id) {
  if (state.role !== "admin") return;
  if (!confirm("Yakin mau hapus transaksi kas ini? Saldo akan dihitung ulang otomatis.")) return;

  if (isCloudReady()) {
    const { error } = await supabaseClient.from("kas_masjid").delete().eq("id", id);
    if (error) {
      alert("Gagal menghapus transaksi kas di server: " + error.message);
      return;
    }
  }

  state.kas = state.kas.filter((t) => String(t.id) !== String(id));
  saveState();
  renderKas();
}

async function deleteSemuaKas() {
  if (state.role !== "admin") return;
  if (!confirm("Yakin hapus SEMUA riwayat kas? Ini tidak bisa dibatalkan!")) return;

  if (isCloudReady()) {
    const { error } = await supabaseClient.from("kas_masjid").delete().not("id", "is", null);
    if (error) {
      alert("Gagal menghapus semua kas di server: " + error.message);
      return;
    }
  }

  state.kas = [];
  saveState();
  renderKas();
}

function tutupLaporanKas() {
  setElementVisible(
    document.getElementById("laporanKasBox"),
    false
  );
}
// =========================================================================
// 3. JADWAL IMAM & MUADZIN JUMAT
// =========================================================================
function renderJumat() {
  const listEl = document.getElementById("jumat-list");
  if (!listEl) return;

  if (!state.jumat.length) {
    listEl.innerHTML = `<p class="text-sm text-slate-400 py-4 text-center">Belum ada jadwal Jumat.</p>`;
    return;
  }

  const isAdmin = state.role === "admin";
  listEl.innerHTML = state.jumat
    .map(
      (j, idx) => `
      <div class="border ${idx === 0 ? "border-emerald-300 bg-emerald-50/50" : "border-slate-200 bg-slate-50/40"} rounded-xl p-3.5">
        <div class="flex items-start sm:items-center justify-between gap-3 mb-2">
          <span class="text-xs font-bold uppercase tracking-wide ${idx === 0 ? "text-emerald-800" : "text-slate-600"}">
            ${idx === 0 ? "Jumat Terdekat • " : ""}${formatTanggalIndo(j.tanggal)}
          </span>
          ${
            isAdmin
              ? `<div class="flex items-center gap-3 shrink-0 ml-auto">
                   <button type="button" onclick="startEditJumat('${j.id}')" class="text-xs text-amber-700 hover:underline font-medium">Edit</button>
                   <button type="button" onclick="deleteJumat('${j.id}')" class="text-xs text-rose-600 hover:underline font-medium">Hapus</button>
                 </div>`
              : ""
          }
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-xs text-slate-700">
          <div><span class="text-slate-400">Khotib:</span> <strong>${j.khotib}</strong></div>
          <div><span class="text-slate-400">Imam:</span> <strong>${j.imam}</strong></div>
          <div><span class="text-slate-400">Muadzin:</span> <strong>${j.muadzin}</strong></div>
        </div>
      </div>
    `
    )
    .join("");
}

function startEditJumat(id) {
  if (state.role !== "admin") return;

  const item = state.jumat.find((j) => String(j.id) === String(id));
  if (!item) return alert("Data jadwal Jumat tidak ditemukan.");

  editingJumatId = item.id;

  const tglEl = document.getElementById("jumat-tanggal");
  const khotibEl = document.getElementById("jumat-khotib");
  const imamEl = document.getElementById("jumat-imam");
  const muadzinEl = document.getElementById("jumat-muadzin");
  const form = document.getElementById("form-jumat");

  if (!tglEl || !khotibEl || !imamEl || !muadzinEl || !form) {
    return alert("Elemen form jadwal Jumat tidak ditemukan di halaman.");
  }

  tglEl.value = item.tanggal ? String(item.tanggal).slice(0, 10) : "";
  khotibEl.value = item.khotib || "";
  imamEl.value = item.imam || "";
  muadzinEl.value = item.muadzin || "";

  setElementVisible(form, true);

  const submitBtn = form.querySelector('button[type="submit"]');
  if (submitBtn) submitBtn.textContent = "Perbarui Jadwal Jumat";

  form.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function resetJumatForm(form) {
  editingJumatId = null;
  if (form) {
    form.reset();
    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.textContent = "Simpan Jadwal Jumat";
    setElementVisible(form, false);
  }
}

async function addJumatSchedule(e) {
  e.preventDefault();
  if (state.role !== "admin") return;

  const form = e.target;
  const tanggal = document.getElementById("jumat-tanggal").value;
  const khotib = document.getElementById("jumat-khotib").value.trim();
  const imam = document.getElementById("jumat-imam").value.trim();
  const muadzin = document.getElementById("jumat-muadzin").value.trim();

  if (!tanggal || !khotib || !imam || !muadzin) {
    return alert("Lengkapi tanggal, khotib, imam, dan muadzin!");
  }

  const payload = { tanggal, khotib, imam, muadzin };

  if (editingJumatId !== null) {
    const ok = await updateJumatOnline(editingJumatId, payload);
    if (!ok) return;
    resetJumatForm(form);
    return;
  }

  const ok = await addJumatOnline(payload);
  if (!ok) return;
  resetJumatForm(form);
}

async function deleteJumat(id) {
  if (state.role !== "admin") return;
  if (!confirm("Hapus jadwal Jumat ini?")) return;

  if (isCloudReady()) {
    const { error } = await supabaseClient
      .from("jadwal_jumat")
      .delete()
      .eq("id", id);

    if (error) {
      return alert("Gagal menghapus di server: " + error.message);
    }
  }

  state.jumat = state.jumat.filter((j) => String(j.id) !== String(id));
  if (editingJumatId !== null && String(editingJumatId) === String(id)) {
    editingJumatId = null;
  }
  saveState();
  renderJumat();
}

// Upload & Kelola Gambar Pengumuman
const PENGUMUMAN_BUCKET = "pengumuman-gambar";
let pendingPengumumanFile = null;
let existingPengumumanImageUrl = "";
let removeExistingImageRequested = false;

function setEditDeleteImageButtonVisible(visible) {
  const btn = document.getElementById("btn-hapus-gambar-edit");
  if (!btn) return;
  setElementVisible(btn, visible);
}

function removeExistingPengumumanImage() {
  if (editingPengumumanId === null) return;
  pendingPengumumanFile = null;
  existingPengumumanImageUrl = "";
  removeExistingImageRequested = true;

  const input = document.getElementById("pengumuman-gambar");
  if (input) input.value = "";
  setPengumumanImagePreview("");
  setEditDeleteImageButtonVisible(false);
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
    reader.readAsDataURL(file);
  });
}

function setPengumumanImagePreview(src) {
  const wrap = document.getElementById("pengumuman-gambar-preview-wrap");
  const img = document.getElementById("pengumuman-gambar-preview");
  if (!wrap || !img) return;

  if (src) {
    img.src = src;
    wrap.classList.remove("hidden");
  } else {
    img.src = "";
    wrap.classList.add("hidden");
  }
}

async function handlePengumumanImageChange(e) {
  const file = e.target?.files?.[0] || null;
  if (!file) {
    pendingPengumumanFile = null;
    setPengumumanImagePreview(existingPengumumanImageUrl || "");
    return;
  }

  if (!file.type.startsWith("image/")) {
    alert("Pilih file gambar yang valid (JPG, PNG, WEBP, dll).");
    e.target.value = "";
    return;
  }

  if (file.size > 3 * 1024 * 1024) {
    alert("Ukuran gambar maksimal 3 MB.");
    e.target.value = "";
    return;
  }

  pendingPengumumanFile = file;
  try {
    const previewUrl = await readFileAsDataUrl(file);
    setPengumumanImagePreview(previewUrl);
  } catch {
    setPengumumanImagePreview("");
  }
}

function clearPengumumanImageInput() {
  pendingPengumumanFile = null;
  existingPengumumanImageUrl = "";
  const input = document.getElementById("pengumuman-gambar");
  if (input) input.value = "";
  setPengumumanImagePreview("");
}

async function uploadPengumumanImage(file) {
  if (!file) return existingPengumumanImageUrl || "";

  if (isCloudReady()) {
    try {
      const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
      const filePath = `takmir/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

      const { error: uploadErr } = await supabaseClient.storage
        .from(PENGUMUMAN_BUCKET)
        .upload(filePath, file, { cacheControl: "3600", upsert: false });

      if (!uploadErr) {
        const { data: urlData } = supabaseClient.storage
          .from(PENGUMUMAN_BUCKET)
          .getPublicUrl(filePath);
        if (urlData?.publicUrl) return urlData.publicUrl;
      }
    } catch {
      // Fallback ke Data URL bila upload storage gagal
    }
  }

  return await readFileAsDataUrl(file);
}

function extractPengumumanStoragePath(imageUrl) {
  if (!imageUrl || typeof imageUrl !== "string") return "";
  const marker = `/storage/v1/object/public/${PENGUMUMAN_BUCKET}/`;
  const idx = imageUrl.indexOf(marker);
  if (idx === -1) return "";
  return decodeURIComponent(imageUrl.slice(idx + marker.length).split("?")[0]);
}

async function deletePengumumanImageFromStorage(imageUrl) {
  const path = extractPengumumanStoragePath(imageUrl);
  if (!path || !isCloudReady()) return;

  try {
    await supabaseClient.storage.from(PENGUMUMAN_BUCKET).remove([path]);
  } catch {
    // Abaikan jika gagal hapus file lama agar update teks pengumuman tetap berjalan
  }
}

// =========================================================================
// 4. PENGUMUMAN TAKMIR
// =========================================================================
function renderPengumuman() {
  const listEl = document.getElementById("pengumuman-list");
  if (!listEl) return;

  if (!state.pengumuman.length) {
    listEl.innerHTML = `<p class="text-sm text-slate-400 col-span-full py-4 text-center">Belum ada pengumuman takmir.</p>`;
    return;
  }

  const isAdmin = state.role === "admin";
  listEl.innerHTML = state.pengumuman
    .map(
      (p) => `
      <article class="border border-slate-200 rounded-xl p-4 flex flex-col justify-between bg-slate-50/50 hover:border-emerald-300 transition">
        <div>
          ${
            p.gambar_url
              ? `<img src="${p.gambar_url}" alt="${p.judul}" class="w-full h-36 object-cover rounded-lg mb-2.5 border border-slate-200" />`
              : ""
          }
          <div class="flex items-center justify-between gap-2 mb-2">
            <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">${p.kategori}</span>
            <span class="text-xs text-slate-400">${p.tanggal}</span>
          </div>
          <h3 class="font-bold text-slate-900 text-base mb-1.5">${p.judul}</h3>
          <p class="text-xs text-slate-600 line-clamp-3 leading-relaxed">${p.isi}</p>
        </div>
        <div class="flex items-center justify-between pt-3 mt-3 border-t border-slate-200/70 gap-2">
          <button type="button" onclick="openPengumumanModal('${p.id}')"
            class="text-xs font-semibold text-emerald-700 hover:underline">
            Baca Selengkapnya →
          </button>
          ${
            isAdmin
              ? `<div class="flex items-center gap-3 shrink-0 ml-auto">
                   <button type="button" onclick="startEditPengumuman('${p.id}')" class="text-xs text-amber-700 hover:underline font-medium">Edit</button>
                   <button type="button" onclick="deletePengumuman('${p.id}')" class="text-xs text-rose-600 hover:underline font-medium">Hapus</button>
                 </div>`
              : ""
          }
        </div>
      </article>
    `
    )
    .join("");
}

function startEditPengumuman(id) {
  if (state.role !== "admin") return;

  const item = state.pengumuman.find((p) => String(p.id) === String(id));
  if (!item) return alert("Data pengumuman tidak ditemukan.");

  editingPengumumanId = item.id;
  pendingPengumumanFile = null;
  existingPengumumanImageUrl = item.gambar_url || "";
  removeExistingImageRequested = false;

  const judulEl = document.getElementById("pengumuman-judul");
  const kategoriEl = document.getElementById("pengumuman-kategori");
  const isiEl = document.getElementById("pengumuman-isi");
  const gambarInputEl = document.getElementById("pengumuman-gambar");
  const form = document.getElementById("form-pengumuman");

  if (!judulEl || !kategoriEl || !isiEl || !form) {
    return alert("Elemen form pengumuman tidak ditemukan di halaman.");
  }

  if (gambarInputEl) gambarInputEl.value = "";
  setPengumumanImagePreview(existingPengumumanImageUrl);
  setEditDeleteImageButtonVisible(Boolean(existingPengumumanImageUrl));

  judulEl.value = item.judul || "";
  if (kategoriEl && item.kategori) {
    const hasOption = Array.from(kategoriEl.options).some((opt) => opt.value === item.kategori);
    if (!hasOption) {
      const opt = document.createElement("option");
      opt.value = item.kategori;
      opt.textContent = item.kategori;
      kategoriEl.appendChild(opt);
    }
    kategoriEl.value = item.kategori;
  }
  isiEl.value = item.isi || "";

  setElementVisible(form, true);

  const submitBtn = form.querySelector('button[type="submit"]');
  if (submitBtn) submitBtn.textContent = "Perbarui Pengumuman";

  form.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function resetPengumumanForm(form) {
  editingPengumumanId = null;
  pendingPengumumanFile = null;
  existingPengumumanImageUrl = "";
  removeExistingImageRequested = false;
  setPengumumanImagePreview("");
  setEditDeleteImageButtonVisible(false);

  if (form) {
    form.reset();
    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.textContent = "Terbitkan Pengumuman";
    setElementVisible(form, false);
  }
}

async function addPengumuman(e) {
  e.preventDefault();
  if (state.role !== "admin") return;

  const form = e.target;
  const judul = (document.getElementById("pengumuman-judul")?.value || "").trim();
  const kategori = document.getElementById("pengumuman-kategori").value;
  const isi = (document.getElementById("pengumuman-isi")?.value || "").trim();
  const hasImageNow = Boolean(
    pendingPengumumanFile || (!removeExistingImageRequested && existingPengumumanImageUrl)
  );

  if (!judul && !isi && !hasImageNow) {
    return alert("Isi minimal salah satu: judul, isi pengumuman, atau gambar!");
  }

  const previousImageUrl = editingPengumumanId !== null ? (existingPengumumanImageUrl || "") : "";
  let gambarUrl = removeExistingImageRequested ? "" : (existingPengumumanImageUrl || "");

  if (pendingPengumumanFile) {
    try {
      gambarUrl = await uploadPengumumanImage(pendingPengumumanFile);
    } catch (err) {
      return alert(err.message || "Gagal memproses gambar pengumuman.");
    }
  }

  if (editingPengumumanId !== null) {
    const existing = state.pengumuman.find((p) => String(p.id) === String(editingPengumumanId));
    const payload = {
      judul,
      kategori,
      tanggal: existing?.tanggal || getTodayLocalISO(),
      isi,
      gambar_url: gambarUrl || null
    };
    const ok = await updatePengumumanOnline(editingPengumumanId, payload);
    if (!ok) return;

    if (previousImageUrl && previousImageUrl !== gambarUrl) {
      await deletePengumumanImageFromStorage(previousImageUrl);
    }

    resetPengumumanForm(form);
    return;
  }

  const ok = await addPengumumanOnline({
    judul,
    kategori,
    tanggal: getTodayLocalISO(),
    isi,
    gambar_url: gambarUrl || null
  });

  if (!ok) return;
  resetPengumumanForm(form);
}

async function deletePengumuman(id) {
  if (state.role !== "admin") return;
  if (!confirm("Yakin mau hapus pengumuman ini?")) return;

  const targetItem = state.pengumuman.find((p) => String(p.id) === String(id));
  const targetImageUrl = targetItem?.gambar_url || "";

  if (editingPengumumanId !== null && String(editingPengumumanId) === String(id)) {
    editingPengumumanId = null;
  }

  const ok = await deletePengumumanOnline(id);
  if (ok && targetImageUrl) {
    await deletePengumumanImageFromStorage(targetImageUrl);
  }
}

function openPengumumanModal(id) {
  const item = state.pengumuman.find((p) => String(p.id) === String(id));
  if (!item) return;

  const modal = document.getElementById("modal-pengumuman");
  document.getElementById("modal-kategori").textContent = item.kategori;
  document.getElementById("modal-judul").textContent = item.judul;
  document.getElementById("modal-tanggal").textContent = formatTanggalIndo(item.tanggal);
  document.getElementById("modal-isi").textContent = item.isi;

  const modalImg = document.getElementById("modal-gambar");
  if (modalImg) {
    if (item.gambar_url) {
      modalImg.src = item.gambar_url;
      modalImg.alt = item.judul;
      modalImg.classList.remove("hidden");
    } else {
      modalImg.src = "";
      modalImg.classList.add("hidden");
    }
  }

  if (modal) {
    modal.classList.remove("hidden");
    modal.style.display = "flex";
  }
}

function closeModal() {
  const modal = document.getElementById("modal-pengumuman");
  if (modal) {
    setElementVisible(modal, false);
  }
}

// Menambah Fungsi Background
const BG_BUCKET = "pengumuman-gambar";
const pendingBgFiles = { login: null, app: null };
const activeBgUrls = { login: "", app: "" };

function getBgSupabaseClient() {
  if (typeof supabaseClient !== "undefined" && supabaseClient) {
    return supabaseClient;
  }
  return window.supabaseClient || window.sb || null;
}

function canManageBackground() {
  return state.role === "admin";
}

function previewBackgroundFile(target, event) {
  if (!canManageBackground()) return;
  const file = event?.target?.files?.[0];
  if (!file) return;

  pendingBgFiles[target] = file;
  const previewEl = document.getElementById(`preview-bg-${target}`);
  if (previewEl) {
    previewEl.src = URL.createObjectURL(file);
    previewEl.classList.remove("hidden");
  }
}

function applyBackgroundStyles() {
  const loginView = document.getElementById("login-view");
  const appView = document.getElementById("app-view");
  const bodyEl = document.body;

  if (loginView) {
    if (activeBgUrls.login) {
      loginView.style.backgroundImage = `linear-gradient(rgba(6, 78, 59, 0.55), rgba(15, 23, 42, 0.65)), url("${activeBgUrls.login}")`;
      loginView.style.backgroundSize = "cover";
      loginView.style.backgroundPosition = "center";
      loginView.style.backgroundRepeat = "no-repeat";
    } else {
      loginView.style.backgroundImage = "";
      loginView.style.backgroundSize = "";
      loginView.style.backgroundPosition = "";
      loginView.style.backgroundRepeat = "";
    }
  }

  if (activeBgUrls.app) {
    if (bodyEl) {
      bodyEl.style.backgroundImage = `linear-gradient(rgba(241, 245, 249, 0.72), rgba(241, 245, 249, 0.78)), url("${activeBgUrls.app}")`;
      bodyEl.style.backgroundSize = "cover";
      bodyEl.style.backgroundPosition = "center";
      bodyEl.style.backgroundAttachment = "fixed";
      bodyEl.style.backgroundRepeat = "no-repeat";
    }
    if (appView) appView.style.backgroundColor = "transparent";
  } else {
    if (bodyEl) {
      bodyEl.style.backgroundImage = "";
      bodyEl.style.backgroundSize = "";
      bodyEl.style.backgroundPosition = "";
      bodyEl.style.backgroundAttachment = "";
      bodyEl.style.backgroundRepeat = "";
    }
    if (appView) appView.style.backgroundColor = "";
  }

  ["login", "app"].forEach((target) => {
    const previewEl = document.getElementById(`preview-bg-${target}`);
    const statusEl = document.getElementById(`status-bg-${target}`);
    const url = activeBgUrls[target];

    if (previewEl && !pendingBgFiles[target]) {
      if (url) {
        previewEl.src = url;
        previewEl.classList.remove("hidden");
      } else {
        previewEl.src = "";
        previewEl.classList.add("hidden");
      }
    }

    if (statusEl) {
      statusEl.textContent = url ? "Foto Aktif" : "Default";
      statusEl.className = url
        ? "text-[11px] font-semibold text-emerald-700"
        : "text-[11px] text-slate-500";
    }
  });
}

function closeBackgroundPanel() {
  const panel = document.getElementById("background-settings-panel");
  setElementVisible(panel, false);
}

function toggleBackgroundPanel(event) {
  if (event) event.preventDefault();
  if (!canManageBackground()) return;

  const panel = document.getElementById("background-settings-panel");
  if (!panel) return;

  const isHidden = panel.classList.contains("hidden") || panel.style.display === "none";
  if (isHidden) {
    setElementVisible(panel, true);
    applyBackgroundStyles();
    pauseJamaahSlideshowTemporarily();
    panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  } else {
    closeBackgroundPanel();
  }
}

async function loadBackgroundsFromSupabase() {
  const client = getBgSupabaseClient();
  if (!client) return;

  try {
    const { data, error } = await client
      .from("app_settings")
      .select("key, value")
      .in("key", ["login_bg_url", "app_bg_url"]);

    if (error) throw error;

    activeBgUrls.login = "";
    activeBgUrls.app = "";

    (data || []).forEach((row) => {
      if (row.key === "login_bg_url") activeBgUrls.login = row.value || "";
      if (row.key === "app_bg_url") activeBgUrls.app = row.value || "";
    });

    applyBackgroundStyles();
  } catch (err) {
    console.error("Gagal memuat background:", err);
  }
}

async function saveBackgroundToSupabase(target) {
  if (!canManageBackground()) {
    alert("Hanya admin yang dapat mengubah background.");
    return;
  }

  const client = getBgSupabaseClient();
  const file = pendingBgFiles[target];
  if (!file) {
    alert("Silakan pilih file gambar terlebih dahulu.");
    return;
  }
  if (!client) {
    alert("Koneksi Supabase belum siap.");
    return;
  }

  try {
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
    const filePath = `backgrounds/${target}-bg-${Date.now()}.${ext}`;

    const { error: uploadError } = await client.storage
      .from(BG_BUCKET)
      .upload(filePath, file, { upsert: true });

    if (uploadError) throw uploadError;

    const { data: publicData } = client.storage
      .from(BG_BUCKET)
      .getPublicUrl(filePath);

    const publicUrl = publicData?.publicUrl || "";
    const settingKey = target === "login" ? "login_bg_url" : "app_bg_url";

    const { error: dbError } = await client
      .from("app_settings")
      .upsert({ key: settingKey, value: publicUrl }, { onConflict: "key" });

    if (dbError) throw dbError;

    activeBgUrls[target] = publicUrl;
    pendingBgFiles[target] = null;

    const inputEl = document.getElementById(`input-bg-${target}`);
    if (inputEl) inputEl.value = "";

    applyBackgroundStyles();
    alert(`Background halaman ${target === "login" ? "Login" : "Beranda"} berhasil disimpan.`);
  } catch (err) {
    console.error("Gagal menyimpan background:", err);
    alert("Gagal menyimpan background: " + (err?.message || err));
  }
}

async function deleteBackgroundFromSupabase(target) {
  if (!canManageBackground()) {
    alert("Hanya admin yang dapat menghapus background.");
    return;
  }

  const client = getBgSupabaseClient();
  if (!client) return;

  try {
    const settingKey = target === "login" ? "login_bg_url" : "app_bg_url";
    const { error } = await client
      .from("app_settings")
      .upsert({ key: settingKey, value: "" }, { onConflict: "key" });

    if (error) throw error;

    activeBgUrls[target] = "";
    pendingBgFiles[target] = null;

    const inputEl = document.getElementById(`input-bg-${target}`);
    if (inputEl) inputEl.value = "";

    applyBackgroundStyles();
    alert(`Background halaman ${target === "login" ? "Login" : "Beranda"} dikembalikan ke bawaan.`);
  } catch (err) {
    console.error("Gagal menghapus background:", err);
    alert("Gagal menghapus pengaturan background.");
  }
}

// =========================================================================
// INISIALISASI SAAT HALAMAN DIMUAT
// =========================================================================

document.addEventListener("DOMContentLoaded", async () => {
  const loginMasjidEl = document.getElementById("login-masjid-name");
  if (loginMasjidEl) loginMasjidEl.textContent = state.masjidName;

  updateTakmirTickerVisibility();
  await loadBackgroundsFromSupabase();

  if (state.role) {
    showApp();
  } else {
    const loginView = document.getElementById("login-view");
    if (loginView) {
      loginView.classList.remove("hidden");
      loginView.style.display = "flex";
    }
  }
});
