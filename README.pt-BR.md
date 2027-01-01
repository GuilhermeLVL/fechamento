# Fechamento

**A mesa do fim do mês: nota, cobrança e pagamento são peças de quebra-cabeça. A máquina só dá baixa quando a conta fecha no centavo.**

[English](README.md) · Português

![Mesa laranja com fileiras de peças de quebra-cabeça que unem nota, cobrança e pagamento. Um painel diz que o cliente pagou só uma parte e pede a decisão](docs/screen.webp)

**[Abra no navegador](https://full-stack-ai-portfolio.vercel.app/projects?p=fechamento)**

## O problema

No fim do mês alguém confere o extrato do banco com o que foi cobrado. O nome chega cortado, dois clientes pagam o mesmo valor, outro paga metade. Casar só pelo valor põe dinheiro na cobrança errada, e ninguém percebe até o cliente reclamar.

## Como funciona

1. Um leitor de imagem tira os campos da nota. O código refaz a soma, o imposto e o dígito do CNPJ, inclusive no formato novo, com letras.
2. A regra exata dá baixa sozinha só quando código, CNPJ ou nome completo batem, o valor fecha no centavo e não existe segunda resposta.
3. Para o que sobra, a semelhança sugere a cobrança mais provável, com os motivos a favor e contra.
4. Uma pessoa aprova, recusa, arrasta o pagamento para outra cobrança ou desfaz.
5. Cada baixa registra qual regra ou pessoa aprovou. Cada linha da trilha leva o SHA-256 da anterior.

## Arquitetura

```mermaid
flowchart LR
  N[Nota em imagem] --> L[OCR no navegador] --> V[Contas da nota e dígito]
  X[Extrato] --> E[Regra exata]
  C[Cobranças] --> E
  V --> E
  E -->|fecha, resposta única| T[(Trilha)]
  E -->|sobrou| S[Semelhança aprendida + método húngaro]
  S --> P((Pessoa decide))
  P --> T
```

## Decisões de projeto

| Decisão | Por quê | O que custa |
| --- | --- | --- |
| O erro caro vem primeiro | Baixa errada é pior que baixa pendente | 42% dos pagamentos ainda chegam a uma pessoa |
| Semelhança só sugere | 77 de 1.906 sugestões apontavam a cobrança errada | Um clique por sugestão |
| Código confere o leitor | O OCR troca B por 8 e Z por 2, e o dígito mostra | Campo duvidoso espera uma pessoa |
| Casar todos de uma vez | O melhor par de um cliente pode tomar o pagamento de outro | Tempo cúbico, folgado para um mês |

## Como foi testado

200 meses gerados, 5.979 pagamentos, com erros plantados. São separados dos 300 meses usados para aprender os pesos.

| | Baixas erradas | Resolvido sem gente |
| --- | --: | --: |
| Só valor igual | 1.050 | 37% |
| Valor igual e data próxima | 506 | 46% |
| Fechamento | 0 | 58% |

Nas imagens, 50 notas foram lidas limpas, giradas, amassadas e borradas. De 1.000 campos, 929 saíram certos e as contas pegaram os outros 71.

O gerador e o motor têm o mesmo autor, então o zero vale para os erros que eu conheço. Um banco de verdade traz outros.

## Como rodar

```bash
npm install
npm start        # http://localhost:3000
npm test
npm run proof    # a tabela acima, em cerca de um segundo
```

## Limites

- Nenhum banco ou sistema contábil está ligado. OFX, CNAB e Open Finance ainda não são lidos.
- Empresas, notas e extrato são inventados.
- A conferência da nota cobre só ISS de 5%.
- Não há modelo de linguagem aqui.

## Arquivos

- `public/motor.js`: gerador, regra exata, semelhança, trilha e prova.
- `public/leitor.js`: o leitor de imagem. Créditos em `public/leitor/CREDITOS.txt`.
- `src/mesa.js`: a mesa em 3D.
- `src/ajustar.mjs`: aprende os pesos da semelhança (`npm run tune`).
- `proof.mjs`: refaz a tabela acima.
