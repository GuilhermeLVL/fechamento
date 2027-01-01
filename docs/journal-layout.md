# Leiaute dos lançamentos contábeis

`lancamentos.csv` é um arquivo genérico, em partidas dobradas. Nenhum sistema contábil específico foi testado com ele. A maioria importa CSV com mapa de colunas, e é esse o uso previsto.

Separador ponto e vírgula, vírgula decimal, UTF-8 com BOM. A primeira linha traz os nomes das colunas.

| Coluna | O que é |
| :-- | :-- |
| Lote | Id da baixa. Todas as linhas de um lote somam zero |
| Data | Dia em que o dinheiro entrou ou saiu |
| Conta | Nome da conta. Troque pelo código do seu plano em `CONTAS`, em `src/nucleo/saida.ts` |
| Débito ou crédito | `D` ou `C` |
| Valor | Sempre positivo |
| Histórico | Forma de pagamento e nome do cliente ou fornecedor |
| Documento | Número da cobrança. Várias vêm unidas por `+` |
| Registro na trilha | Número do evento que aprovou a baixa |

## Que contas entram

| Caso | Débito | Crédito |
| :-- | :-- | :-- |
| Recebimento no valor certo | Bancos conta movimento | Clientes a receber |
| Recebimento com juros | Bancos conta movimento | Clientes a receber, Juros recebidos |
| Recebimento com taxa de cartão ou aplicativo | Bancos conta movimento, Taxas de cartão e aplicativo | Clientes a receber |
| Recebimento com desconto | Bancos conta movimento, Descontos concedidos | Clientes a receber |
| Pagamento a fornecedor | Fornecedores a pagar, Juros pagos | Bancos conta movimento |

Pagamento parcial lança só o que entrou. O resto continua aberto em Clientes a receber.
