/**
 * IP real del cliente detrás de un proxy (rate limit de login y sesiones de Better Auth).
 *
 * CLIENT_IP_HEADER indica qué cabecera pone el proxy de confianza:
 *   - x-forwarded-for  → nginx del docker-compose (valor por defecto)
 *   - do-connecting-ip → DigitalOcean App Platform (x-forwarded-for trae la IP del ingreso de DO)
 * Se toma el valor de más a la derecha: es el que agregó el último proxy, no uno que el cliente
 * pudo inventar al principio de la lista.
 */
import { ipKeyGenerator } from 'express-rate-limit';

export function clientIpHeader() {
  return (process.env.CLIENT_IP_HEADER ?? 'x-forwarded-for').trim().toLowerCase();
}

export function clientIp(req) {
  const raw = req.headers[clientIpHeader()];
  const value = Array.isArray(raw) ? raw.at(-1) : raw;
  const fromHeader = value?.split(',').map((s) => s.trim()).filter(Boolean).at(-1);
  return fromHeader || req.socket?.remoteAddress || req.ip || 'desconocida';
}

/** Clave del rate limit: agrupa IPv6 por subred para que no se esquive cambiando de dirección. */
export function rateLimitKey(req) {
  return ipKeyGenerator(clientIp(req));
}
