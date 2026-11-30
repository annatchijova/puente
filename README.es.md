<p align="center">
  <img src="visual/logo-wordmark.png" alt="PUENTE" width="280">
</p>

# PUENTE

**[English](README.md) · [Español](README.es.md) · [Technical README](TECHNICAL.md)**

## El problema

Un médico escribe:

> *«Hemoglobina 10,2 g/dL. VCM 72 fL. Se solicita perfil férrico para
> ampliar estudio».*

La paciente no tiene idea de qué significa eso, y en tres semanas se va a
sentar frente a otro profesional que nunca vio esta nota — porque llevarla
ahí era su trabajo, y los papeles se pierden. Un resumidor de PDF puede
parafrasear la frase. No puede decirle a la paciente si esa paráfrasis
realmente está respaldada por el documento, ni puede avisarle al próximo
médico que esta orden existió.

## Qué es PUENTE

PUENTE es un expediente clínico compartido para un hospital, con un
traductor integrado. Cada orden, resultado e informe queda atado a la
paciente y visible para quien la está tratando — nadie tiene que llevarlo
entre consultorios. Cada frase que genera el traductor está vinculada a la
parte exacta del documento que la justifica. Si nada en el documento
justifica una afirmación, PUENTE lo señala en vez de inventarla.

## Verlo funcionar

**Entrada** (una nota con la forma de una nota médica real, ficticia):

```
Hemoglobina 10,2 g/dL. VCM 72 fL. Se solicita perfil férrico para ampliar estudio.
```

**Salida** (traducción para la paciente, cada frase enlazada a su fragmento fuente):

```
El análisis muestra una cantidad de hemoglobina inferior al valor de
referencia, y glóbulos rojos más pequeños de lo habitual.        [→ fuente: "Hemoglobina 10,2 g/dL. VCM 72 fL."]

El profesional solicitó estudios adicionales para investigar la causa.  [→ fuente: "Se solicita perfil férrico para ampliar estudio."]
```

Si una frase generada no tiene un fragmento que la respalde, PUENTE la
marca como **no justificada** en vez de mostrarla como un hecho — abstenerse
es una salida válida, no una falla.

La dirección inversa también funciona: una paciente que describe sus
síntomas con palabras cotidianas obtiene una nota estructurada para que el
profesional la revise. Nunca se convierte automáticamente en diagnóstico ni
en hallazgo confirmado.

## Qué puede leer hoy

Acotado a propósito, y conviene saberlo antes de probarlo:

- **Texto, o un PDF que ya tenga capa de texto** — hasta 20 000
  caracteres, etiquetado como orden, resultado o informe. La extracción
  corre en tu navegador; el archivo nunca se sube. **No es OCR**: un
  estudio escaneado o fotografiado se rechaza, y lo dice. La extracción
  completa el campo para que la profesional lo revise — nunca sella algo
  sin revisar.
- **El traductor corre sobre cualquier documento del expediente**,
  releyendo y resellando el original primero, y negándose si el hash no
  coincide.
- **Sin rangos de referencia, sin diagnóstico, sin score de riesgo.**
  PUENTE nunca afirma por cuenta propia que un valor es anormal, y nunca
  recomienda nada.
- **Ni DICOM, ni HL7, ni FHIR, ni CSV**, y ninguna extracción
  estructurada de analitos a campos.

