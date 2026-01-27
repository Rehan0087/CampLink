import { User as UserIcon } from 'lucide-react';
import { resolveServerUrl } from '../utils/resolveServerUrl';

const getInitial = (name) => {
  const s = typeof name === 'string' ? name.trim() : '';
  return s ? s[0].toUpperCase() : '?';
};

const iconSizeFor = (size) => {
  if (size === 'sm') return 16;
  if (size === 'lg') return 22;
  if (size === 'xl') return 30;
  return 18;
};

const Avatar = ({ src, name, size = 'md', className = '', style, fallback = 'initial', alt }) => {
  const resolved = resolveServerUrl(src);
  const sizeClass = size.startsWith('avatar-') ? size : `avatar-${size}`;
  const label = alt || (name ? `${name} avatar` : 'avatar');

  return (
    <div className={`avatar ${sizeClass} overflow-hidden ${className}`.trim()} style={style}>
      {resolved ? (
        <img src={resolved} alt={label} className="w-full h-full object-cover" />
      ) : fallback === 'icon' ? (
        <UserIcon size={iconSizeFor(size)} />
      ) : (
        getInitial(name)
      )}
    </div>
  );
};

export default Avatar;

