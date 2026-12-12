// =========================================================
// GRLR-ACADEMIC | 2. GİRİŞ, PROFİL, MENÜ VE İLETİŞİM
// Ne yapar: Katılımcı giriş/çıkışını, profil düzenlemeyi,
// sol menüyü ve konu/anket/görüş/başvuru gönderimini yönetir.
// Yeni iletişim konusu eklemek için CONTACT_TOPICS dizisine ekleyin.
// =========================================================

const CONTACT_TOPICS = [
  'Eğitim Katılım Başvurusu',
  'Görüş ve Öneri',
  'Anket / Geri Bildirim',
  'Teknik Destek',
  'Genel Soru'
];

function populateContactTopics() {
  const selectEl = document.getElementById('sup-topic');
  if (!selectEl) return;
  selectEl.innerHTML = CONTACT_TOPICS.map(topic =>
    `<option value="${escapeHtml(topic)}">${escapeHtml(topic)}</option>`
  ).join('');
}

function toggleSidebar(forceOpen) {
  const drawer = document.getElementById('side-drawer');
  const backdrop = document.getElementById('drawer-backdrop');
  if (!drawer) return;

  const isCurrentlyOpen = !drawer.classList.contains('translate-x-full');
  const shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : !isCurrentlyOpen;

  if (shouldOpen) {
    drawer.classList.remove('translate-x-full');
    backdrop?.classList.remove('hidden');
  } else {
    drawer.classList.add('translate-x-full');
    backdrop?.classList.add('hidden');
  }
}

function updateAuthUI() {
  const topAuthBtn = document.getElementById('btn-top-auth');
  const menuProfileBtn = document.getElementById('menu-btn-profile');
  const menuCertsBtn = document.getElementById('menu-btn-certs');
  const menuLogoutBtn = document.getElementById('menu-btn-logout');
  const drawerUserLabel = document.getElementById('drawer-user-info');

  if (student && student.sicil_no) {
    if (topAuthBtn) {
      topAuthBtn.textContent = formatDisplayName(student) || student.sicil_no;
    }
    menuProfileBtn?.classList.remove('hidden');
    menuCertsBtn?.classList.remove('hidden');
    menuLogoutBtn?.classList.remove('hidden');
    if (drawerUserLabel) {
      const roleText = student.user_type === 'civil' ? 'Sivil Katılımcı' : 'Kurumsal Personel';
      drawerUserLabel.textContent = `${roleText} • ${student.sicil_no}`;
    }
  } else {
    if (topAuthBtn) topAuthBtn.textContent = 'Kullanıcı Girişi';
    menuProfileBtn?.classList.add('hidden');
    menuCertsBtn?.classList.add('hidden');
    menuLogoutBtn?.classList.add('hidden');
    if (drawerUserLabel) drawerUserLabel.textContent = 'Misafir Oturumu';
  }
}

function openAuthModal() {
  if (student && student.sicil_no) {
    navigateView('profile');
    return;
  }
  document.getElementById('auth-modal')?.classList.remove('hidden');
}

function closeAuthModal() {
  document.getElementById('auth-modal')?.classList.add('hidden');
}

function onLoginTypeChange() {
  const typeEl = document.getElementById('login-usertype');
  const idLabel = document.getElementById('login-id-label');
  const idInput = document.getElementById('login-sicil');
  const rankInput = document.getElementById('login-rank');

  const isCivil = typeEl?.value === 'civil';
  if (idLabel) {
    idLabel.textContent = isCivil ? 'T.C. Kimlik Numarası (11 Hane)' : 'Kurumsal Sicil Numarası';
  }
  if (idInput) {
    idInput.placeholder = isCivil ? '11 haneli T.C. Kimlik No' : 'Örn: 2025-104';
  }
  if (rankInput && isCivil && !rankInput.value.trim()) {
    rankInput.value = 'Sivil';
  }
}

