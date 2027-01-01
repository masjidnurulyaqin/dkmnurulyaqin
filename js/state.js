// =========================================================================
// KONFIGURASI AWAL & STATE APLIKASI
// =========================================================================

const STORAGE_KEY = "dkm_app_state_v2";

// =========================================================================
// LOKASI TETAP MASJID NURUL YAQIN
// =========================================================================

const MASJID_LOCATION = {
  latitude: -6.3178875,
  longitude: 107.1708282,
  label: "Cikarang Pusat, Kabupaten Bekasi"
};

// =========================================================================
// KONFIGURASI PENCARIAN LOKASI MANUAL (KOORDINAT)
// =========================================================================

const MANUAL_LOCATION = {
  latitude: null,
  longitude: null,
  label: ""
};

const DEFAULT_STATE = {
  role: null,
  adminUsername: null,
  userGreetingName: null,
  jamaahDisplayMode: "normal",
  masjidName: "Masjid Nurul Yaqin PT STEP",
  city: "Bekasi",
  country: "Indonesia",
  locationMode: "masjid", // "masjid" | "gps" | "manual"
  gpsCoords: null,
  manualCoords: null, // { lat, lon, label }
  prayerOffsetMin: 0, // cadangan kompatibilitas lama
  prayerOffsets: {
    Imsak: 0,
    Fajr: 0,
    Sunrise: 0,
    Dhuhr: 0,
    Asr: 0,
    Maghrib: 0,
    Isha: 0
  },
  prayerTimings: null,
  hijriDateText: "",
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

    if (!raw) {
      return structuredClone(DEFAULT_STATE);
    }

    const savedState = JSON.parse(raw);
    let mutated = false;

    // Migrasi lokasi lama satu kali saja
    if (!savedState.locationModeMigrated) {
      if (savedState.locationMode === "gps") {
        savedState.locationMode = "masjid";
      }
      savedState.locationModeMigrated = true;
      mutated = true;
    }

    // Migrasi mode kecamatan lama ke manual koordinat
    if (savedState.locationMode === "kecamatan") {
      savedState.locationMode = savedState.manualCoords ? "manual" : "masjid";
      mutated = true;
    }

    const legacyOffset = Number(savedState.prayerOffsetMin || 0);
    const mergedOffsets = {
      Imsak: savedState.prayerOffsets?.Imsak ?? legacyOffset,
      Fajr: savedState.prayerOffsets?.Fajr ?? legacyOffset,
      Sunrise: savedState.prayerOffsets?.Sunrise ?? legacyOffset,
      Dhuhr: savedState.prayerOffsets?.Dhuhr ?? legacyOffset,
      Asr: savedState.prayerOffsets?.Asr ?? legacyOffset,
      Maghrib: savedState.prayerOffsets?.Maghrib ?? legacyOffset,
      Isha: savedState.prayerOffsets?.Isha ?? legacyOffset
    };

    const merged = {
      ...DEFAULT_STATE,
      ...savedState,
      prayerOffsets: mergedOffsets
    };

    if (mutated) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    }

    return merged;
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
  if (Number.isNaN(d.getTime())) return String(dateStr);

  return d.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric"
  });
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
