# Cloude Zeth

[Probar Cloude Zeth](https://nube.zethalvarezh.com/) · [Portafolio de Zeth Álvarez](https://zethalvarezh.com/#proyectos) · [Arquitectura y operación](docs/arquitectura.md)

Nube personal de una cuenta. Vue 3 y FastAPI permiten guardar archivos, consultar metadatos y editar código desde un navegador. El portafolio abre una demo interactiva con datos de ejemplo. En la demo, los cambios viven en la memoria de la pestaña y se descartan al recargar, iniciar sesión o reiniciarla.

## Entrar en mi nube

En el equipo Windows de la instalación original, abre **Primer acceso.cmd**. Copia la clave inicial al portapapeles y abre el [formulario privado](https://nube.zethalvarezh.com/#acceso). Pega la clave, inicia sesión y elige una contraseña personal de al menos 12 caracteres. Tras cambiarla, la clave inicial queda desactivada. Puedes cambiar la contraseña desde el menú de tu cuenta.

El acceso inicial depende de un secreto protegido por Windows fuera del repositorio. Descargar el código del proyecto solo permite crear una instalación propia. No hay registro público.

## Uso

- Arrastra varios archivos o pulsa **Subir archivos**. Abre una carpeta para subir directamente a ella.
- Pulsa **/** o **Ctrl+K** para buscar por nombre. Usa el menú de tres puntos o clic derecho para ver detalles, mover, renombrar, marcar favoritos, descargar o enviar a la papelera.
- Abre un archivo para consultar su ubicación, fechas locales, MIME, tamaño, versión y SHA-256. Hay vista previa de imágenes, PDF, audio y video compatibles con el navegador, código y texto.
- El botón de hoja con **+** crea un archivo de texto. Usa **Editar** y **Ctrl+S** o **⌘S**. Si otra sesión se adelantó, descarga tus cambios antes de actualizar.
- Cambia entre español, inglés y Digimoji con el selector superior. La transición letra por letra incluye los nombres, las rutas y los metadatos. El alfabeto cambia en pantalla y los datos originales se conservan para buscar, editar y descargar.
- Abre **Recursos.zip** en la demo para probar el explorador ZIP. Usa la ruta o la flecha para subir de nivel. Puedes buscar, abrir y descargar elementos dentro del ZIP. El menú **Guardar una copia** permite elegir nombre y carpeta para editar la copia por separado.
- El límite inicial de la aplicación es 5 GB en total, 5.000 elementos y 90 MiB por archivo. La papelera ocupa espacio. La edición admite texto UTF-8 de hasta 1 MiB. El número de versión evita sobrescrituras concurrentes y no constituye un historial recuperable.

## Desarrollo local en Windows

Probado con Python 3.13, Node 24, Chrome y Wrangler 4. Ejecuta desde la raíz, con Python 3.13 o posterior en PATH. Si usas uv, puedes crear el entorno con `uv venv --python 3.13 --seed`.

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run build
.venv\Scripts\python scripts/local.py
```

El último comando genera credenciales locales independientes en `.env` y `.dev.vars` y muestra la primera clave de desarrollo. Inicia cada servicio en una terminal distinta desde la raíz.

```powershell
.venv\Scripts\python -m uvicorn backend.main:app --port 8000
npx.cmd --yes wrangler dev --local --port 8787
npm.cmd --prefix frontend run dev
```

Abre [Vite](http://127.0.0.1:5173). En desarrollo se usa SQLite en `.local` y el emulador de R2 en `.wrangler`. No hace falta acceder a la nube de producción. Usa siempre `--local` para las pruebas.

## Verificación

```powershell
.venv\Scripts\python -m pytest -q
.venv\Scripts\ruff check backend scripts tests
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
```

La prueba de navegador usa Chrome y el servidor de Vite en el puerto 5173. Para probar otra dirección, configura `TEST_URL`. Solo toca la demo de la pestaña de prueba.

## Recursos

La paleta Aura violeta y la fuente [Digimoji Anime](https://github.com/ZethAlvarez01/Digi-Typography) las aportó el autor del portafolio. El proyecto tipográfico de fans indica que su licencia está por definir. Los derechos de Digimon pertenecen a sus respectivos titulares. La interfaz utiliza DM Sans y Lucide.

Las fotos de ejemplo provienen de Unsplash. [Monte Fuji](https://unsplash.com/photos/BbhocbEsA8E), [Tokio](https://unsplash.com/photos/4CMq1GxDSPA), [Aura violeta](https://unsplash.com/photos/IOpsi2Q5kOA) y [Pacífico](https://unsplash.com/photos/11Sw1SVPPKo).

