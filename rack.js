/* SOLIX storefront rack. The normal store remains usable if the feed is unavailable. */
(async function(){
 const host=document.getElementById('solix-rack');
 if(!host)return;
 const root=host.attachShadow({mode:'open'});
 const items=[];
 for(let offset=0;;){
  const {data,error}=await db.from('product_list').select('id,name,image_url,total_stock,is_stock_out,price')
   .gt('total_stock',0).order('created_at',{ascending:false}).order('id').range(offset,offset+99);
  if(error)throw error;
  if(!data.length)break;
  items.push(...data.filter(p=>!p.is_stock_out&&+p.total_stock>0));
  offset+=data.length;
 }
 if(!items.length)return;
 const custom=new Map();
 for(let i=0;i<items.length;i+=30){
  const keys=items.slice(i,i+30).map(p=>'rack_photo_'+p.id);
  const {data}=await db.from('settings').select('key,value').in('key',keys);
  for(const r of data||[])if(/^https:\/\//.test(r.value))custom.set(r.key,r.value);
 }
 host.hidden=false;host.style.padding="30px 0 26px";
 root.innerHTML=`<style>
 :host{display:block;isolation:isolate;overflow:hidden;background:radial-gradient(ellipse at 50% 31%,#50565a 0%,#262b2e 39%,#111416 78%,#0d0f10 100%);color:#fafaf8;text-align:center;padding:32px 0 26px}
 *{box-sizing:border-box}button,a{font:inherit;color:inherit;cursor:pointer;background:none;border:none;text-decoration:none}
 .cap{font:600 10px system-ui;letter-spacing:.25em;color:#d6dcdd}
 .rail{position:relative;margin:30px auto 8px;height:calc(var(--size)*1.27);touch-action:pan-y;user-select:none;cursor:grab}
 .rail:before{content:'';position:absolute;left:0;right:0;top:0;height:5px;background:linear-gradient(#969a9c,#f7f7f4,#888c8e,#282b2c);box-shadow:0 7px 13px #0007}
 .piece{position:absolute;top:-3px;left:50%;padding:0;height:100%;cursor:grab;outline-offset:2px}
 .piece:active{cursor:grabbing}
 .pendulum{position:absolute;left:50%;top:0;width:var(--size);height:100%;transform-origin:50% 4px;pointer-events:none;filter:drop-shadow(2px 11px 8px #0008)}
 .hanger{width:100%;height:26%;display:block;transform-origin:top center}
 canvas{position:absolute;top:13.7%;height:82%;width:100%;left:0}
 h2{font:600 clamp(16px,2vw,23px)/1.3 system-ui;margin:0 auto 4px;max-width:86%;text-wrap:balance}
 .price{font-size:15px;color:#d4dbdd}
 nav{display:flex;align-items:center;justify-content:center;gap:14px;margin:15px 0}
 nav button,.details{border-radius:40px;border:1px solid #eeeeea55;height:42px;min-width:42px;display:inline-grid;place-items:center}
 .details{background:#f5f5f1;color:#151717;font:650 14px system-ui;padding:0 24px}
 .all{font-size:13px;text-decoration:underline;text-underline-offset:5px}
 @media(prefers-reduced-motion:no-preference){.piece[data-front] .pendulum{animation:breathe 3.7s ease-in-out infinite alternate}
 @keyframes breathe{from{rotate:-1.2deg}to{rotate:1.2deg}}}
 </style><div class="cap">IN STOCK　 /　 <span></span></div>
 <div class="rail"></div><div aria-live="polite"><h2></h2><div class="price"></div></div>
 <nav><button aria-label="Previous product">←</button><a class="details">View Details</a><button aria-label="Next product">→</button></nav>
 <a class="all" href="#all-title">View All Products</a>`;
 const find=q=>root.querySelector(q),rail=find('.rail'),n=items.length;
 const reduced=matchMedia('(prefers-reduced-motion:reduce)');
 const hanger=`<svg class="hanger" viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true">
 <path d="M140 13C138 -1 160 -2 160 10C160 19 150 17 150 26V49" fill="none" stroke="#171918" stroke-width="4" stroke-linecap="round"/>
 <path d="M140 13C138 -1 160 -2 160 10C160 19 150 17 150 26V49" fill="none" stroke="#d7d9d8" stroke-width="2.4" stroke-linecap="round"/>
 <path d="M139.5 12Q139 3 148 2M159 11Q159 15 154 17M149.5 25V45" stroke="white" fill="none"/>
 <g class="wood">
 <path d="M144 46Q150 44 156 46C167 51 205 62 224 78Q229 84 224 92L150 64 76 92Q71 84 76 78C95 62 133 51 144 44Z" fill="#50392c" stroke="#231c16" stroke-width="1.2"/>
 <path d="M144 46Q150 44 156 46C167 51 205 62 224 78L224 84Q175 63 150 58Q125 63 76 84L76 78C95 62 133 51 144 44Z" fill="#b38760"/>
 <path d="M81 75Q114 58 144 47Q150 45 156 47Q186 58 219 75" fill="none" stroke="#e4bc91" stroke-width="1.5"/>
 <path d="M146 46V41H154V46" fill="#babbb8" stroke="#3d3d38"/>
 </g></svg>`;
 // Frame only these specific existing photos. Admin overrides use their own framing.
 const frames={
  '1791130622158-2.webp':[0.0, 113.33, 10.0, 98.33, 18.33, 77.5, 33.33, 55.83, 81.67, 30.0, 87.5, 30.0, 98.33, 43.33, 131.67, 50.0, 165.83, 43.33, 179.17, 28.33, 185.83, 30.0, 241.67, 58.33, 250.0, 69.17, 250.0, 174.17, 235.0, 165.0, 233.33, 249.17, 41.67, 249.17, 37.5, 175.83, 22.5, 187.5, 0.0, 174.17],
  '1796785469681-2.webp':[33,88,43,78,53,94,64,98,76,91,83,79,109,93,120,150,112,174,99,187,102,216,23,215,25,188,8,174,6,145,18,103,33,93],
  '1797243267740-0.webp':[62,140,92,140,98,151,110,158,117,196,103,215,103,244,50,244,50,217,32,199,38,166,47,155,58,151],
  '1794670295098-0.webp':[0,57,67,31,103,14,109,32,126,39,140,31,144,14,181,29,249,55,236,99,205,92,225,228,31,228,48,94,15,100],
  '1791130618495-0.webp':[0,45,54,16,44,46,57,65,144,3,219,41,249,85,249,180,185,188,182,250,22,250,12,143,0,145]
 };
 function prepare(img,url){
  const c=document.createElement('canvas'),ctx=c.getContext('2d',{willReadFrequently:true});
  const w=c.width=Math.round(660*img.naturalWidth/Math.max(img.naturalHeight,img.naturalWidth));
  const h=c.height=Math.round(660*img.naturalHeight/Math.max(img.naturalHeight,img.naturalWidth));
  const path=frames[url.split("/").pop().replace(/(-t)?\.webp$/,".webp")]||frames[url.split("/").pop()];
  if(path){ctx.beginPath();for(let k=0;k<path.length;k+=2)ctx.lineTo(path[k]*w/250,path[k+1]*h/250);ctx.closePath();ctx.clip()}
  ctx.drawImage(img,0,0,w,h);
  const pixels=ctx.getImageData(0,0,w,h),a=pixels.data;
  // Remove only edge-connected white studio background. Keep internal prints.
  if(!path && [0,w-1,w*h-w,w*h-1].every(i=>a[i*4+3]>240)){
   const queue=[];
   function visit(i){
    const j=i*4;
    if(a[j+3]&&Math.min(a[j],a[j+1],a[j+2])>234){a[j+3]=0;queue.push(i)}
   }
   for(let x=0;x<w;x++){visit(x);visit(w*(h-1)+x)}
   for(let y=0;y<h;y++){visit(y*w);visit(y*w+w-1)}
   while(queue.length){const i=queue.pop();if(i%w)visit(i-1);if(i%w<w-1)visit(i+1);if(i>=w)visit(i-w);if(i<w*(h-1))visit(i+w)}
   ctx.putImageData(pixels,0,0);
  }
  let l=w,t=h,r=0,b=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(a[(y*w+x)*4+3]>60){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)}
  if(r<=l||b<=t)return img;
  // Discard studio floor shadows beneath known catalogue cutouts.
  if(!path&&/1791130500607|1791103253584|1791103099485|1791100412564/.test(url))b=Math.min(b,Math.floor(h*(url.includes('1791130500607')?.943:.954)));
  if(url.includes('1791130500607')){
   // Follow the curved hem rather than the photographed ground shadow.
   ctx.globalCompositeOperation='destination-in';
   ctx.beginPath();ctx.moveTo(.1*w,0);ctx.lineTo(.9*w,0);ctx.lineTo(.9*w,.72*h);
   ctx.lineTo(.757*w,.92*h);ctx.quadraticCurveTo(.5*w,.967*h,.243*w,.92*h);
   ctx.lineTo(.1*w,.72*h);ctx.closePath();ctx.fill();
  }
  const out=document.createElement('canvas');out.width=r-l+1;out.height=b-t+1;
  out.getContext('2d').drawImage(c,-l,-t);return out;
 }
 // Render vertical fabric strips with varying depth and shading through the turn.
 function paint(node,turn){
  if(!node.photo||node.last===turn)return;
  node.last=turn;
  const c=node.canvas,ctx=c.getContext('2d'),img=node.photo;
  const w=c.width,h=c.height,s=Math.min(w/img.width,h/img.height),fw=img.width*s,fh=img.height*s;
  ctx.clearRect(0,0,w,h);
  if(!turn){
   ctx.drawImage(img,(w-fw)/2,0,fw,fh);
   return;
  }
  const t=Math.abs(turn),dir=Math.sign(turn);
  const project=u=>w/2+fw*((u-.5)*(1-.68*t)+dir*t*.017*Math.sin(2*Math.PI*u));
  for(let k=0;k<48;k++){
   const u=k/48,x=project(u),dx=project((k+1)/48)-x;
   const fold=t*Math.sin((u-.5)*16)*.009*fh;
   ctx.drawImage(img,u*img.width,0,img.width/48,img.height,x,Math.abs(fold),dx+.7,fh+fold);
  }
  ctx.globalCompositeOperation='source-atop';
  const g=ctx.createLinearGradient(project(0),0,project(1),0);
  [0,.23,.39,.62,.83,1].forEach((v,i)=>g.addColorStop(v,'rgba(8,10,10,'+t*[.56,.06,.28,.09,.42,.6][i]+')'));
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);ctx.globalCompositeOperation='source-over';
 }
 const nodes=new Map();
 function mount(i){
  const p=items[i],btn=document.createElement('button');
  btn.className='piece';btn.dataset.i=i;btn.setAttribute('aria-label',p.name);
  btn.innerHTML='<div class="pendulum">'+hanger+'<canvas width="560" height="590"></canvas></div>';
  const node={btn,cloth:btn.firstChild,hook:btn.querySelector('svg'),canvas:btn.querySelector('canvas')};
  nodes.set(i,node);rail.append(btn);
  if(!reduced.matches&&!drag)btn.animate([{opacity:0,translate:'14px 0'},{opacity:1,translate:'0 0'}],{duration:260,delay:Math.min(180,Math.abs(index-i)*40),fill:'backwards'});
  const img=new Image();img.crossOrigin='anonymous';
  // The current Liverpool thumbnail is a shoulder close-up. Prefer its front gallery photo.
  const front=p.image_url?.replace('/a60d5d28-0a02-45a9-bf83-775073a0fc45/1791130618495-0.webp','/a60d5d28-0a02-45a9-bf83-775073a0fc45/1791130622158-2.webp');
  let url=custom.get('rack_photo_'+p.id)||front||p.image_url;
  img.onload=()=>{
   if(url.includes('1791130622158')){
    node.wide=true;node.hook.querySelector('.wood').insertAdjacentHTML('beforeend','<path d="M63 91L139 49Q150 44 161 49L237 91L235 99L150 65L65 99Z" fill="#926745" stroke="#674833" stroke-width="2"/>');
   }
   node.photo=prepare(img,url);paint(node,node.turn)};
  img.onerror=()=>{
   if(url!==p.image_url){url=p.image_url;img.src=url;return}
   const c=node.canvas.getContext('2d');c.font='24px system-ui';c.fillStyle='#abc';c.fillText('Image unavailable',145,280);
  };
  img.src=url||'data:,';
  return node;
 }
 let size,gap,span,focus=Math.floor(n/2),center=focus,index=focus,frame,drag,skip=false;
 function label(i){
  index=i;
  const p=items[i];
  find('.cap span').textContent=String(i+1).padStart(2,'0')+' / '+String(n).padStart(2,'0');
  find('h2').textContent=p.name;find('.price').textContent=money(p.price);
  find('.details').href=storeLink('product',p.name,p.id);
 }
 function draw(swing=0){
  const left=Math.max(0,Math.floor(center)-span-2),right=Math.min(n-1,Math.ceil(center)+span+2);
  for(const [i,node] of nodes)if(i<left||i>right){node.btn.remove();nodes.delete(i)}
  for(let i=left;i<=right;i++){
   const node=nodes.get(i)||mount(i),d=i-focus;
   const t=Math.min(1,Math.abs(d)),turn=Math.sign(d)*t*t*(3-2*t);
   const x=(i-center)*gap+turn*(size-gap)/2;
   const {btn,cloth,hook}=node;
   btn.style.transform='translateX(calc(-50% + '+x+'px))';
   btn.style.width=(size-Math.abs(turn)*(size-gap))+'px';
   btn.style.zIndex=i===index?2:1;
   btn.toggleAttribute('data-front',i===index);
   btn.tabIndex=i===index?0:-1;
   cloth.style.transform='translateX(-50%) rotate('+swing*(1-t*.7)+'deg)';
   hook.querySelector('.wood').style.transformOrigin='150px 0';hook.querySelector('.wood').style.transform='scaleX('+(1-(node.wide?.59:.76)*Math.abs(turn))+')';
   node.turn=turn;paint(node,turn);
  }
 }
 function measure(){
  const w=rail.clientWidth;
  size=Math.min(w<650?w*.45:w*.238,innerHeight*.39,345);
  gap=Math.max(size*.44,Math.min(w*.16,size*.57));
  span=Math.max(1,Math.ceil(w/(2*gap)));
  host.style.setProperty('--size',size+'px');draw();
 }
 function go(i,hover=false){
  cancelAnimationFrame(frame);
  i=Math.max(0,Math.min(n-1,i));
  const a=focus,b=center,start=performance.now();
  const edge=Math.min(Math.max(0,(rail.clientWidth-size)/(2*gap)-.06),(n-1)/2);
  const end=hover?Math.max(i-edge,Math.min(i+edge,center)):Math.min(Math.max(i,edge),n-1-edge);
  label(i);
  function animate(now){
   const t=reduced.matches?1:Math.min(1,Math.max(0,(now-start)/430)),e=1-(1-t)**3;
   focus=a+(i-a)*e;center=b+(end-b)*e;
   draw(Math.sin(t*7)*(1-t)*Math.sign(i-a)*5);
   if(t<1)frame=requestAnimationFrame(animate);
  }
  animate(start);
 }
 function sway(btn,x){
  if(reduced.matches)return;
  const el=btn.firstChild,angle=Math.max(-4,Math.min(4,8*x/size));
  el.getAnimations().filter(a=>a.id==='touch').forEach(a=>a.cancel());
  el.animate([{rotate:'0deg'},{rotate:angle+'deg'},{rotate:-angle*.55+'deg'},{rotate:'0deg'}],{id:'touch',duration:800,easing:'ease-out'});
 }
 let last=0;
 rail.onpointerdown=e=>{
  if(!e.isPrimary)return;
  skip=false;drag={x:e.clientX,pos:focus,c:center,id:e.pointerId};
  e.target.setPointerCapture(e.pointerId);
 };
 rail.onpointermove=e=>{
  if(!drag){
   const btn=e.target.closest('.piece');
   if(!btn||e.pointerType!=='mouse'||!(e.movementX||e.movementY))return;
   const i=+btn.dataset.i;
   if(i!==index)go(i,true);
   else if(performance.now()-last>350){last=performance.now();sway(btn,e.clientX-btn.getBoundingClientRect().left-btn.offsetWidth/2)}
   return;
  }
  if(e.pointerId!==drag.id)return;
  const dx=drag.x-e.clientX;
  if(Math.abs(dx)<5&&!skip)return;
  skip=true;cancelAnimationFrame(frame);
  focus=Math.max(0,Math.min(n-1,drag.pos+dx/Math.max(82,size*.6)));
  center=drag.c+focus-drag.pos;
  if(index!==Math.round(focus))label(Math.round(focus));
  draw(reduced.matches?0:Math.max(-4,Math.min(4,dx*.04)));
 };
 rail.onpointerup=rail.onpointercancel=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  if(skip){
   const delta=focus-drag.pos;
   go(Math.abs(delta)>.23&&Math.abs(delta)<.5?Math.round(drag.pos)+Math.sign(delta):Math.round(focus));
  }
  drag=null;
 };
 rail.onclick=e=>{
  const btn=e.target.closest('.piece');
  if(!btn||skip&&e.detail)return;
  if(+btn.dataset.i===index)find('.details').click();
  else go(+btn.dataset.i);
 };
 const arrows=root.querySelectorAll('nav button');
 arrows.forEach((btn,j)=>{btn.style.display=n===1?'none':'';btn.onclick=()=>go((index+(j?1:-1)+n)%n)});
 root.addEventListener('keydown',e=>{
  if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();go(index+(e.key==='ArrowRight'?1:-1))}
 });
 find('.all').onclick=e=>{
  const title=document.getElementById('all-title');if(!title)return;
  e.preventDefault();title.style.scrollMarginTop='120px';
  title.scrollIntoView({behavior:reduced.matches?'instant':'smooth'});
 };
 label(index);measure();window.addEventListener('resize',measure);
})().catch(error=>console.warn('SOLIX rack unavailable',error));
