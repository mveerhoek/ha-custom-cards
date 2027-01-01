// Vereist custom-cards-shared.js (helpers) en custom-cards-shared.css (opmaak).
(() => {
  const start = () => {
    const { CardBase, registerCard } = window.CustomCardsShared;

    const COLUMNS = ["name", "ip", "cpu", "ram", "used", "total"];
    const UNITS = ["B", "KB", "MB", "GB", "TB", "PB"];

    class CustomSystemsCard extends CardBase {
      setConfig(config) {
        this._configError = null;
        const items = config.items || [];
        if (!Array.isArray(items)) return this._invalidConfig("error.systems_items");

        const bad = items.findIndex((item) => !item?.name);
        if (bad >= 0) return this._invalidConfig("error.systems_name", { index: bad + 1 });

        this._config = { css_url: config.css_url, name: config.name, items };
        this._build();
      }

      _build() {
        if (!this._ensureShadow()) return;

        const card = document.createElement("ha-card");

        if (this._config.name) {
          const header = document.createElement("div");
          header.className = "header systems-header";
          const icon = document.createElement("ha-icon");
          icon.className = "card-icon";
          icon.icon = "mdi:server-network";
          const title = document.createElement("div");
          title.className = "card-title";
          title.textContent = this._config.name;
          header.append(icon, title);
          card.append(header);
        }

        // Eén grid voor alle regels: daardoor is elke kolom overal even breed
        const grid = document.createElement("div");
        grid.className = "systems-grid";

        const cell = (className, text = "") => {
          const el = document.createElement("div");
          el.className = className;
          el.textContent = text;
          grid.append(el);
          return el;
        };

        this._rows = [];

        if (!this._config.items.length) {
          cell("empty systems-empty", this._t("systems.no_items"));
        } else {
          cell("systems-head");
          COLUMNS.forEach((key) => {
            const label = key === "cpu" || key === "ram" ? `label.${key}` : `systems.header.${key}`;
            cell(`systems-head systems-${key}`, this._t(label));
          });

          this._config.items.forEach((item) => {
            const row = { item };

            const status = cell("systems-status");
            row.dot = document.createElement("span");
            status.append(row.dot);
            this._makeClickable(status, item.device_tracker);
            row.status = status;

            const entities = {
              name: item.device_tracker,
              ip: item.device_tracker,
              cpu: item.cpu,
              ram: item.memory,
              used: item.storage_used,
              total: item.storage_total || item.storage_free
            };

            COLUMNS.forEach((key) => {
              row[key] = cell(`systems-value systems-${key}`);
              // De naam is niet klikbaar; het bolletje en het IP openen de tracker
              if (key !== "name") this._makeClickable(row[key], entities[key]);
            });

            row.name.textContent = item.name;
            row.name.title = item.name;
            this._rows.push(row);
          });
        }

        card.append(grid);
        this._setContent(card);
        this._update();
      }

      _trackerStatus(entityId) {
        const value = this._getValue(entityId)?.toLowerCase();

        if (["home", "on", "connected"].includes(value)) return ["success", "status.online"];
        if (["not_home", "off", "disconnected"].includes(value)) return ["error", "status.offline"];
        return ["warning", "status.unknown"];
      }

      // Laatste twee delen van het IP-adres uit het attribuut ip van de tracker
      _shortIp(entityId) {
        const ip = this._getState(entityId)?.attributes?.ip;
        if (!ip) return "—";
        return String(ip).split(".").slice(-2).join(".");
      }

      _percent(entityId, decimals) {
        const value = this._getNumber(entityId);
        return value === null ? "—" : `${value.toFixed(decimals)}%`;
      }

      // Waarde omgerekend naar targetUnit (bijv. vrij in GB, gebruikt in TB)
      _convert(entityId, targetUnit) {
        const value = this._getNumber(entityId);
        if (value === null) return null;

        const parse = (unit) => {
          const match = /^([KMGTP]?)(i?)B$/i.exec(unit || "");
          if (!match) return null;
          const index = UNITS.indexOf(`${match[1].toUpperCase()}B`);
          return (match[2] ? 1024 : 1000) ** index;
        };

        const from = parse(this._getUnit(entityId, targetUnit));
        const to = parse(targetUnit);
        return from && to ? (value * from) / to : value;
      }

      _storage(value, unit) {
        if (value === null) return "—";
        return `${value.toFixed(unit.toUpperCase().startsWith("T") ? 2 : 1)} ${unit}`;
      }

      _update() {
        if (!this._hass || !this._rows) return;

        this._rows.forEach((row) => {
          const { item } = row;
          const [type, key] = this._trackerStatus(item.device_tracker);
          const label = this._t(key);

          row.dot.className = `systems-dot status-${type}`;
          row.status.title = label;
          row.status.setAttribute("aria-label", `${item.name}: ${label}`);

          row.ip.textContent = this._shortIp(item.device_tracker);
          row.cpu.textContent = this._percent(item.cpu, 1);
          row.ram.textContent = this._percent(item.memory, 0);

          const usedUnit = this._getUnit(item.storage_used, "GB");
          const used = this._getNumber(item.storage_used);
          row.used.textContent = this._storage(used, usedUnit);

          if (item.storage_total) {
            row.total.textContent = this._storage(
              this._getNumber(item.storage_total),
              this._getUnit(item.storage_total, usedUnit)
            );
          } else {
            const free = this._convert(item.storage_free, usedUnit);
            const total = used === null || free === null ? null : used + free;
            row.total.textContent = this._storage(total, usedUnit);
          }
        });
      }

      getCardSize() {
        return 1 + Math.ceil((this._config?.items.length || 1) / 2);
      }
    }

    registerCard("custom-systems-card", CustomSystemsCard, {
      id: "systems",
      name: "Systems Card",
      description: "List of systems with status, IP, CPU, RAM and storage.",
      editor: {
        schema: [
          { name: "name", selector: { text: {} } },
          { name: "items", selector: { object: {} } },
          { name: "css_url", selector: { text: {} } }
        ]
      },
      stubConfig: { name: "Systems", items: [] }
    });
  };

  // Wacht tot custom-cards-shared.js geladen is (de volgorde van laden maakt niet uit)
  if (customElements.get("custom-cards-shared")) {
    start();
  } else {
    customElements.whenDefined("custom-cards-shared").then(start);

    setTimeout(() => {
      if (!customElements.get("custom-cards-shared")) {
        console.error("custom-systems-card: custom-cards-shared.js is not loaded. Add that file as a resource.");
      }
    }, 5000);
  }
})();
