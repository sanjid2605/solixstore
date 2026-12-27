import {readCombo,productOffer,offerLabel} from "./combo.js?v=auto11";
export async function loadOffers(db){return readCombo(db);}
export function badge(rules,p){
  const r=productOffer(rules,p);
  return r&&!p.is_stock_out?'<span class="auto-combo-badge">'+offerLabel(r)+'</span>':"";
}
export function attachDetail(root,rules,p){
  const r=productOffer(rules,p);
  if(!r||p.is_stock_out)return;
  const wrap=document.createElement("div");wrap.className="auto-combo-detail";
  wrap.innerHTML='<strong>'+offerLabel(r)+'</strong><span>Automatic combo discount · '+money(r.pairDiscount)+' / pair</span><button type="button">Terms & Conditions for Combo Offer</button>';
  const dialog=document.createElement("dialog");dialog.className="auto-combo-dialog";
  dialog.innerHTML='<h3>Combo Offer Terms & Conditions</h3><ul lang="bn"><li>অফারের অন্তর্ভুক্ত যেকোনো দুটি পণ্যে এক জোড়া হবে। একই বা ভিন্ন ডিজাইন ও সাইজ নেওয়া যাবে।</li><li>কমপক্ষে '+r.minPairs+' জোড়া ('+(2*r.minPairs)+'টি পণ্য) নিতে হবে। প্রতি পূর্ণ জোড়ায় '+money(r.pairDiscount)+' ছাড়।</li><li>জোড়ার বাইরে থাকা পণ্যে নিয়মিত দাম প্রযোজ্য। Cart ও Checkout-এ স্বয়ংক্রিয় ছাড় পাবেন।</li><li>কম্বো ছাড়ের সঙ্গে কুপন ব্যবহার করা যাবে না।</li>'+String(r.terms||"").split(/\r?\n/).filter(t=>t.trim()).map(t=>'<li>'+esc(t)+'</li>').join("")+'</ul><button type="button" class="btn btn-primary">Close</button>';
  wrap.append(dialog);
  wrap.querySelector("button").onclick=()=>dialog.showModal();
  dialog.querySelector("button").onclick=()=>dialog.close();
  root.querySelector(".price")?.after(wrap);
}
