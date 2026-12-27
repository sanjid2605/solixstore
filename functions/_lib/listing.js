import {sb} from "./pathao.js";
import {live} from "../../combo.js";
const escape=s=>String(s).replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;").replaceAll(">","&gt;");
async function listing(env,kind,code){
  if(kind==="product"){
    const result=await sb(env,"/rest/v1/product_list?select=id,name,price,image_url&id=gte."+code+"-0000-0000-0000-000000000000&id=lte."+code+"-ffff-ffff-ffff-ffffffffffff&limit=2");
    if(!result.ok)throw Error("Catalog unavailable");
    if(result.data.length!==1)return;
    const p=result.data[0];
    return {id:p.id,name:p.name,description:"৳"+Number(p.price).toLocaleString("en-US")+" · SOLIX STORE",image:p.image_url};
  }
  const rows=await sb(env,"/rest/v1/settings?or=(key.eq.quantity_combo,key.like.pair-"+code+"*)&select=value");
  if(!rows.ok)throw Error("Offer unavailable");
  const matches=rows.data.flatMap(row=>{
    try{const r=JSON.parse(row.value);return r.slug?.startsWith(code)&&live(r)?[r]:[];}catch{return [];}
  });
  if(matches.length!==1)return;
  const rule=matches[0];
  const images=await sb(env,"/rest/v1/product_list?select=image_url&id=eq."+encodeURIComponent(rule.ids[0]));
  return {id:rule.slug,name:rule.name||"Combo Offer",description:"Save ৳"+(2*rule.off)+" per pair · SOLIX STORE",image:images.data?.[0]?.image_url};
}
export async function renderListing({request,params,env},kind){
  const url=new URL(request.url);
  if(kind==="combo")return Response.redirect(new URL("/#all-title",url),302);
  const code=String(params.slug).match(/-([a-f0-9]{8})$/)?.[1];
  const target=new URL("/"+kind,url);
  const missing=()=>new Response('Product unavailable. <a href="/">Shop SOLIX</a>',{status:404,headers:{"content-type":"text/html;charset=utf-8","cache-control":"no-store"}});
  if(!code)return missing();
  try{
    const [p,page]=await Promise.all([listing(env,kind,code),env.ASSETS.fetch(target.href)]);
    if(!p)return missing();
    if(!page.ok)throw Error("Missing template");
    const title=escape(p.name+" | SOLIX");
    const canonical=escape(url.origin+url.pathname);
    const image=escape(/^https:\/\//i.test(p.image||"")?p.image:new URL("/logo.png",url).href);
    const desc=escape(p.description);
    const meta=`<title>${title}</title>
    <meta name="listing-id" content="${escape(p.id)}">
    <link rel="canonical" href="${canonical}">
    <meta name="description" content="${desc}">
    <meta property="og:title" content="${title}">
    <meta property="og:type" content="product">
    <meta property="og:description" content="${desc}">
    <meta property="og:image" content="${image}">
    <meta property="og:url" content="${canonical}">
    <meta name="twitter:card" content="summary_large_image">`;
    const html=(await page.text()).replace(/<title>.*?<\/title>/,()=>meta);
    return new Response(html,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}});
  }catch{return new Response("Please try again shortly.",{status:503});}
}
