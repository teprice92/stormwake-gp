import test from 'node:test'
import assert from 'node:assert/strict'
import { RIVALS } from '../src/content/rivals.js'
import { TRACKS, SPRINTS, SOUND, soundForTrack, DEFAULT_SOUND, ANNOUNCER_LINES } from '../src/content/tracks.js'
import { validateSound } from '../src/content/schema.js'

const courses = [...TRACKS, ...SPRINTS]
const validate = sound => validateSound(sound, courses, RIVALS)

test('sound catalog covers every shipped course and rival with distinct directions', () => {
  assert.deepEqual(validate(JSON.parse(JSON.stringify(SOUND))), { ok: true, errors: [] })
  for (const field of ['ambience', 'music']) {
    assert.equal(new Set(courses.map(course => soundForTrack(course)[field])).size, courses.length)
  }
  assert.equal(new Set(Object.values(SOUND.RIVAL_VOICES)).size, RIVALS.length)
  assert.deepEqual(ANNOUNCER_LINES.countdown, ['Three!', 'Two!', 'One!', 'Go!'])
})

test('custom courses including inherited key names use the default sound', () => {
  for (const id of ['generated-42', 'constructor', '__proto__'])
    assert.equal(soundForTrack({ id }), DEFAULT_SOUND)
})

test('sound errors identify missing, stale and malformed entries', () => {
  const bad = structuredClone(SOUND)
  delete bad.TRACK_SOUND['polar-relay']
  bad.RIVAL_VOICES.ghost = 'Extra'
  bad.DEFAULT_SOUND.music = ' '
  bad.ANNOUNCER_LINES.countdown.pop()
  bad.ANNOUNCER_LINES.bigAir = []
  bad.ANNOUNCER_LINES.win = ['Great!', null]
  bad.SOUND_MIX.music.gain = Infinity
  bad.SOUND_MIX.engine.gain = -0.1
  bad.SOUND_MIX.sfx.gain = 1.1
  const { ok, errors } = validate(bad)
  assert.equal(ok, false)
  for (const path of ['TRACK_SOUND.polar-relay', 'RIVAL_VOICES.ghost', 'DEFAULT_SOUND.music',
    'ANNOUNCER_LINES.countdown', 'ANNOUNCER_LINES.bigAir', 'ANNOUNCER_LINES.win',
    'SOUND_MIX.music.gain', 'SOUND_MIX.engine.gain', 'SOUND_MIX.sfx.gain'])
    assert.ok(errors.some(error => error.startsWith('sound.' + path + ':')), path)
})
