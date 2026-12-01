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
  {name:"Cliente 1",tag:"Iniciante",img:"img/Nivel1.jpeg",order:["Chá de camomila",60],hot:90,cold:10,tol:4,dur:10,atk:null},
  {name:"Cliente 2",tag:"Atento",img:"img/Nivel2.jpeg",order:["Banho do bebê",37],hot:90,cold:10,tol:3.6,dur:10,
   atk:{types:["drop"],every:[4.5,6.5],warn:1.8,power:.5}},
  {name:"Cliente 3",tag:"Exigente",img:"img/Nivel3.jpeg",order:["Café com leite",70],hot:90,cold:20,tol:3.2,dur:9.5,
   atk:{types:["drop","drift"],every:[4,5.5],warn:1.5,power:.7}},
  {name:"Cliente 4",tag:"Implacável",img:"img/Nivel4.jpeg",order:["Chimarrão",75],hot:95,cold:15,tol:2.8,dur:9,
   atk:{types:["drop","drift","jam"],every:[3.4,4.6],warn:1.2,power:.85}},
  {name:"Cliente 5",tag:"Mestre",img:"img/Nivel5.jpeg",order:["Banho gelado pós-treino",15],hot:60,cold:5,tol:2.4,dur:8.5,
   atk:{types:["drop","drift","jam"],every:[2.8,3.8],warn:.9,power:1}},
  {name:"Cliente 6",tag:"Final",img:"img/Nivel6.jpeg",order:["Sopa morna",55],hot:80,cold:20,tol:2,dur:8,
   atk:{types:["drop","drift","jam"],every:[2.2,3],warn:.65,power:1.2,combo:.35}}
];
/* =====================================================================
   PONTUAÇÃO (dinheiro = pontos). Tudo que premia/penaliza fica aqui.
   Por cliente, com "erro" = |temperatura do copo − pedido| em °C:
     precisão   base × (1 − erro / (2·tol)), de 0 a "base"   (erro ≥ 2·tol = $0)
     exato      +exact    se erro ≤ tol/4        ┐ só um dos dois
     perfeito   +perfect  se erro ≤ tol/2        ┘
     estabilidade  steady × (% do enchimento com a mistura dentro de ±tol)
                   (só vale se o resultado final ficou "na medida", erro ≤ tol)
     combo      +combo por cliente seguido "na medida", a partir do 2º,
                até comboMax degraus. Errar (erro > tol) zera a sequência.
     multiplicador da fase (mult) sobre tudo o que foi ganho
     erro grave (erro > 2·tol): perde "penalty" (o total nunca fica negativo)
   ===================================================================== */
const SCORE={
  base:12, exact:8, perfect:4, steady:6, combo:3, comboMax:4, penalty:6,
  mult:[1,1.1,1.2,1.3,1.4,1.5],   // um valor por fase
  top:10                          // quantas linhas o placar guarda
};
const COUNT=3;        // contagem regressiva antes de cada fase
const START=Math.min(FASES.length-1,Math.max(0,(parseInt(new URLSearchParams(location.search).get("fase"))||1)-1)); // ?fase=N pula para a fase N (teste)

/* ---------- utilidades ---------- */
const $=id=>document.getElementById(id);
const mix=(a,b,k)=>a.map((v,i)=>Math.round(v+(b[i]-v)*k));
const rnd=(a,b)=>a+Math.random()*(b-a);
const g=x=>x.toFixed(1).replace(".",",");
let lv=0,money=0,streak=0,best=0,tIn=0,tTot=0,reached=1,state="idle",mh=0,mc=0,Eh=0,Ec=0,p=.5,last=0,Tcup=null,cd=0,cdShown=0;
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
  if(e.target&&e.target.tagName==="INPUT")return;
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

