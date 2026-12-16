/* Luna Stay admin — edits content.json and photos in the site's GitHub repo.
   The GitHub token is stored in admin-key.json, locked (AES-GCM) with the admin password. */
{
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const ss = { get(k){ try { return sessionStorage.getItem(k); } catch { return null; } }, set(k,v){ try { sessionStorage.setItem(k,v); } catch {} }, del(k){ try { sessionStorage.removeItem(k); } catch {} } };

let C = null, saved = "", conn = null, demo = false, tab = "prices";
const pending = new Map();   // repo path -> { blob }
const shown = new Map();     // repo path -> object URL (for photos not yet live)

/* ---------- small helpers ---------- */
const toast = (msg, bad) => { const t = $("#toast"); t.textContent = msg; t.className = "toast" + (bad ? " bad" : ""); t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, bad ? 7000 : 4500); };
const show = id => ["#gLogin", "#gSetup", "#app"].forEach(s => $(s).hidden = s !== id);
const get = (o, p) => p.split(".").reduce((a, k) => a == null ? a : a[k], o);
const set = (o, p, v) => { const ks = p.split("."), last = ks.pop(); ks.reduce((a, k) => a[k], o)[last] = v; };
const imgUrl = src => shown.get(src) || src;
const b64 = bytes => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const utf8b64 = str => b64(new TextEncoder().encode(str));

/* ---------- password lock ---------- */
const keyFrom = async (pw, salt) => {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 310000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
};
const lock = async (secret, pw) => {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await keyFrom(pw, salt), new TextEncoder().encode(secret));
  return { salt: b64(salt), iv: b64(iv), data: b64(new Uint8Array(data)) };
};
const unlock = async (box, pw) => {
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(box.iv) }, await keyFrom(pw, unb64(box.salt)), unb64(box.data));
  return new TextDecoder().decode(plain);
};

