// Public site enhancements (no tracking). Mobile navigation toggle.
const toggle = document.querySelector("[data-nav-toggle]");
const nav = document.getElementById("primary-nav");
if (toggle && nav) {
  toggle.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    toggle.setAttribute("aria-expanded", String(open));
  });
}
