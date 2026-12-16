import { inBackground } from '../../../utils/background.js';
import { createAuditRecorder } from '../banks/auditEvents.js';
import { createSupabaseBankRepository } from '../banks/bankRepository.js';
import { getBankService } from '../banks/defaultBankService.js';
import { createSupabaseDiagnosticRepository } from '../diagnosticRepository.js';
import { createAssignmentService } from './assignmentService.js';

/**
 * El servicio de asignación ya conectado a Supabase. Se crea la primera vez que se pide (no al importar el archivo), así cargar
 * la aplicación no abre conexiones.
 */
let service;

export function getAssignmentService() {
  if (!service) {
    const bankRepo = createSupabaseBankRepository();
    service = createAssignmentService({
      bankRepo, examRepo: createSupabaseDiagnosticRepository(), audit: createAuditRecorder(bankRepo),
      requestBank: ({ companyId, positionKey }) => getBankService().bankService.requestBankGeneration({ companyId, positionKeys: [positionKey], requestedVia: 'new_position' }),
    });
  }
  return service;
}

/**
 * Lanza una acción de asignación sin hacer esperar a quien la provocó: confirmar el cargo debe responder al instante, y si la
 * asignación falla (o aún no hay banco) la persona no se queda bloqueada: se reintenta al entrar a Evaluaciones y cuando el
 * banco quede listo.
 */
export function assignInBackground(label, task) {
  inBackground(`assignment:${label}`, () => task(getAssignmentService()));
}
