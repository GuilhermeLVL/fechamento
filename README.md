# Fechamento

**The month-end desk: invoice, charge and payment are puzzle pieces. The machine only settles when the math closes to the cent.**

English · [Português](README.pt-BR.md) · [Español](README.es.md)

![Orange desk with rows of puzzle pieces, each joining an invoice, a charge and a payment. A panel says a client paid only part and asks for a decision](docs/screen.webp)

**[Try it in the browser](https://full-stack-ai-portfolio.vercel.app/projects?p=fechamento)**

## The problem

At the end of the month someone matches the bank statement against what was billed. Names arrive cut short, two clients pay the same amount, someone pays half. Matching by amount alone puts money on the wrong charge, and nobody notices until the client complains.

## How it works

1. An image reader pulls the fields from the invoice. Code redoes the sum, the tax and the CNPJ check digit, including the new format with letters.
2. The exact rule settles alone, and only when code, CNPJ or full name agree, the amount closes to the cent and there is no second answer.
3. For what is left, a similarity match suggests the most likely charge, with the reasons for and against.
4. A person approves, refuses, drags the payment to another charge or undoes.
5. Every settlement records which rule or person approved it. Each line of the trail carries the SHA-256 of the one before.

## Architecture

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/architecture-dark.svg">
  <img alt="The invoice image is read in the browser and its math is checked. The exact rule settles when everything closes to the cent. What is left gets a suggestion and a person decides. Everything lands in the audit trail." src="docs/readme/architecture.svg">
</picture>

## Design decisions

| Decision | Why | What it costs |
| --- | --- | --- |
| The expensive error comes first | A wrong settlement is worse than a pending one | 42% of payments still reach a person |
| Similarity only suggests | 77 of 1,906 suggestions pointed to the wrong charge | One click per suggestion |
| Code checks the reader | OCR swaps B for 8 and Z for 2, and the check digit shows it | Doubtful fields wait for a person |
| Matching everyone at once | The best pair for one client can steal another client's payment | Cubic time, fine for one month |

## Patterns used in the code

| Pattern | Where |
| :-- | :-- |
| Cheap and certain first, doubtful later | [`public/motor.js`](public/motor.js) (`conciliar`) |
| Record linkage with learned weights (Fellegi and Sunter) | `sinais`, `pontuar`, [`src/ajustar.mjs`](src/ajustar.mjs) |
| Best match for everyone at once (Hungarian method) | `hungaro` |
| Code checks what the model read | `conferirNota`, `cnpjValido` |
| Chained audit trail | [`src/app.js`](src/app.js) (`baixarSelada`) |
| Tuning and proof months kept apart | `AJUSTE`, `PROVA` |

## How it was tested

200 generated months, 5,979 payments, with planted errors. They are separate from the 300 months used to learn the weights.

| | Wrong settlements | Settled with nobody involved |
| --- | --: | --: |
| Same amount only | 1,050 | 37% |
| Same amount, close date | 506 | 46% |
| Fechamento | 0 | 58% |

On images, 50 invoices were read clean, rotated, crumpled and blurred. Of 1,000 fields, 929 came out right and the checks caught the other 71.

The generator and the engine have the same author, so the zero covers the errors I know about. A real bank will bring others.

## Run it

```bash
npm install
npm start        # http://localhost:3000
npm test
npm run proof    # the table above, in about a second
```

## Limits

- No bank or accounting system is connected. OFX, CNAB and Open Finance are not read yet.
- Companies, invoices and statement are made up.
- The invoice check covers a 5% service tax only.
- There is no language model here.
- The interface is in Portuguese.

## Files

- `public/motor.js`: generator, exact rule, similarity, trail and proof.
- `public/leitor.js`: the image reader. Credits in `public/leitor/CREDITOS.txt`.
- `src/mesa.js`: the 3D desk.
- `src/ajustar.mjs`: learns the similarity weights (`npm run tune`).
- `proof.mjs`: reproduces the table above.

## License

[MIT](LICENSE). Built by [Guilherme Pinheiro de Oliveira](https://full-stack-ai-portfolio.vercel.app/). The image reader and its language data keep their own licenses, listed in `public/leitor/CREDITOS.txt`.
