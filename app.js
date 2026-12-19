/* Кот помощник · Telegram Mini App */
(() => {
"use strict";

const tg = window.Telegram && window.Telegram.WebApp;
const CFG = window.CAT_CONFIG || {};
const DEMO = !(tg && tg.initData) || /[?&]demo/.test(location.search);

// ---------- утилиты ----------
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n) => String(Number(Number(n).toFixed(2)));
const nkey = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
const same = (a, b) => {
  const x = nkey(a), y = nkey(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const [s, l] = x.length <= y.length ? [x, y] : [y, x];
  return s.length >= 6 && l.startsWith(s);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const haptic = (t = "light") => { try { tg.HapticFeedback.impactOccurred(t); } catch (e) {} };
const buzz = (t = "success") => { try { tg.HapticFeedback.notificationOccurred(t); } catch (e) {} };
const hm = (ms) => {
  const m = Math.max(0, Math.ceil(ms / 60000)), h = Math.floor(m / 60);
  return h ? `${h} ч ${m % 60} мин` : `${m} мин`;
};
const hms = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000)), p = (n) => String(n).padStart(2, "0");
  return `${p(Math.floor(s / 3600))}:${p(Math.floor(s % 3600 / 60))}:${p(s % 60)}`;
};
const date = (d) => new Date(d).toLocaleDateString("ru-RU", { day: "numeric", month: "long" });

const GROUPS = [
  { k: "day", icon: "📅", t: "День", note: "доступ на 24 часа" },
  { k: "week", icon: "🗓", t: "Неделя", note: "доступ на 7 дней" },
  { k: "month", icon: "📆", t: "Месяц", note: "доступ на 30 дней" },
  { k: "forever", icon: "♾", t: "Навсегда", note: "доступ без срока" },
];
const FIELDS = [
  { k: "gifts", icon: "🎁", t: "NFT", hint: "Коллекция подарка" },
  { k: "models", icon: "🎭", t: "Модель", hint: "Внешний вид подарка" },
  { k: "backdrops", icon: "🎨", t: "Фон", hint: "Цвет фона" },
  { k: "patterns", icon: "🔣", t: "Узор", hint: "Узор на фоне" },
];
const TABS = ["feed", "filter", "tariffs", "profile"];

const S = { me: null, feed: [], lastId: 0, tab: "feed", sheet: null, group: 1, pending: {}, polls: 0 };

// ---------- API ----------
async function api(action, payload = {}) {
  if (DEMO) return demoApi(action, payload);
  const r = await fetch(CFG.API_URL, {
    method: "POST",
    headers: { "content-type": "application/json", "x-init-data": tg.initData },
    body: JSON.stringify({ action, ...payload }),
  });
  const j = await r.json().catch(() => ({ error: "Некорректный ответ сервера" }));
  if (!r.ok) throw new Error(j.error || `Ошибка ${r.status}`);
  return j;
}

// ---------- мелкие компоненты ----------
function toast(text, type = "") {
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = text;
  $("#toasts").appendChild(el);
  setTimeout(() => el.remove(), 3300);
}

function confetti() {
  const colors = ["#2d7bff", "#38d0ff", "#b5e0ff", "#ffffff", "#7a5cff", "#ffcf5a"];
  for (let i = 0; i < 60; i++) {
    const c = document.createElement("i");
    c.className = "confetti";
    c.style.left = Math.random() * 100 + "vw";
    c.style.background = colors[i % colors.length];
    c.style.setProperty("--x", (Math.random() * 160 - 80) + "px");
    c.style.setProperty("--r", (Math.random() * 900 + 300) + "deg");
    c.style.setProperty("--d", (1.8 + Math.random() * 1.6) + "s");
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 3800);
  }
}

function stars() {
  const box = $("#stars");
  for (let i = 0; i < 34; i++) {
    const s = document.createElement("span");
    s.style.left = Math.random() * 100 + "%";
    s.style.top = Math.random() * 100 + "%";
    s.style.animationDelay = (Math.random() * 4).toFixed(2) + "s";
    s.style.animationDuration = (3 + Math.random() * 3).toFixed(2) + "s";
    box.appendChild(s);
  }
}

function openUrl(url) {
  if (!url) return;
  haptic();
  try {
    if (/^https:\/\/t\.me\//i.test(url) && tg && tg.openTelegramLink) return tg.openTelegramLink(url);
    if (tg && tg.openLink) return tg.openLink(url);
  } catch (e) {}
  window.open(url, "_blank");
}

// картинка подарка: сначала то, что пришло с маркета, затем CDN Telegram
function imgList(it) {
  const slug = String(it.gift || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const list = [];
  if (it.image) list.push(it.image);
  if (slug && it.number) {
    list.push(`https://nft.fragment.com/gift/${slug}-${it.number}.medium.jpg`);
    list.push(`https://nft.fragment.com/gift/${slug}-${it.number}.webp`);
  }
  return list;
}
document.addEventListener("error", (e) => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement) || !img.dataset.srcs) return;
  const list = JSON.parse(img.dataset.srcs);
  const i = Number(img.dataset.i || 0) + 1;
  if (i < list.length) { img.dataset.i = i; img.src = list[i]; return; }
  const th = img.closest(".thumb");
  th.classList.remove("load");
  img.replaceWith(Object.assign(document.createElement("div"), { className: "ph", textContent: "🎁" }));
}, true);
document.addEventListener("load", (e) => {
  if (e.target instanceof HTMLImageElement) { const th = e.target.closest(".thumb"); if (th) th.classList.remove("load"); }
}, true);

