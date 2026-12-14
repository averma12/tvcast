/* Shared catalogue and navigation. TV playback stays in the existing panel controller. */
let catalogue = null, catalogueSig = '', folderSig = '', detailSig = '', detailMovie = null;
let detailSeries = null, seriesSig = '', seriesRequest = 0, activeSeason = null;
let localOnline = false, libraryRequest = 0, detailRequest = 0, currentRoute = '';
let pendingCast = null, castSending = false, matchMovieId = null, matchTargetKind = 'movie', matchProvider = 'tmdb_tv', matchSearchRequest = 0;
let pendingDelete = null;
const localBusy = new Set();
function stored(storage, key, fallback = '') {
  try { return storage.getItem(key) ?? fallback; } catch { return fallback; } // Browser privacy mode can disable storage.
}
function remember(storage, key, value) {
  try { storage.setItem(key, value); } catch { /* Navigation still works without persisted preferences. */ }
}
let browse = {query:'', kind:'', sort:stored(localStorage, 'library.sort', 'title'), descending:stored(localStorage, 'library.descending') === 'true', group:stored(localStorage, 'library.group') === 'true', yearGroup:stored(localStorage, 'library.yearGroup') === 'decade' ? 'decade' : 'year', genre:'', person:'', language:'', certification:'', collection:'', watched:'all', attention:false, folder:'', recursive:stored(localStorage, 'library.recursive', 'false') === 'true'};
let libraryView = stored(localStorage, 'library.view', 'grid');
let libraryHref = stored(sessionStorage, 'library.href', '#/library');
const isTV = () => location.hash.split('?')[0] === '#/tv';
const movieId = () => location.hash.startsWith('#/movie/') ? location.hash.slice(8).split('?')[0] : null;
const seriesId = () => location.hash.startsWith('#/series/') ? location.hash.slice(9).split('?')[0] : null;
const iconNames = {play:'play', cast:'cast', list:'list', grid:'layout-grid', refresh:'refresh-cw', settings:'settings', up:'arrow-up', down:'arrow-down', auto:'monitor', light:'sun', dark:'moon', folder:'folder', scan:'folder-search', next:'chevron-right', check:'check', circle:'circle', plus:'plus'};
const glyph = kind => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="/icons.svg#${iconNames[kind]}"></use></svg>`;
const mediaKindPicker = new ThemedSelect($('mediaKind'), $('mediaKindOptions'), () => changeBrowsing());
const peoplePicker = new PeoplePicker($('person'), $('peopleOptions'), () => changeBrowsing());
const sortPicker = new ThemedSelect($('sort'), $('sortOptions'), () => { browse.descending = defaultSortDescending($('sort').value); changeBrowsing(); });
const genrePicker = new ThemedSelect($('genre'), $('genreOptions'), () => changeBrowsing());
const languagePicker = new ThemedSelect($('language'), $('languageOptions'), () => changeBrowsing());
const certificationPicker = new ThemedSelect($('certification'), $('certificationOptions'), () => changeBrowsing());
const collectionPicker = new ThemedSelect($('collection'), $('collectionOptions'), () => changeBrowsing());
const watchedPicker = new ThemedSelect($('filter'), $('watchedOptions'), () => changeBrowsing());
mediaKindPicker.setOptions([['','All titles'], ['movie','Movies'], ['series','Series']], browse.kind);
sortPicker.setOptions([['title','Title'], ['file_runtime_s','Runtime'], ['year','Year'], ['score','IMDb rating']], browse.sort);
watchedPicker.setOptions([['all','Watched: All'], ['unwatched','Unwatched'], ['watched','Watched']], browse.watched);
let editingToken = false, credentialMode = '';
let theme = stored(localStorage, 'tvcast.theme.v1', 'auto');
if (!['auto','light','dark'].includes(theme)) theme = 'auto';
function applyTheme() {
  if (theme === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  $('themeButton').innerHTML = glyph(theme);
  const label = 'Theme: ' + theme[0].toUpperCase() + theme.slice(1);
  $('themeButton').dataset.tooltip = label;
  $('themeButton').setAttribute('aria-label', label + '. Switch to ' + ({auto:'light',light:'dark',dark:'auto'}[theme]));
  remember(localStorage, 'tvcast.theme.v1', theme);
}
$('themeButton').onclick = () => { theme = {auto:'light',light:'dark',dark:'auto'}[theme]; applyTheme(); };
applyTheme();
for (const [id, icon] of [['listView','list'],['gridView','grid'],['settingsButton','settings']]) $(id).innerHTML = glyph(icon);
const shortRuntime = s => {
  if (!s) return '';
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h}h ${r}m` : `${h}h`;
};
const formatAirDate = iso => {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, mo, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat(undefined, {year:'numeric', month:'short', day:'numeric'}).format(new Date(y, mo - 1, d));
};
const poster = m => `<span class="poster">${m.poster ? `<img src="${esc(m.poster)}" alt="" loading="lazy">` : `<span class="poster-placeholder" aria-hidden="true">${esc((m.title || '?').slice(0, 1))}</span>`}</span>`;
const watchedCorner = (m, disabled = false) => {
  const isSeries = m.kind === 'series';
  const attr = isSeries ? `data-series-watched="${esc(m.id)}"` : `data-watched="${esc(m.id)}"`;
  const stateClass = m.watched ? 'is-watched' : isSeries && m.in_progress ? 'is-partial' : 'is-unwatched';
  const actionLabel = m.watched ? 'Mark unwatched' : isSeries ? 'Mark all watched' : 'Mark watched';
  return `<button class="poster-status poster-watched ${stateClass}" ${attr} aria-label="${actionLabel} for ${esc(m.title)}" aria-pressed="${!!m.watched}" data-tooltip="${actionLabel}" ${disabled ? 'disabled' : ''}>${glyph(m.watched ? 'check' : 'circle')}</button>`;
};
const yearText = m => m.year ? (m.end_year && m.end_year !== m.year ? `${m.year}–${m.end_year}` : String(m.year)) : 'Year unknown';
const movieMeta = (m, details = false) => {
  const isSeries = m.kind === 'series';
  const second = isSeries
    ? (details && m.season_count > 1 ? `${m.season_count} seasons · ${m.episode_count} episodes` : `${m.episode_count} ${m.episode_count === 1 ? (details ? 'episode' : 'ep') : (details ? 'episodes' : 'eps')}`)
    : (m.file_runtime_s ? (m.kind === 'episode' ? shortRuntime(m.file_runtime_s) : runtime(m.file_runtime_s)) : 'Runtime unknown');
  const imdb = m.score != null ? `<span>IMDb ${Number(m.score).toFixed(1)}${details && Number.isFinite(m.vote_count) && m.vote_count > 0 ? ` (${m.vote_count.toLocaleString()} votes)` : ''}</span>` : '';
  const mal = m.mal_score != null ? `<span class="mal-meta">MAL ${Number(m.mal_score).toFixed(1)}${details && Number.isFinite(m.mal_scored_by) && m.mal_scored_by > 0 ? ` (${m.mal_scored_by.toLocaleString()} users)` : ''}${details && m.mal_rank ? ` · #${m.mal_rank}` : ''}</span>` : '';
  const langs = details && m.languages?.length ? `<span class="movie-languages">${m.languages.length === 1 ? 'Language' : 'Languages'}: ${m.languages.map(language => `<button class="metadata-link" data-browse-language="${esc(language.code)}" data-tooltip="${esc(language.name)}" aria-label="Show titles in ${esc(language.name)}">${esc(language.code.toUpperCase())}</button>`).join('<span aria-hidden="true">·</span>')}</span>` : '';
  return `<div class="movie-meta"><span>${esc(yearText(m))}</span><span>${esc(second)}</span>${m.certification ? `<span class="certification" role="img" aria-label="Rated ${esc(m.certification)}">${esc(m.certification)}</span>` : ''}${imdb}${mal}${langs}</div>`;
};

