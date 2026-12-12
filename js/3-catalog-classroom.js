// =========================================================
// GRLR-ACADEMIC | 3. KATALOG, ÖNE ÇIKANLAR, SSS VE DERS ODASI
// Ne yapar: Öne çıkanları, kursları, SSS'yi, reklamları ve
// ders odasındaki video/metin/kota/tamamlama akışını yönetir.
// =========================================================

let selectedCategoryFilter = 'ALL';
let selectedAudienceFilter = 'ALL';
let lessonWatchTimer = null;
let watchedSeconds = 0;
let currentLessonReady = false;

function canAccessCourse(course) {
  const audience = course?.audience_type || 'all';
  if (audience === 'all') return true;
  if (!student) return false;
  return student.user_type === audience;
}

function getAudienceLabel(audience) {
  if (audience === 'civil') return 'Sivil Katılımcı';
  if (audience === 'corporate') return 'Kurumsal Personel';
  return 'Herkese Açık';
}

function extractYouTubeId(url) {
  if (!url) return '';
  const match = String(url).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([A-Za-z0-9_-]{11})/);
  return match ? match[1] : '';
}

async function loadPublicCatalog() {
  if (!sb) return;

  const [catRes, courseRes, faqRes, hiRes, adRes] = await Promise.all([
    sb.from('categories').select('*').order('name', { ascending: true }),
    sb.from('courses').select('*').order('created_at', { ascending: false }),
    sb.from('faqs').select('*').order('created_at', { ascending: true }),
    sb.from('highlights').select('*').order('created_at', { ascending: false }),
    sb.from('ads').select('*').order('created_at', { ascending: false })
  ]);

  categories = catRes.data || [];
  courses = courseRes.data || [];
  faqs = faqRes.data || [];
  highlights = hiRes.data || [];
  ads = adRes.data || [];

  renderHighlights();
  renderCategoryBar();
  renderCourses();
  renderFaqs();
  renderAds();

  if (typeof populateAdminSelects === 'function') {
    populateAdminSelects();
  }
}

function renderHighlights() {
  const box = document.getElementById('highlights-grid');
  if (!box) return;

  if (!highlights.length) {
    box.innerHTML = `<div class="col-span-full bg-white border border-slate-200 rounded-2xl p-5 text-xs text-slate-500">Henüz öne çıkan içerik eklenmemiş.</div>`;
    return;
  }

  box.innerHTML = highlights.map(item => `
    <div class="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-2.5">
      ${item.image_url ? `<img src="${escapeHtml(item.image_url)}" alt="${escapeHtml(item.title)}" class="w-full h-36 object-cover rounded-xl" />` : ''}
      <div class="font-extrabold text-slate-900 text-sm">${escapeHtml(item.title)}</div>
      <p class="text-xs text-slate-600 leading-relaxed">${escapeHtml(item.description || '')}</p>
    </div>
  `).join('');
}

function renderAds() {
  const topEl = document.getElementById('ads-slot-top');
  const midEl = document.getElementById('ads-slot-middle');

  const drawSlot = (target, list) => {
    if (!target) return;
    if (!list.length) {
      target.innerHTML = '';
      target.classList.add('hidden');
      return;
    }
    target.classList.remove('hidden');
    target.className = `grid grid-cols-1 ${list.length > 1 ? 'md:grid-cols-3' : 'md:grid-cols-1'} gap-3`;
    target.innerHTML = list.map(ad => {
      const inner = `
        <div class="bg-white border border-slate-200 rounded-2xl p-3 shadow-sm h-full flex flex-col justify-between gap-2">
          ${ad.image_url ? `<img src="${escapeHtml(ad.image_url)}" alt="${escapeHtml(ad.title || 'Reklam')}" class="w-full h-28 object-contain rounded-xl" />` : ''}
          <div class="text-xs font-bold text-slate-700 text-center">${escapeHtml(ad.title || 'Duyuru')}</div>
        </div>
      `;
      return ad.target_url
        ? `<a href="${escapeHtml(ad.target_url)}" target="_blank" rel="noopener noreferrer" class="block hover:opacity-95 transition">${inner}</a>`
        : inner;
    }).join('');
  };

  drawSlot(topEl, ads.filter(a => (a.position || 'top') === 'top'));
  drawSlot(midEl, ads.filter(a => a.position === 'middle'));
}

