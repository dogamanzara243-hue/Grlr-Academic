// =========================================================
// GRLR-ACADEMIC | 7. GÖRÜNÜM GEÇİŞLERİ VE BAŞLATMA
// Ne yapar: Sekmeleri açıp kapatır, ?cert= parametresini
// kontrol eder ve uygulama verilerini başlatır.
// Yeni sekme eklerseniz NAV_VIEWS listesine ekleyin.
// =========================================================

const NAV_VIEWS = [
  { id: 'home', elementId: 'tab-catalog', requiresAuth: false, requiresAdmin: false },
  { id: 'courses', elementId: 'tab-catalog', requiresAuth: false, requiresAdmin: false },
  { id: 'profile', elementId: 'tab-profile', requiresAuth: true, requiresAdmin: false },
  { id: 'my-certs', elementId: 'tab-my-certs', requiresAuth: true, requiresAdmin: false },
  { id: 'verify', elementId: 'tab-verify', requiresAuth: false, requiresAdmin: false },
  { id: 'admin', elementId: 'tab-admin', requiresAuth: false, requiresAdmin: true }
];

function navigateView(viewId) {
  const target = NAV_VIEWS.find(v => v.id === viewId) || NAV_VIEWS[0];

  if (target.requiresAuth && !student) {
    showToast('Bu ekran için önce kullanıcı girişi yapın.', true);
    openAuthModal();
    return;
  }

  if (target.requiresAdmin && !adminUnlocked) {
    showToast('Yönetici paneli için önce giriş yapın.', true);
    openAdminLoginModal();
    return;
  }

  // Tüm sekmeleri gizle
  ['tab-catalog', 'tab-profile', 'tab-my-certs', 'tab-verify', 'tab-admin'].forEach(id => {
    document.getElementById(id)?.classList.add('hidden');
  });

  // Hedef sekmeyi aç
  document.getElementById(target.elementId)?.classList.remove('hidden');

  // Ana sayfa / eğitimler kaydırması
  if (viewId === 'courses') {
    document.getElementById('courses-section')?.scrollIntoView({ behavior: 'smooth' });
  } else if (viewId === 'profile') {
    fillProfileForm();
  } else if (viewId === 'my-certs') {
    loadMyCertificates();
  } else if (viewId === 'admin') {
    refreshAllAdminLists();
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

document.addEventListener('DOMContentLoaded', async () => {
  initSupabaseClient();
  populateContactTopics();
  updateAuthUI();
  renderTelegramStatus();
  await loadPublicCatalog();

  const params = new URLSearchParams(window.location.search);
  const certParam = params.get('cert');
  if (certParam) {
    const input = document.getElementById('verify-cert-input');
    if (input) input.value = certParam;
    navigateView('verify');
    await verifyCertificateCode(certParam);
  }
});
