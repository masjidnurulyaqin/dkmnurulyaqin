// =========================================================================
// SINKRONISASI DATA SUPABASE
// =========================================================================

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
      supabaseClient.from("kas_masjid").select("*")
        .order("tanggal", { ascending: false })
        .order("id", { ascending: false }),

      supabaseClient.from("jadwal_jumat").select("*")
        .order("tanggal", { ascending: true }),

      supabaseClient.from("pengumuman_takmir").select("*")
        .order("tanggal", { ascending: false })
        .order("id", { ascending: false })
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
      if (typeof syncTvViewerLayoutClass === "function") {
        syncTvViewerLayoutClass();
      }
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

// =========================================================================
// OPERASI SUPABASE: KAS MASJID
// =========================================================================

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

// =========================================================================
// OPERASI SUPABASE: JADWAL JUMAT
// =========================================================================

async function addJumatOnline(payload) {
  if (!isCloudReady()) {
    state.jumat.push({ id: Date.now(), ...payload });
    state.jumat = dedupeById(state.jumat)
      .sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)));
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
  state.jumat = dedupeById(state.jumat)
    .sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)));
  saveState();
  renderJumat();
  return true;
}

async function updateJumatOnline(id, payload) {
  if (!isCloudReady()) {
    state.jumat = dedupeById(
      state.jumat.map((j) =>
        String(j.id) === String(id) ? { ...j, ...payload } : j
      )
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
    state.jumat.map((j) =>
      String(j.id) === String(id) ? { ...j, ...payload, ...updatedItem } : j
    )
  ).sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)));

  saveState();
  renderJumat();
  return true;
}

// =========================================================================
// OPERASI SUPABASE: PENGUMUMAN TAKMIR
// =========================================================================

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
      state.pengumuman.map((p) =>
        String(p.id) === String(id) ? { ...p, ...payload } : p
      )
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
    state.pengumuman.map((p) =>
      String(p.id) === String(id) ? { ...p, ...payload, ...updatedItem } : p
    )
  );

  saveState();
  renderPengumuman();
  return true;
}

async function deletePengumumanOnline(id) {
  if (isCloudReady()) {
    const { error } = await supabaseClient
      .from("pengumuman_takmir")
      .delete()
      .eq("id", id);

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
// MODE TAMPILAN JAMAAH (SUPABASE app_settings)
// =========================================================================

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
