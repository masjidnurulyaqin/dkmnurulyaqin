// =========================================================================
// FILTER KAS MASJID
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

// =========================================================================
// DOWNLOAD / CETAK LAPORAN KAS
// =========================================================================

function downloadKasPDF() {
  const { list: filteredKas, dari, sampai } = getFilteredKas();

  // Hitung saldo awal sebelum tanggal mulai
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

  // Hitung transaksi dalam periode
  const pemasukan = filteredKas
    .filter((t) => t.jenis === "pemasukan")
    .reduce((a, t) => a + Number(t.nominal), 0);

  const pengeluaran = filteredKas
    .filter((t) => t.jenis === "pengeluaran")
    .reduce((a, t) => a + Number(t.nominal), 0);

  const saldoAkhir = saldoAwal + pemasukan - pengeluaran;

  const periodeLabel =
    dari || sampai
      ? `${dari ? formatTanggalIndo(dari) : "Awal"} s/d ${sampai ? formatTanggalIndo(sampai) : "Akhir"}`
      : "Semua Periode";

  // Susun daftar transaksi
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

  // Tanggal cetak
  document.getElementById("laporanKasTanggal").textContent =
    "Periode: " + periodeLabel +
    " • Dicetak: " +
    new Date().toLocaleDateString("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    });

  // Isi laporan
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

// =========================================================================
// TAMBAH, HAPUS, DAN TUTUP LAPORAN KAS
// =========================================================================

async function addKasTransaction(e) {
  e.preventDefault();
  if (state.role !== "admin") return;

  const jenis = document.getElementById("kas-jenis").value;
  const nominal = Number(document.getElementById("kas-nominal").value);
  const keterangan = document.getElementById("kas-keterangan").value.trim();
  const tanggalInput =
    document.getElementById("kas-tanggal")?.value || getTodayLocalISO();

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

  if (!confirm("Yakin mau hapus transaksi kas ini? Saldo akan dihitung ulang otomatis.")) {
    return;
  }

  if (isCloudReady()) {
    const { error } = await supabaseClient
      .from("kas_masjid")
      .delete()
      .eq("id", id);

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

  if (!confirm("Yakin hapus SEMUA riwayat kas? Ini tidak bisa dibatalkan!")) {
    return;
  }

  if (isCloudReady()) {
    const { error } = await supabaseClient
      .from("kas_masjid")
      .delete()
      .not("id", "is", null);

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
// KELOLA JADWAL IMAM & MUADZIN JUMAT
// =========================================================================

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

// =========================================================================
// UPLOAD DAN KELOLA GAMBAR PENGUMUMAN
// =========================================================================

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
      const ext = (file.name.split(".").pop() || "jpg")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");

      const filePath =
        `takmir/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

      const { error: uploadErr } = await supabaseClient.storage
        .from(PENGUMUMAN_BUCKET)
        .upload(filePath, file, {
          cacheControl: "3600",
          upsert: false
        });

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

  const marker =
    `/storage/v1/object/public/${PENGUMUMAN_BUCKET}/`;

  const idx = imageUrl.indexOf(marker);
  if (idx === -1) return "";

  return decodeURIComponent(
    imageUrl.slice(idx + marker.length).split("?")[0]
  );
}

async function deletePengumumanImageFromStorage(imageUrl) {
  const path = extractPengumumanStoragePath(imageUrl);

  if (!path || !isCloudReady()) return;

  try {
    await supabaseClient.storage
      .from(PENGUMUMAN_BUCKET)
      .remove([path]);
  } catch {
    // Abaikan jika gagal menghapus gambar lama
  }
}

// =========================================================================
// KELOLA PENGUMUMAN
// =========================================================================

function startEditPengumuman(id) {
  if (state.role !== "admin") return;

  const item = state.pengumuman.find(
    (p) => String(p.id) === String(id)
  );

  if (!item) {
    return alert("Data pengumuman tidak ditemukan.");
  }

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

  if (item.kategori) {
    const hasOption = Array.from(kategoriEl.options).some(
      (opt) => opt.value === item.kategori
    );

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

  if (submitBtn) {
    submitBtn.textContent = "Perbarui Pengumuman";
  }

  form.scrollIntoView({
    behavior: "smooth",
    block: "nearest"
  });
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

    if (submitBtn) {
      submitBtn.textContent = "Terbitkan Pengumuman";
    }

    setElementVisible(form, false);
  }
}


async function addPengumuman(e) {
  e.preventDefault();

  if (state.role !== "admin") return;

  const form = e.target;

  const judul = (
    document.getElementById("pengumuman-judul")?.value || ""
  ).trim();

  const kategori = document.getElementById("pengumuman-kategori").value;

  const isi = (
    document.getElementById("pengumuman-isi")?.value || ""
  ).trim();

  const hasImageNow = Boolean(
    pendingPengumumanFile ||
    (!removeExistingImageRequested && existingPengumumanImageUrl)
  );

  if (!judul && !isi && !hasImageNow) {
    return alert(
      "Isi minimal salah satu: judul, isi pengumuman, atau gambar!"
    );
  }

  const previousImageUrl =
    editingPengumumanId !== null
      ? (existingPengumumanImageUrl || "")
      : "";

  let gambarUrl = removeExistingImageRequested
    ? ""
    : (existingPengumumanImageUrl || "");

  if (pendingPengumumanFile) {
    try {
      gambarUrl = await uploadPengumumanImage(pendingPengumumanFile);
    } catch (err) {
      return alert(
        err.message || "Gagal memproses gambar pengumuman."
      );
    }
  }

  if (editingPengumumanId !== null) {
    const existing = state.pengumuman.find(
      (p) => String(p.id) === String(editingPengumumanId)
    );

    const payload = {
      judul,
      kategori,
      tanggal: existing?.tanggal || getTodayLocalISO(),
      isi,
      gambar_url: gambarUrl || null
    };

    const ok = await updatePengumumanOnline(
      editingPengumumanId,
      payload
    );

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

  const targetItem = state.pengumuman.find(
    (p) => String(p.id) === String(id)
  );

  const targetImageUrl = targetItem?.gambar_url || "";

  if (
    editingPengumumanId !== null &&
    String(editingPengumumanId) === String(id)
  ) {
    editingPengumumanId = null;
  }

  const ok = await deletePengumumanOnline(id);

  if (ok && targetImageUrl) {
    await deletePengumumanImageFromStorage(targetImageUrl);
  }
}


function openPengumumanModal(id) {
  const item = state.pengumuman.find(
    (p) => String(p.id) === String(id)
  );

  if (!item) return;

  const modal = document.getElementById("modal-pengumuman");

  document.getElementById("modal-kategori").textContent = item.kategori;
  document.getElementById("modal-judul").textContent = item.judul;
  document.getElementById("modal-tanggal").textContent =
    formatTanggalIndo(item.tanggal);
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

// =========================================================================
// BUKA DAN TUTUP FORMULIR
// =========================================================================

function toggleForm(formId) {
  if (state.role !== "admin") return;

  const form = document.getElementById(formId);
  if (!form) return;

  if (formId === "form-jumat") {
    editingJumatId = null;
    form.reset();

    const submitBtn = form.querySelector('button[type="submit"]');

    if (submitBtn) {
      submitBtn.textContent = "Simpan Jadwal Jumat";
    }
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

    if (submitBtn) {
      submitBtn.textContent = "Terbitkan Pengumuman";
    }
  }

  const willShow =
    form.classList.contains("hidden") ||
    form.style.display === "none";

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

    if (kasTgl) {
      kasTgl.value = getTodayLocalISO();
    }
  }

  setElementVisible(form, false);
}