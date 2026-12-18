/**
 * Voz por proximidade, em cima do Áudio/Vídeo do próprio Foundry.
 *
 * Duas coisas acontecem para cada par de pessoas. Quem fala corta o envio para quem não deve ouvir:
 * o som nem sai do computador. Quem ouve ajusta o volume pela distância. As regras estão em quem-ouve.mjs.
 *
 * As cenas particulares ficam guardadas só no navegador do narrador. Cada jogador recebe,
 * em mensagem dirigida, apenas com quem ele mesmo fala.
 */
import { CAMINHO, ID } from "./config.mjs";
import { ALCANCE, CENAS, MODOS, modoDaMesa, ordensPara, porNaCena, volumeDoPar } from "./quem-ouve.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const CANAL = `system.${ID}`;
const PASSO = 200;
const INICIAL = () => ({ ligada: false, modo: "auto", alcance: ALCANCE, paredes: true });
const VOZES = { always: "Sempre aberto", activity: "Abre quando você fala", ptt: "Só com a tecla apertada" };
const SO_AUDIO = 1;

const ativos = () => game.users.filter(u => u.active);
const narradores = () => game.users.filter(u => u.isGM && u.active).map(u => u.id);
const nomeDe = id => { const u = game.users.get(id); return u?.character?.name ?? u?.name ?? "?"; };
const seguro = () => !!globalThis.isSecureContext && !!navigator.mediaDevices;

/** O último estado de envio de cada conexão: { trilha, aberto }. */
const envio = new WeakMap();

