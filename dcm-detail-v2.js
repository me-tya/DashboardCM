/* Dashboard CM — read-only Detail Aktivitas, Opsi A (navy/gold). */
function cmSavedLetterNumber(row,latestNumber,isLatest){
 const valid=value=>{
   const n=String(value??'').trim();
   return n&&!/^[-–—]+$/.test(n)&&!/^(?:nomor|no\.?)\s*(?:(?:surat\s*)?(?:tugas|undangan)|surat|st|und)?[.:]?\s*$/i.test(n)&&!/^(?:letter number|assignment letter number|invitation number|initial|awal|nomor belum diisi|number not entered)$/i.test(n)&&! /^(?:https?:\/\/|www\.)/i.test(n)?n:'';
 };
 return valid(row?.nomor)||(isLatest?valid(latestNumber):'');
}
/* Letter display: never use version labels as subject or another letter's number. */
function cmLetterKindNumber(value,key,fromFilename=false){
 const raw=String(value??'').trim();
 const normalized=raw.replace(/[_\s]+/g,'/');
 const pattern=key==='suratTugas'?/\bST-\d{1,6}(?:\/[A-Za-z0-9.-]{1,25}){1,5}\/(?:19|20)\d{2}\b/i:/\b(?:UND|ND|S|B|SR|U|UNDANGAN)-\d{1,6}(?:\/[A-Za-z0-9.-]{1,25}){1,5}\/(?:19|20)\d{2}\b/i;
 const match=(fromFilename?normalized:raw.replace(/\s*\/\s*/g,'/')).match(pattern);
 return match?match[0]:'';
}
function cmLetterSubjectValue(row){
 for(const v of [row?.hal,row?.perihal,row?.ket]){
   const s=String(v??'').trim();
   if(s&&!/^(?:[-–—]+|awal|initial|data lama|earlier data|(?:revisi|revision|rev\.?|versi|version)(?:\s+\d+)?|link utama(?:\s*\(data lama\))?|main link(?:\s*\(earlier data\))?)$/i.test(s))return s;
 }
 return '';
}
function cmLetterDisplayNumber(row,latest,isLatest,key){
 const n=cmSavedLetterNumber(row,latest,isLatest);
 if(n&&!/^(?:ST|UND|ND|S|B|SR|U)-/i.test(n))return cmLetterKindNumber(row?.name,key,true)||'';
 return cmLetterKindNumber(n,key)||cmLetterKindNumber(isLatest?latest:'',key)||cmLetterKindNumber(row?.name,key,true);
}
function cmLetterDisplaySubject(a,row,key,U){
 if(key==='suratTugas'){
   const title=String(a.namaKegiatan||'').trim();
   return title?(U('Assignment Letter','Surat Tugas')+' '+title):'';
 }
 return cmLetterSubjectValue(row);
}
const cmDetailLetterMetadataCache=new Map();
function cmLetterMetadataFromText(text,key){
 const lines=String(text||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 const header=lines.slice(0,28),numberLine=header.findIndex(s=>/^(?:nomor|number)\b/i.test(s));
 const ann=lines.findIndex(s=>s.startsWith('\u2063'));
 const candidates=[numberLine>=0?header.slice(numberLine,numberLine+2).join(' '):'',ann>=0?lines.slice(ann).join(' '):'',...header];
 const number=candidates.map(s=>cmLetterKindNumber(s,key)).find(Boolean)||'';
 let subject='';
 if(key==='undangan'){
   const i=header.findIndex(s=>/^(?:hal|perihal|subject)\s*(?::|：|\t|$)/i.test(s));
   if(i>=0){
     const first=header[i].replace(/^(?:hal|perihal|subject)\s*[:：]?\s*/i,'');
     const parts=first?[first]:[];
     for(let j=i+1;j<header.length&&j<=i+3;j++){
       const line=header[j];
       if(/^(?:nomor|sifat|lampiran|hal|perihal|yth\.?|kepada|dari|tanggal|tembusan|sehubungan|dalam rangka|dengan hormat|bersama ini|menindaklanjuti|jakarta\b|hari\b|waktu\b|pukul\b|tempat\b)/i.test(line))break;
       parts.push(line.replace(/^[:：]\s*/,''));
     }
     subject=parts.join(' ').replace(/\s+/g,' ').trim();
   }
 }
 return {number,subject};
}
async function cmReadDetailLetterMetadata(file,key){
 const cacheKey=key+':'+(file.refId||file.url||'');
 if(cacheKey===key+':')return {};
 if(cmDetailLetterMetadataCache.has(cacheKey))return cmDetailLetterMetadataCache.get(cacheKey);
 const task=(async()=>{
   const name=String(file.name||''),mime=String(file.mime||'');
   if(!file.refId&&!/\.pdf(?:$|[?#])/i.test(file.url||''))return {};
   if(!/pdf/i.test(mime)&&!/\.pdf$/i.test(name)&&!/\.pdf(?:$|[?#])/i.test(file.url||''))return {};
   const source=file.refId?await fetchDocImageDataUrl(file.refId):file.url;
   if(!source||! /^(?:data:application\/pdf|blob:|https?:\/\/)/i.test(source)||!window.pdfjsLib)return {};
   const response=await fetch(source);if(!response.ok)return {};
   const blob=await response.blob();
   const lib=window.pdfjsLib;lib.GlobalWorkerOptions.workerSrc=lib.GlobalWorkerOptions.workerSrc||'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
   const loading=lib.getDocument({data:await blob.arrayBuffer(),isEvalSupported:false});
   try{
     const pdf=await loading.promise,pg=await pdf.getPage(1),content=await pg.getTextContent(),groups=[];
     for(const x of content.items){
       if(typeof x.str!=='string'||!x.str.trim())continue;
       const y=x.transform[5];let group=groups.find(g=>Math.abs(g.y-y)<=3);
       if(!group){group={y,items:[]};groups.push(group);}
       group.items.push(x);
     }
     const lines=groups.sort((a,b)=>b.y-a.y).map(g=>g.items.sort((a,b)=>a.transform[4]-b.transform[4]).map(x=>x.str).join(' ').trim());
     try{const annotations=await pg.getAnnotations();const values=annotations.flatMap(a=>[a.fieldValue,a.contentsObj?.str,a.contents]).filter(v=>typeof v==='string'&&v.trim());if(values.length)lines.push('\u2063'+values.join('\n'));}catch(e){}
     return cmLetterMetadataFromText(lines.join('\n'),key);
   }finally{await loading.destroy();}
 })().catch(()=>{cmDetailLetterMetadataCache.delete(cacheKey);return {};});
 if(cmDetailLetterMetadataCache.size>=100)cmDetailLetterMetadataCache.delete(cmDetailLetterMetadataCache.keys().next().value);
 cmDetailLetterMetadataCache.set(cacheKey,task);
 return task;
}

function cmDetailV2(a,id){
  const U=uiText,E=x=>escapeHtml(String(x??'')),modal=document.getElementById('detailModal');
  const cs=getCategoryStyle(a.kategori),ss=STATUS_STYLES[a.statusNorm]||STATUS_STYLES.Scheduled;
  const eo=cmIsEoEnabled(a.eoEnabled),can=cmCanMutate(),f=cmRptDocFlags(a);
  const docCount=CM_RPT_DOC_KEYS.filter(k=>f[k]).length,docPercent=Math.round(100*docCount/5);
  const val=x=>String(x??'').trim()||'-';
  const publicCode=cmActivityPublicCode(a);
  const kv=(label,value,raw=false)=>`<div class="cd-kv"><span>${E(label)}</span><div>${raw?value:E(val(value))}</div></div>`;
  const sec=(num,title,content)=>`<section class="cd-section"><div class="cd-section-title"><span class="cd-section-idx">${num}</span><b>${E(title)}</b></div><div class="cd-section-content">${content}</div></section>`;
  const pendingLetterMetadata=[];
  const docs=(key,label)=>{
    const rows=parseActivityFiles(a[key+'Files']).slice().reverse();
    const legacy=String(a[key+'Url']||'').trim(),num=String(a[key]||'').trim();
    if(legacy&&!rows.some(x=>x.url===legacy))rows.push({url:legacy,nomor:num,name:legacy,ket:'Data lama'});
    const header=`<div class="cd-doc-group-title"><b>${E(label)}</b><small>${rows.length} ${U('versions','versi')}</small><div class="cd-letter-tools">${can?`<button type="button" class="cd-letter-tool cd-letter-upload" data-cd-letter-upload="${key}" title="${E(U('Open the letter editor to add a new version','Buka editor surat untuk menambahkan versi baru'))}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"/></svg><span>${rows.length?U('Upload revision','Unggah revisi'):U('Upload','Unggah')}</span></button>`:''}<button type="button" class="cd-letter-tool" data-cd-letter-history="${key}" aria-expanded="false" aria-controls="cd-letter-history-${key}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 1 3 6.7M3 4v8h8m1-5v5l3 2"/></svg><span>${U('History','Riwayat')}</span><span class="cd-letter-chevron" aria-hidden="true">⌄</span></button></div></div>`;
    const history=content=>`<div class="cd-doc-history cd-letter-history" id="cd-letter-history-${key}" hidden>${content}</div>`;
    const emptyHistory=`<div class="cd-letter-history-note">${U('No previous versions yet.','Belum ada versi sebelumnya.')}</div>`;
    if(!rows.length)return `<div class="cd-doc-group">${header}<div class="cd-doc-empty"><span>${/^[-–—]$/.test(num)?U('Not required','Tidak ada / tidak diperlukan'):num?E(num):U('No document yet','Belum ada dokumen atau tautan')}</span></div>${history(emptyHistory)}</div>`;
    const one=(x,i)=>{
      const name=String(x.name||'').toLowerCase(),mime=String(x.mime||'').toLowerCase();
      const type=/\.pdf$/.test(name)||mime.includes('pdf')?'PDF':x.url&&!x.refId?'LINK':/\.(docx?|odt)$/.test(name)||mime.includes('word')?'DOC':/\.(xlsx?|csv)$/.test(name)?'XLS':'FILE';
      const at=String(x.tanggalSurat||x.at||'').trim(),dt=at&&dayjs(at.slice(0,10)).isValid()?dayjs(at.slice(0,10)).locale(currentLang).format('D MMM YYYY'):'—';
      const descr=cmLetterDisplaySubject(a,x,key,U),rawurl=String(x.url||'').trim(),url=/^www\./i.test(rawurl)?'https://'+rawurl:rawurl,allowed=/^https?:\/\//i.test(url),ref=String(x.refId||'').trim();
      const att=allowed?`href="${E(url)}" target="_blank" rel="noopener noreferrer"`:ref?`href="#" data-generic-ref="${E(ref)}" data-name="${E(x.name||'file')}" data-mime="${E(x.mime||'application/octet-stream')}"`:'';
      const savedNumber=cmLetterDisplayNumber(x,num,i===0,key),number=E(savedNumber||U('Number not entered','Nomor belum diisi'));
      const needsMetadata=!savedNumber||(key==='undangan'&&!descr);
      const metaId=needsMetadata&&i===0&&att?pendingLetterMetadata.push({file:{...x,url},key,savedNumber,descr})-1:null;
      const metaAttr=metaId===null?'':` data-cd-letter-meta="${metaId}"`;
      const action=att?`<a class="cd-doc-act" ${att} title="${U('Open or download','Buka atau unduh')}" aria-label="${U('Open or download','Buka atau unduh')}">${allowed?'↗':'↓'}</a>`:'';
      return `<div class="cd-doc-row"${metaAttr}><span class="cd-doc-dot ${i===0?'current':''}"></span><span class="cd-doc-type ${type.toLowerCase()}">${type}</span><div class="cd-doc-main">${att?`<a class="cd-doc-link" ${window.cmLetterPreviewAttrs({...x,url,nomor:savedNumber},key)}>${number}</a>`:`<b>${number}</b>`}<small>v${rows.length-i}${i===0?' · '+U('Latest','Terbaru'):''}</small></div><div class="cd-doc-desc"><small class="cd-doc-desc-label">${U(key==='undangan'?'Subject':'Assignment',key==='undangan'?'Hal':'Penugasan')}</small><span data-cd-letter-subject>${E(descr||U('Subject not entered','Hal belum diisi'))}</span></div><span class="cd-doc-date">${dt}</span><div class="cd-doc-actions">${action}</div></div>`;
    };
    return `<div class="cd-doc-group">${header}${one(rows[0],0)}${history(rows.length>1?`<div class="cd-letter-history-note">${U('Previous versions','Versi sebelumnya')} (${rows.length-1})</div>${rows.slice(1).map((x,i)=>one(x,i+1)).join('')}`:emptyHistory)}</div>`;
  };
  const statusPanels=(!a.statusNeedsUpdate&&a.statusNorm==='Ongoing'&&can)?`<div class="status-update-panel ongoing"><div><b>${U('This activity is in progress.','Kegiatan sedang berlangsung.')}</b><div>${U('You may mark it completed early.','Dapat ditandai selesai lebih awal.')}</div></div><div><button type="button" class="btn btn-gold btn-sm" id="detailQuickComplete">${U('Mark completed','Tandai Selesai')}</button><button type="button" class="btn btn-outline btn-sm" id="detailQuickStatus">${U('Update status','Ubah Status')}</button></div></div>`:a.statusNeedsUpdate&&can?`<div class="status-update-panel"><div><b>${U('Update required','Perlu Pembaruan Status')}</b><div>${U('Activity time has passed. Confirm its status.','Waktu kegiatan telah berlalu. Konfirmasikan statusnya.')}</div></div><div><button type="button" class="btn btn-gold btn-sm" id="detailQuickComplete">${U('Mark completed','Tandai Selesai')}</button><button type="button" class="btn btn-outline btn-sm" id="detailQuickStatus">${U('Update status','Ubah Status')}</button></div></div>`:'';
  const badge=`<div class="cd-badges"><span class="status-badge" style="background:${a.layanan==='Yes'?'var(--blue-bg)':'var(--gold-100)'};color:${a.layanan==='Yes'?'var(--navy-700)':'#8A6A1B'}">${a.layanan==='Yes'?t('serviceBadgeCheck'):t('nonServiceBadge')}</span><span class="cat-badge" style="background:${cs.bg};color:${cs.fg}">${E(a.kategori)}</span><span class="status-badge" style="background:${ss.bg};color:${ss.fg}">${E(activityStatusLabel(a.statusNorm))}</span>${a.statusNeedsUpdate?`<span class="status-update-badge">${U('Needs update','Perlu Update')}</span>`:''}${eo?`<span class="eo-mini-badge">EO ${cmEoProgress(a.eoChecklist).done}/${cmEoProgress(a.eoChecklist).total}</span>`:''}</div>`;
  const mode=getMeetingMode(a),loc=mode!=='online'?getMeetingLocation(a):'',meetingLink=mode!=='offline'?getMeetingLink(a):'';
  const meeting=`${kv(U('Method','Metode Pelaksanaan'),`<span class="meeting-detail-badge">${E(meetingModeLabel(mode))}</span>`,true)}${mode!=='online'?kv(U('Location','Lokasi Rapat'),loc):''}${mode!=='offline'?kv(U('Meeting link','Tautan Rapat'),renderLocationWithCopy(meetingLink,false,a.id),true):''}`;
  const date=fmtDate(a.tglMulai)+(a.tglSelesai&&a.tglSelesai!==a.tglMulai?' – '+fmtDate(a.tglSelesai):'');
  const mainInfo=`<div class="cd-kv-grid">${kv(U('Date','Tanggal'),date)}${kv(U('Time','Waktu'),a.waktu)}${kv(U('Requesting unit','Unit Pengusul'),a.unitPemohon)}${kv('PIC Tim CM',cmPicHtml(a.picTimCM),true)}${kv(U('Related program','Program Terkait'),a.programTerkait)}${kv(U('Speaker unit','Unit Asal Narasumber'),a.unitAsalNarsum)}${kv(U('Category','Kategori'),a.kategori)}${kv(U('Service','Layanan'),a.layanan)}${meeting}</div><div class="cd-kv-wide">${kv(U('Target participants','Target Peserta'),a.pesertaTarget)}</div>`;
  const summaryText=String(a.tujuanOutput||a.ringkasanHasil||a.catatan||'').trim();
  const summary=`<details class="cd-summary" open><summary><span class="cd-gold-icon">${CM_AF_ICONS.doc}</span>${U('Activity summary','Ringkasan Kegiatan')}<span class="cd-summary-chevron">⌄</span></summary><div class="cd-summary-text">${summaryText?E(summaryText):`<span class="cd-muted">${U('No summary has been entered.','Ringkasan kegiatan belum diisi.')}</span>`}</div></details>`;
  // Display the saved references as readable names, without modifying activity data.
  const ikuYear=String(a.tglMulai||'').slice(0,4)||String(new Date().getFullYear());
  const ikuDetailText=()=>{
    const api=window.DCMIKU;
    const codes=api?[...new Set(api.refsOf(a))]:[];
    if(!codes.length)return U('No IKU selected','Belum ada IKU dipilih');
    const master=new Map(api.ref(ikuYear).map(r=>[String(r.kode||'').replace(/\s+/g,''),String(r.nama||'').trim()]));
    return codes.map(code=>code+' — '+(master.get(code)||U('Name not found in IKU reference for ','Nama belum tersedia di Referensi IKU tahun ')+ikuYear)).join('\n');
  };
  const wbsDetailText=()=>{
    const api=window.ActivityWBS;
    const items=api?api.items(a):[];
    if(!items.length)return U('No WBS stage selected','Belum ada tahapan WBS dipilih');
    return items.map(w=>{
      const component=api.LABELS[w.wbsLevel4]||w.wbsLevel4||'';
      const stage=w.wbsLevel5||U('Stage not selected','Tahapan belum dipilih');
      return component&&component!==stage?component+' — '+stage:stage;
    }).join('\n');
  };
  const info=`${statusPanels}${sec('1',U('Main information','Informasi Utama'),mainInfo)}${sec('2',U('IKU & WBS','IKU & Tahapan WBS'),`<div class="cd-kv-grid">${kv(U('Related IKU','IKU terkait'),`<span data-cd-iku-name>${E(ikuDetailText())}</span>`,true)}${kv(U('WBS stages','Tahapan WBS'),wbsDetailText())}</div>`)}${summary}${sec('3',U('Letter basis','Dasar Surat'),docs('undangan',U('Invitation letter','Surat Undangan'))+docs('suratTugas',U('Assignment letter','Surat Tugas')))}`;
  const plan=`${sec('1',U('Goal and notes','Tujuan & Catatan'),`<div class="cd-kv-grid">${kv(U('Goal / output','Tujuan / Output'),a.tujuanOutput)}${kv(U('Notes','Catatan'),a.catatan)}</div>`)}${sec('2',U('Status and PIC','Status & PIC'),`<div class="cd-kv-grid">${kv('Status',activityStatusLabel(a.statusNorm))}${kv('PIC Tim CM',cmPicHtml(a.picTimCM),true)}</div>`)}${sec('3',U('Speakers and participants','Narasumber & Peserta'),`<div class="cd-kv-grid">${kv(U('Speaker unit','Unit Asal Narasumber'),a.unitAsalNarsum)}${kv(U('Target participants','Target Peserta'),a.pesertaTarget)}</div>`)}${eo?sec('EO',U('Event Organizer','Event Organizer'),`${U('Event enabled','Event diaktifkan')} · ${cmEoProgress(a.eoChecklist).done}/${cmEoProgress(a.eoChecklist).total} ${U('tasks complete','tugas selesai')}`):''}`;
  const run=`${sec('1',U('Materials','Materi'),`<div class="cd-rendered">${renderMateriValue(a.materi)}${renderActivityFileList(a.materiFiles)}</div>`)}${sec('2',U('Meeting minutes','Notula Rapat'),`<div class="cd-rendered">${renderActivityNotulaDetail(a)}${a.notulaTeks?`<div class="afv-notula">${cmAfSanitizeHtml(a.notulaTeks)}</div>`:''}</div>`)}`;
  const outputSection=(key)=>`<div data-cd-output="${key}">${cmAfOutputActions(parseActivityFiles(a[key]))}</div>`;
  const res=`${sec('1',U('Documentation','Dokumentasi'),renderDocumentationGallery(a.dokumentasi))}${sec('2',U('Attendance','Presensi / Daftar Hadir'),outputSection('daftarHadirFiles'))}${sec('3',U('Signed minutes','Notula TTE'),outputSection('notulaTteFiles'))}${sec('4',U('Minutes transmittal memo','ND Penyampaian Notula'),outputSection('ndNotulaFiles'))}${sec('5',U('Conclusion','Kesimpulan'),`<div class="cd-kv-grid">${kv(U('Summary','Ringkasan'),a.ringkasanHasil)}${kv(U('Obstacles','Kendala'),a.kendala)}${kv(U('Follow-up','Tindak Lanjut'),a.tindakLanjut)}</div>`)}${sec('6',U('Other outputs','Output Lainnya'),outputSection('outputLainnyaFiles'))}${sec('7',U('Activity report','Laporan Aktivitas'),`<p class="cd-muted">${U('Generate a formal report from the saved activity, minutes and attached documents.','Buat laporan dari data aktivitas, notula, dan dokumen yang telah tersimpan.')}</p><button type="button" class="btn btn-gold btn-sm" data-cd-report>${U('Generate activity report','Buat Laporan Aktivitas')}</button>`)}`;
  const panels={info,plan,eo:eo?`<div class="cd-eo">${renderEoChecklistDetail(a)}</div>`:'',run,res};
  const tabs=CM_AF_TABS.filter(t=>t.k!=='eo'||eo);
  modal.innerHTML=`<div class="modal-box cm-af cm-detail"><aside class="af-nav">
    <span class="af-mode">◉ ${U('VIEW ACTIVITY','LIHAT AKTIVITAS')}</span>
    <div class="af-sum"><b>${E(a.namaKegiatan)}</b><div class="af-sum-meta"><span>${E(date)}</span><span>${E(a.unitPemohon||'')}</span></div><span class="af-st s-${E(a.statusNorm)}">${E(activityStatusLabel(a.statusNorm))}</span></div>
    <div class="af-prog"><svg viewBox="0 0 60 60" width="52" height="52" aria-hidden="true"><circle cx="30" cy="30" r="24" fill="none" stroke="rgba(255,255,255,.14)" stroke-width="7"/><circle cx="30" cy="30" r="24" fill="none" stroke="#E9C866" stroke-width="7" stroke-dasharray="${(150.8*docPercent/100).toFixed(1)} 151" stroke-linecap="round" transform="rotate(-90 30 30)"/></svg><div><b>${docPercent}%</b><small>${U('Document completeness','Kelengkapan dokumen')}<br>${docCount}/5 ${U('types','jenis')}</small></div></div>
    <div class="af-tabs" role="tablist" aria-label="${U('Activity detail sections','Bagian detail aktivitas')}">${tabs.map(t=>`<button type="button" role="tab" class="af-tab ${t.k==='info'?'on':''}" aria-selected="${t.k==='info'}" data-cd-tab="${t.k}"><span class="ic">${CM_AF_ICONS[t.k]}</span><span class="tx"><b>${cmAfL(t)[0]}</b><small>${cmAfL(t)[1]}</small></span></button>`).join('')}</div>
    <div class="af-navfoot">${U('Read-only mode. Use Edit Activity to change the saved data.','Mode lihat. Gunakan Ubah Aktivitas untuk mengubah data yang tersimpan.')}</div>
    </aside><div class="af-main">
      <div class="modal-head"><div class="cd-head-title"><span class="af-num">${CM_AF_ICONS.doc}</span><div class="af-ttl"><h2>${t('activityDetails')}</h2><p>${U('Activity information and documents','Informasi dan dokumen aktivitas')}</p></div></div>
        <button type="button" class="modal-close" id="closeDetail" aria-label="${U('Close','Tutup')}">&times;</button></div>
      <div class="modal-body cd-body">${badge}<div class="cd-title-banner"><span class="cd-gold-bar"></span><h3>${E(a.namaKegiatan)}</h3><button type="button" class="cd-id" data-cd-copy-code title="${U('Copy activity number','Salin nomor aktivitas')}" aria-label="${U('Copy activity number','Salin nomor aktivitas')}" style="border:0;cursor:pointer;font-family:inherit">${E(publicCode)}</button></div>
        ${tabs.map(t=>`<div class="cd-panel ${t.k==='info'?'on':''}" data-cd-panel="${t.k}">${panels[t.k]||''}</div>`).join('')}</div>
      <div class="modal-foot cd-footer">
        <span class="cd-foot-note">${U('Read-only mode · saved activity','Mode lihat · data tersimpan')}</span>
        <button type="button" id="detailCloseBottom" class="btn btn-outline btn-sm">${U('Close','Tutup')}</button>
        <details class="cd-menu"><summary title="${U('More actions','Aksi lainnya')}" aria-label="${U('More actions','Aksi lainnya')}">⋮</summary><div class="cd-menu-drop">${can?`<button type="button" id="detailDuplicate">${U('Duplicate','Duplikasi')}</button>`:''}<button type="button" id="detailHistory">${U('History','Riwayat')}</button>${eo?`<button type="button" id="detailManageEvent">${U('Manage Event','Kelola Event')}</button>`:''}${can?`<button type="button" id="detailDelete" class="cd-danger">${U('Delete','Hapus')}</button>`:''}</div></details>
        ${can?`<button type="button" id="detailEdit" class="btn btn-outline">${U('Edit Activity','Ubah Aktivitas')}</button>`:''}
        <button type="button" id="detailReport" class="btn btn-gold cd-report-btn">${CM_AF_ICONS.doc} ${U('Generate activity report','Buat Laporan Aktivitas')}</button>
      </div>
      </div></div>`;
  modal.classList.remove('hidden');
  const ikuDetailNode=modal.querySelector('[data-cd-iku-name]');
  if(ikuDetailNode&&window.DCMIKU&&typeof window.DCMIKU.load==='function'){
    window.DCMIKU.load().then(()=>{if(ikuDetailNode.isConnected)ikuDetailNode.textContent=ikuDetailText();}).catch(()=>{});
  }

  hydrateDocThumbs(modal);hydrateGenericActivityFiles(modal);
  modal.querySelectorAll('[data-cd-letter-meta]').forEach(async row=>{
    const entry=pendingLetterMetadata[Number(row.dataset.cdLetterMeta)];if(!entry)return;
    const meta=await cmReadDetailLetterMetadata(entry.file,entry.key);if(!row.isConnected)return;
    const link=row.querySelector('.cd-doc-link');
    if(!entry.savedNumber&&meta.number&&link){
      link.textContent=meta.number;
      try{const payload=JSON.parse(link.dataset.cmLetterPreview);payload.nomor=meta.number;link.dataset.cmLetterPreview=JSON.stringify(payload);}catch(e){}
    }
    if(!entry.descr&&meta.subject&&entry.key==='undangan')row.querySelector('[data-cd-letter-subject]').textContent=meta.subject;
  });
  modal.querySelectorAll('[data-cd-letter-history]').forEach(btn=>btn.addEventListener('click',()=>{
    const panel=modal.querySelector('#cd-letter-history-'+btn.dataset.cdLetterHistory);
    if(!panel)return;
    panel.hidden=!panel.hidden;
    btn.setAttribute('aria-expanded',String(!panel.hidden));
  }));
  modal.querySelectorAll('[data-cd-letter-upload]').forEach(btn=>btn.addEventListener('click',()=>{
    if(!cmCanMutate())return cmDenyMutation();
    const key=btn.dataset.cdLetterUpload;
    window.cmAfNextTab='info';
    modal.classList.add('hidden');
    openForm(id);
    const slot=document.querySelector('#agendaForm [data-af-letter="'+key+'"]');
    if(!slot){toast(U('Use Edit Activity to add the letter.','Gunakan Ubah Aktivitas untuk menambah surat.'),'info');return;}
    if(typeof slot._afOpen==='function')slot._afOpen(true);
    const number=slot.querySelector('[name="'+key+'"]');
    const target=!number?.value||/^[-–—]$/.test(number.value.trim())?number:slot.querySelector('[data-af-ket]');
    slot.scrollIntoView({block:'center',behavior:'auto'});
    target?.focus({preventScroll:true});
  }));
  modal.querySelectorAll('[data-cd-output]').forEach(host=>cmAfOutputBind(host,parseActivityFiles(a[host.dataset.cdOutput])));
  modal.querySelector('#closeDetail').onclick=()=>modal.classList.add('hidden');
  modal.querySelector('#detailCloseBottom').onclick=()=>modal.classList.add('hidden');
  modal.querySelector('[data-cd-copy-code]')?.addEventListener('click',async()=>{
    try{
      if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(publicCode);}
      else {const t=document.createElement('textarea');t.value=publicCode;t.style.position='fixed';t.style.opacity='0';document.body.appendChild(t);t.select();if(!document.execCommand('copy'))throw Error('copy unavailable');t.remove();}
      toast(U('Activity number copied','Nomor aktivitas disalin'),'success');
    }catch(e){toast(U('Cannot copy automatically','Tidak dapat menyalin secara otomatis'),'error');}
  });
  modal.querySelectorAll('[data-cd-tab]').forEach(b=>b.onclick=()=>{
    const k=b.dataset.cdTab;modal.querySelectorAll('[data-cd-tab]').forEach(t=>{t.classList.toggle('on',t.dataset.cdTab===k);t.setAttribute('aria-selected',String(t.dataset.cdTab===k));});
    modal.querySelectorAll('[data-cd-panel]').forEach(p=>p.classList.toggle('on',p.dataset.cdPanel===k));modal.querySelector('.cd-body').scrollTop=0;
  });
  modal.querySelectorAll('#detailReport,[data-cd-report]').forEach(b=>b.onclick=()=>cmGenerateSingleActivityDocx(a));
  modal.querySelector('#detailEdit')?.addEventListener('click',()=>{window.cmAfNextTab=modal.querySelector('[data-cd-tab].on')?.dataset.cdTab||'info';modal.classList.add('hidden');openForm(id);});
  modal.querySelector('#detailDuplicate')?.addEventListener('click',()=>{modal.classList.add('hidden');cmAfDuplicate(id);});
  modal.querySelector('#detailDelete')?.addEventListener('click',()=>{modal.classList.add('hidden');openConfirmDelete(id);});
  modal.querySelector('#detailHistory')?.addEventListener('click',()=>{modal.classList.add('hidden');openActivityLog(id,{returnToDetail:true,activity:a});});
  modal.querySelector('#detailManageEvent')?.addEventListener('click',()=>{modal.classList.add('hidden');openEoWorkspace(id,{returnToDetail:true});});
  modal.querySelector('#detailQuickComplete')?.addEventListener('click',async e=>{e.currentTarget.disabled=true;await cmQuickCompleteActivity(id);});
  modal.querySelector('#detailQuickStatus')?.addEventListener('click',()=>{modal.classList.add('hidden');openForm(id);});
  modal.querySelectorAll('[data-inline-copy-link]').forEach(b=>b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();copyActivityLocationLink(a);}));
  cmWireActivityNotulaDetail(a,modal);
}
window.cmDetailV2=cmDetailV2;


/* Invitation Preview First: keep existing invitation sources/downloads; show preview before download. */
(function(){
 'use strict';
 var KEY='cm-inv-preview-first',active=null,files=[],token=0;
 var tr=(en,id)=>typeof uiText==='function'?uiText(en,id):id;
 var nm=f=>String(f.name||(f.url&&typeof fileNameFromUrl==='function'?fileNameFromUrl(f.url):'')||'Undangan');
 var safe=u=>/^https?:\/\//i.test(String(u||''))?String(u):'';
 var html=s=>typeof escapeHtml==='function'?escapeHtml(String(s||'')):String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 var style=document.createElement('style');style.id='cm-inv-preview-first-css';style.textContent=
 '#cm-inv-preview-first{position:fixed;inset:0;z-index:100001;display:grid;place-items:center;padding:16px;background:#041936a8;font-family:inherit}'+
 '#cm-inv-preview-first .cip-box{width:min(1060px,100%);height:min(820px,92vh);background:white;border-radius:15px;box-shadow:0 20px 65px #061b4355;display:flex;flex-direction:column;overflow:hidden}'+
 '#cm-inv-preview-first .cip-head{background:#102b58;color:white;padding:12px 16px;display:flex;align-items:center;gap:12px}'+
 '#cm-inv-preview-first .cip-head b{font-size:16px}#cm-inv-preview-first .cip-head small{display:block;color:#d5e0f1;font-size:11px;max-width:600px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'+
 '#cm-inv-preview-first .cip-close{border:1px solid #ffffff70;background:transparent;color:white;border-radius:8px;padding:5px 10px;margin-left:auto;font-size:20px;cursor:pointer}'+
 '#cm-inv-preview-first .cip-main{display:flex;flex:1;min-height:0;background:#f5f7fb}'+
 '#cm-inv-preview-first .cip-files{width:215px;flex:none;background:white;border-right:1px solid #e1e7f0;padding:10px;overflow:auto;display:grid;align-content:start;gap:6px}'+
 '#cm-inv-preview-first .cip-files[hidden]{display:none}#cm-inv-preview-first .cip-files button{text-align:left;font-size:12px;color:#193762;background:white;border:1px solid #e0e6f0;border-radius:8px;padding:9px;overflow-wrap:anywhere;cursor:pointer}'+
 '#cm-inv-preview-first .cip-files button.on{background:#fff8e6;border-color:#d7a62e}#cm-inv-preview-first .cip-view{min-width:0;flex:1;display:flex;flex-direction:column;min-height:0}'+
 '#cm-inv-preview-first .cip-name{padding:10px;background:white;border-bottom:1px solid #e4e8f1;font-size:12px;font-weight:700;color:#162f59;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
 '#cm-inv-preview-first .cip-canvas{flex:1;min-height:0;display:grid;place-items:center;overflow:auto;padding:7px}'+
 '#cm-inv-preview-first .cip-canvas iframe{width:100%;height:100%;border:0;background:white}#cm-inv-preview-first .cip-canvas img{max-width:100%;max-height:100%;object-fit:contain}'+
 '#cm-inv-preview-first .cip-info{text-align:center;color:#52637b;font-size:13px;line-height:1.5;padding:22px;max-width:480px}'+
 '#cm-inv-preview-first .cip-foot{background:white;border-top:1px solid #e0e5ee;padding:10px 14px;display:flex;justify-content:flex-end;align-items:center;gap:8px}'+
 '#cm-inv-preview-first .cip-foot button{border:1px solid #cbd6e6;background:#fff;color:#163668;padding:8px 12px;font:700 12px inherit;border-radius:8px;cursor:pointer}'+
 '#cm-inv-preview-first .cip-foot .pri{background:#102b58;border-color:#102b58;color:#fff}'+
 '@media(max-width:650px){#cm-inv-preview-first .cip-main{flex-direction:column}#cm-inv-preview-first .cip-files{width:auto;max-height:112px;grid-auto-flow:column;grid-auto-columns:minmax(130px,180px);border-right:0;border-bottom:1px solid #e1e7f0}}';
 document.head.appendChild(style);
 function close(){document.getElementById(KEY)?.remove();token++;document.removeEventListener('keydown',esc,true)}
 function esc(e){if(e.key==='Escape'){e.preventDefault();close()}}
 /* Check name, mime and URL separately; the old combined string never ended in ".pdf", so linked PDFs were never detected. */
 function kind(f,u){
  var n=nm(f).toLowerCase().trim(),m=String(f.mime||'').toLowerCase(),s=String(u||''),p='';
  if(!/^data:/i.test(s)&&typeof window.cmCloudLinkInfo==='function'&&window.cmCloudLinkInfo(s))return 'cloud';
  try{p=/^data:/i.test(s)?'':new URL(s).pathname.toLowerCase()}catch(e){}
  if(/pdf/.test(m)||/^data:application\/pdf/i.test(s)||/\.pdf$/.test(n)||/\.pdf$/.test(p))return 'pdf';
  if(/^image\//.test(m)||/^data:image\//i.test(s)||/\.(?:png|jpe?g|webp|gif|bmp)$/.test(n)||/\.(?:png|jpe?g|webp|gif|bmp)$/.test(p))return 'image';
  return 'other';
 }
 async function choose(i){
  var f=files[i],box=document.getElementById(KEY);if(!box||!f)return;
  active=f;var serial=++token,canvas=box.querySelector('.cip-canvas'),source=box.querySelector('[data-cip-source]');
  box.querySelector('.cip-name').textContent=nm(f);
  box.querySelectorAll('[data-cip-select]').forEach(b=>b.classList.toggle('on',Number(b.dataset.cipSelect)===i));
  canvas.innerHTML='<div class="cip-info">'+tr('Preparing preview…','Menyiapkan pratinjau…')+'</div>';
  source.hidden=true;source.onclick=null;
  try{
   var url=f.refId?await fetchDocImageDataUrl(f.refId):safe(f.url);
   if(serial!==token||!document.getElementById(KEY))return;
   if(!url){canvas.innerHTML='<div class="cip-info">'+tr('Cannot load the file. Please check access.','Berkas tidak dapat dimuat. Periksa izin akses.')+'</div>';return}
   var k=kind(f,url);
   if(k==='image'){var im=document.createElement('img');im.src=url;im.alt=nm(f);canvas.replaceChildren(im)}
   else if(k==='pdf'){var frame=document.createElement('iframe');frame.title=nm(f);var src=url;
    /* Uploaded PDFs are data: URLs; browsers render large data: PDFs unreliably in an iframe, so show them via a blob URL. */
    if(/^data:/i.test(url)){try{var blob=await (await fetch(url)).blob();if(serial!==token)return;src=URL.createObjectURL(new Blob([blob],{type:'application/pdf'}));}catch(e){src=url}}
    frame.src=src;canvas.replaceChildren(frame)}
   else if(k==='cloud'){var where=window.cmCloudLinkInfo(url).label;canvas.innerHTML='<div class="cip-info"><b>'+html(tr('File stored in ','Berkas tersimpan di ')+where)+'</b><br>'+html(tr(where+' does not allow its files to be shown inside other applications. Use “Open in '+where+'” to view it, or “Download” to save the file.',where+' tidak mengizinkan berkasnya ditampilkan di dalam aplikasi lain. Gunakan “Buka di '+where+'” untuk melihat, atau “Unduh” untuk menyimpan berkas.'))+'</div>'}
   else canvas.innerHTML='<div class="cip-info">'+tr('This file format cannot be previewed directly. Open the source or download it below.','Format berkas ini belum mendukung pratinjau langsung. Buka sumber atau unduh melalui tombol di bawah.')+'</div>';
   if(safe(url)){source.hidden=false;source.textContent=k==='cloud'?tr('Open in ','Buka di ')+window.cmCloudLinkInfo(url).label:tr('Open original','Buka sumber');source.onclick=()=>window.open(url,'_blank','noopener,noreferrer')}
  }catch(err){if(serial===token)canvas.innerHTML='<div class="cip-info">'+html(err.message||'Pratinjau tidak tersedia')+'</div>'}
 }
 function show(id){
  var a=state.agendas.find(x=>String(x.id)===String(id));if(!a)return;
  var list=cmInvitationSources(a);if(!list.length)return;
  close();files=list;active=null;
  var root=document.createElement('div');root.id=KEY;
  root.innerHTML='<div class="cip-box" role="dialog" aria-modal="true" aria-label="'+html(tr('Invitation preview','Pratinjau undangan'))+'">'+
   '<div class="cip-head"><div><b>'+tr('Invitation preview','Pratinjau Undangan')+'</b><small>'+html(a.namaKegiatan||'')+'</small></div><button type="button" class="cip-close" data-cip-close aria-label="'+tr('Close','Tutup')+'">×</button></div>'+
   '<div class="cip-main"><aside class="cip-files"'+(list.length===1?' hidden':'')+'>'+list.map((f,i)=>'<button type="button" data-cip-select="'+i+'">'+html(nm(f))+'</button>').join('')+'</aside><div class="cip-view"><div class="cip-name"></div><div class="cip-canvas"></div></div></div>'+
   '<div class="cip-foot"><button type="button" data-cip-source hidden>'+tr('Open original','Buka sumber')+'</button><button type="button" data-cip-close>'+tr('Close','Tutup')+'</button><button type="button" class="pri" data-cip-download>'+tr('Download','Unduh')+'</button></div></div>';
  root.addEventListener('click',e=>{
   if(e.target===root||e.target.closest('[data-cip-close]')){close();return}
   var b=e.target.closest('[data-cip-select]');if(b){choose(+b.dataset.cipSelect);return}
   if(e.target.closest('[data-cip-download]')&&active)cmInvitationFetch(active);
  });
  document.body.appendChild(root);document.addEventListener('keydown',esc,true);choose(0);
 }
 window.cmInvitationOpen=show;
 if(typeof window.cmInvitationBadge==='function'){
  var orig=window.cmInvitationBadge;window.cmInvitationBadge=function(a){
   return orig(a).replace(/Klik untuk mengunduh undangan(?: \(\d+ file\))?/g,'Klik untuk pratinjau undangan').replace(/Click to download the invitation(?: \(\d+ files\))?/g,'Click to preview the invitation')
    .replace(/<svg class="inv-dl"[\s\S]*?<\/svg>/,'<svg class="inv-dl" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>');
  }
 }
})();

/* Shared letter preview — 261201: number click never downloads automatically. */
(function previewInstall(){
 const U=(en,id)=>uiText(en,id);
 const safe=s=>{s=String(s||'').trim();if(/^www\./i.test(s))s='https://'+s;return /^https?:\/\//i.test(s)?s:'';};
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 window.cmLetterPreviewAttrs=(f,key)=>'href="#" data-cm-letter-preview="'+esc(JSON.stringify({refId:f.refId||'',url:f.url||'',mime:f.mime||'',name:f.name||f.nomor||'',nomor:f.nomor||'',key}))+'" title="'+esc(U('Preview letter','Pratinjau surat'))+'"';
 window.cmLetterDetailHtml=(a,key)=>{
   const rows=parseActivityFiles(a[key+'Files']).slice().reverse(), legacy=String(a[key+'Url']||'').trim(),number=String(a[key]||'').trim();
   const legacyUrl=safe(legacy)||(!rows.length?safe(number):'');
   if(legacyUrl&&!rows.some(x=>safe(x.url)===legacyUrl))rows.push({url:legacyUrl,nomor:safe(number)?'':number,name:typeof fileNameFromUrl==='function'?fileNameFromUrl(legacyUrl):legacyUrl,ket:U('Earlier data','Data lama')});
   if(!rows.length)return esc(number||'-');
   return '<div class="activity-file-list">'+rows.map((f,i)=>{
     const savedNumber=cmSavedLetterNumber(f,number,i===0),label=savedNumber||'—';
     const item={...f,nomor:savedNumber};
     const meta=[rows.length>1?'v'+(rows.length-i)+(i===0?' · '+U('Latest','Terbaru'):''):'',f.ket,f.at?String(f.at).slice(0,10):''].filter(Boolean).join(' · ');
     return '<div><a class="doc-download-link" '+window.cmLetterPreviewAttrs(item,key)+'>'+esc(label)+'</a>'+(meta?' <small class="afv-meta">'+esc(meta)+'</small>':'')+'</div>';
   }).join('')+'</div>';
 };
 let current=null;
 function close(){
   const c=current;if(!c)return;current=null;
   if(c.task)Promise.resolve(c.task.destroy()).catch(()=>{});
   if(c.objectUrl)URL.revokeObjectURL(c.objectUrl);
   c.root.remove();c.trigger?.focus();
 }
 document.addEventListener('keydown',e=>{if(current&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close();}},true);
 const css=document.createElement('style');css.textContent=
 '#cm-letter-preview{position:fixed;inset:0;z-index:100010;display:grid;place-items:center;padding:12px;background:#041936a8;font-family:inherit}'+
 '#cm-letter-preview .clp-box{width:min(1060px,100%);height:min(850px,94vh);display:flex;flex-direction:column;overflow:hidden;background:#fff;color:#142b50;border-radius:14px;box-shadow:0 16px 50px #061b4344}'+
 '#cm-letter-preview .clp-head{display:flex;align-items:center;gap:12px;padding:12px 16px;background:#142b50;color:#fff}'+
 '#cm-letter-preview .clp-head b{font-size:16px}#cm-letter-preview .clp-head small{display:block;color:#dbe5f2;overflow-wrap:anywhere;font-size:12px}'+
 '#cm-letter-preview .clp-close{margin-left:auto;background:transparent;border:1px solid #ffffff80;color:#fff;border-radius:8px;font:inherit;font-size:20px;cursor:pointer;padding:3px 10px}'+
 '#cm-letter-preview .clp-body{flex:1;min-height:0;overflow:auto;background:#edf0f4;padding:12px;text-align:center}'+
 '#cm-letter-preview .clp-body canvas,#cm-letter-preview .clp-body img{display:block;max-width:100%;height:auto;margin:auto;background:white;box-shadow:0 1px 7px #071e3422}'+
 '#cm-letter-preview .clp-msg{max-width:540px;margin:30px auto;color:#52637b;line-height:1.55}'+
 '#cm-letter-preview .clp-foot{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 14px;border-top:1px solid #dce3ed;background:white}'+
 '#cm-letter-preview .clp-foot button{border:1px solid #cbd6e6;background:white;color:#142b50;font:inherit;font-size:13px;font-weight:600;border-radius:8px;padding:8px 12px;cursor:pointer}'+
 '#cm-letter-preview .clp-foot button:disabled{opacity:.5;cursor:default}#cm-letter-preview .clp-foot .pri{background:#142b50;color:white;border-color:#142b50}'+
 '#cm-letter-preview [hidden]{display:none!important}#cm-letter-preview .clp-spacer{flex:1}'+
 'a[data-cm-letter-preview]{color:#24558c;text-decoration:underline;cursor:pointer}';
 document.head.appendChild(css);
 const button=(text,cls,action)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.className=cls||'';b.onclick=action;return b;};
 window.cmLetterPreview=async function(f,trigger){
   close();const root=document.createElement('div');root.id='cm-letter-preview';
   root.innerHTML='<div class="clp-box" role="dialog" aria-modal="true" aria-labelledby="clp-title"><div class="clp-head"><div><b id="clp-title"></b><small></small></div></div><div class="clp-body" aria-live="polite"></div><div class="clp-foot"></div></div>';
   const c={root,trigger,task:null,objectUrl:null,downloadUrl:'',busy:false};current=c;
   const head=root.querySelector('.clp-head'),body=root.querySelector('.clp-body'),foot=root.querySelector('.clp-foot');
   head.querySelector('b').textContent=f.key==='suratTugas'?U('Assignment letter preview','Pratinjau Surat Tugas'):U('Invitation letter preview','Pratinjau Surat Undangan');
   head.querySelector('small').textContent=f.nomor||f.name||'';
   const x=button('×','clp-close',close);x.setAttribute('aria-label',U('Close','Tutup'));head.append(x);
   const message=t=>{body.replaceChildren();const el=document.createElement('div');el.className='clp-msg';el.textContent=t;body.append(el);};
   let pdf=null,page=1;
   const prev=button('‹','',()=>render(page-1)),next=button('›','',()=>render(page+1)),counter=document.createElement('span');
   prev.setAttribute('aria-label',U('Previous page','Halaman sebelumnya'));next.setAttribute('aria-label',U('Next page','Halaman berikutnya'));
   prev.hidden=next.hidden=counter.hidden=true;
   const spacer=document.createElement('span');spacer.className='clp-spacer';
   const original=button(U('Open source','Buka sumber'),'',()=>{const u=safe(f.url);if(u)window.open(u,'_blank','noopener,noreferrer');});original.hidden=!safe(f.url);
   const download=button(U('Download','Unduh'),'pri',()=>{
     if(current!==c||!c.downloadUrl)return;
     const a=document.createElement('a');a.href=c.downloadUrl;a.download=f.name||f.nomor||'surat';a.rel='noopener';
     if(/^https?:/i.test(a.href)){a.target='_blank';if(typeof cmLinkDownloadUrl==='function')a.href=cmLinkDownloadUrl(a.href);}
     document.body.append(a);a.click();a.remove();
   });download.disabled=true;
   foot.append(prev,counter,next,spacer,original,button(U('Close','Tutup'),'',close),download);
   root.addEventListener('click',e=>{if(e.target===root)close();});
   document.body.append(root);x.focus();message(U('Preparing preview…','Menyiapkan pratinjau…'));
   async function render(n){
     if(current!==c||!pdf||c.busy||n<1||n>pdf.numPages)return;
     c.busy=true;prev.disabled=next.disabled=true;
     try{
       const p=await pdf.getPage(n);if(current!==c)return;
       const basic=p.getViewport({scale:1}),scale=Math.min(2,Math.max(.5,(body.clientWidth-30)/basic.width)),viewport=p.getViewport({scale});
       const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
       await p.render({canvasContext:canvas.getContext('2d'),viewport}).promise;if(current!==c)return;
       body.replaceChildren(canvas);body.scrollTop=0;page=n;counter.textContent=U('Page','Halaman')+' '+page+' / '+pdf.numPages;
       prev.hidden=next.hidden=counter.hidden=false;
     }catch(e){if(current===c)message(U('Preview unavailable. Use Download to save the file.','Pratinjau tidak tersedia. Gunakan Unduh untuk menyimpan berkas.'));}
     finally{c.busy=false;prev.disabled=page<=1;next.disabled=page>=pdf.numPages;}
   }
   try{
     const url=f.refId?await fetchDocImageDataUrl(f.refId):safe(f.url);
     if(current!==c)return;
     if(!url||!(/^(?:data:|blob:|https?:\/\/)/i.test(url)))throw Error('source unavailable');
     c.downloadUrl=url;download.disabled=false;
     const mime=String(f.mime||'').toLowerCase(),name=String(f.name||'').toLowerCase(),isPdf=/pdf/.test(mime)||/\.pdf(?:$|[?#])/i.test(name)||/^data:application\/pdf/i.test(url)||/\.pdf(?:$|[?#])/i.test(url),isImg=/^image\/(?:png|jpeg|gif|webp|bmp)/.test(mime)||/\.(?:png|jpe?g|webp|gif|bmp)$/i.test(name)||/^data:image\/(?:png|jpeg|gif|webp|bmp)/i.test(url)||/\.(?:png|jpe?g|webp|gif|bmp)(?:$|[?#])/i.test(url);
     if(isPdf){
       if(!window.pdfjsLib)throw Error('PDF.js unavailable');
       window.pdfjsLib.GlobalWorkerOptions.workerSrc=window.pdfjsLib.GlobalWorkerOptions.workerSrc||'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
       const response=await fetch(url);if(!response.ok)throw Error('file unavailable');
       const blob=await response.blob();if(current!==c)return;
       if(!/^data:/i.test(url)){c.objectUrl=URL.createObjectURL(new Blob([blob],{type:'application/pdf'}));c.downloadUrl=c.objectUrl;}
       c.task=window.pdfjsLib.getDocument({data:await blob.arrayBuffer(),isEvalSupported:false});
       pdf=await c.task.promise;if(current!==c)return;await render(1);
     }else if(isImg){
       const img=document.createElement('img');img.alt=f.name||U('Letter','Surat');img.onerror=()=>{if(current===c)message(U('Image cannot be previewed.','Gambar tidak dapat dipratinjau.'));};img.src=url;body.replaceChildren(img);
     }else message(U('This source or format cannot be previewed here. Use Open source or Download.','Sumber atau format ini tidak mendukung pratinjau di sini. Gunakan Buka sumber atau Unduh.'));
   }catch(e){if(current===c)message(U('Preview unavailable. Check file access, or use Open source / Download if available.','Pratinjau tidak tersedia. Periksa akses berkas, atau gunakan Buka sumber / Unduh jika tersedia.'));}
 };
 document.addEventListener('click',e=>{const a=e.target.closest?.('[data-cm-letter-preview]');if(!a)return;e.preventDefault();e.stopImmediatePropagation();try{window.cmLetterPreview(JSON.parse(a.dataset.cmLetterPreview),a);}catch(err){console.error('Letter preview',err);}},true);
})();


/* DCM 261203-81 — restore original report design, enrich it with selectable detail fields. */
(function(){
  'use strict';
  const legacyBuild=cmRptBuildSingleModel;
  const groups=[
    ['info','Info Utama','Main Information',[
      ['summary','Ringkasan & kartu indikator','Summary & KPI cards'],
      ['identity','Identitas, waktu, metode & lokasi','Identity, date, method & location'],
      ['refs','IKU & tahapan WBS','IKU & WBS stages'],
      ['letters','Dasar surat (Undangan & ST)','Letter basis (invitation & assignment)']]],
    ['plan','Perencanaan','Planning',[
      ['purpose','Tujuan, output & catatan','Objectives, outputs & notes'],
      ['people','PIC, narasumber & target peserta','PIC, speakers & target participants']]],
    ['run','Pelaksanaan','Implementation',[
      ['materials','Materi kegiatan','Activity materials'],
      ['minutes','Daftar berkas notula','Minutes file list'],
      ['minutesText','Isi lengkap notula rapat','Full minutes text']]],
    ['out','Hasil & Output','Results & Outputs',[
      ['results','Ringkasan, kendala & tindak lanjut','Summary, issues & follow-up'],
      ['photos','Dokumentasi foto','Photo documentation'],
      ['attendance','Presensi / daftar hadir','Attendance'],
      ['signed','Notula TTE','Signed minutes'],
      ['memo','ND penyampaian notula','Minutes transmittal memo'],
      ['other','Output lainnya','Other outputs']]],
    ['eo','Event Organizer','Event Organizer',[
      ['checklist','Checklist, PIC, tenggat & status EO','EO checklist, PIC, due date & status'],
      ['eoChart','Grafik progres EO','EO progress chart']]],
    ['extra','Analisis tambahan (opsional)','Additional analysis (optional)',[
      ['analysis','Analisis dan kesimpulan monev','M&E analysis and conclusion'],
      ['issueCharts','Grafik kendala & tindak lanjut','Issue & follow-up charts'],
      ['visual','Grafik kelengkapan dokumen','Document completeness charts'],
      ['programChart','Grafik posisi kegiatan dalam program','Activity in program chart']]]
  ];
  const allKeys=groups.flatMap(g=>g[3].map(x=>x[0]));
  const defaultKeys=allKeys.filter(k=>k!=='minutesText');
  const available=a=>groups.filter(g=>g[0]!=='eo'||cmIsEoEnabled(a.eoEnabled));
  const clean=v=>String(v??'').trim();
  const val=v=>clean(v)||'-';
  const texts=(v)=>{const s=clean(v);return /<\w[\s\S]*>/.test(s)?cmAfHtmlText(s):s;};
  const files=(raw)=>parseActivityFiles(raw);
  function docs(a,key){
    const rows=files(a[key+'Files']).slice();
    const url=clean(a[key+'Url']),num=clean(a[key]);
    if(url&&!rows.some(x=>x.url===url))rows.push({url,nomor:num,name:url});
    return rows;
  }
  async function detailEnrichment(a,o,selection){
    const lang=o.lang||'id',L=(i,e)=>cmRptT(lang,i,e),signer=o.signer||cmRptSigner();
    cmRptLangCur=lang;cmRptAiFailed='';
    const sel=new Set(selection),blocks=[],start=a.tglMulai,end=a.tglSelesai||start;
    const date= start===end?cmRptLongDate(start,lang):cmRptLongDate(start,lang)+' – '+cmRptLongDate(end,lang);
    const pics=cmPicList(a.picTimCM).join(', '),mode=getMeetingMode(a);
    const section=(title,fn)=>{blocks.push({t:'h1',text:title});fn();};
    const rows=r=>blocks.push({t:'kv',rows:r.map(([k,v])=>[k,val(v)])});
    const para=(label,v)=>{
      const s=texts(v).replace(/\r/g,'').replace(/\u00a0/g,' ').trim();if(!s)return;
      blocks.push({t:'h2',text:label});
      let pending=[],bul=[];const flushP=()=>{if(pending.length){blocks.push({t:'p',text:pending.join(' ')});pending=[];}},flushB=()=>{if(bul.length){blocks.push({t:'bullets',items:bul});bul=[];}};
      for(const line of s.split('\n')){const p=line.trim();if(!p){flushP();flushB();continue;}const m=p.match(/^(?:[•●▪]\s*|[-*]\s+|(?:\d+|[a-z])[.)]\s+)(.+)$/i);if(m){flushP();bul.push(m[1]);}else{flushB();pending.push(p);}}
      flushP();flushB();
    };
    function fileTable(label,list,number){
      blocks.push({t:'p',text:'**'+label+'**'});
      if(!list.length){blocks.push({t:'p',text:val(number)});return;}
      blocks.push({t:'table',small:true,head:[L('No.','No.'),L('Nomor / nama dokumen','Document no. / name'),L('Tanggal & keterangan','Date & details'),L('Tautan / sumber','Link / source')],widths:[7,36,27,30],rows:list.map((f,i)=>[
        String(i+1),[f.nomor||number,f.name].filter(Boolean).join('\n')||'-',[f.tanggalSurat||f.at,f.hal||f.perihal,f.ket].filter(Boolean).join('\n')||'-',
        /^https?:\/\//i.test(clean(f.url))?f.url:f.refId?L('Berkas tersimpan di Dashboard CM','File stored in Dashboard CM'):val(f.url)
      ])});
    }
    if(sel.has('identity'))section(L('Info Utama','Main Information'),()=>rows([
      [L('Kode aktivitas','Activity code'),cmActivityPublicCode(a)],[L('Nama kegiatan','Activity name'),a.namaKegiatan],
      [L('Tanggal','Date'),date],[L('Waktu','Time'),a.waktu],[L('Unit pengusul','Requesting unit'),a.unitPemohon],
      [L('Program terkait','Related program'),a.programTerkait],[L('Kategori','Category'),a.kategori],
      [L('Layanan','Service'),a.layanan],[L('Status','Status'),cmRptStatus(a.statusNorm)],
      [L('Metode pelaksanaan','Method'),meetingModeLabel(mode)],
      ...(mode!=='online'?[[L('Lokasi','Location'),getMeetingLocation(a)]]:[]),
      ...(mode!=='offline'?[[L('Tautan rapat','Meeting link'),getMeetingLink(a)]]:[]),
      ...(Number(a.estimasiBiaya)>0?[[L('Estimasi biaya','Estimated cost'),fmtRupiah(a.estimasiBiaya)]]:[])
    ]));
    if(sel.has('refs')){
      const api=window.DCMIKU,wbs=window.ActivityWBS;
      if(api&&typeof api.load==='function')try{await api.load();}catch(e){}
      const yr=String(start||'').slice(0,4)||String(new Date().getFullYear());
      const master=new Map((api?api.ref(yr):[]).map(r=>[String(r.kode||'').replace(/\s+/g,''),clean(r.nama)]));
      const ik=api?[...new Set(api.refsOf(a))].map(code=>code+(master.get(String(code).replace(/\s+/g,''))?' — '+master.get(String(code).replace(/\s+/g,'')):'')):[];
      const wb=wbs?wbs.items(a).map(w=>[wbs.LABELS[w.wbsLevel4]||w.wbsLevel4,w.wbsLevel5].filter(Boolean).join(' — ')):[];
      section(L('IKU & Tahapan WBS','IKU & WBS stages'),()=>rows([[L('IKU terkait','Related IKU'),ik.join('\n')],[L('Tahapan WBS','WBS stages'),wb.join('\n')]]));
    }
    if(sel.has('letters'))section(L('Dasar Surat','Letter Basis'),()=>{
      fileTable(L('Surat Undangan','Invitation letter'),docs(a,'undangan'),a.undangan);
      fileTable(L('Surat Tugas','Assignment letter'),docs(a,'suratTugas'),a.suratTugas);
    });
    if(sel.has('purpose')||sel.has('people'))section(L('Perencanaan','Planning'),()=>{
      if(sel.has('purpose')){para(L('Tujuan / Output','Objective / Output'),a.tujuanOutput);para(L('Catatan','Notes'),a.catatan);}
      if(sel.has('people'))rows([['PIC Tim CM',pics],[L('Unit asal narasumber','Speaker unit'),a.unitAsalNarsum],[L('Target peserta','Target participants'),a.pesertaTarget]]);
    });
    if(sel.has('materials'))section(L('Materi Kegiatan','Activity Materials'),()=>{if(clean(a.materi))para(L('Materi','Materials'),a.materi);fileTable(L('Berkas materi','Material files'),files(a.materiFiles));});
    if(sel.has('minutesText')){
      blocks.push({t:'h1',text:L('Isi Notula Rapat','Full Meeting Minutes')});
      if(clean(a.notulaTeks))para(L('Notula tertulis','Written minutes'),a.notulaTeks);
      const ns=parseActivityNotula(a.notula);
      for(const n of ns){
        let txt='',full=false;
        try{const chunks=await cmActivityNotulaLoadChunks(n);txt=(chunks||[]).map(x=>x.text||'').join('\n');full=!!txt;}catch(e){}
        para(n.fileName||L('Berkas notula','Minutes file'),txt||n.searchPreview||L('Teks tidak tersedia; berkas tercatat di Dashboard CM.','Text unavailable; file is recorded in Dashboard CM.'));
        if(!full&&n.searchPreview)blocks.push({t:'p',text:L('Catatan: hanya cuplikan teks yang dapat dimuat.','Note: only a text excerpt could be loaded.')});
      }
      if(!ns.length&&!clean(a.notulaTeks))blocks.push({t:'p',text:'-'});
    }
    if(sel.has('results'))section(L('Kesimpulan Kegiatan','Activity Conclusion'),()=>{
      para(L('Ringkasan hasil','Result summary'),a.ringkasanHasil);para(L('Kendala','Issues'),a.kendala);para(L('Tindak lanjut','Follow-up'),a.tindakLanjut);
    });
    if(sel.has('photos')){
      blocks.push({t:'h1',text:L('Dokumentasi Foto','Photo Documentation')});
      const ds=parseDokumentasi(a.dokumentasi),imgs=await cmRptImagesFor(a,ds.length);
      if(imgs.length)blocks.push({t:'gallery',images:imgs});
      if(!ds.length)blocks.push({t:'p',text:'-'});
      if(imgs.length<ds.length)blocks.push({t:'p',text:L('Foto termuat: ','Photos loaded: ')+imgs.length+'/'+ds.length+'. '+L('Foto lainnya tidak dapat dimuat dari penyimpanan.','Remaining photos could not be loaded from storage.')});
    }
    const outputs=[['attendance','daftarHadirFiles','Presensi / Daftar Hadir','Attendance'],['signed','notulaTteFiles','Notula TTE','Signed Minutes'],['memo','ndNotulaFiles','ND Penyampaian Notula','Minutes Transmittal Memo'],['other','outputLainnyaFiles','Output Lainnya','Other Outputs']];
    for(const [k,field,id,en] of outputs)if(sel.has(k))section(L(id,en),()=>fileTable(L('Daftar berkas','File list'),files(a[field])));
    if(sel.has('checklist')&&cmIsEoEnabled(a.eoEnabled))section(L('Checklist Event Organizer','Event Organizer Checklist'),()=>{
      const p=cmEoProgress(a.eoChecklist);
      rows([[L('Progres','Progress'),p.done+'/'+p.total+' ('+p.pct+'%)']]);
      if(p.items.length)blocks.push({t:'table',head:[L('Tahap','Phase'),L('Tugas','Task'),'PIC',L('Tenggat','Due'),'Status'],widths:[18,37,17,14,14],rows:p.items.map(x=>[cmEoPhaseLabel(x.phase),val(x.task),val(x.pic),val(x.dueDate),x.done?L('Selesai','Done'):L('Belum','Open')])});
    });
    // Preserve existing optional analytical sections without replacing saved activity content.
    if(sel.has('analysis')||sel.has('visual')){
      const old=await legacyBuild(a,{...o,ai:false});
      const heads=[
        ['Hasil dan Analisis Kegiatan','Results and Analysis'],['Identifikasi Kendala','Issue Identification'],
        ['Tindak Lanjut','Follow-up Actions'],['Kesimpulan Monev','M&E Conclusion']
      ].map(x=>L(...x));
      const vis=L('Gambaran Visual','Visual Overview');let take=false;
      for(const b of old.blocks){
        if(b.t==='h1')take=(sel.has('analysis')&&heads.includes(b.text))||(sel.has('visual')&&b.text===vis);
        if(take)blocks.push(b);
      }
    }
    if(o.ai){
      const flags=cmRptDocFlags(a),sources=await cmRptActivitySources(a,lang);
      const ai=await cmRptAi(cmRptSingleContext(a,flags,lang,sources),lang,'single',{dateFrom:start||'',dateTo:end||'',activityIds:[a.id]});
      if(ai&&ai.length)blocks.push({t:'ai',title:L('Analisis Berbasis AI','AI-assisted Analysis'),note:L('Mohon ditelaah sebelum digunakan.','Please review before use.'),sections:ai});else cmRptAiFailed=cmRptAiLastError||'unknown';
    }
    const title=L('LAPORAN KEGIATAN','ACTIVITY REPORT'),name=val(a.namaKegiatan),qr=cmRptQr('TTE-PLACEHOLDER | '+title+' | '+a.id+' | '+name.slice(0,80));
    return {kind:'single',lang,title:title+' — '+name,fileName:cmRptFileName('Laporan Kegiatan - '+name.slice(0,90)+' - '+(start||'')),header:L('Laporan Kegiatan','Activity Report')+' · '+name.slice(0,70),blocks,
      cover:{kicker:title,title:name,subject:L('Laporan Kegiatan Change Management','Change Management Activity Report'),chips:[date],scope:[],
        meta:[[L('Kode aktivitas','Activity code'),cmActivityPublicCode(a)],[L('Tanggal kegiatan','Activity date'),date],[L('Disusun oleh','Prepared by'),'Pusmantap — BaTii (CMO Kemenkeu)'],[L('Tanggal penyusunan','Prepared on'),cmRptLongDate(signer.date||dayjs().format('YYYY-MM-DD'),lang)]],
        tte:{qr,name:signer.name,title:signer.title,label:signer.label,city:signer.city,date:cmRptLongDate(signer.date||dayjs().format('YYYY-MM-DD'),lang)}}};
  }
async function originalReport(a,opts,sel){
  const has=k=>sel.has(k);cmRptAiFailed='';
  cmRptLangCur=opts.lang;const lang=opts.lang,L=(i,e)=>cmRptT(lang,i,e),signer=opts.signer||{};
  const flags=cmRptDocFlags(a),docPct=cmRptDocPct(a),start=a.tglMulai,end=a.tglSelesai||a.tglMulai;
  const days=Math.max(1,dayjs(end).diff(dayjs(start),'day')+1||1),pics=(typeof cmPicList==='function'?cmPicList(a.picTimCM):String(a.picTimCM||'').split(',').map(x=>x.trim()).filter(Boolean));
  const dateText=start===end?cmRptLongDate(start,lang):`${cmRptLongDate(start,lang)} – ${cmRptLongDate(end,lang)}`;
  const prog=cmRptHas(a.programTerkait)?a.programTerkait:'';
  const lokRaw=String(a.lokasiChannel||'').trim(),lokIsUrl=/^https?:\/\//i.test(lokRaw),lokText=lokIsUrl?L('Daring','Online')+(/teams\./i.test(lokRaw)?' (Microsoft Teams)':/zoom\./i.test(lokRaw)?' (Zoom)':''):lokRaw;
  const subject=prog?`${L('Monitoring dan Evaluasi Proyek','Monitoring and Evaluation of Project')} ${prog}`:L('Monitoring dan Evaluasi Kegiatan Change Management','Monitoring and Evaluation of Change Management Activity');
  const blocks=[];
  blocks.push({t:'h1',text:L('Ringkasan Kegiatan','Activity Summary')});
  blocks.push({t:'kpis',items:[
    {label:L('Tanggal','Date'),value:dayjs(start).isValid()?dayjs(start).locale(lang==='en'?'en':'id').format('D MMM'):'-',sub:dayjs(start).isValid()?dayjs(start).format('YYYY'):'',color:'2F5BD3'},
    {label:L('Waktu','Time'),value:cmReportSafe(a.waktu).split(/\s*-\s*/)[0]||'-',sub:cmRptHas(a.waktu)?a.waktu:L('Seharian','All day'),color:'1BA7C9'},
    {label:L('Durasi','Duration'),value:days,sub:L('hari','day(s)'),color:'7C5CE0'},
    {label:'Status',value:cmRptStatus(a.statusNorm),sub:a.statusNeedsUpdate?L('perlu pembaruan','needs update'):L('terkini','current'),color:(CM_RPT_STATUS_COLOR[a.statusNorm]||'#5B6B82').replace('#','')},
    {label:'PIC',value:pics.length||'-',sub:L('anggota tim','team members'),color:'F2A93B'},
    {label:L('Kelengkapan dokumen','Document completeness'),value:docPct+'%',sub:`${CM_RPT_DOC_KEYS.filter(k=>flags[k]).length} / 5`,color:docPct>=80?'16A37F':docPct>=50?'C28A1E':'E25563'}]});
  blocks.push({t:'p',text:L(
    `Kegiatan **${cmReportSafe(a.namaKegiatan)}** ${a.statusNorm==='Completed'?'telah dilaksanakan':a.statusNorm==='Ongoing'?'berlangsung':a.statusNorm==='Cancelled'?'dibatalkan; semula dijadwalkan':a.statusNorm==='Postponed'?'ditunda; semula dijadwalkan':'dijadwalkan'} pada **${dateText}**${cmRptHas(a.waktu)?` pukul ${a.waktu}`:''}${cmRptHas(lokText)?(lokIsUrl?` secara ${lokText.toLowerCase().replace('(microsoft teams)','melalui Microsoft Teams').replace('(zoom)','melalui Zoom')}`:` di ${lokText}`):''}. Kegiatan ini diajukan oleh **${cmReportSafe(a.unitPemohon)}**${prog?` dalam rangka **${prog}**`:''}, dengan PIC tim CM ${pics.length?pics.join(', '):'-'}. Status saat ini: **${cmRptStatus(a.statusNorm)}**.`,
    `**${cmReportSafe(a.namaKegiatan)}** ${a.statusNorm==='Completed'?'took place':a.statusNorm==='Ongoing'?'is taking place':a.statusNorm==='Cancelled'?'was cancelled; originally scheduled':a.statusNorm==='Postponed'?'was postponed; originally scheduled':'is scheduled'} on **${dateText}**${cmRptHas(a.waktu)?` at ${a.waktu}`:''}${cmRptHas(lokText)?` (${lokText})`:''}, requested by **${cmReportSafe(a.unitPemohon)}**${prog?` for **${prog}**`:''}, with CM PIC(s) ${pics.join(', ')||'-'}. Current status: **${cmRptStatus(a.statusNorm)}**.`)});
  blocks.push({t:'h1',text:L('Detail Kegiatan','Activity Details')});
  const link=typeof getMeetingLink==='function'?getMeetingLink(a):'';
  blocks.push({t:'kv',rows:[[L('Nama kegiatan','Activity'),cmReportSafe(a.namaKegiatan)],[L('Nomor undangan','Invitation no.'),cmRptInvNo(a,lang)||'-'],[L('Kategori','Category'),cmReportSafe(a.kategori)],['Program',cmReportSafe(a.programTerkait)],[L('Layanan','Service'),cmReportSafe(a.layanan)],[L('Unit pemohon','Requesting unit'),cmReportSafe(a.unitPemohon)],[L('Unit asal narasumber','Speaker unit'),cmReportSafe(a.unitAsalNarsum)],[L('Peserta / sasaran','Target participants'),cmReportSafe(a.pesertaTarget)],[L('Tanggal & waktu','Date & time'),`${dateText}${cmRptHas(a.waktu)?' · '+a.waktu:''}`],[L('Lokasi / kanal','Location / channel'),cmReportSafe(lokText)],...(cmRptHas(link)||lokIsUrl?[[L('Tautan rapat','Meeting link'),cmRptHas(link)?link:lokRaw]]:[]),['PIC Tim CM',(pics.join('\n')||'-')],...(Number(a.estimasiBiaya)>0?[[L('Estimasi biaya','Estimated cost'),fmtRupiah(a.estimasiBiaya)]]:[])]});
  if(cmRptHas(a.tujuanOutput))blocks.push({t:'callout',tone:'good',title:L('Tujuan dan output','Objective and output'),lines:[a.tujuanOutput]});
  // ===== analysis of catatan + notula =====
  const sources=has('analysis')||has('issueCharts')||opts.ai?await cmRptActivitySources(a,lang):[];
  if((has('analysis')||has('issueCharts')||opts.ai)&&cmRptHas(a.kendala))sources.push({label:L('Kendala tercatat','Recorded issues'),kind:'catatan',text:cmAfHtmlText(String(a.kendala))});
  const ana=cmRptAnalyzeSources(sources,{actors:pics});
  const adm=cmRptAdminIssues(a,lang);
  const kendala=[...ana.kendala.sort((x,y)=>(y.priority==='Tinggi')-(x.priority==='Tinggi')),...adm.k];
  const tlAll=[...ana.tl,...adm.t];const recs=cmRptThemeRecs(ana.kendala,ana.tl,lang);const tl=[...tlAll,...recs];
  const hi=kendala.filter(x=>x.priority==='Tinggi').length,clear=tl.filter(x=>x.actor&&x.due).length,actorOnly=tl.filter(x=>x.actor&&!x.due).length,unclear=tl.length-clear-actorOnly;
  const themeTop=(()=>{const c={};ana.kendala.forEach(x=>{const n=cmRptThemeName(x.theme,lang);c[n]=(c[n]||0)+1});return Object.entries(c).sort((a,b)=>b[1]-a[1]).slice(0,2).map(x=>x[0]);})();
  blocks.push({t:'h1',text:L('Hasil dan Analisis Kegiatan','Results and Analysis')});
  if(!sources.length){
    blocks.push({t:'callout',tone:'warn',title:L('Belum ada bahan analisis','No material to analyse'),lines:[L('Kegiatan ini belum memiliki catatan maupun notula, sehingga hasil, kendala, dan tindak lanjut belum dapat diidentifikasi dari substansi kegiatan. Analisis di bawah hanya mencakup aspek administrasi.','This activity has no notes or minutes, so results, issues and follow-ups cannot be identified from its substance. The analysis below covers administration only.')]});
  }else{
    const srcTxt=ana.sourcesUsed.join(', ');
    blocks.push({t:'p',text:L(
      `Analisis disusun dari **${srcTxt}**. Dari bahan tersebut teridentifikasi **${ana.kendala.length} kendala substantif**${ana.kendala.filter(x=>x.priority==='Tinggi').length?` (${ana.kendala.filter(x=>x.priority==='Tinggi').length} berprioritas tinggi)`:''}${themeTop.length?`, terutama pada aspek **${themeTop.join('** dan **')}**`:''}, serta **${ana.tl.length} rencana tindak lanjut**${ana.keputusan.length?` dan ${ana.keputusan.length} kesepakatan/keputusan`:''}. ${tl.length?`Sebanyak **${clear} dari ${tl.length} tindak lanjut (${cmRptPct(clear,tl.length)}%)** sudah jelas pihak dan target waktunya${unclear?`, sedangkan ${unclear} belum menyebutkan penanggung jawab`:''}.`:''}${recs.length?` Untuk kendala yang belum memiliki tindak lanjut eksplisit, laporan ini menambahkan ${recs.length} rekomendasi monev.`:''}`,
      `This analysis draws on **${srcTxt}**. It identifies **${ana.kendala.length} substantive issues**${themeTop.length?`, mainly on **${themeTop.join('** and **')}**`:''}, and **${ana.tl.length} follow-up actions**${ana.keputusan.length?` plus ${ana.keputusan.length} agreements/decisions`:''}. ${tl.length?`**${clear} of ${tl.length} follow-ups (${cmRptPct(clear,tl.length)}%)** have a clear owner and timeline.`:''}${recs.length?` ${recs.length} M&E recommendations were added for issues without an explicit follow-up.`:''}`)});
    const pts=[...ana.hasil.map(x=>x.text),...ana.keputusan.map(x=>L('Kesepakatan: ','Agreement: ')+x.text)].slice(0,8);
    if(pts.length)blocks.push({t:'callout',tone:'good',title:L('Pokok hasil kegiatan','Key results'),lines:pts});
  }
  blocks.push({t:'kpis',items:[
    {label:L('Kendala teridentifikasi','Issues identified'),value:kendala.length,sub:`${hi} ${L('prioritas tinggi','high priority')}`,color:'E25563'},
    {label:L('Tindak lanjut','Follow-ups'),value:tl.length,sub:`${ana.tl.length} ${L('dari notula/catatan','from minutes/notes')}`,color:'2F5BD3'},
    {label:L('Kejelasan tindak lanjut','Follow-up clarity'),value:tl.length?cmRptPct(clear,tl.length)+'%':'-',sub:L('punya pihak & target waktu','with owner & timeline'),color:'16A37F'}]});
  if(has('issueCharts')&&(kendala.length||tl.length)){
    const kImg=kendala.length?await cmRptThemeChart(kendala,lang):null;
    const tImg=tl.length?await cmRptChart(cmRptDoughnutCfg([L('Pihak & target jelas','Owner & timeline'),L('Pihak saja','Owner only'),L('Belum jelas','Unclear')],[clear,actorOnly,unclear],['#16A37F','#F2A93B','#E25563'],[`${cmRptPct(clear,tl.length)}%`,L('jelas','clear')]),560,280):null;
    const items=[];if(kImg)items.push({title:L('Kendala menurut aspek','Issues by aspect'),img:kImg});if(tImg)items.push({title:L('Kejelasan tindak lanjut','Follow-up clarity'),img:tImg});
    if(items.length){blocks.push({t:'charts',items});
      const nk=kImg?cmRptNarrIssues(kendala,lang,null):'',nt=tImg?cmRptNarrClarity(clear,actorOnly,unclear,lang):'';
      if(nk||nt)blocks.push({t:'p',text:[nk,nt].filter(Boolean).join(' ')});}
  }
  blocks.push({t:'h1',text:L('Identifikasi Kendala','Issue Identification')});
  if(kendala.length){
    blocks.push({t:'p',text:L('Kendala berikut diidentifikasi dari catatan, notula, dan data administrasi kegiatan. Prioritas **Tinggi** diberikan untuk kendala yang menghambat (belum/tidak dapat dilaksanakan, terlambat, resistensi) atau berdampak pada bukti dukung utama.','Issues below are identified from notes, minutes and activity data. **High** priority marks blocking issues or missing key evidence.')});
    blocks.push({t:'table',head:['No',L('Kendala','Issue'),L('Aspek','Aspect'),L('Prioritas','Priority'),L('Sumber','Source')],widths:[6,50,17,12,15],rows:kendala.slice(0,25).map((x,i)=>[String(i+1),x.text,cmRptThemeName(x.theme,lang),cmRptPriorityCell(x.priority,lang),x.src])});
  }else blocks.push({t:'callout',tone:'good',title:L('Tidak ada kendala menonjol','No notable issues'),lines:[L('Tidak ditemukan kendala pada catatan, notula, maupun data administrasi kegiatan.','No issues were found in notes, minutes, or activity data.')]});
  blocks.push({t:'h1',text:L('Tindak Lanjut','Follow-up Actions')});
  if(tl.length){
    blocks.push({t:'p',text:L('Daftar tindak lanjut disusun dari rencana aksi dan kesepakatan pada catatan/notula, dilengkapi rekomendasi monev untuk kendala yang belum ditindaklanjuti. Kolom pihak dan target yang kosong perlu dikonfirmasi pada koordinasi berikutnya.','Follow-ups come from action items and agreements in notes/minutes, plus M&E recommendations for unaddressed issues. Empty owner/timeline cells need confirmation.')});
    blocks.push({t:'table',head:['No',L('Tindak lanjut','Action'),L('Pihak','Owner'),L('Target waktu','Timeline'),L('Sumber','Source')],widths:[6,46,17,14,17],rows:tl.slice(0,30).map((x,i)=>[String(i+1),(x.decision?L('**[Kesepakatan]** ','**[Agreed]** '):'')+x.text,x.actor?x.actor:{text:L('Perlu ditetapkan','To be assigned'),color:'C53030',bold:true},x.due?x.due:{text:L('Belum ditentukan','Not set'),color:'B7791F'},x.rec?{text:x.src,color:'5B3FC4',bold:true}:x.src])});
  }else blocks.push({t:'callout',tone:'info',title:L('Belum ada tindak lanjut','No follow-up yet'),lines:[L('Belum ada rencana tindak lanjut yang tercatat.','No follow-up actions have been recorded.')]});
  // charts
  blocks.push({t:'h1',text:L('Gambaran Visual','Visual Overview')});
  if(has('visual')){
  const docImg=await cmRptChart(cmRptDoughnutCfg([L('Sudah ada','Available'),L('Belum ada','Missing')],[CM_RPT_DOC_KEYS.filter(k=>flags[k]).length,CM_RPT_DOC_KEYS.filter(k=>!flags[k]).length],['#16A37F','#E4E7EC'],[`${docPct}%`,L('lengkap','complete')]),560,280);
  const docBars=await cmRptChart(cmRptBarCfg(CM_RPT_DOC_KEYS.map(k=>cmRptDocLabel(k,lang)),CM_RPT_DOC_KEYS.map(k=>flags[k]?100:0),{horizontal:true,pct:true,max:100,colors:CM_RPT_DOC_KEYS.map(k=>flags[k]?'#16A37F':'#E25563')}),560,260);
  blocks.push({t:'charts',items:[{title:L('Kelengkapan dokumen kegiatan','Document completeness'),img:docImg},{title:L('Status per jenis dokumen','Status per document'),img:docBars,caption:L('Hijau = tersedia, merah = belum ada.','Green = available, red = missing.')}]});
  {const okL=CM_RPT_DOC_KEYS.filter(k=>flags[k]).map(k=>cmRptDocLabel(k,lang)),noL=CM_RPT_DOC_KEYS.filter(k=>!flags[k]).map(k=>cmRptDocLabel(k,lang)),isDone=a.statusNorm==='Completed';
    blocks.push({t:'p',text:!noL.length?L('Kelima jenis dokumen kegiatan (undangan, surat tugas, materi, notula, dan dokumentasi foto) sudah tersedia di dashboard.','All five document types are available in the dashboard.')
      :!okL.length?L(`Belum ada satu pun dokumen kegiatan yang tercatat di dashboard.${isDone?' Karena kegiatan sudah selesai, bukti dukung perlu segera dilengkapi.':' Dokumen dapat dilengkapi seiring persiapan dan pelaksanaan kegiatan.'}`,`No documents have been uploaded yet.${isDone?' As the activity is completed, evidence should be uploaded soon.':''}`)
      :L(`Sebanyak ${okL.length} dari 5 jenis dokumen sudah tersedia, yaitu ${cmRptJoin(okL,lang)}. Dokumen yang belum ada: **${cmRptJoin(noL,lang)}**.${isDone?' Karena kegiatan sudah selesai, dokumen tersebut perlu segera dilengkapi sebagai bukti dukung.':' Dokumen tersebut dapat dilengkapi seiring persiapan dan pelaksanaan kegiatan.'}`,`${okL.length} of 5 document types are available: ${cmRptJoin(okL,lang)}. Missing: **${cmRptJoin(noL,lang)}**.${isDone?' As the activity is completed, these should be uploaded soon.':''}`)});}
  }
  if(has('eoChart')&&cmIsEoEnabled(a.eoEnabled)){
    const p=cmEoProgress(a.eoChecklist),phases=['Planning','Execution','Post Event'];
    if(p.total){const eoImg=await cmRptChart({type:'bar',data:{labels:phases.map(x=>cmEoPhaseLabel(x)),datasets:[{label:L('Selesai','Done'),data:phases.map(ph=>p.items.filter(x=>x.phase===ph&&x.done).length),backgroundColor:'#16A37F',borderRadius:5},{label:L('Belum','Open'),data:phases.map(ph=>p.items.filter(x=>x.phase===ph&&!x.done).length),backgroundColor:'#F2A93B',borderRadius:5}]},options:{plugins:{legend:{position:'top'},datalabels:{color:'#fff',font:{weight:'bold'},formatter:v=>v||''}},scales:{x:{stacked:true,grid:{display:false}},y:{stacked:true,beginAtZero:true,ticks:{precision:0}}}}},660,280);
      blocks.push({t:'charts',items:[{title:L(`Progres checklist EO (${p.pct}% selesai)`,`EO checklist progress (${p.pct}% done)`),img:eoImg}]});
      const open=phases.map(ph=>[ph,p.items.filter(x=>x.phase===ph&&!x.done).length]).sort((x,y)=>y[1]-x[1]),today=dayjs().format('YYYY-MM-DD'),over=p.items.filter(x=>!x.done&&x.dueDate&&x.dueDate<today).length;
      blocks.push({t:'p',text:p.done===p.total?L(`Seluruh ${p.total} item checklist EO sudah selesai di semua tahap.`,`All ${p.total} EO checklist items are done.`)
        :L(`Checklist EO berisi ${p.total} item, ${p.done} di antaranya sudah selesai (${p.pct}%). Item yang belum selesai paling banyak berada pada tahap **${cmEoPhaseLabel(open[0][0])}** (${open[0][1]} item).${over?` Sebanyak ${over} item sudah melewati tenggat dan perlu segera ditindaklanjuti.`:''}`,`The EO checklist has ${p.total} items, ${p.done} done (${p.pct}%). Most open items are in **${cmEoPhaseLabel(open[0][0])}** (${open[0][1]}).${over?` ${over} items are overdue.`:''}`)});}
  }
  if(has('programChart')&&prog){
    const y=String(start||'').slice(0,4),same=(state.agendas||[]).filter(x=>x.programTerkait===prog&&String(x.tglMulai||'').slice(0,4)===y),mo=Array.from({length:12},(_,i)=>`${y}-${String(i+1).padStart(2,'0')}`),cur=String(start||'').slice(0,7);
    if(same.length>1){const ctxImg=await cmRptChart(cmRptBarCfg(mo.map(m=>dayjs(m+'-01').locale(lang==='en'?'en':'id').format('MMM')),mo.map(m=>same.filter(x=>String(x.tglMulai||'').slice(0,7)===m).length),{colors:mo.map(m=>m===cur?'#F2A93B':'#C7D3F2')}),660,260);
      blocks.push({t:'charts',items:[{title:L(`Posisi kegiatan dalam ${prog} sepanjang ${y}`,`This activity within ${prog} in ${y}`),img:ctxImg,caption:L(`Batang oranye = bulan kegiatan ini. Total ${same.length} kegiatan ${prog} pada ${y}.`,`Orange bar = this activity's month. ${same.length} ${prog} activities in ${y}.`)}]});
      const cnt=mo.map(m=>[m,same.filter(x=>String(x.tglMulai||'').slice(0,7)===m).length]),act=cnt.filter(x=>x[1]>0),pk=[...cnt].sort((p,q)=>q[1]-p[1])[0],curN=(cnt.find(x=>x[0]===cur)||[cur,0])[1],mn=m=>dayjs(m+'-01').locale(lang==='en'?'en':'id').format('MMMM');
      blocks.push({t:'p',text:L(`Sepanjang ${y}, ${prog} memiliki ${same.length} kegiatan yang tersebar di ${act.length} bulan. Pada bulan kegiatan ini (${mn(cur)}) terdapat ${curN} kegiatan program${curN===pk[1]?', menjadikannya bulan tersibuk untuk program ini':`, sedangkan bulan tersibuk adalah ${mn(pk[0])} dengan ${pk[1]} kegiatan`}.`,`In ${y}, ${prog} has ${same.length} activities across ${act.length} months. This activity's month (${mn(cur)}) has ${curN}${curN===pk[1]?', the busiest month for the program':`; the busiest is ${mn(pk[0])} with ${pk[1]}`}.`)});}
  }
  // documents
  blocks.push({t:'h1',text:L('Dokumen dan Notula','Documents and Minutes')});
  const fileNames=raw=>parseActivityFiles(raw).map(x=>x.name||(typeof fileNameFromUrl==='function'?fileNameFromUrl(x.url||''):'')||'file').join(', ');
  const docRow=(label,ok,detail,na)=>[label,{text:na?L('Tidak ada / N/A','Not applicable'):ok?L('Tersedia','Available'):L('Belum ada','Missing'),color:'FFFFFF',fill:na?'8A94A6':ok?'16A37F':'E25563',bold:true,align:'center'},detail||'-'];
  const notes=parseActivityNotula(a.notula);
  blocks.push({t:'table',head:[L('Dokumen','Document'),'Status',L('Keterangan','Details')],widths:[24,16,60],rows:[
    docRow(cmRptDocLabel('undangan',lang),flags.undangan,[cmRptHas(a.undangan)?a.undangan:'',fileNames(a.undanganFiles)].filter(Boolean).join(' · '),cmRptDocNa(a,'undangan')),
    docRow(cmRptDocLabel('suratTugas',lang),flags.suratTugas,[cmRptHas(a.suratTugas)?a.suratTugas:'',fileNames(a.suratTugasFiles)].filter(Boolean).join(' · '),cmRptDocNa(a,'suratTugas')),
    docRow(cmRptDocLabel('materi',lang),flags.materi,[cmRptHas(a.materi)?(isUrlLike(a.materi)?fileNameFromUrl(a.materi):a.materi):'',fileNames(a.materiFiles)].filter(Boolean).join(' · ')),
    docRow(cmRptDocLabel('notula',lang),flags.notula,notes.map(n=>n.fileName).filter(Boolean).join(', ')),
    docRow(cmRptDocLabel('dokumentasi',lang),flags.dokumentasi,`${parseDokumentasi(a.dokumentasi).length} ${L('foto','photo(s)')}`)]});
  if(cmIsEoEnabled(a.eoEnabled)){const p=cmEoProgress(a.eoChecklist);if(p.total){blocks.push({t:'h1',text:L('Checklist EO / Event Organizer','EO Checklist')});blocks.push({t:'table',small:true,head:[L('Tahap','Phase'),L('Tugas','Task'),'PIC',L('Tenggat','Due'),'Status'],widths:[16,40,16,14,14],rows:p.items.map(x=>[cmEoPhaseLabel(x.phase),cmReportSafe(x.task),cmReportSafe(x.pic),x.dueDate?fmtDate(x.dueDate):'-',{text:x.done?L('Selesai','Done'):L('Belum','Open'),color:'FFFFFF',fill:x.done?'16A37F':'F2A93B',bold:true,align:'center'}])});}}
  const photos=has('photos')?parseDokumentasi(a.dokumentasi):[];
  const imgs=has('photos')?await cmRptImagesFor(a,photos.length):[];
  if(imgs.length){blocks.push({t:'h1',text:L('Dokumentasi Foto','Photo Documentation')});blocks.push({t:'gallery',images:imgs});}
  else if(has('photos')&&flags.dokumentasi){blocks.push({t:'h1',text:L('Dokumentasi Foto','Photo Documentation')});blocks.push({t:'callout',tone:'warn',title:L('Foto belum dapat dimuat','Photos could not be loaded'),lines:[L('Masuk (login) terlebih dahulu agar foto dokumentasi dapat disertakan dalam laporan.','Sign in so documentation photos can be included.')]});}
  if(imgs.length&&imgs.length<photos.length)blocks.push({t:'p',muted:true,text:L('Foto yang berhasil dimuat: ','Photos loaded: ')+imgs.length+'/'+photos.length});
  // AI + monev notes
  if(opts.ai){const ctx=cmRptSingleContext(a,flags,lang,sources);const ai=await cmRptAi(ctx,lang,'single',{dateFrom:a.tglMulai||'',dateTo:a.tglSelesai||a.tglMulai||'',activityIds:[a.id]});if(ai&&ai.length)blocks.push({t:'ai',title:L('Analisis Berbasis AI','AI-assisted Analysis'),note:L('Mohon ditelaah sebelum digunakan.','Please review before use.')+(ai.model?` · Model: ${ai.model}`:''),sections:ai});else cmRptAiFailed=cmRptAiLastError||'unknown';}
  blocks.push({t:'h1',text:L('Kesimpulan Monev','M&E Conclusion')});
  const level=hi>=2||(tl.length&&unclear/tl.length>0.5)?['Perlu Pemantauan Intensif','Needs Close Monitoring','warn']:(kendala.length||tl.length)?['Pemantauan Berkala','Regular Monitoring','info']:['Terkendali','Under Control','good'];
  blocks.push({t:'callout',tone:level[2],title:`${L('Status tindak lanjut','Follow-up status')}: ${L(level[0],level[1])}`,lines:[L(
    `${kendala.length?`Terdapat ${kendala.length} kendala (${hi} prioritas tinggi) dan ${tl.length} tindak lanjut yang perlu dipantau.`:'Tidak terdapat kendala menonjol.'} ${unclear?`Prioritaskan penetapan penanggung jawab untuk ${unclear} tindak lanjut yang belum jelas.`:''} Perkembangan tindak lanjut agar dimutakhirkan pada dashboard dan dibahas pada koordinasi berikutnya. Peran Pusmantap dalam tindak lanjut bersifat pendampingan dan konsultatif.`,
    `${kendala.length?`${kendala.length} issues (${hi} high priority) and ${tl.length} follow-ups require monitoring.`:'No notable issues.'} ${unclear?`Assign owners for ${unclear} unclear follow-ups first.`:''} Progress should be updated in the dashboard and reviewed at the next coordination meeting. Pusmantap's role is advisory.`)]});
  const title=L('LAPORAN KEGIATAN','ACTIVITY REPORT');
  const qr=cmRptQr(`TTE-PLACEHOLDER | ${title} | ${a.id} | ${cmReportSafe(a.namaKegiatan).slice(0,80)}`);
  return {kind:'single',lang,fileName:cmRptFileName(`Laporan Kegiatan - ${cmReportSafe(a.namaKegiatan).slice(0,90)} - ${start||''}`),title:`${title} — ${cmReportSafe(a.namaKegiatan)}`,
    cover:{kicker:title,title:cmReportSafe(a.namaKegiatan),subject,chips:[cmRptStatus(a.statusNorm),cmReportSafe(a.kategori),dateText],scope:[],
      meta:[[L('Tanggal kegiatan','Activity date'),dateText],[L('Nomor undangan','Invitation no.'),cmRptInvNo(a,lang)||'-'],[L('Unit pemohon','Requesting unit'),cmReportSafe(a.unitPemohon)],['Program',cmReportSafe(a.programTerkait)],['PIC Tim CM',pics.join(', ')||'-'],[L('Disusun oleh','Prepared by'),'Pusmantap — BaTii (CMO Kemenkeu)'],[L('Tanggal penyusunan','Prepared on'),cmRptLongDate(signer.date||dayjs().format('YYYY-MM-DD'),lang)]],
      tte:{qr,name:signer.name,title:signer.title,label:signer.label,city:signer.city,date:cmRptLongDate(signer.date||dayjs().format('YYYY-MM-DD'),lang)}},
    header:`${L('Laporan Kegiatan','Activity Report')} · ${cmReportSafe(a.namaKegiatan).slice(0,70)}`,blocks};
}

  // Preserve the established report model and renderers. The old sections are reused
  // verbatim except for selected content, status wording and additional source fields.
  async function selectedModel(a,o,selection){
    const sel=new Set(selection),has=k=>sel.has(k),L=(i,e)=>cmRptT(o.lang||'id',i,e);
    const original=await originalReport(a,o,sel);
    const aiFailed=cmRptAiFailed;
    const additions=await detailEnrichment(a,{...o,ai:false},selection.filter(k=>!['analysis','visual','issueCharts','eoChart','programChart','photos','checklist','attendance','signed','memo','other','letters','materials','identity','people'].includes(k)));
    function sections(blocks){const out=[];let part=null;for(const b of blocks){if(b.t==='h1'){part={title:b.text,blocks:[b]};out.push(part);}else if(part)part.blocks.push(b);else out.push({title:'',blocks:[b]});}return out;}
    const old=sections(original.blocks),extra=sections(additions.blocks);
    const find=(arr,id,en)=>arr.find(s=>s.title===L(id,en));
    const get=(id,en)=>find(old,id,en),ex=(id,en)=>find(extra,id,en);
    const blocks=[],push=s=>{if(s)blocks.push(...s.blocks);};
    const sub=(id,en)=>({t:'h2',text:L(id,en)});
    const trimText=v=>texts(v).replace(/\r/g,'').replace(/\u00a0/g,' ').trim();
    const docDetails=(key,number='')=>{
      const fs=key==='undangan'||key==='suratTugas'?docs(a,key):files(a[key]);
      const out=fs.map(f=>[f.nomor,f.name,f.tanggalSurat||f.at,f.hal||f.perihal,f.ket].filter(Boolean).map(clean).join(' · ')).filter(Boolean);
      const n=clean(number);if(n&&!out.some(x=>x.includes(n)))out.unshift(n);
      return out.join('\n');
    };
    if(has('summary'))push(get('Ringkasan Kegiatan','Activity Summary'));
    const detail=get('Detail Kegiatan','Activity Details');
    if(detail&&['identity','people','letters','refs','purpose'].some(has)){
      const body=[],kv=detail.blocks.find(b=>b.t==='kv'),people=new Set([L('Unit asal narasumber','Speaker unit'),L('Peserta / sasaran','Target participants'),'PIC Tim CM']);
      if(kv){
        const rs=kv.rows.filter(r=>r[0]===L('Nomor undangan','Invitation no.')?has('letters'):people.has(r[0])?has('people'):has('identity'));
        if(has('identity')){rs.unshift([L('Kode aktivitas','Activity code'),cmActivityPublicCode(a)]);rs.push([L('Metode pelaksanaan','Method'),meetingModeLabel(getMeetingMode(a))]);}
        if(has('letters')){const inv=docDetails('undangan',a.undangan),st=docDetails('suratTugas',a.suratTugas);const at=rs.findIndex(r=>r[0]===L('Nomor undangan','Invitation no.'));if(at>=0)rs[at][1]=inv||rs[at][1];rs.splice(at<0?rs.length:at+1,0,[L('Surat tugas','Assignment letter'),st||'-']);}
        if(rs.length)body.push({...kv,rows:rs});
      }
      const refs=ex('IKU & Tahapan WBS','IKU & WBS stages');
      if(has('refs')&&refs){body.push(sub('IKU & Tahapan WBS','IKU & WBS stages'),...refs.blocks.slice(1));}
      if(has('purpose')){
        const p=trimText(a.tujuanOutput);
        if(p&&p.length<=650){const c=detail.blocks.find(b=>b.t==='callout');if(c)body.push({...c,lines:p.split(/\n+/).map(x=>x.trim()).filter(Boolean)});}
        const plan=ex('Perencanaan','Planning');
        if(plan){const pb=plan.blocks.slice(1);let skip=false;for(const b of pb){if(b.t==='h2')skip=b.text===L('Tujuan / Output','Objective / Output')&&p.length<=650;if(!skip)body.push(b);}}
      }
      if(body.length)blocks.push(detail.blocks[0],...body);
    }
    const implementation=[];
    if(has('materials')){
      const mat=trimText(a.materi);if(mat){implementation.push(sub('Materi kegiatan','Activity materials'),{t:'p',text:mat.replace(/\n+/g,' ')});}
      const mf=docDetails('materiFiles');if(mf)implementation.push({t:'kv',rows:[[L('Berkas materi','Material files'),mf]]});
    }
    const notes=parseActivityNotula(a.notula);
    if(has('minutes')&&notes.length)implementation.push({t:'kv',rows:[[L('Berkas notula','Minutes files'),notes.map(n=>n.fileName||L('Notula','Minutes')).join('\n')]]});
    const mt=ex('Isi Notula Rapat','Full Meeting Minutes');
    if(has('minutesText')&&mt)implementation.push(...mt.blocks.slice(1));
    if(implementation.length)blocks.push({t:'h1',text:L('Pelaksanaan Kegiatan','Activity Implementation')},...implementation);
    const results=ex('Kesimpulan Kegiatan','Activity Conclusion');
    if(has('results')&&results&&results.blocks.length>1)blocks.push({t:'h1',text:L('Hasil Pelaksanaan Kegiatan','Activity Results')},...results.blocks.slice(1));
    if(has('analysis')||has('issueCharts'))push(get('Hasil dan Analisis Kegiatan','Results and Analysis'));
    if(has('analysis')){push(get('Identifikasi Kendala','Issue Identification'));push(get('Tindak Lanjut','Follow-up Actions'));}
    const visual=get('Gambaran Visual','Visual Overview');if(visual&&visual.blocks.length>1)push(visual);
    const documents=get('Dokumen dan Notula','Documents and Minutes');
    if(documents){
      const table=documents.blocks.find(b=>b.t==='table');
      if(table){
        const docKeys=['letters','letters','materials','minutes','photos'];
        const rows=table.rows.filter((r,i)=>has(docKeys[i])).map(r=>[...r]);
        for(const [key,field,id,en] of [['attendance','daftarHadirFiles','Presensi / Daftar Hadir','Attendance'],['signed','notulaTteFiles','Notula TTE','Signed minutes'],['memo','ndNotulaFiles','ND Penyampaian Notula','Minutes transmittal memo'],['other','outputLainnyaFiles','Output Lainnya','Other outputs']]){
          if(!has(key))continue;const fs=files(a[field]);rows.push([L(id,en),{text:fs.length?L('Tersedia','Available'):L('Belum ada','Missing'),color:'FFFFFF',fill:fs.length?'16A37F':'E25563',bold:true,align:'center'},docDetails(field)||'-']);
        }
        if(rows.length)blocks.push({t:'h1',text:L('Dokumen dan Bukti Dukung','Documents and Supporting Evidence')},{...table,rows});
      }
    }
    if(has('checklist'))push(get('Checklist EO / Event Organizer','EO Checklist'));
    if(has('photos')){const photo=get('Dokumentasi Foto','Photo Documentation');if(photo)blocks.push(...photo.blocks.filter(b=>b.t!=='ai'));}
    // AI may be attached to the preceding section in the legacy model. Add exactly once.
    for(let j=blocks.length-1;j>=0;j--)if(blocks[j].t==='ai')blocks.splice(j,1);
    if(o.ai)for(const b of original.blocks.filter(b=>b.t==='ai'))blocks.push(b);
    if(has('analysis'))push(get('Kesimpulan Monev','M&E Conclusion'));
    cmRptAiFailed=aiFailed;
    return {...original,blocks};
  }

  function setup(a,prior){
    const U=uiText,prefs=cmRptPrefs(),aiOk=cmRptAiAvailable(),gs=available(a),keys=gs.flatMap(g=>g[3].map(x=>x[0]));
    const sel=new Set(prior?.selection||defaultKeys),host=document.createElement('div');
    host.className='modal-overlay cm-report-modal';
    host.innerHTML='<div class="modal-box" style="max-width:850px"><div class="modal-head"><div><h2>'+U('Generate Activity Report','Generate Laporan Kegiatan')+'</h2><p>'+escapeHtml(val(a.namaKegiatan))+' · '+escapeHtml(fmtDate(a.tglMulai))+'</p></div><button class="modal-close" data-close>&times;</button></div>'+
      '<div class="modal-body"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><b>'+U('Report contents','Isi laporan yang dihimpun')+'</b><span style="display:flex;align-items:center;gap:8px;font-size:12px"><button class="btn btn-outline btn-sm" type="button" data-select="all">'+U('Select all','Pilih semua')+'</button><button class="btn btn-outline btn-sm" type="button" data-select="none">'+U('Clear','Kosongkan')+'</button><span data-count></span></span></div>'+
      '<div class="dcm-single-report-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(245px,1fr));gap:8px;margin:9px 0">'+gs.map(g=>'<div style="border:1px solid var(--border,#e3e7ed);border-radius:9px;padding:8px 10px;min-width:0"><label style="display:flex;gap:7px;align-items:center;font-weight:700;margin-bottom:6px;color:var(--navy-700,#152a4a)"><input type="checkbox" data-group="'+g[0]+'">'+U(g[2],g[1])+'</label>'+g[3].map(x=>'<label style="display:flex;align-items:flex-start;gap:7px;margin:4px 0;font-size:12px;line-height:1.4"><input style="flex:none;margin-top:2px" type="checkbox" data-key="'+x[0]+'" data-parent="'+g[0]+'" '+(sel.has(x[0])?'checked':'')+'>'+U(x[2],x[1])+'</label>').join('')+'</div>').join('')+'</div>'+
      '<p style="font-size:12px;color:var(--ink-500);margin:0 0 8px">'+U('Only selected sections appear in the preview and export. The activity title, date and signature stay on the cover.','Hanya bagian terpilih yang tampil dalam isi laporan. Sampul dan TTE tetap menggunakan format semula.')+'</p>'+
      cmRptTteFieldsHtml(cmRptSigner())+
      '<label class="cm-rpt2-ai '+(aiOk?'':'disabled')+'"><input type="checkbox" id="cmRptSAi" '+((prior?.ai??false)&&aiOk?'checked':'')+' '+(aiOk?'':'disabled')+'><span><b>✦ '+U('AI-assisted analysis','Analisis berbasis AI')+'</b><small>'+U('Optional analysis; reviews activity data and minutes.','Analisis opsional berdasarkan data kegiatan dan notula.')+'</small></span></label>'+
      '<div class="cm-rpt2-grid"><label>'+U('Language','Bahasa')+'<select id="cmRptSLang"><option value="id" '+((prior?.lang||prefs.lang)!=='en'?'selected':'')+'>Bahasa Indonesia</option><option value="en" '+((prior?.lang||prefs.lang)==='en'?'selected':'')+'>English</option></select></label></div></div>'+
      '<div class="modal-foot"><button class="btn btn-outline" data-close>'+U('Cancel','Batal')+'</button><button class="btn btn-gold" id="cmRptSGo">'+U('Preview Report','Preview Laporan')+'</button></div></div>';
    document.body.appendChild(host);
    const children=()=>[...host.querySelectorAll('[data-key]')];
    const refresh=()=>{const n=children().filter(x=>x.checked).length;host.querySelector('[data-count]').textContent=n+'/'+keys.length;host.querySelector('#cmRptSGo').disabled=!n;host.querySelectorAll('[data-group]').forEach(x=>{const ch=children().filter(c=>c.dataset.parent===x.dataset.group);x.checked=ch.every(c=>c.checked);x.indeterminate=!x.checked&&ch.some(c=>c.checked);});};
    host.querySelectorAll('[data-group]').forEach(x=>x.onchange=()=>{children().filter(c=>c.dataset.parent===x.dataset.group).forEach(c=>c.checked=x.checked);refresh();});
    children().forEach(x=>x.onchange=refresh);
    host.querySelectorAll('[data-select]').forEach(x=>x.onclick=()=>{children().forEach(c=>c.checked=x.dataset.select==='all');refresh();});
    host.querySelectorAll('[data-close]').forEach(x=>x.onclick=()=>host.remove());
    host.querySelector('#cmRptSGo').onclick=()=>{
      const selection=children().filter(x=>x.checked).map(x=>x.dataset.key);if(!selection.length)return;
      cmRptTteRead(host);const lang=host.querySelector('#cmRptSLang').value,ai=!!host.querySelector('#cmRptSAi').checked;
      cmRptSavePrefs({...prefs,lang,ai});host.remove();
      cmRptPreviewModal(U('Activity Report Preview','Preview Laporan Kegiatan')+' — '+val(a.namaKegiatan).slice(0,80),o=>selectedModel(a,o,selection),{lang,ai,docType:'LKG',onSettings:()=>setup(a,{selection,lang,ai})});
    };
    refresh();
  }
  cmRptSingleSetup=setup;
  // Single reports keep the original typography and layout; justify narrative
  // paragraphs consistently with the existing Word export and wrap long links.
  const baseHtml=cmRptHtml;
  cmRptHtml=function(model){
    const html=baseHtml(model);
    if(model?.kind!=='single')return html;
    return html.replace('</style>','.content>p:not(.muted),.content .bul li,.content .ai p{text-align:justify}.content .kvt td,.content .tbl td{overflow-wrap:anywhere;word-break:normal}.content .callout p{text-align:justify}</style>');
  };
})();
