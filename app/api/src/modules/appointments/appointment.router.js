import { Router } from 'express';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { ROLES, STAFF } from '../../utils/roles.js';
import {
  createAppointmentSchema,
  updateAppointmentSchema,
  updateStatusSchema,
} from './appointment.schemas.js';
import * as controller from './appointment.controller.js';

export const appointmentRouter = Router();

// Todas las rutas de agenda requieren autenticación
appointmentRouter.use(authenticate);

appointmentRouter.get('/', controller.list);
appointmentRouter.post('/', authorize(...STAFF), validate(createAppointmentSchema), controller.create);
appointmentRouter.get('/:id', controller.get);
appointmentRouter.patch('/:id', authorize(...STAFF), validate(updateAppointmentSchema), controller.update);
// El cliente no agenda ni cancela en el MVP (D-04). 'done' lo restringe además el servicio (RN-10).
appointmentRouter.patch('/:id/status', authorize(...STAFF), validate(updateStatusSchema), controller.updateStatus);
appointmentRouter.delete('/:id', authorize(ROLES.OWNER), controller.remove);
