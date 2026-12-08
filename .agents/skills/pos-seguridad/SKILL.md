---
name: pos-seguridad
description: Revisa autorización, Firestore, Functions, datos personales, credenciales, dependencias y rutas de escritura del POS, especialmente cambios de permisos y operaciones sensibles.
---

# pos-seguridad

## Procedimiento
Usa $pos-contexto y [protocolo](../../../docs/PROTOCOLO-CALIDAD.md). No uses producción ni cuentas reales; analiza diff y rutas existentes afectadas.
- Matriz por admin, encargada, vendedora, perfil inactivo, no autenticado y UID ajeno. Contrasta js/nucleo/permisos.js, firestore.rules, reglas de datos, Functions y contratos; ocultar un botón no autoriza ni protege una operación.
- Prueba permisos negativos, manipulación de campos/importe/identidad, rutas directas históricas, reintento, idempotencia, autorización de descuento de un solo uso y límites Firestore. Admin SDK omite reglas: exige validación propia en el servidor.
- Revisa XSS en vistas/HTML, entradas, datos personales en logs/errores, tokens/PIN y secretos. config.js contiene configuración pública de Firebase, no equivale por sí misma a un secreto; verifica reglas y no imprimas valores privados.
- Inspecciona lockfiles, scripts de instalación, workflows, permisos y terceros. Los escaneos de dependencias externos requieren autorización del flujo de datos y herramienta; no ejecutar npm audit fix, actualizaciones automáticas, npx remoto, hooks ni MCP externos por defecto.
- Conserva las barreras de producción y el aislamiento del proyecto. No pruebes con escrituras reales ni despliegues por una revisión.
## Informe
Severidad + evidencia/ubicación + actor y precondiciones + impacto + prueba negativa + remediación. Diferencia vulnerabilidad confirmada de sospecha. No exageres severidad ni confundas aprobación de CI con seguridad completa.
## Fuentes
Adaptación de [security-review](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/skills/security-review/SKILL.md) y [security-reviewer](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/agents/security-reviewer.md).
