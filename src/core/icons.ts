/** Every symbol on the site is drawn here, so none is borrowed from the device's own symbol or emoji font. */
const line = (d: string) => `<svg class="ic ic--line" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const solid = (d: string) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;

export const icon = {
  play: solid('<path d="M7 4.6c0-1 1-1.6 1.9-1.1l11 7.4c.8.5.8 1.7 0 2.2l-11 7.4c-.8.5-1.9-.1-1.9-1.1z"/>'),
  pause: solid('<rect x="5.5" y="4" width="4.6" height="16" rx="1.4"/><rect x="13.9" y="4" width="4.6" height="16" rx="1.4"/>'),
  rewind: solid('<path d="M12 5.4v13.2c0 .9-1 1.4-1.7.8L2 12.8a1 1 0 0 1 0-1.6l8.300-6.600c.7-.6 1.700-.100 1.700.8zM22.500 5.400v13.200c0 .9-1 1.400-1.700.8l-8.300-6.600a1 1 0 0 1 0-1.600l8.300-6.600c.7-.6 1.700-.100 1.700.8z"/>'),
  menu: line('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  close: line('<path d="M6 6l12 12M18 6L6 18"/>'),
  star: solid('<path d="M12 2c.9 5.600 4.400 9.100 10 10-5.600.9-9.100 4.400-10 10-.9-5.600-4.400-9.100-10-10 5.600-.9 9.100-4.400 10-10z"/>'),
  crayon: line('<path d="M4 20l1.200-4.600L15.600 5a2.300 2.300 0 0 1 3.300 0l.1.1a2.300 2.300 0 0 1 0 3.300L8.600 18.800z"/><path d="M13.500 7.100l3.400 3.400M5.200 15.400l3.400 3.400"/>'),
  schedule: line('<rect x="4.500" y="4.500" width="15" height="16" rx="2.500"/><path d="M9 3v3M15 3v3M8.500 11h7M8.500 15.500h4.500"/>'),
  door: line('<path d="M6 21V4.500A1.500 1.500 0 0 1 7.500 3h9A1.500 1.500 0 0 1 18 4.500V21M3.500 21h17"/><circle cx="14.500" cy="12.500" r=".9" fill="currentColor"/>'),
  chart: line('<path d="M4 4v16h16M8.500 16v-4M12.500 16V8.500M16.500 16v-6"/>'),
  alarm: line('<path d="M7 18v-5a5 5 0 0 1 10 0v5M4.500 18h15v2.500h-15zM12 3v2M4.600 6.200l1.500 1.500M19.400 6.200l-1.500 1.500"/>'),
  hand: line('<path d="M8 12.500V6a1.500 1.500 0 0 1 3 0v5M11 10.500V4.500a1.500 1.500 0 0 1 3 0v6M14 11V6.500a1.500 1.500 0 0 1 3 0V14c0 4-2.300 7-6 7-2.600 0-4.100-1.200-5.300-3.200L3.900 14.600a1.500 1.500 0 0 1 2.500-1.600L8 14.800"/>'),
  bulb: line('<path d="M9 17.500c0-2-3-3.400-3-7a6 6 0 0 1 12 0c0 3.600-3 5-3 7zM9.700 21h4.600"/>'),
  blocks: line('<rect x="3.500" y="13" width="7.500" height="7.500" rx="1.600"/><rect x="13" y="13" width="7.500" height="7.500" rx="1.600"/><rect x="8.200" y="3.500" width="7.500" height="7.500" rx="1.600"/>'),
} as const;

export type IconName = keyof typeof icon;
