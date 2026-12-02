import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";
import { bootPuzzle } from "./puzzle.js";

const ADMIN_USERNAME = "EstherHadassa";
const ADMIN_PASSWORD = "12345678";
const ADMIN_SESSION_KEY = "hadassa-host-access";
const pages = [...document.querySelectorAll("[data-page]")];
const pageNames = new Set(pages.map((page) => page.dataset.page));
const isConfigured = Boolean(SUPABASE_URL.trim() && SUPABASE_ANON_KEY.trim());
const introOverlay = document.getElementById("opening-video");
const introVideo = document.getElementById("opening-player");
const introSkip = document.getElementById("opening-skip");
const introSound = document.getElementById("opening-sound");
const openingMusic = document.getElementById("opening-music");
const transitionOverlay = document.getElementById("magic-transition");
let supabaseClient = null;
let realtimeChannel = null;
let confirmations = [];
let adminUser = sessionStorage.getItem(ADMIN_SESSION_KEY) === "yes";
let transitionBusy = false;
let introFinished = false;

const artworkMap = {
  background: "./assets/background.webp",
  "barra-inferior": "./assets/barra-inferior.webp",
  carrinho: "./assets/carrinho.webp",
  castelo: "./assets/animated/castelo.gif",
  coroa: "./assets/coroa.webp",
  "flores-esquerda": "./assets/flores-esquerda.webp",
  "flores-direita": "./assets/flores-direita.webp",
  laco: "./assets/animated/laco.gif",
  textos: "./assets/textos.webp"
};

function applyArtworkSources() {
  Object.entries(artworkMap).forEach(([name, src]) => {
    document.querySelectorAll(`[data-layer="${name}"]`).forEach((image) => {
      image.src = src;
      image.decoding = "async";
    });
  });
}

function replayLayers(page) {
  if (!page) return;
  page.classList.remove("play-layers", "is-entering");
  void page.offsetWidth;
  page.classList.add("play-layers", "is-entering");

  const poster = page.querySelector(".invite-poster");
  if (poster) {
    poster.classList.remove("is-playing");
    void poster.offsetWidth;
    poster.classList.add("is-playing");
  }

  window.setTimeout(() => page.classList.remove("is-entering"), 950);
}

function showPage(name) {
  if (!pageNames.has(name)) return;
  if (name === "admin" && !adminUser) name = "admin-login";
  pages.forEach((page) => {
    const active = page.dataset.page === name;
    page.hidden = !active;
    page.classList.toggle("is-active", active);
    page.setAttribute("aria-hidden", String(!active));
  });
  const activePage = pages.find((page) => page.dataset.page === name);
  if (activePage) replayLayers(activePage);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function playTransition(callback, { withCarriage = false } = {}) {
  if (!transitionOverlay) {
    callback();
    return;
  }

  transitionBusy = true;
  const currentPage = pages.find((page) => page.classList.contains("is-active"));
  currentPage?.classList.remove("is-entering");
  currentPage?.classList.add("is-leaving");

  transitionOverlay.classList.remove("is-active", "with-carriage");
  void transitionOverlay.offsetWidth;
  if (withCarriage) transitionOverlay.classList.add("with-carriage");
  transitionOverlay.classList.add("is-active");

  // A página atual começa a desaparecer antes da cortina mágica revelar a próxima.
  window.setTimeout(callback, withCarriage ? 620 : 520);
  window.setTimeout(() => {
    transitionOverlay.classList.remove("is-active", "with-carriage");
    currentPage?.classList.remove("is-leaving");
    transitionBusy = false;
  }, withCarriage ? 3350 : 1700);
}

function navigate(name, options = {}) {
  if (!pageNames.has(name)) return;
  if (transitionBusy && !options.force) return;
  const withCarriage = options.withCarriage ?? ["rsvp", "gifts"].includes(name);
  playTransition(() => showPage(name), { withCarriage });
}

function setFeedback(element, message, type = "error") {
  if (!element) return;
  element.textContent = message;
  element.classList.toggle("success", type === "success");
}

function setBusy(button, busy, label) {
  if (!button) return;
  button.disabled = busy;
  button.classList.toggle("is-busy", busy);
  if (busy) {
    button.dataset.originalText = button.textContent.trim();
    button.textContent = label || "Aguarde...";
  } else if (button.dataset.originalText) {
    button.textContent = button.dataset.originalText;
    delete button.dataset.originalText;
  }
}

async function getSupabase() {
  if (!isConfigured) throw new Error("O armazenamento compartilhado ainda não foi conectado.");
  if (supabaseClient) return supabaseClient;
  const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
  supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  return supabaseClient;
}

function formatDate(value) {
  try { return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value)); }
  catch { return "Data não disponível"; }
}

