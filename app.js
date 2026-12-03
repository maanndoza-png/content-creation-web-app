// Dharma agent workspace: listings -> AI content -> visuals, plus leads and viewings.
const $ = (s, el = document) => el.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TZ = 'Asia/Manila';
const fmtDT = (d) => new Date(d).toLocaleString('en-PH', { timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const toast = (msg) => { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.append(t); setTimeout(() => t.remove(), 2400); };
const copy = async (txt) => { try { await navigator.clipboard.writeText(txt); toast('Copied'); } catch { toast('Long-press to copy'); } };

let user = null, profile = null, view = 'home', state = {};
const app = $('#app');

// ---------- AUTH ----------
let signUp = false;
$('#eye').onclick = () => {
  const show = $('#aPass').type === 'password';
  $('#aPass').type = show ? 'text' : 'password';
  $('#eye').setAttribute('aria-pressed', String(show));
  $('#eye').setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  $('#eyeOpen').classList.toggle('hidden', show); $('#eyeShut').classList.toggle('hidden', !show);
};
$('#authSwap').onclick = (e) => { e.preventDefault(); signUp = !signUp; $('#nameWrap').classList.toggle('hidden', !signUp); $('#authBtn').textContent = signUp ? 'Create account' : 'Sign in'; $('#authSwapTxt').textContent = signUp ? 'Have an account?' : 'New here?'; $('#authSwap').textContent = signUp ? 'Sign in' : 'Create a free account'; };
$('#forgot').onclick = async (e) => { e.preventDefault(); const email = $('#aEmail').value.trim(); if (!email) return ($('#authErr').textContent = 'Type your email first.'); await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }); toast('Reset link sent to your email'); };
$('#authForm').onsubmit = async (e) => {
  e.preventDefault(); const b = $('#authBtn'); b.disabled = true; $('#authErr').textContent = '';
  const email = $('#aEmail').value.trim(), password = $('#aPass').value;
  const r = signUp
    ? await sb.auth.signUp({ email, password, options: { data: { full_name: $('#aName').value.trim() }, emailRedirectTo: location.origin + location.pathname } })
    : await sb.auth.signInWithPassword({ email, password });
  b.disabled = false;
  if (r.error) return ($('#authErr').textContent = r.error.message);
  if (signUp && !r.data.session) $('#authErr').textContent = 'Check your email to confirm your account, then sign in.';
};

sb.auth.onAuthStateChange(async (ev, session) => {
  if (ev === 'PASSWORD_RECOVERY') { const p = prompt('Enter a new password (8+ characters)'); if (p) { const { error } = await sb.auth.updateUser({ password: p }); toast(error ? error.message : 'Password updated'); } }
  user = session?.user ?? null;
  $('#auth').classList.toggle('hidden', !!user); $('#app').classList.toggle('hidden', !user); $('#nav').classList.toggle('hidden', !user);
  if (user) { await loadProfile(); go(new URLSearchParams(location.hash.slice(1)).get('v') || 'home'); }
});

async function loadProfile() {
  const { data } = await sb.from('profiles').select('*').eq('id', user.id).single();
  profile = data || {};
  const c = $('#credits'); c.classList.remove('hidden'); c.textContent = `${profile.ai_credits ?? 0} AI sessions`;
}

