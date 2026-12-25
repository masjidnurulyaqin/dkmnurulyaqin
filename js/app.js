// =========================================================================
// INISIALISASI SAAT HALAMAN DIMUAT
// =========================================================================

document.addEventListener("DOMContentLoaded", async () => {
  const loginMasjidEl = document.getElementById("login-masjid-name");

  if (loginMasjidEl) {
    loginMasjidEl.textContent = state.masjidName;
  }

  // Mendeteksi tautan pemulihan password dari Supabase
  if (isCloudReady()) {
    supabaseClient.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        // =========================================================================
// INISIALISASI SAAT HALAMAN DIMUAT
// =========================================================================

document.addEventListener("DOMContentLoaded", async () => {
  const loginMasjidEl = document.getElementById("login-masjid-name");

  if (loginMasjidEl) {
    loginMasjidEl.textContent = state.masjidName;
  }

  // Mendeteksi tautan pemulihan password dari Supabase
  if (isCloudReady()) {
    supabaseClient.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        setElementVisible(document.getElementById("admin-login-panel"), 
        false);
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

        setElementVisible(
          document.getElementById("jamaah-login-panel"),
          false
        );

        setElementVisible(
          document.getElementById("jamaah-register-panel"),
          false
        );

        setElementVisible(
          document.getElementById("jamaah-reset-panel"),
          true
        );
      }
    });
  }

  updateTakmirTickerVisibility();

  await initLocationSelectors();

  await loadBackgroundsFromSupabase();

  const isRecoveryLink =
  window.location.hash.includes("type=recovery");

if (!isRecoveryLink) {
  showApp();
}
});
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

        setElementVisible(
          document.getElementById("jamaah-login-panel"),
          false
        );

        setElementVisible(
          document.getElementById("jamaah-register-panel"),
          false
        );

        setElementVisible(
          document.getElementById("jamaah-reset-panel"),
          true
        );
      }
    });
  }

  updateTakmirTickerVisibility();

  await initLocationSelectors();

  await loadBackgroundsFromSupabase();

  const isRecoveryLink =
  window.location.hash.includes("type=recovery");

if (!isRecoveryLink) {
  showApp();
}
});