function setLiveStatus(message, online = false) {
  const status = document.getElementById("live-status");
  const dot = document.querySelector(".live-dot");
  if (status) status.textContent = message;
  if (dot) {
    dot.style.background = online ? "#8eb58d" : "#d6a36f";
    dot.style.boxShadow = online ? "0 0 0 4px rgba(142,181,141,.13)" : "0 0 0 4px rgba(214,163,111,.13)";
  }
}

function renderGuestList() {
  const list = document.getElementById("guest-list");
  const count = document.getElementById("confirmation-count");
  if (!list || !count) return;
  confirmations.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  count.textContent = String(confirmations.length);
  list.replaceChildren();
  if (!confirmations.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    const heart = document.createElement("span"); heart.textContent = "♡";
    const message = document.createElement("p"); message.textContent = "Ainda não há confirmações. Quando alguém confirmar, aparecerá aqui.";
    empty.append(heart, message); list.append(empty); return;
  }
  confirmations.forEach((entry, index) => {
    const row = document.createElement("article"); row.className = "guest-row";
    const number = document.createElement("span"); number.className = "guest-index"; number.textContent = String(index + 1).padStart(2, "0");
    const details = document.createElement("div"); details.className = "guest-details";
    const name = document.createElement("span"); name.className = "guest-name"; name.textContent = entry.names;
    const date = document.createElement("span"); date.className = "guest-date"; date.textContent = `Confirmado em ${formatDate(entry.created_at)}`;
    details.append(name, date);
    const heart = document.createElement("span"); heart.className = "guest-heart"; heart.textContent = "♡";
    row.append(number, details, heart); list.append(row);
  });
}

function mergeConfirmation(entry) {
  if (!entry?.id || confirmations.some((item) => item.id === entry.id)) return;
  confirmations.push(entry);
  renderGuestList();
}

async function loadConfirmations() {
  const client = await getSupabase();
  setLiveStatus("Conectando...");
  if (realtimeChannel) await client.removeChannel(realtimeChannel);
  realtimeChannel = client
    .channel("hadassa-confirmations-live")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "confirmations" }, (payload) => mergeConfirmation(payload.new))
    .subscribe((status) => {
      if (status === "SUBSCRIBED") setLiveStatus("Ao vivo", true);
      else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") setLiveStatus("Reconectando...");
    });
  const { data, error } = await client.from("confirmations").select("id,names,created_at").order("created_at", { ascending: true });
  if (error) throw error;
  confirmations = [];
  (data || []).forEach(mergeConfirmation);
}

function finishOpeningIntro() {
  if (!introOverlay || introFinished) return;
  introFinished = true;
  introOverlay.classList.add("is-leaving");
  playTransition(() => {
    introOverlay.classList.remove("is-active", "is-leaving");
    introOverlay.hidden = true;
    showPage(adminUser && isConfigured ? "admin" : "home");
    if (adminUser && isConfigured) loadConfirmations().catch((error) => { console.error(error); setLiveStatus("Falha ao conectar"); });
  }, { withCarriage: false });
}

function startOpeningMusic() {
  if (!openingMusic) return;
  openingMusic.volume = 0.72;
  const playback = openingMusic.play();
  if (playback && typeof playback.then === "function") {
    playback.then(() => {
      introSound?.classList.add("music-playing");
      if (introSound) introSound.textContent = "♫ Música ligada";
      introOverlay?.classList.remove("music-needs-touch");
    }).catch(() => {
      introOverlay?.classList.add("music-needs-touch");
      if (introSound) introSound.textContent = "♫ Ativar música";
    });
  }
}

function revealOpeningVideo() {
  if (!introOverlay || !introVideo) { finishOpeningIntro(); return; }
  introOverlay.hidden = false;
  introOverlay.classList.remove("is-leaving", "needs-interaction");
  introOverlay.classList.add("is-active");
  introVideo.currentTime = 0;
  const playback = introVideo.play();
  if (playback && typeof playback.catch === "function") playback.catch(() => introOverlay.classList.add("needs-interaction"));
}

