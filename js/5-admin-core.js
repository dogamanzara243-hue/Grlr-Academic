// =========================================================
// GRLR-ACADEMIC | 5. YÖNETİM PANELİ ÇEKİRDEK İŞLEMLERİ
// Ne yapar: Supabase Auth ile yönetici girişini, başvuruları,
// tekli/toplu sicil eklemeyi, eğitim/ders/soru/SSS/öne
// çıkanlar ve reklam yönetimini sağlar.
// =========================================================

// İleride yönetici paneline yeni kart eklediğinizde buraya ID'sini ekleyebilirsiniz
const ADMIN_SECTIONS = [
  'admin-card-ads',
  'admin-card-applications',
  'admin-card-categories',
  'admin-card-allowlist',
  'admin-card-course',
  'admin-card-lesson-quiz',
  'admin-card-faq-highlight',
  'admin-card-reports'
];

function openAdminLoginModal() {
  if (adminUnlocked) {
    navigateView('admin');
    return;
  }
  document.getElementById('admin-login-modal')?.classList.remove('hidden');
}

function closeAdminLoginModal() {
  document.getElementById('admin-login-modal')?.classList.add('hidden');
}

// Şifre kodda tutulmaz; doğrudan Supabase Auth ile doğrulanır
async function handleAdminLogin(e) {
  e.preventDefault();
  if (!sb) {
    showToast('Supabase bağlantısı aktif değil.', true);
    return;
  }

  const email = (document.getElementById('adm-email-input')?.value || '').trim();
  const password = document.getElementById('adm-pass-input')?.value || '';

  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error || !data?.session) {
    showToast(`Yönetici girişi başarısız: ${error?.message || 'Hatalı bilgi'}`, true);
    return;
  }

  adminUnlocked = true;
  closeAdminLoginModal();
  navigateView('admin');
  await refreshAllAdminLists();
  showToast('Yönetici paneli açıldı.');
}

async function lockAdminPanel() {
  if (sb) await sb.auth.signOut();
  adminUnlocked = false;
  navigateView('home');
  showToast('Yönetici paneli kilitlendi.');
}

async function refreshAllAdminLists() {
  await loadPublicCatalog();
  populateAdminSelects();
  await Promise.all([
    loadSupportMessages(),
    loadAllowedStudentsList(),
    refreshAdminCourseItems()
  ]);
  renderAdminMetaLists();
  if (typeof loadAttendanceReport === 'function') {
    await loadAttendanceReport(1);
  }
}

