/* Notula – PMK 164/PMK.01/2021, lampiran hlm. 129–130 */
window.DCMMinutes=(()=>{
'use strict';
const E=escapeHtml,U=uiText;
const style=document.createElement('style');
style.textContent=`
.dcm-note{width:min(96vw,940px);height:94dvh;max-width:98vw;max-height:96dvh;margin:auto;padding:0;border:0;border-radius:14px;background:#edf1f6;color:#142b49}
.dcm-note[open]{display:flex;flex-direction:column}
.dcm-note::backdrop{background:#0c21388c}
.dcm-note header{display:flex;align-items:center;gap:10px;padding:10px 14px;background:white;flex-wrap:wrap}
.dcm-note header>div{flex:1;min-width:130px}
.dcm-note strong{font-weight:bold}
.dcm-note header strong{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:15px}
.dcm-note small{font-size:12px;color:#51647a}
.dcm-note main{overflow:auto;flex:1;overscroll-behavior:contain}
.dcm-note iframe{width:100%;height:100%;display:block;border:0}
.dcm-paper{box-sizing:border-box;width:min(100%,794px);min-height:100%;margin:12px auto;padding:5% 7%;background:white;color:black;font:11pt/1.35 Arial,sans-serif;overflow-wrap:anywhere;box-shadow:0 2px 8px #0b25451a;text-align:justify}
.dcm-paper .kop{display:flex;align-items:center;gap:1%;border-bottom:3px solid black;padding-bottom:8px;margin-bottom:20px;text-align:center;font-weight:bold}
.dcm-paper .kop img{width:12%}
.dcm-paper .kop div{flex:1;font-size:clamp(9px,1.8vw,14px)}
.dcm-paper .kop b{font-size:1.16em}
.dcm-paper .kop span{display:block;font-size:.7em;font-weight:400}
.dcm-paper h3,.dcm-paper h4,.dcm-paper p{font:inherit;color:black;margin:4px 0}
.dcm-paper h3,.dcm-paper h4{font-weight:bold;text-align:left;margin-top:12px;break-after:avoid}
.dcm-paper h4{margin-left:1.35em}
.dcm-paper h3:first-child{text-align:center}
.dcm-paper p{padding-left:1.35em}
.dcm-paper ul,.dcm-paper ol{padding-left:3em}
.dcm-paper table,#afRteCt table{width:100%;border-collapse:collapse;table-layout:fixed;margin:8px 0}
.dcm-paper td,.dcm-paper th,#afRteCt td,#afRteCt th{border:1px solid #444;padding:4px;text-align:left;vertical-align:top;overflow-wrap:anywhere}
.dcm-paper th:first-child,#afRteCt th:first-child{width:9%}
.dcm-paper table:has(tr:only-child td:nth-child(2):last-child){margin-top:28px;break-inside:avoid}
.dcm-paper tr:only-child td:first-child:nth-last-child(2),.dcm-paper tr:only-child td:nth-child(2):last-child{border:none;text-align:center}
.dcm-paper td span{color:#808080;font-size:10pt}
@media(max-width:620px){.dcm-paper{font-size:13px;margin:0;padding:5%}.dcm-note header{gap:5px;padding:8px}.dcm-paper th{font-size:11px}}
`;
document.head.append(style);
function kop(){
 return '<div class="kop"><img alt="Kemenkeu" src="'+DCM_MT_DOC_ENGINE.ONE_LOGO+'"><div><b>KEMENTERIAN KEUANGAN REPUBLIK INDONESIA</b><br>BADAN TEKNOLOGI, INFORMASI, DAN INTELIJEN KEUANGAN<br>PUSAT MANAJEMEN TRANSFORMASI DAN PERUBAHAN<span>GEDUNG JB. SUMARLIN LANTAI 1-6, JALAN DR. WAHIDIN RAYA NO. 1, JAKARTA 10710</span></div></div>';
}
function template(a,html){
 const safe=cmAfSanitizeHtml(html),text=cmAfHtmlText(safe);
 if(/A\.\s*Dasar/i.test(text)&&/E\.\s*Pelaksanaan Rapat/i.test(text))return safe;
 const date=s=>s&&Number.isFinite(Date.parse(s))?new Date(s+'T12:00:00').toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric'}):'[hari, tanggal]';
 const day=date(a.tglMulai)+(a.tglSelesai&&a.tglSelesai!==a.tglMulai?' s.d. '+date(a.tglSelesai):'');
 const time=[a.jamMulai,a.jamSelesai].filter(Boolean).join(' s.d. ')||a.waktu||a.waktuLegacy||'[waktu]';
 const stamp='<br><br><span>Ditandatangani secara elektronik</span><br><br>';
 return '<h3>NOTULA<br>'+E((a.namaKegiatan||'[Judul rapat]').toUpperCase())+'</h3>'+
 '<h3>A. Dasar</h3><p>'+E(a.undangan||a.suratTugas||'Surat Undangan [jabatan] Nomor [nomor] tanggal [tanggal]')+'</p>'+
 '<h3>B. Waktu dan Tempat</h3><p>Rapat dilaksanakan pada '+E(day)+' pukul '+E(time)+' bertempat di '+E(a.meetingLocation||a.lokasi||a.lokasiChannel||(a.meetingMode==='online'?'ruang rapat daring':'[tempat]'))+'.</p>'+
 '<h3>C. Agenda</h3><p>'+E(a.namaKegiatan||'[Agenda rapat]')+'</p>'+
 '<h3>D. Peserta</h3><table><tr><th>NO.</th><th>NAMA</th><th>JABATAN</th><th>UNIT ORGANISASI</th></tr><tr><td>1.</td><td>[Nama]</td><td>[Jabatan]</td><td>[Unit]</td></tr></table>'+
 '<h3>E. Pelaksanaan Rapat</h3><h4>I. Pembukaan</h4><p>[Pembukaan]</p><h4>II. Pembahasan</h4>'+
 (safe||'<p>[Pokok pembahasan]</p>')+'<h4>III. Simpulan</h4><p>[Simpulan dan tindak lanjut]</p>'+
 '<table><tr><td>Mengetahui<br>[Jabatan atasan notulis]<br>'+stamp+'[Nama lengkap pejabat]</td><td>Dibuat di [tempat]<br>pada tanggal [tanggal]<br>Notulis'+stamp+'[Nama lengkap notulis]</td></tr></table>';
}

function button(parent,label,click,cls='btn btn-outline btn-sm'){
 const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=label;b.onclick=click;parent.append(b);return b;
}
function viewer(title){
 const d=document.createElement('dialog');d.className='dcm-note';d.setAttribute('aria-label',title);
 d.innerHTML='<header><div><strong>'+E(title)+'</strong><small></small></div></header><main></main>';
 const top=d.querySelector('header'),body=d.querySelector('main'),status=d.querySelector('small');
 document.body.append(d);
 d.onclose=()=>{if(d.url)URL.revokeObjectURL(d.url);d.remove()};
 d.onkeydown=e=>e.stopPropagation();
 const open=()=>{button(top,U('Close','Tutup'),()=>d.close(),'btn btn-gold btn-sm');d.showModal()};
 return {d,top,body,status,open};
}
function draft(a,html){
 const v=viewer(a.namaKegiatan||'Notula'),content=template(a,html);
 v.status.textContent=U('Draft · Not electronically signed','Konsep · Belum ditandatangani secara elektronik');
 v.body.innerHTML='<article class="dcm-paper">'+kop()+'<section>'+content+'</section></article>';
 button(v.top,U('Download Word','Unduh Word'),async()=>{
  try{
   const blob=await DCM_MT_DOC_ENGINE.minutesDocx(v.body.querySelector('section'));
   const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='Konsep-Notula.docx';link.click();
   setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }catch(e){v.status.textContent=e.message}
 });
 v.open();
}
function editor(ct,wrap){
 const bar=wrap.querySelector('.af-rte-tb');
 if(bar.querySelector('[data-minutes]'))return;
 const values=()=>{
  const data=Object.fromEntries(new FormData(ct.closest('form')||document.getElementById('agendaForm')));
  if(data.meetingMode==='online')data.meetingLocation='';
  return data;
 };
 const update=()=>ct.dispatchEvent(new Event('input',{bubbles:true}));
 button(bar,U('Kemenkeu template','Template Kemenkeu'),()=>{
  ct.innerHTML=template(values(),ct.innerHTML);update();ct.scrollTop=0;ct.focus();
 },'').dataset.minutes='1';
 const add=button(bar,U('+ Participant','+ Peserta'),()=>{
  const table=ct.querySelector('table:has(th)');
  if(!table)return;
  const row=table.insertRow();for(const s of [row.rowIndex+'.','[Nama]','[Jabatan]','[Unit]'])row.insertCell().textContent=s;
  update();row.scrollIntoView({block:'nearest'});
 },'');
 const sync=()=>{add.hidden=!ct.querySelector('table:has(th)')};
 ct.addEventListener('input',sync);sync();
 button(bar,U('Preview','Pratinjau'),()=>draft(values(),ct.innerHTML),'');
}
function detail(a,modal){
 const panel=modal.querySelector('.notula-panel');
 if(!panel||panel.querySelector('[data-draft]'))return;
 button(panel,U('Preview minutes · Word','Pratinjau notula · Word'),()=>draft(a,a.notulaTeks||'')).dataset.draft='1';
}
function formatted(text){
 // Preserve the uploaded unit name and address when the index flattened the letterhead.
 let head='';
 const letter=text.trim().match(/^KEMENTERIAN KEUANGAN REPUBLIK INDONESIA\s+(BADAN .+?)\s+(PUSAT .+?)\s+(GEDUNG .+?)\s+(?=NOTULA\b)/is);
 if(letter){
  head='<div class="kop"><img alt="Kemenkeu" src="'+DCM_MT_DOC_ENGINE.ONE_LOGO+'"><div><b>KEMENTERIAN KEUANGAN REPUBLIK INDONESIA</b><br>'+E(letter[1])+'<br>'+E(letter[2])+'<span>'+E(letter[3])+'</span></div></div>';
  text=text.trim().slice(letter[0].length);
 }
 const lines=text.replace(/\s+(?=(?:A\.\s*Dasar|B\.\s*Waktu dan Tempat|C\.\s*Agenda|D\.\s*Peserta|E\.\s*Pelaksanaan Rapat|I\.\s*Pembukaan|II\.\s*Pembahasan|III\.\s*(?:Simpulan|Kesimpulan)|Mengetahui\b|NOTULA\b))/g,'\n')
 .replace(/([.:])\s+(?=\d{1,2}\.\s+[A-Z])/g,'$1\n');
 return head+lines.split(/\n+/).map(line=>{
  const m=line.trim().match(/^([A-EI]+\.\s*(?:Dasar|Waktu dan Tempat|Agenda|Peserta|Pelaksanaan Rapat|Pembukaan|Pembahasan|Simpulan|Kesimpulan))\b(.*)$/i);
  if(m)return '<h3>'+E(m[1])+'</h3><p>'+E(m[2].trim())+'</p>';
  if(/^NOTULA\b/.test(line))return '<h3 style="text-align:center">'+E(line)+'</h3>';
  return '<p>'+E(line)+'</p>';
 }).join('');
}
async function preview(meta){
 const v=viewer(meta.fileName||'Notula'),{d,body,status}=v;
 status.textContent=U('Loading…','Memuat…');
 button(v.top,U('Download original','Unduh asli'),()=>cmActivityNotulaDownload(meta));
 v.open();
 try{
  if(isLoggedIn()&&meta.filePartCount&&(/\.pdf$/i.test(meta.fileName)||meta.fileType==='pdf')){
   const parts=[];
   for(let i=1;i<=meta.filePartCount;i++){
    const part=JSON.parse(await firestoreGet(cmActivityNotulaFileKey(meta.id,i)));
    if(!d.open)return;
    if(!part?.data)throw Error('Missing part');
    parts.push(part.data);
   }
   const raw=atob(parts.join(''));
   if(!raw.slice(0,1024).includes('%PDF-')||(meta.sizeBytes&&raw.length!==Number(meta.sizeBytes)))throw Error('Invalid PDF');
   const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
   d.url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
   status.textContent=U('Original PDF','PDF asli');
   if(navigator.pdfViewerEnabled!==false){
    const frame=document.createElement('iframe');frame.title=meta.fileName||'Notula';frame.src=d.url+'#view=FitH';body.append(frame);return;
   }
   pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
   const pdf=await pdfjsLib.getDocument({data:bytes,isEvalSupported:false}).promise;
   const observer=new IntersectionObserver(entries=>entries.forEach(async entry=>{
    const canvas=entry.target;
    if(!entry.isIntersecting||!d.open)return;
    observer.unobserve(canvas);
    try{
     const page=await pdf.getPage(Number(canvas.dataset.page));
     const viewport=page.getViewport({scale:Math.min(2,1600/page.getViewport({scale:1}).width)});
     canvas.width=viewport.width;canvas.height=viewport.height;
     await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
    }catch{status.textContent=U('Page unavailable. Download the original.','Halaman gagal dimuat. Unduh file asli.')}
   }),{root:body,rootMargin:'400px'});
   if(!d.open){pdf.destroy();return}
   d.addEventListener('close',()=>{observer.disconnect();pdf.destroy()});
   for(let i=1;i<=pdf.numPages;i++){
    const canvas=document.createElement('canvas');canvas.dataset.page=i;canvas.width=794;canvas.height=1123;
    canvas.style.cssText='display:block;width:100%;height:auto;background:white;margin-bottom:10px';body.append(canvas);observer.observe(canvas);
   }
   return;
  }
 }catch{body.replaceChildren()}
 status.textContent=U('Formatted text · Layout may differ from original','Teks tertata · Tata letak dapat berbeda dari aslinya');
 let chunks=[];
 try{chunks=await cmActivityNotulaLoadChunks(meta)}catch{}
 if(!d.open)return;
 if(!chunks.length){body.textContent=U('Preview unavailable. Sign in and download the original.','Pratinjau tidak tersedia. Masuk dan unduh file asli.');return}
 body.innerHTML=chunks.map(c=>'<article class="dcm-paper"><small>'+E(c.locator||'')+'</small>'+formatted(c.text||'')+'</article>').join('');
}
return {preview,editor,detail};
})();
