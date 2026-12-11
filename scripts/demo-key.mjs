import {createHmac} from 'node:crypto';

const {CTGC_ENTITY_TOKEN,CTGC_DEMO_KEY} = process.env;
if (CTGC_DEMO_KEY?.length >= 24) console.log(CTGC_DEMO_KEY);
else if (!CTGC_DEMO_KEY && CTGC_ENTITY_TOKEN?.length >= 32) {
  console.log(createHmac('sha256',CTGC_ENTITY_TOKEN).update('ctgc-demo-worker/access/v1').digest('base64url'));
} else {
  console.error('El código de demostración debe tener al menos 24 caracteres.');
  process.exitCode=1;
}
