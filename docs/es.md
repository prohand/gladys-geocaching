# Geocaching

Siga su cuenta de [Geocaching](https://www.geocaching.com) en Gladys: número de hallazgos, cachés escondidos, puntos favoritos, recuerdos, puntos favoritos recibidos, además de los geocachés y objetos viajeros (Travel Bugs, geomonedas) que elija seguir. Los datos proceden de la API oficial de Geocaching (nube), leída una vez por hora por defecto.

## Antes de empezar: acceso a la API de Geocaching

La API de Geocaching está reservada a los socios aprobados por Geocaching HQ, igual que para Home Assistant:

1. Solicite acceso a la API a Geocaching HQ (vea la [documentación de la API](https://api.groundspeak.com/documentation)).
2. Cree una aplicación y anote su **ID de cliente** (consumer key) y su **secreto de cliente**.
3. Declare la **URI de redirección** de Gladys en la aplicación. Gladys la elige: haga clic una vez en **Conectar** (paso 3 más abajo), léala en los registros de la integración (`Authorization requested, redirect URI: ...`) y añádala a su aplicación.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **Geocaching** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

1. Abra la pestaña **Configuración** de la integración.
2. Introduzca el **ID de cliente** y el **secreto de cliente** de su aplicación y guarde.
3. Haga clic en **Conectar**: inicie sesión en geocaching.com y permita que Gladys lea su cuenta.
4. Opcional: indique los **geocachés seguidos** (`GC1A2B3, GC4D5E6`) y los **objetos viajeros seguidos** (códigos públicos `TB1A2B3`), 50 como máximo de cada, separados por comas.
5. Opcional: cambie el **intervalo de actualización** (en segundos, de 15 minutos a 24 horas, 1 hora por defecto).

El botón **Probar la conexión** lee la cuenta enseguida y muestra lo que encontró. Cuando Geocaching rechaza la conexión (acceso revocado, autorización caducada), el estado lo indica: haga clic de nuevo en **Conectar**.

## Dispositivos

Abra la pestaña **Descubrir** para añadir los dispositivos:

- **Geocaching _jugador_**: hallazgos, escondites, puntos favoritos por dar, recuerdos, puntos favoritos recibidos (contadores con historial).
- **Un dispositivo por geocaché seguido**: sus puntos favoritos y el día en que lo encontró.
- **Un dispositivo por objeto viajero seguido**: la distancia recorrida (km) y su ubicación (`GC… nombre` del geocaché, o `@jugador` que lo lleva).

## Escenas y paneles

**Disparadores** (categoría Integraciones del editor de escenas):

- **Nuevos hallazgos**: su número de hallazgos ha aumentado. Variables: jugador, hallazgos totales, nuevos hallazgos.
- **Puntos favoritos recibidos**: otros jugadores dieron puntos favoritos a sus geocachés. Variables: total recibido, nuevos puntos.
- **Geocaché seguido hallado**: registró un geocaché seguido como hallado (filtro por geocaché). Variables: código, nombre, fecha.
- **Objeto viajero movido**: un objeto seguido cambió de geocaché o de portador (filtro por objeto). Variables: ubicación, geocaché, portador, distancia, desaparecido.
- **Cuenta desconectada**: Geocaching rechazó la conexión, hay que volver a hacer clic en **Conectar**. Variable: motivo.

Los cambios se detectan entre dos actualizaciones; los últimos datos se guardan en el volumen de la integración, de modo que un reinicio no pierde ni repite ningún evento.

**Acciones**:

- **Actualizar la cuenta de Geocaching**: lee la cuenta ahora y devuelve sus contadores.
- **Consultar un geocaché** (código `GC…`): nombre, propietario, puntos favoritos, hallado o no, fecha, enlace.
- **Consultar un objeto viajero** (código `TB…`): nombre, ubicación, geocaché, portador, distancia, desaparecido, enlace.

**Widget** — **Cuenta Geocaching**: hallazgos, escondites, puntos favoritos, recuerdos y favoritos recibidos; cuántos geocachés seguidos ha encontrado, dónde está cada objeto viajero, la hora de la última actualización y un botón **Actualizar**.

## Privacidad

La integración solo lee su cuenta. Los tokens permanecen en la configuración de Gladys y nunca se escriben en los registros.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/prohand/gladys-geocaching/issues).
