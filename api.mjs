export async function shopApi(request,{db,products,user,mode}){
  const json=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
  const url=new URL(request.url),path=url.pathname.slice(5);
  if(request.method==="GET"&&path==="session")return json({user:user?{name:user.name,email:user.email}:null,mode});
  if(request.method==="GET"&&path==="orders"){
    if(!user)return json({error:"Iniciá sesión para consultar tus pedidos."},401);
    const rows=await db.prepare("SELECT code, total, method, created FROM orders WHERE customer = ? ORDER BY created DESC LIMIT 100").bind(user.id).all();
    return json({orders:rows.results});
  }
  if(request.method!=="POST"||path!=="checkout")return json({error:"No encontramos esa operación."},404);
  const origin=request.headers.get("Origin");
  if(origin&&origin!==url.origin)return json({error:"Origen no válido."},403);
  let form;try{const raw=await request.text();if(raw.length>10000)return json({error:"El pedido es demasiado grande."},413);form=JSON.parse(raw)}catch{return json({error:"Revisá los datos del pedido."},400)}
  const {key,items,name,email,method}=form||{};
  if(!/^[\da-f-]{36}$/i.test(key||"")||!Array.isArray(items)||!items.length||items.length>products.length||!["card","transfer"].includes(method))return json({error:"Revisá los productos y el medio de pago."},400);
  if(typeof name!=="string"||!name.trim()||name.length>64||typeof email!=="string"||email.length>180||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return json({error:"Revisá el nombre y el correo de contacto."},400);
  const seen=new Set(),lines=[];let total=0;
  for(const item of items){
    const p=products.find(p=>p.id===item?.id);
    if(!p||!Number.isInteger(item.qty)||item.qty<1||item.qty>99||seen.has(p.id))return json({error:"Hay cantidades o productos inválidos en el carrito."},400);
    seen.add(p.id);total+=p.price*item.qty;lines.push({id:p.id,qty:item.qty,price:p.price});
  }
  lines.sort((a,b)=>a.id.localeCompare(b.id));
  const snapshot=JSON.stringify(lines),code="NX-"+crypto.randomUUID().slice(0,8).toUpperCase(),created=new Date().toISOString(),owner=user?.id||"";
  await db.prepare("INSERT INTO orders (request_key,code,customer,items,total,method,created) VALUES (?,?,?,?,?,?,?) ON CONFLICT(request_key) DO NOTHING").bind(key,code,owner,snapshot,total,method,created).run();
  const row=await db.prepare("SELECT code,customer,items,total,method,created FROM orders WHERE request_key = ?").bind(key).first();
  if(!row||row.customer!==owner||row.items!==snapshot||row.method!==method)return json({error:"El pedido cambió durante la confirmación. Revisá el carrito y volvé a intentarlo."},409);
  return json({order:{code:row.code,total:row.total,method:row.method,created:row.created}},201);
}
export function hostedUser(request){
  const id=request.headers.get("oai-authenticated-user-id");if(!id)return null;
  const email=request.headers.get("oai-authenticated-user-email")||"",raw=request.headers.get("oai-authenticated-user-full-name")||"";
  let name=raw;if(request.headers.get("oai-authenticated-user-full-name-encoding")==="percent-encoded-utf8"){try{name=decodeURIComponent(raw)}catch{name=""}}
  return {id,name:name||email||"Mi cuenta",email};
}

