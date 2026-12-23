(() => {
  let closeActive;
  window.__agyThemeSelect = function (select, label) {
    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "agy-themed-select";
    const menu = document.createElement("div");
    menu.className = "agy-themed-menu";
    menu.setAttribute("popover", "manual");
    menu.hidden = true;
    const refresh = () => {
      trigger.textContent = select.options[select.selectedIndex]?.textContent || label;
      trigger.setAttribute("aria-label", label + ": " + trigger.textContent);
      trigger.disabled = select.disabled;
    };
    const close = () => {
      if (menu.hidden) return;
      menu.hidePopover?.();
      menu.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", close);
      if (closeActive === close) closeActive = undefined;
    };
    const outside = event => {
      if (!trigger.contains(event.target) && !menu.contains(event.target)) close();
    };
    const onScroll = event => {
      if (!menu.contains(event.target)) close();
    };
    function choose(option) {
      close();
      select.value = option.value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
      if (trigger.isConnected) trigger.focus();
    }
    trigger.addEventListener("click", () => {
      if (!menu.hidden) { close(); return; }
      closeActive?.();
      const options = Array.from(select.options).filter(option => !option.disabled);
      if (options.length === 1) { choose(options[0]); return; }
      if (!options.length) return;
      menu.replaceChildren(...options.map(option => {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = option.textContent;
        button.setAttribute("aria-pressed", String(option.selected));
        button.addEventListener("click", () => choose(option));
        return button;
      }));
      const dialog = trigger.closest("dialog[open]");
      (dialog || document.body).appendChild(menu);
      const rect = trigger.getBoundingClientRect();
      const viewport = window.visualViewport;
      const limit = (viewport?.offsetTop || 0) + (viewport?.height || window.innerHeight);
      const below = limit - rect.bottom - 8;
      const above = rect.top - (viewport?.offsetTop || 0) - 8;
      const upwards = below < Math.min(230, options.length * 42) && above > below;
      const viewWidth = viewport?.width || window.innerWidth;
      const viewLeft = viewport?.offsetLeft || 0;
      const menuWidth = Math.min(rect.width, Math.max(0, viewWidth - 16));
      const menuLeft = Math.min(Math.max(rect.left, viewLeft + 8), viewLeft + viewWidth - menuWidth - 8);
      menu.style.left = menuLeft + "px";
      menu.style.width = menuWidth + "px";
      menu.style.top = upwards ? rect.top - 4 + "px" : rect.bottom + 4 + "px";
      menu.style.transform = upwards ? "translateY(-100%)" : "none";
      menu.style.maxHeight = Math.max(40, upwards ? above : below) + "px";
      menu.hidden = false;
      menu.showPopover?.();
      closeActive = close;
      trigger.setAttribute("aria-expanded", "true");
      document.addEventListener("pointerdown", outside, true);
      document.addEventListener("scroll", onScroll, true);
      window.addEventListener("resize", close);
      (menu.querySelector('[aria-pressed="true"]') || menu.firstElementChild)?.focus();
    });
    menu.addEventListener("keydown", event => {
      const buttons = Array.from(menu.children);
      const index = buttons.indexOf(document.activeElement);
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close();
        trigger.focus();
      } else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
        event.preventDefault();
        const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 :
          (index + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length;
        buttons[next]?.focus();
      }
    });
    select.hidden = true;
    // Keep the popup outside the translucent settings sheet. A nested popover
    // inherits its composited layer and lets the next field label bleed through.
    select.after(trigger);
    document.body.appendChild(menu);
    const owner = new MutationObserver(() => {
      if (!trigger.isConnected) {
        close();
        menu.remove();
        owner.disconnect();
      }
    });
    owner.observe(document.body, {childList: true, subtree: true});
    trigger.setAttribute("aria-expanded", "false");
    select.addEventListener("change", refresh);
    new MutationObserver(refresh).observe(select, {attributeFilter: ["disabled"]});
    refresh();
  };
})();
