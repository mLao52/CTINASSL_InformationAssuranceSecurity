const guide = document.getElementById('guide');
const helpBtn = document.getElementById('help-btn');
const closeBtn = document.getElementById('guide-close');

helpBtn.addEventListener('click', () => guide.showModal());
closeBtn.addEventListener('click', () => guide.close());

// Clicking the dimmed area outside the panel closes it.
guide.addEventListener('click', (event) => {
  if (event.target === guide) guide.close();
});