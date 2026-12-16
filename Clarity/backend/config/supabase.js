import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import path from 'path';
import { checkSupabaseKey } from './supabaseKey.js';

// Se resuelve la ruta del .env de forma absoluta (relativa a este archivo, no al cwd)
// porque el backend vive en Clarity/backend/ pero el único .env del proyecto está en
// Clarity/.env — así funciona sin importar desde dónde se arranque el proceso.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const rawUrl = process.env.SUPABASE_URL || '';
const supabaseUrl = rawUrl.replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '');
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl) {
  console.error('❌ ERROR FATAL: Falta SUPABASE_URL en el archivo Clarity/.env');
  process.exit(1);
}

const { fatal, warning } = checkSupabaseKey({ serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY, anonKey: process.env.SUPABASE_ANON_KEY });
if (fatal) {
  console.error('❌ ERROR FATAL: ' + fatal);
  process.exit(1);
}
if (warning) console.warn('⚠️ ATENCIÓN: ' + warning);

export const supabase = createClient(supabaseUrl, supabaseKey);
