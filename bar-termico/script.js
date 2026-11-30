/* =====================================================================
   BAR TÉRMICO — 6 clientes com dificuldade crescente
   Cada fase é um cliente (retrato estático em img/NivelN.jpeg) que pede
   uma bebida numa temperatura. Quanto mais perto, mais dinheiro.
   Da fase 1 à 6 a pressão aumenta: menos tolerância, copo enche mais
   rápido e surgem perturbações durante o enchimento.

   >>> PARA AJUSTAR A DIFICULDADE, EDITE SÓ A TABELA FASES ABAIXO <<<
   Campos de cada fase:
     name, tag   nome e apelido do cliente (troque à vontade)
     img         retrato ESTÁTICO da fase
     order       pedido [nome, °C]
     hot, cold   temperaturas das duas fontes (°C)
     tol         tolerância em °C (menor = mais difícil)
     dur         segundos para o copo encher (menor = menos tempo de reação)
     atk         perturbações, ou null (nenhuma):
        types    "drift" (correnteza empurra a barra) | "drop" (uma fonte
                 esfria/esquenta) | "jam" (torneira trava um instante)
        every    [mín,máx] segundos entre perturbações (menor = mais frequente)
        warn     segundos de aviso ANTES do efeito (menor = menos reação)
        power    intensidade dos efeitos
        combo    chance (0-1) de duas perturbações ao mesmo tempo
   ===================================================================== */
const FASES=[
  {name:"Rafael",tag:"Iniciante",img:"img/Nivel1.jpeg",order:["Chá de camomila",60],hot:90,cold:10,tol:4,dur:10,atk:null},
  {name:"Gabi",tag:"Atento",img:"img/Nivel2.jpeg",order:["Banho do bebê",37],hot:90,cold:10,tol:3.6,dur:10,
   atk:{types:["drop"],every:[4.5,6.5],warn:1.8,power:.5}},
  {name:"Jahynne",tag:"Exigente",img:"img/Nivel3.jpeg",order:["Café com leite",70],hot:90,cold:20,tol:3.2,dur:9.5,
   atk:{types:["drop","drift"],every:[4,5.5],warn:1.5,power:.7}},
  {name:"Gabriell John",tag:"Implacável",img:"img/Nivel4.jpeg",order:["Chimarrão",75],hot:95,cold:15,tol:2.8,dur:9,
   atk:{types:["drop","drift","jam"],every:[3.4,4.6],warn:1.2,power:.85}},
  {name:"Jonaldo",tag:"Mestre",img:"img/Nivel5.jpeg",order:["Banho gelado pós-treino",15],hot:60,cold:5,tol:2.4,dur:8.5,
   atk:{types:["drop","drift","jam"],every:[2.8,3.8],warn:.9,power:1}},
  {name:"Irenaldo",tag:"Final",img:"img/Nivel6.jpeg",order:["Sopa morna",55],hot:80,cold:20,tol:2,dur:8,
   atk:{types:["drop","drift","jam"],every:[2.2,3],warn:.65,power:1.2,combo:.35}}
];
const PAY=[0,2,5,7];  // dinheiro por bebida: erro grave, indiferente, na medida, perfeito
const COUNT=3;        // contagem regressiva antes de cada fase
const START=Math.min(FASES.length-1,Math.max(0,(parseInt(new URLSearchParams(location.search).get("fase"))||1)-1)); // ?fase=N pula para a fase N (teste)

/* ---------- utilidades ---------- */
const $=id=>document.getElementById(id);
const mix=(a,b,k)=>a.map((v,i)=>Math.round(v+(b[i]-v)*k));
const rnd=(a,b)=>a+Math.random()*(b-a);
const g=x=>x.toFixed(1).replace(".",",");
let lv=0,money=0,state="idle",mh=0,mc=0,Eh=0,Ec=0,p=.5,last=0,Tcup=null,cd=0,cdShown=0;
let B=FASES[0],ord=null;
let atks=[],nextAtk=0,locked=false,thNow=90,tcNow=10;
const keys=new Set();

