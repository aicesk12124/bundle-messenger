// ════════════════════════════════════════
// ⚙️  КОНФИГ — замени ключи на свои!
// ════════════════════════════════════════
const SUPABASE_URL = 'https://bundleforussia.sharadoravech.workers.dev';
const SUPABASE_KEY = 'sb_publishable_ac-xWcsXHDZOdXzgGRkxBA_ukG15LJF';
const STORAGE_BUCKET = 'bundle-images'; // создай bucket с таким именем в Supabase Storage → Public

// EmailJS — зарегистрируйся на emailjs.com (бесплатно 200 писем/мес)
// 1) Account → General → Public Key
// 2) Email Services → Add Service (Gmail/Outlook/etc) → скопируй Service ID
// 3) Email Templates → Create → добавь переменные {{to_email}} {{code}} {{user_name}} → скопируй Template ID
const EMAILJS_PUBLIC_KEY  = 'ВСТАВЬ_PUBLIC_KEY';
const EMAILJS_SERVICE_ID  = 'ВСТАВЬ_SERVICE_ID';
const EMAILJS_TEMPLATE_ID = 'ВСТАВЬ_TEMPLATE_ID';

const ADMIN_NICK_LOWER  = 'neked';
const ADMIN_USERNAME    = 'neked';

const H = {
  'apikey': SUPABASE_KEY,
  'Authorization': 'Bearer ' + SUPABASE_KEY,
  'Content-Type': 'application/json',
  'Prefer': 'return=representation'
};
