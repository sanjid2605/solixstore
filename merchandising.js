async function loadMerchandising(){
 const panel=$('tab-merch');
 if(panel.querySelector('form'))return;
 panel.textContent='Loading collection settings…';
 try{
 const [config,products]=await Promise.all([Collections.read(),Collections.catalog()]);
 const key=Collections.key;
 let raw=config.raw;
 panel.innerHTML=`<form id="merch-form">
 <h2>Storefront</h2><p class="hint">Changes apply when you save. Existing prices, inventory and gallery order stay unchanged.</p>
 <h3>Homepage display</h3><p class="hint">Choose either, both or neither. When both are on, the original banner appears first. Manage its images and size in the Banner tab.</p>
 <div class="switches">${Object.entries(Collections.labels).map(([k,title])=>`${k==='styles'?'</div><h3>Shopping features</h3><div class="switches">':''}<label><input type="checkbox"  name="${k}" ${config.features[k]?'checked':''}> ${title}</label>`).join('')}</div>
 <h3>Homepage slideshow</h3><p class="hint">Choose up to three products and gallery photos. Leave all slots automatic for a rotating selection of available items. Unavailable products are skipped.</p>
 <div id="slides-editor"></div>
 <h3>Clothing categories</h3><p class="hint">Type the same category on multiple products to group them. Leave blank for the suggested category. The first three available categories get photo tiles.</p>
 <input type="search" id="merch-search" placeholder="Find a product" aria-label="Find a product">
 <datalist id="suggested-groups">${[...new Set(['Hoodies','T-shirts','Shirts','Outerwear','Bottoms','Jerseys','Accessories',...Object.values(config.groups)])].map(c=>`<option value="${esc(c)}"></option>`).join('')}</datalist>
 ${products.map((p,i)=>`<label class="group-editor"><img loading="lazy" alt="" src="${esc(p.image_url||'')}"><span>${esc(p.name)}</span><input list="suggested-groups" id="group-${i}" maxlength="35" value="${esc(config.groups[p.id]||'')}" placeholder="${esc(Collections.category(p))}"></label>`).join('')}
 <div class="merch-save"><button class="btn btn-primary" type="submit">Save storefront</button> <span id="merch-status" role="status"></span></div></form>`;
 const form=$('merch-form');
 $('merch-search').oninput=e=>panel.querySelectorAll('.group-editor').forEach((row,i)=>row.hidden=!products[i].name.toLowerCase().includes(e.target.value.trim().toLowerCase()));
 const editors=[0,1,2].map(i=>{
  const initial=config.slides[i]||{};
  const row=document.createElement('div');row.className='slide-editor';
  row.innerHTML=`<select aria-label="Slide ${i+1}"><option value="">Automatic / unused</option>${products.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}${p.is_stock_out||!Number(p.total_stock)?' (out of stock)':''}</option>`).join('')}</select><div></div><input maxlength="42" placeholder="Optional headline" aria-label="Slide headline" value="${esc(initial.title||'')}">`;
  $('slides-editor').append(row);
  const select=row.querySelector('select'),photos=row.querySelector('div');
  select.value=initial.id||'';
  function draw(){
   const p=products.find(p=>p.id===select.value);
   photos.innerHTML=(p?.photos||[]).map((u,j)=>`<label><input type="radio" name="photo${i}" value="${esc(u)}" ${(p.photos.includes(initial.url)?u===initial.url:j===0)?'checked':''}><img src="${esc(u)}" alt="Photo ${j+1}"></label>`).join('');
  }
  select.onchange=draw;draw();
  return ()=>({id:select.value,url:photos.querySelector(':checked')?.value||'',title:row.querySelector('input[maxlength]').value.trim()});
 });
 form.onsubmit=async e=>{
  e.preventDefault();
  const button=form.querySelector('button[type=submit]'),status=$('merch-status');
  button.disabled=true;status.textContent='Saving…';
  const features=Object.fromEntries(Object.keys(Collections.labels).map(k=>[k,form.elements.namedItem(k).checked]));
  const groups={};products.forEach((p,i)=>{const value=$('group-'+i).value.trim();if(value)groups[p.id]=value});
  const slides=editors.map(get=>get());
  const value=JSON.stringify({features,groups,slides});
  try{
   const table=db.from('settings');
   const result=raw?await table.update({value}).eq('key',key).eq('value',raw).select('key').single():await table.insert({key,value}).select('key').single();
   if(result.error)throw result.error;
   raw=value;status.textContent='Saved. Refresh the store to see changes.';
  }catch(error){status.textContent='Not saved. '+(error.message||'Check access or reload before retrying.')}
  finally{button.disabled=false}
 };
 }catch{panel.textContent='Could not load storefront controls. Reopen this tab to retry.'}
}
