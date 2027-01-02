# Auditoría de preparación para lanzamiento público con dinero real

Fecha: 2027-01-01

## Veredicto

El proyecto **no está apto** para aceptar depósitos, recibir apuestas de dinero real, pagar premios, retirar fondos ni operar como casino con dinero real. Está construido y documentado para operar únicamente con créditos virtuales (VC).

No se debe habilitar `ENABLE_REAL_MONEY_RAILS` como si fuese un interruptor de producción. Ese flag aparece en documentación, pero no existe una arquitectura financiera regulada detrás de él.

Este documento es una auditoría técnica y de preparación. No sustituye asesoría legal, fiscal, contable, regulatoria ni una revisión de licencias por profesionales habilitados en la jurisdicción de operación.

## 1. Lo que sí existe

- Autenticación con contraseñas hash, verificación de correo, sesiones Redis y cookie HttpOnly/Secure.
- CSPRNG de Node para juegos autoritativos (`crypto.randomInt`).
- Idempotencia y bloqueo transaccional de wallet para rondas.
- Ledger de juego con `game_rounds`, `wallet_transactions` y `audit_events`.
- Pruebas de RTP, idempotencia y aislamiento entre usuarios.
- Cabeceras de seguridad, CSP, rate limiting y validación de entradas.
- UI legal que declara expresamente que el producto no ofrece dinero real ni pagos.

Estas capacidades son una base razonable para un producto VC. No constituyen un sistema de pagos ni una infraestructura de juego regulado.

## 2. Bloqueadores críticos

### 2.1 No existe una integración PSP real

Archivo: `apps/web-gateway/routes/payments.js`

- `/payments/oxxo` solamente genera un PIN local y guarda un voucher pendiente.
- No llama a un procesador, banco o PSP.
- No existe webhook de confirmación.
- No hay firma/verificación de webhook ni manejo de reintentos, duplicados o eventos fuera de orden.
- No existe retiro o payout.
- El router no está montado en `apps/web-gateway/server.js`, por lo que las rutas están inactivas.

### 2.2 Los vouchers no acreditan una cuenta financiera

Archivo: `services/game-engine/db/migrations/20261230_registration_and_gift_cards.sql`

- `payment_vouchers` contiene montos `NUMERIC` en MXN, pero no se vincula a una ledger financiera.
- La redención de gift card marca el voucher como pagado, pero no acredita `wallets.balance`.
- No existe conciliación entre PSP, banco, voucher, ledger y wallet.
- No existe estado completo para cancelación, reembolso, contracargo, disputa o devolución.

### 2.3 Existe incompatibilidad entre identidades y ledgers

Archivos:

- `database/migrations/001_initial.sql`
- `database/migrations/005_user_auth.sql`
- `services/game-engine/db/migrations/20261230_registration_and_gift_cards.sql`

El ledger de juego usa `users.id` UUID. El registro de pagos usa `user_auth.user_id` como texto. Antes de cualquier dinero real se necesita una identidad canónica y referencias consistentes, o un diseño explícito de cuentas separadas.

### 2.4 La edad se valida solo en el cliente

Archivos:

- `apps/web-gateway/public/js/auth-form.js`
- `apps/web-gateway/routes/profile-auth.js`

El navegador calcula si la fecha de nacimiento corresponde a una persona mayor de 18 años, pero el backend de registro no recibe, valida ni persiste `dateOfBirth`. Un cliente puede omitirse o modificarse. Esto no es verificación de edad.

### 2.5 No existe KYC/AML/CTF operativo

No se encontraron implementaciones de:

- verificación documental o biométrica;
- screening contra sanciones/PEP;
- perfil de riesgo del jugador;
- fuente de fondos/riqueza;
- monitoreo de transacciones;
- reportes regulatorios;
- revisión manual y evidencia de decisión;
- caducidad y renovación de KYC;
- bloqueo de retiros y montos hasta completar verificaciones.

Un checkbox y campos como `sourceOfFunds` no son KYC.

### 2.6 No existe juego responsable operativo

No hay controles de:

- autoexclusión temporal/permanente;
- períodos de enfriamiento;
- límites de depósito, pérdida, apuesta y tiempo;
- recordatorios de realidad;
- bloqueo por señales de riesgo;
- canal de ayuda y derivación;
- historial de aceptación/cambio de límites;
- exclusión central cuando exista en la jurisdicción.

### 2.7 No existe control geográfico regulatorio

No se encontró geofencing de jurisdicción o política de acceso para dinero real. La validación de origen/CORS no demuestra que un jugador se encuentra físicamente en una jurisdicción permitida.

### 2.8 No existe ledger de fondos reales

El wallet actual es de VC. Para dinero real se necesita un ledger separado, inmutable, idempotente y conciliable. No se debe reutilizar `wallets.balance` como saldo fiat.

