// Vereist custom-cards-shared.js (helpers) en custom-cards-shared.css (opmaak).
(() => {
  const start = () => {
    const { CardBase, registerCard } = window.CustomCardsShared;

    // Zonder reactie verdwijnt de bevestiging na dit aantal milliseconden (zoals in dockhand-card)
    const CONFIRM_TIMEOUT = 5000;

    // Script dat bij een actie hoort (voor de "bezig"-weergave); null als dat er niet is
    const scriptOfAction = (action) => {
      const service = action.perform_action || action.service || "";
      const [domain, name] = service.split(".");

      // Direct aanroepen: perform_action: script.naam
      if (domain === "script" && !["turn_on", "turn_off", "toggle", "reload"].includes(name)) return service;

      // Via script.turn_on met een target of data.entity_id
      const id = action.target?.entity_id ?? (action.data || action.service_data)?.entity_id;
      const first = Array.isArray(id) ? id[0] : id;

      return String(first || "").startsWith("script.") ? first : null;
    };

    class CustomUpdatesCard extends CardBase {
      setConfig(config) {
        this._configError = null;
        const entities = config.entities || [];

        if (!Array.isArray(entities)) return this._invalidConfig("error.updates_list");

        // Naam, templatesensor en actie zijn per entiteit verplicht
        const invalid = entities.findIndex((item) => !item?.name || !item.updates || !item.update_action);
        if (invalid >= 0) return this._invalidConfig("error.updates_entity", { number: invalid + 1 });

        this._config = {
          css_url: config.css_url, // optioneel: pad naar de gedeelde stylesheet
          title: config.title,
          icon: config.icon || "mdi:package-up",
          entities
        };

        this._build();
      }

      _build() {
        if (!this._ensureShadow()) return;

        const card = document.createElement("ha-card");

        const header = document.createElement("div");
        header.className = "header";

        const icon = document.createElement("ha-icon");
        icon.className = "card-icon";
        icon.icon = this._config.icon;

        const info = document.createElement("div");
        info.className = "card-info";

        const title = document.createElement("div");
        title.className = "card-title";
        title.textContent = this._config.title || this._t("updates.default_title");

        const summary = document.createElement("div");
        summary.className = "card-summary";
        summary.textContent = this._t("updates.entity_count", { count: this._config.entities.length });

        info.append(title, summary);
        header.append(icon, info);

        const list = document.createElement("div");
        list.className = "updates-list";

        card.append(header, list);
        this._setContent(card);

        this._list = list;
        this._buildRows();
        this._update();
      }

      _buildRows() {
        this._disposeConfirms();
        this._rows = [];

        if (!this._config.entities.length) {
          const empty = document.createElement("div");
          empty.className = "empty";
          empty.textContent = this._t("updates.no_entities");
          this._list.append(empty);
          return;
        }

        this._rows = this._config.entities.map((item) => {
          const name = document.createElement("div");
          name.className = "device-name";
          name.textContent = item.name;
          name.title = item.name;

          // Aantal updates; klikken opent de geschiedenis van de sensor
          const count = document.createElement("span");
          count.className = "device-value col-end";
          this._makeClickable(count, item.updates);

          // De cel blijft bestaan zonder knop, zodat de aantallen uitgelijnd blijven
          const actions = document.createElement("div");
          actions.className = "container-actions";

          const button = document.createElement("button");
          button.type = "button";
          button.className = "container-update";
          button.hidden = true;

          const buttonIcon = document.createElement("ha-icon");
          buttonIcon.icon = "mdi:package-up";
          button.append(buttonIcon);
          actions.append(button);

          const confirm = this._rowConfirm({
            cells: [name, count, actions],
            textClass: "update-confirm-text",
            noClass: "update-confirm-no",
            yesClass: "update-confirm-yes",
            timeout: CONFIRM_TIMEOUT,
            onConfirm: () => this._runAction({ ...item.update_action, confirmation: false })
          });

          button.addEventListener("click", () => {
            const question = this._actionConfirmation(
              item.update_action,
              this._t("updates.confirm", { name: item.name })
            );

            if (question) confirm.show(question.text);
            else this._runAction(item.update_action);
          });

          this._list.append(name, count, actions, ...confirm.cells);

          return { count, button, confirm, script: scriptOfAction(item.update_action), config: item };
        });
      }

      _observedEntityIds() {
        const ids = super._observedEntityIds();

        for (const row of this._rows || []) {
          if (row.script) ids.add(row.script);
        }

        return ids;
      }

      _update() {
        if (!this._hass || !this._rows) return;

        for (const row of this._rows) {
          const value = this._getNumber(row.config.updates);
          const available = value !== null && value > 0;
          // Een script staat op "on" zolang het draait
          const busy = row.script ? this._getValue(row.script) === "on" : false;

          row.count.textContent = value === null ? "—" : String(value);

          // Is er intussen niets meer te doen of loopt het script al, dan vervalt de vraag
          if (row.confirm.isShown() && (!available || busy)) row.confirm.hide();

          row.button.hidden = !available && !busy;
          row.button.disabled = busy;
          row.button.classList.toggle("updating", busy);

          const label = this._t(busy ? "updates.running" : "updates.update", { name: row.config.name });
          row.button.title = label;
          row.button.setAttribute("aria-label", label);
        }
      }

      _disposeConfirms() {
        (this._rows || []).forEach((row) => row.confirm.dispose());
      }

      disconnectedCallback() {
        super.disconnectedCallback();
        this._disposeConfirms();
      }

      getCardSize() {
        return 2 + Math.ceil((this._config?.entities.length || 0) * 0.7);
      }
    }

    registerCard("custom-updates-card", CustomUpdatesCard, {
      id: "updates",
      name: "Custom Updates Card",
      description: "Available updates per entity, with a button to run them.",
      editor: {
        schema: [
          { name: "title", selector: { text: {} } },
          { name: "icon", selector: { icon: {} } },
          { name: "entities", selector: { object: {} } },
          { name: "css_url", selector: { text: {} } }
        ]
      },
      stubConfig: {}
    });
  };

  // Wacht tot custom-cards-shared.js geladen is (de volgorde van laden maakt niet uit)
  if (customElements.get("custom-cards-shared")) {
    start();
  } else {
    customElements.whenDefined("custom-cards-shared").then(start);

    setTimeout(() => {
      if (!customElements.get("custom-cards-shared")) {
        console.error("custom-updates-card: custom-cards-shared.js is not loaded. Add that file as a resource.");
      }
    }, 5000);
  }
})();
