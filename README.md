# Danganronpa RPG (projeto de fãs)

Sistema para Foundry VTT (v12 e v13): RPG de mesa em d20, gratuito, sobre interpretação entre jogadores, investigação e Julgamento de Classe.

Projeto de fãs, sem ligação com a Spike Chunsoft. Danganronpa, Monokuma e os Monokubs pertencem aos seus donos. O repositório não traz imagens nem textos dos jogos.

**Situação:** versão 0.5.0, para testes. Ainda não foi jogada numa mesa.

## Ler o livro

Comece pelo [Sumário](livro/00-sumario.md). São 45 capítulos curtos, do básico ao avançado. O livro do narrador fica separado do livro dos jogadores.

## Instalar pelo Foundry

Na tela inicial, abra **Game Systems**, clique em **Install System** e cole em **Manifest URL**:

```
https://github.com/ViniciusSarinho/Rpg-de-Danganronpa/releases/latest/download/system.json
```

Depois crie um mundo com o sistema **Danganronpa RPG** e aceite criar o livro, os dons e as tabelas. Shift+J abre o Painel do Jogo da Matança. Shift+L abre o **Palco**, a cena como light novel. Shift+V abre a **Voz**.

## Voz por proximidade

A voz usa o Áudio/Vídeo do próprio Foundry, sem outro programa. No mapa, o volume segue a distância, com paredes. No Palco e no Julgamento, todos se ouvem. Na Noite, só quem está na mesma cena particular. O som não é enviado a quem não deve ouvir.

O navegador só libera o microfone em endereço **https** ou em `localhost`. Para hospedar em casa, um túnel como o Cloudflare Tunnel resolve. O passo a passo está em [O Foundry para quem narra](livro/41-foundry-narrador.md).

A voz foi testada com som simulado entre três janelas, no código das versões 12 e 13. Falta o teste com pessoas, em computadores e redes diferentes. Com o LiveKit ou outro módulo de voz, só o volume muda: o som ainda chega a todos os computadores.

**Quem usou a versão 0.4:** o mundo continua funcionando. Só as páginas do Foundry mudaram no livro.

**Quem usou a versão 0.3:** o mundo continua funcionando. Para ler o livro novo (capítulos renumerados, Monokubs na parte do narrador), apague o diário e as tabelas e importe de novo pela aba Narrador do Painel.

**Quem usou a versão 0.2:** o mundo continua funcionando. O atributo Força vira Resiliência sozinho, e todos começam com a Vida cheia. Para ler as regras novas, apague o diário e as tabelas do mundo e importe de novo pela aba Narrador do Painel.

**Quem usou a versão 0.1:** o sistema mudou de nome por dentro, de `ultimo-sinal` para `danganronpa-rpg`. Mundos criados na 0.1 não passam para esta versão. Crie um mundo novo e desinstale o Último Sinal.

## O que testar

1. Criar um aluno, sortear as frases, marcar perícias e responder ao dossiê.
2. Rolar, invocar uma frase, tentar de outro jeito depois de uma falha, sortear o preço de um parcial e inspirar um colega.
3. Rolar **coberto** com duas pessoas conectadas: só o narrador pode ver a perícia e o resultado.
4. Perder Vida, ficar Ferido, chegar a 0, acordar e receber primeiros socorros.
5. Comprar na loja, usar a Máquina MonoMono e dar um presente.
6. Enviar o Cartão da Noite e ler todos na aba Narrador.
7. Fazer uma disputa em segredo: ler alguém, interrogar e insistir num pedido. Na leitura, só quem lê recebe o resultado, e a mesma pessoa não pode ser lida de novo até **Nova cena**.
8. Ganhar e aliviar Desespero. Chegar a 10 e ver o Colapso.
9. Fazer um Plano, rolar os pilares e criar as pistas do caso.
10. Gerar um ambiente, pôr uma pista nele e entregar a alguém, incompleta e depois completa.
11. Com duas pessoas conectadas: iniciativa, levantar a mão, cortar com prova, duelo e votação.
12. Entrar como jogador: o Segredo dos outros, o tipo das pistas, a fase escondida e o Arquivo não publicado não podem aparecer.
13. Desmarcar **Vivo**, criar um Monokub próprio e chamar o Exisal.
14. Pôr retratos na aba **Visual**, abrir o **Palco** para todos e falar por ele: expressões, grito, pensamento, roteiro com clique na caixa.
15. Levar um Local ao Palco, criar pontos com **Editar pontos** e clicar como jogador: olhar, Monokuma escondido e pista.
16. Com três pessoas e fones, ligar a **Voz**: afastar os tokens, fechar uma porta, abrir o Palco e fazer uma cena particular na Noite. Quem está fora não pode ouvir nada.

Achou um erro? Abra uma *issue* com a versão do Foundry, o que você fez e o texto vermelho do console (F12).

## Mudar o jogo

| Quero mudar | Arquivo |
| --- | --- |
| Livro, dons, presentes, loja, eventos, perguntas, preços e motivos | `livro/*.md`, depois `node ferramentas/montar.mjs` |
| Frases e ambientes sorteados | `scripts/conteudo.mjs` |
| Números (graus, limites, ações) | `scripts/regras.mjs`, depois `node testes/simular.mjs` para ver as chances |
| Atributos, perícias, condições, fases e Monokubs | `scripts/config.mjs` |
| Quem ouve quem na voz | `scripts/quem-ouve.mjs` |
| Cores e aparência | `styles/danganronpa.css` |

O sumário, o `livro.json` e o `conteudo.json` são gerados. Não edite à mão.

O livro já importado não muda sozinho: apague o diário do mundo e importe de novo pela aba Narrador do Painel.

## Publicar uma versão

1. Mude `version` no `system.json` e envie.
2. Crie e envie a etiqueta: `git tag v0.3.1` e `git push origin v0.3.1`.

O GitHub confere, monta o zip e publica. Quem já instalou recebe o aviso de atualização no Foundry.
