const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const js=fs.readFileSync('dcm-gallery-import.js','utf8'),html=fs.readFileSync('index.html','utf8'),gal=fs.readFileSync('dcm-gallery.js','utf8');
const ctx={window:{},document:{},URL:{},FileReader:function(){},console};ctx.window=ctx;vm.createContext(ctx);vm.runInContext(js,ctx);
const I=ctx.DCMGalleryImport;
assert.equal(I._dateFromName('WhatsApp Image 2026-09-28 at 14.13.58.jpeg'),'2026-09-28');
assert.equal(I._dateFromName('IMG_20260928_141358.jpg'),'2026-09-28');
assert.equal(I._dateFromName('IMG-20260928-WA0003.jpg'),'2026-09-28');
assert.equal(I._dateFromName('PXL_20261131_0101.jpg'),'','Invalid calendar date rejected');
assert.equal(I._dateFromName('random.jpg'),'');
// minimal JPEG with EXIF DateTimeOriginal
function jpeg(dt){const t=Buffer.alloc(8+2+12+4+2+12+4+20);t.write('II',0);t.writeUInt16LE(42,2);t.writeUInt32LE(8,4);
 t.writeUInt16LE(1,8);t.writeUInt16LE(0x8769,10);t.writeUInt16LE(4,12);t.writeUInt32LE(1,14);t.writeUInt32LE(26,18);t.writeUInt32LE(0,22);
 t.writeUInt16LE(1,26);t.writeUInt16LE(0x9003,28);t.writeUInt16LE(2,30);t.writeUInt32LE(20,32);t.writeUInt32LE(44,36);t.writeUInt32LE(0,40);t.write(dt+'\0',44,'latin1');
 const app=Buffer.concat([Buffer.from('Exif\0\0','latin1'),t]);const h=Buffer.alloc(4);h.writeUInt16BE(0xFFE1,0);h.writeUInt16BE(app.length+2,2);
 return Buffer.concat([Buffer.from([0xFF,0xD8]),h,app,Buffer.from([0xFF,0xDA,0,2])]);}
const b=jpeg('2026:09:15 10:22:11');assert.equal(I._parseExif(new DataView(b.buffer,b.byteOffset,b.byteLength)),'2026-09-15');
assert(js.includes('uploadDocToFirestore(r.file,id)')&&js.includes('persist()')&&js.includes("'documentation_added'"),'Same upload, persist and audit path as the Activity form');
assert(js.includes('cmCanMutate()'),'Only roles that can edit');
assert(gal.includes('data-gl-import')&&gal.includes('DCMGalleryImport.canEdit()'),'Button only shown to editors');
assert(html.indexOf('dcm-gallery-import.js?v=261211-88')>-1&&html.indexOf('dcm-gallery-import.js')<html.indexOf('dcm-gallery.js?v='),'Import script loads before gallery');
console.log('PASS: bulk photo import — EXIF/filename dates, matching hooks, editor-only, same save path.');
