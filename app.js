/* ==========================================================
   LUNA STAY — all text, prices and photos live in content.json.
   Edit them from admin.html (or by hand in content.json).
   ========================================================== */
{
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const thumb = src => String(src).replace(/\.(webp|jpe?g|png)$/i, "-s.$1");
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- icons (24px line icons) ---------- */
const I = {
  bed:'<path d="M3 18V8M21 18v-5a3 3 0 0 0-3-3H10v8M3 14h18M6.5 11.5a1.5 1.5 0 1 0 0-.01"/>',
  snow:'<path d="M12 2v20M4.9 6l14.2 12M19.1 6 4.9 18M9 4l3 2 3-2M9 20l3-2 3 2"/>',
  shower:'<path d="M4 21V7a4 4 0 0 1 8 0M9 7h6a3 3 0 0 0-6 0M10 12v1M14 12v1M12 15v1M10 18v1M14 18v1"/>',
  door:'<path d="M5 21V3h14v18M3 21h18M12 3v18M9.5 12h.01M14.5 12h.01"/>',
  cup:'<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9ZM17 11h1.5a2.5 2.5 0 0 1 0 5H17M8 2v4M12 2v4"/>',
  mirror:'<path d="M5 3h14v12H5zM3 18h18M7 21h10M8 7l3-3M12 9l4-4"/>',
  shield:'<path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6l-8-3ZM9 12l2 2 4-4"/>',
  towel:'<path d="M6 3h12v4H6zM7 7v14h10V7M7 15h10"/>',
  plane:'<path d="M2 16l20-8-3-2-6 2-6-4-2 1 4 5-4 2-2-1-1 1 3 3z"/>',
  plate:'<circle cx="12" cy="12" r="6"/><path d="M3 4v6a2 2 0 0 0 2 2v8M21 4c-2 1-2 5-2 8h2v8"/>',
  bell:'<path d="M4 17h16M6 17a6 6 0 0 1 12 0M12 8V6M10 6h4M3 20h18"/>',
  wash:'<rect x="4" y="2" width="16" height="20" rx="2"/><circle cx="12" cy="13" r="5"/><path d="M8 6h.01M11 6h.01"/>',
  bag:'<path d="M5 8h14l-1 13H6L5 8ZM9 8V6a3 3 0 0 1 6 0v2"/>',
  wifi:'<path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5h.01"/>',
  car:'<path d="M5 17h14M3 17v-4l2-5h14l2 5v4M7 17v2M17 17v2M3 13h18"/>',
  star:'<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  clean:'<path d="M14 3l-1 6M7 21l3-12h8l-2 12M9.5 15h7M4 6l1 2M3 10h2M6 3v2"/>'
};
const ic = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k] || I.star}</svg>`;

/* ---------- colour style ---------- */
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const setPal = p => {
  p = p === "walnut" ? "walnut" : "brand";
  document.documentElement.dataset.palette = p;
  document.querySelectorAll("#pal button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.p === p)));
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = p === "walnut" ? "#2b1c16" : "#242833";
};
setPal(store.get("ls-palette") || "brand");
$("#pal").addEventListener("click", e => { const b = e.target.closest("button[data-p]"); if (b) { setPal(b.dataset.p); store.set("ls-palette", b.dataset.p); } });

/* ---------- nav, reveal, parallax (work even before content loads) ---------- */
const nav = $("#nav"), menu = $("#menu"), links = $("#links");
menu.onclick = () => { const o = links.classList.toggle("open"); menu.setAttribute("aria-expanded", o); nav.classList.add("solid"); };
links.addEventListener("click", e => { if (e.target.tagName === "A") { links.classList.remove("open"); menu.setAttribute("aria-expanded", "false"); } });
const revealObs = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { en.target.classList.add("in"); revealObs.unobserve(en.target); } }), { threshold: .12, rootMargin: "0px 0px -40px 0px" });
const watchReveal = () => document.querySelectorAll(".rv:not(.in)").forEach(el => reduce ? el.classList.add("in") : revealObs.observe(el));
let bookSeen = false;
const par = [...document.querySelectorAll("[data-speed]")], heroBg = $("[data-zoom]");
let ticking = false;
const frame = () => {
  ticking = false;
  const y = scrollY, vh = innerHeight;
  nav.classList.toggle("solid", y > 40 || links.classList.contains("open"));
  $("#waFloat").classList.toggle("off", bookSeen || (innerWidth < 700 && y < vh * .55));
  $("#pal").style.visibility = innerWidth < 700 && y < vh * .55 ? "hidden" : "";
  if (reduce) return;
  if (y < vh * 1.2) heroBg.style.transform = `translate3d(0,${y * .35}px,0)`;
  for (const el of par) {
    const r = el.parentElement.getBoundingClientRect();
    if (r.bottom < -200 || r.top > vh + 200) continue;
    if (innerWidth < 860 && el.closest(".about-pics")) { el.style.transform = ""; continue; }
    const off = (r.top + r.height / 2 - vh / 2) * -(+el.dataset.speed);
    el.style.transform = `translate3d(0,${off.toFixed(1)}px,0)`;
  }
};
addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }, { passive: true });
addEventListener("resize", frame);
frame();

/* ---------- load content ---------- */
fetch("content.json", { cache: "no-cache" })
  .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then(build)
  .catch(err => { console.error("content.json could not load", err); watchReveal(); });

function build(C) {
const P = C.prices, X = C.extras, K = C.contact, T = C.texts;
const money = n => P.currency + (Math.round(n * 100) / 100).toLocaleString("en-US");
const lkr = n => "Rs " + (Math.round(n * (P.lkrRate || 0) / 100) * 100).toLocaleString("en-US");
const showLkr = !!(P.showLkr && P.lkrRate);
const both = n => showLkr ? `${money(n)} · ${lkr(n)}` : money(n);
const fill = s => String(s).replace(/\{checkIn\}/g, K.checkIn).replace(/\{checkOut\}/g, K.checkOut);

/* colour style chosen in the admin (a visitor's own pick wins) */
const D = C.design || {};
if (!D.showSwitch) { try { localStorage.removeItem("ls-palette"); } catch {} setPal(D.palette); }
else if (!store.get("ls-palette")) setPal(D.palette);
$("#pal").hidden = !D.showSwitch;

/* texts */
$("#heroLead").textContent = T.heroLead;
$("#about1").textContent = T.about1;
$("#about2").textContent = T.about2;
if (T.notice) { $("#notice").textContent = T.notice; $("#notice").hidden = false; }

/* room */
$("#roomName").textContent = C.room.name;
$("#roomIntro").textContent = C.room.intro;
$("#car").innerHTML = C.room.photos.map(p =>
  `<figure class="${p.tall ? "tall" : ""}"><img src="${esc(p.src)}" alt="${esc(p.caption)}" loading="lazy"><figcaption>${esc(p.caption)}</figcaption></figure>`).join("");
$("#feat").innerHTML = C.room.features.map(f => `<li>${ic(f.icon)}<div><b>${esc(f.title)}</b><span>${esc(f.text)}</span></div></li>`).join("");
$("#roomFrom").textContent = money(P.room);
if (showLkr) $("#roomFrom").parentElement.insertAdjacentHTML("afterend", `<span class="lkr">${lkr(P.room)} / night</span>`);
$("#roomSub").textContent = `Per room for up to ${C.room.guests} guests · stay 24 hours from check-in` + (P.longStayOff ? ` · ${P.longStayOff}% off for ${P.longStayNights}+ nights` : "");

const car = $("#car"), figs = [...car.children];
const cur = () => {
  const mid = car.scrollLeft + car.clientWidth / 2; let best = 0, bd = 1e9;
  figs.forEach((f, i) => { const d = Math.abs(f.offsetLeft + f.offsetWidth / 2 - mid); if (d < bd) { bd = d; best = i; } });
  return best;
};
const go = d => {
  if (!figs.length) return;
  const i = Math.max(0, Math.min(figs.length - 1, cur() + d));
  figs[i].scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest", inline: "center" });
};
$("#prev").onclick = () => go(-1);
$("#next").onclick = () => go(1);
car.addEventListener("keydown", e => { if (e.key === "ArrowRight") { e.preventDefault(); go(1); } if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); } });
let carT; car.addEventListener("scroll", () => { clearTimeout(carT); carT = setTimeout(() => $("#carCount").textContent = `${cur() + 1} / ${figs.length}`, 60); }, { passive: true });
$("#carCount").textContent = `1 / ${figs.length}`;

/* services */
const priceOf = e => e.ask ? "Priced at the desk" : `${e.from ? "from " : ""}${both(e.price)}${e.unit ? " " + e.unit : ""}`;
const priceTag = key => X[key] ? priceOf(X[key]) : "";
$("#svc").innerHTML = C.services.map(s => `<article class="s-card rv"><div class="s-ic">${ic(s.icon)}</div><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p>${priceTag(s.priceFrom) ? `<span class="tag">${esc(priceTag(s.priceFrom))}</span>` : ""}</article>`).join("");

/* rates */
const rateOf = k => k === "bb" ? P.room + X.breakfast.price * 2 : k === "fly" ? P.room + X.breakfast.price * 2 + X.pickup.price : k === "long" ? Math.round(P.room * (1 - P.longStayOff / 100)) : P.room;
$("#plans").innerHTML = C.plans.map(p => `
  <article class="plan rv ${p.highlight ? "hot" : ""}">
    ${p.highlight ? `<span class="badge">${esc(p.sub)}</span>` : ""}
    <h3>${esc(p.name)}</h3>${p.highlight ? "" : `<p class="p-sub">${esc(p.sub)}</p>`}
    <p class="price">${money(rateOf(p.kind))}<small> / night</small>${showLkr ? `<span class="lkr">${lkr(rateOf(p.kind))}</span>` : ""}</p>
    <ul>${p.points.map(x => `<li>${esc(x)}</li>`).join("")}</ul>
    <a class="btn ${p.highlight ? "btn-moon" : "btn-line"} wide" href="#book" data-kind="${esc(p.kind)}">Choose ${esc(p.name.toLowerCase())}</a>
  </article>`).join("");
$("#extras").innerHTML = Object.values(X).map(e => `<tr><td>${esc(e.label)}</td><td>${esc(e.desc)}</td><td>${e.ask ? "<small>Priced at the desk</small>" : `${e.from ? "from " : ""}${money(e.price)} <small>${esc(e.unit)}</small>${showLkr ? `<span class="lkr">${lkr(e.price)}</span>` : ""}`}</td></tr>`).join("");
$("#rateNote").textContent = [showLkr && `Rupee prices use about Rs ${P.lkrRate} to the dollar, rounded to the nearest 100.`, P.sampleRates && "Sample rates — confirm before the site goes live."].filter(Boolean).join(" ");
$("#rateNote").hidden = !$("#rateNote").textContent;

/* gallery + lightbox */
const GAL = C.gallery;
const cats = ["All", ...new Set(GAL.map(g => g.cat))];
$("#chips").innerHTML = cats.map((c, i) => `<button class="chip" role="tab" aria-selected="${i === 0}" data-c="${esc(c)}">${esc(c)}</button>`).join("");
$("#grid").innerHTML = GAL.map((g, i) => `<button class="g-it" data-i="${i}" data-c="${esc(g.cat)}" aria-label="Open photo: ${esc(g.caption)}"><img src="${esc(thumb(g.src))}" alt="${esc(g.caption)}" loading="lazy"></button>`).join("");
let filt = "All";
$("#chips").addEventListener("click", e => {
  const b = e.target.closest(".chip"); if (!b) return;
  filt = b.dataset.c;
  document.querySelectorAll(".chip").forEach(c => c.setAttribute("aria-selected", c === b));
  document.querySelectorAll(".g-it").forEach(g => g.classList.toggle("hide", filt !== "All" && g.dataset.c !== filt));
});
const lb = $("#lb"); let lbList = [], lbI = 0, lastFocus;
const lbShow = () => { const g = GAL[lbList[lbI]]; $("#lbImg").src = g.src; $("#lbImg").alt = g.caption; $("#lbCap").textContent = `${g.caption} · ${lbI + 1} of ${lbList.length}`; };
$("#grid").addEventListener("click", e => {
  const b = e.target.closest(".g-it"); if (!b) return;
  lastFocus = b;
  lbList = GAL.map((g, i) => i).filter(i => filt === "All" || GAL[i].cat === filt);
  lbI = lbList.indexOf(+b.dataset.i); lbShow(); lb.hidden = false; document.body.style.overflow = "hidden"; $("#lbX").focus();
});
const lbClose = () => { lb.hidden = true; document.body.style.overflow = ""; lastFocus && lastFocus.focus(); };
const lbStep = d => { lbI = (lbI + d + lbList.length) % lbList.length; lbShow(); };
$("#lbX").onclick = lbClose; $("#lbP").onclick = () => lbStep(-1); $("#lbN").onclick = () => lbStep(1);
lb.addEventListener("click", e => { if (e.target === lb) lbClose(); });
document.addEventListener("keydown", e => {
  if (lb.hidden) return;
  if (e.key === "Escape") lbClose(); if (e.key === "ArrowRight") lbStep(1); if (e.key === "ArrowLeft") lbStep(-1);
});

/* eat nearby */
const safeLink = u => /^https:\/\//.test(String(u || "")) ? esc(u) : "";
$("#eat").innerHTML = (C.nearby || []).map(p => `<article class="e-card rv">
  <div class="e-top"><div class="e-ic">${ic(/caf/i.test(p.kind) ? "cup" : "plate")}</div><div><div class="e-kind">${esc(p.kind)}</div><div class="e-time">${esc(p.time)}</div></div></div>
  <h3>${esc(p.name)}</h3><p>${esc(p.text)}</p>
  ${safeLink(p.link) ? `<a href="${safeLink(p.link)}" rel="noopener">Open in Google Maps</a>` : ""}