La lista completa de capacidades y faltantes está en
[`TECHNICAL.md`](TECHNICAL.md#what-puente-can-read-today) (en inglés).

> **No pongas datos reales de pacientes en la demo en vivo** — y tené en
> cuenta que `npm run dev` en tu propia máquina igual escribe en ese
> mismo proyecto compartido en la nube. Las contraseñas de las cuentas
> demo están publicadas en este repositorio y se muestran en la pantalla
> de login, los documentos son append-only sin borrado, y el camino de
> inferencia en la nube manda el texto a la Gemini Developer API.
> `npm run dev:local` contra el emulador mantiene los datos guardados en
> tu máquina. Ver
> [Before putting real clinical data in this](TECHNICAL.md#before-putting-real-clinical-data-in-this).

## Sobre que la interfaz sea sobria

El diseño y el frontend de este software son sobrios a propósito.

Soy discapacitada. Tengo TDAH y soy autista, y muchos estímulos me
confunden. Los botones, los colores, todo eso es superficie de carga
cognitiva. El sistema está pensado justamente para evitarle a la
persona ese trabajo extra — que es también lo que hace que pueda usarlo
alguien de cualquier edad, y lo que lo vuelve una ventaja para los
adultos mayores.

Me pareció especialmente importante acá porque, cuando nos enfrentamos
a una situación médica, muchas veces estamos bajo miedo, estrés e
incertidumbre. No quería colores alegres ni chillones.

En la práctica eso significa: un solo color de acento; color semántico
reservado para estado y nunca decorativo; la severidad dicha siempre
con texto, para que un badge no sea nunca solo un color; y secciones
colapsadas donde el detalle es opcional. Lo más prominente de un
expediente es el texto clínico mismo.

Donde la interfaz grita, es a propósito — una cita no verificable, un
sello roto, una orden vencida. Mantener todo lo demás callado es lo que
los vuelve legibles.

Elegí Apache 2.0, como en casi todos mis repositorios, para que
cualquiera pueda usarlo y modificarlo a su gusto.

## Por qué no alcanza con resumir el PDF

| Resumidor de PDF / chatbot típico | PUENTE |
|---|---|
| Explica un documento aislado | Relaciona órdenes, resultados, informes y revisiones de distintos profesionales de la misma paciente |
| Puede afirmar algo que la fuente no dice | Cada frase generada cita un fragmento fuente; lo no justificado se señala, no se produce |
| La paciente lleva los papeles entre médicos | El expediente sigue a la paciente — ningún profesional depende de que ella lo transmita |
| Una sola dirección: documento → explicación | Bidireccional — también estructura los síntomas relatados por la paciente en una nota para revisión |
| No queda registro de quién revisó qué | Una segunda opinión se adjunta con su propia autoría y fecha, conservada junto a la original |

## Cómo funciona, en resumen

- **Firebase AI Logic hybrid inference** genera la traducción: Gemini Nano
  corriendo on-device en Chrome cuando está disponible, con fallback a
  la Gemini Developer API en la nube cuando no — la misma función por los dos caminos,
  para demostrar ambos y no solo el de la nube.
- Cada documento se sella al escribirse (hash, autoría, timestamp) en
  **Firestore**, así una frase generada siempre puede rastrearse hasta él.
- El acceso por rol determina que un profesional tratante vea el expediente
  compartido; la paciente puede leer el suyo.

La arquitectura completa, la decisión de lenguaje, y el plan de
construcción por niveles están en el **[Technical README](TECHNICAL.md)**
(en inglés).

## Alcance de esta construcción

Un solo hospital, con pacientes y profesionales ficticios para la demo —
no una red inter-institucional. Ver
[`docs/levels.md`](docs/levels.md) para lo que agrega cada nivel.

## Repositorio

```
puente/
├── web/           # app Next.js: expediente compartido, traducción, Firebase AI Logic
├── docs/          # decisión de lenguaje y plan de niveles
├── TECHNICAL.md   # arquitectura, modelo de datos, límites de autoridad, limitaciones
└── LICENSE        # Apache 2.0
```

## Estado

Los niveles 1 a 6 están construidos y verificados de punta a punta:
expediente compartido con proveniencia, traducción trazable, seguimiento de
órdenes, segunda opinión entre pares, vista del paciente con accesibilidad,
y observabilidad clínica (marcado de contradicciones documentales, un panel
de explicabilidad/proveniencia, y un registro de auditoría a prueba de
manipulación). Ver [`docs/levels.md`](docs/levels.md) para el detalle de
cada nivel. Los datos usados en este repositorio son ficticios.

## Correrlo vos misma

No hay un servicio de backend que desplegar — PUENTE es un frontend
Next.js más Firebase (Firestore, Auth, AI Logic). "Levantar el backend"
significa apuntarlo a los emuladores locales de Firebase, o a un
proyecto Firebase propio.

**Requisitos:** Node.js 20+, y Java (lo necesita el emulador de
Firestore). Para inferencia on-device, un Chrome con Built-in AI
disponible; sin eso la app cae a inferencia en la nube y lo informa en
cada borrador.

### Opción A — todo local (recomendada, y la única forma segura de usar documentos propios)

Nada de lo que escribas sale de tu máquina. El almacenamiento y el
inicio de sesión corren en localhost.

```bash
git clone https://github.com/annatchijova/puente.git
cd puente/web
npm install

cp .env.local.example .env.local
# Agregá NEXT_PUBLIC_FIREBASE_USE_EMULATOR=true en .env.local.
# Las demás variables NEXT_PUBLIC_FIREBASE_* solo hacen falta si además
# querés inferencia en la nube; dejalas vacías para un uso on-device.
```

Después, en tres terminales (o mandando las dos primeras a segundo
plano):

```bash
npm run emulators      # Firestore :8089, Auth :9099, UI del emulador :4000
npm run seed:emulator  # pacientes, documentos y cuentas demo ficticias
npm run dev:local      # http://localhost:3000
```

Entrá con cualquiera de las cuentas que lista la pantalla de login —
contraseña `puente-demo-2026`. Los emuladores no guardan datos entre
reinicios, así que volvé a correr `seed:emulator` después de cada
`emulators`.

### Opción B — contra un proyecto Firebase propio

Solo hace falta si querés desplegarlo, o ejercitar el camino de
inferencia en la nube con tu propia cuota. Creá un proyecto en Firebase
(alcanza el plan gratuito Spark), habilitá Firestore, autenticación por
email/contraseña y AI Logic, y después:

```bash
cp .env.local.example .env.local   # completar con tus NEXT_PUBLIC_FIREBASE_*
npx firebase deploy --only firestore:rules

# Siembra el proyecto real. Requiere credenciales por defecto de
# aplicación con permiso de escritura, p. ej.
# `gcloud auth application-default login`.
npx tsx scripts/seed.ts
npx tsx scripts/seed-auth-users.ts

npm run dev            # http://localhost:3000
```

La inferencia en la nube además requiere App Check en
`firebaseml.googleapis.com`. Registrá un token de depuración en Firebase
Console → App Check → tu app web → Manage debug tokens, y ponelo en
`NEXT_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN`. Sin eso, las peticiones por
el camino de nube fallan con `401 UNAUTHENTICATED` mientras on-device
sigue andando — una falla invisible en una máquina donde on-device está
disponible.

### Cómo se usa

Con sesión de profesional, sobre el expediente de una paciente:

1. **Agregar un documento** — pegá texto, o elegí un PDF para volcar su
   capa de texto al campo. Leé lo que salió antes de sellarlo; la
   extracción aplana las tablas. "Seal and add" lo hashea y lo guarda,
   de forma permanente.
2. **Generar una explicación en lenguaje llano** sobre cualquier
   documento. Cada frase llega con el fragmento de la fuente que la
   respalda, o marcada como no justificada. El badge dice si corrió
   on-device o en la nube.
3. **Guardarla en el expediente** una vez que la leíste. Desde ahí la ve
   la paciente, y cada cita se vuelve a verificar contra el documento
   cada vez que se muestra.
4. Pedir una **segunda opinión**, avanzar una **orden** por sus estados,
   marcar una **contradicción** entre dos documentos, y leer el
   **registro de auditoría** al pie.

Con sesión de paciente, el mismo expediente es de solo lectura:
documentos, sus explicaciones y los estados de las órdenes — sin
autoría, sin segundas opiniones.

### Tests

```bash
npm run test:rules   # 44 tests de reglas de Firestore contra el emulador
```

Veinte de esos son adversariales, escritos desde el punto de vista de
una profesional tratante llamando a Firestore directamente, no de una
persona externa. Son la red de regresión de la revisión de seguridad
descrita en [`TECHNICAL.md`](TECHNICAL.md#verification-on-read) (en
inglés).

### Demo en vivo

[puente-pi-mauve.vercel.app](https://puente-pi-mauve.vercel.app) — la
pantalla de login lista las cuentas ficticias de demo. Solo datos
ficticios; ver arriba la advertencia sobre poner algo real ahí.

## Una nota sobre en qué estado está esto

Esto solo se probó con pacientes, profesionales y documentos ficticios —
nunca con datos clínicos reales, ni con el flujo real de un hospital. Los
niveles 1 a 6 funcionan y tienen tests, pero "funciona en esta demo" y
"listo para una clínica real" son afirmaciones distintas; ver
[`TECHNICAL.md`](TECHNICAL.md#known-gaps--what-has-not-been-built)
para lo que todavía falta (una revisión dedicada de seguridad/secretos,
testing adversarial más amplio de la atribución por span de la traducción,
uso real multi-institucional). Queda trabajo real por delante antes de que
esto pueda manejar pacientes reales.

## Recorrido visual

![Captura de PUENTE 1](visual/1.png)

![Captura de PUENTE 2](visual/2.png)

![Captura de PUENTE 3](visual/3.png)

![Captura de PUENTE 4](visual/4.png)

![Captura de PUENTE 5](visual/5.png)

![Captura de PUENTE 6](visual/6.png)

![Captura de PUENTE 7](visual/7.png)

![Captura de PUENTE 8](visual/8.png)

![Captura de PUENTE 9](visual/9.png)

## Licencia

Apache License 2.0 — ver [`LICENSE`](LICENSE).
