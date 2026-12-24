const arch = t => ({ type: 'arch', t, offset: 0, scale: 1 })
const boost = (t, offset) => ({ type: 'boost', t, offset, scale: 1 })
const red = (t, offset) => ({ ...boost(t, offset), tier: 'red' })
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
    props: [arch(0), boost(.055, .24), ramp(.075, .24), ...gate(.16), rock(.23,-.93,1.4),
      ...gate(.32), red(.36,-.78), rock(.4,.92,1), arch(.51), ramp(.61,-.32), ...gate(.71),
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
      rock(.31,-.94,1.5), ...gate(.38), red(.43,.76), arch(.49), rock(.55,.93,2),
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
      ramp(.64,.3,1.15), arch(.73), red(.77,-.8), ...gate(.81), ...gate(.92)]
  },
  {
    id: 'squall-line', name: 'Squall Line',
    description: 'Ride the open ocean swells through a storm and pick a launch lane on the long return.',
    theme: { sky: '#253450', water: '#083949', fog: '#758995', sun: '#c6efff', waveAmp: 2.2, waveSpeed: 1.45 },
    width: 55, lapsDefault: 2,
    spline: [[0,-310],[210,-310],[390,-240],[465,-70],[406,112],[250,240],
      [40,366],[-155,393],[-295,285],[-315,110],[-415,-48],[-390,-213],[-210,-304]],
    props: [arch(0), ...gate(.08), ...gate(.17), ramp(.24,0,1.35), ...gate(.32),
      ...gate(.41), arch(.5), boost(.54, -.42), ramp(.56,-.42), ramp(.56,.42), ...gate(.65),
      ...gate(.74), ...gate(.84), ...gate(.94)]
  },
  {
    id: 'copper-cut', name: 'Copper Cut',
    description: 'Thread the sandstone bends of a desert river and sprint back down the spillway.',
    theme: { sky: '#ffbd73', water: '#297967', fog: '#d88b56', sun: '#fff7cd', waveAmp: .24, waveSpeed: 1.12 },
    width: 36, lapsDefault: 3,
    spline: [[0,-128],[135,-126],[246,-57],[352,-78],[456,-163],[553,-138],
      [591,-49],[540,46],[422,61],[314,139],[213,125],[98,42],
      [-20,52],[-145,154],[-266,134],[-315,40],[-258,-70],[-143,-125]],
    props: [arch(0), ...gate(.07), rock(.12,.96,1.7), rock(.19,-.96,2), ...gate(.26),
      rock(.31,.98,2.2), arch(.38), red(.405, -.72), rock(.44,-.94,1.6), ...gate(.51),
      rock(.58,.96,1.9), rock(.65,-.97,2), ...gate(.72), rock(.79,.97,2.1),
      ...gate(.86), ramp(.93,.22)]
  },
  {
    id: 'tokyo-daybreak', name: 'Tokyo Daybreak',
    description: 'Chase the first train across Tokyo Bay through peach mist and a row of bridge arches.',
    theme: { sky: '#f5a4a6', water: '#34557e', fog: '#e5b9ce', sun: '#ffe8a3', waveAmp: .48, waveSpeed: .72 },
    width: 46, lapsDefault: 3,
    spline: [[0,-272],[180,-272],[295,-242],[332,-132],[327,60],[265,119],
      [147,118],[92,187],[43,288],[-96,305],[-203,248],[-204,130],
      [-110,22],[-167,-69],[-300,-106],[-318,-213],[-202,-272]],
    props: [arch(0), arch(.04), arch(.08), ...gate(.15), ramp(.2,-.32), ...gate(.29),
      arch(.37), ...gate(.44), ramp(.49,.28), ...gate(.57), ...gate(.66),
      arch(.73), ...gate(.81), ...gate(.89), ramp(.95,0)]
  }
]
