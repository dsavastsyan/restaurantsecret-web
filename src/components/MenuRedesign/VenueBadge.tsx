// Бейдж у блюда из КБЖУ-меню ресторана, когда рядом в списке есть блюда «по составу»:
// такой же по размеру и месту, как «≈ по составу», только сплошной и зелёный.
export default function VenueBadge({ className = '' }: { className?: string }) {
  return <span className={`rsm2-src-badge ${className}`}>✓ от ресторана</span>;
}
