// The call page served by iris-voice (this computer only). Listens until you pause, sends, plays the answer, listens again.
export const PAGE = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>IRIS · voz</title>
<style>
body{margin:0;background:#04060b;color:#eef2fa;font:16px system-ui,sans-serif;display:grid;grid-template-rows:auto auto 1fr auto;height:100dvh}
header,form{display:flex;gap:10px;align-items:center;padding:14px 18px}
h1{font-size:1rem;letter-spacing:.14em;margin:0;flex:1}
select,input,button{font:inherit;color:inherit;background:#0b101b;border:1px solid #ffffff22;border-radius:12px;padding:10px 14px}
input{flex:1}
button{cursor:pointer}
#call{justify-self:center;width:150px;height:150px;border-radius:50%;margin:10px;font-weight:600;background:#2f6bf0;border:0;box-shadow:0 0 0 0 #6fb1ff55;transition:box-shadow .08s}
#call.on{background:#c8473b}
#cut{justify-self:center;margin-top:6px}#cut[hidden]{display:none}
label{display:flex;gap:8px;justify-content:center;color:#8391ad;font-size:.85rem;margin:4px 0 10px}label input{flex:none}
#state{display:block;text-align:center;color:#8391ad;min-height:1.4em}
#log{overflow-y:auto;padding:0 18px}
#log p{max-width:640px;margin:0 auto 12px;white-space:pre-wrap;line-height:1.5}
#log .yo{color:#e0b15a} #log .err{color:#e5604f}
</style></head><body>
<header><h1>IRIS</h1><select id="voz" aria-label="Voz" hidden></select><select id="con" aria-label="Conversación"></select></header>
<div style="display:grid"><button id="call" type="button" disabled>Llamar</button><span id="state" role="status">Cargando…</span><button id="cut" type="button" hidden>Cortar (espacio)</button><label><input type="checkbox" id="barge" checked> Interrumpir hablándole (desactívalo si se corta sola)</label></div>
<div id="log" aria-live="polite"></div>
<form id="write"><input id="text" placeholder="O escríbele…" autocomplete="off"><button>Enviar</button></form>
<script>
const $=(id)=>document.getElementById(id);
const call=$('call'),state=$('state'),log=$('log'),con=$('con');
let stream=null,ctx=null,rec=null,inCall=false,busy=false,queue=[],playing=null,tick=0,watch=0,cur={muted:false},pending=0,last=Promise.resolve();
const show=(t)=>{state.textContent=t};
const line=(cls)=>{const p=document.createElement('p');p.className=cls;log.append(p);return p};
const scroll=()=>{log.scrollTop=log.scrollHeight};
fetch('/estado').then(r=>r.json()).then(s=>{s.targets.forEach(t=>con.add(new Option(t,t)));call.disabled=!s.voice;show(s.voice?'Pulsa Llamar':'Sin clave de ElevenLabs: escribe abajo');});
// Safari only lets sound start from a click: the audio engine is woken in the click and every answer goes through it.
function unlock(){
  ctx=ctx||new (window.AudioContext||window.webkitAudioContext)();
  ctx.resume();
  const s=ctx.createBufferSource();s.buffer=ctx.createBuffer(1,1,22050);s.connect(ctx.destination);s.start(0);
}
async function playNext(){
  if(playing||!queue.length){if(!playing){$('cut').hidden=true;if(!busy&&inCall)listen()}return}
  const me=playing={src:null};
  try{
    const bytes=Uint8Array.from(atob(queue.shift()),c=>c.charCodeAt(0));
    const buf=await new Promise((ok,no)=>ctx.decodeAudioData(bytes.buffer,ok,no));
    if(playing!==me)return;
    if(ctx.state!=='running')await ctx.resume();
    if(ctx.state!=='running')throw new Error('el navegador lo tiene bloqueado, pulsa Llamar otra vez');
    me.src=ctx.createBufferSource();me.src.buffer=buf;me.src.connect(ctx.destination);
    me.src.onended=()=>{if(playing===me){playing=null;playNext()}};
    me.src.start(0);show('IRIS habla…');$('cut').hidden=false;watchVoice();
  }catch(e){line('err').textContent='No pude reproducir la voz: '+e.message;playing=null;playNext()}
}
function silence(){clearInterval(watch);$('cut').hidden=true;queue=[];if(playing&&playing.src){playing.src.onended=null;playing.src.stop()}playing=null}
// Cutting her off: the voice stops and no more of that answer is spoken (or paid); what she was doing is left to finish.
function interrupt(talking){
  if(!playing&&!queue.length)return;
  cur.muted=true;silence();
  fetch('/callar',{method:'POST',headers:{'x-iris':'1'}});
  if(inCall)listen(talking);else show('Cortada');
}
function watchVoice(){
  clearInterval(watch);
  if(!stream||!inCall||!$('barge').checked)return;
  const an=ctx.createAnalyser();an.fftSize=1024;const src=ctx.createMediaStreamSource(stream);src.connect(an);
  const data=new Float32Array(an.fftSize);let loud=0;
  const mine=watch=setInterval(()=>{
    if(!playing){clearInterval(mine);src.disconnect();return}
    an.getFloatTimeDomainData(data);
    loud=Math.sqrt(data.reduce((s,v)=>s+v*v,0)/data.length)>0.07?loud+1:0; // louder than the echo of her own voice
    if(loud>=6){src.disconnect();interrupt(true)}
  },50);
}
function turn(body,type,extra=''){ // one after another: what you say after cutting her waits for her to finish thinking
  pending++;
  return last=last.then(()=>{pending--;return run(body,type,extra)});
}
async function run(body,type,extra){
  const me=cur={muted:false};
  busy=true;show(type.startsWith('audio/')?'Escuchando lo que dijiste…':'IRIS piensa…');
  let mine=null,hers=null;
  try{
    const r=await fetch('/turno?con='+encodeURIComponent(con.value)+extra,{method:'POST',headers:{'x-iris':'1','content-type':type},body});
    if(!r.ok)throw new Error(r.status===409?'Espera a que termine la respuesta anterior.':'No se pudo enviar.');
    const reader=r.body.getReader(),dec=new TextDecoder();let buf='';
    for(;;){
      const {done,value}=await reader.read();if(done)break;
      buf+=dec.decode(value,{stream:true});
      const parts=buf.split('\\n');buf=parts.pop();
      for(const part of parts){
        const m=JSON.parse(part);
        if(m.heard){mine=line('yo');mine.textContent=m.heard;show('IRIS piensa…')}
        if(m.text){hers=hers||line('iris');hers.textContent+=m.text}
        if(m.tool)show('Usando '+m.tool+'…');
        if(m.audio&&!me.muted){queue.push(m.audio);playNext()}
        if(m.error){line('err').textContent=m.error}
        scroll();
      }
    }
  }catch(e){line('err').textContent=e.message}
  busy=false;
  if(!playing&&!queue.length&&!pending){if(inCall)listen();else show('Pulsa Llamar')}
}
function listen(talking){
  if(!inCall||(busy&&!cur.muted)||pending||playing||(rec&&rec.state==='recording'))return;
  const an=ctx.createAnalyser();an.fftSize=1024;const src=ctx.createMediaStreamSource(stream);src.connect(an);
  const data=new Float32Array(an.fftSize),chunks=[];
  rec=new MediaRecorder(stream);
  let floor=0,n=0,spoke=talking?4:0,quiet=0,send=false;const started=Date.now();
  rec.ondataavailable=(e)=>chunks.push(e.data);
  rec.onstop=()=>{clearInterval(tick);src.disconnect();call.style.boxShadow='';
    if(!inCall)return;
    if(send){const type=(rec.mimeType||'audio/webm').split(';')[0];turn(new Blob(chunks,{type}),type)}else listen();
  };
  rec.start();show('Te escucho…');
  tick=setInterval(()=>{
    an.getFloatTimeDomainData(data);
    const rms=Math.sqrt(data.reduce((s,v)=>s+v*v,0)/data.length);
    call.style.boxShadow='0 0 0 '+Math.min(28,rms*300)+'px #6fb1ff55';
    if(!talking&&Date.now()-started<400){floor=(floor*n+rms)/(n+1);n++;return}
    if(rms>Math.max(0.02,floor*3)){spoke++;quiet=0}else quiet++;
    if(spoke>=4&&quiet>=26){send=true;rec.stop()}            // about 1.3 s of silence after speaking
    else if(spoke<4&&Date.now()-started>15000)rec.stop();    // nothing said: nothing is sent, no credits spent
    else if(Date.now()-started>60000){send=spoke>=4;rec.stop()}
  },50);
}
async function hangUp(){
  inCall=false;silence();
  if(rec&&rec.state==='recording')rec.stop();
  if(stream)stream.getTracks().forEach(t=>t.stop());
  call.textContent='Llamar';call.classList.remove('on');show('Llamada terminada');
  fetch('/colgar',{method:'POST',headers:{'x-iris':'1'}});
}
call.onclick=async()=>{
  if(inCall)return hangUp();
  unlock(); // before anything is awaited
  try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}})}catch{return show('Sin permiso de micrófono')}
  inCall=true;call.textContent='Colgar';call.classList.add('on');
  if(con.selectedIndex===0&&!busy)turn('','text/plain','&inicio=1');else listen(); // the central one speaks first
};
fetch('/voces').then(r=>r.json()).then(s=>{if(!s.list.length)return;const v=$('voz');s.list.forEach(x=>v.add(new Option(x.name,x.id)));v.value=s.current;v.hidden=false;v.onchange=()=>fetch('/voz?id='+encodeURIComponent(v.value),{method:'POST',headers:{'x-iris':'1'}})});
$('cut').onclick=()=>interrupt(false);
document.addEventListener('keydown',(e)=>{if(e.code==='Space'&&e.target!==$('text')&&playing){e.preventDefault();interrupt(false)}});
$('write').onsubmit=(e)=>{e.preventDefault();const t=$('text').value.trim();if(!t||(busy&&!cur.muted))return;unlock();$('text').value='';if(rec&&rec.state==='recording'){inCall&&(rec.onstop=()=>{clearInterval(tick)},rec.stop())}turn(t,'text/plain')};
</script></body></html>`;
