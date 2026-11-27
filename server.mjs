import {createServer} from "node:http";
import {spawn} from "node:child_process";
import {createHash,randomBytes,randomUUID,scrypt,timingSafeEqual} from "node:crypto";
import {DatabaseSync} from "node:sqlite";
import {createReadStream,existsSync,mkdirSync,readFileSync,statSync} from "node:fs";
import {join,resolve,extname} from "node:path";
import {fileURLToPath} from "node:url";
import {promisify} from "node:util";
import {shopApi} from "./api.mjs";

async function localServer(){
const root=fileURLToPath(new URL("./dist/",import.meta.url)),state=process.env.NEXO_DATA_DIR||fileURLToPath(new URL("./.nexo/",import.meta.url));
mkdirSync(state,{recursive:true});
const database=new DatabaseSync(join(state,"store.sqlite"));database.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;");
if(!database.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='orders'").get())database.exec(readFileSync(new URL("./drizzle/0000_orders.sql",import.meta.url),"utf8"));
database.exec(`CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT UNIQUE NOT NULL,salt TEXT NOT NULL,hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,customer TEXT NOT NULL,expires INTEGER NOT NULL);`);
const db={prepare(sql){const stmt=database.prepare(sql);return {bind(...args){return {all:()=>({results:stmt.all(...args)}),first:()=>stmt.get(...args),run:()=>stmt.run(...args)}}}}};
const products=JSON.parse(readFileSync(join(root,"catalog.js"),"utf8").replace(/^const PRODUCTS = /,"").replace(/;\s*$/,""));
const hash=value=>createHash("sha256").update(value).digest("hex");
const hashPassword=promisify(scrypt);
const json=(value,status=200,extra={})=>Response.json(value,{status,headers:{"Cache-Control":"no-store",...extra}});
const sessionToken=req=>/(?:^|;\s*)nexo_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.get("cookie")||"")?.[1]||"";
function getUser(req){const t=sessionToken(req);return t?database.prepare("SELECT a.id,a.name,a.email FROM accounts a JOIN sessions s ON s.customer=a.id WHERE s.token=? AND s.expires>?").get(hash(t),Date.now()):null}
function loginCookie(user){const token=randomBytes(32).toString("hex"),age=60*60*24*14;database.prepare("DELETE FROM sessions WHERE expires<=?").run(Date.now());database.prepare("INSERT INTO sessions VALUES (?,?,?)").run(hash(token),user.id,Date.now()+age*1000);return json({user:{name:user.name,email:user.email}},200,{"Set-Cookie":`nexo_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}`})}
const attempts=new Map();
async function auth(req,route){
  if(req.method!=="POST")return json({error:"Método no admitido."},405);
  if(req.headers.get("origin")&&req.headers.get("origin")!==new URL(req.url).origin)return json({error:"Origen no válido."},403);
  if(route==="logout"){database.prepare("DELETE FROM sessions WHERE token=?").run(hash(sessionToken(req)));return json({ok:true},200,{"Set-Cookie":"nexo_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0"})}
  let data;try{data=await req.json()}catch{return json({error:"Revisá el formulario."},400)}
  const email=typeof data?.email==="string"?data.email.trim().toLowerCase():"",password=data?.password,name=typeof data?.name==="string"?data.name.trim():"";
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>180||typeof password!=="string"||!password||password.length>128)return json({error:"Revisá tu correo y contraseña."},400);
  if(route==="register"&&(password.length<8||!name||name.length>64))return json({error:"Ingresá tu nombre y una contraseña de al menos 8 caracteres."},400);
  const now=Date.now(),prior=attempts.get(email);if(prior?.until>now&&prior.count>=12)return json({error:"Demasiados intentos. Probá en unos minutos."},429);
  attempts.set(email,{count:(prior?.until>now?prior.count:0)+1,until:prior?.until>now?prior.until:now+5*60*1000});
  const record=database.prepare("SELECT * FROM accounts WHERE email=?").get(email);
  if(route==="register"){
    if(record)return json({error:"Ya hay una cuenta con ese correo. Podés iniciar sesión."},409);
    const salt=randomBytes(16).toString("hex"),digest=await hashPassword(password,salt,64),id=randomUUID();
    const result=database.prepare("INSERT INTO accounts VALUES (?,?,?,?,?) ON CONFLICT(email) DO NOTHING").run(id,name,email,salt,digest.toString("hex"));if(!result.changes)return json({error:"Ya hay una cuenta con ese correo."},409);
    attempts.delete(email);return loginCookie({id,name,email});
  }
  const digest=await hashPassword(password,record?.salt||"33d90a67399e57cf55918358047e88ab",64);
  if(!record||!timingSafeEqual(digest,Buffer.from(record.hash,"hex")))return json({error:"El correo o la contraseña son incorrectos."},401);
  attempts.delete(email);return loginCookie(record);
}
const mime={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"text/javascript; charset=utf-8",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".jpg":"image/jpeg",".ttf":"font/ttf",".woff2":"font/woff2",".txt":"text/plain; charset=utf-8"};
const port=Number(process.env.PORT||4173);
const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,`http://${req.headers.host||"localhost"}`),path=decodeURIComponent(url.pathname);
    if(path.startsWith("/api/")){
      const body=[];let bytes=0;for await(const chunk of req){bytes+=chunk.length;if(bytes>12000){res.writeHead(413);res.end();return}body.push(chunk)}
      const request=new Request(url,{method:req.method,headers:req.headers,body:["GET","HEAD"].includes(req.method)?undefined:Buffer.concat(body)});
      const route=path.slice(5),response=["login","register","logout"].includes(route)?await auth(request,route):await shopApi(request,{db,products,user:getUser(request),mode:"local"});
      res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return;
    }
    if(!["HEAD","GET"].includes(req.method)){res.writeHead(405);res.end();return}
    const relpath=path==="/"?"index.html":path.slice(1);
    if(!/^(?:index\.html|styles\.css|app\.js|catalog\.js|assets\/[a-zA-Z0-9_.\/-]+)$/.test(relpath)||relpath.split("/").some(s=>s.startsWith("."))){res.writeHead(404);res.end();return}
    const file=resolve(root,relpath);if(!file.startsWith(root)||!existsSync(file)||!statSync(file).isFile()){res.writeHead(404);res.end();return}
    res.writeHead(200,{"Content-Type":mime[extname(file)]||"application/octet-stream","X-Content-Type-Options":"nosniff","Cache-Control":"no-cache"});if(req.method==="HEAD")res.end();else createReadStream(file).pipe(res);
  }catch(error){console.error("No se pudo procesar la solicitud:",error.name);if(!res.headersSent)res.writeHead(500,{"Content-Type":"application/json"});res.end(JSON.stringify({error:"No se pudo completar la operación. Volvé a intentar."}))}
});
const openPage = process.argv.includes("--open");
server.once("error", error => {
  if (openPage && error.code === "EADDRINUSE") {
    server.listen(0, "127.0.0.1");
    return;
  }
  console.error("No se pudo iniciar NEXO Gear.", error.message);
  process.exitCode = 1;
});
server.once("listening", () => {
  const url = `http://127.0.0.1:${server.address().port}`;
  console.log(`NEXO Gear: ${url}`);
  if (openPage && process.platform === "win32") {
    const browser = spawn("rundll32.exe", ["url.dll,FileProtocolHandler", url], {
      detached: true, windowsHide: true, stdio: "ignore"
    });
    browser.on("error", () => console.log("Abrí la dirección de arriba en tu navegador."));
    browser.unref();
  }
});
server.listen(port, "127.0.0.1");
}
await localServer();

