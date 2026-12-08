---
name: pos-desarrollo
description: Implementa cambios acotados en el POS mediante pruebas primero, evidencia RED/GREEN, regresión y verificación de los contratos afectados.
---

# pos-desarrollo

## Entrada
Usa $pos-contexto y el plan aprobado; si no existe, aplica $pos-planificacion. No ampliar la fase ni cambiar arquitectura o reglas sin autorización.
## Ciclo
- Identifica el runner existente, módulos y ESC aplicables. Por cada corrección reproduce el defecto con una prueba que falle por el motivo esperado (RED), no por configuración. Para nueva funcionalidad especifica la conducta antes de programar. Para documentación o refactor puramente mecánico, justifica si RED no aplica.
- Implementa lo mínimo (GREEN); repite la prueba, registra salida, revisa el diff y refactoriza solo si aporta valor. Conserva casos históricos. Verifica memoria y Firebase si cambia el contrato; replica núcleo de Functions según script existente.
- Cubre éxito, rechazo, límites, permisos y concurrencia cuando corresponda. No simules atomicidad en memoria como evidencia de reglas reales; no elimines aserciones para obtener verde.
- Ejecuta comandos pertinentes del [protocolo](../../../docs/PROTOCOLO-CALIDAD.md). No inventes build, lint ni TypeScript si no existen. No instales herramientas ni actualices dependencias automáticamente.
- Registra tabla criterio/ESC → prueba → RED/GREEN → resultado/regresión → evidencia. Declara no ejecutado y motivo; cobertura por escenarios críticos, no porcentaje arbitrario.
- Entrega diff acotado a $pos-auditoria, con estado/bitácora actualizados en el mismo PR. No integres ni publiques por iniciativa propia.
## Fuentes
Adaptación de [tdd-workflow](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/skills/tdd-workflow/SKILL.md), [e2e-testing](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/skills/e2e-testing/SKILL.md) y [verification-loop](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/skills/verification-loop/SKILL.md).