// ---------- ROUTER ----------
document.querySelectorAll('.nav button').forEach((b) => (b.onclick = () => go(b.dataset.v)));
function go(v, extra = {}) {
  view = v; state = extra; history.replaceState(null, '', '#v=' + v);
  document.querySelectorAll('.nav button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
  window.scrollTo(0, 0);
  ({ home, listings, listingForm, create, leads, bookings, settings }[v] || home)();
}
const loading = () => (app.innerHTML = '<p class="hint" style="padding:30px;text-align:center">Loading…</p>');
const publicUrl = () => profile?.slug ? new URL('p.html?a=' + profile.slug, location.href).href : null;

// ---------- HOME ----------
async function home() {
  loading();
  const now = new Date().toISOString();
  const [inq, bk, ls] = await Promise.all([
    sb.from('inquiries').select('id', { count: 'exact', head: true }).eq('status', 'new'),
    sb.from('bookings').select('*, listings(title)').eq('status', 'confirmed').gte('starts_at', now).order('starts_at').limit(5),
    sb.from('listings').select('id', { count: 'exact', head: true }).eq('owner', user.id),
  ]);
  const url = publicUrl();
  app.innerHTML = `
  <p class="eye">Magandang araw</p>
  <h1 style="font-size:24px;margin:4px 0 16px">${esc(profile.full_name || 'Agent')}</h1>
  ${!profile.slug ? `<div class="card" style="border-color:var(--go)"><b>Finish your setup</b><p class="hint">Pick your page link and booking hours so buyers can inquire and book viewings.</p><button class="btn s" style="margin-top:10px" data-go="settings">Set up my page</button></div>` : ''}
  <div class="grid2" style="margin-bottom:14px">
    <button class="stat" data-go="leads" style="text-align:left;font:inherit;cursor:pointer"><b>${inq.count ?? 0}</b>New leads</button>
    <button class="stat" data-go="bookings" style="text-align:left;font:inherit;cursor:pointer"><b>${bk.data?.length ?? 0}</b>Upcoming viewings</button>
    <button class="stat" data-go="listings" style="text-align:left;font:inherit;cursor:pointer"><b>${ls.count ?? 0}</b>Listings</button>
    <div class="stat"><b>${profile.ai_credits ?? 0}</b>AI sessions left</div>
  </div>
  <div class="card"><b>Make a post</b><p class="hint">Pick a listing, choose an angle, get the full content package.</p><button class="btn p w" style="margin-top:12px" data-go="create">Create content</button></div>
  ${url ? `<div class="card"><b>Your buyer page</b><p class="hint ellip">${esc(url)}</p><div class="row" style="margin-top:10px"><button class="btn s" id="cpUrl">Copy link</button><a class="btn s o" href="${esc(url)}" target="_blank" rel="noopener">Open</a></div></div>` : ''}
  <div class="card"><b>Next viewings</b>${(bk.data || []).map((b) => `<div class="list-item"><div class="grow"><b>${esc(b.name)}</b><p class="hint">${fmtDT(b.starts_at)} · ${esc(b.listings?.title || 'General')}</p></div></div>`).join('') || '<p class="hint">No viewings booked yet.</p>'}</div>`;
  app.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => go(b.dataset.go)));
  if ($('#cpUrl')) $('#cpUrl').onclick = () => copy(url);
}

// ---------- LISTINGS ----------
async function listings() {
  loading();
  const { data } = await sb.from('listings').select('*').eq('owner', user.id).order('created_at', { ascending: false });
  app.innerHTML = `
  <div class="row" style="justify-content:space-between;margin-bottom:14px"><h1 style="font-size:22px">Listings</h1><button class="btn p s" id="addL">+ Add listing</button></div>
  <div class="card">${(data || []).map((l) => `
    <div class="list-item">
      ${l.photos[0] ? `<img class="thumb" src="${esc(l.photos[0])}" alt="">` : '<div class="thumb"></div>'}
      <div class="grow"><b class="ellip" style="display:block">${esc(l.title)}</b><p class="hint ellip">${esc(l.category)} · ${esc(l.location || '')} ${l.price ? '· ' + esc(l.price) : ''}</p>${l.published ? '' : '<span class="tag">Hidden</span>'}</div>
      <div class="row" style="flex-direction:column;gap:6px"><button class="btn s" data-mk="${l.id}">Create</button><button class="btn s o" data-ed="${l.id}">Edit</button></div>
    </div>`).join('') || '<p class="hint">No listings yet. Add your first property, you only type its details once.</p>'}</div>`;
  $('#addL').onclick = () => go('listingForm');
  app.querySelectorAll('[data-ed]').forEach((b) => (b.onclick = () => go('listingForm', { listing: data.find((x) => x.id === b.dataset.ed) })));
  app.querySelectorAll('[data-mk]').forEach((b) => (b.onclick = () => go('create', { listingId: b.dataset.mk })));
}

