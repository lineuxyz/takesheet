# Cómo funciona takesheet

[English](how-it-works.md) | [Português](how-it-works.pt-BR.md) | Español

## Un solo registro para todo el trabajo

Un video para redes sociales pasa por varias manos: alguien escribe el guion, algo genera o
dibuja las imágenes, una voz se graba o se sintetiza, un editor lo corta y sale un archivo por
red. Con un agente en el proceso, cada uno de esos pasos también puede costar dinero o salir mal
sin que nadie lo note.

takesheet pone todo eso en un solo archivo, `takesheet.json`:

```json
{
  "takesheet": 1,
  "project": "kettle-launch",
  "brief": { },
  "shots": [ ],
  "voice": { },
  "exports": [ ],
  "spend": { }
}
```

`brief` dice para qué es la pieza y qué se puede afirmar. `shots` lista cada plano y, debajo de
cada uno, cada toma que se probó, se conservó o se rechazó. `voice` dice quién o qué habla.
`exports` lista cada archivo por entregar. `spend` guarda cada aprobación que dio el usuario y
apunta a un registro de lo que se cobró. Un trabajo puede detenerse después de cualquier paso y
retomarse más tarde desde este archivo.

El nombre viene de los rodajes de cine, donde una hoja registra cada toma de cada plano y cuál
quedó marcada con un círculo.

## Cuatro modos, una skill

```mermaid
flowchart TD
    A[Solicitud] --> B{¿Es un trabajo de video o de voz?}
    B -- no --> C[Responder normalmente]
    B -- sí --> D[Elegir los modos y escribir la hoja de tomas]
    D --> M[motion: dibujarlo con código]
    D --> G[generate: primero imágenes fijas, luego video]
    D --> V[voice: guion, locución, subtítulos]
    M --> E[export: un archivo por red]
    G --> E
    V --> E
    G -. llamada de pago .-> S{¿Costo mostrado y el usuario dijo que sí?}
    V -. llamada de pago .-> S
    S -- no --> X[Detenerse y decir qué no se hizo]
    S -- sí --> L[Ejecutarla y registrar el cargo]
    E --> H[Verificaciones, recordatorios de etiquetas, entrega]
```

| Modo | Qué cubre | Necesita |
|---|---|---|
| `motion` | Títulos, reels de producto, gráficos y videos explicativos dibujados con código | Node y un navegador |
| `generate` | Imágenes fijas y video con IA, incluidos planos fotorrealistas de producto | Una clave de un proveedor o un modelo local |
| `voice` | Guion de narración con tiempos, locución, subtítulos | Nada para el guion y los subtítulos; un servicio o un modelo local para la locución |
| `export` | Montaje, un archivo por red, zonas seguras, verificaciones de medios, recordatorios de etiquetas | Nada para las verificaciones del plan; ffmpeg para las verificaciones de medios |

Cada modo funciona solo. Quien solo quiere subtítulos recibe subtítulos. Quien no tiene clave ni
nada instalado igual recibe el modo motion y todo lo que es planificación: el brief, el guion con
tiempos, la lista de planos, los prompts, los planes de exportación y las verificaciones. Después
la skill dice lo que no pudo hacer.

### Por qué una skill y no cuatro

Los cuatro modos son archivos de referencia de una sola skill, no cuatro skills. Las razones:

- Las reglas que más importan son compartidas. El control de gasto, las reglas de producto y las
  negativas se aplican sea cual sea el modo en uso. En una sola skill se enuncian una vez y
  siempre se cargan con ella. Repartidas en cuatro skills, una solicitud que activara solo la
  skill de voz correría sin las reglas de dinero, a menos que se copiaran en cada una, y cuatro
  copias terminan por divergir.
- Los scripts son compartidos. `check-sheet.mjs` valida toda la hoja de tomas y `cost.mjs` sirve
  tanto para la generación como para la locución. Una carpeta de skill tiene una sola carpeta
  `scripts/`.
- Un host decide si carga una skill a partir de su descripción. Una descripción que cubre
  "video, reel, locución, subtítulos, exportación" es una sola decisión. Cuatro descripciones que
  se solapan obligan al host a elegir entre casi duplicados.
- El costo es contexto, y el enrutador lo mantiene bajo. `SKILL.md` tiene menos de 200 líneas. El
  detalle de cada modo está en su propio archivo de referencia y se lee solo cuando ese modo está
  en uso.

## Qué se hace cumplir y con qué

Algunas reglas las verifica un script. Otras son instrucciones que solo el agente puede seguir.
La diferencia importa, así que aquí está.

