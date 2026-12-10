/* ==========================================================
   WeldConnect - script.js  (the whole site's logic)
   ----------------------------------------------------------
   1) FILL IN the three YOUR-... values in SETTINGS below.
   2) Never put your Paystack SECRET key here (public key only).
   ========================================================== */

/* ---------------------- SETTINGS ---------------------- */
const CFG = {
  SUPABASE_URL: "https://wtnxnwhnlxktltdrdclv.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_bfp1cfe7e8mxWbc-5yIjmg_j51W0SoI",
  PAYSTACK_PUBLIC_KEY: "pk_test_7837f75b1ce6f4370c8c4e47c1c3c440ae87d2e1",

  CONTACT: { phone: "+233 53 198 0487", whatsapp: "233531980487", email: "4260genius@gmail.com" },
  REGIONS: ["Ahafo", "Ashanti", "Bono", "Bono East", "Central", "Eastern", "Greater Accra", "North East", "Northern", "Oti", "Savannah", "Upper East", "Upper West", "Volta", "Western", "Western North"],
  SERVICES: [
    "Gates & fences", "Structural steel", "Metal fabrication", "Pipe welding", "Custom / artistic work",
    "Carpentry & furniture", "Masonry & bricklaying", "Building contractor", "Plumbing", "Electrical work",
    "Painting & finishing", "Tiling & flooring", "Roofing & ceiling", "Repairs & maintenance",
    "Hairdressing & braiding", "Barbering", "Makeup & beauty", "Tailoring & fashion", "Shoe & leather work",
    "Auto mechanic", "Phone & electronics repair", "AC & refrigeration", "Catering & baking",
    "Cleaning services", "Photography & video", "Event & DJ services", "Driving & delivery",
    "Other artisan work"
  ],

  TURNSTILE_SITE_KEY: "0x4AAAAAAGpFy8Fs37j-hwdo",   // Cloudflare Turnstile site key (public). Leave empty to switch the check off.
  FEES: { post_job: 10, apply: 5, unlock: 5, unlock_worker: 5 }   // GH₵ — must match smart-worker function
};
/* ------------------------------------------------------ */

// Clickjacking protection: refuse to run inside someone else's page
if (window.top !== window.self) {
  document.documentElement.style.display = "none";
  try { window.top.location = window.self.location; } catch (e) {}
}

const sb = supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);

/* ===================== HELPERS ===================== */
const $ = id => document.getElementById(id);

function isConfigured() {
  return !CFG.SUPABASE_URL.includes("YOUR-PROJECT") && !CFG.SUPABASE_ANON_KEY.includes("YOUR-SUPABASE");
}
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function money(n) {
  return "GH₵ " + Number(n || 0).toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function fillOptions(select, list, firstLabel) {
  if (!select) return;
  select.innerHTML = (firstLabel ? `<option value="">${esc(firstLabel)}</option>` : "") +
    list.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join("");
}
function waLink(phone, text) {
  let d = String(phone || "").replace(/\D/g, "");
  if (d.startsWith("0")) d = "233" + d.slice(1);
  return `https://wa.me/${d}` + (text ? `?text=${encodeURIComponent(text)}` : "");
}
function toast(msg, type = "ok") {
  const t = document.createElement("div");
  t.className = "toast " + type;
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 4500);
}
async function getUser() {
  const { data } = await sb.auth.getSession();
  return data.session ? data.session.user : null;
}
async function getMyProfile() {
  const user = await getUser();
  if (!user) return null;
  const { data } = await sb.from("profiles").select("*").eq("id", user.id).maybeSingle();
  return data;
}
async function updateAuthLink() {
  const link = $("authLink");
  if (!link || !isConfigured()) return;
  const user = await getUser();
  link.textContent = user ? "Dashboard" : "Log in";
  link.href = user ? "#/dashboard" : "#/login";
}

/* ===================== PHOTOS ===================== */
const BUCKET = "welder-media";
const MAX_WORK_PHOTOS = 8;

function initials(name) {
  return String(name || "?").trim().split(/\s+/).slice(0, 2).map(w => w[0] ? w[0].toUpperCase() : "").join("") || "?";
}
function avatarHtml(url, name, big) {
  const cls = "avatar" + (big ? " avatar-lg" : "");
  return url
    ? `<img class="${cls}" src="${esc(url)}" alt="${esc(name)}" loading="lazy" data-lightbox="${esc(url)}">`
    : `<span class="${cls} avatar-ph">${esc(initials(name))}</span>`;
}
function photoStrip(urls) {
  if (!urls || !urls.length) return "";
  return `<div class="strip">${urls.map(u => `<img src="${esc(u)}" alt="Work photo" loading="lazy" data-lightbox="${esc(u)}">`).join("")}</div>`;
}
function stars(avg, count) {
  if (!count) return '<span class="muted small">No reviews yet</span>';
  return `<span class="stars">★ ${esc(avg)}</span> <span class="muted small">(${esc(count)} review${count == 1 ? "" : "s"})</span>`;
}

