# GeoLab en tu iPad — instalación

## 1. Publicar (una sola vez)
La app instalable necesita una dirección https://. La opción más sencilla es **GitHub Pages**:
1. En GitHub crea un repositorio (p. ej. `geolab`), público o privado con Pages habilitado.
2. Sube **el contenido de esta carpeta** (index.html, sw.js, manifest.webmanifest, icons/, .nojekyll) a la raíz del repositorio.
3. Settings ▸ Pages ▸ Deploy from a branch ▸ `main` / root ▸ Save.
4. Tu app quedará en `https://TU-USUARIO.github.io/geolab/` (tarda 1–2 min).
(Netlify Drop o Cloudflare Pages también sirven: arrastra la carpeta.)

## 2. Instalar en el iPad
Safari ▸ abre la dirección ▸ Compartir ▸ **Añadir a pantalla de inicio**. Se abre a pantalla completa y la interfaz carga sin internet.
Para actualizar: sube la nueva versión al mismo repositorio; la app avisa al abrirse.

## 3. Archivos y Drive sin configurar nada
- **Abrir…** usa el selector de Archivos del iPad: ahí aparecen iCloud Drive y Google Drive (con su app instalada).
- Al exportar: **Guardar o compartir ▸ Guardar en Archivos** y eliges la carpeta (incluida la de Google Drive).

## 4. Conexión directa con Google Drive (opcional)
Menú Proyecto ▸ Google Drive ▸ Configurar conexión. Necesitas un ID de cliente OAuth propio:
1. console.cloud.google.com ▸ proyecto nuevo.
2. Biblioteca ▸ **Google Drive API** ▸ Habilitar.
3. Pantalla de consentimiento ▸ Externo ▸ agrega tu correo como **usuario de prueba**.
4. Credenciales ▸ ID de cliente OAuth ▸ Aplicación web ▸ **Orígenes de JavaScript autorizados**: `https://TU-USUARIO.github.io` (solo el origen, sin la ruta ni barra final).
5. Pega el ID en GeoLab ▸ Guardar y conectar ▸ Permitir (Configuración avanzada ▸ Ir a GeoLab).
Notas: en modo «Prueba» Google pide volver a autorizar cada 7 días; el acceso dura 1 hora por sesión; solo funciona desde la versión https:// (no desde el archivo suelto).

## 5. Qué necesita internet
Mapas base, catálogo en línea, buscador de lugares, Google Drive y Gea con Claude (clave API). Capas, tablas, procesos, modelador y Gea básico funcionan sin conexión. La sesión se autoguarda en el iPad.

## Iniciar sesión con Google en vez de pegar claves (una sola vez)

La página trae un pequeño servicio (`_worker.js`) que corre en tu propio Cloudflare. Guarda las claves de IA como secretos del servidor y solo las usa si entras con una cuenta de Google autorizada.

1. **Google Cloud** (console.cloud.google.com): crea un ID de cliente OAuth tipo «Aplicación web» con origen autorizado `https://geolab-karen-q7x4.pages.dev`. Habilita Google Drive API y agrega tu correo como usuario de prueba.
2. **Cloudflare** ▸ Workers y Pages ▸ geolab-karen-q7x4 ▸ Configuración ▸ Variables y secretos (Producción):
   - `GOOGLE_CLIENT_ID`: el ID de cliente (texto normal).
   - `ALLOWED_EMAILS`: tu correo de Google (varios separados por coma).
   - `ANTHROPIC_API_KEY`: clave de la API de Anthropic (tipo Secreto). Opcional.
   - `OPENAI_API_KEY`: clave de la API de OpenAI (tipo Secreto). Opcional.
3. Vuelve a desplegar el sitio para que tome las variables.
4. En GeoLab: Asistente ▸ Conectar ▸ **Entrar con Google**. Drive usa ese mismo ID, sin pegar nada.

Notas: una suscripción de Claude o ChatGPT no incluye uso de API, por eso la clave se guarda una vez en el servidor. El acceso con la cuenta de ChatGPT de Codex solo existe para su herramienta de terminal, no para páginas web.