function populateAdminSelects() {
  const catSelect = document.getElementById('course-category');
  if (catSelect) {
    const opts = ['Genel', ...categories.map(c => c.name).filter(n => n !== 'Genel')];
    catSelect.innerHTML = opts.map(name => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('');
  }

  const courseOpts = courses.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.title)}</option>`).join('');
  const targetCourse = document.getElementById('admin-target-course');
  if (targetCourse) targetCourse.innerHTML = courseOpts;

  const repCourse = document.getElementById('report-course-filter');
  if (repCourse) {
    repCourse.innerHTML = `<option value="ALL">Tüm Eğitimler</option>` + courseOpts;
  }
}

async function loadSupportMessages() {
  const box = document.getElementById('admin-applications-list');
  if (!box || !sb) return;

  const { data, error } = await sb
    .from('support_messages')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    box.innerHTML = `<div class="text-red-700 text-xs">${escapeHtml(error.message)}</div>`;
    return;
  }

  const rows = data || [];
  if (!rows.length) {
    box.innerHTML = `<div class="text-slate-500 text-xs">Henüz gelen başvuru veya mesaj yok.</div>`;
    return;
  }

  box.innerHTML = rows.map(m => `
    <div class="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex flex-wrap items-start justify-between gap-3">
      <div class="space-y-1 text-xs">
        <div class="font-extrabold text-slate-900">${escapeHtml(formatDisplayName(m) || m.full_name)} <span class="text-blue-900">• ${escapeHtml(m.topic || 'Genel')}</span></div>
        <div class="text-slate-600">${m.sicil_no ? `Kimlik/Sicil: <strong>${escapeHtml(m.sicil_no)}</strong>` : ''} ${m.phone ? `• Tel: ${escapeHtml(m.phone)}` : ''} ${m.email ? `• E-posta: ${escapeHtml(m.email)}` : ''}</div>
        <p class="text-slate-800 pt-1">${escapeHtml(m.message)}</p>
      </div>
      <div class="flex items-center gap-2">
        ${m.sicil_no ? `<button type="button" onclick="approveApplicantToAllowlist('${escapeJs(m.sicil_no)}', '${escapeJs(m.full_name)}', '${escapeJs(m.rank || '')}', '${escapeJs(m.email || '')}', '${escapeJs(m.phone || '')}', '${escapeJs(m.bio || '')}')" class="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-xs">İzin Listesine Ekle</button>` : ''}
        <button type="button" onclick="deleteSupportMessage('${escapeJs(m.id)}')" class="px-2.5 py-1.5 rounded-lg bg-red-100 text-red-700 font-bold text-xs">Sil</button>
      </div>
    </div>
  `).join('');
}

async function approveApplicantToAllowlist(sicilNo, fullName, rank, email, phone, bio) {
  const cleanId = normalizeSicil(sicilNo);
  if (!cleanId || !sb) return;

  const userType = isValidTcKimlik(cleanId) ? 'civil' : 'corporate';
  const { error } = await sb
    .from('allowed_students')
    .upsert([{
      sicil_no: cleanId,
      full_name: fullName || cleanId,
      rank: rank || (userType === 'civil' ? 'Sivil' : ''),
      user_type: userType,
      email: email || '',
      phone: phone || '',
      bio: bio || '',
      is_active: true
    }], { onConflict: 'sicil_no' });

  if (error) {
    showToast(`İzin listesine eklenemedi: ${error.message}`, true);
    return;
  }

  showToast(`${cleanId} izin listesine eklendi.`);
  loadAllowedStudentsList();
}

async function deleteSupportMessage(id) {
  if (!id || !sb) return;
  await sb.from('support_messages').delete().eq('id', id);
  loadSupportMessages();
}

async function addSingleAllowedStudent(e) {
  e.preventDefault();
  const sicilNo = normalizeSicil(document.getElementById('allow-sicil')?.value || '');
  const fullName = (document.getElementById('allow-fullname')?.value || '').trim();
  const rank = (document.getElementById('allow-rank')?.value || '').trim();
  const userType = document.getElementById('allow-usertype')?.value || 'corporate';

  if (!sicilNo || !fullName) return;

  const { error } = await sb
    .from('allowed_students')
    .upsert([{ sicil_no: sicilNo, full_name: fullName, rank, user_type: userType, is_active: true }], { onConflict: 'sicil_no' });

  if (error) {
    showToast(`Kayıt eklenemedi: ${error.message}`, true);
    return;
  }

  e.target.reset();
  showToast('İzinli kullanıcı kaydedildi.');
  loadAllowedStudentsList();
}

// 100+ kişiyi noktalı virgül veya virgül ile satır satır toplu ekler
async function importBulkStudents() {
  const raw = (document.getElementById('bulk-students-text')?.value || '').trim();
  if (!raw || !sb) return;

  const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const rows = [];

  for (const line of lines) {
    const parts = line.split(/[;,|]/).map(p => p.trim());
    const sicilNo = normalizeSicil(parts[0] || '');
    const fullName = parts[1] || '';
    if (!sicilNo || !fullName) continue;
    const rank = parts[2] || '';
    const rawType = (parts[3] || '').toLowerCase();
    const userType = rawType.includes('sivil') || rawType === 'civil' ? 'civil' : 'corporate';

    rows.push({
      sicil_no: sicilNo,
      full_name: fullName,
      rank,
      user_type: userType,
      is_active: true
    });
  }

  if (!rows.length) {
    showToast('Geçerli satır bulunamadı. Format: Sicil;Ad Soyad;Rütbe;sivil|kurumsal', true);
    return;
  }

  // 100'lük paketler halinde yükler
  for (let i = 0; i < rows.length; i += 100) {
    const chunk = rows.slice(i, i + 100);
    const { error } = await sb.from('allowed_students').upsert(chunk, { onConflict: 'sicil_no' });
    if (error) {
      showToast(`Toplu aktarım hatası: ${error.message}`, true);
      return;
    }
  }

  document.getElementById('bulk-students-text').value = '';
  showToast(`${rows.length} kayıt toplu olarak eklendi.`);
  loadAllowedStudentsList();
}

async function loadAllowedStudentsList() {
  const listEl = document.getElementById('admin-allowed-list');
  if (!listEl || !sb) return;

  const { data } = await sb.from('allowed_students').select('*').order('created_at', { ascending: false });
  const rows = data || [];

  listEl.innerHTML = rows.map(r => `
    <div class="px-3 py-2 flex items-center justify-between gap-2">
      <span><strong>${escapeHtml(r.sicil_no)}</strong> — ${escapeHtml(formatDisplayName(r) || r.full_name)} <span class="text-slate-500">(${r.user_type === 'civil' ? 'Sivil' : 'Kurumsal'})</span></span>
      <button type="button" onclick="deleteAllowedStudent('${escapeJs(r.id)}')" class="text-red-600 font-bold">Sil</button>
    </div>
  `).join('') || `<div class="p-3 text-slate-500">Kayıt yok.</div>`;
}

async function deleteAllowedStudent(id) {
  await sb.from('allowed_students').delete().eq('id', id);
  loadAllowedStudentsList();
}

async function exportAllowedStudentsTxt() {
  const { data } = await sb.from('allowed_students').select('*').order('sicil_no', { ascending: true });
  const lines = (data || []).map(r => `${r.sicil_no};${r.full_name};${r.rank || ''};${r.user_type || 'corporate'}`);
  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'grlr-academic-izinli-liste.txt';
  a.click();
  URL.revokeObjectURL(url);
}

async function addCategoryAdmin(e) {
  e.preventDefault();
  const name = (document.getElementById('new-category-name')?.value || '').trim();
  if (!name) return;
  const { error } = await sb.from('categories').insert([{ name }]);
  if (error) return showToast(error.message, true);
  e.target.reset();
  showToast('Kategori eklendi.');
  await loadPublicCatalog();
}

async function deleteCategoryAdmin(id) {
  await sb.from('categories').delete().eq('id', id);
  await loadPublicCatalog();
}

async function saveCourseAdmin(e) {
  e.preventDefault();
  const payload = {
    title: (document.getElementById('course-title')?.value || '').trim(),
    category: document.getElementById('course-category')?.value || 'Genel',
    audience_type: document.getElementById('course-audience')?.value || 'all',
    cover_image_url: (document.getElementById('course-cover')?.value || '').trim(),
    resources_text: (document.getElementById('course-resources')?.value || '').trim(),
    daily_limit: Number(document.getElementById('course-daily-limit')?.value || 5),
    passing_score: Number(document.getElementById('course-pass-score')?.value || 70),
    certificate_type: (document.getElementById('course-cert-type')?.value || 'Eğitim Sertifikası').trim(),
    cert_header: (document.getElementById('course-cert-header')?.value || PORTAL_NAME).trim(),
    cert_main_title: (document.getElementById('course-cert-title')?.value || 'EĞİTİM SERTİFİKASI').trim(),
    cert_signer_name: (document.getElementById('course-cert-signer')?.value || `${PORTAL_NAME} Yönetimi`).trim(),
    description: (document.getElementById('course-desc')?.value || '').trim()
  };

  const { error } = await sb.from('courses').insert([payload]);
  if (error) return showToast(`Eğitim kaydedilemedi: ${error.message}`, true);

  e.target.reset();
  showToast('Eğitim ve sertifika ayarları kaydedildi.');
  await loadPublicCatalog();
}

async function addLessonAdmin(e) {
  e.preventDefault();
  const courseId = document.getElementById('admin-target-course')?.value;
  if (!courseId) return showToast('Önce bir eğitim seçin.', true);

  const { data: existing } = await sb.from('lessons').select('id').eq('course_id', courseId);
  const nextOrder = (existing?.length || 0) + 1;

  const { error } = await sb.from('lessons').insert([{
    course_id: courseId,
    title: (document.getElementById('lesson-title')?.value || '').trim(),
    order_no: nextOrder,
    video_url: (document.getElementById('lesson-video')?.value || '').trim(),
    content: (document.getElementById('lesson-content')?.value || '').trim()
  }]);

  if (error) return showToast(error.message, true);
  e.target.reset();
  showToast('Ders eklendi.');
  refreshAdminCourseItems();
}

async function addQuestionAdmin(e) {
  e.preventDefault();
  const courseId = document.getElementById('admin-target-course')?.value;
  if (!courseId) return showToast('Önce bir eğitim seçin.', true);

  const { error } = await sb.from('quiz_questions').insert([{
    course_id: courseId,
    question: (document.getElementById('q-text')?.value || '').trim(),
    option_a: (document.getElementById('q-a')?.value || '').trim(),
    option_b: (document.getElementById('q-b')?.value || '').trim(),
    option_c: (document.getElementById('q-c')?.value || '-').trim(),
    option_d: (document.getElementById('q-d')?.value || '-').trim(),
    correct_option: document.getElementById('q-correct')?.value || 'A'
  }]);

  if (error) return showToast(error.message, true);
  e.target.reset();
  showToast('Sınav sorusu eklendi.');
  refreshAdminCourseItems();
}

async function refreshAdminCourseItems() {
  const courseId = document.getElementById('admin-target-course')?.value;
  const lesBox = document.getElementById('admin-lesson-items');
  const qBox = document.getElementById('admin-question-items');
  if (!courseId || !lesBox || !qBox) return;

  const [lRes, qRes] = await Promise.all([
    sb.from('lessons').select('*').eq('course_id', courseId).order('order_no', { ascending: true }),
    sb.from('quiz_questions').select('*').eq('course_id', courseId).order('created_at', { ascending: true })
  ]);

  lesBox.innerHTML = (lRes.data || []).map((l, i) => `
    <div class="flex items-center justify-between gap-2 py-1 border-b border-slate-100">
      <span>${i + 1}. ${escapeHtml(l.title)}</span>
      <button type="button" onclick="deleteLessonAdmin('${escapeJs(l.id)}')" class="text-red-600 font-bold">Sil</button>
    </div>
  `).join('') || `<div class="text-slate-400">Ders yok.</div>`;

  qBox.innerHTML = (qRes.data || []).map((q, i) => `
    <div class="flex items-center justify-between gap-2 py-1 border-b border-slate-100">
      <span class="truncate">${i + 1}. ${escapeHtml(q.question)} (${escapeHtml(q.correct_option)})</span>
      <button type="button" onclick="deleteQuestionAdmin('${escapeJs(q.id)}')" class="text-red-600 font-bold">Sil</button>
    </div>
  `).join('') || `<div class="text-slate-400">Soru yok.</div>`;
}

async function deleteLessonAdmin(id) {
  await sb.from('lessons').delete().eq('id', id);
  refreshAdminCourseItems();
}

async function deleteQuestionAdmin(id) {
  await sb.from('quiz_questions').delete().eq('id', id);
  refreshAdminCourseItems();
}

async function addFaqAdmin(e) {
  e.preventDefault();
  const question = (document.getElementById('faq-question')?.value || '').trim();
  const answer = (document.getElementById('faq-answer')?.value || '').trim();
  if (!question || !answer) return;
  await sb.from('faqs').insert([{ question, answer }]);
  e.target.reset();
  showToast('SSS eklendi.');
  await loadPublicCatalog();
  renderAdminMetaLists();
}

async function deleteFaqAdmin(id) {
  await sb.from('faqs').delete().eq('id', id);
  await loadPublicCatalog();
  renderAdminMetaLists();
}

async function addHighlightAdmin(e) {
  e.preventDefault();
  const title = (document.getElementById('feat-title')?.value || '').trim();
  const description = (document.getElementById('feat-desc')?.value || '').trim();
  const image_url = (document.getElementById('feat-image')?.value || '').trim();
  if (!title) return;
  await sb.from('highlights').insert([{ title, description, image_url }]);
  e.target.reset();
  showToast('Öne çıkan içerik eklendi.');
  await loadPublicCatalog();
  renderAdminMetaLists();
}

async function deleteHighlightAdmin(id) {
  await sb.from('highlights').delete().eq('id', id);
  await loadPublicCatalog();
  renderAdminMetaLists();
}

async function addAdAdmin(e) {
  e.preventDefault();
  const position = document.getElementById('ad-position')?.value || 'top';
  const title = (document.getElementById('ad-title')?.value || '').trim();
  const image_url = (document.getElementById('ad-image')?.value || '').trim();
  const target_url = (document.getElementById('ad-url')?.value || '').trim();
  if (!image_url) return;
  await sb.from('ads').insert([{ position, title, image_url, target_url }]);
  e.target.reset();
  showToast('Reklam eklendi.');
  await loadPublicCatalog();
  renderAdminMetaLists();
}

async function deleteAdAdmin(id) {
  await sb.from('ads').delete().eq('id', id);
  await loadPublicCatalog();
  renderAdminMetaLists();
}

function renderAdminMetaLists() {
  const catList = document.getElementById('admin-category-list');
  if (catList) {
    catList.innerHTML = categories.map(c => `
      <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-xs font-semibold">
        ${escapeHtml(c.name)}
        <button type="button" onclick="deleteCategoryAdmin('${escapeJs(c.id)}')" class="text-red-600 font-bold">×</button>
      </span>
    `).join('');
  }

  const faqList = document.getElementById('admin-faq-list');
  if (faqList) {
    faqList.innerHTML = faqs.map(f => `
      <div class="flex items-center justify-between gap-2 py-1 border-b border-slate-100">
        <span class="truncate">${escapeHtml(f.question)}</span>
        <button type="button" onclick="deleteFaqAdmin('${escapeJs(f.id)}')" class="text-red-600 font-bold">Sil</button>
      </div>
    `).join('');
  }

  const hiList = document.getElementById('admin-highlight-list');
  if (hiList) {
    hiList.innerHTML = highlights.map(h => `
      <div class="flex items-center justify-between gap-2 py-1 border-b border-slate-100">
        <span class="truncate">${escapeHtml(h.title)}</span>
        <button type="button" onclick="deleteHighlightAdmin('${escapeJs(h.id)}')" class="text-red-600 font-bold">Sil</button>
      </div>
    `).join('');
  }

  const adList = document.getElementById('admin-ad-list');
  if (adList) {
    adList.innerHTML = ads.map(a => `
      <div class="flex items-center justify-between gap-2 py-1 border-b border-slate-100">
        <span class="truncate">[${escapeHtml(a.position || 'top')}] ${escapeHtml(a.title || a.image_url)}</span>
        <button type="button" onclick="deleteAdAdmin('${escapeJs(a.id)}')" class="text-red-600 font-bold">Sil</button>
      </div>
    `).join('');
  }
}
