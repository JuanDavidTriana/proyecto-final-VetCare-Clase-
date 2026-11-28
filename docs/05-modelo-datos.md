# 05 · Modelo de datos

## Diagrama

```mermaid
erDiagram
    USER ||--o{ PET : "es tutor de (role=client)"
    USER ||--o{ APPOINTMENT : "atiende (role=vet)"
    PET  ||--o{ APPOINTMENT : tiene
    PET  ||--o{ MEDICAL_RECORD : tiene
    USER ||--o{ MEDICAL_RECORD : "firma (role=vet)"
    APPOINTMENT |o--o| MEDICAL_RECORD : "origina"
    PET  ||--o{ VACCINATION : recibe
    USER ||--o{ VACCINATION : "aplica (vet/assistant)"

    USER {
        ObjectId _id
        string name
        string email UK
        string password "solo cuentas antiguas, select:false"
        string role "owner|vet|assistant|client"
        string phone
        string document "solo client"
        boolean active
    }
    PET {
        ObjectId _id
        string name
        string species "dog|cat|bird|rabbit|other"
        string breed
        string sex "M|F"
        date birthDate
        number weightKg
        ObjectId owner FK
        string notes
    }
    APPOINTMENT {
        ObjectId _id
        ObjectId pet FK
        ObjectId vet FK
        date date
        string reason
        string status "scheduled|done|cancelled"
        ObjectId createdBy FK
    }
    MEDICAL_RECORD {
        ObjectId _id
        ObjectId pet FK
        ObjectId vet FK
        ObjectId appointment FK "opcional"
        number weightKg
        number temperatureC
        string diagnosis
        string treatment
        string notes
    }
    VACCINATION {
        ObjectId _id
        ObjectId pet FK
        string vaccine
        date appliedAt
        date nextDueDate
        ObjectId appliedBy FK
    }
```

> Todas las colecciones usan `timestamps: true`, así que tienen `createdAt` y `updatedAt`.

> **Credenciales:** las contraseñas no viven en `users`. Better Auth guarda el hash (Argon2id, o bcrypt en cuentas importadas) en su colección `account` y las sesiones en `session`, con el mismo ObjectId del perfil ([ADR-0004](./adr/0004-argon2id.md)). El campo `password` de `User` solo lo usa `npm run auth:migrate` para importar cuentas antiguas, y lo borra al terminar.

## Decisiones de modelado

| Pregunta | Decisión | Razón |
|---|---|---|
| ¿Tutores en una colección aparte? | **No.** Son `User` con `role: 'client'` | El tutor inicia sesión en el portal, así que necesita credenciales |
| ¿Consultas embebidas en Pet? | **No.** Colección `medicalrecords` | Crecen sin límite (el límite de un documento es 16 MB) y se paginan y ordenan por fecha |
| ¿Vacunas embebidas en Pet? | **No.** Colección `vaccinations` | Necesitamos consultar "vacunas que vencen en 30 días" en todas las mascotas |
| ¿Borrar personal? | **Desactivar** (`active: false`) | Las consultas guardan la referencia al veterinario que las firmó |
| ¿`vet` de la consulta en el body? | **No.** Se toma de `req.user.id` | Así nadie puede firmar una consulta en nombre de otro |
| ¿En qué zona horaria es el "día" de la agenda? | **Colombia (America/Bogota, UTC-05:00).** `date` se guarda en UTC y `?date=YYYY-MM-DD` se convierte a [05:00 UTC, 04:59:59.999 UTC del día siguiente] | RN-15: una cita a las 8 p. m. no debe aparecer en el día siguiente |
| ¿Qué cambios de estado tiene una cita? | `scheduled` → `done` o `scheduled` → `cancelled`. Una cita cerrada no cambia | D-09 (recomendación aplicada, pendiente de confirmar por el PO) |

## Índices

| Colección | Índice | Para qué |
|---|---|---|
| users | `{ email: 1 }` único | Login y evitar correos duplicados |
| users | `{ role: 1, active: 1 }` | Listar el personal activo |
| pets | `{ owner: 1 }` | Mascotas de un tutor y el portal del cliente |
| pets | `{ name: 'text' }` (opcional) | Búsqueda por nombre |
| appointments | `{ vet: 1, date: 1 }` | Agenda del día y validación de choques de horario |
| appointments | `{ pet: 1, date: -1 }` | Historial de citas de una mascota |
| medicalrecords | `{ pet: 1, createdAt: -1 }` | Línea de tiempo de la historia clínica |
| vaccinations | `{ nextDueDate: 1 }` | Vacunas por vencer |

## Datos de ejemplo (seed)

`npm run seed` crea el dueño; `npm run seed:demo` crea además (datos en `app/api/src/seed/demo-data.js`, probados en `tests/seed.test.js`):

- 2 veterinarios y 1 auxiliar (contraseña `Demo1234`)
- 3 tutores con 5 mascotas en total (contraseña `Cliente1234`)
- 6 citas relativas al día de la carga, en hora de Colombia: 1 atendida ayer, 4 programadas hoy y 1 mañana, sin choques de horario
- Las vacunas con vencimientos próximos se agregan cuando exista el módulo (Sprint 3, HU-18)

Es idempotente: volver a ejecutarlo no duplica usuarios, mascotas ni citas.
