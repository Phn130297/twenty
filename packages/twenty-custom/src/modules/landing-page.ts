// 📄 Landing Page Builder — real responsive templates
import { Router, Request, Response } from 'express';
import { TwentyGraphQLClient } from '../shared/graphql-client';
import { sendWelcomeEmail } from '../modules/email-marketing';
import { fireEvent } from '../modules/workflow-automation';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dataPath } from '../shared/data-path';
import { getPublicUrl } from './settings';

type LandingPageData = {
  id: string;
  name: string;
  slug: string;
  title: string;
  brief: string;
  presetId: string;
  customHtml: string | null;
  published: boolean;
  publishedUrl: string;
  createdAt: string;
};

interface RegistrationEntry {
  name: string;
  phone: string;
  email: string;
  clinic: string;
  source: string;
  timestamp: string;
  ip: string;
  twentyContactId: string | null;
  twentyDealId: string | null;
  status: 'received' | 'syncing' | 'synced' | 'contact_only' | 'local_only' | 'queued';
  error?: string;
}

const DATA_DIR = process.env.VERCEL ? '/tmp/data' : './data';
const PERSIST_FILE = DATA_DIR + '/landing-pages.json';
const landingPages = new Map<string, LandingPageData>();
const pendingQueue: RegistrationEntry[] = [];

function loadLandingPages() {
  if (!existsSync(PERSIST_FILE)) return;
  try {
    const data = JSON.parse(readFileSync(PERSIST_FILE, 'utf-8'));
    for (const [k, v] of Object.entries(data)) landingPages.set(k, v as LandingPageData);
  } catch {}
}
function saveLandingPages() {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(PERSIST_FILE, JSON.stringify(Object.fromEntries(landingPages), null, 2));
}
loadLandingPages();