// ---------- лента ----------
function giftCard(it, i = 0, fresh = false) {
  if (it.locked) {
    return `<article class="card locked rv" style="--i:${i}" data-id="${it.id}">
      <div class="lock">🔒</div>
      <div style="flex:1"><b>Подходящий подарок: ${esc(it.gift)}</b>
      <p style="color:var(--muted);font-size:13px;margin:4px 0 10px">Пришёл, пока лимит был исчерпан. Подними лимит, чтобы не пропускать.</p>
      <button class="btn sm" data-act="tab" data-tab="tariffs">Открыть тарифы</button></div></article>`;
  }
  const srcs = imgList(it);
  const img = srcs.length
    ? `<img alt="" loading="lazy" src="${esc(srcs[0])}" data-i="0" data-srcs="${esc(JSON.stringify(srcs))}">`
    : `<div class="ph">🎁</div>`;
  const cur = (S.me && S.me.currency) || "TON";
  return `<article class="card gift ${fresh ? "fresh" : "rv"}" style="--i:${i}" data-id="${it.id}">
    <div class="thumb ${srcs.length ? "load" : ""}">
      <div class="pic">${img}</div><span class="glare"></span>${FLK}
      <span class="num">#${esc(it.number)}</span>${fresh ? `<span class="newb">NEW</span>${'<i class="spark"></i>'.repeat(6)}` : ""}
      <span class="tags">${it.mono ? '<span class="tag mono">⚫ МОНОХРОМ</span>' : ""}${it.nice ? '<span class="tag nice">🔢 НОМЕР</span>' : ""}</span>
    </div>
    <div class="info">
      <h3>${esc(it.gift)}</h3>
      <div class="chips">
        <span class="chip">🎭 ${esc(it.model || "—")}</span>
        <span class="chip">🎨 ${esc(it.backdrop || "—")}</span>
        <span class="chip">🔣 ${esc(it.pattern || "—")}</span>
      </div>
      <div class="prices">
        <div><small>Цена</small><div class="price">${fmt(it.price)}<i>${esc(cur)}</i></div></div>
        <div><small>Можно продать за</small><div class="est">${esc(it.est || "—")}</div></div>
      </div>
      ${it.basis ? `<p class="basis">${esc(it.basis)}</p>` : ""}
      <div class="acts">
        <button class="btn buy" data-act="mrkt" data-url="${esc(it.buy)}" data-name="${esc(it.gift + " #" + it.number)}"><span class="lbl">🛒 Купить на MRKT</span><i class="arr">→</i></button>
        <button class="btn ghost" data-act="open" data-url="${esc(it.nft)}">🎁 Подарок</button>
      </div>
    </div></article>`;
}

function viewFeed() {
  const m = S.me, q = m.quota;
  const left = q.unlimited ? "∞" : q.remaining;
  const f = m.filters;
  const noFilter = !f.gifts.length && !f.models.length && !f.backdrops.length && !f.patterns.length &&
    f.price_min == null && f.price_max == null && !f.monochrome && !f.nice_number;
  const cards = S.feed.map((it, i) => giftCard(it, i < 4 ? i : 0)).join("");
  const ny = nyInfo();
  const nyBlock = !ny ? "" : ny.kind === "pre"
    ? `<div class="card ny" style="--i:1"><span class="tree">🎄</span><div><b data-ny>${esc(nyText(ny))}</b><small>Пусть подарки находятся сами</small></div></div>`
    : `<div class="card ny" style="--i:1"><span class="tree">🎆</span><div><b>С Новым годом!</b><small>Кот желает удачных находок</small></div></div>`;
  const empty = `<div class="card empty" id="empty" style="--i:1"><img class="big-cat" src="logo-face.webp" alt="">
      <h3>${m.active ? (winter ? "Кот ищет подарки под ёлкой…" : "Кот ищет подарки…") : "Поиск на паузе"}</h3>
      <p>${m.active ? "Как только на маркете появится подарок по твоим параметрам, он сразу окажется здесь и придёт в бот." : "Запусти поиск, и кот начнёт следить за маркетом 24/7."}</p>
      ${m.active ? `<button class="btn" data-act="tab" data-tab="filter">Настроить фильтр</button>`
        : `<button class="btn" data-act="toggle">▶ Запустить поиск</button>`}</div>`;
  return `
    <section class="card hero" style="--i:0">
      <div><small>Найдено за сутки</small><b id="foundToday" data-count="${m.foundToday}">${m.foundToday}</b></div>
      <div class="pill"><b id="leftNow"${q.unlimited ? "" : ` data-count="${left}"`}>${left}</b>${q.unlimited ? "без лимита" : "осталось"}</div>
    </section>
    ${nyBlock}
    ${noFilter && m.active ? `<div class="card" style="--i:1;display:flex;gap:12px;align-items:center"><span style="font-size:26px">💡</span><p style="font-size:13px;color:var(--ice);flex:1">Фильтр пуст: бот присылает вообще все новые подарки. Сузь выбор.</p><button class="btn sm" data-act="tab" data-tab="filter">Фильтр</button></div>` : ""}
    <div id="feedList">${S.feed.length ? cards : empty}</div>`;
}

function addFeedItems(items) {
  const list = $("#feedList");
  if (!list || S.tab !== "feed") return;
  $("#empty") && $("#empty").remove();
  list.insertAdjacentHTML("afterbegin", items.map((it) => giftCard(it, 0, true)).join(""));
  const ft = $("#foundToday");
  if (ft) ft.textContent = S.me.foundToday;
}

async function pollFeed() {
  if (document.hidden || !S.me) return;
  try {
    S.polls++;
    const r = await api("feed", { after: S.lastId });
    if (r.items.length) {
      S.lastId = Math.max(S.lastId, ...r.items.map((x) => x.id));
      S.feed = [...r.items, ...S.feed].slice(0, 60);
      const real = r.items.filter((x) => !x.locked);
      S.me.foundToday += real.length;
      if (real.length) { buzz(); toast(`🎁 Новый подарок: ${real[0].gift} #${real[0].number}`, "ok"); }
      if (S.tab === "feed") addFeedItems(r.items); else $(".pip").classList.add("show");
    }
    if (S.polls % 4 === 0) await refreshMe(true);
  } catch (e) { /* сеть моргнула, повторим */ }
}

async function refreshMe(silent) {
  const old = S.me;
  S.me = await api("me");
  paintStatus();
  if (!silent) return;
  if (S.tab === "profile" || S.tab === "tariffs") render(true);
  else { const l = $("#leftNow"); if (l) l.textContent = S.me.quota.unlimited ? "∞" : S.me.quota.remaining; }
  return old;
}

// ---------- фильтр ----------
function listText(a) { return a.length ? a.join(", ") : "любой"; }

