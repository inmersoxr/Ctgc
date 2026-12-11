import {verifySimulatedNucleo} from '../server/nucleo-check.mjs';

try {
  await verifySimulatedNucleo(process.env);
  console.log('Núcleo confirmado: observación simulada, reintento idempotente, invocación y lectura posterior en SQLite.');
} catch (error) {
  console.error(error.message);
  process.exitCode=1;
}
