import { AppError } from '../../utils/AppError.js';
import { ROLES } from '../../utils/roles.js';
import mongoose from 'mongoose';
import { escapeRegex } from '../../utils/validation.js';
import { generateTemporaryPassword } from '../../utils/password.js';
import { provisionAuthAccount, syncAuthUser } from '../../config/auth.js';
import { User } from '../users/user.model.js';
import { Pet } from '../pets/pet.model.js';

async function findClient(id) {
  const client = await User.findOne({ _id: id, role: ROLES.CLIENT });
  if (!client) throw new AppError('Cliente no encontrado', 404);
  return client;
}

export async function listClients({ search, active, page, limit }) {
  const filter = { role: ROLES.CLIENT };
  if (active !== undefined) filter.active = active;
  if (search) {
    const regex = { $regex: escapeRegex(search), $options: 'i' };
    filter.$or = [{ name: regex }, { email: regex }, { document: regex }, { phone: regex }];
  }

  const [items, total] = await Promise.all([
    User.find(filter)
      .sort({ name: 1 })
      .skip((page - 1) * limit)
      .limit(limit),
    User.countDocuments(filter),
  ]);
  return { items, total, page, limit, pages: Math.ceil(total / limit) };
}

export async function getClient(id) {
  const client = await findClient(id);
  const pets = await Pet.find({ owner: client._id }).sort({ name: 1 });
  return { ...client.toJSON(), pets };
}

/**
 * Crea un tutor con cuenta de acceso (HU-07).
 * Si no se envía contraseña se genera una temporal y se devuelve una sola vez en `temporaryPassword`;
 * es la única excepción a RN-16 (la contraseña nunca viaja en una respuesta).
 */
export async function createClient(data) {
  const { password, ...clientData } = data;
  const temporaryPassword = password ? null : generateTemporaryPassword();
  const client = await User.create({ ...clientData, role: ROLES.CLIENT });
  try {
    await provisionAuthAccount(client, password ?? temporaryPassword);
    return { client, temporaryPassword };
  } catch (error) {
    await client.deleteOne();
    // Si Better Auth alcanzó a crear su usuario o cuenta, tampoco deben quedar huérfanos.
    const database = mongoose.connection.db;
    await database.collection('account').deleteMany({ userId: client._id });
    await database.collection('user').deleteOne({ _id: client._id });
    throw error;
  }
}

export async function updateClient(id, data) {
  const client = await findClient(id);
  client.set(data);
  await client.save();
  await syncAuthUser(client);
  return client;
}
