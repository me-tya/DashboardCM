/* Dashboard CM — Galeri Dokumentasi (DCM-86, 2026-12-11)
   Menghimpun seluruh foto dokumentasi dari semua Activity ke satu tab Galeri
   (sub-tab Aktivitas, di antara Matrix dan Referensi IKU).
   - Sumber data: state.agendas -> field "dokumentasi" (JSON [{refId,name,mime}]),
     memakai getFiltered() sehingga Search & Filter Aktivitas ikut berlaku.
   - Gambar dimuat lazy lewat fetchDocImageDataUrl (cache yang sama dengan Detail).
   - Read-only: tidak mengubah record apa pun. */
(function(){
'use strict';
if(window.DCMGallery)return;

var UI={view:'group',sort:'desc',limit:60,cards:18};
var PAGE=60,CARD_PAGE=18,PER_CARD=3;
var flat=[];          // daftar foto mode Semua foto (urutan lightbox)
var groups=[];        // daftar foto per kartu (mode Per kegiatan)
var lbList=[];        // daftar foto yang sedang dinavigasi di lightbox
var observer=null;
var lbIndex=-1;

function U(en,id){return typeof uiText==='function'?uiText(en,id):id;}
function esc(s){return typeof escapeHtml==='function'?escapeHtml(s):String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function lastErr(){try{return typeof _docImageLastError!=='undefined'?_docImageLastError:'';}catch(e){return '';}}
function fdate(d){try{return typeof fmtDate==='function'?fmtDate(d,'DD MMM YYYY'):(d||'-');}catch(e){return d||'-';}}
function isImage(d){var m=String(d.mime||'').toLowerCase();return !m||m.indexOf('image/')===0;}
function docs(a){try{return (typeof parseDokumentasi==='function'?parseDokumentasi(a.dokumentasi):[]).filter(isImage);}catch(e){return [];}}
function source(){try{return typeof getFiltered==='function'?getFiltered():(typeof state!=='undefined'&&state.agendas)||[];}catch(e){return [];}}

function collect(){
  var acts=source().map(function(a){return {a:a,d:docs(a)};}).filter(function(x){return x.d.length;});
  acts.sort(function(x,y){var dx=String(x.a.tglMulai||''),dy=String(y.a.tglMulai||'');return UI.sort==='asc'?dx.localeCompare(dy):dy.localeCompare(dx);});
  return acts;
}

function thumb(item,i,g){
  return '<button type="button" class="dcm-gl-ph" data-gl-i="'+i+'"'+(g!=null?' data-gl-g="'+g+'"':'')+' data-gl-ref="'+esc(item.d.refId)+'" title="'+esc(item.d.name||item.a.namaKegiatan||'')+'" aria-label="'+esc(U('Open photo','Buka foto')+' '+(item.d.name||''))+'">'
    +'<span class="dcm-gl-spin"></span>'
    +(UI.view==='all'?'<span class="dcm-gl-cap"><span>'+esc(item.a.namaKegiatan||'')+'</span></span>':'')
    +'</button>';
}

function render(){
  var host=document.getElementById('tab-gallery');if(!host)return;
  var acts=collect();
  var totalPhotos=acts.reduce(function(n,x){return n+x.d.length;},0);
  var srcCount=source().length;
  flat=[];groups=[];
  var html='<div class="dcm-gl-bar">'
    +'<div class="dcm-gl-stats">'
      +'<span class="dcm-gl-stat"><b>'+totalPhotos+'</b> '+U('photos','foto')+'</span>'
      +'<span class="dcm-gl-stat"><b>'+acts.length+'</b> '+U('activities with photos','kegiatan berfoto')+'</span>'
      +'<span class="dcm-gl-stat muted"><b>'+Math.max(0,srcCount-acts.length)+'</b> '+U('without photos','tanpa foto')+'</span>'
    +'</div>'
    +'<div class="dcm-gl-ctrl">'
      +'<div class="dcm-gl-seg" role="group" aria-label="'+esc(U('Gallery view','Tampilan galeri'))+'">'
        +'<button type="button" data-gl-view="group" class="'+(UI.view==='group'?'on':'')+'">'+U('By activity','Per kegiatan')+'</button>'
        +'<button type="button" data-gl-view="all" class="'+(UI.view==='all'?'on':'')+'">'+U('All photos','Semua foto')+'</button>'
      +'</div>'
      +(window.DCMGalleryImport&&window.DCMGalleryImport.canEdit()?'<button type="button" class="btn btn-gold btn-sm dcm-gl-impbtn" data-gl-import title="'+esc(U('Upload many photos at once; they are matched to activities by the date taken','Unggah banyak foto sekaligus; dicocokkan ke kegiatan berdasarkan tanggal pengambilan'))+'">+ '+U('Import photos','Impor foto')+'</button>':'')
      +'<select class="dcm-gl-sort" data-gl-sort aria-label="'+esc(U('Sort','Urutkan'))+'">'
        +'<option value="desc"'+(UI.sort==='desc'?' selected':'')+'>'+U('Newest first','Terbaru dulu')+'</option>'
        +'<option value="asc"'+(UI.sort==='asc'?' selected':'')+'>'+U('Oldest first','Terlama dulu')+'</option>'
      +'</select>'
    +'</div></div>';

  if(!acts.length){
    var msg=typeof emptyState==='function'?emptyState(U('No photo documentation yet','Belum ada dokumentasi foto'),U('Upload photos in the Documentation section of an activity, or adjust search and filters.','Unggah foto pada bagian Dokumentasi di form kegiatan, atau sesuaikan pencarian dan filter.')):'<p class="dcm-gl-empty">'+U('No photo documentation yet','Belum ada dokumentasi foto')+'</p>';
    host.innerHTML=html+msg;wire(host);return;
  }

  var shown=0,body='',more=0;
  if(UI.view==='group'){
    body='<div class="dcm-gl-groups">';
    for(var g=0;g<acts.length&&g<UI.cards;g++){
      var x=acts[g],a=x.a,cs=typeof getCategoryStyle==='function'?getCategoryStyle(a.kategori):null;
      var dt=fdate(a.tglMulai)+(a.tglSelesai&&a.tglSelesai!==a.tglMulai?' – '+fdate(a.tglSelesai):'');
      var list=x.d.map(function(d){return {a:a,d:d};});groups.push(list);
      var many=list.length>PER_CARD;
      body+='<section class="dcm-gl-card">'
        +'<header class="dcm-gl-head">'
          +'<div class="dcm-gl-meta"><span class="dcm-gl-date">'+esc(dt)+'</span>'
          +(a.unitPemohon?'<span class="dcm-gl-tag">'+esc(a.unitPemohon)+'</span>':'')
          +(a.kategori?'<span class="dcm-gl-tag cat"'+(cs&&cs.bg?' style="background:'+esc(cs.bg)+';color:'+esc(cs.fg||'#1B3763')+'"':'')+'>'+esc(a.kategori)+'</span>':'')
          +'</div>'
          +'<button type="button" class="dcm-gl-title" data-gl-open="'+esc(a.id)+'" title="'+esc((a.namaKegiatan||'')+' — '+U('open activity details','buka detail kegiatan'))+'">'+esc(a.namaKegiatan||'-')+'</button>'
        +'</header>'
        +'<div class="dcm-gl-strip-wrap'+(many?' many':'')+'">'
          +(many?'<button type="button" class="dcm-gl-arr prev" data-gl-arr="-1" aria-label="'+esc(U('Previous photos','Foto sebelumnya'))+'" disabled>&#8249;</button>':'')
          +'<div class="dcm-gl-strip">';
      for(var k=0;k<list.length;k++){body+=thumb(list[k],k,g);shown++;}
      body+='</div>'
          +(many?'<button type="button" class="dcm-gl-arr next" data-gl-arr="1" aria-label="'+esc(U('Next photos','Foto berikutnya'))+'">&#8250;</button>':'')
        +'</div>'
        +'<footer class="dcm-gl-foot"><span class="dcm-gl-n">'+list.length+' '+(list.length===1?U('photo','foto'):U('photos','foto'))+(many?' · '+U('swipe for more','geser untuk lainnya'):'')+'</span>'
          +'<button type="button" class="dcm-gl-all" data-gl-all="'+g+'">'+U('View all','Lihat semua')+' ('+list.length+')</button></footer>'
        +'</section>';
    }
    body+='</div>';
    more=acts.length-Math.min(acts.length,UI.cards);
    if(more>0)body+='<div class="dcm-gl-more"><button type="button" class="btn btn-outline btn-sm" data-gl-more>'+U('Show more activities','Tampilkan kegiatan lainnya')+' ('+more+')</button></div>';
  }else{
    body='<div class="dcm-gl-grid all">';
    outer:for(var i=0;i<acts.length;i++){for(var j=0;j<acts[i].d.length;j++){if(shown>=UI.limit)break outer;flat.push({a:acts[i].a,d:acts[i].d[j]});body+=thumb(flat[flat.length-1],flat.length-1);shown++;}}
    body+='</div>';
    if(shown<totalPhotos)body+='<div class="dcm-gl-more"><button type="button" class="btn btn-outline btn-sm" data-gl-more>'+U('Show more','Tampilkan lebih banyak')+' ('+(totalPhotos-shown)+')</button></div>';
  }
  host.innerHTML=html+body;
  wire(host);
  hydrate(host);
}

function setThumb(node,url){
  node.classList.remove('err');
  var sp=node.querySelector('.dcm-gl-spin');if(sp)sp.remove();
  if(!node.querySelector('img')){var img=document.createElement('img');img.loading='lazy';img.alt=node.title||'dokumentasi';img.src=url;node.insertBefore(img,node.firstChild);}
}
function setErr(node){
  node.classList.add('err');
  var sp=node.querySelector('.dcm-gl-spin');if(sp)sp.outerHTML='<span class="dcm-gl-x" title="'+esc(lastErr()||'')+'">!</span>';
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
  observer=new IntersectionObserver(function(ents){ents.forEach(function(e){if(e.isIntersecting){observer.unobserve(e.target);load(e.target);}});},{rootMargin:'300px 400px'});
  nodes.forEach(function(n){observer.observe(n);});
}

function wire(host){
  host.querySelectorAll('[data-gl-view]').forEach(function(b){b.onclick=function(){UI.view=b.dataset.glView;UI.limit=PAGE;UI.cards=CARD_PAGE;render();};});
  var s=host.querySelector('[data-gl-sort]');if(s)s.onchange=function(){UI.sort=s.value;UI.limit=PAGE;UI.cards=CARD_PAGE;render();};
  var ib=host.querySelector('[data-gl-import]');if(ib)ib.onclick=function(){window.DCMGalleryImport.start();};
  var m=host.querySelector('[data-gl-more]');if(m)m.onclick=function(){if(UI.view==='group')UI.cards+=CARD_PAGE;else UI.limit+=PAGE;render();};
  host.querySelectorAll('[data-gl-all]').forEach(function(b){b.onclick=function(){openAll(Number(b.dataset.glAll));};});
  host.querySelectorAll('.dcm-gl-strip-wrap.many').forEach(function(w){
    var st=w.querySelector('.dcm-gl-strip'),pv=w.querySelector('[data-gl-arr="-1"]'),nx=w.querySelector('[data-gl-arr="1"]');
    function upd(){if(pv)pv.disabled=st.scrollLeft<=2;if(nx)nx.disabled=st.scrollLeft+st.clientWidth>=st.scrollWidth-2;}
    st.addEventListener('scroll',upd,{passive:true});
    [pv,nx].forEach(function(btn){if(btn)btn.onclick=function(){st.scrollBy({left:Number(btn.dataset.glArr)*st.clientWidth,behavior:'smooth'});};});
    upd();
  });
  host.querySelectorAll('[data-gl-open]').forEach(function(b){b.onclick=function(){if(typeof openDetail==='function')openDetail(b.dataset.glOpen);};});
  host.querySelectorAll('[data-gl-i]').forEach(function(b){b.onclick=function(){var g=b.dataset.glG;openLb(Number(b.dataset.glI),g!=null?groups[Number(g)]:flat);};});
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
    if(b){var k=b.dataset.lb;if(k==='close')closeLb();else if(k==='prev')step(-1);else if(k==='next')step(1);else if(k==='detail'){var id=b.dataset.id;closeLb();if(typeof openDetail==='function')openDetail(id);}return;}
    if(e.target===el)closeLb();
  });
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
    if(lbIndex!==i)return;
    if(!url){box.innerHTML='<div class="dcm-gl-lb-err">'+esc(lastErr()||U('Photo could not be loaded.','Foto tidak dapat dimuat.'))+'</div>';return;}
    box.innerHTML='<img alt="'+esc(it.d.name||a.namaKegiatan||'dokumentasi')+'" src="'+esc(url)+'">';
    var dl=cap.querySelector('.dcm-gl-dl');if(dl){dl.href=url;dl.classList.remove('hidden');}
  });
}