function buildHtml(preset: string, title: string, brief: string): string {
  const desc = brief || 'Đăng ký ngay để nhận ưu đãi độc quyền';
  const apiUrl = '/api/landing';

  if (preset === 'sale-v5') {
    return '<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
      + '<title>' + title + '</title><meta name="description" content="' + desc + '">'
      + '<meta property="og:title" content="' + title + '"><meta property="og:description" content="' + desc + '">'
      + '<style>*{box-sizing:border-box;margin:0;padding:0;font-family:system-ui,-apple-system,sans-serif}'
      + '.hero{min-height:100vh;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#667eea,#764ba2);padding:20px}'
      + '.card{background:#fff;border-radius:16px;padding:32px;max-width:460px;width:100%;box-shadow:0 20px 60px rgba(0,0,0,.3)}'
      + 'h1{font-size:1.75rem;color:#333;margin-bottom:8px}p.sub{color:#666;margin-bottom:24px;line-height:1.6}'
      + 'input{width:100%;padding:12px 16px;border:2px solid #e0e0e0;border-radius:8px;font-size:1rem;margin-bottom:12px;transition:.2s}'
      + 'input:focus{outline:none;border-color:#667eea}'
      + 'button{width:100%;padding:14px;background:linear-gradient(135deg,#667eea,#764ba2);color:#fff;border:none;border-radius:8px;font-size:1.05rem;font-weight:600;cursor:pointer;transition:.2s}'
      + 'button:hover{transform:translateY(-2px);box-shadow:0 8px 25px rgba(102,126,234,.4)}'
      + '.err{color:#e74c3c;font-size:.85rem;margin-top:-8px;margin-bottom:8px;display:none}'
      + '@media(max-width:480px){.card{padding:24px}h1{font-size:1.4rem}}</style></head><body>'
      + '<div class="hero"><div class="card">'
      + '<h1>' + title + '</h1><p class="sub">' + (brief || desc) + '</p>'
      + '<form id="f"><input id="name" placeholder="Họ tên *" required><input id="phone" placeholder="Số điện thoại *" type="tel" required pattern="^[0-9]{9,11}$">'
      + '<input id="email" placeholder="Email" type="email"><input id="clinic" placeholder="Phòng khám / Cơ sở">'
      + '<p class="err" id="err"></p><button type="submit">Đăng ký ngay</button></form></div></div>'
      + '<script>var API="' + apiUrl + '";var f=document.getElementById("f");var e=document.getElementById("err");'
      + 'f.onsubmit=function(ev){ev.preventDefault();e.style.display="none";'
      + 'var n=document.getElementById("name").value.trim(),p=document.getElementById("phone").value.trim();'
      + 'if(!n||!p||!/^[0-9]{9,11}$/.test(p)){e.textContent="Vui lòng nhập họ tên và SĐT hợp lệ (9-11 số)";e.style.display="block";return}'
      + 'fetch(API,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:n,phone:p,email:document.getElementById("email").value.trim(),clinic:document.getElementById("clinic").value.trim()})})'
      + '.then(function(r){return r.json()}).then(function(d){'
      + 'if(d.success){f.innerHTML="<div style=text-align:center;padding:20px><h2>Đăng ký thành công!</h2><p>Chúng tôi sẽ liên hệ sớm.</p></div>"}'
      + 'else{e.textContent=d.error||"Có lỗi xảy ra";e.style.display="block"}'
      + '}).catch(function(){e.textContent="Lỗi kết nối";e.style.display="block"})};</script></body></html>';
  }

  if (preset === 'lead-v5') {
    return '<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
      + '<title>' + title + '</title><meta name="description" content="' + desc + '">'
      + '<style>*{box-sizing:border-box;margin:0;padding:0;font-family:system-ui,sans-serif}'
      + '.hero{min-height:100vh;background:#0f172a;color:#fff;display:flex;align-items:center;justify-content:center;padding:20px}'
      + '.card{max-width:500px;width:100%}h1{font-size:2rem;margin-bottom:16px}p.lead{color:#94a3b8;margin-bottom:32px;line-height:1.7}'
      + '.form-row{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px}'
      + 'input{width:100%;padding:14px 16px;background:#1e293b;border:1px solid #334155;border-radius:8px;color:#fff;font-size:1rem}'
      + 'input:focus{outline:none;border-color:#667eea}button{width:100%;padding:16px;background:#667eea;color:#fff;border:none;border-radius:8px;font-size:1.1rem;font-weight:700;cursor:pointer;margin-top:16px}'
      + 'button:hover{background:#5a67d8}.ok{color:#22c55e;text-align:center;padding:40px 0;display:none}'
      + '@media(max-width:480px){.form-row{grid-template-columns:1fr}h1{font-size:1.5rem}}</style></head><body>'
      + '<div class="hero"><div class="card">'
      + '<h1>' + title + '</h1><p class="lead">' + (brief || desc) + '</p>'
      + '<form id="f"><div class="form-row"><input id="name" placeholder="Họ tên *" required><input id="phone" placeholder="SĐT *" type="tel" required></div>'
      + '<input id="email" placeholder="Email" type="email"><input id="clinic" placeholder="Phòng khám">'
      + '<p class="ok" id="ok">Đăng ký thành công!</p><button type="submit">Nhận ưa đãi</button></form></div></div>'
      + '<script>var API="' + apiUrl + '";var f=document.getElementById("f");var o=document.getElementById("ok");'
      + 'f.onsubmit=function(ev){ev.preventDefault();'
      + 'fetch(API,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:document.getElementById("name").value,phone:document.getElementById("phone").value,email:document.getElementById("email").value,clinic:document.getElementById("clinic").value})})'
      + '.then(function(r){return r.json()}).then(function(d){'
      + 'if(d.success){f.style.display="none";o.style.display="block"}else{alert(d.error||"Loi")}'
      + '}).catch(function(){alert("Loi")})};</script></body></html>';
  }

  // service-pro default
  return '<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>' + title + '</title><meta name="description" content="' + desc + '">'
    + '<style>*{box-sizing:border-box;margin:0;padding:0;font-family:system-ui,sans-serif}'
    + 'body{background:#f8fafc;color:#1e293b}.wrap{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px}'
    + '.card{background:#fff;border-radius:12px;padding:40px;max-width:480px;width:100%;box-shadow:0 4px 20px rgba(0,0,0,.08)}'
    + '.badge{display:inline-block;background:#dbeafe;color:#1d4ed8;padding:6px 14px;border-radius:20px;font-size:.85rem;font-weight:600;margin-bottom:16px}'
    + 'h1{font-size:1.8rem;margin-bottom:8px}p{color:#64748b;line-height:1.7;margin-bottom:24px}'
    + 'input{width:100%;padding:14px;border:2px solid #e2e8f0;border-radius:8px;font-size:1rem;margin-bottom:12px}'
    + 'input:focus{outline:none;border-color:#3b82f6}'
    + 'button{width:100%;padding:14px;background:#1e293b;color:#fff;border:none;border-radius:8px;font-size:1rem;font-weight:600;cursor:pointer}'
    + 'button:hover{background:#334155}.msg{text-align:center;padding:20px;display:none}.ok{color:#16a34a}'
    + '@media(max-width:480px){.card{padding:24px}}</style></head><body>'
    + '<div class="wrap"><div class="card">'
    + '<span class="badge">Dịch vụ Pro</span>'
    + '<h1>' + title + '</h1><p>' + (brief || desc) + '</p>'
    + '<form id="f"><input id="name" placeholder="Họ tên *" required><input id="phone" placeholder="SĐT *" type="tel" required>'
    + '<input id="email" placeholder="Email" type="email"><input id="clinic" placeholder="Phòng khám">'
    + '<p class="msg ok" id="ok">Đăng ký thành công! Chúng tôi sẽ liên hệ bạn.</p>'
    + '<button type="submit">Đăng ký</button></form></div></div>'
    + '<script>var API="' + apiUrl + '";var f=document.getElementById("f");var o=document.getElementById("ok");'
    + 'f.onsubmit=function(ev){ev.preventDefault();'
    + 'fetch(API,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:document.getElementById("name").value,phone:document.getElementById("phone").value,email:document.getElementById("email").value,clinic:document.getElementById("clinic").value})})'
    + '.then(function(r){return r.json()}).then(function(d){'
    + 'if(d.success){f.style.display="none";o.style.display="block"}else{alert(d.error||"Loi")}'
    + '}).catch(function(){alert("Loi")})};</script></body></html>';
}