Mínimo requerido:

- unidades menores por moneda;
- doble entrada o modelo equivalente verificable;
- disponibilidad, reserva, bono bloqueado y retiro pendiente como estados separados;
- historial de todas las transiciones;
- reconciliación contra PSP/banco;
- reversiones controladas mediante asientos compensatorios, nunca edición destructiva;
- bloqueos y límites en cada operación;
- separación estricta entre VC, bonos no retirables y fondos reales.

### 2.9 Fail-open de infraestructura

Archivo: `apps/web-gateway/server.js`

Si Redis no está disponible, el gateway usa un stub en memoria. Para dinero real esto debe fallar de forma cerrada: no permitir sesiones, pagos, apuestas o retiros cuando falta una dependencia crítica.

También debe evitarse cualquier fallback de autenticación/usuarios en memoria en producción.

### 2.10 Audits y producción todavía no cumplen un estándar regulatorio

- No hay retención/archivado de auditoría demostrado para el periodo legal requerido.
- No hay observabilidad financiera ni alertas de conciliación.
- No hay procedimiento de incidente, disaster recovery ni restauración probada.
- No hay copias, RPO/RTO, inventario PCI o evidencia de control de acceso.
- La GitHub Actions existente permite a un agente remoto escribir en el repositorio, lo que no es apropiado como control de liberación financiera sin endurecimiento, revisiones obligatorias y separación de funciones.

## 3. RNG, RTP y certificación

El motor autoritativo usa CSPRNG de Node en los motores revisados, y las pruebas verifican bandas de RTP. Esto es positivo, pero insuficiente para lanzamiento regulado.

Faltan:

- especificación normativa del RNG;
- historial y versionado inmutable de cada matemáticas de juego;
- separación entre configuración operativa y parámetros aprobados;
- certificación independiente del RNG y de cada juego;
- control de cambios con doble aprobación;
- artefactos reproducibles del build desplegado;
- pruebas independientes, no solo pruebas del mismo repositorio;
- procedimiento para incidentes de sesgo, configuración incorrecta o rollback de rondas.

`game_configs.rtp_bps` no debe ser editable por un administrador ordinario si la jurisdicción exige matemáticas aprobadas. Cualquier cambio necesita workflow de cumplimiento y nueva aprobación/certificación cuando aplique.

## 4. Propiedad intelectual y derechos

### Estado actual

- `package.json`/README declaran el producto “Proprietary / Internal”, pero no existe un `LICENSE` raíz con texto legal completo ni una asignación de derechos.
- El archivo de licencias del kit solo cubre parte de Phaser, Three.js, Rapier y tipografías.
- Las imágenes Pomelli/Gemini/IA y algunos activos visuales no tienen un manifest de procedencia, creador, fecha, términos comerciales y autorización de uso.
- No se encontró un inventario consolidado de originales del equipo frente a activos comprados, generados, de terceros o enviados por clientes.
- Git muestra contribuciones, pero no sustituye acuerdos de cesión/IP con empleados, contratistas o colaboradores.
- No hay evidencia en el repo de registro de marca, licencia o asignación al propietario/empresa.

### Acciones requeridas para sustentar derechos

1. Crear una entidad propietaria que reciba o conceda licencias de código, marca y contenido.
2. Preparar un SBoM/licence manifest por dependencia y activo.
3. Obtener por escrito cesiones o licencias de cada colaborador/contratista que haya creado código, arte, audio, nombre, logo, UI o reglas de juego.
4. Documentar la procedencia de los activos generados con IA y revisar los términos comerciales del proveedor vigente.
5. Separar claramente: obra original, dependencia de código abierto, stock/licenciado, contenido generado, y material con derechos reservados.
6. Mantener recibos, contratos, facturas, versiones fuente, prompts y pruebas de autoría cuando sean útiles como evidencia.
7. Realizar búsqueda y registro de marca; validar dominio y acuerdos de cesión.
8. Encargar a un abogado de propiedad intelectual una revisión de cadena de titularidad. El repo por sí solo no puede demostrar que todos los derechos pertenecen a una sola persona o entidad.

## 5. Requisitos legales y comerciales

Antes de operar con dinero real se necesita, según la jurisdicción objetivo:

- entidad legal, registros fiscales y beneficiarios finales;
- permiso/licencia de juego remoto;
- producto, juegos, mecánicas, RTP y dominios aprobados;
- AML/CTF, KYC, sanciones, privacidad y retención;
- términos, privacidad, cookies, publicidad y consentimiento;
- política de reclamos, pagos, reembolsos, contracargos y fondos de clientes;
- seguro, fianza o reservas cuando sean exigibles;
- PSP/banquero que acepte explícitamente casino online en esa jurisdicción;
- geo-bloqueo y matriz de países/provincias permitidos;
- programa de juego responsable;
- procedimiento fiscal para apuestas, premios y retenciones;
- asesoría local escrita que confirme que el modelo puede ofrecerse.

