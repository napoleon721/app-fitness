# Napo Daily

Proyecto **App Fitness**. Napo Daily es tu coach diario para un cambio físico fuerte: pesas, carreras con GPS y comida real de El Salvador, con un asistente de IA llamado **Napo**.

Es una app web instalable (PWA): se abre en Safari y se agrega a la pantalla de inicio del iPhone. Así queda como una app más, a pantalla completa y con su ícono.

## Qué hace

| Pestaña | Funciones |
|---|---|
| **Hoy** | Anillos de calorías, proteína y calorías quemadas, macros, vasos de agua, racha, curva de peso y calorías de los últimos 7 días. Napo te da un consejo según tu día. |
| **Comer** | Escribes lo que comiste ("2 pupusas revueltas y una horchata") y se calculan las calorías. Con IA también entiende **fotos del plato**. Incluye una base de más de 90 comidas salvadoreñas (pupusas, casamiento, sopa de res, panes con pollo, etc.), un plan del día con comida de tienda y mercado, y un registro por desayuno, almuerzo, refrigerio y cena. |
| **Entrenar** | Rutina generada según tus días por semana, objetivo, nivel y si entrenas en gimnasio o en casa (con mochila, garrafones y silla). Registras serie por serie (kg y repeticiones), con temporizador de descanso. Incluye plan de cardio e historial con volumen total. |
| **Correr** | GPS en vivo con mapa y la línea de tu recorrido. Muestra distancia, tiempo, ritmo actual y medio, calorías, velocidad, desnivel y parciales por kilómetro. Te avisa por voz en cada km. Puedes pausar y reanudar, y la pantalla se mantiene encendida. |
| **Coach** | Chat con Napo, que conoce tus comidas, entrenos, carreras y peso. Sin clave responde con tus datos. Con la clave de Claude conversa libremente, arma rutinas a tu medida y analiza tu semana. |

Las metas se calculan con la fórmula Mifflin-St Jeor más tu nivel de actividad y tu objetivo:

- **Definir:** −20 % de calorías.
- **Recomposición:** −8 %.
- **Masa:** +10 %.

La proteína es de 2–2.2 g por kg y el agua se ajusta al clima caliente.

## Cómo ponerla en tu iPhone

El GPS y la instalación necesitan que la app se sirva por **HTTPS**. Lo más fácil y gratis es GitHub Pages:

1. Sube esta carpeta a un repositorio de GitHub.
2. Ve a **Settings → Pages**, elige la rama `main` y la carpeta `/ (root)`, y guarda.
3. En el iPhone, abre en **Safari** la dirección que te da GitHub (`https://TU-USUARIO.github.io/app-fitness/`).
4. Toca **Compartir → Agregar a pantalla de inicio**.
5. Abre Napo desde el ícono y completa tu perfil.
6. Cuando te lo pida, permite la ubicación. Si la negaste, ve a **Ajustes → Privacidad → Localización → Safari**.

Para probarla en tu computadora:

```bash
python3 -m http.server 8000
```

Después abre `http://localhost:8000`.

## Usarla en varios dispositivos (sincronización)

No hay cuentas ni contraseñas. Tus datos se guardan **cifrados** (AES-256) en un *gist* privado de tu propia cuenta de GitHub, y cada dispositivo se conecta una sola vez.

1. En el primer dispositivo ve a **Perfil → Sincronización → Crea tu código en GitHub**. El permiso `gist` ya viene marcado. En *Expiration* elige **No expiration** y toca **Generate token**.
2. Copia el código (empieza con `ghp_`), pégalo en Napo y toca **Activar sincronización**.
3. En cada dispositivo nuevo abre Napo, toca **Ya uso Napo en otro dispositivo** y pega el código. También puedes abrir el **enlace** que da **Copiar enlace**.

Desde ahí, todo se sincroniza solo: cada vez que guardas algo, al abrir la app y cada minuto mientras está abierta. Si cambias algo en dos dispositivos al mismo tiempo, se combinan las comidas, entrenos, carreras, el peso y el agua. Los borrados también llegan a los demás dispositivos. En el perfil, la rutina y el chat gana el cambio más reciente.

**Importante en iPhone:** la app instalada en la pantalla de inicio guarda sus datos aparte de Safari. Si ya la instalaste, pega el código **dentro de la app**: el enlace se abre en Safari, no en la app.

El código es tu llave: quien lo tenga puede leer tus datos. No lo compartas. Si se te pierde o se filtra, bórralo en GitHub (*Settings → Developer settings → Personal access tokens*) y crea otro. Para usar uno nuevo, desconecta y vuelve a conectar cada dispositivo con el código nuevo.

## Activar la IA (opcional)

1. Crea una clave en [console.anthropic.com](https://console.anthropic.com) → **API Keys**. El uso de la API se cobra aparte de la suscripción de Claude.
2. En la app ve a **Hoy → tu avatar (Perfil)** y pega la clave en "Clave de API de Claude".

La clave se guarda en tus dispositivos (si sincronizas, viaja cifrada) y se usa para hablar directamente con la API de Anthropic. Por eso esta app es para uso personal: no la publiques con tu clave puesta ni la compartas.

## Límites que debes conocer

- **GPS con pantalla bloqueada:** iOS pausa el GPS de las apps web cuando bloqueas la pantalla. Napo mantiene la pantalla encendida mientras corres. Llévala en la mano o en un brazalete. Para seguir el GPS con el teléfono bloqueado y conectarse a Apple Health o al Apple Watch, haría falta una app nativa (Swift o React Native/Expo, más una cuenta de Apple Developer).
- **Datos y respaldo:** sin sincronización, tus datos viven solo en ese navegador. Con sincronización, tienes además la copia cifrada en GitHub. **Perfil → Exportar** sigue sirviendo como respaldo extra.
- **Estimaciones:** las calorías son aproximadas. Las porciones salvadoreñas varían mucho de un lugar a otro.

## Estructura

```
index.html            pantalla y barra de pestañas
css/styles.css        diseño glass (vidrio), animaciones
js/app.js             pantallas: Hoy, Comer, Entrenar, Correr, Coach, Perfil
js/data.js            comidas de El Salvador, ejercicios, rutinas
js/store.js           datos locales y cálculo de metas
js/ai.js              Claude (SDK oficial) + motor local sin conexión
js/run.js             GPS: distancia, ritmo, calorías, parciales
js/sync.js            sincronización cifrada entre dispositivos (gist de GitHub)
sw.js                 funciona sin conexión
manifest.webmanifest  instalación como app
```
