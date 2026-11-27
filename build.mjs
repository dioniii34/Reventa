import {readFileSync,writeFileSync,readdirSync,mkdirSync,copyFileSync} from "node:fs";
import {join,extname} from "node:path";
import {fileURLToPath} from "node:url";

function build(){
const root=fileURLToPath(new URL("./dist/",import.meta.url));
const extensions={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"text/javascript; charset=utf-8",".svg":"image/svg+xml",".webp":"image/webp",".ttf":"font/ttf",".txt":"text/plain; charset=utf-8",".jpg":"image/jpeg",".png":"image/png",".woff2":"font/woff2"};
const files={};
function add(relative){const data=readFileSync(join(root,relative)),extension=extname(relative);files["/"+relative]={type:extensions[extension],base64:data.toString("base64")}}
for(const name of ["index.html","app.js","catalog.js","styles.css"])add(name);
function directory(dir){for(const entry of readdirSync(join(root,dir),{withFileTypes:true})){const path=dir+"/"+entry.name;if(entry.isDirectory())directory(path);else if(extensions[extname(entry.name)])add(path)}}
directory("assets");
const products=JSON.parse(readFileSync(join(root,"catalog.js"),"utf8").replace(/^const PRODUCTS = /,"").replace(/;\s*$/,""));
for(const product of products){if(!files["/assets/products/"+product.file])throw Error("Falta la imagen de "+product.name)}
const api=readFileSync(new URL("./api.mjs",import.meta.url),"utf8").replace(/^export /gm,"");
const worker=`${api}\nconst products=${JSON.stringify(products)};\nconst files=${JSON.stringify(files)};\nexport default {async fetch(request, env){\nconst url=new URL(request.url);\ntry{\nif(url.pathname.startsWith("/api/"))return await shopApi(request,{db:env.DB,products,user:hostedUser(request),mode:"hosted"});\nif(!["GET","HEAD"].includes(request.method))return new Response(null,{status:405});\nconst file=files[url.pathname==="/"?"/index.html":url.pathname];if(!file)return new Response("Página no encontrada",{status:404});\nconst body=request.method==="HEAD"?null:Uint8Array.from(atob(file.base64),c=>c.charCodeAt(0));\nreturn new Response(body,{headers:{"Content-Type":file.type,"X-Content-Type-Options":"nosniff","Cache-Control":url.pathname.startsWith("/assets/")?"public, max-age=3600":"no-cache"}});\n}catch{return Response.json({error:"No se pudo completar la operación. Volvé a intentar."},{status:500})}\n}};\n`;
mkdirSync(join(root,"server"),{recursive:true});writeFileSync(join(root,"server","index.js"),worker);
mkdirSync(join(root,".openai"),{recursive:true});copyFileSync(new URL("./.openai/hosting.json",import.meta.url),join(root,".openai","hosting.json"));
console.log(`${Object.keys(files).length} recursos y ${products.length} productos preparados.`);
}
build();