Las cifras, tasas, organismos y obligaciones descritas en `COMPLIANCE.md` son un punto de partida interno, no deben tratarse como vigentes ni completas sin validación por un profesional local.

## 6. Ruta segura de implementación

### Fase 0: decisión corporativa y regulatoria

- Elegir una jurisdicción inicial y una entidad operadora.
- Obtener opinión legal escrita sobre licencia, PSP, publicidad, fiscalidad, KYC y geografía.
- Decidir si el producto será VC-only con monetización no canjeable o juego de dinero real regulado.

### Fase 1: endurecimiento VC público

- Política de privacidad, términos y aviso de edad reales.
- Edad validada en servidor y proveedor de verificación.
- Fail-closed para Redis/Postgres/engine.
- Rotación y gestión de secretos, MFA de administración, mínimos privilegios.
- Observabilidad, backups probados, plan de incidentes y release signing.
- CI obligatorio con tests, SAST, secret scanning, dependency audit y revisión.
- Prueba de penetración independiente antes de cualquier dinero real.

### Fase 2: dominio de cumplimiento

- Cuentas KYC/KYB, casos y evidencia.
- Screening y alertas de comportamiento.
- Límites, pausa, autoexclusión y juego responsable.
- Geolocalización y lista de jurisdicciones permitidas.
- Auditoría legal y reportes exportables.

### Fase 3: ledger y pagos aislados

- Nueva suite de tablas para cuentas fiat y reservas, separada de VC.
- Ledger inmutable de doble entrada.
- Adaptador PSP por proveedor.
- Checkout hospedado; el proyecto nunca almacena datos sensibles de tarjeta.
- Webhooks firmados, tolerantes a duplicados y a entrega fuera de orden.
- Conciliación, contracargos, reembolsos, límites y aprobación de retiro.
- Segunda aprobación para payouts y acceso administrativo segmentado.

### Fase 4: sandbox y certificación

- Sandbox completo del PSP.
- Pruebas de reconcilio, fallos parciales, reintentos y caída de servicios.
- Auditoría independiente de seguridad, RNG, RTP y contabilidad.
- Certificación de cada versión de juego si la licencia lo exige.

### Fase 5: piloto restringido

- Lanzamiento limitado a personal/jurisdicción aprobada.
- Límites bajos y stop-loss operativo.
- Monitoreo 24/7 de pagos, fraude, sesiones, RTP y conciliación.
- Cierre automático ante desbalance, webhook inválido, fraude o dependencia crítica caída.

## 7. Criterios obligatorios antes de activar dinero real

Todos deben cumplirse; no basta con implementar la integración técnica.

- [ ] Licencia/permiso válido y asesoría legal documentada.
- [ ] Entidad, tax ID, términos y privacidad vigentes.
- [ ] PSP contratado y expresamente compatible con el modelo/jurisdicción.
- [ ] KYC/edad/sanciones/AML/CTF operativos.
- [ ] Juego responsable y autoexclusión operativos.
- [ ] Geo-fencing validado.
- [ ] Ledger fiat separado y conciliado.
- [ ] Depósitos, retiros, reembolsos y contracargos probados.
- [ ] Webhooks firmados e idempotentes.
- [ ] Fallo cerrado ante Redis/Postgres/engine/PSP no disponibles.
- [ ] RNG/RTP versionados y certificados cuando aplique.
- [ ] Backups y restore drill ejecutados.
- [ ] Pentest externo y corrección de hallazgos críticos/altos.
- [ ] Plan de incidentes, fraude, soporte y cumplimiento 24/7.
- [ ] Aprobación formal de los responsables legal, financiero, técnico y de seguridad.

## 8. Monetización que sí puede evaluarse antes de licencia

Si el objetivo es empezar a generar ingresos sin convertir el producto en juego de dinero real, el modelo VC-only puede evaluar:

- cosméticos que no afecten odds ni resultados;
- suscripción con beneficios sociales/no monetarios;
- pases, eventos o contenido sin valor canjeable;
- publicidad y patrocinio compatibles con la regulación aplicable.

No se deben vender créditos como sustitutos de dinero si pueden retirarse, transferirse, convertirse en premios o usarse de forma que cambie la naturaleza legal del producto. El asesor legal debe revisar el modelo antes de publicarlo.

## 9. Prioridad recomendada

No implementar depósitos/retiros en este momento. Primero convertir el proyecto VC en una plataforma pública reproducible, segura, con cadena clara de propiedad intelectual y un paquete de cumplimiento. La primera implementación técnica que sí puede aprobarse es el endurecimiento de identidad, observabilidad, backups, administración, privacidad y documentación; pagos reales deben quedar bloqueados detrás de los criterios de la sección 7.
