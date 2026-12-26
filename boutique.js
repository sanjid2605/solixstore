const Boutique=(()=>{
 const by=id=>document.getElementById(id),home=!!by('grid');
 const link=p=>storeLink('product',p.name,p.id);
 const photo=(url,alt='')=>url?`<img src="${esc(url)}" alt="${esc(alt)}" loading="lazy">`:'';
 const heart='<svg width="21" height="21" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" fill="none"><path d="M12 21 3 12C-2 5 7 0 12 6 17 0 26 5 21 12Z"/></svg>';
 const local=k=>{try{return JSON.parse(localStorage.getItem('solix_'+k)||'[]').filter(v=>typeof v==='string')}catch{return []}};
 const save=(k,v)=>{try{localStorage.setItem('solix_'+k,JSON.stringify(v))}catch{}};
 let saved=local('favorites'),flags=Collections.defaults;
 const ready=Collections.read().catch(()=>({features:Collections.defaults,groups:{},slides:[]})).then(c=>{
  flags=c.features;
  if(flags.sticky&&by('product'))document.body.classList.add('sticky-purchase');
  if(flags.favorites){
   const button=document.createElement('button');button.className='wish-link';button.setAttribute('aria-label','Open wishlist');button.innerHTML=heart;
   button.onclick=()=>{if(home&&window.openWishlist)window.openWishlist();else location.href='/?saved=1'};
   document.querySelector('.cart-link').before(button);updateHearts();
  }
  if(flags.drawer)document.querySelector('.cart-link').addEventListener('click',e=>{
   if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||window.SOLIX_STORE_CLOSED)return;
   e.preventDefault();drawer();
  });
  return c;
 });
 const dialog=document.createElement('dialog');dialog.id='store-panel';document.body.append(dialog);
 let turn=0;
 dialog.addEventListener('close',()=>{turn++});
 const top=title=>`<div class="bar"><h2>${esc(title)}</h2><button data-close aria-label="Close">×</button></div>`;
 function show(html,zoom=false){
  if(window.SOLIX_STORE_CLOSED)return;
  dialog.classList.toggle('magnify',zoom);dialog.innerHTML=html;
  if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
 }
 dialog.addEventListener('click',e=>{if(e.target.closest('[data-close]'))dialog.close()});
 const fallback=()=>show(top('Cart')+'<p>Check current stock and offers in your cart.</p><a class="gold" href="/cart.html">Open cart</a>');
 function fav(id){return flags.favorites?`<button type="button" class="favorite" data-favorite="${esc(id)}" aria-label="Save item" aria-pressed="${saved.includes(id)}">${heart}</button>`:''}
 function updateHearts(){
  document.querySelector('.wish-link')?.classList.toggle('marked',!!saved.length);
  document.querySelectorAll('[data-favorite]').forEach(b=>b.setAttribute('aria-pressed',String(saved.includes(b.dataset.favorite))));
 }
 document.addEventListener('click',e=>{
  const b=e.target.closest('[data-favorite]');
  if(!b)return;
  e.preventDefault();const id=b.dataset.favorite;
  saved=saved.includes(id)?saved.filter(v=>v!==id):[id,...saved];
  save('favorites',saved);updateHearts();window.refreshSaved?.();
 });
 async function history(){
  const section=by('history'),ids=local('recent').slice(0,8);
  if(!section||!flags.recent||!ids.length)return;
  const {data}=await db.from('product_list').select('id,name,image_url,price').in('id',ids);
  if(!data?.length)return;
  section.hidden=false;section.innerHTML='<div class="bar"><h2>Recently viewed</h2><button>Clear</button></div><div class="history-row">'+ids.map(id=>data.find(p=>p.id===id)).filter(Boolean).map(p=>`<a href="${link(p)}">${photo(p.image_url)}<span>${esc(p.name)}<b>${money(p.price)}</b></span></a>`).join('')+'</div>';
  section.querySelector('button').onclick=()=>{save('recent',[]);section.hidden=true};
 }
 if(home)ready.then(history);
 async function product(p,images){
  await ready;
  if(flags.recent){save('recent',[p.id,...local('recent').filter(id=>id!==p.id)].slice(0,8));history()}
  document.querySelector('.info h1')?.insertAdjacentHTML('beforebegin',fav(p.id));
  const img=by('main-img');
  if(img&&flags.zoom){
   const open=()=>show(top('Photo detail')+'<div class="zoom-scroll">'+photo(img.src,p.name)+'</div>',true);
   img.onclick=open;img.tabIndex=0;img.role='button';img.setAttribute('aria-label','Zoom photo');img.style.cursor='zoom-in';
   img.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open()}};
   img.insertAdjacentHTML('afterend','<button class="zoom-photo">＋ Zoom</button>');img.nextElementSibling.onclick=open;
  }
  if(img&&images.length>1&&flags.gallery)swipe(img,d=>{
   const thumbs=[...document.querySelectorAll('.thumbs button')],i=thumbs.findIndex(b=>b.classList.contains('active'));
   thumbs[(i+d+thumbs.length)%thumbs.length]?.click();
  });
 }
 function swipe(el,fn){
  let x,y,moved=false;
  el.addEventListener('touchstart',e=>{x=e.touches[0].clientX;y=e.touches[0].clientY;moved=false},{passive:true});
  el.addEventListener('touchend',e=>{const dx=x-e.changedTouches[0].clientX;
   if(Math.abs(dx)>32&&Math.abs(dx)>Math.abs(y-e.changedTouches[0].clientY)){moved=true;fn(Math.sign(dx))}
  },{passive:true});
  el.addEventListener('click',e=>{if(moved&&e.detail){e.stopImmediatePropagation();e.preventDefault()}moved=false},true);
 }
 async function stock(ids){
  const {data,error}=await db.from('products').select('id,name,price,stock,has_sizes,is_stock_out,product_sizes(size,stock)').in('id',[...new Set(ids)]);
  if(error)throw error;
  return new Map(data.map(p=>[p.id,{...p,options:p.is_stock_out?[]:(p.has_sizes?p.product_sizes:[{size:'',stock:p.stock}]).filter(o=>o.stock>0).sort((a,b)=>['S','M','L','XL','XXL'].indexOf(a.size)-['S','M','L','XL','XXL'].indexOf(b.size))}]));
 }
 const limit=(p,size)=>Math.min(20,p?.options.find(v=>v.size===(size||''))?.stock||0);
 async function quick(item){
  const token=++turn;
  show(top('Quick add')+'<p>Checking availability…</p>');
  try{
   const p=(await stock([item.id])).get(item.id);
   if(token!==turn||!dialog.open)return;
   if(!p?.options.length){show(top('Quick add')+'<p>Currently out of stock.</p>');return}
   let size=p.has_sizes?null:'';
   show(top('Quick add')+photo(item.photos[0]||item.image_url,p.name)+`<h3>${esc(p.name)}</h3><p>${money(p.price)}</p>
    ${p.has_sizes?'<p>Select size</p><div class="sizes">'+p.options.map(o=>`<button class="size" data-pick="${esc(o.size)}">${esc(o.size)}</button>`).join('')+'</div>':''}
    <p><a href="${link(item)}">View product details ↗</a></p><p role="status"></p><button class="gold" id="quick-submit" ${p.has_sizes?'disabled':''}>Add to cart</button>`);
   dialog.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>{
    size=b.dataset.pick;dialog.querySelectorAll('[data-pick]').forEach(x=>x.classList.toggle('selected',x===b));by('quick-submit').disabled=false;
   });
   by('quick-submit').onclick=()=>{
    if(size===null||window.SOLIX_STORE_CLOSED)return;
    const items=Cart.get(),line=items.find(i=>i.id===p.id&&(i.size||'')===size);
    if((line?.qty||0)>=limit(p,size)){dialog.querySelector('[role=status]').textContent='No more available in this size.';return}
    if(line)line.qty++;else items.push({id:p.id,name:p.name,image:item.photos[0]||item.image_url||'',qty:1,price:Number(p.price),size});
    Cart.save(items);track('add_to_cart',{value:p.price,items:[{id:p.id,name:p.name,price:Number(p.price),qty:1}]});
    added();
   };
  }catch{if(token===turn)show(top('Quick add')+`<a href="${link(item)}">Check stock on the product page →</a>`)}
 }
 function added(){if(flags.drawer)drawer();else{dialog.close();showToast('Added to cart',true)}}
 async function drawer(){
  const token=++turn,items=Cart.get();
  const empty=()=>show(top('Your cart')+'<p>Your cart is empty.</p><button class="gold" data-close>Continue shopping</button>');
  if(!items.length){empty();return}
  show(top('Your cart')+'<p>Checking prices and availability…</p>');
  try{
   const [products,combo]=await Promise.all([stock(items.map(i=>i.id)),import('./combo.js?v=basket9')]);
   const rules=await combo.readCombo(db);
   if(token!==turn||!dialog.open)return;
   if(JSON.stringify(items)!==JSON.stringify(Cart.get()))return drawer();
   if(items.some(i=>i.qty>limit(products.get(i.id),i.size)))return fallback();
   items.forEach(i=>{const p=products.get(i.id);i.price=Number(p.price);i.name=p.name});
   function draw(){
    if(!items.length)return empty();
    const {discount}=combo.cartPricing(rules,items);
    const subtotal=items.reduce((s,i)=>s+i.qty*i.price,0);
    show(top('Your cart')+items.map((i,j)=>{
     const p=products.get(i.id);
     return `<section class="mini-line">${photo(i.image)}<div><strong>${esc(i.name)}</strong><div class="bar">
     ${p.has_sizes?`<select aria-label="Size" data-line="${j}">${p.options.map(o=>`<option ${o.size===i.size?'selected':''}>${esc(o.size)}</option>`).join('')}</select>`:'One size'}
     <span><button aria-label="Decrease" data-j="${j}" data-step="-1">−</button> ${i.qty} <button aria-label="Increase" data-j="${j}" data-step="1" ${i.qty>=limit(p,i.size)?'disabled':''}>+</button></span></div>
     <div class="bar"><b>${money(i.price*i.qty)}</b><button data-j="${j}" data-step="0">Remove</button></div></div></section>`;
    }).join('')+`<p id="mini-warning" role="status"></p><button data-close>Continue shopping</button><div class="mini-total">
     ${discount?'<p>Combo savings −'+money(discount)+'</p>':''}
     <div class="bar">Subtotal <strong>${money(subtotal-discount)}</strong></div>
     <a href="/cart.html">Review cart</a><a class="gold" href="/checkout.html">Checkout →</a></div>`);
    function commit(){if(JSON.stringify(Cart.get())!==baseline)return drawer();const pos=dialog.scrollTop;Cart.save(items);baseline=JSON.stringify(items);draw();dialog.scrollTop=pos}
    dialog.querySelectorAll('[data-j]').forEach(b=>b.onclick=()=>{
     const i=items[b.dataset.j],step=Number(b.dataset.step);
     if(!step||(i.qty+=step)<=0)items.splice(+b.dataset.j,1);commit();
    });
    dialog.querySelectorAll('[data-line]').forEach(select=>select.onchange=()=>{
     const i=items[select.dataset.line],same=items.find(v=>v!==i&&v.id===i.id&&v.size===select.value);
     if(i.qty+(same?.qty||0)>limit(products.get(i.id),select.value)){select.value=i.size;by('mini-warning').textContent='Not enough stock for that size.';return}
     if(same){same.qty+=i.qty;items.splice(+select.dataset.line,1)}else i.size=select.value;
     commit();
    });
   }
   Cart.save(items);let baseline=JSON.stringify(items);draw();
  }catch{if(token===turn)fallback()}
 }
 return {ready,product,added,quick,swipe,fav,link,photo,by,get saved(){return saved},get flags(){return flags}};
})();
