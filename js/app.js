// =========================================================================
// INISIALISASI SAAT HALAMAN DIMUAT
// =========================================================================

document.addEventListener("DOMContentLoaded", async () => {
  const loginMasjidEl = document.getElementById("login-masjid-name");

  if (loginMasjidEl) {
    loginMasjidEl.textContent = state.masjidName;
  }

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