function listingForm() {
  const l = state.listing || { photos: [], published: true, category: 'Condo' };
  let photos = [...l.photos];
  const cats = ['Condo', 'House and lot', 'Lot only', 'Townhouse', 'Commercial', 'Rental', 'Pre-selling', 'Other'];
  app.innerHTML = `
  <button class="btn s o" id="back">← Listings</button>
  <form class="card" id="lf" style="margin-top:12px">
    <h1 style="font-size:22px">${l.id ? 'Edit listing' : 'New listing'}</h1>
    <p class="hint">Only facts you type here are used in your posts. Nothing gets made up.</p>
    <label for="fTitle">Listing name *</label><input id="fTitle" required maxlength="140" placeholder="e.g. 2BR corner unit, Pasig" value="${esc(l.title)}">
    <label for="fCat">Type</label><select id="fCat">${cats.map((c) => `<option ${c === l.category ? 'selected' : ''}>${c}</option>`).join('')}</select>
    <label for="fLoc">Location</label><input id="fLoc" maxlength="200" placeholder="City, village or building" value="${esc(l.location)}">
    <label for="fPrice">Price / terms</label><input id="fPrice" maxlength="200" placeholder="e.g. ₱6.8M, 10% DP, Pag-IBIG OK" value="${esc(l.price)}">
    <label for="fDet">Details</label><textarea id="fDet" maxlength="3000" placeholder="Floor area, rooms, parking, turnover date…">${esc(l.details)}</textarea>
    <label for="fFeat">Best features / nearby</label><textarea id="fFeat" maxlength="2000" placeholder="One per line: near MRT, mountain view, pet-friendly…">${esc(l.features)}</textarea>
    <label for="fBuyer">Who is it for? (optional)</label><input id="fBuyer" maxlength="200" placeholder="e.g. young couples, OFW families, investors" value="${esc(l.target_buyer)}">
    <label for="fPh">Photos (up to 8)</label><input id="fPh" type="file" accept="image/jpeg,image/png,image/webp" multiple>
    <div class="photos" id="phs" style="margin-top:8px"></div>
    <label style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="fPub" style="width:22px;height:22px" ${l.published ? 'checked' : ''}> Show on my buyer page</label>
    <p class="err" id="lErr"></p>
    <button class="btn p w" style="margin-top:12px" id="lSave">Save listing</button>
    ${l.id ? '<button type="button" class="btn o w" style="margin-top:10px;border-color:var(--bad);color:var(--bad)" id="lDel">Delete listing</button>' : ''}
  </form>`;
  const drawPh = () => { $('#phs').innerHTML = photos.map((p, i) => `<div style="position:relative"><img src="${esc(p)}" alt=""><button type="button" data-rm="${i}" aria-label="Remove photo" style="position:absolute;top:-6px;right:-6px;width:26px;height:26px;border-radius:50%;border:0;background:var(--bad);color:#fff;cursor:pointer">×</button></div>`).join(''); $('#phs').querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => { photos.splice(+b.dataset.rm, 1); drawPh(); })); };
  drawPh();
  $('#back').onclick = () => go('listings');
  $('#fPh').onchange = async (e) => {
    for (const f of [...e.target.files].slice(0, 8 - photos.length)) {
      if (f.size > 5 * 1024 * 1024) { toast('Each photo must be under 5 MB'); continue; }
      const path = `${user.id}/${crypto.randomUUID()}.${f.name.split('.').pop().toLowerCase()}`;
      const { error } = await sb.storage.from('listing-photos').upload(path, f, { contentType: f.type });
      if (error) { toast(error.message); continue; }
      photos.push(sb.storage.from('listing-photos').getPublicUrl(path).data.publicUrl); drawPh();
    }
    e.target.value = '';
  };
  $('#lf').onsubmit = async (e) => {
    e.preventDefault(); $('#lSave').disabled = true;
    const row = { title: $('#fTitle').value.trim(), category: $('#fCat').value, location: $('#fLoc').value.trim(), price: $('#fPrice').value.trim(), details: $('#fDet').value.trim(), features: $('#fFeat').value.trim(), target_buyer: $('#fBuyer').value.trim(), photos, published: $('#fPub').checked };
    const r = l.id ? await sb.from('listings').update(row).eq('id', l.id) : await sb.from('listings').insert(row);
    $('#lSave').disabled = false;
    if (r.error) return ($('#lErr').textContent = r.error.message);
    toast('Listing saved'); go('listings');
  };
  if ($('#lDel')) $('#lDel').onclick = async () => { if (!confirm('Delete this listing and its content? This cannot be undone.')) return; await sb.from('listings').delete().eq('id', l.id); toast('Deleted'); go('listings'); };
}

