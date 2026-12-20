// =========================================================================
// JADWAL SHOLAT OTOMATIS & HITUNG MUNDUR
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
  const masjidBtn = document.getElementById("btn-mode-masjid");
  const kecamatanBtn = document.getElementById("btn-mode-kecamatan");

  const mode = state.locationMode || "masjid";

  const buttons = [
    { element: masjidBtn, active: mode === "masjid" },
    { element: gpsBtn, active: mode === "gps" },
     { element: kecamatanBtn, active: mode === "kecamatan" },
  ];

  buttons.forEach(({ element, active }) => {
    if (!element) return;

    element.classList.toggle("text-amber-300", active);
    element.classList.toggle("font-bold", active);
    element.classList.toggle("text-emerald-100", !active);
  });
}

async function setLocationMode(mode) {
    const panel = document.getElementById("location-settings-wrapper");

  if (mode !== "kecamatan" && panel) {
    panel.classList.add("hidden");
  }
  if (mode === "masjid") {
    state.locationMode = "masjid";
    saveState();
    updateLocationModeButtons();
    await fetchPrayerTimes();
    return;
  }
  if (mode === "gps") {
    state.locationMode = "gps";
    saveState();
    updateLocationModeButtons();
    await fetchPrayerTimes({ forceGpsPrompt: true });
    return;
  }
 if (mode === "kecamatan") {
  if (panel) {
    panel.classList.remove("hidden");
  }
  state.locationMode = "kecamatan";
  updateLocationModeButtons();
  return;
}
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

const isMasjidMode = (state.locationMode || "masjid") === "masjid";
const isGpsMode = state.locationMode === "gps";
const isKecamatanMode = state.locationMode === "kecamatan";

if (cityLabelEl) {
  cityLabelEl.textContent = isMasjidMode
    ? MASJID_LOCATION.label
    : isGpsMode
    ? (state.gpsCoords?.label || "Mendeteksi lokasi GPS...")
    : isKecamatanMode
    ? (state.kecamatanLabel || "Pilih Kecamatan")
    : MASJID_LOCATION.label;
}

if (!todayTimings) {
todayTimings = state.prayerTimings || fallback;
}

renderPrayerCards();
startCountdown();

try {
let apiUrl = `https://api.aladhan.com/v1/timings?latitude=${encodeURIComponent(MASJID_LOCATION.latitude)}&longitude=${encodeURIComponent(MASJID_LOCATION.longitude)}&method=20`;

let activeLabel = MASJID_LOCATION.label;

if (isKecamatanMode && state.kecamatanCoords) {
  activeLabel = state.kecamatanLabel;

  apiUrl = `https://api.aladhan.com/v1/timings?latitude=${encodeURIComponent(state.kecamatanCoords.lat)}&longitude=${encodeURIComponent(state.kecamatanCoords.lon)}&method=20`;

} else if (isGpsMode) {
  try {
    const coords = await getCurrentGpsPosition(
  forceGpsPrompt ? 8000 : 12000,
  ignoreCache
);

    const areaLabel = await getLocationNameFromCoords(
      coords.lat,
      coords.lon
    );

    const label = areaLabel ||
      `GPS (${coords.lat.toFixed(2)}, ${coords.lon.toFixed(2)})`;

    state.gpsCoords = {
      lat: coords.lat,
      lon: coords.lon,
      label
    };

    activeLabel = label;

    apiUrl = `https://api.aladhan.com/v1/timings?latitude=${encodeURIComponent(coords.lat)}&longitude=${encodeURIComponent(coords.lon)}&method=20`;

  } catch (error) {
    alert("Akses GPS gagal atau belum diizinkan. Lokasi dikembalikan ke Masjid.");

    state.locationMode = "masjid";
    saveState();
    updateLocationModeButtons();

    activeLabel = MASJID_LOCATION.label;

    apiUrl = `https://api.aladhan.com/v1/timings?latitude=${encodeURIComponent(MASJID_LOCATION.latitude)}&longitude=${encodeURIComponent(MASJID_LOCATION.longitude)}&method=20`;
  }

} else if (isMasjidMode) {
  activeLabel = MASJID_LOCATION.label;
}

if (cityLabelEl) {
  cityLabelEl.textContent = activeLabel;
}

const res = await fetch(apiUrl);

if (!res.ok) {
  throw new Error("Gagal mengambil jadwal salat dari server.");
}

const data = await res.json();

if (data?.data?.timings) {
  todayTimings = data.data.timings;
  state.prayerTimings = data.data.timings;

  saveState();
  renderPrayerCards();
  startCountdown();
}

} catch (error) {
console.error("Gagal memuat jadwal salat:", error);
}
}
function renderPrayerCards() {
  if (!todayTimings) return;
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

    document.querySelectorAll("#prayer-cards > div").forEach((el) => {
      el.classList.remove("prayer-active");
    });

    const activeCard = document.getElementById(`card-${targetPrayer.key}`);
    if (activeCard) activeCard.classList.add("prayer-active");

    const diff = Math.max(0, targetSec - nowSec);
    const hh = String(Math.floor(diff / 3600)).padStart(2, "0");
    const mm = String(Math.floor((diff % 3600) / 60)).padStart(2, "0");
    const ss = String(diff % 60).padStart(2, "0");

    const prayerNameEl = document.getElementById("next-prayer-name");
    const countdownEl = document.getElementById("countdown-timer");

if (prayerNameEl) {
  prayerNameEl.textContent = targetPrayer.name;
}

if (countdownEl) {
  countdownEl.textContent = `${hh}:${mm}:${ss}`;
}
  };

  tick();
  countdownInterval = setInterval(tick, 1000);
}

