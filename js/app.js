// =========================================================================
// INISIALISASI SAAT HALAMAN DIMUAT
// =========================================================================

document.addEventListener("DOMContentLoaded", async () => {
  const loginMasjidEl = document.getElementById("login-masjid-name");

  if (loginMasjidEl && typeof state !== "undefined") {
    loginMasjidEl.textContent = state.masjidName;
  }

  // Mendeteksi tautan pemulihan password dari Supabase
  if (typeof isCloudReady === "function" && isCloudReady()) {
    supabaseClient.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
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

        setElementVisible(document.getElementById("admin-login-panel"), false);
        setElementVisible(document.getElementById("jamaah-login-panel"), false);
        setElementVisible(document.getElementById("jamaah-register-panel"), false);
        setElementVisible(document.getElementById("jamaah-reset-panel"), true);

        if (typeof resetPasswordVisibility === "function") {
          resetPasswordVisibility();
        }
      }
    });
  }

  if (typeof updateTakmirTickerVisibility === "function") {
    updateTakmirTickerVisibility();
  }

  if (typeof initLocationSelectors === "function") {
    await initLocationSelectors();
  }

  if (typeof loadBackgroundsFromSupabase === "function") {
    await loadBackgroundsFromSupabase();
  }

  const isRecoveryLink = window.location.hash.includes("type=recovery");

  if (!isRecoveryLink && typeof showApp === "function") {
    showApp();
  }
});