</article>`).join("");
$("#nearby").hidden = !(C.nearby || []).length;

/* location */
$("#dist").innerHTML = C.distances.map(d => `<li><span>${esc(d.place)}</span><b>${esc(d.time)}</b></li>`).join("");
$("#addr").textContent = K.address;
const mapsUrl = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(K.mapsQuery) + (K.placeId ? "&query_place_id=" + encodeURIComponent(K.placeId) : "");
$("#mapsLink").href = mapsUrl; $("#mapsLink2").href = mapsUrl;
const pin = K.mapLat && K.mapLng ? `${+K.mapLat},${+K.mapLng}` : K.mapsQuery;
$("#map").insertAdjacentHTML("beforeend", `<iframe title="Map showing where Luna Stay is" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://maps.google.com/maps?q=${encodeURIComponent(pin)}&z=16&output=embed"></iframe>`);

/* FAQ */
$("#qa").innerHTML = C.faq.map(f => `<details><summary>${esc(fill(f.q))}</summary><p>${esc(fill(f.a))}</p></details>`).join("");

/* contact */
const waBase = "https://wa.me/" + String(K.whatsapp || "").replace(/\D/g, "");
const safeUrl = u => /^https:\/\//.test(String(u || "")) ? esc(u) : "";
const contact = [K.phoneDisplay && `WhatsApp <a href="${waBase}">${esc(K.phoneDisplay)}</a>`, K.email && `<a href="mailto:${esc(K.email)}">${esc(K.email)}</a>`].filter(Boolean);
$("#contactLine").innerHTML = contact.join(" · ");
$("#footContact").className = "small foot-contact";
$("#footContact").innerHTML = [esc(K.address), ...contact, "Check in any time · stay 24 hours", "Cash, card or bank transfer"].join("<br>");
const SOC = {
  instagram: ['Instagram', '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/>'],
  facebook: ['Facebook', '<path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v7h4v-7h3l1-4h-4V8.5a.5.5 0 0 1 .5-.5Z"/>'],
  whatsapp: ['WhatsApp', '<path d="M4 20l1.3-4A8 8 0 1 1 8 18.7Z"/><path d="M9 9.5c.3 2 2.5 4.2 4.5 4.5l1-1.2 1.8.8c-.2 1-1 1.7-2 1.7-3 0-6.3-3.3-6.3-6.3 0-1 .7-1.8 1.7-2l.8 1.8Z"/>']
};
$("#social").innerHTML = [["instagram", safeUrl(K.instagram)], ["facebook", safeUrl(K.facebook)], ["whatsapp", K.whatsapp ? waBase : ""]]
  .filter(([, u]) => u).map(([k, u]) => `<a href="${u}" rel="noopener" aria-label="Luna Stay on ${SOC[k][0]}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${SOC[k][1]}</svg></a>`).join("");