const iconTooltip = document.createElement('div');
iconTooltip.id = 'iconTooltip'; iconTooltip.className = 'icon-tooltip';
iconTooltip.setAttribute('role', 'tooltip'); iconTooltip.hidden = true;
document.querySelector('main').append(iconTooltip);
let tooltipTarget = null, tooltipTimer;
function hideIconTooltip() {
  clearTimeout(tooltipTimer);
  tooltipTarget?.removeAttribute('aria-describedby');
  tooltipTarget = null; iconTooltip.hidden = true;
}
function showIconTooltip(button) {
  hideIconTooltip(); tooltipTarget = button;
  // Keep the label in the active dialog's top layer when Settings is open.
  (button.closest('dialog') || document.querySelector('main')).append(iconTooltip);
  iconTooltip.textContent = button.dataset.tooltip; iconTooltip.hidden = false;
  button.setAttribute('aria-describedby', iconTooltip.id);
  const rect = button.getBoundingClientRect(), width = iconTooltip.offsetWidth, height = iconTooltip.offsetHeight;
  iconTooltip.style.left = Math.max(8, Math.min(innerWidth - width - 8, rect.left + (rect.width - width) / 2)) + 'px';
  iconTooltip.style.top = (rect.top >= height + 12 ? rect.top - height - 6 : rect.bottom + 6) + 'px';
}
document.addEventListener('pointerover', e => {
  const button = e.target.closest('[data-tooltip]');
  if (button) showIconTooltip(button);
});
document.addEventListener('pointerout', e => {
  if (!tooltipTarget || tooltipTarget.contains(e.relatedTarget) || iconTooltip.contains(e.relatedTarget)
      || document.activeElement === tooltipTarget) return;
  tooltipTimer = setTimeout(hideIconTooltip, 150);
});
iconTooltip.addEventListener('pointerenter', () => clearTimeout(tooltipTimer));
iconTooltip.addEventListener('pointerleave', hideIconTooltip);
document.addEventListener('focusin', e => { if (e.target.matches('[data-tooltip]')) showIconTooltip(e.target); });
document.addEventListener('focusout', hideIconTooltip);
document.addEventListener('pointerdown', hideIconTooltip);
document.addEventListener('keydown', e => { if (e.key === 'Escape') hideIconTooltip(); });
document.addEventListener('scroll', hideIconTooltip, true);
window.addEventListener('resize', hideIconTooltip);
window.addEventListener('hashchange', hideIconTooltip);

