/**
 * Configuración de despliegue detrás de un proxy (nginx o DigitalOcean App Platform).
 * No necesita base de datos.
 */
import { readFileSync } from 'node:fs';
import { clientIp, rateLimitKey } from '../src/utils/client-ip.js';
import { caCertFile } from '../src/config/db.js';

const req = (headers, remoteAddress = '10.0.0.5') => ({ headers, socket: { remoteAddress } });

describe('IP real del cliente (rate limit de login)', () => {
  afterEach(() => {
    delete process.env.CLIENT_IP_HEADER;
  });

  it('detrás de nginx usa la última IP de x-forwarded-for (la que agregó el proxy)', () => {
    expect(clientIp(req({ 'x-forwarded-for': '1.2.3.4' }))).toBe('1.2.3.4');
    // Un cliente que inventa una IP al principio no logra cambiar su clave.
    expect(clientIp(req({ 'x-forwarded-for': '9.9.9.9, 1.2.3.4' }))).toBe('1.2.3.4');
  });

  it('en DigitalOcean usa do-connecting-ip, no la IP del ingreso que viene en x-forwarded-for', () => {
    process.env.CLIENT_IP_HEADER = 'do-connecting-ip';
    expect(clientIp(req({ 'do-connecting-ip': '200.1.1.1', 'x-forwarded-for': '10.244.0.9' }))).toBe('200.1.1.1');
  });

  it('sin proxy usa la IP de la conexión', () => {
    expect(clientIp(req({}, '192.168.1.20'))).toBe('192.168.1.20');
  });

  it('dos clientes distintos tienen claves distintas; IPv6 de la misma subred /56 comparten clave', () => {
    expect(rateLimitKey(req({ 'x-forwarded-for': '1.1.1.1' }))).not.toBe(rateLimitKey(req({ 'x-forwarded-for': '2.2.2.2' })));
    expect(rateLimitKey(req({ 'x-forwarded-for': '2001:db8:abcd:12::1' }))).toBe(
      rateLimitKey(req({ 'x-forwarded-for': '2001:db8:abcd:12::99' })),
    );
  });
});

describe('Certificado de MongoDB administrado (MONGO_CA_CERT)', () => {
  const PEM = '-----BEGIN CERTIFICATE-----\nMIIBszCCAVmg\nAwIBAgIUQ\n-----END CERTIFICATE-----';

  it('sin variable no usa certificado', () => {
    expect(caCertFile('')).toBeUndefined();
    expect(caCertFile(undefined)).toBeUndefined();
  });

  it('escribe el PEM tal cual cuando trae saltos de línea', () => {
    expect(readFileSync(caCertFile(PEM), 'utf8')).toBe(`${PEM}\n`);
  });

  it('reconstruye el PEM cuando el panel cambió los saltos de línea por espacios o por \\n literales', () => {
    expect(readFileSync(caCertFile(PEM.replaceAll('\n', ' ')), 'utf8')).toBe(`${PEM}\n`);
    expect(readFileSync(caCertFile(PEM.replaceAll('\n', '\\n')), 'utf8')).toBe(`${PEM}\n`);
  });
});