// ---------- CREATE (angles -> package -> visuals) ----------
async function callAI(payload) {
  const { data, error } = await sb.functions.invoke('generate-content', { body: payload });
  if (error) {
    let msg = error.name === 'FunctionsFetchError' ? 'Connection problem. Check your internet and try again.' : error.message;
    try { msg = (await error.context.json()).error || msg; } catch {}
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data.pack;
}

async function create() {
  loading();
  const { data: ls } = await sb.from('listings').select('id,title,photos').eq('owner', user.id).order('created_at', { ascending: false });
  const { data: past } = await sb.from('content_packs').select('id,created_at,script,listings(title)').order('created_at', { ascending: false }).limit(10);
  if (!ls?.length) { app.innerHTML = '<div class="card"><b>Add a listing first</b><p class="hint">Your content is built from your listing details.</p><button class="btn p" style="margin-top:12px" id="g">Add listing</button></div>'; $('#g').onclick = () => go('listingForm'); return; }
  app.innerHTML = `
  <p class="eye">Step 1 of 3</p><h1 style="font-size:22px;margin:4px 0 14px">Pick a listing</h1>
  <div class="card">
    <label for="cL">Listing</label><select id="cL">${ls.map((l) => `<option value="${l.id}" ${l.id === state.listingId ? 'selected' : ''}>${esc(l.title)}</option>`).join('')}</select>
    <label for="cLang">Language</label><select id="cLang">${['Taglish', 'English', 'Filipino'].map((x) => `<option ${x === profile.language ? 'selected' : ''}>${x}</option>`).join('')}</select>
    <p class="err" id="cErr"></p>
    <button class="btn p w" style="margin-top:14px" id="cGo">Get 3 angles (uses 1 AI session)</button>
  </div>
  <div class="card"><b>Past sessions</b>${(past || []).map((p) => `<div class="list-item"><div class="grow"><b class="ellip" style="display:block">${esc(p.listings?.title)}</b><p class="hint">${fmtDT(p.created_at)} ${p.script ? '' : '· not finished'}</p></div><button class="btn s o" data-open="${p.id}">Open</button></div>`).join('') || '<p class="hint">None yet.</p>'}</div>`;
  $('#cGo').onclick = async () => {
    const b = $('#cGo'); b.disabled = true; b.textContent = 'Thinking of angles…'; $('#cErr').textContent = '';
    try { const pack = await callAI({ action: 'angles', listing_id: $('#cL').value, language: $('#cLang').value }); await loadProfile(); showPack(pack.id); }
    catch (e) { $('#cErr').textContent = e.message; b.disabled = false; b.textContent = 'Get 3 angles (uses 1 AI session)'; }
  };
  app.querySelectorAll('[data-open]').forEach((b) => (b.onclick = () => showPack(b.dataset.open)));
}

async function showPack(id) {
  loading();
  const { data: p } = await sb.from('content_packs').select('*, listings(*)').eq('id', id).single();
  if (!p.script) {
    let pick = 0;
    app.innerHTML = `
    <p class="eye">Step 2 of 3</p><h1 style="font-size:22px;margin:4px 0 4px">Choose your angle</h1><p class="hint" style="margin-bottom:14px">${esc(p.listings.title)}</p>
    <div id="angs">${p.angles.map((a, i) => `<button class="angle ${i === 0 ? 'sel' : ''}" data-i="${i}"><b>${esc(a.name)}</b><p class="hint">For: ${esc(a.buyer)}</p><p style="font-size:14px;margin-top:4px">${esc(a.why)}</p></button>`).join('')}</div>
    <p class="err" id="pErr"></p>
    <button class="btn p w" id="pGo">Write my content package</button>`;
    app.querySelectorAll('.angle').forEach((b) => (b.onclick = () => { pick = +b.dataset.i; app.querySelectorAll('.angle').forEach((x) => x.classList.toggle('sel', x === b)); }));
    $('#pGo').onclick = async () => {
      const b = $('#pGo'); b.disabled = true; b.textContent = 'Writing hooks, script and captions…';
      try { await callAI({ action: 'package', pack_id: id, angle_index: pick }); showPack(id); }
      catch (e) { $('#pErr').textContent = e.message; b.disabled = false; b.textContent = 'Write my content package'; }
    };
    return;
  }
  const c = p.captions || {}, ang = p.angles[p.chosen_angle ?? 0] || {};
  const block = (title, txt) => txt ? `<div class="card"><div class="row" style="justify-content:space-between"><b>${title}</b><button class="btn s o" data-cp="${esc(txt)}">Copy</button></div><div class="copybox" style="margin-top:10px">${esc(txt)}</div></div>` : '';
  app.innerHTML = `
  <p class="eye">Step 3 of 3 · ${esc(ang.name || '')}</p><h1 style="font-size:22px;margin:4px 0 14px">${esc(p.listings.title)}</h1>
  <div class="card"><b>Hooks</b>${(p.hooks || []).map((h, i) => `<button class="angle" data-hook="${i}" style="margin-top:10px">${esc(h)}</button>`).join('')}<p class="hint">Tap a hook to put it on your images below.</p></div>
  <div class="card"><b>Post images</b><p class="hint">Sized for TikTok/Reels, Facebook and Instagram. Uses your first listing photo.</p>
    <div class="canvas-out" id="cv" style="margin-top:12px"></div></div>
  ${block('Video script', p.script)}
  ${block('Facebook caption', c.facebook)}${block('TikTok caption', c.tiktok)}${block('Instagram caption', c.instagram)}${block('Marketplace description', c.marketplace)}
  ${block('AI video prompt', p.video_prompt)}
  <div class="card"><b>Before you post</b><p class="hint">Double-check prices and details. You review everything; Dharma never posts for you.</p></div>
  <button class="btn o w" id="bk">← Back to Create</button>`;
  app.querySelectorAll('[data-cp]').forEach((b) => (b.onclick = () => copy(b.dataset.cp)));
  $('#bk').onclick = () => go('create');
  const draw = (hook) => renderVisuals($('#cv'), p.listings, hook);
  app.querySelectorAll('[data-hook]').forEach((b) => (b.onclick = () => draw(p.hooks[+b.dataset.hook])));
  draw((p.hooks || [])[0] || p.listings.title);
}

// Draws post images in the browser (free, no AI image cost).
function loadImg(src) { return new Promise((res) => { if (!src) return res(null); const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }); }
function wrap(ctx, text, maxW) { const words = String(text).split(/\s+/); const lines = []; let line = ''; for (const w of words) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; } if (line) lines.push(line); return lines; }
async function renderVisuals(box, listing, hook) {
  box.innerHTML = '<p class="hint">Drawing…</p>';
  await document.fonts.load('800 60px Montserrat'); await document.fonts.load('italic 700 40px "Playfair Display"');
  const img = await loadImg(listing.photos?.[0]);
  const sizes = [['TikTok / Reels 9:16', 1080, 1920], ['Facebook / IG 1:1', 1080, 1080], ['IG portrait 4:5', 1080, 1350]];
  box.innerHTML = '';
  for (const [name, W, H] of sizes) {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
    x.fillStyle = '#2e1065'; x.fillRect(0, 0, W, H);
    if (img) { const s = Math.max(W / img.width, H / img.height); x.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s); }
    const g = x.createLinearGradient(0, H * 0.35, 0, H); g.addColorStop(0, 'rgba(26,8,64,0)'); g.addColorStop(1, 'rgba(26,8,64,.92)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    const pad = 70, fs = W / 13; x.font = `800 ${fs}px Montserrat`; x.fillStyle = '#fff';
    const lines = wrap(x, hook, W - pad * 2).slice(0, 5); let y = H - pad - 150 - (lines.length - 1) * fs * 1.15;
    for (const ln of lines) { x.fillText(ln, pad, y); y += fs * 1.15; }
    x.fillStyle = '#c9a227'; x.fillRect(pad, H - pad - 110, 120, 8);
    x.font = `600 ${W / 30}px Montserrat`; x.fillStyle = '#f0d27a';
    x.fillText([listing.location, listing.price].filter(Boolean).join(' · ').slice(0, 60), pad, H - pad - 50);
    x.font = `italic 700 ${W / 32}px "Playfair Display"`; x.fillStyle = '#e9ddff';
    x.fillText([profile.full_name, profile.phone].filter(Boolean).join(' · ').slice(0, 50), pad, H - pad);
    const wrapEl = document.createElement('div'); wrapEl.append(cv);
    const b = document.createElement('button'); b.className = 'btn s w'; b.style.marginTop = '8px'; b.textContent = 'Save ' + name;
    b.onclick = () => { try { cv.toBlob((bl) => { const a = document.createElement('a'); a.href = URL.createObjectURL(bl); a.download = `dharma-${name.split(' ')[0].toLowerCase()}.png`; a.click(); }); } catch { toast('Photo blocked, try re-uploading it'); } };
    wrapEl.append(b); box.append(wrapEl);
  }
}

