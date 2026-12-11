// =========================================================
// MS-SCHOOL | 3. KATALOG, ERİŞİM KURALI VE DERS ODASI
// =========================================================

let selectedCategoryFilter = 'ALL';
let selectedAudienceFilter = 'ALL';
let ytPlayerInstance = null;
let ytApiLoaded = false;
let lessonWatchTimer = null;
let watchedSeconds = 0;
let currentLessonVideoDone = false;

function canAccessCourse(course) {
  const audience = course?.audience_type || 'all';
  if (audience === 'all') return true;
  if (!student) return false;
  return student.user_type === audience;
}

function getAudienceBadge(audience) {
  if (audience === 'civil') return 'Sivil Katılımcı';
  if (audience === 'corporate') return 'Kurumsal Personel';
  return 'Herkese Açık';
}

function extractYouTubeId(url) {
  if (!url) return '';
  const match = String(url).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([A-Za-z0-9_-]{11})/);
  return match ? match[1] : '';
}

function ensureYouTubeApi() {
  if (ytApiLoaded || window.YT) {
    ytApiLoaded = true;
    return;
  }
  ytApiLoaded = true;
  const tag = document.createElement('script');
  tag.src = 'https://www.youtube.com/iframe_api';
  document.head.appendChild(tag);
}

async function loadCatalogData() {
  if (!sb) return;

  const [catRes, courseRes, faqRes] = await Promise.all([
    sb.from('categories').select('*').order('name', { ascending: true }),
    sb.from('courses').select('*').order('created_at', { ascending: false }),
    sb.from('faqs').select('*').order('created_at', { ascending: true })
  ]);

  categories = catRes.data || [];
  courses = courseRes.data || [];
  faqs = faqRes.data || [];

  renderCategoryPills();
  renderCourses();
  renderFaqs();
  if (typeof populateAdminSelects === 'function') {
    populateAdminSelects();
  }
}

function renderCategoryPills() {
  const container = document.getElementById('category-filter-bar');
  if (!container) return;

  const allNames = ['ALL', ...categories.map(c => c.name)];
  container.innerHTML = allNames.map(cat => {
    const active = selectedCategoryFilter === cat;
    const label = cat === 'ALL' ? 'Tüm Kategoriler' : cat;
    return `<button type="button" onclick="selectCategory('${escapeJs(cat)}')" class="px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
      active ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
    }">${escapeHtml(label)}</button>`;
  }).join('');
}

function selectCategory(cat) {
  selectedCategoryFilter = cat;
  renderCategoryPills();
  renderCourses();
}

function onAudienceFilterChange() {
  selectedAudienceFilter = document.getElementById('audience-filter-select')?.value || 'ALL';
  renderCourses();
}

function renderCourses() {
  const grid = document.getElementById('courses-grid');
  if (!grid) return;

  const searchTerm = (document.getElementById('course-search-input')?.value || '').trim().toLowerCase();

  const filtered = courses.filter(c => {
    const catOk = selectedCategoryFilter === 'ALL' || (c.category || 'Genel') === selectedCategoryFilter;
    const audOk = selectedAudienceFilter === 'ALL' || (c.audience_type || 'all') === selectedAudienceFilter;
    const textOk = !searchTerm ||
      String(c.title || '').toLowerCase().includes(searchTerm) ||
      String(c.description || '').toLowerCase().includes(searchTerm);
    return catOk && audOk && textOk;
  });

  if (!filtered.length) {
    grid.innerHTML = `<div class="col-span-full bg-white border border-slate-200 rounded-2xl p-8 text-center text-slate-500 text-sm">Seçilen kriterlere uygun eğitim bulunamadı.</div>`;
    return;
  }

  grid.innerHTML = filtered.map(c => {
    const allowed = canAccessCourse(c);
    const coverHtml = c.cover_image_url
      ? `<img src="${escapeHtml(c.cover_image_url)}" alt="${escapeHtml(c.title)}" class="w-full h-40 object-cover rounded-xl mb-3" />`
      : `<div class="w-full h-40 rounded-xl mb-3 bg-gradient-to-br from-slate-800 to-blue-900 flex items-center justify-center text-white font-bold text-lg px-4 text-center">${escapeHtml(c.title)}</div>`;

    return `
      <div class="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col justify-between">
        <div>
          ${coverHtml}
          <div class="flex items-center justify-between gap-2 mb-2">
            <span class="text-[11px] font-bold px-2.5 py-1 rounded-full bg-blue-50 text-blue-800">${escapeHtml(c.category || 'Genel')}</span>
            <span class="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">${escapeHtml(getAudienceBadge(c.audience_type))}</span>
          </div>
          <h3 class="font-bold text-slate-900 text-base mb-1">${escapeHtml(c.title)}</h3>
          <p class="text-xs text-slate-600 line-clamp-3 mb-3">${escapeHtml(c.description || 'Eğitim açıklaması yakında eklenecektir.')}</p>
        </div>
        <div class="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
          <span class="text-[11px] text-slate-500 font-semibold">Günlük Kota: ${Number(c.daily_limit || 5)} ders • Geçme: %${Number(c.passing_score || 70)}</span>
          <button type="button" onclick="openCourseClassroom('${escapeJs(c.id)}')" class="px-3.5 py-2 rounded-xl text-xs font-bold ${
            allowed ? 'bg-blue-900 hover:bg-blue-800 text-white' : 'bg-slate-200 text-slate-600'
          }">${allowed ? 'Eğitime Gir' : 'Erişim Kısıtlı'}</button>
        </div>
      </div>
    `;
  }).join('');
}

