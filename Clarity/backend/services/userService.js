import { supabase } from '../config/supabase.js';

export const getUsers = async () => {
  const { data, error } = await supabase
    .from('users')
    .select(`
      id,
      full_name,
      email,
      role,
      status,
      companies!users_company_id_fkey (
        name
      )
    `)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error en getUsers (Supabase):', error);
    throw error;
  }
  return data;
};

export const getRoles = async () => {
  return ["Developer", "Admin", "Usuario"];
};

export const getCompanies = async () => {
  const { data, error } = await supabase
    .from('companies')
    .select('id, name, status')
    .order('name');

  if (error) {
    console.error('Error en getCompanies (Supabase):', error);
    throw error;
  }
  return data;
};
