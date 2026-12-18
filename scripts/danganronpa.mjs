import { CAMINHO, ID, compat } from "./config.mjs";
import * as dados from "./dados.mjs";
import { registrarFichas } from "./fichas.mjs";
import { abrirPainel, atualizarPainel, cortarCom, mesa } from "./painel.mjs";
import { ligarCartao, ligarOferta, rolar } from "./rolagem.mjs";
import { carregarConteudo, importarConteudo } from "./conteudo.mjs";
import { palco } from "./palco.mjs";
import { voz } from "./voz.mjs";

Hooks.once("init", () => {
  game.danganronpa = { mesa, palco, abrirPainel, abrirPalco: () => palco.abrir(), voz, abrirVoz: () => voz.abrir(), cortarCom, rolar, importarConteudo };
  Object.assign(CONFIG.Actor.dataModels, { aluno: dados.Aluno, local: dados.Local });
  Object.assign(CONFIG.Item.dataModels, { prova: dados.Prova, objeto: dados.Objeto, dom: dados.Dom, plano: dados.Plano });
  CONFIG.Actor.trackableAttributes = { aluno: { bar: ["vida", "esperanca", "desespero"], value: [] }, local: { bar: [], value: [] } };
  mesa.registrar();
  palco.registrar();
  voz.registrar();
  game.settings.register(ID, "importado", { scope: "world", config: false, type: Boolean, default: false });
  registrarFichas();
  game.keybindings.register(ID, "painel", {
    name: "Abrir o Painel do Jogo da Matança", editable: [{ key: "KeyJ", modifiers: ["Shift"] }], onDown: () => { abrirPainel(); return true; }
  });
  game.keybindings.register(ID, "palco", {
    name: "Abrir o Palco (modo light novel)", editable: [{ key: "KeyL", modifiers: ["Shift"] }], onDown: () => { palco.abrir(); return true; }
  });
  game.keybindings.register(ID, "voz", {
    name: "Abrir a Voz (microfone e cenas particulares)", editable: [{ key: "KeyV", modifiers: ["Shift"] }], onDown: () => { voz.abrir(); return true; }
  });
  compat.loadTemplates([`${CAMINHO}/pontos.hbs`]);

  const ligar = (msg, html) => { ligarCartao(msg, html); ligarOferta(msg, html); };
  if (compat.v13) Hooks.on("renderChatMessageHTML", ligar);
  else Hooks.on("renderChatMessage", (msg, html) => ligar(msg, html[0] ?? html));
});

/** Na v12 os controles são uma lista; na v13, um objeto. */
Hooks.on("getSceneControlButtons", controles => {
  const botao = { name: "us-painel", title: "Painel do Jogo da Matança (Shift+J)", icon: "fa-solid fa-scale-balanced", button: true };
  const outro = { name: "us-palco", title: "Palco: a cena como light novel (Shift+L)", icon: "fa-solid fa-masks-theater", button: true };
  const som = { name: "us-voz", title: "Voz: microfone, distância e cenas particulares (Shift+V)", icon: "fa-solid fa-microphone", button: true };
  if (Array.isArray(controles)) controles.find(c => c.name === "token")?.tools.push({ ...botao, onClick: () => abrirPainel() }, { ...outro, onClick: () => palco.abrir() }, { ...som, onClick: () => voz.abrir() });
  else if (controles.tokens) {
    controles.tokens.tools["us-painel"] = { ...botao, order: 99, onChange: () => abrirPainel() };
    controles.tokens.tools["us-palco"] = { ...outro, order: 100, onChange: () => palco.abrir() };
    controles.tokens.tools["us-voz"] = { ...som, order: 101, onChange: () => voz.abrir() };
  }
});

/** Alunos começam ligados ao token e com imagem própria do tipo. */
Hooks.on("preCreateActor", (ator, d) => {
  const muda = {};
  if (!d.img) muda.img = ator.type === "local" ? "icons/svg/house.svg" : "icons/svg/mystery-man.svg";
  if (ator.type === "aluno") Object.assign(muda, { "prototypeToken.actorLink": true, "prototypeToken.disposition": 0 });
  ator.updateSource(muda);
});
/**
 * A Vida cuida de si: cheia, volta a acompanhar a Resiliência. Em 0, a pessoa desmaia
 * e, ao acordar, fica com 1 de Vida e Exausta.
 */
Hooks.on("preUpdateActor", (ator, muda) => {
  if (ator.type !== "aluno") return;
  const ler = c => foundry.utils.getProperty(muda, `system.${c}`), por = (c, v) => foundry.utils.setProperty(muda, `system.${c}`, v);
  const s = ator.system, vida = ler("vida.value");
  if (Number.isFinite(vida)) {
    if (vida <= 0) por("condicoes.inconsciente", true);
    else if (vida >= s.vida.max) por("vida.value", null);
  } else if (vida === undefined && s.condicoes.inconsciente && ler("condicoes.inconsciente") === false) {
    por("condicoes.exausto", true);
    if (s.vida.value === 0) por("vida.value", 1);
  }
});
Hooks.on("updateActor", ator => { if (ator.type === "aluno") atualizarPainel(); });
Hooks.on("preCreateItem", (item, d) => {
  const img = { prova: "icons/svg/eye.svg", objeto: "icons/svg/item-bag.svg", dom: "icons/svg/book.svg", plano: "icons/svg/padlock.svg" }[item.type];
  if (!d.img && img) item.updateSource({ img });
});

Hooks.on("createChatMessage", msg => palco.aoCriarMensagem(msg));

Hooks.once("ready", async () => {
  mesa.escutar();
  palco.pronto();
  voz.pronto();
  await carregarConteudo();
  if (game.users.activeGM === game.user && !game.settings.get(ID, "importado")) await importarConteudo({ perguntarAntes: true });
});
