import { safeRouter } from '../utils/asyncRoute.js';
import ExcelJS from 'exceljs';

const router = safeRouter();

/**
 * Plantilla de carga masiva, generada acá (no un archivo estático) para que
 * el orden de columnas viva en un solo lugar: si cambia, cambia acá y en
 * `extractEmployeeRows` (services/bulkInvitationService.js), nada más.
 * Puerto de ClarityAuth/app/api/employee-template/route.ts.
 */
router.get('/', async (req, res) => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Empleados');

  sheet.columns = [
    { header: 'Cédula', key: 'cedula', width: 18 },
    { header: 'Nombre', key: 'nombre', width: 28 },
    { header: 'Cargo', key: 'cargo', width: 24 },
    { header: 'Correo', key: 'correo', width: 32 },
  ];
  sheet.getRow(1).font = { bold: true };
  sheet.addRow({ cedula: '1234567890', nombre: 'Juan Pérez', cargo: 'Analista', correo: 'juan.perez@empresa.com' });

  const buffer = await workbook.xlsx.writeBuffer();

  res.set({
    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': 'attachment; filename="plantilla-empleados.xlsx"',
  });
  res.send(Buffer.from(buffer));
});

export default router;
