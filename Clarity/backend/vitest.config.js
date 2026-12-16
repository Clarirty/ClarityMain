import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
    setupFiles: ['tests/setup.js'],
    restoreMocks: true,
    // La base en memoria de las pruebas SQL tarda en arrancar cuando la máquina está ocupada.
    testTimeout: 30_000,
    hookTimeout: 60_000,
    env: {
      NODE_ENV: 'test',
      APP_URL: 'http://localhost:5173',
      WORKOS_API_KEY: 'sk_test_fake',
      WORKOS_CLIENT_ID: 'client_fake',
      WORKOS_COOKIE_PASSWORD: 'test-cookie-password-of-at-least-32-chars',
      WORKOS_CLARITY_ORGANIZATION_ID: 'org_internal',
      WORKOS_REDIRECT_URI: 'http://localhost:3001/api/auth/callback',
      SUPABASE_URL: 'http://localhost:54321',
      SUPABASE_SERVICE_ROLE_KEY: 'fake-service-role-key',
    },
  },
});
