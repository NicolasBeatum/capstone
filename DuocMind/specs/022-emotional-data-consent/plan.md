# Plan 022 — Datos emocionales solo con consentimiento

| Campo | Valor |
| --- | --- |
| Versión | 0.3.1 |
| Estado | APROBADO — regularización posterior al código |
| Fecha | 2026-11-29 |
| Spec | `spec.md` 0.3.1 |

## Diseño

- `shared/consents/domain/consents.ts`: `allowsEmotionalUpload(choices)`, `CONSENT_DETAILS`
  y `CONSENT_UPLOAD_NOTE`.
- `shared/consents/application/consentSettings.ts`: `canUploadEmotionalData({ owners, store })`,
  nunca lanza.
- `shared/consents/infrastructure/emotionalUploadPolicy.ts`: `canUploadEmotionalDataNow()`
  con los gateways reales.
- `emotional-checkin/application/checkinHistory.ts`: `syncPendingCheckins` recibe la
  política como parámetro obligatorio (sin valor por defecto, para que ningún llamador
  suba datos por omisión); `saveConfirmedCheckin` recibe `canUpload` y devuelve
  `keptOnDevice`.
- `CheckinScreen` y `SaveOverlay`: tercer estado «solo en este dispositivo».
- `DailyTestScreen`: consulta la política antes de `saveStressTestApplication`.
- `shared/components/ConsentInfoModal.tsx`, usado por `RegisterScreen` (vía
  `ConsentCheckbox.onInfo`) y `SettingsScreen`.

- Carrera del registro: viaja en los metadatos de Auth y un disparador la asigna al
  crear el perfil (migración `20261115130000`).
- Último test: `emotional-checkin/application/lastStressTest.ts` y su almacenamiento
  local.
- Borrado programado: `shared/deletion/`, `useScheduledDeletion`,
  `ConfirmDeletionModal`, `AccountDeletionScreen` (ruta `/account-deletion`) y la
  migración `20261115140000` (solicitudes, RPC, cron y RLS). Se retira la Edge Function
  `delete-account`.
- Documento de privacidad 1.1 en `docs/` y `assets/`.

## Seguridad y privacidad

No se registra el estado de consentimiento ni datos emocionales. La decisión se toma en el
dispositivo y el servidor la exige con RLS en `registro_emocional` y `aplicacion_test`
(migración `20261115120000`), además del filtro del dashboard (spec 016). El borrado
programado es destructivo: se puede cancelar dentro del plazo y lo ejecuta el servidor.

## Riesgos

- Sin consentimiento el historial no se sincroniza entre dispositivos y se pierde al
  reinstalar.
- Sin consentimiento el aviso de 30 días del test no funciona, porque se basa en
  `aplicacion_test`.
- Bases SQLite locales anteriores tienen el CHECK sin `device`: guardar sin consentimiento
  falla hasta borrar los datos de la app (sin conversión, la app está en desarrollo).
- Si el consentimiento se revoca en otro dispositivo, este puede intentar subir un pendiente;
  la RLS lo rechaza y queda pendiente hasta que `loadConsents` actualice el estado local.

## Pruebas

`checkinHistory`, `consentSettings`, `localCheckinStore`, `checkinWebStorage`,
`authentication`, `lastStressTest`, `scheduledDeletion` y `localDeletionSchedule`
(`tests/*.test.mjs`); typecheck; pruebas SQL y de backend en Supabase local; recorrido
web y Android pendientes.

## Reversión

Revertir el commit `ef8d2b0`. Si las migraciones ya se aplicaron, crear migraciones
nuevas que restauren las políticas anteriores y retiren el disparador de carrera, las
solicitudes de eliminación y su tarea cron, y volver a desplegar `delete-account`. Los
datos ya borrados por una solicitud vencida no se recuperan revirtiendo.

## Excepción histórica acotada

La constitución (principio III) exige aprobar spec, plan y tareas antes de implementar y
no admite justificar después una implementación sin una excepción registrada.

| Campo | Valor |
| --- | --- |
| Autorización | Solicitud explícita del usuario el 2026-11-29 de regularizar esta spec |
| Alcance | Solo describir y verificar el commit `ef8d2b0` (2026-11-15) |
| Responsable | Hans Mancilla, quien solicita la regularización |
| Riesgo | Confundir la documentación posterior con una aprobación previa; el cambio toca consentimiento, RLS y borrado de datos |
| Mitigación | Fechar la aprobación después del commit, dejar abierta T012 y no autorizar migraciones en producción |
| Expiración | 2026-11-29, al completar esta regularización; no se extiende a otros commits ni specs |

Esta excepción no relaja privacidad, consentimiento ni aislamiento.
