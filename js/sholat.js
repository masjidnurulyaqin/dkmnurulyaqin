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
  const cityBtn = document.getElementById("btn-mode-city");
  const masjidBtn = document.getElementById("btn-mode-masjid");

  const mode = state.locationMode || "masjid";

  const buttons = [
    { element: masjidBtn, active: mode === "masjid" },
    { element: gpsBtn, active: mode === "gps" },
    { element: cityBtn, active: mode === "city" }
  ];

  buttons.forEach(({ element, active }) => {
    if (!element) return;

    element.classList.toggle("text-amber-300", active);
    element.classList.toggle("font-bold", active);
    element.classList.toggle("text-emerald-100", !active);
  });
}

async function setLocationMode(mode) {
  if (mode === "masjid") {
    state.locationMode = "masjid";
    saveState();
    updateLocationModeButtons();
    await fetchPrayerTimes();
    return;
  }

  if (mode === "city") {
    state.locationMode = "city";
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

  
if (cityLabelEl) {
  cityLabelEl.textContent = isMasjidMode
    ? MASJID_LOCATION.label
    : isGpsMode && state.gpsCoords?.label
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

    if (isMasjidMode) {
  activeLabel = MASJID_LOCATION.label;

  apiUrl = `https://api.aladhan.com/v1/timings?latitude=${encodeURIComponent(MASJID_LOCATION.latitude)}&longitude=${encodeURIComponent(MASJID_LOCATION.longitude)}&method=20`;

} else if (isGpsMode) {
  try {
        const coords = await getCurrentGpsPosition(8000, ignoreCache);
        const areaLabel = await getLocationNameFromCoords(coords.lat, coords.lon);
        const label = areaLabel || `GPS (${coords.lat.toFixed(2)}, ${coords.lon.toFixed(2)})`;

        state.gpsCoords = {
          lat: coords.lat,
          lon: coords.lon,
          label
        };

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

    document.querySelectorAll("#prayer-cards > div").forEach((el) => {
      el.classList.remove("prayer-active");
    });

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