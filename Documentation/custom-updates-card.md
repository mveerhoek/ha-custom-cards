# Custom Updates Card

Toont per entiteit het aantal beschikbare updates, met een knop om ze uit te voeren.

Vereist `custom-cards-shared.js`, `custom-cards-shared.css` en de vertaalbestanden. Voeg
`custom-updates-card.js` toe als resource (type JavaScript-module), of importeer het in `ha-custom-cards.js`.

## Configuratie

```yaml
type: custom:custom-updates-card
title: Updates
icon: mdi:package-up
entities:
  - name: Proxmox
    updates: sensor.proxmox_updates
    update_action:
      action: perform-action
      perform_action: script.update_proxmox
```

| Optie | Verplicht | Omschrijving |
|---|---|---|
| `title` | nee | Titel van de kaart (standaard "Updates") |
| `icon` | nee | Icoon van de kaart (standaard `mdi:package-up`) |
| `entities` | nee | Lijst met entiteiten |
| `entities[].name` | ja | Naam in de regel |
| `entities[].updates` | ja | Templatesensor met het aantal updates |
| `entities[].update_action` | ja | Actie die het update-script start |
| `css_url` | nee | Ander pad naar de gedeelde stylesheet |

## Gedrag

- De knop is alleen zichtbaar bij meer dan 0 updates.
- Na een klik verschijnt een bevestiging in de regel, die na 5 seconden verdwijnt. Met
  `confirmation: false` in de actie start deze direct; met `confirmation: { text: "..." }` wijzig je de vraag.
- Zolang het script draait, knippert de knop en is hij uitgeschakeld.
- Klikken op het aantal opent de geschiedenis van de sensor.
- Is de sensor niet beschikbaar of geen getal, dan staat er "—" en is er geen knop.
