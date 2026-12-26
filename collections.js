const Collections=(()=>{
 const key='storefront_v1';
 const labels={banner:'Original banner',hero:'Product slideshow',styles:'Shop by style',filters:'Category and price filters',search:'Search suggestions',favorites:'Wishlist',recent:'Recently viewed',zoom:'Photo zoom',gallery:'Hover and swipe photos',quick:'Quick add',drawer:'Mini cart',sticky:'Sticky purchase buttons'};
 const defaults=Object.fromEntries(Object.keys(labels).map(k=>[k,k!=='banner']));
 function category(p){
  const name=p.name.toLowerCase();
  for(const [pattern,title] of [[/hoodie/,'Hoodies'],[/jersey|\bkit\b/,'Jerseys'],[/t[- ]?shirt|\btee\b/,'T-shirts'],[/shirt/,'Shirts'],[/jacket|coat/,'Outerwear'],[/trouser|pant|jeans|shorts/,'Bottoms'],[/polo/,'Polos'],[/sweater|sweatshirt/,'Knitwear'],[/dress/,'Dresses']])if(pattern.test(name))return title;
  return 'Clothing';
 }
 async function read(){
  const {data,error}=await db.from('settings').select('value').eq('key',key).maybeSingle();
  if(error)throw error;
  const raw=data?.value||'',config=raw?JSON.parse(raw):{};
  return {raw,features:{...defaults,banner:config.features?.hero===false,...config.features},groups:config.groups||{},slides:config.slides||[]};
 }
 async function catalog(){
  const rows=[];
  for(;;){
   const {data,error}=await db.from('product_list').select('*').order('created_at',{ascending:false}).order('id').range(rows.length,rows.length+99);
   if(error)throw error;
   if(!data.length)break;
   rows.push(...data);if(data.length<100)break;
  }
  for(let i=0;i<rows.length;i+=30){
   const part=rows.slice(i,i+30);
   const {data}=await db.from('product_images').select('product_id,url,position').in('product_id',part.map(p=>p.id)).order('position');
   for(const p of part){
    p.photos=(data||[]).filter(v=>v.product_id===p.id).map(v=>v.url);
    if(!p.photos.length&&p.image_url)p.photos=[p.image_url];
   }
  }
  return rows;
 }
 return {key,labels,defaults,read,catalog,category};
})();