function openLightbox(url) {
  const box = document.createElement("div");
  box.className = "lightbox";
  box.innerHTML = `<img src="${esc(url)}" alt="Photo"><button type="button" aria-label="Close">✕</button>`;
  box.addEventListener("click", () => box.remove());
  document.body.appendChild(box);
}
// Shrink a phone photo before uploading (saves data and storage)
function compressImage(file, maxDim, quality) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      c.toBlob(b => b ? resolve(b) : reject(new Error("Could not process that photo.")), "image/jpeg", quality);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That file is not a photo we can read.")); };
    img.src = url;
  });
}
async function uploadPhoto(file, kind) {
  const blob = await compressImage(file, kind === "avatar" ? 500 : 1280, 0.82);
  const path = `${me.id}/${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: "image/jpeg" });
  if (error) throw error;
  const { data } = sb.storage.from(BUCKET).getPublicUrl(path);
  return { path, url: data.publicUrl };
}
function pathFromUrl(url) {
  const i = String(url).indexOf("/" + BUCKET + "/");
  return i < 0 ? null : decodeURIComponent(String(url).slice(i + BUCKET.length + 2).split("?")[0]);
}

/* ===================== ROUTER ===================== */
// Pages: #/  (home)   #/login   #/signup/client   #/signup/welder   #/dashboard   #/admin
let pendingScroll = null;

function currentRoute() {
  const parts = location.hash.replace(/^#\/?/, "").split("/");
  return { name: parts[0] || "home", arg: parts[1] || "" };
}
function showView(name) {
  ["home", "auth", "dashboard", "admin", "terms", "privacy"].forEach(v => { $("view-" + v).hidden = v !== name; });
}
async function route() {
  const { name, arg } = currentRoute();
  $("navLinks").classList.remove("open");
  if (name === "login" || name === "signup") {
    showView("auth"); window.scrollTo(0, 0); await enterAuth(name, arg);
  } else if (name === "dashboard") {
    showView("dashboard"); window.scrollTo(0, 0); await initDashboard();
  } else if (name === "admin") {
    showView("admin"); window.scrollTo(0, 0); await initAdmin();
  } else if (name === "terms" || name === "privacy") {
    showView(name); window.scrollTo(0, 0);
  } else {
    showView("home");
    refreshHomeUser().then(loadFeed);
    if (pendingScroll) {
      const id = pendingScroll; pendingScroll = null;
      setTimeout(() => { const el = $(id); if (el) el.scrollIntoView({ behavior: "smooth" }); }, 60);
    } else window.scrollTo(0, 0);
  }
}

/* ===================== HOME ===================== */
function setTab(t) {
  homeTab = t;
  document.querySelectorAll(".tabs2 button").forEach(b => b.classList.toggle("on", b.dataset.tab === t));
  $("jobFeed").hidden = t !== "jobs";
  $("welderList").hidden = t !== "workers";
  $("browseNote").textContent = t === "jobs"
    ? "Open jobs from clients. Workers: pay GH₵" + CFG.FEES.apply + " to apply, or GH₵" + CFG.FEES.unlock + " to unlock the client's WhatsApp."
    : "Verified workers. Clients: pay GH₵" + CFG.FEES.unlock_worker + " to unlock a worker's phone number.";
}

function loadFeed() { return homeTab === "jobs" ? loadJobs() : loadWelders(); }

function timeAgo(iso) {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 60) return Math.max(m, 1) + " min ago";
  if (m < 1440) return Math.floor(m / 60) + " h ago";
  return Math.floor(m / 1440) + " d ago";
}

function jobButtons(j) {
  const unlockFee = CFG.FEES.unlock, applyFee = CFG.FEES.apply;
  if (!me) {
    return `<a class="btn btn-dark" href="#/signup/welder">Apply for this job · Pay GH₵ ${applyFee}</a>
            <a class="btn btn-gold" href="#/signup/welder">Unlock WhatsApp · Pay GH₵ ${unlockFee}</a>`;
  }
  if (!profile || profile.role !== "welder") return "";
  if (!homeVerified) return '<p class="muted small">Your account is waiting for verification. Once verified you can apply and unlock WhatsApp.</p>';
  return `<a class="btn btn-dark" href="#/dashboard">Apply for this job · Pay GH₵ ${applyFee}</a>` +
    (homeJobUnlocked.has(j.id)
      ? `<button class="btn btn-gold" data-jshow="${esc(j.id)}">Show WhatsApp</button>`
      : `<button class="btn btn-gold" data-junlock="${esc(j.id)}">Unlock WhatsApp · Pay GH₵ ${unlockFee}</button>`);
}

async function loadJobs() {
  const list = $("jobFeed");
  if (!isConfigured()) { list.innerHTML = '<p class="muted">Jobs will appear here once the site is connected to its database.</p>'; return; }
  let q = sb.from("public_jobs").select("*").order("created_at", { ascending: false }).limit(80);
  if ($("dirRegion").value) q = q.eq("region", $("dirRegion").value);
  if ($("dirService").value) q = q.eq("service", $("dirService").value);
  const { data, error } = await q;
  if (error) { list.innerHTML = '<p class="muted">Could not load jobs right now. Please try again later.</p>'; return; }
  const term = ($("dirText").value || "").trim().toLowerCase();
  const rows = term ? data.filter(j => [j.title, j.description, j.town, j.service].join(" ").toLowerCase().includes(term)) : data;
  if (!rows.length) { list.innerHTML = '<p class="muted">No open jobs match your search. Try another town or trade.</p>'; return; }
  list.innerHTML = rows.map(j => `
    <article class="card jcard">
      <div class="tags"><span class="tag tag-service">${esc(j.service)}</span>
        <span class="tag tag-count">${esc(j.applicants)} Applicant${j.applicants == 1 ? "" : "s"}</span></div>
      <h3>${esc(j.title)}</h3>
      <p class="meta">${esc(j.town)}, ${esc(j.region)} · Budget: ${money(j.budget)} · ${esc(timeAgo(j.created_at))}</p>
      <p class="desc">${esc(j.description)}</p>
      <div class="jbtns">${jobButtons(j)}</div>
      <div class="cslot"></div>
      <p class="secure">🔒 Secured · Verified payment required</p>
    </article>`).join("");
}

async function showClientContact(slot, jobId) {
  const { data, error } = await sb.rpc("get_client_contact", { p_job_id: jobId });
  if (error) { toast(error.message, "err"); return; }
  const c = data && data[0];
  slot.innerHTML = c ? `<p><strong>${esc(c.full_name)}</strong><br>
    <a href="tel:${esc(c.phone)}">📞 ${esc(c.phone)}</a> ·
    <a href="${esc(waLink(c.phone, "Hello, I saw your job on WeldConnect."))}" target="_blank" rel="noopener">WhatsApp</a></p>` : "";
}

async function refreshHomeUser() {
  if (!isConfigured()) return;
  try {
    me = await getUser();
    profile = me ? await getMyProfile() : null;
    workerUnlocked = new Set();
    if (me && profile && profile.role === "client") {
      const r = await sb.from("fee_payments").select("target_id").eq("user_id", me.id).eq("kind", "unlock_worker");
      (r.data || []).forEach(x => workerUnlocked.add(x.target_id));
    }
    homeVerified = false; homeJobUnlocked = new Set();
    if (me && profile && profile.role === "welder") {
      const w = await sb.from("welder_profiles").select("verified").eq("id", me.id).maybeSingle();
      homeVerified = !!(w.data && w.data.verified);
      const u = await sb.from("fee_payments").select("job_id").eq("user_id", me.id).eq("kind", "unlock");
      (u.data || []).forEach(x => homeJobUnlocked.add(x.job_id));
    }
    if (!homeTabSet) { homeTabSet = true; if (profile && profile.role === "client") setTab("workers"); }
    if (profile && profile.region && !homeRegionSet && !$("dirRegion").value) {
      $("dirRegion").value = profile.region; homeRegionSet = true;
    }
  } catch (e) {}
}

function workerContactBtn(w) {
  const fee = CFG.FEES.unlock_worker;
  if (!me) return `<a class="btn btn-primary sm" href="#/signup/client">Contact · GH₵ ${fee}</a>`;
  if (!profile || profile.role !== "client") return "";
  return workerUnlocked.has(w.id)
    ? `<button class="btn btn-ghost sm" data-wshow="${esc(w.id)}">Show phone number</button>`
    : `<button class="btn btn-primary sm" data-wunlock="${esc(w.id)}">Contact · GH₵ ${fee}</button>`;
}

async function showWorkerContact(slot, id) {
  const { data, error } = await sb.rpc("get_worker_contact", { p_target: id });
  if (error) { toast(error.message, "err"); return; }
  const c = data && data[0];
  slot.innerHTML = c ? `<p><strong>${esc(c.full_name)}</strong><br>
    <a href="tel:${esc(c.phone)}">📞 ${esc(c.phone)}</a> ·
    <a href="${esc(waLink(c.phone, "Hello, I found you on WeldConnect."))}" target="_blank" rel="noopener">WhatsApp</a></p>` : "";
}

async function loadWelders() {
  const list = $("welderList");
  if (!isConfigured()) {
    list.innerHTML = '<p class="muted">Welder listings will appear here once the site is connected to its database.</p>';
    return;
  }
  let q = sb.from("public_welders").select("*").order("full_name");
  if ($("dirRegion").value) q = q.eq("region", $("dirRegion").value);
  if ($("dirService").value) q = q.contains("skills", [$("dirService").value]);
  const { data, error } = await q;
  if (error) { list.innerHTML = '<p class="muted">Could not load welders right now. Please try again later.</p>'; return; }
  const term = ($("dirText").value || "").trim().toLowerCase();
  const rows = term ? data.filter(w => [w.full_name, w.town, w.bio, (w.skills || []).join(" ")].join(" ").toLowerCase().includes(term)) : data;
  if (!rows.length) { list.innerHTML = '<p class="muted">No verified workers match this filter yet. New workers are joining soon.</p>'; return; }
  list.innerHTML = rows.map(w => {
    const cover = (w.photos && w.photos.length)
      ? `<img class="cover" src="${esc(w.photos[0])}" alt="Work by ${esc(w.full_name)}" loading="lazy" data-lightbox="${esc(w.photos[0])}">`
      : `<div class="cover cover-ph" aria-hidden="true">🛠️</div>`;
    return `
    <article class="card welder wcard">
      ${cover}
      <div class="wbody">
        <div class="who">${avatarHtml(w.avatar_url, w.full_name)}<div>
          <h3>${esc(w.full_name)}</h3><span class="badge b-paid">✓ Verified</span></div></div>
        <p class="muted">📍 ${esc(w.town ? w.town + ", " : "")}${esc(w.region || "")}${w.experience_years ? " · " + esc(w.experience_years) + " yrs" : ""}</p>
        <p>${stars(w.avg_rating, w.review_count)}</p>
        <div class="chips">${(w.skills || []).map(s => `<span class="chip">${esc(s)}</span>`).join("")}</div>
        ${w.bio ? `<p class="bio">${esc(w.bio)}</p>` : ""}
        <div class="actions">${workerContactBtn(w)}
          ${w.review_count ? `<button class="btn btn-ghost sm" data-reviews="${esc(w.id)}">Reviews</button>` : ""}</div>
        <div class="cslot"></div>
        <div class="revbox"></div>
      </div>
    </article>`;
  }).join("");
}

function setupHome() {
  $("year").textContent = new Date().getFullYear();
  fillOptions($("dirRegion"), CFG.REGIONS, "All regions");
  fillOptions($("dirService"), CFG.SERVICES, "All services");

  $("phoneLink").href = "tel:" + CFG.CONTACT.phone.replace(/\s/g, "");
  $("phoneLink").textContent = CFG.CONTACT.phone;
  $("waLink").href = "https://wa.me/" + CFG.CONTACT.whatsapp;
  $("emailLink").href = "mailto:" + CFG.CONTACT.email;
  $("emailLink").textContent = CFG.CONTACT.email;

  $("dirRegion").addEventListener("change", loadFeed);
  $("dirService").addEventListener("change", () => { document.querySelectorAll("#quickChips .qchip").forEach(x => x.classList.toggle("on", x.dataset.q === $("dirService").value)); loadFeed(); });
  $("dirText").addEventListener("input", loadFeed);
  const QUICK = ["Gates & fences", "Carpentry & furniture", "Masonry & bricklaying", "Plumbing", "Electrical work", "Hairdressing & braiding", "Tailoring & fashion", "Barbering", "Auto mechanic", "Painting & finishing", "Tiling & flooring", "Catering & baking", "Building contractor"];
  $("quickChips").innerHTML = '<button type="button" class="qchip on" data-q="">All</button>' + QUICK.map(q => `<button type="button" class="qchip" data-q="${esc(q)}">${esc(q)}</button>`).join("");
  $("quickChips").addEventListener("click", e => {
    const c = e.target.closest("[data-q]");
    if (!c) return;
    $("dirService").value = c.dataset.q;
    document.querySelectorAll("#quickChips .qchip").forEach(x => x.classList.toggle("on", x === c));
    loadFeed();
  });
  document.querySelector(".tabs2").addEventListener("click", e => {
    const b = e.target.closest("[data-tab]");
    if (!b) return;
    setTab(b.dataset.tab); loadFeed();
  });
  $("jobFeed").addEventListener("click", async e => {
    const u = e.target.closest("[data-junlock]");
    if (u) {
      if (!confirm("Pay GH₵ " + CFG.FEES.unlock + " to unlock this client's WhatsApp number?")) return;
      const id = u.dataset.junlock, slot = u.closest("article").querySelector(".cslot");
      payFee("unlock", { job_id: id, target_id: "client" }, async () => { homeJobUnlocked.add(id); await showClientContact(slot, id); });
      return;
    }
    const sh = e.target.closest("[data-jshow]");
    if (sh) await showClientContact(sh.closest("article").querySelector(".cslot"), sh.dataset.jshow);
  });
  $("welderList").addEventListener("click", async e => {
    const wu = e.target.closest("[data-wunlock]");
    if (wu) {
      if (!confirm("Pay GH₵ " + CFG.FEES.unlock_worker + " to unlock this worker's phone number?")) return;
      const id = wu.dataset.wunlock, slot = wu.closest("article").querySelector(".cslot");
      payFee("unlock_worker", { target_id: id }, async () => { await showWorkerContact(slot, id); await loadWelders(); });
      return;
    }
    const ws = e.target.closest("[data-wshow]");
    if (ws) { await showWorkerContact(ws.closest("article").querySelector(".cslot"), ws.dataset.wshow); return; }
    const b = e.target.closest("[data-reviews]");
    if (!b) return;
    const box = b.closest("article").querySelector(".revbox");
    if (box.innerHTML) { box.innerHTML = ""; return; }
    const { data, error } = await sb.rpc("get_reviews", { p_worker: b.dataset.reviews });
    if (error) return toast(error.message, "err");
    box.innerHTML = data.map(r => `<div class="review"><span class="stars">${"★".repeat(r.rating)}${"☆".repeat(5 - r.rating)}</span>
      ${r.comment ? `<p>${esc(r.comment)}</p>` : ""}<p class="muted small">${esc(r.reviewer)} · ${new Date(r.created_at).toLocaleDateString("en-GB")}</p></div>`).join("");
  });
  setTab("jobs");
  refreshHomeUser().then(loadFeed);

  const form = $("contactForm"), msg = $("formMsg");
  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (!isConfigured()) { toast("Site is not connected to its database yet.", "warn"); return; }
    const fd = Object.fromEntries(new FormData(form));
    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    const { error } = await sb.from("requests").insert({
      name: fd.name.trim(), contact: fd.contact.trim(), role: fd.role, message: (fd.message || "").trim()
    });
    btn.disabled = false;
    if (error) { toast("Could not send your message. Please try again or call us.", "err"); return; }
    msg.style.display = "block";
    form.reset();
    setTimeout(() => { msg.style.display = "none"; }, 6000);
  });
}

/* ===================== LOGIN / SIGN UP ===================== */
function showAuthMsg(text, type) {
  const m = $("authMsg");
  m.textContent = text;
  m.className = "form-msg " + (type || "");
  m.style.display = "block";
}
function setAuthMode(mode) {
  const signup = mode === "signup";
  $("loginForm").hidden = signup;
  $("signupForm").hidden = !signup;
  $("tabLogin").classList.toggle("active", !signup);
  $("tabSignup").classList.toggle("active", signup);
  $("authMsg").style.display = "none";
}
function syncRole() { $("welderFields").hidden = $("roleSelect").value !== "welder"; }

async function enterAuth(name, arg) {
  if (arg === "welder" || arg === "client") $("roleSelect").value = arg;
  syncRole();
  setAuthMode(name === "signup" ? "signup" : "login");
  if (!isConfigured()) { showAuthMsg("This site is not connected to its database yet. Fill in the settings at the top of script.js.", "err"); return; }
  if (await getUser()) location.hash = "#/dashboard";
}

/* ---- Bot check (Cloudflare Turnstile), only active when a site key is set ---- */
const captchaTokens = {}, captchaIds = {};
function setupCaptcha() {
  if (!CFG.TURNSTILE_SITE_KEY) return;
  const go = () => document.querySelectorAll(".cf-slot").forEach(el => {
    const name = el.dataset.for;
    if (captchaIds[name] !== undefined) return;
    captchaIds[name] = window.turnstile.render(el, {
      sitekey: CFG.TURNSTILE_SITE_KEY,
      callback: t => { captchaTokens[name] = t; },
      "expired-callback": () => { captchaTokens[name] = ""; },
      "error-callback": () => { captchaTokens[name] = ""; }
    });
  });
  if (window.turnstile) return go();
  const sc = document.createElement("script");
  sc.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  sc.async = true; sc.onload = go;
  document.head.appendChild(sc);
}
function captchaOpt(name) {
  if (!CFG.TURNSTILE_SITE_KEY) return {};
  return { captchaToken: captchaTokens[name] || "" };
}
function captchaDone(name) {
  if (!CFG.TURNSTILE_SITE_KEY || captchaIds[name] === undefined) return;
  captchaTokens[name] = "";
  try { window.turnstile.reset(captchaIds[name]); } catch (e) {}
}
function captchaMissing(name) {
  return CFG.TURNSTILE_SITE_KEY && !captchaTokens[name];
}

function setupAuth() {
  setupCaptcha();
  fillOptions($("regionSelect"), CFG.REGIONS, "Select region");
  $("skillChecks").innerHTML = CFG.SERVICES.map(s =>
    `<label><input type="checkbox" name="skills" value="${esc(s)}"> ${esc(s)}</label>`).join("");

  $("tabLogin").addEventListener("click", () => setAuthMode("login"));
  $("tabSignup").addEventListener("click", () => setAuthMode("signup"));
  $("roleSelect").addEventListener("change", syncRole);

  $("loginForm").addEventListener("submit", async e => {
    e.preventDefault();
    if (!isConfigured()) return showAuthMsg("Site is not connected to its database yet.", "err");
    const fd = Object.fromEntries(new FormData($("loginForm")));
    if (captchaMissing("login")) return showAuthMsg("Please wait for the security check to finish, then try again.", "err");
    const btn = $("loginForm").querySelector("button[type=submit]");
    btn.disabled = true;
    const { error } = await sb.auth.signInWithPassword({ email: fd.email.trim(), password: fd.password, options: captchaOpt("login") });
    captchaDone("login");
    btn.disabled = false;
    if (error) return showAuthMsg(error.message, "err");
    location.hash = "#/dashboard";
  });

  $("forgotLink").addEventListener("click", async e => {
    e.preventDefault();
    const email = $("loginForm").email.value.trim();
    if (!email) return showAuthMsg('Type your email above first, then tap "Forgot password?".', "err");
    if (captchaMissing("login")) return showAuthMsg("Please wait for the security check to finish, then tap again.", "err");
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.href.split("#")[0] + "#/dashboard", ...captchaOpt("login") });
    captchaDone("login");
    showAuthMsg(error ? error.message : "Check your email for a password reset link.", error ? "err" : "ok");
  });

  $("signupForm").addEventListener("submit", async e => {
    e.preventDefault();
    if (!isConfigured()) return showAuthMsg("Site is not connected to its database yet.", "err");
    const fd = new FormData($("signupForm"));
    const role = fd.get("role");
    const skills = fd.getAll("skills");
    if (role === "welder" && !skills.length) return showAuthMsg("Please choose at least one skill.", "err");

    if (captchaMissing("signup")) return showAuthMsg("Please wait for the security check to finish, then try again.", "err");
    const btn = $("signupForm").querySelector("button[type=submit]");
    btn.disabled = true;
    const { data, error } = await sb.auth.signUp({
      email: String(fd.get("email")).trim(),
      password: fd.get("password"),
      options: {
        ...captchaOpt("signup"),
        data: {
          role,
          full_name: String(fd.get("full_name")).trim(),
          phone: String(fd.get("phone")).trim(),
          region: fd.get("region"),
          town: String(fd.get("town")).trim(),
          skills,
          experience_years: fd.get("experience_years") || "",
          bio: String(fd.get("bio") || "").trim()
        }
      }
    });
    captchaDone("signup");
    btn.disabled = false;
    if (error) return showAuthMsg(error.message, "err");
    if (data.session) location.hash = "#/dashboard";
    else { setAuthMode("login"); showAuthMsg("Account created! Check your email to confirm your address, then log in.", "ok"); }
  });
}

/* ===================== DASHBOARD (clients + welders) ===================== */
const dashApp = $("dashApp");
let me = null, profile = null, wp = null, myPhotos = [], unlocked = new Set(), reviewed = new Set(), notes = [], workerUnlocked = new Set(), homeRegionSet = false, homeTabSet = false, homeVerified = false, homeJobUnlocked = new Set(), homeTab = "jobs";
const jobsById = new Map();

const STATUS = {
  open: "Open", assigned: "Worker hired", paid: "Paid", completed: "Completed", cancelled: "Cancelled",
  pending: "Pending", accepted: "Accepted", rejected: "Not selected"
};
const badge = s => `<span class="badge b-${esc(s)}">${esc(STATUS[s] || s)}</span>`;
const notice = t => `<div class="banner">${t}</div>`;
const regionOptions = sel => CFG.REGIONS.map(r => `<option ${r === sel ? "selected" : ""}>${esc(r)}</option>`).join("");
const serviceOptions = sel => CFG.SERVICES.map(s => `<option ${s === sel ? "selected" : ""}>${esc(s)}</option>`).join("");
const extraOf = el => el.closest("article").querySelector(".extra");

async function initDashboard() {
  wp = null;
  if (!isConfigured()) { dashApp.innerHTML = notice("This site is not connected to its database yet. Fill in the settings at the top of script.js."); return; }
  me = await getUser();
  if (!me) { location.hash = "#/login"; return; }
  profile = await getMyProfile();
  if (!profile) { dashApp.innerHTML = notice("We could not find your profile. Please log out and sign up again."); return; }
  if (profile.role === "welder") {
    const { data } = await sb.from("welder_profiles").select("*").eq("id", me.id).maybeSingle();
    wp = data || { verified: false, skills: [] };
    const ph = await sb.from("welder_photos").select("*").eq("welder_id", me.id).order("created_at");
    myPhotos = ph.data || [];
  }
  unlocked = new Set();
  if (profile.role !== "admin") {
    const ul = await sb.from("fee_payments").select("job_id, target_id").eq("user_id", me.id).eq("kind", "unlock");
    (ul.data || []).forEach(r => unlocked.add(r.job_id + ":" + r.target_id));
  }
  reviewed = new Set();
  if (profile.role === "client") {
    const rv = await sb.from("reviews").select("job_id").eq("reviewer_id", me.id);
    (rv.data || []).forEach(r => reviewed.add(r.job_id));
  }
  await renderDash();
}

async function loadNotes() {
  notes = [];
  if (profile.role === "admin") return;
  const { data } = await sb.from("notifications").select("*").eq("user_id", me.id).order("created_at", { ascending: false }).limit(15);
  notes = data || [];
}
function notesView() {
  if (!notes.length) return "";
  const unread = notes.filter(n => !n.read).length;
  return `<section class="card panel"><div class="row"><h2>🔔 Notifications${unread ? ` <span class="badge b-assigned">${unread} new</span>` : ""}</h2>
    ${unread ? '<button class="btn btn-ghost sm" data-action="mark-read">Mark all read</button>' : ""}</div>
    <div class="stack">${notes.slice(0, 8).map(n => `<p class="${n.read ? "muted" : ""}">${n.read ? "" : "● "}${esc(n.message)} <span class="muted small">${new Date(n.created_at).toLocaleString("en-GB")}</span></p>`).join("")}</div></section>`;
}

async function renderDash() {
  await loadNotes();
  const roleLine = { client: "Client account", welder: "Worker account", admin: "Administrator" }[profile.role];
  const head = `
    <div class="dash-head">
      <div><h1>Hello, ${esc((profile.full_name || "there").split(" ")[0])} 👋</h1><p class="muted">${roleLine}</p></div>
      <button class="btn btn-ghost sm" data-action="logout">Log out</button>
    </div>`;
  let body;
  if (profile.role === "admin") {
    body = `<section class="card panel"><h2>Admin</h2><p class="muted">Verify workers, read messages and track fees.</p><a class="btn btn-primary" href="#/admin">Open admin panel</a></section>`;
  } else if (profile.role === "client") body = await clientView();
  else body = await welderView();
  dashApp.innerHTML = head + pendingBanner() + notesView() + body + mediaView() + profileView();
}

function contactBtn(jobId, targetId, whose) {
  return unlocked.has(jobId + ":" + targetId)
    ? `<button class="btn btn-ghost sm" data-action="show-contact" data-job="${esc(jobId)}" data-target="${esc(targetId)}">Show phone number</button>`
    : `<button class="btn btn-primary sm" data-action="unlock" data-job="${esc(jobId)}" data-target="${esc(targetId)}">Unlock ${esc(whose)} phone · GH₵ ${CFG.FEES.unlock}</button>`;
}

async function clientView() {
  const { data: jobs, error } = await sb.from("jobs").select("*").eq("client_id", me.id).order("created_at", { ascending: false });
  if (error) return notice("Could not load your jobs: " + esc(error.message));
  jobsById.clear(); jobs.forEach(j => jobsById.set(j.id, j));

  const form = `
    <section class="card panel">
      <h2>Post a job</h2>
      <form data-form="post-job" class="form-grid">
        <label class="full">Job title <input name="title" required maxlength="120" placeholder="e.g. Build a wardrobe, install a 3m gate, plaster a house"></label>
        <label>Type of work <select name="service">${serviceOptions()}</select></label>
        <label>Budget (GH₵) <input name="budget" type="number" min="1" step="0.01" required></label>
        <label>Region <select name="region">${regionOptions(profile.region)}</select></label>
        <label>Town / area <input name="town" required maxlength="80" value="${esc(profile.town || "")}"></label>
        <label class="full">Describe the work <textarea name="description" required maxlength="1500" placeholder="Sizes, materials, timeline, anything the worker should know"></textarea></label>
        <p class="muted small full">Posting a job costs GH₵ ${CFG.FEES.post_job}. You pay with Mobile Money or card, then your job goes live straight away.</p>
        <div class="full"><button class="btn btn-primary" type="submit">Pay GH₵ ${CFG.FEES.post_job} &amp; post job</button></div>
      </form>
    </section>`;

  const cards = jobs.map(j => {
    let actions = "";
    if (j.status === "open") actions = `<button class="btn btn-ghost sm" data-action="view-apps" data-id="${j.id}">View offers</button><button class="btn btn-ghost sm" data-action="cancel-job" data-id="${j.id}">Cancel</button>`;
    else if (j.status === "assigned" || j.status === "paid") actions = `<button class="btn btn-ghost sm" data-action="view-apps" data-id="${j.id}">View offers</button><button class="btn btn-primary sm" data-action="complete-job" data-id="${j.id}">Mark job done</button><button class="btn btn-ghost sm" data-action="cancel-job" data-id="${j.id}">Cancel</button>`;
    else if (j.status === "completed") actions = `<button class="btn btn-ghost sm" data-action="view-apps" data-id="${j.id}">View offers</button>` +
      (reviewed.has(j.id) ? '<span class="badge b-paid">Reviewed</span>' : `<button class="btn btn-primary sm" data-action="review-form" data-id="${j.id}">Rate the worker</button>`);
    return `
      <article class="card job">
        <div class="row"><h3>${esc(j.title)}</h3>${badge(j.status)}</div>
        <p class="muted">${esc(j.service)} · ${esc(j.town)}, ${esc(j.region)} · Budget ${money(j.budget)}${j.agreed_price ? " · Agreed " + money(j.agreed_price) : ""}</p>
        <p>${esc(j.description)}</p>
        <div class="actions">${actions}</div>
        <div class="extra"></div>
      </article>`;
  }).join("") || '<p class="muted">You have not posted any jobs yet.</p>';

  return form + `<section class="panel"><h2>My jobs</h2><div class="stack">${cards}</div></section>`;
}

async function welderView() {
  if (!wp.verified) {
    return notice("⏳ <strong>Your account is waiting for verification.</strong> WeldConnect will verify you shortly and may call or WhatsApp you on " + esc(profile.phone || "your number") + ". Once verified, you can view and apply for jobs here.");
  }
  const [jobsRes, appsRes] = await Promise.all([
    sb.from("jobs").select("*").eq("status", "open").order("created_at", { ascending: false }),
    sb.from("applications").select("*, job:jobs(id,client_id,title,service,region,town,status,agreed_price)").eq("welder_id", me.id).order("created_at", { ascending: false })
  ]);
  const jobs = jobsRes.data || [], apps = appsRes.data || [];
  const applied = new Set(apps.map(a => a.job_id));

  const jobCards = jobs.map(j => `
    <article class="card job" data-region="${esc(j.region)}" data-service="${esc(j.service)}" data-text="${esc([j.title, j.description, j.town].join(" ").toLowerCase())}">
      <div class="row"><h3>${esc(j.title)}</h3><strong>${money(j.budget)}</strong></div>
      <p class="muted">${esc(j.service)} · ${esc(j.town)}, ${esc(j.region)}</p>
      <p>${esc(j.description)}</p>
      <div class="actions">${applied.has(j.id)
        ? '<span class="badge b-pending">Applied</span>'
        : `<button class="btn btn-primary sm" data-action="apply-form" data-id="${j.id}" data-budget="${j.budget}">Apply · GH₵ ${CFG.FEES.apply}</button>`}</div>
      <div class="extra"></div>
    </article>`).join("") || '<p class="muted">No open jobs right now. Check back soon.</p>';

  const appCards = apps.map(a => {
    const j = a.job;
    const info = a.status === "accepted" ? '<p class="muted">🎉 The client hired you for this job. Unlock their number to agree the details.</p>' : "";
    const slot = (j && j.client_id && a.status !== "rejected") ? `<div class="cslot">${contactBtn(j.id, j.client_id, "client's")}</div>` : "";
    return `
      <article class="card job">
        <div class="row"><h3>${esc(j ? j.title : "Job no longer available")}</h3>${badge(a.status)}</div>
        <p class="muted">Your price ${money(a.price)}${j ? " · " + esc(j.town) + ", " + esc(j.region) : ""}</p>
        ${info}${slot}
        ${(j && j.client_id) ? `<div class="actions"><button class="link-btn" data-action="report" data-target="${esc(j.client_id)}" data-job="${esc(j.id)}">Report this client</button></div>` : ""}
      </article>`;
  }).join("") || '<p class="muted">You have not applied for any jobs yet.</p>';

  return `
    <section class="panel">
      <div class="row"><h2>Open jobs</h2>
        <select id="jobRegion" aria-label="Filter by region"><option value="">All regions</option>${regionOptions(profile.region)}</select>
      </div>
      <div class="filters">
        <input id="jobText" type="search" placeholder="Search jobs or town…" aria-label="Search jobs">
        <select id="jobService" aria-label="Filter by trade"><option value="">All trades</option>${serviceOptions()}</select>
      </div>
      <div class="stack" id="jobList">${jobCards}</div>
    </section>
    <section class="panel"><h2>My applications</h2><div class="stack">${appCards}</div></section>`;
}

function mediaView() {
  if (profile.role !== "welder") return "";
  const thumbs = myPhotos.map(p => `
    <div class="thumb"><img src="${esc(p.url)}" alt="Work photo" loading="lazy" data-lightbox="${esc(p.url)}">
      <button type="button" class="del" data-action="del-photo" data-id="${p.id}" aria-label="Delete photo">✕</button></div>`).join("");
  return `
    <section class="card panel">
      <h2>My photos</h2>
      <p class="muted">Clients choose workers they can see. Add a clear profile picture and photos of your best work.</p>
      <div class="who" style="margin:14px 0">${avatarHtml(wp.avatar_url, profile.full_name, true)}
        <label class="btn btn-ghost sm filebtn">${wp.avatar_url ? "Change profile picture" : "Add profile picture"}
          <input type="file" accept="image/*" data-upload="avatar" hidden></label></div>
      <div class="gallery">${thumbs || '<p class="muted">No work photos yet.</p>'}</div>
      <label class="btn btn-primary sm filebtn" style="margin-top:14px">＋ Add work photos (${myPhotos.length}/${MAX_WORK_PHOTOS})
        <input type="file" accept="image/*" multiple data-upload="photos" hidden></label>
      <p class="muted small" id="uploadMsg"></p>
    </section>`;
}

function profileView() {
  if (profile.role === "admin") return "";
  const welderBits = profile.role === "welder" ? `
    <div class="full"><label>Skills</label>
      <div class="checks">${CFG.SERVICES.map(s => `<label><input type="checkbox" name="skills" value="${esc(s)}" ${(wp.skills || []).includes(s) ? "checked" : ""}> ${esc(s)}</label>`).join("")}</div></div>
    <label>Years of experience <input name="experience_years" type="number" min="0" max="60" value="${esc(wp.experience_years ?? "")}"></label>
    <span></span>
    <label class="full">About you <textarea name="bio" maxlength="600">${esc(wp.bio || "")}</textarea></label>` : "";
  return `
    <details class="card panel">
      <summary><strong>My profile</strong></summary>
      <form data-form="profile" class="form-grid" style="margin-top:16px">
        <label>Full name <input name="full_name" required maxlength="100" value="${esc(profile.full_name)}"></label>
        <label>Phone <input name="phone" required value="${esc(profile.phone)}"></label>
        <label>Region <select name="region">${regionOptions(profile.region)}</select></label>
        <label>Town / area <input name="town" required maxlength="80" value="${esc(profile.town)}"></label>
        ${welderBits}
        <div class="full"><button class="btn btn-primary" type="submit">Save profile</button></div>
      </form>
    </details>`;
}

/* ---- Fees (Paystack, GH₵10 each) ---- */
const PAY_FUNCTION = "smart-worker";   // must match the function name in Supabase
const DONE_MSG = {
  post_job: "Job posted! Verified workers can now send you offers.",
  apply: "Offer sent!",
  unlock: "Phone number unlocked.",
  unlock_worker: "Phone number unlocked."
};

function payFee(kind, payload, onDone) {
  const ref = "WC-" + kind + "-" + me.id.slice(0, 6) + "-" + Date.now();
  const handler = PaystackPop.setup({
    key: CFG.PAYSTACK_PUBLIC_KEY,
    email: me.email,
    amount: Math.round(CFG.FEES[kind] * 100),   // pesewas
    currency: "GHS",
    ref,
    metadata: { kind },
    callback: function (resp) { finishFee(kind, resp.reference, payload, onDone); },
    onClose: function () { toast("Payment window closed. You were not charged.", "warn"); }
  });
  handler.openIframe();
}

async function callPayFunction(kind, reference, payload) {
  const fnUrl = CFG.SUPABASE_URL + "/functions/v1/" + PAY_FUNCTION;
  try {
    const { data: sess } = await sb.auth.getSession();
    const token = sess.session ? sess.session.access_token : "";
    const res = await fetch(fnUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token, "apikey": CFG.SUPABASE_ANON_KEY },
      body: JSON.stringify({ kind, reference, ...payload })
    });
    const text = await res.text();
    let body = {};
    try { body = JSON.parse(text); } catch (e) {}
    if (!res.ok || body.error) return { error: "[" + res.status + "] " + (body.error || body.message || text.slice(0, 120) || "no details") };
    return { data: body };
  } catch (e) {
    return { error: "Could not reach the payment service (" + (e.message || e) + ")" };
  }
}

async function finishFee(kind, reference, payload, onDone) {
  try { localStorage.setItem("wc_pending", JSON.stringify({ kind, reference, payload, uid: me.id })); } catch (e) {}
  toast("Confirming your payment…");
  const r = await callPayFunction(kind, reference, payload);
  if (r.error) {
    toast("We got your payment but could not finish: " + r.error + " | ref " + reference, "err");
    return renderDash();   // shows the Retry banner
  }
  try { localStorage.removeItem("wc_pending"); } catch (e) {}
  if (kind === "unlock") unlocked.add(payload.job_id + ":" + payload.target_id);
  if (kind === "unlock" && payload.target_id === "client") homeJobUnlocked.add(payload.job_id);
  if (kind === "unlock_worker") workerUnlocked.add(payload.target_id);
  toast(DONE_MSG[kind] || "Done.");
  if (onDone) await onDone(r.data); else await renderDash();
}

function getPending() {
  try {
    const p = JSON.parse(localStorage.getItem("wc_pending") || "null");
    return p && me && p.uid === me.id ? p : null;
  } catch (e) { return null; }
}
function pendingBanner() {
  const p = getPending();
  if (!p) return "";
  return `<div class="banner"><strong>We received your GH₵ ${CFG.FEES[p.kind]} payment but the last step did not finish.</strong>
    Tap Retry. You will not be charged again. (Ref ${esc(p.reference)})
    <div class="actions"><button class="btn btn-primary sm" data-action="retry-pending">Retry now</button>
    <button class="btn btn-ghost sm" data-action="dismiss-pending">Dismiss</button></div></div>`;
}

async function showContactInto(slot, jobId, targetId) {
  const { data, error } = await sb.rpc("get_contact", { p_job_id: jobId, p_target: targetId });
  if (error) { toast(error.message, "err"); return; }
  const c = data && data[0];
  slot.innerHTML = c ? `<p><strong>${esc(c.full_name)}</strong><br>
    <a href="tel:${esc(c.phone)}">📞 ${esc(c.phone)}</a> ·
    <a href="${esc(waLink(c.phone, "Hello, I found you on WeldConnect about a job."))}" target="_blank" rel="noopener">WhatsApp</a></p>` : "";
}

/* ---- Dashboard events ---- */
function setupDashboard() {
  dashApp.addEventListener("click", async e => {
    const b = e.target.closest("[data-action]");
    if (!b) return;
    const id = b.dataset.id, act = b.dataset.action;

    if (act === "del-photo") {
      if (!confirm("Delete this photo?")) return;
      const photo = myPhotos.find(x => x.id === id);
      const { error } = await sb.from("welder_photos").delete().eq("id", id);
      if (error) return toast(error.message, "err");
      if (photo && photo.path) sb.storage.from(BUCKET).remove([photo.path]);
      myPhotos = myPhotos.filter(x => x.id !== id);
      return renderDash();
    }

    if (act === "logout") { await sb.auth.signOut(); location.hash = "#/"; updateAuthLink(); return; }

    if (act === "view-apps") {
      const box = extraOf(b);
      const job = jobsById.get(id);
      box.innerHTML = '<p class="muted">Loading offers…</p>';
      const { data, error } = await sb.rpc("job_applications", { p_job_id: id });
      if (error) { box.innerHTML = ""; toast(error.message, "err"); return; }
      box.innerHTML = data.length ? data.map(a => {
        const canHire = job && job.status === "open" && a.status === "pending";
        return `
        <div class="offer">
          <div class="row"><div class="who">${avatarHtml(a.avatar_url, a.full_name)}<strong>${esc(a.full_name)}</strong></div><strong>${money(a.price)}</strong></div>
          <p>${stars(a.avg_rating, a.review_count)}</p>
          ${photoStrip(a.photos)}
          <p class="muted">${esc(a.town || "")}, ${esc(a.region || "")} · ${esc(a.experience_years ?? "?")} yrs · ${esc((a.skills || []).join(", "))}</p>
          ${a.bio ? `<p>${esc(a.bio)}</p>` : ""}
          ${a.message ? `<p>“${esc(a.message)}”</p>` : ""}
          <div class="actions">${canHire ? `<button class="btn btn-primary sm" data-action="accept" data-id="${a.id}">Hire this worker</button>` : badge(a.status)}</div>
          <div class="cslot">${contactBtn(id, a.welder_id, "worker's")}</div>
          <div class="actions"><button class="link-btn" data-action="report" data-target="${esc(a.welder_id)}" data-job="${esc(id)}">Report this worker</button></div>
        </div>`;
      }).join("") : '<p class="muted">No offers yet. Verified workers in your region will respond soon.</p>';
      return;
    }

    if (act === "accept") {
      if (!confirm("Hire this worker? Your other offers will be closed and the job will stop taking offers.")) return;
      const { error } = await sb.rpc("accept_application", { p_app_id: id });
      if (error) return toast(error.message, "err");
      toast("Worker hired. Unlock their phone number to talk."); return renderDash();
    }
    if (act === "cancel-job") {
      if (!confirm("Cancel this job?")) return;
      const { error } = await sb.rpc("cancel_job", { p_job_id: id });
      if (error) return toast(error.message, "err");
      return renderDash();
    }
    if (act === "complete-job") {
      if (!confirm("Mark this job as done?")) return;
      const { error } = await sb.rpc("complete_job", { p_job_id: id });
      if (error) return toast(error.message, "err");
      toast("Job marked as done. Thank you!"); return renderDash();
    }

    if (act === "unlock") {
      const job = b.dataset.job, target = b.dataset.target;
      if (!confirm("Unlock this phone number for GH₵ " + CFG.FEES.unlock + "?")) return;
      const slot = b.closest(".cslot");
      payFee("unlock", { job_id: job, target_id: target }, async () => {
        if (slot && slot.isConnected) await showContactInto(slot, job, target); else await renderDash();
      });
      return;
    }
    if (act === "show-contact") { await showContactInto(b.closest(".cslot"), b.dataset.job, b.dataset.target); return; }

    if (act === "mark-read") {
      await sb.from("notifications").update({ read: true }).eq("user_id", me.id).eq("read", false);
      return renderDash();
    }
    if (act === "report") {
      const reason = prompt("What is the problem? (a few words are enough)");
      if (!reason || reason.trim().length < 3) return;
      const { error } = await sb.rpc("report_user", { p_target: b.dataset.target, p_job_id: b.dataset.job || null, p_reason: reason.trim() });
      return error ? toast(error.message, "err") : toast("Thank you. We received your report and will look into it.");
    }
    if (act === "review-form") {
      const box = extraOf(b);
      box.innerHTML = `
        <form data-form="review" data-job="${esc(id)}" class="offer form-grid">
          <label>Rating <select name="rating"><option value="5">★★★★★ Excellent</option><option value="4">★★★★ Good</option><option value="3">★★★ Okay</option><option value="2">★★ Poor</option><option value="1">★ Very bad</option></select></label>
          <span></span>
          <label class="full">Comment (optional) <textarea name="comment" maxlength="600" placeholder="How was the work and the worker?"></textarea></label>
          <div class="full"><button class="btn btn-primary sm" type="submit">Send review</button></div>
        </form>`;
      b.hidden = true; return;
    }

    if (act === "retry-pending") {
      const p = getPending();
      if (!p) return renderDash();
      return finishFee(p.kind, p.reference, p.payload, null);
    }
    if (act === "dismiss-pending") {
      if (!confirm("Dismiss this? If you were charged and your job or offer is missing, contact us on " + CFG.CONTACT.phone + " first.")) return;
      try { localStorage.removeItem("wc_pending"); } catch (e) {}
      return renderDash();
    }

    if (act === "apply-form") {
      const box = extraOf(b);
      box.innerHTML = `
        <form data-form="apply" data-job="${esc(id)}" class="offer form-grid">
          <label>Your price (GH₵) <input name="price" type="number" min="1" step="0.01" required value="${esc(b.dataset.budget)}"></label>
          <span></span>
          <label class="full">Message to the client <textarea name="message" maxlength="600" placeholder="Tell the client why you are the right worker and how soon you can start"></textarea></label>
          <p class="muted small full">Applying costs GH₵ ${CFG.FEES.apply}, paid with Mobile Money or card.</p>
          <div class="full"><button class="btn btn-primary sm" type="submit">Pay GH₵ ${CFG.FEES.apply} &amp; send offer</button></div>
        </form>`;
      b.hidden = true;
    }
  });

  dashApp.addEventListener("change", async e => {
    const up = e.target.closest("[data-upload]");
    if (up && up.files && up.files.length) {
      const kind = up.dataset.upload;
      const files = Array.from(up.files);
      const msg = $("uploadMsg");
      try {
        if (kind === "avatar") {
          msg.textContent = "Uploading…";
          const old = wp.avatar_url;
          const { url } = await uploadPhoto(files[0], "avatar");
          const { error } = await sb.from("welder_profiles").update({ avatar_url: url }).eq("id", me.id);
          if (error) throw error;
          wp.avatar_url = url;
          const oldPath = old && pathFromUrl(old);
          if (oldPath) sb.storage.from(BUCKET).remove([oldPath]);
        } else {
          const room = MAX_WORK_PHOTOS - myPhotos.length;
          if (room <= 0) throw new Error("You already have " + MAX_WORK_PHOTOS + " photos. Delete one to add another.");
          const take = files.slice(0, room);
          for (let i = 0; i < take.length; i++) {
            msg.textContent = "Uploading photo " + (i + 1) + " of " + take.length + "…";
            const { path, url } = await uploadPhoto(take[i], "work");
            const { data, error } = await sb.from("welder_photos").insert({ welder_id: me.id, url, path }).select().single();
            if (error) throw error;
            myPhotos.push(data);
          }
          if (files.length > room) toast("Only " + room + " photo(s) fitted. The rest were skipped.", "warn");
        }
        toast("Photo saved.");
        await renderDash();
      } catch (err) {
        toast(err.message || "Upload failed.", "err");
        if (msg) msg.textContent = "";
      }
      return;
    }
    if (e.target.id === "jobRegion" || e.target.id === "jobService") applyJobFilter();
  });
  dashApp.addEventListener("input", e => { if (e.target.id === "jobText") applyJobFilter(); });
  function applyJobFilter() {
    const r = ($("jobRegion") || {}).value || "", sv = ($("jobService") || {}).value || "";
    const t = (($("jobText") || {}).value || "").trim().toLowerCase();
    document.querySelectorAll("#jobList .job").forEach(card => {
      card.hidden = (r && card.dataset.region !== r) || (sv && card.dataset.service !== sv) || (t && !card.dataset.text.includes(t));
    });
  }

  dashApp.addEventListener("submit", async e => {
    const f = e.target.closest("[data-form]");
    if (!f) return;
    e.preventDefault();
    const kind = f.dataset.form;
    const fd = new FormData(f);
    const btn = f.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      if (kind === "post-job") {
        const budget = Number(fd.get("budget"));
        if (!(budget > 0)) throw new Error("Enter a valid budget.");
        const job = {
          title: fd.get("title").trim(), description: fd.get("description").trim(),
          service: fd.get("service"), region: fd.get("region"), town: fd.get("town").trim(), budget
        };
        if (job.title.length < 3) throw new Error("Job title is too short.");
        payFee("post_job", { job });
        btn.disabled = false;
        return;
      }
      if (kind === "review") {
        const { error } = await sb.rpc("leave_review", { p_job_id: f.dataset.job, p_rating: Number(fd.get("rating")), p_comment: (fd.get("comment") || "").trim() });
        if (error) throw error;
        reviewed.add(f.dataset.job);
        toast("Thank you for your review!");
        return renderDash();
      }
      if (kind === "apply") {
        const price = Number(fd.get("price"));
        if (!(price > 0)) throw new Error("Enter a valid price.");
        payFee("apply", { job_id: f.dataset.job, price, message: (fd.get("message") || "").trim() });
        btn.disabled = false;
        return;
      }
      if (kind === "profile") {
        const { error } = await sb.from("profiles").update({
          full_name: fd.get("full_name").trim(), phone: fd.get("phone").trim(), region: fd.get("region"), town: fd.get("town").trim()
        }).eq("id", me.id);
        if (error) throw error;
        if (profile.role === "welder") {
          const skills = fd.getAll("skills");
          if (!skills.length) throw new Error("Choose at least one skill.");
          const exp = fd.get("experience_years");
          const { error: e2 } = await sb.from("welder_profiles").update({
            skills, experience_years: exp === "" ? null : Number(exp), bio: (fd.get("bio") || "").trim()
          }).eq("id", me.id);
          if (e2) throw e2;
        }
        toast("Profile saved.");
        profile = await getMyProfile();
        if (profile.role === "welder") { const { data } = await sb.from("welder_profiles").select("*").eq("id", me.id).maybeSingle(); wp = data; }
      }
      await renderDash();
    } catch (err) {
      toast(err.message || "Something went wrong.", "err");
      btn.disabled = false;
    }
  });
}

/* ===================== ADMIN ===================== */
const adminApp = $("adminApp");

async function initAdmin() {
  if (!isConfigured()) { adminApp.innerHTML = notice("Fill in the settings at the top of script.js first."); return; }
  const user = await getUser();
  if (!user) { location.hash = "#/login"; return; }
  const p = await getMyProfile();
  if (!p || p.role !== "admin") { adminApp.innerHTML = notice("This page is for WeldConnect administrators only."); return; }
  await renderAdmin();
}

async function renderAdmin() {
  const [wRes, rRes, pRes, phRes, repRes] = await Promise.all([
    sb.from("welder_profiles").select("*, profiles(full_name, phone, region, town)").order("created_at", { ascending: false }),
    sb.from("requests").select("*").order("created_at", { ascending: false }).limit(50),
    sb.from("fee_payments").select("*, user:profiles!fee_payments_user_id_fkey(full_name, phone), job:jobs(title)").order("created_at", { ascending: false }).limit(200),
    sb.from("welder_photos").select("welder_id, url").order("created_at"),
    sb.from("reports").select("*, reporter:profiles!reports_reporter_id_fkey(full_name, phone), target:profiles!reports_target_id_fkey(full_name, phone), job:jobs(title)").order("created_at", { ascending: false }).limit(50)
  ]);
  const reportsList = repRes.data || [];
  const photosOf = {};
  (phRes.data || []).forEach(x => { (photosOf[x.welder_id] = photosOf[x.welder_id] || []).push(x.url); });
  const welders = wRes.data || [], requests = rRes.data || [], fees = pRes.data || [];
  const pending = welders.filter(w => !w.verified), verified = welders.filter(w => w.verified);

  const welderCard = w => {
    const p = w.profiles || {};
    return `
      <article class="card job">
        <div class="row"><div class="who">${avatarHtml(w.avatar_url, p.full_name)}<h3>${esc(p.full_name)}</h3></div><span class="badge ${w.verified ? "b-paid" : "b-assigned"}">${w.verified ? "Verified" : "Pending"}</span></div>
        ${photoStrip(photosOf[w.id])}
        <p class="muted">${esc(p.town)}, ${esc(p.region)} · ${esc(w.experience_years ?? "?")} yrs · ${esc((w.skills || []).join(", "))}</p>
        ${w.bio ? `<p>${esc(w.bio)}</p>` : ""}
        <p><a href="tel:${esc(p.phone)}">📞 ${esc(p.phone)}</a> · <a href="${esc(waLink(p.phone, "Hello, this is WeldConnect about your worker account."))}" target="_blank" rel="noopener">WhatsApp</a></p>
        <div class="actions"><button class="btn ${w.verified ? "btn-ghost" : "btn-primary"} sm" data-id="${w.id}" data-verify="${!w.verified}">${w.verified ? "Revoke verification" : "Verify worker"}</button></div>
      </article>`;
  };

  const FEE_LABEL = { post_job: "Posted a job", apply: "Applied for a job", unlock: "Unlocked a phone number" };
  const totalFees = fees.reduce((s, f) => s + Number(f.amount), 0);

  adminApp.innerHTML = `
    <div class="dash-head"><div><h1>Admin panel</h1><p class="muted">Signed in as administrator</p></div>
      <a class="btn btn-ghost sm" href="#/dashboard">Back to dashboard</a></div>

    <section class="panel"><h2>Workers waiting for verification (${pending.length})</h2>
      <div class="stack">${pending.map(welderCard).join("") || '<p class="muted">Nobody is waiting.</p>'}</div></section>

    <section class="panel"><h2>Verified workers (${verified.length})</h2>
      <div class="stack">${verified.map(welderCard).join("") || '<p class="muted">No verified welders yet.</p>'}</div></section>

    <section class="panel"><h2>Fees received</h2>
      <p class="muted">${fees.length} payments · Total ${money(totalFees)}</p>
      <div class="stack">${fees.map(f => `
        <article class="card job">
          <div class="row"><h3>${esc(FEE_LABEL[f.kind] || f.kind)}</h3><strong>${money(f.amount)}</strong></div>
          <p class="muted">${esc(f.user ? f.user.full_name : "")} · ${f.user ? `<a href="tel:${esc(f.user.phone)}">${esc(f.user.phone)}</a>` : ""}</p>
          <p class="muted small">${f.job ? esc(f.job.title) + " · " : ""}Ref ${esc(f.reference)} · ${new Date(f.created_at).toLocaleString("en-GB")}</p>
        </article>`).join("") || '<p class="muted">No fees yet.</p>'}</div></section>

    <section class="panel"><h2>Reports (${reportsList.length})</h2>
      <div class="stack">${reportsList.map(r => `
        <article class="card job">
          <div class="row"><h3>${esc(r.target ? r.target.full_name : "User")}</h3><span class="badge b-cancelled">Reported</span></div>
          <p>${esc(r.reason)}</p>
          <p class="muted small">Target: ${r.target ? `<a href="tel:${esc(r.target.phone)}">${esc(r.target.phone)}</a>` : ""} · By ${esc(r.reporter ? r.reporter.full_name : "")} ${r.reporter ? `<a href="tel:${esc(r.reporter.phone)}">${esc(r.reporter.phone)}</a>` : ""}${r.job ? " · Job: " + esc(r.job.title) : ""} · ${new Date(r.created_at).toLocaleString("en-GB")}</p>
        </article>`).join("") || '<p class="muted">No reports.</p>'}</div></section>

    <section class="panel"><h2>Messages from the website</h2>
      <div class="stack">${requests.map(r => `
        <article class="card job">
          <div class="row"><h3>${esc(r.name)}</h3><span class="muted">${new Date(r.created_at).toLocaleString("en-GB")}</span></div>
          <p class="muted">${esc(r.role)} · ${esc(r.contact)}</p>
          <p>${esc(r.message)}</p>
        </article>`).join("") || '<p class="muted">No messages yet.</p>'}</div></section>`;
}

function setupAdmin() {
  adminApp.addEventListener("click", async e => {
    const b = e.target.closest("[data-verify]");
    if (!b) return;
    const verify = b.dataset.verify === "true";
    if (!confirm(verify ? "Verify this worker? They will be able to see and apply for jobs and appear on the website." : "Revoke this worker's verification?")) return;
    const { error } = await sb.rpc("set_welder_verified", { p_id: b.dataset.id, p_verified: verify });
    if (error) return toast(error.message, "err");
    toast(verify ? "Worker verified." : "Verification revoked.");
    renderAdmin();
  });
}

/* ===================== START ===================== */
document.addEventListener("DOMContentLoaded", () => {
  document.addEventListener("click", e => {
    const img = e.target.closest("[data-lightbox]");
    if (img) openLightbox(img.dataset.lightbox);
  });
  // Header: mobile menu + smooth-scroll links
  $("menuBtn").addEventListener("click", () => $("navLinks").classList.toggle("open"));
  document.addEventListener("click", e => {
    const a = e.target.closest("[data-scroll]");
    if (!a) return;
    e.preventDefault();
    $("navLinks").classList.remove("open");
    const id = a.dataset.scroll;
    if (currentRoute().name === "home") { const el = $(id); if (el) el.scrollIntoView({ behavior: "smooth" }); }
    else { pendingScroll = id; location.hash = "#/"; }
  });

  setupHome();
  setupAuth();
  setupDashboard();
  setupAdmin();

  window.addEventListener("hashchange", route);
  if (isConfigured()) sb.auth.onAuthStateChange(() => updateAuthLink());
  updateAuthLink();
  route();
});
