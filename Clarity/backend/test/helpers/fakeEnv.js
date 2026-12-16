// Variables de entorno falsas para `node --test` (se carga con `--import`): los servicios exigen las credenciales al
// importarse, y sin un `.env` (un clon recién hecho, un CI) las pruebas se caían antes de empezar. Solo rellena lo que
// falta: ninguna prueba toca la base ni WorkOS reales, y un valor ya definido en el entorno no se pisa.
const fake = {
  APP_URL: 'http://localhost:5173',
  WORKOS_API_KEY: 'sk_test_fake',
  WORKOS_CLIENT_ID: 'client_fake',
  WORKOS_COOKIE_PASSWORD: 'test-cookie-password-of-at-least-32-chars',
  WORKOS_CLARITY_ORGANIZATION_ID: 'org_internal',
  WORKOS_REDIRECT_URI: 'http://localhost:3001/api/auth/callback',
  SUPABASE_URL: 'http://localhost:54321',
  SUPABASE_SERVICE_ROLE_KEY: 'fake-service-role-key',
};
for (const [name, value] of Object.entries(fake)) process.env[name] ??= value;
