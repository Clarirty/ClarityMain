import { apiRequest } from '@/lib/apiRequest';

// El tablero no tiene contenido de demostración: cada indicador se calcula en
// servidor desde las inscripciones y los diagnósticos de la sesión actual.
export const getEmployeeDashboardData = signal => apiRequest('/learning-insights/employee', { signal });