async function savePrayerSettings(e) {
  e.preventDefault();

  if (state.role !== "admin") return;

  state.city =
    document.getElementById("input-city").value.trim() || "Bekasi";

  state.country =
    document.getElementById("input-country").value.trim() || "Indonesia";

  state.prayerOffsetMin =
    Number(document.getElementById("input-offset").value || 0);

  
  saveState();
  updateLocationModeButtons();

  await fetchPrayerTimes();
}
// =========================================================================
// DATA WILAYAH INDONESIA
// =========================================================================

const WILAYAH_API =
  "https://www.emsifa.com/api-wilayah-indonesia/v2";

async function getDaftarProvinsi() {
  try {
    const response = await fetch(
      `${WILAYAH_API}/provinces.json`
    );

    if (!response.ok) {
      throw new Error("Gagal mengambil data provinsi");
    }

    const result = await response.json();

    return result.data || [];
  } catch (error) {
    console.error("Gagal memuat provinsi:", error);
    return [];
  }
}
async function getDaftarKabupaten(provinceId) {
  try {
    const response = await fetch(
      `${WILAYAH_API}/regencies/${provinceId}.json`
    );

    if (!response.ok) {
      throw new Error("Gagal mengambil data kabupaten");
    }

    const result = await response.json();

    return result.data || [];
  } catch (error) {
    console.error("Gagal memuat kabupaten:", error);
    return [];
  }
}
async function getDaftarKecamatan(regencyId) {
  try {
    const response = await fetch(
      `${WILAYAH_API}/districts/${regencyId}.json`
    );

    if (!response.ok) {
      throw new Error("Gagal mengambil data kecamatan");
    }

    const result = await response.json();

    return result.data || [];
  } catch (error) {
    console.error("Gagal memuat kecamatan:", error);
    return [];
  }
}

// =========================================================================
// MEMUAT PILIHAN PROVINSI
// =========================================================================

async function initLocationSelectors() {
  const provinsiEl = document.getElementById("select-provinsi");

  if (!provinsiEl) return;

  provinsiEl.innerHTML =
    '<option value="">Memuat provinsi...</option>';

  const daftarProvinsi = await getDaftarProvinsi();

  provinsiEl.innerHTML =
    '<option value="">Pilih Provinsi</option>';

  daftarProvinsi.forEach((provinsi) => {
    const option = document.createElement("option");

    option.value = provinsi.id;
    option.textContent = provinsi.name;

    provinsiEl.appendChild(option);
  });
}
// =========================================================================
// MEMUAT KABUPATEN BERDASARKAN PROVINSI
// =========================================================================