export const voz = {
  app: null, selo: null, timer: null, ordem: null, particular: { cenas: [], narra: {} }, mics: {}, niveis: {}, ajustada: false,

  get config() { return foundry.utils.mergeObject(INICIAL(), game.settings.get(ID, "voz") ?? {}, { inplace: false }); },
  /** O Áudio/Vídeo do Foundry está ligado neste mundo? */
  get avLigado() { return [1, 3].includes(Number(game.webrtc?.mode ?? 0)); },
  get ligada() { return this.config.ligada; },
  /** Cortar o envio depende do cliente de voz do próprio Foundry. Com outro, como o LiveKit, só o volume muda. */
  get corta() { return game.webrtc?.client?.peers instanceof Map; },
  get modo() { return modoDaMesa({ modo: this.config.modo, fase: game.danganronpa.mesa.estado.fase, palco: game.danganronpa.palco.estado.aberto }); },

  registrar() {
    game.settings.register(ID, "voz", { scope: "world", config: false, type: Object, default: INICIAL(), onChange: () => this.mudou() });
    game.settings.register(ID, "vozCenas", { scope: "client", config: false, type: Object, default: {} });
    const Base = CONFIG.WebRTC?.clientClass;
    if (Base?.prototype?.connectPeer) CONFIG.WebRTC.clientClass = comCorte(Base);
  },

  pronto() {
    game.socket.on(CANAL, (msg, remetente) => msg?.voz && this.receber(msg, remetente));
    if (game.user.isGM) {
      const g = game.settings.get(ID, "vozCenas") ?? {};
      if (g.mundo === game.world.id) this.particular = { cenas: g.cenas ?? [], narra: g.narra ?? {} };
    }
    this.fase = game.danganronpa.mesa.estado.fase;
    Hooks.on("userConnected", (_u, entrou) => { if (entrou) this.distribuir(); this.app?.rendered && this.app.render(); });
    Hooks.on("updateUser", (_u, muda) => { if ("character" in muda) this.mudou(); });
    Hooks.on("rtcSettingsChanged", () => this.avisarMic());
    if (ui.webrtc) {
      // A moldura que acende entregaria quem está falando numa cena particular.
      const acender = ui.webrtc.setUserIsSpeaking.bind(ui.webrtc);
      ui.webrtc.setUserIsSpeaking = (id, fala) => acender(id, fala && this.ouco(id));
    }
    this.mudou();
    this.avisarMic();
    if (game.users.activeGM !== game.user) this.mandar({ voz: "pedir" }, narradores());
  },

  /* ---- Mensagens dirigidas ---- */

  mandar(msg, para) {
    const outros = para.filter(id => id !== game.user.id);
    // O campo "para" protege caso o servidor entregue a todos.
    if (outros.length) game.socket.emit(CANAL, { ...msg, para: outros, usuario: game.user.id }, { recipients: outros });
  },
  receber(msg, remetente) {
    const de = game.users.get(remetente ?? msg.usuario);
    if (!de || (msg.para && !msg.para.includes(game.user.id))) return;
    if (msg.voz === "ordem" && de.isGM && !game.user.isGM) { this.ordem = msg.ordem; return this.passo(); }
    if (!game.user.isGM) return;
    if (msg.voz === "cenas" && de.isGM) { this.particular = msg.particular; this.guardar(); return this.mudou(false); }
    if (msg.voz === "pedir" && game.users.activeGM === game.user) {
      if (de.isGM) this.mandar({ voz: "cenas", particular: this.particular }, [de.id]);
      return this.distribuir();
    }
    if (msg.voz === "mic") { this.mics[de.id] = { seguro: !!msg.seguro, aberto: !!msg.aberto }; this.app?.rendered && this.app.render(); }
  },
  /** Conta ao narrador se o navegador desta pessoa liberou o microfone. */
  avisarMic() {
    const meu = { seguro: seguro(), aberto: !!game.webrtc?.client?.isAudioEnabled?.() };
    this.mics[game.user.id] = meu;
    this.mandar({ voz: "mic", ...meu }, narradores());
    this.app?.rendered && this.app.render();
  },

  /** As ordens de todos, calculadas pelo narrador. */
  ordensDe(u) {
    return ordensPara({ id: u.id, gm: u.isGM }, { usuarios: ativos().map(x => ({ id: x.id, gm: x.isGM })), ...this.particular, silencio: this.modo === "silencio" });
  },
  distribuir() {
    if (!game.user.isGM) return;
    this.ordem = this.ordensDe(game.user);
    if (game.users.activeGM !== game.user) return;
    for (const u of ativos()) if (!u.isGM) this.mandar({ voz: "ordem", ordem: this.ordensDe(u) }, [u.id]);
  },
  guardar() { return game.settings.set(ID, "vozCenas", { mundo: game.world.id, ...this.particular }); },

  /* ---- Mudanças do narrador ---- */

  configurar(muda) { if (game.user.isGM) return game.settings.set(ID, "voz", { ...this.config, ...muda }); },
  async mudarCenas(fn) {
    if (!game.user.isGM) return;
    const p = foundry.utils.deepClone(this.particular);
    fn(p);
    // Um narrador não fica falando com uma cena que acabou.
    for (const n of Object.values(p.narra)) for (const k of ["fala", "ouve"]) if (CENAS.includes(n[k]) && !p.cenas.some(c => c.id === n[k])) n[k] = "todos";
    this.particular = p;
    await this.guardar();
    this.mandar({ voz: "cenas", particular: p }, narradores());
    this.mudou();
  },
  por(id, letra) { return this.mudarCenas(p => { p.cenas = porNaCena(p.cenas, id, letra); }); },
  narrar(muda) { return this.mudarCenas(p => { p.narra[game.user.id] = { fala: "todos", ouve: "todos", ...p.narra[game.user.id], ...muda }; }); },
  encerrar(letra = null) { return this.mudarCenas(p => { p.cenas = letra ? p.cenas.filter(c => c.id !== letra) : []; }); },

  async ligar() {
    if (!game.user.isGM) return;
    if (!seguro()) return ui.notifications.warn("Este endereço não é seguro, e o navegador bloqueia o microfone. Abra o Foundry por https ou por localhost.");
    await this.configurar({ ligada: true });
    if (this.avLigado) return;
    // Sem vídeo: numa cena particular, a câmera mostraria quem está falando.
    game.webrtc.settings.set("world", "mode", SO_AUDIO);
    const Config = foundry.applications.settings?.SettingsConfig ?? globalThis.SettingsConfig;
    return Config?.reloadConfirm?.({ world: true });
  },

  /* ---- Mudanças da mesa ---- */

  /** A fase, o Palco, os ajustes ou as cenas mudaram. */
  mudou(passar = true) {
    if (!game.ready && !game.webrtc) return;
    const fase = game.danganronpa.mesa.estado.fase, antes = this.fase;
    this.fase = fase;
    // A Noite acabou: as cenas particulares também.
    if (passar && antes && antes !== fase && this.particular.cenas.length && game.users.activeGM === game.user
      && modoDaMesa({ fase: antes }) === "silencio" && modoDaMesa({ fase }) !== "silencio") return this.encerrar();
    this.distribuir();
    clearInterval(this.timer);
    if (this.ligada) this.timer = setInterval(() => this.passo(), PASSO);
    this.passo();
    this.app?.rendered && this.app.render();
  },

  /* ---- O que muda no som ---- */

  nivel(id, lado) {
    const par = this.ordem?.pares?.[id];
    if (par) {
      const modo = this.modo, c = this.config;
      return volumeDoPar(par[lado], { modo, alcance: c.alcance, medida: modo === "distancia" && par[lado] === "comum" ? medir(game.user, game.users.get(id), c.paredes) : null });
    }
    // Quem está numa cena não fala com alguém que entrou depois, até o narrador dizer.
    if (this.ordem?.cena) return 0;
    // Sem ordem ainda, espera o narrador. Sem narrador conectado, não há cena particular: vale o modo da mesa.
    return narradores().length ? 0 : volumeDoPar("comum", { modo: this.modo });
  },
  /** A conexão direta com a pessoa se completou? Com outro cliente de voz, não há como saber. */
  conectado(id) { return !this.corta || !!game.webrtc.client.peers.get(id)?.connected; },
  ouco(id) { return id === game.user.id || !this.ligada || (this.niveis[id]?.ouve ?? 0) > 0; },

  passo() {
    if (!this.ligada) {
      if (this.ajustada) for (const u of game.users) if (u.id !== game.user.id) { this.enviar(u.id, true); this.volume(u.id, 1, true); }
      this.ajustada = false;
      this.niveis = {};
      return this.mostrarSelo();
    }
    this.ajustada = true;
    const niveis = {};
    for (const u of ativos()) {
      if (u.id === game.user.id) continue;
      const n = niveis[u.id] = { fala: this.nivel(u.id, "fala"), ouve: this.nivel(u.id, "ouve") };
      const antes = this.niveis[u.id]?.ouve ?? 0;
      this.enviar(u.id, n.fala > 0);
      this.volume(u.id, n.ouve);
      if (!n.ouve && antes) ui.webrtc?.setUserIsSpeaking?.(u.id, false);
    }
    this.niveis = niveis;
    this.mostrarSelo();
  },

  /** Corta ou reabre a trilha do microfone só para uma pessoa, sem refazer a conexão. */
  enviar(id, aberto, cliente = game.webrtc?.client) {
    const conexao = cliente?.peers instanceof Map ? cliente.peers.get(id) : null, fonte = cliente?.localStream;
    if (!conexao?.replaceTrack || !fonte) return;
    for (const trilha of fonte.getAudioTracks()) {
      const e = envio.get(conexao);
      if (e?.trilha === trilha && e.aberto === aberto) continue;
      // A conexão pode estar fechando ou ainda sem a trilha: o próximo passo tenta de novo.
      try { conexao.replaceTrack(trilha, aberto ? trilha : null, fonte); } catch { continue; }
      envio.set(conexao, { trilha, aberto });
    }
  },

  /** O volume escolhido na mesa de som do Foundry continua valendo: a distância só abaixa a partir dele. */
  volume(id, nivel, ja = false) {
    const el = somDe(id);
    if (!el) return;
    const H = foundry.audio.AudioHelper, base = H.volumeToInput(game.webrtc.settings.getUser(id)?.volume ?? 1);
    const alvo = base * nivel, agora = H.volumeToInput(el.volume);
    // Sobe e desce aos poucos, mas o silêncio é na hora.
    const novo = ja || !alvo ? alvo : agora + Math.max(-0.25, Math.min(0.25, alvo - agora));
    const v = Math.min(1, Math.max(0, H.inputToVolume(novo)));
    if (Math.abs(el.volume - v) > 0.0005) el.volume = v;
    // O navegador às vezes pausa um vídeo sem som.
    if (v > 0 && el.paused && el.srcObject) el.play()?.catch(() => {});
  },

  /* ---- O selo: quem ouve você agora ---- */

  resumo() {
    if (!seguro()) return { icone: "fa-microphone-slash", texto: "Microfone bloqueado: abra o Foundry pelo endereço https", alerta: true };
    if (!this.avLigado) return { icone: "fa-microphone-slash", texto: "Falta ligar o Áudio/Vídeo do Foundry", alerta: true };
    const eu = game.webrtc.settings.getUser(game.user.id);
    if (!game.webrtc.client.isAudioEnabled()) return { icone: "fa-microphone-slash", texto: "Sem microfone. Você só ouve", alerta: true };
    const devem = Object.entries(this.niveis).filter(([, n]) => n.fala > 0).map(([id]) => id);
    const quem = devem.filter(id => this.conectado(id)).map(nomeDe), longe = devem.filter(id => !this.conectado(id)).map(nomeDe);
    const cena = this.ordem?.cena ? "Cena particular. " : "";
    if (eu?.muted) return { icone: "fa-microphone-slash", texto: `${cena}Seu microfone está fechado` };
    return { icone: this.ordem?.cena ? "fa-user-secret" : "fa-microphone", texto: cena + (quem.length ? `Ouvem você: ${quem.join(", ")}` : "Ninguém ouve você agora") + (longe.length ? `. Sem conexão de voz: ${longe.join(", ")}` : ""), cena: !!cena };
  },
  mostrarSelo() {
    if (!this.ligada) { this.selo?.remove(); this.selo = null; return; }
    if (!this.selo) {
      this.selo = Object.assign(document.createElement("button"), { type: "button", id: "us-voz-selo", title: "Abrir a Voz (Shift+V)" });
      this.selo.append(document.createElement("i"), document.createElement("span"));
      this.selo.addEventListener("click", () => this.abrir());
    }
    if (!this.selo.isConnected) {
      const lista = document.getElementById("players");
      if (lista) lista.before(this.selo); else document.body.append(this.selo);
      this.selo.classList.toggle("solto", !lista);
    }
    const r = this.resumo(), chave = JSON.stringify(r);
    const linha = this.app?.rendered && this.app.element.querySelector("[data-voz-resumo]");
    if (linha && linha.textContent !== r.texto) linha.textContent = r.texto;
    if (this.selo.dataset.chave === chave) return;
    this.selo.dataset.chave = chave;
    this.selo.firstChild.className = `fa-solid ${r.icone}`;
    this.selo.lastChild.textContent = r.texto;
    this.selo.classList.toggle("alerta", !!r.alerta);
    this.selo.classList.toggle("cena", !!r.cena);
  },

  abrir() {
    this.app ??= new Voz();
    return this.app.render(true);
  }
};