$("#waFloat").href = waBase + "?text=" + encodeURIComponent("Hi Luna Stay! I have a question about staying with you.");
$("#yr").textContent = new Date().getFullYear();

/* booking */
const pad = n => String(n).padStart(2, "0");
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const nice = s => parse(s).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
const today = new Date(), tmr = new Date(today); tmr.setDate(today.getDate() + 1);
["#qIn", "#bIn"].forEach(s => $(s).min = ymd(today));
["#qOut", "#bOut"].forEach(s => $(s).min = ymd(tmr));
$("#xPickP").textContent = both(X.pickup.price);
$("#xBreakP").textContent = `${money(X.breakfast.price)} / person / day`;
$("#xLunchP").textContent = `${X.lunch.from ? "from " : ""}${money(X.lunch.price)} / person`;
$("#xLaundryP").textContent = X.laundry.ask ? "priced at the desk" : `${money(X.laundry.price)} / load`;
$("#xPick").addEventListener("change", e => $("#flightWrap").hidden = !e.target.checked);

const syncOutMin = (inp, out) => {
  if (!inp.value) return;
  const n = parse(inp.value); n.setDate(n.getDate() + 1); out.min = ymd(n);
  if (out.value && out.value <= inp.value) out.value = ymd(n);
};
$("#qIn").addEventListener("change", () => syncOutMin($("#qIn"), $("#qOut")));

