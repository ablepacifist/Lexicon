import { matchPath } from 'react-router-dom';

/** The home page's title, and the fallback for any path not listed below. */
export const SITE_TITLE = 'Alex Dyakin — Developer, Baker, Dungeon Master, Explorer';

const personal = (page) => `${page} — Alex Dyakin`;

/**
 * The browser-tab title for every route in AppRoutes. Checked in order, so a fixed path
 * (/pokemon/shop) comes before the pattern that would also match it (/pokemon/:id).
 */
const TITLES = [
  ['/', SITE_TITLE],
  ['/login', personal('Sign In')],
  ['/register', personal('Create an Account')],
  ['/about', 'About Alchemy'],
  ['/career', personal('Career')],
  ['/recipes', personal('Recipes')],
  ['/blog', personal('Blog')],
  ['/projects', personal('Projects')],
  ['/dnd', personal('D&D Campaigns')],
  ['/recordings/:recordingId', 'Session Notes'],
  ['/events', 'Events'],
  ['/events/:eventId', 'Event Vote'],
  ['/events/:eventId/polls/:pollId', 'Event Poll'],
  ['/app-selector', 'Apps'],
  ['/weather', 'Weather'],
  ['/lights', 'Lights'],
  ['/profile', 'Profile'],
  ['/admin/users', 'Users and Storage'],

  ['/alchemy-dashboard', 'Alchemy'],
  ['/knowledge', 'Alchemy Knowledge Book'],
  ['/holdfast', 'Holdfast'],

  ['/lexicon-dashboard', 'Lexicon'],
  ['/media-upload', 'Lexicon Upload'],
  ['/video-player/*', 'Lexicon Video'],
  ['/audio-player/*', 'Lexicon Audio'],
  ['/audiobooks/*', 'Lexicon Audiobooks'],
  ['/playlist-manager', 'Lexicon Playlists'],
  ['/music-stream', 'Lexicon Music Live Stream'],
  ['/video-stream', 'Lexicon Video Live Stream'],
  ['/live-stream', 'Lexicon Video Live Stream'],
  ['/queue-manager', 'Lexicon Queue'],
  ['/printer-monitor', '3D Printer Monitor'],

  ['/pokemon', 'PokéWorld'],
  ['/pokemon/pokedex', 'PokéWorld Pokédex'],
  ['/pokemon/pokemon', 'PokéWorld My Pokémon'],
  ['/pokemon/shop', 'PokéWorld Shop'],
  ['/pokemon/items', 'PokéWorld Items'],
  ['/pokemon/eggs', 'PokéWorld Eggs'],
  ['/pokemon/:id', 'PokéWorld Pokémon'],
];

/** The tab title for a path; unknown paths get the 404 page, so they say so. */
export function pageTitle(pathname) {
  const hit = TITLES.find(([path]) => matchPath({ path, end: true }, pathname));
  return hit ? hit[1] : 'Page Not Found';
}
