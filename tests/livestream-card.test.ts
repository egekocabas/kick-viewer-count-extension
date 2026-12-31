import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VIEWER_COUNT_SELECTOR } from '@/src/dom/extension-elements';
import { updateLivestreamCardViewerCounts } from '@/src/dom/injectors/livestream-card.injector';
import { findLivestreamCardTarget } from '@/src/dom/livestream-card-target';
import { hasNativeLivestreamCardViewerCount } from '@/src/dom/native-count-detector';
import { createBrowsePageViewerFetcher } from '@/src/kick/browse-page-viewer-fetcher';
import { createKickViewerCountState, updateStreamState } from '@/src/kick/state';

vi.mock('@/src/utils/devLogger', () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

// Reduced from the home, browse and following HTML samples. The native badge
// sits inside the thumbnail, with either a numeric title/count or just LIVE.
function renderCard(badge: string, slug = 'example'): HTMLElement {
  const card = document.createElement('div');
  card.dataset.testid = 'livestream-results-card';
  card.innerHTML = `
    <a data-testid="media-card-thumbnail" href="/${slug}">
      <div class="relative h-full w-full"><img alt="Stream thumbnail"></div>
      <div class="pointer-events-none absolute z-controls flex items-center justify-center gap-1 rounded bg-surface-bg-default/80 state-layer px-1.5 py-1 text-xs font-semibold uppercase top-1.5 left-1.5">
        ${badge}
      </div>
    </a>
    <div><a href="/${slug}" title="2026">2026</a></div>
  `;
  document.body.append(card);
  return card;
}

function numericBadge(title = '2022', text = '2K'): string {
  return `<div class="h-2 w-2 rounded-full bg-kick-voltGreen-150"></div><span title="${title}">${text}</span>`;
}

// Kick renders the status and language above the thumbnail in a sibling layer.
function renderOverlayCard(badge: string, slug = 'example'): HTMLElement {
  const card = document.createElement('div');
  card.dataset.testid = 'livestream-results-card';
  card.innerHTML = `
    <div>
      <a data-card-link="true" aria-hidden="true" href="/${slug}"></a>
      <a data-testid="media-card-thumbnail" href="/${slug}"><img data-thumbnail="true"></a>
      <div>
        <div data-nosnippet="true">${badge}</div>
        <div data-testid="language-badge"><span>English</span></div>
      </div>
      <div><a href="/${slug}" title="2026">2026</a></div>
    </div>`;
  document.body.append(card);
  return card;
}

const overlayCount = '<div data-testid="live-status-dot"></div><span dir="auto" title="5658">5.7K</span>';
const liveBadge = '<span class="text-brand-bg-default">LIVE</span>';

function hasNativeCount(card: HTMLElement): boolean {
  return hasNativeLivestreamCardViewerCount(card, findLivestreamCardTarget(card)?.anchor);
}

function stateWithStream() {
  const state = createKickViewerCountState();
  updateStreamState(state, [{
    sourceEndpoint: 'CHANNEL_DETAILS',
    channelSlug: 'example',
    livestreamId: '123',
    viewerCount: 2022,
    showViewCount: false,
    isLive: true,
    capturedAt: Date.now(),
    requestUrl: 'https://kick.com/api/v2/channels/example',
    pageUrl: window.location.href,
  }]);
  return state;
}

beforeEach(() => {
  document.body.replaceChildren();
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('native livestream card counts', () => {
  it.each([
    ['home', '/', '189', '189'],
    ['browse', '/browse', '2022', '2K'],
    ['following', '/following', '1033', '1K'],
  ])('recognizes the number-only %s badge', (_page, path, title, text) => {
    window.history.replaceState(null, '', path);
    const card = renderCard(numericBadge(title, text));
    expect(hasNativeCount(card)).toBe(true);
    expect(hasNativeLivestreamCardViewerCount(card)).toBe(true);
    expect(updateLivestreamCardViewerCounts(stateWithStream()).skippedNative).toBe(1);
    expect(card.querySelector(VIEWER_COUNT_SELECTOR)).toBeNull();
  });

  it.each([
    ['0', '0'], ['999', '999'], ['12616', '12.6K'],
    ['1,234', '1,234'], ['1234567', '1.2M'],
  ])('recognizes numeric title %s and displayed count %s', (title, text) => {
    expect(hasNativeCount(renderCard(numericBadge(title, text)))).toBe(true);
  });

  it.each([
    '<span>1,234 viewers</span>',
    '<span>2.5K watching</span>',
    '<span title="1234"></span><span>viewers</span>',
  ])('retains support for older badges: %s', (badge) => {
    expect(hasNativeCount(renderCard(badge))).toBe(true);
  });

  it.each([
    liveBadge,
    '<span title="1234"></span>',
    '<span title="2026">LIVE</span>',
    '<span title="1234">02:34:56</span>',
    '<span title="18+">18+</span>',
  ])('does not mistake non-count content for a viewer count: %s', (badge) => {
    const card = renderCard(badge);
    expect(hasNativeCount(card)).toBe(false);
    expect(hasNativeLivestreamCardViewerCount(card)).toBe(false);
  });

  it.each(['display: none', 'visibility: hidden', 'opacity: 0'])('ignores a hidden badge (%s)', (style) => {
    expect(hasNativeCount(renderCard(`<div style="${style}">${numericBadge()}</div>`))).toBe(false);
    expect(hasNativeCount(renderCard(`<span title="2022" style="${style}">2K</span>`))).toBe(false);
  });

  it('ignores extension-owned numeric text, even with a numeric title', () => {
    const card = renderCard(liveBadge);
    updateLivestreamCardViewerCounts(stateWithStream());
    const injected = card.querySelector<HTMLElement>(VIEWER_COUNT_SELECTOR)!;
    injected.title = '2022';
    injected.querySelector('span')!.title = '2022';
    expect(hasNativeCount(card)).toBe(false);
  });
});

describe('sibling status overlays', () => {
  it('leaves the native count alone, including while loading', () => {
    const card = renderOverlayCard(overlayCount);
    expect(hasNativeCount(card)).toBe(true);
    expect(hasNativeLivestreamCardViewerCount(card)).toBe(true);
    updateLivestreamCardViewerCounts(createKickViewerCountState(), () => true);
    expect(card.querySelector(VIEWER_COUNT_SELECTOR)).toBeNull();
    expect(updateLivestreamCardViewerCounts(stateWithStream()).skippedNative).toBe(1);
  });

  it('keeps the spinner and count beside LIVE and clears them when a native count appears', () => {
    const card = renderOverlayCard(liveBadge);
    const status = card.querySelector('[data-nosnippet]')!;
    updateLivestreamCardViewerCounts(createKickViewerCountState(), () => true);
    expect(status.querySelector('[data-kvc-loading="true"]')).not.toBeNull();
    const state = stateWithStream();
    updateLivestreamCardViewerCounts(state);
    updateLivestreamCardViewerCounts(state);
    expect(card.querySelectorAll(VIEWER_COUNT_SELECTOR)).toHaveLength(1);
    expect(status.querySelector<HTMLElement>(VIEWER_COUNT_SELECTOR)?.dataset.kvcCount).toBe('2022');
    expect(status.textContent).toContain('LIVE');
    expect(card.querySelector('[data-testid="language-badge"]')?.textContent).toBe('English');
    status.firstElementChild!.remove();
    status.insertAdjacentHTML('afterbegin', overlayCount);
    expect(updateLivestreamCardViewerCounts(state)).toMatchObject({ removed: 1, skippedNative: 1 });
    expect(card.querySelector(VIEWER_COUNT_SELECTOR)).toBeNull();
  });

  it('ignores a hidden overlay and the numeric stream title', () => {
    const card = renderOverlayCard(overlayCount);
    card.querySelector<HTMLElement>('[data-nosnippet]')!.parentElement!.style.display = 'none';
    expect(hasNativeCount(card)).toBe(false);
    updateLivestreamCardViewerCounts(stateWithStream());
    expect(card.querySelector('a[data-testid="media-card-thumbnail"] ' + VIEWER_COUNT_SELECTOR)).not.toBeNull();
  });
});

describe('livestream card injection', () => {
  it('keeps one extension count on LIVE-only cards across repeated updates', () => {
    const card = renderCard(liveBadge);
    const state = stateWithStream();
    updateLivestreamCardViewerCounts(state);
    updateLivestreamCardViewerCounts(state);
    expect(card.querySelectorAll(VIEWER_COUNT_SELECTOR)).toHaveLength(1);
    expect(card.querySelector<HTMLElement>(VIEWER_COUNT_SELECTOR)?.dataset.kvcCount).toBe('2022');
  });

  it('removes an existing extension count when Kick renders a native count', () => {
    const card = renderCard(liveBadge);
    const state = stateWithStream();
    updateLivestreamCardViewerCounts(state);
    card.querySelector('.z-controls')!.innerHTML = numericBadge();
    expect(updateLivestreamCardViewerCounts(state)).toMatchObject({ skippedNative: 1, removed: 1 });
    expect(card.querySelector(VIEWER_COUNT_SELECTOR)).toBeNull();
    card.querySelector('.z-controls')!.innerHTML = liveBadge;
    updateLivestreamCardViewerCounts(state);
    expect(card.querySelectorAll(VIEWER_COUNT_SELECTOR)).toHaveLength(1);
  });

  it('does not add a spinner to a native-count card while its request is in flight', () => {
    const card = renderCard(numericBadge());
    updateLivestreamCardViewerCounts(createKickViewerCountState(), () => true);
    expect(card.querySelector(VIEWER_COUNT_SELECTOR)).toBeNull();
  });

  it('removes a spinner as soon as a native count appears, before data arrives', () => {
    const card = renderCard(liveBadge);
    const state = createKickViewerCountState();
    updateLivestreamCardViewerCounts(state, () => true);
    expect(card.querySelector('[data-kvc-loading="true"]')).not.toBeNull();
    card.querySelector('.z-controls')!.innerHTML = numericBadge();
    expect(updateLivestreamCardViewerCounts(state, () => true)).toMatchObject({ skippedNative: 1, removed: 1 });
    expect(card.querySelector(VIEWER_COUNT_SELECTOR)).toBeNull();
  });

  it.each(['/example', '/example/videos', '/example/clips', '/example/clips/123'])(
    'cleans up reused cards and skips recording cards on %s even with live data',
    (path) => {
      const state = stateWithStream();
      const card = renderOverlayCard(liveBadge);
      updateLivestreamCardViewerCounts(state);
      expect(card.querySelector(VIEWER_COUNT_SELECTOR)).not.toBeNull();
      window.history.replaceState(null, '', path);
      renderCard(liveBadge);
      expect(updateLivestreamCardViewerCounts(state, () => true)).toMatchObject({ scanned: 0, removed: 1 });
      expect(document.querySelector(VIEWER_COUNT_SELECTOR)).toBeNull();
    },
  );

  it.each(['/example/videos/123', '/example/clips/123', '/example?clip=123'])(
    'does not use a recording’s avatar or card link for %s',
    (path) => {
      const card = renderOverlayCard(liveBadge);
      card.querySelector('[data-testid="media-card-thumbnail"]')!.setAttribute('href', path);
      card.insertAdjacentHTML('beforeend', '<a href="/example"><img></a>');
      expect(findLivestreamCardTarget(card)).toBeNull();
      updateLivestreamCardViewerCounts(stateWithStream(), () => true);
      expect(card.querySelector(VIEWER_COUNT_SELECTOR)).toBeNull();
    },
  );

  it('never shows an offline stream as a zero viewer count or spinner', () => {
    const state = stateWithStream();
    const card = renderOverlayCard(liveBadge);
    updateLivestreamCardViewerCounts(state);
    updateStreamState(state, [{ ...state.streamsBySlug.get('example')!, isLive: false, viewerCount: 0 }]);
    updateLivestreamCardViewerCounts(state, () => true);
    expect(card.querySelector(VIEWER_COUNT_SELECTOR)).toBeNull();
  });
});

describe('homepage discovery', () => {
  it('fills only the uncached LIVE card in a lazily mounted homepage carousel', async () => {
    vi.useFakeTimers();
    const state = stateWithStream();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ slug: 'first', livestream: { id: 987, viewer_count: 4321 } }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const fetcher = createBrowsePageViewerFetcher();
    fetcher.init(state, () => updateLivestreamCardViewerCounts(state, fetcher.isSlugInFlight));
    const first = renderOverlayCard(liveBadge, 'first');
    const native = renderOverlayCard(overlayCount, 'second');
    renderOverlayCard(liveBadge, 'example');
    renderOverlayCard('', 'loading');
    renderOverlayCard('<span>01:23:45</span>', 'recording');
    fetcher.onMutation();
    await vi.advanceTimersByTimeAsync(500);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]![0])).toBe('https://kick.com/api/v2/channels/first');
    expect(first.querySelector<HTMLElement>('[data-nosnippet] .kvc-card-count')?.dataset.kvcCount).toBe('4321');
    expect(native.querySelector(VIEWER_COUNT_SELECTOR)).toBeNull();
    fetcher.onMutation();
    await vi.advanceTimersByTimeAsync(500);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    window.history.replaceState(null, '', '/first');
    fetcher.onUrlChange();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('removes the spinner after a failed homepage request and respects the retry cooldown', async () => {
    vi.useFakeTimers();
    const card = renderOverlayCard(liveBadge);
    const state = createKickViewerCountState();
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 503 });
    vi.stubGlobal('fetch', fetchMock);
    const fetcher = createBrowsePageViewerFetcher();
    fetcher.init(state, () => updateLivestreamCardViewerCounts(state, fetcher.isSlugInFlight));
    expect(card.querySelector('[data-kvc-loading]')).not.toBeNull();
    await vi.advanceTimersByTimeAsync(0);
    expect(card.querySelector(VIEWER_COUNT_SELECTOR)).toBeNull();
    fetcher.onMutation();
    await vi.advanceTimersByTimeAsync(500);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('browse/category discovery', () => {
  it('fetches a missing count during continuous card changes without delaying the first scan', async () => {
    vi.useFakeTimers();
    window.history.replaceState(null, '', '/browse');
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
    vi.stubGlobal('fetch', fetchMock);
    const fetcher = createBrowsePageViewerFetcher();
    fetcher.init(createKickViewerCountState(), vi.fn());
    renderOverlayCard(liveBadge);
    for (let i = 0; i < 5; i++) {
      fetcher.onMutation();
      await vi.advanceTimersByTimeAsync(100);
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
    window.history.replaceState(null, '', '/example');
    fetcher.onUrlChange();
  });

  it('stops polling when Kick adds a native count to an existing card', async () => {
    vi.useFakeTimers();
    window.history.replaceState(null, '', '/browse');
    const card = renderOverlayCard(liveBadge);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const fetcher = createBrowsePageViewerFetcher();
    fetcher.init(stateWithStream(), vi.fn());
    card.querySelector('[data-nosnippet]')!.innerHTML = overlayCount;
    await vi.advanceTimersByTimeAsync(120_000);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    window.history.replaceState(null, '', '/');
    fetcher.onUrlChange();
  });

  it.each(['/browse', '/category/just-chatting'])('fetches only LIVE-only cards on %s', async (path) => {
    vi.useFakeTimers();
    window.history.replaceState(null, '', path);
    renderCard(numericBadge(), 'native-count');
    renderOverlayCard(overlayCount, 'native-overlay');
    renderCard(liveBadge, 'hidden-count');
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
    vi.stubGlobal('fetch', fetchMock);
    const fetcher = createBrowsePageViewerFetcher();
    fetcher.init(createKickViewerCountState(), vi.fn());
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]![0])).toBe('https://kick.com/api/v2/channels/hidden-count');
    window.history.replaceState(null, '', '/');
    fetcher.onUrlChange();
  });
});
