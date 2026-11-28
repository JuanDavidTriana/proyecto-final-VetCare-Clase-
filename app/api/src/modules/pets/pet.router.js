import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { ROLES, STAFF } from '../../utils/roles.js';
import { createPetSchema, updatePetSchema } from './pet.schemas.js';
import * as controller from './pet.controller.js';

export const petRouter = Router();

petRouter.use(authenticate);

// Lectura: todos los roles. El cliente solo ve sus mascotas (lo aplica el servicio).
petRouter.get('/', controller.list);
petRouter.get('/:id', controller.get);

// Escritura: solo el personal (D-01). El cliente ve a sus mascotas en modo solo lectura.
petRouter.post('/', authorize(...STAFF), validate(createPetSchema), controller.create);
petRouter.patch('/:id', authorize(...STAFF), validate(updatePetSchema), controller.update);

// Eliminar: solo el dueño (D-03).
petRouter.delete('/:id', authorize(ROLES.OWNER), controller.remove);
