// =========================================================
// MS-SCHOOL | 2. KULLANICI GİRİŞİ, PROFİL VE BAŞVURU
// =========================================================

function toggleSidebar(forceState) {
  const drawer = document.getElementById('side-drawer');
  const backdrop = document.getElementById('drawer-backdrop');
  if (!drawer) return;

  const isOpen = !drawer.classList.contains('translate-x-full');
  const nextOpen = typeof forceState === 'boolean' ? forceState : !isOpen;

  if (nextOpen) {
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
  const badge = document.getElementById('active-user-badge');

  if (student && student.sicil_no) {
    if (topAuthBtn) topAuthBtn.textContent = formatDisplayName(student) || student.sicil_no;
    menuProfileBtn?.classList.remove('hidden');
    menuCertsBtn?.classList.remove('hidden');
    menuLogoutBtn?.classList.remove('hidden');
    if (badge) {
      badge.classList.remove('hidden');
      badge.textContent = `${student.user_type === 'civil' ? 'Sivil' : 'Kurumsal'} • ${student.sicil_no}`;
    }
  } else {
    if (topAuthBtn) topAuthBtn.textContent = 'Kullanıcı Girişi';
    menuProfileBtn?.classList.add('hidden');
    menuCertsBtn?.classList.add('hidden');
    menuLogoutBtn?.classList.add('hidden');
    badge?.classList.add('hidden');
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
  const typeEl = document.getElementById('login-user-type');
  const idLabel = document.getElementById('login-id-label');
  const idInput = document.getElementById('login-sicil');
  const rankInput = document.getElementById('login-rank');

  const isCivil = typeEl?.value === 'civil';
  if (idLabel) {
    idLabel.textContent = isCivil ? 'T.C. Kimlik Numarası (11 Hane)' : 'Kurumsal Sicil Numarası';
  }
  if (idInput) {
    idInput.placeholder = isCivil ? '11 haneli T.C. Kimlik No' : 'Örn: 123456';
  }
  if (rankInput && isCivil && !rankInput.value.trim()) {
    rankInput.value = 'Sivil';
  }
}

async function handleStudentLogin(e) {
  e.preventDefault();

  const userType = document.getElementById('login-user-type')?.value || 'corporate';
  const rawId = document.getElementById('login-sicil')?.value || '';
  const rank = (document.getElementById('login-rank')?.value || '').trim();
  const fullName = (document.getElementById('login-fullname')?.value || '').trim();
  const sicilNo = normalizeSicil(rawId);

  if (!sicilNo || !fullName) {
    showToast('Lütfen kimlik numarası ve ad soyad bilgilerini girin.', true);
    return;
  }

  if (userType === 'civil' && !isValidTcKimlik(sicilNo)) {
    showToast('Geçerli bir 11 haneli T.C. Kimlik Numarası girin.', true);
    return;
  }

  if (REQUIRE_ALLOWLIST && sb) {
    try {
      const { data, error } = await sb
        .from('allowed_students')
        .select('*')
        .eq('sicil_no', sicilNo)
        .maybeSingle();

      if (error) {
        showToast(`İzin listesi kontrol edilemedi: ${error.message}`, true);
        return;
      }

      if (!data) {
        showToast('Bu T.C. / Sicil numarası izinli listede değil. Başvuru formundan talep gönderebilirsiniz.', true);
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
    } catch (err) {
      showToast('Giriş sırasında bağlantı hatası oluştu.', true);
      return;
    }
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

  localStorage.setItem('msb_student', JSON.stringify(student));
  updateAuthUI();
  closeAuthModal();
  fillProfileForm();
  showToast(`Hoş geldiniz, ${formatDisplayName(student)}`);

  if (typeof renderCourses === 'function') renderCourses();
}

function logoutStudent() {
  student = null;
  localStorage.removeItem('msb_student');
  updateAuthUI();
  toggleSidebar(false);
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
  setVal('prof-type', student.user_type === 'civil' ? 'Sivil Katılımcı' : 'Kurumsal Personel');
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

  const updated = {
    ...student,
    rank: (document.getElementById('prof-rank')?.value || '').trim(),
    full_name: (document.getElementById('prof-fullname')?.value || student.full_name).trim(),
    email: (document.getElementById('prof-email')?.value || '').trim(),
    phone: (document.getElementById('prof-phone')?.value || '').trim(),
    bio: (document.getElementById('prof-bio')?.value || '').trim()
  };

  student = updated;
  localStorage.setItem('msb_student', JSON.stringify(student));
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

    await sb
      .from('user_progress')
      .update({
        rank: student.rank,
        full_name: student.full_name,
        email: student.email,
        phone: student.phone,
        bio: student.bio
      })
      .eq('sicil_no', student.sicil_no);
  }

  showToast('Profil bilgileriniz güncellendi.');
}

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
    showToast('Lütfen ad soyad ve mesaj/başvuru alanını doldurun.', true);
    return;
  }

  if (!sb) {
    showToast('Veritabanı bağlantısı aktif değil.', true);
    return;
  }

  const { error } = await sb.from('support_messages').insert([payload]);
  if (error) {
    showToast(`Başvuru kaydedilemedi: ${error.message}`, true);
    return;
  }

  const tgText = [
    '📩 Yeni Başvuru / İletişim Mesajı (Ms-school)',
    `Konu: ${payload.topic}`,
    `Ad Soyad: ${formatDisplayName(payload) || payload.full_name}`,
    payload.sicil_no ? `T.C. / Sicil: ${payload.sicil_no}` : null,
    payload.phone ? `Telefon: ${payload.phone}` : null,
    payload.email ? `E-posta: ${payload.email}` : null,
    `Mesaj: ${payload.message}`
  ].filter(Boolean).join('\n');

  await notifyTelegram(tgText);

  e.target.reset();
  showToast('Başvurunuz / mesajınız alındı ve yöneticilere iletildi.');
  if (adminUnlocked && typeof loadSupportMessages === 'function') {
    loadSupportMessages();
  }
}
