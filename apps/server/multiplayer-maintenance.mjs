// Keep maintenance responses consistent in Deno and the Node/Render adapter.
export const MAINTENANCE_MESSAGE='Online multiplayer is temporarily closed for maintenance. Offline play and training are available.';
export const multiplayerEnabled=value=>value==='true';
export function maintenanceBody(){return {error:'MULTIPLAYER_MAINTENANCE',message:MAINTENANCE_MESSAGE,multiplayerAvailable:false};}
