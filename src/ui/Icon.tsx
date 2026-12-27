/** Drawn next to the words of an action, never instead of them, so screen readers skip them. */
const PATHS = {
  add: 'M12 5v14M5 12h14',
  edit: 'M4 20l1-4.5L16.5 4 20 7.5 8.5 19zM14 6.5l3.5 3.5',
  delete: 'M4 7h16M9.5 7V4h5v3M6 7l1 13h10l1-13M10 11v5.5M14 11v5.5',
  check: 'M4.5 12.5l5 5 10-11',
  close: 'M6 6l12 12M18 6L6 18',
  send: 'M20 4L3.5 10.5l7 3 3 7zM20 4l-9.5 9.5',
  merge: 'M5 4v3c0 4 7 4 7 9v4M19 4v3c0 4-7 4-7 9M9 17l3 3 3-3',
  link: 'M9 12h6M10 7H8a5 5 0 0 0 0 10h2M14 7h2a5 5 0 0 1 0 10h-2',
  unlink: 'M10 7H8a5 5 0 0 0 0 10h2M14 7h2a5 5 0 0 1 0 10h-2M5 3.5l14 17',
  undo: 'M8 5L4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11H9',
  refresh: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3L20 9M20 4v5h-5',
  copy: 'M9 9h11v11H9zM15 9V4H4v11h5',
  download: 'M12 4v11M7.5 10.5L12 15l4.5-4.5M4 20h16',
  upload: 'M12 15V4M7.5 8.5L12 4l4.5 4.5M4 20h16',
  flag: 'M6 21V4h11.5l-2.5 4 2.5 4H6',
  history: 'M12 7v5l3.5 2M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0z',
  members: 'M12.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM2.5 20c0-8 13-8 13 0M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.5c2.5.8 3.5 2.8 3.5 5.5',
  person: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4.5 20.5c0-9 15-9 15 0',
  signOut: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9',
  down: 'M5.5 9l6.5 6.5L18.5 9',
  up: 'M5.5 15.5L12 9l6.5 6.5',
  math: 'M17 7.5V4.5H6.5L13 12l-6.5 7.5H17v-3',
  search: 'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0zM15.5 15.5L21 21',
}
export type IconName = keyof typeof PATHS

export function Icon({ name }: { name: IconName }) {
  return <svg className="glyph" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
}
