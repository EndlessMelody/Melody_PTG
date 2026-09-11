const mobile = matchMedia('(max-width: 1023px)');
const pricePicker = document.querySelector<HTMLElement>('[data-price-picker]');
const priceButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-price-mode]')];
const priceCards = [...document.querySelectorAll<HTMLElement>('.price-panel')];
let selectedMode = 'fes';

function updatePrices() {
  if (pricePicker) pricePicker.hidden = !mobile.matches;
  priceCards.forEach(
    (card) => (card.hidden = mobile.matches && card.id !== `shoot-${selectedMode}`),
  );
  priceButtons.forEach((button) =>
    button.setAttribute('aria-pressed', String(button.dataset.priceMode === selectedMode)),
  );
}
priceButtons.forEach((button) =>
  button.addEventListener('click', () => {
    selectedMode = button.dataset.priceMode ?? 'fes';
    updatePrices();
  }),
);
const selectLinkedPackage = () => {
  const card = priceCards.find((card) => `#${card.id}` === location.hash);
  if (!card) return;
  selectedMode = card.id.replace('shoot-', '');
  updatePrices();
  requestAnimationFrame(() => document.getElementById('fees')?.scrollIntoView({ block: 'start' }));
};
window.addEventListener('hashchange', selectLinkedPackage);
document.querySelectorAll<HTMLAnchorElement>('a[href^="#shoot-"]').forEach((link) =>
  link.addEventListener('click', () => {
    selectedMode = link.hash.replace('#shoot-', '');
    updatePrices();
    if (link.hash === location.hash) selectLinkedPackage();
  }),
);
mobile.addEventListener('change', () => {
  updatePrices();
  updateCompactDetails();
});
updatePrices();
selectLinkedPackage();

const topics = document.querySelector<HTMLElement>('[data-faq-topics]');
const topicButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-faq-topic]')];
const faqs = [...document.querySelectorAll<HTMLDetailsElement>('.faq-accordion details')];
function showTopic(id: string) {
  topicButtons.forEach((button) =>
    button.setAttribute('aria-pressed', String(button.dataset.faqTopic === id)),
  );
  faqs.forEach((faq) => (faq.hidden = faq.dataset.topic !== id));
}
if (topics) {
  topics.hidden = false;
  showTopic('prepare');
  topicButtons.forEach((button) =>
    button.addEventListener('click', () => showTopic(button.dataset.faqTopic ?? 'prepare')),
  );
}

const compact = matchMedia('(max-width: 700px)');
const compactDetails = [...document.querySelectorAll<HTMLDetailsElement>('[data-compact-details]')];
function updateCompactDetails() {
  compactDetails.forEach(
    (details) =>
      (details.open = !(details.classList.contains('essentials-details')
        ? mobile.matches
        : compact.matches)),
  );
}
compact.addEventListener('change', updateCompactDetails);
updateCompactDetails();
