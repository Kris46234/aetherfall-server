# Release 2.68.17 server verification

Stamina is reduced by 5% from release 2.68.15. The generated combat data comes from the matching browser build and is copied without manual changes. The normalized item level 990 gear has 770 Stamina on every class. Warrior's baseline normalized health is 3337.

- All nine classes were checked against the prior release. Stamina and base health contributions use the 0.95 adjustment, preserving the prior multipliers. All other generated stats, spells, builds, talents and balance fields are unchanged.
- All 120 current simulation and maintenance checks passed.
- The server bundle built successfully.
- The maintenance test checks default closure, an explicit false flag, explicit reopen and the direct Deno entry.

Online multiplayer remains closed. No environment configuration or maintenance rules changed. Health reports release and contentVersion 2.68.17 with multiplayerAvailable false and status maintenance. The Node adapter rejects WebSocket requests with HTTP 503 before session processing.

The server source remains synchronized with K:/Aetherfall Arena/Aetherfall/RENDER_SERVER. Historical legacy test expectations described in RELEASE-2.68.15.md are outside this release's current acceptance suite.
