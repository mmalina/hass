const PAUSE = 1;
const PREVIOUS_TRACK = 16;
const NEXT_TRACK = 32;
const PLAY = 16384;

class NowPlayingCard extends HTMLElement {
  #entity;
  #hass;

  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `
      <style>
        :host {
          display: block;
        }
        [hidden] {
          display: none !important;
        }
        ha-card {
          box-sizing: border-box;
          display: grid;
          grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
          align-items: center;
          gap: 12px;
          padding: 12px;
        }
        .info {
          display: grid;
          justify-items: center;
          gap: 12px;
          min-width: 0;
          text-align: center;
          overflow-wrap: anywhere;
        }
        .title, .artist {
          margin: 0;
        }
        .title {
          font-size: 1.08em;
          font-weight: 600;
        }
        .artist {
          color: var(--secondary-text-color);
          margin-top: 3px;
        }
        .controls {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 4px;
          width: 100%;
          max-width: 152px;
        }
        button {
          display: grid;
          place-items: center;
          border: 0;
          padding: 0;
          color: inherit;
          background: var(--divider-color);
          cursor: pointer;
        }
        button:focus-visible {
          outline: 2px solid var(--primary-color);
          outline-offset: 2px;
        }
        button:disabled {
          opacity: 0.4;
          cursor: default;
        }
        .controls button {
          min-height: 44px;
          border-radius: 12px;
        }
        .cover {
          position: relative;
          align-self: center;
          width: 100%;
          min-width: 0;
          aspect-ratio: 1;
          border-radius: 12px;
          overflow: hidden;
        }
        .cover img {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          object-fit: contain;
        }
      </style>
      <ha-card>
        <div class="info">
          <div>
            <p class="title"></p>
            <p class="artist"></p>
          </div>
          <div class="controls" role="group" aria-label="Playback controls">
            <button type="button" class="previous" aria-label="Previous track" title="Previous track" disabled>
              <ha-icon icon="mdi:skip-previous"></ha-icon>
            </button>
            <button type="button" class="play" aria-label="Play" title="Play" disabled>
              <ha-icon icon="mdi:play"></ha-icon>
            </button>
            <button type="button" class="next" aria-label="Next track" title="Next track" disabled>
              <ha-icon icon="mdi:skip-next"></ha-icon>
            </button>
          </div>
        </div>
        <button type="button" class="cover" aria-label="Open player details" title="Open player details">
          <ha-icon icon="mdi:music" aria-hidden="true"></ha-icon>
          <img alt="" hidden>
        </button>
      </ha-card>
    `;
    root.querySelector(".previous").onclick = () => this.#playback("media_previous_track");
    root.querySelector(".next").onclick = () => this.#playback("media_next_track");
    root.querySelector(".play").onclick = (event) => this.#playback(event.currentTarget.dataset.action);
    root.querySelector(".cover").onclick = () => this.dispatchEvent(new CustomEvent("hass-more-info", {
      detail: { entityId: this.#entity },
      bubbles: true,
      composed: true,
    }));
    const image = root.querySelector("img");
    image.onload = () => this.#showArtwork(true);
    image.onerror = () => this.#showArtwork(false);
  }

  setConfig(config) {
    if (!/^media_player\.[a-z0-9_]+$/.test(config.entity ?? "")) {
      throw new Error("Choose a media player entity for the now-playing card.");
    }
    this.#entity = config.entity;
    this.#update();
  }

  set hass(hass) {
    this.#hass = hass;
    this.#update();
  }

  getCardSize() {
    return 3;
  }

  #update() {
    if (!this.#hass || !this.#entity) return;

    const player = this.#hass.states?.[this.#entity];
    const state = player?.state ?? "unavailable";
    const attributes = player?.attributes ?? {};
    const online = this.#hass.connected && !["off", "unknown", "unavailable"].includes(state);
    const playing = state === "playing";
    const canSkip = online && (playing || state === "paused");
    const supported = attributes.supported_features ?? 0;
    const root = this.shadowRoot;

    const title = attributes.media_title;
    const artist = root.querySelector(".artist");
    root.querySelector(".title").textContent = title || (
      player ? this.#hass.formatEntityState(player) : "Player unavailable"
    );
    artist.textContent = attributes.media_artist ?? "";
    artist.hidden = !artist.textContent;

    const play = root.querySelector(".play");
    const playLabel = playing ? "Pause" : "Play";
    play.dataset.action = playing ? "media_pause" : "media_play";
    play.setAttribute("aria-label", playLabel);
    play.title = playLabel;
    play.querySelector("ha-icon").setAttribute("icon", playing ? "mdi:pause" : "mdi:play");
    play.disabled = !online || !(supported & (playing ? PAUSE : PLAY));
    root.querySelector(".previous").disabled = !canSkip || !(supported & PREVIOUS_TRACK);
    root.querySelector(".next").disabled = !canSkip || !(supported & NEXT_TRACK);
    root.querySelector(".cover").disabled = !player;

    const artwork = attributes.entity_picture_local || attributes.entity_picture;
    const image = root.querySelector("img");
    const url = artwork ? this.#hass.hassUrl(artwork) : null;
    if (image.getAttribute("src") !== url) {
      this.#showArtwork(false);
      if (url) image.setAttribute("src", url);
      else image.removeAttribute("src");
    }
  }

  #showArtwork(visible) {
    this.shadowRoot.querySelector("img").hidden = !visible;
    this.shadowRoot.querySelector(".cover ha-icon").hidden = visible;
  }

  #playback(action) {
    this.#hass.callService("media_player", action, undefined, { entity_id: this.#entity })
      .catch(() => {
        // Home Assistant displays the service error to the user.
      });
  }
}

customElements.define("now-playing-card", NowPlayingCard);
