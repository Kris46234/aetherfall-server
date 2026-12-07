import test from 'node:test';
import assert from 'node:assert/strict';
import {CoopRoom} from '../packages/server-core/src/coop-room.js';
function lobby(format) {
  let token = 0;
  return new CoopRoom({code:'OUTFIT', seed:73, format, tokenFactory:()=>String(++token)});
}

test('shop armour, weapon and enchant follow the selected class, ready state and reconnect', () => {
  const room=lobby('2v2');
  const first=room.join({clientId:'first',classId:'storm',armourLook:'6006006006',weaponLook:'16'});
  const player=room.players.get('player1');
  room.join({clientId:'second',classId:'warrior',weaponLook:'00'});
  assert.equal(player.weaponLook,'16');
  for (const invalid of [null,3,'1','186','88',{},'0a']) {
    room.updateClass('first','storm',{},undefined,0,'d000000000',invalid);
    assert.equal(player.weaponLook,'16');
    assert.equal(player.armourLook,'6006006006');
  }
  room.updateClass('first','flame');
  assert.equal(player.armourLook,undefined);
  assert.equal(player.weaponLook,undefined);
  room.updateClass('first','shadow',{},undefined,0,'6066666666','32');
  room.disconnect('first');
  room.join({clientId:'resumed',classId:'shadow',sessionToken:first.sessionToken,weaponLook:'47'});
  assert.equal(player.weaponLook,'47');
  room.setReady('resumed',true,undefined,'shadow',0,'00c0b00000-i','h7');
  room.setReady('resumed',true,undefined,'shadow',0,'1111111111','00');
  room.setReady('second',true);
  const world=room.start('resumed','2v2').snapshot;
  assert.deepEqual(world.units.map(u=>u.weaponLook),['h7','00',undefined,undefined]);
  assert.equal(world.units[0].armourLook,'00c0b00000-i');
  room.disconnect('resumed');
  room.join({clientId:'again',classId:'shadow',sessionToken:first.sessionToken,weaponLook:'00'});
  assert.equal(room.snapshotFor('again').world.units[0].weaponLook,'h7');
  assert.equal(room.snapshotFor('again').world.units[0].armourLook,'00c0b00000-i');
});

for (const format of ['1v1','2v2']) test(`${format} clients receive the chosen appearance at match start and reconnect`, () => {
  const room = lobby(format);
  const first = room.join({clientId:'first', classId:'warrior', appearance:'roster:dwarf-female', appearanceStyle:3});
  room.join({clientId:'second', classId:'wind', appearance:'original'});
  room.updateClass('first','flame',{},'roster:troll-male',11);
  assert.equal(room.players.get('player1').appearanceStyle,11);
  room.setReady('first',true,'roster:undead-female','flame',79);
  assert.equal(room.updateClass('first','flame',{},'original'),false);
  room.setReady('first',true,'original','flame',4);
  room.setReady('second',true);
  const opening = room.start('first',format).snapshot;
  const expected = format === '1v1' ? ['roster:undead-female','original'] : ['roster:undead-female','original',undefined,undefined];
  const appearances = world => world.units.map(unit=>unit.appearance);
  assert.deepEqual(appearances(opening),expected);
  assert.equal(opening.units[0].appearanceStyle,79);
  assert.deepEqual(appearances(room.snapshotFor('second').world),expected);
  room.disconnect('first');
  const resumed = room.join({clientId:'again', classId:'flame', appearance:'original', sessionToken:first.sessionToken});
  assert.equal(resumed.reconnected,true);
  assert.deepEqual(appearances(room.snapshotFor('again').world),expected);
  assert.equal(room.snapshotFor('again').world.units[0].appearanceStyle,79);
});

test('the room accepts catalogue and original styles, omits unknown IDs, and handles legacy clients', () => {
  const room = lobby('1v1');
  room.join({clientId:'first',classId:'wind',appearance:'roster:anything'});
  const player = room.players.get('player1');
  assert.equal(player.appearance,undefined);
  for (const race of ['human','dwarf','gnome','nightelf','orc','undead','tauren','troll']) {
    for (const body of ['male','female']) {
      const id = `roster:${race}-${body}`;
      assert.equal(room.updateClass('first','wind',{},id),true);
      assert.equal(player.appearance,id);
    }
  }
  room.updateClass('first','wind',{},'moonelf');
  for (const id of ['local-glb','unknown','roster:orc-other','https://assets.invalid/model.glb',{id:'roster:orc-male'}]) {
    room.updateClass('first','wind',{},id);
    assert.equal(player.appearance,'moonelf');
  }
  room.setReady('first',true,'roster:orc-male','sage');
  assert.equal(player.appearance,'moonelf','a previous class cannot supply the lock-in appearance');
  room.setReady('first',false);
  room.updateClass('first','wind',{},'moonelf',8);
  for(const style of [-1,80,0.5,'8',{}]) {
    room.updateClass('first','wind',{},'moonelf',style);
    assert.equal(player.appearanceStyle,8);
  }
  room.updateClass('first','disc');
  assert.equal(player.appearance,undefined,'a legacy class change cannot reuse the previous class appearance');
  assert.equal(player.appearanceStyle,0);
});
