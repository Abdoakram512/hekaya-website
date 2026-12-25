/** Every symbol on the site is drawn here, so none is borrowed from the device's own symbol or emoji font. */
const line = (d: string) => `<svg class="ic ic--line" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const solid = (d: string) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;

export const icon = {
  play: solid('<path d="M7 4.6c0-1 1-1.6 1.9-1.1l11 7.4c.8.5.8 1.7 0 2.2l-11 7.4c-.8.5-1.9-.1-1.9-1.1z"/>'),
  pause: solid('<rect x="5.5" y="4" width="4.6" height="16" rx="1.4"/><rect x="13.9" y="4" width="4.6" height="16" rx="1.4"/>'),
  rewind: solid('<path d="M12 5.4v13.2c0 .9-1 1.4-1.7.8L2 12.8a1 1 0 0 1 0-1.6l8.300-6.600c.7-.6 1.700-.100 1.700.8zM22.500 5.400v13.200c0 .9-1 1.400-1.700.8l-8.300-6.600a1 1 0 0 1 0-1.600l8.300-6.600c.7-.6 1.700-.100 1.700.8z"/>'),
  menu: line('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  close: line('<path d="M6 6l12 12M18 6L6 18"/>'),
} as const;

export type IconName = keyof typeof icon;