const state = () => {
  const ci = $("#bIn").value, co = $("#bOut").value;
  const nights = ci && co ? Math.round((parse(co) - parse(ci)) / 864e5) : 0;
  const guests = Math.max(1, +$("#bGuests").value || 1), rooms = Math.max(1, +$("#bRooms").value || 1);
  const off = nights >= P.longStayNights ? P.longStayOff : 0;
  const roomTotal = nights * rooms * P.room * (1 - off / 100);
  const lines = [[`${rooms} room${rooms > 1 ? "s" : ""} × ${nights} night${nights === 1 ? "" : "s"}${off ? ` (−${off}%)` : ""}`, roomTotal]];
  if ($("#xPick").checked) lines.push([X.pickup.label, X.pickup.price]);
  if ($("#xBreak").checked) lines.push([`${X.breakfast.label} × ${guests} × ${nights}`, X.breakfast.price * guests * nights]);
  return { ci, co, nights, guests, rooms, lines, total: lines.reduce((a, l) => a + l[1], 0),
    lunch: $("#xLunch").checked, laundry: $("#xLaundry").checked,
    name: $("#bName").value.trim(), country: $("#bCountry").value.trim(),
    flight: $("#bFlight").value.trim(), note: $("#bNote").value.trim(), time: $("#bTime").value };
};
const problem = s => {
  if (!s.ci || !s.co) return "Please choose your check-in and check-out dates.";
  if (s.nights < 1) return "Check-out needs to be after check-in.";
  if (s.guests > s.rooms * (C.room.guests || 2)) return `Each room sleeps ${C.room.guests || 2} — please add a room for ${s.guests} guests.`;
  if (!s.name) return "Please add your name so we know who is asking.";
  return "";
};
const message = s => {
  const L = [`Hi Luna Stay! I'd like to book a stay.`, ``,
    `Name: ${s.name}${s.country ? ` (${s.country})` : ""}`,
    `Check in: ${nice(s.ci)}`, `Check out: ${nice(s.co)} (${s.nights} night${s.nights === 1 ? "" : "s"})`,
    `Guests: ${s.guests} · Rooms: ${s.rooms}`];
  if (s.time) L.push(`Arriving around: ${s.time}`);
  const ex = [];
  if ($("#xPick").checked) ex.push(`Airport pickup${s.flight ? ` — ${s.flight}` : ""}`);
  if ($("#xBreak").checked) ex.push("Breakfast each morning");
  if (s.lunch) ex.push("Lunch on some days");
  if (s.laundry) ex.push("Laundry");
  if (ex.length) L.push(`Extras: ${ex.join(", ")}`);
  if (s.note) L.push(`Note: ${s.note}`);
  L.push(``, `Website estimate: ${both(s.total)}. Please confirm availability and price. Thank you!`);
  return L.join("\n");
};
const render = () => {
  const s = state();
  $("#sum").innerHTML = s.nights > 0
    ? s.lines.map(([l, v]) => `<div class="ln"><span>${esc(l)}</span><span>${money(v)}</span></div>`).join("") +
      (s.lunch || s.laundry ? `<div class="ln muted"><span>${[s.lunch && "Lunch", s.laundry && "Laundry"].filter(Boolean).join(" and ")} priced when ordered</span><span></span></div>` : "") +
      `<div class="ln tot"><span>Estimated total</span><span>${money(s.total)}</span></div>` +
      (showLkr ? `<div class="ln muted"><span>In rupees, about</span><span>${lkr(s.total)}</span></div>` : "")
    : `<span class="muted">Choose your dates to see an estimate.</span>`;
  $("#waBtn").href = waBase + "?text=" + encodeURIComponent(message(s));
  if ($("#err").textContent && !problem(s)) $("#err").textContent = "";
};
$("#bform").addEventListener("input", render);
$("#bform").addEventListener("change", () => { syncOutMin($("#bIn"), $("#bOut")); render(); });
$("#bform").addEventListener("submit", e => e.preventDefault());
$("#waBtn").addEventListener("click", e => {
  const p = problem(state());
  if (p) { e.preventDefault(); $("#err").textContent = p; }
});
$("#quick").addEventListener("submit", e => {
  e.preventDefault();
  $("#bIn").value = $("#qIn").value; $("#bOut").value = $("#qOut").value; $("#bGuests").value = $("#qGuests").value;
  syncOutMin($("#bIn"), $("#bOut")); render();
  $("#book").scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
  setTimeout(() => $("#bName").focus({ preventScroll: true }), reduce ? 0 : 700);
});
document.addEventListener("click", e => {
  const a = e.target.closest("[data-kind]"); if (!a) return;
  $("#xBreak").checked = a.dataset.kind === "bb" || a.dataset.kind === "fly";
  $("#xPick").checked = a.dataset.kind === "fly"; $("#flightWrap").hidden = !$("#xPick").checked; render();
});
render();

const bookObs = new IntersectionObserver(es => es.forEach(en => { bookSeen = en.isIntersecting; frame(); }), { threshold: .2 });
bookObs.observe($("#book"));
watchReveal();
}
}
