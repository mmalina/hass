class FramedStackCard extends HTMLElement {
  #hass;
  #stacks = [];
  #loading;

  constructor() {
    super();
    this.attachShadow({ mode: "open" }).innerHTML = `
      <style>
        :host {
          display: block;
        }
        h2 {
          display: flex;
          align-items: center;
          gap: 8px;
          margin: 0;
          padding: 12px 16px 8px;
          font-size: var(--ha-font-size-l, 16px);
          font-weight: 600;
        }
        h2 ha-icon {
          --mdc-icon-size: 20px;
          color: var(--secondary-text-color);
        }
        h2 ha-icon[hidden] {
          display: none;
        }
        .cards {
          display: grid;
          gap: 8px;
          min-width: 0;
          padding: 0 8px 8px;
          --vertical-stack-card-gap: 8px;
        }
        .frameless {
          --ha-card-background: transparent;
          --ha-card-border-width: 0px;
          --ha-card-box-shadow: none;
          --ha-card-backdrop-filter: none;
          --vertical-stack-card-gap: 4px;
        }
        .error {
          margin: 8px 12px;
          color: var(--error-color);
        }
      </style>
      <ha-card role="group" aria-labelledby="title">
        <h2 id="title"><ha-icon aria-hidden="true" hidden></ha-icon><span></span></h2>
        <div class="cards"></div>
      </ha-card>
    `;
  }

  setConfig(config) {
    if (
      typeof config.title !== "string" || !config.title.trim() ||
      !Array.isArray(config.cards) || config.cards.length === 0
    ) {
      throw new Error("A framed stack needs a title and at least one card.");
    }
    this.shadowRoot.querySelector("h2 span").textContent = config.title;
    const icon = this.shadowRoot.querySelector("h2 ha-icon");
    icon.hidden = !config.icon;
    if (config.icon) icon.setAttribute("icon", config.icon);
    this.shadowRoot.querySelector(".cards").replaceChildren();
    this.#stacks = [];
    this.#loading = this.#createStacks(config.cards, config.keep_frames === true);
    void this.#showStacks(this.#loading);
  }

  set hass(hass) {
    this.#hass = hass;
    for (const { stack } of this.#stacks) stack.hass = hass;
  }

  async getCardSize() {
    try {
      const sections = await this.#loading;
      if (!sections) return 1;
      const sizes = await Promise.all(sections.map(({ stack }) => stack.getCardSize()));
      return 1 + sizes.reduce((total, size) => total + size, 0);
    } catch {
      return 1;
    }
  }

  async #createStacks(cards, keepFramesByDefault) {
    const sections = [];
    for (const { keep_frames = keepFramesByDefault, ...card } of cards) {
      const last = sections.at(-1);
      if (last?.keepFrames === keep_frames) last.cards.push(card);
      else sections.push({ keepFrames: keep_frames, cards: [card] });
    }
    const helpers = await window.loadCardHelpers();
    return Promise.all(sections.map(async ({ keepFrames, cards: children }) => {
      const config = { type: "vertical-stack", cards: children };
      let stack = helpers.createCardElement(config);
      if (stack.localName !== "hui-vertical-stack-card") {
        await customElements.whenDefined("hui-vertical-stack-card");
        stack = helpers.createCardElement(config);
      }
      return { stack, keepFrames };
    }));
  }

  async #showStacks(loading) {
    const container = this.shadowRoot.querySelector(".cards");
    try {
      const sections = await loading;
      if (this.#loading !== loading) return;
      const groups = sections.map(({ stack, keepFrames }) => {
        const group = document.createElement("div");
        if (!keepFrames) group.className = "frameless";
        stack.hass = this.#hass;
        group.append(stack);
        return group;
      });
      this.#stacks = sections;
      container.replaceChildren(...groups);
    } catch {
      if (this.#loading !== loading) return;
      const error = document.createElement("p");
      error.className = "error";
      error.textContent = "Could not load the cards in this group.";
      container.replaceChildren(error);
    }
  }
}

customElements.define("framed-stack-card", FramedStackCard);
