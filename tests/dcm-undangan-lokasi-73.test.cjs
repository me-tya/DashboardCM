const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8');
const s=html.indexOf('const CM_UND_MAP_KEY='),e=html.indexOf('function cmUndOpenImport(',s);
assert(s>=0&&e>s,'undangan parser block must exist');
const ctx={localStorage:{getItem:()=>null},uiText:(en,id)=>id,console,dayjs:s=>({isValid:()=>!isNaN(Date.parse(s)),format:()=>s})};
vm.createContext(ctx);vm.runInContext(html.slice(s,e)+';this.P=cmUndParse;this.M=cmUndMapping;',ctx);
const loc=t=>ctx.P(t,ctx.M(),'u.pdf').tempat?.value;
const addr='Mercure Jakarta Cikini Jl. Cikini Raya No.66, RT.14/RW.5, Cikini, Kec. Menteng, Jakarta';
// sentence on the next line
assert.equal(loc(`Hari/tanggal : Rabu, 2 Desember 2026\nWaktu : 09.00 - 16.00 WIB\nTempat : Mercure Jakarta Cikini\nJl. Cikini Raya No.66, RT.14/RW.5, Cikini, Kec. Menteng, Jakarta\nSegala biaya yang timbul sebagai akibat penyelenggaraan kegiatan ini dibebankan pada\nDIPA BaTii.`),addr);
// sentence glued on the same line (PDF extraction)
assert.equal(loc(`Tempat : ${addr} Segala biaya yang timbul sebagai akibat penyelenggaraan kegiatan ini dibebankan pada`),addr);
// normal location untouched
assert.equal(loc('Tempat : Ruang Rapat Blaise Pascal, Lantai 5 Gedung JB Sumarlin\n\nDemikian disampaikan.'),'Ruang Rapat Blaise Pascal, Lantai 5 Gedung JB Sumarlin');
console.log('dcm-undangan-lokasi-73: ok');
