// =========================================================================
// JADWAL SHOLAT, JAM REAL-TIME, HIJRIYAH & LOKASI KOORDINAT + PETA
// =========================================================================

let clockInterval = null;
let manualMap = null;
let searchDebounceTimer = null;
let reverseGeocodeTimer = null;
let pickedCoordsState = {
  lat: MASJID_LOCATION.latitude,
  lon: MASJID_LOCATION.longitude,
  label: MASJID_LOCATION.label
};

function getPrayerOffset(key) {
  if (state.prayerOffsets && typeof state.prayerOffsets[key] !== "undefined") {
    return Number(state.prayerOffsets[key] || 0);
  }
  return Number(state.prayerOffsetMin || 0);
}

function applyOffsetToTime(hhmm, offsetMin) {
  const clean = (hhmm || "00:00").split(" ")[0];
  const [h, m] = clean.split(":").map(Number);
  const totalMins = (((h * 60 + m + Number(offsetMin || 0)) % 1440) + 1440) % 1440;
  const nh = String(Math.floor(totalMins / 60)).padStart(2, "0");
  const nm = String(totalMins % 60).padStart(2, "0");
  return `${nh}:${nm}`;
}

// =========================================================================
// JAM REAL-TIME & TANGGAL MASEHI / HIJRIYAH DI HEADER
// =========================================================================

function startHeaderClock() {
  if (clockInterval) clearInterval(clockInterval);

  const update = () => {
    const now = new Date();
    const clockEl = document.getElementById("header-clock");
    const masehiEl = document.getElementById("header-date");
    const hijriEl = document.getElementById("header-hijri-date");

    if (clockEl) {
      clockEl.textContent = now.toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false
      }).replace(/\./g, ":");
    }

    if (masehiEl) {
      masehiEl.textContent = now.toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
      });
    }

    if (hijriEl && state.hijriDateText) {
      hijriEl.textContent = state.hijriDateText;
    }
  };

  update();
  clockInterval = setInterval(update, 1000);
}

// =========================================================================
// PETA INTERAKTIF (LEAFLET) CENTER-PIN + PENCARIAN NOMINATIM
// =========================================================================

function updateCenterPinBadge(lat, lon) {
  const badge = document.getElementById("center-pin-coords-label");
  if (!badge) return;
  badge.textContent = `${Number(lat).toFixed(5)}, ${Number(lon).toFixed(5)}`;
}

function initManualMap(lat, lon) {
  const container = document.getElementById("manual-map-container");
  if (!container || typeof L === "undefined") return;

  const safeLat = Number.isFinite(Number(lat)) ? Number(lat) : MASJID_LOCATION.latitude;
  const safeLon = Number.isFinite(Number(lon)) ? Number(lon) : MASJID_LOCATION.longitude;

  pickedCoordsState.lat = safeLat;
  pickedCoordsState.lon = safeLon;
  updateCenterPinBadge(safeLat, safeLon);

  if (!manualMap) {
  manualMap = L.map(container, {
  zoomControl: false,
  attributionControl: false
}).setView([safeLat, safeLon], 16);

L.control.attribution({
  prefix: '<a href="https://leafletjs.com/" title="A JavaScript library for interactive maps">Leaflet</a>'
}).addTo(manualMap);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap"
    }).addTo(manualMap);

    manualMap.on("move", () => {
      const center = manualMap.getCenter();
      pickedCoordsState.lat = center.lat;
      pickedCoordsState.lon = center.lng;
      updateCenterPinBadge(center.lat, center.lng);
    });

    manualMap.on("moveend", () => {
      const center = manualMap.getCenter();
      pickedCoordsState.lat = center.lat;
      pickedCoordsState.lon = center.lng;
      updateCenterPinBadge(center.lat, center.lng);

      if (reverseGeocodeTimer) clearTimeout(reverseGeocodeTimer);
      reverseGeocodeTimer = setTimeout(async () => {
        const label = await getLocationNameFromCoords(center.lat, center.lng);
        pickedCoordsState.label = label;
        const previewEl = document.getElementById("manual-picked-address");
        if (previewEl) previewEl.textContent = label;
      }, 450);
    });
  } else {
    manualMap.setView([safeLat, safeLon], 16);
  }

  setTimeout(() => {
    manualMap?.invalidateSize();
  }, 180);
}

