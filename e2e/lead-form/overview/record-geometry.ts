import { command } from "../browser.js";

// The page script runs in the browser. Its px/rem conversion mirrors
// apps/web/src/features/report-sections/ui/css-length.ts.
export const STICKY_OFFSET_PX_SCRIPT = `(() => {
  const root = getComputedStyle(document.documentElement);
  const value = root.getPropertyValue('--sticky-toolbar-offset').trim().toLowerCase();
  if (!value) return 0;
  const unit = ['rem', 'px'].find(suffix => value.endsWith(suffix));
  const amount = unit ? value.slice(0, -unit.length) : value;
  const number = Number(amount);
  if (!amount || !Number.isFinite(number)) return NaN;
  return unit === 'rem' ? number * Number.parseFloat(root.fontSize) : number;
})()`;

export const RECORD_GEOMETRY_SCRIPT = String.raw`(() => {
  const dialogs = Array.from(document.querySelectorAll('[role="dialog"]')).filter(dialog => {
    if (dialog.getAttribute('aria-label') === 'Item') return true;
    const labels = (dialog.getAttribute('aria-labelledby') ?? '').split(/\s+/);
    return labels.map(id => document.getElementById(id)?.textContent?.replace(/\s+/g, ' ').trim() ?? '').join(' ') === 'Item';
  });
  const dialog = dialogs[0];
  const rect = dialog?.getBoundingClientRect();
  const target = rect && document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
  return {
    viewport: { width: innerWidth, height: innerHeight },
    stickyOffset: ${STICKY_OFFSET_PX_SCRIPT},
    count: dialogs.length,
    isPopover: !!dialog?.closest('[data-radix-popper-content-wrapper]'),
    animating: !!dialog?.getAnimations().some(animation => animation.playState === 'running'),
    activeElement: document.activeElement && { tag: document.activeElement.tagName, label: document.activeElement.getAttribute('aria-label'), text: document.activeElement.textContent?.replace(/\s+/g, ' ').trim().slice(0, 80) },
    rect: rect && { x: rect.x, y: rect.y, width: rect.width, height: rect.height, top: rect.top, right: rect.right, bottom: rect.bottom, left: rect.left },
    availableHeight: dialog && getComputedStyle(dialog).getPropertyValue('--radix-popover-content-available-height'),
    content: dialog && { scrollHeight: dialog.scrollHeight, clientHeight: dialog.clientHeight, overflowY: getComputedStyle(dialog).overflowY },
    hit: target && { tag: target.tagName, role: target.getAttribute('role'), label: target.getAttribute('aria-label'), inDialog: dialog.contains(target) },
    fields: dialog && Array.from(dialog.querySelectorAll('textarea')).map(field => ({ name: field.getAttribute('aria-label') ?? field.labels?.[0]?.textContent?.trim() ?? '', length: field.value.length })),
    actions: dialog && Array.from(dialog.querySelectorAll('button')).map(button => button.getAttribute('aria-label') ?? button.textContent?.trim()).filter(Boolean),
  };
})()`;

async function appendRecordGeometryDiagnostic(error: unknown, session?: string): Promise<void> {
  try {
    const diagnostic = await command(["eval", RECORD_GEOMETRY_SCRIPT], session);
    if (error instanceof Error) {
      Object.assign(error, {
        message: `${error.message}\nRecord geometry: ${JSON.stringify(diagnostic.result)}`,
      });
    }
  } catch {
    // Keep the original geometry failure when diagnostics are unavailable.
  }
}

export async function waitRecordGeometry(session?: string): Promise<void> {
  const condition = `(() => { const geometry = ${RECORD_GEOMETRY_SCRIPT}; const rect = geometry.rect; const inViewport = !geometry.isPopover || (!!rect && rect.left >= 0 && rect.top + 2 >= geometry.stickyOffset && rect.right <= geometry.viewport.width && rect.bottom <= geometry.viewport.height); return geometry.count === 1 && !geometry.animating && !!rect && rect.width > 0 && rect.height > 0 && inViewport && geometry.hit?.inDialog === true; })()`;
  try {
    await command(["wait", "--fn", condition], session);
  } catch (error) {
    await appendRecordGeometryDiagnostic(error, session);
    throw error;
  }
}

export async function waitDialogGeometry(predicate: string, session?: string): Promise<void> {
  await command(
    [
      "wait",
      "--fn",
      `(() => { const dialogs = Array.from(document.getElementsByTagName('div')).filter(element => ${predicate}); if (dialogs.length !== 1) return false; const dialog = dialogs[0]; if (dialog.getAnimations().some(animation => animation.playState === 'running')) return false; const rect = dialog.getBoundingClientRect(); const target = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2); return rect.width > 0 && rect.height > 0 && target !== null && dialog.contains(target); })()`,
    ],
    session,
  );
}
