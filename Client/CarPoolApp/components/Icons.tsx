import * as LucideIcons from 'lucide-react-native';
import type { ComponentType } from 'react';

type IconProps = {
  color?: string;
  size?: number;
  strokeWidth?: number;
  className?: string;
};

const createIcon = (IconComponent: ComponentType<any>) => {
  const Icon = ({ color = 'currentColor', size, strokeWidth = 2, ...props }: IconProps) => (
    <IconComponent color={color} strokeWidth={strokeWidth} {...(size !== undefined && { size })} {...props} />
  );
  Icon.displayName = IconComponent.displayName || IconComponent.name || 'Icon';
  return Icon;
};

export const Car = createIcon(LucideIcons.Car);
export const Clock = createIcon(LucideIcons.Clock);
export const MapPin = createIcon(LucideIcons.MapPin);
export const Mail = createIcon(LucideIcons.Mail);
export const Navigation = createIcon(LucideIcons.Navigation);
export const Phone = createIcon(LucideIcons.Phone);
export const Search = createIcon(LucideIcons.Search);
export const Star = createIcon(LucideIcons.Star);
export const User = createIcon(LucideIcons.User);
export const X = createIcon(LucideIcons.X);
