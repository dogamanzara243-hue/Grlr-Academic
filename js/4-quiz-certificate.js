// =========================================================
// GRLR-ACADEMIC | 4. SINAV, BELGE ÜRETİMİ VE DOĞRULAMA
// Ne yapar: Sınavı başlatır/puanlar, belge oluşturur,
// "Belgelerim" listesini gösterir ve belge doğrulaması yapar.
// =========================================================

let activeQuizQuestions = [];

async function openQuizModal() {
  if (!currentCourse || !student || !currentProgress) return;

  const { data, error } = await sb
    .from('quiz_questions')
    .select('*')
    .eq('course_id', currentCourse.id)
    .order('created_at', { ascending: true });

  if (error) {
    showToast(`Sorular yüklenemedi: ${error.message}`, true);
    return;
  }

  activeQuizQuestions = data || [];
  if (!activeQuizQuestions.length) {
    showToast('Bu eğitim için henüz sınav sorusu eklenmemiş.', true);
    return;
  }

  document.getElementById('quiz-modal-title').textContent = `${currentCourse.title} — Değerlendirme Sınavı`;
  const form = document.getElementById('quiz-form');
  form.innerHTML = activeQuizQuestions.map((q, i) => `
    <div class="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
      <div class="font-bold text-sm text-slate-900">${i + 1}. ${escapeHtml(q.question)}</div>
      ${['A', 'B', 'C', 'D'].map(opt => {
        const val = q[`option_${opt.toLowerCase()}`];
        return `
          <label class="flex items-center gap-2 text-xs sm:text-sm text-slate-700 cursor-pointer">
            <input type="radio" name="q_${q.id}" value="${opt}" required />
            <span><strong>${opt})</strong> ${escapeHtml(val)}</span>
          </label>
        `;
      }).join('')}
    </div>
  `).join('') + `
    <div class="flex justify-end gap-2 pt-2">
      <button type="button" onclick="closeQuizModal()" class="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">İptal</button>
      <button type="submit" class="px-5 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold">Sınavı Bitir</button>
    </div>
  `;

  document.getElementById('quiz-modal')?.classList.remove('hidden');
}

function closeQuizModal() {
  document.getElementById('quiz-modal')?.classList.add('hidden');
}

async function submitQuizAnswers(e) {
  e.preventDefault();
  if (!activeQuizQuestions.length || !currentCourse || !currentProgress) return;

  const formData = new FormData(e.target);
  let correctCount = 0;

  activeQuizQuestions.forEach(q => {
    const picked = formData.get(`q_${q.id}`);
    if (picked === q.correct_option) correctCount += 1;
  });

  const score = Math.round((correctCount / activeQuizQuestions.length) * 100);
  const passingScore = Number(currentCourse.passing_score || 70);
  const passed = score >= passingScore;
  const bestScore = Math.max(Number(currentProgress.best_score || 0), score);

  let certNo = currentProgress.certificate_no || '';
  let issuedAt = currentProgress.issued_at || null;

  if (passed && !certNo) {
    const randPart = Math.floor(100000 + Math.random() * 900000);
    certNo = `GRLR-${new Date().getFullYear()}-${randPart}`;
    issuedAt = new Date().toISOString();
  }

  const { data, error } = await sb
    .from('user_progress')
    .update({
      best_score: bestScore,
      passed: passed || Boolean(currentProgress.passed),
      certificate_no: certNo || null,
      issued_at: issuedAt,
      is_valid: true,
      updated_at: new Date().toISOString()
    })
    .eq('id', currentProgress.id)
    .select()
    .single();

  if (error) {
    showToast(`Sınav sonucu kaydedilemedi: ${error.message}`, true);
    return;
  }

  currentProgress = data;
  closeQuizModal();
  updateClassroomStatus();

  if (passed) {
    showToast(`Tebrikler! %${score} puan ile geçtiniz. Belge No: ${certNo}`);
    openCertificateByNo(certNo);
  } else {
    showToast(`Sınav puanınız: %${score} (Geçme barajı: %${passingScore}). Tekrar deneyebilirsiniz.`, true);
  }
}

async function loadMyCertificates() {
  const box = document.getElementById('my-certs-list');
  if (!box) return;

  if (!student) {
    box.innerHTML = `<div class="col-span-full bg-white border border-slate-200 rounded-2xl p-6 text-sm text-slate-600">Belgelerinizi görmek için önce kullanıcı girişi yapın.</div>`;
    return;
  }

  const { data, error } = await sb
    .from('user_progress')
    .select('*')
    .eq('sicil_no', student.sicil_no)
    .eq('passed', true)
    .not('certificate_no', 'is', null);

  if (error) {
    box.innerHTML = `<div class="col-span-full bg-white border border-slate-200 rounded-2xl p-6 text-sm text-red-700">${escapeHtml(error.message)}</div>`;
    return;
  }

  const rows = data || [];
  if (!rows.length) {
    box.innerHTML = `<div class="col-span-full bg-white border border-slate-200 rounded-2xl p-6 text-sm text-slate-500">Henüz düzenlenmiş belgeniz bulunmuyor.</div>`;
    return;
  }

  box.innerHTML = rows.map(r => {
    const course = courses.find(c => String(c.id) === String(r.course_id));
    return `
      <div class="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex items-center justify-between gap-3">
        <div>
          <div class="font-extrabold text-slate-900 text-sm">${escapeHtml(course?.title || 'Eğitim Belgesi')}</div>
          <div class="text-xs text-slate-500 mt-1">Belge No: <strong>${escapeHtml(r.certificate_no)}</strong> • Puan: %${Number(r.best_score || 0)}</div>
          <div class="text-[11px] mt-1 font-bold ${r.is_valid === false ? 'text-red-700' : 'text-emerald-700'}">
            ${r.is_valid === false ? 'İptal Edilmiş Belge' : 'Geçerli Belge'}
          </div>
        </div>
        <button type="button" onclick="openCertificateByNo('${escapeJs(r.certificate_no)}')" class="px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold">
          Görüntüle
        </button>
      </div>
    `;
  }).join('');
}

