# ROMY

Controle su robot aspirador **ROMY** (C5, L6 Performance, L6 Animal…) desde Gladys, **en local**: iniciar, detener, volver a la base, nivel de batería y modo de succión. Gladys habla directamente con el robot en su red doméstica, sin la nube de ROMY.

## Antes de empezar

- El robot y Gladys deben estar en la **misma red local**.
- Asigne al robot una **dirección IP fija** en su router (reserva DHCP): Gladys lo encuentra a través de ella.
- La interfaz local del robot puede estar **bloqueada**. Su contraseña de **8 caracteres** está impresa como código QR en la etiqueta **bajo el depósito de polvo**, dentro del robot.

## Instalación

1. En Gladys, abra **Integraciones** y después la tienda de integraciones externas.
2. Busque **ROMY** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

En la pestaña **Configuración** de la integración:

| Campo                           | Función                                                                                                    |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Dirección IP del robot          | Por ejemplo `192.168.1.50`. Añada `:puerto` solo si el robot no escucha ni en 8080, ni en 10009, ni en 80. |
| Contraseña de la interfaz local | Los 8 caracteres de la etiqueta bajo el depósito de polvo. Déjelo vacío si la interfaz ya está abierta.    |
| Intervalo de actualización (s)  | Frecuencia de lectura del estado del robot (15 s por defecto, de 5 a 600 s).                               |
| Umbral de batería baja (%)      | Nivel por debajo del cual se activa el disparador «Batería baja» (20 % por defecto, 0 para desactivarlo).  |

Guarde y haga clic en **Probar la conexión**: aparecen el nombre del robot, su firmware, su estado y su batería. Si no, el mensaje indica qué comprobar (dirección, contraseña, robot encendido).

## Uso

El robot aparece en la pestaña **Descubrimiento** de la integración: haga clic en **Añadir**. El dispositivo de Gladys reúne:

- **Estado**: en reposo, limpiando, volviendo a la base, en la base, en pausa, necesita ayuda;
- **Limpieza**: iniciar (o reanudar) y detener la limpieza;
- **Modo de succión**: predeterminado, normal, silencioso, intensivo, muy silencioso, alto, auto;
- **Volver a la base**;
- **Batería** (%) y **Cargando**;
- los contadores del robot: tiempo total de limpieza (h), superficie limpiada (m²), distancia recorrida (m), número de limpiezas.

## Escenas y paneles

**Disparadores de escena**

- **Estado del ROMY cambiado**: el robot cambia de estado. Filtre por el nuevo estado y/o el anterior; variables `state`, `previous_state`, `battery`.
- **Limpieza terminada**: el robot terminó de limpiar (vuelve a su base o espera); variables `duration_minutes` y `battery`.
- **Batería baja**: la batería baja del umbral de la configuración; variable `battery`.
- **Alerta del robot**: robot atascado o levantado, depósito de polvo retirado, depósito de agua vacío (modelos fregadores). Filtre por la alerta; variables `alert` y `mode`.
- **Robot inaccesible**: el robot dejó de responder en la red local; variable `reason`.

**Acciones de escena**

- **Iniciar la limpieza**, con el modo de succión que elija (o el actual); salida `started`.
- **Detener el robot**; salida `stopped`.
- **Volver a la base**; salida `sent`.
- **Ajustar la succión**; salida `suction_mode`.
- **Leer el estado del robot**: salidas `reachable`, `state`, `battery`, `charging`, `suction_mode`, para condicionar las acciones siguientes (por ejemplo «solo si la batería supera el 50 %»).

**Widget de panel «Robot aspirador ROMY»**: batería en directo, estado, modo de succión, carga, depósito de polvo, depósito de agua y conexión, con los botones **Iniciar**, **Detener**, **Base** y **Succión** (elección del modo).

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad de Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/prohand/gladys-romy/issues).
