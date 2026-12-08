---
name: pos-planificacion
description: Planifica cambios, delimita alcance y dependencias del POS; convierte escenarios comerciales aprobados en garantías comprobables antes de implementar.
---

# pos-planificacion

## Entrada
Usa $pos-contexto. Lee AGENTS.md y [protocolo de calidad](../../../docs/PROTOCOLO-CALIDAD.md). Verifica rama, SHA, PR, CI, versión pública y alcance autorizado.
## Procedimiento
1. Define objetivo, exclusiones, bloque del plan e IDs ESC existentes. Distingue conducta vigente, aprobación comercial futura y propuesta. No inventes ni anticipes reglas.
2. Traza vista → contrato de datos → núcleo → persistencia memoria/Firebase → reglas/Functions → cola/PWA. Localiza dependencias y contratos afectados; reutiliza evidencia previa.
3. Formula invariantes y criterios de aceptación observables; vincula cada criterio a pruebas unitarias, emulador, navegador o entorno aislado según riesgo.
4. Determina nivel de auditoría (rápida, estándar, crítica), riesgos de despliegue, compatibilidad y reversión. Enumera decisiones pendientes que impiden avanzar. Propón cambio mínimo por pasos.
5. Entrega plan, archivos previstos, pruebas, riesgos, exclusiones y siguiente acción. En diseño nuevo respeta aprobación del prototipo. Implementación usa $pos-desarrollo; revisión usa $pos-auditoria. Planificar no autoriza publicar.
## Fuentes
Adaptación propia de [TDD](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/skills/tdd-workflow/SKILL.md) y [contexto y decisiones](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/skills/context-and-decisions/SKILL.md); AGENTS.md prevalece.
