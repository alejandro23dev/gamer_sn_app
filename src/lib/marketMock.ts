// Anuncios inventados para ver cómo queda la Tienda. Al conectarla a la base de datos se borran este archivo y assets/market.
// Las fotos son de Evan-Amos, de dominio público (Wikimedia Commons).
import type { Category, Condition, Listing, Photo, Seller } from './market';

const PRO = '9999-01-01';

const seller = (alias: string, avatar_icon: string, avatar_color: string, sales: number, rating?: number, pro = false): Seller =>
  ({ id: `mock-${alias}`, alias, avatar_icon, avatar_color, pro_until: pro ? PRO : null, sales, rating });

const nora = seller('NoraPlays', 'pro-kitsune', '#db2777', 34, 4.9, true);
const tito = seller('tito_retro', 'wizard', '#ca8a04', 58, 4.8);
const kai = seller('Kai.exe', 'pro-mecha', '#0891b2', 21, 4.7, true);
const lucas = seller('LucasGG', 'ninja', '#16a34a', 6, 4.5);
const vega = seller('vega_88', 'alien', '#9333ea', 12, 5);
const bruno = seller('Bruno_FIX', 'robot', '#ea580c', 97, 4.9);
const sam = seller('samu.7', 'astronaut', '#6366f1', 0);

type Row = [
  title: string, price: number, category: Category, condition: Condition, photos: Photo[], place: string, ships: boolean, hours: number, by: Seller,
  description: string,
];

const PS4 = require('../../assets/market/ps4.webp');
const DS4 = require('../../assets/market/ds4.webp');

const ROWS: Row[] = [
  ['Nintendo Switch con Joy-Con azul y rojo', 165, 'console', 'good', [require('../../assets/market/switch.webp')], 'Bogotá', true, 1, nora,
    'La uso casi siempre en el dock, así que la pantalla está perfecta. Los Joy-Con no tienen drift, los cambié hace tres meses. Va con cargador, dock y una funda.'],
  ['NVIDIA GTX 1070 Founders Edition 8 GB', 110, 'pc', 'good', [require('../../assets/market/gtx1070.webp')], 'Madrid', true, 3, kai,
    'Funciona sin problemas a 1080p. Pasta térmica cambiada este año y nunca ha minado. La vendo porque he cambiado de gráfica. Te mando un video funcionando si quieres.'],
  ['PS4 de 500 GB con un mando', 120, 'console', 'worn', [PS4, DS4], 'Ciudad de México', false, 5, lucas,
    'Tiene rayones por arriba, pero lee todos los discos y no hace ruido. La limpié por dentro en verano. Incluye un mando, el cable HDMI y el de corriente.'],
  ['Placa base de PS2 Slim, probada', 25, 'part', 'good', [require('../../assets/market/ps2board.webp')], 'Lima', true, 8, bruno,
    'Modelo SCPH-70001. Sacada de una consola con el lector roto: la placa arranca y da imagen. Ideal para reparar la tuya.'],
  ['Mando Pro de Nintendo Switch', 42, 'pad', 'mint', [require('../../assets/market/propad.webp')], 'Santiago', true, 11, vega,
    'Lo usé unas diez veces. La batería dura lo mismo que el primer día. Con su cable USB-C original.'],
  ['Game Boy clásica con la pantalla cambiada', 78, 'console', 'good', [require('../../assets/market/gameboy.webp')], 'Buenos Aires', true, 20, tito,
    'Pantalla y altavoz nuevos, contactos limpios. La carcasa es la original y tiene el tono amarillento de la edad. Funciona con 4 pilas AA.'],
  ['Volante Logitech Driving Force con pedales', 55, 'gear', 'worn', [require('../../assets/market/wheel.webp')], 'Valencia', false, 26, lucas,
    'Compatible con PS2, PS3 y PC. El pedal del freno está algo duro, pero responde bien. Pesa bastante: mejor en mano.'],
  ['DualShock 4 negro con drift', 12, 'pad', 'broken', [DS4], 'Medellín', true, 30, bruno,
    'El joystick izquierdo se va solo hacia arriba. Todo lo demás funciona: gatillos, panel táctil y batería. Para reparar o sacar piezas.'],
  ['Oculus Rift CV1, solo el visor', 90, 'gear', 'good', [require('../../assets/market/rift.webp')], 'Barcelona', true, 44, kai,
    'Lentes sin arañazos, las guardé siempre con su paño. No incluye sensores ni mandos. Con el cable original.'],
  ['Super Nintendo con mando y cables', 95, 'console', 'good', [require('../../assets/market/snes.webp')], 'Guadalajara', true, 52, tito,
    'Versión americana. Probada con varios cartuchos, guarda y carga sin fallos. Mando original con los botones firmes.'],
  ['Fuente de alimentación de Xbox One', 22, 'part', 'good', [require('../../assets/market/psu.webp')], 'Quito', true, 60, bruno,
    'Original, no genérica. Funciona a 110-127 V. El ventilador no hace ruido. Con los dos cables.'],
  ['PS Vita OLED PCH-1101', 130, 'console', 'mint', [require('../../assets/market/vita.webp')], 'Montevideo', true, 75, nora,
    'La primera versión, con pantalla OLED. Sin píxeles muertos y con protector desde el primer día. Incluye tarjeta de 16 GB.'],
  ['Cascos Sony MDR-CD580', 38, 'audio', 'worn', [require('../../assets/market/phones.webp')], 'Sevilla', true, 90, vega,
    'Suenan de maravilla y son muy cómodos para partidas largas. Las almohadillas están gastadas, se cambian por poco dinero.'],
  ['Mando de Nintendo 64 con el stick firme', 28, 'pad', 'good', [require('../../assets/market/n64pad.webp')], 'Rosario', true, 110, tito,
    'Original gris. El stick no baila, lo restauré con piezas nuevas. Conector limpio.'],
  ['Mando de Xbox 360 inalámbrico', 18, 'pad', 'worn', [require('../../assets/market/x360pad.webp')], 'Caracas', false, 130, sam,
    'También sirve para PC con el adaptador. La goma de un joystick está gastada. Sin pilas.'],
  ['Auricular con micrófono para Xbox 360', 9, 'audio', 'good', [require('../../assets/market/headset.webp')], 'La Habana', false, 150, sam,
    'El que venía con la consola. Se oye y se habla bien. Se conecta al mando.'],
  ['Placa de Nintendo DS Lite para repuesto', 14, 'part', 'broken', [require('../../assets/market/dsboard.webp')], 'Lima', true, 170, bruno,
    'No enciende, creo que es un fusible. Los conectores de pantalla y la ranura están bien.'],
  ['Cartucho de Nintendo 64 para reparar', 7, 'game', 'broken', [require('../../assets/market/n64cart.webp')], 'Bilbao', true, 200, tito,
    'Con la carcasa abierta. A veces no lo reconoce: seguramente solo necesita limpiar los contactos.'],
];

const now = Date.now();

export const MOCK_LISTINGS: Listing[] = ROWS.map(([title, price, category, condition, photos, place, ships, hours, by, description], i) => ({
  id: `mock-${i + 1}`, title, price, category, condition, photos, place, ships, description, seller: by,
  created_at: new Date(now - hours * 3600_000).toISOString(),
}));
