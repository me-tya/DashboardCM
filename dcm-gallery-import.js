/* Dashboard CM — Impor Foto Massal ke Dokumentasi (DCM-88, 2026-12-11)
   Alur: pilih banyak foto -> baca tanggal ambil (EXIF DateTimeOriginal; jika tidak ada,
   tanggal pada nama file seperti "WhatsApp Image 2026-09-28 …", "IMG_20260928_…";
   terakhir tanggal file) -> cocokkan dengan kegiatan yang rentang tanggalnya mencakup
   tanggal tsb -> tabel konfirmasi -> unggah memakai uploadDocToFirestore (jalur yang sama
   dengan form Activity) -> tambah ke field dokumentasi -> persist() + log aktivitas.
   Hanya untuk peran yang boleh mengubah data (cmCanMutate). */
(function(){
'use strict';
if(window.DCMGalleryImport)return;

var MAX_RAW=25*1024*1024;
var rows=[];   // {id,file,url,date,src,cands,sel,dup,status,msg}
var busy=false;
var preset='';  // kegiatan tujuan bila impor dibuka dari kartu/daftar "belum ada foto"

function U(en,id){return typeof uiText==='function'?uiText(en,id):id;}
function esc(s){return typeof escapeHtml==='function'?escapeHtml(s):String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function fdate(d){try{return typeof fmtDate==='function'?fmtDate(d,'DD MMM YYYY'):d;}catch(e){return d;}}
function canEdit(){try{return typeof cmCanMutate==='function'&&cmCanMutate();}catch(e){return false;}}
function agendas(){try{return (typeof state!=='undefined'&&state.agendas)||[];}catch(e){return [];}}
function pad(n){return String(n).padStart(2,'0');}
function validYmd(y,m,d){y=+y;m=+m;d=+d;if(y<2000||y>2100||m<1||m>12||d<1||d>31)return '';var dt=new Date(Date.UTC(y,m-1,d));return dt.getUTCMonth()===m-1?y+'-'+pad(m)+'-'+pad(d):'';}

/* ---------- EXIF (JPEG) : DateTimeOriginal > DateTimeDigitized > DateTime ---------- */
function readExifDate(file){
  return new Promise(function(res){
    var t=String(file.type||'').toLowerCase();
    if(t&&t!=='image/jpeg'&&t!=='image/jpg'&&!/\.jpe?g$/i.test(file.name||''))return res('');
    var fr=new FileReader();
    fr.onload=function(){try{res(parseExif(new DataView(fr.result)));}catch(e){res('');}};
    fr.onerror=function(){res('');};
    fr.readAsArrayBuffer(file.slice(0,256*1024));
  });
}
function parseExif(v){
  if(v.byteLength<4||v.getUint16(0)!==0xFFD8)return '';
  var off=2;
  while(off+4<=v.byteLength){
    var marker=v.getUint16(off);if((marker&0xFF00)!==0xFF00)return '';
    var len=v.getUint16(off+2);
    if(marker===0xFFE1&&off+10<=v.byteLength&&v.getUint32(off+4)===0x45786966){return parseTiff(v,off+10);}
    if(marker===0xFFDA)return '';
    off+=2+len;
  }
  return '';
}
function parseTiff(v,t){
  var le=v.getUint16(t)===0x4949;
  function u16(o){return v.getUint16(o,le);} function u32(o){return v.getUint32(o,le);}
  if(u16(t+2)!==42)return '';
  function readIfd(ifd,want){
    var out={};if(ifd+2>v.byteLength)return out;
    var n=u16(ifd);
    for(var i=0;i<n;i++){
      var e=ifd+2+i*12;if(e+12>v.byteLength)break;
      var tag=u16(e),type=u16(e+2),cnt=u32(e+4);
      if(want.indexOf(tag)<0)continue;
      if(tag===0x8769){out[tag]=u32(e+8);continue;}
      if(type===2&&cnt>=19){var p=t+u32(e+8),s='';for(var k=0;k<19&&p+k<v.byteLength;k++)s+=String.fromCharCode(v.getUint8(p+k));out[tag]=s;}
    }
    return out;
  }
  var ifd0=readIfd(t+u32(t+4),[0x8769,0x0132]);
  var exif=ifd0[0x8769]?readIfd(t+ifd0[0x8769],[0x9003,0x9004]):{};
  var raw=exif[0x9003]||exif[0x9004]||ifd0[0x0132]||'';
  var m=/^(\d{4}):(\d{2}):(\d{2})/.exec(raw);
  return m?validYmd(m[1],m[2],m[3]):'';
}
function dateFromName(name){
  var m=/(20\d{2})[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])(?!\d)/.exec(String(name||''));
  return m?validYmd(m[1],m[2],m[3]):'';
}
function dateFromFile(f){if(!f.lastModified)return '';var d=new Date(f.lastModified);return validYmd(d.getFullYear(),d.getMonth()+1,d.getDate());}

/* ---------- pencocokan ---------- */
function range(a){var s=String(a.tglMulai||''),e=String(a.tglSelesai||'')||s;if(e<s)e=s;return [s,e];}
function candidates(date){
  if(!date)return [];
  return agendas().filter(function(a){var r=range(a);return r[0]&&r[0]<=date&&date<=r[1];})
    .sort(function(x,y){return String(x.jamMulai||'').localeCompare(String(y.jamMulai||''));});
}
function dayDiff(a,b){return Math.abs((Date.parse(a)-Date.parse(b))/864e5)||0;}
function nearest(date,exclude){
  var ex=new Set(exclude.map(function(a){return a.id;}));
  var list=agendas().filter(function(a){return a.tglMulai&&!ex.has(a.id);});
  if(date)list.sort(function(x,y){return dayDiff(range(x)[0],date)-dayDiff(range(y)[0],date);});
  else list.sort(function(x,y){return String(y.tglMulai).localeCompare(String(x.tglMulai));});
  return list.slice(0,60);
}
function isDup(row,actId){
  var a=agendas().find(function(x){return x.id===actId;});if(!a)return false;
  var nm=String(row.file.name||'').toLowerCase();
  return (typeof parseDokumentasi==='function'?parseDokumentasi(a.dokumentasi):[]).some(function(d){return String(d.name||'').toLowerCase()===nm;});
}

/* ---------- UI ---------- */
function picker(){
  var inp=document.getElementById('dcmGlImpInput');
  if(!inp){inp=document.createElement('input');inp.type='file';inp.id='dcmGlImpInput';inp.multiple=true;inp.accept='image/*';inp.style.display='none';document.body.appendChild(inp);
    inp.addEventListener('change',function(){var fs=[].slice.call(inp.files||[]);inp.value='';if(fs.length)prepare(fs);});}
  return inp;
}
function start(opts){
  if(!canEdit()){if(typeof cmDenyMutation==='function')cmDenyMutation();return;}
  if(busy)return openModal();
  preset=(opts&&opts.activityId)||'';
  picker().click();
}
async function prepare(files){
  rows.forEach(function(r){try{URL.revokeObjectURL(r.url);}catch(e){}});
  rows=[];
  var skipped=0;
  for(var i=0;i<files.length;i++){
    var f=files[i];
    if(!String(f.type||'').startsWith('image/')&&!/\.(jpe?g|png|webp|heic|heif)$/i.test(f.name||'')){skipped++;continue;}
    var ex=await readExifDate(f),nm=dateFromName(f.name),fl=dateFromFile(f);
    var date=ex||nm||fl,src=ex?'exif':nm?'name':fl?'file':'';
    var c=candidates(date);
    var pre=preset&&agendas().find(function(a){return a.id===preset;});
    if(pre&&!c.some(function(a){return a.id===pre.id;}))c=[pre].concat(c);
    var r={id:'r'+i,file:f,url:URL.createObjectURL(f),date:date,src:src,cands:c,sel:pre?pre.id:(c.length===1?c[0].id:''),status:'',msg:'',preset:!!pre};
    if(f.size>MAX_RAW){r.status='err';r.msg=U('File larger than 25 MB','File lebih dari 25 MB');r.sel='';}
    if(/\.(heic|heif)$/i.test(f.name||'')||/hei[cf]/i.test(f.type||'')){r.status='err';r.msg=U('HEIC is not supported by the browser — export as JPG first','HEIC belum didukung browser — ubah ke JPG dulu');r.sel='';}
    if(r.sel&&isDup(r,r.sel)){r.dupWarn=true;r.sel='';}
    rows.push(r);
  }
  rows.sort(function(a,b){return String(a.date).localeCompare(String(b.date));});
  if(skipped&&typeof toast==='function')toast(U(skipped+' non-image file(s) skipped.',skipped+' file bukan gambar dilewati.'),'info');
  if(!rows.length)return;
  openModal();
}
function ov(){
  var el=document.getElementById('dcmGlImp');
  if(el)return el;
  el=document.createElement('div');el.id='dcmGlImp';el.className='modal-overlay dcm-gl-imp-ov hidden';
  el.innerHTML='<div class="modal-box dcm-gl-imp-box"><div class="modal-head"><div><h2>'+U('Bulk photo import','Impor Foto Massal')+'</h2><p class="dcm-gl-imp-sub">'+U('Photos are matched to activities by the date they were taken. Check every row before saving.','Foto dicocokkan ke kegiatan berdasarkan tanggal pengambilan. Periksa setiap baris sebelum menyimpan.')+'</p></div><button type="button" class="modal-close" data-imp="close" aria-label="'+esc(U('Close','Tutup'))+'">&times;</button></div><div class="modal-body dcm-gl-imp-body"></div><div class="modal-foot dcm-gl-imp-foot"></div></div>';
  el.addEventListener('click',function(e){
    if(e.target===el||e.target.closest('[data-imp="close"]')){if(!busy)closeModal();return;}
    if(e.target.closest('[data-imp="add"]')){if(!busy)picker().click();return;}
    if(e.target.closest('[data-imp="save"]')){save();return;}
    var rm=e.target.closest('[data-imp-rm]');if(rm&&!busy){var r=rows.find(function(x){return x.id===rm.dataset.impRm;});if(r){try{URL.revokeObjectURL(r.url);}catch(_){}}rows=rows.filter(function(x){return x.id!==rm.dataset.impRm;});if(!rows.length)closeModal();else draw();return;}
    var th=e.target.closest('[data-imp-view]');if(th&&typeof openImageLightbox==='function'){var rr=rows.find(function(x){return x.id===th.dataset.impView;});if(rr)openImageLightbox(rr.url,rr.file.name);}
  });
  el.addEventListener('change',function(e){
    var s=e.target.closest('[data-imp-sel]');if(!s)return;
    var r=rows.find(function(x){return x.id===s.dataset.impSel;});if(!r)return;
    r.sel=s.value;r.dupWarn=false;
    /* Pilihan berlaku juga untuk foto lain di tanggal yang sama yang belum dipilih */
    if(r.sel){var applied=0;rows.forEach(function(o){if(o!==r&&!o.sel&&!o.status&&o.date===r.date&&o.cands.some(function(a){return a.id===r.sel;})&&!isDup(o,r.sel)){o.sel=r.sel;applied++;}});
      if(applied&&typeof toast==='function')toast(U('Also applied to '+applied+' other photo(s) from the same date.','Juga diterapkan ke '+applied+' foto lain di tanggal yang sama.'),'info');}
    draw();
  });
  document.body.appendChild(el);return el;
}
function openModal(){ov().classList.remove('hidden');draw();}
function closeModal(){var el=document.getElementById('dcmGlImp');if(el)el.classList.add('hidden');if(!busy){rows.forEach(function(r){try{URL.revokeObjectURL(r.url);}catch(e){}});rows=[];}}
function actLabel(a){return fdate(a.tglMulai)+' · '+(a.unitPemohon?a.unitPemohon+' · ':'')+String(a.namaKegiatan||'-').replace(/\s+/g,' ').slice(0,90);}
function srcBadge(r){
  var m={exif:[U('Photo EXIF','EXIF foto'),'ok'],name:[U('File name','Nama file'),'mid'],file:[U('File date (estimate)','Tanggal file (perkiraan)'),'low']}[r.src];
  return m?'<span class="dcm-gl-imp-src '+m[1]+'">'+m[0]+'</span>':'<span class="dcm-gl-imp-src low">'+U('No date','Tanpa tanggal')+'</span>';
}
function rowState(r){
  if(r.status==='done')return ['done',U('Saved','Tersimpan')];
  if(r.status==='err')return ['err',r.msg||U('Failed','Gagal')];
  if(r.status==='up')return ['up',U('Uploading…','Mengunggah…')];
  if(r.sel&&r.preset&&!isDup(r,r.sel)&&!candidates(r.date).some(function(a){return a.id===r.sel;}))return ['ok',U('Ready — chosen activity (photo date differs)','Siap — kegiatan yang dipilih (tanggal foto berbeda)')];
  if(r.sel){return isDup(r,r.sel)?['warn',U('Same file name already in this activity','Nama file sama sudah ada di kegiatan ini')]:['ok',U('Ready','Siap')];}
  if(r.dupWarn)return ['warn',U('Already uploaded to the matching activity — skipped','Sudah pernah diunggah ke kegiatan yang cocok — dilewati')];
  if(r.cands.length>1)return ['warn',r.cands.length+' '+U('activities on this date — choose one','kegiatan di tanggal ini — pilih salah satu')];
  if(!r.cands.length)return ['warn',U('No activity on this date — choose manually or skip','Tidak ada kegiatan di tanggal ini — pilih manual atau lewati')];
  return ['skip',U('Skipped','Dilewati')];
}
function draw(){
  var el=ov(),body=el.querySelector('.dcm-gl-imp-body'),foot=el.querySelector('.dcm-gl-imp-foot');
  var ready=rows.filter(function(r){return r.sel&&r.status!=='done'&&r.status!=='err';}).length;
  var auto=rows.filter(function(r){return r.cands.length===1;}).length,multi=rows.filter(function(r){return r.cands.length>1;}).length,none=rows.filter(function(r){return !r.cands.length;}).length;
  var done=rows.filter(function(r){return r.status==='done';}).length;
  body.innerHTML='<div class="dcm-gl-imp-sum">'
    +'<span><b>'+rows.length+'</b> '+U('photos','foto')+'</span>'
    +'<span class="ok"><b>'+auto+'</b> '+U('matched automatically','cocok otomatis')+'</span>'
    +'<span class="warn"><b>'+multi+'</b> '+U('need a choice','perlu dipilih')+'</span>'
    +'<span class="low"><b>'+none+'</b> '+U('no activity on that date','tanpa kegiatan di tanggal itu')+'</span>'
    +(done?'<span class="ok"><b>'+done+'</b> '+U('saved','tersimpan')+'</span>':'')
    +'</div><div class="dcm-gl-imp-list">'+rows.map(function(r){
      var st=rowState(r),c=r.cands,rest=nearest(r.date,c);
      var opts='<option value="">— '+U('Skip this photo','Lewati foto ini')+' —</option>'
        +(c.length?'<optgroup label="'+esc(U('Activities on ','Kegiatan pada ')+fdate(r.date))+'">'+c.map(function(a){return '<option value="'+esc(a.id)+'"'+(r.sel===a.id?' selected':'')+'>'+esc(actLabel(a))+'</option>';}).join('')+'</optgroup>':'')
        +'<optgroup label="'+esc(r.date?U('Nearest other activities','Kegiatan lain terdekat'):U('Latest activities','Kegiatan terbaru'))+'">'+rest.map(function(a){return '<option value="'+esc(a.id)+'"'+(r.sel===a.id?' selected':'')+'>'+esc(actLabel(a))+'</option>';}).join('')+'</optgroup>';
      return '<div class="dcm-gl-imp-row '+st[0]+'">'
        +'<button type="button" class="dcm-gl-imp-th" data-imp-view="'+r.id+'" title="'+esc(U('Preview','Pratinjau'))+'"><img src="'+esc(r.url)+'" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement(\'span\'),{textContent:\'🖼\'}))"></button>'
        +'<div class="dcm-gl-imp-info"><div class="dcm-gl-imp-fn" title="'+esc(r.file.name)+'">'+esc(r.file.name)+'</div>'
          +'<div class="dcm-gl-imp-dt"><b>'+(r.date?esc(fdate(r.date)):'—')+'</b> '+srcBadge(r)+'</div></div>'
        +'<div class="dcm-gl-imp-pick"><select data-imp-sel="'+r.id+'"'+(busy||r.status==='done'||r.status==='err'?' disabled':'')+'>'+opts+'</select>'
          +'<div class="dcm-gl-imp-st">'+esc(st[1])+'</div></div>'
        +'<button type="button" class="dcm-gl-imp-rm" data-imp-rm="'+r.id+'" title="'+esc(U('Remove from list','Hapus dari daftar'))+'"'+(busy||r.status==='done'?' disabled':'')+'>&times;</button>'
      +'</div>';
    }).join('')+'</div>';
  foot.innerHTML='<button type="button" class="btn btn-outline btn-sm" data-imp="add"'+(busy?' disabled':'')+'>+ '+U('Add photos','Tambah foto')+'</button>'
    +'<span class="dcm-gl-imp-msg"></span>'
    +'<button type="button" class="btn btn-outline btn-sm" data-imp="close"'+(busy?' disabled':'')+'>'+(done?U('Close','Tutup'):U('Cancel','Batal'))+'</button>'
    +'<button type="button" class="btn btn-gold btn-sm" data-imp="save"'+(busy||!ready?' disabled':'')+'>'+(busy?U('Saving…','Menyimpan…'):U('Save','Simpan')+' '+ready+' '+U('photos','foto'))+'</button>';
}
async function save(){
  if(busy||!canEdit())return;
  if(typeof isLoggedIn==='function'&&!isLoggedIn()){if(typeof toast==='function')toast(U('Sign in first.','Login dulu.'),'error');return;}
  var todo=rows.filter(function(r){return r.sel&&r.status!=='done'&&r.status!=='err';});if(!todo.length)return;
  busy=true;draw();
  var byAct={};todo.forEach(function(r){(byAct[r.sel]=byAct[r.sel]||[]).push(r);});
  var touched=[],failed=0;
  for(var id in byAct){
    try{
      if(typeof cmAfFetchLatest==='function'){var latest=await cmAfFetchLatest(id);if(latest){var li=state.agendas.findIndex(function(x){return x.id===id;});if(li>-1)state.agendas[li]=latest;}}
    }catch(e){}
    var idx=state.agendas.findIndex(function(x){return x.id===id;});
    if(idx<0){byAct[id].forEach(function(r){r.status='err';r.msg=U('Activity not found','Kegiatan tidak ditemukan');});failed+=byAct[id].length;draw();continue;}
    var added=[];
    for(var k=0;k<byAct[id].length;k++){
      var r=byAct[id][k];r.status='up';draw();
      try{var ref=await uploadDocToFirestore(r.file,id);added.push({refId:ref.refId,name:ref.name,mime:r.file.type||'image/jpeg'});r.status='done';}
      catch(e){r.status='err';r.msg=U('Upload failed: ','Gagal unggah: ')+(e&&e.message||e);failed++;}
      draw();
    }
    if(!added.length)continue;
    var a=state.agendas[idx],cur=(typeof parseDokumentasi==='function'?parseDokumentasi(a.dokumentasi):[]);
    var merged=Object.assign({},a,{dokumentasi:JSON.stringify(cur.concat(added)),updatedBy:(typeof getCurrentUserEmail==='function'&&getCurrentUserEmail())||null,updatedAt:new Date().toISOString()});
    state.agendas[idx]=typeof preprocess==='function'?preprocess([merged])[0]:merged;
    touched.push({act:state.agendas[idx],added:added});
  }
  var synced=touched.length?await persist():true;
  busy=false;
  if(!synced){
    touched.forEach(function(t){rows.forEach(function(r){if(r.status==='done'&&r.sel===t.act.id)r.status='';});});
    if(typeof toast==='function')toast(U('Photos uploaded but the activity list was not synced. Try again.','Foto terunggah tetapi daftar kegiatan belum tersinkron. Coba lagi.'),'error');
  }else{
    for(var i=0;i<touched.length;i++){try{await cmActivityLogRecord(touched[i].act,'documentation_added',[U('Bulk photo import','Impor Foto Massal')].concat(touched[i].added.map(function(d){return 'File: '+(d.name||d.refId);})),{category:'DOCUMENTATION'});}catch(e){}}
    var n=touched.reduce(function(s,t){return s+t.added.length;},0);
    if(typeof toast==='function')toast(U(n+' photo(s) added to '+touched.length+' activities.',n+' foto ditambahkan ke '+touched.length+' kegiatan.')+(failed?' '+U(failed+' failed.',failed+' gagal.'):''),failed?'info':'success');
  }
  try{if(typeof refreshAll==='function')refreshAll();}catch(e){}
  try{if(window.DCMGallery&&typeof state!=='undefined'&&state.activeTab==='gallery')window.DCMGallery.render();}catch(e){}
  draw();
}

/* ---------- Foto sampul: pindahkan foto terpilih ke urutan pertama ---------- */
async function setCover(actId,refId){
  if(!canEdit()){if(typeof cmDenyMutation==='function')cmDenyMutation();return false;}
  try{if(typeof cmAfFetchLatest==='function'){var latest=await cmAfFetchLatest(actId);if(latest){var li=state.agendas.findIndex(function(x){return x.id===actId;});if(li>-1)state.agendas[li]=latest;}}}catch(e){}
  var idx=state.agendas.findIndex(function(x){return x.id===actId;});if(idx<0)return false;
  var a=state.agendas[idx],list=parseDokumentasi(a.dokumentasi),k=list.findIndex(function(d){return d.refId===refId;});
  if(k<=0)return k===0;
  var item=list.splice(k,1)[0];list.unshift(item);
  var prev=state.agendas[idx];
  var merged=Object.assign({},a,{dokumentasi:JSON.stringify(list),updatedBy:(typeof getCurrentUserEmail==='function'&&getCurrentUserEmail())||null,updatedAt:new Date().toISOString()});
  state.agendas[idx]=typeof preprocess==='function'?preprocess([merged])[0]:merged;
  var ok=await persist();
  if(!ok){state.agendas[idx]=prev;if(typeof toast==='function')toast(U('Cover not saved — not synced.','Sampul belum tersimpan — gagal sinkron.'),'error');return false;}
  try{await cmActivityLogRecord(state.agendas[idx],'activity_edited',[U('Cover photo: ','Foto sampul: ')+(item.name||item.refId)],{category:'DOCUMENTATION'});}catch(e){}
  if(typeof toast==='function')toast(U('Cover photo updated.','Foto sampul diperbarui.'),'success');
  return true;
}

window.DCMGalleryImport={start:start,setCover:setCover,canEdit:canEdit,_parseExif:parseExif,_dateFromName:dateFromName,_candidates:candidates};
})();