function listHash(values = browse) {
  const p = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value === '' || value === false || (key === 'yearGroup' && value !== 'decade')) continue;
    p.set(key, value);
  }
  return '#/library?' + p.toString();
}
function saveBrowsing() {
  libraryHref = listHash();
  remember(sessionStorage, 'library.href', libraryHref);
  remember(sessionStorage, 'library.scroll', String(window.scrollY));
  if (currentRoute === 'library') history.replaceState({scroll:window.scrollY}, '', libraryHref);
  updateLibraryLinks();
}
function updateLibraryLinks() {
  document.querySelectorAll('#libraryTab, #backFromSeries, #castRequest a.back-link').forEach(a => a.href = libraryHref);
  if (!detailMovie || detailMovie.kind !== 'episode') {
    $('backToLibrary').href = libraryHref;
    $('backToLibrary').textContent = '‹ Back to library';
  }
}
function allCatalogueItems() {
  return [...(catalogue?.library || []), ...(catalogue?.series || [])];
}
function renderLibrary() {
  if (!catalogue) return;
  const allItems = allCatalogueItems();
  const genres = [['', 'All genres'], ...[...new Set(allItems.flatMap(m => m.genres || []))].sort().map(g => [g, g])];
  if (browse.genre && !genres.some(([value]) => value === browse.genre)) genres.push([browse.genre, browse.genre + ' (unavailable)']);
  genrePicker.setOptions(genres, browse.genre);
  const languages = new Map();
  for (const language of allItems.flatMap(m => m.languages || [])) {
    if (!languages.has(language.code) || language.name !== language.code.toUpperCase()) languages.set(language.code, language.name);
  }
  const languageOptions = [['', 'All languages'], ...[...languages].sort((a, b) => a[1].localeCompare(b[1])).map(([code, name]) => [code, name === code.toUpperCase() ? name : `${name} (${code.toUpperCase()})`])];
  if (browse.language && !languages.has(browse.language)) languageOptions.push([browse.language, browse.language.toUpperCase() + ' (unavailable)']);
  languagePicker.setOptions(languageOptions, browse.language);
  const certifications = new Set(allItems.map(m => m.certification));
  const certificationOptions = [['', 'All age ratings'], ...CERTIFICATIONS.filter(value => certifications.has(value)).map(value => [value, value]), ...(certifications.has(undefined) || certifications.has(null) ? [['none', 'No age rating']] : [])];
  if (browse.certification && !certificationOptions.some(([value]) => value === browse.certification)) certificationOptions.push([browse.certification, (browse.certification === 'none' ? 'No age rating' : browse.certification) + ' (unavailable)']);
  certificationPicker.setOptions(certificationOptions, browse.certification);
  const collections = new Map(allItems.filter(m => m.collection).map(m => [String(m.collection.id), m.collection.name]));
  const collectionOptions = [['', 'All collections'], ['none', 'No collection'], ...[...collections].sort((a, b) => a[1].localeCompare(b[1]))];
  if (browse.collection && browse.collection !== 'none' && !collections.has(browse.collection)) collectionOptions.push([browse.collection, 'Collection unavailable']);
  collectionPicker.setOptions(collectionOptions, browse.collection);
  mediaKindPicker.setValue(browse.kind); sortPicker.setValue(browse.sort); watchedPicker.setValue(browse.watched);
  $('clearPerson').hidden = !browse.person;
  const people = allItems.flatMap(m => [...(m.directors || []), ...(m.cast || [])]);
  peoplePicker.setOptions(people);
  $('clearFilters').hidden = !browse.kind && !browse.genre && !browse.person && !browse.language && !browse.certification && !browse.collection && browse.watched === 'all' && !browse.attention;
  const visible = browseCollection(selectMovies(allItems, browse), catalogue.folders, browse);
  const items = visible.movies;
  const attentionCount = browseCollection(allItems, catalogue.folders, {...browse, query:'', recursive:true}).movies.filter(m => movieAttention(m).length).length;
  $('attentionFilter').hidden = !attentionCount && !browse.attention;
  $('attentionFilter').setAttribute('aria-pressed', String(browse.attention));
  $('attentionCount').textContent = attentionCount || '';
  renderFolders(visible.folders);
  const movieCount = items.filter(m => (m.kind || 'movie') === 'movie').length;
  const seriesCount = items.filter(m => m.kind === 'series').length;
  const countParts = [];
  if (movieCount || (!seriesCount && browse.kind !== 'series')) countParts.push(`${movieCount} ${movieCount === 1 ? 'movie' : 'movies'}`);
  if (seriesCount || browse.kind === 'series') countParts.push(`${seriesCount} series`);
  if (visible.folders.length) countParts.push(`${visible.folders.length} ${visible.folders.length === 1 ? 'collection' : 'collections'}`);
  $('libraryCount').textContent = countParts.join(', ');
  $('sortDirection').innerHTML = glyph(browse.descending ? 'down' : 'up');
  $('sortDirection').dataset.tooltip = browse.descending ? 'Sort ascending' : 'Sort descending';
  $('sortDirection').setAttribute('aria-label', $('sortDirection').dataset.tooltip);
  $('groupMovies').checked = browse.group;
  $('yearSpan').hidden = !(browse.group && browse.sort === 'year');
  for (const button of $('yearSpan').querySelectorAll('[data-year-span]')) button.setAttribute('aria-pressed', String(button.dataset.yearSpan === browse.yearGroup));
  $('listView').setAttribute('aria-pressed', String(libraryView !== 'grid'));
  $('gridView').setAttribute('aria-pressed', String(libraryView === 'grid'));
  const sig = JSON.stringify([items, libraryView, localOnline, browse.query.trim(), browse.attention, browse.folder, browse.group, browse.group && browse.sort === 'year' ? browse.yearGroup : '', browse.sort]);
  if (sig !== catalogueSig) {
    catalogueSig = sig;
    const watchedFocus = document.activeElement?.dataset.watched || document.activeElement?.dataset.seriesWatched;
    // Keep unchanged cards, decoded posters and keyboard focus during background enrichment.
    const body = $('libbody');
    if (items.length) {
      const existing = new Map([...body.querySelectorAll('.movie-card')].map(el => [el.dataset.id, el]));
      const card = m => {
        const isSeries = m.kind === 'series';
        const href = isSeries ? `#/series/${esc(m.id)}` : `#/movie/${esc(m.id)}`;
        const playTarget = isSeries ? m.next_episode_id : m.id;
        const playDisabled = !localOnline || !playTarget;
        const playTooltip = isSeries && m.next_episode_label ? `${m.next_episode_label} in default player` : 'Open in default player';
        const castTooltip = isSeries && m.next_episode_label ? `${m.next_episode_label} on TV` : 'Play on TV';
        const collection = browse.query.trim() && catalogue.folders.find(f => f.id === m.collection_path);
        const reasons = browse.attention ? movieAttention(m) : [];
        const badge = isSeries ? `<span class="series-badge">${esc(m.season_count > 1 ? `${m.season_count} seasons` : `${m.episode_count} ${m.episode_count === 1 ? 'ep' : 'eps'}`)}</span>` : '';
        return `<div class="poster-shell"><div class="poster-cover"><a href="${href}" aria-label="Details for ${esc(m.title)}, ${m.watched ? 'watched' : isSeries && m.in_progress ? 'in progress' : 'unwatched'}">${poster(m)}${badge}</a>${watchedCorner(m, !localOnline)}</div><div class="movie-actions"><button data-local="${esc(playTarget || '')}" data-tooltip="${esc(playTooltip)}" aria-label="${esc(playTooltip)} for ${esc(m.title)}" ${playDisabled ? 'disabled' : ''}>${glyph('play')}</button><button data-cast="${esc(playTarget || '')}" data-tooltip="${esc(castTooltip)}" aria-label="${esc(castTooltip)} for ${esc(m.title)}" ${playDisabled ? 'disabled' : ''}>${glyph('cast')}</button></div></div><div class="movie-copy"><a class="movie-name" title="${esc(m.title)}" href="${href}">${esc(m.title)}</a>${movieMeta(m)}${collection ? `<a class="movie-collection" data-folder href="${esc(listHash({...browse, query:'', folder:collection.id}))}">${esc(collection.name)}</a>` : ''}${reasons.length ? `<p class="attention-reason">${esc(reasons.join(' · '))}</p>` : ''}</div>`;
      };
      const fill = (list, entries) => {
        list.className = 'movie-list ' + (libraryView === 'grid' ? 'grid' : 'list');
        for (const [index, m] of entries.entries()) {
          const item = existing.get(m.id) || document.createElement('li');
          item.className = 'movie-card' + (m.kind === 'series' ? ' is-series' : ''); item.dataset.id = m.id;
          const html = card(m);
          if (item._html !== html) { item.innerHTML = html; item._html = html; }
          if (list.children[index] !== item) list.insertBefore(item, list.children[index] || null);
          existing.delete(m.id);
        }
        while (list.children.length > entries.length) list.lastElementChild.remove();
      };
      if (!browse.group) {
        let list = [...body.children].find(el => el.classList.contains('movie-list'));
        if (!list) { list = document.createElement('ul'); body.append(list); }
        fill(list, items);
        for (const child of [...body.children]) if (child !== list) child.remove();
      } else {
        const groups = groupMovies(items, browse.sort, {yearSpan:browse.yearGroup});
        const sections = new Map([...body.querySelectorAll(':scope > .movie-group')].map(section => [section.dataset.group, section]));
        for (const [index, group] of groups.entries()) {
          let section = sections.get(group.key);
          if (!section) {
            section = document.createElement('section');
            section.className = 'movie-group'; section.dataset.group = group.key;
            section.innerHTML = '<h3></h3><ul></ul>';
          }
          const title = section.querySelector('h3');
          const heading = `${esc(group.label)} <span class="count">${group.movies.length}</span>`;
          if (title._html !== heading) { title.innerHTML = heading; title._html = heading; }
          fill(section.querySelector('ul'), group.movies);
          if (body.children[index] !== section) body.insertBefore(section, body.children[index] || null);
          sections.delete(group.key);
        }
        for (const section of sections.values()) section.remove();
        while (body.children.length > groups.length) body.lastElementChild.remove();
      }
      for (const item of existing.values()) item.remove();
    } else body.innerHTML = `<p class="empty">${catalogue.scanning ? 'Finding your videos…' : visible.folders.length ? '' : allItems.length ? 'No matching titles. Clear a filter or try another search.' : 'No videos found. Add a folder in Settings, then rescan.'}</p>`;
    if (watchedFocus && !document.activeElement?.dataset.watched && !document.activeElement?.dataset.seriesWatched) {
      [...$('libbody').querySelectorAll('[data-watched], [data-series-watched]')].find(b => (b.dataset.watched || b.dataset.seriesWatched) === watchedFocus)?.focus({preventScroll:true});
    }
  }
  const totalPending = (catalogue.metadata.pending || 0) + (catalogue.metadata.series_pending || 0);
  $('rescan').disabled = !localOnline || catalogue.scanning;
  $('rescan').innerHTML = glyph('scan');
  $('refreshMetadata').innerHTML = glyph('refresh');
  $('refreshMetadata').disabled = !localOnline || !!totalPending;
  const notes = [];
  if (!catalogue.ffprobe) notes.push('File runtimes need ffprobe. Install FFmpeg, then restart TV Cast when nothing is casting.');
  if (catalogue.checking) notes.push(`Reading file information (${catalogue.checking} left)…`);
  if (!catalogue.metadata.configured) notes.push('Add TMDB in Settings for movie and TV posters and information (anime also matches via MyAnimeList automatically).');
  if (catalogue.metadata.pending) notes.push(`Fetching movie information (${catalogue.metadata.pending} left)…`);
  if (catalogue.metadata.series_pending) notes.push(`Fetching series information (${catalogue.metadata.series_pending} left)…`);
  if (catalogue.metadata.error) notes.push(catalogue.metadata.error);
  if (catalogue.metadata.series_error) notes.push(catalogue.metadata.series_error);
  if (catalogue.metadata.jikan_error) notes.push(catalogue.metadata.jikan_error);
  if (catalogue.metadata.ratings?.pending) notes.push('Updating IMDb ratings…');
  if (catalogue.metadata.ratings?.error) notes.push(catalogue.metadata.ratings.error);
  if (catalogue.libraries.some(l => l.problems.length)) notes.push('Some folders are unavailable. See Settings.');
  $('libraryNote').textContent = notes.join(' ');
  const folders = JSON.stringify(catalogue.libraries);
  if (folderSig !== folders) {
    folderSig = folders;
    $('folders').innerHTML = catalogue.libraries.map(l => `<span class="folder"><span title="${esc(l.path)}">${esc(l.name)}</span><button class="icon-button" data-remove="${esc(l.path)}" data-tooltip="Remove folder from library" aria-label="Remove ${esc(l.name)} from library"><span class="icon icon-x" aria-hidden="true"></span></button></span>`).join('');
    $('folderNotes').innerHTML = catalogue.libraries.map(l => l.problems.map(p => `<p class="msg">${esc(l.name)}: ${esc(p)}</p>`).join('') + l.private.map(p => `<p class="note">Skipped ${esc(l.name + '/' + p)}: macOS restricted access.</p>`).join('')).join('');
  }
  $('metadataStatus').textContent = catalogue.metadata.error || (catalogue.metadata.configured ? 'TMDB configured. Downloaded information is available offline.' : 'TMDB is not connected. Keyless MyAnimeList (Jikan) is active for anime series.');
  $('removeToken').disabled = !catalogue.metadata.configured;
  renderCredential();
  const selected = catalogue.library.find(m => m.id === movieId());
  if (selected) renderMovie(selected);
  if (currentRoute === 'series' && seriesId()) loadSeries(seriesId(), {silent:true});
}
function renderCredential() {
  const configured = !!catalogue?.metadata.configured;
  const masked = configured && !editingToken;
  const mode = masked ? 'saved' : configured ? 'replace' : 'new';
  if (credentialMode !== mode) { $('tmdbToken').value = masked ? '••••••••••••' : ''; credentialMode = mode; }
  $('tmdbToken').readOnly = masked;
  $('tmdbToken').placeholder = configured ? 'Paste replacement token' : 'Paste your token';
  $('saveToken').textContent = masked ? 'Replace token' : 'Save token';
  $('cancelTokenEdit').hidden = !configured || !editingToken;
}
function renderFolders(folders) {
  $('showCollections').checked = !browse.recursive;
  const ancestors = [];
  let folder = catalogue.folders.find(f => f.id === browse.folder);
  while (folder) { ancestors.unshift(folder); folder = catalogue.folders.find(f => f.id === folder.parent); }
  const crumbs = [{name:'Library', href:listHash({...browse, folder:'', collection:''})}, ...ancestors.map(f => ({name:f.name, href:listHash({...browse, folder:f.id})}))];
  if (browse.collection) {
    const collection = allCatalogueItems().find(m => String(m.collection?.id) === browse.collection)?.collection;
    crumbs.push({name:browse.collection === 'none' ? 'No collection' : collection?.name || 'Collection unavailable', href:listHash()});
  }
  const breadcrumbHTML = crumbs.map((f, i) => `${i ? glyph('next') : ''}<a data-folder href="${esc(f.href)}" ${i === crumbs.length - 1 ? 'aria-current="page"' : ''}>${esc(f.name)}</a>`).join('');
  if ($('breadcrumbs').innerHTML !== breadcrumbHTML) $('breadcrumbs').innerHTML = breadcrumbHTML;
  const html = folders.length ? '<ul class="collection-list">' + folders.map(f => `<li><a data-folder href="${esc(listHash({...browse, folder:f.id}))}"><span class="collection-art">${f.movies.slice(0, 3).map(poster).join('')}</span><span class="collection-copy"><strong>${glyph('folder')}${esc(f.name)}</strong><span>${f.movies.length} ${f.movies.length === 1 ? 'title' : 'titles'}</span></span>${glyph('next')}</a></li>`).join('') + '</ul>' : '';
  if ($('folderbody')._html !== html) { $('folderbody').innerHTML = html; $('folderbody')._html = html; }
}
async function refreshLibrary() {
  const generation = ++libraryRequest;
  try {
    const next = await request('/api/library', {}, 10000);
    if (generation !== libraryRequest) return;
    catalogue = next; localOnline = true;
    renderLibrary();
    if ($('libmsg').dataset.connection) { show('libmsg', ''); delete $('libmsg').dataset.connection; }
  } catch (e) {
    if (generation !== libraryRequest) return;
    localOnline = false; renderLibrary();
    show('libmsg', 'Cannot reach TV Cast. Start it with “tv install”, then reload.');
    $('libmsg').dataset.connection = '1';
  }
}
async function libraryPoll() {
  if (!isTV()) await refreshLibrary();
  setTimeout(libraryPoll, document.hidden ? 10000 : 2500);
}
function browseLinks(values, kind) {
  return (values || []).map(value => `<button class="metadata-link" data-browse-${kind}="${esc(value)}">${esc(value)}</button>`).join('') || '—';
}
function renderWebsites(links, label) {
  return `<nav class="movie-websites" aria-label="${esc(label)}">${links.map(link => `<a href="${esc(link.href)}" data-tooltip="${esc(link.label)}" aria-label="${esc(link.label)}" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" aria-hidden="true"><use ${link.site === 'letterboxd' ? 'class="brand-logo-light"' : ''} href="/icons.svg#brand-${link.site}"></use>${link.site === 'letterboxd' ? '<use class="brand-logo-dark" href="/icons.svg#brand-letterboxd-dark"></use>' : ''}</svg></a>`).join('')}</nav>`;
}
function renderMovie(m) {
  if (movieId() !== m.id) return;
  detailMovie = m;
  const sig = JSON.stringify(m);
  if (detailSig === sig) return;
  const focusedToggle = $('movieContent').querySelector('[data-watched]:focus');
  const watchedFocused = focusedToggle ? '.poster-watched' : null;
  detailSig = sig;
  const isEpisode = m.kind === 'episode' && m.series_id;
  if (isEpisode) {
    $('backToLibrary').href = `#/series/${m.series_id}`;
    $('backToLibrary').textContent = `‹ Back to ${m.series_title || 'series'}`;
  } else {
    $('backToLibrary').href = libraryHref;
    $('backToLibrary').textContent = '‹ Back to library';
  }
  const matched = !!(m.tmdb_id || m.mal_id);
  const collection = m.collection ? `<dt>Collection</dt><dd><button class="metadata-link" data-browse-collection="${esc(m.collection.id)}">${esc(m.collection.name)} →</button></dd>` : '';
  const airMeta = isEpisode && m.air_date ? `<dt>Aired</dt><dd>${esc(formatAirDate(m.air_date) || m.air_date)}</dd>` : '';
  const epTags = isEpisode && (m.filler || m.recap) ? `<div class="episode-tags">${m.filler ? '<span class="episode-tag">Filler</span>' : ''}${m.recap ? '<span class="episode-tag">Recap</span>' : ''}</div>` : '';
  const cast = (m.cast || []).map(name => `<span class="cast-credit">${browseLinks([name], 'person')}${m.characters?.[name] ? ` <span class="cast-character">— ${esc(m.characters[name])}</span>` : ''}</span>`).join('') || '—';
  const websites = renderWebsites(isEpisode ? seriesLinks(m) : movieLinks(m), isEpisode ? 'Series websites' : 'Movie websites');
  const findSubs = `<button class="link-button" data-find-subs="${esc(m.id)}">Find subtitles</button>`;
  const secondary = isEpisode
    ? `<button class="link-button" data-reveal="${esc(m.id)}">Reveal in Finder</button>${findSubs}<a class="link-button" href="#/series/${esc(m.series_id)}">View all episodes</a><button class="link-button danger" data-delete-movie="${esc(m.id)}">Delete episode…</button>`
    : `<button class="link-button" data-reveal="${esc(m.id)}">Reveal in Finder</button>${findSubs}<button class="link-button" data-correct="${esc(m.id)}">Correct match</button><button class="link-button" data-refresh="${esc(m.id)}">Refresh metadata</button><button class="link-button danger" data-delete-movie="${esc(m.id)}">Delete from disk…</button>`;
  const artwork = isEpisode && m.still
    ? `<div class="poster-cover episode-detail-still"><span class="episode-still"><img src="${esc(m.still)}" alt=""></span>${watchedCorner(m)}</div>`
    : `<div class="poster-cover">${poster(m)}${watchedCorner(m)}</div>`;
  const emptySynopsis = isEpisode
    ? (matched ? 'No episode synopsis available.' : 'Episode information is not available yet. Use Correct match on the series page.')
    : (matched ? 'No synopsis available.' : m.match?.reason || 'Movie information is not available yet. Use Correct match to identify this film.');
  $('movieContent').innerHTML = `<article class="movie-detail ${isEpisode && m.still ? 'is-episode-still' : ''}">${artwork}<div class="detail-copy"><div class="detail-heading">${isEpisode ? `<p class="episode-series-kicker"><a href="#/series/${esc(m.series_id)}">${esc(m.series_title)}</a></p>` : ''}<h2 tabindex="-1">${esc(m.title)}</h2>${movieMeta(m, true)}${epTags}</div><div class="detail-body"><div class="detail-buttons"><button class="primary" data-local="${esc(m.id)}">Open in default player</button><button data-cast="${esc(m.id)}">Play on TV</button><button data-add-queue="${esc(m.id)}">Add to TV queue</button></div>${websites}<p class="synopsis">${esc(m.overview || emptySynopsis)}</p><dl>${airMeta}${collection}<dt>Genres</dt><dd>${browseLinks(m.genres, 'genre')}</dd><dt>${isEpisode ? 'Creators' : 'Director'}</dt><dd>${browseLinks(m.directors, 'person')}</dd><dt>Cast</dt><dd>${cast}</dd></dl><p class="file">${esc(m.filename)}</p>${m.problem ? `<p class="note warn">TV compatibility: ${esc(m.problem)}</p>` : ''}${m.match?.error ? `<p class="msg">${esc(m.match.error)}</p>` : ''}<div class="detail-secondary">${secondary}</div></div></div></article>`;
  if (watchedFocused) $('movieContent').querySelector(watchedFocused)?.focus({preventScroll:true});
}
async function loadMovie(id) {
  const generation = ++detailRequest;
  $('movieContent').textContent = 'Loading…'; detailSig = ''; detailMovie = null;
  show('moviemsg', '');
  try {
    const movie = await request('/api/movies/' + encodeURIComponent(id));
    if (generation !== detailRequest || movieId() !== id) return;
    renderMovie(movie);
    $('movieContent').querySelector('h2')?.focus({preventScroll:true});
  } catch (e) {
    if (generation !== detailRequest || movieId() !== id) return;
    $('movieContent').textContent = ''; show('moviemsg', e.message);
  }
}
function renderSeries(s) {
  if (seriesId() !== s.id) return;
  const previousId = detailSeries?.id;
  detailSeries = s;
  const seasons = s.seasons || [];
  if (previousId !== s.id || !seasons.some(sec => sec.season === activeSeason)) {
    activeSeason = seasons.some(sec => sec.season === s.next_episode_season) ? s.next_episode_season : (seasons[0]?.season ?? null);
  }
  const sig = JSON.stringify([s, activeSeason, localOnline]);
  if (seriesSig === sig) return;
  const focusedAttr = document.activeElement?.dataset.watched || document.activeElement?.dataset.seriesWatched;
  seriesSig = sig;
  const matched = !!(s.tmdb_id || s.mal_id);
  const cast = (s.cast || []).map(name => `<span class="cast-credit">${browseLinks([name], 'person')}${s.characters?.[name] ? ` <span class="cast-character">— ${esc(s.characters[name])}</span>` : ''}</span>`).join('') || '—';
  const studios = s.studios?.length ? `<dt>Studios</dt><dd>${s.studios.map(st => `<span class="studio-name">${esc(st)}</span>`).join('<span aria-hidden="true">·</span>')}</dd>` : '';
  const creators = s.directors?.length && JSON.stringify(s.directors) !== JSON.stringify(s.studios) ? `<dt>Creators</dt><dd>${browseLinks(s.directors, 'person')}</dd>` : '';
  const websites = renderWebsites(seriesLinks(s), 'Series websites');
  const currentSeason = seasons.find(sec => sec.season === activeSeason) || seasons[0];
  const seasonAllWatched = currentSeason && currentSeason.episodes.length > 0 && currentSeason.watched_count === currentSeason.episodes.length;
  const seasonTabs = seasons.length > 1
    ? `<div class="season-tabs" role="tablist" aria-label="Seasons">${seasons.map(sec => `<button type="button" role="tab" data-season-tab="${sec.season}" aria-selected="${sec.season === currentSeason?.season}">${esc(sec.name)} <span class="count">${sec.episodes.length}</span></button>`).join('')}</div>`
    : '';
  const episodeRows = currentSeason ? currentSeason.episodes.map(ep => {
    const duration = ep.file_runtime_s || ep.saved_duration;
    const progressPct = !ep.watched && ep.position >= 30 && duration ? Math.min(98, Math.round(ep.position / duration * 100)) : 0;
    const stillContent = ep.still
      ? `<img src="${esc(ep.still)}" alt="" loading="lazy">`
      : `<span class="episode-still-placeholder" aria-hidden="true">${esc(ep.episode != null ? 'E' + String(ep.episode).padStart(2, '0') : '•')}</span>`;
    const epMetaParts = [];
    if (ep.air_date) epMetaParts.push(`<span>${esc(formatAirDate(ep.air_date) || ep.air_date)}</span>`);
    if (ep.file_runtime_s) epMetaParts.push(`<span>${esc(shortRuntime(ep.file_runtime_s))}</span>`);
    if (ep.score != null) epMetaParts.push(`<span>IMDb ${Number(ep.score).toFixed(1)}</span>`);
    if (ep.filler) epMetaParts.push('<span class="episode-tag">Filler</span>');
    if (ep.recap) epMetaParts.push('<span class="episode-tag">Recap</span>');
    return `<li class="episode-row" data-episode-id="${esc(ep.id)}"><div class="episode-still-shell"><a class="episode-still" href="#/movie/${esc(ep.id)}" aria-label="Details for ${esc(ep.title)}">${stillContent}${progressPct ? `<span class="episode-progress" style="width:${progressPct}%" aria-hidden="true"></span>` : ''}</a>${watchedCorner(ep, !localOnline)}</div><div class="episode-copy"><a class="episode-name" href="#/movie/${esc(ep.id)}">${esc(ep.title)}</a>${epMetaParts.length ? `<div class="movie-meta">${epMetaParts.join('')}</div>` : ''}${ep.overview ? `<p class="episode-synopsis">${esc(ep.overview)}</p>` : ''}${ep.problem ? `<p class="note warn">TV compatibility: ${esc(ep.problem)}</p>` : ''}</div><div class="movie-actions"><button data-local="${esc(ep.id)}" data-tooltip="Open in default player" aria-label="Open ${esc(ep.title)} in default player" ${!localOnline ? 'disabled' : ''}>${glyph('play')}</button><button data-cast="${esc(ep.id)}" data-tooltip="Play on TV" aria-label="Play ${esc(ep.title)} on TV" ${!localOnline ? 'disabled' : ''}>${glyph('cast')}</button><button data-add-queue="${esc(ep.id)}" data-tooltip="Add to TV queue" aria-label="Add ${esc(ep.title)} to TV queue" ${!localOnline ? 'disabled' : ''}>${glyph('plus')}</button></div></li>`;
  }).join('') : '';
  const episodesSection = currentSeason ? `<section class="series-episodes" aria-label="Episodes"><div class="season-header"><h3>${esc(currentSeason.name)} <span class="count">${currentSeason.watched_count}/${currentSeason.episodes.length} watched</span></h3><div class="season-actions"><button data-queue-season="${esc(s.id)}" data-season="${currentSeason.season}" ${!localOnline ? 'disabled' : ''}>${seasonAllWatched ? 'Queue season' : 'Queue remaining'}</button><button data-season-watched="${esc(s.id)}" data-season="${currentSeason.season}" data-watched-target="${seasonAllWatched ? 'false' : 'true'}" ${!localOnline ? 'disabled' : ''}>${seasonAllWatched ? 'Mark season unwatched' : 'Mark season watched'}</button></div></div>${seasonTabs}<ol class="episode-list">${episodeRows}</ol></section>` : '';
  $('seriesContent').innerHTML = `<article class="movie-detail series-detail"><div class="poster-cover">${poster(s)}${watchedCorner(s, !localOnline)}</div><div class="detail-copy"><div class="detail-heading"><h2 tabindex="-1">${esc(s.title)}</h2>${movieMeta(s, true)}</div><div class="detail-body"><div class="detail-buttons"><button class="primary" data-local="${esc(s.next_episode_id || '')}" ${!localOnline || !s.next_episode_id ? 'disabled' : ''}>${esc(s.next_episode_label || 'Open in default player')}</button><button data-cast="${esc(s.next_episode_id || '')}" ${!localOnline || !s.next_episode_id ? 'disabled' : ''}>Play on TV</button><button data-queue-season="${esc(s.id)}" ${currentSeason ? `data-season="${currentSeason.season}"` : ''} ${!localOnline ? 'disabled' : ''}>Queue season</button></div>${websites}<p class="synopsis">${esc(s.overview || (matched ? 'No synopsis available.' : s.match?.reason || 'Series information is not available yet. Use Correct match to identify this series.'))}</p><dl><dt>Genres</dt><dd>${browseLinks(s.genres, 'genre')}</dd>${studios}${creators}<dt>Cast</dt><dd>${cast}</dd></dl>${s.match?.error ? `<p class="msg">${esc(s.match.error)}</p>` : ''}<div class="detail-secondary"><button class="link-button" data-correct-series="${esc(s.id)}">Correct match</button><button class="link-button" data-refresh-series="${esc(s.id)}">Refresh metadata</button><button class="link-button danger" data-delete-series="${esc(s.id)}">Delete from disk…</button></div></div></div></article>${episodesSection}`;
  if (focusedAttr) {
    [...$('seriesContent').querySelectorAll('[data-watched], [data-series-watched]')].find(b => (b.dataset.watched || b.dataset.seriesWatched) === focusedAttr)?.focus({preventScroll:true});
  }
}
async function loadSeries(id, {silent = false} = {}) {
  const generation = ++seriesRequest;
  if (!silent) {
    $('seriesContent').textContent = 'Loading series…'; seriesSig = ''; detailSeries = null;
    show('seriesmsg', '');
  }
  try {
    const series = await request('/api/series/' + encodeURIComponent(id));
    if (generation !== seriesRequest || seriesId() !== id) return;
    renderSeries(series);
    if (!silent) $('seriesContent').querySelector('h2')?.focus({preventScroll:true});
  } catch (e) {
    if (generation !== seriesRequest || seriesId() !== id) return;
    if (!silent) { $('seriesContent').textContent = ''; show('seriesmsg', e.message); }
  }
}
function route() {
  const previous = currentRoute;
  currentRoute = isTV() ? 'tv' : seriesId() ? 'series' : movieId() ? 'movie' : 'library';
  $('libraryPage').hidden = currentRoute !== 'library';
  $('moviePage').hidden = currentRoute !== 'movie';
  $('seriesPage').hidden = currentRoute !== 'series';
  $('tvPage').hidden = currentRoute !== 'tv';
  $('libraryTab').setAttribute('aria-current', currentRoute === 'tv' ? 'false' : 'page');
  $('tvTab').setAttribute('aria-current', currentRoute === 'tv' ? 'page' : 'false');
  document.title = currentRoute === 'tv' ? 'TV — TV Cast' : 'Library — TV Cast';
  if (currentRoute === 'library') {
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    browse = {...browse, query:params.get('query') || '', kind:params.get('kind') || '', genre:params.get('genre') || '', person:params.get('person') || '', language:params.get('language') || '', certification:params.get('certification') || '', collection:params.get('collection') || '', watched:params.get('watched') || 'all', attention:params.get('attention') === 'true', folder:params.get('folder') || '', recursive:params.has('sort') ? params.get('recursive') === 'true' : browse.recursive, sort:params.get('sort') || browse.sort, descending:params.has('sort') ? params.get('descending') === 'true' : browse.descending, group:params.has('sort') ? params.get('group') === 'true' : browse.group, yearGroup:params.has('sort') ? (params.get('yearGroup') === 'decade' ? 'decade' : 'year') : browse.yearGroup};
    if (!['title', 'file_runtime_s', 'year', 'score'].includes(browse.sort)) browse.sort = 'title';
    if (!['', 'movie', 'series'].includes(browse.kind)) browse.kind = '';
    $('search').value = browse.query; mediaKindPicker.setValue(browse.kind); sortPicker.setValue(browse.sort); watchedPicker.setValue(browse.watched); peoplePicker.setValue(browse.person);
    libraryHref = listHash(); updateLibraryLinks(); renderLibrary();
    const href = location.hash;
    // New collection entries start at the top; history entries retain their own scroll position.
    const scroll = Number(history.state?.scroll ?? (previous === 'library' ? 0 : stored(sessionStorage, 'library.scroll', '0')));
    refreshLibrary().then(() => { if (currentRoute === 'library' && location.hash === href) window.scrollTo(0, scroll); });
  } else {
    window.scrollTo(0, 0);
    if (currentRoute === 'series') { updateLibraryLinks(); loadSeries(seriesId()); }
    else if (currentRoute === 'movie') loadMovie(movieId());
    else refresh();
  }
}
async function localAction(action, body, area = seriesId() ? 'seriesmsg' : movieId() ? 'moviemsg' : 'libmsg') {
  const key = action + ':' + (body.id || '');
  if (localBusy.has(key)) return null;
  localBusy.add(key); show(area, '');
  try {
    const result = await api(action, body);
    await refreshLibrary();
    if (currentRoute === 'movie' && movieId()) loadMovie(movieId());
    return result;
  } catch (e) { show(area, e.message); return null; }
  finally { localBusy.delete(key); }
}
let watchedUndo = null, watchedUndoTimer;
function dismissWatchedNotice() {
  if ($('watchedNotice').contains(document.activeElement)) {
    watchedUndoTimer = setTimeout(dismissWatchedNotice, 8000);
    return;
  }
  $('watchedNotice').hidden = true; watchedUndo = null;
}
function showWatchedNotice(text, undoData) {
  watchedUndo = undoData;
  $('watchedNotice').hidden = false;
  $('watchedNoticeText').textContent = text;
  clearTimeout(watchedUndoTimer); watchedUndoTimer = setTimeout(dismissWatchedNotice, 8000);
  if (document.activeElement === document.body) $('undoWatched').focus({preventScroll:true});
}
async function toggleWatched(id) {
  if (localBusy.has('watched:' + id)) return;
  const ep = detailSeries?.seasons?.flatMap(s => s.episodes).find(e => e.id === id);
  const movie = catalogue?.library.find(m => m.id === id) || ep || (detailMovie?.id === id ? detailMovie : null);
  if (!movie) return;
  const previous = !!movie.watched;
  if (!await localAction('watched', {id, watched:!previous})) return;
  showWatchedNotice(`${movie.title} marked ${previous ? 'unwatched' : 'watched'}.`, {id, watched:previous});
}
async function toggleSeriesWatched(id, season = null, target = null) {
  if (localBusy.has('series_watched:' + id)) return;
  const series = (detailSeries?.id === id ? detailSeries : null) || catalogue?.series?.find(s => s.id === id);
  if (!series) return;
  const watched = target !== null ? target : !series.watched;
  const payload = {id, watched};
  if (season !== null) payload.season = season;
  const result = await localAction('series_watched', payload);
  if (!result) return;
  const label = season !== null ? `${series.title} (Season ${season})` : series.title;
  showWatchedNotice(`${label} marked ${watched ? 'watched' : 'unwatched'}.`, {batch:result.previous || []});
}
$('undoWatched').onclick = async () => {
  const change = watchedUndo;
  if (!change) return;
  const busyKey = change.batch ? 'watched_batch:' : 'watched:' + change.id;
  if (localBusy.has(busyKey)) return;
  $('undoWatched').disabled = true;
  try {
    const ok = change.batch
      ? await localAction('watched_batch', {updates:change.batch})
      : await localAction('watched', change);
    if (ok && watchedUndo === change) {
      const focused = document.activeElement === $('undoWatched') || document.activeElement === document.body;
      clearTimeout(watchedUndoTimer); watchedUndo = null; $('watchedNotice').hidden = true;
      if (focused && change.id) [...document.querySelectorAll('[data-watched]')].find(b => b.dataset.watched === change.id && b.closest('section:not([hidden])'))?.focus({preventScroll:true});
    }
  } finally { $('undoWatched').disabled = false; }
};
document.addEventListener('keydown', event => {
  if (!watchedUndo || isTV() || event.defaultPrevented || event.shiftKey || event.altKey
      || !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'z'
      || event.target.closest('input, textarea, [contenteditable]')) return;
  event.preventDefault(); $('undoWatched').click();
});
function renderCastRequest() {
  $('castRequest').hidden = !pendingCast;
  if (!pendingCast) return;
  $('castMessage').textContent = pendingCast.error || (pendingCast.sent ? `Opening ${pendingCast.title}…` : `Choose a TV to play ${pendingCast.title}.`);
  $('retryCast').hidden = !pendingCast.error;
  $('cancelCast').hidden = pendingCast.sent;
}
async function sendCast() {
  if (!pendingCast || pendingCast.sent || castSending) return;
  const job = pendingCast;
  job.sent = true; job.error = null; castSending = true; opening = job.id;
  renderCastRequest(); if (st) renderStatus();
  try {
    await api('open', {id:job.id, from_start:job.fromStart});
    if (pendingCast === job) pendingCast = null;
  } catch (e) {
    if (pendingCast === job) { job.error = e.message; job.sent = false; }
  } finally {
    castSending = false; opening = null; renderCastRequest();
    if (isTV()) await refresh();
    if (pendingCast && pendingCast !== job) continueCast();
  }
}
function continueCast() {
  if (pendingCast && !pendingCast.error && st?.selected) sendCast();
}
function findPlayable(id) {
  const direct = catalogue?.library.find(m => m.id === id) || st?.library.find(m => m.id === id) || (detailMovie?.id === id ? detailMovie : null);
  if (direct) return direct;
  const ep = detailSeries?.seasons?.flatMap(s => s.episodes).find(e => e.id === id);
  if (ep) return {...ep, title:`${detailSeries.title} · ${ep.title}`};
  const series = catalogue?.series?.find(s => s.next_episode_id === id);
  if (series) return {id, title:`${series.title} · ${series.next_episode_label || ''}`.trim(), problem:series.next_episode_problem};
  return null;
}
async function startCast(id, fromStart = false) {
  const movie = findPlayable(id);
  if (!movie) return;
  if (movie.problem && !confirm(`TV compatibility: ${movie.problem}. Try playing anyway?`)) return;
  if (currentRoute === 'library') saveBrowsing();
  const job = {id, title:movie.title, fromStart, sent:false, error:null};
  pendingCast = job; location.hash = '#/tv'; renderCastRequest();
  await refreshLibrary();
  if (pendingCast === job && catalogue?.selected) sendCast();
}
$('retryCast').onclick = () => { if (pendingCast) { pendingCast.error = null; continueCast(); renderCastRequest(); } };
$('cancelCast').onclick = () => { pendingCast = null; renderCastRequest(); };