/* ---------- retrato ESTÁTICO do cliente (com fallback) ---------- */
const BAD=new Set(); // imagens que falharam ao carregar
FASES.forEach(b=>{const im=new Image();im.onerror=()=>BAD.add(b.img);im.src=b.img}); // pré-carrega
function portraitFallback(el,b){
  el.classList.add("fallback");el.replaceChildren();
  const i=document.createElement("b");i.textContent="👤";
  const s=document.createElement("span");s.textContent=b.name;
  el.append(i,s);
}
function setPortrait(i){
  const el=$("face"),b=FASES[i];
  el.dataset.lv=i;el.classList.remove("fallback");
  if(BAD.has(b.img))return portraitFallback(el,b);
  const im=new Image();
  im.alt="Retrato de "+b.name;im.decoding="async";
  im.onerror=()=>{BAD.add(b.img);if(el.dataset.lv==i)portraitFallback(el,b)};
  im.src=b.img;
  el.replaceChildren(im);
}

/* ---------- controle: toque / mouse / teclado ---------- */
function setP(v,force){
  if(locked&&!force)return; // torneira travada
  p=Math.min(1,Math.max(0,v));$("knob").style.left=p*100+"%";$("track").setAttribute("aria-valuenow",Math.round(p*100));
}
const track=$("track");
function fromPointer(e){const r=track.getBoundingClientRect();setP((e.clientX-r.left)/r.width)}
track.addEventListener("pointerdown",e=>{track.setPointerCapture(e.pointerId);fromPointer(e)});
track.addEventListener("pointermove",e=>{if(track.hasPointerCapture(e.pointerId))fromPointer(e)});
addEventListener("keydown",e=>{
  if(e.key.startsWith("Arrow")){keys.add(e.key);e.preventDefault()}
});
addEventListener("keyup",e=>keys.delete(e.key));
$("hint").textContent=matchMedia("(hover:hover) and (pointer:fine)").matches?"Arraste a barra ou use ← →":"Arraste a barra com o dedo";

/* ---------- aviso de perturbação ---------- */
function drawAlert(){
  const a=atks[0],el=$("alert");
  el.hidden=!a;
  if(a){el.textContent=a.msg;el.classList.toggle("on",a.t>=a.warn)}
  $("knob").classList.toggle("locked",locked);
}

/* ---------- perturbações durante o enchimento ---------- */
function spawnAtk(){
  const A=B.atk,span=B.hot-B.cold,type=A.types[Math.floor(Math.random()*A.types.length)];
  const a={type,warn:A.warn,t:0};
  if(type==="drift"){
    a.dir=Math.random()<.5?-1:1;if(p>.85)a.dir=-1;if(p<.15)a.dir=1;
    a.spd=.2*A.power;a.len=1.2+.4*A.power;
    a.msg=`⚠ CORRENTEZA ${a.dir>0?"→":"←"}`;
  }else if(type==="drop"){
    a.which=Math.random()<.5?"hot":"cold";a.amt=A.power*.17*span;a.len=3;
    a.msg=a.which==="hot"?`⚠ Quente −${a.amt.toFixed(0)}°`:`⚠ Fria +${a.amt.toFixed(0)}°`;
  }else{
    a.len=.7+.5*A.power;a.msg="⚠ TRAVA!";
  }
  atks.push(a);
}
function runAttacks(dt,remain){
  const A=B.atk;
  if(A){
    nextAtk-=dt;
    if(nextAtk<=0){
      if(remain>1){spawnAtk();if(Math.random()<(A.combo||0))spawnAtk()}
      nextAtk=rnd(A.every[0],A.every[1]);
    }
  }
  locked=false;let th=B.hot,tc=B.cold;
  for(const a of atks){
    a.t+=dt;
    if(a.t<a.warn||a.t>=a.warn+a.len)continue; // ainda avisando / já acabou
    if(a.type==="jam")locked=true;
    else if(a.type==="drift")setP(p+a.dir*a.spd*dt,true);
    else if(a.which==="hot")th-=a.amt;
    else tc+=a.amt;
  }
  atks=atks.filter(a=>a.t<a.warn+a.len);
  thNow=th;tcNow=tc;
}
function clearAttacks(){
  atks=[];locked=false;thNow=B.hot;tcNow=B.cold;drawAlert();
  $("hTemp").textContent=B.hot+"°";$("cTemp").textContent=B.cold+"°";
  $("hTemp").classList.remove("warn");$("cTemp").classList.remove("warn");
}

