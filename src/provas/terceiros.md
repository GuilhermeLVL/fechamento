# Prova com arquivos de terceiros

Conjunto que não fui eu que desenhei. Serve para achar o que o meu gerador não sabe.

| De onde | O que é | Licença |
| :-- | :-- | :-- |
| pacote Python `nfelib` 3.4.0 | NF-e, NFC-e, CT-e, NFS-e e eventos de exemplo, mais os XSD oficiais | MIT |
| pacote Python `brazilfiscalreport` 1.7.2 | gera DANFE, DACTE e DANFSe em PDF a partir do XML | LGPL |
| `OpenPEPPOL/peppol-bis-invoice-3` | exemplos oficiais de UBL | MPL 2.0 |
| testes de `ofxparse` 0.21 e `ofxtools` 1.6.0 | extratos OFX de bancos de vários países | MIT e GPL |
| `satcfdi` e `factur-x` | XSD do CFDI 4.0 (SAT) e do UBL 2.1 | MIT e BSD |
| `a38` 0.1.8 | validador da FatturaPA | Apache 2.0 |

Os arquivos não estão neste repositório, porque têm dono e licença próprios. A comparação foi feita à mão, com os pacotes acima baixados numa pasta temporária. Ela não roda com `npm test`.
