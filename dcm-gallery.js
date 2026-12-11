/* Dashboard CM — Galeri Dokumentasi (DCM-86 … DCM-89)
   Menghimpun seluruh foto dokumentasi dari semua Activity ke satu tab Galeri
   (sub-tab Aktivitas, di antara Matrix dan Referensi IKU).
   - Sumber data: state.agendas -> field "dokumentasi" (JSON [{refId,name,mime}]),
     memakai getFiltered() sehingga Search & Filter Aktivitas ikut berlaku.
   - Gambar dimuat lazy lewat fetchDocImageDataUrl (cache yang sama dengan Detail).
   - Modul ini read-only. Perubahan data (impor, foto sampul) ada di dcm-gallery-import.js
     dan hanya untuk peran yang boleh mengubah data.
   DCM-89 (UI/UX): pembatas bulan, kartu 3 foto + tile "+N", jumlah foto di header kartu,
   daftar "belum ada foto" yang bisa ditindaklanjuti, foto sampul, ruang untuk tombol chat. */
(function(){
'use strict';
if(window.DCMGallery&&window.DCMGallery._v>=90)return;

var UI={view:'group',sort:'desc',limit:60,cards:18};
var PAGE=60,CARD_PAGE=18,PER_CARD=3;
var flat=[];          // daftar foto mode Semua foto (urutan lightbox)
var groups=[];        // daftar foto per kartu (mode Per kegiatan)
var lbList=[];        // daftar foto yang sedang dinavigasi di lightbox
var observer=null;
var lbIndex=-1;
var MONTHS_ID=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
var MONTHS_EN=['January','February','March','April','May','June','July','August','September','October','November','December'];

function U(en,id){return typeof uiText==='function'?uiText(en,id):id;}
function isId(){try{return typeof currentLang==='undefined'||currentLang==='id';}catch(e){return true;}}
function esc(s){return typeof escapeHtml==='function'?escapeHtml(s):String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function lastErr(){try{return typeof _docImageLastError!=='undefined'?_docImageLastError:'';}catch(e){return '';}}
function fdate(d){try{return typeof fmtDate==='function'?fmtDate(d,'DD MMM YYYY'):(d||'-');}catch(e){return d||'-';}}
function monthKey(d){return String(d||'').slice(0,7);}
function monthLabel(k){var m=/^(\d{4})-(\d{2})$/.exec(k);if(!m)return U('No date','Tanpa tanggal');return (isId()?MONTHS_ID:MONTHS_EN)[+m[2]-1]+' '+m[1];}
function nPhotos(n){return n+' '+(n===1?U('photo','foto'):U('photos','foto'));}
function isImage(d){var m=String(d.mime||'').toLowerCase();return !m||m.indexOf('image/')===0;}
function docs(a){try{return (typeof parseDokumentasi==='function'?parseDokumentasi(a.dokumentasi):[]).filter(isImage);}catch(e){return [];}}
function source(){try{return typeof getFiltered==='function'?getFiltered():(typeof state!=='undefined'&&state.agendas)||[];}catch(e){return [];}}
function canEdit(){try{return !!(window.DCMGalleryImport&&window.DCMGalleryImport.canEdit());}catch(e){return false;}}
function today(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function statusOf(a){return String(a.statusNorm||a.status||'');}

function collect(){
  var acts=source().map(function(a){return {a:a,d:docs(a)};}).filter(function(x){return x.d.length;});
  acts.sort(function(x,y){var dx=String(x.a.tglMulai||''),dy=String(y.a.tglMulai||'');return UI.sort==='asc'?dx.localeCompare(dy):dy.localeCompare(dx);});
  return acts;
}
/* Kegiatan yang sudah berlangsung, tidak batal/tidak dihadiri, tetapi belum punya foto */
function missing(){
  var t=today();
  return source().filter(function(a){
    if(docs(a).length)return false;
    if(!a.tglMulai||String(a.tglMulai)>t)return false;
    return !/cancel|not attended/i.test(statusOf(a));
  }).sort(function(x,y){return String(y.tglMulai).localeCompare(String(x.tglMulai));});
}

function thumb(item,i,g,extra){
  return '<button type="button" class="dcm-gl-ph'+(extra?' has-more':'')+'" data-gl-i="'+i+'"'+(g!=null?' data-gl-g="'+g+'"':'')+(extra?' data-gl-allbtn="'+g+'"':'')+' data-gl-ref="'+esc(item.d.refId)+'" title="'+esc(extra?U('View all photos','Lihat semua foto'):(item.d.name||item.a.namaKegiatan||''))+'" aria-label="'+esc(extra?U('View all','Lihat semua')+' '+nPhotos(extra+PER_CARD):U('Open photo','Buka foto')+' '+(item.d.name||''))+'">'
    +'<span class="dcm-gl-skel"></span>'
    +(UI.view==='all'&&g==null&&!sheetOpen?'<span class="dcm-gl-cap"><span>'+esc(item.a.namaKegiatan||'')+'</span></span>':'')
    +(extra?'<span class="dcm-gl-plus">+'+extra+'</span>':'')
    +'</button>';
}
function monthHead(k,count,unit){return '<h3 class="dcm-gl-month"><span>'+esc(monthLabel(k))+'</span><small>'+count+' '+unit+'</small></h3>';}

function render(){
  var host=document.getElementById('tab-gallery');if(!host)return;
  var acts=collect();
  var totalPhotos=acts.reduce(function(n,x){return n+x.d.length;},0);
  var miss=missing();
  flat=[];groups=[];
  var html='<div class="dcm-gl-bar">'
    +'<div class="dcm-gl-stats">'
      +'<span class="dcm-gl-stat"><b>'+totalPhotos+'</b> '+U('photos','foto')+'</span>'
      +'<span class="dcm-gl-stat"><b>'+acts.length+'</b> '+U('activities with photos','kegiatan berfoto')+'</span>'
      +'<button type="button" class="dcm-gl-stat dcm-gl-miss'+(miss.length?' warn':'')+'" data-gl-missing title="'+esc(U('Past activities without photo documentation — click to follow up','Kegiatan yang sudah berlangsung tanpa dokumentasi foto — klik untuk menindaklanjuti'))+'"'+(miss.length?'':' disabled')+'><b>'+miss.length+'</b> '+U('without photos','belum ada foto')+(miss.length?' <span aria-hidden="true">›</span>':'')+'</button>'
    +'</div>'
    +'<div class="dcm-gl-ctrl">'
      +'<div class="dcm-gl-seg" role="group" aria-label="'+esc(U('Gallery view','Tampilan galeri'))+'">'
        +'<button type="button" data-gl-view="group" aria-pressed="'+(UI.view==='group')+'" class="'+(UI.view==='group'?'on':'')+'">'+U('By activity','Per kegiatan')+'</button>'
        +'<button type="button" data-gl-view="all" aria-pressed="'+(UI.view==='all')+'" class="'+(UI.view==='all'?'on':'')+'">'+U('All photos','Semua foto')+'</button>'
      +'</div>'
      +'<select class="dcm-gl-sort" data-gl-sort aria-label="'+esc(U('Sort','Urutkan'))+'">'
        +'<option value="desc"'+(UI.sort==='desc'?' selected':'')+'>'+U('Newest first','Terbaru dulu')+'</option>'
        +'<option value="asc"'+(UI.sort==='asc'?' selected':'')+'>'+U('Oldest first','Terlama dulu')+'</option>'
      +'</select>'
      +'<button type="button" class="btn btn-outline btn-sm dcm-gl-zipbtn" data-gl-zip title="'+esc(U('Download the photos shown (follows search & filters) as a ZIP with a list of activities','Unduh foto yang tampil (mengikuti pencarian & filter) sebagai ZIP beserta daftar kegiatannya'))+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>ZIP</button>'
      +(canEdit()?'<button type="button" class="btn btn-gold btn-sm dcm-gl-impbtn" data-gl-import title="'+esc(U('Upload many photos at once; they are matched to activities by the date taken','Unggah banyak foto sekaligus; dicocokkan ke kegiatan berdasarkan tanggal pengambilan'))+'">+ '+U('Import photos','Impor foto')+'</button>':'')
    +'</div></div>';

  if(!acts.length){
    var msg=typeof emptyState==='function'?emptyState(U('No photo documentation yet','Belum ada dokumentasi foto'),U('Upload photos in the Documentation section of an activity, or adjust search and filters.','Unggah foto pada bagian Dokumentasi di form kegiatan, atau sesuaikan pencarian dan filter.')):'<p class="dcm-gl-empty">'+U('No photo documentation yet','Belum ada dokumentasi foto')+'</p>';
    host.innerHTML=html+msg;wire(host);return;
  }

  var shown=0,body='',more=0,i,j;
  if(UI.view==='group'){
    var vis=acts.slice(0,UI.cards),perMonth={};
    acts.forEach(function(x){var k=monthKey(x.a.tglMulai);perMonth[k]=(perMonth[k]||0)+1;});
    body='<div class="dcm-gl-groups">';
    var lastM=null;
    for(var g=0;g<vis.length;g++){
      var x=vis[g],a=x.a,cs=typeof getCategoryStyle==='function'?getCategoryStyle(a.kategori):null;
      var mk=monthKey(a.tglMulai);
      if(mk!==lastM){body+=monthHead(mk,perMonth[mk]||0,U('activities','kegiatan'));lastM=mk;}
      var dt=fdate(a.tglMulai)+(a.tglSelesai&&a.tglSelesai!==a.tglMulai?' – '+fdate(a.tglSelesai):'');
      var list=x.d.map(function(d){return {a:a,d:d};});groups.push(list);
      var extra=list.length>PER_CARD?list.length-PER_CARD:0;
      body+='<article class="dcm-gl-card">'
        +'<header class="dcm-gl-head">'
          +'<div class="dcm-gl-meta"><span class="dcm-gl-date">'+esc(dt)+'</span>'
          +(a.unitPemohon?'<span class="dcm-gl-tag">'+esc(a.unitPemohon)+'</span>':'')
          +(a.kategori?'<span class="dcm-gl-tag cat"'+(cs&&cs.bg?' style="background:'+esc(cs.bg)+';color:'+esc(cs.fg||'#1B3763')+'"':'')+'>'+esc(a.kategori)+'</span>':'')
          +'<button type="button" class="dcm-gl-n" data-gl-allbtn="'+g+'" title="'+esc(U('View all photos','Lihat semua foto'))+'" aria-label="'+esc(U('View all','Lihat semua')+' '+nPhotos(list.length))+'"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.6"/><path d="M21 16l-5-5-8 8"/></svg>'+list.length+'</button></div>'
          +'<a href="#" role="button" class="dcm-gl-title" data-gl-open="'+esc(a.id)+'" title="'+esc((a.namaKegiatan||'')+' — '+U('open activity details','buka detail kegiatan'))+'">'+esc(a.namaKegiatan||'-')+'</a>'
        +'</header>'
        +'<div class="dcm-gl-strip n'+Math.min(list.length,PER_CARD)+'">';
      for(var k=0;k<Math.min(list.length,PER_CARD);k++){body+=thumb(list[k],k,g,(k===PER_CARD-1&&extra)?extra:0);shown++;}
      body+='</div></article>';
    }
    body+='</div>';
    more=acts.length-vis.length;
    if(more>0)body+='<div class="dcm-gl-more"><button type="button" class="btn btn-outline btn-sm" data-gl-more>'+U('Show more activities','Tampilkan kegiatan lainnya')+' ('+more+')</button></div>';
  }else{
    body='<div class="dcm-gl-allwrap">';
    var curM=null,open=false,pm={};
    acts.forEach(function(x){var k=monthKey(x.a.tglMulai);pm[k]=(pm[k]||0)+x.d.length;});
    outer:for(i=0;i<acts.length;i++){
      var m=monthKey(acts[i].a.tglMulai);
      for(j=0;j<acts[i].d.length;j++){
        if(shown>=UI.limit)break outer;
        if(m!==curM){if(open)body+='</div>';body+=monthHead(m,pm[m]||0,U('photos','foto'))+'<div class="dcm-gl-grid all">';open=true;curM=m;}
        flat.push({a:acts[i].a,d:acts[i].d[j]});body+=thumb(flat[flat.length-1],flat.length-1);shown++;
      }
    }
    if(open)body+='</div>';
    body+='</div>';
    if(shown<totalPhotos)body+='<div class="dcm-gl-more"><button type="button" class="btn btn-outline btn-sm" data-gl-more>'+U('Show more','Tampilkan lebih banyak')+' ('+(totalPhotos-shown)+')</button></div>';
  }
  host.innerHTML=html+body;
  wire(host);
  hydrate(host);
}

function setThumb(node,url){
  node.classList.remove('err');node.classList.add('ready');
  var sp=node.querySelector('.dcm-gl-skel');if(sp)sp.remove();
  if(!node.querySelector('img')){var img=document.createElement('img');img.loading='lazy';img.alt=node.title||'dokumentasi';img.src=url;node.insertBefore(img,node.firstChild);}
}
function setErr(node){
  node.classList.add('err');
  var sp=node.querySelector('.dcm-gl-skel');if(sp)sp.outerHTML='<span class="dcm-gl-x" title="'+esc(lastErr()||'')+'">!</span>';
}
function load(node){
  if(node.dataset.glLoaded)return;node.dataset.glLoaded='1';
  if(typeof fetchDocImageDataUrl!=='function'){setErr(node);return;}
  fetchDocImageDataUrl(node.dataset.glRef).then(function(url){if(url)setThumb(node,url);else setErr(node);}).catch(function(){setErr(node);});
}
function hydrate(host){
  if(observer){observer.disconnect();observer=null;}
  var nodes=host.querySelectorAll('[data-gl-ref]');
  if(!('IntersectionObserver' in window)){nodes.forEach(load);return;}
  observer=new IntersectionObserver(function(ents){ents.forEach(function(e){if(e.isIntersecting){observer.unobserve(e.target);load(e.target);}});},{rootMargin:'300px 200px'});
  nodes.forEach(function(n){observer.observe(n);});
}

function wire(host){
  host.querySelectorAll('[data-gl-view]').forEach(function(b){b.onclick=function(){UI.view=b.dataset.glView;UI.limit=PAGE;UI.cards=CARD_PAGE;render();};});
  var s=host.querySelector('[data-gl-sort]');if(s)s.onchange=function(){UI.sort=s.value;UI.limit=PAGE;UI.cards=CARD_PAGE;render();};
  var ib=host.querySelector('[data-gl-import]');if(ib)ib.onclick=function(){window.DCMGalleryImport.start();};
  var ms=host.querySelector('[data-gl-missing]');if(ms)ms.onclick=openMissing;
  var zb=host.querySelector('[data-gl-zip]');if(zb)zb.onclick=openZip;
  var m=host.querySelector('[data-gl-more]');if(m)m.onclick=function(){if(UI.view==='group')UI.cards+=CARD_PAGE;else UI.limit+=PAGE;render();};
  host.querySelectorAll('[data-gl-open]').forEach(function(b){b.onclick=function(e){if(e)e.preventDefault();if(typeof openDetail==='function')openDetail(b.dataset.glOpen);};});
  host.querySelectorAll('[data-gl-i]').forEach(function(b){b.onclick=function(){
    if(b.dataset.glAllbtn!=null){openAll(Number(b.dataset.glAllbtn));return;}
    var g=b.dataset.glG;openLb(Number(b.dataset.glI),g!=null?groups[Number(g)]:flat);
  };});
  host.querySelectorAll('.dcm-gl-n[data-gl-allbtn]').forEach(function(b){b.onclick=function(){openAll(Number(b.dataset.glAllbtn));};});
}

/* ---------- Lightbox dengan navigasi ---------- */
function lbEl(){
  var el=document.getElementById('dcmGalleryLb');
  if(el)return el;
  el=document.createElement('div');el.id='dcmGalleryLb';el.className='dcm-gl-lb hidden';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');
  el.innerHTML='<button type="button" class="dcm-gl-lb-x" data-lb="close" aria-label="'+esc(U('Close','Tutup'))+'">&times;</button>'
    +'<button type="button" class="dcm-gl-lb-nav prev" data-lb="prev" aria-label="'+esc(U('Previous','Sebelumnya'))+'">&#8249;</button>'
    +'<figure class="dcm-gl-lb-fig"><div class="dcm-gl-lb-img"></div><figcaption class="dcm-gl-lb-cap"></figcaption></figure>'
    +'<button type="button" class="dcm-gl-lb-nav next" data-lb="next" aria-label="'+esc(U('Next','Berikutnya'))+'">&#8250;</button>';
  el.addEventListener('click',function(e){
    var b=e.target.closest('[data-lb]');
    if(b){var k=b.dataset.lb;if(k==='close')closeLb();else if(k==='prev')step(-1);else if(k==='next')step(1);else if(k==='detail'){var id=b.dataset.id;closeLb();closeAll();if(typeof openDetail==='function')openDetail(id);}return;}
    if(e.target===el)closeLb();
  });
  /* swipe kiri/kanan di layar sentuh */
  var sx=null;
  el.addEventListener('touchstart',function(e){sx=e.touches[0].clientX;},{passive:true});
  el.addEventListener('touchend',function(e){if(sx==null)return;var dx=e.changedTouches[0].clientX-sx;sx=null;if(Math.abs(dx)>50)step(dx<0?1:-1);},{passive:true});
  document.body.appendChild(el);
  return el;
}
function onKey(e){
  var el=document.getElementById('dcmGalleryLb');if(!el||el.classList.contains('hidden'))return;
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeLb();}
  else if(e.key==='ArrowLeft')step(-1);
  else if(e.key==='ArrowRight')step(1);
}
function step(d){if(!lbList.length)return;openLb((lbIndex+d+lbList.length)%lbList.length,lbList);}
function closeLb(){var el=document.getElementById('dcmGalleryLb');if(el)el.classList.add('hidden');document.removeEventListener('keydown',onKey,true);lbIndex=-1;}
function openLb(i,list){
  if(list)lbList=list;
  var it=lbList[i];if(!it)return;lbIndex=i;
  var el=lbEl(),box=el.querySelector('.dcm-gl-lb-img'),cap=el.querySelector('.dcm-gl-lb-cap');
  el.classList.remove('hidden');
  document.removeEventListener('keydown',onKey,true);document.addEventListener('keydown',onKey,true);
  el.querySelectorAll('.dcm-gl-lb-nav').forEach(function(n){n.hidden=lbList.length<2;});
  box.innerHTML='<span class="dcm-gl-spin lg"></span>';
  var a=it.a,dt=fdate(a.tglMulai);
  cap.innerHTML='<div class="dcm-gl-lb-t">'+esc(a.namaKegiatan||'-')+'</div>'
    +'<div class="dcm-gl-lb-s">'+esc(dt)+(a.unitPemohon?' · '+esc(a.unitPemohon):'')+(it.d.name?' · '+esc(it.d.name):'')+' · '+(i+1)+'/'+lbList.length+'</div>'
    +'<div class="dcm-gl-lb-a"><button type="button" class="btn btn-sm btn-gold" data-lb="detail" data-id="'+esc(a.id)+'">'+U('Activity details','Detail kegiatan')+'</button>'
    +'<a class="btn btn-sm btn-outline dcm-gl-dl hidden" download="'+esc(it.d.name||'dokumentasi.jpg')+'">'+U('Download','Unduh')+'</a></div>';
  var p=typeof fetchDocImageDataUrl==='function'?fetchDocImageDataUrl(it.d.refId):Promise.resolve(null);
  p.then(function(url){
    if(lbIndex!==i||lbList[i]!==it)return;
    if(!url){box.innerHTML='<div class="dcm-gl-lb-err">'+esc(lastErr()||U('Photo could not be loaded.','Foto tidak dapat dimuat.'))+'</div>';return;}
    box.innerHTML='<img alt="'+esc(it.d.name||a.namaKegiatan||'dokumentasi')+'" src="'+esc(url)+'">';
    var dl=cap.querySelector('.dcm-gl-dl');if(dl){dl.href=url;dl.classList.remove('hidden');}
  });
}

/* ---------- Sheet: lihat semua foto satu kegiatan / daftar belum ada foto ---------- */
var sheetList=null,sheetAct=null,sheetOpen=false;
function allEl(){
  var el=document.getElementById('dcmGalleryAll');if(el)return el;
  el=document.createElement('div');el.id='dcmGalleryAll';el.className='dcm-gl-all-ov hidden';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');
  el.innerHTML='<div class="dcm-gl-all-box"><div class="dcm-gl-all-hd"><div class="dcm-gl-all-tt"></div><button type="button" class="dcm-gl-lb-x" data-all="close" aria-label="'+esc(U('Close','Tutup'))+'">&times;</button></div><div class="dcm-gl-all-bd"></div></div>';
  el.addEventListener('click',function(e){
    if(e.target===el||e.target.closest('[data-all="close"]')){closeAll();return;}
    var o=e.target.closest('[data-all-open]');if(o){var id=o.dataset.allOpen;closeAll();if(typeof openDetail==='function')openDetail(id);return;}
    var up=e.target.closest('[data-all-upload]');if(up){var aid=up.dataset.allUpload;closeAll();if(window.DCMGalleryImport)window.DCMGalleryImport.start({activityId:aid});return;}
    var cv=e.target.closest('[data-all-cover]');if(cv){e.stopPropagation();setCover(cv.dataset.allCover);return;}
    var b=e.target.closest('[data-gl-i]');if(b&&sheetList)openLb(Number(b.dataset.glI),sheetList);
  });
  el.addEventListener('keydown',function(e){var cv=e.target.closest&&e.target.closest('[data-all-cover]');if(cv&&(e.key==='Enter'||e.key===' ')){e.preventDefault();e.stopPropagation();setCover(cv.dataset.allCover);}});
  document.body.appendChild(el);return el;
}
function allKey(e){var el=document.getElementById('dcmGalleryAll');var lb=document.getElementById('dcmGalleryLb');if(e.key==='Escape'&&el&&!el.classList.contains('hidden')&&(!lb||lb.classList.contains('hidden'))){e.preventDefault();closeAll();}}
function closeAll(){var el=document.getElementById('dcmGalleryAll');if(el)el.classList.add('hidden');document.removeEventListener('keydown',allKey);sheetList=null;sheetAct=null;}
function showSheet(){var el=allEl();el.classList.remove('hidden');document.removeEventListener('keydown',allKey);document.addEventListener('keydown',allKey);var x=el.querySelector('[data-all="close"]');if(x)try{x.focus({preventScroll:true});}catch(_){}}
function openAll(g){
  var list=groups[g];if(!list||!list.length)return;
  drawAll(list[0].a,list);
}
function drawAll(a,list){
  sheetList=list;sheetAct=a;
  var el=allEl(),edit=canEdit();
  el.querySelector('.dcm-gl-all-tt').innerHTML='<div class="dcm-gl-all-t">'+esc(a.namaKegiatan||'-')+'</div><div class="dcm-gl-all-s">'+esc(fdate(a.tglMulai))+(a.unitPemohon?' · '+esc(a.unitPemohon):'')+' · '+nPhotos(list.length)+' · <button type="button" class="dcm-gl-all-link" data-all-open="'+esc(a.id)+'">'+U('Activity details','Detail kegiatan')+'</button>'
    +(edit?' · <button type="button" class="dcm-gl-all-link" data-all-upload="'+esc(a.id)+'">'+U('Add photos','Tambah foto')+'</button>':'')+'</div>'
    +(edit&&list.length>1?'<div class="dcm-gl-all-hint">'+U('Tip: ★ sets the cover photo shown first on the card.','Tip: ★ menjadikan foto sebagai sampul yang tampil pertama di kartu.')+'</div>':'');
  var bd=el.querySelector('.dcm-gl-all-bd');
  sheetOpen=true;
  bd.innerHTML='<div class="dcm-gl-grid all sheet">'+list.map(function(it,k){
    var cover=k===0?'<span class="dcm-gl-cover on" title="'+esc(U('Cover photo','Foto sampul'))+'">★ '+U('Cover','Sampul')+'</span>':(edit?'<span role="button" tabindex="0" class="dcm-gl-cover" data-all-cover="'+esc(it.d.refId)+'" title="'+esc(U('Set as cover photo','Jadikan foto sampul'))+'" aria-label="'+esc(U('Set as cover photo','Jadikan foto sampul'))+'">★</span>':'');
    var h=thumb(it,k,null);return h.slice(0,h.lastIndexOf('</button>'))+cover+'</button>';
  }).join('')+'</div>';
  sheetOpen=false;
  showSheet();
  bd.querySelectorAll('[data-gl-ref]').forEach(load);
}
async function setCover(refId){
  if(!sheetAct||!window.DCMGalleryImport||!window.DCMGalleryImport.setCover)return;
  var id=sheetAct.id;
  var ok=await window.DCMGalleryImport.setCover(id,refId);
  if(!ok)return;
  var a=(typeof state!=='undefined'?state.agendas:[]).find(function(x){return x.id===id;})||sheetAct;
  render();
  drawAll(a,docs(a).map(function(d){return {a:a,d:d};}));
}
function openMissing(){
  var list=missing(),el=allEl(),edit=canEdit();
  sheetList=null;sheetAct=null;
  el.querySelector('.dcm-gl-all-tt').innerHTML='<div class="dcm-gl-all-t">'+U('Activities without photo documentation','Kegiatan belum ada dokumentasi foto')+'</div><div class="dcm-gl-all-s">'+list.length+' '+U('past activities (cancelled excluded) · follows the active search & filters','kegiatan yang sudah berlangsung (kecuali batal) · mengikuti pencarian & filter aktif')+'</div>';
  var bd=el.querySelector('.dcm-gl-all-bd');
  if(!list.length){bd.innerHTML='<p class="dcm-gl-empty">'+U('All past activities already have photos.','Semua kegiatan yang sudah berlangsung sudah punya foto.')+'</p>';showSheet();return;}
  var lastM=null,h='<div class="dcm-gl-miss-list">';
  list.forEach(function(a){
    var mk=monthKey(a.tglMulai);if(mk!==lastM){h+='<div class="dcm-gl-miss-m">'+esc(monthLabel(mk))+'</div>';lastM=mk;}
    h+='<div class="dcm-gl-miss-row"><div class="dcm-gl-miss-d">'+esc(fdate(a.tglMulai))+'</div>'
      +'<div class="dcm-gl-miss-i"><div class="dcm-gl-miss-t">'+esc(a.namaKegiatan||'-')+'</div><div class="dcm-gl-miss-s">'+esc([a.unitPemohon,a.kategori,a.picTimCM&&('PIC: '+a.picTimCM)].filter(Boolean).join(' · '))+'</div></div>'
      +'<div class="dcm-gl-miss-a"><button type="button" class="btn btn-outline btn-sm" data-all-open="'+esc(a.id)+'">'+U('Details','Detail')+'</button>'
      +(edit?'<button type="button" class="btn btn-gold btn-sm" data-all-upload="'+esc(a.id)+'">+ '+U('Photos','Foto')+'</button>':'')+'</div></div>';
  });
  bd.innerHTML=h+'</div>';
  showSheet();
}

/* ---------- Unduh foto (ZIP) + daftar kegiatan (CSV) ---------- */
var zipBusy=false;
function slug(s,n){return String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9 _-]+/g,' ').replace(/\s+/g,' ').trim().slice(0,n||60).trim().replace(/ /g,'_')||'x';}
function csvCell(v){v=String(v==null?'':v).replace(/\r?\n/g,' ');return /[",;]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;}
function unitType(a){try{return typeof getUnitType==='function'?(getUnitType(a.unitPemohon)||''):'';}catch(e){return '';}}
function openZip(){
  if(zipBusy){if(typeof toast==='function')toast(U('A ZIP is still being prepared…','ZIP masih disiapkan…'),'info');return;}
  var acts=collect(),total=acts.reduce(function(n,x){return n+x.d.length;},0),light=acts.reduce(function(n,x){return n+Math.min(3,x.d.length);},0);
  var el=allEl();sheetList=null;sheetAct=null;
  el.querySelector('.dcm-gl-all-tt').innerHTML='<div class="dcm-gl-all-t">'+U('Download photos (ZIP)','Unduh foto (ZIP)')+'</div><div class="dcm-gl-all-s">'+acts.length+' '+U('activities · follows the active search & filters','kegiatan · mengikuti pencarian & filter aktif')+'</div>';
  el.querySelector('.dcm-gl-all-bd').innerHTML='<div class="dcm-gl-zip-opts">'
    +'<button type="button" class="dcm-gl-zip-opt" data-zip-mode="3"><b>'+U('Up to 3 per activity','Maks. 3 per kegiatan')+'</b><span>'+light+' '+U('photos · cover photo first · lighter, enough to pick representatives','foto · foto sampul diutamakan · lebih ringan, cukup untuk memilih perwakilan')+'</span></button>'
    +'<button type="button" class="dcm-gl-zip-opt" data-zip-mode="all"><b>'+U('All photos','Semua foto')+'</b><span>'+total+' '+U('photos','foto')+'</span></button>'
    +'</div><p class="dcm-gl-zip-note">'+U('The ZIP contains one folder per activity and daftar-kegiatan.csv (date, unit, unit type, category, program, activity, file).','ZIP berisi satu folder per kegiatan dan daftar-kegiatan.csv (tanggal, unit, jenis unit, kategori, program, kegiatan, file).')+'</p>';
  el.querySelectorAll('[data-zip-mode]').forEach(function(b){b.onclick=function(){closeAll();buildZip(b.dataset.zipMode==='all'?0:3);};});
  showSheet();
}
async function buildZip(max){
  if(typeof JSZip!=='function'){if(typeof toast==='function')toast(U('ZIP library is not ready. Reload the page.','Library ZIP belum siap. Muat ulang halaman.'),'error');return;}
  var acts=collect();if(!acts.length)return;
  zipBusy=true;
  var zip=new JSZip(),rowsCsv=[['no','tanggal_mulai','tanggal_selesai','unit','jenis_unit','kategori','program','kegiatan','status','pic','foto_ke','sampul','file'].join(',')];
  var jobs=[],used={};
  acts.forEach(function(x,ai){
    var a=x.a,folder=slug((a.tglMulai||'0000-00-00')+'_'+(a.unitPemohon||'-')+'_'+(a.namaKegiatan||'-'),90);
    if(used[folder])folder+='_'+(ai+1);used[folder]=1;
    x.d.slice(0,max||x.d.length).forEach(function(d,k){
      var file=folder+'/'+String(k+1).padStart(2,'0')+'_'+slug(String(d.name||'foto').replace(/\.[^.]+$/,''),40)+'.jpg';
      jobs.push({a:a,d:d,k:k,file:file});
    });
  });
  var done=0,fail=0,btn=document.querySelector('[data-gl-zip]');
  function prog(){if(btn)btn.textContent=Math.round(done/jobs.length*100)+'%';}
  prog();
  var idx=0;
  async function worker(){
    while(idx<jobs.length){
      var j=jobs[idx++],url=null;
      try{url=await fetchDocImageDataUrl(j.d.refId);}catch(e){url=null;}
      if(url&&url.indexOf('base64,')>0){zip.file(j.file,url.slice(url.indexOf('base64,')+7),{base64:true});j.ok=true;}else fail++;
      done++;prog();
    }
  }
  try{
    await Promise.all([worker(),worker(),worker(),worker()]);
    jobs.forEach(function(j,i){var a=j.a;rowsCsv.push([i+1,a.tglMulai,a.tglSelesai||a.tglMulai,a.unitPemohon,unitType(a),a.kategori,a.programTerkait,a.namaKegiatan,a.statusNorm||a.status,a.picTimCM,j.k+1,j.k===0?'ya':'',j.ok?j.file:'(gagal dimuat)'].map(csvCell).join(','));});
    zip.file('daftar-kegiatan.csv','\ufeff'+rowsCsv.join('\r\n'));
    var blob=await zip.generateAsync({type:'blob'});
    var d=new Date(),name='Foto-Dokumentasi-CM_'+d.getFullYear()+String(d.getMonth()+1).padStart(2,'0')+String(d.getDate()).padStart(2,'0')+'.zip';
    var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();
    setTimeout(function(){URL.revokeObjectURL(a.href);a.remove();},4000);
    if(typeof toast==='function')toast(U((jobs.length-fail)+' photos downloaded.',(jobs.length-fail)+' foto diunduh.')+(fail?' '+U(fail+' could not be loaded.',fail+' gagal dimuat.'):''),fail?'info':'success');
  }catch(e){
    console.error('ZIP gagal',e);if(typeof toast==='function')toast(U('ZIP failed: ','ZIP gagal: ')+(e&&e.message||e),'error');
  }finally{
    zipBusy=false;if(btn)btn.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>ZIP';
  }
}

window.DCMGallery={render:render,close:closeLb,openMissing:openMissing,_state:UI,_missing:missing,_v:90,_buildZip:buildZip};
function boot(){try{if(typeof state!=='undefined'&&state.activeTab==='gallery')render();}catch(e){}}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
