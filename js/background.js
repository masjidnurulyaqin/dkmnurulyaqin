// =========================================================================
// PENGATURAN BACKGROUND
// =========================================================================

const BG_BUCKET = "pengumuman-gambar";
const MAX_BG_FILE_SIZE = 3 * 1024 * 1024;
const ALLOWED_BG_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif"
];

const pendingBgFiles = {
  login: null,
  app: null
};

const activeBgUrls = {
  login: "",
  app: ""
};

function getBgSupabaseClient() {
  if (typeof supabaseClient !== "undefined" && supabaseClient) {
    return supabaseClient;
  }

  return window.supabaseClient || window.sb || null;
}

function canManageBackground() {
  return typeof state !== "undefined" && state.role === "admin";
}

function sanitizeBgUrl(url) {
  if (!url || typeof url !== "string") return "";

  if (typeof safeImageUrl === "function") {
    return safeImageUrl(url);
  }

  try {
    const parsed = new URL(url, window.location.origin);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href;
    }
    return "";
  } catch {
    return "";
  }
}

function isValidBgImageFile(file) {
  if (!file) return false;

  const typeOk =
    ALLOWED_BG_TYPES.includes(file.type) ||
    (typeof file.type === "string" && file.type.startsWith("image/"));

  if (!typeOk) {
    alert("Pilih file gambar yang valid (JPG, PNG, WEBP, atau GIF).");
    return false;
  }

  if (file.size > MAX_BG_FILE_SIZE) {
    alert("Ukuran gambar maksimal 3 MB.");
    return false;
  }

  return true;
}

function revokeBgPreviewBlob(previewEl) {
  if (!previewEl) return;
  const oldBlob = previewEl.dataset.blobUrl;
  if (oldBlob) {
    URL.revokeObjectURL(oldBlob);
    delete previewEl.dataset.blobUrl;
  }
}

function previewBackgroundFile(target, event) {
  if (!canManageBackground()) return;

  const inputEl = event?.target;
  const file = inputEl?.files?.[0];
  if (!file) return;

  const previewEl = document.getElementById(`preview-bg-${target}`);

  if (!isValidBgImageFile(file)) {
    pendingBgFiles[target] = null;
    if (inputEl) inputEl.value = "";
    revokeBgPreviewBlob(previewEl);
    return;
  }

  pendingBgFiles[target] = file;

  if (previewEl) {
    revokeBgPreviewBlob(previewEl);
    const blobUrl = URL.createObjectURL(file);
    previewEl.dataset.blobUrl = blobUrl;
    previewEl.src = blobUrl;
    previewEl.classList.remove("hidden");
  }
}

function applyBackgroundStyles() {
  const loginView = document.getElementById("login-view");
  const appView = document.getElementById("app-view");
  const bodyEl = document.body;

  const safeLoginUrl = sanitizeBgUrl(activeBgUrls.login);
  const safeAppUrl = sanitizeBgUrl(activeBgUrls.app);

  if (loginView) {
    if (safeLoginUrl) {
      loginView.style.backgroundImage =
        `linear-gradient(rgba(6, 78, 59, 0.55), rgba(15, 23, 42, 0.65)), url("${safeLoginUrl}")`;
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

  if (safeAppUrl) {
    if (bodyEl) {
      bodyEl.style.backgroundImage =
        `linear-gradient(rgba(241, 245, 249, 0.72), rgba(241, 245, 249, 0.78)), url("${safeAppUrl}")`;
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
    const url = target === "login" ? safeLoginUrl : safeAppUrl;

    if (previewEl && !pendingBgFiles[target]) {
      revokeBgPreviewBlob(previewEl);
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

  const isHidden =
    panel.classList.contains("hidden") ||
    panel.style.display === "none";

  if (isHidden) {
    setElementVisible(panel, true);
    applyBackgroundStyles();
    if (typeof pauseJamaahSlideshowTemporarily === "function") {
      pauseJamaahSlideshowTemporarily();
    }

    panel.scrollIntoView({
      behavior: "smooth",
      block: "nearest"
    });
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
      const cleanUrl = sanitizeBgUrl(row.value || "");
      if (row.key === "login_bg_url") {
        activeBgUrls.login = cleanUrl;
      }
      if (row.key === "app_bg_url") {
        activeBgUrls.app = cleanUrl;
      }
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

  if (!isValidBgImageFile(file)) {
    return;
  }

  if (!client) {
    alert("Koneksi Supabase belum siap.");
    return;
  }

  try {
    const rawExt = (file.name.split(".").pop() || "jpg")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    const ext = rawExt || "jpg";
    const filePath = `backgrounds/${target}-bg-${Date.now()}.${ext}`;

    const { error: uploadError } = await client.storage
      .from(BG_BUCKET)
      .upload(filePath, file, {
        contentType: file.type || "image/jpeg",
        upsert: false
      });

    if (uploadError) throw uploadError;

    const { data: publicData } = client.storage
      .from(BG_BUCKET)
      .getPublicUrl(filePath);

    const publicUrl = sanitizeBgUrl(publicData?.publicUrl || "");
    if (!publicUrl) {
      throw new Error("URL gambar hasil upload tidak valid.");
    }

    const settingKey =
      target === "login" ? "login_bg_url" : "app_bg_url";

    const { error: dbError } = await client
      .from("app_settings")
      .upsert(
        { key: settingKey, value: publicUrl },
        { onConflict: "key" }
      );

    if (dbError) throw dbError;

    activeBgUrls[target] = publicUrl;
    pendingBgFiles[target] = null;

    const inputEl = document.getElementById(`input-bg-${target}`);
    if (inputEl) inputEl.value = "";

    applyBackgroundStyles();

    alert(
      `Background halaman ${target === "login" ? "Login" : "Beranda"} berhasil disimpan.`
    );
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
    const settingKey =
      target === "login" ? "login_bg_url" : "app_bg_url";

    const { error } = await client
      .from("app_settings")
      .upsert(
        { key: settingKey, value: "" },
        { onConflict: "key" }
      );

    if (error) throw error;

    activeBgUrls[target] = "";
    pendingBgFiles[target] = null;

    const inputEl = document.getElementById(`input-bg-${target}`);
    if (inputEl) inputEl.value = "";

    applyBackgroundStyles();

    alert(
      `Background halaman ${target === "login" ? "Login" : "Beranda"} dikembalikan ke bawaan.`
    );
  } catch (err) {
    console.error("Gagal menghapus background:", err);
    alert("Gagal menghapus pengaturan background.");
  }
}
