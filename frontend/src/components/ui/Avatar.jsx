// Round avatar with initials and a soft colour picked from the name (same name = same colour).
const COLORS = [
  ['#EEF2FF', '#4338CA'],
  ['#DCFCE7', '#15803D'],
  ['#FFEDD5', '#C2410C'],
  ['#FCE7F3', '#BE185D'],
  ['#E0F2FE', '#0369A1'],
  ['#FEF9C3', '#A16207'],
  ['#F3E8FF', '#7E22CE'],
  ['#CCFBF1', '#0F766E'],
];

function initials(name = '') {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const first = words[0][0];
  const second = words.length > 1 ? words[words.length - 1][0] : words[0][1] || '';
  return (first + second).toUpperCase();
}

function colorFor(name = '') {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return COLORS[hash % COLORS.length];
}

// size = sm (32px) | md (40px) | lg (64px)
export default function Avatar({ name, size = 'md' }) {
  const [bg, fg] = colorFor(name);
  return (
    <span className={`avatar avatar-${size}`} style={{ background: bg, color: fg }} aria-hidden="true">
      {initials(name)}
    </span>
  );
}
