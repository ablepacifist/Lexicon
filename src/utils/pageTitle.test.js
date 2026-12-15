import { pageTitle, SITE_TITLE } from './pageTitle';

describe('pageTitle', () => {
  it('keeps the full site title on the home page', () => {
    expect(pageTitle('/')).toBe(SITE_TITLE);
  });

  it('names the Lexicon pages after Lexicon', () => {
    expect(pageTitle('/lexicon-dashboard')).toBe('Lexicon');
    expect(pageTitle('/video-player')).toBe('Lexicon Video');
    expect(pageTitle('/video-player/42')).toBe('Lexicon Video');
    expect(pageTitle('/video-player/playlist/7')).toBe('Lexicon Video');
    expect(pageTitle('/audio-player/playlist/7')).toBe('Lexicon Audio');
    expect(pageTitle('/audiobooks/3')).toBe('Lexicon Audiobooks');
    expect(pageTitle('/music-stream')).toBe('Lexicon Music Live Stream');
    expect(pageTitle('/video-stream')).toBe('Lexicon Video Live Stream');
  });

  it('matches a fixed PokéWorld page before the Pokémon detail pattern', () => {
    expect(pageTitle('/pokemon')).toBe('PokéWorld');
    expect(pageTitle('/pokemon/shop')).toBe('PokéWorld Shop');
    expect(pageTitle('/pokemon/25')).toBe('PokéWorld Pokémon');
  });

  it('gives the event pages their own titles', () => {
    expect(pageTitle('/events')).toBe('Events');
    expect(pageTitle('/events/5')).toBe('Event Vote');
    expect(pageTitle('/events/5/polls/2')).toBe('Event Poll');
  });

  it('names the page of one recording', () => {
    expect(pageTitle('/recordings/4')).toBe('Session Notes');
  });

  it('marks the personal pages as the site owner\'s', () => {
    expect(pageTitle('/career')).toBe('Career — Alex Dyakin');
    expect(pageTitle('/recipes/')).toBe('Recipes — Alex Dyakin');
  });

  it('calls an unknown path what the 404 page shows', () => {
    expect(pageTitle('/no-such-page')).toBe('Page Not Found');
  });
});
