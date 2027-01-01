# Fechamento

**Drop the month's files, all mixed up. It links what closes to the cent and shows why the rest did not.**

English · [Português](README.pt-BR.md) · [Español](README.es.md)

![Reconciliation screen: ten cases waiting for a person, each row joining invoice, charge and payment. The panel says a client paid only part and offers to settle what came in](docs/screen.webp)

**[Try it in the browser](https://full-stack-ai-portfolio.vercel.app/projects?p=fechamento)**. The screen, the search and the exported files speak English, Portuguese, Spanish and Chinese. The sample files are Brazilian, in Portuguese.

## The problem

At the end of the month someone matches the bank statement against what was billed. Names arrive cut short, two clients pay the same amount, someone pays half. Matching by amount alone puts money on the wrong charge, and nobody notices until the client complains.

## How it works

1. Drop files, a folder or a ZIP. Each one is recognized by its content, and a repeated file does not count twice.
2. Code redoes the sum, the tax and the CNPJ check digit, including the new format with letters.
3. The exact rule settles alone, and only when code, CNPJ or full name agree, the amount closes to the cent and there is no second answer.
4. For what is left, a similarity match suggests the most likely charge, with the reasons for and against.
5. A person approves, refuses, links to another charge or undoes. Above a limit, a second person must agree.
6. The month leaves as a spreadsheet, journal entries, JSON, a printable report or a signed webhook.

Every step is an event in a trail. Each event carries the SHA-256 of the one before, so a changed line breaks the chain.

## Architecture

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/architecture-dark.svg">
  <img alt="The month's files go through one reader per format and the math is checked. The exact rule settles when everything closes to the cent. What is left gets a suggestion and a person decides. Everything lands in the audit trail." src="docs/readme/architecture.svg">
</picture>

The browser app, the HTTP API and the MCP server share the same core, in `src/nucleo` and `src/ler`.

## What it reads

| Group | Formats |
| :-- | :-- |
| Brazilian invoices | NF-e, NFC-e, NFS-e (national and city layouts), CT-e, cancellation and correction events |
| Invoices from abroad | UBL (Peppol), CFDI 4.0 (Mexico), FatturaPA (Italy) |
| Bank | OFX, CNAB 240 and CNAB 400 |
| Spreadsheets | CSV and XLSX. You confirm the columns |
| Paper | PDF with text (DANFE, DACTE, NFS-e, bank slip) and photos, by OCR |
| Package | ZIP with any of these |

XML with external entities, ZIP bombs, password-protected files and the old `.xls` are refused, with the reason on screen.

## Connections

**None of them is connected to a real account.** The app says so too.

| State | Which |
| :-- | :-- |
| Adapter written and tested against a fake server built from the public docs | Omie, Olist Tiny, Focus NFe, Pix API (Central Bank of Brazil), Pluggy, Stripe |
| Works through files | SEFAZ, national NFS-e, any bank with OFX or CNAB, Peppol |
| Studied only, no code | NFe.io, PlugNotas, Nota Gateway, Nuvem Fiscal, Bling, Conta Azul, Belvo, QuickBooks Online, Xero, SAP S/4HANA |

The sources and the date I read each one are in [`src/conectores/matriz.ts`](src/conectores/matriz.ts). The contract tests cover paging, rate limits, server errors, dropped network, expired tokens and repeated records.

## Design decisions

| Decision | Why | What it costs |
| --- | --- | --- |
| The expensive error comes first | A wrong settlement is worse than a pending one | 42% of payments still reach a person |
| Similarity only suggests | 77 of 1,906 suggestions pointed to the wrong charge | One click per suggestion |
| State comes from events | Undo, history and audit use the same list | Everything is rebuilt when the month opens |
| Agents ask before writing | A decision moves a company's money | One more step per decision |
| One reader per format | Each bank shifts the columns its own way | More tables to maintain |

## Patterns used in the code

| Pattern | Where |
| :-- | :-- |
| Cheap and certain first, doubtful later | [`src/nucleo/motor.js`](src/nucleo/motor.js) (`conciliar`) |
| Record linkage with learned weights (Fellegi and Sunter) | `sinais`, `pontuar`, [`src/ajustar.mjs`](src/ajustar.mjs) |
| Best match for everyone at once (Hungarian method) | `hungaro` |
| Event sourcing with a hash chain | [`src/nucleo/base.ts`](src/nucleo/base.ts) |
| Connector interface with contract tests | [`src/conectores`](src/conectores), [`tests`](tests) |
| OpenAPI generated from the routes | [`src/servidor/api.ts`](src/servidor/api.ts) |
| Human confirmation for agent writes | [`src/servidor/mcp.ts`](src/servidor/mcp.ts) |

## How it was tested

200 generated months, 5,979 payments, with planted errors. They are separate from the 300 months used to learn the weights. The tests lock these numbers.

| | Wrong settlements | Settled with nobody involved |
| --- | --: | --: |
| Same amount only | 1,050 | 37% |
| Same amount, close date | 506 | 46% |
| Fechamento | 0 | 58% |

| What | Result |
| :-- | :-- |
| 200 months written as files, read and settled | 6,955 files, 3,541 settled right, 0 wrong |
| Reading, 50 drawn files for each of 17 groups | 19,575 of 19,575 fields |
| PDFs made by another library | 210 of 216 fields, in 36 files |
| Invoice photos, clean to crumpled | 929 of 1,000 fields, and the checks caught the other 71 |
| A month with 514 files, in Node | 4.2 seconds |

The generator and the reader have the same author, so the full score only covers the cases I know. The PDFs from another library are the more honest number. Generated invoices were checked against the public schemas of NF-e, NFC-e, NFS-e, CT-e, UBL and CFDI. Details in [`src/provas/terceiros.md`](src/provas/terceiros.md).

## Run it

Needs Node 22.18 or newer.

```bash
npm install
npm start               # the app
npm test
npm run proof           # 200 months, from file to settlement
npm run proof:reading   # reading, format by format
```

### HTTP API

```bash
npm run api:demo        # made-up month on port 8787, prints two test keys

curl -H "Authorization: Bearer $KEY" localhost:8787/v1/pendencias
curl -H "Authorization: Bearer $KEY" --data-binary @invoice.xml "localhost:8787/v1/arquivos?nome=invoice.xml"
```

The contract is in [`docs/openapi.json`](docs/openapi.json). For your own month, copy `.env.example` to `.env` and run `node --env-file=.env src/servidor/api.ts`.

### MCP server

It talks to the API, so the same keys, trail and two-person rule apply.

```json
{
  "mcpServers": {
    "fechamento": {
      "command": "node",
      "args": ["/path/to/fechamento/src/servidor/mcp.ts"],
      "env": { "FECHAMENTO_URL": "http://127.0.0.1:8787", "FECHAMENTO_CHAVE": "your key" }
    }
  }
}
```

Reading is free. To decide or undo, it asks the person, in the client's own window or with a one-use code. `FECHAMENTO_PASTA` allows sending files from one folder.

## Limits

- No real bank, tax or ERP account was tested.
- Companies, invoices and statements are made up.
- One company and one month at a time.
- Late fee (2% plus 1% a month), card fee and app fee are fixed in the code.
- The browser app keeps nothing after the tab closes. The API keeps the month on disk.
- The trail shows a changed line. Someone who rewrites the whole chain is only caught by comparing the final seal with the printed report.
- City NFS-e and the Italian invoice were not checked against an official schema.
- There is no language model here. The MCP server is for you to plug yours in.

## Files

- `src/nucleo`: rule, similarity, events, search and outputs.
- `src/ler`: one reader per format.
- `src/conectores`: adapters, fake servers and the connection map.
- `src/tela`: the browser app.
- `src/servidor`: API and MCP.
- `src/provas`: the measurements above.
- [`docs/journal-layout.md`](docs/journal-layout.md): layout of the journal entries.
- [`docs/flows.pt-BR.md`](docs/flows.pt-BR.md): the flows, with errors and cancellations.

## License

[MIT](LICENSE). Made by [Guilherme Pinheiro de Oliveira](https://full-stack-ai-portfolio.vercel.app/). The OCR, the PDF reader and the fonts have their own licenses, listed in `public/leitor/CREDITOS.txt`.
