import { buildCompanyBrief } from '../companyBrief.js';
import { getCompanyContext } from '../../companyContextService.js';
import { listCompanyPositions } from '../../positionService.js';
import { createAuditRecorder } from './auditEvents.js';
import { createSupabaseBankRepository } from './bankRepository.js';
import { createBankService } from './bankService.js';

/**
 * El servicio de bancos conectado a Supabase, compartido por las rutas de Developer y por la entrega automática de exámenes (que
 * pide el banco de un cargo nuevo). Se crea la primera vez que se pide, no al importar el archivo, para no abrir conexiones al cargar.
 */
let shared;

export function getBankService() {
  if (!shared) {
    const repo = createSupabaseBankRepository();
    shared = { repo, audit: createAuditRecorder(repo), bankService: createBankService({ repo, audit: createAuditRecorder(repo), buildBrief: buildCompanyBrief, loadCompanyContext: getCompanyContext, listPositions: listCompanyPositions }) };
  }
  return shared;
}
