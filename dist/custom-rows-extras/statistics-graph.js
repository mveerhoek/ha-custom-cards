// Extra voor custom-rows-card: type "statistics_graph".
// Een rij onder een uitgeklapte regel met een icoon (links), een naam en rechts een knop
// "Toon" die een pop-up met een statistics-graph opent.
// Vereist custom-rows-card.js, custom-cards-shared.js en custom-cards-shared.css.
//
//   extras:
//     - type: statistics_graph
//       name: Verbruik                 # optioneel, standaard "Grafiek"
//       icon: mdi:chart-line           # optioneel, standaard mdi:chart-line
//       stat_types: [mean]             # optioneel, lijst of enkele waarde uit: mean, min, max,
//                                      # sum, state, change. Standaard: [mean]
//       entities:                      # verplicht: minstens één entiteit
//         - entity: sensor.verbruik
//           name: Rest verbruik        # optioneel
//           color: "#1f78b4"           # optioneel, standaard het kleurenpalet hieronder
//
// De grafiek zelf staat vast (lijn, 5 minuten, 1 dag; alleen de stat_types is instelbaar) en heeft
// geen eigen titel: de pop-up toont de naam van de rij. Het achtervoegsel met het statistiektype
// in de legenda (bijv. "(gemiddeld)") wordt verborgen.
(() => {
  const registry = (window.CustomRowsExtras ??= new Map());
  console.info("custom-rows-extra statistics_graph v5 (hui-card, in home-assistant)");

  // Standaardkleuren per entiteit (--graph-color-1 t/m 13)
  const CHART_COLORS = [
    "#000000", "#a6cee3", "#1f78b4", "#b2df8a", "#33a02c", "#fb9a99", "#e31a1c",
    "#fdbf6f", "#ff7f00", "#cab2d6", "#6a3d9a", "#ffff99", "#b15928"
  ];

  const STAT_TYPES = ["mean", "min", "max", "sum", "state", "change"];
  const DEFAULT_STAT_TYPES = ["mean"];

  const text = (value) => (typeof value === "string" && value.trim() ? value.trim() : undefined);

  registry.set("statistics_graph", {
    parse(extra, { params }) {
      const list = extra.entities;

      if (!Array.isArray(list) || !list.length || list.some((item) => !item || !text(item.entity))) {
        throw { key: "error.rows_extra_statistics", params };
      }

      // stat_types: lijst of één waarde; zonder opgave het gemiddelde (zoals voorheen)
      let statTypes = DEFAULT_STAT_TYPES;

      if (extra.stat_types !== undefined && extra.stat_types !== null) {
        const raw = Array.isArray(extra.stat_types) ? extra.stat_types : [extra.stat_types];
        const types = raw.map((type) => text(type)?.toLowerCase());

        if (!types.length || types.some((type) => !STAT_TYPES.includes(type))) {
          throw { key: "error.rows_extra_statistics", params };
        }

        statTypes = [...new Set(types)];
      }

      return {
        name: text(extra.name),
        statTypes,
        icon: text(extra.icon) || "mdi:chart-line",
        entities: list.map((item, index) => ({
          entity: text(item.entity),
          name: text(item.name),
          color: text(item.color) || CHART_COLORS[index % CHART_COLORS.length]
        }))
      };
    },

    build(card, extra) {
      const name = extra.name || card._t("rows.chart_default_name");
      let chart = null; // openstaande pop-up: { host, onKey, trigger, element }

      const closeChart = (restoreFocus = true) => {
        if (!chart) return;

        const closing = chart;
        chart = null;
        document.removeEventListener("keydown", closing.onKey, true);
        closing.stopWatching?.();
        closing.host.remove();

        if (restoreFocus) closing.trigger?.focus?.();
      };

      // De legenda van Home Assistant zet het statistiektype achter de naam, bijv. "Naam (gemiddeld)".
      // Dat is niet instelbaar, dus het wordt na het renderen uit de legendatekst gehaald.
      // De legenda staat in geneste shadow roots en Lit vervangt de tekst bij elke update,
      // daarom een MutationObserver per gevonden shadow root.
      const suffixRegex = () => {
        const labels = extra.statTypes
          .map((type) => card._hass?.localize?.(`ui.components.statistics_charts.statistic_types.${type}`))
          .filter(Boolean)
          .concat(extra.statTypes)
          .map((label) => label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

        return new RegExp(`\\s*\\((?:${[...new Set(labels)].join("|")})\\)\\s*$`, "i");
      };

      const watchLegend = (rootNode) => {
        const regex = suffixRegex();
        const seen = new WeakSet();
        const observers = [];

        const clean = (node) => {
          const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);

          for (let current = walker.currentNode; current; current = walker.nextNode()) {
            if (current.nodeType === Node.TEXT_NODE) {
              if (regex.test(current.nodeValue)) current.nodeValue = current.nodeValue.replace(regex, "");
              continue;
            }

            // Ook de title-tooltip van een legenda-item
            const title = current.getAttribute?.("title");
            if (title && regex.test(title)) current.setAttribute("title", title.replace(regex, ""));

            if (current.shadowRoot) attach(current.shadowRoot);
          }
        };

        const attach = (shadow) => {
          if (seen.has(shadow)) return;
          seen.add(shadow);

          const observer = new MutationObserver(() => clean(shadow));
          observer.observe(shadow, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["title"] });
          observers.push(observer);
          clean(shadow);
        };

        // De eigen DOM van het element (hui-card) en alles eronder
        const start = (node) => {
          const observer = new MutationObserver(() => clean(node));
          observer.observe(node, { childList: true, subtree: true });
          observers.push(observer);
          clean(node);
        };

        start(rootNode);
        return () => observers.forEach((observer) => observer.disconnect());
      };

      const openChart = async (trigger) => {
        closeChart(false);

        const host = document.createElement("div");
        const root = host.attachShadow({ mode: "open" });

        // Dezelfde stylesheet als de kaart zelf (css_url of de standaardlocatie)
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = card._config?.css_url || card.shadowRoot?.querySelector("link[rel='stylesheet']")?.href || "";

        const backdrop = document.createElement("div");
        backdrop.className = "cc-modal-backdrop";

        const dialog = document.createElement("div");
        dialog.className = "cc-modal cc-modal-chart";
        dialog.setAttribute("role", "dialog");
        dialog.setAttribute("aria-modal", "true");
        dialog.setAttribute("aria-label", name);

        const header = document.createElement("div");
        header.className = "cc-modal-header";

        const title = document.createElement("div");
        title.className = "cc-modal-title";
        title.textContent = name;

        const closeBtn = card._roundButton("cc-modal-close", "mdi:close", () => closeChart());
        closeBtn.title = card._t("modal.close");
        closeBtn.setAttribute("aria-label", card._t("modal.close"));

        // Kleuren: de statistics-graph leest --graph-color-N van zijn omgeving
        const body = document.createElement("div");
        body.className = "cc-chart";
        extra.entities.forEach(({ color }, index) => body.style.setProperty(`--graph-color-${index + 1}`, color));

        header.append(title, closeBtn);
        dialog.append(header, body);
        backdrop.append(dialog);
        root.append(link, backdrop);

        // Verborgen tot de stylesheet geladen is
        backdrop.style.visibility = "hidden";
        const reveal = () => {
          if (chart?.host !== host) return;
          backdrop.style.visibility = "";
          closeBtn.focus();
        };
        link.addEventListener("load", reveal);
        link.addEventListener("error", () => {
          console.error(`custom-rows-extra-statistics-graph: stylesheet not found: ${link.href}`);
          reveal();
        });

        backdrop.addEventListener("click", (event) => {
          if (event.target === backdrop) closeChart();
        });

        // Escape sluit; Tab blijft binnen de pop-up
        const onKey = (event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            closeChart();
          } else if (event.key === "Tab") {
            const items = [...root.querySelectorAll("button, [tabindex='0']")];
            if (!items.length) return;

            event.preventDefault();
            const index = items.indexOf(root.activeElement);
            const last = items.length - 1;
            const next = event.shiftKey
              ? (index <= 0 ? last : index - 1)
              : (index === -1 || index === last ? 0 : index + 1);
            items[next].focus();
          }
        };
        document.addEventListener("keydown", onKey, true);

        const current = { host, onKey, trigger, element: null, stopWatching: watchLegend(body) };
        chart = current;
        // De pop-up moet binnen de Home Assistant-app staan, niet los op document.body: de grafiek
        // haalt zijn gegevens via context-verzoeken op, en die komen alleen aan bij elementen
        // binnen <home-assistant> (zoals de eigen dialogen van Home Assistant)
        (document.querySelector("home-assistant")?.shadowRoot || document.body).append(host);

        // De grafiek zelf (vaste instellingen)
        const config = {
          type: "statistics-graph",
          chart_type: "line",
          period: "5minute",
          days_to_show: 1,
          stat_types: extra.statTypes,
          entities: extra.entities.map(({ entity, name: entityName }) =>
            entityName ? { entity, name: entityName } : { entity })
        };

        // Zo maakt Home Assistant zelf de kaarten van een dashboard: via hui-card, dat de kaart
        // laadt, config en hass doorgeeft en hass bij elke wijziging opnieuw zet.
        try {
          await window.loadCardHelpers();
        } catch (err) {
          console.warn("statistics_graph: loadCardHelpers failed", err);
        }

        await Promise.race([
          customElements.whenDefined("hui-card"),
          new Promise((resolve) => setTimeout(resolve, 3000))
        ]);

        // Intussen gesloten of vervangen
        if (chart !== current) return;

        let element;

        if (customElements.get("hui-card")) {
          element = document.createElement("hui-card");
          element.hass = card._hass;
          element.config = config;
          current.element = element;
          body.append(element);
          element.load?.();
        } else {
          // Terugval: de kaart zelf, pas aangemaakt nadat de klasse gedefinieerd is
          const TAG = "hui-statistics-graph-card";

          try {
            (await window.loadCardHelpers()).createCardElement(config);
          } catch (err) {
            // alleen bedoeld om de kaart te laten laden
          }

          await Promise.race([
            customElements.whenDefined(TAG),
            new Promise((resolve) => setTimeout(resolve, 5000))
          ]);

          if (chart !== current) return;

          if (!customElements.get(TAG)) {
            body.textContent = "statistics-graph card not available";
            body.style.color = "var(--secondary-text-color)";
            return;
          }

          element = document.createElement(TAG);
          element.setConfig(config);
          current.element = element;
          body.append(element);
          element.hass = card._hass;
          element.requestUpdate?.();
        }
      };

      const el = document.createElement("div");
      el.className = "extra-view extra-statistics";

      const iconWrap = document.createElement("div");
      iconWrap.className = "power-icon";

      const icon = document.createElement("ha-icon");
      icon.icon = extra.icon;
      iconWrap.append(icon);

      const labels = document.createElement("div");
      labels.className = "extra-labels";

      const label = document.createElement("div");
      label.className = "entry-name";
      label.textContent = name;
      labels.append(label);

      const button = document.createElement("button");
      button.type = "button";
      button.className = "chart-btn";
      button.textContent = card._t("rows.chart_show");
      button.title = card._t("rows.chart_open", { name });
      button.setAttribute("aria-label", card._t("rows.chart_open", { name }));
      card._onActivate(button, () => openChart(button), { stopPropagation: true });

      el.append(iconWrap, labels, button);

      return {
        el,
        // Een open grafiek krijgt de nieuwste hass
        update: () => {
          if (chart?.element && card._hass) chart.element.hass = card._hass;
        },
        dispose: () => closeChart(false)
      };
    }
  });

  // Een kaart die al geladen is wacht mogelijk op dit type
  window.dispatchEvent(new Event("custom-rows-extras-changed"));
})();
