import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

const ADMIN_USERNAME = "EstherHadassa";
const ADMIN_PASSWORD = "12345678";
const SESSION_KEY = "hadassa-host-access";
const pages = [...document.querySelectorAll("[data-page]")];
let client = null;
let channel = null;
let adminOpen = sessionStorage.getItem(SESSION_KEY) === "yes";
let confirmations = [];
const configured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

function replayArtwork(target) {
  if (!target) return;
  target.querySelectorAll(".artwork-scene").forEach(scene => {
    scene.classList.remove("is-playing");
    void scene.offsetWidth;
    scene.classList.add("is-playing");
  });
}

const magicTransition = document.createElement("div");
magicTransition.className = "magic-transition";
magicTransition.setAttribute("aria-hidden", "true");
magicTransition.innerHTML = Array.from({length:14},(_,i)=>`<span class="magic-spark spark-${i+1}">${i%4===0?"♡":"✦"}</span>`).join("");
document.body.append(magicTransition);

const introScreen = document.getElementById("intro-screen");
const introVideo = document.getElementById("intro-video");
const introPlayButton = document.getElementById("intro-play");
const introSoundButton = document.getElementById("intro-sound");
const introSkipButton = document.getElementById("intro-skip");
let introRunning = Boolean(introScreen && introVideo);

function finishIntro() {
  if (!introRunning) return;
  introRunning = false;
  introScreen.classList.add("is-ending");
  magicTransition.classList.remove("active");
  void magicTransition.offsetWidth;
  magicTransition.classList.add("active");
  const home = pages.find(page => page.dataset.page === "home");
  window.setTimeout(() => {
    introScreen.hidden = true;
    introScreen.classList.remove("is-ending","intro-revealing","needs-tap");
    if (home) showPage(home);
  }, 350);
  window.setTimeout(() => magicTransition.classList.remove("active"), 1120);
}

function startIntroVideo() {
  if (!introRunning) return;
  introVideo.play().then(() => {
    if (introPlayButton) introPlayButton.hidden = true;
  }).catch(() => {
    introScreen.classList.add("needs-tap");
    if (introPlayButton) introPlayButton.hidden = false;
  });
}

if (introRunning) {
  introVideo.addEventListener("ended", finishIntro, {once:true});
  introVideo.addEventListener("error", () => {
    const loading = document.getElementById("intro-loading");
    if (loading) loading.textContent = "Não foi possível carregar o vídeo. Toque em pular para continuar.";
    if (introSkipButton) introSkipButton.hidden = false;
  }, {once:true});
  introPlayButton?.addEventListener("click", startIntroVideo);
  introSkipButton?.addEventListener("click", finishIntro);
  introSoundButton?.addEventListener("click", () => {
    introVideo.muted = !introVideo.muted;
    introSoundButton.textContent = introVideo.muted ? "♫ Ativar som" : "♫ Som ligado";
    if (introVideo.paused) startIntroVideo();
  });
  window.setTimeout(startIntroVideo, 720);
}

let navigationBusy = false;
let lastResumeAt = 0;

function showPage(target) {
  pages.forEach(page => {
    page.hidden = page !== target;
    page.classList.remove("is-leaving","is-entering");
    page.classList.toggle("active",page === target);
  });
  target.classList.add("is-entering");
  replayArtwork(target);
  const poster = target.querySelector(".invite-poster");
  if (poster) {
    poster.classList.remove("is-playing");
    void poster.offsetWidth;
    poster.classList.add("is-playing");
  }
  window.scrollTo({top:0,behavior:"auto"});
  window.setTimeout(() => target.classList.remove("is-entering"),950);
}

function runMagicTransition(target) {
  if (!target || navigationBusy) return;
  navigationBusy = true;

  const current = pages.find(page => !page.hidden);
  current?.classList.remove("is-entering");
  current?.classList.add("is-leaving");

  magicTransition.classList.remove("active");
  void magicTransition.offsetWidth;
  magicTransition.classList.add("active");

  window.setTimeout(() => showPage(target),340);
  window.setTimeout(() => {
    magicTransition.classList.remove("active");
    current?.classList.remove("is-leaving");
    navigationBusy = false;
  },1050);
}

function go(name) {
  const target = pages.find(page => page.dataset.page === name);
  if (!target) return;
  runMagicTransition(target);
}

// Ao abrir, reabrir ou voltar do segundo plano, a página reapresenta a animação.
// O efeito também funciona quando o navegador restaura a página sem recarregá-la.
function replayAfterResume() {
  if (document.visibilityState === "hidden" || navigationBusy || introRunning) return;
  const now = Date.now();
  if (now - lastResumeAt < 1200) return;
  lastResumeAt = now;
  const current = pages.find(page => !page.hidden);
  if (current) runMagicTransition(current);
}

window.addEventListener("pageshow",replayAfterResume);
document.addEventListener("visibilitychange",() => {
  if (document.visibilityState !== "visible") return;
  if (introRunning) {
    if (introVideo.paused) startIntroVideo();
    return;
  }
  replayAfterResume();
});
document.addEventListener("click", e => {
  const button = e.target.closest("[data-go]");
  if (button) go(button.dataset.go);
});
document.getElementById("admin-open")?.addEventListener("click", () => go(adminOpen ? "admin" : "login"));

