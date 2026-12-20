// The setting supplies the people and places. The scenario supplies the possible threats.
// The Alpine chapters are fiction inspired by the legend of Guillaume Tell.
export const alpine = (pack) => ['glen', 'ridge', 'valley'].includes(pack);

const chapters = {
  quiet: {
    title: 'The hat on the pole',
    story: 'In Altdorf, Guillaume Tell refuses to bow to the bailiff’s hat. The crowd gathers round him. A bell rings in the valley. Can your watch contain a single fire before it spreads?',
  },
  rescue: {
    title: 'The crossing',
    story: 'A storm gives Guillaume Tell a chance to escape from Gessler’s boat. Ashore, five villages need your crew. Weather and accidents can start new fires. Who gets help first?',
  },
  mystery: {
    title: 'Rumours of revenge',
    story: 'Guillaume Tell kept a second arrow for the bailiff in case the apple shot killed his son. Rumours of revenge spread with the smoke. Is someone setting fires or could each have an innocent cause?',
  },
  trail: {
    title: 'After the apple shot',
    story: 'Bailiff Gessler made Guillaume Tell shoot an apple off his son’s head. Tell split the apple. Now Gessler’s men accuse Tell’s friends of arson.',
  },
};

const settings = {
  wildfire: 'Smoke rises over Redwood Ridge. Five settlements depend on your fire crews.',
  network: 'You run the night shift. An outage can travel along links. Keep five gateways online.',
  frontier: 'You command the Northwatch garrison. Five outposts compete for your patrols.',
  climate: 'Five cities face a warming world. Where will you invest in protection?',
  'test-basin': 'Five camps share one response team. Test a plan, then replay the same day.',
};
const questions = {
  quiet: ['First response', 'There is only one initial incident. How much damage can you prevent?'],
  rescue: ['Calls for help', 'New incidents can occur naturally or by accident. Who gets help first?'],
  mystery: ['A hidden hand', 'An opportunist may be watching for a gap in your guard. Is anyone acting deliberately?'],
  trail: ['The weight of evidence', 'Follow the clues and leads. What caused each incident? Was an opponent present, even if they never struck?'],
};

export function synopsis(pack, scenario) {
  const key = scenario.toLowerCase();
  if (alpine(pack)) return chapters[key];
  const [title, question] = questions[key];
  return { title, story: settings[pack] + ' ' + question };
}
