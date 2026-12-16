import { apiRequest } from '@/lib/apiRequest';

// Datos agregados exclusivamente de la organización de la sesión actual.
export const getCompanyDashboard = signal => apiRequest('/learning-insights/company', { signal });