function viewFilter() {
  const f = S.me.filters, cur = S.me.currency || "TON";
  const rows = FIELDS.map((F, i) => `
    <div class="card fcard" data-act="sheet" data-field="${F.k}" style="--i:${i + 1}">
      <div class="ico">${F.icon}</div>
      <div class="body"><b>${F.t}${f[F.k].length ? ` · ${f[F.k].length}` : ""}</b><div class="val">${esc(listText(f[F.k]))}</div></div>
      <div class="go">›</div></div>`).join("");
  const presets = [5, 10, 25, 50, 100, 250].map((p) => `<button class="chip ${f.price_max === p && f.price_min == null ? "sel" : ""}" data-act="preset" data-v="${p}">до ${p}</button>`).join("");
  return `
    <h1 class="title" style="--i:0">Фильтр подарков</h1>
    ${rows}
    <section class="card" style="--i:5">
      <div class="row"><b>💰 Цена, ${esc(cur)}</b><button class="chip" data-act="preset" data-v="">Любая</button></div>
      <div class="inputs">
        <div class="field"><label>От</label><input id="pmin" inputmode="decimal" placeholder="0" value="${f.price_min == null ? "" : f.price_min}"></div>
        <div class="field"><label>До</label><input id="pmax" inputmode="decimal" placeholder="∞" value="${f.price_max == null ? "" : f.price_max}"></div>
      </div>
      <div class="chips">${presets}</div>
    </section>
    <section class="card" style="--i:6">
      <div class="row opt" data-act="flag" data-k="monochrome" style="cursor:pointer"><div><b>⚫ Монохром</b><small>Цвет модели совпадает с фоном</small></div><i class="switch ${f.monochrome ? "on" : ""}"></i></div>
      <div style="height:16px"></div>
      <div class="row opt" data-act="flag" data-k="nice_number" style="cursor:pointer"><div><b>🔢 Красивый номер</b><small>7777, 7771, 7000, 1234…</small></div><i class="switch ${f.nice_number ? "on" : ""}"></i></div>
    </section>
    <button class="btn block runbtn ${S.me.active ? "ghost" : ""}" data-act="toggle" style="--i:7">${S.me.active ? "⏸ Поставить поиск на паузу" : "▶ Запустить поиск"}</button>`;
}

let saveTimer;
function saveFilters(patch) {
  Object.assign(S.me.filters, patch);
  Object.assign(S.pending, patch);
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const p = S.pending; S.pending = {};
    try { await api("setFilter", { patch: p }); toast("Сохранено ✓", "ok"); }
    catch (e) { toast("Не удалось сохранить", "err"); }
  }, 450);
}

// ---------- лист выбора ----------
async function openSheet(field) {
  const F = FIELDS.find((x) => x.k === field);
  if ((field === "models" || field === "patterns") && !S.me.filters.gifts.length) { toast("Сначала выбери NFT 🎁"); buzz("warning"); return; }
  S.sheet = { field, items: null, q: "" };
  $("#sheet").innerHTML = `<div class="ov" data-act="closeSheet"></div>
    <div class="panel"><div class="grab"></div>
      <div class="head"><b>${F.icon} ${F.t}</b><button class="btn sm" data-act="closeSheet">Готово</button></div>
      <input class="search" id="q" placeholder="Поиск…" autocomplete="off">
      <div class="list" id="sheetList"></div></div>`;
  requestAnimationFrame(() => requestAnimationFrame(() => $("#sheet").classList.add("open")));
  paintSheet();
  try { S.sheet.items = (await api("catalog", { field })).items || []; }
  catch (e) { S.sheet.items = []; S.sheet.err = true; }
  paintSheet();
}
function paintSheet() {
  const sh = S.sheet; if (!sh) return;
  const box = $("#sheetList");
  if (sh.items == null) { box.innerHTML = `<div class="note">Загружаю список…</div>`; return; }
  if (!sh.items.length) { box.innerHTML = `<div class="note">${sh.err ? "Не удалось загрузить список с маркета 😿" : "Список пуст"}</div>`; return; }
  const q = sh.q.toLowerCase();
  const cur = S.me.filters[sh.field];
  const items = sh.items.filter((x) => !q || x.title.toLowerCase().includes(q) || x.name.toLowerCase().includes(q)).slice(0, 400);
  box.innerHTML = items.length
    ? `<div class="chips">${items.map((x, i) => `<button class="chip ${cur.some((c) => same(c, x.name)) ? "sel" : ""}" style="--i:${Math.min(i, 30)}" data-act="pick" data-name="${esc(x.name)}">${esc(x.title)}${x.hint ? ` <small class="hint">${esc(x.hint)}</small>` : ""}</button>`).join("")}</div>`
    : `<div class="note">Ничего не найдено 🙀</div>`;
}
function closeSheet() {
  const sh = $("#sheet");
  sh.classList.remove("open");
  S.sheet = null;
  setTimeout(() => { sh.innerHTML = ""; if (S.tab === "filter") render(true); }, 450);
}

// ---------- тарифы ----------
function viewTariffs() {
  const q = S.me.quota, g = GROUPS[S.group];
  const plans = S.me.plans.filter((p) => p.group === g.k);
  const best = { w50: 1, m250: 1 };
  const cards = plans.map((p, i) => {
    const cur = q.planKey === p.key;
    return `<div class="card plan ${best[p.key] ? "best" : ""} ${cur ? "cur" : ""}" style="--i:${i + 2}">
      ${cur ? '<span class="ribbon">ТВОЙ</span>' : ""}
      <div>${best[p.key] && !cur ? '<span class="hit">🔥 ХИТ</span>' : ""}<div class="stars"><span class="n" data-count="${p.stars}">${p.stars}</span> <span class="st">⭐</span></div>
        <div class="desc">${p.limit == null ? "Без лимита уведомлений" : `${p.limit} уведомлений в сутки`}</div></div>
      <button class="btn" data-act="buy" data-plan="${p.key}">${cur ? "Продлить" : "Купить"}</button></div>`;
  }).join("");
  const banner = q.owner
    ? `<div class="card banner" style="--i:0"><span class="big">👑</span><div><b>Ты владелец</b><br><small>Все лимиты для тебя отключены</small></div></div>`
    : `<div class="card banner" style="--i:0"><span class="big">${q.free ? "🆓" : "💎"}</span>
        <div><b>${esc(q.free ? "Бесплатный тариф" : "Тариф " + q.planTitle)}</b><br>
        <small>${q.free ? `${S.me.freeLimit} уведомлений в сутки` : q.forever ? "Действует навсегда" : "до " + date(q.until)}</small></div></div>`;
  return `
    <h1 class="title" style="--i:0">Тарифы</h1>
    ${banner}
    <div class="seg" style="--g:${S.group};--i:1"><i class="pillbg"></i>${GROUPS.map((x, i) => `<button class="${i === S.group ? "active" : ""}" data-act="group" data-g="${i}">${x.icon} ${x.t}</button>`).join("")}</div>
    <div class="h" style="--i:1">${g.icon} ${g.t}, ${g.note}</div>
    ${cards}
    <p class="note2" style="--i:6">Оплата в Telegram Stars ⭐. Тариф включается сразу, лимит обновляется.<br>Повторная покупка того же тарифа продлевает срок.</p>`;
}

async function buy(plan, btn) {
  if (DEMO) { toast("Демо-режим: оплата работает внутри Telegram"); return; }
  btn.classList.add("loading"); btn.disabled = true;
  try {
    const { link } = await api("invoice", { plan });
    tg.openInvoice(link, async (status) => {
      btn.classList.remove("loading"); btn.disabled = false;
      if (status === "paid") {
        confetti(); buzz(); toast("Оплата прошла! Включаю тариф…", "ok");
        for (let i = 0; i < 6; i++) { await sleep(1200); await refreshMe(); if (S.me.quota.planKey === plan) break; }
        render(true);
      } else if (status === "failed") { toast("Оплата не прошла", "err"); buzz("error"); }
    });
  } catch (e) {
    btn.classList.remove("loading"); btn.disabled = false;
    toast(e.message || "Ошибка", "err"); buzz("error");
  }
}

