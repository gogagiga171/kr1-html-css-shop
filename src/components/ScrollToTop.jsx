import { useEffect, useState } from "react";

export function scrollToTop(event) {
  event.preventDefault();
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: reduced ? "instant" : "smooth" });
}

export default function ScrollToTop() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const bar = document.getElementById("topbar");
    const update = () => setVisible(window.scrollY > (bar?.offsetHeight ?? 0));
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    update();
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  return (
    <a
      className="to-top"
      href="#top"
      aria-label="Наверх"
      hidden={!visible}
      onClick={scrollToTop}
    >
      <span className="to-top__screw" aria-hidden="true" />
    </a>
  );
}