// İlk giriş sade tutulur: Sicil/T.C., Rütbe/Unvan ve Ad Soyad
async function handleStudentLogin(e) {
  e.preventDefault();

  const userType = document.getElementById('login-usertype')?.value || 'corporate';
  const rawId = document.getElementById('login-sicil')?.value || '';
  const rank = (document.getElementById('login-rank')?.value || '').trim();
  const fullName = (document.getElementById('login-fullname')?.value || '').trim();
  const sicilNo = normalizeSicil(rawId);

  if (!sicilNo || !fullName) {
    showToast('Lütfen kimlik/sicil numarası ve ad soyad bilgilerini girin.', true);
    return;
  }

  if (userType === 'civil' && !isValidTcKimlik(sicilNo)) {
    showToast('Geçerli bir 11 haneli T.C. Kimlik Numarası girin.', true);
    return;
  }

  if (REQUIRE_ALLOWLIST && sb) {
    const { data, error } = await sb
      .from('allowed_students')
      .select('*')
      .eq('sicil_no', sicilNo)
      .maybeSingle();

    if (error) {
      showToast(`İzin listesi kontrol edilemedi: ${error.message}`, true);
      return;
    }

    if (!data || data.is_active === false) {
      showToast('Bu T.C. / Sicil numarası henüz izinli değil. İletişim / Başvuru bölümünden talep gönderebilirsiniz.', true);
      return;
    }

    student = {
      sicil_no: sicilNo,
      full_name: fullName || data.full_name,
      rank: rank || data.rank || (userType === 'civil' ? 'Sivil' : ''),
      user_type: data.user_type || userType,
      email: data.email || '',
      phone: data.phone || '',
      bio: data.bio || ''
    };
  } else {
    student = {
      sicil_no: sicilNo,
      full_name: fullName,
      rank: rank || (userType === 'civil' ? 'Sivil' : ''),
      user_type: userType,
      email: '',
      phone: '',
      bio: ''
    };
  }

  localStorage.setItem('grlr_student', JSON.stringify(student));
  updateAuthUI();
  closeAuthModal();
  fillProfileForm();
  showToast(`Hoş geldiniz, ${formatDisplayName(student)}`);

  if (typeof renderCourses === 'function') renderCourses();
}

function logoutStudent() {
  student = null;
  localStorage.removeItem('grlr_student');
  updateAuthUI();
  navigateView('home');
  showToast('Oturum kapatıldı.');
}

function fillProfileForm() {
  if (!student) return;
  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val || '';
  };
  setVal('prof-sicil', student.sicil_no);
  setVal('prof-usertype', student.user_type === 'civil' ? 'Sivil Katılımcı' : 'Kurumsal Personel');
  setVal('prof-rank', student.rank);
  setVal('prof-fullname', student.full_name);
  setVal('prof-email', student.email);
  setVal('prof-phone', student.phone);
  setVal('prof-bio', student.bio);
}

async function handleProfileSave(e) {
  e.preventDefault();
  if (!student) {
    showToast('Önce kullanıcı girişi yapın.', true);
    return;
  }

  student = {
    ...student,
    rank: (document.getElementById('prof-rank')?.value || '').trim(),
    full_name: (document.getElementById('prof-fullname')?.value || student.full_name).trim(),
    email: (document.getElementById('prof-email')?.value || '').trim(),
    phone: (document.getElementById('prof-phone')?.value || '').trim(),
    bio: (document.getElementById('prof-bio')?.value || '').trim()
  };

  localStorage.setItem('grlr_student', JSON.stringify(student));
  updateAuthUI();

  if (sb) {
    await sb
      .from('allowed_students')
      .update({
        rank: student.rank,
        full_name: student.full_name,
        email: student.email,
        phone: student.phone,
        bio: student.bio
      })
      .eq('sicil_no', student.sicil_no);
  }

  showToast('Profil bilgileriniz kaydedildi.');
}

// İletişim / Başvuru / Görüş-Öneri / Anket gönderimi
async function handleSupportSubmit(e) {
  e.preventDefault();

  const payload = {
    full_name: (document.getElementById('sup-fullname')?.value || '').trim(),
    sicil_no: normalizeSicil(document.getElementById('sup-sicil')?.value || ''),
    rank: (document.getElementById('sup-rank')?.value || '').trim(),
    email: (document.getElementById('sup-email')?.value || '').trim(),
    phone: (document.getElementById('sup-phone')?.value || '').trim(),
    bio: (document.getElementById('sup-bio')?.value || '').trim(),
    topic: (document.getElementById('sup-topic')?.value || 'Eğitim Katılım Başvurusu').trim(),
    message: (document.getElementById('sup-message')?.value || '').trim(),
    status: 'Bekliyor'
  };

  if (!payload.full_name || !payload.message) {
    showToast('Lütfen ad soyad ve mesaj alanını doldurun.', true);
    return;
  }

  if (!sb) {
    showToast('Veritabanı bağlantısı aktif değil.', true);
    return;
  }

  const { error } = await sb.from('support_messages').insert([payload]);
  if (error) {
    showToast(`Kayıt gönderilemedi: ${error.message}`, true);
    return;
  }

  const tgText = [
    `📩 ${PORTAL_NAME} — Yeni Mesaj / Başvuru`,
    `Konu: ${payload.topic}`,
    `Kişi: ${formatDisplayName(payload) || payload.full_name}`,
    payload.sicil_no ? `T.C. / Sicil: ${payload.sicil_no}` : null,
    payload.phone ? `Telefon: ${payload.phone}` : null,
    payload.email ? `E-posta: ${payload.email}` : null,
    payload.bio ? `Not/Birim: ${payload.bio}` : null,
    `İçerik: ${payload.message}`
  ].filter(Boolean).join('\n');

  await notifyTelegram(tgText);

  e.target.reset();
  populateContactTopics();
  showToast('Mesajınız kaydedildi ve Telegram kanalına iletildi.');
  if (adminUnlocked && typeof loadSupportMessages === 'function') {
    loadSupportMessages();
  }
                    }