// ---------- LEADS ----------
async function leads() {
  loading();
  const { data } = await sb.from('inquiries').select('*, listings(title)').order('created_at', { ascending: false }).limit(200);
  const sts = ['new', 'contacted', 'viewing', 'closed', 'lost'];
  app.innerHTML = `<h1 style="font-size:22px;margin-bottom:14px">Leads</h1>
  <div class="card">${(data || []).map((q) => `
    <div class="list-item" style="align-items:flex-start">
      <div class="grow">
        <div class="row" style="justify-content:space-between"><b>${esc(q.name)}</b><span class="tag ${q.status}">${q.status}</span></div>
        <p class="hint">${fmtDT(q.created_at)} · ${esc(q.listings?.title || 'General inquiry')}</p>
        ${q.message ? `<p style="font-size:14px;margin-top:4px">${esc(q.message)}</p>` : ''}
        <div class="row" style="margin-top:8px">
          ${q.phone ? `<a class="btn s" href="tel:${esc(q.phone)}">Call</a><a class="btn s o" href="sms:${esc(q.phone)}">Text</a>` : ''}
          ${q.email ? `<a class="btn s o" href="mailto:${esc(q.email)}">Email</a>` : ''}
          <label class="hidden" for="st${q.id}">Status</label><select id="st${q.id}" data-st="${q.id}" style="width:auto;padding:8px">${sts.map((s) => `<option ${s === q.status ? 'selected' : ''}>${s}</option>`).join('')}</select>
        </div>
      </div>
    </div>`).join('') || '<p class="hint">No leads yet. Share your buyer page link on your posts.</p>'}</div>`;
  app.querySelectorAll('[data-st]').forEach((s) => (s.onchange = async () => { await sb.from('inquiries').update({ status: s.value }).eq('id', s.dataset.st); toast('Updated'); }));
}

