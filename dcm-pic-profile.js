/* DCM-94 · Klik nama PIC → panel profil di sisi kanan (sepadan dengan Modul Transformasi).
   Hanya membaca: papan Tim Pusmantap (cmTpDocs), Resource Tim CM, dan daftar aktivitas.
   Superadmin/CMO/PMO Pusat melihat profil lengkap; Pembaca & Tamu hanya nama, jabatan, tim, dan aktivitas. */
(function(w){
'use strict';
if(w.DCM_PIC_PROFILE)return;
const D=document,E=v=>escapeHtml(v),U=(e,i)=>uiText(e,i),T=v=>String(v==null?'':v).trim();
const fold=v=>T(v).normalize('NFKC').toLocaleLowerCase('id-ID').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const STR={kapus:'Kepala Pusat',kabid:'Kepala Bidang Program dan Manajemen Pengetahuan',psk:'Kepala Subbidang Program dan Sistem Kerja',tu:'Kepala Subbagian Tata Usaha',mp:'Kepala Subbidang Manajemen Pengetahuan'};
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const fmt=d=>d?dayjs(d).format('DD MMM YYYY'):'';
const full=()=>typeof cmCanMutate==='function'&&cmCanMutate();
/* Cocokkan nama; singkatan ("J. Pandu Asa") hanya bila tepat satu orang yang cocok. */
function match(name,list,key){const v=fold(name),hit=list.filter(p=>fold(key(p))===v);if(hit.length)return hit[0];const a=v.split(' ');if(a.length<2)return null;
 const m=list.filter(p=>{const b=fold(key(p)).split(' ');return b.length===a.length&&a.every((x,i)=>x.length===1?b[i].startsWith(x):b[i].length===1?x.startsWith(b[i]):x===b[i])});return m.length===1?m[0]:null}
function find(name){const docs=typeof w.cmTpDocs==='function'?w.cmTpDocs():[],doc=id=>docs.find(d=>d.id===id)||{},kp=doc('cfg-kp').kp||{},tim=doc('cfg-tim').tim||{};
 const al=(kp.alias||{})[name]||name,p=match(al,(doc('cfg-master').master||{}).pic||[],x=>x.n),r=match(al,state.resources||[],x=>x.nama)||{};
 const n=p?p.n:T(r.nama)||al,o=p||{},g=(a,b)=>T(o[a])||T(typeof r[b||a]==='object'?'':r[b||a]);
 const digits=T(o.nip||r.nip).replace(/\D/g,'');
 return {n,known:!!(p||r.nama),nk:g('nk','namaPanggilan'),jab:g('jab','jabatan'),pang:g('pang','pangkat'),nip:digits.length===18?digits:'',hp:g('hp'),emailK:g('emailK','emailKemenkeu'),emailP:g('emailP','emailPribadi'),asal:g('unitAsal'),keahlian:g('keahlian'),foto:g('foto'),
  jenis:o.jenis==='Sementara'?T(o.jenisSementara)||'Sementara':T(o.jenis)||T(r.jenisPegawai),
  teams:[...new Set([(kp.pt||{})[n],...((kp.ptx||{})[n]||[])].filter(Boolean))],str:Object.keys(STR).filter(k=>(kp.str||{})[k]===n).map(k=>STR[k]),
  units:Object.keys(kp.asg||{}).filter(u=>((kp.asg||{})[u]||[]).includes(n)).sort(),
  src:p||(r.nama?{status:r.status,statusMulai:r.statusMulai,statusSelesai:r.statusSelesai,wfhDays:r.wfhDays,cuti:r.rencanaCuti,penSelesai:r.penSelesai}:{}),
  cuti:(p?p.cuti:r.rencanaCuti)||[],ovr:tim.ovr||{},wfhd:Array.isArray(tim.wfhd)?tim.wfhd.map(Number):[5]}}
function acts(p){return (state.agendas||[]).filter(a=>a.tglMulai&&cmPicList(a.picTimCM).some(x=>fold(x)===fold(p.n)||!!match(x,[p],y=>y.n))).sort((a,b)=>String(b.tglMulai).localeCompare(String(a.tglMulai)))}
const on=(a,d)=>String(a.tglMulai).slice(0,10)<=d&&d<=(String(a.tglSelesai||'').slice(0,10)||String(a.tglMulai).slice(0,10));
function status(p,L){const d=today(),s=p.src,st=s.status||s.statusKerja||'WFO',in_=(!s.statusMulai||d>=s.statusMulai)&&(!s.statusSelesai||d<=s.statusSelesai),day=dayjs(d).day();
 if(!p.known)return '';if(st==='Nonaktif'&&(!s.statusMulai||d>=s.statusMulai))return U('Inactive','Tidak aktif');
 if(p.cuti.some(c=>c&&c.mulai&&c.mulai<=d&&d<=(c.selesai||c.mulai))||(st==='Cuti'&&in_))return U('On leave','Cuti');
 if(L.some(a=>on(a,d)&&(T(a.suratTugas)||/\{/.test(T(typeof a.suratTugasFiles==='string'?a.suratTugasFiles:JSON.stringify(a.suratTugasFiles||''))))))return U('Official travel','Dinas luar');
 if(day===0||day===6||cmIndonesiaHolidayForDate(d))return U('Day off','Libur');
 const o=p.ovr[p.n+'|'+d];if(o&&o.c)return o.c==='h'?'WFH':'WFO';
 return (st==='WFH'&&in_)||(s.wfhDays||[]).map(Number).includes(day)||p.wfhd.includes(day)?'WFH':'WFO'}
let el=null,from=null,cur='',tab='p';
function close(){if(!el)return;el.remove();el=null;if(from&&from.isConnected)from.focus();from=null}
const row=a=>`<button type="button" class="dpp-act" data-dpp-act="${E(a.id)}"><b>${E(fmt(a.tglMulai))}</b><span>${E(a.namaKegiatan)}<small>${E([a.waktu,a.unitPemohon].filter(Boolean).join(' · '))}</small></span></button>`;
function draw(){const p=find(cur),L=acts(p),F=full(),d=today(),now=L.filter(a=>on(a,d)),back=dayjs(d).subtract(30,'day').format('YYYY-MM-DD'),old=L.filter(a=>{const x=String(a.tglMulai).slice(0,10);return x>=back&&x<=d}),st=F?status(p,L):'';
 const fld=(l,v,wide)=>v?`<div${wide?' class="w"':''}><small>${l}</small><span>${E(v)}</span></div>`:'';
 const wa=p.hp.replace(/\D/g,'').replace(/^0/,'62'),ini=p.n.split(/\s+/).map(x=>x[0]).slice(0,2).join('').toUpperCase(),img=/^(data:image\/(?:jpeg|jpg|png|webp);base64,|https:\/\/)/i.test(p.foto)?`<img src="${E(p.foto)}" alt="">`:'';
 const DAY=[U('Sunday','Minggu'),U('Monday','Senin'),U('Tuesday','Selasa'),U('Wednesday','Rabu'),U('Thursday','Kamis'),U('Friday','Jumat'),U('Saturday','Sabtu')],wfh=[...new Set([...(p.src.wfhDays||[]).map(Number),...p.wfhd])].sort().map(i=>DAY[i]).filter(Boolean).join(', ');
 const leave=p.cuti.filter(c=>c&&c.mulai&&(c.selesai||c.mulai)>=d);
 const prof=`<div class="dpp-chips">${p.teams.map(t=>`<em>${E(t)}</em>`).join('')}${p.str.map(t=>`<em class="g">${E(t)}</em>`).join('')}${st?`<em class="s">${E(st)}</em>`:''}</div>
  ${!p.known?`<p class="dpp-note">${U('No profile for this name on the Tim Pusmantap board yet.','Profil untuk nama ini belum ada di Tim Pusmantap.')}</p>`:''}
  ${F&&(p.hp||p.emailK||p.emailP)?`<div class="dpp-ct">${p.hp?(wa.length>=9&&!/\*/.test(p.hp)?`<a href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp ${E(p.hp)}</a>`:`<span>${E(p.hp)}</span>`):''}${[p.emailK,p.emailP].filter(Boolean).map(m=>`<a href="mailto:${E(m)}">${E(m)}</a>`).join('')}</div>`:''}
  <div class="dpp-grid">${fld(U('Position','Jabatan'),p.jab,1)}${F?fld(U('Rank','Pangkat / Gol.'),p.pang)+fld('NIP',p.nip)+fld(U('Home unit','Unit asal'),p.asal)+fld(U('Employment','Status pegawai'),p.jenis)+(p.known?fld(U('WFH days','Jadwal WFH'),wfh):'')+fld(U('Skills','Keahlian'),p.keahlian,1):''}</div>
  ${p.units.length?`<h4>${U('Assisted units','Unit dampingan')}</h4><div class="dpp-chips">${p.units.map(u=>`<em>${E(u)}</em>`).join('')}</div>`:''}
  ${F&&p.known?`<h4>${U('Leave plan','Rencana cuti')}</h4>${leave.map(c=>`<div class="dpp-lv"><b>${E(c.jenis||'Cuti')}</b> ${E(fmt(c.mulai))}${c.selesai&&c.selesai!==c.mulai?' – '+E(fmt(c.selesai)):''}</div>`).join('')||`<p class="dpp-note">${U('None','Belum ada')}</p>`}`:''}`;
 const act=`<h4>${U('Today','Agenda hari ini')} (${now.length})</h4>${now.map(row).join('')||`<p class="dpp-note">${U('No agenda.','Tidak ada agenda.')}</p>`}<h4>${U('Last 30 days','30 hari terakhir')} (${old.length})</h4>${old.map(row).join('')||`<p class="dpp-note">${U('No activities.','Belum ada aktivitas.')}</p>`}<p class="dpp-note">${U('Total','Total')} ${L.length} ${U('activities','aktivitas')}</p>`;
 el.innerHTML=`<div class="dpp-shade" data-dpp-close></div><aside role="dialog" aria-modal="true" aria-label="${E(U('PIC profile','Profil PIC')+' '+p.n)}"><header><i>${E(ini)}${img}</i><div><h3>${E(p.nk||p.n)}</h3><p>${E(p.nk?p.n:p.jab)}</p></div><button type="button" class="dpp-x" data-dpp-close aria-label="${U('Close','Tutup')}">×</button></header>
  <div class="dpp-tabs" role="tablist">${[['p',U('Profile','Profil')],['a',U('Activities','Aktivitas')+' ('+old.length+')']].map(([k,l])=>`<button type="button" role="tab" data-dpp-tab="${k}" aria-selected="${tab===k}">${l}</button>`).join('')}</div><div class="dpp-bd">${tab==='p'?prof:act}</div></aside>`;
 el.querySelector('i img')?.addEventListener('error',e=>e.target.remove())}
function open(name,src){if(!name)return;close();from=src||null;cur=name;tab='p';el=D.createElement('div');el.id='dcmPicProfile';D.body.appendChild(el);draw();el.classList.add('in');el.querySelector('.dpp-x').focus()}
D.addEventListener('click',e=>{const t=e.target.closest?.('[data-pic-profile]');if(t){e.preventDefault();e.stopImmediatePropagation();open(t.dataset.picProfile,t);return}
 if(!el||!el.contains(e.target))return;e.stopImmediatePropagation();
 if(e.target.closest('[data-dpp-close]'))return close();
 const b=e.target.closest('[data-dpp-tab]');if(b){tab=b.dataset.dppTab;el.classList.remove('in');draw();el.querySelector(`[data-dpp-tab="${tab}"]`).focus();return}
 const a=e.target.closest('[data-dpp-act]');if(a){const id=a.dataset.dppAct;from=null;close();openDetail(id)}},true);
D.addEventListener('keydown',e=>{if(el&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close();return}
 if((e.key==='Enter'||e.key===' ')&&e.target.matches?.('[data-pic-profile]')){e.preventDefault();e.stopImmediatePropagation();open(e.target.dataset.picProfile,e.target)}},true);
const css=D.createElement('style');css.textContent=`[data-pic-profile]{cursor:pointer;border-radius:3px}[data-pic-profile]:is(:hover,:focus-visible){color:#1B5FB8;text-decoration:underline;text-underline-offset:2px}
#dcmPicProfile{position:fixed;inset:0;z-index:9500;font-family:Inter,Arial,sans-serif;color:#141B2E}#dcmPicProfile .dpp-shade{position:absolute;inset:0;background:rgba(8,27,61,.38)}
#dcmPicProfile aside{position:absolute;top:0;right:0;bottom:0;width:460px;max-width:100%;background:#fff;box-shadow:-12px 0 36px rgba(14,42,92,.22);display:flex;flex-direction:column}#dcmPicProfile.in aside{animation:dppIn .22s ease}@keyframes dppIn{from{transform:translateX(48px);opacity:0}}@media(prefers-reduced-motion:reduce){#dcmPicProfile.in aside{animation:none}}
#dcmPicProfile header{display:flex;gap:12px;align-items:center;padding:16px 18px;background:#12275A;color:#fff;border-bottom:3px solid #C8A84B}#dcmPicProfile header i{position:relative;flex:none;width:46px;height:46px;border-radius:50%;background:#254A8C;display:grid;place-items:center;font:700 15px Inter,Arial,sans-serif;overflow:hidden}#dcmPicProfile header img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}#dcmPicProfile header div{flex:1;min-width:0}#dcmPicProfile h3{margin:0;font-size:16px;color:#fff}#dcmPicProfile header p{margin:2px 0 0;font-size:12.5px;color:#C5D0E6}
#dcmPicProfile .dpp-x{border:0;background:none;color:#fff;font-size:24px;line-height:1;width:34px;height:34px;border-radius:8px;cursor:pointer}#dcmPicProfile .dpp-x:hover{background:rgba(255,255,255,.14)}
#dcmPicProfile .dpp-tabs{display:grid;grid-template-columns:1fr 1fr;border-bottom:1px solid #E3E7F1}#dcmPicProfile .dpp-tabs button{border:0;border-bottom:3px solid transparent;background:#fff;padding:11px;font:600 13px Inter,Arial,sans-serif;color:#5D6785;cursor:pointer}#dcmPicProfile .dpp-tabs [aria-selected=true]{color:#12275A;border-color:#C8A84B}
#dcmPicProfile .dpp-bd{flex:1;overflow:auto;padding:14px 18px 24px}#dcmPicProfile h4{margin:16px 0 7px;font-size:13px;color:#12275A}#dcmPicProfile .dpp-chips{display:flex;flex-wrap:wrap;gap:6px}#dcmPicProfile .dpp-chips em{font:600 12px Inter,Arial,sans-serif;background:#E7EFFC;color:#1B3A73;border-radius:7px;padding:3px 9px}#dcmPicProfile .dpp-chips .g{background:#F6EFDC;color:#6E5312}#dcmPicProfile .dpp-chips .s{background:#E2F4EA;color:#146B43}
#dcmPicProfile .dpp-ct{display:flex;flex-direction:column;gap:5px;margin-top:12px;font-size:13px;overflow-wrap:anywhere}#dcmPicProfile .dpp-ct a{color:#1B4F9C;font-weight:600}#dcmPicProfile .dpp-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}#dcmPicProfile .dpp-grid>div{border:1px solid #E3E7F1;background:#F8FAFD;border-radius:9px;padding:8px 11px;min-width:0}#dcmPicProfile .dpp-grid .w{grid-column:1/-1}#dcmPicProfile .dpp-grid small{display:block;font-size:11px;color:#5D6785}#dcmPicProfile .dpp-grid span{font-size:13px;font-weight:600;overflow-wrap:anywhere}
#dcmPicProfile .dpp-act{display:flex;gap:12px;width:100%;text-align:left;border:1px solid #E3E7F1;background:#fff;border-radius:9px;padding:9px 11px;margin-bottom:6px;cursor:pointer;font:500 13px Inter,Arial,sans-serif;color:#141B2E}#dcmPicProfile .dpp-act:hover{background:#F3F7FD}#dcmPicProfile .dpp-act b{flex:none;width:82px;font-size:12px;color:#1B3A73}#dcmPicProfile .dpp-act small{display:block;color:#5D6785;font-size:12px;margin-top:2px}#dcmPicProfile .dpp-lv{font-size:13px;padding:5px 0}#dcmPicProfile .dpp-note{margin:8px 0 0;font-size:12.5px;color:#5D6785}`;
D.head.appendChild(css);
w.DCM_PIC_PROFILE={open,close,find,match,status};
})(window);
