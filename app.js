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

function go(name) {
  const target = pages.find(p => p.dataset.page === name);
  if (!target) return;
  pages.forEach(p => { p.hidden = p !== target; p.classList.toggle("active", p === target); });
  window.scrollTo({ top: 0, behavior: "smooth" });
}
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
  if (state) { button.dataset.oldText = button.textContent; button.disabled = true; button.textContent = label; }
  else { button.disabled = false; if (button.dataset.oldText) button.textContent = button.dataset.oldText; delete button.dataset.oldText; }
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

// Mantém a arte atual enquanto os assets individuais são integrados.
(async function loadInvitationArtwork(){
  try {
    const files=["01.txt","02.txt","03.txt","04.txt","05.txt","06.txt"];
    const parts=await Promise.all(files.map(async file=>{
      const response=await fetch("./assets/convite-parts/"+file);
      if(!response.ok) throw new Error("Não foi possível carregar a arte.");
      return (await response.text()).trim();
    }));
    const src="data:image/webp;base64,"+parts.join("");
    document.querySelectorAll("[data-invite-art]").forEach(img=>img.src=src);
  } catch(error) { console.error("Erro ao carregar a arte do convite.",error); }
})();
