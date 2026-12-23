const arch = t => ({ type: 'arch', t, offset: 0, scale: 1 })
const ramp = (t, offset, scale = 1) => ({ type: 'ramp', t, offset, scale })
const rock = (t, offset, scale) => ({ type: 'rock', t, offset, scale })
const gate = t => [-.88, .88].map(offset => ({ type: 'buoy', t, offset, scale: 1 }))

export const TRACKS = [
  {
    id: 'mango-bay', name: 'Mango Bay',
    description: 'Sweep around a tropical lagoon at sunset and jump the reef on the way home.',
    theme: { sky: '#ff916e', water: '#087e86', fog: '#ffc495', sun: '#fff2aa', waveAmp: .62, waveSpeed: 1 },
    width: 52, lapsDefault: 3,
    spline: [[0,-175],[140,-186],[264,-134],[296,-30],[232,52],[130,45],
      [80,135],[-25,212],[-171,195],[-276,102],[-290,-12],[-215,-125],[-115,-148]],
    props: [arch(0), ramp(.075, .24), ...gate(.16), rock(.23,-.93,1.4),
      ...gate(.32), rock(.4,.92,1), arch(.51), ramp(.61,-.32), ...gate(.71),
      rock(.77,-.95,1.7), ramp(.89,0,1.25), ...gate(.96)]
  },
  {
    id: 'blue-rift', name: 'Blue Rift',
    description: 'Thread the doglegs of an Arctic fjord before taking on the exposed western swells.',
    theme: { sky: '#9bc6ec', water: '#154966', fog: '#d5edff', sun: '#f4ffff', waveAmp: 1.15, waveSpeed: 1.32 },
    width: 39, lapsDefault: 3,
    spline: [[0,-320],[105,-368],[192,-299],[173,-190],[75,-95],[96,12],
      [206,103],[230,239],[147,344],[32,323],[-38,220],[-145,188],
      [-201,98],[-155,-6],[-198,-123],[-152,-245]],
    props: [arch(0), ...gate(.09), rock(.14,.95,1.8), ramp(.2,-.24), ...gate(.26),
      rock(.31,-.94,1.5), ...gate(.38), arch(.49), rock(.55,.93,2),
      ...gate(.65), ramp(.72,.35,1.2), rock(.81,-.92,1.7), ...gate(.88), ramp(.94,0)]
  },
  {
    id: 'ion-quay', name: 'Ion Quay',
    description: 'Race the neon docks at night. Brake for the recessed ferry slip on the back straight.',
    theme: { sky: '#100e35', water: '#142253', fog: '#573581', sun: '#ff56ce', waveAmp: .35, waveSpeed: .85 },
    width: 44, lapsDefault: 4,
    spline: [[0,-195],[155,-195],[310,-182],[357,-98],[352,48],[295,157],
      [168,160],[98,65],[-8,68],[-83,183],[-235,194],[-326,129],
      [-332,4],[-228,-49],[-170,-174]],
    props: [arch(0), ramp(.065,-.35), ramp(.065,.35), ...gate(.15), arch(.24),
      ramp(.29,0), ...gate(.38), ...gate(.46), arch(.5), ...gate(.57),
      ramp(.64,.3,1.15), arch(.73), ...gate(.81), ...gate(.92)]
  }
]
