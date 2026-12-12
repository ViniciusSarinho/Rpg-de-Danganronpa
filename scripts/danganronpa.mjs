import { CAMINHO, ID, compat } from "./config.mjs";
import * as dados from "./dados.mjs";
import { registrarFichas } from "./fichas.mjs";
import { abrirPainel, cortarCom, mesa } from "./painel.mjs";
import { ligarCartao, ligarOferta, rolar } from "./rolagem.mjs";
import { carregarConteudo, importarConteudo } from "./conteudo.mjs";

Hooks.once("init", () => {
  game.danganronpa = { mesa, abrirPainel, cortarCom, rolar, importarConteudo };
  Object.assign(CONFIG.Actor.dataModels, { aluno: dados.Aluno, local: dados.Local });
  Object.assign(CONFIG.Item.dataModels, { prova: dados.Prova, objeto: dados.Objeto, dom: dados.Dom, plano: dados.Plano });
  CONFIG.Actor.trackableAttributes = { aluno: { bar: ["esperanca", "desespero"], value: [] }, local: { bar: [], value: [] } };
  mesa.registrar();
  game.settings.register(ID, "importado", { scope: "world", config: false, type: Boolean, default: false });
  registrarFichas();
  game.keybindings.register(ID, "painel", {
    name: "Abrir o Painel do Jogo da Matança", editable: [{ key: "KeyJ", modifiers: ["Shift"] }], onDown: () => { abrirPainel(); return true; }
  });
  compat.loadTemplates([`${CAMINHO}/pontos.hbs`]);

  const ligar = (msg, html) => { ligarCartao(msg, html); ligarOferta(msg, html); };
  if (compat.v13) Hooks.on("renderChatMessageHTML", ligar);
  else Hooks.on("renderChatMessage", (msg, html) => ligar(msg, html[0] ?? html));
});

/** Na v12 os controles são uma lista; na v13, um objeto. */
Hooks.on("getSceneControlButtons", controles => {
  const botao = { name: "us-painel", title: "Painel do Jogo da Matança (Shift+J)", icon: "fa-solid fa-scale-balanced", button: true };
  if (Array.isArray(controles)) controles.find(c => c.name === "token")?.tools.push({ ...botao, onClick: () => abrirPainel() });
  else if (controles.tokens) controles.tokens.tools["us-painel"] = { ...botao, order: 99, onChange: () => abrirPainel() };
});

/** Alunos começam ligados ao token e com imagem própria do tipo. */
Hooks.on("preCreateActor", (ator, d) => {
  const muda = {};
  if (!d.img) muda.img = ator.type === "local" ? "icons/svg/house.svg" : "icons/svg/mystery-man.svg";
  if (ator.type === "aluno") Object.assign(muda, { "prototypeToken.actorLink": true, "prototypeToken.disposition": 0 });
  ator.updateSource(muda);
});
Hooks.on("preCreateItem", (item, d) => {
  const img = { prova: "icons/svg/eye.svg", objeto: "icons/svg/item-bag.svg", dom: "icons/svg/book.svg", plano: "icons/svg/padlock.svg" }[item.type];
  if (!d.img && img) item.updateSource({ img });
});

Hooks.once("ready", async () => {
  mesa.escutar();
  await carregarConteudo();
  if (game.users.activeGM === game.user && !game.settings.get(ID, "importado")) await importarConteudo({ perguntarAntes: true });
});
