(() => {
  "use strict";

  const CATS = [
    { id: "all", icon: "🔥", name: "Все" },
    { id: "fav", icon: "⭐", name: "Избранное" },
    { id: "pig", icon: "🐷", name: "Свиньи и звери" },
    { id: "ru", icon: "🇷🇺", name: "Русские мемы" },
    { id: "mat", icon: "🤬", name: "С матом 18+" },
    { id: "war", icon: "💥", name: "Война и взрывы" },
    { id: "world", icon: "🌍", name: "Мировые мемы" },
    { id: "games", icon: "🎮", name: "Игры" },
    { id: "sfx", icon: "🔔", name: "Эффекты" },
  ];
  const CHAOS_MS = 700;

  const SOUNDS = window.SOUNDS || [];
  const $ = (id) => document.getElementById(id);
  const els = {
    grid: $("grid"), tabs: $("tabs"), search: $("search"), empty: $("empty"),
    count: $("count"), toast: $("toast"), random: $("random"), pigRandom: $("pigRandom"),
    stop: $("stop"), auto: $("auto"), autoDelay: $("autoDelay"), overlap: $("overlap"),
    volume: $("volume"), fab: $("fab"), actions: document.querySelector(".actions"),
  };

  // ---- persistent settings -------------------------------------------------
  const store = {
    get(key, fallback) {
      try {
        const v = JSON.parse(localStorage.getItem("mk:" + key));
        return v === null ? fallback : v;
      } catch (_) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem("mk:" + key, JSON.stringify(value)); } catch (_) { /* private mode */ }
    },
  };

  const state = {
    cat: store.get("cat", "all"),
    query: "",
    favs: new Set(store.get("favs", [])),
    volume: store.get("volume", 0.9),
    overlap: store.get("overlap", true),
    autoDelay: store.get("autoDelay", "3000"),
  };
  if (!CATS.some((c) => c.id === state.cat)) state.cat = "all";

  // ---- audio ---------------------------------------------------------------
  const blobUrls = new Map();
  function srcFor(id) {
    // The single-file build embeds every sound as base64 in window.SOUND_DATA.
    const data = window.SOUND_DATA && window.SOUND_DATA[id];
    if (!data) return "sounds/" + id + ".ogg";
    if (!blobUrls.has(id)) {
      const bin = atob(data);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      blobUrls.set(id, URL.createObjectURL(new Blob([bytes], { type: "audio/ogg" })));
    }
    return blobUrls.get(id);
  }

  const playing = new Map(); // Audio -> sound id
  const buttons = new Map(); // sound id -> {item, btn}

  // ---- native bridge (Android app keeps playing in the background) ---------
  let nativeActive = false;
  let nativeTimer = null;
  function syncNative() {
    if (!window.MemeApp) return;
    const on = playing.size > 0 || els.auto.checked;
    clearTimeout(nativeTimer);
    if (on === nativeActive) return;
    // Switch on at once; switch off a moment later so quick taps don't churn the service.
    nativeTimer = setTimeout(() => {
      nativeActive = on;
      window.MemeApp.setActive(on);
    }, on ? 0 : 1500);
  }
  window.memeStop = () => stopAll(true);

  function refreshPlaying(id) {
    const ui = buttons.get(id);
    if (!ui) return;
    let on = false;
    for (const sid of playing.values()) if (sid === id) { on = true; break; }
    ui.btn.classList.toggle("playing", on);
  }

  function finished(audio) {
    const id = playing.get(audio);
    playing.delete(audio);
    refreshPlaying(id);
    syncNative();
  }

  function play(id) {
    if (!state.overlap) stopAll(false);
    const audio = new Audio(srcFor(id));
    audio.volume = state.volume;
    playing.set(audio, id);
    refreshPlaying(id);
    syncNative();
    audio.addEventListener("ended", () => finished(audio));
    audio.addEventListener("error", () => finished(audio));
    const p = audio.play();
    if (p && p.catch) p.catch(() => finished(audio));
    return audio;
  }

  function stopAll(stopAuto = true) {
    for (const audio of [...playing.keys()]) {
      audio.pause();
      finished(audio);
    }
    if (stopAuto) setAuto(false);
  }

  // ---- filtering -----------------------------------------------------------
  const norm = (s) => s.toLowerCase().replace(/ё/g, "е");

  function visibleSounds() {
    const q = norm(state.query.trim());
    return SOUNDS.filter((s) => {
      if (state.cat === "fav" && !state.favs.has(s.id)) return false;
      if (state.cat !== "all" && state.cat !== "fav" && s.cat !== state.cat) return false;
      return !q || norm(s.title).includes(q);
    });
  }

  function applyFilter() {
    const visible = new Set(visibleSounds().map((s) => s.id));
    for (const [id, ui] of buttons) ui.item.hidden = !visible.has(id);
    els.empty.hidden = visible.size > 0;
    els.empty.textContent = state.cat === "fav" && !state.query
      ? "Тут пусто. Жми ☆ у звука, чтобы добавить его в избранное."
      : "Ничего не нашлось. Попробуй другое слово.";
  }

  // ---- random --------------------------------------------------------------
  const recent = [];
  function pickRandom(pool) {
    if (!pool.length) return null;
    const memory = Math.min(15, Math.floor(pool.length / 2));
    const fresh = pool.filter((s) => !recent.slice(-memory).includes(s.id));
    const from = fresh.length ? fresh : pool;
    const s = from[Math.floor(Math.random() * from.length)];
    recent.push(s.id);
    if (recent.length > 40) recent.shift();
    return s;
  }

  let nowItem = null;
  function playPicked(s, prefix) {
    if (!s) return null;
    const ui = buttons.get(s.id);
    if (nowItem) nowItem.classList.remove("now");
    if (ui) {
      nowItem = ui.item;
      nowItem.classList.add("now");
      ui.btn.classList.remove("flash");
      void ui.btn.offsetWidth; // restart the animation
      ui.btn.classList.add("flash");
    }
    toast(prefix + " " + s.title);
    return play(s.id);
  }

  function playRandom() {
    const pool = visibleSounds();
    return playPicked(pickRandom(pool.length ? pool : SOUNDS), "🎲");
  }

  // Only the actual squeals and oinks, not Peppa, pig songs or guinea pigs.
  const isSqueal = (t) => /свин|хрю/i.test(t) && !/пепп|сигма|морская/i.test(t);
  function playPig() {
    return playPicked(pickRandom(SOUNDS.filter((s) => s.cat === "pig" && isSqueal(s.title))), "🐷");
  }

  // ---- auto-random ---------------------------------------------------------
  let autoTimer = null;
  let autoRun = 0;

  function setAuto(on) {
    els.auto.checked = on;
    clearTimeout(autoTimer);
    autoRun++;
    syncNative();
    if (on) autoStep(autoRun);
  }

  function autoStep(run) {
    if (run !== autoRun || !els.auto.checked) return;
    const audio = playRandom();
    const next = () => {
      if (run !== autoRun) return;
      clearTimeout(autoTimer);
      autoTimer = setTimeout(() => autoStep(run), Number(state.autoDelay) || 0);
    };
    if (state.autoDelay === "chaos") {
      autoTimer = setTimeout(() => autoStep(run), CHAOS_MS);
    } else if (audio) {
      audio.addEventListener("ended", next, { once: true });
      audio.addEventListener("error", next, { once: true });
      audio.addEventListener("pause", next, { once: true });
    } else {
      next();
    }
  }

  // ---- toast ---------------------------------------------------------------
  let toastTimer = null;
  function toast(text) {
    els.toast.textContent = text;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { els.toast.hidden = true; }, 2200);
  }

  // ---- render --------------------------------------------------------------
  function renderTabs() {
    els.tabs.textContent = "";
    for (const c of CATS) {
      const n = c.id === "all" ? SOUNDS.length
        : c.id === "fav" ? state.favs.size
        : SOUNDS.filter((s) => s.cat === c.id).length;
      const b = document.createElement("button");
      b.className = "tab";
      b.setAttribute("aria-pressed", String(c.id === state.cat));
      b.textContent = c.icon + " " + c.name;
      const small = document.createElement("small");
      small.textContent = n;
      b.append(small);
      b.addEventListener("click", () => {
        state.cat = c.id;
        store.set("cat", c.id);
        renderTabs();
        applyFilter();
        window.scrollTo({ top: 0 });
      });
      els.tabs.append(b);
    }
  }

  function renderGrid() {
    const frag = document.createDocumentFragment();
    for (const s of SOUNDS) {
      const item = document.createElement("div");
      item.className = "item";

      const btn = document.createElement("button");
      btn.className = "btn";
      btn.style.setProperty("--c", "var(--" + s.cat + ")");
      btn.setAttribute("aria-label", s.title);
      btn.addEventListener("click", () => {
        if (nowItem) nowItem.classList.remove("now");
        play(s.id);
      });

      const fav = document.createElement("button");
      fav.className = "fav";
      fav.textContent = "⭐";
      fav.title = "В избранное";
      fav.setAttribute("aria-pressed", String(state.favs.has(s.id)));
      fav.addEventListener("click", () => {
        if (state.favs.has(s.id)) state.favs.delete(s.id); else state.favs.add(s.id);
        fav.setAttribute("aria-pressed", String(state.favs.has(s.id)));
        store.set("favs", [...state.favs]);
        renderTabs();
        if (state.cat === "fav") applyFilter();
      });

      const label = document.createElement("div");
      label.className = "label";
      label.textContent = s.title;

      item.append(btn, fav, label);
      frag.append(item);
      buttons.set(s.id, { item, btn });
    }
    els.grid.append(frag);
  }

  // ---- wiring --------------------------------------------------------------
  function init() {
    els.count.textContent = SOUNDS.length + " звуков";
    // Sounds are Opus: every Android/desktop browser plays it; very old Safari does not.
    if (!new Audio().canPlayType('audio/ogg; codecs="opus"')) {
      document.body.insertAdjacentHTML("afterbegin",
        '<p class="warn">Этот браузер не умеет играть звуки (формат Opus). ' +
        "Открой файл в Chrome, Edge, Firefox или Яндекс Браузере.</p>");
    }
    els.volume.value = state.volume;
    els.overlap.checked = state.overlap;
    if (![...els.autoDelay.options].some((o) => o.value === state.autoDelay)) state.autoDelay = "3000";
    els.autoDelay.value = state.autoDelay;

    renderTabs();
    renderGrid();
    applyFilter();

    els.random.addEventListener("click", playRandom);
    els.pigRandom.addEventListener("click", playPig);
    els.stop.addEventListener("click", () => stopAll(true));
    $("fabRandom").addEventListener("click", playRandom);
    $("fabPig").addEventListener("click", playPig);
    $("fabStop").addEventListener("click", () => stopAll(true));
    // Floating buttons appear once the big ones scroll out of view.
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(([e]) => { els.fab.hidden = e.isIntersecting; })
        .observe(els.actions);
    }
    els.auto.addEventListener("change", () => setAuto(els.auto.checked));
    els.autoDelay.addEventListener("change", () => {
      state.autoDelay = els.autoDelay.value;
      store.set("autoDelay", state.autoDelay);
      if (els.auto.checked) setAuto(true);
    });
    els.overlap.addEventListener("change", () => {
      state.overlap = els.overlap.checked;
      store.set("overlap", state.overlap);
    });
    els.volume.addEventListener("input", () => {
      state.volume = Number(els.volume.value);
      store.set("volume", state.volume);
      for (const audio of playing.keys()) audio.volume = state.volume;
    });
    els.search.addEventListener("input", () => {
      state.query = els.search.value;
      applyFilter();
    });

    document.addEventListener("keydown", (e) => {
      if (e.target === els.search || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "r" || k === "к" || k === " ") { e.preventDefault(); playRandom(); }
      else if (k === "p" || k === "з") playPig();
      else if (k === "escape" || k === "s" || k === "ы") stopAll(true);
    });
  }

  init();
})();
