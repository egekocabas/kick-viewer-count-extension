import {
  createViewerCountElement,
  ensureSpinnerElement,
  findViewerCountElement,
  formatViewerCountLabel,
  logViewerCountDomUpdate,
  removeViewerCountElements,
  updateViewerCountElement,
} from '../extension-elements';
import {
  findLivestreamCardTarget,
  LIVESTREAM_CARD_SELECTOR,
} from '../livestream-card-target';
import { findCardStatusBadge, hasNativeLivestreamCardViewerCount } from '../native-count-detector';
import {
  getBestStreamBySlug,
  type KickViewerCountState,
} from '@/src/kick/state';
import { normalizeKickChannelSlug } from '../slug';

const TARGET = 'livestream-card';

export interface InjectorUpdateSummary {
  scanned: number;
  updated: number;
  removed: number;
  skippedNative: number;
  skippedNoData: number;
}

export function updateLivestreamCardViewerCounts(
  state: KickViewerCountState,
  isSlugInFlight?: (slug: string) => boolean,
): InjectorUpdateSummary {
  const summary: InjectorUpdateSummary = {
    scanned: 0,
    updated: 0,
    removed: 0,
    skippedNative: 0,
    skippedNoData: 0,
  };

  // Channel pages (/channelSlug, /channelSlug/videos, /channelSlug/clips, etc.) also render cards
  // with data-testid="livestream-results-card" for past videos and clips. Those
  // cards contain an avatar link (<a href="/channelSlug">) with an image inside, which
  // findLivestreamCardTarget would mistake for the stream thumbnail and inject
  // the live viewer count onto every past video/clip card. Skip the injector
  // entirely on any URL whose first path segment is a valid channel slug.
  const [firstSegment = ''] = window.location.pathname.split('/').filter(Boolean);
  if (normalizeKickChannelSlug(firstSegment) !== null) {
    // Kick may reuse an already badged listing card during SPA navigation.
    summary.removed = removeViewerCountElements(document, TARGET);
    return summary;
  }

  for (const card of document.querySelectorAll<HTMLElement>(
    LIVESTREAM_CARD_SELECTOR,
  )) {
    summary.scanned += 1;

    const cardTarget = findLivestreamCardTarget(card);

    if (!cardTarget) {
      summary.removed += removeViewerCountElements(card, TARGET);
      continue;
    }

    if (hasNativeLivestreamCardViewerCount(card, cardTarget.anchor)) {
      summary.removed += removeViewerCountElements(card, TARGET);
      summary.skippedNative += 1;
      continue;
    }

    const stream = getBestStreamBySlug(state, cardTarget.slug);
    if (stream?.isLive === false || (!stream && !isSlugInFlight?.(cardTarget.slug))) {
      summary.removed += removeViewerCountElements(card, TARGET);
      summary.skippedNoData += 1;
      continue;
    }

    const host = findCardStatusBadge(cardTarget.anchor) ?? cardTarget.anchor;
    if (host === cardTarget.anchor) {
      ensurePositionedContainer(host);
    }

    if (!stream) {
      const spinnerEl = ensureSpinnerElement(host, TARGET);
      if (spinnerEl.parentElement !== host) {
        host.append(spinnerEl);
      }
      summary.removed += removeViewerCountElements(card, TARGET, spinnerEl);
      continue;
    }

    const element =
      findViewerCountElement(card, TARGET) ??
      createViewerCountElement('span');

    const text = formatViewerCountLabel(stream.viewerCount);

    const changed = updateViewerCountElement(element, {
      target: TARGET,
      slug: cardTarget.slug,
      viewerCount: stream.viewerCount,
      text,
      className: 'kvc-card-count',
    });

    if (element.parentElement !== host) {
      host.append(element);
    }

    if (changed) {
      logViewerCountDomUpdate({
        target: TARGET,
        slug: cardTarget.slug,
        viewerCount: stream.viewerCount,
        text,
        element,
        hostElement: card,
      });
    }

    summary.removed += removeViewerCountElements(card, TARGET, element);
    summary.updated += 1;
  }

  return summary;
}

function ensurePositionedContainer(element: HTMLElement): void {
  if (window.getComputedStyle(element).position !== 'static') {
    return;
  }

  element.style.position = 'relative';
}