// ---------- профиль ----------
function viewProfile() {
  const m = S.me, u = m.user, q = m.quota;
  const initial = esc((u.name || "?").trim().charAt(0).toUpperCase());
  const avatar = u.photo ? `<img src="${esc(u.photo)}" alt="" referrerpolicy="no-referrer">` : `<div class="ini">${initial}</div>`;
  const frac = q.unlimited ? 1 : (q.limit ? q.remaining / q.limit : 0);
  const waitMs = q.lockedUntil ? new Date(q.lockedUntil) - Date.now() : 0;
  let txt;
  if (q.owner) txt = "Для владельца лимиты отключены.";
  else if (q.unlimited) txt = "На твоём тарифе нет лимита уведомлений.";
  else if (q.locked) txt = `Лимит исчерпан. Сброс через <span class="timer" data-until="${esc(q.lockedUntil)}">${hms(waitMs)}</span>${q.missed ? `<br>Пропущено подарков: <b>${q.missed}</b>` : ""}`;
  else txt = `Использовано ${q.used} из ${q.limit} за сутки.` + (q.resetAt ? `<br>Окно обновится через <span class="timer" data-until="${esc(q.resetAt)}">${hms(new Date(q.resetAt) - Date.now())}</span>` : "");
  return `
    <section class="card me" style="--i:0">
      <div class="ava">${avatar}</div>
      <h2>${esc(u.name || "Без имени")}</h2>
      <div class="un">${u.username ? "@" + esc(u.username) : "ID " + u.id}</div>
      <span class="badge ${q.free && !q.owner ? "free" : ""}">${q.owner ? "👑" : q.free ? "🆓" : "💎"} ${esc(q.owner ? "Владелец" : q.free ? "Бесплатный тариф" : q.planTitle)}</span>
      ${!q.owner && !q.free ? `<p style="color:var(--muted);font-size:13px;margin-top:10px">${q.forever ? "Доступ навсегда" : "Действует до " + date(q.until)}</p>` : ""}
    </section>
    <section class="card quota" style="--i:1">
      <div class="ring">
        <svg viewBox="0 0 120 120"><defs><linearGradient id="grad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2d7bff"/><stop offset="1" stop-color="#38d0ff"/></linearGradient></defs>
          <circle class="bgc" cx="60" cy="60" r="52"/><circle class="fg" id="ringFg" cx="60" cy="60" r="52" data-frac="${frac}"/></svg>
        <div class="c"><b${q.unlimited ? "" : ` data-count="${q.remaining}"`}>${q.unlimited ? "∞" : q.remaining}</b><small>${q.unlimited ? "без лимита" : "осталось"}</small></div>
      </div>
      <div class="qtext"><b>Уведомления</b><p>${txt}</p></div>
    </section>
    <div class="stats" style="--i:2">
      <div class="card"><b data-count="${m.foundToday}">${m.foundToday}</b><small>найдено за сутки</small></div>
      <div class="card"><b>${m.active ? "🟢" : "⏸"}</b><small>${m.active ? "поиск включён" : "поиск на паузе"}</small></div>
    </div>
    ${q.owner ? "" : `<button class="btn block" style="--i:3;margin-top:14px" data-act="tab" data-tab="tariffs">💎 ${q.free ? "Улучшить тариф" : "Сменить тариф"}</button>`}
    <button class="btn ghost block" style="--i:4;margin-top:10px" data-act="close">Закрыть приложение</button>`;
}

function animateRing() {
  const fg = $("#ringFg"); if (!fg) return;
  const frac = Math.min(1, Math.max(0, Number(fg.dataset.frac)));
  requestAnimationFrame(() => requestAnimationFrame(() => { fg.style.strokeDashoffset = String(326.7 * (1 - frac)); }));
}
function tickTimers() {
  $$("[data-ny]").forEach((el) => { const i = nyInfo(); if (i && i.kind === "pre") el.textContent = nyText(i); });
  $$("[data-until]").forEach((el) => {
    const ms = new Date(el.dataset.until) - Date.now();
    if (ms <= 0) { if (!el.dataset.done) { el.dataset.done = 1; refreshMe(true).then(() => render(true)); } return; }
    el.textContent = hms(ms);
  });
}

// ---------- рендер и навигация ----------
function paintStatus() {
  const on = S.me && S.me.active;
  const b = $("#status");
  b.classList.toggle("on", !!on);
  $("#statusText").textContent = on ? "Ищу 24/7" : "Пауза";
}
function render(quiet) {
  const views = { feed: viewFeed, filter: viewFilter, tariffs: viewTariffs, profile: viewProfile };
  const v = $("#view");
  v.classList.remove("view-enter", "slide");
  v.innerHTML = views[S.tab]();
  if (!quiet) { void v.offsetWidth; v.classList.add("view-enter", "slide"); }
  afterRender(quiet);
}
function go(tab) {
  const prev = TABS.indexOf(S.tab);
  S.tab = tab;
  const idx = TABS.indexOf(tab);
  $("#view").style.setProperty("--dir", idx >= prev ? 1 : -1);
  $("#tabs").style.setProperty("--idx", idx);
  $$("#tabs button").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  if (tab === "feed") $(".pip").classList.remove("show");
  window.scrollTo({ top: 0 });
  render(false);
}

async function toggleSearch() {
  const next = !S.me.active;
  S.me.active = next; paintStatus(); haptic("medium");
  try { await api("toggle", { active: next }); toast(next ? "Поиск запущен 🟢" : "Поиск на паузе ⏸", "ok"); }
  catch (e) { S.me.active = !next; paintStatus(); toast("Не удалось переключить", "err"); }
  render(true);
}

