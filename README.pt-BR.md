# Fechamento

**Solte os arquivos do mês, misturados. Ele liga o que fecha no centavo e mostra por que o resto não fechou.**

[English](README.md) · Português · [Español](README.es.md)

![Tela de conciliação: dez casos esperam uma pessoa, cada linha une nota, cobrança e pagamento. O painel diz que o cliente pagou só uma parte e oferece dar baixa no que entrou](docs/screen.webp)

**[Abra no navegador](https://full-stack-ai-portfolio.vercel.app/projects?p=fechamento)**. A tela, a busca e os arquivos exportados falam português, inglês, espanhol e chinês.

## O problema

No fim do mês alguém confere o extrato do banco com o que foi cobrado. O nome chega cortado, dois clientes pagam o mesmo valor, outro paga metade. Casar só pelo valor põe dinheiro na cobrança errada, e ninguém percebe até o cliente reclamar.

## Como funciona

1. Solte arquivos, uma pasta ou um ZIP. Cada um é reconhecido pelo conteúdo, e arquivo repetido não conta duas vezes.
2. O código refaz a soma, o imposto e o dígito do CNPJ, inclusive no formato novo, com letras.
3. A regra exata dá baixa sozinha só quando código, CNPJ ou nome completo batem, o valor fecha no centavo e não existe segunda resposta.
4. Para o que sobra, a semelhança sugere a cobrança mais provável, com os motivos a favor e contra.
5. Uma pessoa aprova, recusa, liga a outra cobrança ou desfaz. Acima de um limite, uma segunda pessoa precisa concordar.
6. O mês sai em planilha, lançamentos contábeis, JSON, relatório para imprimir ou aviso assinado para outro sistema.

Cada passo é um evento na trilha. Cada evento leva o SHA-256 do anterior, então uma linha mexida quebra a corrente.

## Arquitetura

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/architecture.pt-BR-dark.svg">
  <img alt="Os arquivos do mês passam por um leitor para cada formato e as contas são refeitas. A regra exata dá baixa quando tudo fecha no centavo. O que sobra ganha uma sugestão e uma pessoa decide. Tudo vai para a trilha." src="docs/readme/architecture.pt-BR.svg">
</picture>

A tela, a API HTTP e o servidor MCP usam o mesmo núcleo, em `src/nucleo` e `src/ler`.

## O que ele lê

| Grupo | Formatos |
| :-- | :-- |
| Notas do Brasil | NF-e, NFC-e, NFS-e (nacional e de prefeitura), CT-e, eventos de cancelamento e correção |
| Notas de fora | UBL (Peppol), CFDI 4.0 (México), FatturaPA (Itália) |
| Banco | OFX, CNAB 240 e CNAB 400 |
| Planilha | CSV e XLSX. Você confirma as colunas |
| Papel | PDF com texto (DANFE, DACTE, NFS-e, boleto) e foto, por OCR |
| Pacote | ZIP com qualquer um desses |

XML com entidade externa, ZIP bomba, arquivo com senha e o `.xls` antigo são recusados, com o motivo na tela.

## Conexões

**Nenhuma está ligada a uma conta real.** O app também diz isso.

| Estado | Quais |
| :-- | :-- |
| Adaptador escrito e testado contra servidor falso, feito a partir da documentação pública | Omie, Olist Tiny, Focus NFe, API Pix (Banco Central), Pluggy, Stripe |
| Funciona por arquivo | SEFAZ, NFS-e Nacional, qualquer banco com OFX ou CNAB, Peppol |
| Só estudada, sem código | NFe.io, PlugNotas, Nota Gateway, Nuvem Fiscal, Bling, Conta Azul, Belvo, QuickBooks Online, Xero, SAP S/4HANA |

As fontes e a data em que li cada uma estão em [`src/conectores/matriz.ts`](src/conectores/matriz.ts). Os testes de contrato cobrem páginas, limite de pedidos, erro do servidor, queda de rede, token vencido e registro repetido.

## Decisões de projeto

| Decisão | Por quê | O que custa |
| --- | --- | --- |
| O erro caro vem primeiro | Baixa errada é pior que baixa pendente | 42% dos pagamentos ainda chegam a uma pessoa |
| Semelhança só sugere | 77 de 1.906 sugestões apontavam a cobrança errada | Um clique por sugestão |
| O estado sai dos eventos | Desfazer, história e auditoria usam a mesma lista | Tudo é refeito quando o mês abre |
| Agente pergunta antes de escrever | Uma decisão mexe no dinheiro de uma empresa | Um passo a mais por decisão |
| Um leitor para cada formato | Cada banco desloca as colunas do seu jeito | Mais tabelas para manter |

## Padrões usados no código

| Padrão | Onde |
| :-- | :-- |
| O barato e certo primeiro, o duvidoso depois | [`src/nucleo/motor.js`](src/nucleo/motor.js) (`conciliar`) |
| Ligação de registros com pesos aprendidos (Fellegi e Sunter) | `sinais`, `pontuar`, [`src/ajustar.mjs`](src/ajustar.mjs) |
| Melhor par para todos de uma vez (método húngaro) | `hungaro` |
| Estado por eventos, com corrente de hashes | [`src/nucleo/base.ts`](src/nucleo/base.ts) |
| Interface de conector com teste de contrato | [`src/conectores`](src/conectores), [`tests`](tests) |
| OpenAPI gerado a partir das rotas | [`src/servidor/api.ts`](src/servidor/api.ts) |
| Confirmação humana quando um agente escreve | [`src/servidor/mcp.ts`](src/servidor/mcp.ts) |

## Como foi testado

200 meses gerados, 5.979 pagamentos, com erros plantados. São separados dos 300 meses usados para aprender os pesos. Os testes travam estes números.

| | Baixas erradas | Resolvido sem gente |
| --- | --: | --: |
| Só valor igual | 1.050 | 37% |
| Valor igual e data próxima | 506 | 46% |
| Fechamento | 0 | 58% |

| O quê | Resultado |
| :-- | :-- |
| 200 meses escritos em arquivo, lidos e ligados | 6.955 arquivos, 3.541 baixas certas, 0 errada |
| Leitura, 50 arquivos sorteados em cada um de 17 grupos | 19.575 de 19.575 campos |
| PDFs feitos por outra biblioteca | 210 de 216 campos, em 36 arquivos |
| Foto de nota, limpa a amassada | 929 de 1.000 campos, e as contas pegaram os outros 71 |
| Um mês com 514 arquivos, no Node | 4,2 segundos |

O gerador e o leitor têm o mesmo autor, então a nota cheia só vale para os casos que eu conheço. Os PDFs de outra biblioteca são o número mais honesto. As notas geradas passaram nos esquemas públicos de NF-e, NFC-e, NFS-e, CT-e, UBL e CFDI. Detalhes em [`src/provas/terceiros.md`](src/provas/terceiros.md).

## Como rodar

Precisa de Node 22.18 ou mais novo.

```bash
npm install
npm start               # a tela
npm test
npm run proof           # 200 meses, do arquivo à baixa
npm run proof:reading   # leitura, formato por formato
```

### API HTTP

```bash
npm run api:demo        # mês inventado na porta 8787, mostra duas chaves de teste

curl -H "Authorization: Bearer $CHAVE" localhost:8787/v1/pendencias
curl -H "Authorization: Bearer $CHAVE" --data-binary @nota.xml "localhost:8787/v1/arquivos?nome=nota.xml"
```

O contrato está em [`docs/openapi.json`](docs/openapi.json). Para o seu mês, copie `.env.example` para `.env` e rode `node --env-file=.env src/servidor/api.ts`.

### Servidor MCP

Ele conversa com a API, então valem as mesmas chaves, a mesma trilha e a regra das duas pessoas.

```json
{
  "mcpServers": {
    "fechamento": {
      "command": "node",
      "args": ["/caminho/fechamento/src/servidor/mcp.ts"],
      "env": { "FECHAMENTO_URL": "http://127.0.0.1:8787", "FECHAMENTO_CHAVE": "sua chave" }
    }
  }
}
```

Ler é livre. Para decidir ou desfazer, ele pergunta à pessoa, na janela do próprio cliente ou com um código de uso único. `FECHAMENTO_PASTA` libera o envio de arquivos de uma pasta.

## Limites

- Nenhuma conta real de banco, fisco ou ERP foi testada.
- Empresas, notas e extrato são inventados.
- Uma empresa e um mês por vez.
- Multa (2% mais 1% ao mês), taxa do cartão e do aplicativo estão fixas no código.
- A tela não guarda nada depois que a aba fecha. A API guarda o mês em disco.
- A trilha mostra a linha mexida. Quem reescrever a corrente inteira só é pego comparando o selo final com o relatório impresso.
- NFS-e de prefeitura e a nota italiana não foram conferidas com esquema oficial.
- Não há modelo de linguagem aqui. O servidor MCP serve para você ligar o seu.

## Arquivos

- `src/nucleo`: regra, semelhança, eventos, busca e saídas.
- `src/ler`: um leitor para cada formato.
- `src/conectores`: adaptadores, servidores falsos e o mapa de conexões.
- `src/tela`: a tela no navegador.
- `src/servidor`: API e MCP.
- `src/provas`: as medidas acima.
- [`docs/journal-layout.md`](docs/journal-layout.md): leiaute dos lançamentos.
- [`docs/flows.pt-BR.md`](docs/flows.pt-BR.md): os fluxos, com erro e cancelamento.

## Licença

[MIT](LICENSE). Feito por [Guilherme Pinheiro de Oliveira](https://full-stack-ai-portfolio.vercel.app/). O OCR, o leitor de PDF e as letras têm licença própria, listada em `public/leitor/CREDITOS.txt`.
