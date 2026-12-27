(() => {
  const header=document.querySelector("#header .site-header");
  if(!header)return;
  let field=header.querySelector(".head-search");
  const isShop=!!field;
  if(!field){field=document.createElement("div");field.className="head-search";field.innerHTML='<input type="search" autocomplete="off" enterkeyhint="search">';}
  const input=field.querySelector("input");
  const icon='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.2 15.2 4.8 4.8"/></svg>';
  const cross='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
  const slot=document.createElement("div");
  slot.className="search-slot";
  const wrapper=document.createElement("div");
  wrapper.className="search-inline";
  const action=document.createElement("button");
  action.type="button";action.className="search-expand";action.innerHTML=icon;
  action.setAttribute("aria-label","Search products");
  field.id="expandable-search";
  field.inert=true;
  action.setAttribute("aria-controls",field.id);
  action.setAttribute("aria-expanded","false");
  input.placeholder="Search clothing";
  input.setAttribute("aria-label","Search clothing");
  const clear=document.createElement("button");
  clear.type="button";clear.className="search-clear";clear.innerHTML=cross;
  clear.setAttribute("aria-label","Close search");
  field.append(clear);
  wrapper.append(field,action);
  slot.append(wrapper);
  header.querySelector(".cart-link")?.before(slot);
  header.classList.add("search-enabled");
  let open=false,hovering=false,restoringFocus=false;
  function updateClear(){
    clear.setAttribute("aria-label",input.value?"Clear search":"Close search");
    action.classList.toggle("search-active",!!input.value.trim());
  }
  function setOpen(next,focus=false){
    open=next;
    wrapper.classList.toggle("is-open",open);
    header.classList.toggle("search-open",open);
    field.inert=!open;
    action.setAttribute("aria-expanded",String(open));
    if(!open)field.querySelector("#suggest")?.setAttribute("hidden","");
    if(focus){if(open)input.focus();else {restoringFocus=true;action.focus();restoringFocus=false;}}
    updateClear();
  }
  wrapper.addEventListener("pointerenter",e=>{
    if(e.pointerType==="mouse"||e.pointerType==="pen"){hovering=true;setOpen(true);}
  });
  wrapper.addEventListener("pointerleave",e=>{
    if(e.pointerType==="touch")return;
    hovering=false;
    if(!field.contains(document.activeElement))setOpen(false);
  });
  action.addEventListener("click",()=>{setOpen(true,true);});
  action.addEventListener("focus",()=>{if(!restoringFocus&&action.matches(":focus-visible"))setOpen(true);});
  wrapper.addEventListener("focusout",()=>queueMicrotask(()=>{
    if(!hovering&&!wrapper.contains(document.activeElement))setOpen(false);
  }));
  clear.addEventListener("click",()=>{
    if(input.value){input.value="";input.dispatchEvent(new Event("input",{bubbles:true}));input.focus();}
    else {setOpen(false,true);}
  });
  input.addEventListener("input",updateClear);
  wrapper.addEventListener("keydown",e=>{
    if(e.key==="Escape"){e.preventDefault();setOpen(false,true);}
    if(e.key==="Enter"&&e.target===input){
      if(!isShop){const q=input.value.trim();if(q)location.href="/?search=1&q="+encodeURIComponent(q);}
      else {input.blur();setOpen(false);}
    }
  });
  document.addEventListener("pointerdown",e=>{
    if(open&&!wrapper.contains(e.target))setOpen(false);
  });
  const params=new URLSearchParams(location.search);
  if(isShop&&params.get("search")==="1"){
    setOpen(true,true);
    const q=params.get("q");
    if(q){input.value=q;window.addEventListener("load",()=>input.dispatchEvent(new Event("input",{bubbles:true})),{once:true});}
    const url=new URL(location.href);url.searchParams.delete("search");url.searchParams.delete("q");history.replaceState(history.state,"",url);
  }
})();