// ---------- анимации и эффекты ----------
let io;
function observeReveal() {
  const els = $$(".rv:not(.in)");
  if (!("IntersectionObserver" in window)) { els.forEach((e) => e.classList.add("in")); return; }
  io = io || new IntersectionObserver((ents) => ents.forEach((en) => {
    if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
  }), { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
  els.forEach((e) => io.observe(e));
}
function countUp(el, to, dur = 1000) {
  if (!isFinite(to)) return;
  const t0 = performance.now();
  el.textContent = "0";
  const step = (t) => {
    const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 4);
    el.textContent = String(Math.round(to * e));
    if (k < 1) requestAnimationFrame(step); else el.textContent = String(to);
  };
  requestAnimationFrame(step);
}
function afterRender(quiet) {
  observeReveal();
  if (!quiet) $$("[data-count]").forEach((el) => countUp(el, Number(el.dataset.count)));
  if (S.tab === "profile") animateRing();
}
function copyText(t) { try { navigator.clipboard.writeText(t); } catch (e) {} }

// «Купить»: плавный переход в MRKT на конкретный лот
function goMrkt(btn) {
  if (btn.classList.contains("going")) return;
  const url = btn.dataset.url, lbl = $(".lbl", btn), old = lbl.textContent;
  const direct = /[?&]startapp=/.test(url || "");
  btn.classList.add("going");
  lbl.textContent = "Открываю MRKT…";
  haptic("medium");
  setTimeout(() => {
    if (!direct) { copyText(btn.dataset.name); toast("Прямой ссылки на лот нет. Название скопировано, найди его в MRKT", "err"); }
    openUrl(url);
  }, 520);
  setTimeout(() => { btn.classList.remove("going"); lbl.textContent = old; }, 2300);
}

// волна при нажатии
document.addEventListener("pointerdown", (e) => {
  const t = e.target.closest && e.target.closest(".btn,.chip,.fcard,.seg button");
  if (!t) return;
  if (!reduceMotion && !t.matches(".seg button")) puff(e.clientX, e.clientY);
  const r = t.getBoundingClientRect(), d = Math.max(r.width, r.height) * 1.7;
  const s = document.createElement("span");
  s.className = "ripple";
  s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
  t.appendChild(s);
  setTimeout(() => s.remove(), 700);
}, { passive: true });

// 3D-наклон картинки подарка и параллакс звёзд
const root = document.documentElement;
document.addEventListener("pointermove", (e) => {
  root.style.setProperty("--mx", (e.clientX / innerWidth - 0.5).toFixed(3));
  root.style.setProperty("--my", (e.clientY / innerHeight - 0.5).toFixed(3));
  const th = e.target.closest && e.target.closest(".gift .thumb");
  if (!th) return;
  const r = th.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
  const pic = $(".pic", th);
  if (pic) { pic.style.setProperty("--ry", ((x - 0.5) * 24).toFixed(1) + "deg"); pic.style.setProperty("--rx", ((0.5 - y) * 18).toFixed(1) + "deg"); }
  th.style.setProperty("--gx", (x * 100).toFixed(0) + "%"); th.style.setProperty("--gy", (y * 100).toFixed(0) + "%");
}, { passive: true });
function untilt(e) {
  const th = e.target.closest && e.target.closest(".gift .thumb");
  if (!th || (e.relatedTarget && th.contains(e.relatedTarget))) return;
  const pic = $(".pic", th);
  if (pic) { pic.style.setProperty("--rx", "0deg"); pic.style.setProperty("--ry", "0deg"); }
}
["pointerout", "pointerup", "pointercancel"].forEach((n) => document.addEventListener(n, untilt, { passive: true }));

// ---------- зима: снегопад (оформление всегда включено) ----------
const winter = true;
const reduceMotion = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;   // системная настройка «уменьшить движение»
const snow = { cv: null, ctx: null, fl: [], w: 0, h: 0, raf: 0, last: 0 };

function mkFlake(initial) {
  return { x: Math.random() * snow.w, y: initial ? Math.random() * snow.h : -12, r: 0.9 + Math.random() * 2.6,
    vy: 22 + Math.random() * 48, ph: Math.random() * 6.28, sw: 8 + Math.random() * 18, a: 0.35 + Math.random() * 0.55 };
}
function snowResize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  snow.w = innerWidth; snow.h = innerHeight;
  snow.cv.width = snow.w * dpr; snow.cv.height = snow.h * dpr;
  snow.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const n = Math.round(Math.min(110, Math.max(45, snow.w * snow.h / 15000)));
  while (snow.fl.length < n) snow.fl.push(mkFlake(true));
  snow.fl.length = n;
}
function snowFrame(t) {
  snow.raf = requestAnimationFrame(snowFrame);
  const dt = Math.min(0.05, (t - snow.last) / 1000 || 0.016);
  snow.last = t;
  const c = snow.ctx;
  c.clearRect(0, 0, snow.w, snow.h);
  const wind = (parseFloat(root.style.getPropertyValue("--mx")) || 0) * 18;   // снег чуть сдувает за пальцем
  c.fillStyle = "#fff";
  for (const f of snow.fl) {
    f.ph += dt * (0.6 + f.r * 0.2);
    f.y += f.vy * dt * (0.6 + f.r * 0.25);
    f.x += (Math.sin(f.ph) * f.sw + wind) * dt;
    if (f.y > snow.h + 10 || f.x < -20 || f.x > snow.w + 20) Object.assign(f, mkFlake(false));
    c.globalAlpha = f.a; c.beginPath(); c.arc(f.x, f.y, f.r, 0, 6.283); c.fill();
    if (f.r > 2.2) { c.globalAlpha = f.a * 0.25; c.beginPath(); c.arc(f.x, f.y, f.r * 2.2, 0, 6.283); c.fill(); }
  }
  c.globalAlpha = 1;
}
function snowStart() { if (reduceMotion || snow.raf || !snow.ctx) return; snow.last = performance.now(); snow.raf = requestAnimationFrame(snowFrame); }
function snowStop() { cancelAnimationFrame(snow.raf); snow.raf = 0; snow.ctx && snow.ctx.clearRect(0, 0, snow.w, snow.h); }
function snowInit() {
  snow.cv = $("#snow");
  snow.ctx = snow.cv && snow.cv.getContext ? snow.cv.getContext("2d") : null;
  document.body.classList.add("winter");
  if (!snow.ctx) return;
  snowResize();
  addEventListener("resize", snowResize);
  document.addEventListener("visibilitychange", () => (document.hidden ? snowStop() : snowStart()));
  snowStart();
}

// снежинки в превью, снежные брызги, новогодний отсчёт
const FLK = [10, 26, 44, 62, 78, 92].map((l, i) => `<b class="flk" style="left:${l}%;animation-delay:${(-i * 0.9).toFixed(1)}s;animation-duration:${4 + (i % 3)}s"></b>`).join("");
function puff(x, y) {
  for (let i = 0; i < 9; i++) {
    const p = document.createElement("i");
    p.className = "puff";
    p.style.left = x + "px"; p.style.top = y + "px";
    p.style.setProperty("--dx", (Math.random() * 80 - 40).toFixed(0) + "px");
    p.style.setProperty("--dy", (-12 - Math.random() * 52).toFixed(0) + "px");
    p.style.setProperty("--s", (3 + Math.random() * 4).toFixed(1) + "px");
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 900);
  }
}
function nyInfo() {
  const n = new Date(), m = n.getMonth(), d = n.getDate();
  if (m === 11) return { kind: "pre", ms: new Date(n.getFullYear() + 1, 0, 1) - n };
  if (m === 0 && d <= 7) return { kind: "post" };
  return null;
}
function nyText(i) {
  const s = Math.max(0, Math.floor(i.ms / 1000)), p = (k) => String(k).padStart(2, "0");
  return `До Нового года: ${Math.floor(s / 86400)} дн ${p(Math.floor(s % 86400 / 3600))}:${p(Math.floor(s % 3600 / 60))}:${p(s % 60)}`;
}

