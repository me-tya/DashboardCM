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

var UI={view:'group',sort:'desc',limit:60};
var PAGE=60;
var flat=[];          // daftar foto yang sedang tampil (urutan lightbox)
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

function thumb(item,i){
  return '<button type="button" class="dcm-gl-ph" data-gl-i="'+i+'" data-gl-ref="'+esc(item.d.refId)+'" title="'+esc(item.d.name||item.a.namaKegiatan||'')+'" aria-label="'+esc(U('Open photo','Buka foto')+' '+(item.d.name||''))+'">'
    +'<span class="dcm-gl-spin"></span>'
    +(UI.view==='all'?'<span class="dcm-gl-cap"><span>'+esc(item.a.namaKegiatan||'')+'</span></span>':'')
    +'</button>';
}

function render(){
  var host=document.getElementById('tab-gallery');if(!host)return;
  var acts=collect();
  var totalPhotos=acts.reduce(function(n,x){return n+x.d.length;},0);
  var srcCount=source().length;
  flat=[];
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
      +'<select class="dcm-gl-sort" data-gl-sort aria-label="'+esc(U('Sort','Urutkan'))+'">'
        +'<option value="desc"'+(UI.sort==='desc'?' selected':'')+'>'+U('Newest first','Terbaru dulu')+'</option>'
        +'<option value="asc"'+(UI.sort==='asc'?' selected':'')+'>'+U('Oldest first','Terlama dulu')+'</option>'
      +'</select>'
    +'</div></div>';

  if(!acts.length){
    var msg=typeof emptyState==='function'?emptyState(U('No photo documentation yet','Belum ada dokumentasi foto'),U('Upload photos in the Documentation section of an activity, or adjust search and filters.','Unggah foto pada bagian Dokumentasi di form kegiatan, atau sesuaikan pencarian dan filter.')):'<p class="dcm-gl-empty">'+U('No photo documentation yet','Belum ada dokumentasi foto')+'</p>';
    host.innerHTML=html+msg;wire(host);return;
  }

  var shown=0,body='';
  if(UI.view==='group'){
    body='<div class="dcm-gl-groups">';
    for(var g=0;g<acts.length&&shown<UI.limit;g++){
      var x=acts[g],a=x.a,cs=typeof getCategoryStyle==='function'?getCategoryStyle(a.kategori):null;
      var dt=fdate(a.tglMulai)+(a.tglSelesai&&a.tglSelesai!==a.tglMulai?' – '+fdate(a.tglSelesai):'');
      body+='<section class="dcm-gl-card">'
        +'<header class="dcm-gl-head">'
          +'<div class="dcm-gl-meta"><span class="dcm-gl-date">'+esc(dt)+'</span>'
          +(a.unitPemohon?'<span class="dcm-gl-tag">'+esc(a.unitPemohon)+'</span>':'')
          +(a.kategori?'<span class="dcm-gl-tag cat"'+(cs&&cs.bg?' style="background:'+esc(cs.bg)+';color:'+esc(cs.fg||'#1B3763')+'"':'')+'>'+esc(a.kategori)+'</span>':'')
          +'<span class="dcm-gl-n">'+x.d.length+' '+U('photos','foto')+'</span></div>'
          +'<button type="button" class="dcm-gl-title" data-gl-open="'+esc(a.id)+'" title="'+esc(U('Open activity details','Buka detail kegiatan'))+'">'+esc(a.namaKegiatan||'-')+'</button>'
        +'</header><div class="dcm-gl-grid">';
      for(var k=0;k<x.d.length;k++){flat.push({a:a,d:x.d[k]});body+=thumb(flat[flat.length-1],flat.length-1);shown++;}
      body+='</div></section>';
    }
    body+='</div>';
  }else{
    body='<div class="dcm-gl-grid all">';
    outer:for(var i=0;i<acts.length;i++){for(var j=0;j<acts[i].d.length;j++){if(shown>=UI.limit)break outer;flat.push({a:acts[i].a,d:acts[i].d[j]});body+=thumb(flat[flat.length-1],flat.length-1);shown++;}}
    body+='</div>';
  }
  if(shown<totalPhotos)body+='<div class="dcm-gl-more"><button type="button" class="btn btn-outline btn-sm" data-gl-more>'+U('Show more','Tampilkan lebih banyak')+' ('+(totalPhotos-shown)+')</button></div>';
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
  observer=new IntersectionObserver(function(ents){ents.forEach(function(e){if(e.isIntersecting){observer.unobserve(e.target);load(e.target);}});},{rootMargin:'300px 0px'});
  nodes.forEach(function(n){observer.observe(n);});
}

function wire(host){
  host.querySelectorAll('[data-gl-view]').forEach(function(b){b.onclick=function(){UI.view=b.dataset.glView;UI.limit=PAGE;render();};});
  var s=host.querySelector('[data-gl-sort]');if(s)s.onchange=function(){UI.sort=s.value;UI.limit=PAGE;render();};
  var m=host.querySelector('[data-gl-more]');if(m)m.onclick=function(){UI.limit+=PAGE;render();};
  host.querySelectorAll('[data-gl-open]').forEach(function(b){b.onclick=function(){if(typeof openDetail==='function')openDetail(b.dataset.glOpen);};});
  host.querySelectorAll('[data-gl-i]').forEach(function(b){b.onclick=function(){openLb(Number(b.dataset.glI));};});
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
  if(e.key==='Escape'){e.preventDefault();closeLb();}
  else if(e.key==='ArrowLeft')step(-1);
  else if(e.key==='ArrowRight')step(1);
}
function step(d){if(!flat.length)return;openLb((lbIndex+d+flat.length)%flat.length);}
function closeLb(){var el=document.getElementById('dcmGalleryLb');if(el)el.classList.add('hidden');document.removeEventListener('keydown',onKey,true);lbIndex=-1;}
function openLb(i){
  var it=flat[i];if(!it)return;lbIndex=i;
  var el=lbEl(),box=el.querySelector('.dcm-gl-lb-img'),cap=el.querySelector('.dcm-gl-lb-cap');
  el.classList.remove('hidden');
  document.removeEventListener('keydown',onKey,true);document.addEventListener('keydown',onKey,true);
  el.querySelectorAll('.dcm-gl-lb-nav').forEach(function(n){n.hidden=flat.length<2;});
  box.innerHTML='<span class="dcm-gl-spin lg"></span>';
  var a=it.a,dt=fdate(a.tglMulai);
  cap.innerHTML='<div class="dcm-gl-lb-t">'+esc(a.namaKegiatan||'-')+'</div>'
    +'<div class="dcm-gl-lb-s">'+esc(dt)+(a.unitPemohon?' · '+esc(a.unitPemohon):'')+(it.d.name?' · '+esc(it.d.name):'')+' · '+(i+1)+'/'+flat.length+'</div>'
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

window.DCMGallery={render:render,close:closeLb,_state:UI};
function boot(){try{if(typeof state!=='undefined'&&state.activeTab==='gallery')render();}catch(e){}}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
