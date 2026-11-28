# ADR-0004 · Contraseñas con Argon2id (y verificación de bcrypt heredado)

- **Estado:** Aceptada (pendiente de revisión del equipo, tarea 2.11)
- **Fecha:** Sprint 2 (27 de noviembre de 2026)
- **Reemplaza en parte a:** [ADR-0002](./0002-better-auth.md), en lo que dice de bcrypt

## Contexto

ADR-0002 dejó bcrypt (10 rondas) como algoritmo de contraseñas para conservar los hashes de las cuentas creadas antes de Better Auth. Después, el código pasó a hashear con **Argon2id** (`app/api/src/config/auth.js`, dependencia `argon2`) sin que quedara registrada la decisión. La documentación (ADR-0002 y `05-modelo-datos.md`) seguía diciendo bcrypt.

Argon2id es el algoritmo que recomienda OWASP (*Password Storage Cheat Sheet*) porque resiste mejor los ataques con GPU que bcrypt, y Better Auth permite reemplazar `hash` y `verify`.

## Decisión

- Toda contraseña **nueva o cambiada** se guarda con **Argon2id** (`hashPassword` en `config/auth.js`).
- `verifyPassword` reconoce el prefijo del hash: `$argon2…` se verifica con Argon2 y `$2a$`, `$2b$`, `$2y$` (bcrypt) con `bcryptjs`. Así las cuentas importadas con `npm run auth:migrate` siguen entrando sin cambiar su contraseña.
- La contraseña vive solo en la colección `account` de Better Auth. El campo `password` del perfil Mongoose (`select: false`) queda únicamente para la migración de cuentas antiguas y nunca se devuelve (RN-16, `tests/no-password-leak.test.js`).
- Política de contraseña (zod, `utils/validation.js`): 8 a 72 caracteres, con mayúscula, minúscula y número.

## Consecuencias

- ✅ Cumple OWASP A02 (fallas criptográficas) con el algoritmo recomendado.
- ✅ No obliga a nadie a cambiar su contraseña: los hashes bcrypt siguen funcionando.
- ⚠️ `argon2` es un módulo nativo: la imagen de Docker y el CI deben poder instalar su binario precompilado (Node 22 en Linux x64 lo tiene).
- ⚠️ Los hashes bcrypt no se actualizan solos a Argon2id. Si se quiere, se puede rehashear al iniciar sesión (mejora opcional, no está en el MVP).

## Alternativas consideradas

- **Seguir con bcrypt:** más simple, pero más débil frente a GPU y no es la primera recomendación de OWASP.
- **scrypt (el que trae Better Auth por defecto):** no permite verificar los hashes bcrypt existentes sin código propio, igual que Argon2id, y es menos usado en el curso.
