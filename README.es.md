# Fechamento

**La mesa del fin de mes: factura, cobro y pago son piezas de rompecabezas. La máquina solo concilia cuando la cuenta cuadra al centavo.**

[English](README.md) · [Português](README.pt-BR.md) · Español

![Mesa naranja con filas de piezas de rompecabezas que unen factura, cobro y pago. Un panel dice que el cliente pagó solo una parte y pide una decisión](docs/screen.webp)

**[Ábrelo en el navegador](https://full-stack-ai-portfolio.vercel.app/projects?p=fechamento)**

## El problema

A fin de mes alguien compara el extracto del banco con lo que se cobró. Los nombres llegan cortados, dos clientes pagan el mismo importe, otro paga la mitad. Emparejar solo por importe pone el dinero en el cobro equivocado, y nadie lo nota hasta que el cliente reclama.

## Cómo funciona

1. Un lector de imagen saca los campos de la factura. El código rehace la suma, el impuesto y el dígito del CNPJ, el registro fiscal de las empresas en Brasil, incluso en el formato nuevo con letras.
2. La regla exacta concilia sola únicamente cuando coinciden el código, el CNPJ o el nombre completo, el importe cuadra al centavo y no hay una segunda respuesta.
3. Para lo que sobra, la similitud sugiere el cobro más probable, con los motivos a favor y en contra.
4. Una persona aprueba, rechaza, arrastra el pago a otro cobro o deshace.
5. Cada conciliación registra qué regla o qué persona la aprobó. Cada línea del registro lleva el SHA-256 de la anterior.

## Arquitectura

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/architecture.es-dark.svg">
  <img alt="La imagen de la factura se lee en el navegador y se rehacen sus cuentas. La regla exacta concilia cuando todo cuadra al centavo. Lo que sobra recibe una sugerencia y una persona decide. Todo queda en el registro." src="docs/readme/architecture.es.svg">
</picture>

## Decisiones de diseño

| Decisión | Por qué | Lo que cuesta |
| --- | --- | --- |
| El error caro va primero | Una conciliación equivocada es peor que una pendiente | El 42% de los pagos todavía llega a una persona |
| La similitud solo sugiere | 77 de 1.906 sugerencias apuntaban al cobro equivocado | Un clic por sugerencia |
| El código comprueba al lector | El OCR cambia B por 8 y Z por 2, y el dígito lo muestra | El campo dudoso espera a una persona |
| Emparejar a todos a la vez | La mejor pareja de un cliente puede quitarle el pago a otro | Tiempo cúbico, de sobra para un mes |

## Patrones usados en el código

| Patrón | Dónde |
| :-- | :-- |
| Primero lo barato y seguro, después lo dudoso | [`public/motor.js`](public/motor.js) (`conciliar`) |
| Vinculación de registros con pesos aprendidos (Fellegi y Sunter) | `sinais`, `pontuar`, [`src/ajustar.mjs`](src/ajustar.mjs) |
| Mejor pareja para todos a la vez (método húngaro) | `hungaro` |
| El código comprueba lo que leyó el modelo | `conferirNota`, `cnpjValido` |
| Registro encadenado | [`src/app.js`](src/app.js) (`baixarSelada`) |
| Meses de ajuste y de prueba separados | `AJUSTE`, `PROVA` |

## Cómo se probó

200 meses generados, 5.979 pagos, con errores plantados. Están separados de los 300 meses usados para aprender los pesos.

| | Conciliaciones equivocadas | Resuelto sin personas |
| --- | --: | --: |
| Solo importe igual | 1.050 | 37% |
| Importe igual y fecha cercana | 506 | 46% |
| Fechamento | 0 | 58% |

En las imágenes, se leyeron 50 facturas limpias, giradas, arrugadas y borrosas. De 1.000 campos, 929 salieron bien y las cuentas detectaron los otros 71.

El generador y el motor tienen el mismo autor, así que el cero vale para los errores que conozco. Un banco real traerá otros.

## Cómo ejecutarlo

```bash
npm install
npm start        # http://localhost:3000
npm test
npm run proof    # la tabla de arriba, en cerca de un segundo
```

## Límites

- Ningún banco ni sistema contable está conectado. Todavía no lee OFX, CNAB ni Open Finance.
- Las empresas, las facturas y el extracto son inventados.
- La revisión de la factura cubre solo un impuesto de servicios del 5%.
- Aquí no hay modelo de lenguaje.
- La interfaz está en portugués.

## Archivos

- `public/motor.js`: generador, regla exacta, similitud, registro y prueba.
- `public/leitor.js`: el lector de imagen. Créditos en `public/leitor/CREDITOS.txt`.
- `src/mesa.js`: la mesa en 3D.
- `src/ajustar.mjs`: aprende los pesos de la similitud (`npm run tune`).
- `proof.mjs`: rehace la tabla de arriba.

## Licencia

[MIT](LICENSE). Hecho por [Guilherme Pinheiro de Oliveira](https://full-stack-ai-portfolio.vercel.app/). El lector de imagen y los datos de idioma tienen su propia licencia, en `public/leitor/CREDITOS.txt`.
