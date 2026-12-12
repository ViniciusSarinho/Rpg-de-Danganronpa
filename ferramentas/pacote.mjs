/**
 * Prepara dist/pacote, o que vai no zip, e dist/system.json, o endereço de instalação.
 * Uso: node ferramentas/pacote.mjs dono/repositorio v0.2.0
 */
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const [repo, etiqueta] = process.argv.slice(2);
if (!/^[\w.-]+\/[\w.-]+$/.test(repo ?? "") || !/^v\d+\.\d+\.\d+$/.test(etiqueta ?? "")) {
  console.error("Uso: node ferramentas/pacote.mjs dono/repositorio v0.2.0");
  process.exit(1);
}
const raiz = new URL("../", import.meta.url);
const manifesto = JSON.parse(readFileSync(new URL("system.json", raiz), "utf8"));
if (`v${manifesto.version}` !== etiqueta) {
  console.error(`A etiqueta ${etiqueta} não bate com a versão ${manifesto.version} do system.json.`);
  process.exit(1);
}
const url = `https://github.com/${repo}`;
Object.assign(manifesto, {
  url,
  manifest: `${url}/releases/latest/download/system.json`,
  download: `${url}/releases/download/${etiqueta}/danganronpa-rpg.zip`
});
rmSync(new URL("dist/", raiz), { recursive: true, force: true });
mkdirSync(new URL("dist/pacote/", raiz), { recursive: true });
for (const item of ["scripts", "templates", "styles", "lang", "livro", "livro.json", "conteudo.json", "README.md"]) {
  cpSync(fileURLToPath(new URL(item, raiz)), fileURLToPath(new URL(`dist/pacote/${item}`, raiz)), { recursive: true });
}
for (const destino of ["dist/system.json", "dist/pacote/system.json"]) {
  writeFileSync(new URL(destino, raiz), JSON.stringify(manifesto, null, 2) + "\n");
}
console.log(manifesto.manifest);
