import { createSupabaseDiagnosticRepository } from '../diagnosticRepository.js';
import { getAssignmentService } from '../assignment/index.js';
import { createBankAdminService } from './bankAdminService.js';
import { getBankService } from './defaultBankService.js';

/**
 * Los servicios de bancos ya conectados a Supabase, para las rutas. Se crean la primera vez que se piden, no al importar el archivo,
 * para que cargar la aplicación no abra conexiones.
 */
let services;

export function getBankServices() {
  if (!services) {
    const { repo, audit, bankService } = getBankService();
    const diagnosticRepo = createSupabaseDiagnosticRepository();
    const adminService = createBankAdminService({
      repo, audit, bankService, getSkills: (ids) => diagnosticRepo.getSkills(ids),
      assignments: { listAssignments: (bankId) => getAssignmentService().listAssignments(bankId), positionCounts: (companyId) => getAssignmentService().positionCounts(companyId) },
      onPublicationResumed: (companyId) => getAssignmentService().assignWaiting({ companyId }),
    });
    services = { bankService, adminService };
  }
  return services;
}
