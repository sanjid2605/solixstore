/* Homepage layout: public published settings; local admin drafts; read-only iframe preview. */
(() => {
  "use strict";
  const DEFAULT = ["banner","offers","featured","new","top","all"];
  const LABEL = {banner:"Banner",offers:"Special Offers",featured:"Featured",new:"New Arrivals",top:"Top Selling",all:"All Products"};
  const KEY = "homepage_layout_v1";
  const LOCAL = "solix-layout-draft-v1";
  const origin = location.origin;
  const preview = window.parent !== window && new URLSearchParams(location.search).get("layout-preview") === "1";
  const shelves=["new","top","featured"];
  let activeLayout,inventory={};
  function sorted(items,ids){
    const ranks=new Map(ids.map((id,i)=>[id,i]));
    return items.slice().sort((a,b)=>(ranks.get(a.id)??Infinity)-(ranks.get(b.id)??Infinity));
  }
  function captureProducts(){
    for(const key of shelves){
      const row=document.querySelector("#section-"+key+" .sec-row");
      inventory[key]=Array.from(row?.children||[],node=>({
        node,id:node.dataset.product,name:node.querySelector(".card-name")?.textContent||"",
        photos:Array.from(node.querySelectorAll("img"),img=>img.src)
      }));
    }
    if(preview)window.parent.postMessage({type:"solix-shelves",items:Object.fromEntries(shelves.map(key=>[key,inventory[key].map(({node,...rest})=>rest)]))},origin);
    arrange();
  }
  function arrange(){
    if(!activeLayout)return;
    for(const key of shelves){
      const items=inventory[key];
      if(!items?.length)continue;
      const row=items[0].node.parentElement;
      const next=sorted(items,activeLayout.products[key]);
      if(next.some((p,i)=>row.children[i]!==p.node)){
        row.append(...next.map(p=>p.node));
        row.scrollLeft=0;
      }
    }
  }
  window.addEventListener("solix-sections",captureProducts);
  const copyDefault = () => ({order:DEFAULT.slice(), adaptive:true,products:{new:[],top:[],featured:[]}});
  function normalize(input) {
    if (typeof input === "string") { try { input = JSON.parse(input); } catch { input = null; } }
    const order = [...new Set(Array.isArray(input?.order) ? input.order.filter(x=>DEFAULT.includes(x)) : [])];
    const products={};
    for(const key of shelves){
      const ids=input?.products?.[key];
      products[key]=Array.isArray(ids)?[...new Set(ids.filter(id=>typeof id==="string"))]:[];
    }
    return {products,order:order.concat(DEFAULT.filter(x=>!order.includes(x))),adaptive:input?.adaptive !== false};
  }
  async function readPublished() {
    const {data,error} = await db.from("settings").select("value").eq("key",KEY).maybeSingle();
    if (error) throw new Error(error.message);
    return normalize(data?.value);
  }
  function apply(layout) {
    const main = document.querySelector("[data-layout-main]");
    if (!main) return;
    layout = normalize(layout);activeLayout=layout;arrange();
    const slots = new Map(Array.from(main.children).map(el=>[el.dataset.layoutSlot,el]));
    layout.order.forEach(key=>{const el=slots.get(key); if(el) main.appendChild(el);});
    document.body.classList.toggle("adaptive-shop",layout.adaptive);
    schedule();
  }
  const colors = new Map();
  const FALLBACK = ["245,197,66","125,90,255"];
  let pending = false, last = "", generation = 0, layer = null;
  function palette(img) {
    const url=img.currentSrc || img.src;
    if (!url) return Promise.resolve(FALLBACK);
    if(colors.has(url)) return colors.get(url);
    const task = new Promise(resolve=>{
      const probe = new Image();
      probe.crossOrigin="anonymous";
      let done=false;
      const finish = result=>{if(done)return;done=true;clearTimeout(timeout);resolve(result);};
      const timeout=setTimeout(()=>finish(FALLBACK),3500);
      probe.onload=()=>{
        try {
          const canvas=document.createElement("canvas");canvas.width=canvas.height=32;
          const ctx=canvas.getContext("2d",{willReadFrequently:true});
          ctx.drawImage(probe,0,0,32,32);
          const pixels=ctx.getImageData(0,0,32,32).data, bins=new Map();
          for(let i=0;i<pixels.length;i+=4){
            const r=pixels[i],g=pixels[i+1],b=pixels[i+2],a=pixels[i+3];
            const hi=Math.max(r,g,b),lo=Math.min(r,g,b);
            if(a<128||hi<38||lo>220)continue;
            const sat=(hi-lo)/Math.max(hi,1), weight=.2+sat*1.8;
            const key=[r,g,b].map(v=>Math.floor(v/48)).join(",");
            const v=bins.get(key)||[0,0,0,0];
            v[0]+=r*weight;v[1]+=g*weight;v[2]+=b*weight;v[3]+=weight;bins.set(key,v);
          }
          const ranked=[...bins.values()].sort((a,b)=>b[3]-a[3]);
          if(!ranked.length)return finish(FALLBACK);
          const rgb=v=>v.slice(0,3).map(n=>Math.round(n/v[3]));
          const a=rgb(ranked[0]);
          const other=ranked.slice(1).map(rgb).find(b=>Math.hypot(...b.map((v,i)=>v-a[i]))>85);
          finish([a.join(","),(other||a).join(",")]);
        }catch{finish(FALLBACK);}
      };
      probe.onerror=()=>finish(FALLBACK);probe.src=url;
    });
    if(colors.size>=150) colors.delete(colors.keys().next().value);
    colors.set(url,task);return task;
  }
  function activeImage(){
    const main=document.querySelector("[data-layout-main]");if(!main)return null;
    let best=null,score=Infinity;
    const y=innerHeight*.42,x=innerWidth*.5;
    for(const img of main.querySelectorAll(".hero .slide.on img,.card .img-wrap img")){
      if(!img.complete||!img.naturalWidth||!img.getClientRects().length)continue;
      const r=img.getBoundingClientRect();
      if(r.bottom<=0||r.top>=innerHeight||r.right<=0||r.left>=innerWidth)continue;
      const row=img.closest(".sec-row,.offer-row");
      if(row){const rr=row.getBoundingClientRect();if(r.right<=rr.left||r.left>=rr.right)continue;}
      const d=Math.abs((r.top+r.bottom)/2-y)+Math.abs((r.left+r.right)/2-x)*.32;
      if(d<score){score=d;best=img;}
    }return best;
  }
  function paint(pair){
    if(!layer)return;
    const next=layer.children[0].classList.contains("on")?layer.children[1]:layer.children[0];
    const prev=next===layer.children[0]?layer.children[1]:layer.children[0];
    next.style.background="radial-gradient(ellipse at 20% 24%,rgba("+pair[0]+",.36),transparent 65%),radial-gradient(ellipse at 85% 74%,rgba("+pair[1]+",.28),transparent 65%)";
    next.classList.add("on");prev.classList.remove("on");
  }
  async function updateColor(){
    pending=false;
    if(!document.body.classList.contains("adaptive-shop")){last="";generation++;return;}
    const img=activeImage(),key=img?(img.currentSrc||img.src):"default";
    if(key===last)return;
    last=key;const token=++generation;
    const pair=img?await palette(img):FALLBACK;
    if(token===generation && document.body.classList.contains("adaptive-shop"))paint(pair);
  }
  function schedule(){if(!layer||pending)return;pending=true;requestAnimationFrame(updateColor);}
  function shop(){
    const main=document.querySelector("[data-layout-main]");if(!main)return;
    layer=document.createElement("div");layer.className="adaptive-layer";layer.setAttribute("aria-hidden","true");
    layer.append(document.createElement("span"),document.createElement("span"));document.body.prepend(layer);
    if(!inventory.new)captureProducts();
    apply(copyDefault());
    let override=false;
    if(preview){
      document.addEventListener("click",e=>{if(e.target.closest("a"))e.preventDefault();},true);
      document.addEventListener("submit",e=>e.preventDefault(),true);
      window.addEventListener("message",e=>{
        if(e.origin!==origin||e.source!==window.parent||e.data?.type!=="solix-layout-preview")return;
        override=true;apply(e.data.layout);
      });
      window.parent.postMessage({type:"solix-layout-ready"},origin);
    }
    readPublished().then(layout=>{if(!override)apply(layout);}).catch(()=>{});
    addEventListener("scroll",schedule,{passive:true,capture:true});
    addEventListener("resize",schedule);
    main.addEventListener("load",schedule,true);
    new MutationObserver(schedule).observe(main,{subtree:true,childList:true,attributes:true,attributeFilter:["class","src"]});
    schedule();
  }
  function admin(){
    const root=document.getElementById("tab-layout");if(!root)return;
    const by=id=>document.getElementById(id), list=by("layout-list"), frame=by("layout-preview"), status=by("layout-status");
    const publish=by("layout-publish"),toggle=by("layout-adaptive");
    let draft=copyDefault(),loaded=false,loading=false,busy=false,drag=null;
    const canPublish=location.origin==="https://solixbd.me"||location.origin==="https://www.solixbd.me";
    const say=s=>{status.textContent=s;};
    function previewDraft(){if(frame.contentWindow)frame.contentWindow.postMessage({type:"solix-layout-preview",layout:draft},origin);}
    const picker=by("rank-section"),ranks=by("rank-list");
    let catalog=null;
    window.addEventListener("message",e=>{
      if(e.origin!==origin||e.source!==frame.contentWindow||e.data?.type!=="solix-shelves")return;
      catalog=e.data.items;drawRanks();
    });
    function drawRanks(){
      const key=picker.value;
      ranks.replaceChildren();
      if(!catalog){ranks.textContent="Loading products…";return;}
      const items=sorted(catalog[key]||[],draft.products[key]);
      if(!items.length)ranks.textContent="No products in this section.";
      function move(from,to){
        if(from===to||from<0||to<0||to>=items.length)return;
        items.splice(to,0,items.splice(from,1)[0]);
        draft.products[key]=items.map(p=>p.id);
        drawRanks();previewDraft();
        ranks.children[to]?.scrollIntoView({block:"nearest"});
        say("Order updated in preview. Publish layout to show customers.");
      }
      let source=-1;
      items.forEach((item,i)=>{
        const li=document.createElement("li");
        li.draggable=true;
        const pos=document.createElement("b");pos.textContent=i+1;li.append(pos);
        const imgs=document.createElement("div");
        for(const url of item.photos){
          const img=document.createElement("img");img.src=url;img.alt="";img.draggable=false;imgs.append(img);
        }
        li.append(imgs);
        const name=document.createElement("span");name.textContent=item.name;li.append(name);
        for(const d of [-1,1]){
          const b=document.createElement("button");b.type="button";b.textContent=d<0?"↑":"↓";
          b.setAttribute("aria-label","Move "+item.name+(d<0?" up":" down"));
          b.disabled=i+d<0||i+d>=items.length;b.onclick=()=>move(i,i+d);li.append(b);
        }
        li.ondragstart=e=>{source=i;e.dataTransfer.setData("text/plain",item.id);};
        li.ondragover=e=>{if(source>=0){e.preventDefault();li.classList.add("over");}};
        li.ondragleave=()=>li.classList.remove("over");
        li.ondrop=e=>{e.preventDefault();li.classList.remove("over");move(source,i);source=-1;};
        li.ondragend=()=>{source=-1;for(const row of ranks.children)row.classList.remove("over");};
        ranks.append(li);
      });
    }
    picker.onchange=drawRanks;
    by("rank-reset").onclick=()=>{draft.products[picker.value]=[];drawRanks();previewDraft();say("Default order restored in preview.");};
    function render(){
      drawRanks();
      list.replaceChildren();
      draft.order.forEach((key,i)=>{
        const row=document.createElement("li");row.dataset.key=key;row.draggable=true;
        const handle=document.createElement("span");handle.className="layout-grip";handle.textContent="⋮⋮";handle.setAttribute("aria-hidden","true");row.append(handle);
        const name=document.createElement("span");name.textContent=LABEL[key];row.append(name);
        // Touch and pen drag: the grip suppresses page scroll only while dragging.
        handle.onpointerdown=e=>{
          if(e.pointerType==="mouse")return;
          e.preventDefault();handle.setPointerCapture(e.pointerId);drag=key;row.classList.add("dragging");
        };
        handle.onpointermove=e=>{
          if(drag!==key||!handle.hasPointerCapture(e.pointerId))return;
          list.querySelectorAll(".drop-target").forEach(el=>el.classList.remove("drop-target"));
          const target=document.elementFromPoint(e.clientX,e.clientY)?.closest("li[data-key]");
          if(target&&list.contains(target))target.classList.add("drop-target");
        };
        handle.onpointerup=e=>{
          if(!handle.hasPointerCapture(e.pointerId))return;
          const target=document.elementFromPoint(e.clientX,e.clientY)?.closest("li[data-key]");
          const from=draft.order.indexOf(key),to=target&&list.contains(target)?draft.order.indexOf(target.dataset.key):-1;
          drag=null;if(from>=0&&to>=0){const [item]=draft.order.splice(from,1);draft.order.splice(to,0,item);}render();
        };
        handle.onpointercancel=()=>{drag=null;render();};
        for(const [direction,label] of [[-1,"↑"],[1,"↓"]]){
          const button=document.createElement("button");button.type="button";button.className="mini";button.textContent=label;
          button.setAttribute("aria-label","Move "+LABEL[key]+(direction<0?" up":" down"));
          button.disabled=i+direction<0||i+direction>=draft.order.length;
          button.onclick=()=>{const j=i+direction;[draft.order[i],draft.order[j]]=[draft.order[j],draft.order[i]];render();};
          row.append(button);
        }
        row.ondragstart=e=>{drag=key;e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",key);};
        row.ondragover=e=>{if(drag){e.preventDefault();e.dataTransfer.dropEffect="move";row.classList.add("drop-target");}};
        row.ondragleave=()=>row.classList.remove("drop-target");
        row.ondragend=()=>{drag=null;list.querySelectorAll(".drop-target").forEach(el=>el.classList.remove("drop-target"));};
        row.ondrop=e=>{e.preventDefault();const from=draft.order.indexOf(drag),to=draft.order.indexOf(key);drag=null;if(from>=0&&to>=0){const [item]=draft.order.splice(from,1);draft.order.splice(to,0,item);}render();};
        list.append(row);
      });
      toggle.checked=draft.adaptive;previewDraft();
    }
    async function load(){
      if(loaded||loading)return;loading=true;say("Loading layout…");
      try {
        let current=copyDefault(),readError=false;
        try { current=await readPublished(); } catch(e) { readError=true; }
        let local=null;try{local=localStorage.getItem(LOCAL);}catch{}
        draft=local?normalize(local):current;
        if(local){try{if(!JSON.parse(local)?.products)draft.products=current.products;}catch{}}
        loaded=true;
        if(matchMedia("(max-width:700px)").matches){
          frame.classList.add("mobile");by("layout-desktop").setAttribute("aria-pressed","false");by("layout-mobile").setAttribute("aria-pressed","true");
        }
        frame.src="index.html?layout-preview=1";
        render();sizePreview();
        say(readError?"Published settings unavailable. Showing default preview.":local?"Saved draft loaded.":"Published layout loaded.");
        publish.disabled=!canPublish||readError;
        if(!canPublish)say("Development preview: publishing is disabled; save drafts locally.");
      }catch(e){say("Could not load layout: "+e.message);}
      finally{loading=false;}
    }
    window.addEventListener("message",e=>{if(e.origin===origin&&e.source===frame.contentWindow&&e.data?.type==="solix-layout-ready")previewDraft();});
    frame.addEventListener("load",()=>{sizePreview();previewDraft();});
    document.querySelector('[data-tab="layout"]').addEventListener("click",load);
    toggle.onchange=()=>{draft.adaptive=toggle.checked;previewDraft();};
    const stage=frame.parentElement;
    function sizePreview(){
      if(!stage.clientWidth)return;
      const width=frame.classList.contains("mobile")?Math.min(390,stage.clientWidth):1100, height=760;
      const scale=Math.min(1,stage.clientWidth/width);
      frame.style.width=width+"px";frame.style.height=height+"px";
      frame.style.transform="scale("+scale+")";
      frame.style.left=Math.max(0,(stage.clientWidth-width*scale)/2)+"px";
      stage.style.height=Math.ceil(height*scale)+"px";
    }
    if("ResizeObserver" in window)new ResizeObserver(sizePreview).observe(stage);
    else addEventListener("resize",sizePreview);
    document.querySelector('[data-tab="layout"]').addEventListener("click",sizePreview);
    by("layout-desktop").onclick=()=>{frame.classList.remove("mobile");by("layout-desktop").setAttribute("aria-pressed","true");by("layout-mobile").setAttribute("aria-pressed","false");sizePreview();};
    by("layout-mobile").onclick=()=>{frame.classList.add("mobile");by("layout-desktop").setAttribute("aria-pressed","false");by("layout-mobile").setAttribute("aria-pressed","true");sizePreview();};
    by("layout-save").onclick=()=>{if(!loaded)return;try{localStorage.setItem(LOCAL,JSON.stringify(draft));say("Draft saved on this browser. Live layout unchanged.");}catch{say("Could not save draft in this browser.");}};
    by("layout-reset").onclick=()=>{if(!loaded)return;draft=copyDefault();render();say("Default layout restored in preview only. Save or publish to keep it.");};
    publish.onclick=async()=>{
      if(!loaded||busy||!canPublish)return;
      if(!confirm("Publish this layout to all customers?"))return;
      const payload=JSON.stringify(normalize(draft));busy=true;publish.disabled=true;
      try{
        const {data:auth,error:authError}=await db.auth.getUser();
        if(authError||!auth?.user)throw new Error("Sign in again to publish.");
        const {data,error}=await db.from("settings").upsert({key:KEY,value:payload},{onConflict:"key"}).select("value").single();
        if(error||data?.value!==payload)throw new Error(error?.message||"Publish could not be verified.");
        try{localStorage.removeItem(LOCAL);}catch{}
        say("Layout published successfully.");
      }catch(e){say("Publish failed: "+e.message);}
      finally{busy=false;publish.disabled=!canPublish;}
    };
  }
  window.SolixLayout={normalize,copyDefault};
  document.addEventListener("DOMContentLoaded",()=>{shop();admin();});
})();
