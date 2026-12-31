import {
  createViewerCountElement,
  findViewerCountElement,
  logViewerCountDomUpdate,
  removeViewerCountElements,
  updateViewerCountElement,
} from '../extension-elements';
import { formatViewerCountFull } from '../format-viewer-count';
import { LIVESTREAM_CARD_SELECTOR } from '../livestream-card-target';
import {
  hasNativeChannelHeaderViewerCount,
  hasNativeChannelPageViewerCount,
} from '../native-count-detector';
import { getCurrentKickChannelSlug } from '../slug';
import { getRetainedSidebarViewerCount } from './sidebar-channel.injector';
import {
  getBestStreamBySlug,
  type KickViewerCountState,
} from '@/src/kick/state';

const TARGET = 'channel-header';
export const CHANNEL_USERNAME_SELECTOR = '[data-testid="channel-username"], #channel-username';
export const SHARE_BUTTON_SELECTOR =
  'button[aria-haspopup="dialog"][data-icon-only="true"][data-variant="transparent"]';

// Plain watching text can change without a test ID. Remember the row without
// retaining detached headers or searching unrelated subtrees on each mutation.
const shareRows = new WeakSet<Element>();
export function isChannelShareRow(element: Element): boolean {
  return shareRows.has(element);
}

function findShareRow(username: HTMLElement): HTMLElement | null {
  // The redesigned header wraps both action rows independently. Find the
  // share dialog by its button attributes without relying on translations.
  if (username.matches('[data-testid="channel-username"]')) {
    let root = username.parentElement;
    while (root && !root.matches('main, body')) {
      const share = root.querySelector<HTMLElement>(SHARE_BUTTON_SELECTOR);
      if (share && !share.closest(LIVESTREAM_CARD_SELECTOR)) {
        return share.parentElement;
      }
      root = root.parentElement;
    }
    return null;
  }

  const subButton = document.querySelector<HTMLElement>('[data-testid="sub-button"]');
  const buttonsRow = subButton?.parentElement;
  const container = buttonsRow?.parentElement;
  const shareRow = container?.lastElementChild;

  if (shareRow instanceof HTMLElement && shareRow !== buttonsRow) {
    return shareRow;
  }

  return null;
}

export interface ChannelHeaderInjectorUpdateSummary {
  scanned: number;
  updated: number;
  removed: number;
  skippedNative: number;
  skippedNoData: number;
}

export function updateChannelHeaderViewerCount(
  state: KickViewerCountState,
): ChannelHeaderInjectorUpdateSummary {
  const summary: ChannelHeaderInjectorUpdateSummary = {
    scanned: 0,
    updated: 0,
    removed: 0,
    skippedNative: 0,
    skippedNoData: 0,
  };

  const scope = document.body ?? document.documentElement;
  const existing = findViewerCountElement(scope, TARGET);
  const slug = getCurrentKickChannelSlug();

  if (!slug) {
    summary.removed += removeExisting(existing);
    return summary;
  }

  summary.scanned = 1;

  const usernameElement = document.querySelector<HTMLElement>(CHANNEL_USERNAME_SELECTOR);
  const stream = getBestStreamBySlug(state, slug);
  const viewerCount = stream?.viewerCount ?? getRetainedSidebarViewerCount(slug);

  if (
    !usernameElement ||
    usernameElement.closest(LIVESTREAM_CARD_SELECTOR) ||
    viewerCount === null ||
    stream?.isLive === false
  ) {
    summary.removed += removeExisting(existing);
    summary.skippedNoData += viewerCount === null ? 1 : 0;
    return summary;
  }

  const redesigned = usernameElement.matches('[data-testid="channel-username"]');
  const livestreamTitle = redesigned
    ? null
    : document.querySelector<HTMLElement>('[data-testid="livestream-title"]');
  const shareRow = findShareRow(usernameElement);
  if (shareRow) shareRows.add(shareRow);
  const headerRoot = redesigned
    ? shareRow ?? usernameElement.parentElement
    : findHeaderRoot(usernameElement, livestreamTitle);

  if (
    hasNativeChannelPageViewerCount() ||
    (headerRoot && hasNativeChannelHeaderViewerCount(headerRoot))
  ) {
    summary.removed += removeExisting(existing);
    summary.skippedNative += 1;
    return summary;
  }

  const element = existing ?? createViewerCountElement('span');

  const text = formatViewerCountFull(viewerCount);

  const changed = updateViewerCountElement(element, {
    target: TARGET,
    slug,
    viewerCount,
    text,
    className: 'kvc-channel-header-count',
  });

  if (shareRow) {
    if (element.parentElement !== shareRow || element !== shareRow.firstElementChild) {
      shareRow.prepend(element);
    }
  } else {
    const anchor = livestreamTitle ?? usernameElement;
    insertAfter(anchor, element);
  }

  if (changed) {
    logViewerCountDomUpdate({
      target: TARGET,
      slug,
      viewerCount,
      text,
      element,
      hostElement: headerRoot ?? usernameElement,
    });
  }

  summary.removed += removeViewerCountElements(scope, TARGET, element);
  summary.updated = 1;

  return summary;
}

function findHeaderRoot(
  usernameElement: HTMLElement,
  livestreamTitle: HTMLElement | null,
): HTMLElement | null {
  if (livestreamTitle) {
    let current = livestreamTitle.parentElement;
    let fallback: HTMLElement | null = null;
    let depth = 0;

    while (current && current !== document.body && depth < 10) {
      if (current.contains(usernameElement)) {
        fallback ??= current;

        if (looksLikeFullChannelHeader(current)) {
          return current;
        }
      }

      current = current.parentElement;
      depth += 1;
    }

    return fallback ?? livestreamTitle.parentElement;
  }

  return usernameElement.parentElement?.parentElement ?? usernameElement.parentElement;
}

function looksLikeFullChannelHeader(element: HTMLElement): boolean {
  return Boolean(
    element.querySelector(
      [
        '[data-testid="viewer-count"]',
        '[data-testid="follow-button"]',
        '[data-testid="sub-button"]',
        '[data-testid="gift-sub-button"]',
      ].join(', '),
    ),
  );
}

function insertAfter(anchor: HTMLElement, element: HTMLElement): void {
  const parent = anchor.parentElement;

  if (!parent) {
    return;
  }

  if (element.parentElement !== parent || element.previousElementSibling !== anchor) {
    parent.insertBefore(element, anchor.nextSibling);
  }
}

function removeExisting(element: HTMLElement | null): number {
  if (!element) {
    return 0;
  }

  element.remove();
  return 1;
}
