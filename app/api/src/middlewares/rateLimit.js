import rateLimit from 'express-rate-limit';
import { rateLimitKey } from '../utils/client-ip.js';

// 20 intentos de registro o login cada 10 minutos POR CLIENTE. La IP sale de CLIENT_IP_HEADER
// (utils/client-ip.js); sin eso, detrás de nginx o de DigitalOcean todos compartirían el mismo límite.
export const authLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: rateLimitKey,
  handler: (_req, res) => {
    res.status(429).json({
      mensaje: 'Demasiados intentos. Intenta de nuevo en 10 minutos'
    });
  }
});
