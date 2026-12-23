
// Every request to the desk carries its token (the door, in the server). A tab left open from before a restart holds
// the old one: the desk answers 401 and the tab reloads itself once to take the new one.
var deskFetch=window.fetch.bind(window);
window.fetch=function(u,o){o=o||{};var h=new Headers(o.headers||{});if(new URL(u,location.href).origin===location.origin)h.set('x-khazendar-token',TOKEN);o.headers=h;return deskFetch(u,o).then(function(r){if(r.status===401)reloadOnce();return r})};
function reloadOnce(){try{if(Date.now()-(+sessionStorage.getItem('desk-reload')||0)<15000)return;sessionStorage.setItem('desk-reload',String(Date.now()))}catch(e){}location.reload()}
// A link from a story's data opens only a web page: a «javascript:» address would run inside the desk.
// One of our own pages («/articles/…/», as an analysis cites a story) opens on the live site: it had led nowhere.
var link=function(u){u=String(u==null?'':u).trim();return /^https?:/i.test(u)?u:/^\/[a-z]/i.test(u)?LIVE_URL+u:'#'};
var KIND={news:'news',explainer:'explainer',idea:'economist’s idea',analysis:'analysis',paper:'paper reading',weekly:'weekly review',feature:'in depth'};
var WHERE={lead:'Front page · the lead','cover 2':'Front page · cover 2','cover 3':'Front page · cover 3','cover 4':'Front page · cover 4','cover 5':'Front page · cover 5',reading:'Front page · beside the cover',secondary:'Front page · second story',digest:'Front page · الأخبار في سطور',chart:'Front page · chart or figure of the day',numbers:'Front page · بالأرقام',block:'Front page · its section’s block',desks:'Front page · by region','new':'Not on the live site yet','hub block':'Front page · analyses and explainers',section:'Section page',hub:'Its hub'};
var esc=function(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})};
var rtl=function(s){return /[\u0600-\u06FF]/.test(s)};
var post=function(url,body){return fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:body?JSON.stringify(body):undefined})};
var fmtWhen=function(iso){if(!iso)return '–';var d=new Date(iso);return d.toLocaleString([], {weekday:'short',hour:'2-digit',minute:'2-digit'})};
var ago=function(iso){if(!iso)return 'never';var h=(Date.now()-Date.parse(iso))/36e5;if(h<1)return Math.round(h*60)+' min ago';if(h<48)return Math.round(h)+' h ago';return Math.round(h/24)+' days ago'};
var utcToLocal=function(hhmm){if(!hhmm)return '';var p=hhmm.split(':');var d=new Date();d.setUTCHours(+p[0],+p[1],0,0);return d.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})};
// A story's own time, with its date once it is older than this week: the list had read «Tue 10:25 AM» for a story of two
// weeks before, as for one of this morning.
var fmtStory=function(iso){if(!iso)return '–';var d=new Date(iso);if(isNaN(d))return '–';var o=Date.now()-d.getTime()>6*864e5?{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}:{weekday:'short',hour:'2-digit',minute:'2-digit'};if(d.getFullYear()!==new Date().getFullYear())o.year='numeric';return d.toLocaleString([],o)};
// A block's HTML is replaced only when it has changed. Every reading of the desk's state rebuilt the tables, so an open
// actions menu or sources list snapped shut every twenty seconds, every three during a job.
var setHtml=function(el,html){if(!el||el.__html===html)return;el.innerHTML=html;el.__html=html};

// ---- no pop-ups (the owner, 2026-12-20: "it gives me pop ups which i have to click ok on. why not make it respond
// instantly without pop ups like true app?"). The desk's answers are notes at the foot of the window that go by
// themselves; a click shows its effect at once and the server's answer follows as a note. Only what cannot be taken back
// (discard, unpublish, delete, undo) asks twice, on the button itself: its first click turns it into «Click again…».
function say(text,kind){
  text=String(text==null?'':text).trim();if(!text)return;
  var box=document.getElementById('toasts'),n=document.createElement('div');
  n.className='toast'+(kind?' '+kind:'');n.setAttribute('role',kind==='error'?'alert':'status');
  var t=document.createElement('span');t.textContent=text;n.appendChild(t);
  var x=document.createElement('button');x.className='x';x.type='button';x.setAttribute('aria-label','Dismiss');x.textContent='×';x.onclick=function(){n.remove()};n.appendChild(x);
  box.appendChild(n);while(box.children.length>4)box.firstChild.remove();
  // In the browser's top layer, shown again on each note, so a note stands above an open menu or story preview too.
  try{if(box.showPopover){if(box.matches(':popover-open'))box.hidePopover();box.showPopover()}}catch(e){}
  // Long enough to read; an error stays twice as long, and a pointer resting on it keeps it.
  var gone=function(){n.remove();if(!box.children.length)try{box.hidePopover()}catch(e){}};x.onclick=gone;
  var life=Math.min(14000,Math.max(4000,text.length*55))*(kind==='error'?2:1),left=life,t0=Date.now(),timer=setTimeout(gone,life);
  n.onmouseenter=function(){clearTimeout(timer);left-=Date.now()-t0};n.onmouseleave=function(){t0=Date.now();timer=setTimeout(gone,Math.max(1500,left))};
}
window.deskSay=say; // the window's own host (Newsroom.cs) shows its notes here too
// A refusal, a failure or a "could not" is an error note; anything else an ordinary one.
var sayAnswer=function(t){say(t,/^(could not|cannot|still busy|unknown|not found|error|failed)|\bfailed\b|did not take/i.test(String(t))?'error':'')};
// The second click within four seconds does it; the first only asks, on the button itself.
function armed(btn,ask){
  if(!btn)return true;
  if(btn.__armed){clearTimeout(btn.__armed);btn.__armed=null;btn.classList.remove('armed');btn.textContent=btn.__label;return true}
  btn.__label=btn.textContent;btn.textContent=ask;btn.classList.add('armed');
  btn.__armed=setTimeout(function(){btn.__armed=null;btn.classList.remove('armed');btn.textContent=btn.__label},4000);
  return false;
}
// A button shows at once that its click was taken, and gives its own label back when the answer comes.
function busy(btn,label){if(!btn||!btn.isConnected)return function(){};var was=btn.__label||btn.textContent;btn.disabled=true;btn.classList.add('busy');if(label)btn.textContent=label;return function(){if(!btn.isConnected)return;btn.disabled=false;btn.classList.remove('busy');btn.textContent=was}}
var postText=function(url,body){return post(url,body).then(function(r){return r.text()})};
var closeMenus=function(){document.querySelectorAll('details.menu[open]').forEach(function(d){d.removeAttribute('open')})};