function changeBrowsing() {
  browse.query = $('search').value; browse.kind = $('mediaKind').value; browse.sort = $('sort').value; browse.genre = $('genre').value;
  browse.watched = $('filter').value; browse.person = $('person').value;
  browse.language = $('language').value; browse.certification = $('certification').value; browse.collection = $('collection').value;
  browse.group = $('groupMovies').checked;
  remember(localStorage, 'library.sort', browse.sort); remember(localStorage, 'library.descending', String(browse.descending));
  remember(localStorage, 'library.group', String(browse.group)); remember(localStorage, 'library.yearGroup', browse.yearGroup);
  saveBrowsing(); renderLibrary();
}
$('search').oninput = changeBrowsing;
$('sortDirection').onclick = () => { browse.descending = !browse.descending; changeBrowsing(); };
$('groupMovies').onchange = changeBrowsing;
$('yearSpan').onclick = event => {
  const span = event.target.closest('[data-year-span]')?.dataset.yearSpan;
  if (!span || span === browse.yearGroup) return;
  browse.yearGroup = span; changeBrowsing();
};
for (const view of ['list', 'grid']) $(view + 'View').onclick = () => { libraryView = view; remember(localStorage, 'library.view', view); renderLibrary(); };
$('clearFilters').onclick = () => { mediaKindPicker.setValue(''); genrePicker.setValue(''); peoplePicker.setValue(''); languagePicker.setValue(''); certificationPicker.setValue(''); collectionPicker.setValue(''); watchedPicker.setValue('all'); browse.attention = false; changeBrowsing(); };
$('attentionFilter').onclick = () => { browse.attention = !browse.attention; changeBrowsing(); };
$('clearPerson').onclick = () => { peoplePicker.setValue(''); changeBrowsing(); $('person').focus(); peoplePicker.close(); };
$('rescan').onclick = () => localAction('rescan', {});
$('showCollections').onchange = () => { browse.recursive = !$('showCollections').checked; remember(localStorage, 'library.recursive', String(browse.recursive)); changeBrowsing(); };
$('refreshMetadata').onclick = () => {
  if (!catalogue?.metadata.configured && !(catalogue?.series?.length)) $('librarySettings').showModal();
  else localAction('metadata_refresh_all', {});
};
$('settingsButton').onclick = () => { show('settingsmsg', ''); $('librarySettings').showModal(); };
for (const dialog of document.querySelectorAll('dialog')) {
  const outside = event => {
    const rect = dialog.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
  };
  // Releasing a text-selection drag outside the dialog must not dismiss it.
  let startedOutside = false;
  dialog.addEventListener('pointerdown', event => { startedOutside = event.target === dialog && outside(event); });
  dialog.addEventListener('click', event => {
    if (startedOutside && event.target === dialog && outside(event)) dialog.close();
    startedOutside = false;
  });
}
$('addFolder').onclick = async () => { $('addFolder').disabled = true; await localAction('add_folder', {}, 'settingsmsg'); $('addFolder').disabled = false; };
$('folders').onclick = e => { const b = e.target.closest('[data-remove]'); if (b) localAction('remove_folder', {path:b.dataset.remove}, 'settingsmsg'); };
$('metadataSetup').onsubmit = async e => {
  e.preventDefault();
  if (catalogue?.metadata.configured && !editingToken) { editingToken = true; renderCredential(); $('tmdbToken').focus(); return; }
  const token = $('tmdbToken').value.trim();
  if (!token) { show('settingsmsg', 'Paste a TMDB API Read Access Token.'); return; }
  if (await localAction('metadata_configure', {token}, 'settingsmsg')) { editingToken = false; credentialMode = ''; renderCredential(); }
};
$('cancelTokenEdit').onclick = () => { editingToken = false; renderCredential(); show('settingsmsg', ''); };
$('removeToken').onclick = async () => { if (await localAction('metadata_configure', {token:''}, 'settingsmsg')) { editingToken = false; renderCredential(); } };