async function handleProvinceChange() {
  const provinsiEl = document.getElementById("select-provinsi");
  const kabupatenEl = document.getElementById("select-kabupaten");
  const kecamatanEl = document.getElementById("select-kecamatan");

  const provinceId = provinsiEl.value;

  kabupatenEl.innerHTML =
    '<option value="">Memuat kabupaten/kota...</option>';

  kabupatenEl.disabled = true;

  kecamatanEl.innerHTML =
    '<option value="">Pilih Kecamatan</option>';

  kecamatanEl.disabled = true;

  if (!provinceId) {
    kabupatenEl.innerHTML =
      '<option value="">Pilih Kabupaten/Kota</option>';
    return;
  }

  const daftarKabupaten = await getDaftarKabupaten(provinceId);

  kabupatenEl.innerHTML =
    '<option value="">Pilih Kabupaten/Kota</option>';

  daftarKabupaten.forEach((kabupaten) => {
    const option = document.createElement("option");

    option.value = kabupaten.id;
    option.textContent = kabupaten.name;

    kabupatenEl.appendChild(option);
  });

  kabupatenEl.disabled = false;
}
// =========================================================================
// MEMUAT KECAMATAN BERDASARKAN KABUPATEN
// =========================================================================

async function handleKabupatenChange() {
  const kabupatenEl = document.getElementById("select-kabupaten");
  const kecamatanEl = document.getElementById("select-kecamatan");

  const regencyId = kabupatenEl.value;

  kecamatanEl.innerHTML =
    '<option value="">Memuat kecamatan...</option>';

  kecamatanEl.disabled = true;

  if (!regencyId) {
    kecamatanEl.innerHTML =
      '<option value="">Pilih Kecamatan</option>';
    return;
  }

  const daftarKecamatan = await getDaftarKecamatan(regencyId);

  kecamatanEl.innerHTML =
    '<option value="">Pilih Kecamatan</option>';

  daftarKecamatan.forEach((kecamatan) => {
  const option = document.createElement("option");

  option.value = kecamatan.id;
  option.textContent = kecamatan.name;

  option.dataset.latitude = kecamatan.lat;
  option.dataset.longitude = kecamatan.lng;

  kecamatanEl.appendChild(option);
});
  kecamatanEl.disabled = false;
}
// =========================================================================
// MENYIMPAN PILIHAN KECAMATAN
// =========================================================================

function handleKecamatanChange() {
  const provinsiEl = document.getElementById("select-provinsi");
  const kabupatenEl = document.getElementById("select-kabupaten");
  const kecamatanEl = document.getElementById("select-kecamatan");

  const selected = kecamatanEl.options[kecamatanEl.selectedIndex];

  if (!selected || !selected.value) {
    return;
  }

  const latitude = Number(selected.dataset.latitude);
  const longitude = Number(selected.dataset.longitude);

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    alert("Koordinat kecamatan tidak tersedia.");
    return;
  }

  const label = [
    selected.textContent,
    kabupatenEl.options[kabupatenEl.selectedIndex].textContent,
    provinsiEl.options[provinsiEl.selectedIndex].textContent
  ].join(", ");

  state.kecamatanCoords = {
    lat: latitude,
    lon: longitude,
    label: label
  };

  state.kecamatanLabel = label;

  saveState();

  alert("Pilihan kecamatan berhasil disimpan!");
}
// =========================================================================
// SIMPAN LOKASI MANUAL SETIAP PENGGUNA
// =========================================================================

async function savePersonalLocation() {
  if (!state.kecamatanCoords) {
    alert("Silakan pilih Provinsi, Kabupaten/Kota, dan Kecamatan terlebih dahulu.");
    return;
  }

  state.locationMode = "kecamatan";

  saveState();
  updateLocationModeButtons();

  await fetchPrayerTimes();

  const panel = document.getElementById("location-settings-wrapper");

  if (panel) {
    panel.classList.add("hidden");
  }

  alert("Lokasi manual berhasil disimpan dan jadwal salat diperbarui.");
}