/** O cliente de voz do Foundry, com a conexão nascendo cortada. O passo seguinte abre para quem pode ouvir. */
const comCorte = Base => class VozAVClient extends Base {
  connectPeer(id, ...resto) {
    const conexao = super.connectPeer(id, ...resto);
    if (voz.ligada) voz.enviar(id, false, this);
    return conexao;
  }
  async updateLocalStream() {
    const r = await super.updateLocalStream();
    voz.passo();
    voz.avisarMic();
    return r;
  }
  setUserVideo(id, elemento) {
    if (voz.ligada && id !== game.user.id) elemento.volume = 0;
    return super.setUserVideo(id, elemento);
  }
};

/** O elemento que toca a voz de alguém. O LiveKit usa um só para o áudio. */
function somDe(id) {
  const quadro = ui.webrtc?.getUserVideoElement?.(id);
  return quadro?.closest(".camera-view")?.querySelector("audio.user-microphone-audio") ?? quadro ?? null;
}

/** O personagem de um jogador: o escolhido nele, ou o único aluno que é só dele. */
function personagemDe(u) {
  if (u.character) return u.character;
  const dele = game.actors.filter(a => a.type === "aluno" && a.ownership[u.id] === 3);
  return dele.length === 1 ? dele[0] : null;
}
/** Os tokens de alguém no mapa que a pessoa está vendo, ou no mapa ativo. */
function tokensDe(u) {
  const ator = personagemDe(u);
  if (!ator) return [];
  const vendo = u.id === game.user.id ? canvas?.scene : game.scenes.get(u.viewedScene);
  for (const cena of new Set([vendo, game.scenes.active])) {
    const t = cena?.tokens.filter(x => x.actorId === ator.id) ?? [];
    if (t.length) return t;
  }
  return [];
}
const centro = t => ({ x: t.x + t.width * t.parent.grid.size / 2, y: t.y + t.height * t.parent.grid.size / 2 });