function renderCategoryBar() {
  const bar = document.getElementById('category-filter-bar');
  if (!bar) return;

  const list = ['ALL', ...categories.map(c => c.name)];
  bar.innerHTML = list.map(cat => {
    const active = selectedCategoryFilter === cat;
    const label = cat === 'ALL' ? 'Tüm Kategoriler' : cat;
    return `<button type="button" onclick="selectCategory('${escapeJs(cat)}')" class="px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
      active ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
    }">${escapeHtml(label)}</button>`;
  }).join('');
}

function selectCategory(cat) {
  selectedCategoryFilter = cat;
  renderCategoryBar();
  renderCourses();
}

function renderCourses() {
  const grid = document.getElementById('courses-grid');
  if (!grid) return;

  selectedAudienceFilter = document.getElementById('audience-filter-select')?.value || 'ALL';

  const filtered = courses.filter(c => {
    const catMatch = selectedCategoryFilter === 'ALL' || (c.category || 'Genel') === selectedCategoryFilter;
    const audMatch = selectedAudienceFilter === 'ALL' || (c.audience_type || 'all') === selectedAudienceFilter;
    return catMatch && audMatch;
  });

  if (!filtered.length) {
    grid.innerHTML = `<div class="col-span-full bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">Bu filtreye uygun eğitim bulunamadı.</div>`;
    return;
  }

  grid.innerHTML = filtered.map(c => {
    const allowed = canAccessCourse(c);
    return `
      <div class="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col justify-between gap-3">
        <div class="space-y-2.5">
          ${c.cover_image_url
            ? `<img src="${escapeHtml(c.cover_image_url)}" alt="${escapeHtml(c.title)}" class="w-full h-40 object-cover rounded-xl" />`
            : `<div class="w-full h-40 rounded-xl bg-gradient-to-br from-slate-800 to-blue-900 text-white font-extrabold flex items-center justify-center p-4 text-center">${escapeHtml(c.title)}</div>`
          }
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-bold px-2.5 py-1 rounded-full bg-blue-50 text-blue-900">${escapeHtml(c.category || 'Genel')}</span>
            <span class="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">${escapeHtml(getAudienceLabel(c.audience_type))}</span>
          </div>
          <h3 class="font-extrabold text-slate-900 text-base">${escapeHtml(c.title)}</h3>
          <p class="text-xs text-slate-600 leading-relaxed">${escapeHtml(c.description || '')}</p>
          ${c.resources_text ? `<div class="text-[11px] bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-2.5"><strong>Kaynaklar:</strong> ${escapeHtml(c.resources_text)}</div>` : ''}
        </div>

        <div class="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
          <span class="text-[11px] text-slate-500 font-semibold">Günlük Kota: ${Number(c.daily_limit || 5)} • Baraj: %${Number(c.passing_score || 70)}</span>
          <button type="button" onclick="openCourseClassroom('${escapeJs(c.id)}')" class="px-3.5 py-2 rounded-xl text-xs font-bold ${
            allowed ? 'bg-blue-900 hover:bg-blue-800 text-white' : 'bg-slate-200 text-slate-600'
          }">${allowed ? 'Eğitime Gir' : 'Kısıtlı'}</button>
        </div>
      </div>
    `;
  }).join('');
}

function renderFaqs() {
  const listEl = document.getElementById('faq-list');
  if (!listEl) return;

  if (!faqs.length) {
    listEl.innerHTML = `<div class="bg-white border border-slate-200 rounded-2xl p-4 text-xs text-slate-500">Henüz soru eklenmemiş.</div>`;
    return;
  }

  listEl.innerHTML = faqs.map((f, idx) => `
    <details class="bg-white border border-slate-200 rounded-2xl p-4" ${idx === 0 ? 'open' : ''}>
      <summary class="font-bold text-sm text-slate-900 cursor-pointer">${escapeHtml(f.question)}</summary>
      <p class="mt-2 pt-2 border-t border-slate-100 text-xs sm:text-sm text-slate-600 leading-relaxed">${escapeHtml(f.answer)}</p>
    </details>
  `).join('');
}

