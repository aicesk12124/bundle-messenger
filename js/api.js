// ── DB ──
async function dbQ(table, p={}) {
  let url=`${SUPABASE_URL}/rest/v1/${table}?`;
  if(p.select) url+=`select=${encodeURIComponent(p.select)}&`;
  if(p.order)  url+=`order=${p.order}&`;
  if(p.limit)  url+=`limit=${p.limit}&`;
  if(p.filter) url+=p.filter+'&';
  const r=await fetch(url,{headers:H});
  if(!r.ok) throw new Error(await r.text());
  return r.json();
}
async function dbI(table,data) {
  const r=await fetch(`${SUPABASE_URL}/rest/v1/${table}`,{method:'POST',headers:H,body:JSON.stringify(data)});
  if(!r.ok) throw new Error(await r.text());
  return r.json();
}
async function dbP(table,filter,data) {
  const headers={...H,'Prefer':'return=minimal'};
  const r=await fetch(`${SUPABASE_URL}/rest/v1/${table}?${filter}`,{method:'PATCH',headers,body:JSON.stringify(data)});
  if(!r.ok) throw new Error(await r.text());
}
async function dbD(table,filter) {
  const r=await fetch(`${SUPABASE_URL}/rest/v1/${table}?${filter}`,{method:'DELETE',headers:H});
  if(!r.ok) throw new Error(await r.text());
}

// ── STORAGE ──
async function uploadImg(file) {
  const ext=file.name.split('.').pop().toLowerCase()||'jpg';
  const name=`img_${Date.now()}_${Math.random().toString(36).slice(2,6)}.${ext}`;
  const r=await fetch(`${SUPABASE_URL}/storage/v1/object/${STORAGE_BUCKET}/${name}`,{
    method:'POST',
    headers:{'apikey':SUPABASE_KEY,'Authorization':'Bearer '+SUPABASE_KEY,'Content-Type':file.type,'x-upsert':'true'},
    body:file
  });
  if(!r.ok) throw new Error(await r.text());
  return `${SUPABASE_URL}/storage/v1/object/public/${STORAGE_BUCKET}/${name}`;
}
