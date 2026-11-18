// Set when a customer opens an item from the menu list. The item page uses it to return with
// router.back() instead of pushing /order fresh, and the menu uses the saved scroll position to
// put the customer back where they were (the menu renders client-side after its data loads, so
// the browser/Next scroll restoration lands on a still-short page and gives up).
// A direct visit or reload resets this module, so those fall back to pushing /order from the top
// rather than bouncing the customer out of the site.
let openedFromMenu = false;
let savedMenuScrollY: number | null = null;

export function markOpenedFromMenu() {
  openedFromMenu = true;
  savedMenuScrollY = window.scrollY;
}

export function wasOpenedFromMenu() {
  return openedFromMenu;
}

export function takeSavedMenuScroll() {
  const y = savedMenuScrollY;
  savedMenuScrollY = null;
  return y;
}
