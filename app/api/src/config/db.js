import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import mongoose from "mongoose";

/**
 * Certificado de una base MongoDB administrada (DigitalOcean usa una CA propia).
 * App Platform lo entrega en una variable (MONGO_CA_CERT=${db.CA_CERT}); el driver necesita un archivo.
 * Algunos paneles convierten los saltos de línea en espacios: aquí se reconstruye el PEM.
 */
export function caCertFile(pem = process.env.MONGO_CA_CERT) {
    if (!pem || !pem.trim()) return undefined;
    let text = pem.replace(/\\n/g, '\n').trim();
    if (!text.includes('\n')) {
        const body = text
            .replace('-----BEGIN CERTIFICATE-----', '')
            .replace('-----END CERTIFICATE-----', '')
            .trim()
            .split(/\s+/)
            .join('\n');
        text = `-----BEGIN CERTIFICATE-----\n${body}\n-----END CERTIFICATE-----`;
    }
    const file = join(mkdtempSync(join(tmpdir(), 'vetcare-mongo-')), 'ca-certificate.crt');
    writeFileSync(file, `${text}\n`);
    return file;
}

export async function connectDB(uri) {
    mongoose.connection.on("connected", () =>  console.log("Conectado a la base de datos"));
    mongoose.connection.on("error", (err) => console.error("Error de conexión a la base de datos: ", err));
    mongoose.connection.on("disconnected", () => console.warn("Desconectado de la base de datos"));

    const tlsCAFile = caCertFile();
    await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 10000,
        // MONGO_DB_NAME permite usar la URL que da el proveedor (que suele apuntar a "admin") sin editarla.
        ...(process.env.MONGO_DB_NAME ? { dbName: process.env.MONGO_DB_NAME } : {}),
        ...(tlsCAFile ? { tls: true, tlsCAFile } : {}),
    });
}

export function dbStatus() {
    const states = ['disconnected', 'connected', 'connecting', 'disconnecting'];
    return states[mongoose.connection.readyState];
}