/* ---------- placar (localStorage) ---------- */
const LB_KEY="barTermico.placar.v1";
let lbMem=[]; // reserva caso o navegador bloqueie o localStorage
const lbCmp=(a,b)=>b.score-a.score||b.fase-a.fase||a.t-b.t; // maior dinheiro, depois maior fase, depois o mais antigo
function lbLoad(){
  let raw;
  try{raw=localStorage.getItem(LB_KEY)}catch(_){return lbMem} // armazenamento bloqueado: usa a memória
  try{
    const a=JSON.parse(raw||"[]");
    if(!Array.isArray(a))return [];
    return a.filter(e=>e&&typeof e.tag==="string"&&/^[A-Z]{3}$/.test(e.tag)&&Number.isFinite(e.score)&&e.score>=0&&Number.isFinite(e.fase)&&Number.isFinite(e.t))
      .map(e=>({tag:e.tag,score:Math.round(e.score),fase:Math.min(FASES.length,Math.max(1,Math.round(e.fase))),t:e.t}))
      .sort(lbCmp).slice(0,SCORE.top);
  }catch(_){return []} // JSON corrompido: começa um placar novo
}
function lbSave(list){lbMem=list;try{localStorage.setItem(LB_KEY,JSON.stringify(list));return true}catch(_){return false}}
function lbAdd(tag,score,fase){
  const e={tag,score,fase,t:Date.now()};
  const list=lbLoad().concat(e).sort(lbCmp).slice(0,SCORE.top);
  return {e,ok:lbSave(list)};
}
function lbPos(score){ // posição (1-based) que o score ocuparia, ou 0 se não entra no placar
  const i=lbLoad().filter(x=>x.score>=score).length;
  return i<SCORE.top?i+1:0;
}
function showBoard(hi,from,saved=true){
  const list=lbLoad();
  const rows=list.length?list.map((e,i)=>`<tr class="${e.t===hi?"me":""}"><td>${i+1}</td><td class="tag">${e.tag}</td><td>$${e.score}</td><td>${e.fase}/${FASES.length}</td></tr>`).join(""):`<tr><td colspan="4">Sem registros ainda</td></tr>`;
  showOver(`<h2>Placar</h2><table class="lb"><thead><tr><th>#</th><th>Sigla</th><th>Dinheiro</th><th>Fase</th></tr></thead><tbody>${rows}</tbody></table>${saved?"":'<div class="err">Não foi possível gravar no navegador; o placar vale só até recarregar.</div>'}<div class="btns"><button id="b1">${from==="intro"?"Voltar":"Jogar de novo"}</button>${list.length?'<button id="clr" class="sec">Limpar</button>':""}</div>`);
  $("b1").onclick=from==="intro"?intro:newRun;
  const c=$("clr");
  if(c)c.onclick=()=>{if(confirm("Apagar todo o placar deste navegador?")){try{localStorage.removeItem(LB_KEY)}catch(_){}lbMem=[];showBoard(0,from)}};
}

