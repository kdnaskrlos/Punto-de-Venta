---
name: pos-publicacion
description: Evalúa preparación para publicación del POS, versiones, CI, compatibilidad, entorno de destino, respaldo y reversión; exige autorización explícita antes de desplegar.
---

# pos-publicacion

## Puerta de salida
Usa $pos-contexto y $pos-auditoria; consulta [protocolo](../../../docs/PROTOCOLO-CALIDAD.md), procedimientos de despliegue y recuperación. No autoriza por sí sola merge ni despliegue.
- Fija SHA exacto de candidato, base, versión pública, diff, CI y estado del PR. Verifica APP_VERSION/CACHE/SHELL/HUELLA_APP cuando corresponde publicar, no para cambios documentales. No aprobar a partir de CI de otro SHA.
- Revisa resultados unitarios, reglas/emulador, navegador y PWA según riesgo, y evidencia separada de Windows/Android instalados. Los fallos históricos conocidos permanecen visibles; cualquier excepción exige evidencia y decisión explícita.
- Para cambios financieros/de backend verifica ensayo en destino aislado autorizado, límites efectivos, respaldo, configuración/flags, orden de despliegue y compatibilidad con clientes antiguos. Planifica conciliación de IDs, UID, proyecto y marcas/conflictos, y retención de componentes necesarios hasta vaciar colas. No borrar datos/cachés/colas como solución automática.
- Define reversión comprobable por componente (frontend, Functions, reglas) y qué la bloquea; conservar una sola versión oficial y no crear otro piloto público sin permiso. Antes de cualquier acción externa, solicita autorización expresa de propietario para componente, SHA y entorno.
## Resultado
APTO PARA PUBLICAR / BLOQUEADO / EVIDENCIA INSUFICIENTE. Expón bloqueos y riesgos no bloqueantes, pruebas y ambientes, plan de corte, reversión y siguiente paso autorizado. Separa preparación local, revisión de PR, publicación y validación real; nunca afirmes que una sustituyó a otra.
## Fuentes
Adaptación de [production-audit](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/skills/production-audit/SKILL.md) y [verification-loop](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/skills/verification-loop/SKILL.md).
