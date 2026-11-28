import { AppError } from '../../utils/AppError.js';
import { ROLES, STAFF } from '../../utils/roles.js';
import { escapeRegex } from '../../utils/validation.js';
import { User } from '../users/user.model.js';
import { Pet } from './pet.model.js';

const isStaff = (user) => STAFF.includes(user.role);

async function findAccessible(id, user) {
  const filter = isStaff(user) ? { _id: id } : { _id: id, owner: user.id };
  const pet = await Pet.findOne(filter);
  if (!pet) throw new AppError('Mascota no encontrada', 404);
  return pet;
}

async function assertValidOwner(ownerId) {
  const owner = await User.findById(ownerId);
  if (!owner || !owner.active || owner.role !== ROLES.CLIENT) {
    throw new AppError('El tutor indicado no existe o no es un cliente activo', 400);
  }
}

/**
 * Agrega a cada mascota el resumen de su tutor (HU-09): solo id, nombre y teléfono.
 * `owner` sigue siendo el id, para no cambiar el contrato de las demás operaciones.
 */
async function attachTutors(pets) {
  const ids = [...new Set(pets.map((pet) => pet.owner.toString()))];
  const tutors = await User.find({ _id: { $in: ids } }).select('name phone');
  const byId = new Map(tutors.map((tutor) => [tutor.id, tutor]));

  return pets.map((pet) => {
    const tutor = byId.get(pet.owner.toString());
    return {
      ...pet.toJSON(),
      tutor: tutor ? { id: tutor.id, name: tutor.name, phone: tutor.phone ?? null } : null,
    };
  });
}

export async function listPets(user, { search, species, owner, page, limit }) {
  const filter = {};
  if (isStaff(user)) {
    if (owner) filter.owner = owner;
  } else {
    filter.owner = user.id;
  }
  if (species) filter.species = species;

  if (search) {
    // Texto literal, sin distinguir mayúsculas: nombre de la mascota o nombre del tutor.
    const regex = { $regex: escapeRegex(search), $options: 'i' };
    const conditions = [{ name: regex }];
    if (isStaff(user)) {
      const tutorIds = await User.distinct('_id', { role: ROLES.CLIENT, name: regex });
      if (tutorIds.length > 0) conditions.push({ owner: { $in: tutorIds } });
    }
    filter.$or = conditions;
  }

  const [pets, total] = await Promise.all([
    Pet.find(filter)
      .sort({ name: 1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Pet.countDocuments(filter),
  ]);

  return { items: await attachTutors(pets), total, page, limit, pages: Math.ceil(total / limit) };
}

export async function getPet(id, user) {
  const pet = await findAccessible(id, user);
  const [withTutor] = await attachTutors([pet]);
  return withTutor;
}

// Solo el personal llega aquí (lo exige el router). El tutor es obligatorio y debe ser un cliente activo (RN-17).
export async function createPet(data) {
  await assertValidOwner(data.owner);
  const pet = await Pet.create(data);
  // Misma forma que GET: incluye `tutor` (HU-09). Antes la ficha perdía el tutor después de guardar.
  const [withTutor] = await attachTutors([pet]);
  return withTutor;
}

export async function updatePet(id, data, user) {
  const pet = await findAccessible(id, user);
  pet.set(data);
  await pet.save();
  const [withTutor] = await attachTutors([pet]);
  return withTutor;
}

export async function deletePet(id, user) {
  const pet = await findAccessible(id, user);
  await pet.deleteOne();
}