/* ---------- Lihat semua foto satu kegiatan ---------- */
function allEl(){
  var el=document.getElementById('dcmGalleryAll');if(el)return el;
  el=document.createElement('div');el.id='dcmGalleryAll';el.className='dcm-gl-all-ov hidden';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');
  el.innerHTML='<div class="dcm-gl-all-box"><div class="dcm-gl-all-hd"><div class="dcm-gl-all-tt"></div><button type="button" class="dcm-gl-lb-x" data-all="close" aria-label="'+esc(U('Close','Tutup'))+'">&times;</button></div><div class="dcm-gl-all-bd"></div></div>';
  el.addEventListener('click',function(e){
    if(e.target===el||e.target.closest('[data-all="close"]')){closeAll();return;}
    var o=e.target.closest('[data-all-open]');if(o){var id=o.dataset.allOpen;closeAll();if(typeof openDetail==='function')openDetail(id);return;}
    var b=e.target.closest('[data-gl-i]');if(b)openLb(Number(b.dataset.glI),groups[Number(b.dataset.glG)]);
  });
  document.body.appendChild(el);return el;
}
function allKey(e){var el=document.getElementById('dcmGalleryAll');var lb=document.getElementById('dcmGalleryLb');if(e.key==='Escape'&&el&&!el.classList.contains('hidden')&&(!lb||lb.classList.contains('hidden'))){e.preventDefault();closeAll();}}
function closeAll(){var el=document.getElementById('dcmGalleryAll');if(el)el.classList.add('hidden');document.removeEventListener('keydown',allKey);}
function openAll(g){
  var list=groups[g];if(!list||!list.length)return;
  var a=list[0].a,el=allEl();
  el.querySelector('.dcm-gl-all-tt').innerHTML='<div class="dcm-gl-all-t">'+esc(a.namaKegiatan||'-')+'</div><div class="dcm-gl-all-s">'+esc(fdate(a.tglMulai))+(a.unitPemohon?' · '+esc(a.unitPemohon):'')+' · '+list.length+' '+U('photos','foto')+' · <button type="button" class="dcm-gl-all-link" data-all-open="'+esc(a.id)+'">'+U('Activity details','Detail kegiatan')+'</button></div>';
  var bd=el.querySelector('.dcm-gl-all-bd');
  bd.innerHTML='<div class="dcm-gl-grid all">'+list.map(function(it,k){return thumb(it,k,g);}).join('')+'</div>';
  el.classList.remove('hidden');
  document.removeEventListener('keydown',allKey);document.addEventListener('keydown',allKey);
  bd.querySelectorAll('[data-gl-ref]').forEach(load);
}

window.DCMGallery={render:render,close:closeLb,_state:UI};
function boot(){try{if(typeof state!=='undefined'&&state.activeTab==='gallery')render();}catch(e){}}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