// ---------- события ----------
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-act], [data-tab]");
  if (!t) return;
  const act = t.dataset.act;
  if (!act && t.dataset.tab) { haptic(); return go(t.dataset.tab); }
  switch (act) {
    case "tab": go(t.dataset.tab); break;
    case "toggle": toggleSearch(); break;
    case "mrkt": goMrkt(t); break;
    case "open": openUrl(t.dataset.url); break;
    case "sheet": haptic(); openSheet(t.dataset.field); break;
    case "closeSheet": closeSheet(); break;
    case "pick": {
      const f = S.sheet.field, name = t.dataset.name, cur = S.me.filters[f];
      const has = cur.some((x) => same(x, name));
      haptic();
      saveFilters({ [f]: has ? cur.filter((x) => !same(x, name)) : [...cur, name] });
      paintSheet(); break;
    }
    case "flag": haptic(); { const k = t.dataset.k; saveFilters({ [k]: !S.me.filters[k] }); render(true); } break;
    case "preset": {
      haptic();
      const v = t.dataset.v;
      saveFilters({ price_min: null, price_max: v === "" ? null : Number(v) });
      render(true); break;
    }
    case "group": haptic(); S.group = Number(t.dataset.g); render(true); break;
    case "buy": buy(t.dataset.plan, t); break;
    case "close": tg && tg.close(); break;
  }
});
document.addEventListener("input", (e) => {
  if (e.target.id === "q" && S.sheet) { S.sheet.q = e.target.value; paintSheet(); }
  if (e.target.id === "pmin" || e.target.id === "pmax") {
    const n = (id) => { const v = $(id).value.replace(",", ".").trim(); return v === "" ? null : (isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : null); };
    saveFilters({ price_min: n("#pmin"), price_max: n("#pmax") });
  }
});