/** Distância entre duas pessoas, pelos tokens mais próximos. */
function medir(a, b, paredes) {
  const ta = tokensDe(a), tb = tokensDe(b);
  if (!ta.length || !tb.length) return null;
  const cena = ta[0].parent;
  if (tb[0].parent !== cena) return { mesma: false };
  let melhor = null;
  for (const x of ta) for (const y of tb) {
    const p = centro(x), q = centro(y), g = cena.grid;
    const metros = Math.hypot((p.x - q.x) / g.size * g.distance, (p.y - q.y) / g.size * g.distance, (x.elevation ?? 0) - (y.elevation ?? 0));
    const parede = paredes && temParede(cena, p, q);
    if (!melhor || (melhor.parede && !parede) || (melhor.parede === parede && metros < melhor.metros)) melhor = { mesma: true, metros, parede };
  }
  return melhor;
}
/** Paredes que seguram som. Porta aberta deixa passar. Só dá para conferir no mapa que está na tela. */
function temParede(cena, p, q) {
  if (!canvas?.ready || canvas.scene !== cena) return false;
  try { return !!CONFIG.Canvas.polygonBackends.sound.testCollision(p, q, { type: "sound", mode: "any" }); } catch { return false; }
}

/** A janela: o jogador vê quem o ouve e escolhe como o microfone abre; o narrador cuida da mesa. */
export class Voz extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "us-voz", classes: ["danganronpa-rpg", "us-voz"], tag: "div",
    window: { title: "Voz", icon: "fa-solid fa-microphone", resizable: true }, position: { width: 520, height: "auto" },
    actions: {
      ligar() { return voz.ligar(); },
      desligar() { return voz.configurar({ ligada: false }); },
      microfone() { return game.webrtc.config.render(true); },
      entrar(_e, alvo) { return voz.narrar({ fala: alvo.dataset.cena, ouve: alvo.dataset.cena }); },
      sair() { return voz.narrar({ fala: "todos", ouve: "todos" }); },
      encerrar(_e, alvo) { return voz.encerrar(alvo.dataset.cena); },
      encerrarTodas() { return voz.encerrar(); }
    }
  };
  static PARTS = { voz: { template: `${CAMINHO}/voz.hbs`, scrollable: [""] } };

  async _prepareContext() {
    const narra = game.user.isGM, c = voz.config, { cenas, narra: escolhas } = voz.particular, minha = escolhas[game.user.id] ?? {};
    const lista = (objeto, atual) => Object.entries(objeto).map(([id, nome]) => ({ id, nome: nome.nome ?? nome, sel: id === atual }));
    const jogadores = ativos().filter(u => !u.isGM);
    const opcoes = { todos: "Todos", ...Object.fromEntries(cenas.map(x => [x.id, `Cena ${x.id}`])) };
    const pessoas = Object.fromEntries(jogadores.map(u => [`u:${u.id}`, `Só ${nomeDe(u.id)}`]));
    return {
      narra, c, seguro: seguro(), av: voz.avLigado, corta: voz.corta || !voz.avLigado, resumo: voz.ligada ? voz.resumo().texto : "",
      modos: lista(MODOS, c.modo), dica: MODOS[c.modo]?.dica, agora: MODOS[voz.modo].nome, auto: c.modo === "auto", distancia: ["auto", "distancia"].includes(c.modo),
      vozes: lista(VOZES, game.webrtc?.settings?.get("client", "voice.mode")),
      fala: lista({ ...opcoes, ...pessoas, ninguem: "Ninguém" }, minha.fala ?? "todos"), ouve: lista({ ...opcoes, ...pessoas, ninguem: "Ninguém" }, minha.ouve ?? "todos"),
      jogadores: narra ? jogadores.map(u => {
        const m = voz.mics[u.id], cena = cenas.find(x => x.gente.includes(u.id))?.id ?? "";
        return { id: u.id, nome: nomeDe(u.id), cenas: [{ id: "", nome: "Fora de cena", sel: !cena }, ...CENAS.map(l => ({ id: l, nome: `Cena ${l}`, sel: l === cena }))],
          mic: !m ? "Sem resposta" : !m.seguro ? "Bloqueado: sem https" : m.aberto ? "Pronto" : "Sem microfone", ruim: !m || !m.seguro || !m.aberto };
      }) : [],
      cenas: cenas.map(x => ({ id: x.id, gente: x.gente.map(nomeDe).join(", "), dentro: minha.fala === x.id && minha.ouve === x.id })),
      fora: (minha.fala ?? "todos") === "todos" && (minha.ouve ?? "todos") === "todos"
    };
  }

  _onRender(contexto, opcoes) {
    super._onRender(contexto, opcoes);
    const ao = (seletor, fn) => { for (const el of this.element.querySelectorAll(seletor)) el.addEventListener("change", () => fn(el)); };
    ao("[name='microfone']", el => game.webrtc.settings.set("client", "voice.mode", el.value));
    if (!game.user.isGM) return;
    ao("[name='modo']", el => voz.configurar({ modo: el.value }));
    ao("[name='alcance']", el => voz.configurar({ alcance: Math.min(100, Math.max(3, Number(el.value) || ALCANCE)) }));
    ao("[name='paredes']", el => voz.configurar({ paredes: el.checked }));
    ao("[name='fala']", el => voz.narrar({ fala: el.value }));
    ao("[name='ouve']", el => voz.narrar({ ouve: el.value }));
    ao("[data-jogador]", el => voz.por(el.dataset.jogador, el.value));
  }
}
