// Small, fast motion: a typed prompt, count-up numbers, and quick reveals on scroll.
(function () {
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.documentElement.classList.add("js");

  // 1. Typed "whoami" prompt in the hero
  var typed = document.getElementById("typed");
  var out = document.getElementById("typed-out");
  if (typed && out) {
    var text = typed.getAttribute("data-text") || "";
    if (reduce) {
      typed.textContent = text;
      out.classList.add("show");
    } else {
      var i = 0;
      var tick = function () {
        typed.textContent = text.slice(0, ++i);
        if (i < text.length) setTimeout(tick, 70 + Math.random() * 60);
        else setTimeout(function () { out.classList.add("show"); }, 220);
      };
      setTimeout(tick, 350);
    }
  }

  // 2. Count-up for the hero numbers
  function countUp(el) {
    var end = parseFloat(el.getAttribute("data-count"));
    var pre = el.getAttribute("data-prefix") || "";
    var suf = el.getAttribute("data-suffix") || "";
    if (reduce || isNaN(end)) return;
    var start = performance.now(), dur = 700;
    function frame(now) {
      var t = Math.min(1, (now - start) / dur);
      var eased = 1 - Math.pow(1 - t, 3);
      el.textContent = pre + Math.round(end * eased) + suf;
      if (t < 1) requestAnimationFrame(frame);
    }
    el.textContent = pre + "0" + suf;
    requestAnimationFrame(frame);
  }

  // 3. Reveal on scroll (elements, code lines, highlighter marks)
  var targets = document.querySelectorAll(".reveal, .code, mark");
  if (reduce || !("IntersectionObserver" in window)) {
    targets.forEach(function (el) { el.classList.add("in"); });
    return;
  }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      e.target.classList.add("in");
      var n = e.target.querySelector && e.target.querySelector("[data-count]");
      if (n) countUp(n);
      io.unobserve(e.target);
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
  targets.forEach(function (el) { io.observe(el); });
})();

// Videos recorded in the browser don't store their length, so the scrubber can't seek.
// Jump to the end once to make the browser work the length out, then come back.
(function () {
  document.querySelectorAll("video").forEach(function (v) {
    v.addEventListener("loadedmetadata", function () {
      if (v.duration !== Infinity) return;
      var t = v.currentTime;
      v.addEventListener("durationchange", function back() {
        if (v.duration === Infinity) return;
        v.removeEventListener("durationchange", back);
        v.currentTime = t;
      });
      v.currentTime = 1e101;
    });
  });
})();
