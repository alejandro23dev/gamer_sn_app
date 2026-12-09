/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  // 'class' evita el error de NativeWind en web (la app siempre usa colores oscuros)
  darkMode: 'class',
  theme: { extend: { colors: { night: '#05060f', panel: '#11142e' } } },
  plugins: [],
};