/* ---------- GitHub ---------- */
const gh = async (path, opts = {}, c = conn) => {
  const r = await fetch(`https://api.github.com/repos/${c.owner}/${c.repo}${path}`, {
    ...opts, headers: { Authorization: `Bearer ${c.token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", ...(opts.body ? { "Content-Type": "application/json" } : {}), ...(opts.headers || {}) }
  });
  if (!r.ok) { const t = await r.text().catch(() => ""); throw new Error(`GitHub said ${r.status}${t ? ": " + (JSON.parse(t || "{}").message || "") : ""}`); }
  return opts.raw ? r.text() : r.json();
};
const commit = async (files, message, c = conn) => {
  const br = encodeURIComponent(c.branch);
  const ref = await gh(`/git/ref/heads/${br}`, {}, c);
  const parent = await gh(`/git/commits/${ref.object.sha}`, {}, c);
  const tree = [];
  for (const f of files) {
    const blob = await gh(`/git/blobs`, { method: "POST", body: JSON.stringify({ content: f.base64, encoding: "base64" }) }, c);
    tree.push({ path: f.path, mode: "100644", type: "blob", sha: blob.sha });
  }
  const t = await gh(`/git/trees`, { method: "POST", body: JSON.stringify({ base_tree: parent.tree.sha, tree }) }, c);
  const cm = await gh(`/git/commits`, { method: "POST", body: JSON.stringify({ message, tree: t.sha, parents: [ref.object.sha] }) }, c);
  await gh(`/git/refs/heads/${br}`, { method: "PATCH", body: JSON.stringify({ sha: cm.sha }) }, c);
};
const loadRemote = async () => JSON.parse(await gh(`/contents/content.json?ref=${encodeURIComponent(conn.branch)}`, { raw: true, headers: { Accept: "application/vnd.github.raw+json" } }));
const loadLocal = async () => { const r = await fetch("content.json", { cache: "no-cache" }); if (!r.ok) throw new Error("content.json not found"); return r.json(); };

/* ---------- start ---------- */
let keyBox = null;
(async () => {
  const sess = ss.get("ls-conn");
  if (sess) { try { conn = JSON.parse(sess); return open(); } catch { ss.del("ls-conn"); } }
  try { const r = await fetch("admin-key.json", { cache: "no-cache" }); if (r.ok) { keyBox = await r.json(); show("#gLogin"); $("#pw").focus(); return; } } catch {}
  show("#gSetup");
})();

document.addEventListener("click", e => { if (e.target.dataset.go === "setup") show("#gSetup"); });

$("#loginForm").addEventListener("submit", async e => {
  e.preventDefault(); $("#loginErr").textContent = "";
  const btn = e.submitter; btn.disabled = true; btn.textContent = "Unlocking…";
  try {
    const token = await unlock(keyBox, $("#pw").value);
    conn = { owner: keyBox.owner, repo: keyBox.repo, branch: keyBox.branch, token };
    ss.set("ls-conn", JSON.stringify(conn));
    await open();
  } catch (err) {
    $("#loginErr").textContent = err.name === "OperationError" ? "That password is not right." : err.message;
  } finally { btn.disabled = false; btn.textContent = "Sign in"; }
});

$("#setupForm").addEventListener("submit", async e => {
  e.preventDefault(); const err = $("#setupErr"); err.textContent = "";
  const pw = $("#sPw").value;
  if (pw !== $("#sPw2").value) { err.textContent = "The two passwords are different."; return; }
  const c = { owner: $("#sOwner").value.trim(), repo: $("#sRepo").value.trim(), branch: $("#sBranch").value.trim() || "main", token: $("#sToken").value.trim() };
  const btn = $("#setupBtn"); btn.disabled = true; btn.textContent = "Connecting…";
  try {
    const info = await gh("", {}, c);
    if (info.permissions && !info.permissions.push) throw new Error("This token can read the repository but not write to it.");
    const box = { v: 1, owner: c.owner, repo: c.repo, branch: c.branch, ...(await lock(c.token, pw)) };
    await commit([{ path: "admin-key.json", base64: utf8b64(JSON.stringify(box, null, 2)) }], "Set up website admin", c);
    conn = c; ss.set("ls-conn", JSON.stringify(c));
    toast("Connected. Next time just sign in with your password.");
    await open();
  } catch (ex) {
    err.textContent = /Failed to fetch|NetworkError|Load failed/.test(ex.message)
      ? "Could not reach GitHub from here. Open admin.html from the published site (for example on GitHub Pages) and try again."
      : ex.message;
  } finally { btn.disabled = false; btn.textContent = "Connect and save"; }
});

$("#demoBtn").onclick = () => { demo = true; open(); };
$("#signOut").onclick = () => { if (dirty() && !confirmLeave()) return; ss.del("ls-conn"); location.reload(); };
const confirmLeave = () => { try { return window.confirm("You have changes that are not published. Leave anyway?"); } catch { return true; } };

async function open() {
  try { C = demo ? await loadLocal() : await loadRemote().catch(loadLocal); }
  catch (ex) { toast("Could not load the site content: " + ex.message, true); return; }
  C.design = C.design || { palette: "brand", showSwitch: false };
  C.nearby = C.nearby || [];
  saved = JSON.stringify(C);
  $("#demoNote").hidden = !demo;
  show("#app"); drawTabs(); draw();
}

/* ---------- field builders ---------- */
const f = (p, label, t = "text", o = {}) => {
  const v = get(C, p), id = "f_" + p.replace(/\./g, "_");
  const hint = o.hint ? `<span class="small">${o.hint}</span>` : "";
  if (t === "check") return `<label class="ck"><input type="checkbox" id="${id}" data-p="${p}" data-t="check" ${v ? "checked" : ""}><span>${label}</span></label>`;
  let input;
  if (t === "area") input = `<textarea id="${id}" data-p="${p}" rows="${o.rows || 3}">${esc(v)}</textarea>`;
  else if (t === "lines") input = `<textarea id="${id}" data-p="${p}" data-t="lines" rows="${o.rows || 4}">${esc((v || []).join("\n"))}</textarea>`;
  else if (t === "select") input = `<select id="${id}" data-p="${p}">${o.options.map(([val, txt]) => `<option value="${esc(val)}" ${String(v) === String(val) ? "selected" : ""}>${esc(txt)}</option>`).join("")}</select>`;
  else input = `<input id="${id}" type="${t === "num" ? "number" : t}" ${t === "num" ? `data-t="num" step="${o.step || "any"}" min="0" inputmode="decimal"` : ""} data-p="${p}" value="${esc(v)}" ${o.list ? `list="${o.list}"` : ""} ${o.ph ? `placeholder="${esc(o.ph)}"` : ""}>`;
  return `<label class="f" for="${id}"><span><b>${label}</b></span>${input}${hint}</label>`;
};
const ICONS = [["bed","Bed"],["snow","Air conditioning"],["shower","Shower"],["door","Door"],["cup","Cup"],["mirror","Mirror"],["towel","Towel"],["shield","Shield"],["plane","Plane"],["plate","Plate"],["bell","Bell"],["wash","Washing"],["bag","Bag"],["wifi","Wi-Fi"],["car","Car"],["clean","Cleaning"],["star","Star"]];
const itemHead = (list, i, n, title) => `<div class="item-head"><b>${esc(title)}</b>
  <button class="btn btn-sm" data-act="up" data-l="${list}" data-i="${i}" ${i === 0 ? "disabled" : ""} aria-label="Move up">↑</button>
  <button class="btn btn-sm" data-act="down" data-l="${list}" data-i="${i}" ${i === n - 1 ? "disabled" : ""} aria-label="Move down">↓</button>
  <button class="btn btn-sm btn-x" data-act="del" data-l="${list}" data-i="${i}">Remove</button></div>`;
const photo = (p, isNew) => `<div class="${isNew ? "new" : ""}"><img src="${esc(imgUrl(get(C, p)))}" alt="" loading="lazy">
  <label class="btn btn-sm file" style="margin-top:8px;width:100%">Replace photo<input type="file" accept="image/*" data-photo="${p}"></label></div>`;
const list = (path, render, addLabel, tpl) => {
  const arr = get(C, path);
  return arr.map((it, i) => `<div class="item">${itemHead(path, i, arr.length, render.title(it, i))}${render.body(`${path}.${i}`, it, i)}</div>`).join("")
    + `<div class="adds">${addLabel ? `<button class="btn" data-act="add" data-l="${path}" data-tpl='${esc(JSON.stringify(tpl))}'>${addLabel}</button>` : ""}${render.photos ? `<label class="btn file">Add photos<input type="file" accept="image/*" multiple data-addphotos="${path}" data-tpl='${esc(JSON.stringify(render.photos))}'></label>` : ""}</div>`;
};

const preview = () => { const P = C.prices, X = C.extras, m = n => P.currency + n + (P.showLkr && P.lkrRate ? ` (Rs ${(Math.round(n * P.lkrRate / 100) * 100).toLocaleString("en-US")})` : "");
  return `On the site: Room ${m(P.room)} · Bed & breakfast ${m(P.room + X.breakfast.price * 2)} · Fly-in stay ${m(P.room + X.breakfast.price * 2 + X.pickup.price)} a night`; };

/* ---------- tabs ---------- */
const TABS = {
  prices: ["Prices", () => {
    const X = C.extras;
    return `<div class="card"><h3>Room rate</h3><div class="grid3">
      ${f("prices.currency", "Currency sign", "text", { hint: "For example $ or Rs. or LKR " })}
      ${f("prices.room", "Room per night", "num")}
      ${f("room.guests", "Guests per room", "num", { step: 1 })}
    </div><div class="grid3" style="margin-top:14px">
      ${f("prices.lkrRate", "Rupees per dollar", "num", { hint: "Used to show LKR next to every price" })}
      ${f("prices.longStayNights", "Long stay starts at (nights)", "num", { step: 1 })}
      ${f("prices.longStayOff", "Long stay discount (%)", "num", { hint: "0 = no discount" })}
    </div>
    ${f("prices.showLkr", "Show rupee prices next to dollars", "check")}
    <p class="price-pre">${esc(preview())}</p>
    ${f("prices.sampleRates", "Show the “sample rates” note under the prices", "check")}</div>
    <div class="card"><h3>Extras</h3>${Object.keys(X).map(k => `<div class="item"><div class="item-head"><b>${esc(X[k].label)}</b></div>
      <div class="grid3">${f(`extras.${k}.label`, "Name")}${f(`extras.${k}.price`, "Price", "num")}${f(`extras.${k}.unit`, "Per", "text", { ph: "per person" })}</div>
      ${f(`extras.${k}.desc`, "Short description")}${f(`extras.${k}.from`, "Show as “from” price", "check")}${f(`extras.${k}.ask`, "No fixed price — show “Priced at the desk”", "check")}</div>`).join("")}</div>`;
  }],
  contact: ["Contact & location", () => `<div class="card"><h3>Contact</h3><div class="grid2">
      ${f("contact.whatsapp", "WhatsApp number (digits only)", "tel", { ph: "94771234567", hint: "Country code first, no + or spaces. Booking requests go here." })}
      ${f("contact.phoneDisplay", "Number as shown on the site", "text", { ph: "+94 77 123 4567" })}
      ${f("contact.email", "Email", "email")}
      ${f("contact.instagram", "Instagram link", "text", { ph: "https://www.instagram.com/…" })}
      ${f("contact.facebook", "Facebook link", "text", { ph: "https://www.facebook.com/…" })}
      ${f("contact.mapsQuery", "Google Maps search", "text", { hint: "Name and address used by the “Open in Google Maps” button" })}
      ${f("contact.mapLat", "Map pin latitude", "num")}
      ${f("contact.mapLng", "Map pin longitude", "num")}
    </div>${f("contact.address", "Address line")}
    <div class="grid2" style="margin-top:14px">${f("contact.checkIn", "Check-in", "text", { ph: "Any time" })}${f("contact.checkOut", "Check-out", "text", { ph: "24 hours after check-in" })}</div></div>
    <div class="card"><h3>Travel times</h3>${list("distances", { title: d => d.place || "New place", body: p => `<div class="grid2">${f(p + ".place", "Place")}${f(p + ".time", "Time")}</div>` }, "Add a place", { place: "", time: "" })}</div>`],
  texts: ["Home page text", () => `<div class="card"><h3>Announcement</h3>${f("texts.notice", "Short notice above the headline", "text", { hint: "For example “Christmas week almost full”. Leave empty to hide it." })}</div>
    <div class="card"><h3>Look</h3><div class="stack">
      ${f("design.palette", "Colours", "select", { options: [["brand", "Navy & gold (from the logo)"], ["walnut", "Walnut & peach (warm wood)"]] })}
      ${f("design.showSwitch", "Show the colour switch on the site (turn off once you have chosen)", "check")}</div></div>
    <div class="card"><h3>Top of the page</h3>${f("texts.heroLead", "Intro under the headline", "area")}</div>
    <div class="card"><h3>About the stay</h3><div class="stack">${f("texts.about1", "First paragraph", "area", { rows: 4 })}${f("texts.about2", "Second paragraph", "area", { rows: 4 })}</div></div>`],
  room: ["Room", () => `<div class="card"><h3>Room details</h3><div class="stack">${f("room.name", "Room name")}${f("room.intro", "Description", "area")}</div></div>
    <div class="card"><h3>Room photos</h3><p class="small">These scroll sideways in the Rooms section. Tick “tall” for upright photos.</p>
      ${list("room.photos", { title: (it, i) => `Photo ${i + 1}`, photos: { caption: "", tall: false },
        body: (p, it) => `<div class="ph">${photo(p + ".src", pending.has(it.src))}<div class="stack">${f(p + ".caption", "Caption")}${f(p + ".tall", "Tall photo", "check")}</div></div>` })}</div>
    <div class="card"><h3>Room features</h3>${list("room.features", { title: it => it.title || "New feature",
        body: p => `<div class="grid3">${f(p + ".icon", "Icon", "select", { options: ICONS })}${f(p + ".title", "Title")}${f(p + ".text", "Detail")}</div>` }, "Add a feature", { icon: "star", title: "", text: "" })}</div>`],
  services: ["Services", () => `<div class="card"><p class="small">Prices on the service cards come from the Extras on the Prices page.</p>
    ${list("services", { title: it => it.title || "New service",
      body: p => `<div class="grid2">${f(p + ".title", "Title")}${f(p + ".icon", "Icon", "select", { options: ICONS })}</div>${f(p + ".text", "Description", "area", { rows: 2 })}
        ${f(p + ".priceFrom", "Show price of", "select", { options: [["", "No price"], ...Object.keys(C.extras).map(k => [k, C.extras[k].label])] })}` }, "Add a service", { icon: "star", title: "", text: "", priceFrom: "" })}</div>`],
  plans: ["Rate plans", () => `<div class="card"><p class="small">The price of each plan is worked out from the Prices page.</p>
    ${list("plans", { title: it => it.name || "New plan",
      body: p => `<div class="grid3">${f(p + ".name", "Plan name")}${f(p + ".sub", "Small line")}${f(p + ".kind", "Price", "select", { options: [["room", "Room rate"], ["bb", "Room + breakfast for two"], ["fly", "Room + breakfast for two + airport pickup"], ["long", "Long stay rate"]] })}</div>
        ${f(p + ".points", "What is included (one per line)", "lines")}${f(p + ".highlight", "Highlight this plan", "check")}` }, "Add a plan", { name: "", sub: "", kind: "room", highlight: false, points: [] })}</div>`],
  nearby: ["Eat nearby", () => `<div class="card"><p class="small">Cafés and restaurants close to Luna Stay. Paste a Google Maps link for each place (Share → Copy link).</p>
    ${list("nearby", { title: it => it.name || "New place",
      body: p => `<div class="grid3">${f(p + ".name", "Name")}${f(p + ".kind", "Type", "text", { ph: "Café, Restaurant, Sri Lankan…" })}${f(p + ".time", "How far", "text", { ph: "~5 min walk" })}</div>
        ${f(p + ".text", "Short description")}${f(p + ".link", "Google Maps link", "text", { ph: "https://maps.app.goo.gl/…" })}` }, "Add a place", { name: "", kind: "Restaurant", text: "", time: "", link: "" })}</div>`],
  gallery: ["Gallery", () => {
    const cats = [...new Set(C.gallery.map(g => g.cat))];
    return `<datalist id="cats">${cats.map(c => `<option value="${esc(c)}">`).join("")}</datalist><div class="card">
      <p class="small">Group names become the filter buttons. Use the arrows to change the order.</p>
      ${list("gallery", { title: (it, i) => `${i + 1}. ${it.caption || "New photo"}`, photos: { cat: cats[0] || "Spaces", caption: "" },
        body: (p, it) => `<div class="ph">${photo(p + ".src", pending.has(it.src))}<div class="stack">${f(p + ".caption", "Caption")}${f(p + ".cat", "Group", "text", { list: "cats" })}</div></div>` })}</div>`;
  }],
  faq: ["House notes", () => `<div class="card"><p class="small">Write {checkIn} or {checkOut} to show the times from the Contact page.</p>
    ${list("faq", { title: it => it.q || "New question", body: p => `${f(p + ".q", "Question")}${f(p + ".a", "Answer", "area")}` }, "Add a question", { q: "", a: "" })}</div>`]
};

function drawTabs() {
  $("#tabs").innerHTML = Object.entries(TABS).map(([k, [t]]) => `<button class="tab" role="tab" data-tab="${k}" aria-selected="${k === tab}">${t}</button>`).join("");
}
function draw(keepScroll) {
  const y = scrollY;
  $("#tabTitle").textContent = TABS[tab][0];
  $("#panel").innerHTML = TABS[tab][1]();
  if (keepScroll) scrollTo(0, y);
  status();
}
$("#tabs").addEventListener("click", e => {
  const b = e.target.closest(".tab"); if (!b) return;
  tab = b.dataset.tab; drawTabs(); draw(); scrollTo(0, 0);
});

/* ---------- editing ---------- */
const dirty = () => JSON.stringify(C) !== saved;
function status() {
  const d = dirty();
  $("#bar").classList.toggle("dirty", d);
  $("#statusTxt").textContent = d ? "Changes not published yet" : "Everything saved";
  $("#publish").disabled = !d; $("#undo").disabled = !d;
}
$("#panel").addEventListener("input", e => {
  const el = e.target, p = el.dataset.p; if (!p) return;
  const t = el.dataset.t;
  set(C, p, t === "check" ? el.checked : t === "num" ? (el.value === "" ? 0 : +el.value) : t === "lines" ? el.value.split("\n").map(s => s.trim()).filter(Boolean) : el.value);
  status();
  const pre = $(".price-pre"); if (pre) pre.textContent = preview();
});
$("#panel").addEventListener("click", e => {
  const b = e.target.closest("[data-act]"); if (!b) return;
  const arr = get(C, b.dataset.l), i = +b.dataset.i;
  if (b.dataset.act === "add") arr.push(JSON.parse(b.dataset.tpl));
  if (b.dataset.act === "del") arr.splice(i, 1);
  if (b.dataset.act === "up" && i > 0) [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
  if (b.dataset.act === "down" && i < arr.length - 1) [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]];
  draw(true);
});

/* photos: resized in the browser to a large copy and a small copy */
const slug = s => s.toLowerCase().replace(/\.[^.]+$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "photo";
const resize = async (file, max) => {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const cv = document.createElement("canvas"); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
  cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
  let blob = await new Promise(r => cv.toBlob(r, "image/webp", .8));
  if (!blob || blob.type !== "image/webp") blob = await new Promise(r => cv.toBlob(r, "image/jpeg", .84));
  return { blob, tall: bmp.height > bmp.width };
};
const addPhoto = async file => {
  const big = await resize(file, 1600), small = await resize(file, 720);
  const ext = big.blob.type === "image/webp" ? "webp" : "jpg";
  const base = `img/uploads/${slug(file.name)}-${Date.now().toString(36)}`;
  const src = `${base}.${ext}`, thumb = `${base}-s.${ext}`;
  pending.set(src, { blob: big.blob }); pending.set(thumb, { blob: small.blob });
  shown.set(src, URL.createObjectURL(big.blob)); shown.set(thumb, shown.get(src));
  return { src, tall: big.tall };
};
$("#panel").addEventListener("change", async e => {
  const el = e.target;
  if (!el.files || !el.files.length) return;
  try {
    toast("Preparing photo…");
    if (el.dataset.photo) {
      const { src, tall } = await addPhoto(el.files[0]);
      set(C, el.dataset.photo, src);
      const tallPath = el.dataset.photo.replace(/\.src$/, ".tall");
      if (get(C, tallPath) !== undefined) set(C, tallPath, tall);
    } else if (el.dataset.addphotos) {
      const arr = get(C, el.dataset.addphotos), tpl = JSON.parse(el.dataset.tpl);
      for (const file of el.files) { const { src, tall } = await addPhoto(file); arr.push({ ...tpl, src, ...("tall" in tpl ? { tall } : {}) }); }
    }
    draw(true); toast("Photo added. Publish to put it on the site.");
  } catch (ex) { toast("That photo could not be read: " + ex.message, true); }
});

$("#undo").onclick = () => { C = JSON.parse(saved); pending.clear(); draw(true); toast("Changes undone."); };

$("#publish").onclick = async () => {
  if (demo) { toast("Look-around mode: nothing was saved. Set up the connection to publish.", true); return; }
  const btn = $("#publish"); btn.disabled = true; btn.textContent = "Publishing…";
  try {
    const used = JSON.stringify(C), files = [];
    for (const [path, { blob }] of pending) {
      const main = path.replace(/-s(\.\w+)$/, "$1");
      if (used.includes(`"${main}"`)) files.push({ path, base64: b64(new Uint8Array(await blob.arrayBuffer())) });
    }
    files.push({ path: "content.json", base64: utf8b64(JSON.stringify(C, null, 2) + "\n") });
    await commit(files, `Update site content (${new Date().toLocaleString("en-GB")})`);
    saved = JSON.stringify(C); pending.clear(); status();
    toast("Published. The live site updates in about a minute.");
  } catch (ex) {
    toast("Not published: " + ex.message, true);
    if (/401|Bad credentials/.test(ex.message)) { ss.del("ls-conn"); }
  } finally { btn.textContent = "Publish changes"; status(); }
};

addEventListener("beforeunload", e => { if (C && dirty()) { e.preventDefault(); e.returnValue = ""; } });
}
