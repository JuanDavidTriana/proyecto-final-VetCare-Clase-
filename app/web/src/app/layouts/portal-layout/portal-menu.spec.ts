import { menuFor } from './portal-menu';

// RD-09: el menú muestra solo lo que el rol puede hacer (matriz de docs/permisos.json).
describe('Menú del portal por rol (RD-09)', () => {
  const paths = (role: Parameters<typeof menuFor>[0]) => menuFor(role).map((i) => i.path);

  it('el dueño ve todo menos "Mis citas"', () => {
    expect(paths('owner')).toEqual(['/portal', '/portal/agenda', '/portal/mascotas', '/portal/tutores', '/portal/personal']);
  });

  it('veterinario y auxiliar no ven "Personal"', () => {
    for (const role of ['vet', 'assistant'] as const) {
      expect(paths(role)).not.toContain('/portal/personal');
      expect(paths(role)).toContain('/portal/agenda');
    }
  });

  it('el tutor solo ve Inicio, Mis mascotas y Mis citas', () => {
    expect(menuFor('client').map((i) => i.label)).toEqual(['Inicio', 'Mis mascotas', 'Mis citas']);
  });

  it('sin sesión no hay menú', () => {
    expect(menuFor(null)).toEqual([]);
  });
});
