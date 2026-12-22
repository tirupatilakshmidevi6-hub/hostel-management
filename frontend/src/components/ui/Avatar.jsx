// Round avatar with initials and a soft colour picked from the name (same name = same colour).
// Light theme: pastel background + dark initials. Dark theme: deep tint + light initials.
// Contrast is 4.5:1 or more in both.
import { useTheme } from '../../context/ThemeContext.jsx';

const COLORS = {
  light: [
    ['#EFF6FF', '#1D4ED8'],
    ['#ECFDF3', '#15803D'],
    ['#FFF7ED', '#C2410C'],
    ['#FDF2F8', '#BE185D'],
    ['#F0F9FF', '#0369A1'],
    ['#FEFCE8', '#A16207'],
    ['#F5F3FF', '#6D28D9'],
    ['#F0FDFA', '#0F766E'],
  ],
  dark: [
    ['#1E3A5F', '#BFDBFE'],
    ['#14432A', '#BBF7D0'],
    ['#4A2A14', '#FED7AA'],
    ['#4A1D36', '#FBCFE8'],
    ['#123B52', '#BAE6FD'],
    ['#423511', '#FEF08A'],
    ['#33245C', '#DDD6FE'],
    ['#12403C', '#99F6E4'],
  ],
};

function initials(name = '') {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const first = words[0][0];
  const second = words.length > 1 ? words[words.length - 1][0] : words[0][1] || '';
  return (first + second).toUpperCase();
}

function colorIndex(name = '') {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return hash % COLORS.light.length;
}

// size = sm (32px) | md (40px) | lg (64px)
export default function Avatar({ name, size = 'md' }) {
  const { theme } = useTheme();
  const [bg, fg] = (COLORS[theme] || COLORS.light)[colorIndex(name)];
  return (
    <span className={`avatar avatar-${size}`} style={{ background: bg, color: fg }} aria-hidden="true">
      {initials(name)}
    </span>
  );
}
