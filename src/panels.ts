// The five information panels. Every claim has its source underneath.
export interface Panel { id: string; title: string; short: string; text: string[]; sources: [string, string][]; at: { angle: number; r: number } }

export const PANELS: Panel[] = [
  {
    id: 'rule', title: 'Not a normal roundabout', short: 'Who goes first', at: { angle: 194, r: 80 },
    text: [
      'At almost every French roundabout a sign gives priority to the cars already on it. The Étoile has no such sign, so the ordinary rule applies: give way to your right.',
      'Cars on the ring stop for cars coming in, and a busy ring fills up.',
    ],
    sources: [['Transport ministry, 2009 (the rule in general)', 'https://questions.assemblee-nationale.fr/dyn/13/questions/QANR5L13QE35777.pdf'], ['A driving school on the Étoile', 'https://bestpermis.fr/place-de-l-etoile-grands-ronds-points/']],
  },
  {
    id: 'insurance', title: 'The 50/50 insurance story', short: 'Who pays', at: { angle: 262, r: 70 },
    text: [
      'Guidebooks say insurers split every crash here 50/50. The insurers’ own agreement from 2014 never mentions the square, and it puts 100% on a driver who ignored a car from the right.',
      'You can still get an even split if nobody can prove what happened.',
    ],
    sources: [['Smithsonian Magazine, the story', 'https://www.smithsonianmag.com/travel/circling-in-on-paris-arc-dtriomphe-1914/'], ['Insurers’ agreement (IRSA), case 30', 'https://www.alteas.fr/wp-content/uploads/2021/07/alteas-irsa-assurance-convention.pdf']],
  },
  {
    id: 'shrink', title: 'The ring that shrank', short: 'Twelve lanes to eight', at: { angle: 318, r: 51 },
    text: [
      'Until early 2024 there was room for about twelve lanes. The city gave the inner strip to pedestrians, behind 157 bollards, and left seven or eight.',
      'It promised traffic would keep flowing. Catherine Lécuyer, now mayor of the 8th, blamed the change for jams that March.',
    ],
    sources: [['Fayolle, the contractor', 'https://fayolle.eu/2024/04/02/place-de-letoile-elargissement-de-lanneau-central/'], ['City of Paris', 'https://www.paris.fr/pages/les-champs-elysees-se-refont-une-beaute-21040'], ['Catherine Lécuyer, 18 March 2024', 'https://www.catherinelecuyer.fr/post/des-embouteillages-font-leur-apparition-sur-le-rond-point-de-etoile']],
  },
  {
    id: 'tunnel', title: 'The tunnel underneath', short: 'The way under', at: { angle: 341, r: 101 },
    text: [
      'A 400-metre tunnel runs under the square from the Champs-Élysées to Grande Armée. It closed to cars in 2015 after tall vehicles kept hitting the roof.',
      'Bikes have had it since 2020.',
    ],
    sources: [['Wikipedia, Tunnel de l’Étoile', 'https://en.wikipedia.org/wiki/Tunnel_de_l%27%C3%89toile']],
  },
  {
    id: 'second', title: 'The second ring', short: 'The quiet way round', at: { angle: 48, r: 167 },
    text: [
      'Rue de Presbourg and Rue de Tilsitt form a second circle, about 170 metres out, that crosses all twelve avenues.',
      'If you only need the next avenue you can skip the arch. The model assumes many drivers do.',
    ],
    sources: [['OpenStreetMap', 'https://www.openstreetmap.org/#map=17/48.87378/2.29504']],
  },
]
