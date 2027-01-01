/**
 * Smooth-scroll a target section into view and move keyboard focus to it
 * without cancelling the smooth scroll. Non-focusable targets receive a
 * temporary `tabindex="-1"` that is removed once focus leaves them, so the
 * next Tab press enters the section rather than staying on the trigger.
 */
export function scrollToSection(selector: string) {
  const el = document.querySelector(selector)
  if (!el) {
    return
  }

  el.scrollIntoView({ behavior: 'smooth' })

  if (!(el instanceof HTMLElement)) {
    return
  }

  const addedTabIndex = el.tabIndex < 0 && !el.hasAttribute('tabindex')
  if (addedTabIndex) {
    el.setAttribute('tabindex', '-1')
  }

  el.focus({ preventScroll: true })

  if (addedTabIndex) {
    if (document.activeElement === el) {
      el.addEventListener('blur', () => {
        el.removeAttribute('tabindex')
      }, { once: true })
    }
    else {
      el.removeAttribute('tabindex')
    }
  }
}
