import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";
const pages=[...document.querySelectorAll("[data-page]")];
let client=null,adminUser=null,channel=null,confirmations=[];
const configured=Boolean(SUPABASE_URL&&SUPABASE_ANON_KEY);
function go(name){const target=pages.find(p=>p.dataset.page===name);if(!target)return;pages.forEach(p=>{p.hidden=p!==target;p.classList.toggle("active",p===target)});window.scrollTo({top:0,behavior:"smooth"})}
document.addEventListener("click",e=>{const b=e.target.closest("[data-go]");if(b)go(b.dataset.go)});
document.getElementById("admin-open").addEventListener("click",()=>go(adminUser?"admin":"login"));
async function db(){if(!configured)throw new Error("O banco de dados ainda não foi conectado. Falta configurar o Supabase.");if(!client){const {createClient}=await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");client=createClient(SUPABASE_URL,SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}})}return client}
function feedback(id,msg,ok=false){const el=document.getElementById(id);if(el){el.textContent=msg;el.classList.toggle("success",ok)}}
function busy(btn,on,label){if(!btn)return;if(on){btn.dataset.old=btn.textContent;btn.disabled=true;btn.textContent=label}else{btn.disabled=false;if(btn.dataset.old)btn.textContent=btn.dataset.old;delete btn.dataset.old}}
document.getElementById("rsvp-form").addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget,data=new FormData(f);if(data.get("website"))return;const names=String(data.get("names")||"").trim().replace(/\s+/g," ");if(names.length<2){feedback("rsvp-feedback","Informe pelo menos um nome.");return}if(names.length>200){feedback("rsvp-feedback","O limite é de 200 caracteres.");return}const btn=document.getElementById("rsvp-submit");busy(btn,true,"Enviando com carinho...");feedback("rsvp-feedback","");try{const c=await db();const {error}=await c.from("confirmations").insert({names,confirmation_text:"Confirmo minha presença"});if(error)throw error;f.reset();go("thanks")}catch(err){feedback("rsvp-feedback",err.message||"Não foi possível registrar. Tente novamente.")}finally{busy(btn,false)}});
async function allowed(c){const {data,error}=await c.rpc("is_hadassa_admin");return !error&&data===true}
function render(){const list=document.getElementById("guest-list");document.getElementById("confirmation-count").textContent=String(confirmations.length);list.replaceChildren();if(!confirmations.length){const p=document.createElement("p");p.className="empty";p.textContent="Ainda não há confirmações.";list.append(p);return}confirmations.forEach((x,i)=>{const row=document.createElement("article");row.className="guest-row";const n=document.createElement("b");n.textContent=String(i+1).padStart(2,"0");const d=document.createElement("div");const name=document.createElement("b");name.textContent=x.names;const date=document.createElement("small");date.textContent="Confirmado em "+new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short"}).format(new Date(x.created_at));d.append(name,date);const heart=document.createElement("em");heart.textContent="♡";row.append(n,d,heart);list.append(row)})}
async function load(){const c=await db();const {data,error}=await c.from("confirmations").select("id,names,created_at").order("created_at",{ascending:false});if(error)throw error;confirmations=data||[];render();if(channel)c.removeChannel(channel);channel=c.channel("hadassa-confirmations").on("postgres_changes",{event:"INSERT",schema:"public",table:"confirmations"},payload=>{if(!confirmations.some(x=>x.id===payload.new.id)){confirmations.unshift(payload.new);render()}}).subscribe(status=>{document.getElementById("live-status").textContent=status==="SUBSCRIBED"?"● Ao vivo":"Reconectando..."})}
document.getElementById("admin-form").addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget,d=new FormData(f),btn=document.getElementById("admin-submit");busy(btn,true,"Verificando...");feedback("admin-feedback","");try{const c=await db();const {data,error}=await c.auth.signInWithPassword({email:String(d.get("username")).trim(),password:String(d.get("password"))});if(error)throw error;if(!await allowed(c)){await c.auth.signOut();throw new Error("Esta conta não está autorizada a visualizar a lista.")}adminUser=data.user;f.reset();go("admin");await load()}catch(err){feedback("admin-feedback",err.message==="Esta conta não está autorizada a visualizar a lista."?err.message:"Usuário ou senha incorretos. Confira também se o Supabase foi configurado.")}finally{busy(btn,false)}});
document.getElementById("admin-logout").addEventListener("click",async()=>{if(client){if(channel)await client.removeChannel(channel);await client.auth.signOut()}channel=null;adminUser=null;confirmations=[];go("invite")});
(async()=>{if(!configured)return;try{const c=await db();const {data}=await c.auth.getSession();if(data.session&&await allowed(c)){adminUser=data.session.user;go("admin");await load()}}catch(e){console.warn(e)}})();
// Carrega a arte WebP a partir das partes de texto armazenadas no próprio repositório.
// Assim o GitHub Pages pode servir o convite sem servidor local ou etapa de build.
(async function loadInvitationArtwork(){
  try {
    const files=["01.txt","02.txt","03.txt","04.txt","05.txt","06.txt"];
    const parts=await Promise.all(files.map(async file=>{
      const response=await fetch("./assets/convite-parts/"+file);
      if(!response.ok) throw new Error("Não foi possível carregar a arte do convite.");
      return (await response.text()).trim();
    }));
    const imageUrl="data:image/webp;base64,"+parts.join("");
    document.querySelectorAll("[data-invite-art]").forEach(image=>{image.src=imageUrl;});
  } catch(error) {
    console.error("Erro ao carregar a ilustração do convite.",error);
  }
})();
