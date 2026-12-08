# Protocolo de calidad y auditoría POS

Aprobado por el propietario el 08/12/2026 para adoptar selectivamente prácticas de [ECC](https://github.com/affaan-m/ECC/tree/4adeee6732a12d1540f49a4d50a38ce8c97f9a53). Es un procedimiento propio del POS, no una dependencia instalada ni una certificación. AGENTS.md, decisiones aprobadas y alcance de cada fase prevalecen. No se agregan hooks, MCP, paquetes, credenciales, servicios externos ni automatismos de publicación.

## Enrutamiento

| Nivel | Alcance | Skills y verificación |
| --- | --- | --- |
| Rápida | Documentación, texto o ajuste visual aislado sin efecto en lógica, interacción crítica ni datos | contexto + comprobación del diff/resultado; prueba visual cuando aplica |
| Estándar | Comportamiento o funcionalidad sin riesgo financiero o de acceso | contexto + planificación + desarrollo TDD + auditoría + unitarias y navegador dirigidos según impacto |
| Crítica | Cobro, caja, inventario, comisiones, autorización, datos/contratos, concurrencia, offline, migración, reglas/Functions o cambios de PWA con riesgo de pérdida | anterior + auditoría financiera/seguridad pertinentes + emulador, navegador/PWA y regresión; publicación requiere puerta propia |
| Publicación | Cualquier actualización de versión oficial o componente remoto | auditoría + publicación, SHA exacto, autorización expresa y evidencia del entorno aplicable |

Eleva el nivel si hay impacto transversal; no por tamaño del diff. No reduzcas garantías críticas por ahorro de tokens. Para revisión solamente, omite implementación. Para tarea documental, no inventes RED/GREEN ni ejecutes pruebas financieras sin motivo. Una revisión independiente puede ser otro agente/contexto de solo lectura si la herramienta lo admite; si no, declarar revisión por pasadas, no fingir independencia.

## Skills propias
- [$pos-contexto](../.agents/skills/pos-contexto/SKILL.md): recuperar memoria, delimitar fase y cerrar documentación.
- [$pos-planificacion](../.agents/skills/pos-planificacion/SKILL.md): plan, dependencias, criterios y pruebas.
- [$pos-desarrollo](../.agents/skills/pos-desarrollo/SKILL.md): TDD, implementación y regresión.
- [$pos-auditoria-financiera](../.agents/skills/pos-auditoria-financiera/SKILL.md): invariantes de caja, cobros, inventario, comisiones y colas.
- [$pos-seguridad](../.agents/skills/pos-seguridad/SKILL.md): permisos, reglas, Functions y secretos.
- [$pos-auditoria](../.agents/skills/pos-auditoria/SKILL.md): revisión, pruebas, fallos silenciosos y veredicto de PR.
- [$pos-publicacion](../.agents/skills/pos-publicacion/SKILL.md): puerta de publicación y reversión, no autorización.

## Evidencia y comandos reales

Consulta package.json y el [workflow vigente](../.github/workflows/verificar-reglas-firestore.yml) antes de ejecutar. No usar comandos genéricos de ECC sin adaptación.
| Control | Comando / fuente |
| --- | --- |
| Unitarias y núcleo replicado | `npm test` |
| Emulador local | workflow: `node --test --test-concurrency=1 pruebas/firebase/cobros.cjs pruebas/firebase/cestas-atomicas.cjs`, con dependencias y FIRESTORE_EMULATOR_HOST local comprobado |
| Navegador | `npm run e2e` si están sus dependencias; alternativa exacta en workflow para NODE_PATH y suites |
| Huella/PWA | `node pruebas/pwa/huella.cjs`, cotejar HUELLA_APP; actualización, puente e histórica según workflow |
| Diff y seguridad | `git diff origin/main...HEAD` (o base real del PR), revisión de código/reglas y pruebas negativas; inspección local de dependencias |
| Aceptación de destino | Entorno remoto aislado o real solo con permiso explícito; pruebas de PWA instalada Windows/Android cuando corresponda |

No hay scripts build/lint/typecheck en package.json actual; marcar N/A, no añadir dependencias por rutina. No usar npm audit fix ni escáneres remotos automáticos. No ejecutar prueba remota sin comprobar entorno y permiso. Separar local/CI/remoto; una CI verde no demuestra aceptación en destino. Cada nueva evidencia debe identificar SHA, comando o enlace, ambiente, resultado y límites. Si una prueba crítica no se ejecutó, marcar NO VERIFICADA y bloquear la publicación afectada. Cobertura de escenarios críticos y aserciones reales por encima de porcentaje global.

## Formato de informe
1. Nivel, SHA/base, alcance y exclusiones.
2. Tabla ESC/garantía | evidencia | resultado (PASA / FALLA / NO VERIFICADA / N/A) | ambiente.
3. Hallazgos por severidad: archivo/línea, causa, precondiciones, efecto, prueba y corrección; confirmado vs hipótesis. Crítica: pérdida/corrupción financiera o de datos, acceso indebido grave; alta: regresión material o camino que rompe un flujo crítico; media/baja: impacto limitado. No aprobar altas/críticas confirmadas sin corregir; no convertir escenarios futuros en bloqueos actuales sin evidencia.
4. Veredicto de PR y, si se solicita, puerta de publicación independiente. Qué falta y un siguiente paso.
5. Actualizar estado y bitácora según pos-contexto y escenarios afectados cuando haya cambios/evidencia nueva.

## Adopción inicial
Aplicar revisión crítica al PR #27 (2.0.1) antes de avanzar a 2.0.2; usar CI existente y no crear un piloto adicional. Este protocolo no acredita una auditoría ejecutada, no modifica la política comercial y no concede permisos de despliegue. Revaluar carga de trabajo y duplicidades tras la primera aplicación.