const PRESETS: Record<string, { name: string; presetId: string }> = {
  'sale-v5': { name: 'Bán hàng V5', presetId: 'sale-v5' },
  'lead-v5': { name: 'Thu thập Lead V5', presetId: 'lead-v5' },
  'service-pro': { name: 'Dịch vụ Pro', presetId: 'service-pro' }
};

function slugify(name: string): string {
  return name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

export function createLandingPage(input: { name: string; title: string; brief?: string; presetId?: string; html?: string }): LandingPageData {
  const presetId = PRESETS[input.presetId || ''] ? input.presetId! : 'sale-v5';
  const page: LandingPageData = {
    id: 'lp_' + Date.now(),
    name: input.name,
    slug: slugify(input.name),
    title: input.title,
    brief: input.brief || '',
    presetId,
    customHtml: input.html && input.html.trim() ? input.html : null,
    published: false,
    publishedUrl: '',
    createdAt: new Date().toISOString()
  };
  landingPages.set(page.id, page);
  saveLandingPages();
  return page;
}

export function listLandingPages(): LandingPageData[] {
  return Array.from(landingPages.values());
}

export function getLandingPage(id: string): LandingPageData | undefined {
  return landingPages.get(id);
}

export function getLandingPageBySlug(slug: string): LandingPageData | undefined {
  return Array.from(landingPages.values()).find(p => p.slug === slug);
}

export function publishLandingPage(id: string): { success: boolean; url: string } {
  const page = landingPages.get(id);
  if (!page) return { success: false, url: '' };
  page.published = true;
  page.publishedUrl = getPublicUrl() + '/lp/' + page.slug;
  landingPages.set(id, page);
  saveLandingPages();
  return { success: true, url: page.publishedUrl };
}

export function deleteLandingPage(id: string): boolean {
  const deleted = landingPages.delete(id);
  if (deleted) saveLandingPages();
  return deleted;
}

export function renderLandingPageHtml(page: LandingPageData): string {
  return page.customHtml || buildHtml(page.presetId, page.title, page.brief);
}

export function createLandingPageRouter(twentyClient?: TwentyGraphQLClient) {
  const router = Router();

  router.get('/presets', (_req: Request, res: Response) => {
    res.json(Object.entries(PRESETS).map(([id, p]) => ({ id, ...p })));
  });

  router.post('/', (req: Request, res: Response) => {
    const { name, title, brief, presetId, html } = req.body;
    if (!name || !title) return res.status(400).json({ error: 'Name and title required' });
    const page = createLandingPage({ name, title, brief, presetId, html });
    res.status(201).json({ ...page, content: renderLandingPageHtml(page) });
  });

  router.get('/', (_req: Request, res: Response) => {
    res.json(listLandingPages().map(p => ({ ...p, content: renderLandingPageHtml(p) })));
  });

  router.post('/:id/publish', (req: Request, res: Response) => {
    const result = publishLandingPage(req.params.id);
    if (!result.success) return res.status(404).json({ error: 'Not found' });
    res.json(result);
  });

  router.post('/register', async (req: Request, res: Response) => {
    const { name, phone, email, clinic, source } = req.body;
    const phoneClean = String(phone || '').replace(/\s/g, '');
    if (!name || !phoneClean) return res.status(400).json({ error: 'Name and phone required' });
    if (!/^[0-9]{9,11}$/.test(phoneClean)) return res.status(400).json({ error: 'Invalid phone number (9-11 digits)' });
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Invalid email' });

    const entry: RegistrationEntry = {
      name: String(name).trim(), phone: phoneClean, email: String(email || '').trim(),
      clinic: String(clinic || '').trim(), source: source || 'landing-page',
      timestamp: new Date().toISOString(), ip: req.ip || req.socket.remoteAddress || '',
      twentyContactId: null, twentyDealId: null, status: 'received'
    };

    if (twentyClient) {
      try {
        entry.status = 'syncing';
        const contactResult = await twentyClient.createContact(entry.name, entry.email, entry.phone);
        entry.twentyContactId = contactResult?.createPerson?.id || null;
        if (entry.twentyContactId) {
          try {
            const dealResult = await twentyClient.createDeal('Lead: ' + (entry.clinic || entry.name), 0);
            entry.twentyDealId = dealResult?.createOpportunity?.id || null;
            entry.status = 'synced';
          } catch { entry.status = 'contact_only'; }
        }
      } catch (err) {
        entry.status = 'queued';
        entry.error = err instanceof Error ? err.message : 'Unknown';
        pendingQueue.push(entry);
      }
    } else {
      entry.status = 'local_only';
    }

    const logPath = dataPath('registrations.json');
    require('fs').mkdirSync(require('path').dirname(logPath), { recursive: true });
    let regs: RegistrationEntry[] = [];
    try { if (require('fs').existsSync(logPath)) regs = JSON.parse(require('fs').readFileSync(logPath, 'utf-8')); } catch {}
    regs.push(entry);
    require('fs').writeFileSync(logPath, JSON.stringify(regs, null, 2));

    if (entry.email) sendWelcomeEmail(entry.name, entry.email, entry.clinic).catch(() => {});

    if (twentyClient) fireEvent('lead_created', {
      name: entry.name, email: entry.email, phone: entry.phone,
      clinic: entry.clinic, contactId: entry.twentyContactId
    }, twentyClient).catch(() => {});

    res.json({ success: true, message: 'Đăng ký thành công!', status: entry.status });
  });

  router.post('/retry-pending', async (req: Request, res: Response) => {
    if (!twentyClient) return res.status(400).json({ error: 'Twenty CRM not configured' });
    const results: Array<{ name: string; status: string }> = [];
    for (const entry of pendingQueue) {
      if (entry.status === 'synced') { results.push({ name: entry.name, status: 'synced' }); continue; }
      try {
        entry.status = 'syncing';
        const cr = await twentyClient.createContact(entry.name, entry.email, entry.phone);
        entry.twentyContactId = cr?.createPerson?.id || null;
        if (entry.twentyContactId) {
          try {
            const dr = await twentyClient.createDeal('Lead: ' + (entry.clinic || entry.name), 0);
            entry.twentyDealId = dr?.createOpportunity?.id || null;
            entry.status = 'synced';
          } catch { entry.status = 'contact_only'; }
        }
      } catch { entry.status = 'queued'; entry.error = entry.error || 'Retry failed'; }
      results.push({ name: entry.name, status: entry.status });
    }
    const logPath = dataPath('registrations.json');
    try {
      if (require('fs').existsSync(logPath)) {
        const existing = JSON.parse(require('fs').readFileSync(logPath, 'utf-8'));
        const merged = existing.map((e: RegistrationEntry) => pendingQueue.find(p => p.timestamp === e.timestamp) || e);
        require('fs').writeFileSync(logPath, JSON.stringify(merged, null, 2));
      }
    } catch {}
    const synced = results.filter(r => r.status === 'synced').length;
    res.json({ success: true, processed: results.length, synced, results });
  });

  router.get('/pending-count', (_req: Request, res: Response) => {
    const pending = pendingQueue.filter(e => e.status !== 'synced').length;
    res.json({ pending, total: pendingQueue.length });
  });

  router.get('/:id', (req: Request, res: Response) => {
    const page = getLandingPage(req.params.id);
    if (!page) return res.status(404).json({ error: 'Not found' });
    res.json({ ...page, content: renderLandingPageHtml(page) });
  });

  return router;
}
