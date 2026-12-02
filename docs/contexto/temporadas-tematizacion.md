# Temporadas: tematización

Última actualización del contexto compartido: 2 de diciembre de 2026.

## Navidad de 2026

- El usuario pidió decorar todo el dashboard del residente en diciembre y poner un árbol en el círculo del semáforo. El horario provisional de la ceremonia es el sábado 5 de diciembre a las 21:00 en Ciudad de México.
- El árbol aparece decorado con los focos apagados antes de la hora. Enciende la estrella y los focos al llegar el momento con el panel abierto, y recupera el estado al volver a la pestaña. El efecto de luces y nieve respeta la preferencia de movimiento reducido.
- La configuración del tema define el rango del 1 al 31 de diciembre y el instante del encendido. Administradores y vigilancia conservan su presentación.
- Ilustraciones generadas con la herramienta ImageGen integrada y optimizadas en WebP transparente. `arbol.webp` representa un abeto natural frontal con esferas rojas y doradas, cinta de terciopelo borgoña, estrella dorada mate, regalos y focos apagados. `guirnalda.webp` representa una rama horizontal de abeto con piñas, frutos rojos y un lazo borgoña central, con iluminación ambiental neutra. Ambos archivos están en `frontend/src/assets/navidad/`.
- Compilación y 53 pruebas de Node aprobadas. El ensayo local con datos ficticios comprobó el árbol apagado y el encendido sin recarga en móvil, el estado encendido con movimiento reducido en escritorio y el panel base fuera de temporada. Publicación pendiente de autorización.

## Resumen

Tematización estacional del Resident Dashboard de San Isidro (Septiembre/Mes Patrio primero): decisiones, detalles aprobados y descartados, y pendientes.

## Detalles

- Quiere tematizar el Resident Dashboard por temporada/mes; arranca con Septiembre (Mes Patrio) y habrá más temas después.
- Solo el dashboard del vecino; Admin y Vigilancia no se tocan.
- Quiere que cualquier tema futuro funcione sin tocar código de componentes (solo agregar config).
- No quiere perder la identidad de la UI: debe verse "el mismo San Isidro 2.0, pero en septiembre", no una bandera ni un sticker pegado; los detalles deben vivir donde ya hay algo.
- Descartó reemplazar las 248 clases `orange-*` de Tailwind (demasiado invasivo).
- Aprobados: papel picado sutil arriba, borde superior tricolor en tarjetas, sombrero mexicano sobre el círculo del semáforo, textura de fondo sutil, semáforo con tonos bandera, confeti de fondo muy tenue, cenefa geométrica en headers existentes (Avisos, Historial), glow tricolor en hover de acciones rápidas, pulso verde en contador, destello tricolor al abrir recibo (easter egg), saludo patrio, ícono patrio (dejó que se propusiera el lugar), blobs de fondo en verde/rojo.
- Descartados: badge/pin en el avatar; animación de destellos al entrar al dashboard ("muy simple para justificar su existencia").
- Estado al cierre de sesión: textura de fondo se ve por encima del contenido (sin resolver); sombrero del semáforo se ve mal (pausado); cenefa de Historial se veía rara (fix sin confirmar); faltan sidebar, ModalRecibo y useCountUp.
- Resumen completo de la sesión pedido como `.md` para pasarlo a otro chat.

## Uso de este documento

Este documento conserva el contexto histórico proporcionado por el usuario. Los estados y pendientes corresponden a la fecha indicada; verificar el código actual antes de continuar la implementación.