// ---------- демо-режим (для просмотра в браузере: ?demo) ----------
const DEMO_ITEMS = [
  { gift: "Star Notepad", number: 33373, model: "Indigo Star", backdrop: "Indigo", pattern: "Palette", price: 12.5, est: "≈ 18–24", basis: "флор модели 11 · монохром +15%, номер +20%", mono: true, nice: true },
  { gift: "Plush Pepe", number: 7771, model: "Classic", backdrop: "Emerald", pattern: "Clover", price: 480, est: "≈ 520–610", basis: "флор модели 470 · номер +20%", mono: false, nice: true },
  { gift: "Lunar Snake", number: 1204, model: "Albino", backdrop: "Black", pattern: "Moon", price: 3.2, est: "≈ 3–4", basis: "флор коллекции 3", mono: false, nice: false },
];
const demoState = {
  me: {
    user: { id: 1, name: "Алекс Кот", username: "alex_cat", photo: null }, owner: false, active: true, currency: "TON", freeLimit: 30, foundToday: 3,
    filters: { gifts: ["Star Notepad"], models: [], backdrops: ["Indigo Dye"], patterns: [], price_min: null, price_max: 50, monochrome: true, nice_number: false },
    quota: { owner: false, free: true, planKey: null, planTitle: "Бесплатный", until: null, forever: false, limit: 30, unlimited: false, used: 12, remaining: 18, locked: false, lockedUntil: null, resetAt: new Date(Date.now() + 14 * 3600e3).toISOString(), missed: 0 },
    plans: [
      { key: "d15", group: "day", stars: 15, days: 1, limit: 50 }, { key: "w25", group: "week", stars: 25, days: 7, limit: 50 },
      { key: "w50", group: "week", stars: 50, days: 7, limit: 125 }, { key: "w150", group: "week", stars: 150, days: 7, limit: null },
      { key: "m100", group: "month", stars: 100, days: 30, limit: 75 }, { key: "m250", group: "month", stars: 250, days: 30, limit: 175 },
      { key: "m500", group: "month", stars: 500, days: 30, limit: null }, { key: "f750", group: "forever", stars: 750, days: null, limit: null },
    ],
  },
  id: 3,
};
const DEMO_CAT = {
  gifts: [{"name":"Astral Shard","title":"Astral Shard"},{"name":"B-Day Candle","title":"B-Day Candle"},{"name":"Berry Box","title":"Berry Box"},{"name":"Big Year","title":"Big Year"},{"name":"Bonded Ring","title":"Bonded Ring"},{"name":"Bow Tie","title":"Bow Tie"},{"name":"Bunny Muffin","title":"Bunny Muffin"},{"name":"Candy Cane","title":"Candy Cane"},{"name":"Cookie Heart","title":"Cookie Heart"},{"name":"Crystal Ball","title":"Crystal Ball"},{"name":"Cupid Charm","title":"Cupid Charm"},{"name":"Desk Calendar","title":"Desk Calendar"},{"name":"Diamond Ring","title":"Diamond Ring"},{"name":"Durov's Cap","title":"Durov's Cap"},{"name":"Easter Egg","title":"Easter Egg"},{"name":"Electric Skull","title":"Electric Skull"},{"name":"Eternal Candle","title":"Eternal Candle"},{"name":"Eternal Rose","title":"Eternal Rose"},{"name":"Evil Eye","title":"Evil Eye"},{"name":"Flying Broom","title":"Flying Broom"},{"name":"Gem Signet","title":"Gem Signet"},{"name":"Genie Lamp","title":"Genie Lamp"},{"name":"Ginger Cookie","title":"Ginger Cookie"},{"name":"Hanging Star","title":"Hanging Star"},{"name":"Heart Locket","title":"Heart Locket"},{"name":"Heroic Helmet","title":"Heroic Helmet"},{"name":"Hex Pot","title":"Hex Pot"},{"name":"Hoarse Ho","title":"Hoarse Ho…"},{"name":"Holiday Drink","title":"Holiday Drink"},{"name":"Homemade Cake","title":"Homemade Cake"},{"name":"Hypno Lollipop","title":"Hypno Lollipop"},{"name":"Ion Gem","title":"Ion Gem"},{"name":"Jack-in-the-Box","title":"Jack-in-the-Box"},{"name":"Jelly Bunny","title":"Jelly Bunny"},{"name":"Jester Hat","title":"Jester Hat"},{"name":"Jingle Bells","title":"Jingle Bells"},{"name":"Joyful Bundle","title":"Joyful Bundle"},{"name":"Kissed Frog","title":"Kissed Frog"},{"name":"Light Sword","title":"Light Sword"},{"name":"Lol Pop","title":"Lol Pop"},{"name":"Loot Bag","title":"Loot Bag"},{"name":"Love Candle","title":"Love Candle"},{"name":"Love Potion","title":"Love Potion"},{"name":"Low Rider","title":"Low Rider"},{"name":"Lunar Snake","title":"Lunar Snake"},{"name":"Lush Bouquet","title":"Lush Bouquet"},{"name":"Mad Pumpkin","title":"Mad Pumpkin"},{"name":"Magic Potion","title":"Magic Potion"},{"name":"Mini Oscar","title":"Mini Oscar"},{"name":"Myth Mask","title":"Myth Mask"},{"name":"Neko Helmet","title":"Neko Helmet"},{"name":"Party Sparkler","title":"Party Sparkler"},{"name":"Perfume Bottle","title":"Perfume Bottle"},{"name":"Pet Snake","title":"Pet Snake"},{"name":"Plush Pepe","title":"Plush Pepe"},{"name":"Precious Peach","title":"Precious Peach"},{"name":"Record Player","title":"Record Player"},{"name":"Resistance","title":"Resistance …"},{"name":"Restless Jar","title":"Restless Jar"},{"name":"Sakura Flower","title":"Sakura Flower"},{"name":"Santa Hat","title":"Santa Hat"},{"name":"Scared Cat","title":"Scared Cat"},{"name":"Sharp Tongue","title":"Sharp Tongue"},{"name":"Signet Ring","title":"Signet Ring"},{"name":"Skull Flower","title":"Skull Flower"},{"name":"Sleigh Bell","title":"Sleigh Bell"},{"name":"Snake Box","title":"Snake Box"},{"name":"Snoop Cigar","title":"Snoop Cigar"},{"name":"Snoop Dogg","title":"Snoop Dogg"},{"name":"Snow Globe","title":"Snow Globe"},{"name":"Snow Mittens","title":"Snow Mittens"},{"name":"Spiced Wine","title":"Spiced Wine"},{"name":"Spy Agaric","title":"Spy Agaric"},{"name":"Star Notepad","title":"Star Notepad"},{"name":"Swag Bag","title":"Swag Bag"},{"name":"Swiss Watch","title":"Swiss Watch"},{"name":"Tama Gadget","title":"Tama Gadget"},{"name":"Top Hat","title":"Top Hat"},{"name":"Toy Bear","title":"Toy Bear"},{"name":"Trapped Heart","title":"Trapped Heart"},{"name":"Valentine","title":"Valentine …"},{"name":"Vintage Cigar","title":"Vintage Cigar"},{"name":"Voodoo Doll","title":"Voodoo Doll"},{"name":"Westside Sign","title":"Westside Sign"},{"name":"Whip Cupcake","title":"Whip Cupcake"},{"name":"Winter Wreath","title":"Winter Wreath"},{"name":"Witch Hat","title":"Witch Hat"},{"name":"Xmas Stocking","title":"Xmas Stocking"}],
  models: ["Indigo Star", "Classic", "Albino", "Frost", "Neon"],
  backdrops: [{"name":"Amber","title":"Amber","hint":"1%"},{"name":"Aquamarine","title":"Aquamarine","hint":"1.2%"},{"name":"Azure Blue","title":"Azure Blue","hint":"1.5%"},{"name":"Battleship Grey","title":"Battleship Grey","hint":"1%"},{"name":"Black","title":"Black","hint":"2%"},{"name":"Burgundy","title":"Burgundy","hint":"2%"},{"name":"Burnt Sienna","title":"Burnt Sienna","hint":"1.5%"},{"name":"Camo Green","title":"Camo Green","hint":"1.2%"},{"name":"Cappuccino","title":"Cappuccino","hint":"2%"},{"name":"Caramel","title":"Caramel","hint":"1.5%"},{"name":"Carmine","title":"Carmine","hint":"1.5%"},{"name":"Carrot Juice","title":"Carrot Juice","hint":"2%"},{"name":"Celtic Blue","title":"Celtic Blue","hint":"1%"},{"name":"Chestnut","title":"Chestnut","hint":"2%"},{"name":"Chocolate","title":"Chocolate","hint":"1.5%"},{"name":"Cobalt Blue","title":"Cobalt Blue","hint":"2%"},{"name":"Copper","title":"Copper","hint":"2%"},{"name":"Coral Red","title":"Coral Red","hint":"1.5%"},{"name":"Cyberpunk","title":"Cyberpunk","hint":"1.5%"},{"name":"Dark Green","title":"Dark Green","hint":"1.5%"},{"name":"Dark Lilac","title":"Dark Lilac","hint":"2%"},{"name":"Deep Cyan","title":"Deep Cyan","hint":"1.2%"},{"name":"Desert Sand","title":"Desert Sand","hint":"2%"},{"name":"Electric Indigo","title":"Electric Indigo","hint":"1.5%"},{"name":"Electric Purple","title":"Electric Purple","hint":"1%"},{"name":"Emerald","title":"Emerald","hint":"2%"},{"name":"English Violet","title":"English Violet","hint":"1%"},{"name":"Fandango","title":"Fandango","hint":"1%"},{"name":"Feldgrau","title":"Feldgrau","hint":"1%"},{"name":"Fire Engine","title":"Fire Engine","hint":"1.2%"},{"name":"French Blue","title":"French Blue","hint":"1.2%"},{"name":"French Violet","title":"French Violet","hint":"1.2%"},{"name":"Grape","title":"Grape","hint":"1.5%"},{"name":"Gunmetal","title":"Gunmetal","hint":"1%"},{"name":"Gunship Green","title":"Gunship Green","hint":"1.2%"},{"name":"Hunter Green","title":"Hunter Green","hint":"1%"},{"name":"Indigo Dye","title":"Indigo Dye","hint":"2%"},{"name":"Ivory White","title":"Ivory White","hint":"1.5%"},{"name":"Jade Green","title":"Jade Green","hint":"1.5%"},{"name":"Khaki Green","title":"Khaki Green","hint":"2%"},{"name":"Lavender","title":"Lavender","hint":"2%"},{"name":"Lemongrass","title":"Lemongrass","hint":"2%"},{"name":"Light Olive","title":"Light Olive","hint":"1.5%"},{"name":"Malachite","title":"Malachite","hint":"1%"},{"name":"Marine Blue","title":"Marine Blue","hint":"1.2%"},{"name":"Mexican Pink","title":"Mexican Pink","hint":"1%"},{"name":"Midnight Blue","title":"Midnight Blue","hint":"1.5%"},{"name":"Mint Green","title":"Mint Green","hint":"1.2%"},{"name":"Moonstone","title":"Moonstone","hint":"2%"},{"name":"Mustard","title":"Mustard","hint":"1.5%"},{"name":"Mystic Pearl","title":"Mystic Pearl","hint":"2%"},{"name":"Navy Blue","title":"Navy Blue","hint":"1.2%"},{"name":"Neon Blue","title":"Neon Blue","hint":"2%"},{"name":"Old Gold","title":"Old Gold","hint":"1.2%"},{"name":"Onyx Black","title":"Onyx Black","hint":"1.5%"},{"name":"Orange","title":"Orange","hint":"1.5%"},{"name":"Pacific Cyan","title":"Pacific Cyan","hint":"2%"},{"name":"Pacific Green","title":"Pacific Green","hint":"1.2%"},{"name":"Persimmon","title":"Persimmon","hint":"2%"},{"name":"Pine Green","title":"Pine Green","hint":"1.5%"},{"name":"Pistachio","title":"Pistachio","hint":"1.5%"},{"name":"Platinum","title":"Platinum","hint":"1%"},{"name":"Pure Gold","title":"Pure Gold","hint":"2%"},{"name":"Purple","title":"Purple","hint":"2%"},{"name":"Ranger Green","title":"Ranger Green","hint":"1.5%"},{"name":"Raspberry","title":"Raspberry","hint":"2%"},{"name":"Rifle Green","title":"Rifle Green","hint":"1.2%"},{"name":"Roman Silver","title":"Roman Silver","hint":"1.5%"},{"name":"Rosewood","title":"Rosewood","hint":"1.5%"},{"name":"Sapphire","title":"Sapphire","hint":"1.5%"},{"name":"Satin Gold","title":"Satin Gold","hint":"1.5%"},{"name":"Seal Brown","title":"Seal Brown","hint":"1.2%"},{"name":"Shamrock Green","title":"Shamrock Green","hint":"1%"},{"name":"Silver Blue","title":"Silver Blue","hint":"1%"},{"name":"Sky Blue","title":"Sky Blue","hint":"1%"},{"name":"Steel Grey","title":"Steel Grey","hint":"1.5%"},{"name":"Strawberry","title":"Strawberry","hint":"1%"},{"name":"Tactical Pine","title":"Tactical Pine","hint":"1.2%"},{"name":"Tomato","title":"Tomato","hint":"1.2%"},{"name":"Turquoise","title":"Turquoise","hint":"1.5%"}],
  patterns: ["Palette", "Clover", "Moon", "Snow"],
};
function demoApi(action, p) {
  return sleep(220).then(() => {
    const d = demoState;
    if (action === "me") return JSON.parse(JSON.stringify(d.me));
    if (action === "feed") {
      const all = DEMO_ITEMS.map((x, i) => ({ ...x, id: i + 1, buy: "https://t.me/mrkt/app?startapp=aad4f918b60242f29f637dd406120925", nft: "https://t.me/nft/StarNotepad-33373" }));
      if (!p.after) return { items: all.reverse() };
      if (d.id <= 6 && Math.random() < 0.35) { const x = DEMO_ITEMS[d.id % 3]; return { items: [{ ...x, id: d.id++, buy: "https://t.me/mrkt/app?startapp=aad4f918b60242f29f637dd406120925", nft: "https://t.me/nft/PlushPepe-1" }] }; }
      return { items: [] };
    }
    if (action === "catalog") return { items: (DEMO_CAT[p.field] || []).map((n) => (typeof n === "string" ? { name: n, title: n } : n)) };
    if (action === "setFilter") { Object.assign(d.me.filters, p.patch); return { ok: true }; }
    if (action === "toggle") { d.me.active = !!p.active; return { ok: true }; }
    throw new Error("Демо-режим");
  });
}

