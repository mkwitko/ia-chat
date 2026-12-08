// Demo conversations: the server renders the whole transcript; this script only replays it as if
// it were live (typing indicator, delays by text length), starting when the phone is in view.
// With reduced motion the full transcript stays as rendered. Tabs show one conversation at a time.
const ROOT = '[data-demo]';
const MESSAGE = '.demo-msg';
const THREAD = '.demo-thread';
const TYPING_CLASS = 'demo-typing';
const ASSISTANT_CLASS = 'assistant';
const READY_ATTR = 'ready';
const REPLAY = '[data-demo-replay]';
const SKIP = '[data-demo-skip]';
const TABS = '[data-demo-tabs]';
const PANEL = '[data-demo-panel]';
const TAB_LINK = 'a[data-demo-tab]';
const CURRENT = 'aria-current';
const TYPING_LABEL = 'digitando…';
const STATUS = '[data-demo-status]';
const ONLINE_LABEL = 'online';
const DOT_COUNT = 3;
const IN_VIEW = 0.4;
const OPENING_PAUSE_MS = 500;
const GAP_MS = 700;
const MIN_MS = 500;
const MAX_MS = 3200;
const MS_PER_CHAR = 14;

const delayFor = (text: string) => Math.min(MAX_MS, MIN_MS + text.length * MS_PER_CHAR);
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function scrollToEnd(thread: HTMLElement) {
  thread.scrollTo({ top: thread.scrollHeight, behavior: 'smooth' });
}

function makeTyping(): HTMLLIElement {
  const item = document.createElement('li');
  item.className = TYPING_CLASS;
  item.innerHTML = `<span class="sr-only">${TYPING_LABEL}</span>${'<i aria-hidden="true"></i>'.repeat(DOT_COUNT)}`;
  return item;
}

class Player {
  private run = 0;
  private readonly messages: HTMLElement[];
  private readonly thread: HTMLElement;

  constructor(private readonly root: HTMLElement) {
    this.messages = [...root.querySelectorAll<HTMLElement>(MESSAGE)];
    this.thread = root.querySelector<HTMLElement>(THREAD) ?? root;
  }

  private setStatus(label: string) {
    const status = this.root.querySelector(STATUS);
    if (status) status.textContent = label;
  }

  private clearTyping() {
    this.root.querySelector(`.${TYPING_CLASS}`)?.remove();
    this.setStatus(ONLINE_LABEL);
  }

  skip() {
    this.run += 1;
    this.clearTyping();
    for (const message of this.messages) message.hidden = false;
    scrollToEnd(this.thread);
  }

  async play() {
    this.run += 1;
    const mine = this.run;
    this.clearTyping();
    this.thread.scrollTop = 0;
    for (const message of this.messages) message.hidden = true;
    await sleep(OPENING_PAUSE_MS);
    for (const message of this.messages) {
      if (mine !== this.run) return;
      await this.reveal(message, mine);
    }
  }

  private async reveal(message: HTMLElement, mine: number) {
    const typing = makeTyping();
    if (message.classList.contains(ASSISTANT_CLASS)) {
      message.before(typing);
      this.setStatus(TYPING_LABEL);
      scrollToEnd(this.thread);
    }
    await sleep(delayFor(message.textContent));
    typing.remove();
    this.setStatus(ONLINE_LABEL);
    if (mine !== this.run) return;
    message.hidden = false;
    scrollToEnd(this.thread);
    await sleep(GAP_MS);
  }
}

function wire(root: HTMLElement) {
  const player = new Player(root);
  root.dataset[READY_ATTR] = '';
  root.querySelector(REPLAY)?.addEventListener('click', () => void player.play());
  root.querySelector(SKIP)?.addEventListener('click', () => {
    player.skip();
  });
  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      void player.play();
    },
    { threshold: IN_VIEW },
  );
  observer.observe(root);
}

function showPanel(panels: HTMLElement[], links: HTMLAnchorElement[], slug: string) {
  for (const panel of panels) panel.hidden = panel.id !== slug;
  for (const link of links) {
    if (link.hash === `#${slug}`) link.setAttribute(CURRENT, 'true');
    else link.removeAttribute(CURRENT);
  }
}

function initTabs(nav: HTMLElement) {
  const panels = [...document.querySelectorAll<HTMLElement>(PANEL)];
  const links = [...nav.querySelectorAll<HTMLAnchorElement>(TAB_LINK)];
  const fromHash = panels.find((panel) => `#${panel.id}` === location.hash);
  showPanel(panels, links, (fromHash ?? panels[0])?.id ?? '');
  for (const link of links) {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      const slug = link.hash.slice(1);
      showPanel(panels, links, slug);
      // On a phone the list sits above the thread: bring the thread into view.
      document.getElementById(slug)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }
}

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const tabs = document.querySelector<HTMLElement>(TABS);
if (tabs) initTabs(tabs);
if (!reduceMotion) {
  for (const root of document.querySelectorAll<HTMLElement>(ROOT)) wire(root);
}