function renderFaqs() {
  const container = document.getElementById('faq-list');
  if (!container) return;

  if (!faqs.length) {
    container.innerHTML = `<div class="bg-white border border-slate-200 rounded-2xl p-5 text-sm text-slate-500">Henüz sıkça sorulan soru eklenmemiş.</div>`;
    return;
  }

  container.innerHTML = faqs.map(f => `
    <details class="bg-white border border-slate-200 rounded-2xl p-4 group">
      <summary class="font-bold text-sm text-slate-900 cursor-pointer list-none flex items-center justify-between">
        <span>${escapeHtml(f.question)}</span>
        <span class="text-slate-400 group-open:rotate-180 transition-transform">▼</span>
      </summary>
      <p class="mt-3 pt-3 border-t border-slate-100 text-xs sm:text-sm text-slate-600 leading-relaxed">${escapeHtml(f.answer)}</p>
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
    showToast(`Bu eğitim yalnızca "${getAudienceBadge(course.audience_type)}" hedef kitlesine açıktır.`, true);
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
    const initialRow = {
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
    const { data: created } = await sb.from('user_progress').insert([initialRow]).select().single();
    currentProgress = created || initialRow;
  } else {
    currentProgress = progRes.data;
  }

  navigateView('classroom');
  renderClassroomHeader();
  renderLessonList();
  selectLesson(0);
}

function renderClassroomHeader() {
  if (!currentCourse || !currentProgress) return;
  const completed = Array.isArray(currentProgress.completed_lessons) ? currentProgress.completed_lessons : [];
  const total = currentLessons.length;
  const pct = total > 0 ? Math.round((completed.length / total) * 100) : 0;

  const dailyUsed = currentProgress.daily_date === todayISO() ? Number(currentProgress.daily_count || 0) : 0;
  const dailyLimit = Number(currentCourse.daily_limit || 5);

  const titleEl = document.getElementById('classroom-course-title');
  const descEl = document.getElementById('classroom-course-desc');
  const resEl = document.getElementById('classroom-resources');
  const progEl = document.getElementById('classroom-progress-text');
  const quizBtn = document.getElementById('btn-start-quiz');

  if (titleEl) titleEl.textContent = currentCourse.title;
  if (descEl) descEl.textContent = currentCourse.description || '';
  if (resEl) {
    resEl.textContent = currentCourse.resources_text
      ? `Kaynaklar / Ek Materyaller: ${currentCourse.resources_text}`
      : '';
    resEl.classList.toggle('hidden', !currentCourse.resources_text);
  }
  if (progEl) {
    progEl.textContent = `Tamamlanan: ${completed.length}/${total} (%${pct}) • Bugünkü Kota: ${dailyUsed}/${dailyLimit}`;
  }
  if (quizBtn) {
    const allDone = total > 0 && completed.length >= total;
    quizBtn.disabled = !allDone;
    quizBtn.className = allDone
      ? 'px-4 py-2 rounded-xl text-xs font-bold bg-emerald-700 hover:bg-emerald-600 text-white'
      : 'px-4 py-2 rounded-xl text-xs font-bold bg-slate-200 text-slate-500 cursor-not-allowed';
  }
}

function renderLessonList() {
  const listEl = document.getElementById('classroom-lesson-list');
  if (!listEl) return;

  const completed = Array.isArray(currentProgress?.completed_lessons) ? currentProgress.completed_lessons : [];

  listEl.innerHTML = currentLessons.map((lesson, idx) => {
    const isDone = completed.includes(lesson.id);
    const isActive = idx === currentLessonIndex;
    return `
      <button type="button" onclick="selectLesson(${idx})" class="w-full text-left px-3.5 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 transition ${
        isActive ? 'bg-blue-900 text-white border-blue-900 font-bold' : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
      }">
        <span class="truncate">${idx + 1}. ${escapeHtml(lesson.title)}</span>
        <span class="shrink-0 text-[11px] font-bold ${isActive ? 'text-amber-300' : (isDone ? 'text-emerald-600' : 'text-slate-400')}">${isDone ? '✓' : '•'}</span>
      </button>
    `;
  }).join('');
}

function clearLessonTimers() {
  if (lessonWatchTimer) {
    clearInterval(lessonWatchTimer);
    lessonWatchTimer = null;
  }
}

function selectLesson(index) {
  clearLessonTimers();
  watchedSeconds = 0;
  currentLessonVideoDone = false;

  if (!currentLessons.length) {
    document.getElementById('lesson-title').textContent = 'Bu eğitime henüz ders eklenmemiş.';
    document.getElementById('lesson-content').textContent = '';
    document.getElementById('lesson-video-box').innerHTML = '';
    return;
  }

  currentLessonIndex = Math.max(0, Math.min(index, currentLessons.length - 1));
  const lesson = currentLessons[currentLessonIndex];
  const completed = Array.isArray(currentProgress?.completed_lessons) ? currentProgress.completed_lessons : [];
  const alreadyDone = completed.includes(lesson.id);

  document.getElementById('lesson-title').textContent = `${currentLessonIndex + 1}. ${lesson.title}`;
  document.getElementById('lesson-content').textContent = lesson.content || '';

  const videoBox = document.getElementById('lesson-video-box');
  const ytId = extractYouTubeId(lesson.video_url);

  if (ytId) {
    ensureYouTubeApi();
    videoBox.innerHTML = `<div id="yt-player-frame" class="w-full aspect-video rounded-xl overflow-hidden bg-black"></div>`;
    const mountPlayer = () => {
      if (window.YT && window.YT.Player) {
        ytPlayerInstance = new window.YT.Player('yt-player-frame', {
          videoId: ytId,
          playerVars: { rel: 0, modestbranding: 1 },
          events: {
            onStateChange: (ev) => {
              if (ev.data === window.YT.PlayerState.PLAYING) {
                startWatchCounter(lesson.id, true);
              } else if (ev.data === window.YT.PlayerState.ENDED) {
                currentLessonVideoDone = true;
                updateCompleteLessonButton(lesson.id, alreadyDone);
              }
            }
          }
        });
      }
    };
    if (window.YT && window.YT.Player) {
      mountPlayer();
    } else {
      window.onYouTubeIframeAPIReady = mountPlayer;
    }
    startWatchCounter(lesson.id, true);
  } else {
    videoBox.innerHTML = '';
    currentLessonVideoDone = true;
    startWatchCounter(lesson.id, false);
  }

  updateCompleteLessonButton(lesson.id, alreadyDone);
  renderLessonList();

  const prevBtn = document.getElementById('btn-prev-lesson');
  const nextBtn = document.getElementById('btn-next-lesson');
  if (prevBtn) prevBtn.disabled = currentLessonIndex === 0;
  if (nextBtn) nextBtn.disabled = currentLessonIndex >= currentLessons.length - 1;
}

function startWatchCounter(lessonId, hasVideo) {
  clearLessonTimers();
  const requiredSec = hasVideo ? 15 : 5;
  lessonWatchTimer = setInterval(() => {
    watchedSeconds += 1;
    if (watchedSeconds >= requiredSec) {
      currentLessonVideoDone = true;
      const completed = Array.isArray(currentProgress?.completed_lessons) ? currentProgress.completed_lessons : [];
      updateCompleteLessonButton(lessonId, completed.includes(lessonId));
    }
  }, 1000);
}

function updateCompleteLessonButton(lessonId, alreadyDone) {
  const btn = document.getElementById('btn-complete-lesson');
  if (!btn) return;

  if (alreadyDone) {
    btn.textContent = 'Ders Tamamlandı ✓';
    btn.disabled = true;
    btn.className = 'px-4 py-2 rounded-xl text-xs font-bold bg-emerald-100 text-emerald-800 cursor-default';
    return;
  }

  if (currentLessonVideoDone) {
    btn.textContent = 'Dersi Tamamlandı Olarak İşaretle';
    btn.disabled = false;
    btn.className = 'px-4 py-2 rounded-xl text-xs font-bold bg-blue-900 hover:bg-blue-800 text-white';
  } else {
    btn.textContent = 'İçeriği / Videoyu Tamamlayın';
    btn.disabled = true;
    btn.className = 'px-4 py-2 rounded-xl text-xs font-bold bg-slate-200 text-slate-500 cursor-not-allowed';
  }
}

async function completeCurrentLesson() {
  if (!currentCourse || !currentLessons[currentLessonIndex] || !currentProgress) return;
  const lesson = currentLessons[currentLessonIndex];
  const completed = Array.isArray(currentProgress.completed_lessons) ? [...currentProgress.completed_lessons] : [];

  if (completed.includes(lesson.id)) return;

  const today = todayISO();
  const dailyCount = currentProgress.daily_date === today ? Number(currentProgress.daily_count || 0) : 0;
  const dailyLimit = Number(currentCourse.daily_limit || 5);

  if (dailyCount >= dailyLimit) {
    showToast(`Günlük ders tamamlama kotanız (${dailyLimit} ders) doldu. Yarın devam edebilirsiniz.`, true);
    return;
  }

  completed.push(lesson.id);
  const nextDailyCount = dailyCount + 1;

  const { data, error } = await sb
    .from('user_progress')
    .update({
      completed_lessons: completed,
      daily_date: today,
      daily_count: nextDailyCount,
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
  renderClassroomHeader();
  renderLessonList();
  updateCompleteLessonButton(lesson.id, true);
  showToast('Ders tamamlandı olarak kaydedildi.');
}

function goPrevLesson() {
  if (currentLessonIndex > 0) selectLesson(currentLessonIndex - 1);
}

function goNextLesson() {
  if (currentLessonIndex < currentLessons.length - 1) selectLesson(currentLessonIndex + 1);
      }