// ---------- старт ----------
const T0 = performance.now();
function splashStars() {
  const box = $(".sp-stars"); if (!box) return;
  for (let i = 0; i < 26; i++) {
    const s = document.createElement("span");
    s.style.left = Math.random() * 100 + "%"; s.style.top = Math.random() * 100 + "%";
    s.style.animationDelay = (Math.random() * 3).toFixed(2) + "s";
    box.appendChild(s);
  }
}
const SPLASH_TEXT = ["Надеваю очки…", "Проверяю маркет…", "Ищу подарки…", "Почти готово!"];
const SPLASH_TEXT_W = ["Стряхиваю снег с очков…", "Проверяю маркет…", "Ищу подарки под ёлкой…", "Почти готово! ❄️"];
let spTimer;
function splashTexts() {
  let n = 0; const el = $("#spSub");
  const L = winter ? SPLASH_TEXT_W : SPLASH_TEXT;
  el.textContent = L[0];
  spTimer = setInterval(() => {
    n = Math.min(n + 1, L.length - 1);
    el.textContent = L[n]; el.classList.remove("swap"); void el.offsetWidth; el.classList.add("swap");
  }, 900);
}
async function hideSplash() {
  const wait = 1800 - (performance.now() - T0);   // минимум ~1.8 с, чтобы анимация успела проиграться
  if (wait > 0) await sleep(wait);
  clearInterval(spTimer);
  const bar = $("#spBar"); bar && bar.classList.add("done");
  await sleep(380);
  const sp = $("#splash");
  sp.classList.add("hide");
  setTimeout(() => sp.remove(), 900);
}

async function init() {
  snowInit(); splashStars(); splashTexts();
  try { tg && tg.ready(); tg && tg.expand(); tg && tg.setHeaderColor && tg.setHeaderColor("#050d24"); tg && tg.setBackgroundColor && tg.setBackgroundColor("#050d24"); } catch (e) {}
  stars();
  $("#view").innerHTML = `<div class="sk"></div><div class="sk"></div>`;
  try {
    S.me = await api("me");
    const f = await api("feed", {});
    S.feed = f.items;
    S.lastId = f.items.reduce((m, x) => Math.max(m, x.id), 0);
  } catch (e) {
    $("#view").innerHTML = `<div class="card empty"><div class="big">🙀</div><h3>Не удалось загрузить</h3>
      <p>${esc(e.message || "Проверь соединение")}</p><button class="btn" onclick="location.reload()">Повторить</button></div>`;
    hideSplash();
    return;
  }
  paintStatus();
  go("feed");
  hideSplash();
  if (DEMO) toast("Демо-режим: данные ненастоящие");
  setInterval(pollFeed, 8000);
  setInterval(tickTimers, 1000);
}
init();
})();
