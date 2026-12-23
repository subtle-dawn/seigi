'use strict';
const $ = id => document.getElementById(id);
const canvas = $('canvas'), ctx = canvas.getContext('2d');
const W = 1280, H = 720, images = {};
const characters = [['satsugi','殺戯','SATSUGI'],['saigi','災戯','SAIGI'],['kaigi','怪戯','KAIGI'],['seigi','正戯','SEIGI']];
const ROUND_ORDER = ['satsugi1','saigi1','kaigi1','kaigi2','saigi2','satsugi2','seigi1','seigi2'];
let cleared = [];
try { const data = JSON.parse(localStorage.getItem('seigi-cleared') || '[]'); if (Array.isArray(data)) cleared = [...new Set(data.filter(x => ROUND_ORDER.includes(x)))]; } catch { /* Storage can be unavailable for local files. */ }
let state = 'home', round = 'satsugi1', player, enemy, bullets = [], knives = [], tornadoes = [], thunders = [];
let firing = false, gun = 0, fireTimer = 0, elapsed = 0, lineIndex = 0, phase = 'intro', lines = [], ready = false;
const target = {x:230,y:360};
let selectedRound = 'satsugi1';
function isUnlocked(key){
  const index=ROUND_ORDER.indexOf(key);
  return index>=0&&ROUND_ORDER.slice(0,index).every(previous=>cleared.includes(previous));
}
function roundInfo(key){
  const id=key.slice(0,-1),number=Number(key.slice(-1));
  const [,name,en]=characters.find(([character])=>character===id);
  return {id,name,en,number,playable:['satsugi1','saigi1'].includes(key)};
}
function renderRounds() {
  $('map-nodes').replaceChildren();
  const locations=[[12,29],[37,29],[62,29],[87,29],[87,72],[62,72],[37,72],[12,72]];
  ROUND_ORDER.forEach((key,index)=>{
    const {id,name,number,playable}=roundInfo(key);
    const unlocked=isUnlocked(key),concealed=id==='seigi'&&!unlocked;
    const node=document.createElement('button');node.className='map-node';node.dataset.character=roundInfo(key).id;
    node.style.left=locations[index][0]+'%';node.style.top=locations[index][1]+'%';
    node.classList.toggle('selected',key===selectedRound);node.classList.toggle('unavailable',!playable);
    node.classList.toggle('locked',!unlocked);
    node.setAttribute('aria-pressed',String(key===selectedRound));
    node.setAttribute('aria-label',`${index+1}. ${concealed?'？':name}${number}${!unlocked?'（未解禁）':playable?'':'（未実装）'}`);
    node.innerHTML=`<span class="node-circle">${concealed?'？':name[0]}</span><span class="node-name">ROUND${number}</span>`;
    node.onclick=()=>selectRound(key);$('map-nodes').append(node);
  });
  selectRound(selectedRound);
}
function selectRound(key){
  const {id,name,number,playable}=roundInfo(key);selectedRound=key;
  const unlocked=isUnlocked(key),concealed=id==='seigi'&&!unlocked;
  $('portrait').hidden=concealed;$('unknown-portrait').hidden=!concealed;
  if(concealed){$('portrait').removeAttribute('src');$('portrait').alt='';}
  else{$('portrait').src=`assets/sprites/home_${key}.png`;$('portrait').alt=name+number;}
  $('home').dataset.character=id;
  const nodes=$('map-nodes').children;
  for(let i=0;i<nodes.length;i++){const active=ROUND_ORDER[i]===key;nodes[i].classList.toggle('selected',active);nodes[i].setAttribute('aria-pressed',String(active));}
  $('rounds').replaceChildren();
  const row=document.createElement('div');row.className='round-row';
  const button=document.createElement('button');button.disabled=!unlocked||!playable||!ready;
  button.textContent='スタート';
  button.title=!unlocked?'前のラウンドをクリアすると解禁されます':playable?'':'このラウンドは未実装です';
  button.classList.toggle('cleared',cleared.includes(key));button.onclick=()=>start(key);
  row.append(button);$('rounds').append(row);
}
function start(id) {
  if(!ROUND_ORDER.includes(id)||!ready||!isUnlocked(id)||!roundInfo(id).playable)return;
  $('game').dataset.character=roundInfo(id).id;
  round=id; player={x:230,y:360,hp:10,inv:0,flash:0,moving:false};
  enemy={x:1050,y:360,hp:200,mode:'normal',modeTimer:8,attack:1.5,move:3,index:0,progress:0,moving:false,perimeter:0,aim:.5,tornado:3,thunder:0,dir:-1};
  bullets=[];knives=[];tornadoes=[];thunders=[];firing=false;fireTimer=0;gun=0;elapsed=0;target.x=230;target.y=360;
  $('home').hidden=true; $('game').hidden=false; $('overlay').hidden=true;
  beginDialogue('intro'); canvas.focus(); draw();
}
function beginDialogue(nextPhase) {
  phase=nextPhase; state='dialogue'; firing=false; lineIndex=0;
  lines=DIALOGUES[(round==='saigi1'?'saigi_':'')+(phase==='intro'?'intro_lines':'outro_lines')];
  $('dialogue').hidden=false; showLine();
}
function showLine() {
  const [name,text,expression] = lines[lineIndex];
  $('speaker').textContent=name; $('speech').textContent=text;
  const who=name==='セイギ'?'seigi':name==='災戯'?'saigi':'satsugi';
  $('speaker').dataset.character=who;
  $('line').dataset.character=who;
  $('talk-portrait').src=`assets/sprites/${who}_talk_${expression}.png`;
  $('talk-portrait').alt=name; $('talk-portrait').style.left=who==='seigi'?'0':'30%'; draw();
}
function finishDialogue() {
  firing=false; $('dialogue').hidden=true;
  if(phase==='intro') {state='battle';canvas.focus();}
  else {
    if(!cleared.includes(round)){
      cleared.push(round);
      selectedRound=ROUND_ORDER[Math.min(ROUND_ORDER.indexOf(round)+1,ROUND_ORDER.length-1)];
    }
    try { localStorage.setItem('seigi-cleared',JSON.stringify(cleared)); } catch { $('save-note').textContent='このブラウザではクリア記録を保存できません。'; }
    state='victory'; overlay('ROUND CLEAR','VICTORY','ピピーッ！ これにて一件落着！ ……たぶん！');
  }
}
function nextLine(){if(state!=='dialogue')return;if(++lineIndex>=lines.length)finishDialogue();else showLine();}
function home(){state='home';firing=false;$('home').hidden=false;$('game').hidden=true;renderRounds();}
function overlay(label,title,text){
  const paused=state==='paused',victory=state==='victory',simple=paused||victory;
  $('overlay').hidden=false;$('overlay').classList.toggle('is-paused',paused);$('overlay').classList.toggle('is-simple',simple);
  $('result-label').textContent=label;$('result-label').hidden=simple;
  $('result-title').textContent=victory?'勝利':title;
  $('result-text').textContent=text;$('result-text').hidden=simple;
  $('resume').hidden=!paused;$('next').hidden=!victory;$('retry').hidden=paused;
  $('retry').textContent=victory?'再戦する':'もう一度挑戦 / R';
  $('return').textContent=simple?'ホーム画面へ戻る':'ステージ選択へ';
}
function nextRound(){
  if(state!=='victory')return;
  const next=ROUND_ORDER[ROUND_ORDER.indexOf(round)+1];
  if(!next){home();return;}
  selectedRound=next;
  if(isUnlocked(next)&&roundInfo(next).playable)start(next);else home();
}
function pause(){if(state==='battle'){state='paused';firing=false;overlay('','ポーズ','');}else if(state==='paused'){state='battle';$('overlay').hidden=true;canvas.focus();}}
function damage(){if(player.inv>0||state!=='battle')return;player.hp--;player.inv=1;player.flash=.2;if(player.hp<=0){state='over';firing=false;overlay('MISSION FAILED','GAME OVER','Rキーでもう一度挑戦できます。');}}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function knife(angle){knives.push({x:enemy.x+Math.cos(angle)*40,y:enemy.y+Math.sin(angle)*40,dx:Math.cos(angle),dy:Math.sin(angle)});}
function update(dt){
  elapsed+=dt; player.inv=Math.max(0,player.inv-dt);player.flash=Math.max(0,player.flash-dt);
  player.moving=distance(player,target)>.1;player.x=target.x;player.y=target.y;
  fireTimer-=dt;
  if(firing&&fireTimer<=0){bullets.push({x:player.x+24,y:player.y+(gun===0?-10:10)});gun=1-gun;fireTimer=.08;}
  if(!firing)fireTimer=0;
  if(round==='saigi1')updateSaigi(dt);else updateSatsugi(dt);
  for(const b of bullets){const previousX=b.x;b.x+=800*dt;const nearestX=Math.max(previousX,Math.min(b.x,enemy.x));if(Math.hypot(nearestX-enemy.x,b.y-enemy.y)<30){b.dead=true;enemy.hp--;}}
  bullets=bullets.filter(b=>!b.dead&&b.x<W+30);
  if(enemy.hp<=0){enemy.hp=0;beginDialogue('outro');return;}
  for(const k of knives){k.x+=k.dx*300*dt;k.y+=k.dy*300*dt;if(distance(k,player)<18){damage();k.dead=true;}}
  knives=knives.filter(k=>!k.dead&&k.x>-50&&k.x<1330&&k.y>-50&&k.y<770);
  for(const t of tornadoes){t.x+=t.dx*350*dt;t.y+=t.dy*350*dt;let bounced=false;if(t.x<=25||t.x>=1255){t.dx*=-1;t.x=Math.max(25,Math.min(1255,t.x));bounced=true;}if(t.y<=25||t.y>=695){t.dy*=-1;t.y=Math.max(25,Math.min(695,t.y));bounced=true;}if(bounced)t.bounces++;if(distance(t,player)<=28)damage();}
  tornadoes=tornadoes.filter(t=>t.bounces<10);
  for(const t of thunders){t.time+=dt;if(!t.struck&&t.time>=1){t.struck=true;if(Math.abs(player.x-t.x)<=30)damage();}}
  thunders=thunders.filter(t=>t.time<1.25);
}
function updateSaigi(dt){
  enemy.y+=enemy.dir*100*dt;if(enemy.y<=120){enemy.y=120;enemy.dir=1;}if(enemy.y>=600){enemy.y=600;enemy.dir=-1;}
  enemy.tornado+=dt;enemy.thunder+=dt;
  if(enemy.tornado>=3){enemy.tornado=0;const angle=Math.atan2(player.y-enemy.y,player.x-enemy.x);tornadoes.push({x:enemy.x,y:enemy.y,dx:Math.cos(angle),dy:Math.sin(angle),bounces:0});}
  if(enemy.thunder>=4){enemy.thunder=0;thunders.push({x:player.x,time:0,struck:false});}
}
function updateSatsugi(dt){
  enemy.modeTimer-=dt;
  if(enemy.mode==='normal'){
    enemy.attack-=dt;if(enemy.attack<=0){for(let i=0;i<16;i++)knife(Math.PI*2*i/16);enemy.attack=1.5;}
    if(enemy.moving){enemy.progress=Math.min(1,enemy.progress+dt/.4);const t=enemy.progress**2*(3-2*enemy.progress);enemy.x=enemy.from.x+(enemy.to.x-enemy.from.x)*t;enemy.y=enemy.from.y+(enemy.to.y-enemy.from.y)*t;if(enemy.progress===1){enemy.moving=false;enemy.move=3;}}
    else{enemy.move-=dt;if(enemy.move<=0){const points=[{x:640,y:80},{x:120,y:360},{x:640,y:640},{x:1160,y:360}];enemy.from={x:enemy.x,y:enemy.y};enemy.to=points[enemy.index++%4];enemy.progress=0;enemy.moving=true;}}
  }else{
    const points=[{x:1160,y:80},{x:1160,y:640},{x:120,y:640},{x:120,y:80}],p=points[enemy.perimeter],d=distance(enemy,p),step=Math.min(d,600*dt);
    if(d>0){enemy.x+=(p.x-enemy.x)/d*step;enemy.y+=(p.y-enemy.y)/d*step;}if(distance(enemy,p)<1)enemy.perimeter=(enemy.perimeter+1)%4;
    enemy.aim-=dt;if(enemy.aim<=0){const a=Math.atan2(player.y-enemy.y,player.x-enemy.x);for(const offset of [-15,0,15])knife(a+offset*Math.PI/180);enemy.aim=.5;}
  }
  if(enemy.modeTimer<=0){enemy.mode=enemy.mode==='normal'?'perimeter':'normal';enemy.modeTimer=enemy.mode==='normal'?8:6;enemy.moving=false;enemy.perimeter=0;enemy.aim=.5;enemy.move=3;enemy.attack=1.5;}
}
function sprite(name,x,y,angle=0){const image=images[name];if(!image)return;ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.drawImage(image,-image.width/2,-image.height/2);ctx.restore();}
function bar(x,y,value,max,label,color){ctx.fillStyle='#191919e8';ctx.fillRect(x,y,400,26);ctx.fillStyle=color;ctx.fillRect(x+3,y+3,394*Math.max(0,value)/max,20);const hpLabel=$(x===30?'player-hp-label':'enemy-hp-label');const text=`${label}  ${Math.max(0,value)} / ${max}`;if(hpLabel.textContent!==text)hpLabel.textContent=text;}
function draw(){
  if(!player)return;ctx.imageSmoothingEnabled=false;ctx.clearRect(0,0,W,H);
  const bg=images[round==='saigi1'?'background_saigi':'background_satsugi'];if(bg)ctx.drawImage(bg,0,0,W,H);
  for(const t of thunders){if(!t.struck){ctx.fillStyle='#ffe60059';ctx.fillRect(t.x-30,0,60,H);ctx.fillStyle='#fff581';ctx.font='bold 18px sans-serif';ctx.fillText('⚠',t.x-9,95);}else sprite('saigi_thunder',t.x,360);}
  for(const t of tornadoes)sprite('saigi_tornado'+(Math.floor(elapsed*8)%3+1),t.x,t.y);
  for(const b of bullets)sprite('seigi_bullet',b.x,b.y);
  for(const k of knives)sprite('satsugi_knife',k.x,k.y,Math.atan2(k.dy,k.dx));
  if(enemy.hp>0){let name=round==='saigi1'?'saigi_attack':enemy.moving||enemy.mode==='perimeter'?'satsugi_move':'satsugi_attack';if(state==='dialogue'&&phase==='intro'){name=round==='saigi1'?'saigi_stand':'satsugi_stand';const expression=lines[lineIndex]?.[2];if(lines[lineIndex]?.[0]==='殺戯'&&['pose1','pose2'].includes(expression))name='satsugi_'+expression;}sprite(name,enemy.x,enemy.y);}
  if(player.inv===0||player.flash>0||player.inv%.2<.1){ctx.save();if(player.flash>0)ctx.filter='sepia(1) saturate(8) hue-rotate(315deg)';sprite('seigi_move'+(player.moving?Math.floor(elapsed/.15)%2+1:1),player.x,player.y);ctx.restore();}
  bar(30,46,player.hp,10,'セイギ','#bd96ef');bar(850,46,enemy.hp,200,round==='saigi1'?'災戯':'殺戯',round==='saigi1'?'#7bc796':'#e87979');
}
function point(event){const r=canvas.getBoundingClientRect();target.x=Math.max(24,Math.min(W-24,(event.clientX-r.left)*W/r.width));target.y=Math.max(70,Math.min(H-24,(event.clientY-r.top)*H/r.height));}
canvas.addEventListener('pointermove',e=>{if(state==='battle')point(e);});
canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;if(state==='dialogue'){nextLine();return;}if(state==='battle'){point(e);firing=true;canvas.setPointerCapture(e.pointerId);}});
window.addEventListener('pointerup',()=>firing=false);window.addEventListener('pointercancel',()=>firing=false);canvas.addEventListener('lostpointercapture',()=>firing=false);
window.addEventListener('blur',()=>{firing=false;if(state==='battle')pause();});document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='battle')pause();});
window.addEventListener('keydown',e=>{if(e.repeat)return;if(e.key==='Escape'){pause();}if(e.key.toLowerCase()==='r'&&['over','victory'].includes(state))start(round);if((e.key==='Enter'||e.code==='Space')&&state==='dialogue'){e.preventDefault();nextLine();}});
$('line').onclick=nextLine;$('resume').onclick=pause;$('next').onclick=nextRound;$('return').onclick=home;$('retry').onclick=()=>start(round);
const assetNames=['background_satsugi','background_saigi','seigi_move1','seigi_move2','seigi_bullet','satsugi_stand','satsugi_attack','satsugi_move','satsugi_pose1','satsugi_pose2','satsugi_knife','saigi_stand','saigi_attack','saigi_thunder','saigi_tornado1','saigi_tornado2','saigi_tornado3'];
for(const [id] of characters)for(let n=1;n<=2;n++)assetNames.push(`home_${id}${n}`);
for(const [id,expressions] of Object.entries({seigi:['normal','whistle'],satsugi:['smirk','trouble','pose1','pose2','hurt'],saigi:['normal','trouble']}))for(const expression of expressions)assetNames.push(`${id}_talk_${expression}`);
renderRounds();
Promise.all(assetNames.map(name=>new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>{images[name]=image;resolve();};image.onerror=()=>reject(new Error(name));image.src=`assets/sprites/${name}.png`;}))).then(()=>{ready=true;$('loading').hidden=true;renderRounds();}).catch(error=>{$('loading').textContent=`画像を読み込めませんでした: ${error.message}。再読み込みしてください。`;});
let previous=0;
const portraitPhone=window.matchMedia('(orientation:portrait) and (max-width:600px)');
function enforceOrientation(){
  const blocked=portraitPhone.matches&&state!=='home';
  $('rotate-notice').hidden=!blocked;
  if(blocked){firing=false;if(state==='battle')pause();}
  return blocked;
}
portraitPhone.addEventListener('change',enforceOrientation);
function frame(time){const dt=Math.min((time-previous)/1000,1/30);previous=time;const blocked=enforceOrientation();if(state==='battle'&&!blocked)update(dt);if(state!=='home')draw();requestAnimationFrame(frame);}
requestAnimationFrame(frame);