function zoomManualMap(delta) {
  if (!manualMap) return;
  const nextZoom = Math.min(19, Math.max(4, manualMap.getZoom() + delta));
  manualMap.setZoom(nextZoom);
}

function openManualMapModal() {
  const modal = document.getElementById("manual-map-modal");
  if (!modal) return;

  const seed = state.manualCoords || state.gpsCoords || {
    lat: MASJID_LOCATION.latitude,
    lon: MASJID_LOCATION.longitude,
    label: MASJID_LOCATION.label
  };

  pickedCoordsState = {
    lat: Number(seed.lat),
    lon: Number(seed.lon),
    label: seed.label || MASJID_LOCATION.label
  };

  const previewEl = document.getElementById("manual-picked-address");
  if (previewEl) previewEl.textContent = pickedCoordsState.label;

  const searchInput = document.getElementById("manual-search-input");
  if (searchInput) searchInput.value = "";
  clearSearchResults();

  setElementVisible(modal, true);
  modal.style.display = "flex";
  initManualMap(pickedCoordsState.lat, pickedCoordsState.lon);
}

function closeManualMapModal() {
  const modal = document.getElementById("manual-map-modal");
  if (!modal) return;
  clearSearchResults();
  setElementVisible(modal, false);
}

function clearSearchResults() {
  const resultsEl = document.getElementById("manual-search-results");
  if (!resultsEl) return;
  resultsEl.innerHTML = "";
  resultsEl.classList.add("hidden");
}

function handleManualSearchInput(event) {
  const query = String(event?.target?.value || "").trim();
  if (searchDebounceTimer) clearTimeout(searchDebounceTimer);

  if (query.length < 3) {
    clearSearchResults();
    return;
  }

  searchDebounceTimer = setTimeout(() => {
    searchLocationNominatim(query);
  }, 400);
}

