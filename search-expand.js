(() => {
  const header=document.querySelector("#header .site-header");
  if(!header)return;
  const field=header.querySelector(".head-search");
  const input=field?.querySelector("#search");
  const icon='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="10.7" cy="10.7" r="6.7"/><path d="m16 16 4.5 4.5"/></svg>';
  const close='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
  const action=document.createElement(input?"button":"a");
  action.className="search-expand";
  action.innerHTML=icon;
  action.setAttribute("aria-label","Search products");
  if(!input){action.href="/?search=1";header.querySelector(".cart-link")?.before(action);header.classList.add("search-enabled");return;}
  action.type="button";
  field.id="expandable-search";
  field.hidden=true;
  action.setAttribute("aria-controls",field.id);
  action.setAttribute("aria-expanded","false");
  input.placeholder="Search clothing and collections";
  input.setAttribute("aria-label","Search clothing");
  header.querySelector(".cart-link")?.before(action);
  header.classList.add("search-enabled");
  function toggle(open,focus=true){
    if(!open)field.querySelector("#suggest")?.setAttribute("hidden","");
    field.hidden=!open;
    action.innerHTML=open?close:icon;
    action.setAttribute("aria-expanded",String(open));
    action.setAttribute("aria-label",open?"Close search":"Search products");
    action.classList.toggle("search-active",!!input.value.trim());
    if(focus){if(open)input.focus();else action.focus();}
  }
  action.addEventListener("click",()=>toggle(field.hidden));
  input.addEventListener("input",()=>action.classList.toggle("search-active",!!input.value.trim()));
  header.addEventListener("keydown",e=>{
    if(field.hidden)return;
    if(e.key==="Escape"){e.preventDefault();toggle(false);}
    if(e.key==="Enter"&&e.target===input){toggle(false);}
  });
  document.addEventListener("pointerdown",e=>{
    if(!field.hidden&&!field.contains(e.target)&&!action.contains(e.target))toggle(false,false);
  });
  if(new URLSearchParams(location.search).get("search")==="1"){
    toggle(true);
    const url=new URL(location.href);url.searchParams.delete("search");history.replaceState(history.state,"",url);
  }
})();
