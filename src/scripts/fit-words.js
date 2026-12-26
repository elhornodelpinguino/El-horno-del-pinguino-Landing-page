/* Width is fitted in CSS. Height is raised like dough to fill the space above the baseline. */
export function fitWords() {
  document.querySelectorAll('.word').forEach((w) => {
    w.style.fontSize = '';
    const fs = parseFloat(getComputedStyle(w).fontSize), desk = innerWidth >= 900, tu = document.querySelector('.tu');
    const top = w.matches('.w0') ? tu.offsetTop + tu.offsetHeight + (desk ? 16 : 5) : (desk ? 100 : 82);
    const room = w.offsetHeight - top, sy = room / (fs * w.dataset.top);
    if (sy < .78) w.style.fontSize = room / (.78 * w.dataset.top) + 'px'; // never flatter than this: a smaller word instead
    w.style.setProperty('--sy', Math.min(2.3, Math.max(.78, sy)).toFixed(3));
  });
}
