const PERSONAJES_INICIALES = [
  {
    id: 'p1',
    orden: 1,
    nombre: 'Francisco Hilario Albornoz, El “Padre Pancho”',
    eje: 'Religión y compromiso comunitario',
    foto: '/personajes/Padre Pancho Albornoz.jpeg',
    resena:
      'Fue párroco de Bella Vista desde 1958 hasta su fallecimiento en 1996. Su labor trascendió el ámbito religioso y se vinculó estrechamente con la vida comunitaria. Participó en iniciativas de defensa de Bella Vista durante los conflictos relacionados con la industria azucarera.',
    legado:
      'Es recordado por su cercanía con los vecinos y su compromiso con las necesidades de la comunidad. Una calle de la ciudad lleva su nombre.',
    palabras: ['Compromiso', 'Comunidad', 'Solidaridad', 'Fe', 'Cercanía', 'Defensa social'],
    activo: true
  },
  {
    id: 'p2',
    orden: 2,
    nombre: 'Miguel Benancio Sánchez',
    eje: 'Deporte, derechos humanos y memoria',
    foto: '/personajes/Miguel Benancio Sánchez.jpeg',
    resena:
      'Nació en Bella Vista el 6 de noviembre de 1952. Fue atleta, futbolista y poeta. Participó en importantes competencias deportivas nacionales e internacionales. El 8 de enero de 1978 fue secuestrado y desaparecido durante la última dictadura militar argentina. Su historia dio origen a La Carrera de Miguel, una competencia que se realiza en distintos lugares del mundo para mantener viva su memoria.',
    legado:
      'Es un símbolo de la memoria, los derechos humanos y el deporte como herramienta de encuentro y compromiso social.',
    palabras: ['Memoria', 'Atletismo', 'Derechos Humanos', 'Poesía', 'Identidad', 'Compromiso'],
    activo: true
  },
  {
    id: 'p3',
    orden: 3,
    nombre: 'Atilio Santillán',
    eje: 'Movimiento obrero y derechos laborales',
    foto: '/personajes/Atilio Santillán.jpeg',
    resena:
      'Nació en Bella Vista en 1935. Fue dirigente del sindicato del Ingenio Bella Vista y secretario general de la Federación Obrera Tucumana de la Industria Azucarera (FOTIA). Se destacó por su participación en las luchas en defensa de los trabajadores y de las fuentes laborales durante las crisis de la industria azucarera. Fue asesinado el 22 de marzo de 1976, dos días antes del golpe de Estado.',
    legado:
      'Es recordado como una figura representativa del movimiento obrero azucarero tucumano y de la defensa de los derechos laborales.',
    palabras: ['Trabajo', 'Derechos Laborales', 'FOTIA', 'Lucha Obrera', 'Dignidad', 'Ingenio'],
    activo: true
  },
  {
    id: 'p4',
    orden: 4,
    nombre: 'Manuel García Fernández',
    eje: 'Orígenes de Bella Vista e industria azucarera',
    foto: '/personajes/Manuel García Fernández.jpeg',
    resena:
      'Empresario de origen español que, junto con su hermano José, fundó el Ingenio Bella Vista en 1882. Su actividad fue fundamental para el crecimiento económico, social y urbano de la localidad, contribuyendo a consolidar la identidad azucarera de Bella Vista.',
    legado:
      'Fue uno de los principales protagonistas de la transformación y el desarrollo de la ciudad.',
    palabras: ['Orígenes', 'Industria Azucarera', 'Fundación', 'Desarrollo', 'Ingenio', 'Progreso'],
    activo: true
  },
  {
    id: 'p5',
    orden: 5,
    nombre: 'Fernando Pedro Riera',
    eje: 'Política y vida institucional',
    foto: '/personajes/Fernando Pedro Riera.jpeg',
    resena:
      'Nació en Bella Vista en 1915. Fue una figura destacada del peronismo tucumano y ejerció la gobernación de la provincia en dos períodos, entre 1950 y 1952 y entre 1983 y 1987. Su trayectoria política trascendió el ámbito local y alcanzó relevancia provincial. Lugar vinculado: Casa Riera, declarada Sitio Histórico Provincial.',
    legado:
      'Su participación en la vida democrática de Tucumán forma parte de la historia política bellavistense.',
    palabras: ['Democracia', 'Política', 'Institucionalidad', 'Gobernación', 'Patrimonio', 'Casa Riera'],
    activo: true
  },
  {
    id: 'p6',
    orden: 6,
    nombre: 'Luis Alberto “Lucho” Díaz',
    eje: 'Cultura y literatura',
    foto: '/personajes/Luis Alberto “Lucho” Díaz.jpeg',
    resena:
      'Poeta bellavistense cuya obra estuvo vinculada con la vida cotidiana, la cultura popular y la realidad de los trabajadores azucareros. Entre sus composiciones se destaca Changuito Cañero, que refleja la identidad y las vivencias de la comunidad.',
    legado:
      'Su poesía contribuyó a preservar y transmitir la identidad cultural de Bella Vista, convirtiéndolo en una figura destacada de la literatura local.',
    palabras: ['Poesía', 'Cultura Popular', 'Identidad', 'Changuito Cañero', 'Literatura', 'Tradición'],
    activo: true
  },
  {
    id: 'p7',
    orden: 7,
    nombre: 'Agustina Boucau de García Fernández',
    eje: 'Educación, compromiso social y patrimonio comunitario',
    foto: '/personajes/Agustina Boucau de García Fernández.jpeg',
    resena:
      'Fue una mujer vinculada a la familia García Fernández, recordada por su labor social en Bella Vista. Su nombre permanece en la memoria de la comunidad a través de la Escuela Secundaria Agustina Boucau de García Fernández.',
    legado:
      'Representa el compromiso de las mujeres con el desarrollo social y comunitario de Bella Vista. Su historia permite recuperar el papel femenino en una época en la que muchas contribuciones de las mujeres quedaron poco documentadas.',
    palabras: ['Educación', 'Compromiso Social', 'Mujer', 'Patrimonio', 'Comunidad', 'Legado'],
    activo: true
  },
  {
    id: 'p8',
    orden: 8,
    nombre: 'Comisión Pro Defensa de Bella Vista (1968–1970)',
    eje: 'Historia, defensa del trabajo, participación ciudadana y compromiso social',
    foto: '/personajes historicos/Comisión Pro Defensa de Bella Vista.png',
    resena:
      'La Comisión Pro Defensa de Bella Vista se constituyó el 22 de noviembre de 1968, en medio de la crisis de la industria azucarera tucumana, con el objetivo de evitar el cierre del Ingenio Bella Vista y proteger las fuentes de trabajo de cientos de familias. Estuvo integrada por trabajadores, dirigentes sindicales, representantes de instituciones y vecinos comprometidos con el futuro de la ciudad.',
    legado:
      'Representa la unidad, la solidaridad y la lucha colectiva del pueblo bellavistense en defensa del trabajo y de su principal actividad económica. Su organización y movilización fueron fundamentales para preservar la identidad productiva de Bella Vista y defender el futuro de la comunidad. Integrantes documentados: Presidente, Padre Francisco Hilario “Pancho” Albornoz; vicepresidente, Marcelino Ledesma; secretarios, Manuel Roberto Valeros y Raúl Oscar Chabán; tesorero, Eduardo Yubrín; y Atilio Santillán, Julin Lescano, Víctor Manuel Ocaranza, Julio César Lezcano, Luis Zapata, Carlos Corbalán, Damián Suárez, Matías Romano, Ramón Vera y Ángel Saifán, entre otros.',
    palabras: ['Trabajo', 'Solidaridad', 'Participación Ciudadana', 'Defensa del Trabajo', 'Compromiso Social', 'Bella Vista'],
    activo: true
  },
  {
    id: 'p10',
    orden: 9,
    nombre: 'Amado Juri',
    eje: 'Política e historia institucional',
    foto: '/personajes/Amado Juri.jpeg',
    resena:
      'Nació en Bella Vista en 1916. Fue gobernador de Tucumán entre 1973 y 1976, durante un período de importantes transformaciones y conflictos políticos. Su mandato fue interrumpido por el golpe de Estado del 24 de marzo de 1976.',
    legado:
      'Fue uno de los dirigentes bellavistenses que alcanzaron la máxima responsabilidad política de la provincia.',
    palabras: ['Gobernación', 'Democracia', 'Historia Política', 'Liderazgo', 'Tucumán', 'Institucionalidad'],
    activo: true
  },
  {
    id: 'p11',
    orden: 10,
    nombre: 'Dr. Manuel Roberto Valeros',
    eje: 'Historia local y municipalización',
    foto: '/personajes/Dr. Manuel Roberto Valeros.jpeg',
    resena:
      'Abogado, docente, historiador y dirigente político bellavistense (1936–2026). Fue intendente de Bella Vista, diputado provincial y presidente de la Fundación Bella Vista. Tuvo un papel fundamental en el desarrollo institucional de la ciudad, impulsando la ley de municipalización de Bella Vista, un acontecimiento clave para su autonomía y organización política. Dedicó gran parte de su vida a investigar, documentar y preservar la historia local.',
    legado:
      'Su contribución al proceso de municipalización y su compromiso con la recuperación de la memoria histórica lo convierten en una figura fundamental de la identidad bellavistense.',
    palabras: ['Municipalización', 'Historia Local', 'Autonomía', 'Identidad', 'Memoria Histórica', 'Fundación'],
    activo: true
  }
];

export default PERSONAJES_INICIALES;

