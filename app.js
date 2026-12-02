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
  if (name === "invite") {
    const scene = document.getElementById("invite-scene");
    if (scene) { scene.classList.remove("playing"); void scene.offsetWidth; scene.classList.add("playing"); }
  }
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

// Reconstrói a arte em camadas a partir da imagem final e do fundo original.
// O convite completo é usado somente como fonte de pixels: ele nunca é exibido achatado.
(async function buildLayeredArtwork(){
  const names=["01.txt","02.txt","03.txt","04.txt","05.txt","06.txt"];
  try {
    const chunks=await Promise.all(names.map(async name=>{
      const response=await fetch("./assets/convite-parts/"+name);
      if(!response.ok) throw new Error("Falha ao carregar a referência visual.");
      return (await response.text()).trim();
    }));
    const composite=new Image();
    composite.src="data:image/webp;base64,"+chunks.join("");
    await composite.decode();

    const background=new Image();
    background.src="./assets/layers/background.webp";
    await background.decode();

    const width=400,height=533;
    const sourceCanvas=document.createElement("canvas");
    sourceCanvas.width=width; sourceCanvas.height=height;
    const sourceContext=sourceCanvas.getContext("2d",{willReadFrequently:true});
    sourceContext.drawImage(composite,0,0,width,height);
    const source=sourceContext.getImageData(0,0,width,height);

    const backgroundCanvas=document.createElement("canvas");
    backgroundCanvas.width=width; backgroundCanvas.height=height;
    const backgroundContext=backgroundCanvas.getContext("2d",{willReadFrequently:true});
    backgroundContext.drawImage(background,0,0,width,height);
    const base=backgroundContext.getImageData(0,0,width,height);

    // Cada região vira uma camada independente; as regiões posteriores ficam por cima.
    const regions=[
      {name:"crown",box:[130,0,270,85]},
      {name:"text",box:[70,80,330,345]},
      {name:"castle",box:[0,225,145,405]},
      {name:"carriage",box:[255,280,400,420]},
      {name:"banner",box:[0,440,400,525]},
      {name:"flowers-left",box:[0,380,150,490]},
      {name:"flowers-right",box:[250,390,400,490]},
      {name:"bow",box:[135,420,265,533]}
    ];
    const owner=new Int8Array(width*height);
    owner.fill(-1);
    regions.forEach((region,index)=>{
      const [x1,y1,x2,y2]=region.box;
      for(let y=y1;y<y2;y++) for(let x=x1;x<x2;x++) owner[y*width+x]=index;
    });

    const outputs=regions.map(()=>new ImageData(width,height));
    const src=source.data, bg=base.data;
    for(let pixel=0;pixel<width*height;pixel++){
      const i=pixel*4, regionIndex=owner[pixel];
      if(regionIndex<0) continue;
      const diff=Math.max(Math.abs(src[i]-bg[i]),Math.abs(src[i+1]-bg[i+1]),Math.abs(src[i+2]-bg[i+2]));
      if(diff<45) continue;
      const out=outputs[regionIndex].data;
      out[i]=src[i]; out[i+1]=src[i+1]; out[i+2]=src[i+2];
      out[i+3]=Math.min(255,Math.max(0,(diff-30)*12));
    }

    regions.forEach((region,index)=>{
      const canvas=document.createElement("canvas");
      canvas.width=width; canvas.height=height;
      canvas.getContext("2d").putImageData(outputs[index],0,0);
      document.querySelectorAll('[data-layer="'+region.name+'"]').forEach(img=>{
        img.src=canvas.toDataURL("image/png");
      });
    });
    document.querySelectorAll(".invite-scene").forEach(scene=>{
      scene.classList.remove("playing");
      void scene.offsetWidth;
      scene.classList.add("playing");
    });
  } catch(error) {
    console.error("Não foi possível separar as camadas do convite:",error);
    const status=document.getElementById("artwork-status");
    if(status) status.textContent="Não foi possível carregar a arte do convite. Atualize a página.";
  }
})();
