# Fechamento

**Suelta los archivos del mes, mezclados. Une lo que cuadra al centavo y muestra por qué el resto no cuadró.**

[English](README.md) · [Português](README.pt-BR.md) · Español

![Pantalla de conciliación: diez casos esperan a una persona, cada fila une factura, cobro y pago. El panel dice que el cliente pagó solo una parte y ofrece registrar lo que entró](docs/screen.webp)

**[Ábrelo en el navegador](https://full-stack-ai-portfolio.vercel.app/projects?p=fechamento)**. La pantalla, la búsqueda y los archivos exportados están en español, inglés, portugués y chino. Los archivos de ejemplo son brasileños, en portugués.

## El problema

A fin de mes alguien compara el extracto del banco con lo que se cobró. Los nombres llegan cortados, dos clientes pagan el mismo valor, otro paga la mitad. Unir solo por el valor pone dinero en el cobro equivocado, y nadie lo nota hasta que el cliente reclama.

## Cómo funciona

1. Suelta archivos, una carpeta o un ZIP. Cada uno se reconoce por su contenido, y un archivo repetido no cuenta dos veces.
2. El código rehace la suma, el impuesto y el dígito del CNPJ, también en el formato nuevo, con letras.
3. La regla exacta concilia sola cuando el código, el CNPJ o el nombre completo coinciden, el valor cuadra al centavo y no hay una segunda respuesta.
4. Para lo que sobra, la similitud sugiere el cobro más probable, con los motivos a favor y en contra.
5. Una persona aprueba, rechaza, une a otro cobro o deshace. Por encima de un límite, una segunda persona debe estar de acuerdo.
6. El mes sale en planilla, asientos contables, JSON, informe para imprimir o aviso firmado para otro sistema.

Cada paso es un evento en el registro. Cada evento lleva el SHA-256 del anterior, así que una línea cambiada rompe la cadena.

## Arquitectura

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/architecture.es-dark.svg">
  <img alt="Los archivos del mes pasan por un lector para cada formato y se rehacen sus cuentas. La regla exacta concilia cuando todo cuadra al centavo. Lo que sobra recibe una sugerencia y una persona decide. Todo queda en el registro." src="docs/readme/architecture.es.svg">
</picture>

La pantalla, la API HTTP y el servidor MCP usan el mismo núcleo, en `src/nucleo` y `src/ler`.

## Qué lee

| Grupo | Formatos |
| :-- | :-- |
| Facturas de Brasil | NF-e, NFC-e, NFS-e (nacional y de municipio), CT-e, eventos de cancelación y corrección |
| Facturas de fuera | UBL (Peppol), CFDI 4.0 (México), FatturaPA (Italia) |
| Banco | OFX, CNAB 240 y CNAB 400 |
| Planilla | CSV y XLSX. Tú confirmas las columnas |
| Papel | PDF con texto (DANFE, DACTE, NFS-e, boleto) y foto, por OCR |
| Paquete | ZIP con cualquiera de estos |

El XML con entidad externa, el ZIP bomba, el archivo con contraseña y el `.xls` antiguo se rechazan, con el motivo en pantalla.

## Conexiones

**Ninguna está unida a una cuenta real.** La app también lo dice.

| Estado | Cuáles |
| :-- | :-- |
| Adaptador escrito y probado contra un servidor falso, hecho a partir de la documentación pública | Omie, Olist Tiny, Focus NFe, API Pix (Banco Central de Brasil), Pluggy, Stripe |
| Funciona por archivo | SEFAZ, NFS-e Nacional, cualquier banco con OFX o CNAB, Peppol |
| Solo estudiada, sin código | NFe.io, PlugNotas, Nota Gateway, Nuvem Fiscal, Bling, Conta Azul, Belvo, QuickBooks Online, Xero, SAP S/4HANA |

Las fuentes y la fecha en que leí cada una están en [`src/conectores/matriz.ts`](src/conectores/matriz.ts). Las pruebas de contrato cubren páginas, límite de pedidos, error del servidor, caída de red, token vencido y registro repetido.

## Decisiones de diseño

| Decisión | Por qué | Lo que cuesta |
| --- | --- | --- |
| El error caro va primero | Una conciliación equivocada es peor que una pendiente | El 42% de los pagos aún llega a una persona |
| La similitud solo sugiere | 77 de 1.906 sugerencias apuntaban al cobro equivocado | Un clic por sugerencia |
| El estado sale de los eventos | Deshacer, historia y auditoría usan la misma lista | Todo se rehace al abrir el mes |
| El agente pregunta antes de escribir | Una decisión mueve el dinero de una empresa | Un paso más por decisión |
| Un lector para cada formato | Cada banco corre las columnas a su manera | Más tablas que mantener |

## Patrones usados en el código

| Patrón | Dónde |
| :-- | :-- |
| Lo barato y seguro primero, lo dudoso después | [`src/nucleo/motor.js`](src/nucleo/motor.js) (`conciliar`) |
| Unión de registros con pesos aprendidos (Fellegi y Sunter) | `sinais`, `pontuar`, [`src/ajustar.mjs`](src/ajustar.mjs) |
| El mejor par para todos a la vez (método húngaro) | `hungaro` |
| Estado por eventos, con cadena de hashes | [`src/nucleo/base.ts`](src/nucleo/base.ts) |
| Interfaz de conector con prueba de contrato | [`src/conectores`](src/conectores), [`tests`](tests) |
| OpenAPI generado a partir de las rutas | [`src/servidor/api.ts`](src/servidor/api.ts) |
| Confirmación humana cuando un agente escribe | [`src/servidor/mcp.ts`](src/servidor/mcp.ts) |

## Cómo se probó

200 meses generados, 5.979 pagos, con errores plantados. Están separados de los 300 meses usados para aprender los pesos. Las pruebas fijan estos números.

| | Conciliaciones equivocadas | Resuelto sin gente |
| --- | --: | --: |
| Solo el mismo valor | 1.050 | 37% |
| Mismo valor y fecha cercana | 506 | 46% |
| Fechamento | 0 | 58% |

| Qué | Resultado |
| :-- | :-- |
| 200 meses escritos en archivo, leídos y conciliados | 6.955 archivos, 3.541 correctas, 0 equivocadas |
| Lectura, 50 archivos sorteados en cada uno de 17 grupos | 19.575 de 19.575 campos |
| PDF hechos por otra biblioteca | 210 de 216 campos, en 36 archivos |
| Foto de factura, limpia a arrugada | 929 de 1.000 campos, y las cuentas detectaron los otros 71 |
| Un mes con 514 archivos, en Node | 4,2 segundos |

El generador y el lector tienen el mismo autor, así que la nota completa solo vale para los casos que conozco. Los PDF de otra biblioteca son el número más honesto. Las facturas generadas pasaron los esquemas públicos de NF-e, NFC-e, NFS-e, CT-e, UBL y CFDI. Detalles en [`src/provas/terceiros.md`](src/provas/terceiros.md).

## Cómo ejecutarlo

Necesita Node 22.18 o más nuevo.

```bash
npm install
npm start               # la pantalla
npm test
npm run proof           # 200 meses, del archivo a la conciliación
npm run proof:reading   # lectura, formato por formato
```

### API HTTP

```bash
npm run api:demo        # mes inventado en el puerto 8787, muestra dos claves de prueba

curl -H "Authorization: Bearer $CLAVE" localhost:8787/v1/pendencias
curl -H "Authorization: Bearer $CLAVE" --data-binary @factura.xml "localhost:8787/v1/arquivos?nome=factura.xml"
```

El contrato está en [`docs/openapi.json`](docs/openapi.json). Para tu mes, copia `.env.example` a `.env` y ejecuta `node --env-file=.env src/servidor/api.ts`.

### Servidor MCP

Habla con la API, así que valen las mismas claves, el mismo registro y la regla de las dos personas.

```json
{
  "mcpServers": {
    "fechamento": {
      "command": "node",
      "args": ["/ruta/fechamento/src/servidor/mcp.ts"],
      "env": { "FECHAMENTO_URL": "http://127.0.0.1:8787", "FECHAMENTO_CHAVE": "tu clave" }
    }
  }
}
```

Leer es libre. Para decidir o deshacer, pregunta a la persona, en la ventana del propio cliente o con un código de un solo uso. `FECHAMENTO_PASTA` permite enviar archivos de una carpeta.

## Límites

- No se probó ninguna cuenta real de banco, fisco o ERP.
- Las empresas, las facturas y el extracto son inventados.
- Una empresa y un mes a la vez.
- La multa (2% más 1% al mes) y las tasas de tarjeta y de aplicación están fijas en el código.
- La pantalla no guarda nada después de cerrar la pestaña. La API guarda el mes en disco.
- El registro muestra la línea cambiada. Quien reescriba la cadena entera solo se detecta comparando el sello final con el informe impreso.
- La NFS-e de municipio y la factura italiana no se revisaron con un esquema oficial.
- Aquí no hay modelo de lenguaje. El servidor MCP sirve para que conectes el tuyo.

## Archivos

- `src/nucleo`: regla, similitud, eventos, búsqueda y salidas.
- `src/ler`: un lector para cada formato.
- `src/conectores`: adaptadores, servidores falsos y el mapa de conexiones.
- `src/tela`: la pantalla en el navegador.
- `src/servidor`: API y MCP.
- `src/provas`: las medidas de arriba.
- [`docs/journal-layout.md`](docs/journal-layout.md): formato de los asientos.
- [`docs/flows.pt-BR.md`](docs/flows.pt-BR.md): los flujos, con errores y cancelaciones.

## Licencia

[MIT](LICENSE). Hecho por [Guilherme Pinheiro de Oliveira](https://full-stack-ai-portfolio.vercel.app/). El OCR, el lector de PDF y las letras tienen licencia propia, en `public/leitor/CREDITOS.txt`.