// ---- messages from the site's contact form (functions/api/contact.js keeps them, /messages reads them)
var MSGS=null,MSG_TOPIC={correction:'Correction',suggestion:'Note or suggestion',business:'Ads and partnerships',other:'Other'};
// Read is kept for each message: one time for all of them cannot say that the corrections were read and the business
// ones were not, so reading them subject by subject never brought the count down (Codex, 2026-12-23). What the old time
// had marked read stays read.
var MSG_READ=null;
function msgsRead(){
  var kept=MSG_READ||[];
  try{kept=kept.concat(JSON.parse(localStorage.getItem('desk-msgs-read')||'[]'))}catch(e){}
  return MSG_READ=kept.filter(function(k,i){return kept.indexOf(k)===i});
}
function msgUnread(read){var before='';try{before=localStorage.getItem('desk-msgs-seen')||''}catch(e){}return function(m){return m.at>before&&read.indexOf(m.key)<0}}
var MSG_READ_AT_OPEN=msgsRead();
function msgBadge(){var b=document.getElementById('n-msgs');if(!b)return;var n=MSGS&&MSGS.messages?MSGS.messages.filter(msgUnread(msgsRead())).length:0;b.textContent=n;b.style.display=n?'':'none'}
// Opening the pane marks what is there as read; the dots stay on the ones that were new until the next visit.
// A click on the rail shows the pane twice (the click, then the address's change): only the first is an opening.
var MSG_OPEN=false;
function openMessages(){if(MSG_OPEN)return;MSG_OPEN=true;MSG_READ_AT_OPEN=msgsRead();renderMessages();loadMessages(false)}
// Read is what was shown: with one subject chosen, a new message under another is not on the screen, and it was marked
// read with the rest and lost its count and its dot (Codex, 2026-12-22). It stays counted until its subject is shown.
function msgsShown(list){
  if(!list.length||!document.getElementById('pane-messages').classList.contains('on'))return;
  var read=msgsRead(),fresh=list.filter(msgUnread(read)).map(function(m){return m.key});
  if(!fresh.length)return;
  read=read.concat(fresh);
  // A key whose message is gone is dropped only in bulk: the host's list can miss a message for a minute, and one read
  // would come back as new.
  if(read.length>1000){var there=MSGS.messages.map(function(m){return m.key});read=read.filter(function(k){return there.indexOf(k)>=0})}
  MSG_READ=read;
  try{localStorage.setItem('desk-msgs-read',JSON.stringify(read))}catch(e){}
}
function loadMessages(manual){
  if(manual)document.getElementById('msgs-when').textContent='Checking…';
  return fetch('/messages').then(function(r){return r.json()}).then(function(d){
    MSGS=d;
    renderMessages();
  }).catch(function(){MSGS={error:'The control room did not answer.'};renderMessages()});
}
function msgSetup(d){
  var s=d.setup,li=function(done,html){return '<li'+(done?' class="done"':'')+'>'+(done?'✓ ':'')+html+'</li>'};
  var cf='Cloudflare → Workers &amp; Pages → <b>khazendar</b> → Settings';
  return '<div class="alert" style="margin:0 0 18px"><b>One-time setup</b><br><span class="m">The form is built; the site\'s host needs a place to keep the messages and a key so only this control room can read them. About three minutes, once.</span></div>'+
    '<ol class="steps">'+
    li(s!=='deploy','The form\'s code is on the live site.'+(s==='deploy'?' <b>Not yet</b>: it goes out with the next publish of the site\'s code.':''))+
    li(s==='store','In '+cf+' → Variables and Secrets, add a <b>Secret</b> named <code>INBOX_KEY</code>. Its value is this control room\'s key: <button class="quiet sm" onclick="copyInboxKey(this)">Copy the key</button> then paste it there.')+
    li(false,'In Cloudflare → Storage &amp; Databases → KV, create a namespace named <code>khazendar-messages</code>. Then in '+cf+' → Bindings, add a <b>KV namespace</b> binding: variable name <code>MESSAGES</code>, that namespace.')+
    li(false,'In Cloudflare → Deployments, press <b>Retry deployment</b> on the newest one (a binding or a secret takes effect on the next deployment), then <button class="quiet sm" onclick="loadMessages(true)">Check again</button>')+
    '</ol>'+(d.note?'<p class="m">'+esc(d.note)+'</p>':'');
}
function copyInboxKey(btn){post('/messages/key').then(function(r){return r.json()}).then(function(d){return navigator.clipboard.writeText(d.key)}).then(function(){btn.textContent='Copied';setTimeout(function(){btn.textContent='Copy the key'},2500)}).catch(function(){btn.textContent='Could not copy'})}
function renderMessages(){
  var box=document.getElementById('msgs'),bar=document.getElementById('msgs-bar'),count=document.getElementById('msgs-count');
  if(!box||!MSGS)return;
  if(MSGS.setup){bar.style.display='none';count.style.display='none';setHtml(box,msgSetup(MSGS));return}
  if(MSGS.error){bar.style.display='flex';document.getElementById('msgs-when').textContent='';setHtml(box,'<p class="empty">'+esc(MSGS.error)+'</p>');return}
  var all=MSGS.messages||[],topic=document.getElementById('msgs-topic').value;
  var list=topic?all.filter(function(m){return (m.topic||'other')===topic}):all;
  msgsShown(list);msgBadge();
  var fresh=msgUnread(MSG_READ_AT_OPEN);
  bar.style.display='flex';count.style.display=all.length?'':'none';count.textContent=all.length;
  document.getElementById('msgs-when').textContent='Checked '+new Date(MSGS.checkedAt||Date.now()).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});
  setHtml(box,list.length?list.map(function(m){
    var t=m.topic||'other',subject='Re: '+(m.storyTitle||'your message to Khazendar');
    return '<div class="msg'+(fresh(m)?' fresh':'')+'">'+
      '<div class="who"><b>'+esc(m.name||'No name given')+'</b>'+(m.email?'<a href="mailto:'+esc(m.email)+'?subject='+encodeURIComponent(subject)+'">'+esc(m.email)+'</a>':'<span class="m">no reply address</span>')+'<span class="chip '+esc(t)+'">'+esc(MSG_TOPIC[t]||t)+'</span><span class="m">'+esc(fmtStory(m.at))+(m.country?' · '+esc(m.country):'')+'</span></div>'+
      (m.story?'<p class="about">About <a href="'+esc(LIVE_URL+'/articles/'+m.story+'/')+'" target="_blank">'+esc(m.storyTitle||m.story)+'</a></p>':'')+
      '<p class="text'+(rtl(m.message)?' rtl':'')+'" dir="auto">'+esc(m.message)+'</p>'+
      '<div class="acts">'+(m.email?'<a class="m" href="mailto:'+esc(m.email)+'?subject='+encodeURIComponent(subject)+'">Reply by email</a>':'')+'<button class="danger sm" style="margin-inline-start:auto" data-key="'+esc(m.key)+'" onclick="deleteMessage(this)">Delete</button></div></div>';
  }).join(''):'<p class="empty">'+(all.length?'Nothing under this subject.':'No messages yet.')+'</p>');
}
function deleteMessage(btn){
  if(!armed(btn,'Click again to delete'))return;
  var key=btn.dataset.key,card=btn.closest('.msg'),kept=MSGS.messages.slice();
  // Gone from the list at once (the host's own list can name a deleted message for up to a minute); back if the host refuses.
  MSGS.messages=MSGS.messages.filter(function(m){return m.key!==key});if(card)card.remove();msgBadge();renderMessages();
  post('/messages/delete',{key:key}).then(function(r){if(!r.ok)throw 0;say('Message deleted.')})
    .catch(function(){MSGS.messages=kept;msgBadge();renderMessages();say('Could not delete it. Try again.','error')});
}
// The rail's count stays current while the desk is open: once now, then every ten minutes.
loadMessages(false);setInterval(function(){loadMessages(false)},600000);

// ---- navigation
const byId = id => document.getElementById(id);
const NEWS = ['economy','markets','energy','companies','technology'];
const titles = {
  desk: ['Editor’s desk', ''],
  stories: ['Stories', 'Browse the local archive and manage published stories.'],
  messages: ['Messages', 'Reader correspondence'],
  drafts: ['Drafts', 'Review and approve stories before they go live.'],
  schedule: ['Schedule', 'Automatic runs and coverage by section'],
  quality: ['Quality', 'Editorial checks, held stories and lessons'],
  tools: ['Tools', 'Sync, preview and test the newsroom.'],
  set: ['Settings', 'Publishing, models and connections'],
  chat: ['Site editing', 'Review all changes before publishing.']
};
function toggleMenu(open = !document.querySelector('.rail').classList.contains('expanded')) {
  document.querySelector('.rail').classList.toggle('expanded', open);
  document.querySelector('.nav-toggle').setAttribute('aria-expanded', open);
}
function show(tab) {
  if (!Object.hasOwn(titles,tab)) tab = 'desk';
  document.querySelectorAll('.rail a.nav').forEach(a => {
    const current = a.dataset.tab === tab;
    a.classList.toggle('on', current);
    if (current) a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  });
  document.querySelectorAll('.pane').forEach(p => p.classList.toggle('on',p.id === 'pane-' + tab));
  byId('page-title').textContent = titles[tab][0];
  byId('subtitle').textContent = titles[tab][1] || new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  if (tab === 'messages') openMessages();
  else MSG_OPEN = false;
  toggleMenu(false);
  window.scrollTo(0,0);
  if (tab === 'chat') byId('msg').focus();
  else byId('page-title').focus({preventScroll:true});
}
document.querySelectorAll('.rail a').forEach(a => a.addEventListener('click', () => toggleMenu(false)));
window.addEventListener('hashchange',() => location.hash === '#main' ? byId('main').focus() : show(location.hash.slice(1)));
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    toggleMenu(false);
    document.querySelectorAll('.menu[open]').forEach(el => el.open = false);
  }
  if (e.key === '/' && !e.ctrlKey && !e.altKey && !e.metaKey && !e.target.matches('input,textarea,select') && !document.querySelector('dialog[open]')) {
    e.preventDefault();
    if (location.hash !== '#stories') {
      window.addEventListener('hashchange', () => byId('f-q').focus(), {once:true});
      location.hash = 'stories';
    } else byId('f-q').focus();
  }
});
setupActivity();
show(location.hash.slice(1));

// ---- settings' own tabs (the owner, 2026-11-18: "organize other categories like settings")
function showSub(name){document.querySelectorAll('#setnav button').forEach(function(b){b.classList.toggle('on',b.dataset.sub===name);b.setAttribute('aria-pressed', b.dataset.sub===name)});document.querySelectorAll('#pane-set .sub').forEach(function(d){d.classList.toggle('on',d.dataset.sub===name)});try{sessionStorage.setItem('desk-sub',name)}catch(e){}}
document.querySelectorAll('#setnav button').forEach(function(b){b.onclick=function(){showSub(b.dataset.sub)}});
try{var sub0=sessionStorage.getItem('desk-sub');if(sub0&&document.querySelector('#setnav button[data-sub="'+sub0+'"]'))showSub(sub0)}catch(e){}

