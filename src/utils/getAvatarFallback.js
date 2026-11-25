// Helper para generar SVG de respaldo elegante si la imagen aún no se subió
const getAvatarFallback = (nombre) => {
  const iniciales = nombre
    .split(' ')
    .filter((w) => w.length > 2)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="480" viewBox="0 0 400 480">
    <rect width="400" height="480" fill="#f5efe6"/>
    <rect x="16" y="16" width="368" height="448" fill="none" stroke="#c8b89d" stroke-width="2" stroke-dasharray="6 4"/>
    <circle cx="200" cy="185" r="68" fill="#e6dac6" stroke="#8c7355" stroke-width="2"/>
    <path d="M95 390 C95 305, 305 305, 305 390" fill="#e6dac6" stroke="#8c7355" stroke-width="2"/>
    <text x="200" y="198" font-family="Georgia, serif" font-size="42" font-weight="bold" fill="#5c4934" text-anchor="middle">${iniciales || 'BV'}</text>
    <text x="200" y="432" font-family="sans-serif" font-size="13" fill="#7a654d" text-anchor="middle">Retrato Histórico • Bella Vista</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

export default getAvatarFallback;

