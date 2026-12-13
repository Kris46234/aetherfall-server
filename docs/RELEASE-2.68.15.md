# Release 2.68.15 server verification

The production source matches the current Aetherfall RENDER_SERVER package. All 24 runtime source files were compared byte for byte before deployment.

- Server bundle compiled successfully.
- All 116 current server regression tests passed, including the new spell bursts, Skyfall effects, bot movement and existing class rotation tests.
- Local Render transport health returned release 2.68.15, content version 2.68.15 and protocol 20 with 30 Hz simulation and snapshots.

The repository also contains historical tests for older content. They are not the current acceptance suite. The broader 204 simulation tests retain 48 historical failures. Running the same historical suite on the previous production commit f3ced2c produced those same 48 failures. A newly outdated Cinder Bolt assertion was updated to check the additional 34-damage Phoenix Sparks proc explicitly and now passes. Current passive and Skyfall tests also cover that mechanic. Historical expectations also refer to previous class spell costs, cast times, damage and room preparation flow.

No archived failure was silently described as passing. The main game workspace maintains the comprehensive current tests. Its release verification is recorded by the deployment owner.

The server was published through the existing GitHub main deployment path. Render CLI authentication had expired and was not used for deployment. No secrets or environment settings were copied to the repository.

## Temporary multiplayer closure

This release intentionally keeps online multiplayer closed. Offline and training gameplay remains available in the Netlify client.

The server starts closed by default. Both Deno and the Node/Render transport return HTTP 503 with MULTIPLAYER_MAINTENANCE before upgrading a WebSocket. The health endpoint remains HTTP 200 and reports multiplayerAvailable false with status maintenance. The new four maintenance tests verify default closure, an explicit false flag, an explicit true reopen, and the direct Deno entry. All 116 current simulation tests remain green.

To reopen after the owner requests it, set AETHERFALL_MULTIPLAYER_ENABLED=true on Render and redeploy the service. Coordinate this with the matching Netlify account environment flag and the client maintenance setting. Do not enable only one gate. No redeployment of game mechanics is needed solely to change this server flag.
