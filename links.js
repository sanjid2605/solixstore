function storeLink(kind,name,id) {
  const title=String(name).normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,"-").slice(0,100).replace(/^-+|-+$/g,"");
  return "/"+kind+"/"+encodeURIComponent(title||kind)+"-"+String(id).slice(0,8);
}
function listingId(){
  return document.querySelector('meta[name="listing-id"]')?.content || new URLSearchParams(location.search).get("id");
}
function updateListingLink(kind,name,id){
  const url=new URL(location.href);
  url.searchParams.delete("id");
  url.pathname=storeLink(kind,name,id);
  if(url.href!==location.href)history.replaceState(history.state,"",url);
}