function syncMatchDialogProvider() {
  const isSeries = matchTargetKind === 'series';
  $('matchProviderRow').hidden = !isSeries;
  $('matchSeasonWrap').hidden = !isSeries || matchProvider !== 'tmdb_tv';
  for (const btn of $('matchProviderRow').querySelectorAll('[data-match-provider]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.matchProvider === matchProvider));
  }
  $('matchSubmit').textContent = isSeries && matchProvider === 'jikan' ? 'Search MyAnimeList' : 'Search TMDB';
}
$('matchProviderRow').onclick = e => {
  const btn = e.target.closest('[data-match-provider]');
  if (!btn || btn.dataset.matchProvider === matchProvider) return;
  matchProvider = btn.dataset.matchProvider;
  syncMatchDialogProvider();
  $('matchResults').textContent = ''; show('matchmsg', '');
};
$('matchSearch').onsubmit = async e => {
  e.preventDefault(); const target = matchMovieId, generation = ++matchSearchRequest; show('matchmsg', 'Searching…', true); $('matchResults').textContent = '';
  try {
    const result = matchTargetKind === 'series'
      ? await api('series_search', {provider:matchProvider, title:$('matchQuery').value, year:$('matchYear').value})
      : await api('metadata_search', {title:$('matchQuery').value, year:$('matchYear').value});
    if (target !== matchMovieId || generation !== matchSearchRequest) return;
    show('matchmsg', result.more ? 'More results are available. Narrow the title or year.' : result.results.length ? '' : 'No matches. Try a different title or year.', true);
    $('matchResults').innerHTML = result.results.map(m => {
      const extra = [m.type && m.type !== 'TV' ? m.type : '', m.episodes ? `${m.episodes} eps` : '', m.mal_score ? `MAL ${Number(m.mal_score).toFixed(1)}` : ''].filter(Boolean).join(' · ');
      return `<button class="match-candidate" data-match="${m.id}" data-provider="${esc(m.provider || '')}">${esc(m.title)} (${m.year || 'year unknown'})${extra ? ` <small class="match-extra">${esc(extra)}</small>` : ''}<span>${esc((m.overview || '').slice(0, 180))}</span></button>`;
    }).join('');
  } catch (e) { if (target === matchMovieId && generation === matchSearchRequest) show('matchmsg', e.message); }
};
async function chooseMatch(idValue, provider = null) {
  if (matchTargetKind === 'series') {
    const seasonRaw = $('matchSeason').value.trim();
    const payload = {id:matchMovieId, provider:idValue ? (provider || matchProvider) : null, provider_id:idValue};
    if (idValue && payload.provider === 'tmdb_tv' && seasonRaw !== '') payload.season_override = Number(seasonRaw);
    if (await localAction('series_match', payload, 'matchmsg')) $('matchDialog').close();
  } else {
    if (await localAction('metadata_match', {id:matchMovieId, tmdb_id:idValue}, 'matchmsg')) $('matchDialog').close();
  }
}
$('matchResults').onclick = e => {
  const b = e.target.closest('[data-match]');
  if (b) chooseMatch(Number(b.dataset.match), b.dataset.provider || matchProvider);
};
$('leaveUnmatched').onclick = () => chooseMatch(null);
// The service gives subtitle sites 60 s (SUBFINDER_TIMEOUT in app.py), so wait a little longer
// than that rather than the TV-oriented default.
const SUBTITLE_WAIT = [90000, 'Subtitle sites took too long to answer. Try again.'];
let subsMovieId = null, subsSearch = null, subsRequest = 0;
const subsLangPicker = new ThemedSelect($('subsLang'), $('subsLangOptions'), lang => {
  remember(localStorage, 'subtitles.language', lang); searchSubtitles();
});
subsLangPicker.setOptions([['en', 'English']], stored(localStorage, 'subtitles.language', 'en'));
function openSubtitleSearch(id) {
  subsMovieId = id;
  $('subsFor').textContent = detailMovie?.id === id ? detailMovie.title : '';
  $('subsDialog').showModal();
  searchSubtitles();
}
async function searchSubtitles() {
  const target = subsMovieId, generation = ++subsRequest;
  subsSearch = null; $('subsResults').textContent = ''; show('subsmsg', 'Searching subtitle sites…', true);
  try {
    const result = await api('subtitles_search', {id:target, lang:subsLangPicker.button.value || 'en'}, ...SUBTITLE_WAIT);
    if (target !== subsMovieId || generation !== subsRequest) return;
    subsLangPicker.setOptions(result.languages.map(l => [l.code, l.name]), result.lang);
    subsSearch = result.search;
    const unreachable = result.failed.length ? ` Couldn’t reach ${result.failed.join(', ')}.` : '';
    show('subsmsg', result.results.length ? unreachable.trim() : `No subtitles found.${unreachable}`, true);
    $('subsResults').innerHTML = result.results.slice(0, 50).map(r => {
      const tags = [r.hash_match ? 'Matches this file' : '', r.hearing_impaired ? 'SDH' : '', r.forced ? 'Forced' : ''].filter(Boolean);
      return `<li><div class="subs-release">${esc(r.release || 'Untitled release')}<span>${esc(r.provider)} · ${r.score}% match${tags.map(t => ` <span class="subs-tag">${esc(t)}</span>`).join('')}</span></div><button data-download-sub="${r.index}">Download</button></li>`;
    }).join('');
  } catch (e) { if (target === subsMovieId && generation === subsRequest) show('subsmsg', e.message); }
}
$('subsResults').onclick = async e => {
  const b = e.target.closest('[data-download-sub]');
  if (!b || !subsSearch) return;
  const target = subsMovieId, generation = subsRequest;
  for (const button of $('subsResults').querySelectorAll('button')) button.disabled = true;
  show('subsmsg', 'Downloading…', true);
  try {
    const result = await api('subtitles_download', {search:subsSearch, index:Number(b.dataset.downloadSub)}, ...SUBTITLE_WAIT);
    if (target !== subsMovieId || generation !== subsRequest) return;
    $('subsDialog').close();
    show(seriesId() ? 'seriesmsg' : 'moviemsg', result.playing
      ? `Now showing ${result.label} subtitles from ${result.provider}.`
      : `Downloaded ${result.label} subtitles from ${result.provider}; they show when you play this on the TV.`, true);
  } catch (err) {
    if (target !== subsMovieId || generation !== subsRequest) return;
    show('subsmsg', err.message);
    for (const button of $('subsResults').querySelectorAll('button')) button.disabled = false;
  }
};
async function openDeleteDialog(kind, id) {
  const area = seriesId() ? 'seriesmsg' : movieId() ? 'moviemsg' : 'libmsg';
  show(area, '');
  try {
    const plan = await api('delete_preview', {kind, id});
    pendingDelete = {kind, id, plan};
    const verb = plan.uses_trash ? 'Move to Trash' : 'Delete permanently';
    $('deleteTitle').textContent = `${verb}: ${plan.title}?`;
    const countLabel = plan.kind === 'series'
      ? `${plan.file_count} ${plan.file_count === 1 ? 'episode' : 'episodes'}`
      : plan.kind === 'episode' ? '1 episode file' : 'this movie';
    const where = plan.uses_trash ? 'to the Trash (you can restore them from Finder’s Trash)' : 'permanently from disk (this cannot be undone)';
    $('deleteSummary').textContent = `This will move ${countLabel} (${size(plan.total_bytes)}) ${where}:`;
    $('deleteTargets').innerHTML = plan.targets.map(p => `<li><code>${esc(p)}</code></li>`).join('');
    $('confirmDelete').textContent = verb;
    $('confirmDelete').disabled = false;
    show('deletemsg', '');
    $('deleteDialog').showModal();
    $('cancelDelete').focus();
  } catch (e) { show(area, e.message); }
}
$('confirmDelete').onclick = async () => {
  if (!pendingDelete) return;
  const {kind, id, plan} = pendingDelete;
  $('confirmDelete').disabled = true;
  show('deletemsg', '');
  try {
    await api('delete_media', {kind, id, confirm:true});
    pendingDelete = null;
    $('deleteDialog').close();
    await refreshLibrary();
    if (plan.kind === 'episode' && plan.series_id && catalogue?.series?.some(s => s.id === plan.series_id)) {
      location.hash = '#/series/' + plan.series_id;
    } else {
      location.hash = libraryHref;
    }
  } catch (e) {
    show('deletemsg', e.message);
    $('confirmDelete').disabled = false;
  }
};
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#/"]');
  if (a && currentRoute === 'library') saveBrowsing();
  if (a?.hasAttribute('data-folder')) remember(sessionStorage, 'library.scroll', '0');
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.close) $(b.dataset.close).close();
  if (b.dataset.browseGenre || b.dataset.browsePerson || b.dataset.browseLanguage || b.dataset.browseCollection) {
    // Start a fresh facet browse so an earlier title query cannot hide related titles.
    browse = {...browse, query:'', kind:'', genre:b.dataset.browseGenre || '', person:b.dataset.browsePerson || '', language:b.dataset.browseLanguage || '', certification:'', collection:b.dataset.browseCollection || '', watched:'all', attention:false, folder:'', recursive:true};
    libraryHref = listHash(); remember(sessionStorage, 'library.scroll', '0');
    location.hash = libraryHref; return;
  }
  if (b.dataset.seasonTab !== undefined) {
    activeSeason = Number(b.dataset.seasonTab);
    if (detailSeries) renderSeries(detailSeries);
    return;
  }
  if (b.dataset.local) localAction('open_local', {id:b.dataset.local});
  if (b.dataset.cast) startCast(b.dataset.cast, b.dataset.fromStart === 'true');
  if (b.dataset.reveal) localAction('reveal', {id:b.dataset.reveal});
  if (b.dataset.watched) toggleWatched(b.dataset.watched);
  if (b.dataset.seriesWatched) toggleSeriesWatched(b.dataset.seriesWatched);
  if (b.dataset.seasonWatched) {
    const season = Number(b.dataset.season);
    const target = b.dataset.watchedTarget === 'true';
    toggleSeriesWatched(b.dataset.seasonWatched, season, target);
  }
  if (b.dataset.queueSeason) {
    const season = b.dataset.season !== undefined ? Number(b.dataset.season) : null;
    const sec = detailSeries?.seasons?.find(item => item.season === season);
    const allWatched = sec && sec.episodes.length > 0 && sec.watched_count === sec.episodes.length;
    const body = {id:b.dataset.queueSeason, unwatched_only:!allWatched};
    if (season !== null) body.season = season;
    localAction('series_queue', body, 'seriesmsg').then(result => {
      if (result) show('seriesmsg', result.added ? `Added ${result.added} ${result.added === 1 ? 'episode' : 'episodes'} to TV queue.` : 'Those episodes are already in the TV queue.', true);
    });
  }
  if (b.dataset.addQueue) {
    const msgArea = seriesId() ? 'seriesmsg' : 'moviemsg';
    localAction('queue_add', {id:b.dataset.addQueue}, msgArea).then(result => { if (result) show(msgArea, 'Added to TV queue.', true); });
  }
  if (b.dataset.refresh) {
    if (!catalogue?.metadata.configured) { $('librarySettings').showModal(); return; }
    localAction('metadata_refresh', {id:b.dataset.refresh}).then(result => { if (result) show('moviemsg', 'Refreshing movie information…', true); });
  }
  if (b.dataset.refreshSeries) {
    localAction('series_refresh', {id:b.dataset.refreshSeries}, 'seriesmsg').then(result => { if (result) show('seriesmsg', 'Refreshing series information…', true); });
  }
  if (b.dataset.findSubs) openSubtitleSearch(b.dataset.findSubs);
  if (b.dataset.deleteMovie) openDeleteDialog('movie', b.dataset.deleteMovie);
  if (b.dataset.deleteSeries) openDeleteDialog('series', b.dataset.deleteSeries);
  if (b.dataset.correct) {
    matchSearchRequest++;
    matchTargetKind = 'movie'; matchProvider = 'tmdb_tv';
    matchMovieId = b.dataset.correct; $('matchQuery').value = detailMovie.file_title; $('matchYear').value = detailMovie.year || '';
    $('matchSeason').value = '';
    syncMatchDialogProvider();
    $('matchResults').textContent = ''; show('matchmsg', ''); $('matchDialog').showModal();
  }
  if (b.dataset.correctSeries && detailSeries) {
    matchSearchRequest++;
    matchTargetKind = 'series';
    matchProvider = detailSeries.provider || (catalogue?.metadata.configured ? 'tmdb_tv' : 'jikan');
    matchMovieId = b.dataset.correctSeries; $('matchQuery').value = detailSeries.file_title; $('matchYear').value = detailSeries.year || '';
    $('matchSeason').value = detailSeries.match?.season_override ?? '';
    syncMatchDialogProvider();
    $('matchResults').textContent = ''; show('matchmsg', ''); $('matchDialog').showModal();
  }
});
window.addEventListener('hashchange', route);
window.addEventListener('pagehide', () => { if (currentRoute === 'library') saveBrowsing(); });
history.scrollRestoration = 'manual';
if (!location.hash) history.replaceState(null, '', '#/library');
route(); poll(); setTimeout(libraryPoll, 2500);