| Regla | La verifica un script | Solo el agente puede seguirla |
|---|---|---|
| Ningún trabajo de pago sin una aprobación para ese modelo | `check-sheet.mjs`: una toma enviada necesita una aprobación completa, y la voz alojada también | Esperar de verdad el sí antes de llamar |
| Los precios llevan fecha y fuente | `cost.mjs estimate` rechaza precios sin fecha, precios con más de 14 días y un precio vacío o en cero, y nunca suma dos monedas | Leer la página real de precios |
| Sin reenvíos a ciegas | `cost.mjs log` rechaza un trabajo nuevo para un plano cuyo último trabajo está en `unknown` | Preguntar al proveedor si el trabajo existe |
| Primero la imagen fija | `check-sheet.mjs`: ninguna toma de video enviada sin una imagen fija aprobada | Comparar la imagen fija con la foto |
| El producto no cambió | `check-sheet.mjs`: una toma aprobada debe estar marcada como `match` | Mirar los fotogramas. Aquí ningún script ve imágenes |
| El texto se compone en la edición | `shot-prompt.mjs` señala palabras entre comillas, precios, porcentajes y términos de etiqueta o logotipo en un prompt; `check-sheet.mjs` exige `layer: "edit"` | Mantener fuera del prompt un nombre de marca escrito sin comillas: el lint no lo detecta |
| Consentimiento antes de clonar una voz, doblar o hacer lip-sync | `check-consent.mjs` verifica el registro y el hash del archivo de evidencia que nombra; `check-sheet.mjs` hace la misma verificación con el registro que nombra la hoja de tomas | Si el consentimiento es real |
| Zonas seguras | `check-export.mjs`, a partir de las cajas del diseño | Declarar cajas que coincidan con lo que se dibuja |
| El archivo es lo que dice el plan | `qc-media.mjs`, cuando ffprobe está presente | Nada, cuando falta: la skill dice que el archivo no se inspeccionó |
| Etiquetas de IA | `check-export.mjs` imprime el recordatorio por red | Quien publica aplica la etiqueta |

## Dinero

Antes de cualquier llamada de pago, el agente llena una solicitud breve (proveedor, modelo,
precio unitario, cantidad, reintentos, la fecha y la página de donde salió el precio) y ejecuta
`cost.mjs estimate`. El script no tiene precios propios. Imprime la lista con un total esperado y
un peor caso para cada moneda, redondeados hacia arriba al centavo, y termina con:

```text
Reply yes to approve exactly this list. A key in the environment is not an approval.
```

El sí cubre solo esa lista. Cada trabajo, incluidos los fallidos, recibe una línea en un registro
JSONL, y `cost.mjs total` compara el registro con lo aprobado.

Una conexión caída deja un trabajo en estado desconocido. El registro rechaza un trabajo nuevo
para ese plano hasta que el anterior quede anotado con su estado real, o como verificado e
inexistente. El objetivo es evitar pagar dos veces por un mismo clip.

## Fidelidad al producto

Cuando hay un producto, la skill trata un clip generado como un riesgo que hay que gestionar:

1. El trabajo parte de las fotos reales del usuario y de una lista escrita de lo que nunca puede
   cambiar.
2. Cada plano recibe una imagen fija hecha a partir de una foto. El usuario la aprueba al lado de
   la foto.
3. Solo entonces se anima la imagen fija, con un prompt que describe el movimiento y nada más.
4. Los fotogramas de cada toma se comparan con la foto. Una toma que cambió el producto se
   rechaza y queda registrada como rechazada.
5. Los nombres, precios, logotipos y textos legales se agregan en la edición.
6. El último momento del producto es la foto real o una toma aprobada.

`shot-prompt.mjs` arma cada prompt a partir de partes con nombre y señala los errores comunes:
elogios que no describen nada, frases del tipo "sin esto, sin aquello" para modelos sin prompt
negativo, "igual que antes" y texto que un modelo tendría que dibujar: palabras entre comillas,
precios y términos de etiqueta o logotipo. Un nombre de marca escrito sin comillas se le escapa.

## Cifras de las plataformas

Cada límite en `presets.mjs` lleva la página de donde salió y la fecha en que se leyó
(2026-12-03). Cuando una red no publica una cifra, el preset lo dice: el elemento está en una
lista `unconfirmed`, o el número está marcado como valor predeterminado de takesheet. La zona
segura vertical, por ejemplo, es la cifra que Meta publica para anuncios de Reels, aplicada por
defecto a otras ubicaciones verticales y etiquetada como tal.

## Qué no es takesheet

- No es un renderizador, un editor ni un modelo. Dirige las herramientas que tiene el usuario.
- No guarda claves y no tiene cuenta, telemetría ni verificación de actualizaciones.
- Su lista de modelos es una lista fechada de nombres. No es un motor de recomendación y no tiene
  precios.
- Sus verificaciones cubren estructura, números y registros. Si una imagen se ve bien lo juzgan
  las personas, y el agente cuando puede ver imágenes.

Consulta [benchmarks.es.md](benchmarks.es.md) para ver cómo se midió la skill y qué no muestran
los números, y [los ejemplos](showcase/README.md) para ver lo que produjo el paquete.
