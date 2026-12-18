const db=supabase.createClient('https://opwwsrpsqiojghaxjqmr.supabase.co','sb_publishable_2nIdKWLGCKN9hVzJBLGUUQ_PdORzUKW',{auth:{flowType:'pkce',storageKey:'weekly-report-auth'}})
const main=document.querySelector('main')
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const day=86400000
const today=Math.floor((Date.now()+9*3600000)/day)
const thisWeek=today-(today+3)%7
let week=thisWeek,view=0,data,dirty=false,request=0
const date=n=>new Date((week+n)*day).toISOString().slice(0,10)
const range=n=>date(n).replaceAll('-','.')+' – '+date(n+4).slice(5).replace('-','.')
const btn=(id,title,style='')=>'<button id="'+id+'" class="'+style+'">'+title+'</button>'
let room=null, profiles=new Map(), active=null, owner=null
function avatar(person,online){
 const el=document.createElement('span')
 el.className='avatar'+(online?' online':'')
 el.title=person.name
 el.textContent=Array.from(person.name.trim())[0]||'?'
 if(/^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//i.test(person.photo)){
  const img=new Image()
  img.alt=''
  img.referrerPolicy='no-referrer'
  img.onerror=()=>img.remove()
  img.src=person.photo
  el.append(img)
 }
 return el
}
function drawPeople(){
 const box=document.querySelector('#people')
 if(!box||!data)return
 const me=profiles.get(data.me)||data.rows.find(r=>r.id===data.me)
 document.querySelector('#myPhoto').replaceChildren(avatar(me,!!active?.has(data.me)))
 if(!active){
  box.textContent=owner?'접속 확인 중…':'접속 정보 없음'
  return
 }
 const others=[...active].filter(id=>id!==data.me&&profiles.has(id)).map(id=>profiles.get(id))
 const count=others.length+Number(active.has(data.me))
 const label=document.createElement('summary')
 label.textContent='현재 접속 '+count+'명'
 const list=document.createElement('div')
 list.className='people-list'
 for(const p of others.slice(0,5))label.append(avatar(p,true))
 if(others.length>5)label.append(' +'+(others.length-5))
 for(const p of active.has(data.me)?[me,...others]:others){
  const row=document.createElement('div')
  row.append(avatar(p,true),p.name+(p.id===data.me?' (나)':''))
  list.append(row)
 }
 box.replaceChildren(label,list)
}
function leaveRoom(){
 const old=room
 room=owner=active=null
 profiles.clear()
 if(old)db.removeChannel(old)
}
async function watchPeople(){
 if(owner===data.me)return
 leaveRoom()
 const id=owner=data.me
 async function refresh(){
  const result=await db.rpc('wwr_profiles')
  if(owner!==id||result.error)return
  profiles=new Map(result.data.map(p=>[p.id,p]))
  drawPeople()
 }
 drawPeople()
 await refresh()
 const {data:{session}}=await db.auth.getSession()
 if(owner!==id||session?.user.id!==id)return
 await db.realtime.setAuth(session.access_token)
 if(owner!==id)return
 const channel=room=db.channel('wwr-online',{config:{private:true,presence:{key:id}}})
 channel.on('presence',{event:'sync'},()=>{
  if(room!==channel)return
  active=new Set(Object.keys(channel.presenceState()))
  drawPeople()
  if([...active].some(key=>!profiles.has(key)))refresh()
 }).subscribe(async status=>{
  if(room!==channel)return
  if(status==='SUBSCRIBED'){
   if(await channel.track({online:true})==='ok')return
  }
  if(room!==channel)return
  active=null
  drawPeople()
  document.querySelector('#people').textContent='접속 정보 없음'
 })
}
document.addEventListener('click',e=>{
 const box=document.querySelector('#people')
 if(box&&!box.contains(e.target))box.open=false
})
function login(message='',signed=false){
 leaveRoom()
 data=null
 main.innerHTML=`<section class="login">
 <svg width="200" height="140" viewBox="0 0 200 140" aria-hidden="true">
 <ellipse cx="100" cy="119" rx="74" ry="9" fill="#edf3ff"/>
 <g transform="rotate(-12 91 75)"><rect x="42" y="24" width="105" height="91" rx="13" fill="#99bcff"/></g>
 <rect x="54" y="20" width="108" height="98" rx="14" fill="#255feb"/>
 <path d="M59 50H157V104Q157 113 148 113H68Q59 113 59 104Z" fill="white"/>
 <path stroke="#143686" stroke-width="8" stroke-linecap="round" d="M80 14v17m55-17v17"/>
 <path stroke="#c4d9ff" stroke-width="8" stroke-linecap="round" d="M78 68h58M78 84h29M78 99h21"/>
 <circle cx="148" cy="97" r="25" fill="#1646bf"/><path d="M137 97l8 8 15-17" stroke="white" stroke-width="5" fill="none" stroke-linecap="round"/>
 <path d="M23 43h16m-8-8v16M173 60h12m-6-6v12" stroke="#70a6ff" stroke-width="4"/></svg>
 <h1>주간업무 보고</h1><p>${esc(message)||'팀의 한 주를 기록하고 공유하세요.'}</p>
 ${signed?btn('logout','로그아웃'):btn('login','<svg width="19" height="19" viewBox="0 0 20 20"><circle cx="10" cy="10" r="7.7" fill="none" stroke="#4285f4" stroke-width="3.8"/><path d="M4 5A8 8 0 0 1 16 5" stroke="#ea4335" fill="none" stroke-width="4"/><path d="M4 5Q0 10 4 15" stroke="#fbbc05" fill="none" stroke-width="4"/><path d="M4 15Q9 21 16 16" stroke="#34a853" fill="none" stroke-width="4"/><path fill="white" d="M11 8L18 3H20V9Z"/><path stroke="#4285f4" stroke-width="3.5" d="M10 10H19"/></svg>Google로 로그인')}
 ${signed?'':'<small>첫 로그인 시 가입 승인을 신청합니다. 신청자 이메일은 Formspree를 통해 관리자에게 전달됩니다.</small>'}</section>`
}
async function load(args={}){
 const seq=++request
 main.inert=true
 const {data:result,error}=await db.rpc('wwr_week',{week_start:date(0),...args})
 if(seq!==request)return
 main.inert=false
 if(error){
 if(args.member_action==='reapply')return alert('요청 결과를 확인하지 못했습니다. 승인 상태를 다시 확인해 주세요.')
 if(args.approve_id||args.revoke_id||args.member_action){
  alert('권한을 변경하지 못했습니다. 사용자 목록을 다시 확인해 주세요.')
  return load()
 }
 if(args.work!==undefined)return alert('저장하지 못했습니다. 연결과 로그인 상태를 확인하세요.')
 return login('보고서를 불러올 수 없습니다. 로그아웃 후 Google 계정으로 다시 로그인해 주세요.',true)
 }
 if(result.pending)return pendingScreen(result)
 data=result
 if(!data.admin&&view>=2)view=0
 dirty=false
 render()
 watchPeople()
}
function memberActions(r){
 if(r.id===data.me)return '<small>관리자 (본인)</small>'
 const action=(key,title,style='')=>btn(key+'-'+r.id,title,style)
 if(r.blocked)return action('unblock','차단 해제')
 return '<div class="actions">'+(r.approved?action('revoke','승인취소','cancel'):
 action('approve','승인처리','primary')+(r.waiting?'':action('reject','거절')))+action('block','차단','cancel')+'</div>'
}
function pendingScreen(r){
 dirty=false
 data=null
 leaveRoom()
 const title=r.blocked?'이용 차단':r.waiting?'이용 대기':r.reapplied?'재승인 요청 완료':'가입 신청 완료'
 const note=r.blocked?'이용이 제한되었습니다. 관리자에게 문의해 주세요.':r.waiting?
 '승인이 취소되었거나 요청이 거절되었습니다. 재승인 요청 시 Formspree를 통해 이메일 주소가 관리자에게 전달됩니다.':
 '관리자가 승인하면 이용할 수 있습니다.'
 main.innerHTML=`<section class="login"><h1>${title}</h1><p>${esc(r.name)}<br>${esc(r.email)}</p><p>${note}</p>
 ${r.waiting?btn('reapply','재승인 요청','primary'):''}
 ${!r.blocked?btn('refresh','승인 상태 확인'):''}${btn('logout','로그아웃')}</section>`
}
function permissions(){
 const status=r=>r.blocked?'차단':r.approved?'승인':r.waiting?'대기':'요청'
 const order=['요청','승인','대기','차단']
 const users=[...data.rows].sort((a,b)=>order.indexOf(status(a))-order.indexOf(status(b)))
 return `<section class="permissions"><h2>사용자 권한 관리</h2>
 <p>${order.map(s=>s+' '+users.filter(r=>status(r)===s).length+'명').join(' · ')}</p>
 <div class="userline headings"><span>이름 / 이메일</span><span>상태</span><span>권한 변경</span></div>
 ${users.map(r=>`<div class="userline">
 <div>${esc(r.name)}<small>${esc(r.email)}</small></div>
 <div><span class="badge" data-state="${status(r)}">${status(r)}</span>
 ${status(r)==='요청'?'<small>'+(r.reapplied?'재승인':'신규 가입')+'</small>':''}</div>
 ${memberActions(r)}
 </div>`).join('')}
 <p>승인을 취소하면 대기 상태가 되며, 기존 보고서는 보존됩니다. 거절과 차단 해제 후에도 대기 상태가 됩니다. 차단 중에는 재승인을 요청할 수 없습니다.</p></section>`
}
async function checkAccess(){
 if(!data||data.admin||document.hidden||main.inert)return
 const snapshot=data
 const {data:allowed,error}=await db.rpc('wwr_can_join')
 if(!error&&allowed===false&&snapshot===data){
  request++
  main.inert=false
  dirty=false
  login('권한을 확인하고 있습니다.',true)
  await load()
 }
}
setInterval(checkAccess,30000)
document.addEventListener('visibilitychange',checkAccess)
function render(){
 const members=data.rows.filter(r=>r.approved),saved=members.filter(r=>r.saved),mine=members.find(r=>r.id===data.me)
 const carry=view===0 && !mine.work?.trim() && data.previous_plan?.trim()
 const draft=carry ? {...mine,work:data.previous_plan} : mine
 const fields=(r,edit)=>['work','plan'].map((k,i)=>{
  const title=i?'차주 계획':'금주 업무'
  const heading=title+' · '+range(i*7)
  if(edit)return `<label>${heading}<textarea id="${k}" maxlength="30000" placeholder="${i?'다음 주에 진행할':'이번 주에 진행한'} 업무를 입력하세요.">${esc(r[k])}</textarea></label>`
  const filled=r[k]?.trim()
  return `<div><div class="field-title"><b>${heading}</b>
   <button class="copy" data-author="${r.id}" data-field="${k}" aria-live="polite" ${filled?'':'disabled'}>
    <span class="sr-only">${esc(r.name)} ${title} </span><span>복사</span>
   </button></div><pre>${filled?esc(r[k]):'—'}</pre></div>`
 }).join('')
 main.innerHTML=`<header><strong><b>▣</b> 주간업무 보고</strong><details id="people"></details><div class="identity"><span id="myPhoto"></span>${esc(mine.name)} 님</div> ${data.admin?btn('admin','관리자 페이지',view>=2?'active':''):''}${btn('logout','로그아웃')}</header>
 ${view===3?'':`<nav>${btn('prev','〈')}<h2>${range(0)}</h2>${btn('next','〉')}${btn('today','이번 주')}</nav>`}
 <div class="menus">${btn('mine','내 보고서',view===0?'active':'')} ${btn('all','전체 보고서 · '+saved.length,view===1?'active':'')}
 ${data.admin&&view>=2?btn('summary','제출 현황',view===2?'active':'')+btn('users','사용자 권한 관리',view===3?'active':''):''}</div>
 ${view===0?`<section><div class="grid">${fields(draft,true)}</div><footer><small>${carry?'지난주 차주 계획을 불러왔습니다. 수정 후 저장하면 공유됩니다.':mine.saved?'저장 완료 · '+new Date(mine.saved).toLocaleString('ko-KR'):'저장하면 팀 전체에 공유됩니다.'}</small>${btn('save','저장','primary')}</footer></section>`:
 view===1?saved.map(r=>`<article><h2>${esc(r.name)}</h2><div class="grid">${fields(r,false)}</div></article>`).join('')||'<section>이번 주에 저장된 보고서가 없습니다.</section>':
 view===3&&data.admin?permissions():
 ` <section><h2>제출 ${saved.length}명 · 미제출 ${members.length-saved.length}명</h2>${btn('excel','엑셀 다운로드','primary')}
 ${members.map(r=>`<div class="row"><span>${esc(r.name)} · ${esc(r.email)}</span>${r.saved?'<b>제출</b>':'미제출'}</div>`).join('')}</section>`}`
 drawPeople()
}
main.oninput=()=>{dirty=true;document.querySelector('footer small').textContent='저장되지 않은 변경 사항'}
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=true}}
main.onclick=async e=>{
 const button=e.target.closest('button')
 if(button?.matches('.copy')){
  const {author,field}=button.dataset
  const value=data.rows.find(row=>row.id===author)?.[field]
  if(!value?.trim())return
  const status=button.lastElementChild
  clearTimeout(button.resetTimer)
  try{
   await navigator.clipboard.writeText(value)
   status.textContent='복사 완료'
   button.resetTimer=setTimeout(()=>status.textContent='복사',1800)
  }catch{
   status.textContent='복사'
   const body=button.parentElement.nextElementSibling
   window.getSelection().selectAllChildren(body)
   status.textContent='직접 복사해 주세요'
  }
  return
 }
 const id=button?.id
 if(!id)return
 if(id==='login'){
 const {error}=await db.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+location.pathname}})
 if(error)login('로그인을 시작할 수 없습니다.')
 return
 }
 if(id==='reapply')return load({member_action:'reapply'})
 if(id==='refresh')return load()
 if(id==='save'){
 const work=document.querySelector('#work').value,plan=document.querySelector('#plan').value
 if(!(work+plan).trim())return alert('업무 내용을 입력해 주세요.')
 return load({work,plan})
 }
 if(dirty&&!confirm('저장하지 않은 내용을 버리고 이동할까요?'))return
 dirty=false
 if(id==='logout'){leaveRoom();await db.auth.signOut({scope:'local'});location.replace(location.pathname);return}
 if(id==='excel'){
 const rows=[['주 시작일','이름','이메일','상태','금주 업무','차주 계획'],...data.rows.filter(r=>r.approved).map(r=>[date(0),r.name,r.email,r.saved?'제출':'미제출',r.work,r.plan])]
 return writeXlsxFile(rows.map(row=>row.map(value=>({type:String,value:value||'',wrap:true}))),{columns:[16,18,32,12,55,55].map(width=>({width})),fileName:'주간보고-'+date(0)+'.xlsx'})
 }
 const key=id.split('-')[0]
 const prompts={approve:'승인하시겠습니까?',revoke:'승인을 취소하고 대기로 전환하시겠습니까?',reject:'요청을 거절하고 대기로 전환하시겠습니까?',block:'차단하시겠습니까? 재승인 요청도 제한됩니다.',unblock:'차단을 해제하고 대기로 전환하시겠습니까?'}
 if(data?.admin&&Object.hasOwn(prompts,key)){
  const target=data.rows.find(r=>r.id===id.slice(key.length+1))
  if(!target||target.id===data.me)return
  if(!confirm(target.name+' ('+target.email+') 님의 계정\n'+prompts[key]))return
  if(expired)return
  checkIdle()
  if(expired)return
  await load(key==='approve'||key==='revoke'?{[key+'_id']:target.id}:{member_action:key,target_id:target.id})
  if(data?.admin&&['revoke','block'].includes(key)){
   profiles.delete(target.id)
   drawPeople()
  }
  return
 }
 if(id==='prev')week-=7
 if(id==='next')week+=7
 if(id==='today')week=thisWeek
 view=({mine:0,all:1,admin:2,summary:2,users:3})[id]??view
 await load()
}
const idleLimit=30*60*1000
let idleKey='',idleTimer,expired=false
const warning=document.createElement('aside')
warning.hidden=true
warning.setAttribute('role','alert')
warning.textContent='1분 이내 자동 로그아웃됩니다. 작업을 계속하려면 화면을 누르고 작성 중인 내용을 저장해 주세요.'
document.body.append(warning)
function stopIdle(){
 clearTimeout(idleTimer)
 idleKey=''
 warning.hidden=true
}
function checkIdle(activity=false){
 if(!idleKey)return
 clearTimeout(idleTimer)
 const now=Date.now()
 const last=Number(localStorage.getItem(idleKey))
 let remaining=idleLimit-(now-last)
 if(!Number.isFinite(remaining)||remaining<=0||last>now){
  expired=true
  stopIdle()
  request++
  dirty=false
  main.inert=false
  login('30분 동안 사용하지 않아 로그아웃되었습니다.')
  db.auth.signOut({scope:'local'}).then(({error})=>{
   if(error)login('자동 로그아웃을 완료하지 못했습니다. 연결을 확인하고 로그아웃해 주세요.',true)
  })
  return
 }
 if(activity){
  localStorage.setItem(idleKey,String(now))
  remaining=idleLimit
 }
 warning.hidden=remaining>60000
 idleTimer=setTimeout(checkIdle,warning.hidden?remaining-60000:remaining)
}
function startIdle(session){
 const payload=session.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')
 const sid=JSON.parse(atob(payload)).session_id
 idleKey='wwr-idle-'+(sid||session.user.id)
 if(localStorage.getItem(idleKey)===null)localStorage.setItem(idleKey,String(Date.now()))
 checkIdle()
}
for(const type of ['pointerdown','keydown','wheel','touchstart','input']){
 window.addEventListener(type,event=>{if(event.isTrusted)checkIdle(true)},{capture:true,passive:true})
}
window.addEventListener('storage',event=>{if(event.key===idleKey)checkIdle()})
window.addEventListener('pageshow',()=>checkIdle())
document.addEventListener('visibilitychange',()=>checkIdle())
db.auth.onAuthStateChange(event=>{
 if(event==='SIGNED_OUT'){
  stopIdle()
  request++
  dirty=false
  main.inert=false
  login(expired?'30분 동안 사용하지 않아 로그아웃되었습니다.':'')
 }
})
db.auth.getSession().then(({data:{session}})=>{
 if(!session)return login(location.search.includes('error')?'Google 로그인을 완료하지 못했습니다.':'')
 startIdle(session)
 if(!expired)load()
})
