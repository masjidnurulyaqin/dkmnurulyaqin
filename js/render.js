function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeJsArg(value) {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/"/g, "&quot;");
}

function safeImageUrl(url) {
  if (!url) return "";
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

// =========================================================================
// TAMPILAN QRIS
// =========================================================================

function renderInlineQris() {
  const imgEl = document.getElementById("qris-image");
  const merchantEl = document.getElementById("qris-merchant");
  const nmidEl = document.getElementById("qris-nmid");

  if (imgEl && QRIS_CONFIG.imageUrl) {
    imgEl.src = QRIS_CONFIG.imageUrl;
    imgEl.alt = `Kode QRIS Infaq ${state.masjidName || "Masjid"}`;
  }

  if (merchantEl) merchantEl.textContent = QRIS_CONFIG.merchantName;
  if (nmidEl) nmidEl.textContent = QRIS_CONFIG.nmid;
}

// =========================================================================
// TAMPILAN KAS MASJID
// =========================================================================

function renderKas() {
  const isLoggedIn = Boolean(state.role);

  const noticeEl = document.getElementById("kas-login-notice");
  const contentEl = document.getElementById("kas-content");

  if (noticeEl) setElementVisible(noticeEl, !isLoggedIn);
  if (contentEl) setElementVisible(contentEl, isLoggedIn);

  if (!isLoggedIn) return;

  const { list: filteredKas, dari, sampai } = getFilteredKas();

  const pemasukan = filteredKas
    .filter((t) => t.jenis === "pemasukan")
    .reduce((acc, t) => acc + Number(t.nominal), 0);

  const pengeluaran = filteredKas
    .filter((t) => t.jenis === "pengeluaran")
    .reduce((acc, t) => acc + Number(t.nominal), 0);

  const transaksiSebelum = state.kas.filter((t) => {
    const tgl = String(t.tanggal || "").slice(0, 10);
    return dari && tgl < dari;
  });

  const pemasukanAwal = transaksiSebelum
    .filter((t) => t.jenis === "pemasukan")
    .reduce((acc, t) => acc + Number(t.nominal), 0);

  const pengeluaranAwal = transaksiSebelum
    .filter((t) => t.jenis === "pengeluaran")
    .reduce((acc, t) => acc + Number(t.nominal), 0);

  const saldoAwal = pemasukanAwal - pengeluaranAwal;
  let tanggalSaldoAwal = "";

  if (dari) {
    const tanggal = new Date(dari + "T00:00:00");
    tanggal.setDate(tanggal.getDate() - 1);
    const tahun = tanggal.getFullYear();
    const bulan = String(tanggal.getMonth() + 1).padStart(2, "0");
    const hari = String(tanggal.getDate()).padStart(2, "0");
    tanggalSaldoAwal = `${tahun}-${bulan}-${hari}`;
  }

  const saldoAkhir = saldoAwal + pemasukan - pengeluaran;

  const saldoAwalEl = document.getElementById("kas-saldo-awal");
  const saldoAwalTglEl = document.getElementById("kas-saldo-awal-tanggal");
  const saldoEl = document.getElementById("kas-saldo");
  const pemasukanEl = document.getElementById("kas-pemasukan");
  const pengeluaranEl = document.getElementById("kas-pengeluaran");

  if (saldoAwalEl) saldoAwalEl.textContent = formatRupiah(saldoAwal);
  if (saldoAwalTglEl) {
    saldoAwalTglEl.textContent = tanggalSaldoAwal
      ? "Per " + formatTanggalIndo(tanggalSaldoAwal)
      : "";
  }
  if (saldoEl) saldoEl.textContent = formatRupiah(saldoAkhir);
  if (pemasukanEl) pemasukanEl.textContent = formatRupiah(pemasukan);
  if (pengeluaranEl) pengeluaranEl.textContent = formatRupiah(pengeluaran);

  const listEl = document.getElementById("kas-list");
  if (!listEl) return;

  if (!filteredKas.length) {
    const emptyMsg =
      dari || sampai
        ? "Tidak ada transaksi kas pada rentang tanggal yang dipilih."
        : "Belum ada transaksi kas.";

    listEl.innerHTML = `<li class="py-4 text-center text-sm text-slate-400">${escapeHtml(emptyMsg)}</li>`;
    return;
  }

  const isAdmin = state.role === "admin";

  listEl.innerHTML = filteredKas
    .map((t) => {
      const isIn = t.jenis === "pemasukan";
      return `
        <li class="py-2.5 flex items-center justify-between gap-2 text-sm">
          <div>
            <p class="font-semibold text-slate-800">${escapeHtml(t.keterangan)}</p>
            <p class="text-xs text-slate-400">${escapeHtml(t.tanggal)}</p>
          </div>
          <div class="flex items-center gap-2">
            <span class="font-bold whitespace-nowrap ${isIn ? "text-emerald-600" : "text-rose-600"}">
              ${isIn ? "+" : "-"} ${formatRupiah(t.nominal)}
            </span>
            ${
              isAdmin
                ? `<button type="button" onclick="deleteKas('${escapeJsArg(t.id)}')"
                    class="text-xs text-rose-600 hover:underline">Hapus</button>`
                : ""
            }
          </div>
        </li>
      `;
    })
    .join("");
}

// =========================================================================
// TAMPILAN JADWAL JUMAT
// =========================================================================

function renderJumat() {
  const listEl = document.getElementById("jumat-list");
  if (!listEl) return;

  if (!state.jumat.length) {
    listEl.innerHTML = `<p class="text-sm text-slate-400 py-4 text-center">Belum ada jadwal Jumat.</p>`;
    return;
  }

  const isAdmin = state.role === "admin";

  listEl.innerHTML = state.jumat
    .map(
      (j, idx) => `
      <div class="border ${idx === 0 ? "border-emerald-300 bg-emerald-50/50" : "border-slate-200 bg-slate-50/40"} rounded-xl p-3.5">
        <div class="flex items-start sm:items-center justify-between gap-3 mb-2">
          <span class="text-xs font-bold uppercase tracking-wide ${idx === 0 ? "text-emerald-800" : "text-slate-600"}">
            ${idx === 0 ? "Jumat Terdekat • " : ""}${escapeHtml(formatTanggalIndo(j.tanggal))}
          </span>
          ${
            isAdmin
              ? `<div class="flex items-center gap-3 shrink-0 ml-auto">
                   <button type="button" onclick="startEditJumat('${escapeJsArg(j.id)}')" class="text-xs text-amber-700 hover:underline font-medium">Edit</button>
                   <button type="button" onclick="deleteJumat('${escapeJsArg(j.id)}')" class="text-xs text-rose-600 hover:underline font-medium">Hapus</button>
                 </div>`
              : ""
          }
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-xs text-slate-700">
          <div><span class="text-slate-400">Khotib:</span> <strong>${escapeHtml(j.khotib)}</strong></div>
          <div><span class="text-slate-400">Imam:</span> <strong>${escapeHtml(j.imam)}</strong></div>
          <div><span class="text-slate-400">Muadzin:</span> <strong>${escapeHtml(j.muadzin)}</strong></div>
        </div>
      </div>
    `
    )
    .join("");
}

// =========================================================================
// TAMPILAN PENGUMUMAN TAKMIR
// =========================================================================

function renderPengumuman() {
  const listEl = document.getElementById("pengumuman-list");
  if (!listEl) return;

  if (!state.pengumuman.length) {
    listEl.innerHTML = `<p class="text-sm text-slate-400 col-span-full py-4 text-center">Belum ada pengumuman takmir.</p>`;
    return;
  }

  const isAdmin = state.role === "admin";

  listEl.innerHTML = state.pengumuman
    .map((p) => {
      const safeImg = safeImageUrl(p.gambar_url);
      return `
      <article class="border border-slate-200 rounded-xl p-4 flex flex-col justify-between bg-slate-50/50 hover:border-emerald-300 transition">
        <div>
          ${
            safeImg
              ? `<img src="${escapeHtml(safeImg)}" alt="${escapeHtml(p.judul)}" class="w-full h-36 object-cover rounded-lg mb-2.5 border border-slate-200" />`
              : ""
          }
          <div class="flex items-center justify-between gap-2 mb-2">
            <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">${escapeHtml(p.kategori)}</span>
            <span class="text-xs text-slate-400">${escapeHtml(p.tanggal)}</span>
          </div>
          <h3 class="font-bold text-slate-900 text-base mb-1.5">${escapeHtml(p.judul)}</h3>
          <p class="text-xs text-slate-600 line-clamp-3 leading-relaxed">${escapeHtml(p.isi)}</p>
        </div>
        <div class="flex items-center justify-between pt-3 mt-3 border-t border-slate-200/70 gap-2">
          <button type="button" onclick="openPengumumanModal('${escapeJsArg(p.id)}')"
            class="text-xs font-semibold text-emerald-700 hover:underline">
            Baca Selengkapnya →
          </button>
          ${
            isAdmin
              ? `<div class="flex items-center gap-3 shrink-0 ml-auto">
                   <button type="button" onclick="startEditPengumuman('${escapeJsArg(p.id)}')" class="text-xs text-amber-700 hover:underline font-medium">Edit</button>
                   <button type="button" onclick="deletePengumuman('${escapeJsArg(p.id)}')" class="text-xs text-rose-600 hover:underline font-medium">Hapus</button>
                 </div>`
              : ""
          }
        </div>
      </article>
    `;
    })
    .join("");
}
