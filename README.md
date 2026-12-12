# Último Sinal

Sistema para Foundry VTT (v12 e v13): RPG em d20 de interpretação, mistério e julgamento.

**Situação:** versão 0.1.0, para testes. Ainda não foi jogada numa mesa.

## Instalar pelo Foundry

Na tela inicial, abra **Game Systems**, clique em **Install System** e cole em **Manifest URL**:

```
https://github.com/DONO/REPOSITORIO/releases/latest/download/system.json
```

Troque `DONO/REPOSITORIO` pelo endereço deste repositório. Ele precisa ser público, senão o Foundry não consegue baixar.

Depois crie um mundo com o sistema **Último Sinal** e aceite criar o livro de regras, os dons e as tabelas. Shift+J abre o Painel do Mistério.

## O que testar

1. Criar um participante, sortear as frases e salvar os atributos.
2. Rolar, invocar uma frase e insistir depois de uma complicação.
3. Gerar um ambiente, criar uma prova nele e entregar a alguém.
4. Entrar como jogador: o Segredo dos outros não pode aparecer.
5. Fazer um julgamento com votação e duas pessoas conectadas.

Achou um erro? Abra uma *issue* com a versão do Foundry, o que você fez e o texto vermelho do console (F12).

## Mudar o jogo

| Quero mudar | Arquivo |
| --- | --- |
| Livro de regras | `livro/*.md`, depois `node ferramentas/montar.mjs` |
| Sorteios, dons e ambientes | `scripts/conteudo.mjs` |
| Números (faixas do d20, limites) | `scripts/regras.mjs`, depois `node testes/simular.mjs` para ver as chances |
| Atributos, condições, fases e perguntas | `scripts/config.mjs` |
| Cores e aparência | `styles/ultimo-sinal.css` |

O livro já importado não muda sozinho: apague o diário do mundo e importe de novo pelo Painel.

## Publicar uma versão

1. Mude `version` no `system.json` e envie.
2. Crie e envie a etiqueta: `git tag v0.1.1` e `git push origin v0.1.1`.

O GitHub monta o zip e publica. Quem já instalou recebe o aviso de atualização no Foundry.