function bootOpeningVideo() {
  if (!introVideo) return;
  introVideo.addEventListener("ended", finishOpeningIntro, { once: true });
  introSkip?.addEventListener("click", finishOpeningIntro);
  introSound?.addEventListener("click", startOpeningMusic);
  introOverlay?.addEventListener("click", (event) => {
    if (event.target.closest(".opening-video__button")) return;
    if (introVideo.paused) {
      introOverlay.classList.remove("needs-interaction");
      const playback = introVideo.play();
      if (playback && typeof playback.catch === "function") playback.catch(() => introOverlay.classList.add("needs-interaction"));
    }
    if (openingMusic?.paused) startOpeningMusic();
  });
}

// Navegação entre páginas.
document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-go]");
  if (button) navigate(button.dataset.go);
});
document.getElementById("admin-open")?.addEventListener("click", () => navigate(adminUser ? "admin" : "admin-login", { withCarriage: false }));

// Envio público: cada confirmação cria uma nova linha no banco compartilhado.
document.getElementById("rsvp-form")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const feedback = document.getElementById("rsvp-feedback");
  const submit = document.getElementById("rsvp-submit");
  const values = new FormData(form);
  if (String(values.get("website") || "").trim()) return;
  const names = String(values.get("names") || "").trim().replace(/\s+/g, " ");
  if (names.length < 2 || names.length > 200) { setFeedback(feedback, "Informe os nomes (de 2 a 200 caracteres)."); return; }
  if (!isConfigured) { setFeedback(feedback, "O convite ainda não está conectado ao armazenamento compartilhado. O envio não foi registrado."); return; }
  setBusy(submit, true, "Enviando com carinho..."); setFeedback(feedback, "");
  try {
    const client = await getSupabase();
    const { error } = await client.from("confirmations").insert({ names, confirmation_text: "Confirmo minha presença" });
    if (error) throw error;
    form.reset(); navigate("thanks", { withCarriage: false });
  } catch (error) {
    console.error(error); setFeedback(feedback, "Não foi possível registrar agora. Tente novamente em instantes.");
  } finally { setBusy(submit, false); }
});

// Login visual simples solicitado pelo anfitrião. Não é autenticação segura: os dados estão no código público.
document.getElementById("admin-form")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const feedback = document.getElementById("admin-feedback");
  const submit = document.getElementById("admin-submit");
  const values = new FormData(form);
  const username = String(values.get("username") || "").trim();
  const password = String(values.get("password") || "");
  if (username !== ADMIN_USERNAME || password !== ADMIN_PASSWORD) { setFeedback(feedback, "Usuário ou senha incorretos."); return; }
  if (!isConfigured) { setFeedback(feedback, "O acesso está correto, mas falta conectar o banco compartilhado para carregar a lista."); return; }
  setBusy(submit, true, "Abrindo lista..."); setFeedback(feedback, "");
  try {
    adminUser = true; sessionStorage.setItem(ADMIN_SESSION_KEY, "yes"); form.reset(); showPage("admin");
    confirmations = []; renderGuestList(); await loadConfirmations();
  } catch (error) {
    console.error(error); setFeedback(feedback, "Não foi possível carregar a lista. Verifique a conexão do banco.");
    adminUser = false; sessionStorage.removeItem(ADMIN_SESSION_KEY); showPage("admin-login");
  } finally { setBusy(submit, false); }
});

document.getElementById("admin-logout")?.addEventListener("click", async () => {
  if (supabaseClient && realtimeChannel) await supabaseClient.removeChannel(realtimeChannel);
  realtimeChannel = null; confirmations = []; adminUser = false; sessionStorage.removeItem(ADMIN_SESSION_KEY); navigate("invite", { withCarriage: false });
});

applyArtworkSources();
showPage("home");
bootOpeningVideo();
bootPuzzle({
  overlay: document.getElementById("puzzle-intro"),
  art: document.getElementById("puzzle-art"),
  maskCanvas: document.getElementById("puzzle-mask"),
  effectsCanvas: document.getElementById("puzzle-effects"),
  transitionOverlay,
  startMusic: startOpeningMusic,
  playTransition,
  revealVideo: revealOpeningVideo
});
