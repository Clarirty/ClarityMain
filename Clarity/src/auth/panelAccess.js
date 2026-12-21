/** Quién entra al panel de empleado: las personas con rol Usuario y los administradores cuya empresa también los capacita. */
export const canEnterEmployeePanel = (user) => user?.role === "Usuario" || (user?.role === "Admin" && Boolean(user?.adminsTrain));
