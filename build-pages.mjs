import { cp, mkdir, readFile, writeFile } from "node:fs/promises";

const root = new URL("./", import.meta.url);
const out = new URL("./dist-pages/", root);
await mkdir(out, { recursive: true });
for (const name of ["app.js", "catalog.js", "styles.css", "assets"]) {
  await cp(new URL("dist/" + name, root), new URL(name, out), { recursive: true });
}
await cp(new URL("pages/demo.js", root), new URL("demo.js", out));
const html = await readFile(new URL("dist/index.html", root), "utf8");
const appScript = '<script defer src="app.js"></script>';
if (!html.includes(appScript)) throw Error("No se encontró el script de la tienda.");
await writeFile(new URL("index.html", out), html.replace(appScript, '<script defer src="demo.js"></script>\n  ' + appScript));
await writeFile(new URL(".nojekyll", out), "");
console.log("Tienda de demostración preparada en dist-pages/.");
