/**
 * Ciudades y municipios principales de Colombia por departamento (capitales,
 * ciudades intermedias y municipios con peso económico), para elegir la
 * ubicación de una empresa. No es el listado completo de los ~1.100
 * municipios; si falta alguno, se agrega aquí. El valor guardado es
 * "Ciudad, Departamento".
 */
const CITIES_BY_DEPARTMENT = {
  Amazonas: ['Leticia', 'Puerto Nariño'],
  Antioquia: [
    'Medellín', 'Bello', 'Itagüí', 'Envigado', 'Sabaneta', 'La Estrella', 'Caldas', 'Copacabana', 'Girardota', 'Barbosa',
    'Rionegro', 'Marinilla', 'El Retiro', 'La Ceja', 'El Carmen de Viboral', 'Guarne', 'Apartadó', 'Turbo', 'Carepa',
    'Chigorodó', 'Necoclí', 'Caucasia', 'Puerto Berrío', 'Santa Fe de Antioquia', 'Andes', 'Jardín', 'Jericó', 'Támesis',
    'Yarumal', 'Santa Rosa de Osos', 'Segovia', 'Remedios', 'Amagá', 'Fredonia', 'Sonsón', 'Urrao', 'Concordia',
  ],
  Arauca: ['Arauca', 'Arauquita', 'Saravena', 'Tame', 'Fortul'],
  Atlántico: [
    'Barranquilla', 'Soledad', 'Malambo', 'Sabanalarga', 'Baranoa', 'Puerto Colombia', 'Galapa', 'Santo Tomás',
    'Palmar de Varela', 'Sabanagrande', 'Luruaco', 'Repelón',
  ],
  'Bogotá, D.C.': ['Bogotá'],
  Bolívar: ['Cartagena de Indias', 'Magangué', 'Turbaco', 'Arjona', 'El Carmen de Bolívar', 'Mompós', 'San Juan Nepomuceno', 'Mahates', 'San Jacinto', 'Turbaná'],
  Boyacá: [
    'Tunja', 'Duitama', 'Sogamoso', 'Chiquinquirá', 'Paipa', 'Puerto Boyacá', 'Moniquirá', 'Garagoa', 'Villa de Leyva',
    'Samacá', 'Nobsa', 'Tibasosa', 'Ramiriquí', 'Soatá',
  ],
  Caldas: ['Manizales', 'La Dorada', 'Villamaría', 'Chinchiná', 'Riosucio', 'Anserma', 'Aguadas', 'Salamina', 'Supía', 'Neira', 'Palestina'],
  Caquetá: ['Florencia', 'San Vicente del Caguán', 'Puerto Rico', 'Belén de los Andaquíes', 'Cartagena del Chairá'],
  Casanare: ['Yopal', 'Aguazul', 'Villanueva', 'Tauramena', 'Paz de Ariporo', 'Monterrey', 'Maní'],
  Cauca: ['Popayán', 'Santander de Quilichao', 'Puerto Tejada', 'El Bordo', 'Miranda', 'Piendamó', 'Timbío', 'Silvia', 'Guapi', 'Corinto'],
  Cesar: ['Valledupar', 'Aguachica', 'Agustín Codazzi', 'La Jagua de Ibirico', 'Bosconia', 'Chimichagua', 'Curumaní', 'El Copey', 'Pailitas', 'Pelaya'],
  Chocó: ['Quibdó', 'Istmina', 'Tadó', 'Condoto', 'Bahía Solano', 'Nuquí', 'Acandí'],
  Córdoba: [
    'Montería', 'Lorica', 'Sahagún', 'Cereté', 'Montelíbano', 'Planeta Rica', 'Tierralta', 'Ayapel', 'Puerto Libertador',
    'San Pelayo', 'Ciénaga de Oro', 'Chinú', 'San Andrés de Sotavento',
  ],
  Cundinamarca: [
    'Soacha', 'Fusagasugá', 'Chía', 'Zipaquirá', 'Facatativá', 'Girardot', 'Mosquera', 'Madrid', 'Funza', 'Cajicá', 'Sibaté',
    'Cota', 'La Calera', 'Tocancipá', 'Sopó', 'Villeta', 'Ubaté', 'Tenjo', 'Tabio', 'Gachancipá', 'Pacho', 'Guaduas',
    'Anapoima', 'Ricaurte', 'Silvania', 'Cogua', 'Nemocón',
  ],
  Guainía: ['Inírida'],
  Guaviare: ['San José del Guaviare', 'El Retorno'],
  Huila: ['Neiva', 'Pitalito', 'Garzón', 'La Plata', 'Campoalegre', 'Gigante', 'San Agustín', 'Rivera', 'Aipe'],
  'La Guajira': ['Riohacha', 'Maicao', 'Uribia', 'Fonseca', 'San Juan del Cesar', 'Villanueva', 'Albania', 'Dibulla', 'Barrancas', 'Manaure'],
  Magdalena: ['Santa Marta', 'Ciénaga', 'Fundación', 'El Banco', 'Plato', 'Aracataca', 'Zona Bananera', 'Pivijay', 'Santa Ana', 'Guamal'],
  Meta: ['Villavicencio', 'Acacías', 'Granada', 'Puerto López', 'Restrepo', 'Cumaral', 'San Martín', 'Puerto Gaitán', 'La Macarena'],
  Nariño: ['Pasto', 'Tumaco', 'Ipiales', 'Túquerres', 'Samaniego', 'La Unión', 'Sandoná', 'Barbacoas', 'Cumbal'],
  'Norte de Santander': ['Cúcuta', 'Ocaña', 'Villa del Rosario', 'Los Patios', 'Pamplona', 'Tibú', 'El Zulia', 'Ábrego', 'Convención', 'Chinácota', 'Sardinata'],
  Putumayo: ['Mocoa', 'Puerto Asís', 'Orito', 'Valle del Guamuez', 'Sibundoy', 'Villagarzón', 'Puerto Leguízamo'],
  Quindío: ['Armenia', 'Calarcá', 'Montenegro', 'La Tebaida', 'Quimbaya', 'Circasia', 'Filandia', 'Salento'],
  Risaralda: ['Pereira', 'Dosquebradas', 'Santa Rosa de Cabal', 'La Virginia', 'Marsella', 'Belén de Umbría', 'Quinchía', 'Pueblo Rico'],
  'San Andrés y Providencia': ['San Andrés', 'Providencia'],
  Santander: [
    'Bucaramanga', 'Floridablanca', 'Girón', 'Piedecuesta', 'Barrancabermeja', 'San Gil', 'Socorro', 'Barbosa', 'Málaga',
    'Vélez', 'Puerto Wilches', 'Lebrija', 'Rionegro', 'Sabana de Torres', 'Cimitarra', 'Charalá', 'Oiba',
  ],
  Sucre: ['Sincelejo', 'Corozal', 'Sampués', 'San Marcos', 'Tolú', 'Coveñas', 'San Onofre', 'Majagual', 'Sincé'],
  Tolima: [
    'Ibagué', 'Espinal', 'Melgar', 'Honda', 'Chaparral', 'Líbano', 'Mariquita', 'Flandes', 'Fresno', 'Lérida', 'Purificación',
    'Guamo', 'Cajamarca', 'Ortega',
  ],
  'Valle del Cauca': [
    'Cali', 'Palmira', 'Buenaventura', 'Tuluá', 'Cartago', 'Buga', 'Jamundí', 'Yumbo', 'Candelaria', 'Florida', 'Pradera',
    'Sevilla', 'Caicedonia', 'Zarzal', 'Roldanillo', 'La Unión', 'Dagua', 'El Cerrito', 'Guacarí', 'Bugalagrande',
  ],
  Vaupés: ['Mitú'],
  Vichada: ['Puerto Carreño', 'Cumaribo'],
};

/** "Ciudad, Departamento" para cada una; Bogotá queda como "Bogotá, D.C.". */
export const COLOMBIA_CITIES = Object.entries(CITIES_BY_DEPARTMENT).flatMap(([department, cities]) =>
  cities.map((city) => (department === 'Bogotá, D.C.' ? 'Bogotá, D.C.' : `${city}, ${department}`))
);

const CITY_SET = new Set(COLOMBIA_CITIES);

export const isColombianCity = (value) => CITY_SET.has(value);