/* ---------- fluxo do jogo ---------- */
function showOver(html){$("over").innerHTML=html;$("over").hidden=false;const b=$("over").querySelector("button");b&&b.focus()}
function intro(){
  state="idle";
  showOver(`<h2>Bar Térmico</h2><div>Misture água fria e quente para chegar na temperatura pedida.<br>São 6 clientes e a cada um o pedido fica mais difícil. Fique atento às perturbações!</div><button id="go">Começar</button>`);
  $("go").onclick=()=>{lv=START;money=0;$("money").textContent="$0";startLevel()};
}
function startLevel(){
  B=FASES[lv];ord=B.order;
  const [name,t]=ord,span=B.hot-B.cold;
  setPortrait(lv);
  $("bname").innerHTML=`${B.name}<small>${B.tag}</small>`;
  $("cust").textContent=`Cliente ${lv+1}/${FASES.length}`;
  $("cTemp").textContent=B.cold+"°";$("hTemp").textContent=B.hot+"°";
  $("sHot").textContent=B.hot;$("sCold").textContent=B.cold;
  mh=mc=Eh=Ec=0;Tcup=null;setP(.5,true);clearAttacks();
  nextAtk=B.atk?rnd(B.atk.every[0],B.atk.every[1]):Infinity;
  state="countdown";cd=COUNT;cdShown=0;last=performance.now();
  $("water").style.height="0%";$("tfill").style.height="0%";$("tnow").textContent="--°C";$("timer").textContent=Math.ceil(B.dur)+" s";
  showOver(`<div>Cliente ${lv+1} de ${FASES.length}</div><h2>${name}</h2><div>${t} °C (${(t+273.15).toFixed(0)} K)</div><div class="big" id="cdn">${COUNT}</div>`);
  $("order").innerHTML=`Quero: ${name}<b>${t} °C</b>(${(t+273.15).toFixed(0)} K)`;
  $("tband").style.bottom=((t-B.tol-B.cold)/span*100)+"%";
  $("tband").style.height=(2*B.tol/span*100)+"%";
}
function finish(){
  state="result";clearAttacks();
  const t=ord[1],err=Tcup-t,a=Math.abs(err);
  let tier,msg;
  if(a<=B.tol/2){tier=3;msg="Perfeito!"}
  else if(a<=B.tol){tier=2;msg="Na medida!"}
  else if(a<=2*B.tol){tier=1;msg=err>0?"Um pouco quente…":"Um pouco fria…"}
  else{tier=0;msg=err>0?"Está quente demais!":"Está fria demais!"}
  const pay=PAY[tier];
  money+=pay;$("money").textContent="$"+money;
  const isLast=lv===FASES.length-1;
  const mM=mh+mc,m1=Math.round(mh/mM*2000)/10,m2=Math.round((200-m1)*10)/10; // copo de 200 g
  const Th=mh>0?Eh/mh:B.hot,Tc=mc>0?Ec/mc:B.cold; // média das temperaturas que realmente entraram
  showOver(`<h2>${msg}</h2>
    <div>Copo: <b>${g(Tcup)} °C</b> · pedido: ${t} °C<br>Erro: ${err>0?"+":""}${g(err)} °C · <b>+$${pay}</b></div>
    <div class="calc">Quente (${g(Th)} °C): m₁ = ${g(m1)} g<br>Fria (${g(Tc)} °C): m₂ = ${g(m2)} g<br>T = (m₁·T₁ + m₂·T₂) / (m₁ + m₂)<br>T = (${g(m1)}·${g(Th)} + ${g(m2)}·${g(Tc)}) / 200<br><b>T = ${g(Tcup)} °C</b></div>
    <button id="nx">${isLast?"Ver resultado":"Próximo cliente"}</button>`);
  $("nx").onclick=()=>{lv++;lv<FASES.length?startLevel():end()};
}
function end(){
  state="end";
  const max=(FASES.length-START)*7,r=money/max;
  const rank=r>.8?"Mestre da calorimetria":r>.5?"Bom termo-barista":"Continue praticando";
  showOver(`<div class="big">$${money}</div><h2>${rank}</h2><div>de $${max} possíveis</div><button id="again">Jogar de novo</button>`);
  $("again").onclick=()=>{lv=START;money=0;$("money").textContent="$0";startLevel()};
}