async function searchLocationNominatim(query) {
  const resultsEl = document.getElementById("manual-search-results");
  if (!resultsEl) return;

  resultsEl.classList.remove("hidden");
  resultsEl.innerHTML = `<div class="px-3 py-2 text-xs text-slate-500">Mencari lokasi...</div>`;

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=id&q=${encodeURIComponent(query)}`;
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error("Gagal mencari lokasi");

    const items = await res.json();
    if (!Array.isArray(items) || !items.length) {
      resultsEl.innerHTML = `<div class="px-3 py-2 text-xs text-slate-500">Lokasi tidak ditemukan.</div>`;
      return;
    }

    resultsEl.innerHTML = items
      .map((item) => {
        const title = String(item.display_name || "").split(",").slice(0, 3).join(", ");
        const sub = String(item.display_name || "");
        return `
          <button type="button"
            onclick="selectSearchResult(${Number(item.lat)}, ${Number(item.lon)}, '${String(title).replace(/'/g, "\\'")}')"
            class="w-full text-left px-3 py-2 hover:bg-emerald-50 border-b last:border-b-0 border-slate-100 transition">
            <div class="text-xs font-bold text-slate-900 truncate">${title}</div>
            <div class="text-[10px] text-slate-500 truncate">${sub}</div>
          </button>
        `;
      })
      .join("");
  } catch {
    resultsEl.innerHTML = `<div class="px-3 py-2 text-xs text-rose-600">Gagal memuat hasil pencarian.</div>`;
  }
}

function selectSearchResult(lat, lon, label) {
  pickedCoordsState = { lat: Number(lat), lon: Number(lon), label };
  const previewEl = document.getElementById("manual-picked-address");
  if (previewEl) previewEl.textContent = label;
  updateCenterPinBadge(lat, lon);
  clearSearchResults();

  if (manualMap) {
    manualMap.setView([Number(lat), Number(lon)], 16);
  }
}

// =========================================================================
// MODE LOKASI: GPS OTOMATIS & MANUAL KOORDINAT (PETA CENTER-PIN)
// =========================================================================

function updateLocationModeButtons() {
  const gpsBtn = document.getElementById("btn-mode-gps");
  const manualBtn = document.getElementById("btn-mode-manual");
  const mode = state.locationMode || "gps";

  [
    { el: gpsBtn, active: mode === "gps" },
    { el: manualBtn, active: mode === "manual" }
  ].forEach(({ el, active }) => {
    if (!el) return;
    el.classList.toggle("text-amber-300", active);
    el.classList.toggle("font-bold", active);
    el.classList.toggle("text-emerald-100", !active);
  });
}

async function setLocationMode(mode) {
  if (mode === "manual") {
    openManualMapModal();
    return;
  }

  closeManualMapModal();
  state.locationMode = "gps";
  saveState();
  updateLocationModeButtons();
  await fetchPrayerTimes({ forceGpsPrompt: true });
}

async function saveManualCoords(e) {
  if (e) e.preventDefault();

  const center = manualMap ? manualMap.getCenter() : { lat: pickedCoordsState.lat, lon: pickedCoordsState.lon };
  const lat = Number(center.lat);
  const lon = Number(center.lng ?? center.lon);

  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return alert("Latitude tidak valid.");
  }
  if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
    return alert("Longitude tidak valid.");
  }

  const label = pickedCoordsState.label || await getLocationNameFromCoords(lat, lon);

  state.manualCoords = { lat, lon, label };
  state.locationMode = "manual";
  saveState();
  updateLocationModeButtons();
  closeManualMapModal();

  await fetchPrayerTimes();
}

async function fillManualCoordsFromGps() {
  try {
    const coords = await getCurrentGpsPosition(8000, true);
    const areaLabel = await getLocationNameFromCoords(coords.lat, coords.lon);

    pickedCoordsState = {
      lat: coords.lat,
      lon: coords.lon,
      label: areaLabel || `GPS (${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)})`
    };

    const previewEl = document.getElementById("manual-picked-address");
    if (previewEl) previewEl.textContent = pickedCoordsState.label;
    updateCenterPinBadge(coords.lat, coords.lon);

    if (manualMap) {
      manualMap.setView([coords.lat, coords.lon], 16);
    }
  } catch {
    alert("Gagal mengambil titik GPS saat ini. Pastikan izin lokasi aktif.");
  }
}

async function getLocationNameFromCoords(lat, lon) {
  const fallbackCoordLabel = `(${Number(lat).toFixed(4)}, ${Number(lon).toFixed(4)})`;

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&zoom=14&addressdetails=1`;
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    if (!res.ok) return fallbackCoordLabel;

    const data = await res.json();
    const addr = data?.address || {};
    const kec = addr.subdistrict || addr.city_district || addr.district || addr.suburb || "";
    const kabKota = addr.city || addr.regency || addr.county || addr.municipality || "";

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
      (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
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
  const originalLabel = labelEl ? labelEl.textContent : "Refresh";

  if (btn) btn.disabled = true;
  if (labelEl) labelEl.textContent = "Memuat...";

  try {
    await fetchPrayerTimes({ forceGpsPrompt: true, ignoreCache: true });
  } finally {
    if (btn) btn.disabled = false;
    if (labelEl) labelEl.textContent = originalLabel;
  }
}