// ---- state
var LIVE=[],timer=null,PAUSED=false;
let pendingRefresh = false, again = false;
async function refresh(manual = false) {
  if (manual === true) {
    if (location.hash !== '#set' || !HEALTH_DATA) loadHealth();
    if (location.hash === '#messages') loadMessages(true);
  }
  if (pendingRefresh) { again = true; return; }
  pendingRefresh = true;
  clearTimeout(timer);
  byId('reload').setAttribute('aria-busy','true');
  let delay = 5000;
  try {
    const response = await fetch('/api/state', {signal: AbortSignal.timeout(30000)});
    if (!response.ok) throw Error('Cannot read local archive');
    const s = await response.json();
    render(s);
    byId('connection').hidden = true;
    byId('reload').title = 'Local data read at ' + new Date().toLocaleTimeString() + ' · Refresh';
    delay = s.job.running ? 3000 : 20000;
  } catch (error) {
    console.error('Local state unavailable', error);
    byId('connection').textContent = 'Local data unavailable. Displayed information may be out of date. Retrying…';
    byId('connection').hidden = false;
  } finally {
    pendingRefresh = false;
    byId('reload').removeAttribute('aria-busy');
    timer = setTimeout(refresh, again ? 0 : delay);
    again = false;
  }
}
// The cloud's state as last read, kept in this browser: the band shows it, and its Pause or Resume, the moment the desk
// opens, while GitHub is asked again (that took up to a minute on 2026-12-20, with no button until it came back).
var CLOUD=null,CLOUD_SET_AT=0,CLOUD_PENDING='',REVIEW_SHOWN=null,CLOUD_HEARD=false;
try{CLOUD=JSON.parse(localStorage.getItem('desk-cloud')||'null')}catch(e){}
function cloudStatus(cloud) {
  if (cloud && cloud.known !== false) { CLOUD = cloud; PAUSED = Boolean(cloud.paused); try { localStorage.setItem('desk-cloud', JSON.stringify({ known: true, paused: cloud.paused, review: cloud.review })); } catch (e) {} }
  const known = cloud && cloud.known !== false;
  // The setting's own box shows the cloud's setting before it can be applied: it opened on «Publish automatically»
  // whatever the cloud did, and Apply pressed before GitHub had answered sent that (Codex, 2026-12-22). A choice he is
  // making is left as it is. The state kept from the last visit is shown and cannot be applied: it may be weeks old, and
  // Apply sent it over what GitHub holds now (Codex, 2026-12-23).
  const review = known ? (cloud.review ? '1' : '0') : '';
  if (REVIEW_SHOWN !== review) { byId('reviewSel').value = review; REVIEW_SHOWN = review; }
  byId('reviewSel').disabled = byId('apply-review').disabled = !known || !CLOUD_HEARD;
  byId('reviewSel').title = CLOUD_HEARD ? '' : 'Waiting for GitHub to confirm the setting';
  const paused = known && cloud.paused;
  const label = CLOUD_PENDING || (!known ? 'Unknown' : paused ? 'Paused' : cloud.review ? 'Approval required' : 'Automatic');
  byId('auto').className = 'auto' + ((!known || paused || cloud.review) ? ' off' : '');
  byId('auto').innerHTML = '<i></i>' + label;
  byId('b-next').textContent = !known ? 'Unavailable' : paused ? 'On hold' : 'Hourly checks';
  byId('clock-status').textContent = !known ? 'Could not verify the cloud status with GitHub.' :
    paused ? 'Publishing is paused. Scheduled checks skip new work until you resume.' :
    cloud.review ? 'Cloud runs send drafts here for approval.' : 'Cloud runs publish stories that pass all checks.';
  byId('pauseBtn').style.display = known ? '' : 'none';
  byId('pauseBtn').textContent = paused ? 'Resume' : 'Pause';
  byId('pauseBtn').disabled = Boolean(CLOUD_PENDING);
}
if (CLOUD) cloudStatus(CLOUD);
function reportSummary(s) {
  const run = s.lastRun;
  byId('b-last').textContent = run ? ago(run.startedAt) : 'No report';
  if (location.hash === '#desk' || !location.hash) byId('subtitle').textContent = new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  byId('report').textContent = run ? [KIND[run.mode] || run.mode,fmtStory(run.startedAt),run.published + ' written'].join(' · ') : 'No report in this workspace.';
  byId('quality-date').textContent = s.quality?.updatedAt ? 'Week ending ' + fmtStory(s.quality.updatedAt) : 'No weekly report available.';
  byId('b-live').textContent = s.live.length;
  const n = s.drafts.length;
  byId('b-wait').textContent = n + (n === 1 ? ' draft' : ' drafts');
  byId('draft-notice').hidden = !n;
  setHtml(byId('draft-notice'), '<a href="#drafts">Review ' + n + (n === 1 ? ' waiting draft' : ' waiting drafts') + ' →</a>');
  byId('drafts-empty').hidden = !!n;
  byId('auto-note').hidden = !!s.job.running || !s.job.finishedAt;
  if (!byId('auto-note').hidden) {
    const ok = s.job.exitCode === 0;
    const tail = (s.job.log || []).filter(l => l && !/^— finished|^\$ /.test(l)).slice(-6);
    byId('auto-note').classList.toggle('no', !ok);
    setHtml(byId('auto-note'), '<details><summary>' + (ok ? 'Finished' : 'Stopped or failed') + ' · ' + esc(s.job.name) + ' · ' + esc(fmtStory(s.job.finishedAt)) + '</summary><pre>' + esc(tail.join('\n')) + '</pre></details>');
  }
  byId('start-job').disabled = s.job.running;
  byId('draft-error').textContent = s.job.running ? 'Wait for the current job to finish.' : '';
  const reminder = byId('launch-note');
  if (reminder && !s.launch) reminder.remove();
  if (!reminder && s.launch) byId('attention').insertAdjacentHTML('beforeend',s.launch);
}
function scoreTag(s){if(s==null||s==='')return '<span class="score">–</span>';var c=s>=8?'hi':(s<=5?'lo':'');return '<span class="score '+c+'">'+esc(s)+'</span>'}
function srcList(list){return '<details><summary>'+list.length+' source'+(list.length===1?'':'s')+'</summary><ul>'+list.map(function(s){return '<li><a href="'+esc(link(s.url))+'" target="_blank">'+esc(s.nameEn||s.name)+'</a> — '+esc(s.title)+'</li>'}).join('')+'</ul></details>'}
var LAST_STATE=null;
function render(s){
  LAST_STATE=s;
  reportSummary(s);
  var used=document.getElementById('models-used');
  if(used){
    var cleanList=s.modelsUsed.map(function(m){
      var id=esc(m.id).replace(/^claude-cli\//,'Claude ').replace(/^gemini\//,'Gemini ').replace(/^openai\//,'OpenAI ').replace(/^qwen\//,'Qwen ').replace(/^openrouter\//,'OpenRouter ').replace(/:free$/,'');
      return '<code>'+id+'</code> ×'+m.n;
    });
    used.innerHTML=cleanList.length?'Models that wrote the last 24 h: '+cleanList.join(' · '):'';
  }
  var quietCut=Date.now()-72*36e5;

  var covEl = document.getElementById('cov');
  if (covEl) covEl.innerHTML=s.coverage.filter(function(c){return NEWS.indexOf(c.id)>=0}).map(function(c){var q=!c.last||Date.parse(c.last)<quietCut;return '<div class="'+(q?'quiet':'')+'"><div class="s">'+esc(c.name)+'</div><div class="c"><b>'+c.day+'</b> in 24h · <b>'+c.week+'</b> this week<br>'+(c.last?'last '+esc(ago(c.last)):'nothing yet')+(q&&c.last?' · due for one':'')+'</div></div>'}).join('');
  var hubsEl = document.getElementById('hubs');
  if (hubsEl) hubsEl.innerHTML=s.coverage.filter(function(c){return NEWS.indexOf(c.id)<0}).map(function(c){return '<span><b>'+esc(c.name)+'</b> · '+c.week+' in 7 days · last '+esc(ago(c.last))+'</span>'}).join('');
  var schedEl = document.getElementById('sched');
  if (schedEl) schedEl.innerHTML=s.schedule.map(function(x){return '<li><span>'+esc(x.what)+'</span><span>'+esc(x.when)+(x.utc?' at '+utcToLocal(x.utc):'')+'</span></li>'}).join('');
  var r=document.getElementById('running');
  if (r) {
    r.style.display=s.job.running?'grid':'none';
    if(s.job.running){document.getElementById('running-name').textContent='Working: '+s.job.name;var secs=Math.round((Date.now()-s.job.startedAt)/1000);document.getElementById('running-time').textContent=Math.floor(secs/60)+'m '+(secs%60)+'s';var c=s.job.counts;document.getElementById('running-count').textContent=c&&s.job.kind==='news'?'· '+c.written+(c.target?' of '+c.target:'')+' written'+(c.refused?' · '+c.refused+' refused':''):'';document.getElementById('running-lines').textContent=s.job.progress.join('\n')||'starting…';document.getElementById('log').textContent=s.job.log.join('\n')}
    var rl=document.getElementById('running-link');
    if(rl){rl.style.display=s.job.running&&s.job.link?'block':'none';setHtml(rl,s.job.link?'<a href="'+esc(link(s.job.link))+'" target="_blank"><b>Open the preview</b></a> <span class="m">· '+esc(s.job.link)+' · press Stop when you have looked</span>':'')}
  }

  var us=document.getElementById('unsent');
  if(us){var un=s.unsent||0;us.style.display=un&&!s.job.running?'block':'none';document.getElementById('unsent-text').textContent=un+' unsent commit'+(un===1?'':'s')}
  var ndEl = document.getElementById('n-drafts');
  if (ndEl) ndEl.textContent=s.drafts.length || '';
  var dEl = document.getElementById('drafts');
  setHtml(dEl,s.drafts.map(draft).join(''));
  var dwEl=document.getElementById('drafts-wrap');if(dwEl)dwEl.style.display=s.drafts.length?'block':'none';
  var daEl = document.getElementById('drafts-all');
  if (daEl) daEl.style.display=s.drafts.length>1?'block':'none';
  var rej=(s.lastRun&&s.lastRun.report||[]).filter(function(x){return /^rejected|^skip|^held|^error|^deferred/.test(x.outcome||'')});
  var rbEl = document.getElementById('rejected-box');
  if (rbEl) rbEl.style.display=rej.length?'block':'none';
  var rnEl=document.getElementById('rejected-n');if(rnEl)rnEl.textContent=rej.length?rej.length+' stor'+(rej.length===1?'y':'ies'):'';
  var rjEl = document.getElementById('rejected');
  if (rjEl) rjEl.innerHTML=rej.map(function(x){return '<p><span class="ar" style="display:block;font-size:15px;color:var(--ink)">'+esc(x.title||x.headline||'')+'</span>'+esc((x.outcome||'').replace(/^rejected (after revision|by critic after revision \(\d+\)): /,'').slice(0,200))+'</p>'}).join('');
  LIVE = s.live;
  displayActivity(LIVE);
  setHtml(document.getElementById('latest'),LIVE.slice(0,10).map(a => rowHtml(a,true)).join('') || emptyRow('No local stories yet.'));
  // A fault in the checks' line must not take the story lists with it.
  try{renderChecks(s)}catch(e){console.error('Checks render error:',e)}
  renderLive();
}
function renderChecks(s){
  var q=s.quality&&s.quality.week,b=s.quality&&s.quality.weekBefore,h=s.health&&s.health.last,parts=[];
  if(q&&q.outcomes){var oc=q.outcomes;parts.push('<b>Fixed and verified this week</b> '+oc.repairedBeforePublication+' error'+(oc.repairedBeforePublication===1?'':'s')+' repaired before publication, '+oc.correctionsVerifiedClean+' correction'+(oc.correctionsVerifiedClean===1?'':'s')+' read clean afterwards · <b>Flagged, not fixed</b> '+oc.heldBeforePublication+' held, '+oc.correctionsStuck+' correction'+(oc.correctionsStuck===1?'':'s')+' left unresolved'+(oc.correctionsNotVerifiedYet?', '+oc.correctionsNotVerifiedYet+' not read again':''))}
  if(q&&q.precheck&&q.precheck.checked){var pc=q.precheck;parts.push('<b>Checked before publication</b> '+pc.checked+' this week: '+pc.clean+' clean, '+pc.repaired+' repaired'+(pc.errorsFound?' ('+pc.errorsFound+' proved error'+(pc.errorsFound===1?'':'s')+' caught before readers saw them)':'')+(pc.held?', <b>'+pc.held+' held</b>'+(pc.heldTitles&&pc.heldTitles.length?': '+pc.heldTitles.map(esc).join('; '):''):'')+(pc.unsourcedCut?'; '+pc.unsourcedCut+' sentence'+(pc.unsourcedCut===1?'':'s')+' no source bears on cut':''))}
  if(q){var sl=q.secondLook;parts.push('<b>Second look</b> '+sl.read+' stor'+(sl.read===1?'y':'ies')+' read again this week'+(sl.corrected?', '+sl.corrected+' corrected':'')+(sl.listed?', '+sl.listed+' with an error listed':''));
    if(q.styleFaultsPerStory!=null)parts.push('<b>Style faults</b> '+q.styleFaultsPerStory+' a story'+(b&&b.styleFaultsPerStory!=null?' (last week '+b.styleFaultsPerStory+')':''))}
  if(h){var ph=h.photos||{};parts.push('<b>Photos</b> '+(ph.pending||(ph.redo&&ph.redo.length)?(ph.pending||0)+' being checked'+(ph.redo&&ph.redo.length?', '+ph.redo.length+' replaced':''):'all in place'));
    if(h.owner&&h.owner.length)parts.push('<b style="color:var(--amber)">Needs you: '+h.owner.map(esc).join('; ')+'</b>')}
  // Figures first, the sentences folded under «The checks in detail» (the owner, 2026-11-18: "it has a lot of text which
  // is confusing"); what waits for him stands alone in the amber box.
  var tile=function(v,k,d,warn){return '<div'+(warn?' class="warn"':'')+'><div class="v'+(typeof v==='number'?'':' sm')+'">'+v+'</div><div class="k">'+k+'</div><div class="d">'+(d||'&nbsp;')+'</div></div>'},tiles=[];
  if(q){var o2=q.outcomes||{},p2=q.precheck||{},s2=q.secondLook||{},held=(p2.held||0)+(o2.correctionsStuck||0);
    tiles.push(tile(p2.checked||0,'stories checked before publication',(p2.clean||0)+' clean · '+(p2.repaired||0)+' repaired'));
    tiles.push(tile(o2.repairedBeforePublication||0,'errors fixed before readers saw them',''));
    tiles.push(tile(s2.corrected||0,'corrected after publication',(s2.read||0)+' read a second time'));
    tiles.push(tile(held,'held or left unresolved',held?'see the checks in detail, below':'nothing stuck',held>0))}
  if(h){var p3=h.photos||{},busyPh=(p3.pending||0)+((p3.redo&&p3.redo.length)||0);tiles.push(busyPh?tile(busyPh,'photographs being checked',p3.redo&&p3.redo.length?p3.redo.length+' replaced':''):tile('All in place','photographs',''))}
  setHtml(document.getElementById('tiles'),tiles.join(''));
  // Closed on GitHub since the round (HEALTH_DATA.openIssues, read every five minutes): no longer waiting for him.
  var openNow=HEALTH_DATA&&HEALTH_DATA.openIssues;
  var own=((h&&h.owner)||[]).filter(function(t){return !openNow||openNow.indexOf(t)>=0}),canary=Boolean(s.quality&&s.quality.evidence&&s.quality.evidence.canary&&s.quality.evidence.canary.alarm);
  document.getElementById('needs').style.display=own.length||canary?'block':'none';
  byId('issue-count').textContent='('+ (own.length + Number(canary)) +')';
  document.getElementById('needs-when').textContent=h&&h.at?'Morning check of '+new Date(h.at).toLocaleDateString('en-GB',{day:'numeric',month:'long'}):'';
  setHtml(document.getElementById('needs-list'),own.map(function(x){var t=String(x).replace(/^خازندار:\s*/,'');return '<li>'+esc(t.charAt(0).toUpperCase()+t.slice(1))+'</li>'}).join('')+(canary?'<li>The fact-check missed planted errors</li>':''));
  parts=parts.filter(function(p){return p.indexOf('Needs you:')<0});
  var E0=s.quality&&s.quality.evidence;
  if(E0&&E0.vsNone){var n0=E0.vsNone,d0=E0.lastDecision;parts.push('<b>Do the lessons help?</b> '+(n0.e>=20?'<b>proven</b>':'not proven yet')+': better in '+n0.better+' paired stories, worse in '+n0.worse+' (evidence ×'+n0.e.toFixed(1)+', 20 proves)');if(d0)parts.push('<b>Weekly decision</b> '+esc(d0.at.slice(0,10))+': '+({promote:'the lessons were promoted',revert:'reverted to the last approved lessons',keep:'kept, unproven',frozen:'frozen, the fact-check is in doubt'}[d0.decision]||esc(d0.decision)))}
  document.getElementById('checks-box').style.display=parts.length?'block':'none';
  setHtml(document.getElementById('checks'),parts.map(function(p){return '<li>'+p+'</li>'}).join(''));
  var L=s.lessons,act=L&&L.lessons?L.lessons.filter(function(l){return l.status==='active'}):[];
  document.getElementById('lessons-box').style.display=act.length?'block':'none';
  if(act.length){document.getElementById('lessons-sum').innerHTML='What the newsroom has learned <span>'+act.length+' lessons from '+((L.used||[]).length)+' corrected mistakes; the writer reads them before every story</span>';
    document.getElementById('lessons-list').innerHTML=act.sort(function(a,b){return b.seen-a.seen}).map(function(l){return '<li>'+esc(l.rule)+' <span style="color:var(--ink-3)">('+esc(l.class)+', seen '+l.seen+'×)</span></li>'}).join('')}
}
function draft(a){var writer=(a.models&&a.models.writer)?String(a.models.writer).split('→').pop().trim().split('/').pop():'';return '<div class="draft">'+(a.image?'<img src="'+esc(a.image)+'" alt="">':'<div class="noimg">no photo</div>')+'<div><h3>'+esc(a.title)+'</h3><p>'+esc(a.subtitle)+'</p><div class="meta">'+esc(SECTION[a.section]||a.section)+' · '+esc(KIND[a.kind]||a.kind)+' · '+scoreTag(a.score)+' '+esc(a.verdict)+(a.hasChart?' · chart':'')+(a.hasTable?' · table':'')+' · '+a.sources.length+' sources'+(a.committed?' · from the cloud':'')+(writer?' · <span style="opacity:0.75" title="Writer: '+esc(a.models.writer)+'">'+esc(writer)+'</span>':'')+'</div><div class="acts"><button class="quiet sm" data-file="'+esc(a.file)+'" onclick="openPreview(this.dataset.file)">Read it</button><button class="go sm" data-file="'+esc(a.file)+'" onclick="publish(this.dataset.file,this)">Publish</button><button class="danger sm" data-file="'+esc(a.file)+'" data-slug="'+esc(a.slug)+'" onclick="discard(this.dataset.file,this.dataset.slug,this)">Discard</button></div></div></div>'}
let filterRange = null;
function renderLive(){
  // The months the stories were published in (the list had offered only "any month", 2026-10-31), read again whenever a
  // month comes or goes: filled once, a desk left open past the 1st never offered the new one (Codex, 2026-12-23).
  var mEl=document.getElementById('f-month'),months=LIVE.map(function(a){return a.publishedAt.slice(0,7)}).filter(function(m,i,all){return /^\d{4}-\d\d$/.test(m)&&all.indexOf(m)===i}).sort().reverse();
  if(mEl&&mEl.getAttribute('data-months')!==months.join()){
    var chosen=mEl.value;
    while(mEl.options.length>1)mEl.removeChild(mEl.options[1]);
    months.forEach(function(m){var o=document.createElement('option');o.value=m;o.textContent=new Date(m+'-15').toLocaleDateString('en-GB',{month:'long',year:'numeric'});mEl.appendChild(o)});
    mEl.setAttribute('data-months',months.join());
    mEl.value=months.indexOf(chosen)>=0?chosen:'';
  }
  var sec=document.getElementById('f-section').value,kind=document.getElementById('f-kind').value,month=document.getElementById('f-month').value,where=document.getElementById('f-where').value,q=document.getElementById('f-q').value.trim().toLowerCase();
  var rows=LIVE.filter(function(a){const key = dayKey(new Date(a.publishedAt)); if (filterRange && (key < filterRange.from || key > filterRange.to)) return false; var front=onFront(a);return (!sec||a.section===sec)&&(!kind||a.kind===kind)&&(!month||a.publishedAt.slice(0,7)===month)&&(!where||(where==='front'?front:!front))&&(!q||(a.title+' '+a.subtitle).toLowerCase().indexOf(q)>=0)});
  document.getElementById('f-count').textContent=rows.length===LIVE.length?LIVE.length+' stories':rows.length+' of '+LIVE.length;
  setHtml(document.getElementById('live'),rows.slice(0,SHOWN).map(a => rowHtml(a)).join('') || emptyRow('No stories match these filters.'));
  // The list stopped at 200 rows and said nothing: of 592 stories, 392 could be reached only by a search, and a month
  // with more than 200 (October: 210) not even by its filter.
  var left=rows.length-Math.min(rows.length,SHOWN),more=document.getElementById('f-more');
  if(more){more.style.display=left>0?'block':'none';document.getElementById('f-more-note').textContent=left>0?'Showing the newest '+SHOWN+' of '+rows.length+': '+left+' older '+(left===1?'story is':'stories are')+' not listed yet.':''}
}
var SHOWN=200;
function onFront(a){return ['section','hub','new'].indexOf(a.where)===-1}
function filterLive(){SHOWN=200;renderLive()}
function showMore(){SHOWN+=200;renderLive()}
function resetStories() {
  filterRange = null;
  byId('filter-note').hidden = true;
  for (const id of ['q','section','kind','month','where']) byId('f-'+id).value = '';
  filterLive();
}
function inspectStories(from, to, section) {
  resetStories();
  filterRange = { from, to };
  if (section) {
    byId('f-section').value = section;
    byId('f-kind').value = 'news';
  }
  byId('filter-note').hidden = false;
  byId('filter-note').textContent = 'Showing ' + (from === to ? from : from + ' – ' + to) + ' · Reset to see the full archive';
  filterLive();
  location.hash = 'stories';
}
function emptyRow(text) {
  return '<tr><td class="empty" colspan="5">' + esc(text) + '</td></tr>';
}
function rowHtml(a,compact=false) {
  const front = onFront(a);
  const writer = String(a.models?.writer || '');
  const section = SECTION[a.section] || a.section;
  const date = fmtStory(a.publishedAt);
  const title = esc(a.title);
  const kind = esc(KIND[a.kind] || a.kind);
  const meta = compact ? `<span class="mobile-info">${esc(section)} · ${esc(date)}</span>` :
    `${esc(section)} · ${kind} · ${esc(date)}${a.featured ? ' · featured' : ''}${writer ? ' · '+esc(writer.split('→').pop().trim().split('/').pop()) : ''}`;
  const url = esc(LIVE_URL + '/articles/' + encodeURIComponent(a.slug) + '/');
  const img = compact && a.image && /^(https:\/\/|\/photos\/handouts\/)/i.test(a.image)
    ? `<img alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="${esc(a.image)}" onerror="this.remove()">` : '';
  const info = compact
    ? `<td lang="ar" class="section-name">${esc(section)}</td><td class="published">${esc(date)}</td><td>${scoreTag(a.score)}</td>`
    : `<td><span class="chip${front?' front':''}">${esc(WHERE[a.where]||a.where)}</span></td><td>${scoreTag(a.score)}</td><td class="src">${srcList(a.sources)}</td>`;
  return `<tr><td class="t"><div class="story-cell">${img}<div><button class="read-title" dir="rtl" lang="ar" data-file="${esc(a.file)}" onclick="openPreview(this.dataset.file,true)">${title}</button><div class="meta">${meta}</div></div></div></td>${info}`+
      '<td><details class="menu"><summary aria-label="Actions">'+DOTS+'</summary><div class="pop">'+
      '<a href="'+url+'" target="_blank">Open on the site</a>'+
      (a.kind==='news'?(a.featured?'<button data-file="'+esc(a.file)+'" onclick="feature(this.dataset.file,false,this)">Take it off the lead</button>':'<button data-file="'+esc(a.file)+'" onclick="feature(this.dataset.file,true,this)">Make it the lead (48 h)</button>')+'<div class="sep"></div><div class="lbl">Move to</div><div class="secs">'+['economy','markets','energy','companies','technology'].filter(function(s){return s!==a.section}).map(function(s){return '<button data-file="'+esc(a.file)+'" data-sec="'+s+'" onclick="moveTo(this.dataset.file,this.dataset.sec)">'+esc(SECTION[s])+'</button>'}).join('')+'</div>':'')+
      '<div class="sep"></div><button class="d" data-file="'+esc(a.file)+'" data-title="'+esc(a.title)+'" onclick="unpublish(this.dataset.file,this.dataset.title,this)">Unpublish</button></div></details></td></tr>'}
document.addEventListener('click',function(e){document.querySelectorAll('details.menu[open]').forEach(function(d){if(!d.contains(e.target))d.removeAttribute('open')})});
refresh();

// ---- actions
function openComposer() {
  composerFields();
  byId('composer').showModal();
}
function composerFields() {
  const kind = byId('type').value;
  byId('news-fields').hidden = kind !== 'news';
  byId('analysis-fields').hidden = kind !== 'analysis';
  byId('start-job').disabled = !!LAST_STATE?.job.running;
  byId('draft-error').textContent = LAST_STATE?.job.running ? 'Wait for the current job to finish.' : '';
}
byId('draft-form').addEventListener('submit', event => {
  event.preventDefault();
  run(byId('type').value);
});
async function run(kind) {
  const form = byId('composer');
  const params = new URLSearchParams({kind,limit:byId('limit').value});
  const section = kind === 'news' ? byId('newsSection').value : kind === 'analysis' ? byId('analysisSection').value : '';
  if (section) params.set('sections',section);
  byId('start-job').disabled = true;
  try {
    const response = await post('/run?' + params);
    const message = await response.text();
    if (!response.ok || message !== 'started') throw Error(message);
    if (form.open) {
      form.close();
      location.hash = 'drafts';
    }
    window.scrollTo(0,0);
    refresh();
  } catch (error) {
    if (form.open) byId('draft-error').textContent = error.message;
    else say(error.message, 'error');
    byId('start-job').disabled = false;
  }
}
var failed=function(e){say('The control room did not answer: '+(e&&e.message||e),'error')};
function stopJob(btn){var done=busy(btn,'Stopping…');post('/stop').then(function(){say('Stopping the job.');refresh()}).catch(failed).finally(done)}
function sendWaiting(btn){var done=busy(btn,'Sending…');postText('/push').then(function(t){sayAnswer(t);refresh()}).catch(failed).finally(done)}
// A refusal is shown: a cloud draft discarded during a job is refused (409), and the draft had simply stayed.
function discardSaid(t){if(t==='discarded')say('Draft discarded. It will not come back on the next run.');else sayAnswer(t)}
// The card shows at once what is happening to it; the list itself follows the desk's next reading.
var cardOf=function(btn){return btn&&(btn.closest('.draft')||btn.closest('tr'))};
var dim=function(btn,on){var c=cardOf(btn);if(c)c.classList.toggle('leaving',on)};
function publish(file,btn){var done=busy(btn,'Publishing…');dim(btn,true);postText('/publish?file='+encodeURIComponent(file)).then(function(t){sayAnswer(t);if(!/^Publishing/.test(t))dim(btn,false);else closePreview();refresh()}).catch(function(e){dim(btn,false);failed(e)}).finally(done)}
function publishAll(btn){var done=busy(btn,'Publishing…');postText('/publish-all').then(function(t){sayAnswer(t);refresh()}).catch(failed).finally(done)}
function discard(file,slug,btn){if(!armed(btn,'Click again to discard'))return;var done=busy(btn,'Discarding…');dim(btn,true);postText('/discard?file='+encodeURIComponent(file)+'&slug='+encodeURIComponent(slug)).then(function(t){discardSaid(t);if(t==='discarded')closePreview();else dim(btn,false);refresh()}).catch(function(e){dim(btn,false);failed(e)}).finally(done)}
function unpublish(file,title,btn){if(!armed(btn,'Click again to unpublish'))return;closeMenus();dim(btn,true);postText('/unpublish?file='+encodeURIComponent(file)).then(function(t){sayAnswer(t);refresh()}).catch(function(e){dim(btn,false);failed(e)})}
function feature(file,on,btn){closeMenus();say(on?'Making it the lead…':'Taking it off the lead…');postText('/feature?file='+encodeURIComponent(file)+'&on='+(on?1:0)).then(function(t){sayAnswer(t);refresh()}).catch(failed)}
function moveTo(file,section){closeMenus();say('Moving it to '+(SECTION[section]||section)+'…');postText('/move?file='+encodeURIComponent(file)+'&section='+section).then(function(t){sayAnswer(t);refresh()}).catch(failed)}
// ---- preview
let previewRequest = 0;
function openPreview(file, published=false){var request=++previewRequest;var box=document.getElementById('preview');box.innerHTML='<p class="m">loading…</p>';byId('overlay').showModal();
  fetch('/draft?file='+encodeURIComponent(file)).then(function(r){return r.json()}).then(function(a){if(request!==previewRequest)return;var d=a.data;box.scrollTop=0;
    box.innerHTML='<div class="bar">'+(published?'<a target="_blank" href="'+esc(LIVE_URL+'/articles/'+encodeURIComponent(d.slug)+'/')+'">Open on site ↗</a>':'<button class="go" data-file="'+esc(file)+'" onclick="publish(this.dataset.file,this)">Publish this</button><button class="danger" data-file="'+esc(file)+'" data-slug="'+esc(d.slug)+'" onclick="discard(this.dataset.file,this.dataset.slug,this)">Discard</button>')+'<button class="quiet x" onclick="closePreview()">Close</button></div>'+
      '<article lang="ar"><h1>'+esc(d.title)+'</h1><p class="sub">'+esc(d.subtitle)+'</p>'+(d.image?'<img src="'+esc(d.image.url)+'" alt="'+esc(d.image.alt)+'"><div class="credit">'+esc(d.image.credit||'')+'</div>':'')+'<p class="lede">'+esc(d.lede)+'</p>'+
      ((d.keyFacts||[]).length?'<div class="facts"><ul>'+d.keyFacts.map(function(f){return '<li>'+(f.label?'<b>'+esc(f.label)+':</b> ':'')+esc(f.value)+'</li>'}).join('')+'</ul></div>':'')+a.bodyHtml+(d.whyItMatters?'<div class="why"><b>لماذا يهم؟</b> '+esc(d.whyItMatters)+'</div>':'')+
      (d.chart?'<p class="m" style="direction:ltr;text-align:left">Carries a chart ('+esc(d.chart.title||d.chart.type)+'); it renders on the site.</p>':'')+(d.table?'<p class="m" style="direction:ltr;text-align:left">Carries a table; it renders on the site.</p>':'')+'</article>'+
      '<div class="meta"><b>Sources</b><ul>'+(d.sources||[]).map(function(s){return '<li><a href="'+esc(link(s.url))+'" target="_blank">'+esc(s.nameEn||s.name)+'</a> — '+esc(s.title)+'</li>'}).join('')+'</ul><b>Quality</b> '+scoreTag(d.quality&&d.quality.score)+' '+esc(d.quality&&d.quality.verdict||'')+(d.quality&&d.quality.criticSummary?'<div class="ar m" style="margin-top:4px">'+esc(d.quality.criticSummary)+'</div>':'')+'<div class="m" style="margin-top:6px">Written by '+esc((d.models&&d.models.writer)||'?')+' · checked by '+esc((d.models&&d.models.critic)||'?')+'</div></div>'}).catch(function(){if(request===previewRequest)box.innerHTML='<button class="quiet" onclick="closePreview()">Close</button><p class="no">Could not load this story. Refresh and try again.</p>'})}
function closePreview(){previewRequest++;byId('overlay').close()}

// ---- health / settings
var HEALTH_DATA = null;
function dot(ok,label,note){return '<p><span style="display:inline-block;width:9px;height:9px;border-radius:50%;margin-inline-end:8px;background:'+(ok===null?'#c9a227':ok?'var(--green)':'var(--red)')+'"></span><b>'+label+'</b>'+(note?' <span class="m">— '+note+'</span>':'')+'</p>'}

function updateModelOptions(h) {
  var pSel = document.getElementById('activeProvider');
  if (!pSel) return;
  var prov = pSel.value;
  var apply=document.getElementById('applyWriters');if(apply){apply.disabled=prov==='codex';apply.title=prov==='codex'?'Choose an account below for GitHub scheduled publishing.':'';}
  var p = (h && h.providers && h.providers[prov]) || (HEALTH_DATA && HEALTH_DATA.providers && HEALTH_DATA.providers[prov]);
  var mSel = document.getElementById('newsroomModel');
  if (!p || !mSel) return;
  var currentModel = p.model || p.models[0];
  var models = [currentModel].concat(p.models).filter(function(m,i,a){return a.indexOf(m)===i});
  mSel.innerHTML = models.map(function(m){
    return '<option value="'+esc(m)+'"'+(m===currentModel?' selected':'')+'>'+esc(m)+'</option>';
  }).join('');
}

function onProviderChange() {
  var pSel = document.getElementById('activeProvider');
  var prov = pSel ? pSel.value : 'gemini';
  var thinkRow = document.getElementById('thinkingRow');
  if (thinkRow) thinkRow.style.display = prov === 'gemini' ? 'block' : 'none';
  var effortRow = document.getElementById('effortRow');
  if (effortRow) effortRow.style.display = prov === 'claude' ? 'block' : 'none';
  updateModelOptions(HEALTH_DATA);
}

function quickActivate(id) {
  var pSel = document.getElementById('activeProvider');
  if (pSel) pSel.value = id;
  onProviderChange();
  saveWriters(id === 'codex');
}

function refreshModels() {
  var prov = document.getElementById('activeProvider').value;
  var btn = byId('discover');
  var old = btn.textContent;
  btn.textContent = 'Querying API…';
  fetch('/models/refresh?provider=' + encodeURIComponent(prov))
    .then(function(r) { return r.json(); })
    .then(function(res) {
      btn.textContent = old;
      if (res.models && res.models.length) {
        if (HEALTH_DATA && HEALTH_DATA.providers && HEALTH_DATA.providers[res.provider]) {
          HEALTH_DATA.providers[res.provider].models = res.models;
        }
        updateModelOptions(HEALTH_DATA);
        say('Found ' + res.models.length + ' models offered by ' + res.provider.toUpperCase() + '.');
      } else {
        say(res.error || 'No models returned from the API.', 'error');
      }
    })
    .catch(function(err) {
      btn.textContent = old;
      say('Could not fetch the models: ' + err.message, 'error');
    });
}

function loadHealth(){var asked=Date.now();fetch('/health').then(function(r){return r.json()}).then(function(h){
  if (!h) return;
  HEALTH_DATA = h;
  if (LAST_STATE) try { renderChecks(LAST_STATE); } catch (e) {}
  var cloud = h.cloud || {};
  var providers = h.providers || {};
  // An answer asked for before a Pause or Resume was pressed knows nothing of it: the band keeps what the click set.
  if (cloud.known !== false && (CLOUD_PENDING || asked < CLOUD_SET_AT)) cloud = Object.assign({}, cloud, { paused: PAUSED });
  else if (cloud.known !== false) PAUSED=Boolean(cloud.paused);
  var provNames = { codex: 'ChatGPT subscription (Codex)', gemini: 'Google Gemini', claude: 'Anthropic Claude', openai: 'OpenAI API (separate billing)', qwen: 'Alibaba Qwen', openrouter: 'OpenRouter' };
  var curName = provNames[h.activeProvider] || h.activeProvider || 'Unknown';
  var curModel = (providers[h.activeProvider] && providers[h.activeProvider].model) || '';

  // GitHub did not answer (no network, or gh signed out): the cloud's state is unknown, and is said to be. Until
  // 2026-11-10 the desk then read «Publishes on its own» and «The daily editor: switched off» off its own defaults.
  var known=cloud.known!==false;
  CLOUD_HEARD = cloud.known !== false;
  cloudStatus(cloud);
  var provSummary = [];
  for (var k in providers) {
    var p = providers[k];
    provSummary.push('<b>'+esc(p.name)+':</b> '+(p.active?'<span class="ok">ACTIVE ('+esc(p.model)+')</span>':'<span class="m">Idle ('+(p.subscription?'signed in':(p.keySet||p.tokenSet)?'key saved':'not connected')+')</span>'));
  }
  var nowEl=document.getElementById('now');
  if(nowEl)nowEl.innerHTML=
    '<p><b>This laptop:</b> '+esc(curName)+' ('+esc(curModel)+')</p>'+
    '<p><b>Cloud controller:</b> '+(known?esc(provNames[cloud.activeProvider]||cloud.activeProvider)+' ('+esc(cloud.newsroomModel)+')':'<span class="no">unknown: GitHub did not answer this laptop (check the network, or run gh auth login)</span>')+'</p>'+
    '<p><b>The cloud runs:</b> '+(!known?'unknown':PAUSED?'are <span class="no">paused</span>':cloud.review?'write drafts and wait for you':'publish on their own')+'.</p>';

  var pSel = document.getElementById('activeProvider');
  if (pSel) pSel.value = h.activeProvider;
  updateModelOptions(h);
  CHATGPT_ACCOUNTS = h.chatgptAccounts || []; CHATGPT_POOLS = h.chatgptPool || {};
  renderChatGPTAccounts(CHATGPT_ACCOUNTS); renderPoolSelectors();

  for (var id in h.providers) {
    var pr = h.providers[id];
    var card = document.getElementById('card_' + id);
    if (card) { card.className = 'keycard' + (pr.active ? ' active' : ''); var home = document.getElementById(pr.active ? 'keys-active' : 'keys-idle'); if (home && card.parentNode !== home) home.appendChild(card); }
    var b = document.getElementById('badge_' + id);
    if (b) {
      b.className = 'badge ' + (pr.active ? 'active' : 'idle');
      b.textContent = pr.active ? 'ACTIVE' : 'IDLE';
    }
    var ks = document.getElementById('ks_' + id);
    if (ks) {
      var hasLocal = pr.keySet || pr.tokenSet;
      var hasCloud = pr.cloudKeySet || pr.cloudTokenSet;
      ks.innerHTML = id === 'codex' ? esc(pr.note) : hasLocal ? '<span class="ok">Saved on laptop' + (hasCloud ? ' and on GitHub' : '') + '</span>' : '<span class="m">Not set</span>';
    }
    var actSpan = document.getElementById('act_btn_' + id);
    if (actSpan) {
      if (pr.active) {
        actSpan.innerHTML = '<span class="badge ok" style="font-size:11px">Current Controller</span>';
      } else {
        var pShort = pr.name.split(' ')[0] === 'Google' || pr.name.split(' ')[0] === 'Alibaba' ? pr.name.split(' ')[1] : pr.name.split(' ')[0];
        actSpan.innerHTML = '<button class="go sm" data-pid="' + esc(id) + '" onclick="quickActivate(this.dataset.pid)">Activate ' + esc(pShort) + '</button>';
      }
    }
  }

  ['pexels', 'unsplash'].forEach(function (lib) {
    var st = (h.photoLibraries || {})[lib] || {};
    var el = document.getElementById('ks_' + lib);
    if (el) el.innerHTML = st.keySet ? '<span class="ok">Saved on laptop' + (st.cloudKeySet ? ' and on GitHub' : '') + '</span>' : st.cloudKeySet ? '<span class="ok">Saved on GitHub</span>' : '<span class="m">Not set</span>';
  });
  var ksOauth = document.getElementById('ks_oauth');
  if (ksOauth) ksOauth.innerHTML = h.providers.claude.tokenSet ? '<span class="ok">Saved' + (h.providers.claude.cloudTokenSet ? ' (laptop and GitHub)' : ' (laptop only)') + '</span>' : '<span class="no">Not set</span>';
  var ksAnt = document.getElementById('ks_ant');
  if (ksAnt) ksAnt.innerHTML = h.providers.claude.keySet ? '<span class="ok">Saved' + (h.providers.claude.cloudKeySet ? ' (laptop and GitHub)' : ' (laptop only)') + '</span>' : '<span class="m">Not set</span>';

  // The live site itself decides the light; the GitHub Pages mirror's deploy is named for what it is (desk-lib.mjs
  // siteLight()). With nothing to read, the light says so: it had stayed at «Checking the last deploy…» for good.
  var dl = document.getElementById('deploy-light'), lt = h.light;
  if (dl && lt) {
    dl.className = 'light' + (lt.level === 'unknown' ? '' : ' ' + lt.level);
    var checked = h.site && h.site.ok === true ? ' · checked ' + esc(fmtWhen(h.site.checkedAt)) : '';
    if (lt.level === 'ok' && checked && h.site.publishedAt) {
      lt = { ...lt, text: 'Story from ' + dayLabel(new Date(h.site.publishedAt)) + ' is live' };
    }
    dl.innerHTML = '<i></i><span>' + (lt.alarm ? '<b>' + esc(lt.text) + '</b>' : esc(checked ? lt.text.replace(/\.$/, '') : lt.text)) + checked + (lt.url ? ' <a href="' + esc(link(lt.url)) + '" target="_blank">See the run</a>' : '') + (h.deploy && h.deploy.deploying ? ' · deploying now' : '') + '</span>';
  }

  var cm = document.getElementById('chatModel');
  if (cm) cm.value = h.chatModel === 'default' ? '' : h.chatModel;
  var tb = document.getElementById('thinkingBudget');
  if (tb && h.thinkingBudget) tb.value = h.thinkingBudget;
  var thinkRow = document.getElementById('thinkingRow');
  if (thinkRow) thinkRow.style.display = h.activeProvider === 'gemini' ? 'block' : 'none';
  var ce = document.getElementById('claudeEffort');
  if (ce && h.claudeEffort) ce.value = h.claudeEffort;
  var effortRow = document.getElementById('effortRow');
  if (effortRow) effortRow.style.display = h.activeProvider === 'claude' ? 'block' : 'none';

  var sw = document.getElementById('switches');
  if (sw) {
    sw.innerHTML = (h.site ? dot(h.site.ok, 'The live site', h.site.ok ? 'carries the last synced story checked by this laptop' : h.site.ok === false ? 'does not carry the newest story yet: readers see an older edition' : 'did not answer this laptop') : '') +
      (h.deploy ? dot(h.deploy.ok ? true : h.deploy.stage === 'publish' ? null : false, 'The GitHub Pages mirror: last deploy', h.deploy.ok ? 'succeeded · ' + esc(fmtWhen(h.deploy.when)) : h.deploy.stage === 'publish' ? 'the build passed and GitHub\'s own publish step failed; the next deploy tries again' : h.deploy.stage === 'build' ? 'FAILED at the build' : 'failed') : '') +
      dot(h.ghOk, 'This laptop can talk to GitHub', h.ghOk ? 'gh is signed in' : 'GitHub did not answer: check the network, or run gh auth login') +
      dot(known ? cloud.editorOn && cloud.hasKey : null, 'The daily editor', !known ? 'unknown: GitHub did not answer' : !cloud.editorOn ? 'switched off' : cloud.hasKey ? 'switched on with active key' : 'switched on but has no key, so it skips') +
      (h.editorReal ? dot(h.editorReal.working, 'The daily editor is actually doing work', 'its last run took ' + h.editorReal.seconds + 's' + (h.editorReal.working ? '' : ' — a real round takes minutes')) : '') +
      '';
  }
}).catch(function(err){ CLOUD_HEARD = false; if (!CLOUD_PENDING) cloudStatus(null); byId('deploy-light').textContent='Could not check deployment';console.error('Health fetch failed:', err); });}
loadHealth();
// The deploy light was read once a page load; it is read again every five minutes, except while Settings is open, whose
// fields the same answer fills (an unsaved choice would be reset).
setInterval(function(){if(location.hash!=='#set')loadHealth()},5*60*1000);
function saveKey(name,id){var v=document.getElementById(id).value.trim();if(!v)return;var n=document.getElementById('k_note');n.textContent='saving…';post('/keys',{name:name,value:v,github:document.getElementById('k_gh').checked}).then(function(r){return r.text()}).then(function(t){n.textContent=t;document.getElementById(id).value='';loadHealth()})}
function testOpenAI(btn){var n=document.getElementById('openai-test');var model=document.getElementById('activeProvider').value==='openai'?document.getElementById('newsroomModel').value:'gpt-6.1-sol';btn.disabled=true;n.textContent='Testing '+model+'…';post('/providers/openai/test',{model:model}).then(function(r){return r.json()}).then(function(r){n.textContent=r.ok?'Connected: '+r.model+' · '+r.message+' · '+(r.ms/1000).toFixed(1)+'s':r.error}).catch(function(e){n.textContent='Could not test: '+e.message}).finally(function(){btn.disabled=false})}
function testCodex(btn){var n=document.getElementById('codex-test');btn.disabled=true;n.textContent='Testing your ChatGPT subscription…';post('/providers/codex/test',{}).then(function(r){return r.json()}).then(function(r){n.textContent=r.ok?'Connected: '+r.model+' · '+r.message+' · '+r.billing:r.error}).catch(function(e){n.textContent='Could not test: '+e.message}).finally(function(){btn.disabled=false})}
var CHATGPT_ACCOUNTS=[],CHATGPT_POOLS={};
function quotaText(q){if(!q)return 'Usage not checked yet.';var windows=(q.windows||[]).map(function(w){var label=w.windowDurationMins===300?'5-hour':w.windowDurationMins===10080?'Weekly':String(w.windowDurationMins||'?')+' min';return label+': '+(w.usedPercent==null?'unknown':Math.max(0,100-w.usedPercent)+'% remaining')+(w.resetsAt?' · resets '+new Date(w.resetsAt).toLocaleString():'')});return windows.join(' | ')+(q.exhausted?' · exhausted':'')+(q.checkedAt?' · checked '+new Date(q.checkedAt).toLocaleString():'')}
function renderChatGPTAccounts(accounts){document.getElementById('chatgpt-accounts').innerHTML=accounts.map(function(a){return '<div style="border-top:1px solid var(--rule);margin-top:12px;padding-top:10px"><b>'+esc(a.email||a.label)+'</b> '+esc(a.plan)+(a.active?' · selected local account':'')+(a.cloudActive?' · connected to cloud':'')+(a.inUse?' · last used':'')+' · '+esc(a.target==='cloud'?'scheduled publishing sign-in':'local sign-in')+'<p class="m">'+esc(quotaText(a.quota))+'</p>'+(a.target==='local'?'<button class="quiet sm" data-id="'+esc(a.id)+'" onclick="refreshUsage(this)">Refresh usage</button>':'')+'<div class="row"><label>Expected access end (your reminder) <input type="date" id="expiry-'+esc(a.id)+'" value="'+esc(a.expectedEnd)+'"></label><button class="quiet sm" data-id="'+esc(a.id)+'" onclick="saveChatGPTDate(this.dataset.id)">Save date</button><button class="quiet sm" data-id="'+esc(a.id)+'" data-target="'+esc(a.target)+'" onclick="useChatGPT(this.dataset.id,this.dataset.target)">'+(a.target==='cloud'?'Use for GitHub scheduled publishing':'Use this account')+'</button></div></div>'}).join('')}
function renderPoolSelectors(){var target=document.getElementById('pool-target').value;var accounts=CHATGPT_ACCOUNTS.filter(function(a){return a.target===target});var pool=CHATGPT_POOLS[target]||{};var options=accounts.map(function(a){return '<option value="'+esc(a.id)+'">'+esc(a.email||a.label)+'</option>'}).join('');document.getElementById('pool-primary').innerHTML=options;document.getElementById('pool-backup').innerHTML='<option value="">No backup</option>'+options;document.getElementById('pool-primary').value=pool.primary||(accounts[0]&&accounts[0].id)||'';document.getElementById('pool-backup').value=pool.backup||'';document.getElementById('pool-enabled').checked=Boolean(pool.enabled);document.getElementById('pool-save').disabled=!accounts.length;document.getElementById('pool-note').textContent=accounts.length<2?'Connect the second account below, then choose it as backup.':pool.enabled?'Quota fallback is configured. Both accounts stay connected.':'Choose two different accounts and enable quota fallback.'}
function saveAccountPool(){var target=document.getElementById('pool-target').value;var enabled=document.getElementById('pool-enabled').checked;var primary=document.getElementById('pool-primary').value,backup=enabled?document.getElementById('pool-backup').value:'';var n=document.getElementById('pool-note');if(enabled&&(!backup||primary===backup)){n.textContent='Choose two different accounts first.';return}n.textContent='Saving account pair…';post(target==='cloud'?'/accounts/cloud':'/accounts/pool',{id:primary,primary:primary,backup:backup,enabled:enabled}).then(function(r){return r.text()}).then(function(t){n.textContent=t;loadHealth()}).catch(function(e){n.textContent=e.message})}
function refreshUsage(btn){btn.disabled=true;post('/accounts/usage',{id:btn.dataset.id}).then(function(r){return r.json()}).then(function(r){document.getElementById('pool-note').textContent=r.error||quotaText(r.quota);loadHealth()}).catch(function(e){document.getElementById('pool-note').textContent=e.message}).finally(function(){btn.disabled=false})}
function refreshCloudQuotas(){document.getElementById('pool-note').textContent='Reading the latest cloud allowance report…';post('/accounts/cloud-usage',{}).then(function(r){return r.text()}).then(function(t){document.getElementById('pool-note').textContent=t;loadHealth()})}
function saveChatGPTDate(id){post('/accounts/reminder',{id:id,date:document.getElementById('expiry-'+id).value}).then(function(r){return r.text()}).then(function(t){document.getElementById('chatgpt-login').textContent=t})}
function useChatGPT(id,target){var n=document.getElementById('chatgpt-login');n.textContent='Connecting…';post(target==='cloud'?'/accounts/cloud':'/accounts/use',{id:id}).then(function(r){return r.text()}).then(function(t){n.textContent=t;loadHealth()})}
function connectChatGPT(){post('/accounts/login',{target:document.getElementById('chatgpt-target').value,method:document.getElementById('chatgpt-method').value}).then(function(r){return r.json()}).then(function(r){if(r.error)document.getElementById('chatgpt-login').textContent=r.error;else pollChatGPTLogin()})}
function pollChatGPTLogin(){fetch('/accounts').then(function(r){return r.json()}).then(function(r){var s=r.login,n=document.getElementById('chatgpt-login');if(s.complete){n.textContent='Account connected. Select Use this account or Use for GitHub scheduled publishing.';loadHealth()}else if(s.error)n.textContent=s.error;else{n.innerHTML=s.url?'Open <a href="'+esc(s.url)+'" target="_blank" rel="noopener noreferrer">ChatGPT sign-in</a>'+ (s.method==='browser'?' and complete the browser approval.':' and enter <b>'+esc(s.code||'the code shown shortly')+'</b>.'):'Starting ChatGPT sign-in…';if(s.running)setTimeout(pollChatGPTLogin,1500)}})}
function saveWriters(localOnly){var n=document.getElementById('writersaved');n.textContent='applying…';var tb=document.getElementById('thinkingBudget')?document.getElementById('thinkingBudget').value:'-1';var ce=document.getElementById('claudeEffort')?document.getElementById('claudeEffort').value:'';post('/writers',{provider:document.getElementById('activeProvider').value,model:document.getElementById('newsroomModel').value,chatModel:document.getElementById('chatModel').value,thinkingBudget:tb,claudeEffort:ce,localOnly:localOnly===true}).then(function(r){return r.text()}).then(function(t){n.textContent=t;loadHealth()})}
// Pause and Resume take one click and show it at once: the band reads «Pausing…» while GitHub is asked (it can take
// half a minute), then «Paused», and the answer comes as a note. A failure puts the band back and says why.
function togglePause(){
  if(CLOUD_PENDING)return;
  var on=!PAUSED,before=CLOUD||{known:true,paused:PAUSED};
  CLOUD_SET_AT=Date.now();CLOUD_PENDING=on?'Pausing…':'Resuming…';
  cloudStatus(Object.assign({},before,{known:true,paused:on}));
  postText('/pause?value='+(on?1:0)).then(function(t){
    CLOUD_PENDING='';var ok=on?/^Paused/.test(t):/^Resumed/.test(t);
    cloudStatus(Object.assign({},before,{known:true,paused:ok?on:before.paused}));
    say(t,ok?'':'error');
  }).catch(function(e){CLOUD_PENDING='';cloudStatus(before);failed(e)});
}
function reveal(id){var w=document.getElementById('w_'+id);w.style.display=w.style.display==='none'?'grid':'none';if(w.style.display==='grid')document.getElementById(id).focus()}
function saveReview(){var n=document.getElementById('reviewsaved');n.textContent='applying…';post('/review?value='+document.getElementById('reviewSel').value).then(function(r){return r.text()}).then(function(t){n.textContent=t;REVIEW_SHOWN=null;loadHealth()})}
function saveSettings(btn){var done=busy(btn,'Saving…');var body={contactEmail:contactEmail.value,publisher:publisher.value,adsenseClient:adsenseClient.value,googleSiteVerification:googleSiteVerification.value,private:document.getElementById('private').value==='true',pace:document.getElementById('pace').value};postText('/settings',body).then(function(t){document.getElementById('saved').textContent=t;sayAnswer(t);refresh()}).catch(failed).finally(done)}

// ---- chat
var thread=document.getElementById('thread');
function bubble(cls,text){var e=document.getElementById('thread-empty');if(e)e.remove();var d=document.createElement('div');d.className='bub '+cls+(rtl(text)?' rtl':'');d.textContent=text;thread.appendChild(d);thread.scrollTop=thread.scrollHeight;return d}
function step(text){var d=document.createElement('div');d.className='step';d.textContent='· '+text;thread.appendChild(d);thread.scrollTop=thread.scrollHeight}
// Not `busy`: that is the function every button calls (above), and this line set it to null as the page loaded, so
// Publish, Publish all, Discard, Stop, Save settings and Undo each threw at the click (2026-12-23, since 185ec87b).
var waiting=null;var ce=new EventSource('/chat/events?t='+TOKEN);
// The box is locked while the chat works and given back when the desk says it is idle, however the work ended: an
// answer, a refusal, an error, Stop. It was given back only on a finished answer, and stayed locked after anything else.
function chatLock(on){document.getElementById('send').disabled=on;document.getElementById('msg').disabled=on}
function chatQuiet(){if(waiting){waiting.remove();waiting=null}}
ce.onmessage=function(e){var ev=JSON.parse(e.data);if(ev.t==='you')bubble('you',ev.text);if(ev.t==='paper'){chatQuiet();bubble('paper',ev.text)}if(ev.t==='step')step(ev.text);if(ev.t==='busy'){chatQuiet();waiting=bubble('paper','…');chatLock(true)}if(ev.t==='error'){chatQuiet();bubble('paper',ev.text)}if(ev.t==='done'){chatQuiet();step(ev.ok===false?'stopped with an error after '+ev.seconds+'s':'finished in '+ev.seconds+'s')}if(ev.t==='idle'){chatQuiet();chatLock(false);if(location.hash==='#chat')document.getElementById('msg').focus()}if(ev.t==='changes')renderChanges(ev.changes)};
function ask(){var box=document.getElementById('msg');var text=box.value.trim();if(!text)return;box.value='';chatLock(true);post('/chat',{message:text}).then(function(r){if(!r.ok){r.text().then(function(t){say(t,'error')});chatLock(false)}}).catch(function(e){failed(e);chatLock(false)})}
document.getElementById('msg').addEventListener('keydown',function(e){if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();ask()}});
function renderChanges(c){var box=document.getElementById('changes');if(!c||!c.count){box.style.display='none';return}box.style.display='block';var seen={};c.files.forEach(function(f){var k=f.what+' — '+f.how;seen[k]=(seen[k]||0)+1});document.getElementById('changes-body').innerHTML='<ul>'+Object.keys(seen).map(function(k){return '<li>'+esc(k)+(seen[k]>1?' ('+seen[k]+' files)':'')+'</li>'}).join('')+'</ul>'}
function publishChanges(btn){var done=busy(btn,'Publishing…');postText('/publish-changes').then(function(t){sayAnswer(t);refresh()}).catch(failed).finally(done)}
function undoChanges(btn){if(!armed(btn,'Click again to undo'))return;var done=busy(btn,'Undoing…');postText('/undo').then(function(t){try{sessionStorage.setItem('desk-say',t)}catch(e){sayAnswer(t)}location.reload()}).catch(failed).finally(done)}
// A note said just before the page reloaded itself (Undo) is said again once it is back.
try{var said0=sessionStorage.getItem('desk-say');if(said0){sessionStorage.removeItem('desk-say');sayAnswer(said0)}}catch(e){}
fetch('/changes').then(function(r){return r.json()}).then(renderChanges);