function feedback(id, message, success = false) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = message;
  el.classList.toggle("success", success);
}
function busy(button, state, label) {
  if (!button) return;
  if (state) { button.dataset.oldHTML = button.innerHTML; button.disabled = true; button.textContent = label; }
  else { button.disabled = false; if (button.dataset.oldHTML) button.innerHTML = button.dataset.oldHTML; delete button.dataset.oldHTML; }
}
async function db() {
  if (!configured) throw new Error("O armazenamento compartilhado ainda não foi conectado.");
  if (!client) {
    const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
    client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  }
  return client;
}
function setLive(text, online = false) {
  const el = document.getElementById("live-status");
  if (el) { el.textContent = text; el.style.color = online ? "#668d72" : "#bd927f"; }
}
function render() {
  const list = document.getElementById("guest-list");
  const count = document.getElementById("confirmation-count");
  if (!list || !count) return;
  confirmations.sort((a,b) => new Date(a.created_at) - new Date(b.created_at));
  count.textContent = String(confirmations.length);
  list.replaceChildren();
  if (!confirmations.length) {
    const p = document.createElement("p"); p.className = "empty"; p.textContent = "Ainda não há confirmações."; list.append(p); return;
  }
  confirmations.forEach((entry, index) => {
    const row = document.createElement("article"); row.className = "guest-row";
    const num = document.createElement("b"); num.textContent = String(index + 1).padStart(2,"0");
    const details = document.createElement("div");
    const name = document.createElement("b"); name.textContent = entry.names;
    const date = document.createElement("small");
    date.textContent = "Confirmado em " + new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short"}).format(new Date(entry.created_at));
    details.append(name,date);
    const heart = document.createElement("em"); heart.textContent = "♡";
    row.append(num,details,heart); list.append(row);
  });
}
function addConfirmation(entry) {
  if (!entry?.id || confirmations.some(item => item.id === entry.id)) return;
  confirmations.push(entry);
  render();
}
async function loadConfirmations() {
  const c = await db();
  setLive("Conectando...");
  if (channel) await c.removeChannel(channel);
  channel = c.channel("hadassa-confirmations")
    .on("postgres_changes",{event:"INSERT",schema:"public",table:"confirmations"},payload => addConfirmation(payload.new))
    .subscribe(status => {
      if (status === "SUBSCRIBED") setLive("● Ao vivo",true);
      else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") setLive("Reconectando...");
    });
  const {data,error} = await c.from("confirmations").select("id,names,created_at").order("created_at",{ascending:true});
  if (error) throw error;
  (data || []).forEach(addConfirmation);
}

// Qualquer convidado pode inserir uma nova confirmação. Cada envio vira uma linha.
document.getElementById("rsvp-form")?.addEventListener("submit",async e => {
  e.preventDefault();
  const form=e.currentTarget, values=new FormData(form);
  if (String(values.get("website")||"").trim()) return;
  const names=String(values.get("names")||"").trim().replace(/\s+/g," ");
  if (names.length<2 || names.length>200) { feedback("rsvp-feedback","Informe os nomes (de 2 a 200 caracteres)."); return; }
  if (!configured) { feedback("rsvp-feedback","O banco compartilhado ainda não foi conectado. O envio não foi registrado."); return; }
  const button=document.getElementById("rsvp-submit");
  busy(button,true,"Enviando...");
  feedback("rsvp-feedback","");
  try {
    const c=await db();
    const {error}=await c.from("confirmations").insert({names,confirmation_text:"Confirmo minha presença"});
    if(error) throw error;
    form.reset(); go("thanks");
  } catch(error) {
    console.error(error); feedback("rsvp-feedback","Não foi possível registrar agora. Tente novamente.");
  } finally { busy(button,false); }
});

// Login propositalmente simples/fake: apenas libera a tela do painel neste navegador.
document.getElementById("admin-form")?.addEventListener("submit",async e => {
  e.preventDefault();
  const form=e.currentTarget, values=new FormData(form);
  const username=String(values.get("username")||"").trim();
  const password=String(values.get("password")||"");
  if(username!==ADMIN_USERNAME || password!==ADMIN_PASSWORD) { feedback("admin-feedback","Usuário ou senha incorretos."); return; }
  if(!configured) { feedback("admin-feedback","Login correto. Falta conectar o banco para carregar a lista compartilhada."); return; }
  const button=document.getElementById("admin-submit");
  busy(button,true,"Abrindo lista...");
  feedback("admin-feedback","");
  try {
    adminOpen=true; sessionStorage.setItem(SESSION_KEY,"yes"); form.reset(); go("admin");
    confirmations=[]; render(); await loadConfirmations();
  } catch(error) {
    console.error(error); adminOpen=false; sessionStorage.removeItem(SESSION_KEY); go("login");
    feedback("admin-feedback","Não foi possível carregar as confirmações. Verifique o banco.");
  } finally { busy(button,false); }
});
document.getElementById("admin-logout")?.addEventListener("click",async()=>{
  if(client && channel) await client.removeChannel(channel);
  channel=null; confirmations=[]; adminOpen=false; sessionStorage.removeItem(SESSION_KEY); go("invite");
});

// Mantém a sessão visual no mesmo navegador e recarrega a lista centralizada.
if(adminOpen && configured) {
  go("admin");
  loadConfirmations().catch(error=>{console.error(error);setLive("Falha ao conectar");});
}

// A arte agora é composta diretamente pelos PNGs originais no HTML.
