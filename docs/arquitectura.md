# Arquitectura

## Tablas

### users
Columna   |  Tipo     |  Para qué 
user_id      UUID        identificador unico
username     STRING      nombre de usuario
pass         BCrypt      contraseña hasheada del usuario
rol          STRING      Rol del usuario YO
create_date  datetime    Fecha de registro del usuario

### files
Columna   |    Tipo       |  Para qué 
file_id        UUID          identificador unico
user_id        UUID          identificador unico
filename       STRING        nombre del archivo
size           BIGINT         tamaño del archivo
type           STRING        tipo de archivo
folder_id      UUID          carpeta padre
create_date    datetime      fecha de creacion del archivo

### folders
Columna         |    Tipo       |  Para qué 
folder_id            UUID          identificador unico
folder_name          STRING        nombre de la carpeta
user_id              UUID          dueño de la carpeta
parent_folder_id     UUID          folder_id padre NULL si esta en raiz
create_date          datetime      fecha de creacion del folder