/* ---------- loop: física + desenho ---------- */
function frame(now){
  const dt=Math.min(.05,(now-last)/1000);last=now;
  const dir=(keys.has("ArrowRight")||keys.has("ArrowUp")?1:0)-(keys.has("ArrowLeft")||keys.has("ArrowDown")?1:0);
  if(dir&&(state==="playing"||state==="countdown"))setP(p+dir*.7*dt);
  if(state==="countdown"){
    cd-=dt;const n=Math.ceil(cd);
    if(n!==cdShown){cdShown=n;const e=$("cdn");if(n>0&&e)e.textContent=n}
    if(cd<=0){state="playing";$("over").hidden=true}
  }
  if(state==="playing"){
    const dm=dt/B.dur;
    runAttacks(dt,(1-(mh+mc))*B.dur);
    const dh=p*dm,dc=(1-p)*dm;                 // massas (frações do copo) de água quente e fria
    mh+=dh;mc+=dc;Eh+=dh*thNow;Ec+=dc*tcNow;   // energia ∝ massa × temperatura de cada fonte
    const m=mh+mc;
    if(m>0)Tcup=(Eh+Ec)/m;                     // equilíbrio térmico: Q_quente + Q_fria = 0
    if(m>=1&&Tcup!==null){finish();requestAnimationFrame(frame);return}
    const vol=Math.min(1,m);
    $("water").style.height=vol*100+"%";
    $("timer").textContent=Math.ceil(Math.max(0,B.dur*(1-vol)))+" s";
    const k=Math.min(1,Math.max(0,((Tcup===null?B.cold:Tcup)-B.cold)/(B.hot-B.cold)));
    $("water").style.background=`rgb(${mix([61,139,255],[255,84,54],k)})`;
    $("tfill").style.height=k*100+"%";
    $("tnow").textContent=(Tcup===null?"--":Tcup.toFixed(1))+"°C";
    $("tap").textContent="Saindo: "+(p*thNow+(1-p)*tcNow).toFixed(0)+"°C";
    $("hTemp").textContent=thNow.toFixed(0)+"°";$("cTemp").textContent=tcNow.toFixed(0)+"°";
    $("hTemp").classList.toggle("warn",thNow!==B.hot);$("cTemp").classList.toggle("warn",tcNow!==B.cold);
    $("sc").style.width=(.8+(1-p)*3.6)+"cqmin";
    $("sh").style.width=(.8+p*3.6)+"cqmin";
    drawAlert();
  }
  requestAnimationFrame(frame);
}
$("sc").style.width=$("sh").style.width="2.6cqmin";
B=FASES[START];setPortrait(START);
$("bname").innerHTML=`${B.name}<small>${B.tag}</small>`;$("cust").textContent=`Cliente ${START+1}/${FASES.length}`;
setP(.5,true);intro();requestAnimationFrame(t=>{last=t;frame(t)});