// =========================================================================
// AMBIL JADWAL SHOLAT & TANGGAL HIJRIYAH DARI ALADHAN
// =========================================================================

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

  if (!todayTimings) {
    todayTimings = state.prayerTimings || fallback;
  }

  renderPrayerCards();
  startCountdown();
  startHeaderClock();

  try {
    let targetLat = MASJID_LOCATION.latitude;
    let targetLon = MASJID_LOCATION.longitude;
    let activeLabel = MASJID_LOCATION.label;

    const mode = state.locationMode || "gps";

    if (mode === "manual" && state.manualCoords) {
      targetLat = state.manualCoords.lat;
      targetLon = state.manualCoords.lon;
      activeLabel = state.manualCoords.label || `${targetLat.toFixed(4)}, ${targetLon.toFixed(4)}`;
    } else if (mode === "gps") {
      try {
        const coords = await getCurrentGpsPosition(forceGpsPrompt ? 8000 : 12000, ignoreCache);
        const areaLabel = await getLocationNameFromCoords(coords.lat, coords.lon);
        targetLat = coords.lat;
        targetLon = coords.lon;
        activeLabel = areaLabel || `GPS (${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)})`;
        state.gpsCoords = { lat: coords.lat, lon: coords.lon, label: activeLabel };
      } catch {
        if (state.manualCoords) {
          targetLat = state.manualCoords.lat;
          targetLon = state.manualCoords.lon;
          activeLabel = state.manualCoords.label || MASJID_LOCATION.label;
        }
      }
    }

    if (cityLabelEl) cityLabelEl.textContent = activeLabel;

    const apiUrl = `https://api.aladhan.com/v1/timings?latitude=${encodeURIComponent(targetLat)}&longitude=${encodeURIComponent(targetLon)}&method=20`;
    const res = await fetch(apiUrl);
    if (!res.ok) throw new Error("Gagal mengambil jadwal salat dari server.");

    const data = await res.json();

    if (data?.data?.timings) {
      todayTimings = data.data.timings;
      state.prayerTimings = data.data.timings;
    }

    if (data?.data?.date?.hijri) {
      const h = data.data.date.hijri;
      state.hijriDateText = `${h.day} ${h.month?.en || ""} ${h.year} H`;
      const hijriEl = document.getElementById("header-hijri-date");
      if (hijriEl) hijriEl.textContent = state.hijriDateText;
    }

    saveState();
    renderPrayerCards();
    startCountdown();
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

  container.innerHTML = list
    .map((p) => {
      const timeStr = applyOffsetToTime(todayTimings[p.key], getPrayerOffset(p.key));
      return `
        <div id="card-${p.key}" class="prayer-card bg-emerald-950/45 border border-emerald-300/20 rounded-md sm:rounded-xl px-1 py-1.5 sm:px-3 sm:py-2 text-center transition min-w-0">
          <div class="prayer-label text-[7px] sm:text-xs font-bold tracking-tight sm:tracking-wider text-emerald-200 truncate">${p.label}</div>
          <div class="prayer-time text-[10px] sm:text-lg font-extrabold mt-0.5 font-mono leading-tight text-white">${timeStr}</div>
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
      const [h, m] = applyOffsetToTime(todayTimings[p.key], getPrayerOffset(p.key)).split(":").map(Number);
      const pSec = h * 3600 + m * 60;
      if (pSec > nowSec) {
        targetPrayer = p;
        targetSec = pSec;
        break;
      }
    }

    if (!targetPrayer) {
      targetPrayer = prayers[0];
      const [h, m] = applyOffsetToTime(todayTimings.Fajr, getPrayerOffset("Fajr")).split(":").map(Number);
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

    if (prayerNameEl) prayerNameEl.textContent = targetPrayer.name;
    if (countdownEl) countdownEl.textContent = `${hh}:${mm}:${ss}`;
  };

  tick();
  countdownInterval = setInterval(tick, 1000);
}

// =========================================================================
// KOREKSI MENIT PER WAKTU (KHUSUS ADMIN)
// =========================================================================

async function savePrayerSettings(e) {
  e.preventDefault();
  if (state.role !== "admin") return;

  state.prayerOffsets = {
    Imsak: Number(document.getElementById("offset-Imsak")?.value || 0),
    Fajr: Number(document.getElementById("offset-Fajr")?.value || 0),
    Sunrise: Number(document.getElementById("offset-Sunrise")?.value || 0),
    Dhuhr: Number(document.getElementById("offset-Dhuhr")?.value || 0),
    Asr: Number(document.getElementById("offset-Asr")?.value || 0),
    Maghrib: Number(document.getElementById("offset-Maghrib")?.value || 0),
    Isha: Number(document.getElementById("offset-Isha")?.value || 0)
  };

  saveState();
  renderPrayerCards();
  startCountdown();
  alert("Koreksi menit per waktu sholat berhasil disimpan.");
}

async function initLocationSelectors() {
  return;
}