/* ---------- fluxo do jogo ---------- */
function showOver(html){$("over").innerHTML=html;$("over").hidden=false;const b=$("over").querySelector("button");b&&b.focus()}
function flash(id,cls){const e=$(id);e.classList.remove(cls);void e.offsetWidth;e.classList.add(cls)}
function intro(){
  state="idle";$("quit").hidden=true;
  showOver(`<h2>Bar Térmico</h2><div>Misture água fria e quente para chegar na temperatura pedida.<br>São 6 clientes, cada um mais exigente. Dinheiro = pontos: <b>precisão</b>, <b>estabilidade</b> e <b>combos</b> pagam bônus; erros custam caro.</div><div class="btns"><button id="go">Começar</button><button id="lb" class="sec">Placar</button></div>`);
  $("go").onclick=newRun;
  $("lb").onclick=()=>showBoard(0,"intro");
}
function newRun(){lv=START;money=0;streak=0;best=0;$("money").textContent="$0";startLevel()}
function startLevel(){
  B=FASES[lv];ord=B.order;
  const [name,t]=ord,span=B.hot-B.cold;
  setPortrait(lv);
  $("bname").innerHTML=`${B.name}<small>${B.tag}</small>`;
  $("cust").textContent=`Cliente ${lv+1}/${FASES.length}`;
  $("cTemp").textContent=B.cold+"°";$("hTemp").textContent=B.hot+"°";
  $("sHot").textContent=B.hot;$("sCold").textContent=B.cold;
  mh=mc=Eh=Ec=0;tIn=tTot=0;Tcup=null;setP(.5,true);clearAttacks();
  nextAtk=B.atk?rnd(B.atk.every[0],B.atk.every[1]):Infinity;
  state="countdown";$("quit").hidden=false;cd=COUNT;cdShown=0;last=performance.now();
  $("water").style.height="0%";$("tfill").style.height="0%";$("tnow").textContent="--°C";$("timer").textContent=Math.ceil(B.dur)+" s";
  showOver(`<div>Cliente ${lv+1} de ${FASES.length}</div><h2>${name}</h2><div>${t} °C (${(t+273.15).toFixed(0)} K)</div><div class="big" id="cdn">${COUNT}</div>`);
  $("order").innerHTML=`Quero: ${name}<b>${t} °C</b>(${(t+273.15).toFixed(0)} K)`;
  $("tband").style.bottom=((t-B.tol-B.cold)/span*100)+"%";
  $("tband").style.height=(2*B.tol/span*100)+"%";
}
function maxScore(n){ // dinheiro máximo possível até a fase n (jogo perfeito, combo crescente)
  let t=0;
  for(let i=START;i<n;i++){const s=i-START+1;t+=Math.round((SCORE.base+SCORE.exact+SCORE.steady+Math.min(s-1,SCORE.comboMax)*SCORE.combo)*(SCORE.mult[i]||1))}
  return t;
}
/* calcula o ganho de um cliente; devolve as linhas do extrato e o total */
function scoreRound(a,frac){
  const S=SCORE,tol=B.tol,items=[],ok=a<=tol,grave=a>2*tol,mult=SCORE.mult[lv]||1;
  const prec=Math.round(S.base*Math.max(0,1-a/(2*tol)));
  items.push({k:"Precisão",d:`erro ${g(a)} °C`,v:prec,max:S.base});
  const broke=!ok&&streak>=2;
  streak=ok?streak+1:0;best=Math.max(best,streak);
  if(a<=tol/4)items.push({k:"Exato!",d:`erro ≤ ${g(tol/4)} °C`,v:S.exact});
  else if(a<=tol/2)items.push({k:"Perfeito",d:`erro ≤ ${g(tol/2)} °C`,v:S.perfect});
  else if(ok)items.push({k:"Sem bônus de precisão",d:`precisa de erro ≤ ${g(tol/2)} °C`,v:0});
  if(ok)items.push({k:"Estabilidade",d:`${Math.round(frac*100)}% na faixa`,v:Math.round(S.steady*frac),max:S.steady});
  if(streak>=2)items.push({k:`Combo ×${streak}`,d:"sequência na medida",v:Math.min(streak-1,S.comboMax)*S.combo});
  if(broke)items.push({k:"Combo perdido",d:"erro maior que a tolerância",v:0,bad:true});
  const sub=items.reduce((n,i)=>n+i.v,0),gain=Math.round(sub*mult);
  if(mult!==1&&sub>0)items.push({k:`Fase ×${g(mult).replace(",0","")}`,d:"dificuldade",v:gain-sub});
  if(grave)items.push({k:"Erro grave",d:"erro > 2× tolerância",v:-S.penalty});
  return {items,total:gain-(grave?S.penalty:0),ok,grave};
}
const $s=v=>v>0?`+$${v}`:v<0?`−$${-v}`:"$0";
function finish(){
  state="result";clearAttacks();
  const t=ord[1],err=Tcup-t,a=Math.abs(err),tol=B.tol;
  const msg=a<=tol/4?"Exato!":a<=tol/2?"Perfeito!":a<=tol?"Na medida!":a<=2*tol?(err>0?"Um pouco quente…":"Um pouco fria…"):(err>0?"Quente demais!":"Fria demais!");
  const r=scoreRound(a,tTot>0?tIn/tTot:0);
  const before=money;money=Math.max(0,money+r.total);const real=money-before;
  $("money").textContent="$"+money;flash("money",real>=0?"gain":"loss");
  const isLast=lv===FASES.length-1;
  const lines=r.items.map(i=>`<div class="ln ${i.v>0?"plus":i.v<0||i.bad?"minus":"zero"}"><span>${i.k} <small>${i.d}</small></span><b>${$s(i.v)}${i.max?`<small>/${i.max}</small>`:""}</b></div>`).join("");
  const mM=mh+mc,m1=Math.round(mh/mM*2000)/10,m2=Math.round((200-m1)*10)/10; // copo de 200 g
  const Th=mh>0?Eh/mh:B.hot,Tc=mc>0?Ec/mc:B.cold; // média das temperaturas que realmente entraram
  showOver(`<h2>${msg}</h2>
    <div>Copo: <b>${g(Tcup)} °C</b> · pedido: ${t} °C (erro ${err>0?"+":""}${g(err)} °C)</div>
    <div class="res"><div class="score">${lines}<div class="ln tot ${real>0?"plus":real<0?"minus":"zero"}"><span>Total</span><b>${$s(real)}</b></div></div>
    <div class="calc">Quente (${g(Th)} °C): m₁ = ${g(m1)} g<br>Fria (${g(Tc)} °C): m₂ = ${g(m2)} g<br>T = (m₁·T₁ + m₂·T₂) / (m₁ + m₂)<br>T = (${g(m1)}·${g(Th)} + ${g(m2)}·${g(Tc)}) / 200<br><b>T = ${g(Tcup)} °C</b></div></div>
    <button id="nx">${isLast?"Ver resultado":"Próximo cliente"}</button>`);
  $("nx").onclick=()=>{lv++;lv<FASES.length?startLevel():end(false)};
}
const tagClean=v=>v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-zA-Z]/g,"").toUpperCase().slice(0,3);
function end(quit){
  state="end";clearAttacks();$("quit").hidden=true;
  reached=quit?lv+1:FASES.length;
  const max=maxScore(reached),pr=max?money/max:0;
  const rank=pr>=.85?"Mestre da calorimetria":pr>=.55?"Bom termo-barista":"Continue praticando";
  const head=`<div class="big">$${money}</div><h2>${rank}</h2><div>${quit?"Run encerrada · ":""}Fase ${reached}/${FASES.length} · melhor combo ×${best}<br>${Math.round(pr*100)}% dos $${max} possíveis</div>`;
  const pos=START===0&&money>0?lbPos(money):0;
  if(!pos){
    showOver(`${head}<div class="${START?"err":""}">${START?"Modo de teste (?fase): placar desativado.":money>0?"Não entrou no TOP "+SCORE.top+" desta vez.":"Sem dinheiro, sem placar."}</div><div class="btns"><button id="b1">Ver placar</button><button id="again" class="sec">Jogar de novo</button></div>`);
    $("b1").onclick=()=>showBoard(0,"end");$("again").onclick=newRun;
    return;
  }
  showOver(`${head}<div>Você entrou no TOP ${SCORE.top}: <b>${pos}º lugar!</b></div>
    <form id="tagform" novalidate><label for="tag">Sua sigla (3 letras)</label><input id="tag" maxlength="3" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-describedby="tagmsg" placeholder="AAA"><div id="tagmsg" role="alert">0/3</div><button type="submit">Salvar</button></form>`);
  const inp=$("tag"),msg=$("tagmsg");
  inp.oninput=()=>{inp.value=tagClean(inp.value);msg.textContent=inp.value.length+"/3";msg.className="";inp.removeAttribute("aria-invalid")};
  $("tagform").onsubmit=e=>{
    e.preventDefault();
    const v=tagClean(inp.value);
    if(v.length!==3){msg.textContent="Digite exatamente 3 letras (A–Z).";msg.className="err";inp.setAttribute("aria-invalid","true");inp.focus();return}
    const res=lbAdd(v,money,reached);showBoard(res.e.t,"end",res.ok);
  };
  inp.focus();
}
$("quit").onclick=()=>{
  if(state!=="countdown"&&state!=="playing"&&state!=="result")return;
  if(confirm("Encerrar a run e ir para o placar?"))end(true);
};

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
    if(Tcup!==null){tTot+=dt;if(Math.abs(Tcup-ord[1])<=B.tol)tIn+=dt} // tempo dentro da tolerância (bônus de estabilidade)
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
