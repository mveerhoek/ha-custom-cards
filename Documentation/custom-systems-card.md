# Systems Card

[Back to the overview](../README.md)

A compact list of systems with aligned columns: status dot, name, last two parts of the IP address, CPU, RAM, used storage and total storage.

| Option | Required | Description |
| :--- | :--- | :--- |
| `name` | No | Card title |
| `items` | No | List of systems |
| `css_url` | No | Alternative path to the shared stylesheet |

Per item: `name` (required), `device_tracker` (status, and the IP from its `ip` attribute), `cpu`, `memory` (percentages), `storage_used`, and `storage_total` or `storage_free`.

``` yaml
type: custom:custom-systems-card
name: Systems
items:
  - name: NAS
    device_tracker: device_tracker.nas
    cpu: sensor.nas_cpu
    memory: sensor.nas_memory
    storage_used: sensor.nas_storage_used
    storage_total: sensor.nas_storage_total   # of storage_free
```
