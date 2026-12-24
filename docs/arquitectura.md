# Arquitectura y operación

## Flujo de datos

1. El Worker de Cloudflare sirve los archivos de `frontend/dist` en el subdominio de la nube. La demo usa archivos públicos de ejemplo y memoria del navegador.
2. Para el espacio privado, el Worker valida el origen de las escrituras y limita los intentos de acceso. Se comunica con FastAPI por HTTPS. El servidor comprueba la huella pública SHA-256 de la clave de servicio en cada llamada. El Worker se comunica con [R2 mediante un binding privado](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/).
3. La clave de incorporación se deriva con HMAC de un secreto aleatorio de 256 bits. Tras el primer cambio se valida una contraseña mediante Argon2id. FastAPI firma un JWT con caducidad de ocho horas. El Worker lo entrega en una cookie `__Host-nube` con Secure, HttpOnly y SameSite Strict. El cierre de sesión elimina la cookie. Cada cambio de contraseña invalida todos los tokens anteriores.
4. Los archivos se almacenan en R2 con claves aleatorias. El Worker valida la sesión antes de escribir y R2 comprueba el SHA-256. Al descargar, el Worker pide la clave del objeto a la API y responde como adjunto sin caché. Vue crea vistas previas temporales. Los archivos HTML se muestran como texto.
5. La API guarda el catálogo de esta cuenta en el documento `personal` de la colección `nube_v2` en Atlas. Cada elemento tiene identificador, carpeta padre, nombre, fechas UTC, tamaño, favorito, estado de papelera y versión. Los archivos también tienen MIME, huella y clave interna. La API excluye las claves de almacenamiento de los listados.

## Exploración de ZIP

Vue carga zip.js al abrir el primer ZIP. Descarga el contenedor una vez para navegar y mantiene su índice en memoria, separado del catálogo. Los directorios implícitos se reconstruyen a partir de las rutas. Las vistas previas y descargas descomprimen individualmente los elementos en el navegador. Solo la acción explícita de guardar una copia crea un archivo en la nube.

Se admiten tres niveles de ZIP anidados, hasta 5.000 elementos por ZIP y 48 niveles de ruta. Cada archivo descomprimido se limita a 90 MiB. Se rechazan rutas absolutas, recorridos al directorio superior, enlaces simbólicos y nombres en conflicto. Los elementos cifrados aparecen con candado. El archivo ZIP original siempre se puede descargar.

## Escrituras y borrados

El catálogo tiene una revisión que se compara antes de reemplazarlo. Una edición de contenido comprueba además la versión del archivo. El límite de 5.000 entradas mantiene el catálogo acotado. Para un volumen mayor habría que paginar y separar las entradas.

Las carpetas en papelera ocultan a sus descendientes. El borrado definitivo retira el subárbol y registra los objetos de R2 que hay que eliminar. Tras cada edición o purga se procesa esa cola en lotes. Si se interrumpe la conexión justo después de subir un objeto y se desconoce el resultado de la escritura en Atlas, se conserva el objeto por precaución. Ante diferencias de uso de espacio, compara el inventario de R2 con las claves de Atlas antes de borrar nada. Mantén copias de seguridad aparte.

## Despliegue actual

| Componente | Ubicación |
| --- | --- |
| Vue, Worker y pruebas | Este repositorio |
| Router de Python en Render | Copia de `backend/nube.py` en [Repo_fullstack/backend/app/nube.py](https://github.com/ZethAlvarez01/Repo_fullstack/blob/main/backend/app/nube.py) |
| Tarjeta del portafolio | [Repo_fullstack/frontend/src/App.vue](https://github.com/ZethAlvarez01/Repo_fullstack/blob/main/frontend/src/App.vue) |
| Catálogo | Base configurada en Render mediante MONGODB_URI y MONGODB_DB |
| Objetos privados | Bucket independiente con binding FILES en wrangler.jsonc |

Para actualizar la API integrada, sincroniza el router y las dependencias con el repositorio del portafolio y prueba antes de publicar. La API reutiliza la conexión de Atlas del servicio. Los cambios del frontend de la nube se publican con `npm.cmd --prefix frontend run build` y `npx.cmd --yes wrangler deploy` desde este proyecto. El comando de despliegue apunta a producción.

## Otra instalación

El módulo `backend.main:app` permite servir FastAPI de forma independiente. Configura MongoDB y la huella de la clave como en `.env.example`. Inicia con `python -m uvicorn backend.main:app --host 0.0.0.0 --port $PORT` en Render. La comprobación de salud es `/health`.

Ajusta el dominio, el nombre del Worker, la URL HTTPS de tu API y el bucket privado en `wrangler.jsonc`. En Windows, `python scripts/acceso.py pin` crea o consulta un secreto protegido por DPAPI bajo `%LOCALAPPDATA%\NubeLocal\worker.dpapi` y muestra solo su huella. Usa la huella como NUBE_PIN en Render. Una vez publicado tu Worker, `python scripts/acceso.py deploy` configura el secreto NUBE_KEY en Cloudflare. `python scripts/acceso.py copy` copia la clave inicial. Cambia la URL del lanzador si utilizas otro dominio.

No publiques .env, .dev.vars, volcados de la base ni credenciales. No actives acceso público en el bucket. Una copia de la aplicación no contiene los archivos personales ni permite recuperar una contraseña olvidada.
