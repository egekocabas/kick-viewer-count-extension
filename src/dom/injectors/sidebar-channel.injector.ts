import {
  createViewerCountElement,
  findViewerCountElement,
  formatViewerCountLabel,
  logViewerCountDomUpdate,
  removeViewerCountElements,
  updateViewerCountElement,
} from '../extension-elements';
import {
  hasNativeSidebarViewerCount,
  isLiveText,
} from '../native-count-detector';
import { getKickChannelSlugFromHref } from '../slug';
import {
  getBestStreamBySlug,
  type KickViewerCountState,
} from '@/src/kick/state';

const TARGET = 'sidebar-channel';
export const SIDEBAR_ROW_SELECTOR = [
  'a[data-testid^="sidebar-following-channel-"]',
  'a[data-testid^="sidebar-recommended-channel-"]',
].join(', ');

// Sidebar badges intentionally retain their last count when the API cache
// expires. A channel header can reuse that same exact count during navigation.
export function getRetainedSidebarViewerCount(slug: string): number | null {
  for (const row of document.querySelectorAll<HTMLAnchorElement>(SIDEBAR_ROW_SELECTOR)) {
    if (getKickChannelSlugFromHref(row.getAttribute('href')) !== slug) {
      continue;
    }

    const element = findViewerCountElement(row, TARGET);
    const rawCount = element?.dataset.kvcCount;

    if (element?.dataset.kvcSlug !== slug || !rawCount?.trim()) {
      continue;
    }

    const count = Number(rawCount);
    if (Number.isSafeInteger(count) && count >= 0) {
      return count;
    }
  }

  return null;
}

export interface SidebarInjectorUpdateSummary {
  scanned: number;
  updated: number;
  removed: number;
  skippedNative: number;
  skippedNoData: number;
}

export function updateSidebarChannelViewerCounts(
  state: KickViewerCountState,
): SidebarInjectorUpdateSummary {
  const summary: SidebarInjectorUpdateSummary = {
    scanned: 0,
    updated: 0,
    removed: 0,
    skippedNative: 0,
    skippedNoData: 0,
  };

  for (const row of document.querySelectorAll<HTMLAnchorElement>(
    SIDEBAR_ROW_SELECTOR,
  )) {
    summary.scanned += 1;

    const slug = getKickChannelSlugFromHref(row.getAttribute('href'));

    if (!slug) {
      summary.removed += removeViewerCountElements(row, TARGET);
      continue;
    }

    const stream = getBestStreamBySlug(state, slug);

    if (stream?.isLive === false) {
      summary.removed += removeViewerCountElements(row, TARGET);
      continue;
    }

    const existing = findViewerCountElement(row, TARGET);
    if (!stream && !existing) {
      summary.skippedNoData += 1;
      continue;
    }

    const statusContainer = findSidebarStatusContainer(row);
    if (!statusContainer || hasNativeSidebarViewerCount(statusContainer)) {
      summary.removed += removeViewerCountElements(row, TARGET);
      if (statusContainer) summary.skippedNative += 1;
      continue;
    }

    // Retain a stale count only while the same channel still shows LIVE.
    if (!stream) {
      if (existing?.dataset.kvcSlug !== slug || existing.parentElement !== statusContainer) {
        summary.removed += removeViewerCountElements(row, TARGET);
      }
      continue;
    }

    const element = existing ?? createViewerCountElement('span');
    const text = formatViewerCountLabel(stream.viewerCount);

    const changed = updateViewerCountElement(element, {
      target: TARGET,
      slug,
      viewerCount: stream.viewerCount,
      text,
      className: 'kvc-sidebar-count',
    });

    if (element.parentElement !== statusContainer) {
      statusContainer.append(element);
    }

    if (changed) {
      logViewerCountDomUpdate({
        target: TARGET,
        slug,
        viewerCount: stream.viewerCount,
        text,
        element,
        hostElement: row,
      });
    }

    summary.removed += removeViewerCountElements(row, TARGET, element);
    summary.updated += 1;
  }

  return summary;
}

function findSidebarStatusContainer(row: HTMLElement): HTMLElement | null {
  // Compact and transitioning rows have no status yet. Only use an actual
  // LIVE label, never guess from the row width or a missing native number.
  const textNodes = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
  for (let node = textNodes.nextNode(); node; node = textNodes.nextNode()) {
    if (!isLiveText(node.nodeValue ?? '')) continue;

    const label = node.parentElement;
    if (label && label !== row) {
      return label.parentElement === row ? label : label.parentElement;
    }
  }

  return null;
}