async function openCourseClassroom(courseId) {
  const course = courses.find(c => String(c.id) === String(courseId));
  if (!course) return;

  if (!student) {
    showToast('Eğitime başlamak için önce kullanıcı girişi yapın.', true);
    openAuthModal();
    return;
  }

  if (!canAccessCourse(course)) {
    showToast(`Bu eğitim yalnızca "${getAudienceLabel(course.audience_type)}" grubuna açıktır.`, true);
    return;
  }

  currentCourse = course;
  currentLessonIndex = 0;

  const [lessonsRes, progRes] = await Promise.all([
    sb.from('lessons').select('*').eq('course_id', course.id).order('order_no', { ascending: true }),
    sb.from('user_progress').select('*').eq('course_id', course.id).eq('sicil_no', student.sicil_no).maybeSingle()
  ]);

  currentLessons = lessonsRes.data || [];

  if (!progRes.data) {
    const newRow = {
      course_id: course.id,
      sicil_no: student.sicil_no,
      full_name: student.full_name,
      rank: student.rank || '',
      email: student.email || '',
      phone: student.phone || '',
      bio: student.bio || '',
      completed_lessons: [],
      daily_date: todayISO(),
      daily_count: 0,
      best_score: 0,
      passed: false,
      is_valid: true
    };
    const { data: created } = await sb.from('user_progress').insert([newRow]).select().single();
    currentProgress = created || newRow;
  } else {
    currentProgress = progRes.data;
  }

  document.getElementById('classroom-panel')?.classList.remove('hidden');
  document.getElementById('classroom-panel')?.scrollIntoView({ behavior: 'smooth' });
  updateClassroomStatus();
  renderClassroomLessons();
  selectLesson(0);
}

function closeClassroom() {
  clearInterval(lessonWatchTimer);
  document.getElementById('classroom-panel')?.classList.add('hidden');
}

function updateClassroomStatus() {
  if (!currentCourse || !currentProgress) return;
  const doneIds = Array.isArray(currentProgress.completed_lessons) ? currentProgress.completed_lessons : [];
  const total = currentLessons.length;
  const dailyUsed = currentProgress.daily_date === todayISO() ? Number(currentProgress.daily_count || 0) : 0;
  const dailyLimit = Number(currentCourse.daily_limit || 5);

  document.getElementById('classroom-course-title').textContent = currentCourse.title;
  document.getElementById('classroom-progress-summary').textContent =
    `Tamamlanan Ders: ${doneIds.length}/${total} • Bugünkü Kota: ${dailyUsed}/${dailyLimit} • Geçme Notu: %${Number(currentCourse.passing_score || 70)}`;

  const quizBtn = document.getElementById('btn-open-quiz');
  if (quizBtn) {
    const allDone = total > 0 && doneIds.length >= total;
    quizBtn.disabled = !allDone;
    quizBtn.className = allDone
      ? 'px-4 py-2 rounded-xl text-xs font-bold bg-emerald-700 hover:bg-emerald-600 text-white'
      : 'px-4 py-2 rounded-xl text-xs font-bold bg-slate-200 text-slate-500 cursor-not-allowed';
  }
}

function renderClassroomLessons() {
  const listEl = document.getElementById('classroom-lesson-list');
  if (!listEl) return;
  const doneIds = Array.isArray(currentProgress?.completed_lessons) ? currentProgress.completed_lessons : [];

  listEl.innerHTML = currentLessons.map((les, idx) => {
    const isDone = doneIds.includes(les.id);
    const active = idx === currentLessonIndex;
    return `
      <button type="button" onclick="selectLesson(${idx})" class="w-full text-left px-3.5 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
        active ? 'bg-blue-900 text-white border-blue-900 font-bold' : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
      }">
        <span class="truncate">${idx + 1}. ${escapeHtml(les.title)}</span>
        <span class="font-bold ${active ? 'text-amber-300' : (isDone ? 'text-emerald-600' : 'text-slate-400')}">${isDone ? '✓' : '•'}</span>
      </button>
    `;
  }).join('');
}

