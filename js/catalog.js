// Ejercicios con ilustración (img/<id>-1.webp y -2.webp). Dibujos de Everkinetic, CC BY-SA 4.0: ver img/LICENSE.md.
export const CATALOG = [ // id, nombre, grupo, ¿máquina o polea?
  ['machine-bench-press', 'Press de pecho en máquina', 'Pecho', 1],
  ['butterfly-machine', 'Apertura en máquina (pec deck)', 'Pecho', 1],
  ['smith-machine-bench-press', 'Press banca en Smith', 'Pecho', 1],
  ['smith-machine-incline-bench-press', 'Press inclinado en Smith', 'Pecho', 1],
  ['cable-crossover', 'Cruce de poleas', 'Pecho', 1],
  ['flat-bench-cable-flys', 'Aperturas en banco con polea', 'Pecho', 1],
  ['incline-cable-flys', 'Aperturas inclinadas con polea', 'Pecho', 1],
  ['bench-press', 'Press banca', 'Pecho', 0],
  ['incline-bench-press', 'Press inclinado con barra', 'Pecho', 0],
  ['decline-barbell-bench-press', 'Press declinado con barra', 'Pecho', 0],
  ['bench-press-dumbbell', 'Press banca con mancuernas', 'Pecho', 0],
  ['incline-dumbbell-press', 'Press inclinado con mancuernas', 'Pecho', 0],
  ['dumbbell-flys', 'Aperturas con mancuernas', 'Pecho', 0],
  ['chest-dips', 'Fondos para pecho', 'Pecho', 0],
  ['push-ups', 'Flexiones', 'Pecho', 0],
  ['wide-grip-lat-pull-down', 'Jalón al pecho', 'Espalda', 1],
  ['underhand-pull-downs', 'Jalón con agarre supino', 'Espalda', 1],
  ['v-bar-pull-down', 'Jalón con agarre en V', 'Espalda', 1],
  ['seated-cable-rows', 'Remo sentado en polea', 'Espalda', 1],
  ['straight-arm-push-down', 'Jalón con brazos rectos', 'Espalda', 1],
  ['t-bar-rows', 'Remo en barra T', 'Espalda', 0],
  ['reverse-grips-bent-over-barbell-rows', 'Remo con barra, agarre supino', 'Espalda', 0],
  ['pull-ups', 'Dominadas', 'Espalda', 0],
  ['hyperextensions', 'Hiperextensiones', 'Espalda', 1],
  ['barbell-dead-lifts', 'Peso muerto', 'Espalda', 0],
  ['barbell-shrugs', 'Encogimientos con barra', 'Espalda', 0],
  ['smith-machine-shoulder-shrugs', 'Encogimientos en Smith', 'Espalda', 1],
  ['seated-shoulder-press-machine', 'Press de hombros en máquina', 'Hombros', 1],
  ['smith-machine-upright-row', 'Remo al mentón en Smith', 'Hombros', 1],
  ['seated-rear-lateral-cable-raise', 'Elevación posterior en polea', 'Hombros', 1],
  ['front-cable-raises', 'Elevación frontal en polea', 'Hombros', 1],
  ['barbell-shoulder-press', 'Press militar sentado', 'Hombros', 0],
  ['dumbbell-shoulder-press', 'Press de hombros con mancuernas', 'Hombros', 0],
  ['arnold-press', 'Press Arnold', 'Hombros', 0],
  ['lateral-dumbbell-raises', 'Elevaciones laterales', 'Hombros', 0],
  ['front-dumbbell-raise', 'Elevación frontal con mancuernas', 'Hombros', 0],
  ['bicep-curl-with-machine', 'Curl de bíceps en máquina', 'Bíceps', 1],
  ['preacher-curl-with-machine', 'Curl predicador en máquina', 'Bíceps', 1],
  ['standing-biceps-curl-with-cable', 'Curl de bíceps en polea', 'Bíceps', 1],
  ['high-cable-curls', 'Curl acostado en polea alta', 'Bíceps', 1],
  ['hammer-curls-with-rope-and-cable', 'Curl martillo con cuerda', 'Bíceps', 1],
  ['bicep-curls-with-barbell', 'Curl con barra', 'Bíceps', 0],
  ['ez-bar-curl-with-barbell', 'Curl con barra Z', 'Bíceps', 0],
  ['biceps-curl-with-dumbbell', 'Curl con mancuernas', 'Bíceps', 0],
  ['bicep-hammer-curl-with-dumbbell', 'Curl martillo', 'Bíceps', 0],
  ['preacher-curl-with-barbell', 'Curl predicador con barra', 'Bíceps', 0],
  ['triceps-extensions-using-machine', 'Extensión de tríceps en máquina', 'Tríceps', 1],
  ['triceps-pushdown-with-cable', 'Extensión de tríceps en polea', 'Tríceps', 1],
  ['triceps-pushdown-with-rope-and-cable', 'Extensión de tríceps con cuerda', 'Tríceps', 1],
  ['triceps-pushdown-with-v-bar-and-cable', 'Extensión de tríceps con barra V', 'Tríceps', 1],
  ['low-triceps-extension-with-cable', 'Extensión acostado en polea baja', 'Tríceps', 1],
  ['lying-triceps-press-with-barbell', 'Press francés', 'Tríceps', 0],
  ['close-grip-barbell-bench-press', 'Press banca agarre cerrado', 'Tríceps', 0],
  ['bench-dips', 'Fondos en banco', 'Tríceps', 0],
  ['leg-press', 'Prensa de piernas', 'Piernas', 1],
  ['narrow-stance-leg-press', 'Prensa con pies juntos', 'Piernas', 1],
  ['hack-squat-machine', 'Sentadilla hack en máquina', 'Piernas', 1],
  ['leg-extensions', 'Extensión de cuádriceps', 'Piernas', 1],
  ['lying-leg-curl-machine', 'Curl femoral acostado', 'Piernas', 1],
  ['seated-leg-curl', 'Curl femoral sentado', 'Piernas', 1],
  ['standing-leg-curls', 'Curl femoral de pie', 'Piernas', 1],
  ['smith-machine-squats', 'Sentadilla en Smith', 'Piernas', 1],
  ['thigh-adductor', 'Aductores en máquina', 'Piernas', 1],
  ['thigh-abductor', 'Abductores en máquina', 'Glúteos', 1],
  ['one-legged-cable-kickback', 'Patada de glúteo en polea', 'Glúteos', 1],
  ['smith-machine-dead-lifts', 'Peso muerto en Smith', 'Glúteos', 1],
  ['romanian-dead-lift', 'Peso muerto rumano', 'Glúteos', 0],
  ['barbell-squat', 'Sentadilla con barra', 'Piernas', 0],
  ['dumbbell-lunges', 'Zancadas con mancuernas', 'Piernas', 0],
  ['calves-press-on-leg-machine', 'Pantorrillas en prensa', 'Pantorrillas', 1],
  ['standing-calf-raises-using-machine', 'Pantorrillas de pie en máquina', 'Pantorrillas', 1],
  ['seated-calf-raise-with-barbell', 'Pantorrillas sentado con barra', 'Pantorrillas', 0],
  ['seated-ab-crunch-with-cable', 'Abdominal en polea', 'Abdomen', 1],
  ['crunches', 'Abdominales', 'Abdomen', 0],
  ['flat-bench-leg-raises', 'Elevación de piernas en banco', 'Abdomen', 0],
].map(([id, name, group, machine]) => ({ id, name, group, machine: !!machine }));

const plain = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// Nombres de la primera rutina de ejemplo, que no traía imágenes.
const ALIASES = {
  'press inclinado': 'incline-dumbbell-press', 'press militar': 'barbell-shoulder-press', 'prensa': 'leg-press',
  'curl femoral': 'lying-leg-curl-machine', 'pantorrilla de pie': 'standing-calf-raises-using-machine',
  'curl de biceps': 'biceps-curl-with-dumbbell', 'extension de triceps': 'triceps-pushdown-with-cable',
};

export function guessImage(name) {
  const n = plain(name);
  return CATALOG.find((c) => plain(c.name) === n)?.id ?? ALIASES[n] ?? null;
}

export function searchCatalog({ q = '', group = '', machine = false }) {
  const words = plain(q).split(/\s+/).filter(Boolean);
  return CATALOG.filter((c) => (!group || c.group === group) && (!machine || c.machine)
    && words.every((w) => plain(`${c.name} ${c.group}`).includes(w)));
}
