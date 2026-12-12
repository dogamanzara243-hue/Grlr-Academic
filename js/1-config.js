// =========================================================
// GRLR-ACADEMIC | 1. GENEL AYARLAR VE YARDIMCI FONKSİYONLAR
// Ne yapar: Supabase istemcisini başlatır, ortak değişkenleri
// tutar, tarih/metin düzenler ve Telegram bildirimi gönderir.
// =========================================================

const PORTAL_NAME = 'Grlr-Academic';
const PORTAL_BASE_URL = 'https://dogamanzara243-hue.github.io/Grlr-Academic/';

// Herkese açık Supabase proje adresi ve anon/publishable anahtarı
const DEFAULT_SUPABASE_URL = 'https://ihcsdndxmxafafdqkpap.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_yOYQ53T5tj9mY9ScnpHCGQ_6Pv-m0tV';

// İzinli liste kontrolü açık mı? (true = sadece listedekiler veya onaylananlar girebilir)
const REQUIRE_ALLOWLIST = true;

// Katılım listesinde sayfa başına gösterilecek kişi sayısı
const PAGE_SIZE_20 = 20;

// Uygulama genelinde kullanılan ortak veriler
let sb = null;
let courses = [];
let categories = [];
let faqs = [];
let highlights = [];
let ads = [];
let currentCourse = null;
let currentLessons = [];
let currentLessonIndex = 0;
let currentProgress = null;
let adminUnlocked = false;

// Giriş yapan katılımcı bilgisi (tarayıcıda saklanır)
let student = JSON.parse(localStorage.getItem('grlr_student') || 'null');

function getSavedSupabaseConfig() {
  const rawUrl = (localStorage.getItem('grlr_sb_url') || '').trim();
  const rawKey = (localStorage.getItem('grlr_sb_key') || '').trim();

  const url = rawUrl && !rawUrl.includes('YOUR-PROJECT') && !rawUrl.includes('PROJE-IDNIZ')
    ? rawUrl
    : DEFAULT_SUPABASE_URL.trim();

  const key = rawKey && !rawKey.includes('ANON-KEYINIZ')
    ? rawKey
    : DEFAULT_SUPABASE_ANON_KEY.trim();

  return { url, key };
}

function initSupabaseClient() {
  const { url, key } = getSavedSupabaseConfig();
  if (window.supabase && url && key) {
    sb = window.supabase.createClient(url, key);
  } else {
    sb = null;
  }
  return sb;
}

// Sicil veya T.C. numarasını boşluksuz ve büyük harfli standart hale getirir
function normalizeSicil(val) {
  return String(val ?? '').trim().toUpperCase();
}

// 11 haneli T.C. Kimlik Numarası doğrulaması
function isValidTcKimlik(tc) {
  const clean = String(tc ?? '').replace(/\D/g, '');
  if (!/^[1-9][0-9]{10}$/.test(clean)) return false;
  const digits = clean.split('').map(Number);
  const oddSum = digits[0] + digits[2] + digits[4] + digits[6] + digits[8];
  const evenSum = digits[1] + digits[3] + digits[5] + digits[7];
  const d10 = ((oddSum * 7) - evenSum) % 10;
  if (d10 !== digits[9]) return false;
  const d11 = (digits.slice(0, 10).reduce((acc, n) => acc + n, 0)) % 10;
  return d11 === digits[10];
}

// Bugünün tarihini YYYY-AA-GG olarak döndürür
function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// Tarihi GG.AA.YYYY formatında gösterir
function formatDateTR(dateInput) {
  if (!dateInput) return '-';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return String(dateInput);
  return d.toLocaleDateString('tr-TR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
}

// Rütbe/unvan ve ad soyadı birleştirir
function formatDisplayName(userObj) {
  if (!userObj) return '';
  const rank = String(userObj.rank || '').trim();
  const name = String(userObj.full_name || '').trim();
  return rank ? `${rank} ${name}`.trim() : name;
}

// HTML güvenlik temizliği
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Satır içi JS tırnak temizliği
function escapeJs(str) {
  return String(str ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '');
}

// Sağ altta kısa bilgi/hata mesajı gösterir
function showToast(message, isError = false) {
  const box = document.getElementById('toast-box');
  if (!box) return;
  box.textContent = message;
  box.className = `fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-xl shadow-xl text-sm font-semibold ${
    isError ? 'bg-red-700 text-white' : 'bg-slate-900 text-white'
  }`;
  box.classList.remove('hidden');

  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => {
    box.classList.add('hidden');
  }, 4000);
}

// Telegram durum etiketini günceller
function renderTelegramStatus() {
  const el = document.getElementById('tg-status-label');
  if (!el) return;
  if (sb) {
    el.textContent = 'Aktif (Supabase Edge Function)';
    el.className = 'font-bold text-emerald-700';
  } else {
    el.textContent = 'Bağlantı Bekleniyor';
    el.className = 'font-bold text-amber-700';
  }
}

// Telegram bildirimini gizli sunucu fonksiyonu (notify-telegram) üzerinden gönderir
async function notifyTelegram(text) {
  if (!sb || !text) return false;
  try {
    const { data, error } = await sb.functions.invoke('notify-telegram', {
      body: { text }
    });
    if (error) {
      console.warn('Telegram bildirimi gönderilemedi:', error.message);
      return false;
    }
    return Boolean(data?.ok);
  } catch (err) {
    console.warn('Telegram bağlantı hatası:', err);
    return false;
  }
}
