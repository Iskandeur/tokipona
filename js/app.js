/* toki pona pi jan lili : le moteur du site. Zéro dépendance, tout reste dans le navigateur. */
(function () {
  "use strict";
  const TP = window.TP, I18N = window.I18N;
  const LANGS = Object.keys(I18N);
  const KEY = "tp-kids-v1";
  const $ = (s, r) => (r || document).querySelector(s);
  const app = $("#app");

  /* ---------- état ---------- */
  const def = { name: "", lang: "", sound: true, xp: 0, done: {}, boss: {}, srs: {}, streak: { d: "", n: 0 }, unlock: false, egg: false, vid: "", acct: null, last: "" };
  const MAIL = /[@＠]/; // un prénom n'est pas une adresse : on ne la garde ni ne l'envoie
  let S = Object.assign({}, def);
  try { S = Object.assign({}, def, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { /* stockage fermé : on joue sans mémoire */ }
  if (S.acct && S.name) S.last = S.name; // cet appareil a eu un compte : on proposera de le retrouver
  if (!S.vid) S.vid = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* idem */ } pushSoon(); };

  /* ---------- comptes et suivi (serveur du site : prénom, code, progression ; rien d'autre) ---------- */
  const API = /^(localhost|127\.)/.test(location.hostname) ? (window.TP_API || "") : "https://tokipona-api.alexandre-pinoteau.fr";
  const CODE_WORDS = ["soweli", "waso", "kala", "akesi", "pipi", "kili", "pan", "telo", "suno", "mun", "kasi", "kiwen", "nena", "tomo", "ilo", "lipu", "len", "poki", "supa", "luka", "noka", "uta", "kute", "oko", "linja", "palisa", "sike", "seli", "lete", "kon", "ma", "mani", "moku", "musi", "sitelen", "kijetesantakalu"];
  async function api(path, body) {
    if (!API) throw new Error("hors ligne");
    const r = await fetch(API + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true });
    if (r.status === 204) return {};
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || "http"), { status: r.status });
    return j;
  }
  const track = (type, d) => { api("/api/event", { vid: S.vid, token: S.acct ? S.acct.token : undefined, type, d, lang: S.lang || (navigator.language || "").slice(0, 2) }).catch(() => {}); };
  const progress = () => ({ xp: S.xp, done: S.done, boss: S.boss, srs: S.srs, streak: S.streak, egg: S.egg });
  let syncT = 0;
  function pushNow() { clearTimeout(syncT); if (!S.acct) return Promise.resolve(); return api("/api/save", { token: S.acct.token, state: progress(), lang: S.lang }).catch(() => {}); }
  function pushSoon() { if (!S || !S.acct) return; clearTimeout(syncT); syncT = setTimeout(pushNow, 2500); }
  function mergeIn(r) { // on garde le meilleur des deux côtés : rien ne se perd entre deux appareils
    if (!r) return;
    for (const k in r.done || {}) S.done[k] = Math.max(S.done[k] || 0, r.done[k]);
    for (const k in r.boss || {}) if (r.boss[k]) S.boss[k] = true;
    for (const k in r.srs || {}) if (!S.srs[k] || (r.srs[k].t || 0) > (S.srs[k].t || 0)) S.srs[k] = r.srs[k];
    S.xp = Math.max(S.xp, r.xp || 0); S.egg = S.egg || !!r.egg;
    if (r.streak && r.streak.d && (r.streak.d > S.streak.d || (r.streak.d === S.streak.d && r.streak.n > S.streak.n))) S.streak = r.streak;
  }

  function pickLang() {
    const q = new URLSearchParams(location.search).get("lang");
    if (q && I18N[q]) { S.lang = q; save(); }
    if (S.lang && I18N[S.lang]) return S.lang;
    for (const l of navigator.languages || [navigator.language || "en"]) {
      const c = String(l).toLowerCase().slice(0, 2);
      if (I18N[c]) return c;
    }
    return "en";
  }
  let L = I18N[pickLang()] || I18N[LANGS[0]];
  const FB = I18N.en || L;
  const t = (k, v) => { let s = L.ui[k] || FB.ui[k] || k; if (v) for (const x in v) s = s.split("{" + x + "}").join(v[x]); return s; };
  const gloss = (w) => L.w[w] || FB.w[w] || w;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const sp = (tp) => `<span class="sp" aria-hidden="true">${esc(tp.replace(/[.,!?…]/g, "").split(/\s+/).filter((w) => TP.emoji[w]).join(" "))}</span>`;
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const sample = (a, n) => shuffle(a).slice(0, n);
  const norm = (s) => s.toLowerCase().replace(/[.,!?]/g, "").trim().split(/\s+/);

  const ALL = Object.keys(TP.emoji);
  const TAUGHT = [].concat(...TP.lessons.map((l) => l.w));
  const lessonOf = {}; TP.lessons.forEach((l, i) => l.w.forEach((w) => { lessonOf[w] = i; }));
  const worldOf = (li) => TP.worlds.findIndex((w) => w.lessons.includes(li));

  /* ---------- son ---------- */
  let actx;
  function beep(freqs, dur, type) {
    if (!S.sound) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      freqs.forEach((f, i) => {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = type || "sine"; o.frequency.value = f;
        const t0 = actx.currentTime + i * dur;
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.18, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.connect(g); g.connect(actx.destination); o.start(t0); o.stop(t0 + dur + 0.02);
      });
    } catch (e) { /* pas de son, pas grave */ }
  }
  // Effets sonores : de vrais sons (dossier sfx/), chargés au premier geste ; tant qu'ils manquent, un bip les remplace.
  const SFX = { tap: [0.45, () => beep([520], 0.05)], ok: [0.7, () => beep([660, 880], 0.11)], ko: [0.6, () => beep([220, 165], 0.16, "square")], win: [0.8, () => beep([523, 659, 784, 1047], 0.13)],
    hit: [0.7, () => beep([180, 90], 0.09, "sawtooth")], boss: [0.75, () => beep([147, 110], 0.2, "sawtooth")], star: [0.6, () => beep([880, 1175], 0.09)], lose: [0.65, () => beep([330, 262, 196], 0.16)] };
  const bufs = {}; let sfxAsked = false;
  function loadSfx() {
    if (sfxAsked) return; sfxAsked = true;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      Object.keys(SFX).forEach((k) => fetch(`sfx/${k}.mp3`).then((r) => r.arrayBuffer()).then((a) => new Promise((ok, ko) => actx.decodeAudioData(a, ok, ko))).then((b) => { bufs[k] = b; }).catch(() => {}));
    } catch (e) { /* pas de son, pas grave */ }
  }
  window.addEventListener("pointerdown", loadSfx, { once: true }); window.addEventListener("keydown", loadSfx, { once: true });
  function play(k) {
    if (!S.sound) return;
    const [vol, repli] = SFX[k];
    try {
      if (!bufs[k]) return repli();
      if (actx.state === "suspended") actx.resume();
      const src = actx.createBufferSource(), g = actx.createGain();
      src.buffer = bufs[k]; g.gain.value = vol; src.connect(g); g.connect(actx.destination); src.start();
    } catch (e) { /* pas de son, pas grave */ }
  }
  const sfx = {}; Object.keys(SFX).forEach((k) => { sfx[k] = () => play(k); });

  // Le toki pona n'a pas de voix de synthèse. Ses syllabes (consonne + voyelle, n final) sont exactement celles des kana :
  // une voix japonaise le prononce donc presque parfaitement. Sinon, une voix espagnole ou italienne avec une réécriture.
  const KANA = { a: "ア", e: "エ", i: "イ", o: "オ", u: "ウ", ka: "カ", ke: "ケ", ki: "キ", ko: "コ", ku: "ク", sa: "サ", se: "セ", si: "スィ", so: "ソ", su: "ス", ta: "タ", te: "テ", to: "ト", tu: "トゥ", na: "ナ", ne: "ネ", ni: "ニ", no: "ノ", nu: "ヌ", pa: "パ", pe: "ペ", pi: "ピ", po: "ポ", pu: "プ", ma: "マ", me: "メ", mi: "ミ", mo: "モ", mu: "ム", ja: "ヤ", je: "イェ", jo: "ヨ", ju: "ユ", la: "ラ", le: "レ", li: "リ", lo: "ロ", lu: "ル", wa: "ワ", we: "ウェ", wi: "ウィ" };
  function toKana(w) {
    let out = "", m; const re = /([ptkmnsljw]?)([aeiou])(n(?![aeiou]))?/g;
    while ((m = re.exec(w))) out += (KANA[m[1] + m[2]] || "") + (m[3] ? "ン" : "");
    return w === "n" ? "ン" : out;
  }
  let voices = [];
  const loadVoices = () => { try { voices = speechSynthesis.getVoices(); } catch (e) { voices = []; } };
  if ("speechSynthesis" in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
  function speakTts(tp) {
    if (!S.sound || !("speechSynthesis" in window)) return;
    const words = norm(tp);
    const find = (p) => voices.find((v) => v.lang && v.lang.toLowerCase().startsWith(p));
    let v, text;
    if ((v = find("ja"))) text = words.map(toKana).join("、");
    else if ((v = find("es"))) text = words.join(" ").replace(/j/g, "y").replace(/w/g, "u").replace(/k/g, "c").replace(/ce/g, "que").replace(/ci/g, "qui");
    else if ((v = find("it"))) text = words.join(" ").replace(/j/g, "i").replace(/w/g, "u");
    else return;
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.rate = 0.8; speechSynthesis.speak(u); } catch (e) { /* muet */ }
  }
  // Voix : les mots enregistrés par jan Lakuse (audio/<mot>.mp3, CC BY 4.0), joués l'un après l'autre.
  // S'il en manque un (hors ligne, mot sans enregistrement), repli sur la voix de synthèse du navigateur.
  const wbufs = {}; let sayId = 0, saySrc = null;
  function wordBuf(w) {
    if (!wbufs[w]) wbufs[w] = fetch(`audio/${w}.mp3`).then((r) => { if (!r.ok) throw new Error("absent"); return r.arrayBuffer(); }).then((a) => new Promise((ok, ko) => actx.decodeAudioData(a, ok, ko)));
    wbufs[w].catch(() => { delete wbufs[w]; });
    return wbufs[w];
  }
  function stopSay() { sayId++; try { if (saySrc) saySrc.stop(); } catch (e) { /* rien */ } saySrc = null; try { speechSynthesis.cancel(); } catch (e) { /* rien */ } }
  async function speak(tp) {
    if (!S.sound) return;
    stopSay(); const id = sayId, words = norm(tp);
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === "suspended") actx.resume();
      const list = await Promise.all(words.map(wordBuf));
      for (const b of list) {
        if (id !== sayId) return;
        await new Promise((ok) => { const src = actx.createBufferSource(); src.buffer = b; src.connect(actx.destination); src.onended = ok; saySrc = src; src.start(); });
      }
    } catch (e) { if (id === sayId) speakTts(tp); }
  }
  const canSpeak = () => true;

  /* ---------- progression ---------- */
  const DAY = 86400000, GAP = [0, 0, 1, 2, 4, 8, 16];
  const today = () => new Date().toISOString().slice(0, 10);
  function mark(word, ok) {
    const r = S.srs[word] || { b: 0, t: 0 };
    r.b = ok ? Math.min(6, r.b + 1) : 1; r.t = Date.now() + GAP[r.b] * DAY; S.srs[word] = r;
  }
  function touchStreak() {
    const d = today(); if (S.streak.d === d) return;
    const y = new Date(Date.now() - DAY).toISOString().slice(0, 10);
    S.streak = { d, n: S.streak.d === y ? S.streak.n + 1 : 1 };
  }
  const learned = () => TAUGHT.filter((w) => S.done[lessonOf[w]] !== undefined);
  const stars = () => Object.values(S.done).reduce((a, b) => a + b, 0);
  const lessonOpen = (i) => S.unlock || i === 0 || S.done[i - 1] !== undefined;
  const bossOpen = (wi) => S.unlock || TP.worlds[wi].lessons.every((i) => S.done[i] !== undefined);
  const nextLesson = () => { for (let i = 0; i < TP.lessons.length; i++) if (S.done[i] === undefined) return i; return -1; };
  const level = () => 1 + Math.floor(S.xp / 100);

  /* ---------- petits blocs d'interface ---------- */
  const PRAISE = ["pona a!", "wawa!", "sona pona!", "epiku!", "pona mute!", "a a a! pona!"];
  const praise = () => PRAISE[Math.floor(Math.random() * PRAISE.length)];
  const sndBtn = (tp) => canSpeak() ? `<button class="snd" data-say="${esc(tp)}" aria-label="${esc(t("listen"))}">🔊</button>` : "";
  function wordCard(w, big) {
    const kj = w === "kijetesantakalu";
    return `<div class="wcard ${big ? "big" : ""} ${kj ? "kije" : ""}">
      <div class="wglyph">${sp(w)}</div><div class="wemoji">${TP.emoji[w]}</div>
      <div class="wword">${w} ${sndBtn(w)}</div><div class="wgloss">${esc(gloss(w))}</div>${(TP.ku || []).includes(w) ? `<div class="wku">📗 ${esc(t("kuWord"))}</div>` : ""}${kj ? `<div class="wsyl">ki · je · te · san · ta · ka · lu</div><div class="wtag">🦝 ${esc(t("kijeTag"))}</div>` : ""}</div>`;
  }
  function confetti(emojis) {
    const box = document.createElement("div"); box.className = "confetti";
    const set = emojis || ["🎉", "⭐", "✨", "🎈", "💛"];
    for (let i = 0; i < 36; i++) {
      const e = document.createElement("span"); e.textContent = set[i % set.length];
      e.style.left = Math.random() * 100 + "%"; e.style.animationDelay = Math.random() * 0.8 + "s"; e.style.fontSize = 18 + Math.random() * 22 + "px";
      box.appendChild(e);
    }
    document.body.appendChild(box); setTimeout(() => box.remove(), 3600);
  }
  function nav(active) {
    const items = [["", "🗺️", "navMap"], ["review", "🔁", "navReview"], ["dict", "📖", "navDict"], ["secret", "🤫", "navSecret"], ["settings", "⚙️", "navSettings"]];
    return `<nav class="tabs">${items.map(([h, e, k]) => `<a href="#/${h}" class="${active === h ? "on" : ""}"><span>${e}</span>${esc(t(k))}</a>`).join("")}</nav>`;
  }

  /* ---------- carte ---------- */
  /* ---------- biomes : un paysage dessiné par monde ---------- */
  const WAVES = (y, c) => `<path d="M0 ${y} q25 -10 50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0 V160 H0Z" fill="${c}"/>`;
  const BIOME = {
    open: { sky: ["#7cc8ff", "#dff4ff"], ground: ["#6fcf62", "#57b54d"], deco: ["🌼", "🦋", "🌷", "🐝", "🍄"],
      art: `<circle cx="320" cy="42" r="26" fill="#ffe27a"/><g fill="#fff" opacity=".92"><ellipse cx="90" cy="40" rx="34" ry="12"/><ellipse cx="112" cy="32" rx="22" ry="11"/><ellipse cx="230" cy="58" rx="26" ry="9"/></g><path d="M0 120 Q100 60 210 112 T400 96 V160 H0Z" fill="#8fdc7a"/><path d="M0 138 Q120 96 240 132 T400 122 V160 H0Z" fill="#6fcf62"/><g fill="#fff"><circle cx="60" cy="140" r="3"/><circle cx="150" cy="126" r="3"/><circle cx="330" cy="138" r="3"/></g><g fill="#ff8fb1"><circle cx="100" cy="134" r="3"/><circle cx="250" cy="142" r="3"/><circle cx="370" cy="130" r="3"/></g>` },
    jan: { sky: ["#ffc46b", "#ffe9c2"], ground: ["#e6a44a", "#d28a2f"], deco: ["🌵", "🐪", "🏺", "🦎", "🌞"],
      art: `<circle cx="80" cy="50" r="30" fill="#fff3b0"/><path d="M0 118 Q90 70 190 110 T400 92 V160 H0Z" fill="#f2bd6b"/><g fill="#c9793a"><rect x="250" y="84" width="34" height="30" rx="3"/><rect x="290" y="72" width="28" height="42" rx="3"/><rect x="324" y="90" width="26" height="24" rx="3"/></g><g fill="#5a2f1a"><rect x="262" y="98" width="9" height="16" rx="2"/><rect x="299" y="82" width="8" height="8" rx="1"/><rect x="332" y="98" width="8" height="8" rx="1"/></g><g fill="#4d9f5c"><rect x="140" y="80" width="10" height="40" rx="5"/><rect x="126" y="90" width="8" height="18" rx="4"/><rect x="126" y="102" width="18" height="7" rx="3.5"/><rect x="156" y="86" width="8" height="16" rx="4"/><rect x="146" y="96" width="18" height="7" rx="3.5"/></g><path d="M0 140 Q130 104 260 134 T400 124 V160 H0Z" fill="#e6a44a"/>` },
    kasi: { sky: ["#9fe3b6", "#eafff0"], ground: ["#1f8a4f", "#166a3c"], deco: ["🌴", "🦜", "🌺", "🐒", "🍃"],
      art: `<circle cx="330" cy="36" r="20" fill="#fff6a8" opacity=".85"/><g fill="#3fae6a"><circle cx="40" cy="96" r="44"/><circle cx="120" cy="84" r="50"/><circle cx="210" cy="98" r="46"/><circle cx="300" cy="82" r="52"/><circle cx="380" cy="100" r="44"/></g><g fill="#7a4a2a"><rect x="112" y="100" width="12" height="60"/><rect x="292" y="100" width="12" height="60"/></g><path d="M60 0 Q72 40 56 72 M200 0 Q188 30 204 58 M350 0 Q338 36 352 62" stroke="#1f8a4f" stroke-width="4" fill="none" stroke-linecap="round"/><g fill="#1f8a4f"><circle cx="0" cy="142" r="40"/><circle cx="80" cy="152" r="38"/><circle cx="170" cy="146" r="42"/><circle cx="260" cy="154" r="40"/><circle cx="350" cy="144" r="44"/></g><g fill="#ff7aa8"><circle cx="150" cy="118" r="4"/><circle cx="330" cy="112" r="4"/><circle cx="52" cy="112" r="4"/></g>` },
    tawa: { sky: ["#6fc3ff", "#d9f2ff"], ground: ["#2b83d6", "#1c62b0"], deco: ["🐠", "🐚", "🐬", "⚓", "🦀"],
      art: `<circle cx="60" cy="40" r="22" fill="#fff3b0"/><g fill="#fff" opacity=".92"><ellipse cx="200" cy="36" rx="30" ry="10"/><ellipse cx="222" cy="28" rx="20" ry="10"/></g><path d="M240 114 Q290 74 344 114Z" fill="#f2d38a"/><rect x="293" y="58" width="6" height="42" rx="3" fill="#7a4a2a"/><g fill="#2fae63"><ellipse cx="280" cy="60" rx="20" ry="7" transform="rotate(-20 280 60)"/><ellipse cx="312" cy="60" rx="20" ry="7" transform="rotate(20 312 60)"/><ellipse cx="296" cy="52" rx="7" ry="15"/></g><path d="M108 106 h46 l-9 12 h-28z" fill="#c9553a"/><path d="M131 68 v34 h-22z" fill="#fff"/><path d="M135 76 v26 h16z" fill="#ffe27a"/>${WAVES(114, "#3fa0ee")}${WAVES(134, "#2b83d6")}` },
    sona: { sky: ["#1d1548", "#6a4fc4"], ground: ["#33276f", "#201850"], deco: ["⭐", "🔮", "❄️", "🦉", "✨"],
      art: `<g fill="#fff"><circle cx="30" cy="20" r="1.6"/><circle cx="80" cy="46" r="1.2"/><circle cx="130" cy="16" r="1.8"/><circle cx="180" cy="34" r="1.2"/><circle cx="250" cy="18" r="1.6"/><circle cx="290" cy="60" r="1.2"/><circle cx="370" cy="24" r="1.8"/><circle cx="350" cy="70" r="1.2"/><circle cx="50" cy="74" r="1.4"/></g><circle cx="322" cy="40" r="26" fill="#fff6c9" opacity=".25"/><circle cx="322" cy="40" r="17" fill="#fff6c9"/><path d="M0 160 L70 70 L130 130 L200 48 L280 136 L340 84 L400 140 V160Z" fill="#4b3a9a"/><path d="M200 48 l-17 22 l9 -5 l8 8 l8 -8 l11 8z" fill="#fff"/><path d="M70 70 l-13 17 l7 -4 l6 6 l6 -6 l9 6z" fill="#fff"/><path d="M340 84 l-11 13 l6 -3 l5 5 l5 -5 l7 4z" fill="#fff"/><path d="M0 160 L60 122 L140 152 L230 114 L320 152 L400 120 V160Z" fill="#33276f"/><g fill="#7ff0ff"><path d="M118 152 l6 -24 l6 24z"/><path d="M300 154 l5 -19 l5 19z"/><path d="M40 150 l4 -14 l4 14z"/></g>` },
    namako: { sky: ["#2a0a1c", "#ff7a45"], ground: ["#35121a", "#1d090e"], deco: ["🔥", "💎", "🦎", "☄️", "🌶️"],
      art: `<ellipse cx="200" cy="58" rx="60" ry="18" fill="#ffd166" opacity=".45"/><g fill="#5a3340" opacity=".8"><circle cx="196" cy="34" r="14"/><circle cx="216" cy="20" r="12"/><circle cx="190" cy="10" r="9"/></g><path d="M80 160 L170 60 H230 L320 160Z" fill="#4a1f24"/><path d="M170 60 H230 L223 76 Q213 98 207 80 Q200 112 192 82 Q186 94 178 74Z" fill="#ffb02e"/><g fill="#ffb02e"><circle cx="150" cy="40" r="2.5"/><circle cx="250" cy="32" r="2"/><circle cx="236" cy="50" r="2.5"/><circle cx="166" cy="22" r="2"/></g><path d="M0 140 Q100 120 200 140 T400 132 V160 H0Z" fill="#35121a"/><path d="M0 150 Q100 140 200 152 T400 146 V160 H0Z" fill="#ff5a2e"/><path d="M0 156 Q200 148 400 156 V160 H0Z" fill="#35121a"/>` }
  };
  const sceneSvg = (id) => { const B = BIOME[id]; return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 160" preserveAspectRatio="xMidYMax slice"><defs><linearGradient id="k${id}" x2="0" y2="1"><stop offset="0" stop-color="${B.sky[0]}"/><stop offset="1" stop-color="${B.sky[1]}"/></linearGradient></defs><rect width="400" height="160" fill="url(#k${id})"/>${B.art}</svg>`; };
  const artUrl = (id) => new URL(`img/biome-${id}.jpg`, document.baseURI).href;
  function setBiome(id) {
    if (id) { document.body.dataset.b = id; document.body.style.setProperty("--scene", TP.art ? `url("${artUrl(id)}")` : `url("data:image/svg+xml,${encodeURIComponent(sceneSvg(id))}")`); }
    else { delete document.body.dataset.b; document.body.style.removeProperty("--scene"); }
  }

  /* ---------- appli installable ---------- */
  let installEvt = null;
  const standalone = () => (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvt = e; const b = $("#inst"); if (b) b.hidden = false; });
  window.addEventListener("appinstalled", () => { installEvt = null; track("install"); const b = $("#inst"); if (b) b.hidden = true; });
  function install() {
    if (installEvt) { installEvt.prompt(); installEvt = null; return; }
    const d = modal(`<div class="mascot">📲</div><h2>${esc(t("installTitle"))}</h2><p>${esc(t("installHow"))}</p><p class="hint">${esc(t("offline"))}</p><button class="btn go" id="ok">${esc(t("close"))}</button>`);
    $("#ok", d).onclick = () => d.remove();
  }

  const ROW = 112, XS = [30, 68, 34, 66, 30, 70];
  function viewHome() {
    const nl = nextLesson(), n = learned().length;
    const hello = S.name ? t("helloName", { name: esc(S.name) }) : t("hello");
    let h = `<div class="brand"><span class="sp" aria-hidden="true">toki lili</span><b>toki lili</b></div><header class="hero">
      <div class="mascot" id="mascot" title="kijetesantakalu">🦝</div>
      <div class="bubble"><b>${hello}</b><br>${esc(nl === 0 ? t("pitch") : nl < 0 ? t("allDone") : t("welcomeBack"))}</div>
    </header>
    <div class="stats">
      <div><b>⭐ ${stars()}</b><small>${esc(t("stars"))}</small></div>
      <div><b>🔥 ${S.streak.n}</b><small>${esc(t("streak"))}</small></div>
      <div><b>📚 ${n}/${TAUGHT.length}</b><small>${esc(t("words"))}</small></div>
      <div><b>🏅 ${level()}</b><small>${esc(t("level"))}</small></div>
    </div>`;
    if (nl >= 0) h += `<a class="btn go" href="#/lesson/${nl}">${esc(nl === 0 ? t("start") : t("continue"))} ▶</a>`;
    else h += `<a class="btn go" href="#/diploma">🎓 ${esc(t("diploma"))}</a>`;
    if (!standalone()) h += `<button class="btn ghost inst" id="inst" ${installEvt || isIOS() ? "" : "hidden"}>📲 ${esc(t("install"))}</button>`;
    TP.worlds.forEach((w, wi) => {
      const [title, sub] = L.worlds[w.id], B = BIOME[w.id];
      const wopen = lessonOpen(w.lessons[0]), got = w.lessons.filter((li) => S.done[li] !== undefined).length;
      const rows = w.lessons.length, total = rows * ROW + 150;
      const pts = w.lessons.map((li, k) => [XS[k % XS.length], k * ROW + 53]).concat([[50, rows * ROW + 66]]);
      let d = `M${pts[0][0]} ${pts[0][1]}`;
      for (let i = 1; i < pts.length; i++) d += ` C${pts[i - 1][0]} ${pts[i - 1][1] + ROW / 2} ${pts[i][0]} ${pts[i][1] - ROW / 2} ${pts[i][0]} ${pts[i][1]}`;
      h += `<section class="world ${TP.art ? "painted" : ""} ${wopen ? "" : "wlocked"} ${S.boss[wi] ? "wdone" : ""}" id="w-${w.id}" data-w="${w.id}" style="--c:${w.color};--g1:${B.ground[0]};--g2:${B.ground[1]}${TP.art ? `;--art:url('${artUrl(w.id)}')` : ""}">
        <div class="wbanner">${TP.art ? "" : sceneSvg(w.id)}<div class="wtitle"><h2>${esc(title)}</h2><p>${esc(wopen ? sub : t("worldLocked"))}</p></div>
          <span class="wbadge">${S.boss[wi] ? "🏆" : wopen ? `${got}/${rows}` : "🔒"}</span><span class="wnum">${wi + 1}</span></div>
        <div class="path" style="height:${total}px"><svg class="trail" viewBox="0 0 100 ${total}" preserveAspectRatio="none" aria-hidden="true"><path d="${d}" vector-effect="non-scaling-stroke"/></svg>`;
      w.lessons.forEach((li, k) => {
        const open = lessonOpen(li), st = S.done[li], x = XS[k % XS.length];
        h += `<span class="deco" style="top:${k * ROW + 84}px;${x < 50 ? "left:5%" : "right:5%"};animation-delay:${-k * 0.7}s" aria-hidden="true">${B.deco[k % B.deco.length]}</span>
          <a class="node ${x < 50 ? "L" : "R"} ${open ? "" : "locked"} ${st !== undefined ? "done" : ""} ${li === nl ? "next" : ""}" style="top:${k * ROW}px;--x:${x}%" ${open ? `href="#/lesson/${li}"` : ""}>
          <span class="nglyph">${open ? sp(TP.lessons[li].w[0]) : "🔒"}<span class="nnum">${li + 1}</span>${li === nl ? `<span class="here">🦝</span>` : ""}</span>
          <span class="nlab"><span class="ntitle">${esc(L.lessons[li].t)}</span>${st !== undefined ? `<span class="nstars">${"⭐".repeat(st)}${"☆".repeat(3 - st)}</span>` : ""}</span></a>`;
      });
      const bo = bossOpen(wi);
      h += `<a class="node boss ${bo ? "" : "locked"} ${S.boss[wi] ? "done" : ""}" style="top:${rows * ROW}px;--x:50%" ${bo ? `href="#/boss/${wi}"` : ""}>
        <span class="nglyph">${bo ? w.boss.emoji : "🔒"}${S.boss[wi] ? `<span class="nnum">🏆</span>` : ""}</span>
        <span class="nlab"><span class="ntitle">${esc(t("boss"))}</span></span></a></div></section>`;
    });
    h += `<p class="links"><a href="fiche.html?lang=${L.code}">🖨️ ${esc(t("sheet"))}</a> · <a href="#/diploma">🎓 ${esc(t("diploma"))}</a></p>
      <footer>${t("footer")}</footer>`;
    app.innerHTML = h + nav("");
    const ib = $("#inst"); if (ib) ib.onclick = install;
    if (!S.name && !S.acct && (S.done[0] !== undefined || S.last) && !sessionStorage.getItem("asked")) askName();
  }
  function modal(html) { const d = document.createElement("div"); d.className = "modal"; d.innerHTML = `<div class="sheet">${html}</div>`; document.body.appendChild(d); return d; }
  const codeHtml = (code) => `<div class="code">${code.split(" ").map((w) => `<span>${sp(w)}<b>${w}</b></span>`).join("")}</div>`;
  const brandIn = `<div class="brand in"><span class="sp" aria-hidden="true">toki lili</span><b>toki lili</b></div>`;
  function askName(after) {
    const next = typeof after === "function" ? after : route;
    sessionStorage.setItem("asked", "1");
    if (S.last && !S.acct) return askBack(next);
    askNew(next);
  }
  function askBack(next) { // l'appareil a déjà eu un compte : se reconnecter avant d'en créer un autre
    const d = modal(`<div class="mascot">🦝</div>${brandIn}<p><b>${t("backHi", { name: esc(S.last) })}</b></p>
      <button class="btn go" id="back">🔑 ${esc(t("acctBack"))}</button>
      <button class="btn ghost" id="other">${esc(t("acctOther"))}</button>
      <button class="lnk" id="skip">${esc(t("acctSkip"))}</button>`);
    $("#back", d).onclick = () => { d.remove(); askLogin(S.last, next); };
    $("#other", d).onclick = () => { d.remove(); askNew(next); };
    $("#skip", d).onclick = () => { d.remove(); next(); };
  }
  function askNew(next) {
    const d = modal(`<div class="mascot">🦝</div><div class="brand in"><span class="sp" aria-hidden="true">toki lili</span><b>toki lili</b></div><p>${esc(t("askName"))}</p>
      <input id="nm" maxlength="60" autocomplete="given-name" placeholder="${esc(t("namePh"))}" value="${esc(S.name)}">
      <p class="err" id="er"></p>
      <button class="btn go" id="mk">${esc(t("acctCreate"))}</button>
      <button class="btn ghost" id="have">${esc(t("acctHave"))}</button>
      <button class="lnk" id="skip">${esc(t("acctSkip"))}</button>
      <p class="hint">${esc(t("privacy"))}</p>`);
    const nm = $("#nm", d), name = () => nm.value.trim().slice(0, 20);
    const refused = () => { if (!MAIL.test(nm.value)) return false; $("#er", d).textContent = t("noMail"); nm.focus(); return true; };
    const create = async () => {
      if (!name()) return nm.focus();
      if (refused()) return;
      $("#mk", d).disabled = true;
      try {
        const r = await api("/api/account", { name: name(), vid: S.vid, lang: L.code, state: progress() });
        S.name = S.last = r.name; S.acct = { token: r.token, code: r.code }; save(); sfx.star(); d.remove(); showCode(true, next);
      } catch (e) {
        if (e.message === "mail") { $("#er", d).textContent = t("noMail"); $("#mk", d).disabled = false; return; }
        S.name = name(); save(); d.remove(); next();
      } // serveur muet : on joue quand même, sur cet appareil
    };
    $("#mk", d).onclick = create; nm.onkeydown = (e) => { if (e.key === "Enter") create(); };
    $("#have", d).onclick = () => { const n = MAIL.test(nm.value) ? "" : name(); d.remove(); askLogin(n, next); };
    $("#skip", d).onclick = () => { if (refused()) return; S.name = name(); save(); d.remove(); next(); };
    setTimeout(() => nm.focus(), 50);
  }
  function showCode(first, next) {
    if (!S.acct) return;
    const d = modal(`<h2>🔑 ${esc(t("codeTitle"))}</h2><p class="dname">${esc(S.name)}</p>${codeHtml(S.acct.code)}<p>${esc(t("codeHelp"))}</p><button class="btn go" id="ok">${esc(first ? t("codeOk") : t("close"))}</button>`);
    $("#ok", d).onclick = () => { d.remove(); if (first) (next || route)(); };
  }
  function askLogin(name, next = route, cancel = next) {
    const picked = [];
    const d = modal(`<h2>🔑 ${esc(t("loginTitle"))}</h2><p>${esc(t("loginHelp"))}</p>
      <input id="nm" maxlength="20" autocomplete="given-name" placeholder="${esc(t("namePh"))}" value="${esc(name || "")}">
      <div class="code slots" id="slots"></div>
      <div class="codegrid" id="cg">${CODE_WORDS.map((w) => `<button data-w="${w}">${sp(w)}<span>${w}</span></button>`).join("")}</div>
      <p class="err" id="er"></p>
      <button class="btn go" id="in" disabled>${esc(t("loginGo"))}</button><button class="btn ghost" id="cl">${esc(t("close"))}</button>`);
    const draw = () => {
      $("#slots", d).innerHTML = [0, 1, 2].map((i) => picked[i] ? `<span data-i="${i}">${sp(picked[i])}<b>${picked[i]}</b></span>` : `<span class="empty">?</span>`).join("");
      $("#in", d).disabled = picked.length < 3 || !$("#nm", d).value.trim();
    };
    draw(); $("#nm", d).oninput = draw;
    $("#cg", d).onclick = (e) => { const b = e.target.closest("button"); if (b && picked.length < 3) { picked.push(b.dataset.w); sfx.tap(); draw(); } };
    $("#slots", d).onclick = (e) => { const x = e.target.closest("[data-i]"); if (x) { picked.splice(+x.dataset.i, 1); draw(); } };
    $("#cl", d).onclick = () => { d.remove(); cancel(); };
    $("#in", d).onclick = async () => {
      $("#in", d).disabled = true;
      try {
        const r = await api("/api/login", { name: $("#nm", d).value.trim(), code: picked.join(" "), vid: S.vid });
        S.name = S.last = r.name; S.acct = { token: r.token, code: r.code }; mergeIn(r.state); save(); sfx.win(); d.remove(); next();
      } catch (e) { $("#er", d).textContent = e.status === 403 ? t("loginBad") : e.status === 429 ? t("loginSlow") : t("loginErr"); picked.length = 0; draw(); }
    };
  }

  /* ---------- fabrique d'exercices ---------- */
  function pool(li) { // mots connus jusqu'à la leçon li incluse
    return [].concat(...TP.lessons.slice(0, li + 1).map((l) => l.w));
  }
  function distract(word, li, n) {
    const same = TP.lessons[lessonOf[word] !== undefined ? lessonOf[word] : li].w.filter((w) => w !== word);
    const rest = pool(li).filter((w) => w !== word && !same.includes(w));
    return sample(same, Math.min(n, 2)).concat(sample(rest, n)).slice(0, n);
  }
  const qMean = (w, li) => ({ k: "mcq", word: w, ask: t("qMean"), stem: `<div class="stem"><span class="big">${w}</span> ${sndBtn(w)}</div>`, opts: shuffle([w].concat(distract(w, li, 3))).map((o) => ({ id: o, html: `<span class="oe">${TP.emoji[o]}</span>${esc(gloss(o))}` })), say: w });
  const qWord = (w, li) => ({ k: "mcq", word: w, ask: t("qWord"), stem: `<div class="stem"><span class="oe xl">${TP.emoji[w]}</span><span class="big g">${esc(gloss(w))}</span></div>`, opts: shuffle([w].concat(distract(w, li, 3))).map((o) => ({ id: o, html: `<b>${o}</b>` })) });
  const qGlyph = (w, li) => ({ k: "mcq", word: w, ask: t("qGlyph"), stem: `<div class="stem"><span class="glyphxl">${sp(w)}</span></div>`, opts: shuffle([w].concat(distract(w, li, 3))).map((o) => ({ id: o, html: `<b>${o}</b> <span class="oe">${TP.emoji[o]}</span>` })) });
  function qPick(li, si) { // phrase en toki pona → choisir la traduction
    const tp = TP.lessons[li].s[si], tr = L.s[li][si];
    const others = [];
    for (let j = Math.max(0, li - 2); j <= li; j++) L.s[j].forEach((x, k) => { if (x !== tr && TP.lessons[j].s[k] !== tp) others.push(x); });
    return { k: "mcq", sent: tp, ask: t("qPick"), stem: `<div class="stem col"><span class="big">${esc(tp)}</span><span class="glyphline">${sp(tp)}</span>${sndBtn(tp)}</div>`, opts: shuffle([tr].concat(sample([...new Set(others)], 2))).map((o) => ({ id: o === tr ? tp : o, html: esc(o) })), right: tp, words: norm(tp), say: tp };
  }
  function qBuild(li, si) {
    const tp = TP.lessons[li].s[si], ws = norm(tp);
    const extra = sample(TP.lessons[li].w.concat(li ? TP.lessons[li - 1].w : []).filter((w) => !ws.includes(w)), Math.min(3, Math.max(2, 6 - ws.length)));
    return { k: "build", sent: tp, ask: t("qBuild"), tr: L.s[li][si], tiles: shuffle(ws.concat(extra)), words: ws };
  }
  const qMatch = (words) => ({ k: "match", ask: t("qMatch"), words: words.slice(0, 6) });

  function lessonSteps(li) {
    const les = TP.lessons[li], steps = [];
    (L.lessons[li].tips || []).forEach((tip) => steps.push({ k: "tip", tip }));
    for (let i = 0; i < les.w.length; i += 3) {
      const chunk = les.w.slice(i, i + 3);
      chunk.forEach((w) => steps.push({ k: "card", word: w }));
      shuffle(chunk).forEach((w) => steps.push(qMean(w, li)));
    }
    shuffle(les.w).slice(0, 5).forEach((w, i) => steps.push(i % 2 ? qGlyph(w, li) : qWord(w, li)));
    const idx = shuffle(les.s.map((_, i) => i)).slice(0, 6);
    idx.forEach((si, i) => {
      const many = norm(les.s[si]).length >= 2;
      steps.push(many && i % 2 ? qBuild(li, si) : qPick(li, si));
    });
    steps.push(qMatch(shuffle(les.w)));
    if (li === 0 && S.done[0] === undefined) {
      const w0 = les.w[0], first = [steps.find((s) => s.k === "card" && s.word === w0), steps.find((s) => s.k === "mcq" && s.word === w0)];
      const tips = steps.filter((s) => s.k === "tip");
      return first.concat(tips, steps.filter((s) => s.k !== "tip" && !first.includes(s)));
    }
    return steps;
  }
  function wordQuestion(w, li) { const r = Math.random(); return r < 0.4 ? qMean(w, li) : r < 0.75 ? qWord(w, li) : qGlyph(w, li); }
  function bossSteps(wi) {
    const W = TP.worlds[wi], final = wi === TP.worlds.length - 1;
    const lis = final ? TP.lessons.map((_, i) => i) : W.lessons, last = Math.max(...lis), qs = [];
    const words = shuffle([].concat(...lis.map((i) => TP.lessons[i].w)));
    words.slice(0, 12).forEach((w) => qs.push(wordQuestion(w, last)));
    shuffle(lis).slice(0, 4).forEach((li) => { const si = Math.floor(Math.random() * TP.lessons[li].s.length); qs.push(norm(TP.lessons[li].s[si]).length > 2 && Math.random() < 0.5 ? qBuild(li, si) : qPick(li, si)); });
    return shuffle(qs);
  }
  const HARD_HP = [9, 11, 13, 14, 16, 18], HARD_PROD = [0.2, 0.35, 0.45, 0.55, 0.65, 0.75];
  const bossOf = (wi) => TP.hard ? { emoji: TP.worlds[wi].boss.emoji, hp: HARD_HP[wi] } : TP.worlds[wi].boss;
  const qType = (w) => ({ k: "type", word: w, ask: t("qType"), stem: `<div class="stem"><span class="oe xl">${TP.emoji[w]}</span><span class="big g">${esc(gloss(w))}</span></div>` });
  // Autant de bonnes réponses que de vie, plus deux questions de marge : trois cœurs, donc deux erreurs permises.
  // Une part croissante d'un boss à l'autre est à produire (construire une phrase, écrire le mot).
  function hardSteps(wi) {
    const final = wi === TP.worlds.length - 1, lis = final ? TP.lessons.map((_, i) => i) : TP.worlds[wi].lessons, last = Math.max(...lis);
    const n = HARD_HP[wi] + 2, np = Math.round(n * HARD_PROD[wi]);
    const sents = shuffle([].concat(...lis.map((li) => TP.lessons[li].s.map((s, si) => ({ li, si, len: norm(s).length }))))).filter((x) => x.len >= 3);
    const built = sents.slice(0, wi === 0 ? np : Math.ceil(np / 2)).map((x) => qBuild(x.li, x.si));
    const words = shuffle([].concat(...lis.map((i) => TP.lessons[i].w)));
    const typed = words.slice(0, np - built.length).map(qType);
    const seen = words.slice(typed.length, typed.length + n - built.length - typed.length).map((w) => wordQuestion(w, last));
    return shuffle(built.concat(typed, seen));
  }
  function reviewSteps() {
    const known = learned(); if (!known.length) return [];
    const now = Date.now();
    const due = known.map((w) => ({ w, r: S.srs[w] || { b: 0, t: 0 } })).sort((a, b) => (a.r.t - b.r.t) || (a.r.b - b.r.b));
    const top = Math.max(...Object.keys(S.done).map(Number));
    const picks = due.filter((x) => x.r.t <= now).slice(0, 10);
    const list = (picks.length >= 5 ? picks : due.slice(0, 10)).map((x) => x.w);
    const qs = list.map((w) => wordQuestion(w, top));
    const lis = Object.keys(S.done).map(Number);
    sample(lis, Math.min(3, lis.length)).forEach((li) => { const si = Math.floor(Math.random() * TP.lessons[li].s.length); qs.push(norm(TP.lessons[li].s[si]).length > 1 ? qBuild(li, si) : qPick(li, si)); });
    return shuffle(qs);
  }

  /* ---------- le déroulé d'une série ---------- */
  let run = null;
  function quitRun() { // sortie en cours de leçon : numéro et étape, rien d'autre
    if (!run || run.li === undefined || run.quit) return;
    run.quit = true; const s = run.steps[run.i]; if (s) track("quit", `${run.li + 1} ${run.i + 1} ${s.k}`);
  }
  function startRun(cfg) {
    if (cfg.li !== undefined) track("lesson_start", String(cfg.li + 1));
    run = Object.assign({ i: 0, mistakes: 0, total: cfg.steps.length, hearts: 3, hp: 0 }, cfg);
    if (run.boss) run.hp = run.boss.hp;
    drawStep();
  }
  function topbar() {
    const pct = run.boss ? 0 : Math.round((run.i / run.steps.length) * 100);
    if (run.boss) {
      return `<div class="top"><a class="x" href="#/" aria-label="${esc(t("quit"))}">✕</a>
        <div class="hearts">${"❤️".repeat(run.hearts)}${"🖤".repeat(3 - run.hearts)}</div>
        <div class="bossbar"><i style="width:${(run.hp / run.boss.hp) * 100}%"></i></div></div>
        <div class="bossface" id="bossface">${run.boss.emoji}</div>`;
    }
    return `<div class="top"><a class="x" href="#/" aria-label="${esc(t("quit"))}">✕</a><div class="bar"><i style="width:${pct}%"></i></div></div>`;
  }
  function drawStep() {
    if (!run) return;
    const s = run.steps[run.i];
    if (!s || (run.boss && (run.hp <= 0 || run.hearts <= 0))) return finishRun();
    let h = topbar() + `<main class="step">`;
    if (s.k === "tip") {
      h += `<div class="tip"><div class="tiphead">💡 ${esc(t("tipTitle"))}</div><h2>${esc(s.tip.h)}</h2><p>${s.tip.p}</p>
        <ul class="exs">${(s.tip.ex || []).map(([a, b]) => `<li><span class="glyphline">${sp(a)}</span><b>${esc(a)}</b> ${sndBtn(a)}<br><em>${esc(b)}</em></li>`).join("")}</ul></div>`;
      h += `</main><div class="foot"><button class="btn go" id="next">${esc(t("gotIt"))}</button></div>`;
    } else if (s.k === "card") {
      const hi = run.li === 0 && run.i === 0 && !S.acct && S.done[0] === undefined;
      h += `${hi ? `${brandIn}<p class="firsthi">${esc(t("firstHi"))}</p>` : ""}<div class="newword">${esc(t("newWord"))}</div>${wordCard(s.word, true)}${hi ? `<p class="links"><button class="lnk" id="have0">${esc(t("acctHave"))}</button></p>` : ""}</main><div class="foot"><button class="btn go" id="next">${esc(t("next"))}</button></div>`;
    } else if (s.k === "mcq") {
      h += `<h3 class="ask">${esc(s.ask)}</h3>${s.stem}<div class="opts">${s.opts.map((o, i) => `<button class="opt" data-id="${esc(o.id)}"><kbd>${i + 1}</kbd>${o.html}</button>`).join("")}</div></main><div class="foot" id="foot"></div>`;
    } else if (s.k === "type") {
      h += `<h3 class="ask">${esc(s.ask)}</h3>${s.stem}<input id="ty" type="text" maxlength="24" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="toki pona…">
        </main><div class="foot" id="foot"><button class="btn go" id="check" disabled>${esc(t("check"))}</button></div>`;
    } else if (s.k === "build") {
      h += `<h3 class="ask">${esc(s.ask)}</h3><div class="stem"><span class="big g">${esc(s.tr)}</span></div>
        <div class="answer" id="answer"></div><div class="tiles" id="tiles">${s.tiles.map((w, i) => `<button class="tile" data-i="${i}" data-w="${w}">${sp(w)}<span>${w}</span></button>`).join("")}</div>
        </main><div class="foot" id="foot"><button class="btn go" id="check" disabled>${esc(t("check"))}</button></div>`;
    } else if (s.k === "match") {
      const right = shuffle(s.words);
      h += `<h3 class="ask">${esc(s.ask)}</h3><div class="match"><div>${s.words.map((w) => `<button class="m l" data-w="${w}">${sp(w)} <b>${w}</b></button>`).join("")}</div>
        <div>${right.map((w) => `<button class="m r" data-w="${w}"><span class="oe">${TP.emoji[w]}</span> ${esc(gloss(w))}</button>`).join("")}</div></div></main><div class="foot" id="foot"></div>`;
    }
    app.innerHTML = h; window.scrollTo(0, 0);
    if (s.k === "tip" || s.k === "card") { $("#next").onclick = advance; if (s.k === "card") { speak(s.word); if (s.word === "kijetesantakalu") { sfx.star(); confetti(["🦝", "⭐", "🦝", "✨"]); } } }
    if (s.k === "mcq") { app.querySelectorAll(".opt").forEach((b) => { b.onclick = () => answerMcq(s, b); }); if (s.say && !s.sent) speak(s.say); }
    if (s.k === "build") wireBuild(s);
    if (s.k === "type") wireType(s);
    const h0 = $("#have0"); if (h0) h0.onclick = () => askLogin("", () => { run = null; go(""); }, () => {});
    if (s.k === "match") wireMatch(s);
  }
  function feedback(ok, s, rightHtml) {
    if (s.word) mark(s.word, ok);
    if (s.words && ok) s.words.forEach((w) => { if (TP.emoji[w]) mark(w, true); });
    if (ok) { sfx.ok(); if (run.boss) { run.hp--; sfx.hit(); const f = $("#bossface"); if (f) f.classList.add("hit"); const b = $(".bossbar i"); if (b) b.style.width = (run.hp / run.boss.hp) * 100 + "%"; } }
    else {
      sfx.ko(); run.mistakes++;
      if (run.boss) { run.hearts--; const hh = $(".hearts"); if (hh) hh.textContent = "❤️".repeat(run.hearts) + "🖤".repeat(3 - run.hearts); }
      else if (!s.again) run.steps.push(Object.assign({}, s, { again: true }));
    }
    const foot = $("#foot");
    foot.className = "foot " + (ok ? "ok" : "ko");
    foot.innerHTML = `<div class="fb"><b>${ok ? "🎉 " + praise() : "🙈 " + esc(t("oops"))}</b>${rightHtml ? `<div>${rightHtml}</div>` : ""}</div><button class="btn go" id="next">${esc(t("next"))}</button>`;
    $("#next").onclick = advance; $("#next").focus();
    save();
  }
  function advance() { run.i++; drawStep(); }
  function answerMcq(s, btn) {
    if (btn.disabled) return;
    const right = s.right || s.word, ok = btn.dataset.id === right;
    app.querySelectorAll(".opt").forEach((b) => { b.disabled = true; if (b.dataset.id === right) b.classList.add("good"); });
    if (!ok) btn.classList.add("bad");
    const w = s.word;
    feedback(ok, s, w ? `${sp(w)} <b>${w}</b> = ${TP.emoji[w]} ${esc(gloss(w))}` : (ok ? "" : esc(btn.parentNode.querySelector(".good").textContent.slice(1))));
    if (w) speak(w);
  }
  // D'autres façons justes de dire la même phrase : acceptées elles aussi.
  const ALT = { "ni li nanpa seme": ["nanpa ni li seme"], "mama mije li pali": ["mama li pali"], "mama meli li jo e ilo toki": ["mama li jo e ilo toki"], "mi en sina li musi": ["sina en mi li musi"] };
  function wireBuild(s) {
    const ans = $("#answer"), tiles = $("#tiles"), check = $("#check"); let picked = [];
    const redraw = () => {
      ans.innerHTML = picked.map((i, k) => `<button class="tile in" data-k="${k}">${sp(s.tiles[i])}<span>${s.tiles[i]}</span></button>`).join("");
      tiles.querySelectorAll(".tile").forEach((b) => { b.classList.toggle("used", picked.includes(+b.dataset.i)); });
      check.disabled = !picked.length;
    };
    tiles.onclick = (e) => { const b = e.target.closest(".tile"); if (!b || b.classList.contains("used") || check.dataset.done) return; picked.push(+b.dataset.i); sfx.tap(); speak(b.dataset.w); redraw(); };
    ans.onclick = (e) => { const b = e.target.closest(".tile"); if (!b || check.dataset.done) return; picked.splice(+b.dataset.k, 1); redraw(); };
    check.onclick = () => {
      check.dataset.done = "1";
      const got = picked.map((i) => s.tiles[i]).join(" "), want = s.words.join(" ");
      const ok = got === want || (ALT[want] || []).includes(got);
      feedback(ok, s, `<span class="glyphline">${sp(s.sent)}</span> <b>${esc(s.sent)}</b>`); speak(s.sent);
    };
  }
  function wireType(s) {
    const inp = $("#ty"), check = $("#check"), w = s.word;
    const submit = () => {
      const v = norm(inp.value).join(" "); if (!v || inp.disabled) return;
      inp.disabled = true;
      const ok = v === w || (w === "ale" && v === "ali") || (w === "oko" && v === "lukin") || (!!TP.emoji[v] && gloss(v) === gloss(w));
      feedback(ok, s, `${sp(w)} <b>${w}</b> = ${TP.emoji[w]} ${esc(gloss(w))}`); speak(w);
    };
    inp.oninput = () => { check.disabled = !inp.value.trim(); };
    inp.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } };
    check.onclick = submit; inp.focus();
  }
  function wireMatch(s) {
    let a = null, b = null, left = s.words.length, errs = 0;
    app.querySelectorAll(".m").forEach((btn) => {
      btn.onclick = () => {
        if (btn.classList.contains("gone")) return;
        const side = btn.classList.contains("l") ? "l" : "r";
        app.querySelectorAll(".m." + side).forEach((x) => x.classList.remove("sel")); btn.classList.add("sel");
        if (side === "l") { a = btn; speak(btn.dataset.w); } else b = btn;
        if (a && b) {
          const A = a, B = b; a = b = null;
          if (A.dataset.w === B.dataset.w) { sfx.ok(); mark(A.dataset.w, true); [A, B].forEach((x) => { x.classList.remove("sel"); x.classList.add("gone"); }); if (--left === 0) { if (errs > 1) run.mistakes++; save(); setTimeout(advance, 450); } }
          else { sfx.ko(); errs++; [A, B].forEach((x) => { x.classList.add("shake"); setTimeout(() => x.classList.remove("shake", "sel"), 400); }); }
        }
      };
    });
  }
  function finishRun() {
    touchStreak();
    let h = "";
    if (run.boss) {
      const win = run.hp <= 0;
      if (win) { S.boss[run.wi] = true; S.xp += 50; sfx.win(); confetti(["🏆", "⭐", "💥", "✨"]); } else sfx.lose();
      track("boss", run.wi + (win ? " gagné" : " perdu"));
      const last = run.wi === TP.worlds.length - 1;
      h = `<main class="end"><div class="endface ${win ? "dead" : ""}">${run.boss.emoji}</div>
        <h1>${esc(win ? t("bossWin") : t("bossLose"))}</h1><p class="tpline">${win ? "monsuta li moli. sina wawa a!" : "o alasa sin!"}</p>
        ${win ? `<p class="gain">+50 XP 🏆</p>` : ""}
        ${win ? (last ? `<a class="btn go" href="#/diploma">🎓 ${esc(t("diploma"))}</a>` : `<a class="btn go" href="#/">${esc(t("backMap"))}</a>`) : `<a class="btn go" href="#/boss/${run.wi}" id="again">${esc(t("retry"))}</a><a class="btn ghost" href="#/review">${esc(t("navReview"))}</a>`}
      </main>`;
    } else if (run.review) {
      S.xp += 15; sfx.win(); confetti(); track("review");
      h = `<main class="end"><div class="endface">🦝</div><h1>${esc(t("reviewDone"))}</h1><p class="gain">+15 XP</p><a class="btn go" href="#/">${esc(t("backMap"))}</a></main>`;
    } else {
      const st = run.mistakes <= 1 ? 3 : run.mistakes <= 4 ? 2 : 1, first = S.done[run.li] === undefined;
      S.done[run.li] = Math.max(S.done[run.li] || 0, st); S.xp += first ? 20 + st * 5 : 10;
      sfx.win(); confetti(); track("lesson", (run.li + 1) + " " + "⭐".repeat(st));
      const nx = run.li + 1 < TP.lessons.length && worldOf(run.li + 1) === worldOf(run.li) ? `#/lesson/${run.li + 1}` : `#/boss/${worldOf(run.li)}`;
      h = `<main class="end"><div class="endstars">${"⭐".repeat(st)}${"☆".repeat(3 - st)}</div><h1>${esc(st === 3 ? t("perfect") : t("lessonDone"))}</h1>
        <p>${esc(t("youLearned"))}</p><div class="chips">${TP.lessons[run.li].w.map((w) => `<span class="chip">${sp(w)} ${w}</span>`).join("")}</div>
        <a class="btn go big" href="${nx}">${nx.startsWith("#/lesson/") ? `${esc(t("lesson"))} ${run.li + 2}` : esc(t("next"))} ▶</a>
        ${S.acct ? "" : `<div class="keep" id="keep"><p class="hint">${esc(t("keepHint"))}</p><button class="btn ghost" id="keepbtn">${esc(t(S.last ? "acctBack" : "acctCreate"))}</button></div>`}
        <a class="btn ghost" href="#/">${esc(t("backMap"))}</a></main>`;
    }
    save(); run = null; app.innerHTML = h;
    const kb = $("#keepbtn");
    if (kb) { sessionStorage.setItem("asked", "1"); kb.onclick = () => askName(() => { if (S.acct) { const k = $("#keep"); if (k) k.remove(); } }); }
    const ag = $("#again"); if (ag) ag.onclick = (e) => { e.preventDefault(); viewBoss(+location.hash.split("/")[2]); };
  }

  /* ---------- vues ---------- */
  function viewLesson(li) {
    if (!TP.lessons[li] || !lessonOpen(li)) return go("");
    startRun({ li, steps: lessonSteps(li) });
  }
  function viewBoss(wi) {
    const W = TP.worlds[wi]; if (!W || !bossOpen(wi)) return go("");
    app.innerHTML = `<main class="end bossintro" style="--c:${W.color}"><div class="endface wob">${W.boss.emoji}</div><h1>${esc(t("bossIntro"))}</h1>
      <p class="tpline">monsuta li kama! o utala kepeken sona sina!</p><p>${esc(t("bossRules"))}${TP.hard && wi > 0 ? " " + esc(t("bossType")) : ""}</p>
      <button class="btn go" id="fight">⚔️ ${esc(t("fight"))}</button><a class="btn ghost" href="#/">${esc(t("backMap"))}</a></main>`;
    $("#fight").onclick = () => { sfx.boss(); track("boss_start", String(wi)); startRun({ wi, boss: bossOf(wi), steps: TP.hard ? hardSteps(wi) : bossSteps(wi) }); };
  }
  function viewReview() {
    const steps = reviewSteps();
    if (!steps.length) { app.innerHTML = `<main class="end"><div class="endface">🦝</div><h1>${esc(t("reviewEmpty"))}</h1><a class="btn go" href="#/lesson/0">${esc(t("start"))}</a></main>` + nav("review"); return; }
    startRun({ review: true, steps });
  }
  function viewDict() {
    app.innerHTML = `<main class="page"><h1>📖 ${esc(t("dictTitle"))}</h1><div class="trad"><h2>🔁 ${esc(t("transTitle"))}</h2>
        <div class="tradtabs"><button class="on" data-m="a">${esc(t("transA"))}</button><button data-m="b">${esc(t("transB"))}</button></div>
        <input id="tq" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${esc(t("transPhA"))}"><div id="tout"></div>
        <p class="tbest">🧩 ${esc(t("transBest"))}</p>
        <details class="twhy"><summary>🤔 ${esc(t("transWhyQ"))}</summary><p>${t("transWhy")}</p></details></div>
      <input id="q" type="search" placeholder="${esc(t("searchPh"))}">
      <p class="hint">${esc(t("dictHint", { n: ALL.length }))}</p><div class="grid" id="grid"></div></main>` + nav("dict");
    const grid = $("#grid"), words = ALL.slice().sort();
    const draw = (q) => {
      q = q.toLowerCase().trim();
      grid.innerHTML = words.filter((w) => !q || w.includes(q) || gloss(w).toLowerCase().includes(q)).map((w) => `<button class="dcard" data-w="${w}"><span class="dg">${sp(w)}</span><b>${w}</b><span class="oe">${TP.emoji[w]}</span><small>${esc(gloss(w))}</small></button>`).join("") || `<p>🤷</p>`;
    };
    draw(""); $("#q").oninput = (e) => draw(e.target.value);
    grid.onclick = (e) => { const b = e.target.closest(".dcard"); if (b) wordModal(b.dataset.w); };
    // Le traducteur : mot à mot, dans les deux sens. Il donne les morceaux, l'enfant assemble.
    const plain = (x) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const toks = (x) => plain(x).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    const known = {}; TP.lessons.forEach((l, li) => l.s.forEach((x, si) => { known[norm(x).join(" ")] = (L.s[li] || [])[si]; }));
    const index = ALL.map((w) => [w, toks(gloss(w))]).concat(Object.keys(L.more || {}).map((w) => [w, toks(L.more[w])]));
    const STOP = new Set(toks("les des une the and los las una der die das ein eine und que est pour with para mit mon ton son mes del por aux sur что это как для мой моя твой его она они мне тебя"));
    const tq = $("#tq"), tout = $("#tout"); let mode = "a";
    const chip = (w) => `<button class="chip" data-say="${esc(w)}" ${TP.emoji[w] ? `data-w="${w}"` : ""}>${sp(w)} <b>${esc(w)}</b> ${TP.emoji[w] || ""} ${TP.emoji[w] ? esc(gloss(w)) : ""}</button>`;
    const trad = () => {
      const v = tq.value.trim(); if (!v) { tout.innerHTML = ""; return; }
      if (mode === "a") {
        const ws = norm(v).filter(Boolean).slice(0, 40), k = ws.join(" ");
        tout.innerHTML = `<p class="hint">${esc(t("transHintA"))}</p><div class="secretout">${sp(k)}</div>${sndBtn(k)}` +
          (known[k] ? `<p class="tknown">✅ ${esc(t("transKnown"))} <b>${esc(known[k])}</b></p>` : "") +
          `<div class="chips">${ws.map((w) => TP.emoji[w] ? chip(w) : `<span class="chip">❓ <b>${esc(w)}</b> ${esc(t("transUnknown"))}</span>`).join("")}</div>`;
      } else {
        const qs = toks(v).filter((x) => x.length >= 3 && !STOP.has(x)).slice(0, 6), seen = new Set(), found = [];
        const near = (g, q) => { if (g.length < 3 || Math.abs(g.length - q.length) > 2) return false; const m = Math.min(g.length, q.length); let c = 0; while (c < m && g[c] === q[c]) c++; return c >= (m <= 4 ? m : m - 1); };
        [(g, q) => g === q, near].forEach((ok) => qs.forEach((q) => index.forEach(([w, gl]) => { if (!seen.has(w) && gl.some((g) => ok(g, q))) { seen.add(w); found.push(w); } })));
        const ph = plain(v), sents = [];
        if (ph.length >= 4) TP.lessons.forEach((l, li) => l.s.forEach((x, si) => { const tr = (L.s[li] || [])[si]; if (sents.length < 3 && tr && plain(tr).includes(ph)) sents.push([x, tr]); }));
        tout.innerHTML = found.length || sents.length ? `<p class="hint">${esc(t("transHintB"))}</p><div class="chips">${found.slice(0, 8).map(chip).join("")}</div>` +
          (sents.length ? `<p class="hint">${esc(t("transSent"))}</p><ul class="exs">${sents.map(([a, b]) => `<li><span class="glyphline">${sp(a)}</span><b>${esc(a)}</b> ${sndBtn(a)}<br><em>${esc(b)}</em></li>`).join("")}</ul>` : "")
          : `<p class="tknown">🤷 ${esc(t("transNone"))}</p>`;
      }
    };
    tq.oninput = trad;
    app.querySelector(".tradtabs").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; mode = b.dataset.m; app.querySelectorAll(".tradtabs button").forEach((x) => x.classList.toggle("on", x === b)); tq.placeholder = t(mode === "a" ? "transPhA" : "transPhB"); tq.value = ""; tout.innerHTML = ""; tq.focus(); };
    tout.onclick = (e) => { const b = e.target.closest(".chip[data-w]"); if (b) wordModal(b.dataset.w); };
  }
  function wordModal(w) {
    const exs = [];
    TP.lessons.forEach((l, li) => l.s.forEach((s, si) => { if (exs.length < 3 && norm(s).includes(w)) exs.push([s, L.s[li][si]]); }));
    const d = document.createElement("div"); d.className = "modal";
    d.innerHTML = `<div class="sheet">${wordCard(w, true)}
      ${lessonOf[w] !== undefined ? `<p class="hint">${esc(t("lesson"))} ${lessonOf[w] + 1} · ${esc(L.lessons[lessonOf[w]].t)}</p>` : ""}
      <ul class="exs">${exs.map(([a, b]) => `<li><span class="glyphline">${sp(a)}</span><b>${esc(a)}</b> ${sndBtn(a)}<br><em>${esc(b)}</em></li>`).join("")}</ul>
      <button class="btn ghost" id="cl">${esc(t("close"))}</button></div>`;
    document.body.appendChild(d); speak(w); if (w === "kijetesantakalu") confetti(["🦝", "⭐", "🦝", "✨"]);
    d.onclick = (e) => { if (e.target === d || e.target.id === "cl") d.remove(); };
  }
  const b64e = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const b64d = (s) => { try { return decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/")))); } catch (e) { return ""; } };
  function glyphs(text) { // texte libre → dessins ; un mot inconnu reste en lettres dans un cartouche
    return text.split(/\n/).map((line) => line.split(/\s+/).filter(Boolean).map((tok) => {
      const w = tok.toLowerCase().replace(/[.,!?:]/g, "");
      if (!w) return "";
      return TP.emoji[w] || w === "ali" ? `<span class="sp" title="${w}">${w}</span>` : `<span class="cart">${esc(tok.replace(/[.,!?:]/g, ""))}</span>`;
    }).join(" ")).join("<br>");
  }
  function viewSecret(code) {
    const incoming = code ? b64d(code).slice(0, 600) : "";
    let h = `<main class="page"><h1>🤫 ${esc(t("secretTitle"))}</h1>`;
    if (incoming) {
      h += `<p>${esc(t("secretGot"))}</p><div class="secretout" id="out">${glyphs(incoming)}</div>
        <button class="btn go" id="dec">🔍 ${esc(t("decode"))}</button><div id="decoded"></div>
        <a class="btn ghost" href="#/secret">✍️ ${esc(t("secretReply"))}</a>`;
    } else {
      h += `<p>${esc(t("secretHelp"))}</p><textarea id="msg" rows="3" maxlength="600" placeholder="mi olin e kijetesantakalu"></textarea>
        <div class="secretout" id="out"></div>
        <button class="btn go" id="share">🔗 ${esc(t("copyLink"))}</button><div class="shared" id="shared"></div>
        <p class="hint">${esc(t("secretTip"))}</p><div class="chips" id="sugg"></div>`;
    }
    app.innerHTML = h + `</main>` + nav("secret");
    if (incoming) {
      track("secret_open");
      $("#dec").onclick = () => {
        $("#decoded").innerHTML = `<p class="tpline">${esc(incoming)}</p><div class="chips">${norm(incoming).filter((w) => TP.emoji[w]).map((w) => `<span class="chip">${sp(w)} <b>${w}</b> ${TP.emoji[w]} ${esc(gloss(w))}</span>`).join("")}</div>`;
      };
    } else {
      const msg = $("#msg"), out = $("#out");
      const known = learned().length ? learned() : TP.lessons[0].w;
      $("#sugg").innerHTML = sample(known, Math.min(14, known.length)).map((w) => `<button class="chip" data-w="${w}">${sp(w)} ${w}</button>`).join("");
      const upd = () => { out.innerHTML = glyphs(msg.value) || `<span class="ph">${sp("sitelen pona")}</span>`; };
      msg.oninput = upd; upd();
      $("#sugg").onclick = (e) => { const b = e.target.closest(".chip"); if (b) { msg.value = (msg.value.trim() + " " + b.dataset.w).trim(); upd(); } };
      $("#share").onclick = async () => {
        const txt = msg.value.trim(); if (!txt) return msg.focus();
        const url = location.origin + location.pathname + "#/secret/" + b64e(txt);
        const ok = await copyText(url); track("secret_share");
        $("#shared").innerHTML = `<b>${ok ? "✅ " + esc(t("copied")) : esc(t("linkReady"))}</b><input id="lnk" readonly value="${esc(url)}">${navigator.share ? `<button class="btn ghost" id="nshare">📤 ${esc(t("shareBtn"))}</button>` : ""}`;
        const inp = $("#lnk"); inp.onfocus = () => inp.select(); inp.onclick = () => inp.select();
        const ns = $("#nshare"); if (ns) ns.onclick = () => navigator.share({ title: "toki lili", url }).catch(() => {});
      };
    }
  }
  function copyText(txt) {
    const legacy = () => {
      const ta = document.createElement("textarea"); ta.value = txt; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;top:0;left:0;opacity:0";
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, txt.length);
      let ok = false; try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      ta.remove(); return ok;
    };
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(txt).then(() => true, legacy);
    return Promise.resolve(legacy());
  }
  function viewSettings() {
    app.innerHTML = `<main class="page"><h1>⚙️ ${esc(t("navSettings"))}</h1>
      <label>${esc(t("yourName"))}<input id="nm" maxlength="60" value="${esc(S.name)}" ${S.acct ? "readonly" : ""}></label>
      ${S.acct ? `<button class="btn ghost" id="mycode">🔑 ${esc(t("myCode"))}</button><button class="btn ghost" id="out">👋 ${esc(t("logout"))}</button>`
        : `<p class="hint">${esc(t("noAcct"))}</p><button class="btn go" id="mkacct">${esc(t("acctCreate"))}</button><button class="btn ghost" id="login">🔑 ${esc(t("acctHave"))}</button>`}
      <label>${esc(t("language"))}<select id="lg">${LANGS.map((c) => `<option value="${c}" ${c === L.code ? "selected" : ""}>${esc(I18N[c].name)}</option>`).join("")}</select></label>
      <label class="row"><input type="checkbox" id="sd" ${S.sound ? "checked" : ""}> ${esc(t("sound"))}</label>
      <label class="row"><input type="checkbox" id="ul" ${S.unlock ? "checked" : ""}> ${esc(t("unlockAll"))}</label>
      <button class="btn ghost" id="inst2" ${standalone() ? "hidden" : ""}>📲 ${esc(t("install"))}</button>
      <p class="links"><a href="fiche.html?lang=${L.code}">🖨️ ${esc(t("sheet"))}</a> · <a href="#/diploma">🎓 ${esc(t("diploma"))}</a></p>
      <button class="btn ghost danger" id="rs">${esc(t("reset"))}</button>
      <footer>${t("footer")}</footer></main>` + nav("settings");
    $("#inst2").onclick = install;
    $("#nm").onchange = (e) => { if (S.acct) return; if (MAIL.test(e.target.value)) { alert(t("noMail")); e.target.value = S.name; return; } S.name = e.target.value.trim().slice(0, 20); save(); };
    if (S.acct) {
      $("#mycode").onclick = () => showCode(false);
      $("#out").onclick = async () => { await pushNow(); S = Object.assign({}, def, { lang: S.lang, sound: S.sound, vid: S.vid, last: S.last || S.name, done: {}, boss: {}, srs: {}, streak: { d: "", n: 0 } }); save(); sessionStorage.removeItem("asked"); go(""); };
    } else { $("#mkacct").onclick = askName; $("#login").onclick = () => askLogin(S.name); }
    $("#lg").onchange = (e) => { S.lang = e.target.value; L = I18N[S.lang]; document.documentElement.lang = L.code; save(); viewSettings(); };
    $("#sd").onchange = (e) => { S.sound = e.target.checked; save(); };
    $("#ul").onchange = (e) => { S.unlock = e.target.checked; save(); };
    $("#rs").onclick = () => { if (confirm(t("resetConfirm"))) { const keep = { lang: S.lang, name: S.name, last: S.last, sound: S.sound, vid: S.vid, acct: S.acct, done: {}, boss: {}, srs: {}, streak: { d: "", n: 0 } }; S = Object.assign({}, def, keep); save(); go(""); } };
  }
  function viewDiploma() {
    const n = learned().length, full = TP.worlds.every((_, i) => S.boss[i]);
    app.innerHTML = `<main class="page"><div class="diploma ${full ? "" : "partial"}">
      <div class="dtop">${sp("lipu sona")}</div><h1>${esc(full ? t("diplomaTitle") : t("diplomaPartial"))}</h1>
      <p class="dname">jan ${esc(S.name || "…")}</p>
      <p class="dglyph">${sp(full ? "jan ni li sona pona e toki pona" : "jan ni li kama sona e toki pona")}</p>
      <p class="tpline">${full ? "jan ni li sona pona e toki pona." : "jan ni li kama sona e toki pona."}</p>
      <p>${esc(full ? t("diplomaText") : t("diplomaProgress", { n, total: TAUGHT.length }))}</p>
      <p class="dfoot">🦝 toki lili · ${new Date().toLocaleDateString(L.code)} · ⭐ ${stars()} · 📚 ${n}/${TAUGHT.length}</p></div>
      <button class="btn go noprint" onclick="print()">🖨️ ${esc(t("print"))}</button></main>` + nav("");
    if (full) confetti();
    track("diploma", full ? "complet" : "en cours");
  }

  /* ---------- routeur ---------- */
  const go = (h) => { if (location.hash === "#/" + h) route(); else location.hash = "#/" + h; };
  const fresh = () => !S.acct && !S.last && !S.name && !S.xp && !Object.keys(S.done).length && !Object.keys(S.srs).length && !sessionStorage.getItem("intro");
  function route() {
    if (!location.hash.split("/")[1] && fresh()) { sessionStorage.setItem("intro", "1"); return location.replace("#/lesson/0"); }
    quitRun(); run = null;
    document.querySelectorAll(".modal").forEach((m) => m.remove());
    stopSay();
    const [, v, arg] = location.hash.split("/");
    document.documentElement.lang = L.code; document.title = t("appTitle");
    const bw = v === "lesson" ? TP.worlds[worldOf(+arg)] : v === "boss" ? TP.worlds[+arg] : null; setBiome(bw ? bw.id : "");
    if (v === "lesson") return viewLesson(+arg);
    if (v === "boss") return viewBoss(+arg);
    if (v === "review") return viewReview();
    if (v === "dict") return viewDict();
    if (v === "secret") return viewSecret(arg);
    if (v === "settings") return viewSettings();
    if (v === "diploma") return viewDiploma();
    viewHome();
  }
  window.addEventListener("hashchange", route);
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-say]"); if (b) { e.stopPropagation(); speak(b.dataset.say); } });
  let typed = "";
  document.addEventListener("keydown", (e) => {
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (run) {
      const opts = app.querySelectorAll(".opt:not(:disabled)");
      if (/^[1-4]$/.test(e.key) && opts[+e.key - 1]) return opts[+e.key - 1].click();
      if (e.key === "Enter") { const n = $("#next") || $("#check:not(:disabled)"); if (n) { e.preventDefault(); n.click(); } }
      return;
    }
    typed = (typed + e.key.toLowerCase()).slice(-15);
    if (typed === "kijetesantakalu") { track("egg"); S.egg = true; S.xp += 5; save(); sfx.star(); confetti(["🦝"]); }
  });
  route();
  track("visit");
  if (S.acct) api("/api/load", { token: S.acct.token }).then((r) => {
    S.name = S.last = r.name; S.acct.code = r.code; mergeIn(r.state); save();
    if (!run && !document.querySelector(".modal") && (location.hash === "" || location.hash === "#/")) route();
  }, (e) => { if (e.status === 403) { S.acct = null; save(); } });
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
  window.addEventListener("pagehide", () => { quitRun(); if (S.acct && syncT) pushNow(); });
})();