async function openCertificateByNo(certNo) {
  const cleanNo = normalizeSicil(certNo);
  if (!cleanNo || !sb) return;

  const { data: row } = await sb
    .from('user_progress')
    .select('*')
    .eq('certificate_no', cleanNo)
    .maybeSingle();

  if (!row) {
    showToast('Belge kaydı bulunamadı.', true);
    return;
  }

  const course = courses.find(c => String(c.id) === String(row.course_id)) || {};
  const verifyUrl = `${PORTAL_BASE_URL}?cert=${encodeURIComponent(row.certificate_no)}`;
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=110x110&data=${encodeURIComponent(verifyUrl)}`;

  const preview = document.getElementById('cert-preview-container');
  preview.innerHTML = `
    <div id="printable-cert-area" class="cert-frame">
      <div class="cert-sheet">
        <div class="text-center space-y-1">
          <div class="text-xs font-bold uppercase tracking-widest text-stone-600">${escapeHtml(course.cert_header || PORTAL_NAME)}</div>
          <h2 class="cert-title text-2xl sm:text-3xl font-bold text-stone-900">${escapeHtml(course.cert_main_title || course.certificate_type || 'EĞİTİM SERTİFİKASI')}</h2>
        </div>

        <div class="text-center space-y-2 my-6">
          <p class="text-xs text-stone-600">Bu belge aşağıdaki katılımcının ilgili eğitimi başarıyla tamamladığını gösterir:</p>
          <div class="text-xl sm:text-2xl font-extrabold text-stone-900">${escapeHtml(formatDisplayName(row) || row.full_name)}</div>
          <div class="text-xs text-stone-600">Kimlik / Sicil: <strong>${escapeHtml(row.sicil_no)}</strong> • Eğitim: <strong>${escapeHtml(course.title || '')}</strong> • Başarı Puanı: <strong>%${Number(row.best_score || 0)}</strong></div>
          <div class="text-xs font-bold pt-1 ${row.is_valid === false ? 'text-red-700' : 'text-emerald-800'}">
            Durum: ${row.is_valid === false ? 'İPTAL EDİLMİŞTİR' : 'GEÇERLİ BELGE'}
          </div>
        </div>

        <div class="flex items-end justify-between gap-4 pt-4 border-t border-stone-400/50 text-xs">
          <div>
            <div>Belge No: <strong>${escapeHtml(row.certificate_no)}</strong></div>
            <div>Düzenlenme Tarihi: <strong>${escapeHtml(formatDateTR(row.issued_at))}</strong></div>
            <div class="mt-2 font-bold">${escapeHtml(course.cert_signer_name || `${PORTAL_NAME} Yönetimi`)}</div>
          </div>
          <div class="text-center">
            <img src="${qrUrl}" alt="QR Doğrulama" class="w-24 h-24 rounded border border-stone-400 bg-white p-1" />
            <div class="text-[10px] text-stone-600 mt-1">QR ile Doğrula</div>
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('cert-modal')?.classList.remove('hidden');
}

function closeCertModal() {
  document.getElementById('cert-modal')?.classList.add('hidden');
}

function printCurrentCertificate() {
  window.print();
}

async function handleVerifyForm(e) {
  e.preventDefault();
  const code = normalizeSicil(document.getElementById('verify-cert-input')?.value || '');
  if (!code) return;
  await verifyCertificateCode(code);
}

async function verifyCertificateCode(code) {
  const box = document.getElementById('verify-result-box');
  if (!box || !sb) return;

  const { data: row } = await sb
    .from('user_progress')
    .select('*')
    .eq('certificate_no', normalizeSicil(code))
    .maybeSingle();

  if (!row) {
    box.innerHTML = `<div class="p-4 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800 font-semibold">Bu belge numarasına ait kayıt bulunamadı.</div>`;
    return;
  }

  const course = courses.find(c => String(c.id) === String(row.course_id)) || {};
  const valid = row.is_valid !== false;

  box.innerHTML = `
    <div class="p-4 rounded-xl border ${valid ? 'bg-emerald-50 border-emerald-200 text-emerald-950' : 'bg-red-50 border-red-200 text-red-950'} space-y-1.5 text-xs sm:text-sm">
      <div class="font-extrabold">${valid ? '✓ Belge Geçerlidir' : '✕ Belge İptal Edilmiştir'}</div>
      <div><strong>Katılımcı:</strong> ${escapeHtml(formatDisplayName(row) || row.full_name)} (${escapeHtml(row.sicil_no)})</div>
      <div><strong>Eğitim:</strong> ${escapeHtml(course.title || '-')}</div>
      <div><strong>Belge No:</strong> ${escapeHtml(row.certificate_no)} • <strong>Tarih:</strong> ${escapeHtml(formatDateTR(row.issued_at))}</div>
      <button type="button" onclick="openCertificateByNo('${escapeJs(row.certificate_no)}')" class="mt-2 px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold">Belgeyi Aç</button>
    </div>
  `;
}
