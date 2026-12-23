/* Leostryx fix16 п.1 — colour picker tagging (drop-in, no shared-file edits).
 *
 * ROOT CAUSE (fix14/fix15 picker never worked on the phone):
 * generated/main.js KPe renders the picker as
 *   H.createElement(GS, {"data-agy-color-picker":"1", className:"z-50 ..."},
 *                   H.createElement(FPe, {color, onChange, onChangeEnd}))
 * but GS (the app's Popover.Content wrapper) destructures ONLY
 *   {children,className,placement,offset,alignOffset,style,scrollable,
 *    matchTriggerWidth,arrowNavigable,anchor,collisionAvoidance,
 *    initialFocus,finalFocus,onMouseDown,id,role,"aria-label","data-testid"}
 * and forwards only id/role/aria-label/data-testid/onMouseDown to the
 * Base UI popup (vub, [data-popover-popup]). There is no ...rest, so
 * data-agy-color-picker is silently DROPPED and never reaches the DOM.
 * Consequences:
 *   - agy_ru.js fitColorPicker(): querySelector("[data-agy-color-picker]")
 *     is always null -> returns false, the f14 rAF loop stops, the popup
 *     keeps native Base UI placement (bottom-end anchored to the swatch,
 *     i.e. below the tapped row — exactly the fix16 video).
 *   - Every [data-agy-color-picker] rule in agy_2412_adapt.css never
 *     matches, and the §17a "clear nested containers" rule
 *     ([data-popover-popup]:not(...:has([data-agy-color-picker])) div
 *     {background:transparent !important}) DOES match, washing out the
 *     SV area, both gradients, the hue strip and the thumbs (their
 *     inline backgrounds lose to !important). Only the glass popup
 *     surface (§2, whose :not(:has(...)) exclusion also fails) remains:
 *     the empty grey semi-transparent square.
 *   - fitPopups() guard also misses, so it pins width:max-content /
 *     max-width:240px inline on the popup.
 *
 * The markers that DO reach the DOM are on real divs inside FPe:
 *   [data-agy-cp-sv]  (SV area, inline backgroundColor = pure hue)
 *   [data-agy-cp-hue] (hue strip, inline rainbow gradient)
 * So: find the popup through [data-agy-cp-sv], stamp
 * data-agy-color-picker on it (MutationObserver microtask — before
 * first paint), and kick agy_ru.js's f14 loop via a resize event
 * (its domBus mutation check runs before this observer and would
 * otherwise miss the tag in the same batch). Geometry and content
 * forcing stay in fitColorPicker()/adapt.css, unchanged.
 *
 * Load AFTER agy_ru.js (any later position works). Safe to keep even
 * if agy_ru.js is later patched to detect [data-agy-cp-sv] itself:
 * tagging is idempotent and the resize kick fires once per popup.
 */
(function () {
  "use strict";
  if (window.__agyFix16Picker) return;
  window.__agyFix16Picker = true;

  function tagPickers() {
    var svs = document.querySelectorAll("[data-agy-cp-sv]");
    for (var i = 0; i < svs.length; i++) {
      var popup = svs[i].closest && svs[i].closest("[data-popover-popup]");
      if (!popup || popup.hasAttribute("data-agy-color-picker")) continue;
      popup.setAttribute("data-agy-color-picker", "1");
      /* Same flag fitColorPicker() sets; lets the fix14 CSS surface
         rules apply on the very first paint, before the rAF fit. */
      popup.dataset.agyFix14Color = "1";
      /* Kick agy_ru.js f14Kick (window resize, capture) so
         fitColorPicker() starts its rAF loop for this popup even
         though its own mutation check already ran untagged. */
      try { window.dispatchEvent(new Event("resize")); } catch (_) {}
    }
  }

  /* Popup is portalled in on open (keepMounted:false) and unmounted
     on close, so each open is a fresh element needing a fresh tag. */
  try {
    new MutationObserver(tagPickers).observe(document.documentElement, {
      childList: true,
      subtree: true
    });
  } catch (_) {}

  /* Belt and braces: if the popup node is ever reused instead of
     remounted, re-check on the tap that opens it. */
  document.addEventListener("pointerdown", function () {
    requestAnimationFrame(tagPickers);
  }, true);
  document.addEventListener("click", function () {
    requestAnimationFrame(tagPickers);
  }, true);

  tagPickers();
})();