function selectLesson(index) {
  clearInterval(lessonWatchTimer);
  watchedSeconds = 0;
  currentLessonReady = false;

  if (!currentLessons.length) {
    document.getElementById('active-lesson-title').textContent = 'Bu eğitime henüz ders eklenmemiş.';
    document.getElementById('active-lesson-content').textContent = '';
    document.getElementById('active-lesson-video-wrap').innerHTML = '';
    return;
  }

  currentLessonIndex = Math.max(0, Math.min(index, currentLessons.length - 1));
  const lesson = currentLessons[currentLessonIndex];
  const doneIds = Array.isArray(currentProgress?.completed_lessons) ? currentProgress.completed_lessons : [];
  const alreadyDone = doneIds.includes(lesson.id);

  document.getElementById('active-lesson-title').textContent = `${currentLessonIndex + 1}. ${lesson.title}`;
  document.getElementById('active-lesson-content').textContent = lesson.content || '';

  const videoWrap = document.getElementById('active-lesson-video-wrap');
  const ytId = extractYouTubeId(lesson.video_url);

  if (ytId) {
    videoWrap.innerHTML = `
      <iframe class="w-full aspect-video rounded-xl bg-black"
        src="https://www.youtube.com/embed/${ytId}?rel=0&modestbranding=1"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowfullscreen></iframe>
    `;
  } else {
    videoWrap.innerHTML = '';
  }

  // Ders inceleme süresi dolunca tamamlama butonunu açar
  const neededSec = ytId ? 15 : 5;
  lessonWatchTimer = setInterval(() => {
    watchedSeconds += 1;
    if (watchedSeconds >= neededSec) {
      currentLessonReady = true;
      updateLessonActionButton(alreadyDone);
      clearInterval(lessonWatchTimer);
    }
  }, 1000);

  updateLessonActionButton(alreadyDone);
  renderClassroomLessons();

  document.getElementById('btn-prev-lesson').disabled = currentLessonIndex === 0;
  document.getElementById('btn-next-lesson').disabled = currentLessonIndex >= currentLessons.length - 1;
}

function updateLessonActionButton(alreadyDone) {
  const btn = document.getElementById('btn-complete-lesson');
  if (!btn) return;

  if (alreadyDone) {
    btn.textContent = 'Ders Tamamlandı ✓';
    btn.disabled = true;
    btn.className = 'px-4 py-2 rounded-xl text-xs font-bold bg-emerald-100 text-emerald-800 cursor-default';
    return;
  }

  if (currentLessonReady) {
    btn.textContent = 'Dersi Tamamlandı Olarak Kaydet';
    btn.disabled = false;
    btn.className = 'px-4 py-2 rounded-xl text-xs font-bold bg-blue-900 hover:bg-blue-800 text-white';
  } else {
    btn.textContent = 'İçeriği / Videoyu İnceleyin...';
    btn.disabled = true;
    btn.className = 'px-4 py-2 rounded-xl text-xs font-bold bg-slate-200 text-slate-500 cursor-not-allowed';
  }
}

async function markCurrentLessonCompleted() {
  if (!currentCourse || !currentLessons[currentLessonIndex] || !currentProgress) return;
  const lesson = currentLessons[currentLessonIndex];
  const doneIds = Array.isArray(currentProgress.completed_lessons) ? [...currentProgress.completed_lessons] : [];
  if (doneIds.includes(lesson.id)) return;

  const today = todayISO();
  const dailyUsed = currentProgress.daily_date === today ? Number(currentProgress.daily_count || 0) : 0;
  const dailyLimit = Number(currentCourse.daily_limit || 5);

  if (dailyUsed >= dailyLimit) {
    showToast(`Günlük ders kotanız (${dailyLimit} ders) doldu. Yarın devam edebilirsiniz.`, true);
    return;
  }

  doneIds.push(lesson.id);

  const { data, error } = await sb
    .from('user_progress')
    .update({
      completed_lessons: doneIds,
      daily_date: today,
      daily_count: dailyUsed + 1,
      updated_at: new Date().toISOString()
    })
    .eq('id', currentProgress.id)
    .select()
    .single();

  if (error) {
    showToast(`İlerleme kaydedilemedi: ${error.message}`, true);
    return;
  }

  currentProgress = data;
  updateClassroomStatus();
  renderClassroomLessons();
  updateLessonActionButton(true);
  showToast('Ders tamamlandı.');
}

function prevLesson() {
  if (currentLessonIndex > 0) selectLesson(currentLessonIndex - 1);
}

function nextLesson() {
  if (currentLessonIndex < currentLessons.length - 1) selectLesson(currentLessonIndex + 1);
}
