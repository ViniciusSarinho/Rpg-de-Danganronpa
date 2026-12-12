# Danganronpa RPG (projeto de fãs)

Sistema para Foundry VTT (v12 e v13): RPG de mesa em d20, gratuito, sobre interpretação entre jogadores, investigação e Julgamento de Classe.

Projeto de fãs, sem ligação com a Spike Chunsoft. Danganronpa, Monokuma e os Monokubs pertencem aos seus donos. O repositório não traz imagens nem textos dos jogos.

**Situação:** versão 0.2.0, para testes. Ainda não foi jogada numa mesa.

## Ler o livro

Comece pelo [Sumário](livro/00-sumario.md). São 31 capítulos curtos, do básico ao avançado.

## Instalar pelo Foundry

Na tela inicial, abra **Game Systems**, clique em **Install System** e cole em **Manifest URL**:

```
https://github.com/ViniciusSarinho/Rpg-de-Danganronpa/releases/latest/download/system.json
```

Depois crie um mundo com o sistema **Danganronpa RPG** e aceite criar o livro, os dons e as tabelas. Shift+J abre o Painel do Jogo da Matança.

**Quem usou a versão 0.1:** o sistema mudou de nome por dentro, de `ultimo-sinal` para `danganronpa-rpg`. Mundos criados na 0.1 não passam para esta versão. Crie um mundo novo e desinstale o Último Sinal.

## O que testar

1. Criar um aluno, sortear as frases, marcar perícias e responder ao dossiê.
2. Rolar, invocar uma frase, insistir depois de uma falha e inspirar um colega.
3. Ganhar e aliviar Desespero. Chegar a 10 e ver o Colapso.
4. Fazer um Plano, rolar os pilares e criar as pistas do caso.
5. Gerar um ambiente, pôr uma pista nele e entregar a alguém, incompleta e depois completa.
6. Com duas pessoas conectadas: iniciativa, levantar a mão, cortar com prova, duelo e votação.
7. Entrar como jogador: o Segredo dos outros, o tipo das pistas e o Arquivo não publicado não podem aparecer.
8. Desmarcar **Vivo** e jogar como Monokub.

Achou um erro? Abra uma *issue* com a versão do Foundry, o que você fez e o texto vermelho do console (F12).

## Mudar o jogo

| Quero mudar | Arquivo |
| --- | --- |
| Livro, dons, presentes, motivos e pista aleatória | `livro/*.md`, depois `node ferramentas/montar.mjs` |
| Frases e ambientes sorteados | `scripts/conteudo.mjs` |
| Números (graus, limites, ações) | `scripts/regras.mjs`, depois `node testes/simular.mjs` para ver as chances |
| Atributos, perícias, condições, fases e Monokubs | `scripts/config.mjs` |
| Cores e aparência | `styles/danganronpa.css` |

O sumário, o `livro.json` e o `conteudo.json` são gerados. Não edite à mão.

O livro já importado não muda sozinho: apague o diário do mundo e importe de novo pela aba Narrador do Painel.

## Publicar uma versão

1. Mude `version` no `system.json` e envie.
2. Crie e envie a etiqueta: `git tag v0.2.1` e `git push origin v0.2.1`.

O GitHub confere, monta o zip e publica. Quem já instalou recebe o aviso de atualização no Foundry.
