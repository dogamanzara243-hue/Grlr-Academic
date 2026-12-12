// =========================================================
// GRLR-ACADEMIC | 6. KATILIM TAKİBİ VE PDF ÇIKTILARI
// Ne yapar: Katılımcı listesini filtreler ve 20'şerli gruplar,
// belge geçerliliğini değiştirir, katılım çizelgesi ve
// sınav kağıdı yazdırma/PDF görünümü oluşturur.
// =========================================================

let attendanceRowsCache = [];
let attendanceCurrentPage = 1;

async function loadAttendanceReport(page = 1) {
  attendanceCurrentPage = page;
  const tableBox = document.getElementById('attendance-report-table');
  const pagerBox = document.getElementById('attendance-pagination');
  if (!tableBox || !sb) return;

  const courseFilter = document.getElementById('report-course-filter')?.value || 'ALL';
  const statusFilter = document.getElementById('report-status-filter')?.value || 'ALL';

  let query = sb.from('user_progress').select('*').order('updated_at', { ascending: false });
  if (courseFilter !== 'ALL') {
    query = query.eq('course_id', courseFilter);
  }

  const { data, error } = await query;
  if (error) {
    tableBox.innerHTML = `<div class="text-red-700">${escapeHtml(error.message)}</div>`;
    return;
  }

  attendanceRowsCache = (data || []).filter(r => {
    if (statusFilter === 'PASSED') return Boolean(r.passed);
    if (statusFilter === 'IN_PROGRESS') return !r.passed;
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(attendanceRowsCache.length / PAGE_SIZE_20));
  const safePage = Math.max(1, Math.min(page, totalPages));
  const start = (safePage - 1) * PAGE_SIZE_20;
  const pageRows = attendanceRowsCache.slice(start, start + PAGE_SIZE_20);

  if (!pageRows.length) {
    tableBox.innerHTML = `<div class="p-4 text-slate-500">Kayıt bulunamadı.</div>`;
    if (pagerBox) pagerBox.innerHTML = '';
    return;
  }

  tableBox.innerHTML = `
    <table class="w-full border-collapse text-left">
      <thead>
        <tr class="bg-slate-100 border-b border-slate-200 text-slate-700">
          <th class="p-2.5">Sıra</th>
          <th class="p-2.5">Rütbe / Ad Soyad</th>
          <th class="p-2.5">T.C. / Sicil</th>
          <th class="p-2.5">Eğitim</th>
          <th class="p-2.5">Puan / Durum</th>
          <th class="p-2.5">Belge İşlemi</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-100">
        ${pageRows.map((r, idx) => {
          const course = courses.find(c => String(c.id) === String(r.course_id));
          return `
            <tr>
              <td class="p-2.5 font-bold">${start + idx + 1}</td>
              <td class="p-2.5 font-semibold">${escapeHtml(formatDisplayName(r) || r.full_name)}</td>
              <td class="p-2.5">${escapeHtml(r.sicil_no)}</td>
              <td class="p-2.5">${escapeHtml(course?.title || '-')}</td>
              <td class="p-2.5">${r.passed ? `%${Number(r.best_score || 0)} • Başarılı` : 'Devam Ediyor'}</td>
              <td class="p-2.5">
                ${r.certificate_no
                  ? `<button type="button" onclick="toggleCertificateValidity('${escapeJs(r.id)}', ${r.is_valid === false ? 'true' : 'false'})" class="px-2.5 py-1 rounded-lg text-[11px] font-bold ${r.is_valid === false ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'}">${r.is_valid === false ? 'Aktif Et' : 'İptal Et'}</button>`
                  : `<span class="text-slate-400">Belge Yok</span>`
                }
              </td>
            </tr>
          `;
        }).join('')}
      </tbody>
    </table>
  `;

  if (pagerBox) {
    pagerBox.innerHTML = `
      <span class="text-slate-600">Toplam ${attendanceRowsCache.length} kayıt • Sayfa ${safePage} / ${totalPages} (20'şerli grup)</span>
      <div class="flex gap-2">
        <button type="button" ${safePage <= 1 ? 'disabled' : ''} onclick="loadAttendanceReport(${safePage - 1})" class="px-3 py-1 rounded-lg border border-slate-300 font-bold disabled:opacity-40">Önceki</button>
        <button type="button" ${safePage >= totalPages ? 'disabled' : ''} onclick="loadAttendanceReport(${safePage + 1})" class="px-3 py-1 rounded-lg border border-slate-300 font-bold disabled:opacity-40">Sonraki</button>
      </div>
    `;
  }
}

async function toggleCertificateValidity(progressId, makeValid) {
  const { error } = await sb
    .from('user_progress')
    .update({ is_valid: Boolean(makeValid) })
    .eq('id', progressId);

  if (error) return showToast(error.message, true);
  showToast(makeValid ? 'Belge tekrar geçerli yapıldı.' : 'Belge iptal edildi.');
  loadAttendanceReport(attendanceCurrentPage);
}

// Seçili eğitimdeki katılımcılar için imzalı PDF katılım çizelgesi açar
function printAttendanceSignatureSheet() {
  const courseFilter = document.getElementById('report-course-filter')?.value || 'ALL';
  const courseTitle = courseFilter === 'ALL'
    ? 'Tüm Eğitimler'
    : (courses.find(c => String(c.id) === String(courseFilter))?.title || 'Eğitim');

  const rows = attendanceRowsCache.length ? attendanceRowsCache : [];
  const portal = document.getElementById('print-portal');
  if (!portal) return;

  portal.innerHTML = `
    <div id="printable-sheet-area" class="p-6 bg-white text-slate-900">
      <h2 class="text-xl font-extrabold mb-1">${escapeHtml(PORTAL_NAME)} — Eğitim Katılım ve İmza Çizelgesi</h2>
      <p class="text-xs text-slate-600 mb-4">Eğitim: <strong>${escapeHtml(courseTitle)}</strong> • Tarih: <strong>${escapeHtml(formatDateTR(new Date()))}</strong></p>
      <table class="w-full border-collapse border border-slate-400 text-xs">
        <thead>
          <tr class="bg-slate-100">
            <th class="border border-slate-400 p-2">Sıra</th>
            <th class="border border-slate-400 p-2">Rütbe / Ad Soyad</th>
            <th class="border border-slate-400 p-2">T.C. / Sicil No</th>
            <th class="border border-slate-400 p-2">Tarih</th>
            <th class="border border-slate-400 p-2">İmza</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map((r, i) => `
            <tr>
              <td class="border border-slate-400 p-2 text-center">${i + 1}</td>
              <td class="border border-slate-400 p-2">${escapeHtml(formatDisplayName(r) || r.full_name)}</td>
              <td class="border border-slate-400 p-2">${escapeHtml(r.sicil_no)}</td>
              <td class="border border-slate-400 p-2">${escapeHtml(formatDateTR(r.started_at || r.updated_at))}</td>
              <td class="border border-slate-400 p-2 h-8"></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  window.print();
}

// Seçili eğitimin sınav sorularını düzenli sınav kağıdı formatında yazdırır/PDF alır
async function printExamPaperPdf() {
  const courseId = document.getElementById('admin-target-course')?.value;
  if (!courseId || !sb) return showToast('Önce bir eğitim seçin.', true);

  const course = courses.find(c => String(c.id) === String(courseId));
  const { data: questions } = await sb
    .from('quiz_questions')
    .select('*')
    .eq('course_id', courseId)
    .order('created_at', { ascending: true });

  const list = questions || [];
  if (!list.length) return showToast('Bu eğitime ait sınav sorusu bulunamadı.', true);

  const portal = document.getElementById('print-portal');
  portal.innerHTML = `
    <div id="printable-sheet-area" class="p-6 bg-white text-slate-900 space-y-4">
      <div class="border-b-2 border-slate-800 pb-3 flex items-center justify-between text-xs">
        <div>
          <div class="font-extrabold text-base">${escapeHtml(PORTAL_NAME)} — SINAV KAĞIDI</div>
          <div>Eğitim: <strong>${escapeHtml(course?.title || '')}</strong></div>
        </div>
        <div class="text-right">
          <div>Ad Soyad: _______________________</div>
          <div class="mt-1">T.C. / Sicil: _____________________</div>
        </div>
      </div>

      <div class="space-y-4 text-xs">
        ${list.map((q, idx) => `
          <div class="space-y-1">
            <div class="font-bold">${idx + 1}. ${escapeHtml(q.question)}</div>
            <div class="pl-4 grid grid-cols-2 gap-1">
              <div>A) ${escapeHtml(q.option_a)}</div>
              <div>B) ${escapeHtml(q.option_b)}</div>
              <div>C) ${escapeHtml(q.option_c)}</div>
              <div>D) ${escapeHtml(q.option_d)}</div>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;

  window.print();
}
