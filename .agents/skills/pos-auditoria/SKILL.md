---
name: pos-auditoria
description: Audita cambios o PR del POS con revisión independiente, análisis de pruebas, búsqueda de fallos silenciosos y veredicto basado en evidencia; no implementa ni publica.
---

# pos-auditoria

## Método
Usa $pos-contexto, verifica SHA base/head y CI; lee el diff completo del PR y los contratos relevantes, no solo el último commit. Clasifica riesgo con [protocolo](../../../docs/PROTOCOLO-CALIDAD.md). Reutiliza pruebas del mismo SHA y no las presentes como recién ejecutadas.
1. Revisión de código: busca regresiones, contratos rotos, concurrencia, lógica fuera de fase, complejidad y cambios no autorizados. Para severidad alta/crítica exige ruta causal, precondiciones realistas y evidencia; si no, marca riesgo pendiente.
2. Revisión de pruebas: mapea cada cambio/ESC a garantías y aserciones; busca casos negativos, límites, errores, reintentos, carrera y verificación real de estado. Una prueba que solo comprueba el toast, mocks o cobertura de líneas no demuestra persistencia.
3. Fallos silenciosos: busca catch vacío, catch→null/[], promesas no esperadas, timeouts, fallback, errores de permisos disfrazados de lista vacía, proyecciones optimistas mostradas como confirmadas, pérdida de cola, alertas sin recuperación y logs insuficientes. Traza al llamador antes de afirmar que es un fallo; un fallback deliberado puede ser correcto.
4. Si es crítica, aplica $pos-seguridad y $pos-auditoria-financiera según superficie; revisa recuperación/compatibilidad PWA, CI y reversión. Si el entorno admite revisores separados, dales el mismo SHA, contexto y objetivos, sin permisos de escritura; si no, ejecuta pasadas separadas y declara que no hubo independencia real. Consolida duplicados y contradicciones.
5. Ejecuta solo comprobaciones autorizadas; revisa la evidencia antes de emitir veredicto. No cambies código al auditar. Si se pide corregir, planifica y entrega a $pos-desarrollo.
## Informe
Nivel, SHA, alcance, evidencias comprobadas y pendientes, matriz de garantías, hallazgos ordenados (crítica/alta/media/baja), archivo/línea, reproducción/causa, impacto, prueba y corrección mínima. Veredicto APTO PARA PR / NO APTO PARA PR / NO CONCLUYENTE; para publicar requiere $pos-publicacion. Cero hallazgos es válido si existe evidencia suficiente. No aprobar en presencia de alta/crítica confirmada o garantía crítica sin demostrar.
## Fuentes
Adaptación de [code-reviewer](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/agents/code-reviewer.md), [silent-failure-hunter](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/agents/silent-failure-hunter.md), [pr-test-analyzer](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/agents/pr-test-analyzer.md) y [verification-loop](https://github.com/affaan-m/ECC/blob/4adeee6732a12d1540f49a4d50a38ce8c97f9a53/skills/verification-loop/SKILL.md).
