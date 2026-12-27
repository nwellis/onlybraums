// Fades each [data-animate-in] element in and out as it enters and leaves the screen.
const observer = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    target.classList.toggle("animate-in-end", isIntersecting);
    target.classList.toggle("animate-in-start", !isIntersecting);
  }
});

document
  .querySelectorAll("[data-animate-in]")
  .forEach((element) => observer.observe(element));
