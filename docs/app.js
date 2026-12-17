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
 if(args.approve_id||args.revoke_id){
  alert('권한을 변경하지 못했습니다. 사용자 목록을 다시 확인해 주세요.')
  return load()
 }
 if(args.work!==undefined)return alert('저장하지 못했습니다. 연결과 로그인 상태를 확인하세요.')
 return login('보고서를 불러올 수 없습니다. 로그아웃 후 Google 계정으로 다시 로그인해 주세요.',true)
 }
 if(result.pending){dirty=false;return login(result.waiting?waitingText:'가입 신청이 완료되었습니다. 관리자 승인 후 새로고침해 주세요.',true)}
 data=result
 if(!data.admin&&view>=2)view=0
 dirty=false
 render()
 watchPeople()
}
function permissions(){
 const status=r=>r.approved?'승인':r.waiting?'대기':'요청'
 const order=['요청','승인','대기']
 const users=[...data.rows].sort((a,b)=>order.indexOf(status(a))-order.indexOf(status(b)))
 return `<section class="permissions"><h2>사용자 권한 관리</h2>
 <p>${order.map(s=>s+' '+users.filter(r=>status(r)===s).length+'명').join(' · ')}</p>
 <div class="userline headings"><span>이름 / 이메일</span><span>상태</span><span>권한 변경</span></div>
 ${users.map(r=>`<div class="userline">
 <div>${esc(r.name)}<small>${esc(r.email)}</small></div>
 <span class="badge" data-state="${status(r)}">${status(r)}</span>
 ${r.id===data.me?'<small>관리자 (본인)</small>':r.approved?btn('revoke-'+r.id,'승인취소','cancel'):btn('approve-'+r.id,'승인처리','primary')}
 </div>`).join('')}
 <p>승인을 취소하면 대기 상태가 되며, 기존 보고서는 보존됩니다. 재신청 없이 다시 승인할 수 있습니다.</p></section>`
}
const waitingText='현재 대기 상태입니다. 재신청 없이 관리자가 다시 승인할 수 있습니다.'
async function checkAccess(){
 if(!data||data.admin||document.hidden||main.inert)return
 const snapshot=data
 const {data:allowed,error}=await db.rpc('wwr_can_join')
 if(!error&&allowed===false&&snapshot===data){
  request++
  main.inert=false
  dirty=false
  login(waitingText,true)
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
 if(data?.admin&&(id.startsWith('approve-')||id.startsWith('revoke-'))){
  const revoke=id.startsWith('revoke-')
  const target=data.rows.find(r=>r.id===id.slice(id.indexOf('-')+1))
  if(!target||target.id===data.me)return
  const action=revoke?'승인을 취소하고 대기로 전환':'보고서 접근을 승인'
  if(!confirm(target.name+' ('+target.email+') 님의 '+action+'하시겠습니까?'))return
  await load(revoke?{revoke_id:target.id}:{approve_id:target.id})
  if(data?.admin&&revoke){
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
db.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'){request++;main.inert=false;login()}})
db.auth.getSession().then(({data:{session}})=>session?load():login(location.search.includes('error')?'Google 로그인을 완료하지 못했습니다.':''))
