import sharp from 'sharp';
import {readFile, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const assets=fileURLToPath(new URL('./assets/',import.meta.url));
const logo=(await readFile(assets+'larcher-small.png')).toString('base64');
const W=1024,H=1500;
const text=(x,y,value,size=24,weight=400,fill='#191919',anchor='start')=>`<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${value}</text>`;
const rect=(x,y,w,h,fill='#fff',stroke='none',r=18)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`;
for(const side of ['Derecho','Izquierdo','Ambos']){
 const selected=side==='Ambos'?'AMBOS LADOS':`LADO ${side.toUpperCase()}`;
 const step=(n,y,title,lines)=>rect(42,y,940,118,'#fff','#dedede')+`<circle cx="85" cy="${y+39}" r="22" fill="#ffdf4f"/>`+text(85,y+47,String(n),23,700,'#191919','middle')+text(126,y+39,title,25,700)+lines.map((s,i)=>text(126,y+72+i*27,s,21)).join('');
 const left=side!=='Derecho',right=side!=='Izquierdo';
 const panel=(x,title,sub,active)=>rect(x,872,265,214,active?'#fff8d7':'#fafafa',active?'#d8b518':'#dedede')+text(x+132,923,'LADO',23,700,'#191919','middle')+text(x+132,961,title,27,700,'#191919','middle')+rect(x+29,983,207,38,active?'#ffdf4f':'#e9e9e9','none',19)+text(x+132,1009,sub,20,700,'#191919','middle')+text(x+132,1055,active?'Lado de este producto':'Referencia de ubicación',16,400,'#555','middle');
 const car=rect(454,874,116,222,'#e9e9e9','#555',33)+rect(464,914,96,52,'#d4e5ed','#777',12)+rect(464,1022,96,39,'#d4e5ed','#777',10)+rect(439,914,13,43,'#252525','none',5)+rect(572,914,13,43,'#252525','none',5)+rect(439,1029,13,43,'#252525','none',5)+rect(572,1029,13,43,'#252525','none',5)+rect(464,881,22,12,left?'#ffcf24':'#fff','#555',4)+rect(538,881,22,12,right?'#ffcf24':'#fff','#555',4)+`<path d="M512 862v-24m-7 7 7-7 7 7" fill="none" stroke="#333" stroke-width="3"/>`+text(512,826,'FRENTE',17,700,'#555','middle')+text(512,1127,'PARTE TRASERA',16,400,'#555','middle');
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="1024" height="1500" fill="white"/><g font-family="Arial,Helvetica,sans-serif">`+
 `<image x="42" y="34" width="230" height="85" xlink:href="data:image/png;base64,${logo}"/>`+text(982,78,'GUÍA DE COMPRA',22,700,'#555','end')+`<path d="M42 143h940" stroke="#e4e4e4" stroke-width="2"/>`+
 rect(42,171,940,132,'#ffdf4f')+text(72,220,'ANTES DE COMPRAR',21,700)+text(72,266,'Confirmá el lado correcto',38,700)+
 rect(42,323,940,83,'#191919')+text(72,358,'ESTE PRODUCTO CORRESPONDE A',18,400,'#fff')+text(72,389,selected,28,700,'#ffdf4f')+
 text(42,454,'Revisá estos tres puntos',28,700)+
 step(1,477,'Ubicá el lado desde adentro del vehículo', ['Imaginá que estás sentado, mirando hacia adelante.', 'Izquierdo: conductor. Derecho: acompañante.'])+
 step(2,609,'Confirmá el lado de la publicación', ['Revisá el título, la descripción y la opción seleccionada.', 'Comprobá también si se vende una unidad o un par.'])+
 step(3,741,'Verificá tu pedido antes de pagar', ['Asegurate de que el lado y la cantidad sean correctos.', 'Si tenés dudas, consultanos antes de comprar.'])+
 `<g transform="translate(0 60)">`+panel(42,'IZQUIERDO','Conductor',left)+panel(717,'DERECHO','Acompañante',right)+car+
 text(512,1174,'Diagrama visto desde arriba · frente del vehículo hacia arriba',19,400,'#555','middle')+
 rect(42,1200,940,82,'#fafafa','#dedede')+text(65,1233,'Para vehículos con volante a la izquierda.',21,700)+text(65,1262,'No determines el lado mirando el vehículo de frente.',21)+
 rect(42,1306,940,94,'#ffdf4f')+text(72,1345,'¡REVISÁ EL LADO DE TU PEDIDO!',28,700)+text(72,1377,'Una confirmación a tiempo evita cambios y demoras.',22)+`</g></g></svg>`;
 await writeFile(assets+`side-guide-${side.toLowerCase()}.png`,await sharp(Buffer.from(svg)).png({palette:true,colors:128,effort:10}).toBuffer());
}
console.log('Tres guías LARCHER generadas (1024 × 1500).');