// ---------- VIEWINGS ----------
async function bookings() {
  loading();
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const { data } = await sb.from('bookings').select('*, listings(title)').gte('starts_at', since).order('starts_at');
  const sts = ['confirmed', 'done', 'no-show', 'cancelled'];
  app.innerHTML = `<h1 style="font-size:22px;margin-bottom:14px">Viewings</h1>
  <div class="card">${(data || []).map((b) => `
    <div class="list-item" style="align-items:flex-start"><div class="grow">
      <div class="row" style="justify-content:space-between"><b>${fmtDT(b.starts_at)}</b><span class="tag ${b.status}">${b.status}</span></div>
      <p>${esc(b.name)} · <span class="hint">${esc(b.listings?.title || 'General')}</span></p>
      <div class="row" style="margin-top:8px">${b.phone ? `<a class="btn s" href="tel:${esc(b.phone)}">Call</a>` : ''}
      <label class="hidden" for="bs${b.id}">Status</label><select id="bs${b.id}" data-bs="${b.id}" style="width:auto;padding:8px">${sts.map((s) => `<option ${s === b.status ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
    </div></div>`).join('') || '<p class="hint">No viewings yet. Buyers book from your buyer page.</p>'}</div>`;
  app.querySelectorAll('[data-bs]').forEach((s) => (s.onchange = async () => { await sb.from('bookings').update({ status: s.value }).eq('id', s.dataset.bs); toast('Updated'); }));
}

// ---------- SETTINGS ----------
function settings() {
  const p = profile, days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  app.innerHTML = `
  <h1 style="font-size:22px;margin-bottom:14px">My page & settings</h1>
  <form class="card" id="sf">
    <label for="sName">Full name</label><input id="sName" maxlength="120" value="${esc(p.full_name)}">
    <label for="sBiz">Brand / team name</label><input id="sBiz" maxlength="120" placeholder="e.g. Pragma Realty" value="${esc(p.business_name)}">
    <label for="sTag">One-line intro</label><input id="sTag" maxlength="160" placeholder="e.g. Helping OFW families find homes in Rizal" value="${esc(p.tagline)}">
    <label for="sPhone">Mobile number</label><input id="sPhone" type="tel" maxlength="40" value="${esc(p.phone)}">
    <label for="sMsg">Messenger link</label><input id="sMsg" type="url" maxlength="200" placeholder="https://m.me/yourpage" value="${esc(p.messenger_url)}">
    <label for="sSlug">Buyer page link</label><div class="row" style="flex-wrap:nowrap"><span class="hint">p.html?a=</span><input id="sSlug" pattern="[a-z0-9-]{3,40}" placeholder="your-name" value="${esc(p.slug)}"></div>
    <p class="hint">Lowercase letters, numbers and dashes.</p>
    <label for="sLang">Default content language</label><select id="sLang">${['Taglish', 'English', 'Filipino'].map((x) => `<option ${x === p.language ? 'selected' : ''}>${x}</option>`).join('')}</select>
    <label>Viewing days</label><div class="row">${days.map((d, i) => `<label style="margin:0;display:flex;gap:6px;align-items:center;font-weight:500"><input type="checkbox" data-day="${i + 1}" style="width:20px;height:20px" ${p.booking_days?.includes(i + 1) ? 'checked' : ''}>${d}</label>`).join('')}</div>
    <div class="grid2"><div><label for="sStart">From</label><input id="sStart" type="time" value="${esc((p.booking_start || '09:00').slice(0, 5))}"></div><div><label for="sEnd">Until</label><input id="sEnd" type="time" value="${esc((p.booking_end || '17:00').slice(0, 5))}"></div></div>
    <label for="sSlot">Viewing length</label><select id="sSlot">${[30, 45, 60, 90, 120].map((m) => `<option value="${m}" ${m === p.slot_minutes ? 'selected' : ''}>${m} minutes</option>`).join('')}</select>
    <p class="err" id="sErr"></p>
    <button class="btn p w" style="margin-top:14px" id="sSave">Save</button>
  </form>
  <div class="card"><b>Plan</b><p class="hint">${esc(p.plan)} · ${p.ai_credits} AI sessions left</p></div>
  <button class="btn o w" id="out">Sign out</button>`;
  $('#sf').onsubmit = async (e) => {
    e.preventDefault(); $('#sSave').disabled = true;
    const row = { full_name: $('#sName').value.trim(), business_name: $('#sBiz').value.trim(), tagline: $('#sTag').value.trim(), phone: $('#sPhone').value.trim(), messenger_url: $('#sMsg').value.trim() || null, slug: $('#sSlug').value.trim().toLowerCase() || null, language: $('#sLang').value, booking_days: [...app.querySelectorAll('[data-day]')].filter((c) => c.checked).map((c) => +c.dataset.day), booking_start: $('#sStart').value, booking_end: $('#sEnd').value, slot_minutes: +$('#sSlot').value };
    const { error } = await sb.from('profiles').update(row).eq('id', user.id);
    $('#sSave').disabled = false;
    if (error) return ($('#sErr').textContent = error.code === '23505' ? 'That page link is taken. Try another.' : error.message);
    await loadProfile(); toast('Saved');
  };
  $('#out').onclick = () => sb.auth.signOut();
}

// initial state when no session
sb.auth.getSession().then(({ data }) => { if (!data.session) { $('#auth').classList.remove('hidden'); } });
